# Puente Windows <-> Boya.
# Lee la sesion multimedia del sistema (SMTC) y el volumen maestro (Core Audio)
# y lo emite como JSON por lineas. Recibe ordenes por stdin.
$ErrorActionPreference = 'Continue'
$script:seen = @{}
function Log($m) {
  $k = [string]$m
  if ($script:seen[$k]) { return }
  $script:seen[$k] = $true
  [Console]::Error.WriteLine("[boya] $k")
  try { Add-Content -Path (Join-Path $env:TEMP 'boya-bridge.log') -Value ("{0} {1}" -f (Get-Date -Format s), $k) } catch {}
}
Log "bridge v9 iniciado (PowerShell $($PSVersionTable.PSVersion))"

[System.Threading.Thread]::CurrentThread.CurrentCulture = [System.Globalization.CultureInfo]::InvariantCulture
$utf8 = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = $utf8
[Console]::InputEncoding = $utf8

try { Add-Type -AssemblyName System.Runtime.WindowsRuntime } catch { Log "WinRT: $_" }
try { Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Collections.Concurrent;
using System.Threading;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
  int j();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int k(); int l(); int m(); int n();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
  int GetMute(out bool pbMute);
}
[StructLayout(LayoutKind.Sequential)]
struct PROPERTYKEY { public Guid fmtid; public int pid; }
[Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPropertyStore {
  int GetCount(out int cProps);
  int GetAt(int iProp, out PROPERTYKEY pkey);
  int GetValue(ref PROPERTYKEY key, IntPtr pv);
  int SetValue(IntPtr key, IntPtr pv);
  int Commit();
}
[Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceCollection {
  int GetCount(out int n);
  int Item(int i, out IMMDevice dev);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref System.Guid id, int clsCtx, int activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object aev);
  int OpenPropertyStore(int access, out IPropertyStore props);
  int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
  int GetState(out int state);
}
[Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPolicyConfig {
  int GetMixFormat(IntPtr a, IntPtr b);
  int GetDeviceFormat(IntPtr a, int b, IntPtr c);
  int ResetDeviceFormat(IntPtr a);
  int SetDeviceFormat(IntPtr a, IntPtr b, IntPtr c);
  int GetProcessingPeriod(IntPtr a, int b, IntPtr c, IntPtr d);
  int SetProcessingPeriod(IntPtr a, IntPtr b);
  int GetShareMode(IntPtr a, IntPtr b);
  int SetShareMode(IntPtr a, IntPtr b);
  int GetPropertyValue(IntPtr a, int b, IntPtr c, IntPtr d);
  int SetPropertyValue(IntPtr a, int b, IntPtr c, IntPtr d);
  int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string deviceId, int role);
  int SetEndpointVisibility(IntPtr a, int b);
}
[ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")] class PolicyConfigClient { }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }

[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionManager2 {
  int GetAudioSessionControl(IntPtr a, int b, IntPtr c);
  int GetSimpleAudioVolume(IntPtr a, int b, IntPtr c);
  int GetSessionEnumerator(out IAudioSessionEnumerator e);
}
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionEnumerator {
  int GetCount(out int n);
  int GetSession(int i, [MarshalAs(UnmanagedType.IUnknown)] out object ctl);
}
[Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl2 {
  int GetState(out int s);
  int GetDisplayName(IntPtr n);
  int SetDisplayName(IntPtr a, IntPtr b);
  int GetIconPath(IntPtr a);
  int SetIconPath(IntPtr a, IntPtr b);
  int GetGroupingParam(IntPtr g);
  int SetGroupingParam(IntPtr a, IntPtr b);
  int RegisterAudioSessionNotification(IntPtr a);
  int UnregisterAudioSessionNotification(IntPtr a);
  int GetSessionIdentifier(IntPtr id);
  int GetSessionInstanceIdentifier(IntPtr id);
  int GetProcessId(out uint pid);
  int IsSystemSoundsSession();
  int SetDuckingPreference([MarshalAs(UnmanagedType.Bool)] bool b);
}
[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISimpleAudioVolume {
  int SetMasterVolume(float f, ref Guid ctx);
  int GetMasterVolume(out float f);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid ctx);
  int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
}

public class Audio {
  static IAudioEndpointVolume Vol() {
    var e = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;
    IMMDevice dev = null;
    Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out dev));
    object o = null;
    var id = typeof(IAudioEndpointVolume).GUID;
    Marshal.ThrowExceptionForHR(dev.Activate(ref id, 23, 0, out o));
    return (IAudioEndpointVolume)o;
  }
  public static float GetVolume() { float v = -1; Marshal.ThrowExceptionForHR(Vol().GetMasterVolumeLevelScalar(out v)); return v; }
  public static void SetVolume(float v) { Marshal.ThrowExceptionForHR(Vol().SetMasterVolumeLevelScalar(v, Guid.Empty)); }
  [DllImport("ole32.dll")] static extern int PropVariantClear(IntPtr pv);
  public static string[] ListDevices() {
    var e = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;
    IMMDeviceCollection col = null;
    Marshal.ThrowExceptionForHR(e.EnumAudioEndpoints(0, 1, out col));
    int n = 0;
    Marshal.ThrowExceptionForHR(col.GetCount(out n));
    var res = new string[n];
    for (int i = 0; i < n; i++) {
      IMMDevice d = null;
      Marshal.ThrowExceptionForHR(col.Item(i, out d));
      string id = null;
      Marshal.ThrowExceptionForHR(d.GetId(out id));
      string name = id;
      try {
        IPropertyStore ps = null;
        if (d.OpenPropertyStore(0, out ps) == 0 && ps != null) {
          var key = new PROPERTYKEY();
          key.fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0");
          key.pid = 14;
          IntPtr pv = Marshal.AllocCoTaskMem(32);
          for (int b = 0; b < 32; b++) Marshal.WriteByte(pv, b, 0);
          if (ps.GetValue(ref key, pv) == 0) {
            short vt = Marshal.ReadInt16(pv);
            if (vt == 31) {
              IntPtr sp = Marshal.ReadIntPtr(pv, 8);
              string nm = Marshal.PtrToStringUni(sp);
              if (!string.IsNullOrEmpty(nm)) name = nm;
            }
            PropVariantClear(pv);
          }
          Marshal.FreeCoTaskMem(pv);
        }
      } catch (Exception) { }
      res[i] = id + "\t" + name;
    }
    return res;
  }
  static IAudioSessionEnumerator Sessions() {
    var e = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;
    IMMDevice dev = null;
    Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out dev));
    object o = null;
    var id = new Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F");
    Marshal.ThrowExceptionForHR(dev.Activate(ref id, 23, 0, out o));
    var mgr = (IAudioSessionManager2)o;
    IAudioSessionEnumerator en = null;
    Marshal.ThrowExceptionForHR(mgr.GetSessionEnumerator(out en));
    return en;
  }
  public static string Raw = "";
  // pid 0 = sonidos del sistema. Se fía del PID real: si Windows da un PID, es una app (no se fusiona con el sistema).
  static uint SessionPid(IAudioSessionControl2 c) {
    uint pid = 0;
    int sys = c.IsSystemSoundsSession();
    int hr = c.GetProcessId(out pid);
    if (Raw.Length < 600) Raw += " [pid=" + pid + " sys=" + sys + " hr=" + hr + "]";
    return pid;
  }
  // "pid<TAB>volumen<TAB>mute<TAB>estado" por sesion (estado: 0 inactiva, 1 activa)
  public static string Dbg = "";
  public static string[] ListApps() {
    var en = Sessions();
    int n = 0, expired = 0;
    Raw = "";
    Marshal.ThrowExceptionForHR(en.GetCount(out n));
    var res = new System.Collections.Generic.List<string>();
    for (int i = 0; i < n; i++) {
      object o = null;
      if (en.GetSession(i, out o) != 0 || o == null) continue;
      var c2 = (IAudioSessionControl2)o;
      var vol = (ISimpleAudioVolume)o;
      int st = 0;
      c2.GetState(out st);
      if (st == 2) { expired++; continue; }
      float v = 0; bool m = false;
      vol.GetMasterVolume(out v);
      vol.GetMute(out m);
      res.Add(SessionPid(c2).ToString() + "\t" + v.ToString(System.Globalization.CultureInfo.InvariantCulture) + "\t" + (m ? "1" : "0") + "\t" + st.ToString());
    }
    Dbg = "sesiones=" + n + " expiradas=" + expired + Raw;
    return res.ToArray();
  }
  public static void SetAppVolume(uint pid, float v) {
    Raw = "";
    var en = Sessions();
    int n = 0;
    en.GetCount(out n);
    for (int i = 0; i < n; i++) {
      object o = null;
      if (en.GetSession(i, out o) != 0 || o == null) continue;
      if (SessionPid((IAudioSessionControl2)o) != pid) continue;
      var ctx = Guid.Empty;
      ((ISimpleAudioVolume)o).SetMasterVolume(v, ref ctx);
    }
  }
  public static void SetAppMute(uint pid, bool m) {
    var en = Sessions();
    int n = 0;
    en.GetCount(out n);
    for (int i = 0; i < n; i++) {
      object o = null;
      if (en.GetSession(i, out o) != 0 || o == null) continue;
      if (SessionPid((IAudioSessionControl2)o) != pid) continue;
      var ctx = Guid.Empty;
      ((ISimpleAudioVolume)o).SetMute(m, ref ctx);
    }
  }
  public static string GetDefaultId() {
    var e = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;
    IMMDevice dev = null;
    Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out dev));
    string id = null;
    Marshal.ThrowExceptionForHR(dev.GetId(out id));
    return id;
  }
  public static void SetDefault(string id) {
    var pc = (IPolicyConfig)new PolicyConfigClient();
    for (int role = 0; role < 3; role++) Marshal.ThrowExceptionForHR(pc.SetDefaultEndpoint(id, role));
  }
  public static bool GetMute() { bool m = false; Marshal.ThrowExceptionForHR(Vol().GetMute(out m)); return m; }
  public static void SetMute(bool m) { Marshal.ThrowExceptionForHR(Vol().SetMute(m, Guid.Empty)); }
}

