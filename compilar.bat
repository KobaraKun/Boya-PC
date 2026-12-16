@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   Boya: crear el .exe (instalador)
echo ============================================
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo No se encuentra Node.js. Instalalo desde https://nodejs.org ^(version LTS^), reinicia el PC y vuelve a probar.
  pause
  exit /b 1
)
echo Cierra Boya antes de seguir ^(icono de la bandeja ^> Salir^).
pause
if not exist node_modules\electron-builder (
  echo Instalando dependencias ^(la primera vez tarda unos minutos^)...
  call npm install
  if errorlevel 1 goto fallo
)
echo.
echo Creando el instalador... ^(descarga unas herramientas la primera vez^)
call npm run dist
if errorlevel 1 goto fallo
echo.
echo ============================================
echo   Listo. Tu instalador esta en la carpeta "dist":
dir /b dist\*.exe
echo ============================================
start "" dist
pause
exit /b 0
:fallo
echo.
echo Ha fallado. Copia el texto de arriba y mandamelo para arreglarlo.
echo Si el fallo es de descarga, prueba la version portable: npm run dist:portable
pause
exit /b 1
