# 中文路径与输出兼容：PowerShell 默认按系统代码页(GBK)输出，
# Python 端按 UTF-8 解码会乱码，这里强制统一成 UTF-8。
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

﻿#requires -Version 5.1
# 「启动菜单」图标 v2：街机摇杆（球 + 杆 + 机台底座 + 霓虹台面）
# ICO 打包：小尺寸用 DIB（BITMAPINFOHEADER + BGRA + AND mask），256 用 PNG
# —— 之前全用 PNG-in-ICO，可 Windows 的资源管理器对 16/32 的 PNG 条目不认，桌面就显示成一张白纸
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$out = Join-Path $PSScriptRoot 'icon.ico'
$pngOut = Join-Path $PSScriptRoot 'data\icon-256.png'

$cs = @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class ArcadeGlyph
{
    static Color C(string hex) { return ColorTranslator.FromHtml(hex); }

    static GraphicsPath RoundRect(RectangleF r, float rad)
    {
        var p = new GraphicsPath();
        float d = rad * 2f;
        if (d <= 0.5f) { p.AddRectangle(r); return p; }
        float lim = Math.Min(r.Width, r.Height);
        if (d > lim) d = lim;
        p.AddArc(r.X, r.Y, d, d, 180, 90);
        p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }

    static ColorBlend Rainbow()
    {
        var cb = new ColorBlend();
        cb.Colors = new Color[] {
            C("#ff2d55"), C("#ff8a00"), C("#ffe600"), C("#37ff6b"),
            C("#00e5ff"), C("#4d7cff"), C("#b14dff"), C("#ff2d9e")
        };
        cb.Positions = new float[] { 0f, .14f, .29f, .43f, .57f, .71f, .86f, 1f };
        return cb;
    }

    static ColorBlend RainbowAlpha(int a)
    {
        var src = Rainbow();
        var cols = new Color[src.Colors.Length];
        for (int i = 0; i < cols.Length; i++)
            cols[i] = Color.FromArgb(a, src.Colors[i].R, src.Colors[i].G, src.Colors[i].B);
        var cb = new ColorBlend();
        cb.Colors = cols;
        cb.Positions = src.Positions;
        return cb;
    }

    public static Bitmap Render(int S)
    {
        var bmp = new Bitmap(S, S, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.CompositingQuality = CompositingQuality.HighQuality;
            g.Clear(Color.Transparent);

            float pad = S * 0.040f;
            var board = new RectangleF(pad, pad, S - pad * 2, S - pad * 2);

            // 底板：深色
            using (var gp = RoundRect(board, S * 0.205f))
            using (var br = new LinearGradientBrush(board, C("#1a2740"), C("#06090f"), 90f))
            {
                g.FillPath(br, gp);
            }
            using (var gp = RoundRect(board, S * 0.205f))
            using (var pen = new Pen(Color.FromArgb(38, 255, 255, 255), Math.Max(0.5f, S * 0.005f)))
            {
                g.DrawPath(pen, gp);
            }

            // 显示器外壳：深色金属 + RGB 霓虹描边（先一层光晕，再一条实线）
            var shell = new RectangleF(S * 0.135f, S * 0.170f, S * 0.730f, S * 0.480f);
            float shellR = S * 0.058f;
            using (var gp = RoundRect(shell, shellR))
            using (var br = new LinearGradientBrush(shell, C("#33465f"), C("#101827"), 90f))
            {
                g.FillPath(br, gp);
            }
            using (var gp = RoundRect(shell, shellR))
            using (var br = new LinearGradientBrush(shell, Color.Red, Color.Blue, 40f))
            {
                br.InterpolationColors = RainbowAlpha(58);
                using (var pen = new Pen(br, Math.Max(1.2f, S * 0.030f)))
                {
                    g.DrawPath(pen, gp);
                }
            }
            using (var gp = RoundRect(shell, shellR))
            using (var br = new LinearGradientBrush(shell, Color.Red, Color.Blue, 40f))
            {
                br.InterpolationColors = Rainbow();
                using (var pen = new Pen(br, Math.Max(0.8f, S * 0.0125f)))
                {
                    g.DrawPath(pen, gp);
                }
            }

            // 屏幕：深色，里面放内容
            var scr = new RectangleF(S * 0.180f, S * 0.214f, S * 0.640f, S * 0.392f);
            using (var gp = RoundRect(scr, S * 0.032f))
            using (var br = new LinearGradientBrush(scr, C("#0b1220"), C("#182535"), 90f))
            {
                g.FillPath(br, gp);
            }
            // 屏内一道很淡的顶光，屏幕不至于死黑
            using (var gp = RoundRect(scr, S * 0.032f))
            {
                var save = g.Save();
                g.SetClip(gp);
                using (var br = new LinearGradientBrush(
                    new RectangleF(scr.X - S * 0.2f, scr.Y - S * 0.3f, scr.Width + S * 0.4f, scr.Height + S * 0.6f),
                    Color.FromArgb(40, 150, 200, 255), Color.FromArgb(0, 150, 200, 255), 60f))
                {
                    g.FillRectangle(br, scr);
                }
                g.Restore(save);
            }

            // 屏内：白色实心手柄 —— 两侧直斜边（不外鼓）、顶上一对圆肩键、底部两只圆脚夹浅凹
            float bx = S * 0.180f, by = S * 0.258f, bw = S * 0.640f, bh = S * 0.310f;
            Func<float, float, PointF> Q = (x, y) => new PointF(bx + x * bw, by + y * bh);
            using (var padPath = new GraphicsPath())
            {
                padPath.StartFigure();
                padPath.AddLine(Q(0.230f, 0.912f), Q(0.230f, 0.912f));
                padPath.AddBezier(Q(0.230f, 0.912f), Q(0.120f, 0.895f), Q(0.064f, 0.760f), Q(0.070f, 0.620f));
                padPath.AddBezier(Q(0.070f, 0.620f), Q(0.102f, 0.500f), Q(0.170f, 0.250f), Q(0.215f, 0.105f));
                padPath.AddBezier(Q(0.215f, 0.105f), Q(0.222f, 0.062f), Q(0.240f, 0.030f), Q(0.282f, 0.030f));
                padPath.AddLine(Q(0.282f, 0.030f), Q(0.318f, 0.030f));
                padPath.AddBezier(Q(0.318f, 0.030f), Q(0.352f, 0.030f), Q(0.360f, 0.098f), Q(0.396f, 0.098f));
                padPath.AddLine(Q(0.396f, 0.098f), Q(0.604f, 0.098f));
                padPath.AddBezier(Q(0.604f, 0.098f), Q(0.640f, 0.098f), Q(0.648f, 0.030f), Q(0.682f, 0.030f));
                padPath.AddLine(Q(0.682f, 0.030f), Q(0.718f, 0.030f));
                padPath.AddBezier(Q(0.718f, 0.030f), Q(0.760f, 0.030f), Q(0.778f, 0.062f), Q(0.785f, 0.105f));
                padPath.AddBezier(Q(0.785f, 0.105f), Q(0.830f, 0.250f), Q(0.898f, 0.500f), Q(0.930f, 0.620f));
                padPath.AddBezier(Q(0.930f, 0.620f), Q(0.936f, 0.760f), Q(0.880f, 0.895f), Q(0.770f, 0.912f));
                padPath.AddBezier(Q(0.770f, 0.912f), Q(0.706f, 0.928f), Q(0.664f, 0.856f), Q(0.622f, 0.792f));
                padPath.AddBezier(Q(0.622f, 0.792f), Q(0.578f, 0.730f), Q(0.532f, 0.716f), Q(0.500f, 0.736f));
                padPath.AddBezier(Q(0.500f, 0.736f), Q(0.468f, 0.716f), Q(0.422f, 0.730f), Q(0.378f, 0.792f));
                padPath.AddBezier(Q(0.378f, 0.792f), Q(0.336f, 0.856f), Q(0.294f, 0.928f), Q(0.230f, 0.912f));
                padPath.CloseFigure();

                var gbox = padPath.GetBounds();
                using (var br = new LinearGradientBrush(gbox, Color.Red, Color.Blue, 28f))
                {
                    br.InterpolationColors = RainbowAlpha(60);
                    using (var pen = new Pen(br, S * 0.034f))
                    {
                        pen.LineJoin = LineJoin.Round;
                        g.DrawPath(pen, padPath);
                    }
                }
                using (var br = new LinearGradientBrush(gbox, Color.Red, Color.Blue, 28f))
                {
                    br.InterpolationColors = Rainbow();
                    using (var pen = new Pen(br, S * 0.018f))
                    {
                        pen.LineJoin = LineJoin.Round;
                        g.DrawPath(pen, padPath);
                    }
                }
                using (var br = new SolidBrush(Color.FromArgb(255, 250, 253, 255)))
                {
                    g.FillPath(br, padPath);
                }

                var cut = Color.FromArgb(255, 16, 26, 40);
                float jx = bx + bw * 0.300f, jy = by + bh * 0.490f, jr = S * 0.047f;
                float ax = bx + bw * 0.700f, ay = jy;
                float off = S * 0.030f, br2 = S * 0.0155f;
                using (var br = new SolidBrush(cut))
                {
                    g.FillEllipse(br, jx - jr, jy - jr, jr * 2, jr * 2);
                    g.FillEllipse(br, ax - br2, ay - off - br2, br2 * 2, br2 * 2);
                    g.FillEllipse(br, ax - br2, ay + off - br2, br2 * 2, br2 * 2);
                    g.FillEllipse(br, ax - off - br2, ay - br2, br2 * 2, br2 * 2);
                    g.FillEllipse(br, ax + off - br2, ay - br2, br2 * 2, br2 * 2);
                }
                using (var br = new SolidBrush(Color.FromArgb(255, 250, 253, 255)))
                {
                    g.FillEllipse(br, jx - jr * 0.42f, jy - jr * 0.42f, jr * 0.84f, jr * 0.84f);
                }
                padPath.Dispose();
            }
            // 支架
            var neck = new RectangleF(S * 0.452f, S * 0.650f, S * 0.096f, S * 0.110f);
            using (var gp = RoundRect(neck, S * 0.014f))
            using (var br = new LinearGradientBrush(neck, C("#4a5e7e"), C("#1b2436"), 0f))
            {
                g.FillPath(br, gp);
            }

            // 底座：深色 + 顶沿 RGB 细线
            var foot = new RectangleF(S * 0.245f, S * 0.760f, S * 0.510f, S * 0.062f);
            using (var gp = RoundRect(foot, S * 0.031f))
            using (var br = new LinearGradientBrush(foot, C("#2c3c56"), C("#0d1420"), 90f))
            {
                g.FillPath(br, gp);
            }
            using (var gp = RoundRect(foot, S * 0.031f))
            using (var pen = new Pen(Color.FromArgb(40, 255, 255, 255), Math.Max(0.4f, S * 0.004f)))
            {
                g.DrawPath(pen, gp);
            }
            var neon = new RectangleF(S * 0.245f, S * 0.760f, S * 0.510f, S * 0.015f);
            using (var gp = RoundRect(neon, S * 0.0075f))
            using (var br = new LinearGradientBrush(neon, Color.Red, Color.Blue, 0f))
            {
                br.InterpolationColors = Rainbow();
                g.FillPath(br, gp);
            }
        }
        return bmp;
    }
    // 32bpp 位图 → ICO 的 DIB 条目（BITMAPINFOHEADER + 自下而上 BGRA + AND mask）
    public static byte[] ToDib(Bitmap bmp)
    {
        int w = bmp.Width, h = bmp.Height;
        var data = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        byte[] px = new byte[data.Stride * h];
        Marshal.Copy(data.Scan0, px, 0, px.Length);
        bmp.UnlockBits(data);

        var ms = new MemoryStream();
        var bw = new BinaryWriter(ms);
        bw.Write((Int32)40);
        bw.Write((Int32)w);
        bw.Write((Int32)(h * 2));
        bw.Write((Int16)1);
        bw.Write((Int16)32);
        bw.Write((Int32)0);
        bw.Write((Int32)(w * h * 4));
        bw.Write((Int32)0); bw.Write((Int32)0);
        bw.Write((Int32)0); bw.Write((Int32)0);
        for (int y = h - 1; y >= 0; y--) bw.Write(px, y * data.Stride, w * 4);
        int andStride = ((w + 31) / 32) * 4;
        bw.Write(new byte[andStride * h]);
        bw.Flush();
        var arr = ms.ToArray();
        bw.Dispose();
        return arr;
    }
}
'@
Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing

