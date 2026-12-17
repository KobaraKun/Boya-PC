# Lista de ventanas abiertas para el dock de Boya (proceso aparte: si falla, el resto de Boya no se entera).
# Emite JSON por lineas {"type":"wins","list":[...]} y recibe ordenes por stdin:
#   list on|off · self <pid de Boya> · focus <hwnd> · min <hwnd> · close <hwnd>
$ErrorActionPreference = 'Continue'
$utf8 = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = $utf8
[Console]::InputEncoding = $utf8
function Log($m) {
  [Console]::Error.WriteLine("[boya-win] $m")
  try { Add-Content -Path (Join-Path $env:TEMP 'boya-bridge.log') -Value ("{0} ventanas: {1}" -f (Get-Date -Format s), $m) } catch {}
}
try { Add-Type -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public delegate bool WinEnumProc(IntPtr hWnd, IntPtr lParam);

public static class BoyaWin {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] static extern bool EnumWindows(WinEnumProc cb, IntPtr lp);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, WinEnumProc cb, IntPtr lp);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong(IntPtr h, int idx);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr ctx);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr p, int flags, StringBuilder sb, ref int size);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int val, int size);

  static Dictionary<uint, string> pathCache = new Dictionary<uint, string>();
  static Dictionary<string, string> nameCache = new Dictionary<string, string>();
  static ConcurrentQueue<string> Q = new ConcurrentQueue<string>();
  public static volatile bool Done = false;

  public static void Init() {
    // coordenadas reales de pantalla (por monitor), para saber en que pantalla esta cada ventana
    try { if (!SetProcessDpiAwarenessContext(new IntPtr(-4))) SetProcessDPIAware(); } catch (Exception) { }
  }
  public static void StartReader() {
    var t = new Thread(delegate() { string l; while ((l = Console.In.ReadLine()) != null) Q.Enqueue(l); Done = true; });
    t.IsBackground = true; t.Start();
  }
  public static string Next() { string s; return Q.TryDequeue(out s) ? s : null; }
  public static bool Finished() { return Done && Q.IsEmpty; }

  static string Cls(IntPtr h) { var sb = new StringBuilder(256); GetClassName(h, sb, 256); return sb.ToString(); }
  static string Title(IntPtr h) { var sb = new StringBuilder(512); GetWindowText(h, sb, 512); return sb.ToString(); }

  static string PathOf(uint pid) {
    string p;
    if (pathCache.TryGetValue(pid, out p)) return p;
    p = "";
    IntPtr h = OpenProcess(0x1000, false, pid);
    if (h != IntPtr.Zero) {
      try { var sb = new StringBuilder(1024); int n = sb.Capacity; if (QueryFullProcessImageName(h, 0, sb, ref n)) p = sb.ToString(); }
      finally { CloseHandle(h); }
    }
    if (p.Length > 0) { if (pathCache.Count > 800) pathCache.Clear(); pathCache[pid] = p; }
    return p;
  }
  static string NameOf(string exe) {
    string n;
    if (nameCache.TryGetValue(exe, out n)) return n;
    n = "";
    try { var vi = FileVersionInfo.GetVersionInfo(exe); n = vi.FileDescription; if (String.IsNullOrEmpty(n)) n = vi.ProductName; } catch (Exception) { }
    if (String.IsNullOrEmpty(n)) n = System.IO.Path.GetFileNameWithoutExtension(exe);
    n = n.Trim();
    nameCache[exe] = n;
    return n;
  }
  static uint CoreWindowPid(IntPtr frame) {
    uint found = 0;
    EnumChildWindows(frame, delegate(IntPtr c, IntPtr l) {
      if (Cls(c) == "Windows.UI.Core.CoreWindow") { uint p; GetWindowThreadProcessId(c, out p); found = p; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  static void Esc(StringBuilder sb, string s) {
    sb.Append('"');
    foreach (char c in s) {
      if (c == '"') sb.Append("\\\"");
      else if (c == '\\') sb.Append("\\\\");
      else if (c < 32) sb.Append("\\u").Append(((int)c).ToString("x4"));
      else sb.Append(c);
    }
    sb.Append('"');
  }

  // Ventanas que aparecerian en la barra de tareas: visibles, sin dueño, no de herramientas, no ocultas por Windows.
  public static string List(uint selfPid) {
    var sb = new StringBuilder("[");
    bool first = true;
    IntPtr fg = GetForegroundWindow();
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      try {
        if (!IsWindowVisible(h)) return true;
        int ex = GetWindowLong(h, -20);
        bool tool = (ex & 0x80) != 0, app = (ex & 0x40000) != 0;
        if (tool && !app) return true;
        if (!app && GetWindow(h, 4) != IntPtr.Zero) return true;
        int cloaked = 0;
        DwmGetWindowAttribute(h, 14, out cloaked, 4);
        if (cloaked != 0) return true;
        string title = Title(h);
        if (title.Length == 0) return true;
        string cls = Cls(h);
        if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd") return true;
        uint pid;
        GetWindowThreadProcessId(h, out pid);
        if (pid == selfPid) return true;
        if (cls == "ApplicationFrameWindow") { uint cp = CoreWindowPid(h); if (cp != 0) pid = cp; }
        string exe = PathOf(pid);
        if (exe.Length == 0) return true;
        RECT r;
        GetWindowRect(h, out r);
        if (!first) sb.Append(',');
        first = false;
        sb.Append("{\"h\":").Append(h.ToInt64());
        sb.Append(",\"pid\":").Append(pid);
        sb.Append(",\"x\":").Append((r.Left + r.Right) / 2);
        sb.Append(",\"y\":").Append((r.Top + r.Bottom) / 2);
        sb.Append(",\"min\":").Append(IsIconic(h) ? "true" : "false");
        sb.Append(",\"fg\":").Append(h == fg ? "true" : "false");
        sb.Append(",\"exe\":"); Esc(sb, exe);
        sb.Append(",\"name\":"); Esc(sb, NameOf(exe));
        sb.Append(",\"title\":"); Esc(sb, title);
        sb.Append('}');
      } catch (Exception) { }
      return true;
    }, IntPtr.Zero);
    sb.Append(']');
    return sb.ToString();
  }

  public static bool Focus(long hv) {
    IntPtr h = new IntPtr(hv);
    if (!IsWindow(h)) return false;
    if (IsIconic(h)) ShowWindow(h, 9);
    uint p;
    IntPtr fg = GetForegroundWindow();
    uint ft = (fg != IntPtr.Zero) ? GetWindowThreadProcessId(fg, out p) : 0;
    uint ct = GetCurrentThreadId();
    bool attached = (ft != 0 && ft != ct) && AttachThreadInput(ct, ft, true);
    BringWindowToTop(h);
    bool ok = SetForegroundWindow(h);
    if (attached) AttachThreadInput(ct, ft, false);
    return ok;
  }
  public static void Minimize(long hv) { IntPtr h = new IntPtr(hv); if (IsWindow(h)) ShowWindow(h, 6); }
  public static void Close(long hv) { IntPtr h = new IntPtr(hv); if (IsWindow(h)) PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero); }
}
'@ } catch { Log "Add-Type: $_"; exit 3 }

