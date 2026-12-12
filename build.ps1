param(
    [string]$Root = ''
)

# 中文路径与输出兼容：PowerShell 默认按系统代码页(GBK)输出，
# Python 端按 UTF-8 解码会乱码，这里强制统一成 UTF-8。
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

<#
  扫描快捷方式目录 → data\apps.json + data\icons\*.png
  由 launcher.py 在数据缺失时自动调用，也可单独运行来刷新。

  图标策略（按质量从高到低）：
    1. 快捷方式 IconLocation 指向的资源，用 PrivateExtractIcons 直接要 256×256
    2. 目标 exe/dll/ico 本体
    3. Steam 游戏：取 Steam 本地 librarycache 里的商店 logo（比 exe 里的图标好看得多）
    4. 兜底：Shell 图标列表
  拿到图之后统一 Normalize：裁掉透明边 → 等比缩放到 232 → 居中贴进 256×256 画布，
  这样 16px 的老图标和 256px 的新图标在网格里大小才一致。
#>

function Pick-Root {
    # 1) 桌面\快捷方式  2) 开始菜单\程序  3) 桌面本身
    $desk = [Environment]::GetFolderPath('Desktop')
    $c1 = Join-Path $desk '快捷方式'
    if (Test-Path $c1) { return $c1 }
    $c2 = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
    if (Test-Path $c2) { return $c2 }
    if (Test-Path $desk) { return $desk }
    return $c1
}

$ErrorActionPreference = 'Stop'
$here    = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$dataDir = Join-Path $here 'data'
$iconDir = Join-Path $dataDir 'icons'
New-Item -ItemType Directory -Force -Path $iconDir | Out-Null

Add-Type -AssemblyName System.Drawing

