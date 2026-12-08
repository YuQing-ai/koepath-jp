param(
  [string]$Time = "21:00",
  [switch]$Uninstall
)

$TaskName = "KoePath_Daily_JP_Reminder"
if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  Write-Output "已卸载 Windows 定时提醒任务：$TaskName"
  exit 0
}

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$NotifyScript = Join-Path $ScriptDir "show-win-toast.ps1"

$toastCode = @'
Add-Type -AssemblyName System.Windows.Forms
$icon = New-Object System.Windows.Forms.NotifyIcon
$icoPath = Join-Path (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)) "desktop\assets\icon.ico"
if (Test-Path $icoPath) { $icon.Icon = New-Object System.Drawing.Icon($icoPath) } else { $icon.Icon = [System.Drawing.SystemIcons]::Information }
$icon.Visible = $true
$isSun = (Get-Date).DayOfWeek -eq 'Sunday'
$msg = if ($isSun) { "周日 45 分钟复盘：20m 串刷本周 Shadowing + 25m AI 模拟对话！" } else { "今日 60 分钟口语蜕变时间到！加班太累也可一键切 30 分钟保底版。" }
$icon.ShowBalloonTip(10000, "KoePath 声道 · 日语口语打卡", $msg, [System.Windows.Forms.ToolTipIcon]::Info)
Start-Sleep -Seconds 11
$icon.Dispose()
'@
Set-Content -Path $NotifyScript -Value $toastCode -Encoding UTF8

$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$NotifyScript`""
$trigger = New-ScheduledTaskTrigger -Daily -At $Time
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description "KoePath 每日日语口语 42 周打卡提醒" -Force | Out-Null
Write-Output "[OK] 已注册 Windows 每日 $Time 离线弹窗提醒任务 ($TaskName)。如需卸载，请运行：.\install-win-reminder.ps1 -Uninstall"