public class Cmd {
  static ConcurrentQueue<string> Q = new ConcurrentQueue<string>();
  public static void Start() {
    var t = new Thread(delegate() { string l; while ((l = Console.In.ReadLine()) != null) Q.Enqueue(l); });
    t.IsBackground = true; t.Start();
  }
  public static string Next() { string s; return Q.TryDequeue(out s) ? s : null; }
  public static bool Pending() { return !Q.IsEmpty; }
}
'@ } catch { Log "Add-Type (audio): $_" }
try { [Cmd]::Start() } catch { Log "Cmd: $_" }


# --- Ayudas WinRT ---
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) {
  $task = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
  $task.Wait(-1) | Out-Null
  $task.Result
}
$asStreamForRead = ([System.IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1 })[0]
$tMgr   = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$tProps = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
$tStrm  = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
try { $mgr = Await ($tMgr::RequestAsync()) $tMgr } catch { Log "SMTC: $_" }

function Get-DevicesReg {
  $base = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\Render'
  $list = @()
  foreach ($k in (Get-ChildItem $base)) {
    $st = (Get-ItemProperty -LiteralPath $k.PSPath).DeviceState
    if ($st -ne 1) { continue }
    $pr = Get-ItemProperty -LiteralPath ($k.PSPath + '\Properties')
    $n1 = $pr.'{a45c254e-df1c-4efd-8020-67d146a850e0},2'
    $n2 = $pr.'{b3f8fa53-0004-438e-9003-51a46e139bfc},6'
    if ($n1 -and $n2) { $name = "$n1 ($n2)" } elseif ($n1) { $name = [string]$n1 } else { $name = $k.PSChildName }
    $list += @{ id = ('{0.0.0.00000000}.' + $k.PSChildName); name = [string]$name }
  }
  return ,$list
}

