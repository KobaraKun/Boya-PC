@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Diagnostico de Boya.
echo Durante 15 segundos, SUBE Y BAJA EL VOLUMEN de Windows varias veces y pon una cancion.
echo Debes ver lineas con "audio" y "media". Si salen errores [boya], copialos.
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$p = Start-Process powershell.exe -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','ps\bridge.ps1' -NoNewWindow -PassThru; Start-Sleep 15; Stop-Process $p.Id -Force"
echo.
echo Fin. Si no salio ninguna linea con "audio", copia todo lo de arriba y mandamelo.
pause
