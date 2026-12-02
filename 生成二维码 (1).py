# -*- coding: utf-8 -*-
"""
节气灵犀 · 二维码与打印物料生成器
--------------------------------------------------
用法（在项目目录下）：
    python 生成二维码.py                # 自动检测本机局域网 IP，端口 8777
    python 生成二维码.py 8777 10.19.58.238   # 手动指定端口与 IP

产出：
    qr/*.png / qr/*.svg          10 张二维码（主入口 + 5 个点位 + 4 张功能码）
    打印·点位码牌.html            A4 可打印码牌（2 列，每页 4 张，共 2 页）
    打印·功能码牌.html            A4 功能码（玩法说明 / 守护神 / 抽奖 / 彩排演示）
    打印·主视觉海报.html          A4 立牌海报（大二维码 + 四步玩法）
"""
import base64
import io
import json
import os
import re
import socket
import subprocess
import sys

import segno

ROOT = os.path.dirname(os.path.abspath(__file__))
QR_DIR = os.path.join(ROOT, "qr")
INK = "#0B1122"          # 二维码深色（近墨蓝）
CREAM = "#FBF6EA"        # 卡片底色
GOLD = "#B08A46"         # 印刷用金（浅底上加深，避免浅到看不见）

# ---------------------------------------------------------------- 网络
def detect_ip():
    """拿到默认路由出口 IP（手机连同一个 Wi-Fi 时用的地址）。"""
    for target in ("8.8.8.8", "223.5.5.5", "1.1.1.1"):
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.settimeout(0.6)
            s.connect((target, 80))
            ip = s.getsockname()[0]
            s.close()
            if ip and not ip.startswith("127."):
                return ip
        except Exception:
            pass
    try:
        return socket.gethostbyname(socket.gethostname())
    except Exception:
        return "127.0.0.1"

# ---------------------------------------------------------------- 取数据
def load_spots():
    """从 assets/data.js 里取 SPOTS（只信这一份数据源），失败则用内置副本。"""
    fallback = [
        {"id": "lichun", "term": "立春", "beast": "青鸟", "zone": "入口迎宾区", "hint": "主视觉易拉宝旁", "code": "0104", "c1": "#6FD8BF"},
        {"id": "jingzhe", "term": "惊蛰", "beast": "夔", "zone": "舞台侧翼", "hint": "音箱与麦克风台旁", "code": "0305", "c1": "#8AE06A"},
        {"id": "xiazhi", "term": "夏至", "beast": "朱雀", "zone": "打卡合影区", "hint": "节气造型背景布前", "code": "0621", "c1": "#F08A5D"},
        {"id": "qiufen", "term": "秋分", "beast": "玉兔", "zone": "奖品兑换台", "hint": "抽奖箱与奖品桌旁", "code": "0923", "c1": "#D9C89A"},
        {"id": "dongzhi", "term": "冬至", "beast": "冰夷", "zone": "展板区", "hint": "「芯观时序」展板侧", "code": "1222", "c1": "#7FA9E0"},
    ]
    js = os.path.join(ROOT, "assets", "data.js")
    if not os.path.exists(js):
        return fallback
    code = (
        "const fs=require('fs');"
        "const src=fs.readFileSync(process.argv[1],'utf8');"
        "const f=new Function(src+';return {SPOTS:SPOTS,WU:WU};');"
        "const o=f();"
        "console.log(JSON.stringify(o.SPOTS));"
    )
    for node in ("node", r"C:\Users\30799\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"):
        try:
            out = subprocess.run([node, "-e", code, js], capture_output=True, timeout=20)
            if out.returncode == 0 and out.stdout.strip():
                data = json.loads(out.stdout.decode("utf-8"))
                if isinstance(data, list) and len(data) >= 5:
                    return data
        except Exception:
            continue
    return fallback

