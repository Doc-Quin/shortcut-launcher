# DEVELOPMENT

给想改代码的人看的。读完这页你应该知道：一次点击是怎么变成「程序真的起来了」的，以及哪几处最容易踩坑。

## 架构

```
启动游戏菜单.vbs
  └─ pythonw launcher.py
       ├─ ThreadingHTTPServer  →  端口 47823 起（占用则 +1）
       │    ├─ GET  /              →  web/index.html
       │    ├─ GET  /icons/<hash>  →  data/icons/<hash>.png（缓存 1 天）
       │    ├─ GET  /api/apps      →  data/apps.json + 实时分组
       │    ├─ POST /api/launch    →  os.startfile + 记录进程基线
       │    ├─ POST /api/proc-status → 进程快照差，判断是否真起来了
       │    └─ ...
       └─ subprocess: msedge --app=http://127.0.0.1:PORT
```

**为什么不用 Electron**：只是要个窗口装网页，Edge 的 `--app` 模式已经能做到无地址栏，省掉一整个 Node 依赖树。

**为什么不用 HttpListener**：非管理员要配 URL ACL，`ThreadingHTTPServer` 免配置。

## 文件职责

| 文件 | 职责 | 改动注意 |
| --- | --- | --- |
| `build.ps1` | 扫目录、提图标、生成 `apps.json` | **改完必须跑 `rebuild.ps1`**（补 BOM） |
| `rebuild.ps1` | 给 build.ps1 补 UTF-8 BOM → 语法校验 → 执行 | 纯 ASCII，不要加中文 |
| `launcher.py` | HTTP 服务、启动、进程检测、配置读写 | 改完重启 |
| `web/app.js` | 渲染、交互、设置逻辑 | 常量必须定义在文件**顶部** |
| `web/style.css` | 全部样式 | 用 `:root` 变量，别散落硬编码 |
| `make-icon.ps1` | 生成 `icon.ico` | 一般不用动 |

## 一次点击的完整链路

```
用户双击卡片
  → POST /api/launch {id}
      ├─ proc_names() 取当前进程名集合，存进 STATE["launch_baseline"]
      ├─ os.startfile(lnk 或 exe 或 url)
      └─ 返回 {ok, exe}
  → 前端每 300ms 轮询 POST /api/proc-status
      ├─ proc_names() 再取一次
      ├─ now - baseline 去掉 python/pythonw/tasklist/conhost
      └─ 非空 → {running: true, new: [...]}
  → 前端收到 running=true 才把卡片切到 .done（打勾）
```

**为什么这么绕**：`os.startfile` 只是「叫 Shell 去开」，开了没开成功它不管。GitHub Desktop 那种如果已经在跑，Shell 只是把窗口切到前台，进程没新增——所以要靠基线差判断。`target.exe` 名兜底，因为有些程序启动后会 fork 子进程。

## 分类实现

```python
def classify(app):
    sub = app["sub"]              # 由 build.ps1 写入：一级子文件夹名，根目录为空串
    if not sub:
        return "other"            # 根目录 → 其他
    return DIR_ALIAS.get(sub) or ("dir:" + sub)
```

`DIR_ALIAS` 把常见文件夹名映射到内置 key（拿到对应的配色主题），不认识的用 `dir:名称` 自成分类，`label_of()` 显示时剥掉前缀。

**别加关键词兜底**。之前加过一版（按 exe 名猜），结果「游戏」和「dir:游戏」重复出现，用户也分不清哪个才是权威。

## 数据文件

| 文件 | 内容 | 谁写 |
| --- | --- | --- |
| `data/apps.json` | 扫描结果（名称、路径、target、图标、sub、kind） | build.ps1 |
| `data/icons/*.png` | 256×256 图标，文件名 = path 的 md5 前 10 位 | build.ps1 |
| `data/ui.json` | 界面设置（背景、卡片、字号、速度） | launcher.py |
| `data/library.json` | 快捷方式库根路径 | launcher.py |
| `data/launcher.log` | 运行日志 | launcher.py |

**`ui.json` 只管界面，库路径在 `library.json`**——混在一起会让「换机器」这件事变得含糊：界面设置该跟着走，路径不该。

## 踩坑清单（都是真踩过的）

### PowerShell

1. **`build.ps1` 必须带 UTF-8 BOM**。PS 5.1 读无 BOM 的 UTF-8 会按 GBK 解码，中文注释直接 ParserError。所以改完就跑 `rebuild.ps1`。
2. **变量名大小写不敏感**。`$Root`（根目录）和 `$root`（Steam 路径）会互相覆盖，后者把前者冲掉导致 `Get-Item ''` 报错。Steam 那个已经改名 `$steamPath`。
3. **`Get-ChildItem -Recurse` 会扫到第三层**，分类就乱了。必须手写两层循环。

### JavaScript

4. **`const` 定义在文件末尾 = TDZ 炸**。`boot()` 在文件前部执行，访问还没初始化的 `const` 会抛 `ReferenceError`，而这个错误被 async 链吞掉，表现是「页面卡在加载动画」。`WEEK_PATHS`、`SIDE_KEY`、`SHOWNAME_KEY` 都因为这个挪到了第一行。
5. **`persistSetting` 里别写 `window.persistSetting`**。曾经批量替换把函数体内部的 `localStorage.setItem` 换成了 `persistSetting` 自己，无限递归，拖滑杆直接卡死。现在有 350ms 防抖。
6. **`img` 不要 `loading="lazy"`**。卡片是一次性插进 DOM 的，Chromium 对「刚插入、不在生命周期检查点」的 lazy 图可能既不请求也不报错，结果整屏显示首字母兜底。改 `decoding="async"`。

