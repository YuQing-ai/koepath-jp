$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$Desktop = [Environment]::GetFolderPath("Desktop")
$LinkPath = Join-Path $Desktop "KoePath 日语口语工作室.lnk"

$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut($LinkPath)
$exe = Join-Path $ProjectRoot "desktop\bin-out\KoePath.exe"
if (Test-Path $exe) {
  $sc.TargetPath = $exe
} else {
  $sc.TargetPath = Join-Path $ProjectRoot "启动KoePath桌面端.vbs"
}
$sc.WorkingDirectory = $ProjectRoot
$sc.IconLocation = Join-Path $ProjectRoot "desktop\assets\icon.ico"
$sc.Description = "KoePath 声道 — 日语口语 10 个月蜕变工作室"
$sc.Save()
Write-Output "[OK] 已在桌面创建快捷方式：$LinkPath"