function Get-Devices {
  $list = @()
  try {
    foreach ($l in [Audio]::ListDevices()) {
      $p = $l -split "`t", 2
      $list += @{ id = $p[0]; name = $p[1] }
    }
    if ($list.Count -gt 0) { Log "dispositivos: $($list.Count) encontrados (COM)"; return ,$list }
    Log 'dispositivos: COM no devolvio ninguno'
  } catch { Log "dispositivos COM: $_" }
  try {
    $list = @(Get-DevicesReg)
    Log "dispositivos: $($list.Count) encontrados (registro)"
  } catch { Log "dispositivos registro: $_" }
  return ,$list
}

$SysName = 'Sonidos del sistema'
function Get-Apps {
  $by = @{}
  foreach ($l in [Audio]::ListApps()) {
    $p = $l -split "`t"
    $procId = [int]$p[0]
    $vol = [double]::Parse($p[1], [System.Globalization.CultureInfo]::InvariantCulture)
    $mute = ($p[2] -eq '1')
    $act = ($p[3] -eq '1')
    if ($procId -eq 0) { $name = $SysName }
    else { try { $name = (Get-Process -Id $procId -ErrorAction Stop).ProcessName } catch { $name = "App $procId" } }
    if ($name -eq 'audiodg') { $name = $SysName }  # Windows da el PID del motor de audio a los sonidos del sistema
    $exe = ''
    if ($name -ne $SysName -and $procId -ne 0) { try { $exe = [string](Get-Process -Id $procId -ErrorAction Stop).Path } catch {} }
    if (-not $by.ContainsKey($name)) { $by[$name] = @{ name = $name; vol = $vol; mute = $mute; active = $act; path = $exe } }
    else {
      $e = $by[$name]
      if (-not $e.path -and $exe) { $e.path = $exe }
      if ($vol -gt $e.vol) { $e.vol = $vol }
      $e.mute = ($e.mute -and $mute)
      $e.active = ($e.active -or $act)
    }
  }
  Log ("apps: " + [Audio]::Dbg + ' | mostradas: ' + (($by.Keys | Sort-Object) -join ', '))
  $out = @()
  foreach ($k in ($by.Keys | Sort-Object)) {
    $e = $by[$k]
    $out += @{ name = [string]$e.name; vol = [Math]::Round($e.vol, 2); mute = [bool]$e.mute; active = [bool]$e.active; path = [string]$e.path }
  }
  return ,$out
}
function Get-AppPids($name) {
  if ($name -eq $SysName) { return @(0) + @(Get-Process -Name audiodg -ErrorAction SilentlyContinue | ForEach-Object { $_.Id }) }
  if ($name -match '^App (\d+)$') { return @([int]$Matches[1]) }
  return @(Get-Process -Name $name -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
}

function Get-Bright {
  try {
    $b = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1
    if ($null -eq $b) { return $null }
    return [int]$b.CurrentBrightness
  } catch { return $null }
}
$script:bMethods = $null
function Set-Bright($pct) {
  # Se guarda el objeto WMI: buscarlo cada vez es lo que hacía lento el brillo
  if ($null -eq $script:bMethods) {
    $script:bMethods = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop | Select-Object -First 1
  }
  try {
    Invoke-CimMethod -InputObject $script:bMethods -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]1; Brightness = [byte]$pct } -ErrorAction Stop | Out-Null
  } catch { $script:bMethods = $null; throw }
}

