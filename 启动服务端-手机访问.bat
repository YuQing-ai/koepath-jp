@echo off
chcp 65001 >nul
cd /d "%~dp0"
title KoePath 声道 — 本地教材服务端（供手机扫码连接）
echo ============================================================
echo   KoePath 声道 · 日语口语 10 个月蜕变学习服务端
echo   保持此窗口开启，手机连接同一 Wi-Fi 即可扫码访问！
echo   按 Ctrl+C 停止服务。
echo ============================================================
echo.
node --no-warnings=ExperimentalWarning server\index.js
pause
