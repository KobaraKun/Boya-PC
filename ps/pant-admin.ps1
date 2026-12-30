# Instala o quita el monitor virtual de la segunda pantalla. Lo lanza Boya con permiso de administrador (Windows pregunta antes).
#   -Modo poner | quitar      Codigo de salida: 0 bien, 1 fallo, 2 no se confirmo que se ve la pantalla (se ha quitado), 3 ya habia uno,
#   10 carpeta, 11 descarga, 12 no es el original, 13 firma, 14 Windows no lo instala, 15 no se ha quitado del todo, 16 no es de 64 bits
param([ValidateSet('poner', 'quitar', '')][string]$Modo = '')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
# Rutas de Windows preguntadas a Windows, no a las variables de entorno: esas las puede cambiar cualquier programa sin permiso.
$Win = [Environment]::GetFolderPath('Windows')
$Sys = [Environment]::SystemDirectory
$Pnp = Join-Path $Sys 'pnputil.exe'
$Dir = 'C:\VirtualDisplayDriver'   # el controlador la busca justo ahi
$Url = 'https://github.com/VirtualDrivers/Virtual-Display-Driver/releases/download/26.12.2/VirtualDisplayDriver-x64.Driver.Only.zip'
# Huellas de la version oficial 26.12.2. Si algo no coincide, no se instala. Para cambiar de version hay que cambiarlas a mano.
$Zip = 'cbd79708437d8b431343f602e48cc80806f6d0238930adaa5e0f5ca26c2f18ce'
$Sha = @{
  'MttVDD.cat' = '805d0798edd70b2f050c6b973dda6253869c373fe2f91d7cab8b4478b821ac81'
  'MttVDD.dll' = '829d0a97cc324e2588fcdbea84379dee8d2bc3ffc1b7ff88d212bbec0f08f7b8'
  'MttVDD.inf' = 'b663101a9f88c3d8587e9c2b1f054adcf18316b2a39ed9a7fd2fd30ecdbbb8f3'
}
# Tamanos que podra tener la pantalla, a 60 y 120 Hz (los mismos que SIZES en pant.js)
$Sizes = '2340x1080', '1950x900', '1560x720', '2400x1080', '2000x900', '1600x720', '1920x1200', '1600x1000', '1280x800', '1920x1080', '1600x900', '1280x720'
$script:Fail = 1
function Stop-With($code, $why) { $script:Fail = $code; throw $why }

function Get-Dev { @(Get-CimInstance Win32_PnPEntity -Filter "PNPClass='Display'" | Where-Object { $_.HardwareID -contains 'Root\MttVDD' }) }
function Get-Inf { @(Get-ChildItem (Join-Path $Win 'INF') -Filter 'oem*.inf' | Where-Object { Select-String -LiteralPath $_.FullName -Pattern 'Root\\MttVDD' -Quiet }) }

# Carpeta que solo pueden cambiar los administradores, creada ya asi para que nadie pueda colarse a medias. El controlador solo la lee.
function New-SafeDir {
  $acl = New-Object Security.AccessControl.DirectorySecurity
  $acl.SetSecurityDescriptorSddlForm('O:BAG:BAD:PAI(A;OICI;FA;;;BA)(A;OICI;FA;;;SY)(A;OICI;0x1200a9;;;BU)(A;OICI;0x1200a9;;;LS)(A;OICI;0x1200a9;;;S-1-5-84-0-0-0-0-0)')
  $null = [IO.Directory]::CreateDirectory($Dir, $acl)
}
function Remove-Dir { if ([IO.Directory]::Exists($Dir)) { if ([IO.File]::GetAttributes($Dir) -band [IO.FileAttributes]::ReparsePoint) { [IO.Directory]::Delete($Dir, $false) } else { [IO.Directory]::Delete($Dir, $true) } } }

