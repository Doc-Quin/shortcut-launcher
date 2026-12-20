# -*- coding: utf-8 -*-
"""
启动菜单 —— 本地启动器服务
  · 扫描结果由 build.ps1 产出（data/apps.json + data/icons/*.png）
  · 本进程只做三件事：发静态页、报应用清单、按双击语义启动程序
  · 界面在 Edge 的 --app 窗口里跑，没有地址栏，看起来就是个客户端
"""
from __future__ import annotations

import ctypes
import hashlib
import json
import os
import re
import socket
import subprocess

# WebView2 启动参数：必须在 import webview 之前设好，否则 pywebview 已经读过一次。
# GPU 默认保留——动效、毛玻璃、渐变都靠它，关掉会明显发卡。
# 万一某台机器的显卡驱动和 Chromium 打架（表现为卡死/花屏/蓝屏），
# 设 MENU_NO_GPU=1 再启动，会退回纯软件渲染。
_gpu_args = "--renderer-process-limit=1 --disable-background-networking --disable-component-update"
if (os.environ.get("MENU_NO_GPU") or "").strip() == "1":
    _gpu_args += " --disable-gpu --disable-gpu-compositing --disable-gpu-rasterization --disable-software-rasterizer"
os.environ.setdefault("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", _gpu_args)

# pythonw 下 sys.stdout / sys.stderr 是 None，pywebview 的 edgechromium 后端
# （走 pythonnet/COM）在这种环境下会静默创建窗口失败——进程在跑，窗口不出现。
# 给它们一个真实文件句柄就能正常出窗。
try:
    if sys.stdout is None or sys.stderr is None:
        import io as _io
        _out = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "stdio.log"),
                    "a", encoding="utf-8", buffering=1)
        sys.stdout = sys.stdout or _out
        sys.stderr = sys.stderr or _out
except Exception:
    pass
import sys
import threading
import time
import traceback
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(BASE, "data")
WEB = os.path.join(BASE, "web")
ICONS = os.path.join(DATA, "icons")
APPS_JSON = os.path.join(DATA, "apps.json")
LOG = os.path.join(DATA, "launcher.log")

STATE = {"apps": [], "scanning": False, "scan_ok": None, "scan_err": "", "scan_count": 0, "root": "", "root_invalid": False, "builtAt": "", "port": 0, "edge": None, "shutting": False, "hwnd": 0}
LCK = threading.Lock()

# 界面设置（背景图等）单独存，不跟 apps.json 混
UI_BG_DIR = os.path.join(BASE, "data", "backgrounds")
UI_JSON = os.path.join(BASE, "data", "ui.json")




# ============ 用户挂载的程序文件夹 ============
def pick_folder_dialog() -> str:
    """弹文件夹选择框，并让它出现在最前。

    做法：先建一个 1×1、几乎全透明、TopMost 的隐藏 Form 当 owner，
    再把 FolderBrowserDialog 以它为主窗口弹出 —— 子对话框会继承 TopMost，
    因此一定浮在所有窗口之上，也不需要最小化启动菜单。
    """
    log("pick_folder: 准备弹框")
    tmp = os.path.join(DATA, "_pick_folder.ps1")
    ps = r'''
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$owner = New-Object System.Windows.Forms.Form
$owner.Text = 'pick'
$owner.FormBorderStyle = 'None'
$owner.ShowInTaskbar = $false
$owner.TopMost = $true
$owner.StartPosition = 'CenterScreen'
$owner.Size = New-Object System.Drawing.Size(2, 2)
$owner.Opacity = 0.01
$owner.Show()
$owner.Activate()

$d = New-Object System.Windows.Forms.FolderBrowserDialog
$d.Description = '选择快捷方式文件夹（里面的子文件夹名会成为分类）'
$d.ShowNewFolderButton = $false
$d.RootFolder = [System.Environment+SpecialFolder]::Desktop

$r = $d.ShowDialog($owner)
if ($r -eq [System.Windows.Forms.DialogResult]::OK) {
    [Console]::Out.Write($d.SelectedPath)
}
$owner.Close()
'''
    try:
        os.makedirs(DATA, exist_ok=True)
        with open(tmp, "w", encoding="utf-8-sig") as f:
            f.write(ps)
        r = subprocess.run(
            ["powershell.exe", "-NoProfile", "-NoLogo", "-STA", "-ExecutionPolicy", "Bypass", "-File", tmp],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            timeout=300,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        got = _decode_out(r.stdout).strip()
        log("pick_folder: 返回 " + (got or "(空/取消)"))
        return got
    except Exception:
        log("pick_folder failed:\n" + traceback.format_exc())
        return ""

MUSIC_DIR = os.path.join(WEB, "music")
MUSIC_DEF = os.path.join(MUSIC_DIR, "I Really Want to Stay At Your House.mp3")
MUSIC_EXT = (".mp3", ".wav", ".m4a", ".ogg", ".flac", ".aac")
MUSIC_MIME = {
    ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4",
    ".ogg": "audio/ogg", ".flac": "audio/flac", ".aac": "audio/aac",
}


def _audio_ok(p: str) -> bool:
    return bool(p) and os.path.isfile(p) and os.path.splitext(p)[1].lower() in MUSIC_EXT


def music_meta(p: str) -> dict:
    """实际会播放的曲目：p 可用就用它；否则回退内置曲目；内置也没有就空。"""
    p = (p or "").strip()
    if p and _audio_ok(p):
        return {"ok": True, "builtin": False, "fallback": False, "path": p,
                "name": os.path.splitext(os.path.basename(p))[0],
                "url": "/api/music?path=" + urllib.parse.quote(p, safe="")}
    if _audio_ok(MUSIC_DEF):
        return {"ok": True, "builtin": True, "fallback": bool(p), "path": "",
                "name": os.path.splitext(os.path.basename(MUSIC_DEF))[0],
                "url": "/music/" + urllib.parse.quote(os.path.basename(MUSIC_DEF))}
    return {"ok": False, "builtin": False, "fallback": bool(p), "path": "",
            "name": "", "url": ""}


def pick_music_dialog() -> str:
    """弹文件选择框挑一首音乐（TopMost 用 owner 表单，做法同 pick_folder_dialog）。"""
    log("pick_music: 准备弹框")
    tmp = os.path.join(DATA, "_pick_music.ps1")
    ps = r'''
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$owner = New-Object System.Windows.Forms.Form
$owner.Text = 'pick'
$owner.FormBorderStyle = 'None'
$owner.ShowInTaskbar = $false
$owner.TopMost = $true
$owner.StartPosition = 'CenterScreen'
$owner.Size = New-Object System.Drawing.Size(2, 2)
$owner.Opacity = 0.01
$owner.Show()
$owner.Activate()

$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Title = '选择音乐文件'
$d.Filter = '音频文件 (*.mp3;*.wav;*.m4a;*.ogg;*.flac;*.aac)|*.mp3;*.wav;*.m4a;*.ogg;*.flac;*.aac|所有文件 (*.*)|*.*'
$d.Multiselect = $false
$r = $d.ShowDialog($owner)
if ($r -eq [System.Windows.Forms.DialogResult]::OK) {
    [Console]::Out.Write($d.FileName)
}
$owner.Close()
'''
    try:
        os.makedirs(DATA, exist_ok=True)
        with open(tmp, "w", encoding="utf-8-sig") as f:
            f.write(ps)
        r = subprocess.run(
            ["powershell.exe", "-NoProfile", "-NoLogo", "-STA", "-ExecutionPolicy", "Bypass", "-File", tmp],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            timeout=300,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        got = _decode_out(r.stdout).strip()
        log("pick_music: 返回 " + (got or "(空/取消)"))
        return got
    except Exception:
        log("pick_music failed:\n" + traceback.format_exc())
        return ""


# ============ 修复图标（任务栏 / 任务管理器）============
def _exe_description(path: str) -> str:
    """读 PE 版本资源里的 FileDescription（读不到返回空串）。"""
    try:
        ver = ctypes.WinDLL("version")
        size = ver.GetFileVersionInfoSizeW(path, None)
        if not size:
            return ""
        buf = ctypes.create_string_buffer(size)
        if not ver.GetFileVersionInfoW(path, 0, size, buf):
            return ""
        trans = ctypes.c_void_p()
        ln = ctypes.c_uint32(0)
        if not ver.VerQueryValueW(buf, "\\VarFileInfo\\Translation", ctypes.byref(trans), ctypes.byref(ln)):
            return ""
        w = ctypes.cast(trans, ctypes.POINTER(ctypes.c_uint16))
        key = "\\StringFileInfo\\%04x%04x\\FileDescription" % (w[0], w[1])
        vp = ctypes.c_void_p()
        vl = ctypes.c_uint32(0)
        if not ver.VerQueryValueW(buf, key, ctypes.byref(vp), ctypes.byref(vl)):
            return ""
        return ctypes.wstring_at(vp.value).rstrip("\0")
    except Exception:
        return ""


def repair_icon() -> dict:
    """把「任务栏 / 任务管理器图标变回默认」的善后一次做完：
    ① 缺失或没改写过的 launchmenu.exe 重建；② 快捷方式重写 AUMID；
    ③ AppData 的图标文件补齐；④ 刷新图标缓存。"""
    steps, errors = [], []
    no_win = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    py_dir = os.path.dirname(sys.executable)
    exe = os.path.join(py_dir, "launchmenu.exe")

    # ① 启动器本体
    try:
        if os.path.isfile(exe) and _exe_description(exe).strip() == "启动菜单":
            steps.append("exe-ok")
        else:
            script = os.path.join(BASE, "tools", "make-app-exe.py")
            if not os.path.isfile(script):
                errors.append("缺少 tools/make-app-exe.py")
            else:
                r = subprocess.run([sys.executable, script], stdout=subprocess.PIPE,
                                   stderr=subprocess.STDOUT, timeout=180, creationflags=no_win)
                out = _decode_out(r.stdout or b"")
                if r.returncode == 0:
                    steps.append("exe")
                else:
                    errors.append("重建启动器本体失败：" + out.strip()[-200:])
    except Exception as e:
        errors.append("重建启动器本体失败：" + str(e))

    # ② 快捷方式的 AUMID
    try:
        ps1 = os.path.join(BASE, "tools", "set-aumid.ps1")
        if os.path.isfile(ps1):
            r = subprocess.run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1],
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=120, creationflags=no_win)
            out = _decode_out(r.stdout or b"")
            if "AUMID set" in out:
                steps.append("aumid")
            else:
                errors.append("没有找到可写入的快捷方式（桌面 / 任务栏）")
        else:
            errors.append("缺少 tools/set-aumid.ps1")
    except Exception as e:
        errors.append("写入快捷方式失败：" + str(e))

    # ③ AppData 里的图标文件
    try:
        src_ico = os.path.join(BASE, "icon.ico")
        dst_dir = os.path.join(os.environ.get("LOCALAPPDATA", ""), "StartMenu")
        dst_ico = os.path.join(dst_dir, "launchmenu.ico")
        if os.path.isfile(src_ico):
            os.makedirs(dst_dir, exist_ok=True)
            if not os.path.isfile(dst_ico):
                import shutil as _sh
                _sh.copyfile(src_ico, dst_ico)
                steps.append("ico")
    except Exception as e:
        errors.append("补齐图标文件失败：" + str(e))

    # ④ 刷新图标缓存
    try:
        subprocess.run(["ie4uinit.exe", "-show"], timeout=20, creationflags=no_win)
        steps.append("cache")
    except Exception:
        pass

    log("repair_icon: steps=%s errors=%s" % (steps, errors))
    return {"ok": not errors, "steps": steps, "errors": errors}


