# -*- coding: utf-8 -*-
"""生成「启动菜单.exe」：复制 Python 解释器并把版本信息与图标换成启动器自己的。

为什么：任务管理器「进程」页里应用的名字来自 exe 的版本资源 FileDescription（就是 python.exe
里的 "Python"），图标也来自 exe 自己的图标。直接跑 python.exe 时，即使窗口标题、AUMID、
窗口图标都改好了，任务管理器里仍显示成 Python。把 python.exe 复制一份改名、把
FileDescription/ProductName 改成「启动菜单」、把图标换成本项目的 icon.ico，
再让 启动菜单.vbs 启动这份 exe，任务管理器里显示的就是「启动菜单」。

用法：python tools\\make-app-exe.py
      需要以管理员权限写入 Python 安装目录（默认 C:\\Program Files\\Python310）。
"""
import ctypes
import ctypes.wintypes as wt
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ICO = os.path.join(ROOT, "web", "icon.ico")


def _python_dir():
    exe = sys.executable
    if exe.lower().endswith("pythonw.exe"):
        d = os.path.dirname(exe)
        if os.path.isfile(os.path.join(d, "python.exe")):
            return d
    return os.path.dirname(exe)


SRC = os.path.join(_python_dir(), "python.exe")
EXE = os.path.join(_python_dir(), "launchmenu.exe")

k32 = ctypes.WinDLL("kernel32", use_last_error=True)

BeginUpdateResourceW = k32.BeginUpdateResourceW
BeginUpdateResourceW.argtypes = [wt.LPCWSTR, wt.BOOL]
BeginUpdateResourceW.restype = wt.HANDLE

UpdateResourceW = k32.UpdateResourceW
UpdateResourceW.argtypes = [wt.HANDLE, wt.LPCWSTR, wt.LPCWSTR, wt.WORD, wt.LPVOID, wt.DWORD]
UpdateResourceW.restype = wt.BOOL

EndUpdateResourceW = k32.EndUpdateResourceW
EndUpdateResourceW.argtypes = [wt.HANDLE, wt.BOOL]
EndUpdateResourceW.restype = wt.BOOL

LoadLibraryExW = k32.LoadLibraryExW
LoadLibraryExW.argtypes = [wt.LPCWSTR, wt.HANDLE, wt.DWORD]
LoadLibraryExW.restype = wt.HMODULE

FreeLibrary = k32.FreeLibrary
FreeLibrary.argtypes = [wt.HMODULE]
FreeLibrary.restype = wt.BOOL


def patch_version_text(path):
    data = bytearray(open(path, "rb").read())
    old = "Python\0".encode("utf-16-le")
    new = "启动菜单  \0".encode("utf-16-le")
    assert len(old) == len(new)
    cnt = data.count(old)
    data = data.replace(old, new)
    open(path, "wb").write(data)
    return cnt


def parse_ico(path):
    b = open(path, "rb").read()
    reserved, typ, count = struct.unpack_from("<HHH", b, 0)
    assert reserved == 0 and typ == 1, (reserved, typ)
    out = []
    for i in range(count):
        w, h, cc, res, planes, bpp, size, off = struct.unpack_from("<BBBBHHII", b, 6 + i * 16)
        out.append((w, h, cc, res, planes, bpp, size, off, b[off:off + size]))
    return out


def enum_names(module, res_type_id):
    names = []
    EnumProc = ctypes.WINFUNCTYPE(ctypes.c_int, wt.HMODULE, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p)
    EnumResourceNamesW = k32.EnumResourceNamesW
    EnumResourceNamesW.argtypes = [wt.HMODULE, ctypes.c_void_p, EnumProc, ctypes.c_void_p]
    EnumResourceNamesW.restype = wt.BOOL

    def cb(hmod, rtype, name, lp):
        v = ctypes.cast(name, ctypes.c_void_p).value
        names.append(v if v is not None else 0)
        return 1
    EnumResourceNamesW(module, ctypes.c_void_p(res_type_id), EnumProc(cb), None)
    return names


def patch_icons(path, ico_path):
    hmod = LoadLibraryExW(path, None, 0x00000002)
    if not hmod:
        raise OSError("LoadLibraryEx failed: %d" % ctypes.get_last_error())
    try:
        grp_names = enum_names(hmod, 14)
        icon_names = enum_names(hmod, 3)
        grp_id = (grp_names[0] & 0xFFFF) if grp_names else 1
    finally:
        FreeLibrary(hmod)

    entries = parse_ico(ico_path)
    n = len(entries)

    grp = struct.pack("<HHH", 0, 1, n)
    for i, (w, h, cc, res, planes, bpp, size, off, img) in enumerate(entries):
        grp += struct.pack("<BBBBHHIH", w, h, cc, res, planes, bpp, size, i + 1)

    h = BeginUpdateResourceW(path, False)
    if not h:
        raise OSError("BeginUpdateResource: %d" % ctypes.get_last_error())
    LANG = 0x0409
    for raw in icon_names:
        rid = raw & 0xFFFF
        UpdateResourceW(h, ctypes.cast(ctypes.c_void_p(3), wt.LPCWSTR),
                        ctypes.cast(ctypes.c_void_p(rid), wt.LPCWSTR), LANG, None, 0)
    for raw in grp_names:
        rid = raw & 0xFFFF
        UpdateResourceW(h, ctypes.cast(ctypes.c_void_p(14), wt.LPCWSTR),
                        ctypes.cast(ctypes.c_void_p(rid), wt.LPCWSTR), LANG, None, 0)

    ok = True
    for i, (w, h_, cc, res, planes, bpp, size, off, img) in enumerate(entries):
        buf = ctypes.create_string_buffer(img, len(img))
        r = UpdateResourceW(h, ctypes.cast(ctypes.c_void_p(3), wt.LPCWSTR),
                            ctypes.cast(ctypes.c_void_p(i + 1), wt.LPCWSTR), LANG, buf, len(img))
        if not r:
            print("UpdateResource ICON fail", i, ctypes.get_last_error()); ok = False
    gbuf = ctypes.create_string_buffer(grp, len(grp))
    r = UpdateResourceW(h, ctypes.cast(ctypes.c_void_p(14), wt.LPCWSTR),
                        ctypes.cast(ctypes.c_void_p(grp_id), wt.LPCWSTR), LANG, gbuf, len(grp))
    if not r:
        print("UpdateResource GROUP fail", ctypes.get_last_error()); ok = False
    if not EndUpdateResourceW(h, False):
        raise OSError("EndUpdateResource: %d" % ctypes.get_last_error())
    return ok


def main():
    import shutil
    if not os.path.isfile(SRC):
        raise SystemExit("找不到 python.exe: %s" % SRC)
    shutil.copyfile(SRC, EXE)
    cnt = patch_version_text(EXE)
    ok = patch_icons(EXE, ICO)
    print("exe:", EXE)
    print("version text replaced:", cnt)
    print("icons patched:", ok)


if __name__ == "__main__":
    main()
