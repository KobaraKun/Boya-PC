using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

// Segunda pantalla: conecta y desconecta en Windows el monitor virtual (EDID «MTT1337»), sin administrador.
public static class BoyaPant {
  [StructLayout(LayoutKind.Sequential)] public struct LUID { public uint Lo; public int Hi; }
  [StructLayout(LayoutKind.Sequential)] public struct SRC { public LUID ad; public uint id; public uint mode; public uint st; }
  [StructLayout(LayoutKind.Sequential)] public struct TGT { public LUID ad; public uint id; public uint mode; public int tech; public int rot; public int scal; public uint hzN; public uint hzD; public int scan; public int avail; public uint st; }
  [StructLayout(LayoutKind.Sequential)] public struct PATH { public SRC s; public TGT t; public uint flags; }
  [StructLayout(LayoutKind.Sequential)] public struct MODE { public int type; public uint id; public LUID ad; public ulong a, b, c, d, e, f; }
  [StructLayout(LayoutKind.Sequential)] public struct HEAD { public int type; public int size; public LUID ad; public uint id; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct TNAME { public HEAD h; public uint flags; public int tech; public ushort mfr; public ushort prod; public uint conn;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string name; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string path; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct SNAME { public HEAD h; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string gdi; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dev; public ushort spec, drv, size, extra; public uint fields; public int x, y; public uint orient, fixedOut;
    public short color, duplex, yres, tt, collate; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string form; public ushort logpx; public uint bpp, w, h, dflags, hz, r1, r2, r3, r4, r5, r6, r7, r8; }

  [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint fl, out uint np, out uint nm);
  [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint fl, ref uint np, [In, Out] PATH[] p, ref uint nm, [In, Out] MODE[] m, IntPtr topo);
  [DllImport("user32.dll")] static extern int SetDisplayConfig(uint np, [In] PATH[] p, uint nm, [In] MODE[] m, uint fl);
  [DllImport("user32.dll", EntryPoint = "DisplayConfigGetDeviceInfo")] static extern int InfoT(ref TNAME r);
  [DllImport("user32.dll", EntryPoint = "DisplayConfigGetDeviceInfo")] static extern int InfoS(ref SNAME r);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettingsW(string dev, int n, ref DEVMODE m);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsExW(string dev, ref DEVMODE m, IntPtr h, uint fl, IntPtr l);

  const uint ALL = 1, ACTIVE = 2, NONE = 0xffffffff;
  const uint APPLY = 0x80, SUPPLIED = 0x20, SAVE = 0x200, ALLOW = 0x400, EXTEND = 0x4;
  public static string Last = "";

  static bool Query(uint fl, out PATH[] p, out MODE[] m) {
    p = new PATH[0]; m = new MODE[0];
    for (int i = 0; i < 5; i++) {
      uint np, nm; int e = GetDisplayConfigBufferSizes(fl, out np, out nm);
      if (e != 0) { Last = "tamaños " + e; return false; }
      p = new PATH[np]; m = new MODE[nm];
      e = QueryDisplayConfig(fl, ref np, p, ref nm, m, IntPtr.Zero);
      if (e == 122) continue;                       // ha cambiado entre medias
      if (e != 0) { Last = "consulta " + e; return false; }
      Array.Resize(ref p, (int)np); Array.Resize(ref m, (int)nm); return true;
    }
    Last = "consulta inestable"; return false;
  }
  static TNAME Name(PATH p) { var r = new TNAME(); r.h.type = 2; r.h.size = Marshal.SizeOf(typeof(TNAME)); r.h.ad = p.t.ad; r.h.id = p.t.id; if (InfoT(ref r) != 0) { r.name = ""; r.path = ""; } return r; }
  static string Gdi(PATH p) { var r = new SNAME(); r.h.type = 1; r.h.size = Marshal.SizeOf(typeof(SNAME)); r.h.ad = p.s.ad; r.h.id = p.s.id; return InfoS(ref r) == 0 ? r.gdi : ""; }
  static bool Virtual(PATH p) { var n = Name(p); return (n.path ?? "").IndexOf("MTT1337", StringComparison.OrdinalIgnoreCase) >= 0; }
  static bool Same(LUID a, LUID b) { return a.Lo == b.Lo && a.Hi == b.Hi; }
  static DEVMODE Dm() { var d = new DEVMODE(); d.size = (ushort)Marshal.SizeOf(typeof(DEVMODE)); return d; }

  /// Nombre de Windows («\\.\DISPLAY5») de la pantalla virtual si está encendida, o "".
  public static string Where() { PATH[] p; MODE[] m; if (!Query(ACTIVE, out p, out m)) return ""; foreach (var x in p) if (Virtual(x)) return Gdi(x); return ""; }
  /// ¿Existe el monitor virtual, encendido o no?
  public static bool Present() { PATH[] p; MODE[] m; if (!Query(ALL, out p, out m)) return false; foreach (var x in p) if (x.t.avail != 0 && Virtual(x)) return true; return false; }
  /// Pantallas reales encendidas: siempre tiene que quedar una.
  public static int Real() { PATH[] p; MODE[] m; if (!Query(ACTIVE, out p, out m)) return -1; int n = 0; foreach (var x in p) if (!Virtual(x)) n++; return n; }

  public static bool Off() {
    PATH[] p; MODE[] m; if (!Query(ACTIVE, out p, out m)) return false;
    int real = 0, virt = 0;
    for (int i = 0; i < p.Length; i++) if (Virtual(p[i])) { p[i].flags &= ~1u; virt++; } else real++;
    if (virt == 0) { Last = "ya estaba apagada"; return true; }
    if (real == 0) { Last = "es la única pantalla: no se apaga"; return false; }
    int e = SetDisplayConfig((uint)p.Length, p, (uint)m.Length, m, APPLY | SUPPLIED | ALLOW | SAVE);
    if (e != 0) { // hay controladores que no admiten rutas apagadas en la lista: se mandan solo las reales
      var keep = new List<PATH>(); foreach (var x in p) if ((x.flags & 1) != 0) keep.Add(x);
      int e2 = SetDisplayConfig((uint)keep.Count, keep.ToArray(), (uint)m.Length, m, APPLY | SUPPLIED | ALLOW | SAVE);
      Last = "apagar " + e + ", segundo intento " + e2; return e2 == 0;
    }
    Last = "ok"; return true;
  }

  public static bool On() {
    if (Where() != "") { Last = "ya estaba encendida"; return true; }
    PATH[] all, act; MODE[] m, dummy;
    if (!Query(ACTIVE, out act, out m) || !Query(ALL, out all, out dummy)) return false;
    int pick = -1;
    for (int i = 0; i < all.Length && pick < 0; i++) {
      if (all[i].t.avail == 0 || !Virtual(all[i])) continue;
      bool used = false; foreach (var a in act) if (Same(a.s.ad, all[i].s.ad) && a.s.id == all[i].s.id) used = true;
      if (!used) pick = i;
    }
    if (pick < 0) { Last = "Windows no ve el monitor virtual"; return false; }
    var n = new List<PATH>(act); var v = all[pick]; v.flags |= 1; v.s.mode = NONE; v.t.mode = NONE; n.Add(v);
    int e = SetDisplayConfig((uint)n.Count, n.ToArray(), (uint)m.Length, m, APPLY | SUPPLIED | ALLOW | SAVE);
    if (e == 0) { Last = "ok (directo)"; return true; }
    int e2 = SetDisplayConfig(0, null, 0, null, APPLY | EXTEND);
    Last = (e2 == 0 ? "ok (con «Ampliar» de Windows; directo dio " : "falla: directo ") + e + (e2 == 0 ? ")" : ", ampliar " + e2);
    return e2 == 0;
  }

  /// Tamaño, Hz y lado (izquierda o derecha de la principal). La pantalla virtual nunca pasa a ser la principal.
  public static bool Set(int w, int h, int hz, bool left) {
    string g = Where(); if (g == "") { Last = "está apagada"; return false; }
    int px = 0; PATH[] p; MODE[] m; if (!Query(ACTIVE, out p, out m)) return false;
    foreach (var x in p) { var d = Dm(); string s = Gdi(x); if (s != g && EnumDisplaySettingsW(s, -1, ref d) && d.x == 0 && d.y == 0) px = (int)d.w; }
    if (px == 0) { Last = "no sé cuál es la principal"; return false; }
    var n = Dm(); n.w = (uint)w; n.h = (uint)h; n.hz = (uint)hz; n.bpp = 32; n.x = left ? -w : px; n.y = 0; n.fields = 0x20 | 0x40000 | 0x80000 | 0x100000 | 0x400000;
    int t = ChangeDisplaySettingsExW(g, ref n, IntPtr.Zero, 2, IntPtr.Zero);           // primero, solo comprobar
    if (t != 0) { Last = "Windows no admite " + w + "x" + h + " a " + hz + " Hz (" + t + ")"; return false; }
    int e = ChangeDisplaySettingsExW(g, ref n, IntPtr.Zero, 1, IntPtr.Zero); Last = e == 0 ? "ok" : "cambiar tamaño " + e; return e == 0;
  }

  /// Sitio de la pantalla virtual, en píxeles de verdad: «x y ancho alto hz», o "".
  public static string Rect() { string g = Where(); if (g == "") return ""; var d = Dm(); return EnumDisplaySettingsW(g, -1, ref d) ? d.x + " " + d.y + " " + d.w + " " + d.h + " " + d.hz : ""; }

  public static string Modes() { string g = Where(); if (g == "") return ""; var o = new List<string>(); var d = Dm(); for (int i = 0; i < 4000 && EnumDisplaySettingsW(g, i, ref d); i++) { string s = d.w + "x" + d.h + "@" + d.hz; if (!o.Contains(s)) o.Add(s); } return String.Join(" ", o.ToArray()); }

  /// Lista para el informe: sin números de serie ni nombres del equipo.
  public static string List() {
    PATH[] p; MODE[] m; if (!Query(ACTIVE, out p, out m)) return "error: " + Last; var sb = new StringBuilder();
    foreach (var x in p) { var d = Dm(); string g = Gdi(x); EnumDisplaySettingsW(g, -1, ref d);
      sb.Append(g.Replace("\\\\.\\", "")).Append(Virtual(x) ? " [virtual]" : " [real]").Append(' ').Append(d.w).Append('x').Append(d.h).Append(" a ").Append(d.hz).Append(" Hz en ").Append(d.x).Append(',').Append(d.y).Append(" · tipo ").Append(x.t.tech).Append(" · grafica ").Append(x.s.ad.Lo.ToString("x")).Append("\r\n"); }
    return sb.ToString().TrimEnd();
  }
  public static string Sizes() { return Marshal.SizeOf(typeof(PATH)) + " " + Marshal.SizeOf(typeof(MODE)) + " " + Marshal.SizeOf(typeof(TNAME)) + " " + Marshal.SizeOf(typeof(SNAME)) + " " + Marshal.SizeOf(typeof(DEVMODE)); }
}