def run_build_at(root: str) -> tuple[bool, str]:
    """按指定根目录重跑 build.ps1"""
    script = os.path.join(BASE, "build.ps1")
    try:
        r = subprocess.run(
            ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass",
             "-File", script, "-Root", root],
            capture_output=True, timeout=900,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return r.returncode == 0, _decode_out(r.stdout) + _decode_out(r.stderr)
    except Exception as e:
        return False, str(e)



def auto_detect_root() -> str:
    """按顺序探测默认目录（便携用：换机器/U 盘后路径会变）"""
    home = os.path.expanduser("~")
    desk = os.path.join(home, "Desktop")
    cands = [
        os.path.join(desk, "快捷方式"),
        os.path.join(home, "OneDrive", "Desktop", "快捷方式"),
        os.path.join(home, "OneDrive", "桌面", "快捷方式"),
        os.path.join(home, "桌面", "快捷方式"),
        os.path.join(os.environ.get("APPDATA", ""), "Microsoft", "Windows", "Start Menu", "Programs"),
        desk,
    ]
    for c in cands:
        if c and os.path.isdir(c):
            return c
    return ""


def ensure_root() -> bool:
    """返回 True 表示库路径可用。

    - root 为空（首次使用）→ 自动探测一次并写回
    - root 有值但目录不存在 → 只标记失效，不静默换路径，由界面提示用户重新挂载
    """
    lib = read_lib()
    cur = (lib.get("root") or "").strip()

    if not cur:
        found = auto_detect_root()
        if found:
            lib["root"] = found
            write_lib(lib)
            STATE["root_invalid"] = False
            STATE["root"] = found
            log("首次使用，已自动探测到: " + found)
            return True
        STATE["root_invalid"] = True
        log("首次使用，但没有探测到任何快捷方式目录")
        return False

    if os.path.isdir(cur):
        STATE["root_invalid"] = False
        STATE["root"] = cur
        return True

    # 路径失效：不改配置，只标记，界面会弹提示
    STATE["root_invalid"] = True
    STATE["root"] = cur
    log("库路径失效: " + cur)
    return False

LIB_JSON = os.path.join(DATA, "library.json")




# ============ 版本与更新检查 ============
APP_VERSION = "1.8.7"
REPO_SLUG = "Doc-Quin/shortcut-launcher"
REPO_URL = "https://github.com/" + REPO_SLUG



# ============ 完整性校验码（暗码） ============
# 用途：把本程序的关键源码文件做一次 SHA-256，取摘要前 8 个十六进制位，
# 拼成 YG-XXXX-XXXX 这样的短码，显示在「关于」里。
#
# 为什么需要它：软件分发出去之后，如果有人把恶意代码注入进来再传给别人，
# 受害者中毒时没法区分「原作者的锅」和「中间人的锅」。这个码的意义是——
# 原作者手里的码是固定的，任何人改动过这五个文件，码必然变。中毒者只要
# 比对一下码就知道自己拿到的不是原版，原作者也就能自证没有注入。
#
# 注意：这不是加密，也不是防篡改签名（能被改代码的人绕过）。它的价值在于
# 「让原版的码可被公开核对」，所以码本身必须能稳定复现，不能依赖时间、
# 机器、随机数。只算文件内容，不算别的。
_FP_FILES = [
    "launcher.py",
    "web/app.js",
    "web/style.css",
    "web/index.html",
    "build.ps1",
]


def compute_fingerprint() -> str:
    h = hashlib.sha256()
    parts = []
    for rel in _FP_FILES:
        full = os.path.join(BASE, rel)
        try:
            with open(full, "rb") as f:
                data = f.read()
        except Exception:
            data = b"<<missing>>"
        h.update(rel.encode("utf-8"))
        h.update(data)
        parts.append("%s:%s" % (rel, hashlib.sha256(data).hexdigest()[:8]))
    d = h.hexdigest().upper()
    return "YG-%s-%s" % (d[:4], d[4:8])



# 远程基准：发版时由 release.ps1 写入 docs/fingerprint.txt，
# 每行「版本号 校验码」，最后一行是当前版本。
_FP_RAW = ("https://raw.githubusercontent.com/%s/master/docs/fingerprint.txt" % REPO_SLUG)


def verify_fingerprint_online(local_fp: str) -> dict:
    """拿本地算出的码去和仓库里记录的原版码比对。

    联网失败不算「不一致」——那是没校验成功，必须区分开，
    否则断网时会误报成被篡改。
    """
    out = {"ok": False, "expected": "", "match": None, "error": ""}
    try:
        req = urllib.request.Request(_FP_RAW, headers={
            "User-Agent": "launch-menu/" + APP_VERSION,
            "Cache-Control": "no-cache",
        })
        with urllib.request.urlopen(req, timeout=8) as r:
            raw = r.read().decode("utf-8", "replace")
        lines = [ln.strip() for ln in raw.splitlines() if ln.strip() and not ln.strip().startswith("#")]
        if not lines:
            out["error"] = "远程基准为空"
            return out
        last = lines[-1].split()
        expected = last[-1].upper() if last else ""
        out["ok"] = True
        out["expected"] = expected
        out["match"] = bool(expected) and expected == local_fp.upper()
        log("fingerprint 在线校验: local=%s remote=%s match=%s"
            % (local_fp, expected, out["match"]))
    except Exception as e:
        out["error"] = str(e)
        log("fingerprint 在线校验失败: " + str(e))
    return out