# Si el PC se queda colgado antes de confirmar que se ve la pantalla, al reiniciar se quita solo.
$Net = 'Boya - quitar segunda pantalla'
function Set-Net {
  $f = Join-Path $Dir 'quitar.txt'
  [IO.File]::WriteAllText($f, @"
Get-CimInstance Win32_PnPEntity -Filter "PNPClass='Display'" | Where-Object { `$_.HardwareID -contains 'Root\MttVDD' } | ForEach-Object { & '$Pnp' /remove-device "`$(`$_.DeviceID)" }
Get-ChildItem '$(Join-Path $Win 'INF')' -Filter 'oem*.inf' | Where-Object { Select-String -LiteralPath `$_.FullName -Pattern 'Root\\MttVDD' -Quiet } | ForEach-Object { & '$Pnp' /delete-driver `$_.Name /uninstall /force }
Unregister-ScheduledTask -TaskName '$Net' -Confirm:`$false
"@)
  $a = New-ScheduledTaskAction -Execute (Join-Path $Sys 'WindowsPowerShell\v1.0\powershell.exe') -Argument "-NoProfile -Command `"& ([ScriptBlock]::Create([IO.File]::ReadAllText('$f')))`""
  $b = New-ScheduledTaskPrincipal -UserId 'S-1-5-18' -LogonType ServiceAccount -RunLevel Highest
  $o = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  $null = Register-ScheduledTask -TaskName $Net -Action $a -Trigger (New-ScheduledTaskTrigger -AtStartup) -Principal $b -Settings $o -Force
}
function Clear-Net { if (Get-ScheduledTask -TaskName $Net -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName $Net -Confirm:$false } }

function Remove-All {
  foreach ($d in Get-Dev) { & $Pnp /remove-device "$($d.DeviceID)" | Out-Null }
  foreach ($f in Get-Inf) { & $Pnp /delete-driver $f.Name /uninstall /force | Out-Null }
  Start-Sleep -Seconds 1
  try { Remove-Dir } catch {}
  try { Clear-Net } catch {}
  return ((Get-Dev).Count -eq 0 -and (Get-Inf).Count -eq 0)
}

# Sin respuesta (porque no ves nada) cuenta como que no.
function Ask-Seen { (New-Object -ComObject WScript.Shell).Popup("La segunda pantalla ya está instalada.`n`n¿Ves bien esta pantalla?`n`nSi no contestas en 40 segundos, se quita sola.", 40, 'Boya', 4 + 32 + 256 + 4096) -eq 6 }

function Get-Driver {
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $z = Join-Path $Dir 'vdd.zip'
    Invoke-WebRequest -Uri $Url -OutFile $z -UseBasicParsing -TimeoutSec 60
  } catch { Stop-With 11 'descarga' }
  if ((Get-FileHash -LiteralPath $z -Algorithm SHA256).Hash -ne $Zip) { Stop-With 12 'descarga distinta' }
  Expand-Archive -LiteralPath $z -DestinationPath $Dir -Force
  [IO.File]::Delete($z)
  foreach ($n in $Sha.Keys) { if ((Get-FileHash -LiteralPath (Join-Path $Dir $n) -Algorithm SHA256).Hash -ne $Sha[$n]) { Stop-With 12 $n } }
  foreach ($n in 'MttVDD.cat', 'MttVDD.dll') {
    $s = Get-AuthenticodeSignature -LiteralPath (Join-Path $Dir $n)
    if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch '(^|, )O=SignPath Foundation(,|$)') { Stop-With 13 $n }
  }
  $x = Join-Path $Dir 'vdd_settings.xml'
  $rs = foreach ($r in $Sizes) { $p = $r.Split('x'); "        <resolution><width>$($p[0])</width><height>$($p[1])</height><refresh_rate>60</refresh_rate></resolution>" }
  $t = [IO.File]::ReadAllText($x)
  $t = [regex]::Replace($t, '(?s)<global>.*?</global>', "<global>`r`n        <g_refresh_rate>60</g_refresh_rate>`r`n        <g_refresh_rate>120</g_refresh_rate>`r`n    </global>")
  $t = [regex]::Replace($t, '(?s)<resolutions>.*?</resolutions>', "<resolutions>`r`n$($rs -join "`r`n")`r`n    </resolutions>")
  $t = $t.Replace('<SendLogsThroughPipe>true<', '<SendLogsThroughPipe>false<')
  [IO.File]::WriteAllText($x, $t, (New-Object Text.UTF8Encoding($false)))
}

function Install-All {
  try { Remove-Dir; New-SafeDir } catch { Stop-With 10 'carpeta' }
  Get-Driver
  try { Checkpoint-Computer -Description 'Antes de la segunda pantalla de Boya' -RestorePointType DEVICE_DRIVER_INSTALL -WarningAction SilentlyContinue } catch {}
  Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'pant-inst.cs'), [Text.Encoding]::UTF8))
  Set-Net
  $r = [BoyaInst]::Install((Join-Path $Dir 'MttVDD.inf'))
  if ($r -ne 'ok' -and $r -ne 'reiniciar') { Stop-With 14 $r }
  Start-Sleep -Seconds 3
}

if ($Modo) {
  if ([IntPtr]::Size -ne 8 -or [Environment]::GetEnvironmentVariable('PROCESSOR_ARCHITECTURE', 'Machine') -ne 'AMD64') { exit 16 }
  if ($Modo -eq 'quitar') { try { if (Remove-All) { exit 0 } } catch {}; exit 15 }
  if ((Get-Dev).Count -or (Get-Inf).Count) { exit 3 }
  try { Install-All; if (Ask-Seen) { Clear-Net; exit 0 }; $null = Remove-All; exit 2 }
  catch { try { $null = Remove-All } catch {}; exit $script:Fail }
}