# ---------------------------------------------------------------- 二维码
def make_qr(text, path_base, scale=14):
    qr = segno.make(text, error="q", micro=False)
    os.makedirs(QR_DIR, exist_ok=True)
    png_path = path_base + ".png"
    qr.save(png_path, scale=scale, border=6, dark=INK, light=CREAM)
    qr.save(path_base + ".svg", scale=scale, border=6, dark=INK, light=CREAM,
            xmldecl=True, svgclass=None, lineclass=None)
    return png_path

def b64(path):
    with open(path, "rb") as f:
        return base64.b64encode(f.read()).decode("ascii")

# ---------------------------------------------------------------- 页面
CARD_CSS = """
@page {{ size: A4 portrait; margin: 8mm; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; background: #fff; font-family: "Songti SC","STSong","SimSun",serif; color: {ink}; }}
.sheet {{ width: 194mm; margin: 0 auto; display: grid; grid-template-columns: 1fr 1fr;
          grid-auto-rows: 138mm; gap: 5mm 6mm; }}
.card {{ position: relative; border: 0.4mm solid {gold}; padding: 4mm 5mm 3mm;
         display: flex; flex-direction: column; align-items: center; overflow: hidden;
         background: {cream}; break-inside: avoid; }}
.card::before {{ content:""; position:absolute; left:0; top:0; width:100%; height:3.2mm; background: var(--c); }}
.card::after {{ content:""; position:absolute; inset:1.4mm; border:.25mm solid rgba(176,138,70,.35); pointer-events:none; }}
.step {{ font-size: 7.6pt; letter-spacing: .34em; color: {gold}; margin-top: 3mm; }}
.term {{ font-size: 26pt; letter-spacing: .16em; margin-top: 1mm; line-height: 1.05; }}
.beast {{ font-size: 11.5pt; letter-spacing: .5em; color: #4A4438; margin-top: 1.2mm; text-indent:.5em; }}
.zone {{ font-size: 8pt; color: #6B6355; margin-top: 1.4mm; letter-spacing: .05em; }}
.qrbox {{ margin: 3.4mm 0 2.4mm; padding: 2mm; background: {cream}; }}
.qrbox img {{ display: block; width: 56mm; height: 56mm; }}
.code {{ font-size: 9.4pt; letter-spacing: .16em; color: #4A4438; }}
.code b {{ font-size: 18pt; letter-spacing: .2em; color: {ink}; margin-left: 1mm; font-family: "Consolas",monospace; }}
.tip {{ font-size: 7.8pt; color: {gold}; letter-spacing: .08em; margin-top: 2.2mm; }}
.foot {{ position:absolute; bottom: 3mm; width: 88%; text-align:center; font-size: 6.2pt;
         color: #8A8375; letter-spacing: .04em; white-space: nowrap; overflow: hidden; }}
"""

def render_cards(spots, base_url):
    cards = []
    bn = 0
    for i, sp in enumerate(spots):
        url = base_url + "/?spot=" + sp["id"]
        png = make_qr(url, os.path.join(QR_DIR, "%02d-%s" % (i + 1, sp["id"])))
        hidden = bool(sp.get("hidden"))
        if hidden:
            bn += 1
            step = "隐藏彩蛋 · 第 %d 枚" % bn
            tip = "扫码 · 这只不在名册上"
        else:
            step = "第 %d 只 · 灵犀寻踪" % (i + 1)
            tip = "扫码 · 收下这只节气精灵"
        cards.append("""
  <div class="card{cls}" style="--c:{c}">
    <div class="step">{step}</div>
    <div class="term">{term}</div>
    <div class="beast">{beast}</div>
    <div class="zone">{zone} · {hint}</div>
    <div class="qrbox"><img src="data:image/png;base64,{b64}"></div>
    <div class="code">灵息码 <b>{code}</b></div>
    <div class="tip">{tip}</div>
    <div class="foot">项目一 · AI 节气盲盒与灵犀寻踪　·　未来技术 2604 团支部</div>
  </div>""".format(
            cls=" bonus" if hidden else "",
            c=sp.get("c1", "#6FD8BF"),
            step=step, tip=tip,
            term=sp["term"], beast="　".join(sp["beast"]),
            zone=sp["zone"], hint=sp.get("hint", ""),
            b64=b64(png), code=sp["code"]))

    css = CARD_CSS.format(ink=INK, cream=CREAM, gold=GOLD)
    css += """
.card.bonus { border-style: dashed; }
.card.bonus .step { color: #A8823F; }
.card.bonus .tip { color: #A8823F; }
"""
    html = """<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<title>节气灵犀 · 点位码牌（A4 打印）</title>
<style>{css}
@media screen {{ body {{ background:#e8e4da; padding: 8mm 0; }} .sheet {{ box-shadow: 0 2mm 8mm rgba(0,0,0,.15); }}
  .sheet {{ background:#fff; padding: 0; }} }}
</style></head><body><div class="sheet">{cards}
</div></body></html>""".format(css=css, cards="".join(cards))

    path = os.path.join(ROOT, "打印·点位码牌.html")
    with open(path, "w", encoding="utf-8") as f:
        f.write(html)
    return path

