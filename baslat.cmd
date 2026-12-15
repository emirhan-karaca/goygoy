@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Goygoy — WhatsApp Yil Ozeti

where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo [Hata] Node.js bulunamadi.
  echo Lutfen Node.js 20+ surumunu https://nodejs.org adresinden kurup tekrar calistir.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\@whiskeysockets\baileys\package.json" set NEED_INSTALL=1
if not exist "node_modules\qrcode\package.json" set NEED_INSTALL=1
if defined NEED_INSTALL (
  echo.
  echo Goygoy bagimliliklari ilk kez kuruluyor...
  call npm install --omit=dev --no-fund
  if errorlevel 1 (
    echo.
    echo [Hata] Bagimlilik kurulumu basarisiz oldu. Internet baglantini kontrol et.
    echo.
    pause
    exit /b 1
  )
)

echo.
echo Goygoy baslatiliyor ve tarayici aciliyor...
node bridge\server.mjs
if errorlevel 1 (
  echo.
  echo [Hata] Goygoy beklenmedik sekilde kapandi.
  echo.
  pause
)
endlocal
