Option Explicit
Dim fs, shell, root, python
Set fs = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
root = fs.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = root
python = fs.BuildPath(root, "runtime\pythonw.exe")
If Not fs.FileExists(python) Then
  MsgBox "Please extract and open the Windows-x64 release ZIP.", 48, "Vesper Studio"
Else
  shell.Run Chr(34) & python & Chr(34) & " launch.py", 0, False
End If