function Emit($obj) {
  [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress -Depth 4))
}

# Que reproductor se ensena. Windows marca uno como actual, pero puede ser uno en pausa mientras suena otro:
# manda el que suena; si no suena ninguno, el ultimo ensenado (para que pausa y seguir vayan siempre al mismo).
$script:lastApp = ''
$script:lastSessSig = ''
function Get-Session {
  $cur = $mgr.GetCurrentSession()
  try {
    $all = @(); $sig = @()
    foreach ($x in $mgr.GetSessions()) {
      $a = [string]$x.SourceAppUserModelId
      $st = [string]$x.GetPlaybackInfo().PlaybackStatus
      $all += @{ s = $x; app = $a; on = ($st -eq 'Playing') }
      $sig += "$a=$st"
    }
    $sig = $sig -join ' | '
    if ($sig -ne $script:lastSessSig) { $script:lastSessSig = $sig; Log "reproductores: $sig" }
    $ca = if ($cur) { [string]$cur.SourceAppUserModelId } else { '' }
    $pick = $null
    foreach ($want in @($ca, $script:lastApp)) { if (-not $pick -and $want) { foreach ($i in $all) { if (-not $pick -and $i.on -and $i.app -eq $want) { $pick = $i } } } }
    if (-not $pick) { foreach ($i in $all) { if (-not $pick -and $i.on) { $pick = $i } } }
    if (-not $pick -and $script:lastApp) { foreach ($i in $all) { if (-not $pick -and $i.app -eq $script:lastApp) { $pick = $i } } }
    if ($pick) { $script:lastApp = $pick.app; return $pick.s }
    $script:lastApp = $ca
  } catch { Log "reproductores: $_" }
  return $cur
}

