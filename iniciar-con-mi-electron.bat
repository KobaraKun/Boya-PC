@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "ELEC="
if exist "node_modules\electron\dist\electron.exe" set "ELEC=node_modules\electron\dist\electron.exe"
if not defined ELEC (
  echo Arrastra aqui el archivo electron.exe y pulsa Enter:
  set /p "ELEC="
)
set "ELEC=%ELEC:"=%"
if not exist "%ELEC%" (
  echo No encuentro ese archivo: %ELEC%
  pause
  exit /b 1
)
echo Iniciando Boya... ^(la isla aparece arriba, centrada^)
"%ELEC%" "%~dp0."
echo.
echo Boya se ha cerrado. Si no lo esperabas, copia el texto de arriba.
pause
