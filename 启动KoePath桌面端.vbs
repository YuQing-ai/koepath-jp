Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
exe = dir & "\desktop\bin-out\KoePath.exe"
If fso.FileExists(exe) Then
  sh.Run Chr(34) & exe & Chr(34), 1, False
Else
  sh.Run Chr(34) & dir & "\启动KoePath桌面端.bat" & Chr(34), 0, False
End If
