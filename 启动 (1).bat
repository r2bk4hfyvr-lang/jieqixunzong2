@echo off
title 节气灵犀 · 路演站点
cd /d "%~dp0"

set "PY="
where py >nul 2>nul && py -3 -c "import sys" >nul 2>nul && set "PY=py -3"
if not defined PY if exist "%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" set "PY=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
if not defined PY for %%i in (python.exe) do set "_PYPATH=%%~$PATH:i"
if not defined PY if defined _PYPATH echo %_PYPATH% | find /i "WindowsApps" >nul || set "PY=%_PYPATH%"
if not defined PY if exist "%LOCALAPPDATA%\Programs\Python\Python313\python.exe" set "PY=%LOCALAPPDATA%\Programs\Python\Python313\python.exe"
if not defined PY if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" set "PY=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
if not defined PY if exist "%LOCALAPPDATA%\Programs\Python\Python311\python.exe" set "PY=%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
if not defined PY if exist "C:\Python313\python.exe" set "PY=C:\Python313\python.exe"
if not defined PY if exist "C:\Python312\python.exe" set "PY=C:\Python312\python.exe"

if "%~1"=="--which" goto :which
if not defined PY goto :nopy

echo.
echo   正在启动： 节气灵犀 · 路演站点
echo   使用： %PY%
echo.
%PY% "启动.py" %*
echo.
pause
exit /b 0

:which
if defined PY (echo %PY%) else (echo NONE)
exit /b 0

:nopy
echo.
echo   没找到可用的 Python 3。
echo   办法一：装一个 Python（安装时勾选 Add python.exe to PATH）
echo           https://www.python.org/downloads/
echo   办法二：找装了 Python 的同学，用他的电脑跑这个文件。
echo.
pause
exit /b 1