# Algunas paginas (YouTube Music) borran el titulo al pausar. Si es el mismo reproductor, sigue siendo la misma cancion.
$script:heldSong = $null
function Hold-Song($app, $status, $title, $artist, $album) {
  if (-not $title.Trim() -and -not $artist.Trim() -and $status -ne 'Playing' -and $script:heldSong -and $script:heldSong.app -eq $app) { return $script:heldSong }
  $song = @{ app = $app; title = $title; artist = $artist; album = $album }
  if ($title.Trim()) { $script:heldSong = $song }
  return $song
}

function Get-Thumb($props) {
  try {
    if (-not $props.Thumbnail) { Log 'sin miniatura'; return $null }
    $stream = Await ($props.Thumbnail.OpenReadAsync()) $tStrm
    $net = $asStreamForRead.Invoke($null, @($stream))
    $ms = New-Object System.IO.MemoryStream
    $net.CopyTo($ms)
    if ($ms.Length -eq 0) { return $null }
    return [Convert]::ToBase64String($ms.ToArray())
  } catch { Log "miniatura: $_"; return $null }
}

$lastKey = ''
$script:volOrders = 0
$script:tick = 0
$lastSig = ''
$script:brightOk = $false
$script:brightDue = $true
$script:pendingBright = $null
$script:lastBright = -2
$script:appsOn = $false
$script:appsDue = $false

# --- Wi-Fi y Bluetooth (radios de Windows, sin permisos de administrador) ---
$script:radioOk = $true
try {
  [Windows.Devices.Radios.Radio, Windows.System.Devices, ContentType = WindowsRuntime] | Out-Null
  [Windows.Devices.Radios.RadioAccessStatus, Windows.System.Devices, ContentType = WindowsRuntime] | Out-Null
  [Windows.Devices.Radios.RadioState, Windows.System.Devices, ContentType = WindowsRuntime] | Out-Null
} catch { $script:radioOk = $false; Log "radios: WinRT no disponible: $_" }
$script:radioDue = $true
$script:lastRadioSig = ''
$script:wifiName = ''
$script:wifiNameTick = -999

function Get-Radios {
  Await ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
}
function Get-WifiName {
  try {
    foreach ($l in (netsh wlan show interfaces 2>$null)) { if ($l -match '^\s*SSID\s*:\s*(.+?)\s*$') { return $Matches[1] } }
  } catch {}
  return ''
}
function Set-RadioState($kind, $on) {
  $r = Get-Radios | Where-Object { [string]$_.Kind -eq $kind } | Select-Object -First 1
  if (-not $r) { Log "radios: no hay radio $kind"; return }
  $st = if ($on) { 'On' } else { 'Off' }
  $res = Await ($r.SetStateAsync($st)) ([Windows.Devices.Radios.RadioAccessStatus])
  if ([string]$res -ne 'Allowed') { Log "radios: $kind -> $st rechazado ($res)" }
}
function Send-Radios {
  $w = $null; $b = $null
  foreach ($r in (Get-Radios)) {
    $k = [string]$r.Kind
    if ($k -eq 'WiFi' -and -not $w) { $w = $r }
    elseif ($k -eq 'Bluetooth' -and -not $b) { $b = $r }
  }
  $wOn = [bool]($w -and ([string]$w.State -eq 'On'))
  $bOn = [bool]($b -and ([string]$b.State -eq 'On'))
  if ($wOn) {
    if (($script:tick - $script:wifiNameTick) -ge 20 -or $script:radioNameDue) { $script:wifiName = Get-WifiName; $script:wifiNameTick = $script:tick; $script:radioNameDue = $false }
  } else { $script:wifiName = '' }
  $msg = @{ type = 'radios'
            wifi = @{ present = [bool]$w; on = $wOn; name = $script:wifiName }
            bt   = @{ present = [bool]$b; on = $bOn } }
  $sig = ($msg | ConvertTo-Json -Compress -Depth 4)
  if ($sig -ne $script:lastRadioSig) { $script:lastRadioSig = $sig; Emit $msg }
}

