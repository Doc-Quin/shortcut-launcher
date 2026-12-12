#requires -Version 5.1
# 中文路径与输出兼容：PowerShell 默认按系统代码页(GBK)输出，
# Python 端按 UTF-8 解码会乱码，这里强制统一成 UTF-8。
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

# Fixes build.ps1 BOM (editors strip it, PS5.1 then reads UTF-8 as GBK and chokes
# on the Chinese comments) and then runs it. Use this wrapper after editing build.ps1.
param([string]$Root = '')
$ErrorActionPreference = 'Stop'
$f = Join-Path $PSScriptRoot 'build.ps1'
$c = [System.IO.File]::ReadAllText($f, [System.Text.Encoding]::UTF8)
[System.IO.File]::WriteAllText($f, $c, (New-Object System.Text.UTF8Encoding($true)))
$errs = $null
[void][System.Management.Automation.Language.Parser]::ParseFile($f, [ref]$null, [ref]$errs)
if ($errs.Count) {
    $errs | Select-Object -First 3 | ForEach-Object { "ERR $($_.Extent.StartLineNumber): $($_.Message)" }
    exit 1
}
if ([string]::IsNullOrWhiteSpace($Root)) { & $f } else { & $f -Root $Root }