def _ver_tuple(v: str):
    out = []
    for part in (v or "").lstrip("vV").split("."):
        num = ""
        for ch in part:
            if ch.isdigit():
                num += ch
            else:
                break
        out.append(int(num) if num else 0)
    while len(out) < 3:
        out.append(0)
    return tuple(out[:3])


UPDATE_JSON = os.path.join(DATA, "update.json")


def read_update_cache() -> dict:
    try:
        with open(UPDATE_JSON, "r", encoding="utf-8") as f:
            d = json.load(f)
            return d if isinstance(d, dict) else {}
    except Exception:
        return {}


def write_update_cache(d: dict) -> None:
    try:
        os.makedirs(DATA, exist_ok=True)
        with open(UPDATE_JSON, "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False, indent=2)
    except Exception:
        pass


def _fetch_latest_tag():
    """真的去 GitHub 拿一次最新 tag；失败返回 None。"""
    url = "https://api.github.com/repos/%s/tags" % REPO_SLUG
    req = urllib.request.Request(url, headers={
        "User-Agent": "launch-menu/" + APP_VERSION,
        "Accept": "application/vnd.github+json",
    })
    try:
        with urllib.request.urlopen(req, timeout=8) as r:
            tags = json.loads(r.read().decode("utf-8", "replace"))
    except Exception as e:
        log("update-check 网络失败（跳过）: " + str(e))
        return None
    latest = ""
    for t in tags or []:
        name = (t.get("name") or "").strip()
        if not name:
            continue
        if not latest or _ver_tuple(name) > _ver_tuple(latest):
            latest = name
    return latest.lstrip("vV") or None


def _refresh_update_cache() -> None:
    """后台刷新一次，成功后落钉子。失败保持原钉子不动。"""
    try:
        latest = _fetch_latest_tag()
        if not latest:
            return
        has = _ver_tuple(latest) > _ver_tuple(APP_VERSION)
        cage = read_update_cache()
        # 已经钉住的更高版本不要被低版本覆盖
        if cage.get("hasUpdate") and _ver_tuple(cage.get("latest")) > _ver_tuple(latest):
            return
        write_update_cache({
            "latest": latest,
            "hasUpdate": has,
            "current": APP_VERSION,
            "checkedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        })
        log("update-check: current=%s latest=%s hasUpdate=%s（已钉住）" % (APP_VERSION, latest, has))
    except Exception:
        log("update-check 刷新异常:\n" + traceback.format_exc())


def check_update(force: bool = False) -> dict:
    """有钉子就只读钉子（不联网）；没钉子才真的检查一次。

    - 启动时：钉子存在 → 立刻返回，不 fetch
              钉子不存在 → 同步 fetch 一次并落钉子
    - 手动点「检查更新」（force=True）→ 无视钉子，强制 fetch 一次
    """
    info = {
        "ok": True,
        "current": APP_VERSION,
        "latest": "",
        "hasUpdate": False,
        "cached": False,
        "repo": REPO_URL,
        "releases": REPO_URL,   # 指向仓库主页（还没发 Release，releases 页是空的）
    }

    cage = read_update_cache()
    latest = (cage.get("latest") or "") if cage else ""

    if latest and not force:
        # 有钉子：直接用，不联网
        info["latest"] = latest
        info["hasUpdate"] = _ver_tuple(latest) > _ver_tuple(APP_VERSION)
        info["cached"] = True
        info["checkedAt"] = cage.get("checkedAt", "")
        return info

    # 没钉子 / 强制检查：真的去拿一次
    got = _fetch_latest_tag()
    if got:
        has = _ver_tuple(got) > _ver_tuple(APP_VERSION)
        write_update_cache({
            "latest": got,
            "hasUpdate": has,
            "current": APP_VERSION,
            "checkedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        })
        info["latest"] = got
        info["hasUpdate"] = has
        info["checkedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
        log("update-check: current=%s latest=%s hasUpdate=%s（已钉住）" % (APP_VERSION, got, has))
        return info

    # 网络失败：如果 force 手动检查，明确告诉调用方失败；启动时静默跳过
    if force:
        info["ok"] = False
        info["error"] = "无法连接 GitHub（网络不可用）"
        log("update-check: 手动检查失败，网络不通")
        return info

    # 启动路径 + 没钉子 + 网络失败 → 静默跳过
    if latest:
        info["latest"] = latest
        info["hasUpdate"] = _ver_tuple(latest) > _ver_tuple(APP_VERSION)
        info["cached"] = True
    return info

def _decode_out(b) -> str:
    """统一解码子进程输出：优先 UTF-8，失败退回系统代码页(GBK)，再不行忽略。"""
    if not b:
        return ""
    if isinstance(b, str):
        return b
    for enc in ("utf-8", "gbk", "cp936"):
        try:
            return b.decode(enc)
        except Exception:
            continue
    return b.decode("utf-8", "replace")


def read_lib() -> dict:
    try:
        with open(LIB_JSON, "r", encoding="utf-8") as f:
            d = json.load(f)
            return d if isinstance(d, dict) else {}
    except Exception:
        return {}


def write_lib(d: dict) -> None:
    try:
        os.makedirs(DATA, exist_ok=True)
        tmp = LIB_JSON + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False, indent=2)
        os.replace(tmp, LIB_JSON)
    except Exception:
        log("write_lib failed:\n" + traceback.format_exc())


UI_LOCK = threading.Lock()   # 保护 ui.json 的并发读写


def read_ui() -> dict:
    try:
        with UI_LOCK:
            with open(UI_JSON, "r", encoding="utf-8") as f:
                raw = f.read()
        if not raw.strip():
            return {}
        d = json.loads(raw)
        return d if isinstance(d, dict) else {}
    except Exception:
        return {}


def write_ui(d):
    """原子写：先写临时文件再 os.replace。

    直接 open(UI_JSON, "w") 会在写入过程中把文件截成空的，
    这期间任何 read_ui() 都只能拿到 {} —— 然后那次写回就把配置整个清掉了。
    这是「重启几次设置回默认」的真正原因。
    """
    try:
        os.makedirs(os.path.dirname(UI_JSON), exist_ok=True)
        with UI_LOCK:
            tmp = UI_JSON + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(d, f, ensure_ascii=False)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, UI_JSON)
    except Exception:
        log("write_ui failed:\n" + traceback.format_exc())

# ---------------------------------------------------------------- 分组
# 顺序即左侧栏顺序；先查精确名覆盖表，再看子目录，再按关键词，全不中归「其他」


def patch_ui(patch: dict) -> dict:
    """在**同一把锁**里完成「读 → 改 → 写」。

    这是 v1.7.7 修的核心：之前 /api/set-ui 是
        ui = read_ui()      # 加锁，读完就放
        ui.update(body)
        write_ui(ui)        # 再加锁，写
    两次加锁之间有空隙。用户点开关时前端常连着发好几个 set-ui
    （favfirst 一条、apporder 两条），后来的那个请求读到的还是**改之前**的
    快照，合并后写回去就把前一个请求的改动覆盖掉了 —— 日志里能看到
    「收到 favfirst = 1」，磁盘上却还是 0。

    现在整段持锁，后来的请求必然读到前一个已经落盘的结果。
    """
    with UI_LOCK:
        # 内部不再调 read_ui / write_ui（Lock 不可重入）
        try:
            with open(UI_JSON, "r", encoding="utf-8") as f:
                raw = f.read()
            cur = json.loads(raw) if raw.strip() else {}
            if not isinstance(cur, dict):
                cur = {}
        except Exception:
            cur = {}

        cur.update(patch or {})

        try:
            os.makedirs(os.path.dirname(UI_JSON), exist_ok=True)
            tmp = UI_JSON + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(cur, f, ensure_ascii=False)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, UI_JSON)
        except Exception:
            log("patch_ui 写盘失败:\n" + traceback.format_exc())

        return cur
NAME_OVERRIDE = {
    "steam": "game",          # steam:// 链接太多，靠名字兜住本体
    "blender": "create",      # 虽然是 steam 装的，但它是创作软件
    "小婉 2.0": "tool",
    "杂项": "other",
}

GROUPS = [
    ("game",   "游戏", ["steam.exe", "epic games", "epicgames", "battlenet", "战网", "wegame",
                        "英雄联盟", "绝区零", "守望先锋", "暗黑", "魔兽", "黑神话", "明末",
                        "final fantasy", "ff7", "monster hunter", "stardew", "星露谷", "goose",
                        "鹅鸭杀", "辍学", "三角战略", "mumu", "模拟器", "lossless", "wallpaper",
                        "壁纸", "xivlauncher", "ffxiv", "雷神", "王者", "万象棋", "rpg maker",
                        "daigassou", "rungameid"]),
    ("live",   "直播", ["obs", "直播姬", "弹幕", "vtube", "rvc"]),
    ("create", "创作", ["blender", "aseprite", "fl studio", "fl64", "sd-webui", "启动器",
                        "sai", "photoshop", "premiere", "after effects", "audition", "figma",
                        "剪映", "达芬奇", "davinci"]),
    ("dev",    "开发", ["visual studio", "vscode", "code.exe", "git", "github", "unity",
                        "unreal", "deepseek harness", "python", "node.js", "idea", "clion",
                        "pycharm", "webstorm", "android studio", "docker"]),
    ("office", "办公", ["word", "excel", "powerpoint", "office", "outlook", "onenote",
                        "wps", "notion", "obsidian", "typora"]),
    ("social", "社交", ["qq", "微信", "wechat", "飞书", "feishu", "lark", "钉钉", "discord",
                        "telegram", "腾讯会议", "zoom"]),
    ("media",  "影音", ["potplayer", "格式播放器", "vlc", "spotify", "网易云", "foobar", "mpc"]),
    ("tool",   "工具", ["360", "everything", "todesk", "idm", "internet download manager",
                        "格式工厂", "图吧", "nvidia", "clash", "爱思", "百度网盘", "迅雷",
                        "vmware", "7-zip", "winrar", "bandizip", "teamviewer", "anydesk",
                        "aida64", "cpu-z"]),
]

SUBGROUP = {"游戏": "game", "直播用": "live"}


# 目录名 → 内置分类 的别名（常见叫法映射；不认识的名字自成分类）
DIR_ALIAS = {
    "游戏": "game", "games": "game", "game": "game",
    "直播": "live", "直播用": "live", "live": "live",
    "创作": "create", "create": "create",
    "开发": "dev", "dev": "dev", "program": "dev", "编程": "dev",
    "办公": "office", "office": "office", "work": "office",
    "社交": "social", "social": "social",
    "影音": "media", "media": "media", "音乐": "media",
    "工具": "tool", "tool": "tool", "tools": "tool", "实用工具": "tool",
    "其他": "other", "其它": "other", "other": "other", "misc": "other",
}


def classify(app: dict) -> str:
    """只认 .lnk 与其所在的一级文件夹：
    - 根目录里的 lnk   → other
    - 子文件夹里的 lnk → 文件夹名（常见名并进内置分类）
    """
    sub = (app.get("sub") or "").strip()
    if not sub:
        return "other"
    whole = DIR_ALIAS.get(sub) or DIR_ALIAS.get(sub.lower())
    if whole:
        return whole
    return "dir:" + sub


    if not sub:
        return "other"
    if kind not in ("lnk", "url", "appref", "exe"):
        return "other"

    whole = DIR_ALIAS.get(sub) or DIR_ALIAS.get(sub.lower())
    if whole:
        return whole
    return "dir:" + sub



GROUP_LABELS = [(k, l) for k, l, _ in GROUPS] + [("other", "其他")]


def label_of(key: str) -> str:
    """dir:xxx 取目录名当分类名；其余查内置表。"""
    if key.startswith("dir:"):
        return key[4:]
    for k, l in GROUP_LABELS:
        if k == key:
            return l
    return "其他"

# ---------------------------------------------------------------- 工具



def rotate_log() -> None:
    """只保留「上一次」和「本次」两份日志。

    每次真正启动服务前调用一次：
      launcher.log      -> launcher.prev.log   （上一次会话，覆盖更早的 prev）
      launcher.log      -> 新建空文件          （本次会话从零开始写）
    更早的日志不再保留 —— 目的是排障，两份就够了，不给磁盘堆垃圾。
    """
    prev = os.path.join(DATA, "launcher.prev.log")
    try:
        os.makedirs(DATA, exist_ok=True)
        if os.path.isfile(LOG) and os.path.getsize(LOG) > 0:
            # 先删旧的 prev，再改名 —— Windows 上 os.replace 对"目标已存在"是允许的
            try:
                os.replace(LOG, prev)
            except Exception:
                # 极端情况（prev 被占用）就退一步：删掉 prev 再试一次
                try:
                    os.remove(prev)
                except Exception:
                    pass
                os.replace(LOG, prev)
        # 确保本次有文件可追加
        open(LOG, "a", encoding="utf-8").close()
    except Exception:
        pass


def log(msg: str) -> None:
    line = time.strftime("%Y-%m-%d %H:%M:%S") + "  " + str(msg)
    try:
        os.makedirs(DATA, exist_ok=True)
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except Exception:
        pass


_MTIME = {"v": 0.0}


def maybe_reload() -> None:
    """apps.json 被 build 更新过就重新载入，不用重启进程"""
    try:
        m = os.path.getmtime(APPS_JSON)
        if m != _MTIME["v"]:
            _MTIME["v"] = m
            load_apps()
    except Exception:
        pass


def load_apps() -> bool:
    if not os.path.isfile(APPS_JSON):
        return False
    try:
        with open(APPS_JSON, "r", encoding="utf-8-sig") as f:
            payload = json.load(f)
    except Exception:
        log("apps.json 读取失败:\n" + traceback.format_exc())
        return False
    apps = payload.get("apps") or []
    for a in apps:
        a["group"] = classify(a)
        if a.get("icon"):
            a["iconUrl"] = "/icons/" + os.path.basename(a["icon"])
    with LCK:
        STATE["apps"] = apps
        STATE["root"] = payload.get("root", "")
        STATE["builtAt"] = payload.get("builtAt", "")
    try:
        _MTIME["v"] = os.path.getmtime(APPS_JSON)
    except Exception:
        pass
    return True


def run_build(force: bool = False) -> tuple[bool, str]:
    """调 PowerShell 重扫目录。返回 (ok, 输出尾部)"""
    ps = os.path.join(BASE, "build.ps1")
    if not os.path.isfile(ps):
        return False, "build.ps1 缺失"
    root = read_lib().get("root") or STATE.get("root") or ""
    cmd = [
        "powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass",
        "-File", ps, "-Root", root,
    ]
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=180,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        out = (p.stdout or "") + (p.stderr or "")
        log("build 完成: " + out.strip()[-500:])
        ok = p.returncode == 0 and "APPS:" in (p.stdout or "")
        if ok:
            load_apps()
        return ok, out.strip()[-800:]
    except Exception:
        log("build 异常:\n" + traceback.format_exc())
        return False, "扫描失败，详见 data\\launcher.log"


def url_of_shortcut(app: dict) -> str:
    """把 .url 快捷方式里的真实 URL 抠出来（比让 shell 猜更稳）"""
    path = app.get("path") or ""
    if app.get("kind") != "url" or not os.path.isfile(path):
        return ""
    try:
        with open(path, "r", encoding="utf-8-sig", errors="ignore") as f:
            for line in f:
                m = re.match(r"\s*URL\s*=\s*(.+?)\s*$", line, re.I)
                if m:
                    return m.group(1)
    except Exception:
        pass
    return ""



def proc_names() -> set:
    """取当前所有进程的 exe 名集合（小写）。用于「有没有新进程出现」的判断。"""
    try:
        out = subprocess.run(
            ["tasklist", "/FO", "CSV", "/NH"],
            capture_output=True, text=True, timeout=8,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        names = set()
        for line in (out.stdout or "").splitlines():
            if line.startswith('"'):
                names.add(line.split('","')[0].strip('"').lower())
        return names
    except Exception:
        return set()


def proc_exists(exe_name: str) -> bool:
    """用 tasklist 检查某个 exe 是否在运行；名字为空时视为无法判断，返回 True。"""
    name = (exe_name or "").strip()
    if not name:
        return True
    try:
        out = subprocess.run(
            ["tasklist", "/FI", "IMAGENAME eq " + name, "/NH"],
            capture_output=True, text=True, timeout=6,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return name.lower() in (out.stdout or "").lower()
    except Exception:
        return True


def target_exe(app: dict) -> str:
    """从 app 记录里取用于检测的 exe 文件名。"""
    for key in ("target", "path"):
        v = app.get(key) or ""
        if v.lower().endswith(".exe"):
            return os.path.basename(v)
    return ""


def launch(app: dict) -> tuple[bool, str]:
    """用「双击」语义启动：os.startfile 让 Shell 自己处理参数、工作目录、steam:// 协议"""
    path = app.get("path") or ""
    if not path or not os.path.exists(path):
        return False, "快捷方式已不存在：" + path

    if app.get("missing"):
        target = app.get("target") or ""
        return False, "目标程序已不存在：\n" + target

    url = url_of_shortcut(app)
    try:
        if url:
            os.startfile(url)  # noqa: S606  —— steam:// 等协议交给系统
        else:
            os.startfile(path)  # noqa: S606
        log("启动: " + app.get("name", "?") + "  ->  " + (url or path))
        return True, url or path
    except Exception as e:
        log("启动失败 %s:\n%s" % (app.get("name"), traceback.format_exc()))
        return False, "启动失败：%s\n\n可以直接双击源快捷方式确认：\n%s" % (e, path)


def launch_admin(app: dict) -> tuple[bool, str]:
    """以管理员身份启动：ShellExecuteW 的 runas 动词，会弹 UAC 确认。"""
    path = app.get("path") or ""
    if not path or not os.path.exists(path):
        return False, "快捷方式已不存在：" + path
    if app.get("missing"):
        target = app.get("target") or ""
        return False, "目标程序已不存在：\n" + target

    url = url_of_shortcut(app)
    target = url or path
    try:
        import ctypes
        from ctypes import wintypes

        shell32 = ctypes.windll.shell32
        shell32.ShellExecuteW.restype = ctypes.c_void_p
        shell32.ShellExecuteW.argtypes = [
            wintypes.HWND, wintypes.LPCWSTR, wintypes.LPCWSTR,
            wintypes.LPCWSTR, wintypes.LPCWSTR, ctypes.c_int,
        ]
        r = shell32.ShellExecuteW(None, "runas", target, None, None, 1)
        code = int(r) if r is not None else 0
        if code <= 32:
            if code == 1223:
                return False, "已取消管理员授权"
            return False, "以管理员身份启动失败（错误代码 %s）" % code
        log("管理员启动: " + app.get("name", "?") + "  ->  " + target)
        return True, target
    except Exception as e:
        log("管理员启动失败 %s:\n%s" % (app.get("name"), traceback.format_exc()))
        return False, "以管理员身份启动失败：%s" % e


# ---------------------------------------------------------------- Edge
EDGE_PATHS = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]


def find_edge() -> str:
    for p in EDGE_PATHS:
        if os.path.isfile(p):
            return p
    try:
        import shutil
        w = shutil.which("msedge")
        if w:
            return w
    except Exception:
        pass
    return ""


def _shell_mode() -> str:
    """外壳模式：webview（WebView2，进程内）或 edge（--app 模式）。
    MENU_SHELL=webview|edge 可强制；默认有 webview 就用它。"""
    forced = (os.environ.get("MENU_SHELL") or "").strip().lower()
    if forced in ("edge", "webview"):
        return forced
    # 默认走 WebView2（需要 pip install pywebview）；
    # 没装或后端不可用时自动回退 Edge --app，不影响使用。
    try:
        import webview  # noqa: F401
        return "webview"
    except Exception:
        return "edge"


def _own_windows():
    """枚举本进程所有标题为「启动菜单」的顶层窗口。

    注意：Explorer 的任务栏也会建一个叫「启动菜单」的窗口（属于 explorer.exe），
    FindWindowW(None, "启动菜单") 可能先撞到它，必须按进程 ID 过滤。
    """
    try:
        import ctypes as C
        from ctypes import wintypes
        u = C.windll.user32
        CB = C.WINFUNCTYPE(C.c_bool, wintypes.HWND, wintypes.LPARAM)
        found = []

        def cb(h, _l):
            buf = C.create_unicode_buffer(256)
            u.GetWindowTextW(h, buf, 256)
            if buf.value == "启动菜单":
                pid = wintypes.DWORD(0)
                u.GetWindowThreadProcessId(h, C.byref(pid))
                if pid.value == os.getpid():
                    found.append(int(h))
            return True

        u.EnumWindows(CB(cb), 0)
        return found
    except Exception:
        return []


def _apply_app_icon():
    """把任务栏和窗口标题栏的图标换成程序自己的 icon.ico。

    python.exe 启动时 Windows 会给窗口和任务栏用 Python 的图标，
    必须显式覆盖：AppUserModelID 管任务栏分组，WM_SETICON 管窗口本身。
    """
    ico = os.path.join(BASE, "icon.ico")
    if not os.path.isfile(ico):
        log("icon.ico 不存在，跳过设图标")
        return
    try:
        import ctypes as C
        from ctypes import wintypes
    except Exception:
        return

    # 1) 任务栏：先声明自己的 AppUserModelID，任务栏就不再按 python.exe 分组
    try:
        C.windll.shell32.SetCurrentProcessExplicitAppUserModelID("YG.LaunchMenu.1")
    except Exception:
        pass

    # 2) 窗口图标：等窗口真正出现再改（create_window 之后 hwnd 可能还没建好）
    WM_SETICON = 0x0080
    ICON_SMALL, ICON_BIG = 0, 1
    IMAGE_ICON = 1
    LR_LOADFROMFILE, LR_DEFAULTSIZE = 0x0010, 0x0040

    import time as _t
    hwnd = 0
    for _ in range(120):        # 最多等 6 秒
        ws = _own_windows()
        if ws:
            hwnd = ws[0]
            STATE["hwnd"] = hwnd
            break
        _t.sleep(0.05)
    if not hwnd:
        log("没等到窗口句柄，图标未设置")
        return
    for size, which in ((32, ICON_BIG), (16, ICON_SMALL)):
        h = C.windll.user32.LoadImageW(
            None, ico, IMAGE_ICON, size, size, LR_LOADFROMFILE
        )
        if not h:
            h = C.windll.user32.LoadImageW(
                None, ico, IMAGE_ICON, 0, 0, LR_LOADFROMFILE | LR_DEFAULTSIZE
            )
        if h:
            C.windll.user32.SendMessageW(hwnd, WM_SETICON, which, h)
            # 任务栏按钮读的是窗口类图标（GCLP_HICON / GCLP_HICONSM），
            # 只设 WM_SETICON 动不到它，任务栏会一直显示 python.exe 的图标。
            try:
                slot = -14 if which == 1 else -34
                C.windll.user32.SetClassLongPtrW(hwnd, slot, h)
            except Exception:
                pass
    log("窗口图标已设为 icon.ico")



class _JsApi:
    """暴露给页面 JS 的原生能力。

    为什么需要它：WebView2 默认把 CoreWebView2Settings.IsFullScreenAllowed 关着，
    页面里调 document.documentElement.requestFullscreen() 会被静默拒绝（F11 就没反应）。
    pywebview 的 window.toggle_fullscreen() 是直接改 Win32 窗口样式，绕开这个限制。
    """

    def __init__(self):
        self._win = None

    def bind(self, win):
        self._win = win

    def toggle_full(self):
        try:
            if self._win is None:
                return {"ok": False, "error": "窗口未就绪"}
            self._win.toggle_fullscreen()
            return {"ok": True}
        except Exception as e:
            log("toggle_full 失败: " + str(e))
            return {"ok": False, "error": str(e)}


_JS_API = _JsApi()


def open_window_webview(port: int, w: int, h: int, x: int, y: int) -> bool:
    """用 WebView2 直接开窗：不留浏览器进程、不建 profile、启动更快。
    成功返回 True（窗口关掉才返回），失败返回 False 让调用方回退 Edge。"""
    url = "http://127.0.0.1:%d/" % port
    try:
        import webview

        log("外壳: WebView2 (pywebview) %dx%d @ (%d,%d)" % (w, h, x, y))
        _win = webview.create_window(
            "启动菜单",
            url,
            width=w,
            height=h,
            x=x,
            y=y,
            resizable=True,
            frameless=False,
            easy_drag=False,
            background_color="#05070d",
            js_api=_JS_API,
        )
        _JS_API.bind(_win)
        # 必须显式指定 edgechromium：不指定时 pywebview 会挑 winforms/mshtml，
        # 窗口静默创建失败（不抛异常、进程在跑、系统里却查不到窗口）。
        # 控制台必须真实存在，pywebview 的 edgechromium 后端才能完成 COM 初始化；
        # 但用户不该看见它。做法：建窗后立刻藏，起一个短命监视线程反复确认，
        # 因为控制台窗口可能在 create_window 之后才被真正创建出来。
        def _hide_console(tries=60, interval=0.05):
            import time as _t
            try:
                import ctypes as _ct
            except Exception:
                return
            for _ in range(tries):
                hwnd = _ct.windll.kernel32.GetConsoleWindow()
                if hwnd:
                    _ct.windll.user32.ShowWindow(hwnd, 0)   # SW_HIDE
                _t.sleep(interval)

        threading.Thread(target=_hide_console, daemon=True).start()
        threading.Thread(target=_apply_app_icon, daemon=True).start()
        _dbg = os.environ.get("MENU_DEBUG", "") == "1"
        webview.start(gui="edgechromium", debug=_dbg)   # MENU_DEBUG=1 时开 DevTools 与远程调试端口
        log("WebView2 窗口已关闭，退出")
        # 窗口关闭 = 结束整个程序。daemon 线程会随解释器退出，但 WebView2 的
        # 子进程和 COM 对象不一定立刻回收，硬退一次最干净。
        try:
            os._exit(0)
        except Exception:
            return True
        return True
    except Exception:
        log("WebView2 启动失败，回退 Edge：\n" + traceback.format_exc())
        return False


def _geometry():
    """按 16:9 内容区算窗口尺寸并居中（Edge 和 WebView2 共用）"""
    try:
        import ctypes
        u = ctypes.windll.user32
        sw, sh = u.GetSystemMetrics(0), u.GetSystemMetrics(1)
    except Exception:
        sw, sh = 1920, 1080
    w = min(1760, int(sw * 0.86))
    want_h = 92 + int(w * 9 / 16) + 52
    h = min(want_h, int(sh * 0.9))
    return w, h, max(0, (sw - w) // 2), max(0, (sh - h) // 2)


def open_window(port: int) -> None:
    url = "http://127.0.0.1:%d/" % port

    # 首选 WebView2：进程内渲染，不起浏览器进程、不建 profile
    if _shell_mode() == "webview":
        w, h, x, y = _geometry()
        if open_window_webview(port, w, h, x, y):
            return

    edge = find_edge()
    if not edge:
        log("未找到 Edge，回退默认浏览器")
        os.startfile(url)  # noqa: S606
        return
    profile = os.path.join(BASE, ".edge-profile")
    # 预置 Preferences：把登录/同步在源头关掉，比只靠命令行参数稳
    try:
        dflt = os.path.join(profile, "Default")
        os.makedirs(dflt, exist_ok=True)
        pref = os.path.join(dflt, "Preferences")
        if not os.path.isfile(pref):
            with open(pref, "w", encoding="utf-8") as f:
                json.dump({
                    "account_info": [],
                    "signin": {"allowed": False, "allowed_on_next_startup": False},
                    "sync": {"requested": False},
                    "browser": {"has_seen_welcome_page": True},
                    "edge": {"sync_promo": {"shown": True, "dismissed": True}},
                }, f)
        ls = os.path.join(profile, "Local State")
        if not os.path.isfile(ls):
            with open(ls, "w", encoding="utf-8") as f:
                json.dump({"browser": {"enabled_labs_experiments": []},
                           "profile": {"info_cache": {}}}, f)
    except Exception:
        log("预置 Edge Preferences 失败（不影响主流程）")
    # 独立 profile 首次启动会弹「同步你的浏览数据」——把同步/身份相关的 promotion 全关掉
    args = [
        edge,
        "--app=" + url,
        "--user-data-dir=" + profile,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-sync",
        "--disable-background-networking",
        "--disable-component-update",
        "--disable-features=Translate,MediaRouter,msEdgeSyncPromoUI,EdgeSyncPromo,"
        "msEdgeIdentityFeature,msImplicitSignin,EdgeCollectionsPromo,msEdgeWelcomePage",
        "--window-size={w},{h}",
        "--window-position={x},{y}",
    ]
    # 居中：取屏幕 86%，上限 1760x1000，然后算左上角坐标
    try:
        u32 = ctypes.windll.user32
        sw = u32.GetSystemMetrics(0)
        sh = u32.GetSystemMetrics(1)
        w = min(1760, int(sw * 0.86))
        # 窗口高度按 16:9 内容区算：顶栏 92 + 图片高度(w*9/16) + 状态栏 52，
        # 这样壁纸能完整显示不被窗口边界截断；超出屏幕时退回 86% 屏高
        want_h = 92 + int(w * 9 / 16) + 52
        h = min(want_h, int(sh * 0.9))
        x = max(0, (sw - w) // 2)
        y = max(0, (sh - h) // 2)
    except Exception:
        w, h, x, y = 1760, 1000, 120, 80
    args = [a.format(w=w, h=h, x=x, y=y) if "{" in a else a for a in args]
    log("打开窗口: " + " ".join(args))
    # 把窗口激活到前台，否则启动时的提示（如"路径失效"）用户看不见
    def activate_window() -> None:
        try:
            time.sleep(1.4)
            subprocess.run(
                ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
                 "$s = New-Object -ComObject WScript.Shell; $s.AppActivate('启动菜单') | Out-Null"],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=12,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        except Exception:
            pass

    threading.Thread(target=activate_window, daemon=True).start()

    proc = subprocess.Popen(args)
    STATE["edge"] = proc

    def waiter():
        try:
            proc.wait()
        except Exception:
            pass
        log("Edge 已退出，关闭服务")
        STATE["shutting"] = True
        time.sleep(0.4)
        os._exit(0)

    threading.Thread(target=waiter, daemon=True).start()


def port_free(port: int) -> bool:
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        s.bind(("127.0.0.1", port))
        return True
    except OSError:
        return False
    finally:
        s.close()


def is_our_launcher(port: int):
    """端口被占时判断是不是「本目录这一份」已经在跑。

    返回 (是否同一份安装, 对方 BASE)。
    多份拷贝共存时必须比对 BASE：只看 app 名会把别人的实例当成自己，
    结果新拷贝直接打开了旧实例的窗口，配置全串了。
    """
    try:
        import urllib.request
        with urllib.request.urlopen("http://127.0.0.1:%d/api/ping" % port, timeout=0.8) as r:
            raw = r.read(600)
        data = json.loads(raw.decode("utf-8", "replace"))
        if data.get("app") != "launch-menu":
            return False, ""
        theirs = (data.get("base") or "").rstrip("\\/").lower()
        mine = BASE.rstrip("\\/").lower()
        return (theirs == mine), (data.get("base") or "")
    except Exception:
        return False, ""


def _any_menu_window() -> int:
    """兜底：Edge 模式（MENU_SHELL=edge）的窗口属于 msedge.exe，不是本进程；
    这里在全部可见顶层窗口里找标题为「启动菜单」的那个。"""
    try:
        import ctypes as C
        from ctypes import wintypes
        u = C.windll.user32
        CB = C.WINFUNCTYPE(C.c_bool, wintypes.HWND, wintypes.LPARAM)
        found = []

        def cb(h, _l):
            if not u.IsWindowVisible(h):
                return True
            buf = C.create_unicode_buffer(256)
            u.GetWindowTextW(h, buf, 256)
            if buf.value == "启动菜单":
                found.append(int(h))
            return True

        u.EnumWindows(CB(cb), 0)
        return found[0] if found else 0
    except Exception:
        return 0


def _window_hwnd() -> int:
    """本进程主窗口的句柄（找不到返回 0）。"""
    try:
        import ctypes as C
        u = C.windll.user32
        h = int(STATE.get("hwnd") or 0)
        if h and u.IsWindow(h):
            return h
        ws = _own_windows()
        if ws:
            return ws[0]
        return _any_menu_window()
    except Exception:
        return 0


def bring_to_front() -> bool:
    """把本进程的窗口还原并提到最前（第二个实例来敲门时调用）。"""
    try:
        import ctypes as C
        u = C.windll.user32
        h = _window_hwnd()
        if not h:
            return False
        # 优先走 pywebview 的 window.restore()：它在 UI 线程上把 WinForms
        # 的 WindowState 设回 Normal，窗口状态与 WebView2 的画面状态是同步的。
        # 只用裸 ShowWindow(SW_RESTORE) 虽然也能把窗口亮出来，但 WinForms
        # 那边还认为自己是 Minimized，WebView2 恢复后常常停在黑屏，
        # 得再手动最小化/还原一次才重新绘出来。
        w = getattr(_JS_API, "_win", None)
        restored_by_webview = False
        if w is not None:
            try:
                w.restore()
                restored_by_webview = True
            except Exception as e:
                log("window.restore 失败: " + str(e))
        if not restored_by_webview:
            if u.IsIconic(h):
                u.ShowWindow(h, 9)   # SW_RESTORE
            else:
                u.ShowWindow(h, 5)   # SW_SHOW
        # 后台进程直接 SetForegroundWindow 会被 Windows 忽略：
        # 先敲一下 Alt 再设就能生效（老牌 trick）
        u.keybd_event(0x12, 0, 0, 0)
        u.keybd_event(0x12, 0, 2, 0)
        u.SetForegroundWindow(h)
        return True
    except Exception as e:
        log("bring_to_front 失败: " + str(e))
        return False


def activate_existing(port: int) -> bool:
    """请求已有实例把它自己的窗口提到最前。"""
    try:
        import urllib.request
        req = urllib.request.Request(
            "http://127.0.0.1:%d/api/activate" % port,
            data=b"{}",
            headers={"Content-Type": "application/json", "X-Menu-Key": "1"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=2) as r:
            raw = r.read(200)
        data = json.loads(raw.decode("utf-8", "replace") or "{}")
        return bool(data.get("ok"))
    except Exception:
        return False


# ---------------------------------------------------------------- HTTP
MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".ogg": "audio/ogg",
    ".flac": "audio/flac",
    ".aac": "audio/aac",
}


class Handler(BaseHTTPRequestHandler):
    server_version = "LaunchMenu/1.1"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):  # 静音，别刷日志
        pass

    # --- helpers
    def _send(self, code, body: bytes, ctype="application/json; charset=utf-8", cache="no-store, no-cache, must-revalidate"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("Pragma", "no-cache")
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _json(self, obj, code=200):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"))

    def _guard(self) -> bool:
        """挡掉别的网页对本地端口发起的 CSRF：必须带自定义头"""
        if self.headers.get("X-Menu-Key") == "1":
            return True
        self._json({"ok": False, "error": "forbidden"}, 403)
        return False

    def _serve_file(self, rel: str) -> None:
        rel = urllib.parse.unquote(rel)
        if rel in ("", "/"):
            rel = "index.html"
        rel = rel.lstrip("/").replace("\\", "/")
        if ".." in rel.split("/"):
            self._send(403, b"forbidden", "text/plain")
            return
        if rel.startswith("icons/"):
            full = os.path.join(ICONS, os.path.basename(rel))
            cache = "public, max-age=86400"
        else:
            full = os.path.join(WEB, rel)
            cache = "no-store, no-cache, must-revalidate"
        if not os.path.isfile(full):
            self._send(404, b"not found", "text/plain; charset=utf-8")
            return
        ext = os.path.splitext(full)[1].lower()
        with open(full, "rb") as f:
            body = f.read()
        self._send(200, body, MIME.get(ext, "application/octet-stream"), cache)

    def _serve_music(self, p: str) -> None:
        full = p if (p and os.path.isfile(p)) else MUSIC_DEF
        if not _audio_ok(full):
            self._json({"ok": False, "error": "音乐文件不存在"}, 404)
            return
        size = os.path.getsize(full)
        ctype = MUSIC_MIME.get(os.path.splitext(full)[1].lower(), "application/octet-stream")
        rng = self.headers.get("Range")
        start, end = 0, size - 1
        partial = False
        if rng and rng.startswith("bytes="):
            try:
                part = rng[6:].split(",")[0].strip()
                a, _, b = part.partition("-")
                if a == "":
                    n = int(b)
                    start = max(0, size - n); end = size - 1
                else:
                    start = int(a)
                    end = int(b) if b else size - 1
                end = min(end, size - 1)
                if start > end or start >= size:
                    self.send_response(416)
                    self.send_header("Content-Range", "bytes */%d" % size)
                    self.end_headers()
                    return
                partial = True
            except Exception:
                start, end = 0, size - 1
        length = end - start + 1
        self.send_response(206 if partial else 200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(length))
        if partial:
            self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, size))
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.end_headers()
        try:
            with open(full, "rb") as f:
                f.seek(start)
                left = length
                while left > 0:
                    chunk = f.read(min(65536, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass

    # --- routes
    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/ping":
            self._json({"app": "launch-menu", "port": STATE["port"], "base": BASE, "pid": os.getpid()})
            return
        if path == "/api/apps":
            maybe_reload()
            with LCK:
                apps = STATE["apps"]
                meta = {
                    "rootInvalid": bool(STATE.get("root_invalid")),
                    "version": APP_VERSION,
                    "repo": REPO_URL,
                    "root": read_lib().get("root") or STATE.get("root") or "",
                    "builtAt": STATE["builtAt"],
                    "port": STATE["port"],
                    "count": len(apps),
                    "scanning": bool(STATE.get("scanning")),
                    "scanOk": STATE.get("scan_ok"),
                    "scanErr": STATE.get("scan_err") or "",
                }
            # 分组：目录类（dir:xxx）按出现顺序排前面，内置类按固定顺序跟在后面
            groups = []
            seen = set()
            for a in apps:
                k = a.get("group") or "other"
                if k in seen:
                    continue
                seen.add(k)
                n = sum(1 for x in apps if x.get("group") == k)
                if n == 0:
                    continue
                groups.append({"key": k, "label": label_of(k), "count": n})
            # 内置类里没出现过的也补上（count 0 的跳过），保持顺序稳定
            for key, label in GROUP_LABELS:
                if key in seen:
                    continue
                n = sum(1 for x in apps if x.get("group") == key)
                if n > 0:
                    groups.append({"key": key, "label": label, "count": n})
            self._json({"ok": True, "meta": meta, "groups": groups, "apps": apps})
            return
        if path == "/api/ui":
            self._json({"ok": True, **read_ui()})
            return

        if path == "/api/fingerprint":
            fp = compute_fingerprint()
            body = {
                "ok": True,
                "fingerprint": fp,
                "version": APP_VERSION,
                "repo": REPO_URL,
                "files": _FP_FILES,
            }
            # 带 ?online=1 才走网络（默认不联网，避免每次开设置都发请求）
            if "online=1" in (self.path or ""):
                body["online"] = verify_fingerprint_online(fp)
            self._json(body)
            return

        if path == "/api/update-check":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            self._json(check_update(force=bool(qs.get("force"))))
            return

        if path == "/api/library":
            lib = read_lib()
            self._json({"ok": True, "root": lib.get("root") or ""})
            return

        if path == "/api/pick-folder":
            self._json({"ok": True, "path": pick_folder_dialog()})
            return

        if path == "/api/pick-music":
            self._json({"ok": True, "path": pick_music_dialog()})
            return

        if path == "/api/music-meta":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            mp = (qs.get("path") or [""])[0]
            self._json(music_meta(mp))
            return

        if path == "/api/music":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            mp = (qs.get("path") or [""])[0]
            self._serve_music(mp)
            return

        if path.startswith("/backgrounds/"):
            name = os.path.basename(path[len("/backgrounds/"):])
            fp = os.path.join(UI_BG_DIR, name)
            if os.path.isfile(fp):
                ext = os.path.splitext(name)[1].lower().lstrip(".")
                mime = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg",
                        "webp": "image/webp", "gif": "image/gif", "bmp": "image/bmp"}.get(ext, "application/octet-stream")
                with open(fp, "rb") as f:
                    body = f.read()
                self._send(200, body, mime, "no-cache")
                return
            self._json({"ok": False, "error": "没有这张背景"}, 404)
            return
        if path == "/api/icons/missing":
            self._json({"ok": True})
            return
        self._serve_file(path)

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if not self._guard():
            return
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        try:
            body = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            body = {}

        if path == "/api/activate":
            self._json({"ok": bool(bring_to_front())})
            return
        if path == "/api/fix-icon":
            self._json(repair_icon())
            return

        if path == "/api/upload-bg":
            import base64, hashlib
            data = body.get("data") or ""
            name = (body.get("name") or "bg.png")
            if "," in data:
                data = data.split(",", 1)[1]
            try:
                raw_bytes = base64.b64decode(data)
            except Exception:
                self._json({"ok": False, "error": "图片解码失败"}, 400)
                return
            if len(raw_bytes) > 24 * 1024 * 1024:
                self._json({"ok": False, "error": "图片太大（上限 24MB）"}, 400)
                return
            ext = os.path.splitext(name)[1].lower() or ".png"
            if ext not in (".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"):
                ext = ".png"
            h = hashlib.md5(raw_bytes).hexdigest()[:10]
            fn = "bg-" + h + ext
            os.makedirs(UI_BG_DIR, exist_ok=True)
            with open(os.path.join(UI_BG_DIR, fn), "wb") as fp:
                fp.write(raw_bytes)
            ui = read_ui()
            ui["bg"] = "/backgrounds/" + fn
            write_ui(ui)
            self._json({"ok": True, "url": ui["bg"]})
            return

        if path == "/api/client-log":
            body = self._read_json()
            log("client: " + str(body.get("msg") or "")[:300])
            self._json({"ok": True})
            return

        if path == "/api/set-ui":
            # 逐个 key 打日志：排查「开关自己变回默认」这类问题，
            # 必须能从日志看出「是谁在什么时候把 1 改回了 0」。
            for _k, _v in body.items():
                _vs = str(_v)
                if len(_vs) > 60:
                    _vs = _vs[:57] + "..."
                log("set-ui 收到 %s = %s" % (_k, _vs))
            ui = patch_ui({k: v for k, v in body.items() if k != "ok"})
            self._json({"ok": True, **ui})
            return

        if path == "/api/proc-status":
            aid = body.get("id") or ""
            with LCK:
                app = next((a for a in STATE["apps"] if a.get("id") == aid), None)
            exe = target_exe(app) if app else ""
            base = STATE.get("launch_baseline")
            running = False
            extra = ""
            if base is not None:
                now = proc_names()
                fresh = now - base
                # 排除我们自己（python / msedge / 系统）
                fresh -= {"python.exe", "pythonw.exe", "tasklist.exe", "conhost.exe"}
                if fresh:
                    running = True
                    extra = ",".join(sorted(fresh)[:3])
            if not running and exe:
                running = proc_exists(exe)
            self._json({"ok": True, "exe": exe, "running": running, "new": extra})
            return

        if path == "/api/launch":
            aid = body.get("id") or ""
            with LCK:
                app = next((a for a in STATE["apps"] if a.get("id") == aid), None)
            if not app:
                self._json({"ok": False, "error": "没有这个条目"}, 404)
                return
            exe = target_exe(app)
            before_names = proc_names()
            ok, info = launch(app)
            STATE["launch_baseline"] = before_names
            STATE["launch_at"] = time.time()
            if ok:
                self._json({"ok": True, "info": info, "exe": exe, "already": False})
            else:
                self._json({"ok": False, "error": info})
            return

        if path == "/api/launch-admin":
            aid = body.get("id") or ""
            with LCK:
                app = next((a for a in STATE["apps"] if a.get("id") == aid), None)
            if not app:
                self._json({"ok": False, "error": "没有这个条目"}, 404)
                return
            exe = target_exe(app)
            # 和 /api/launch 一样先取进程快照；UAC 放行后目标进程才会出现，靠差值/进程名检测打勾
            before_names = proc_names()
            ok, info = launch_admin(app)
            if ok:
                STATE["launch_baseline"] = before_names
                STATE["launch_at"] = time.time()
                self._json({"ok": True, "info": info, "exe": exe, "already": False})
            else:
                self._json({"ok": False, "error": info})
            return


        if path == "/api/set-root":
            # body 已在 do_POST 开头解析过，这里不能再读一次（rfile 已空，会卡死）
            root = (body.get("root") or "").strip()
            if not root or not os.path.isdir(root):
                self._json({"ok": False, "error": "目录不存在：" + root})
                return
            lib = read_lib()
            lib["root"] = root
            write_lib(lib)
            STATE["root"] = root
            STATE["root_invalid"] = False

            # 扫描要 10 秒上下，绝不能占着请求把它卡死——放后台线程，立刻回响应。
            def _bg_build():
                try:
                    ok, out = run_build_at(root)
                    with LCK:
                        STATE["scanning"] = False
                        STATE["scan_ok"] = ok
                        STATE["scan_err"] = "" if ok else (out[-1500:] or "扫描失败")
                        if ok:
                            STATE["apps"] = None      # 让下次读盘
                            # 计数必须直接读盘：这里 apps 刚被置空，走缓存只会数到 0
                            try:
                                with open(APPS_JSON, "r", encoding="utf-8") as _af:
                                    STATE["scan_count"] = len(json.load(_af).get("apps") or [])
                            except Exception:
                                STATE["scan_count"] = 0
                    log("后台扫描完成 ok=%s count=%s" % (ok, STATE.get("scan_count")))
                except Exception:
                    with LCK:
                        STATE["scanning"] = False
                        STATE["scan_ok"] = False
                        STATE["scan_err"] = "后台扫描异常"
                    log("后台扫描异常:\n" + traceback.format_exc())

            with LCK:
                STATE["scanning"] = True
                STATE["scan_ok"] = None
                STATE["scan_err"] = ""
            threading.Thread(target=_bg_build, daemon=True).start()
            self._json({"ok": True, "root": root, "scanning": True})
            return

        if path == "/api/refresh":
            ok, out = run_build()
            with LCK:
                n = len(STATE["apps"])
            self._json({"ok": ok, "count": n, "log": out})
            return

        if path == "/api/open-folder":
            aid = body.get("id") or ""
            with LCK:
                app = next((a for a in STATE["apps"] if a.get("id") == aid), None)
            if app and app.get("path"):
                try:
                    subprocess.Popen(["explorer", "/select,", app["path"]])
                    self._json({"ok": True})
                except Exception as e:
                    self._json({"ok": False, "error": str(e)})
            else:
                self._json({"ok": False, "error": "没有这个条目"}, 404)
            return

        if path == "/api/open-root":
            try:
                os.startfile(STATE["root"] or BASE)  # noqa: S606
                self._json({"ok": True})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})
            return

        if path == "/api/quit":
            self._json({"ok": True})
            def bye():
                time.sleep(0.3)
                log("收到退出指令")
                os._exit(0)
            threading.Thread(target=bye, daemon=True).start()
            return

        self._json({"ok": False, "error": "unknown endpoint"}, 404)


def main() -> None:
    # 必须在创建任何窗口之前声明 —— 窗口一出现任务栏就已经按 python.exe 分组了，
    # 事后再设 AppUserModelID 改不回来。
    try:
        import ctypes as _C
        _C.windll.shell32.SetCurrentProcessExplicitAppUserModelID("YG.LaunchMenu.1")
    except Exception:
        pass
    os.makedirs(DATA, exist_ok=True)

    # 单实例：已有本目录的实例在跑 → 把它的窗口呼出来，自己直接退出。
    # 必须在 rotate_log 之前判断 —— 否则第二进程会把正在写的日志轮转走。
    _base0 = int(os.environ.get("MENU_PORT") or 47823)
    for _p in range(_base0, _base0 + 40):
        # 不能遇到空端口就停：已有实例可能因为前一个端口被占（TIME_WAIT /
        # 别的程序占着）而落在后面的端口上（47824…），跳过它就会又起一个窗口。
        if port_free(_p):
            continue
        _same, _theirs = is_our_launcher(_p)
        if _same:
            log("本目录的实例已在 %d，呼出原窗口" % _p)
            if not activate_existing(_p):
                log("已有实例在 %d，但呼出失败" % _p)
            return

    rotate_log()          # 上一次的日志归档为 launcher.prev.log，更早的丢弃
    log("=" * 60)
    log("启动器进程 PID=%d" % os.getpid())

    ensure_root()
    if not load_apps():
        log("没有 apps.json，先跑一次扫描…")
        run_build()

    # 端口：先找空闲口；若被本程序的另一个实例占用，直接把窗口拉起来就好
    port = 0
    _base = int(os.environ.get("MENU_PORT") or 47823)
    for p in range(_base, _base + 40):
        if port_free(p):
            port = p
            break
        same, theirs = is_our_launcher(p)
        if same:
            log("本目录的实例已在 %d，呼出原窗口" % p)
            activate_existing(p)
            return
        if theirs:
            # 端口被「另一个目录的启动菜单」占着——绝不能复用，换下一个端口起自己
            log("端口 %d 被另一份实例占用（%s），继续找空位" % (p, theirs))
            continue
    if not port:
        log("端口全被占用，放弃")
        return

    STATE["port"] = port
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    log("服务已监听 http://127.0.0.1:%d/" % port)

    if os.environ.get("MENU_NO_WINDOW") == "1":
        log("MENU_NO_WINDOW=1 · 只起服务，不开窗口")
    else:
        open_window(port)

    # 没有 Edge 时靠这个循环保活
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        log("手动结束")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        log("致命错误:\n" + traceback.format_exc())
        raise
