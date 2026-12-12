#requires -Version 5.1
# 中文路径与输出兼容：PowerShell 默认按系统代码页(GBK)输出，
# Python 端按 UTF-8 解码会乱码，这里强制统一成 UTF-8。
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

# 包装 build.ps1：补 UTF-8 BOM、语法校验、自动带上已挂载的 root。
param([string]$Root = '')
$ErrorActionPreference = 'Stop'
$f = Join-Path $PSScriptRoot 'build.ps1'

# 1) 补 BOM 并校验语法（编辑器常把 BOM 剥掉，PS5.1 会把 UTF-8 当 GBK 读）
$c = [System.IO.File]::ReadAllText($f, [System.Text.Encoding]::UTF8)
[System.IO.File]::WriteAllText($f, $c, (New-Object System.Text.UTF8Encoding($true)))
$errs = $null
[void][System.Management.Automation.Language.Parser]::ParseFile($f, [ref]$null, [ref]$errs)
if ($errs.Count) {
    $errs | Select-Object -First 3 | ForEach-Object { "ERR $($_.Extent.StartLineNumber): $($_.Message)" }
    exit 1
}

# 2) 没传 -Root 就用 data\library.json 里已挂载的路径，
#    否则 build.ps1 的 Pick-Root 会一路回退到「开始菜单\程序」扫出一堆英文分类。
if ([string]::IsNullOrWhiteSpace($Root)) {
    $libPath = Join-Path $PSScriptRoot 'data\library.json'
    if (Test-Path $libPath) {
        try {
            $lib = Get-Content $libPath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($lib.root -and (Test-Path -LiteralPath $lib.root)) { $Root = $lib.root }
        } catch {
            Write-Host "  [warn] library.json 读取失败，回退自动探测"
        }
    }
}

if ([string]::IsNullOrWhiteSpace($Root)) {
    & $f
} else {
    Write-Host "  root: $Root"
    & $f -Root $Root
}