# ---------------------------------------------------------------- 功能码
EXTRA_CSS = """
@page {{ size: A4 portrait; margin: 8mm; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; background: #fff; font-family: "Songti SC","STSong","SimSun",serif; color: {ink}; }}
.sheet {{ width: 194mm; margin: 0 auto; display: grid; grid-template-columns: 1fr 1fr;
          grid-auto-rows: 138mm; gap: 5mm 6mm; }}
.card {{ position: relative; border: .4mm solid {gold}; padding: 7mm 6mm 4mm;
         display: flex; flex-direction: column; align-items: center; text-align: center;
         overflow: hidden; background: {cream}; break-inside: avoid; }}
.card::before {{ content:""; position:absolute; left:0; top:0; width:100%; height:3.2mm; background: var(--c); }}
.card::after {{ content:""; position:absolute; inset:1.4mm; border:.25mm solid rgba(176,138,70,.35); pointer-events:none; }}
.kick {{ font-size: 7.4pt; letter-spacing:.42em; color:{gold}; text-indent:.42em; }}
.name {{ font-size: 21pt; letter-spacing:.14em; margin-top: 2.6mm; text-indent:.14em; }}
.desc {{ font-size: 8.6pt; color:#5B5445; line-height:1.75; margin-top: 2mm; min-height: 9mm; }}
.qrbox {{ margin: auto 0 0; padding: 2mm; background:{cream}; }}
.qrbox img {{ display:block; width: 54mm; height: 54mm; }}
.where {{ font-size: 8.2pt; color:{gold}; letter-spacing:.08em; margin: 2.6mm 0 auto; }}
.where b {{ color:{ink}; font-weight:600; }}
.foot {{ position:absolute; bottom: 3mm; width: 88%; text-align:center; font-size:6.2pt;
         color:#8A8375; letter-spacing:.04em; white-space:nowrap; overflow:hidden; }}
.card.warn .name {{ color:#9B3B2F; }}
.card.warn::before {{ background:#B4442F !important; }}
"""

