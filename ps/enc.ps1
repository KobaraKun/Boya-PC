# Qué gráfica codifica el vídeo mientras Boya comparte la pantalla. Proceso aparte, solo vive mientras se comparte.
# Mira los motores de vídeo (codificar) de los procesos de Boya en los contadores de Windows y casa el adaptador (LUID) con su nombre en el registro.
param([string]$Proc = 'Boya', [int]$Interval = 2)
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
function Get-AdapterNames {
  $m = @{}; $seen = @{}
  foreach ($k in (Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\DirectX')) {
    $p = Get-ItemProperty -LiteralPath $k.PSPath
    if ($null -eq $p.AdapterLuid -or -not $p.Description) { continue }
    $v = [int64]$p.AdapterLuid
    # 4294967295 en decimal: en PowerShell 5.1, 0xFFFFFFFF es -1
    $id = ('luid_0x{0:x8}_0x{1:x8}' -f [int64](($v -shr 32) -band 4294967295), [int64]($v -band 4294967295))
    $ls = [int64]0; if ($null -ne $p.LastSeen) { $ls = [int64]$p.LastSeen }
    if (-not $m.ContainsKey($id) -or $ls -ge $seen[$id]) { $m[$id] = [string]$p.Description; $seen[$id] = $ls }
  }
  return $m
}
$names = Get-AdapterNames
[Console]::Out.WriteLine('{"type":"ready"}')
while ($true) {
  $o = [ordered]@{ type = 'enc'; name = $null; util = $null }
  $ids = @{}
  foreach ($x in (Get-Process -Name ($Proc -split ','))) { $ids[[string]$x.Id] = $true }
  $u = @{}
  $r = Get-Counter -Counter '\GPU Engine(*)\Utilization Percentage'
  if ($r) {
    foreach ($c in $r.CounterSamples) {
      # NVIDIA e Intel: VideoEncode · AMD: Video Codec
      if ($c.InstanceName -match '^pid_(\d+)_(luid_0x[0-9a-f]+_0x[0-9a-f]+)_.*engtype_video ?(encode|codec)') {
        $procId = $Matches[1]; $l = $Matches[2].ToLowerInvariant()
        if ($ids.ContainsKey($procId) -and $c.CookedValue -gt 0) { if (-not $u.ContainsKey($l)) { $u[$l] = 0.0 }; $u[$l] += $c.CookedValue }
      }
    }
  }
  $best = $null
  foreach ($k in @($u.Keys)) { if ($null -eq $best -or $u[$k] -gt $u[$best]) { $best = $k } }
  if ($best) {
    $o.util = [math]::Round([math]::Min(100, $u[$best]), 0)
    if ($names.ContainsKey($best)) { $o.name = $names[$best] }
  }
  [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress))
  Start-Sleep -Seconds $Interval
}
