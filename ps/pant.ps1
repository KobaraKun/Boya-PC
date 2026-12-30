# Segunda pantalla: enciende y apaga el monitor virtual (sin administrador). Lo lanza Boya solo mientras hace falta.
# Ordenes por stdin:  on <izq|der> <ancho>x<alto>x<hz>[,...]  |  off        Contesta una linea JSON por orden.
# Si Boya se cierra o se cuelga se acaba la entrada, y la pantalla se apaga sola.
param([string]$Cs = '')
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = $utf8
[Console]::InputEncoding = $utf8
if (-not $Cs) { $Cs = Join-Path $PSScriptRoot 'pant.cs' }
function Out-Json($o) { [Console]::Out.WriteLine((ConvertTo-Json $o -Compress)); [Console]::Out.Flush() }
try { Add-Type -TypeDefinition ([IO.File]::ReadAllText($Cs, [Text.Encoding]::UTF8)) }
catch { Out-Json @{ t = 'error'; m = "$($_.Exception.Message)" }; exit 1 }
Out-Json @{ t = 'ready' }
$used = $false
function Set-On($side, $list) {
  if (-not [BoyaPant]::On()) { return @{ t = 'on'; ok = $false; m = [BoyaPant]::Last } }
  $how = [BoyaPant]::Last
  for ($i = 0; $i -lt 40 -and [BoyaPant]::Where() -eq ''; $i++) { Start-Sleep -Milliseconds 50 }
  $done = $false
  foreach ($s in $list) { $p = $s.Split('x'); if ([BoyaPant]::Set([int]$p[0], [int]$p[1], [int]$p[2], $side -eq 'izq')) { $done = $true; break } }
  $r = [BoyaPant]::Rect()
  if (-not $done -or $r -eq '') { $m = [BoyaPant]::Last; $null = [BoyaPant]::Off(); return @{ t = 'on'; ok = $false; m = $m } }
  $v = $r.Split(' ')
  return @{ t = 'on'; ok = $true; m = $how; x = [int]$v[0]; y = [int]$v[1]; w = [int]$v[2]; h = [int]$v[3]; hz = [int]$v[4] }
}
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    if ($line -cmatch '^on (izq|der) (\d{3,4}x\d{3,4}x\d{2,3}(?:,\d{3,4}x\d{3,4}x\d{2,3}){0,7})$') { $used = $true; $side = $Matches[1]; $sizes = $Matches[2].Split(','); Out-Json (Set-On $side $sizes) }
    elseif ($line -ceq 'off') { $k = [BoyaPant]::Off(); if ($k) { $used = $false }; Out-Json @{ t = 'off'; ok = $k; m = [BoyaPant]::Last } }
    else { Out-Json @{ t = 'error'; m = 'orden' } }
  } catch { Out-Json @{ t = 'error'; m = "$($_.Exception.Message)" } }
}
# Con el PC bloqueado Windows no deja cambiar las pantallas: se insiste hasta que se pueda.
for ($i = 0; $used -and $i -lt 1800; $i++) { try { if ([BoyaPant]::Off()) { break } } catch {}; Start-Sleep -Seconds 2 }
