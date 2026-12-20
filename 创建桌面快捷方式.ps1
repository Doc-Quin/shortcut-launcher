# 在桌面创建「启动菜单」快捷方式。换机器 / 重装后跑一次即可。
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$vbs  = Join-Path $here "启动菜单.vbs"
$src  = Join-Path $here "icon.ico"
if (-not (Test-Path $vbs)) { Write-Host "找不到 $vbs" -ForegroundColor Red; exit 1 }
if (-not (Test-Path $src)) { Write-Host "找不到 $src" -ForegroundColor Red; exit 1 }

# 图标先复制到 AppData —— 直接引用 D 盘路径时，Windows 图标缓存有时刷不及时，
# 桌面会一直显示成默认的纸张图标。
$dir = Join-Path $env:LOCALAPPDATA "StartMenu"
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$ico = Join-Path $dir "launchmenu.ico"
Copy-Item $src $ico -Force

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

Start-Process "ie4uinit.exe" -ArgumentList "-ClearIconCache" -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue
Start-Process "ie4uinit.exe" -ArgumentList "-show" -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue

Write-Host "已创建: $lnk" -ForegroundColor Green
Write-Host "  图标: $ico"
Write-Host "如果桌面还是纸张图标，按 F5 刷新或注销重登一次。"
# 给快捷方式写 AppUserModelID —— 窗口声明的 AppUserModelID=YG.LaunchMenu.1 必须能在
# 快捷方式上找到，任务栏才会显示我们自己的图标，而不是 python.exe 的图标。
$aumidScript = Join-Path $here "tools\set-aumid.ps1"
if (Test-Path -LiteralPath $aumidScript) { & $aumidScript }
