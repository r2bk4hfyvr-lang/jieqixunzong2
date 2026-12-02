# -*- coding: utf-8 -*-
"""
节气灵犀 · 本地站点启动器
--------------------------------------------------
双击「启动.bat」，或在项目目录执行：python 启动.py [端口]

它会：
  1. 在本机起一个静态服务器（默认 8777）
  2. 打印手机可访问的局域网地址
  3. 自动打开电脑上的预览页
"""
import http.server
import os
import socket
import socketserver
import sys
import threading
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
DEFAULT_PORT = 8777


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def guess_type(self, path):
        # 保证中文环境下的编码正确
        base = super().guess_type(path)
        if base.startswith("text/") or base in ("application/javascript", "application/json"):
            if "charset" not in base:
                base += "; charset=utf-8"
        return base

    def log_message(self, fmt, *args):
        sys.stdout.write("  %s\n" % (fmt % args))


class Server(socketserver.ThreadingTCPServer):
    daemon_threads = True
    # Windows 下 SO_REUSEADDR 会让两个进程同时绑同一端口（后者收不到连接），
    # 必须关闭，端口占用时才会抛 OSError 供下面的循环换端口。
    allow_reuse_address = os.name != "nt"


def lan_ips():
    ips = []
    for target in ("8.8.8.8", "223.5.5.5", "1.1.1.1"):
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.settimeout(0.5)
            s.connect((target, 80))
            ip = s.getsockname()[0]
            s.close()
            if ip and not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
        except Exception:
            pass
    return ips


def main():
    try:
        sys.stdout.reconfigure(line_buffering=True)
    except Exception:
        pass
    port = DEFAULT_PORT
    if len(sys.argv) > 1 and sys.argv[1].isdigit():
        port = int(sys.argv[1])

    httpd = None
    for p in range(port, port + 6):
        try:
            httpd = Server(("0.0.0.0", p), Handler)
            port = p
            break
        except OSError:
            continue
    if httpd is None:
        print("端口都被占用了，换个端口再试：python 启动.py 9000")
        return

    ips = lan_ips()
    local = "http://127.0.0.1:%d/" % port
    print("")
    print("  " + "=" * 56)
    print("   节气灵犀 · 路演站点已启动")
    print("  " + "=" * 56)
    print("   本机预览 ： %s" % local)
    for ip in ips:
        print("   手机访问 ： http://%s:%d/" % (ip, port))
    print("  " + "-" * 56)
    print("   1) 手机与本机连同一个 Wi-Fi（或本机开热点让手机连）")
    print("   2) 若打不开：Windows 防火墙允许 Python 通过专用网络")
    print("   3) 二维码里的地址必须与上面「手机访问」一致")
    print("  " + "-" * 56)
    print("   关闭本窗口或按 Ctrl+C 结束")
    print("")

    threading.Timer(0.6, lambda: webbrowser.open(local)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  已停止。")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()