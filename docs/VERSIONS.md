## 版本

版本号是单一来源：`launcher.py` 的 `APP_VERSION`。改它，左上角、设置面板、`/api/apps` 一起变，不需要改别处。

### v1.8.7 — 任务管理器名称与图标、维护·修复图标、文案与层级（2026-12-20）

**任务管理器里的名字与图标**

- 启动器改为跑 Python 解释器的一份副本 `launchmenu.exe`：复制 python.exe，把版本资源里的 FileDescription / ProductName 换成「启动菜单」，再换上手柄图标（`web/icon.ico`）
- 任务管理器「进程」页的应用名与图标取自 exe 的版本资源与图标，现在显示成「启动菜单」+ 手柄图标，不再是「Python」+ Python 图标
- `启动菜单.vbs` 首选 `C:\Program Files\Python310\launchmenu.exe`，找不到再回退 `python.exe`
- 新增 `tools/make-app-exe.py` 一键重建这份 exe；Python 重装或升级后跑一次
- 旧文件名会被 Windows 图标缓存钉住（改写后仍显示旧图标，`SHChangeNotify` 和 `ie4uinit -show` 都清不掉），换文件名才起效
- 试过 `pythonw.exe`：WebView2 壳需要真实控制台，换成 pythonw 后窗口不可见、任务管理器里也没有条目 —— 不用

**设置 · 维护**

- 新增「维护」分区：点一下「修复图标」，一次做完：检查/重建 `launchmenu.exe` → 重写桌面与任务栏快捷方式的 AppUserModelID → 补齐 `%LOCALAPPDATA%\StartMenu\launchmenu.ico` → `ie4uinit.exe -show` 刷新图标缓存
- 后端 `POST /api/fix-icon`；返回 steps 与 errors，前端按结果给 toast
- 任务栏或任务管理器图标变回默认时点一下

**界面文案与层级**

- 彩蛋分区标题改成「彩蛋！」，标题常驻 RGB 流光加粗（不随彩蛋开关变化）
- 音乐分区加上一级标题「音乐」，功能行标签「音乐栏」（EN：Music / Music bar）
- 排序提示去掉「拼音」：改成「按名称 A-Z 排序」
- 彩蛋模式下侧边栏选中分类的计数不再被深色底裁掉（双层背景：上层渐变给字，下层深色给药丸底）

### v1.8.6 — 右键菜单、音乐与波形、彩蛋、中英文（2026-12-20）

**右键上下文菜单**

右键卡片不再直接定位文件，改成弹出菜单：打开 / 以管理员身份启动 / 在资源管理器里打开。

- 鼠标右键：菜单左上角贴在鼠标位置
- 键盘呼出（Enter 或菜单键）：菜单出现在所选卡片中心，默认高亮「打开」，再按一次 Enter 确认；Esc 关闭
- 菜单框外围是同款细线 RGB 流转；高亮项用侧栏选中同款渐变衬底
- 设置新增「菜单框」：透明度 / 模糊 / 圆角，下面带实时预览（固定用向日葵壁纸当背景；打开设置才启动动画，关闭即停）
- 底部键位说明改为 Enter 确认 / 右键 菜单 / Esc 关闭

**单实例与窗口**

- 同时只跑一个启动器：已有实例时，新进程扫完 47823–47862 全端口找到同目录实例，请求它把自己从最小化恢复并置前，然后自己退出
- 最小化后再点快捷方式能正常回来（恢复走 pywebview 的 window.restore()，不走裸 ShowWindow，否则黑屏）
- 任务栏图标修复：进程与快捷方式都写 AppUserModelID（YG.LaunchMenu.1），不再显示成 python 图标；新增 tools/set-aumid.ps1，创建桌面快捷方式.ps1 里会调用它
- 启动菜单.vbs 隐藏控制台启动，点快捷方式不再闪一下黑窗

**设置面板**

- 新增「侧边栏」：透明度、模糊
- 新增「语言」：中文 / English（默认中文）；英文下星期只显示首字母，底部键位说明、设置项、提示都跟着切换
- 新增「彩蛋 · 超级酷炫！」：打开后全局文字 RGB 流光加粗（无缝循环），星期方块也跟着 RGB
- 新增「重置」：恢复默认设置（清空 startmenu.* 与背景）
- 新增「音乐」：开关、音量（实时生效）、路径栏 + 选择… + 默认按钮
- 标签列宽统一 104px（中英文同宽），英文标签不再折行；药丸开关统一 46px（此前被 .srow label 撑宽，英文下尤其长、圆点走不到最右）

**音乐**

- 顶栏时钟右侧显示正在播放的曲名（去后缀）；名字过长时循环滚动
- 曲名左侧有播放/暂停按钮，按钮框 RGB 流转、暂停时保持静止
- 内置默认曲目 web/music/I Really Want to Stay At Your House.mp3；路径无效或缺失自动回退内置曲目；都没有则在路径栏提示
- 后端 /api/music-meta 与 /api/music 支持 Range 请求
- 音量实时生效、播放中可调，状态存 data/ui.json

**音频可视化波形**

- 曲名右侧一排白条随音乐起伏，暂停即静止
- 设置里可调：波形开关、波形条数（8–64，默认 24）、灵敏度（20–300%，默认 100%，只放大相对基线的波动，不整体抬高）、波形RGB（单独开或跟随超级酷炫）
- 波形用画布级线性渐变逐条填充，RGB 从左往右流动
- 设置面板里带 5 秒循环的动态演示，打开设置才启动、关闭即停

**其他**

- 窗口句柄改用 EnumWindows 按 pid + 标题定位自己的窗口（原 FindWindowW 会撞上 explorer.exe 的同名窗口）
- 支持 MENU_NO_WINDOW=1 / MENU_PORT 环境变量做无窗口、换端口测试

