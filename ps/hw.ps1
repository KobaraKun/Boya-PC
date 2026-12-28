# Lectura de GPU y temperaturas para Boya (proceso aparte: si falla, el resto de Boya no se entera).
# Cada <intervalo> segundos escribe una línea JSON {"type":"hw",...}. Sin drivers ni permisos de administrador:
#  · GPU NVIDIA: nvidia-smi (viene con el driver)  · uso de GPU de cualquier marca: contadores de Windows
#  · temperatura: zonas térmicas ACPI de Windows (no todos los portátiles las exponen)  · frecuencia de CPU: contador de Windows
param([int]$Interval = 2)
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
function Log($m) { [Console]::Error.WriteLine("[boya-hw] $m") }
$nv = $null
foreach ($p in @("$env:SystemRoot\System32\nvidia-smi.exe", "$env:ProgramFiles\NVIDIA Corporation\NVSMI\nvidia-smi.exe")) { if (Test-Path $p) { $nv = $p; break } }
function Num($s) { $d = 0.0; if ([double]::TryParse(([string]$s).Trim(), [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$d)) { return [math]::Round($d, 1) } return $null }

# ---- Varias gráficas (integrada + dedicada): nombre y tipo desde Windows; uso por adaptador desde los contadores ----
$script:vcNames = $null
function Get-GpuNames {
  if ($null -ne $script:vcNames) { return $script:vcNames }
  $l = @()
  try {
    foreach ($v in (Get-CimInstance Win32_VideoController -ErrorAction Stop)) {
      $n = ([string]$v.Name).Trim()
      if ($n -and $n -notmatch 'Microsoft|Remote|Virtual|Parsec|Basic|Meta |DisplayLink|Indirect') { $l += $n }
    }
  } catch { }
  $script:vcNames = @($l | Select-Object -Unique)
  return $script:vcNames
}
function Test-Dedicated([string]$n) {
  if ($n -match 'NVIDIA|GeForce|RTX|GTX|Quadro') { return $true }
  if ($n -match 'Radeon\s+(RX|Pro|R[579]|HD|Vega\s*\d{2})|Radeon\(TM\)\s+(RX|Pro)') { return $true }
  if ($n -match 'Intel.*Arc') { return $true }
  return $false
}
# {luid -> @{ util; ded }}
function Get-LuidStats {
  $m = @{}
  try {
    foreach ($c in (Get-Counter -Counter '\GPU Engine(*engtype_3D)\Utilization Percentage' -ErrorAction Stop).CounterSamples) {
      if ($c.InstanceName -match '(luid_0x[0-9a-fA-F]+_0x[0-9a-fA-F]+)') { $k = $Matches[1]; if (-not $m.ContainsKey($k)) { $m[$k] = @{ util = 0.0; ded = 0.0 } }; $m[$k].util += $c.CookedValue }
    }
  } catch { }
  try {
    foreach ($c in (Get-Counter -Counter '\GPU Adapter Memory(*)\Dedicated Usage' -ErrorAction Stop).CounterSamples) {
      if ($c.InstanceName -match '(luid_0x[0-9a-fA-F]+_0x[0-9a-fA-F]+)') { $k = $Matches[1]; if (-not $m.ContainsKey($k)) { $m[$k] = @{ util = 0.0; ded = 0.0 } }; $m[$k].ded = [double]$c.CookedValue }
    }
  } catch { }
  return $m
}
function Build-Gpus($nvGpu, $luids) {
  $names = @(Get-GpuNames)
  $out = @()
  $rest = @($luids.Keys | ForEach-Object { $_ })
  if ($nvGpu) {
    # la NVIDIA es la que mide nvidia-smi; su adaptador, el de memoria dedicada más parecida a la que dice nvidia-smi
    $want = [double]$nvGpu.memUsed * 1MB; $best = $null; $bd = [double]::MaxValue
    foreach ($k in $rest) { $d = [math]::Abs($luids[$k].ded - $want); if ($d -lt $bd) { $bd = $d; $best = $k } }
    if ($best) { $rest = @($rest | Where-Object { $_ -ne $best }) }
    $out += [ordered]@{ name = $nvGpu.name; kind = 'dedicated'; util = $nvGpu.util; temp = $nvGpu.temp; memUsed = $nvGpu.memUsed; memTotal = $nvGpu.memTotal }
    $names = @($names | Where-Object { $_ -ne $nvGpu.name -and $_ -notmatch 'NVIDIA|GeForce' })
  }
  if ($names.Count -eq 1) {
    $u = 0.0; foreach ($k in $rest) { $u += $luids[$k].util }
    $out += [ordered]@{ name = $names[0]; kind = $(if (Test-Dedicated $names[0]) { 'dedicated' } else { 'integrated' }); util = [math]::Round([math]::Min(100, $u), 0); temp = $null; memUsed = $null; memTotal = $null }
  } elseif ($names.Count -ge 2) {
    # sin forma segura de casar nombres y adaptadores: los de más memoria dedicada en uso se asignan a las gráficas dedicadas
    $ordK = @($rest | Sort-Object { $luids[$_].ded } -Descending)
    $ordN = @($names | Sort-Object { if (Test-Dedicated $_) { 0 } else { 1 } })
    for ($i = 0; $i -lt $ordN.Count; $i++) {
      $u = $null; if ($i -lt $ordK.Count) { $u = [math]::Round([math]::Min(100, $luids[$ordK[$i]].util), 0) }
      $out += [ordered]@{ name = $ordN[$i]; kind = $(if (Test-Dedicated $ordN[$i]) { 'dedicated' } else { 'integrated' }); util = $u; temp = $null; memUsed = $null; memTotal = $null }
    }
  }
  return $out
}

[Console]::Out.WriteLine('{"type":"ready"}')
$first = $true
while ($true) {
  $o = [ordered]@{ type = 'hw'; partial = $false; gpu = $null; gpus = @(); net = $null; gpuUtil = $null; temp = $null; mhz = $null }
  try {
    if ($nv) {
      $l = (& $nv --query-gpu=name,temperature.gpu,utilization.gpu,memory.used,memory.total,power.draw,fan.speed,clocks.gr --format=csv,noheader,nounits 2>$null | Select-Object -First 1)
      if ($l) {
        $f = ([string]$l) -split ','
        if ($f.Count -ge 8) { $o.gpu = [ordered]@{ name = $f[0].Trim(); temp = (Num $f[1]); util = (Num $f[2]); memUsed = (Num $f[3]); memTotal = (Num $f[4]); power = (Num $f[5]); fan = (Num $f[6]); mhz = (Num $f[7]) } }
      }
    }
  } catch { Log "nvidia-smi: $_" }
  # los contadores de Windows tardan varios segundos: lo de la NVIDIA, que es inmediato, se manda ya la primera vez
  if ($first) { $first = $false; if ($o.gpu) { try { $o.partial = $true; [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 4)) } catch { }; $o.partial = $false } }
  try {
    $s = (Get-Counter -Counter '\GPU Engine(*engtype_3D)\Utilization Percentage' -ErrorAction Stop).CounterSamples
    if ($s) { $sum = ($s | Measure-Object -Property CookedValue -Sum).Sum; $o.gpuUtil = [math]::Round([math]::Min(100, $sum), 0) }
  } catch { }
  try { $o.gpus = @(Build-Gpus $o.gpu (Get-LuidStats)) } catch { Log "gpus: $_" }
  try {
    # Velocidad de red: suma de las tarjetas reales (sin filtros ni adaptadores virtuales, que repetirían los mismos bytes)
    $rx = 0.0; $tx = 0.0
    foreach ($c in (Get-Counter -Counter '\Network Interface(*)\Bytes Received/sec', '\Network Interface(*)\Bytes Sent/sec' -ErrorAction Stop).CounterSamples) {
      if ($c.InstanceName -match 'isatap|Loopback|Teredo|6to4|Pseudo|vEthernet|VirtualBox|VMware|Bluetooth|WAN Miniport|Hyper-V|Tunnel|Filter|Scheduler|Npcap|Driver|WFP|QoS|Lightweight') { continue }
      if ($c.Path -match 'received') { $rx += $c.CookedValue } else { $tx += $c.CookedValue }
    }
    $o.net = [ordered]@{ rx = [math]::Round($rx); tx = [math]::Round($tx) }
  } catch { }
  try {
    $t = (Get-Counter -Counter '\Thermal Zone Information(*)\Temperature' -ErrorAction Stop).CounterSamples | ForEach-Object { $_.CookedValue - 273.15 } | Where-Object { $_ -gt 1 -and $_ -lt 130 }
    if ($t) { $o.temp = [math]::Round(($t | Measure-Object -Maximum).Maximum, 0) }
  } catch { }
  try {
    $fq = (Get-Counter -Counter '\Processor Information(_Total)\Processor Frequency' -ErrorAction Stop).CounterSamples[0].CookedValue
    if ($fq -gt 0) { $o.mhz = [math]::Round($fq, 0) }
  } catch { }
  try { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 4)) } catch { Log "salida: $_" }
  Start-Sleep -Seconds $Interval
}