# --- Aviso al conectar / desconectar dispositivos ---
$script:devKnown = $null
$script:devDue = 0
$script:devEvents = $false
$devSkip = 'Hub|Root|Composite|Generic|Enumerator|Transport|Service|Protocol|Gatt|RFCOMM|Radio|Adapter|Virtual|Interface|Host|Wireless Bluetooth'
function Get-DevSnapshot {
  $h = @{}
  try {
    $classes = @('Keyboard','Mouse','Camera','Image','DiskDrive','WPD','Printer','Bluetooth','HIDClass')
    Get-PnpDevice -PresentOnly -ErrorAction Stop | ForEach-Object {
      $ok = ($_.FriendlyName) -and ($_.Status -eq 'OK') -and ($classes -contains [string]$_.Class) -and ($_.FriendlyName -notmatch $devSkip)
      if ($ok -and $_.Class -eq 'HIDClass') { $ok = ($_.FriendlyName -match 'controller|gamepad|mando|game|joystick') }
      if ($ok -and (($_.Class -eq 'Keyboard') -or ($_.Class -eq 'Mouse'))) { $ok = (($_.InstanceId -notlike 'ACPI*') -and ($_.InstanceId -notlike 'ROOT*')) }
      if ($ok) { $h[$_.InstanceId] = @{ name = [string]$_.FriendlyName; cls = [string]$_.Class } }
    }
  } catch { Log "dispositivos: $_" }
  return $h
}
try {
  Register-WmiEvent -Class Win32_DeviceChangeEvent -SourceIdentifier BoyaDevChg -ErrorAction Stop | Out-Null
  $script:devEvents = $true
} catch { Log "dispositivos: sin eventos WMI ($_)" }

$lastAppsSig = ''
$thumbSent = $false
$thumbTries = 0
$lastThumb = ''
$thumbLook = 0
$thumbAt = [DateTime]::MinValue
$hadMedia = $true
$lastVol = -1.0
$lastMute = $null