### v1.8.5 — 关于界面与完整性校验（2026-12-13）

**设置里新增「关于」**

- 版本号（与 `APP_VERSION` 同源）
- 项目主页链接，点击在新窗口打开

**左上角去掉版本号**

标题下方原本是 `LAUNCHER v1.8.4`，改成 `LAUNCH MENU`——两行都是纯文字，不再有随版本跳动的数字。

**增加完整性校验**

### v1.8.4 — 宽图标不再被裁；浅色 logo 加描边（2026-12-13）

**① 宽比例图标（Blender / 黑神话 / Stardew Valley / Street Fighter / RPG Maker MV / Lossless Scaling）**

问题不是图标提取坏了——PNG 本身完整（256×256 画布，内容居中，左右各留 12px）。是显示环节被裁：

```
Blender         content_bbox=(12, 97, 244, 158)   内容实际只有 232×61
Stardew Valley  content_bbox=(12, 75, 244, 181)   232×106
```

横幅 logo 在正方形框里只能三选一：按宽度撑满就太小；放大就溢出被 `overflow:hidden` 裁掉；不裁又显得小。三个一起解决：

1. **裁掉 PNG 自身的透明边**（`getbbox()` + 等比放大回 256），内容撑满画布
2. **只给含宽图标的容器开 overflow**：`.card .ico:has(img.wide){ overflow:visible }`，其他图标照旧被裁（halo 那条需求不受影响）
3. **放大到 1.75**：`.card .ico img.wide{ transform:scale(1.75) }`

**② 浅色 logo 在浅色卡片上看不清**

黑神话的白色字标几乎看不见。给图标本体加一圈极细深色描边（两层 `drop-shadow(0 0 1px)`），对彩色图标无感。

**③ 关于「老问题回滚」——这次查清的原因**

不是代码被还原，是 **CSS 层叠顺序**：

```css
/* 第 651 行：我改的 */
.card .ico img.wide{ height:auto !important; }

/* 第 2025 行：早就存在的 */
.card .ico img{ height:100% !important; }
```

两条同优先级（都是 `!important`），**后出现的赢**。我改的规则写在前面的位置，实际生效的却是后面那条旧的——看起来就像「修了又回去」。

这套 CSS 里同一个选择器（`.card .ico img`）有 5 处不同时期的覆盖：

| 行号 | 内容 | 用途 |
| --- | --- | --- |
| 265 | `max-width:100%; max-height:100%; object-fit:contain` | 最初版 |
| 1779 | `width:100%!important; height:100%!important` | 卡片缩放改造 |
| 2012 | `width:auto!important; height:auto!important` | 图标塌陷修复 |
| 2025 | `width:100%!important; height:100%!important` | 再来一次 |
| 末尾 | 宽图标专项覆盖 | 本次 |

**教训**：往这种「层层追加」的样式表里加规则，必须加到**文件最末**，或者干脆把冲突的旧规则删掉。以后再遇到「改了没生效」，第一件事是查同一个选择器有几处定义，而不是怀疑浏览器缓存。

### v1.8.3 — 环的来源只剩两个类，删掉 :focus-visible（2026-12-13）

双环问题排查了六轮，最后定位到两类「不靠类名」的环源：

**① `:focus-visible`（已删）**

```css
.card:focus-visible .halo{ opacity:1; }   /* ← 删掉 */
```

卡片被鼠标点过会拿到 DOM 焦点；用户之后按方向键，浏览器切进「键盘交互」模式，`:focus-visible` 立刻成立。它不是类，ESC 里那个「删掉 is-active / armed / hovering / clicked」的循环**动不了它**——所以点过的那张卡环怎么清都清不掉。另外 `onCardClick` 里补了 `node.blur()`。

**② 只剩两个环源，全部基于类名**

```css
.card.is-active[data-sel="key"] .halo{ opacity:1; }   /* 键盘选中 */
.card.armed.hovering           .halo{ opacity:1; }    /* 单击待确认 + 鼠标在 */
```

`.armed` 和 `.hovering` 都由 `mouseenter` / `mouseleave` 维护，鼠标离开两个一起删。再加一条兜底：每次 `mousemove` 都用 `getBoundingClientRect()` 校验鼠标是否真在那张卡上，不在就撤 `.armed`——不依赖 `mouseleave` 是否触发。

**③ ESC 清四个类，任一存在就触发**

```js
if ($('#grid .card.is-active, #grid .card.armed, #grid .card.hovering')) {
  $$('#grid .card').forEach(c => {
    c.classList.remove('is-active');
    c.classList.remove('armed');
    c.classList.remove('hovering');
    c.classList.remove('clicked');
    delete c.dataset.sel;
  });
  curIdx = -1;
  return;    // 不走「再按一次退出」的计时
}
```

**④ 开局不自动选中**

`curIdx` 初值改成 `-1`；`selectGroup(key, silent)` 里 `curIdx = silent ? -1 : 0`、`if (!silent) focusCard(0, false)`；`waitScanDone()` 里同样不选中；`resize` 回调加 `if (curIdx >= 0)` 守卫（`focusCard` 内部 `Math.max(0, ...)` 会把 -1 夹成 0，不守卫就会在窗口尺寸变化时把第一张点亮）。

**⑤ 附带的调试设施**

`F9` 切换一个调试条，直接印出每张亮环卡片真实的 `className`、`data-sel`、`getComputedStyle(halo).opacity`、`document.activeElement`——排查这类「环从哪来」的问题不该靠读 CSS 推断。默认隐藏，不影响正常使用。后端加 `MENU_DEBUG=1` 环境变量可让 pywebview 开 DevTools。

