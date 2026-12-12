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

# 3b. 最近 5 个 tag 也必须都有条目
#     只查新版本是抓不住漏掉的：v1.7.8 / v1.7.9 那次是「脚本锚点未命中、静默没写进去」，
#     文件根本没变，git status 干净，release.ps1 又只问「新版本在不在」——连续两版丢条目都没人发现。
#     这里倒着查历史，缺任何一个都点名。
$recentTags = @()
try {
    $recentTags = & git -C $base tag --list 'v*' --sort=-v:refname 2>$null | Select-Object -First 5
}
catch { }
if ($recentTags -and $recentTags.Count -gt 0) {
    $missing = @()
    foreach ($t in $recentTags) {
        if ($verText -notmatch [regex]::Escape("$t ")) { $missing += $t }
    }
    if ($missing.Count -eq 0) {
        Pass "近 5 个 tag 在 VERSIONS.md 里都有条目（$($recentTags -join ', ')）"
    }
    else {
        Fail "VERSIONS.md 缺这些版本的条目：$($missing -join ', ')"
        Write-Host "        原因多半是插入脚本锚点没命中、静默返回原文。用"### vX.Y.Z — 标题"当锚点时，先确认上一版条目真的存在。" -ForegroundColor DarkGray
    }
}
else {
    Write-Host "  [note] 拿不到 tag 列表，跳过历史条目检查" -ForegroundColor DarkGray
}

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

# 8b. 本地 tag 是否都推到了远程 ——
#     v1.8.3 那次就是 tag 没推上去，而这里仍然报「全部通过」。
#     git ls-remote 要联网，失败只记 note，不阻塞。
try {
    $localTags = & git -C $base tag --list "v*" 2>$null
    if (-not $localTags -or $localTags.Count -eq 0) {
        Write-Host "  [note] 本地没有 tag" -ForegroundColor DarkGray
    }
    else {
        $remoteRaw = & git -C $base ls-remote --tags origin 2>$null
        if (-not $remoteRaw) {
            Write-Host "  [note] 拿不到远程 tag（网络或代理不通），跳过远程 tag 检查" -ForegroundColor DarkGray
        }
        else {
            $remoteTags = @()
            foreach ($ln in $remoteRaw) {
                if ($ln -match "refs/tags/([^\^]+?)(\^\{\})?$") { $remoteTags += $Matches[1] }
            }
            $missing = @()
            foreach ($t in $localTags) { if ($remoteTags -notcontains $t) { $missing += $t } }
            if ($missing.Count -gt 0) {
                Fail ("这些 tag 还没推到远程：" + ($missing -join ", "))
            }
            else {
                Pass ("本地 tag 都已推到远程（$($localTags.Count) 个）")
            }
        }
    }
}
catch {
    Write-Host "  [note] 远程 tag 检查异常：$($_.Exception.Message)" -ForegroundColor DarkGray
}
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

# 9. set-root 冒烟测试
#    只做 ast.parse 是查不出 NameError / AttributeError 的——v1.4.6 那三个 bug
#    全是「语法正确、名字不存在」。唯一能抓住的办法是真的打一次接口。
$smokeOk = $true
try {
    $api = 'http://127.0.0.1:47823'
    $hdr = @{ 'X-Menu-Key' = '1' }
    $m0 = (Invoke-WebRequest "$api/api/apps" -UseBasicParsing -Headers $hdr -TimeoutSec 8).Content | ConvertFrom-Json
    $curRoot = $m0.meta.root

    if (-not $curRoot) {
        Write-Host "  [note] 没有挂载过库路径，跳过冒烟" -ForegroundColor DarkGray
    }
    else {
        # 必须发 UTF-8 字节：PowerShell 默认按系统代码页编码 body，中文路径会变成 ????
        $payload = @{ root = $curRoot } | ConvertTo-Json -Compress
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
        $resp = (Invoke-WebRequest "$api/api/set-root" -Method Post -Body $bytes -ContentType 'application/json; charset=utf-8' -UseBasicParsing -Headers $hdr -TimeoutSec 20).Content | ConvertFrom-Json

        if (-not $resp.ok) {
            Fail "set-root 返回失败：$($resp.error)"
            $smokeOk = $false
        }
        else {
            # 等扫描结束（最多 60 秒）
            $done = $false
            for ($i = 0; $i -lt 60; $i++) {
                Start-Sleep -Milliseconds 1000
                $mm = (Invoke-WebRequest "$api/api/apps" -UseBasicParsing -Headers $hdr -TimeoutSec 8).Content | ConvertFrom-Json
                if (-not $mm.meta.scanning) { $done = $true; break }
            }
            if (-not $done) {
                Fail "set-root 后扫描 60 秒未结束（scanning 一直为 true）"
                $smokeOk = $false
            }
            elseif ($mm.meta.scanOk -ne $true) {
                Fail "扫描失败：$($mm.meta.scanErr)"
                $smokeOk = $false
            }
            elseif ($mm.meta.count -le 0) {
                Fail "扫描成功但条目为 0"
                $smokeOk = $false
            }
            else {
                Pass "set-root 冒烟通过（$($mm.meta.count) 条目，scanOk=true）"
            }
        }
    }
}
catch {
    Fail "set-root 冒烟异常：$($_.Exception.Message)"
    $smokeOk = $false
}

# 10. Python 语法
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