if (-not ('IconTool' -as [type])) {
    Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public class IconTool
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct SHFILEINFO
    {
        public IntPtr hIcon;
        public int iIcon;
        public uint dwAttributes;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szDisplayName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)]  public string szTypeName;
    }

    [ComImport(), Guid("46EB5926-582E-4017-9FDF-E8998DAA0950"),
     InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IImageList
    {
        [PreserveSig] int Add(IntPtr hbmImage, IntPtr hbmMask, ref int pi);
        [PreserveSig] int ReplaceIcon(int i, IntPtr hicon, ref int pi);
        [PreserveSig] int SetOverlayImage(int iImage, int iOverlay);
        [PreserveSig] int Replace(int i, IntPtr hbmImage, IntPtr hbmMask);
        [PreserveSig] int AddMasked(IntPtr hbmImage, int crMask, ref int pi);
        [PreserveSig] int Draw(IntPtr pimldp);
        [PreserveSig] int Remove(int i);
        [PreserveSig] int GetIcon(int i, int flags, out IntPtr picon);
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr SHGetFileInfo(string pszPath, uint dwFileAttributes,
        ref SHFILEINFO psfi, uint cbFileInfo, uint uFlags);

    [DllImport("shell32.dll")]
    static extern int SHGetImageList(int iImageList, ref Guid riid, out IntPtr ppv);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int PrivateExtractIcons(string lpszFile, int nIconIndex,
        int cxIcon, int cyIcon, IntPtr[] phicon, IntPtr[] piconid, int nIcons, uint flags);

    [DllImport("user32.dll")]
    static extern bool DestroyIcon(IntPtr hIcon);

    [DllImport("user32.dll")]
    static extern bool DrawIconEx(IntPtr hdc, int xLeft, int yTop, IntPtr hIcon,
        int cxWidth, int cyWidth, int istepIfAniCur, IntPtr hbrFlickerFreeDraw, uint diFlags);

    const uint SHGFI_SYSICONINDEX = 0x4000;
    const int  SHIL_LARGE = 0, SHIL_EXTRALARGE = 2, SHIL_JUMBO = 4;
    const uint DI_NORMAL = 3;
    const int  ILD_TRANSPARENT = 1;

    static readonly Guid IID_IImageList = new Guid("46EB5926-582E-4017-9FDF-E8998DAA0950");

    static Bitmap Render(IntPtr hIcon, int size)
    {
        Bitmap bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(bmp))
        {
            g.Clear(Color.Transparent);
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            IntPtr dc = g.GetHdc();
            try { DrawIconEx(dc, 0, 0, hIcon, size, size, 0, IntPtr.Zero, DI_NORMAL); }
            finally { g.ReleaseHdc(dc); }
        }
        return bmp;
    }

    // 从文件（exe / dll / ico / png）按索引取指定尺寸的图标
    public static Bitmap FromFile(string file, int index, int size)
    {
        if (String.IsNullOrEmpty(file)) return null;
        try
        {
            IntPtr[] hs = new IntPtr[1];
            IntPtr[] ids = new IntPtr[1];
            int n = PrivateExtractIcons(file, index < 0 ? 0 : index, size, size, hs, ids, 1, 0);
            if (n <= 0 || hs[0] == IntPtr.Zero) return null;
            Bitmap b = Render(hs[0], size);
            DestroyIcon(hs[0]);
            return b;
        }
        catch { return null; }
    }

    // 直接读图片文件（Steam 的商店 logo 是 png/jpg）
    public static Bitmap FromImage(string file)
    {
        if (String.IsNullOrEmpty(file)) return null;
        try
        {
            using (Image img = Image.FromFile(file))
            {
                Bitmap b = new Bitmap(img.Width, img.Height, PixelFormat.Format32bppArgb);
                using (Graphics g = Graphics.FromImage(b))
                {
                    g.Clear(Color.Transparent);
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    g.DrawImage(img, 0, 0, img.Width, img.Height);
                }
                return b;
            }
        }
        catch { return null; }
    }

    // Shell 图标列表兜底（lnk / url / 未知类型）
    public static Bitmap FromShell(string path, int size)
    {
        if (String.IsNullOrEmpty(path)) return null;
        try
        {
            SHFILEINFO shfi = new SHFILEINFO();
            IntPtr r = SHGetFileInfo(path, 0, ref shfi, (uint)Marshal.SizeOf(shfi), SHGFI_SYSICONINDEX);
            if (r == IntPtr.Zero) return null;

            int[] levels = new int[] { SHIL_JUMBO, SHIL_EXTRALARGE, SHIL_LARGE };
            foreach (int lv in levels)
            {
                Guid iid = IID_IImageList;
                IntPtr ppv;
                if (SHGetImageList(lv, ref iid, out ppv) != 0 || ppv == IntPtr.Zero) continue;
                try
                {
                    IImageList list = (IImageList)Marshal.GetObjectForIUnknown(ppv);
                    IntPtr hic;
                    if (list.GetIcon(shfi.iIcon, ILD_TRANSPARENT, out hic) == 0 && hic != IntPtr.Zero)
                    {
                        Bitmap b = Render(hic, size);
                        DestroyIcon(hic);
                        if (b != null) return b;
                    }
                }
                catch { }
                finally { if (ppv != IntPtr.Zero) Marshal.Release(ppv); }
            }
            return null;
        }
        catch { return null; }
    }

    // 裁透明边 → 等比缩放到 content → 居中贴进 canvas 画布
    public static float LastAspect = 1f;

    public static Bitmap Normalize(Bitmap src, int canvas, int content)
    {
        if (src == null) return null;
        Bitmap flat = null;
        try
        {
            int w = src.Width, h = src.Height;
            // 统一重绘成 32bppArgb，避免索引色格式处理不了
            flat = new Bitmap(w, h, PixelFormat.Format32bppArgb);
            using (Graphics g = Graphics.FromImage(flat)) g.DrawImage(src, 0, 0, w, h);

            Rectangle full = new Rectangle(0, 0, w, h);
            BitmapData bd = flat.LockBits(full, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
            int stride = bd.Stride;
            byte[] buf = new byte[stride * h];
            Marshal.Copy(bd.Scan0, buf, 0, buf.Length);
            flat.UnlockBits(bd);

            int minX = w, minY = h, maxX = -1, maxY = -1;
            for (int y = 0; y < h; y++)
            {
                int row = y * stride;
                for (int x = 0; x < w; x++)
                {
                    if (buf[row + x * 4 + 3] > 12)
                    {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }
            if (maxX < 0) return null;

            Rectangle srcRect = new Rectangle(minX, minY, maxX - minX + 1, maxY - minY + 1);
            LastAspect = (float)srcRect.Width / (float)srcRect.Height;
            double scale = (double)content / Math.Max(srcRect.Width, srcRect.Height);
            int dw = Math.Max(1, (int)Math.Round(srcRect.Width * scale));
            int dh = Math.Max(1, (int)Math.Round(srcRect.Height * scale));

            Bitmap outB = new Bitmap(canvas, canvas, PixelFormat.Format32bppArgb);
            using (Graphics g = Graphics.FromImage(outB))
            {
                g.Clear(Color.Transparent);
                g.CompositingQuality = CompositingQuality.HighQuality;
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.DrawImage(flat, new Rectangle((canvas - dw) / 2, (canvas - dh) / 2, dw, dh),
                            srcRect, GraphicsUnit.Pixel);
            }
            return outB;
        }
        catch { return null; }
        finally { if (flat != null) flat.Dispose(); }
    }
}
'@
}

function Get-Md5Id([string]$text) {
    $md5 = [System.Security.Cryptography.MD5]::Create()
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($text)
    $hash = $md5.ComputeHash($bytes)
    $md5.Dispose()
    ($hash | ForEach-Object { $_.ToString('x2') }) -join ''
}

function Get-UrlTarget([string]$file) {
    try {
        foreach ($line in [System.IO.File]::ReadAllLines($file)) {
            if ($line -match '^\s*URL\s*=\s*(.+?)\s*$') { return $Matches[1] }
        }
    } catch { }
    return ''
}

# 单色大块（Windows 默认"未知文件/网页"白纸图标）不值得显示，交给前端字母块
function Test-BoringIcon([System.Drawing.Bitmap]$bmp) {
    try {
        $step = [Math]::Max(1, [int]($bmp.Width / 16))
        $colors = @{}
        $n = 0; $sumL = 0
        for ($y = 0; $y -lt $bmp.Height; $y += $step) {
            for ($x = 0; $x -lt $bmp.Width; $x += $step) {
                $p = $bmp.GetPixel($x, $y)
                if ($p.A -lt 40) { continue }
                $n++
                $sumL += ($p.R + $p.G + $p.B) / 3
                $key = '{0},{1},{2}' -f [int]($p.R / 32), [int]($p.G / 32), [int]($p.B / 32)
                if ($colors.ContainsKey($key)) { $colors[$key]++ } else { $colors[$key] = 1 }
            }
        }
        if ($n -eq 0) { return $true }
        $top = ($colors.Values | Measure-Object -Maximum).Maximum
        $avgL = $sumL / $n
        if (($top / $n) -gt 0.80 -and $avgL -gt 198) { return $true }
        return $false
    } catch { return $false }
}

function Get-SteamAppId([string]$a) {
    if ($a -match 'steam://rungameid/(\d+)') { return $Matches[1] }
    return ''
}

$script:steamRoot = $null
function Get-SteamRoot() {
    if ($script:steamRoot) { return $script:steamRoot }
    $p = ''
    try { $p = [string](Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction Stop).SteamPath } catch { }
    if (-not $p) { try { $p = [string](Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam' -ErrorAction Stop).InstallPath } catch { } }
    if ($p) { $p = $p -replace '/', '\' }
    $script:steamRoot = $p
    return $p
}

# Steam 会在本地缓存商店 logo，比 exe 里那张 32px 的强太多
function Get-SteamLogo([string]$appid) {
    if (-not $Root) { $Root = Pick-Root }
$steamPath = Get-SteamRoot
    if (-not $steamPath) { return '' }
    $cache = Join-Path $steamPath 'appcache\librarycache'
    $names = @(
        "$appid\logo.png",
        "$appid\library_600x900.jpg",
        "$appid\header.jpg",
        "${appid}_icon.jpg",
        "$appid\icon.jpg"
    )
    foreach ($n in $names) {
        $p = Join-Path $cache $n
        if (Test-Path -LiteralPath $p) { return $p }
    }
    return ''
}

# ---- 隐藏名单：不想出现在菜单里的条目 ----
# 内置几条 + 同目录 hide.txt（一行一个，支持 * 通配，按快捷方式显示名匹配）
$hidden = @('UU远程')
$hideFile = Join-Path $here 'hide.txt'
if (Test-Path -LiteralPath $hideFile) {
    foreach ($line in [System.IO.File]::ReadAllLines($hideFile)) {
        $t = $line.Trim()
        if ($t -and -not $t.StartsWith('#')) { $hidden += $t }
    }
}

$shell = New-Object -ComObject WScript.Shell
# 兜底：走到这里 $Root 必须是一个真实存在的目录
if (-not $Root -or -not (Test-Path -LiteralPath $Root)) { $Root = Pick-Root }
if (-not $Root -or -not (Test-Path -LiteralPath $Root)) {
    Write-Error "找不到快捷方式目录，请用 -Root 参数指定"
    exit 1
}
$rootFull = (Get-Item -LiteralPath $Root).FullName.TrimEnd('\')
# 只认 .lnk / .exe / .bat / .url / .appref-ms / .cmd / .com 和文件夹。其它后缀一律忽略。
# 只读两层：根目录的文件 → 分类「其他」；一级子文件夹的文件 → 该文件夹名。
# 第二层以下不再深入。
$exts = @('.lnk', '.exe', '.bat', '.url', '.appref-ms', '.cmd', '.com')

$files = New-Object System.Collections.ArrayList
foreach ($f in (Get-ChildItem -LiteralPath $rootFull -Force -File -ErrorAction SilentlyContinue)) {
    if ($exts -contains $f.Extension.ToLower()) { [void]$files.Add($f) }
}
foreach ($d in (Get-ChildItem -LiteralPath $rootFull -Force -Directory -ErrorAction SilentlyContinue)) {
    foreach ($f in (Get-ChildItem -LiteralPath $d.FullName -Force -File -ErrorAction SilentlyContinue)) {
        if ($exts -contains $f.Extension.ToLower()) { [void]$files.Add($f) }
    }
}

$list = New-Object System.Collections.ArrayList

foreach ($f in $files) {
    $rel = $f.FullName.Substring($rootFull.Length).TrimStart('\')
    $dirFull = $f.DirectoryName.TrimEnd('\')
    $sub = if ($dirFull -eq $rootFull) { '' } else { $dirFull.Substring($rootFull.Length).TrimStart('\') }

    $target = ''; $sargs = ''; $workdir = ''; $iconLoc = ''
    if ($f.Extension -ieq '.lnk') {
        try {
            $sc = $shell.CreateShortcut($f.FullName)
            $target  = [string]$sc.TargetPath
            $sargs   = [string]$sc.Arguments
            $workdir = [string]$sc.WorkingDirectory
            $iconLoc = [string]$sc.IconLocation
        } catch { }
    } elseif ($f.Extension -ieq '.url') {
        $target = Get-UrlTarget $f.FullName
    } else {
        $target = $f.FullName
    }

    $skip = $false
    foreach ($h in $hidden) { if ($f.BaseName -like $h) { $skip = $true; break } }
    if ($skip) { continue }

    $id = (Get-Md5Id $rel).Substring(0, 10)

    # 跳过启动器自己（否则菜单里会出现一个"游戏菜单"再开一份）
    if ($sargs -match 'launcher\.py' -or $sargs -match '启动游戏菜单\.vbs') { continue }

    $iconRel = $null
    $iconFile = Join-Path $iconDir "$id.png"
    $trusted = $false   # Steam 商店 logo 来源可信，不做白纸检测

    $bmp = $null

    # 0) UWP / Store 应用：快捷方式没有 IconLocation，TargetPath 为空，
    #    真正的目标是 AppUserModelID（形如 PackageFamilyName!AppId）。
    #    图标要从包安装目录的 assets\Square44x44Logo.targetsize-256*.png 取。
    # 注意：IconLocation 对 UWP 快捷方式是 ",0"（非空！），不能拿它当判据，只看 TargetPath。
    if ([string]::IsNullOrWhiteSpace($target)) {
        try {
            $lnkTarget = $null
            $sh = New-Object -ComObject Shell.Application
            $item = $sh.Namespace((Split-Path $f.FullName -Parent)).ParseName($f.Name)
            if ($item -and $item.IsLink) { $lnkTarget = [string]$item.GetLink.Target.Path }
            if ($lnkTarget -match '^([^!]+)\!') {
                $pfn = $Matches[1]
                $pkg = Get-AppxPackage | Where-Object { $_.PackageFamilyName -eq $pfn } | Select-Object -First 1
                if ($pkg -and $pkg.InstallLocation) {
                    $cand = Get-ChildItem (Join-Path $pkg.InstallLocation 'assets') -Filter 'Square44x44Logo.targetsize-*.png' -ErrorAction SilentlyContinue |
                            Sort-Object { [int](($_.BaseName -split 'targetsize-')[1] -split '_')[0] } -Descending |
                            Select-Object -First 1
                    if ($cand) {
                        $srcPng = $cand.FullName
                        # 用 System.Drawing 缩到 256 并裁掉透明边
                        Add-Type -AssemblyName System.Drawing
                        $srcBmp = [System.Drawing.Image]::FromFile($srcPng)
                        $side = [Math]::Max($srcBmp.Width, $srcBmp.Height)
                        $sq = New-Object System.Drawing.Bitmap 256, 256
                        $gg = [System.Drawing.Graphics]::FromImage($sq)
                        $gg.InterpolationMode = 'HighQualityBicubic'
                        $gg.Clear([System.Drawing.Color]::Transparent)
                        $gg.DrawImage($srcBmp, 0, 0, 256, 256)
                        $gg.Dispose()
                        $srcBmp.Dispose()
                        $bmp = $sq
                        Write-Output ("    UWP 图标: " + $f.BaseName)
                    }
                }
            }
        } catch {
            Write-Output ("    UWP 失败: " + $f.BaseName + " - " + $_.Exception.Message)
        }
    }

    # 1) IconLocation 指向的资源
    if ($null -eq $bmp -and $iconLoc) {
        $parts = $iconLoc -split ','
        $locPath = $parts[0].Trim('"').Trim()
        $locIdx = 0
        if ($parts.Count -gt 1) { [int]::TryParse($parts[1].Trim(), [ref]$locIdx) | Out-Null }
        if ($locPath -and (Test-Path -LiteralPath $locPath)) {
            $bmp = [IconTool]::FromFile($locPath, $locIdx, 256)
        }
    }
    # 2) 目标本体
    if ($null -eq $bmp -and $target -and $target -match '\.(exe|dll|ico)$' -and (Test-Path -LiteralPath $target)) {
        $bmp = [IconTool]::FromFile($target, 0, 256)
    }
    # 3) Steam 商店 logo
    if ($null -eq $bmp) {
        $appid = Get-SteamAppId ($sargs + ' ' + $target)
        if ($appid) {
            $logo = Get-SteamLogo $appid
            if ($logo) {
                if ($logo -match '\.(png|jpg|jpeg|bmp)$') { $bmp = [IconTool]::FromImage($logo) }
                else { $bmp = [IconTool]::FromFile($logo, 0, 256) }
                if ($bmp) { $trusted = $true }
            }
        }
    }
    # 4) Shell 图标兜底
    if ($null -eq $bmp) { $bmp = [IconTool]::FromShell($f.FullName, 256) }

    if ($null -ne $bmp) {
        if (-not $trusted -and (Test-BoringIcon $bmp)) {
            $bmp.Dispose()
        } else {
            $norm = [IconTool]::Normalize($bmp, 256, 232)
            $iconAspect = [IconTool]::LastAspect
            $bmp.Dispose()
            if ($null -ne $norm) {
                try {
                    $norm.Save($iconFile, [System.Drawing.Imaging.ImageFormat]::Png)
                    $iconRel = "icons/$id.png"
                } catch { $iconRel = $null }
                finally { $norm.Dispose() }
            }
        }
    }

    $kind = switch ($f.Extension.ToLower()) {
        '.lnk'       { 'lnk' }
        '.url'       { 'url' }
        '.exe'       { 'exe' }
        '.appref-ms' { 'appref' }
        default      { 'file' }
    }

    [void]$list.Add([pscustomobject]@{
        wide     = ($iconAspect -gt 1.9)
        id       = $id
            # 快捷方式名里如果带 .exe / .bat 之类的后缀，显示时去掉
    name     = ($f.BaseName -replace '\.(exe|bat|cmd|com|url|lnk|appref-ms)$', '')
        file     = $f.Name
        rel      = $rel
        path     = $f.FullName
        sub      = $sub
        kind     = $kind
        target   = $target
        args     = $sargs
        workdir  = $workdir
        missing  = [bool]($target -and ($target -match '^[A-Za-z]:') -and -not (Test-Path -LiteralPath $target))
        icon     = $iconRel
        modified = $f.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')
    })
}

# 同名 + 同目标 = 同一个程序的两份快捷方式，只留参数最全的那份
$ordered = @($list | Sort-Object @{ Expression = { $_.args.Length }; Descending = $true },
                               @{ Expression = { $_.rel }; Descending = $false })
$seen = @{}
$uniq = New-Object System.Collections.ArrayList
foreach ($a in $ordered) {
    $k = ($a.name.ToLower() + '|' + $a.target.ToLower())
    if ($seen.ContainsKey($k)) { continue }
    $seen[$k] = 1
    [void]$uniq.Add($a)
}
$list = $uniq

$payload = [pscustomobject]@{
    root      = $rootFull
    builtAt   = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    count     = $list.Count
    apps      = @($list | Sort-Object name)
}

$jsonPath = Join-Path $dataDir 'apps.json'
$json = $payload | ConvertTo-Json -Depth 6
[System.IO.File]::WriteAllText($jsonPath, $json, (New-Object System.Text.UTF8Encoding($false)))

Write-Output "APPS: $($list.Count) -> $jsonPath"
$withIcon = ($list | Where-Object { $_.icon }).Count
Write-Output "ICONS: $withIcon"