### v1.8.2 — 卡片 halo 光晕、Esc 分段、搜索只认名字（2026-12-13）

**① 悬停/选中的 RGB 环绕光晕**

之前卡片悬停只有顶部一条单色光。现在整张卡四边一圈循环流动的 RGB 描边：

- 外层 `.halo` 用 `padding:3px` 决定描边粗细，`mask-composite:exclude` 挖空中间，只留一圈
- 内层 `.halo > b` 是一个 300% 尺寸、`border-radius:50%` 的圆，铺 `conic-gradient` 八色，`transform:rotate` 无限旋转
- **旋转的是圆不是矩形**，所以卡片圆角从 0 调到 80 都不会让描边变形；圆角由外层的 `calc(var(--card-radius) + 4px)` 单独负责
- 外面再叠一层同色 conic + `blur(8px)`、`opacity:.6`，让描边有发光厚度

**为什么不用 conic-gradient 加 at-property 角度动画**：WebView2 对那条 CSS 规则支持不稳，一旦失效整条 conic-gradient 一起失效，表现是「什么都看不见」，或只剩卡片原本的顶部光条被误认成效果。

**两个连带修正**：

- `.card` 原本 `overflow:hidden`，会把 `inset:-4px` 的 halo 整条裁掉 → 改 `overflow:visible`，单独给 `.card .ico` 保留 `overflow:hidden`
- 卡片自带 `::before`（顶部 1px 光条）和 `::after`（底部 2px RGB 流动条），现在和 halo 重复，两条都关掉

**② 键盘选中也亮**：卡片是 `div`，键盘选择不会给 DOM 焦点，所以 `:focus-visible` 永远不成立。改为认 JS 维护的 `.is-active` 类。

**③ Esc 三段式**

```js
if (e.key === 'Escape') {
  if (inSearch || $('#q').value) { ...清空搜索; return; }
  if ($('#grid .card.is-active')) { ...取消选中; return; }   // 新增
  // 都没有才进「再按一次退出」的计时
}
```

取消选中那一步**不碰 `escArm`**，所以不会启动退出计时——之前选中着卡片时按第一次 Esc 就开始计时，手一抖就退出了。

**④ 搜索只匹配展示名称**

原来匹配 `name` / `file` / `target` / `rel` 四个字段，搜 `we` 会捞出微信（WeChat.lnk）、腾讯会议（WeMeet.exe）、PowerPoint（POWERPNT.EXE）——名字里根本没有 we。现在只 `a.name`。

**④ 的副作用（必须记一笔）**：改这一处时用脚本按行替换，锚点写的是 `list = list.filter(a =>`——但这一行在 `currentList()` 里**出现两次**，一次是分类过滤，一次是搜索过滤。脚本抓了第一个（分类过滤），把它整段换成了搜索过滤，结果变成：

```js
let list = DATA.apps;
if (q) {                                    // ← 分类过滤整句消失
  list = list.filter(a => a.name...);
}
```

表现是**侧栏分类高亮会切换，但网格始终显示全部条目**（76 个）。`node --check` 语法通过，因为是合法的 JS，只是语义丢了。

修法：把 `if (curGroup !== 'all') list = list.filter(a => a.group === curGroup);` 加回去。教训：按行替换前先打印命中的行号确认，同一段代码里重复出现的语句不能只靠文本锚点。

### v1.8.1 — 快捷键 S 聚焦搜索（2026-12-13）

按 S 跳到搜索框并聚焦，与已有的 `/` 等价。守卫条件 `!inSearch` 保证在输入框里打 s 不会被吃掉。左下角快捷键提示补了一行。

### v1.8.0 — 启动反馈动画重做：时序、时长、尺寸（2026-12-13）

**用户描述的错误时序**：「双击 → 模糊遮罩覆盖 → 播放读取中 → **模糊遮罩退出** → 应用置顶 → 播放打勾 → 模糊遮罩退出」。正确应该是「双击 → 遮罩 → 读取中 → 打勾 → 遮罩退出 → 置顶」。

**① 遮罩中途退出 + 打勾不可见，同一个根因**：`favFirstOn()` 分支在启动成功那一刻就执行 `selectGroup(cur, true)`，它重建整个 `#grid`——所有卡片销毁重建。于是：视觉上遮罩中断、卡片重新出现（看起来像「置顶」）；而 `finish()` 里的 `node` 已经是脱离文档的孤儿，`classList.add('done')` 加在谁也看不见的元素上。

修法两条：
- `node` 每次用前按 `data-id` 重新查一次：`const liveNode = () => document.querySelector('#grid .card[data-id="' + app.id + '"]') || node`
- 重排延后：`favFirstOn()` 分支只打标记 `_pendingRank = true`，等 `.done` 移除之后才 `selectGroup(curGroup, true)`

**② 动画保证播完，不管进程多快**：

```js
const MIN_SPIN_MS = 900;   // 转圈至少播这么久
const HOLD_MS = 1500;      // 打勾停这么久
const wait = Math.max(0, MIN_SPIN_MS - (Date.now() - t0));
setTimeout(() => {
  live.classList.remove('launching');
  void live.offsetWidth;      // 强制回流，否则 transition 会被合并掉
  live.classList.add('done');
  setTimeout(() => { ...remove('done'); if (_pendingRank) selectGroup(...) }, HOLD_MS);
}, wait);
```

进程比 900ms 快 → 等转圈播完再打勾；比 900ms 慢 → 转圈一直转到进程出现。

**③ 转圈极快**：原本写成 `calc(var(--rgb-mul,1) * 1.05s)`，用户把 RGB 调到「很快」（mul≈0.35）时变成 0.37 秒一圈。改成固定 1.35s，与 RGB 流速解绑。

