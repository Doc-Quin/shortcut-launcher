$root = 'C:\Users\Administrator\Desktop\快捷方式'

# 0) 先存一份可回滚清单
$backup = Join-Path 'D:\DsWorkSpace\game-launcher\data' 'reorg-backup.txt'
Get-ChildItem $root -Recurse -File | ForEach-Object { $_.FullName } |
  Set-Content -Path $backup -Encoding UTF8
Write-Output ("清单已存: " + $backup)

# 1) 根目录散放条目 → 目标分类
$map = @{
  '游戏'  = @('#0 MuMu安卓设备','王者荣耀世界','王者万象棋','A启动器.exe','绝区零')
  '工具'  = @('360安全卫士','360软件管家','360压缩','Everything','图吧工具箱2025','Clash Verge',
              'Internet Download Manager','迅雷','NVIDIA App','ToDesk','爱思助手','百度网盘',
              '格式工厂','格式播放器','ero')
  '社交'  = @('QQ','微信','Discord','飞书','腾讯会议')
  '开发'  = @('Visual Studio Code','Git Bash','GitHub Desktop','DeepSeek Harness',
              'Unity Hub','Unity 2022.3.42f1c1','Unreal Engine','VMware Workstation Pro','RPG Maker MV')
  '创作'  = @('Blender','Aseprite','FL Studio 20 (32bit)','FL Studio 20 (64bit)')
  '办公'  = @('Excel','Word','PowerPoint')
  '影音'  = @('PotPlayer 64 bit')
  '其他'  = @('杂项')
}

$moved = 0; $miss = @()
foreach ($cat in $map.Keys) {
    $dir = Join-Path $root $cat
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }

    foreach ($base in $map[$cat]) {
        # 只在根目录找
        $hit = Get-ChildItem $root -File | Where-Object { $_.BaseName -eq $base }
        if (-not $hit) { $miss += $base; continue }
        foreach ($f in $hit) {
            $target = Join-Path $dir $f.Name
            if (Test-Path $target) { continue }
            Move-Item $f.FullName $target -Force
            $moved++
            Write-Output ("  " + $f.Name + "  →  " + $cat)
        }
    }
}

Write-Output ("--- 移动完成: $moved 个 ---")
if ($miss.Count -gt 0) { Write-Output ("未找到: " + ($miss -join ', ')) }

# 2) 剩下的根目录文件
$left = Get-ChildItem $root -File | Select-Object -ExpandProperty Name
Write-Output ("根目录剩余: " + $(if ($left) { $left -join ', ' } else { '(无)' }))
