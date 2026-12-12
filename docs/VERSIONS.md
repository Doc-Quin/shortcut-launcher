## 版本

版本号是单一来源：`launcher.py` 的 `APP_VERSION`。改它，左上角、设置面板、`/api/apps` 一起变，不需要改别处。

### v1.4.6 — 挂载彻底修好（2026-12-12）

「切换文件夹又 Failed to fetch」连着挖出三个独立 bug，每个都足以让挂载失败：

- **`_read_json` 是个不存在的函数**：`/api/set-root` 里写 `body = self._read_json()`，但整个文件没有这个方法（`do_POST` 开头已经解析过 body）。调用即 `AttributeError` → handler 崩 → 连接被断开 → 前端 `Failed to fetch`。现在直接用外层已解析的 `body`。
- **`meta` 缺扫描状态字段**：`scanning` / `scanOk` / `scanErr` 三个键之前插到了一个不存在的位置，`/api/apps` 的 meta 里根本没有。前端 `waitScanDone()` 永远看不到 `scanning` 变 false，只能超时。现已补齐。
- **`current_apps` 也不存在**：后台线程里写 `len(current_apps())` → `NameError` → `scan_ok=False`、`scan_err="后台扫描异常"`，表现为「扫描失败」但没有任何具体原因。改成 `len(STATE.get("apps") or [])`。

另外 `run_build_at` 去掉了 `text=True`——PowerShell 现在强制输出 UTF-8（v1.3.2 的改动），而 `text=True` 会用系统 GBK 解码，中文一时的输出就直接 `UnicodeDecodeError`。统一走 `_decode_out()`（UTF-8 → GBK 回退）。

实测：`set-root` 立刻返回 `{ok:true, scanning:true}`，约 10 秒后 `scanOk=true`、74 条目、分组全对。
### v1.4.5 — 文档与代码对齐（2026-12-12）

README 里几处说明停留在旧版本，已按实际行为改正：

- **扫描类型**：表格原写「不收 `.url` `.appref-ms`」，实际 v1.2 起就支持了。现在列全：`.lnk` `.exe` `.bat` `.url` `.appref-ms` `.cmd` `.com`
- **示例去个人化**：目录树和名称清理的示例原本用真实程序名（绝区零、黑神话、A启动器、obs64、辍学、360压缩、Everything），全部换成「示例游戏一」「示例工具」这类中性名字
- **启动脚本名**：`启动游戏菜单.vbs` → `启动菜单.vbs`（v1.4.3 已改名，文档漏改）
- **ROADMAP 拼音示例**：`hhswk → 黑神话悟空` 改为 `slly → 示例游戏一`

### v1.4.4 — 实例隔离（2026-12-12）

修三个真问题，都跟「多份拷贝共存」有关：

- **实例隔离**：`/api/ping` 现在上报自己的程序目录（`base`）。端口被占时先比对 `base` —— 同一目录才复用窗口，不同目录一律换端口起自己。此前只看应用名，解压一份新的运行一次再删掉，就会把主力那份的配置整个改写掉。
- **`build.ps1` 参数失效**：`param()` 之前排在 `#requires` 之后，而补 BOM 时 U+FEFF 落到了 `#requires` 前面，PowerShell 把它当命令名，脚本从第 6 行就崩，`-Root` 从未绑上，兜底去探测开始菜单（表现为分类里冒出 `System Tools`、`Accessibility`）。现在 `param()` 在文件第一行。
- **`/api/set-root` 不再卡死请求**：扫描要 10 秒上下，原来同步跑完才回响应，前端就是 `Failed to fetch`。现在写配置后立刻返回 `{ok, scanning: true}`，扫描走后台线程，前端轮询 `meta.scanning` 到结束再刷新。

### v1.4.3 — 版本号与路径探测

- 左上角版本号改成三位完整显示（`v1.4.3`），由 `meta.version` 驱动
- `auto_detect_root()` 补 OneDrive 场景：`桌面上\快捷方式` → `OneDrive\Desktop\快捷方式` → `OneDrive\桌面\快捷方式` → `桌面\快捷方式` → 开始菜单 → 桌面
- 清理误提交的临时脚本

### v1.4 — 检查更新

- 启动时查一次 GitHub tag，**只提示不热更新**
- 顶栏（时钟右侧）显示白底高光提示「有新版本 vX.Y · 去仓库看看」，10 秒后自动淡出，点击打开仓库主页
- 钉住机制：一旦成功取到版本就写入 `data/update.json`，之后启动先看钉子，不重复联网；设置里手动「检查更新」才会强制刷新
- 设置面板底部显示当前版本，附一行「更新只提示，不会自动下载」

### v1.3 — 挂载与提示

- `v1.3.2` 中文路径编解码统一：ps1 强制 UTF-8 输出、Python 侧统一 `_decode_out`（UTF-8 → GBK 回退）、`rebuild.ps1` 转发参数
- `v1.3.1` `rebuild.ps1` 参数转发 + 挂载弹框中文乱码
- `v1.3` 修 `LIB_JSON` 未定义导致的崩溃
- 挂载弹框改为 TopMost 隐藏 owner Form，浮在最上层且不最小化主窗口
- 库路径失效时显式报错（红色长提示 + 自动打开设置），不静默换路径

### v1.2 — 更多快捷方式类型

支持 `.url`（网页快捷方式）和 `.appref-ms`（ClickOnce）。

### v1.1 — 直接启动 exe

`.exe` 可以不经快捷方式直接入列。

### v1.0 — 基线（2026-12-12）

首个定型版本。目录驱动的分类、快捷方式文件夹挂载、图标提取（多尺寸 ICO + 256 PNG）、设置面板（背景 / 卡片透明度-模糊-圆角-尺寸 / 名称显示 / RGB 流速 / 字号 / 排序 / 常用优先）、自绘滚动条、进程级启动检测、单实例复用、便携配置（`ui.json` 与 `library.json` 分离）。