**④ 尺寸配平**：转圈 viewBox `0 0 50 50` 图形占 80% 视野，打勾 `0 0 24 24` 占 58%，同样容器下勾天然显小。改为环 68px / 勾 60px，并把勾的 `stroke-width` 从 3.2 提到 2.9（大尺寸下不显细）。

**⑤ 打勾不再压暗图标**：之前加的 `filter:brightness(.55)` 读起来像「动画结束了」，已去掉。

**⑥ 遮罩全程不退出**：`.card.launching .glass, .card.done .glass { opacity:1 !important }` —— `launching` 和 `done` 是接力关系，中间不能有一帧两者都不在。

**踩坑**：往 `async function launch(` 里插声明，插成了 `async let _pendingRank = false;`，`node --check` 直接报 `Unexpected identifier`；修的时候又把 `async` 弄丢，第二次报 `await is only valid in async functions`。

### v1.7.9 — Tab 切分类用了原始顺序，不是侧栏显示顺序（2026-12-13）

复现：拖过侧栏顺序（或让默认名称序生效）之后，按 Tab 切到的分类和侧栏高亮的那条对不上，看起来像「子项乱飞」。

`cycleGroup()` 里写的是：

```js
const keys = ['all', ...DATA.groups.map(g => g.key)];   // 接口返回的原始顺序
```

`DATA.groups` 是 `/api/apps` 给的顺序，而侧栏显示的是 `arrangeGroups()` 排过的（用户拖拽 / 默认名称序）。两套顺序不一致，Tab 就在按「看不见的那套」跳。

改成从 DOM 读实际顺序：

```js
const domKeys = $('#sideItems .side-item').map(b => b.dataset.key).filter(Boolean);
const keys = domKeys.length ? domKeys : ['all', ...DATA.groups.map(g => g.key)];
```

顺带一个坑：第一次改写成 `$('#sideItems .side-item')`（单数 `querySelector`，返回单个元素），`.map` 直接抛 `TypeError`，整个键盘处理挂掉。必须是 `$`。

### v1.7.8 — 关闭常用优先不再清快照（2026-12-13）

`applyFav` 里原有一句 `localStorage.removeItem(APPORDER_KEY)`，导致这条链失效：

> 杂项置顶 → 重启 → 关常用优先 → 再开 → 又回到 Everything 第一

因为清掉快照后重开会按 `usage` 重新算一遍，而用户的拖拽结果已经没了。

现在：**关掉只改开关，不动快照**；打开时只有 `!loadAppOrder().length`（从没存过）才 `computeByUsage` 一次并固化。

### v1.7.7 — 真正的元凶：read-modify-write 不在同一把锁里（2026-12-13）

日志终于把它钉死了：

```
01:55:41  set-ui 收到 startmenu.favfirst.v1 = 1
01:55:41  set-ui 收到 startmenu.apporder.v1 = [...]
01:55:41  set-ui 收到 startmenu.apporder.v1 = [...]
01:55:42  WebView2 窗口已关闭，退出
```

请求**收到了 1**，磁盘上却还是 `favfirst = '0'`。

原因：`/api/set-ui` 是

```python
ui = read_ui()      # 加锁 → 读完就解锁
ui.update(body)
write_ui(ui)        # 再加锁 → 写
```

**两次加锁之间有空隙**。点一下开关，前端立刻连发三条请求（favfirst 一条 + apporder 两条）。第一条把 favfirst 改成 1；第二条读到的还是**改之前**的快照（favfirst=0），合并 apporder 后写回去，把 1 覆盖成 0。原子写（v1.7.2）只保证「写的时候不出现半截文件」，管不了「后写的覆盖先写的」。

修法：新增 `patch_ui(patch)`，把**读 → 改 → 写整段放进同一把锁**：

```python
def patch_ui(patch: dict) -> dict:
    with UI_LOCK:
        cur = json.loads(raw) if raw.strip() else {}
        cur.update(patch or {})
        # tmp + flush + fsync + os.replace
        return cur
```

`/api/set-ui` 改调 `patch_ui`，`read_ui`/`write_ui` 保留给其它只读/整写场景。

**为什么之前几轮没抓到**：v1.7.3/1.7.4 修的是前端的排序逻辑（usage 冻住、子集覆盖快照），那些确实是 bug，但和「开关回默认」不是同一条链。这一轮加了 `/api/set-ui` 逐 key 日志 + `/api/client-log`，才把「收到 1 却没落盘」这个矛盾暴露出来。

**压测**：10 条并发（5 条 apporder + 1 条 favfirst + 4 条 cardradius）同时打进去，`favfirst` 保持 `'1'`，`cardradius` 是 `'50'`（最后完成的那个），`apporder` 76 条完整，总键数 13 不变。
### v1.7.6 — 开关类配置改为「立刻落盘」（2026-12-13）

用户报的现象是**开关状态本身**不保持：这次运行关掉，下次打开又是开的；反过来也一样。

根因不在 ui.json 的写入（v1.7.2 的原子写没问题），而在**写入时机**：`persistSetting` 把同 key 的请求压进一个 80ms 的合并窗口，用户点完开关往往马上关窗口，`beforeunload` 的 keepalive 兜底也不一定来得及，那次 POST 就丢了。

新增 `saveNow(key, value)`：写 localStorage → 清掉该 key 的合并队列 → 立刻 `fetch(..., { keepalive: true })`。按钮/开关这类「点一下就结束、之后不会再动」的配置一律走它。

```js
cb.onchange = e => {
  const v = e.target.checked ? '1' : '0';
  saveNow(FAV_KEY, v);     // 不进 80ms 合并
  ...
};
```

