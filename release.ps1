#Requires -Version 5.1
<#
.SYNOPSIS
    发版检查：把「推之前必须更新的东西」逐项核对一遍。

.DESCRIPTION
    只读 + 只报告，不改任何文件（除了可选的 -Bump 改版本号）。
    任何一项 ✗ 都说明这个版本还没准备好推。

.PARAMETER Bump
    把 APP_VERSION 改成指定版本，例如 -Bump 1.4.5

.PARAMETER Check
    只做检查（默认行为）

.EXAMPLE
    .\release.ps1
    .\release.ps1 -Bump 1.4.5
#>
param(
    [string]$Bump = ''
)

$ErrorActionPreference = 'Stop'
$base = Split-Path -Parent $MyInvocation.MyCommand.Path
$py = Join-Path $base 'launcher.py'
$readme = Join-Path $base 'README.md'
$versions = Join-Path $base 'docs\VERSIONS.md'
$html = Join-Path $base 'web\index.html'

function Get-Version {
    $line = Select-String -Path $py -Pattern '^APP_VERSION\s*=\s*"([\d.]+)"' | Select-Object -First 1
    if (-not $line) { throw 'launcher.py 里找不到 APP_VERSION' }
    return $line.Matches[0].Groups[1].Value
}

# ---------- 可选：改版本号 ----------
if ($Bump) {
    $content = Get-Content $py -Raw -Encoding UTF8
    $content = $content -replace 'APP_VERSION\s*=\s*"[\d.]+"', "APP_VERSION = `"$Bump`""
    [System.IO.File]::WriteAllText($py, $content, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "APP_VERSION -> $Bump" -ForegroundColor Cyan
}

$ver = Get-Version
$ok = 0; $bad = 0
function Pass($msg) { Write-Host "  [OK]   $msg" -ForegroundColor Green; $script:ok++ }
function Fail($msg) { Write-Host "  [MISS] $msg" -ForegroundColor Red;   $script:bad++ }

Write-Host ""
Write-Host "发版检查  v$ver" -ForegroundColor White
Write-Host ("-" * 52)

# 1. 版本号单一来源
if ($ver -match '^\d+\.\d+(\.\d+)?$') { Pass "APP_VERSION = $ver" } else { Fail "APP_VERSION 格式异常：$ver" }

# 2. README 的版本说明里有这个版本
$readmeText = Get-Content $readme -Raw -Encoding UTF8
if ($readmeText -match [regex]::Escape("v$ver")) { Pass "README.md 提到 v$ver" }
else { Fail "README.md 没有 v$ver（版本段要同步）" }

# 3. VERSIONS.md 里有这一版的条目
$verText = Get-Content $versions -Raw -Encoding UTF8
if ($verText -match [regex]::Escape("v$ver")) { Pass "docs/VERSIONS.md 有 v$ver 条目" }
else { Fail "docs/VERSIONS.md 缺 v$ver 条目（写清改了什么、为什么）" }

# 4. 顶栏版本号（应由 meta 驱动，不该硬编码成别的版本）
$htmlText = Get-Content $html -Raw -Encoding UTF8
$hardcoded = [regex]::Matches($htmlText, '(?<![A-Za-z0-9])v(\d+\.\d+\.\d+)(?![0-9])') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique
if ($hardcoded.Count -le 1) { Pass "index.html 没有多余的版本号硬编码" }
else { Fail "index.html 里有多个版本号硬编码：$($hardcoded -join ', ')" }

# 5. 工作区干净
Push-Location $base
try {
    $dirty = git status --porcelain
    if (-not $dirty) { Pass "工作区干净（可以 commit）" } else { Fail "有未提交改动：`n$dirty" }

    # 6. tag 是否已存在
    $tags = git tag --list "v$ver"
    if ($tags) { Write-Host "  [note] tag v$ver 已存在" -ForegroundColor DarkGray }
    else { Pass "tag v$ver 还没打（该打）" }

    # 7. 与远程的差异
    $ahead = git rev-list --count "origin/master..HEAD" 2>$null
    if ($ahead -and [int]$ahead -gt 0) { Pass "领先 origin/master $ahead 个提交（待 push）" }
    else { Write-Host "  [note] 与 origin/master 无差异" -ForegroundColor DarkGray }
}
finally { Pop-Location }

# 8. 运行中的实例版本是否跟源码一致
#    「改了 APP_VERSION 但没重启」会让顶栏一直显示旧版本，肉眼很难判断。
#    这里直接问服务，比对 meta.version。
$running = ''
try {
    $r = Invoke-WebRequest 'http://127.0.0.1:47823/api/apps' -UseBasicParsing -TimeoutSec 3
    $running = ($r.Content | ConvertFrom-Json).meta.version
}
catch { $running = '' }

if (-not $running) {
    Write-Host "  [note] 没有实例在跑（或端口不是 47823）" -ForegroundColor DarkGray
}
elseif ($running -eq $ver) {
    Pass "运行中的实例已是 v$running"
}
else {
    Fail "实例在跑 v$running，源码是 v$ver —— 需要重启窗口才生效"
}

# 9. Python 语法
try { python -c "import ast,sys; ast.parse(open(r'$py',encoding='utf-8').read())" 2>$null; Pass "launcher.py 语法通过" }
catch { Fail "launcher.py 语法错误" }

Write-Host ("-" * 52)
if ($bad -eq 0) {
    Write-Host "全部通过（$ok 项）。可以 commit + tag + push。" -ForegroundColor Green
    Write-Host ""
    Write-Host "  git add -A; git commit -m `"v$ver ...`"" -ForegroundColor DarkGray
    Write-Host "  git tag -a v$ver -m `"v$ver`"" -ForegroundColor DarkGray
    Write-Host "  git -c http.proxy=http://127.0.0.1:7890 -c https.proxy=http://127.0.0.1:7890 push origin master --tags" -ForegroundColor DarkGray
    exit 0
}
else {
    Write-Host "$bad 项未完成，先补齐再推。" -ForegroundColor Red
    exit 1
}