while ($true) {
  # ---- ordenes ----
  while ($true) {
    $line = [Cmd]::Next()
    if ($null -eq $line) { break }
    $p = $line -split ' ', 2
    $arg = if ($p.Count -gt 1) { $p[1] } else { '' }
    try {
      switch ($p[0]) {
        'vol'  {
          $val = [double]::Parse($arg, [System.Globalization.CultureInfo]::InvariantCulture)
          if ([double]::IsNaN($val)) { throw "valor no valido: $arg" }
          if ($val -lt 0) { $val = 0 }
          if ($val -gt 1) { $val = 1 }
          [Audio]::SetVolume([single]$val)
          $script:volOrders++
          if ($script:volOrders -le 5) { Log "orden vol $arg aplicada (n=$($script:volOrders))" }
        }
        'mute' { [Audio]::SetMute($arg -eq '1') }
        'bright' {
          $bv = [int][double]::Parse($arg, [System.Globalization.CultureInfo]::InvariantCulture)
          if ($bv -lt 0) { $bv = 0 }
          if ($bv -gt 100) { $bv = 100 }
          $script:pendingBright = $bv
        }
        'wifi' { if ($script:radioOk) { Set-RadioState 'WiFi' ($arg -eq '1'); $script:radioDue = $true; $script:radioNameDue = $true } }
        'bt'   { if ($script:radioOk) { Set-RadioState 'Bluetooth' ($arg -eq '1'); $script:radioDue = $true } }
        'appson' { $script:appsOn = ($arg -eq '1'); $script:appsDue = $true }
        'appvol' {
          $q = $arg -split ' ', 2
          $av = [double]::Parse($q[0], [System.Globalization.CultureInfo]::InvariantCulture)
          if ($av -lt 0) { $av = 0 }
          if ($av -gt 1) { $av = 1 }
          foreach ($ap in (Get-AppPids $q[1])) { [Audio]::SetAppVolume([uint32]$ap, [single]$av) }
          $script:appsDue = $true
        }
        'appmute' {
          $q = $arg -split ' ', 2
          foreach ($ap in (Get-AppPids $q[1])) { [Audio]::SetAppMute([uint32]$ap, ($q[0] -eq '1')) }
          $script:appsDue = $true
        }
        'device' { [Audio]::SetDefault($arg); $script:tick = 0; Log "salida cambiada a $arg" }
        'playpause' { $s = Get-Session; if ($s) { $null = $s.TryTogglePlayPauseAsync() } }
        'next' { $s = Get-Session; if ($s) { $null = $s.TrySkipNextAsync() } }
        'prev' { $s = Get-Session; if ($s) { $null = $s.TrySkipPreviousAsync() } }
        'seek' { $s = Get-Session; if ($s) { $null = $s.TryChangePlaybackPositionAsync([long]([double]::Parse($arg, [System.Globalization.CultureInfo]::InvariantCulture) * 10000000)) } }
      }
    } catch { Log "orden '$line': $_" }
  }

  if ($null -ne $script:pendingBright) {
    # Sin releer el brillo después de cada paso (era una segunda consulta WMI lenta); se recuerda el valor aplicado
    try { Set-Bright $script:pendingBright; $script:lastBright = [int]$script:pendingBright } catch { Log "brillo: $_"; $script:brightDue = $true }
    $script:pendingBright = $null
  }

  # ---- dispositivos de salida (cada ~3 s) ----
  $script:tick++
  if ($script:tick % 6 -eq 1) {
    try {
      $devs = @()
      foreach ($d in (Get-Devices)) { $devs += $d }
      $devs = @($devs | ForEach-Object { $_ })
      $cur = [Audio]::GetDefaultId()
      $sig = (($devs | ForEach-Object { $_.id + $_.name }) -join '|') + $cur
      if ($sig -ne $lastSig) {
        $lastSig = $sig
        Emit @{ type = 'devices'; list = $devs; current = $cur }
      }
    } catch { Log "dispositivos: $_" }
  }

  # ---- volumen por aplicacion (solo si la pestana esta abierta) ----
  if ($script:appsOn -and ($script:appsDue -or ($script:tick % 2 -eq 0))) {
    $script:appsDue = $false
    try {
      $apps = @()
      foreach ($a in (Get-Apps)) { $apps += $a }
      $asig = ($apps | ForEach-Object { "$($_.name):$($_.vol):$($_.mute):$($_.active)" }) -join '|'
      if ($asig -ne $lastAppsSig) { $lastAppsSig = $asig; Emit @{ type = 'apps'; list = $apps } }
    } catch { Log "apps: $_" }
  }

  # ---- brillo de pantalla (portatiles / pantallas internas) ----
  $doB = $script:brightDue -or ($script:brightOk -and ($script:tick % 4 -eq 2)) -or ((-not $script:brightOk) -and ($script:tick % 120 -eq 2))
  if ($doB) {
    $script:brightDue = $false
    $bn = Get-Bright
    if ($null -ne $bn) {
      $script:brightOk = $true
      if ($bn -ne $script:lastBright) { $script:lastBright = $bn; Emit @{ type = 'bright'; supported = $true; value = $bn } }
    } else {
      $script:brightOk = $false
      if ($script:lastBright -ne -1) { $script:lastBright = -1; Log 'brillo: no disponible (pantalla sin control por WMI)'; Emit @{ type = 'bright'; supported = $false } }
    }
  }

  # ---- Wi-Fi y Bluetooth ----
  if ($script:radioOk -and ($script:radioDue -or ($script:tick % 10 -eq 5))) {
    $script:radioDue = $false
    try { Send-Radios } catch { Log "radios: $_" }
  }

  # ---- dispositivos conectados / desconectados ----
  if ($script:devEvents) {
    try {
      if ($null -eq $script:devKnown -and $script:tick -ge 6) { $script:devKnown = Get-DevSnapshot }
      if ($null -ne $script:devKnown) {
        $evs = @(Get-Event -SourceIdentifier BoyaDevChg -ErrorAction SilentlyContinue)
        if ($evs.Count -gt 0) {
          $evs | Remove-Event -ErrorAction SilentlyContinue
          $script:devDue = $script:tick + 3   # espera ~1,5 s a que acaben de llegar los eventos
        }
        if ($script:devDue -gt 0 -and $script:tick -ge $script:devDue) {
          $script:devDue = 0
          $now = Get-DevSnapshot
          $n = 0; $devSeen = @{}
          foreach ($id in $now.Keys) { if (-not $script:devKnown.ContainsKey($id) -and $n -lt 3 -and -not $devSeen.ContainsKey('c' + $now[$id].name)) { $devSeen['c' + $now[$id].name] = 1; $n++; Emit @{ type = 'device'; action = 'connected'; name = $now[$id].name; cls = $now[$id].cls } } }
          foreach ($id in @($script:devKnown.Keys)) { if (-not $now.ContainsKey($id) -and $n -lt 3 -and -not $devSeen.ContainsKey('r' + $script:devKnown[$id].name)) { $devSeen['r' + $script:devKnown[$id].name] = 1; $n++; Emit @{ type = 'device'; action = 'removed'; name = $script:devKnown[$id].name; cls = $script:devKnown[$id].cls } } }
          $script:devKnown = $now
        }
      }
    } catch { Log "dispositivos: $_" }
  }

  # ---- volumen ----
  try {
    $v = [Math]::Round([double][Audio]::GetVolume(), 3)
    $m = [Audio]::GetMute()
    if ($v -ne $lastVol -or $m -ne $lastMute) {
      $lastVol = $v; $lastMute = $m
      Emit @{ type = 'audio'; vol = $v; mute = $m }
    }
  } catch { Log "volumen: $_" }

  # ---- musica ----
  try {
    $s = Get-Session
    if ($s) {
      $props = Await ($s.TryGetMediaPropertiesAsync()) $tProps
      $status = [string]$s.GetPlaybackInfo().PlaybackStatus
      $tl = $s.GetTimelineProperties()
      $pos = $tl.Position.TotalSeconds
      $dur = ($tl.EndTime - $tl.StartTime).TotalSeconds
      if ($status -eq 'Playing') {
        $age = ([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime).TotalSeconds
        if ($age -gt 0 -and $age -lt 3600) { $pos += $age }
      }
      if ($dur -gt 0 -and $pos -gt $dur) { $pos = $dur }
      $song = Hold-Song ([string]$s.SourceAppUserModelId) $status ([string]$props.Title) ([string]$props.Artist) ([string]$props.AlbumTitle)
      $key = "$($song.artist)|$($song.title)"
      if ($key -ne $lastKey) { $lastKey = $key; $thumbSent = $false; $thumbTries = 0; $thumbLook = 0 }
      Emit @{ type = 'media'; has = $true; key = $key; title = $song.title; artist = $song.artist
              album = $song.album; app = [string]$s.SourceAppUserModelId
              status = $status; pos = [Math]::Round($pos, 2); dur = [Math]::Round($dur, 2) }
      $hadMedia = $true
      if (-not $thumbSent -and $thumbTries -lt 6) {
        $thumbTries++
        $b64 = Get-Thumb $props
        if ($b64) { $thumbSent = $true; $lastThumb = $b64; $thumbAt = [DateTime]::UtcNow.AddSeconds(1.5); Emit @{ type = 'thumb'; key = $key; data = $b64 } }
      } elseif ($thumbSent -and $thumbLook -lt 4 -and [DateTime]::UtcNow -ge $thumbAt) {
        # Al cambiar de cancion, el titulo llega antes que la imagen y Windows aun da la anterior: se vuelve a mirar unas veces
        $thumbLook++
        $thumbAt = [DateTime]::UtcNow.AddSeconds(2 * $thumbLook + 1)
        $b64 = Get-Thumb $props
        if ($b64 -and $b64 -cne $lastThumb) { $lastThumb = $b64; Emit @{ type = 'thumb'; key = $key; data = $b64 } }
      }
    } elseif ($hadMedia) {
      $hadMedia = $false; $lastKey = ''; $script:heldSong = $null
      Emit @{ type = 'media'; has = $false }
    }
  } catch { Log "musica: $_" }

  # Espera 500 ms, pero despierta enseguida si llega una orden (volumen/brillo fluidos)
  for ($w = 0; $w -lt 10; $w++) {
    $pend = $false
    try { $pend = [Cmd]::Pending() } catch {}
    if ($pend) { break }
    Start-Sleep -Milliseconds 50
  }
}