**顺序坑**：`saveNow` 里用到 `_pendingUi` / `_persistTimers`，这两个是 `const`，必须定义在 `saveNow` **之前**——第一次插错位置（插在 1020 行、定义在 1032 行），`node --check` 通得过但运行时会 TDZ 报错，整个 boot 链断掉。已重排到 `_pendingUi` 之后。

验证：写入 0 → 强杀重启 → 读回 0；写入 1 → 强杀重启 → 读回 1。
### v1.7.5 — 日志只留两份：上一次 + 本次（2026-12-13）

`data\launcher.log` 之前是纯追加，跑几个月就是几百 MB 的流水账。按需求改成**只保留两次会话**：

```
data\launcher.log        本次会话（启动时清空重写）
data\launcher.prev.log   上一次会话（启动时从 launcher.log 改名而来，覆盖更早的 prev）
```

`rotate_log()` 在 `main()` 里、写第一行日志之前调用：

```python
if os.path.isfile(LOG) and os.path.getsize(LOG) > 0:
    os.replace(LOG, prev)      # 原子改名，prev 已存在时直接覆盖
open(LOG, "a", encoding="utf-8").close()
```

用 `os.replace` 而不是「删了再改名」——NTFS 上它是原子的，中途断电也不会留下两个半截文件。再早的日志不保留，不给磁盘堆垃圾。

验证：连续重启两次，`data\launcher*.log` 恒为 2 个文件；`launcher.log` 每次只有当次的 5 行启动记录；`launcher.prev.log` 被上一次覆盖（不是累加）。

**单实例复用不会轮转**：第二个实例走 `本目录的实例已在 47823，直接开窗口` 这条路径时会写日志但不调用 `rotate_log()`，所以复用不会把正在用的日志挪走。
### v1.7.4 — 快照被子集覆盖（第二次）；F11 改走原生全屏（2026-12-13）

**① 快照又变 17 条**：v1.7.3 修了 `sortApps` 里的写入，但漏了 `/api/launch` 回调里那句：

```js
saveAppOrder(APPS.map(a => a.id));   // APPS 是「当前分类」的列表
```

在子分类里 `APPS` 只有十几条，存进去就把 76 条的全量顺序删成子集。改成 `DATA.apps.slice()`（永远是全量）。

现在任何写快照的地方都必须过一遍 `DATA.apps`，`APPS` 只用于渲染。

**② F11 没反应**：WebView2 默认 `CoreWebView2Settings.IsFullScreenAllowed = false`，页面里 `document.documentElement.requestFullscreen()` 会被**静默拒绝**（返回的 Promise reject，`.catch(() => {})` 把错误吞了，所以看起来就是「按了没反应」）。

修法：给 pywebview 挂一个 `js_api` 对象，暴露 `toggle_full()`，内部调 `window.toggle_fullscreen()`——那是直接改 Win32 窗口样式（`SetWindowLong` + `SetWindowPos`），完全绕开 WebView2 的权限限制。

```python
class _JsApi:
    def toggle_full(self):
        self._win.toggle_fullscreen()
        return {"ok": True}

_win = webview.create_window(..., js_api=_JS_API)
_JS_API.bind(_win)
```

前端 `toggleFull()` 先试 `window.pywebview.api.toggle_full()`，失败才回退浏览器 API。
### v1.7.3 — 「常用优先」重启后失效：usage 被冻在启动那一刻（2026-12-13）

复现路径：开常用优先 → 打开 Everything（触发置顶）→ 关程序 → 再开 → **常用优先和置顶全没了**。

两个独立的 bug 叠在一起：

**① `usage` 是 const IIFE，永不重读**

```js
const usage = (() => JSON.parse(localStorage.getItem(LS_KEY) || '{}'))();
```

`boot()` 里 `restoreSettings()` 把 `ui.json` 的用量表写进 localStorage 时，这个 IIFE 早就执行完了——它永远握着**启动那一刻**的内容。而那一瞬间 localStorage 还是空的（或者上一次的残留），所以重启后 `computeByUsage` 把每个程序的分数都算成 0，等于按名称排。

改成 `let usage` + `reloadUsage()`，在 `await restoreSettings()` **之后**调一次。

**② 启动程序后清快照，等于自杀**

```js
if (favFirstOn()) {
  localStorage.removeItem(APPORDER_KEY);   // ← 这里
  selectGroup(curGroup, true);
}
```

清掉快照就得靠 `computeByUsage` 重算，而分数是 `n * 1000 + t/1e9`——刚点的这个 `n=1`，只有 1000 分，和另一个「只点过一次但时间更早」的项同分，排序退回名称序。用户看到的正是「点了 Everything，结果整盘顺序散了」。

改成「把它在快照里挪到第一位，其余项相对顺序不动」：

```js
const snap = loadAppOrder();
const i = snap.indexOf(app.id);
if (i > 0) { snap.splice(i, 1); snap.unshift(app.id); saveAppOrder(snap); }
else if (i < 0) { snap.unshift(app.id); saveAppOrder(snap); }
```

这样「点谁谁置顶」是精确的，而且不需要重算整盘。
### v1.7.2 — ui.json 竞态：设置回默认的真凶（2026-12-13）

`write_ui()` 之前是 `open(UI_JSON, "w")` 直接覆盖。写入的那一瞬间文件被截断成 0 字节，此时任何并发的 `read_ui()` 都只能拿到 `{}`——而 `/api/set-ui` 是「读 → 合并本次字段 → 写回」，拿到 `{}` 就意味着**写回去的只有这一次改动的那个键**，其余全部消失。

用户看到的「调整的好好的，重启几次就回默认」就是这个：不是 localStorage 没落盘，是磁盘上的文件被自己人清掉了。

**修法**：