try { [BoyaWin]::Init() } catch { Log "Init: $_" }
[BoyaWin]::StartReader()
[Console]::Out.WriteLine('{"type":"ready"}')

$on = $false
$self = [uint32]0
$last = ''
$due = 0
$sw = [System.Diagnostics.Stopwatch]::StartNew()
while ($true) {
  while ($true) {
    $line = [BoyaWin]::Next()
    if ($null -eq $line) { break }
    $p = $line -split ' ', 2
    $arg = if ($p.Count -gt 1) { $p[1].Trim() } else { '' }
    try {
      switch ($p[0]) {
        'list'  { $on = ($arg -eq 'on'); $last = ''; $due = 0 }
        'self'  { $self = [uint32]$arg }
        'focus' { $null = [BoyaWin]::Focus([long]$arg); $due = 0 }
        'min'   { [BoyaWin]::Minimize([long]$arg); $due = 0 }
        'close' { [BoyaWin]::Close([long]$arg); $due = 0 }
      }
    } catch { Log "orden '$line': $_" }
  }
  if ([BoyaWin]::Finished()) { break }
  if ($on -and $sw.ElapsedMilliseconds -ge $due) {
    try {
      $j = [BoyaWin]::List($self)
      if ($j -ne $last) { $last = $j; [Console]::Out.WriteLine('{"type":"wins","list":' + $j + '}') }
    } catch { Log "lista: $_" }
    $due = $sw.ElapsedMilliseconds + 700
  }
  Start-Sleep -Milliseconds 100
}