def render_extras(base_url):
    items = [
        {"k": "1x-rule", "c": "#B08A46", "kick": "STEP 00 · 玩 法",
         "name": "怎么玩", "desc": "五步说明 + 五个灵息码全在这里。<br>第一次来，先扫这张。",
         "q": "?go=rule", "where": "建议张贴 · <b>入口展板 / 签到台</b>"},
        {"k": "1x-ai", "c": "#6FD8BF", "kick": "STEP 02 · 唤 醒",
         "name": "守护神直达", "desc": "五灵已集齐？跳过寻踪，<br>直接进 AI 终端生成专属守护神。",
         "q": "?go=ai", "where": "建议张贴 · <b>AI 终端台 / 排队处</b>"},
        {"k": "1x-lucky", "c": "#E0604F", "kick": "STEP 04 · 抽 奖",
         "name": "抽奖直达", "desc": "生成过守护神就能转一次。<br>凭手机上的中奖结果到兑换台领奖。",
         "q": "?go=lucky", "where": "建议张贴 · <b>奖品兑换台</b>"},
        {"k": "1x-demo", "c": "#B4442F", "kick": "工 作 人 员 · 彩 排",
         "name": "一键演示", "desc": "自动点亮五只精灵并打开演示按钮，<br>开场给老师看流程用。",
         "q": "?spot=all&demo=1", "where": "仅内部备份 · <b>请勿张贴</b>", "warn": True},
    ]
    cards = []
    for it in items:
        url = base_url + "/" + it["q"]
        png = make_qr(url, os.path.join(QR_DIR, it["k"]))
        cards.append("""
  <div class="card{cls}" style="--c:{c}">
    <div class="kick">{kick}</div>
    <div class="name">{name}</div>
    <div class="desc">{desc}</div>
    <div class="qrbox"><img src="data:image/png;base64,{b64}"></div>
    <div class="where">{where}</div>
    <div class="foot">项目一 · AI 节气盲盒与灵犀寻踪　·　未来技术 2604 团支部</div>
  </div>""".format(cls=" warn" if it.get("warn") else "", c=it["c"],
                     kick=it["kick"], name=it["name"], desc=it["desc"],
                     b64=b64(png), where=it["where"]))

    css = EXTRA_CSS.format(ink=INK, cream=CREAM, gold=GOLD)
    html = """<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<title>节气灵犀 · 功能码牌（A4 打印）</title>
<style>{css}
@media screen {{ body {{ background:#e8e4da; padding: 8mm 0; }} .sheet {{ background:#fff; box-shadow: 0 2mm 8mm rgba(0,0,0,.15); }} }}
</style></head><body><div class="sheet">{cards}
</div></body></html>""".format(css=css, cards="".join(cards))

    path = os.path.join(ROOT, "打印·功能码牌.html")
    with open(path, "w", encoding="utf-8") as f:
        f.write(html)
    return path

def poster_art_b64():
    """立春海报下半部（避开题名）裁成 A4 顶部整幅水彩。"""
    try:
        from PIL import Image
        src = os.path.join(ROOT, "assets", "terms", "lichun.jpg")
        im = Image.open(src).convert("RGB")
        w, h = im.size
        im = im.crop((0, int(h * 0.34), w, h))
        im = im.resize((1200, int(im.height * 1200.0 / im.width)), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=82, optimize=True)
        return base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return ""


POSTER_TPL = r"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<title>节气灵犀 · 主视觉海报（A4）</title>
<style>
@page { size: A4 portrait; margin: 0; }
* { box-sizing: border-box; }
body { margin:0; background:#e8e4da; font-family:"Songti SC","STSong","SimSun",serif;
       display:grid; place-items:center; padding:10mm 0; }
.poster { width:210mm; height:297mm; background:#F7F2E7; color:#2B2622; position:relative;
          display:flex; flex-direction:column; align-items:center; overflow:hidden;
          border:.5mm solid rgba(58,48,38,.22); }
.poster::after { content:""; position:absolute; inset:5mm; border:.25mm solid rgba(58,48,38,.14);
                 pointer-events:none; }
