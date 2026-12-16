@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo No se encuentra Node.js. Instalalo desde https://nodejs.org ^(version LTS^), reinicia el PC y vuelve a probar.
  pause
  exit /b 1
)
if not exist node_modules\electron\dist\electron.exe (
  if not exist node_modules\electron\install.js (
    echo Instalando dependencias...
    call npm install
  )
  echo Descargando Electron ^(unos 100 MB, puede tardar un par de minutos^)...
  node node_modules\electron\install.js
  if not exist node_modules\electron\dist\electron.exe (
    echo.
    echo Reintentando con otro servidor...
    set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
    node node_modules\electron\install.js
  )
  if not exist node_modules\electron\dist\electron.exe (
    echo.
    echo No se pudo descargar Electron. Copia el error de arriba y mandamelo.
    pause
    exit /b 1
  )
)
echo Iniciando Boya... ^(la isla aparece arriba, centrada^)
call npx electron .
echo.
echo Boya se ha cerrado. Si no lo esperabas, copia el texto de arriba.
pause
