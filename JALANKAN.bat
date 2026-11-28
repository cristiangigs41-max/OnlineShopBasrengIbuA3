@echo off
title Basreng Ibu A3
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto nonode

if not exist node_modules (
  echo Memasang dependensi, tunggu sebentar...
  call npm install
)

echo.
echo === Mengecek MySQL XAMPP dan database ===
call npm run cek
echo.
echo API Node ikut menyala otomatis, tidak perlu jendela terpisah.
echo Biarkan jendela ini tetap terbuka selama web dipakai. Tekan Ctrl+C untuk berhenti.
echo.

start "" cmd /c "timeout /t 5 /nobreak >nul & start http://localhost:5173"
call npm run dev -- --port 5173 --strictPort
pause
exit /b

:nonode
echo Node.js belum terpasang. Unduh versi LTS di https://nodejs.org lalu jalankan file ini lagi.
pause
