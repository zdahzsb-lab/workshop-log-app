@echo off
chcp 65001 >nul
cd /d "%~dp0"
where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo 请先从 https://nodejs.org 安装 Node.js 24 LTS，再重新打开本文件。
  pause
  exit /b 1
)
if not exist .env.local copy .env.example .env.local >nul
echo 请在记事本填写项目网址和公开密钥，保存并关闭记事本后继续。不要填私钥。
start /wait "" notepad.exe "%cd%\.env.local"
echo 确认文件已保存后按任意键。
pause >nul
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
echo 发布文件夹 dist 已生成。预览时请保持这个窗口开启。
call npm run preview -- --host 127.0.0.1 --port 4173 --open
if errorlevel 1 goto failed
exit /b 0
:failed
echo 启动失败，请查看上方报错。
pause
exit /b 1