.art { width:100%; height:88mm; background:url("data:image/jpeg;base64,__ART__") center bottom/cover no-repeat;
       -webkit-mask-image:linear-gradient(180deg,#000 0 54%,rgba(0,0,0,.30) 78%,transparent 100%);
       mask-image:linear-gradient(180deg,#000 0 54%,rgba(0,0,0,.30) 78%,transparent 100%); }
.head { margin-top:-16mm; text-align:center; z-index:2; }
.kicker { font-size:9pt; letter-spacing:.52em; color:#8B6B3A; text-indent:.52em; }
h1 { font-size:46pt; letter-spacing:.16em; margin:4mm 0 0 -.08em; font-weight:600; color:#2B2622; }
.sub { font-size:11.5pt; letter-spacing:.3em; color:#A5342A; margin-top:3mm; }
.seal { width:22mm; height:22mm; border-radius:2mm; border:.5mm solid rgba(165,52,42,.72);
        display:grid; place-items:center; margin:6mm 0 4mm; transform:rotate(-3deg); }
.seal b { font-size:11pt; letter-spacing:.12em; color:#A5342A; }
.qr { background:#FFFDF7; padding:4mm; border:.3mm solid rgba(58,48,38,.18); }
.qr img { display:block; width:50mm; height:50mm; }
.scan { font-size:9pt; letter-spacing:.26em; color:#6E6558; margin-top:4mm; }
.steps { margin-top:9mm; width:100%; padding:0 18mm; display:grid; gap:4.4mm; }
.st { display:flex; gap:4.5mm; align-items:flex-start; }
.st i { font-style:normal; width:8.6mm; height:8.6mm; border:.3mm solid rgba(165,52,42,.45);
        color:#A5342A; display:grid; place-items:center; font-size:8pt; flex:0 0 auto;
        font-family:"Consolas",monospace; }
.st b { display:block; font-size:11.6pt; letter-spacing:.14em; color:#2B2622; }
.st span { display:block; font-size:8.8pt; color:#6E6558; margin-top:1mm; letter-spacing:.03em; }
.org { position:absolute; bottom:8mm; font-size:8pt; letter-spacing:.2em; color:#9C9384; text-align:center; }
</style></head><body>
<div class="poster">
  <div class="art"></div>
  <div class="head">
    <div class="kicker">特 色 团 日 · 路 演 项 目 一</div>
    <h1>节气灵犀</h1>
    <div class="sub">AI 节 气 盲 盒 · 灵 犀 寻 踪</div>
  </div>
  <div class="seal"><b>廿 四</b></div>
  <div class="qr"><img src="data:image/png;base64,__QR__"></div>
  <div class="scan">扫 码 开 始 寻 踪</div>
  <div class="steps">__STEPS__</div>
  <div class="org">舞 蹈 表 演 2601 · 未 来 技 术 2604 · 集 成 电 路 2601　联 合 团 支 部</div>
</div>
</body></html>"""


def render_poster(spots, base_url):
    png = make_qr(base_url + "/", os.path.join(QR_DIR, "00-entry"), scale=16)
    steps = """
    <div class="st"><i>01</i><div><b>扫码进场</b><span>手机扫码，进入「灵犀寻踪」</span></div></div>
    <div class="st"><i>02</i><div><b>寻找五灵</b><span>到场内 5 个点位扫那里的码，收下节气精灵</span></div></div>
    <div class="st"><i>03</i><div><b>唤醒守护神</b><span>输入生日与性格，AI 生成专属画像，可保存带走</span></div></div>
    <div class="st"><i>04</i><div><b>抽奖</b><span>集齐五灵即可抽奖，到兑换台领奖</span></div></div>"""
    html = (POSTER_TPL
            .replace("__ART__", poster_art_b64())
            .replace("__QR__", b64(png))
            .replace("__STEPS__", steps))
    path = os.path.join(ROOT, "打印·主视觉海报.html")
    with open(path, "w", encoding="utf-8") as f:
        f.write(html)
    return path


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 8777
    host = sys.argv[2] if len(sys.argv) > 2 else detect_ip()
    base = "http://%s:%d" % (host, port)

    spots = load_spots()
    cards = render_cards(spots, base)
    extras = render_extras(base)
    poster = render_poster([s for s in spots if not s.get("hidden")], base)

    print("=" * 58)
    print("  站点地址：", base + "/")
    print("  二维码  ：", os.path.join(QR_DIR, "*.png / *.svg"))
    print("  点位码牌：", cards)
    print("  功能码牌：", extras)
    print("  海报    ：", poster)
    print("=" * 58)
    print("  提醒：手机需与本机连同一个 Wi-Fi / 热点，且本机防火墙放行 %d 端口。" % port)

if __name__ == "__main__":
    main()