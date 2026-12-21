# Nombre del programa que tiene el foco ahora mismo (para no compartir lo copiado desde gestores de contraseñas).
# Escribe una sola línea con el nombre del proceso, en minúsculas, y termina.
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -Namespace B -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);'
$p = 0
[void][B.W]::GetWindowThreadProcessId([B.W]::GetForegroundWindow(), [ref]$p)
if ($p) { $n = (Get-Process -Id $p).ProcessName; if ($n) { [Console]::Out.WriteLine($n.ToLowerInvariant()) } }