### CSS

7. **`align-items: center` 会让 `text-align: right` 失效**。flex 列里子元素只有内容宽度，没有可对齐的余量。要右对齐得先 `align-items: stretch`。
8. **`.card .fallback` 必须默认 `display: none`**，只在 `.noicon` 时 `display: grid`。否则图标加载慢的时候会看到「图标位置空着但首字母压在上面」。
9. **`transform: translateX(...)` 会覆盖整套 transform**。`.clock` 原本靠 `translate(-50%,-50%)` 定位，加个 `translateX(24px)` 补偿就丢了垂直居中，时钟沉到底部。要合并写 `translate(calc(-50% + 24px), -50%)`。
10. **`width: 0` 收不掉 flex 子项**，得同时 `flex: 0 0 0`。

### 浏览器 / 缓存

11. **Edge `--app` 会缓存 JS/CSS**。改完看不到效果，先杀 Edge → 清 `.edge-profile\Default\{Cache,Code Cache,GPUCache}` → 再启动。`_serve_file` 已经把静态资源设成 `no-store`。
12. **`.edge-profile` 的 SingletonLock 残留**会让 Edge 起来就退，日志显示「Edge 已退出，关闭服务」。删 `Singleton*` 三个文件即可。
13. **图标请求别用懒加载也别批量串行**，69 个 256px PNG 约 2MB，全部并发是几十毫秒的事。

## 怎么加一个新设置项

以「卡片透明度」为例，四步：

1. `web/index.html`：在对应 `<section class="sblock">` 里加一行
   ```html
   <div class="srow">
     <label for="card-alpha">透明度</label>
     <input type="range" id="card-alpha" min="0" max="100" step="5" value="6">
     <input type="number" class="sval-input" id="card-alpha-v" min="0" max="100" value="6">
   </div>
   ```
2. `web/app.js` 顶部加 key：`const CARD_ALPHA_KEY = 'startmenu.cardalpha.v1';`
3. `bindCardLook()` 里：`bindRange('card-alpha', 'card-alpha-v', 0, 100, v => { persistSetting(CARD_ALPHA_KEY, v); document.documentElement.style.setProperty('--card-a', String((100-v)/100)); });`
4. `web/style.css`：用 `var(--card-a)` 消费

`bindRange` 已经处理好滑杆 ↔ 数字双向同步、回车生效、夹范围。

## 调试手段

```powershell
# 看日志
Get-Content D:\DsWorkSpace\game-launcher\data\launcher.log -Tail 20 -Encoding UTF8

# 直接问接口
Invoke-RestMethod http://127.0.0.1:47823/api/apps | ConvertTo-Json -Depth 3

# 无头截图（app.js 里 ?noboot=1 会跳过开机动画，?demo=sheet 直接开设置面板）
& $edge --headless=new --disable-gpu --window-size=1760,1082 `
  --virtual-time-budget=6000 "--screenshot=out.png" "http://127.0.0.1:47823/?noboot=1"
```

页面里注入了 `window.onerror` 和 `unhandledrejection` 两个钩子，崩了会直接把错误打在加载层上。

## 提交约定

- 改 `build.ps1` 后跑一次 `rebuild.ps1`，确认输出 `APPS: N -> ...`
- 改完前端至少用无头截图看一眼，别只看代码
- `data/` 不进版本库
---

## 典型问题：中文路径的编解码（踩过最多次的一个）

Windows 上 Python ↔ PowerShell ↔ VBScript 三方传递路径，**默认编码各不相同**，中文会静默变成乱码，而且不报错——只是路径找不到。

| 环节 | 默认编码 | 症状 |
| --- | --- | --- |
| PowerShell 输出到管道 | 系统代码页（中文系统 = GBK/cp936） | `D:\快捷方式` 变成 `D:\ݷʽ` |
| Python `subprocess` 读管道 | 按 UTF-8 解码 | 同上，乱码 |
| VBScript `CreateTextFile` | ASCII，非 ASCII 字符直接丢失 | 路径被截断 |
| PowerShell 脚本文件本身 | 无 BOM 的 UTF-8 会被 PS5.1 当成 GBK 读 | 中文注释导致 `ParserError` |

### 统一的处理约定

1. **所有 `.ps1` 脚本**开头强制 UTF-8 输出，并且**必须存成 UTF-8 with BOM**：
```powershell
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
```

2. **Python 侧所有子进程输出**统一走一个解码函数，不要散落 `.decode("utf-8")`：
```python
def _decode_out(b) -> str:
    if not b: return ""
    if isinstance(b, str): return b
    for enc in ("utf-8", "gbk", "cp936"):
        try: return b.decode(enc)
        except Exception: continue
    return b.decode("utf-8", "replace")
```

3. **写临时脚本**一律 `encoding="utf-8-sig"`（带 BOM）；**读解析结果**如果是 VBScript 写的，用 `utf-16`（它的 `CreateTextFile(p, True, True)` 第三参数是 Unicode）。

4. **路径参数**一律用 `-LiteralPath` 而不是 `-Path`，避免 `[` `]` 这类字符被当通配符。

5. **`rebuild.ps1` 这类包装脚本要转发参数**。曾经因为它写死 `& $f`，`-Root` 被吞掉，`build.ps1` 退回自动探测扫了错的目录——用户看到的症状是「挂载后分类全变成英文的 Games/Tools」。

### 排查方法

日志里看 `pick_folder: 返回 <路径>` 这一行。如果路径里的中文变成了方块或怪字符，就是编码没对齐，而不是选择框有问题。