$master = [ArcadeGlyph]::Render(512)
$sizes = @(16, 24, 32, 48, 64, 128, 256)
$entries = New-Object System.Collections.ArrayList

foreach ($s in $sizes) {
    $b = New-Object System.Drawing.Bitmap($s, $s, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($b)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.DrawImage($master, (New-Object System.Drawing.Rectangle(0, 0, $s, $s)), 0, 0, 512, 512, [System.Drawing.GraphicsUnit]::Pixel)
    $g.Dispose()

    if ($s -eq 256) {
        $msPng = New-Object System.IO.MemoryStream
        $b.Save($msPng, [System.Drawing.Imaging.ImageFormat]::Png)
        [void]$entries.Add(@{ Size = $s; Bytes = $msPng.ToArray() })
        $dir = Split-Path $pngOut -Parent
        if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
        [System.IO.File]::WriteAllBytes($pngOut, $msPng.ToArray())
        $msPng.Dispose()
    } else {
        [void]$entries.Add(@{ Size = $s; Bytes = [ArcadeGlyph]::ToDib($b) })
    }
    $b.Dispose()
}
$master.Dispose()

$ico = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($ico)
$bw.Write([UInt16]0)
$bw.Write([UInt16]1)
$bw.Write([UInt16]$entries.Count)
$offset = 6 + 16 * $entries.Count
foreach ($p in $entries) {
    $dim = 0
    if ($p.Size -lt 256) { $dim = $p.Size }
    $bw.Write([Byte]$dim)
    $bw.Write([Byte]$dim)
    $bw.Write([Byte]0)
    $bw.Write([Byte]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]32)
    $bw.Write([UInt32]$p.Bytes.Length)
    $bw.Write([UInt32]$offset)
    $offset += $p.Bytes.Length
}
foreach ($p in $entries) { $bw.Write($p.Bytes) }
$bw.Flush()
[System.IO.File]::WriteAllBytes($out, $ico.ToArray())
$bw.Dispose(); $ico.Dispose()

