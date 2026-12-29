' Starts the Tesla watcher with no window, and restarts it if it stops with an error.
' Exit code 0 means another copy is already running, so this one stops.
' To start it at sign-in: press Win+R, type shell:startup, and put a shortcut to this file there.
Set sh = CreateObject("WScript.Shell")
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir
Do
  code = sh.Run("node """ & dir & "\watch.mjs""", 0, True)
  If code = 0 Then Exit Do
  WScript.Sleep 60000
Loop
