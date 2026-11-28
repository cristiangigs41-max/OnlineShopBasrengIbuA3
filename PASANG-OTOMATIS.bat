@echo off
title Pasang API Basreng agar menyala otomatis
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
if not exist node_modules call npm install

set "DIR=%~dp0"
if "%DIR:~-1%"=="\" set "DIR=%DIR:~0,-1%"
set "VBS=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\BasrengAPI.vbs"

> "%VBS%" echo Set s = CreateObject("WScript.Shell")
>> "%VBS%" echo s.CurrentDirectory = "%DIR%"
>> "%VBS%" echo s.Run "cmd /c node server\api.js >> api.log 2>&1", 0, False

echo API Basreng sekarang menyala otomatis setiap Windows dinyalakan (tanpa jendela).
echo Menyalakan sekarang juga...
wscript "%VBS%"
echo.
echo Selesai. Cek di browser: http://localhost:8000/api/health
echo Catatan: di XAMPP Control Panel klik Config lalu centang Autostart untuk MySQL.
echo Untuk membatalkan, jalankan HAPUS-OTOMATIS.bat
pause
exit /b

:nonode
echo Node.js belum terpasang. Unduh versi LTS di https://nodejs.org
pause