Write-Output "ICON: $out ($([Math]::Round((Get-Item $out).Length / 1024, 1)) KB, $($entries.Count) sizes: $($sizes -join '/'))"
Write-Output "PNG : $pngOut"

# 再复制一份带内容哈希的：快捷方式指向它。
# Windows 按「路径 + 修改时间」缓存图标，同一路径改内容常常不刷新；
# 换个没见过的文件名，缓存必然失效，桌面立刻换图。
$hash = (Get-FileHash $out -Algorithm MD5).Hash.Substring(0, 6).ToLower()
Copy-Item $out (Join-Path $PSScriptRoot "icon-$hash.ico") -Force

# 关键：快捷方式引用的 ico 必须放在 C 盘用户目录。
# 实测本机 D: 盘上的 ico，资源管理器（explorer.exe）解析不出，桌面只能显示成一张白纸；
# 同一文件复制到 %LOCALAPPDATA%\StartMenu\ 就正常。
$iconHome = Join-Path $env:LOCALAPPDATA 'StartMenu'
if (-not (Test-Path $iconHome)) { New-Item -ItemType Directory -Path $iconHome -Force | Out-Null }
$lnkIcon = Join-Path $iconHome "icon-$hash.ico"
Copy-Item $out $lnkIcon -Force
Get-ChildItem $iconHome -Filter 'icon-*.ico' | Where-Object { $_.Name -ne "icon-$hash.ico" } | Remove-Item -Force -ErrorAction SilentlyContinue
Get-ChildItem $PSScriptRoot -Filter 'icon-*.ico' | Where-Object { $_.Name -ne "icon-$hash.ico" } | Remove-Item -Force -ErrorAction SilentlyContinue
# favicon：Edge 的 --app 窗口在任务栏用的是页面 favicon，这里同步一份给 web/
$webIcon = Join-Path $PSScriptRoot 'web\icon.png'
$webDir = Split-Path $webIcon -Parent
if (-not (Test-Path $webDir)) { New-Item -ItemType Directory -Path $webDir -Force | Out-Null }
Copy-Item $pngOut $webIcon -Force
# 同时给一份 .ico（某些场景认 ico）
Copy-Item $out (Join-Path $webDir 'icon.ico') -Force
# favicon 的 URL 带上内容哈希：Edge 的任务栏图标缓存按 URL 记，不换 URL 就一直是旧图
$idx = Join-Path $PSScriptRoot 'web\index.html'
if (Test-Path $idx) {
    $h = (Get-FileHash $pngOut -Algorithm MD5).Hash.Substring(0, 8).ToLower()
    $html = [System.IO.File]::ReadAllText($idx, [System.Text.Encoding]::UTF8)
    $html = [regex]::Replace($html, '/icon\.png(\?v=[0-9a-z]+)?', "/icon.png?v=$h")
    [System.IO.File]::WriteAllText($idx, $html, (New-Object System.Text.UTF8Encoding($false)))
    Write-Output "FAVICON_VER=$h"
}
Write-Output "FAVICON=$webIcon"
Write-Output "LNK_ICON=$lnkIcon"
