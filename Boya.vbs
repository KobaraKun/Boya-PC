' Abre Boya sin ventana negra. Doble clic para usar.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
elec = dir & "\node_modules\electron\dist\electron.exe"
If Not fso.FileExists(elec) Then
  pf = dir & "\electron-path.txt"
  If fso.FileExists(pf) Then
    Set f = fso.OpenTextFile(pf, 1)
    elec = Trim(f.ReadLine)
    f.Close
  End If
End If
If Not fso.FileExists(elec) Then
  MsgBox "No encuentro electron.exe. Abre Boya una vez con iniciar-con-mi-electron.bat y vuelve a probar.", 48, "Boya"
Else
  sh.Run """" & elec & """ """ & dir & """", 0, False
End If
