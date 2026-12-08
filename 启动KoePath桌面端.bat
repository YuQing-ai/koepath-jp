@echo off
chcp 65001 >nul
cd /d "%~dp0"

if exist "desktop\bin-out\KoePath.exe" (
  start "" "desktop\bin-out\KoePath.exe"
  exit /b 0
)

echo [KoePath] 未找到 KoePath.exe，使用 Edge/Chrome 独立应用窗口模式启动...
start "KoePath Server" /min cmd /c "node --no-warnings=ExperimentalWarning server\index.js"
timeout /t 2 /nobreak >nul

if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
  start "" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app=http://127.0.0.1:3210 --window-size=1380,880
) else if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
  start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app=http://127.0.0.1:3210 --window-size=1380,880
) else (
  start "" "http://127.0.0.1:3210"
)
