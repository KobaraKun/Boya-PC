using System;
using System.Runtime.InteropServices;
using System.Text;
// Crea el dispositivo «Root\MttVDD» y le pone el controlador (lo mismo que hace el Administrador de dispositivos).
public static class BoyaInst {
  [StructLayout(LayoutKind.Sequential)] struct DATA { public int size; public Guid cls; public uint inst; public IntPtr res; }
  [DllImport("setupapi.dll", SetLastError = true)] static extern IntPtr SetupDiCreateDeviceInfoList(ref Guid c, IntPtr h);
  [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool SetupDiCreateDeviceInfoW(IntPtr s, string name, ref Guid c, string desc, IntPtr h, uint fl, ref DATA d);
  [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiSetDeviceRegistryPropertyW(IntPtr s, ref DATA d, uint prop, byte[] b, uint n);
  [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiCallClassInstaller(uint f, IntPtr s, ref DATA d);
  [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiDestroyDeviceInfoList(IntPtr s);
  [DllImport("newdev.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool UpdateDriverForPlugAndPlayDevicesW(IntPtr h, string hw, string inf, uint fl, out bool reboot);
  public static string Install(string inf) {
    var c = new Guid("4d36e968-e325-11ce-bfc1-08002be10318"); const string HW = "Root\\MttVDD";
    IntPtr s = SetupDiCreateDeviceInfoList(ref c, IntPtr.Zero); if (s == new IntPtr(-1)) return "lista " + Marshal.GetLastWin32Error();
    try {
      var d = new DATA(); d.size = Marshal.SizeOf(typeof(DATA));
      if (!SetupDiCreateDeviceInfoW(s, "Display", ref c, null, IntPtr.Zero, 1, ref d)) return "crear " + Marshal.GetLastWin32Error();
      byte[] b = Encoding.Unicode.GetBytes(HW + "\0\0");
      if (!SetupDiSetDeviceRegistryPropertyW(s, ref d, 1, b, (uint)b.Length)) return "identificador " + Marshal.GetLastWin32Error();
      if (!SetupDiCallClassInstaller(0x19, s, ref d)) return "registrar " + Marshal.GetLastWin32Error();
      bool rb; if (!UpdateDriverForPlugAndPlayDevicesW(IntPtr.Zero, HW, inf, 1, out rb)) { int e = Marshal.GetLastWin32Error(); SetupDiCallClassInstaller(5, s, ref d); return "controlador " + e; }
      return rb ? "reiniciar" : "ok";
    } finally { SetupDiDestroyDeviceInfoList(s); }
  }
}
