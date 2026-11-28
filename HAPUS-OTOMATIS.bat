@echo off
title Hapus API otomatis
set "VBS=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\BasrengAPI.vbs"
if exist "%VBS%" del "%VBS%"
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":8000" ^| findstr LISTENING') do taskkill /PID %%p /F >nul 2>nul
echo API otomatis dihapus dan API yang sedang berjalan dimatikan.
pause