```python
UI_LOCK = threading.Lock()          # 必须在 read_ui 之前定义

def write_ui(d):
    with UI_LOCK:
        tmp = UI_JSON + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())     # 落盘，不只落页缓存
        os.replace(tmp, UI_JSON)     # 原子替换，读的一方永远看到完整文件
```

`read_ui()` 同样加锁，并且空内容直接返回 `{}` 而不是抛异常（`json.loads("")` 会抛，被 except 吞掉后也是 `{}`，但显式判空更清楚）。

**验证**：连续三轮「改值 → `Stop-Process -Force` 强杀 → 重启 → 读回」，值分别保持 41 / 42 / 43，键数稳定 14，无一丢失。
### v1.7.1 — 关闭常用优先立刻回名称序；子分类不再污染全量快照（2026-12-13）

- **① 关掉不生效**：`sortApps` 之前两种模式都先 `applyAppOrder()`（走快照），所以关掉常用优先后顺序纹丝不动。现在 `fav=false` 直接 `arr.sort(byName)`，快照只在「开着」时才有意义。拨开关两个方向都 `removeItem(APPORDER_KEY)`。
- **② 子分类污染全量快照（真 bug）**：点进「工具」时 `currentList()` 是 17 条子集，`sortApps` 里那句 `saveAppOrder(arr.map(a => a.id))` 把这 17 个 id 存成了快照，**盖掉 76 条的完整快照**。回到「全部」时前 17 个按工具的顺序排、其余按名称，于是出现「全部变成上一子项内容优先」。
- **修法**：`sortApps` 里加 `isFull = curGroup === 'all' && !搜索词`，只有全量列表才允许写快照。
### v1.7.0 — 设置一律落文件，浏览器内存不再作权威（2026-12-13）

- **架构改动**：`data\ui.json` 成为**唯一真相**。`persistSetting()` 每次改动都 POST 到后端落盘（首次立刻发，同批改动合并 80ms），localStorage 只当会话内的即时回读缓存。
- **启动顺序**：`boot()` 改成 `await restoreSettings()` **再渲染**。之前为了省几十毫秒把恢复放到渲染之后，结果重启时先闪一帧默认值。读本地 JSON 只要几毫秒，不值得赌。
- **`restoreSettings()` 无条件覆盖**：不再判断 `localStorage.getItem(k) === null`，文件里有值就写进内存。所以改完设置强退、重启几次都不会回退。
- **滑杆松手立刻落盘**：`bindRange` 加了 `change` 监听（`_flushUi()`），拖动过程只做视觉更新。合并窗口从 200ms 收到 80ms，强退最多丢 80ms 内的最后一次改动。
- **顺序快照也落文件**：`sortApps()` 无论走哪个分支（快照还原 / 常用优先 / 名称序）最后都 `saveAppOrder()` 一次，`startmenu.apporder.v1` 和 UI 设置一起进 `ui.json`，重启先读文件再渲染，顺序不会乱。
- **踩坑**：`sendBeacon` 带不了自定义头，被后端的 `_guard()`（要求 `X-Menu-Key: 1`，防 CSRF）403 掉。卸载兜底必须用 `fetch(..., { keepalive: true })`。
### v1.6.6 — 常用优先下启动程序立即重排（2026-12-13）

- **问题**：开着常用优先，启动 Everything 后它没有排到前面，顺序毫无变化。
- **根因**：`usage[id]` 累加在 `/api/launch` 回调里做，但那里只 `saveUsage()`，**没有触发任何重排**。快照还是旧的，所以界面自然不动。
- **改法**：累加完 usage 后判断 `favFirstOn()`，开着就 `removeItem(APPORDER_KEY)` + `selectGroup(curGroup, true)` 重排一次并落新快照。关着则什么都不做——关的语义是「顺序不跳」。
- **语义补充**：常用优先 = 每次启动都会把刚打开的那个顶到最前面（和 Windows 开始菜单的「最常使用」一致），而不是「只在拨开关那一刻排一次」。
### v1.6.5 — 重启后不再自己重排（2026-12-13）

- **问题**：不管「常用优先」开着还是关着，每次重开都会自动排一次，用户看到的顺序和上次不一样。
- **两个根因**：① 文件顶部还留着一个**旧版 `sortApps`**（永远按 `usage` 排、无视开关和快照），和新版同名，行为取决于哪次调用先到；② 新版在 `fav=true` 时**每次都拿 `usage` 现算**，所以启动期间点过程序顺序就变了。
- **改法**：删掉旧定义，只留一个 `sortApps` —— **两种模式都先查快照**（`applyAppOrder()`），快照里没有的新条目按名称追加到末尾；只有快照不存在时才 `computeByUsage()` 算一次并落快照。`bindSortOpt` 里「用户主动拨到开」才 `removeItem(APPORDER_KEY)` 强制重算，关掉则保留快照、顺序不跳。
- **语义**：常用优先 = 「按我拨开关那一刻的使用次数排一次」，不是「每次启动都重算」。
### v1.6.4 — 关闭常用优先后保留上次顺序快照（2026-12-13）

- **问题**：打开「常用优先」看到的是按使用次数排的顺序，一关掉立刻跳回名称序，眼睛要重新找一遍。
- **改法**：`sortApps()` 在常用优先开启时把排好的 id 序列存成 `startmenu.apporder.v1`（快照）；关闭时**先按快照还原**，快照里没有的新条目（新装/新放进去的快捷方式）按名称追加到末尾。快照也没有（第一次用）才走纯名称序。
- **踩坑**：第一次实现时快照只有 2 个字符（`[]`）——`boot` 早期 `DATA.apps` 还没加载，`sortApps([])` 就把空数组存进去了，把正常快照覆盖掉。改成 `if (arr.length) saveAppOrder(...)`。
- **配套**：`startmenu.apporder.v1` 加进 `restoreSettings()` 白名单，重启后快照还在。
### v1.6.3 — 常用优先不记忆（2026-12-13）

