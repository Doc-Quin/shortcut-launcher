# 在桌面创建「启动菜单」快捷方式。换机器 / 重装后跑一次即可。
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$vbs  = Join-Path $here "启动菜单.vbs"
$ico  = Join-Path $here "icon.ico"
if (-not (Test-Path $vbs)) { Write-Host "找不到 $vbs" -ForegroundColor Red; exit 1 }

$desk = [Environment]::GetFolderPath("Desktop")
$lnk  = Join-Path $desk "启动菜单.lnk"

$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut($lnk)
$sc.TargetPath       = "C:\Windows\System32\wscript.exe"
$sc.Arguments        = '"' + $vbs + '"'
$sc.WorkingDirectory = $here
$sc.IconLocation     = $ico + ",0"
$sc.Description      = "快捷方式启动菜单"
$sc.WindowStyle      = 1
$sc.Save()

Write-Host "已创建: $lnk" -ForegroundColor Green
Write-Host "  目标: wscript.exe `"$vbs`""
Write-Host "  图标: $ico"