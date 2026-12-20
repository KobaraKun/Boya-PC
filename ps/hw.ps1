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
[Console]::Out.WriteLine('{"type":"ready"}')
while ($true) {
  $o = [ordered]@{ type = 'hw'; gpu = $null; gpuUtil = $null; temp = $null; mhz = $null }
  try {
    if ($nv) {
      $l = (& $nv --query-gpu=name,temperature.gpu,utilization.gpu,memory.used,memory.total,power.draw,fan.speed,clocks.gr --format=csv,noheader,nounits 2>$null | Select-Object -First 1)
      if ($l) {
        $f = ([string]$l) -split ','
        if ($f.Count -ge 8) { $o.gpu = [ordered]@{ name = $f[0].Trim(); temp = (Num $f[1]); util = (Num $f[2]); memUsed = (Num $f[3]); memTotal = (Num $f[4]); power = (Num $f[5]); fan = (Num $f[6]); mhz = (Num $f[7]) } }
      }
    }
  } catch { Log "nvidia-smi: $_" }
  try {
    $s = (Get-Counter -Counter '\GPU Engine(*engtype_3D)\Utilization Percentage' -ErrorAction Stop).CounterSamples
    if ($s) { $sum = ($s | Measure-Object -Property CookedValue -Sum).Sum; $o.gpuUtil = [math]::Round([math]::Min(100, $sum), 0) }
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