- **根因**：`restoreSettings()` 里有一张后端 → localStorage 的白名单 map，`startmenu.favfirst.v1` **不在里面**。开关本身会 `persistSetting` 写进 `ui.json`，但重启后没人把它读回 localStorage，于是每次都是默认值 `false`。
- **修法**：白名单补齐 `startmenu.favfirst.v1`、`startmenu.sidesalt.v1`、`startmenu.sideorder.v1`、`bg`（原来连背景图都会丢）。恢复完成后调 `bindSortOpt()` 把勾选状态同步到 checkbox，再 `renderGrid()` 重排一次。
- **教训**：这张 map 是手工维护的，**漏一个键就等于那个设置"没记忆"**，而且完全静默——`ui.json` 里明明有值，界面就是不认。以后新增任何 `persistSetting` 的键，必须同时加进这里。
### v1.6.2 — UWP 图标、任务栏图标、rebuild 读 root（2026-12-13）

- **UWP / Store 应用图标**：`ChatGPT.lnk` 这类快捷方式 `TargetPath` 为空、`IconLocation` 是 `",0"`（**非空**，所以拿它当判据永远不会进分支）。唯一可靠的判据是 `TargetPath` 为空，此时用 `Shell.Application.ParseName(...).GetLink.Target.Path` 拿到 AppUserModelID（`OpenAI.Codex_2p2nqsd0c76g0!App`）→ 拆出 PackageFamilyName → `Get-AppxPackage` 取 `InstallLocation` → 读 `assets\Square44x44Logo.targetsize-256*.png` → 用 System.Drawing 缩到 256 写进 icons。
- **任务栏图标**：`WM_SETICON` 只改窗口标题栏，任务栏按钮读的是**窗口类图标**。补 `SetClassLongPtrW(hwnd, GCLP_HICON=-14 / GCLP_HICONSM=-34, h)`。另外 `SetCurrentProcessExplicitAppUserModelID` 必须挪到 `main()` **最开头**——窗口一出现任务栏就已按 `python.exe` 分组，事后再设改不回来。
- **`rebuild.ps1` 读 root**：之前不传 `-Root`，`build.ps1` 的 `Pick-Root` 一路回退到「开始菜单\程序」，扫出 50 条英文分类（Games/Tools/Accessibility）。现在先从 `data\library.json` 读已挂载的 root，读不到才回退探测。
- **踩坑**：用 PowerShell 的 `-replace` 往脚本里插 `$target` 这类变量会被**字符串插值吃空**，变成 `IsNullOrWhiteSpace()` 直接报错。改脚本一律走 Node/Python，别用 PowerShell 的字符串替换写 PowerShell 代码。
### v1.6.1 — WebView2 模式的三个窗格细节（2026-12-13）

- **隐藏控制台**：`python.exe` 必须真实持有控制台，edgechromium 后端的 COM 才能初始化；但用户不该看见黑框。做法是建窗后起一个短命线程反复 `ShowWindow(GetConsoleWindow(), SW_HIDE)`（控制台窗口是异步创建的，只调一次会藏空）。`.vbs` 同步改成 `Run(..., 7, ...)` 最小化启动做双保险。
- **恢复程序自己的图标**：`python.exe` 启动时 Windows 给窗口和任务栏用 Python 的图标。两处都要改——`SetCurrentProcessExplicitAppUserModelID("YG.LaunchMenu.1")` 管任务栏分组，`WM_SETICON`（ICON_BIG 32px + ICON_SMALL 16px）管窗口标题栏。窗口句柄要轮询等（`create_window` 之后 hwnd 还不存在）。
- **关窗即退出**：`webview.start()` 返回后 `os._exit(0)`，否则 WebView2 的 COM 对象和子进程不保证回收，`python.exe` 会残留。
- **GPU 默认开启**，动效/毛玻璃/渐变全部保留；`MENU_NO_GPU=1` 作为显卡驱动冲突时的逃生门。
### v1.6.0 — 与 Edge 解耦：改用 WebView2 进程内渲染（2026-12-13）

**不再依赖 Edge 的 `--app` 模式**。窗口由 Python 自己创建，内嵌系统 WebView2 渲染，不启动浏览器进程、不建 `.edge-profile`。

- 依赖 `pip install pywebview`（`requirements.txt` 已列）；没装自动回退 Edge，不影响使用。
- **三个必须踩过的坑**（缺一个窗口就不出现，且不报错）：
  1. `webview.start()` **必须传 `gui="edgechromium"`**。不传时 pywebview 会挑 winforms/mshtml，窗口静默创建失败——进程在跑、日志正常、系统里查不到窗口。
  2. **控制台必须存在**。`pythonw.exe` 或 `sh.Run(..., 0, ...)` 隐藏启动都会让 edgechromium 后端的 COM 初始化失败。做法：用 `python.exe` 正常启动，`create_window()` 之后再 `ShowWindow(GetConsoleWindow(), SW_HIDE)` 把黑窗藏掉。
  3. **`.vbs` 必须存成 UTF-16 LE with BOM**。VBScript 按 ANSI 读取，UTF-8（带不带 BOM）都会让中文注释变乱码报「无效字符 800A0408」。
- 窗口尺寸沿用 `_geometry()` 的 16:9 计算，Edge 和 WebView2 两条路共用。
### v1.5.6 — 修后台扫描计数恒为 0（2026-12-13）

`_bg_build()` 里先把 `STATE["apps"] = None` 让下次读盘，紧接着又用 `len(STATE.get("apps") or [])` 数条目——刚被置空，永远数到 0，日志永远是 `count=0`。

改成直接读 `apps.json` 数。这只是日志不准，接口返回的 `meta.count`一直是正确的，但日志是排查问题的唯一线索，必须准。
### v1.5.5 — 侧栏子项配色绑定名称（2026-12-12）

- **配色稳定**：每个分类的颜色由 `hash(名称 + key + salt)` 决定，拖拽改顺序**不会变色**。之前所有子项共用 `--accent` 一个青色，现在每项有自己的色相。
- **salt 只在换路径时重掷**：`resetSideSalt()` 挂进 `waitScanDone()`，换一批快捷方式后整体洗牌一次，避免每台机器装出来配色都一样。
- **12 档色相**（186/205/224/258/276/296/322/340/8/28/46/150），避开相邻档撞色。`FNV-1a` 哈希取模。
- 「全部」固定 186（青），不参与洗牌——它是导航而不是分类。
- 生效位置：激活态渐变、左侧 3px 竖条、hover 底色三处统一用 `--side-hue`。
### v1.5.4 — 去掉拖拽后的保存提示（2026-12-12）

拖动结束不再弹「侧栏顺序已保存」。拖动本身就是所见即所得的结果，位置变了就已经说明生效，再弹一次只是噪音。
### v1.5.3 — 侧栏拖拽改成实时预览（2026-12-12）

- **问题**：v1.5.1/1.5.2 的拖动只画一条插入线，`drop` 时才移动 DOM——用户感觉「创作应该被挤上去」却看不到，而且松手后顺序有时不生效。
- **改法**：把移动动作提前到 `dragover`。指针每移动一像素就判断落在目标项的上半还是下半，然后**直接把源元素插进去**，其余项由浏览器自己重排——所见即所得。`drop` 只负责读一次当前 DOM 顺序存进 `localStorage`。
- **取消回滚**：`dragstart` 时记住 `_dragHome` 和 `_dragNext`，如果 `dragend` 时没走过 `drop`（比如按了 Esc、拖到窗口外），把源元素插回原位。
- **「全部」不可越界**：它自身 `draggable=false`，且 `dragover` 命中它时直接 `return`，源元素不会被挪到它上面。
- 清掉 v1.5.1 遗留的死代码（`_dragEl` / `_dragMoved` / `clearDropMarks`）。
### v1.5.2 — 默认排序去掉数量因素（2026-12-12）

- **默认排序只按名字**：之前是「数量降序、同数量按拼音」，现在改成 `localeCompare(..., { numeric: true })` 纯按名称——数字优先（`2xxx` 排在 `10xxx` 前），中文按拼音 A-Z。用户实际拖过的顺序仍然优先，不受影响。
- 实测默认顺序：全部 → 办公 → 创作 → 工具 → 开发 → 其他 → 社交 → 影音 → 游戏 → 直播（bàn / chuàng / gōng / kāi / qí / shè / yǐng / yóu / zhí）。
- 用户排过顺序时的兜底排序也从「数量降序」改成 `byName`。
- **附带修复**：`data/ui.json` 被一条失败的 PowerShell 命令写成了 0 字节（`Get-Content | ConvertFrom-Json` 解析失败后 `$ui` 为 null，`ConvertTo-Json` 输出空内容）。已按原值重建。**教训：PowerShell 改配置文件必须先判 null 再写。**
### v1.5.1 — 侧栏分类可拖动排序（2026-12-12）

- **拖动排序**：侧栏每个分类都能拖。拖动时目标项上下会出现一条 2px 的渐变亮线（青→紫→粉，带辉光），落在上方还是下方由指针相对那一项的中线决定——**松手后的位置和看到的线一致**。
- **顺序持久化**：拖完存 `localStorage` 的 `startmenu.sideorder.v1`，同时双写后端 `ui.json`，关掉再开还在。
- **默认排序规则**：未拖过时，「全部」永远置顶，其余按**数量降序**、数量相同按**中文拼音**。实测：游戏24 → 工具17 → 开发10 → 创作6 → 直播6（chuàng < zhí）→ 社交5 → 办公3 → 其他3（bàn < qí）→ 影音1。
- **「全部」不可拖**：它钉死在第一位，既不能拖走，也不能把别的项拖到它上面。
- **换路径自动重置**：`waitScanDone()` 成功后清掉顺序记忆并回到「全部」，旧路径的分类不会残留在侧栏；同时 `arrangeGroups()` 会剔除已经不存在的分类 key。
### v1.5.0 — 发版流程自带冒烟（2026-12-12）

阶段版本。这个版本程序本身改动很小，主要是把「推之前必须验证什么」固化进脚本——因为前面几个版本的 bug 全是 `ast.parse` 查不出来的那类。

- **release.ps1 增加第 9 项：set-root 冒烟测试**。真的调一次 `/api/set-root`，然后轮询 `/api/apps` 的 `meta.scanning` 直到 false，核对 `scanOk === true` 且 `count > 0`。抓的是 `NameError` / `AttributeError` / handler 崩溃这类「语法正确、运行时炸」的问题——v1.4.6 那三个 bug 只要跑一次就会暴露。
- **修了冒烟自己的编码坑**：PowerShell 的 `Invoke-WebRequest` 默认按系统代码页编码 body，中文路径发过去变成 `D:\????`，服务端回「目录不存在」。必须 `[System.Text.Encoding]::UTF8.GetBytes($payload)` 显式转字节。
- **release.ps1 增加第 8 项：运行实例版本比对**。`meta.version` 和源码 `APP_VERSION` 不一致就报错——「改了版本号但没重启窗口」之前只能靠肉眼发现。

现在 10 项检查，全绿才推。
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
