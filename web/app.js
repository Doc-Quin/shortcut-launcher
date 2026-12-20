
/* 脱敏演示模式：?blank=1 用假数据渲染，不含任何真实程序名/图标/路径 */
const DEMO_APPS = [
  ['记事本', 'office'], ['计算器', 'tool'], ['画图', 'create'],
  ['浏览器', 'tool'], ['音乐播放器', 'media'], ['视频剪辑', 'create'],
  ['终端', 'dev'], ['代码编辑器', 'dev'], ['聊天工具', 'social'],
  ['邮件', 'office'], ['下载工具', 'tool'], ['游戏 A', 'game'],
  ['游戏 B', 'game'], ['游戏 C', 'game'], ['截图工具', 'tool'],
  ['压缩包管理', 'tool'], ['虚拟机', 'dev'], ['直播工具', 'live'],
];
function makeDemoData() {
  const apps = DEMO_APPS.map(([name, group], i) => ({
    id: 'demo' + i,
    name,
    group,
    sub: '',
    kind: 'lnk',
    path: 'C:\\示例\\' + name + '.lnk',
    target: '',
    iconUrl: null,
    missing: false,
  }));
  const count = {};
  apps.forEach(a => { count[a.group] = (count[a.group] || 0) + 1; });
  const labels = { game: '游戏', tool: '工具', dev: '开发', social: '社交', office: '办公', media: '影音', create: '创作', live: '直播', other: '其他' };
  return {
    apps,
    meta: { root: 'C:\\示例\\快捷方式', builtAt: '2026-01-01 00:00:00' },
    groups: Object.keys(count).map(k => ({ key: k, label: labels[k] || k, count: count[k] })),
  };
}

const SIDE_ORDER_KEY = 'startmenu.sideorder.v1';
const SHOWNAME_KEY = 'startmenu.showname.v1';
const SIDE_KEY = 'startmenu.sidecollapsed.v1';

'use strict';


/* 星期字逐个的纵向微调（幼圆的字形重心不一致，固定下来别每次变） */
const WD_NUDGE = {
  0: -0.4,   // 日：方框字，重心略高
  1:  0.6,   // 一：单横，往下压一点
  2:  0.2,   // 二
  3:  0.0,   // 三
  4: -0.3,   // 四：方框字
  5:  0.6,   // 五
  6:  0.9    // 六：点横撇，重心偏上，往下带
};

/* ---------------- 星期矢量字形（圆头细线，纯黑） ---------------- */
const WEEK_PATHS = {
  1: '<path d="M7.6 12.4 H16.4"/>',
  2: '<path d="M7.6 9.6 H16.4"/><path d="M7.6 15.2 H16.4"/>',
  3: '<path d="M7.6 8.4 H16.4"/><path d="M7.6 12.2 H16.4"/><path d="M7.6 16 H16.4"/>',
  4: '<path d="M8 8 H16 M8 8 V17 M16 8 V17 M8 17 H16 M8 12.5 H16"/>',
  5: '<path d="M8.2 8.4 H15.6 M8.6 8.4 V12.2 M8.6 12.2 H15.4 M15.4 12.2 V16 M8.2 16 H15.8"/>',
  6: '<path d="M12 7 V8.6"/><path d="M7.8 11.4 H16.2"/><path d="M12.1 11.4 L8.2 17"/><path d="M12.1 11.4 L15.9 16.8"/>',
  0: '<path d="M9 8 H15 M9 8 V16 M15 8 V16 M9 16 H15 M9 12 H15"/>'
};

function weekSvg(dow) {
  const paths = WEEK_PATHS[dow] || WEEK_PATHS[6];
  return '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">' +
    '<g fill="none" stroke="#1c1c1c" stroke-width="2.35" ' +
    'stroke-linecap="round" stroke-linejoin="round">' + paths + '</g></svg>';
}

/* ================= 开始菜单 · 前端 ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ================= 多语言（中文 / English） ================= */
const LANG_KEY = 'startmenu.lang.v1';
const COOL_KEY = 'startmenu.cool.v1';
let _lang = 'zh';
try { _lang = localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'zh'; } catch (e) {}

/* 中文字符串 → 英文。静态文案与动态文案（toast 等）都查这张表；
   带变量的写成模板串，用 trf('…{x}…', {x: …})。 */
const EN = {
  '启动菜单': 'Launch Menu',
  '右键': 'Right-click',
  '音乐': 'Music',
  '音量': 'Volume',
  '灵敏度': 'Sensitivity',
  '波形': 'Waveform',
  '波形条数': 'Waveform bars',
  '波形RGB': 'Waveform RGB',
  '播放时显示音频波形': 'Show audio waveform while playing',
  '开启后波形为 RGB 流光；超级酷炫开启时自动跟随': 'Rainbow waveform when on; follows Cool mode automatically',
  '选择…': 'Choose…',
  '默认': 'Default',
  '维护': 'Maintenance',
  '修复图标': 'Repair icon',
  '任务栏或任务管理器图标变回默认时点一下：重建启动器本体、重写快捷方式标识、刷新图标缓存': 'Shows the default icon again? Click to rebuild the launcher exe, rewrite shortcut IDs and refresh the icon cache.',
  '图标已修复': 'Icon repaired',
  '修复未完成：': 'Repair incomplete: ',
  '修复失败：': 'Repair failed: ',
  '未知错误': 'Unknown error',
  '重置': 'Reset',
  '恢复默认设置': 'Restore default settings',
  '把全部设置恢复到默认值（背景、样式、语言、音乐等）': 'Resets all settings to defaults (background, styles, language, music, …)',
  '背景音乐开关（默认关闭）': 'Background music (off by default)',
  '音乐栏': 'Music bar',
  '音量实时生效、播放中可调；路径栏可手动输入，或点「选择…」浏览音乐文件': 'Volume applies live while playing; type a path or pick a music file with Choose…',
  '默认曲目（内置），或粘贴音乐文件路径后回车': 'Built-in track, or paste a music file path then press Enter',
  '找不到该路径，已回退内置曲目（粘贴新路径后回车）': 'Path not found — fell back to the built-in track (paste a new path and press Enter)',
  '没有内置曲目 —— 请选择或粘贴音乐文件路径': 'No built-in track — choose or paste a music file path',
  '播放 / 暂停': 'Play / Pause',
  '音乐文件读取失败，请检查路径': 'Unable to read the music file — check the path',
  '恢复默认设置？\n所有设置（背景、样式、语言、音乐等）都会回到默认值。': 'Restore default settings?\nAll settings (background, styles, language, music, …) will go back to defaults.',
  '正在载入启动菜单…': 'Loading launch menu…',
  '搜索程序…': 'Search programs…',
  '有新版本': 'New version',
  '设置': 'Settings',
  '最大化 / 还原': 'Maximize / Restore',
  '关闭': 'Close',
  '收起 / 展开侧栏': 'Collapse / expand sidebar',
  '全屏': 'Fullscreen',
  '换分类': 'Category',
  '搜索': 'Search',
  '全部': 'All',
  '没有匹配的程序': 'No matching programs',
  '选择一个程序': 'Select a program',
  '选择': 'Select',
  '确认': 'Confirm',
  '菜单': 'Menu',
  '打开': 'Open',
  '以管理员身份启动': 'Run as administrator',
  '在资源管理器里打开': 'Open in File Explorer',
  '目标缺失': 'Target missing',
  '背景图片': 'Background',
  '默认深色': 'Default dark',
  '选择图片…': 'Choose image…',
  '恢复默认': 'Restore default',
  '支持 png / jpg / webp，建议 2560×1440': 'Supports png / jpg / webp; 2560×1440 recommended',
  '透明度 100% = 图片原样；越低，背景色遮得越浓': '100% = original image; lower = denser background shade',
  '深色风格 · 电竞霓虹': 'Dark · Neon esports',
  '浅色风格 · 森林湖泊': 'Light · Forest lake',
  '二次元': 'Anime',
  '纯色渐变': 'Gradient',
  '自定义壁纸': 'Custom wallpaper',
  '透明度': 'Opacity',
  '模糊': 'Blur',
  '圆角': 'Radius',
  '卡片背景': 'Card background',
  '名称': 'Name',
  '关闭后只显示图标，图标按卡片比例放大居中': 'Show icons only; icons scale up centered',
  '透明度 100% = 卡片完全透出背景（边框也一起消失）；模糊 = 卡片自己的毛玻璃': '100% = fully transparent (border too); Blur = the card\'s own frosted glass',
  '尺寸': 'Size',
  '侧边栏': 'Sidebar',
  '透明度 100% = 完全透出背景；模糊 = 侧边栏自己的毛玻璃': '100% = fully transparent background; Blur = the sidebar\'s own frosted glass',
  '菜单框': 'Context menu',
  '透明度 100% = 完全透出；尺寸跟随卡片尺寸比例': '100% = fully transparent; scales with card size',
  '程序文件夹': 'Program folder',
  '尚未挂载 —— 点右侧按钮选择，或直接粘贴路径后回车': 'Not mounted — pick with the button, or paste a path and press Enter',
  '挂载快捷方式集合…': 'Mount shortcut folder…',
  '把快捷方式按分类放进这个文件夹的子文件夹里，子文件夹名就是分类名': 'Put shortcuts into subfolders here; the subfolder name becomes the category',
  '操作': 'Actions',
  '重新扫描快捷方式': 'Rescan shortcuts',
  '打开快捷方式目录': 'Open shortcut folder',
  '检查更新': 'Check for updates',
  '退出启动菜单': 'Exit launcher',
  '当前版本': 'Version',
  '· 更新只提示，不会自动下载': '· Updates are notification only',
  '排序': 'Sorting',
  '常用优先': 'Most used first',
  '开启后：用得多的排前面，其余按名称 A-Z 排序': 'Most-used first; the rest sorted A-Z',
  'RGB 流动速度': 'RGB flow speed',
  '影响顶栏、状态栏、侧栏、卡片、logo 上所有流动效果': 'Affects all flowing RGB effects on the top bar, status bar, sidebar, cards and logo',
  '界面字号': 'UI size',
  '小': 'Small',
  '标准': 'Standard',
  '大': 'Large',
  '特大': 'Extra large',
  '关于': 'About',
  '版本': 'Version',
  '项目主页': 'Project page',
  '语言': 'Language',
  '彩蛋': 'Easter egg',
  '彩蛋！': 'Easter egg!',
  '超级酷炫！': 'SUPER COOL!',
  '开启后全局文字 RGB 流光加粗': 'All text becomes flowing RGB and bold',

  /* 分类 */
  '游戏': 'Games', '工具': 'Tools', '开发': 'Development', '社交': 'Social',
  '办公': 'Office', '影音': 'Media', '创作': 'Creation', '直播': 'Live', '其他': 'Other',

  /* 动态文案 */
  '很慢': 'Slowest', '慢': 'Slow', '快': 'Fast', '很快': 'Fastest',
  '连不上本地服务 —— 请用「开始菜单」快捷方式打开，而不是直接双击网页': 'Cannot reach the local service — open it with the Launch Menu shortcut, not the web page directly',
  '服务返回异常': 'The service returned an error',
  'ClickOnce 部署应用（目标由清单决定）': 'ClickOnce app (target from manifest)',
  '未解析到启动目标': 'No launch target resolved',
  '目标进程': 'the target process',
  '启动失败': 'Launch failed',
  '打不开': 'Cannot open',
  '已在资源管理器中定位': 'Located in File Explorer',
  '请求失败': 'Request failed',
  '扫描中': 'Scanning',
  '刷新': 'Refresh',
  '再按一次 Esc 退出开始菜单': 'Press Esc again to exit',
  '全屏切换失败': 'Fullscreen toggle failed',
  '当前环境不支持全屏切换': 'Fullscreen is not supported here',
  '图片太大（上限 24MB）': 'Image too large (24MB max)',
  '正在导入背景…': 'Importing background…',
  '背景已导入': 'Background imported',
  '导入失败': 'Import failed',
  '背景已切换': 'Background changed',
  '已恢复默认背景': 'Default background restored',
  '按名称 A-Z 排序': 'Sort A-Z',
  '展开侧栏': 'Expand sidebar',
  '收起侧栏': 'Collapse sidebar',
  '正在按这个文件夹扫描…': 'Scanning this folder…',
  '已挂载，正在扫描快捷方式…': 'Mounted, scanning shortcuts…',
  '等待选择…': 'Waiting…',
  '没选到文件夹。也可以直接把路径粘贴到左边的输入框，按回车挂载': 'No folder chosen. You can also paste a path into the field on the left and press Enter.',
  '(未设置)': '(not set)',
  '检查中…': 'Checking…',
  '正在连接 GitHub 检查更新…': 'Connecting to GitHub to check for updates…',
  '检查更新失败：无法连接 GitHub（可能是网络问题）': 'Update check failed: cannot reach GitHub (network issue?)',
  '未知错误': 'Unknown error',
  '正在扫描': 'Scanning',
  '扫描超时，请点「重新扫描快捷方式」再试': 'Scan timed out; click "Rescan shortcuts" and retry',
  '正在校验…': 'Verifying…',
  '离线，未与远程基准比对': 'Offline — not compared with the remote baseline',
  '读取校验码失败': 'Failed to read the fingerprint',
  '有新版本 · 去仓库看看': 'New version · View repository',
  '检查更新失败：网络不可用或 GitHub 无响应': 'Update check failed: no network or GitHub not responding',
  '扫描请求失败': 'Scan request failed',

  /* 带变量（trf） */
  '{n} 个条目': '{n} items',
  '已发起启动，但没检测到 {x}': 'Launch requested, but {x} was not detected',
  '请求失败：{x}': 'Request failed: {x}',
  '已重新扫描 · {n} 个条目': 'Rescanned · {n} items',
  '扫描失败：\n{x}': 'Scan failed:\n{x}',
  '导入失败：{x}': 'Import failed: {x}',
  '排序 · {x}': 'Sorting · {x}',
  'RGB 流动 · {x}': 'RGB flow · {x}',
  '挂载失败：{x}': 'Mount failed: {x}',
  '已挂载 · {n} 个条目 · 重启后自动扫描此路径': 'Mounted · {n} items · auto-scans this path on restart',
  '失败：{x}': 'Failed: {x}',
  '打开选择框失败：{x}': 'Cannot open folder picker: {x}',
  '快捷方式文件夹不存在：\n{x}\n请重新挂载': 'Shortcut folder does not exist:\n{x}\nPlease mount again',
  '有新版本 v{x} · 去仓库看看': 'New version v{x} · View repository',
  '发现新版本 v{x}，顶栏已显示提示': 'New version v{x} found; notice shown in the top bar',
  '已是最新版本 v{x}': 'Up to date (v{x})',
  '检查更新失败：{x}': 'Update check failed: {x}',
  '扫描失败：{x}': 'Scan failed: {x}',
  '已扫到 {n} 个快捷方式': 'Found {n} shortcuts',
  '与远程基准一致 · v{x}': 'Matches remote baseline · v{x}',
  '与远程基准不一致（远程 {x}）': 'Differs from remote baseline ({x})',
};

function tr(s) {
  if (_lang !== 'en') return s;
  const k = String(s);
  return Object.prototype.hasOwnProperty.call(EN, k) ? EN[k] : s;
}
function trf(s, vars) {
  let out = tr(s);
  if (vars) for (const k in vars) out = out.split('{' + k + '}').join(String(vars[k]));
  return out;
}

const _zhTextMap = new WeakMap();
const _zhAttrMap = new WeakMap();
const ZH_ATTRS = ['title', 'placeholder', 'aria-label'];

function _trKeepSpace(raw) {
  const core = raw.trim();
  if (!core || _lang !== 'en') return raw;
  const en = EN[core];
  return en ? raw.replace(core, en) : raw;
}
function _localizeTextNode(n) {
  const raw = n.nodeValue;
  if (!raw || !raw.trim()) return;
  if (!_zhTextMap.has(n)) _zhTextMap.set(n, raw);
  const zh = _zhTextMap.get(n);
  const core = zh.trim();
  const en = _lang === 'en' ? EN[core] : null;
  n.nodeValue = en ? zh.replace(core, en) : zh;
}
function localizeDom(root) {
  if (!root) root = document.body;
  if (root.nodeType === 3) { _localizeTextNode(root); return; }
  if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (w.nextNode()) nodes.push(w.currentNode);
  for (const n of nodes) {
    const p = n.parentElement;
    if (p && (p.tagName === 'SCRIPT' || p.tagName === 'STYLE')) continue;
    _localizeTextNode(n);
  }
  const els = [root, ...root.querySelectorAll('*')];
  for (const el of els) {
    if (!_zhAttrMap.has(el)) _zhAttrMap.set(el, {});
    const store = _zhAttrMap.get(el);
    for (const a of ZH_ATTRS) {
      const v = el.getAttribute(a);
      if (v == null || !v) continue;
      if (!(a in store)) store[a] = v;
      const zh = store[a];
      el.setAttribute(a, _lang === 'en' ? _trKeepSpace(zh) : zh);
    }
  }
}

let _decorateObs = null;
function startLangObserver() {
  if (_decorateObs || typeof MutationObserver === 'undefined') return;
  _decorateObs = new MutationObserver(list => {
    const needLang = _lang === 'en';
    const needCool = document.body.classList.contains('cool');
    if (!needLang && !needCool) return;
    for (const m of list) {
      for (const n of m.addedNodes) {
        if (n.nodeType === 1) {
          if (needLang) localizeDom(n);
          if (needCool) markCool(n);
        } else if (n.nodeType === 3) {
          if (needLang) _localizeTextNode(n);
        }
      }
    }
  });
  _decorateObs.observe(document.body, { childList: true, subtree: true });
}

function applyLang() {
  try { _lang = localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'zh'; } catch (e) {}
  document.documentElement.lang = _lang === 'en' ? 'en' : 'zh-CN';
  document.title = _lang === 'en' ? 'Launch Menu' : '启动菜单';
  document.querySelectorAll('#seg-lang button').forEach(b => {
    b.classList.toggle('on', b.dataset.lang === _lang);
  });
  localizeDom(document.body);
  if (DATA) {
    const seg = $('#seg-speed');
    if (seg) { seg.dataset.built = ''; syncSheet(); }
    const prev = curIdx;
    renderSide();
    selectGroup(curGroup, true);
    if (prev >= 0 && APPS.length) focusCard(Math.min(prev, APPS.length - 1), true);
  }
  tick();
  if (document.body.classList.contains('cool')) markCool(document.body);
  if (typeof paintMusic === 'function') paintMusic();
}

function bindLang() {
  const seg = $('#seg-lang');
  if (!seg) return;
  seg.addEventListener('click', e => {
    const b = e.target.closest('button[data-lang]');
    if (!b) return;
    const v = b.dataset.lang === 'en' ? 'en' : 'zh';
    if (v === _lang) return;
    _lang = v;
    saveNow(LANG_KEY, v);
    applyLang();
  });
}

/* ================= 彩蛋：超级酷炫！ ================= */
function coolOn() {
  try { return localStorage.getItem(COOL_KEY) === '1'; } catch (e) { return false; }
}
function markCool(root) {
  if (!document.body.classList.contains('cool')) return;
  const scope = root || document.body;
  const els = [];
  if (scope.nodeType === 1) els.push(scope);
  if (scope.querySelectorAll) els.push(...scope.querySelectorAll('*'));
  for (const el of els) {
    if (!el || el.nodeType !== 1) continue;
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE' || tag === 'svg' || tag === 'path') continue;
    let has = false;
    for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) { has = true; break; }
    if (has) el.classList.add('cool-txt');
  }
}
function applyCool() {
  const on = coolOn();
  document.body.classList.toggle('cool', on);
  const cb = document.getElementById('opt-cool');
  if (cb) cb.checked = on;
  if (on) {
    markCool(document.body);
  } else {
    document.querySelectorAll('.cool-txt').forEach(e => e.classList.remove('cool-txt'));
  }
  _waveDemoDraw();
}
function bindCool() {
  const cb = $('#opt-cool');
  if (!cb) return;
  cb.checked = coolOn();
  cb.onchange = e => {
    saveNow(COOL_KEY, e.target.checked ? '1' : '0');
    applyCool();
  };
}




/* ================= 音乐（设置项 + 顶栏迷你播放器） ================= */
const MUSIC_KEY = {
  on: 'startmenu.music.on.v1',
  vol: 'startmenu.music.vol.v1',
  path: 'startmenu.music.path.v1',
  playing: 'startmenu.music.playing.v1',   /* 关程序时是否在播 —— 用来决定下次开机是否续播 */
};
let _musicAudio = null;
let _musicMeta = null;
let _musicSeq = 0;
let _musicUnlockArmed = false;
let _npNameLast = undefined;

function musicOn() { try { return localStorage.getItem(MUSIC_KEY.on) === '1'; } catch (e) { return false; } }
function musicVol() {
  let v = parseFloat(localStorage.getItem(MUSIC_KEY.vol) || '60');
  if (!Number.isFinite(v)) v = 60;
  return Math.max(0, Math.min(100, Math.round(v)));
}
function musicPath() { try { return localStorage.getItem(MUSIC_KEY.path) || ''; } catch (e) { return ''; } }
function musicPlayingPref() { try { return localStorage.getItem(MUSIC_KEY.playing) === '1'; } catch (e) { return false; } }

const WAVE_KEY = {
  on: 'startmenu.music.wave.v1',
  rgb: 'startmenu.music.wave.rgb.v1',
  bars: 'startmenu.music.wave.bars.v1',
  sens: 'startmenu.music.wave.sens.v1',
};
function waveOn() { try { const v = localStorage.getItem(WAVE_KEY.on); return v === null ? true : v === '1'; } catch (e) { return true; } }
function waveRgbPref() { try { return localStorage.getItem(WAVE_KEY.rgb) === '1'; } catch (e) { return false; } }
function waveBars() {
  let n = parseInt(localStorage.getItem(WAVE_KEY.bars) || '24', 10);
  if (!Number.isFinite(n)) n = 24;
  return Math.max(8, Math.min(64, n));
}
function waveSens() {
  let v = parseInt(localStorage.getItem(WAVE_KEY.sens) || '100', 10);
  if (!Number.isFinite(v)) v = 100;
  return Math.max(20, Math.min(300, v));
}

let _waveCtx = null, _waveAnalyser = null, _waveBuf = null, _waveRaf = 0;
let _waveBase = null;   /* 每条的历史基线（慢跟随），灵敏度只放大它上下的偏离量 */

function _waveInit() {
  if (_waveCtx) return true;
  try {
    const a = _musicEl();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !a) return false;
    _waveCtx = new AC();
    const src = _waveCtx.createMediaElementSource(a);
    _waveAnalyser = _waveCtx.createAnalyser();
    _waveAnalyser.fftSize = 128;
    _waveAnalyser.smoothingTimeConstant = 0.82;
    src.connect(_waveAnalyser);
    _waveAnalyser.connect(_waveCtx.destination);
    _waveBuf = new Uint8Array(_waveAnalyser.frequencyBinCount);
    return true;
  } catch (e) {
    _waveCtx = null; _waveAnalyser = null; _waveBuf = null;
    return false;
  }
}

/* 波形：底层一层 RGB 流光（或白），白条是上方遮罩 —— 用 destination-in 合成。
   颜色是一整条连续渐变从左往右流，不是每根条单独上色。 */
function _waveDraw(ts) {
  _waveRaf = 0;
  const cv = document.getElementById('np-wave');
  if (!cv) return;
  const playing = !!(musicOn() && _musicAudio && !_musicAudio.paused && _musicMeta && _musicMeta.ok);
  const show = waveOn() && playing;
  if (!show) { cv.hidden = true; return; }
  cv.hidden = false;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = 110, H = 30;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  const g = cv.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);

  const n = waveBars();
  const vals = new Array(n);
  let sum = 0;
  const sens = waveSens() / 100;
  const pk = (n - 1) * 0.375;                 /* 峰值落在 3/8 处：轻微左偏 */
  const span = Math.max(1, n - 1);
  if (!_waveBase || _waveBase.length !== n) _waveBase = new Array(n).fill(-1);
  if (_waveAnalyser && _waveBuf) {
    _waveAnalyser.getByteFrequencyData(_waveBuf);
    const L = _waveBuf.length;
    const half = Math.ceil(n / 2);
    const base = new Array(half);
    for (let i = 0; i < half; i++) {
      const idx = Math.min(L - 1, Math.floor((i / half) * L * 0.72));
      base[i] = _waveBuf[idx] / 255;
    }
    for (let i = 0; i < n; i++) {
      const d = Math.abs(i - pk);
      const k = Math.min(half - 1, Math.round(d / span * (half - 1)));
      const t = (i - pk) / span;
      const env = 0.12 + 0.88 * Math.exp(-4.5 * t * t);
      const raw = base[k] * env;
      const b0 = _waveBase[i] < 0 ? raw : _waveBase[i];
      const b = b0 + (raw - b0) * 0.07;         /* 慢跟随基线 */
      _waveBase[i] = b;
      /* 灵敏度只放大"离基线有多远"的那一段，基线本身不被抬高 */
      const v = Math.max(0.03, Math.min(1, b + (raw - b) * sens));
      vals[i] = v; sum += v;
    }
  }
  if (sum <= 0.0001) {
    for (let i = 0; i < n; i++) {
      const d = Math.abs(i - pk);
      const t = (i - pk) / span;
      const env = 0.12 + 0.88 * Math.exp(-4.5 * t * t);
      const osc = 0.3 * Math.sin(ts * 0.004 + d * 0.8) + 0.2 * Math.sin(ts * 0.007 + d * 1.9) + 0.12 * Math.sin(ts * 0.013 + d * 0.35);
      const v = (0.34 + osc * sens) * env;
      vals[i] = Math.max(0.05, Math.min(1, v));
    }
  }

  const rgb = waveRgbPref() || document.body.classList.contains('cool');
  if (rgb) {
    const cols = ['#ff2d55', '#ff8a00', '#ffe600', '#37ff6b', '#00e5ff', '#4d7cff', '#b14dff', '#ff2d9e'];
    const N = cols.length;
    const s = (ts * 0.05) % W;
    const x0 = s - W;
    const lg = g.createLinearGradient(x0, 0, x0 + 2 * W, 0);
    for (let i = 0; i <= 2 * N; i++) lg.addColorStop(i / (2 * N), cols[i % N]);
    g.fillStyle = lg;
  } else {
    g.fillStyle = '#ffffff';
  }
  /* 一条完整渐变只建一次，每根条用它在画布上所在位置的颜色填充 ——
     视觉上就是「一条 RGB 流光的图层在上方被白条遮罩」，不是每根条单独配色。
     不用 destination-in：实测这个无头环境里它会把结果整片抹成透明。 */
  const gap = n > 32 ? 1 : 1.6;
  const bw = Math.max(0.6, (W - gap * (n - 1)) / n);
  for (let i = 0; i < n; i++) {
    const v = Math.pow(vals[i], 0.8);
    const h = Math.max(1.5, Math.round(v * (H - 1)));
    const x = i * (bw + gap);
    g.fillRect(x, H - h, bw, h);
  }

  _waveRaf = requestAnimationFrame(_waveDraw);
}

/* 设置栏里的波形演示：没有真实音频，就用一组 5 秒一轮、首尾相接的合成参数让它持续跳动。
   只在设置栏打开时跑（openSheet 启动、closeSheet 停），形状/条数/灵敏度/RGB 规则与顶栏一致。 */
let _waveDemoRaf = 0;
let _waveDemoT0 = 0;
const _DEMO_COLS = ['#ff2d55', '#ff8a00', '#ffe600', '#37ff6b', '#00e5ff', '#4d7cff', '#b14dff', '#ff2d9e'];

function _waveDemoRender(ts) {
  const cv = $('#wave-demo-cv');
  if (!cv) return;
  const box = cv.parentElement;
  if (box) box.classList.toggle('is-off', !waveOn());
  const W = Math.max(120, Math.round(cv.clientWidth || 300));
  const H = 64;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }
  const g = cv.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const n = waveBars();
  const rgb = waveRgbPref() || document.body.classList.contains('cool');
  const sens = waveSens() / 100;
  const LOOP = 5000;
  const t = ((ts - _waveDemoT0) % LOOP + LOOP) % LOOP / 1000;   /* 0..5s */
  const ang = (t / 5) * Math.PI * 2;
  if (rgb) {
    const N = _DEMO_COLS.length;
    const sh = (ts * 0.05) % W;
    const x0 = sh - W;
    const lg = g.createLinearGradient(x0, 0, x0 + 2 * W, 0);
    for (let i = 0; i <= 2 * N; i++) lg.addColorStop(i / (2 * N), _DEMO_COLS[i % N]);
    g.fillStyle = lg;
  } else {
    g.fillStyle = '#ffffff';
  }
  const pk = (n - 1) * 0.375;
  const span = Math.max(1, n - 1);
  const gap = n > 32 ? 1 : 1.6;
  const bw = Math.max(0.8, (W - gap * (n - 1)) / n);
  const H2 = H - 1;
  for (let i = 0; i < n; i++) {
    const tt = (i - pk) / span;
    const env = 0.12 + 0.88 * Math.exp(-4.5 * tt * tt);
    const ph = i * 0.5;
    /* 每项都是整数倍基频 → 5 秒整是一个周期，循环处不跳；两路相邻条相位错开，形成横向流动 */
    const sig = 0.65 * (0.5 + 0.5 * Math.sin(ang * 2 + ph)) + 0.35 * (0.5 + 0.5 * Math.sin(ang * 3 + ph * 1.7));
    /* 包络定形（峰值在 3/8），sig 以 0.5 为均值摆动；灵敏度只放大偏离均值的部分 */
    const v = Math.max(0.05, Math.min(1, 0.9 * (0.5 + (sig - 0.5) * sens) * env));
    const h = Math.max(1.5, Math.round(v * H2));
    g.fillRect(i * (bw + gap), H - h, bw, h);
  }
}

function _waveDemoStart() {
  if (_waveDemoRaf) return;
  _waveDemoT0 = performance.now();
  _waveDemoRender(_waveDemoT0);
  const loop = (ts) => {
    const sm = $('#sheet-mask');
    if (!sm || sm.hidden) { _waveDemoRaf = 0; return; }
    _waveDemoRender(ts);
    _waveDemoRaf = requestAnimationFrame(loop);
  };
  _waveDemoRaf = requestAnimationFrame(loop);
}

function _waveDemoStop() {
  if (_waveDemoRaf) { cancelAnimationFrame(_waveDemoRaf); _waveDemoRaf = 0; }
}

function _waveDemoDraw() {
  const sm = $('#sheet-mask');
  if (sm && sm.hidden) return;
  _waveDemoRender(performance.now());
}

function _waveStart() {
  if (!waveOn()) { _waveStop(); return false; }
  _waveInit();
  if (_waveCtx) { try { if (_waveCtx.state === 'suspended') _waveCtx.resume().catch(() => {}); } catch (e) {} }
  if (!_waveRaf) _waveRaf = requestAnimationFrame(_waveDraw);
  return true;
}

function _waveStop() {
  if (_waveRaf) { cancelAnimationFrame(_waveRaf); _waveRaf = 0; }
  _waveBase = null;
  const cv = document.getElementById('np-wave');
  if (cv) cv.hidden = true;
}

function _musicEl() {
  if (!_musicAudio) {
    _musicAudio = new Audio();
    _musicAudio.loop = true;
    _musicAudio.preload = 'auto';
    _musicAudio.addEventListener('error', () => {
      if (musicOn()) toast(tr('音乐文件读取失败，请检查路径'), 'err', 3500);
    });
    _musicAudio.addEventListener('play', () => { const nb = $('#np-toggle'); if (nb) nb.classList.add('playing'); _waveStart(); });
    _musicAudio.addEventListener('pause', () => { const nb = $('#np-toggle'); if (nb) nb.classList.remove('playing'); _waveStop(); });
  }
  return _musicAudio;
}

async function fetchMusicMeta(p) {
  try {
    const r = await fetch('/api/music-meta?path=' + encodeURIComponent(p || ''), {
      headers: { 'X-Menu-Key': '1' },
    });
    return await r.json();
  } catch (e) {
    return { ok: false, builtin: false, fallback: false, path: '', name: '', url: '' };
  }
}

function setNpName(text) {
  const nm = $('#np-name');
  if (!nm) return;
  if (_npNameLast === text) return;
  _npNameLast = text;
  nm.classList.remove('marquee');
  nm.textContent = '';
  if (!text) return;
  const track = document.createElement('span');
  track.className = 'np-track';
  const a = document.createElement('span');
  a.className = 'np-txt';
  a.textContent = text;
  const b = document.createElement('span');
  b.className = 'np-txt';
  b.setAttribute('aria-hidden', 'true');
  b.textContent = text;
  track.appendChild(a);
  track.appendChild(b);
  nm.appendChild(track);
  if (document.body.classList.contains('cool')) markCool(nm);
  const w = a.offsetWidth;
  const box = nm.clientWidth;
  if (w > box) {
    nm.classList.add('marquee');
    nm.style.setProperty('--np-dur', Math.max(6, w / 36).toFixed(2) + 's');
  }
}

function paintMusic() {
  const on = musicOn();
  const meta = _musicMeta || { ok: false, name: '' };
  const btn = $('#music-toggle');
  if (btn) btn.checked = on;
  const vol = musicVol();
  const sl = $('#music-vol');
  const nv = $('#music-vol-v');
  if (sl) sl.value = String(vol);
  if (nv) nv.value = String(vol);
  const pin = $('#music-path');
  if (pin && document.activeElement !== pin) pin.value = musicPath();
  if (pin) {
    pin.placeholder = meta.ok && !meta.fallback
      ? tr('默认曲目（内置），或粘贴音乐文件路径后回车')
      : (meta.ok
          ? tr('找不到该路径，已回退内置曲目（粘贴新路径后回车）')
          : tr('没有内置曲目 —— 请选择或粘贴音乐文件路径'));
  }
  const np = $('#nowplaying');
  if (np) np.hidden = !(on && meta.ok);
  const nm = $('#np-name');
  if (nm) setNpName(meta.name || '');
  const nb = $('#np-toggle');
  if (nb) nb.classList.toggle('playing', !!(_musicAudio && !_musicAudio.paused));
  const wv = $('#opt-wave');
  if (wv) wv.checked = waveOn();
  const wr = $('#opt-wave-rgb');
  if (wr) wr.checked = waveRgbPref();
  const wb = $('#music-bars');
  if (wb) wb.value = String(waveBars());
  const wbv = $('#music-bars-v');
  if (wbv) wbv.value = String(waveBars());
  const wsn = $('#music-sens');
  if (wsn) wsn.value = String(waveSens());
  const wsnv = $('#music-sens-v');
  if (wsnv) wsnv.value = String(waveSens());
  if (!waveOn() || !musicOn() || !(_musicAudio && !_musicAudio.paused)) _waveStop();
  _waveDemoDraw();
}

function playMusic() {
  const a = _musicEl();
  if (!_musicMeta || !_musicMeta.ok) return;
  saveNow(MUSIC_KEY.playing, '1');
  if (!a.paused) return;
  const p = a.play();
  if (p && p.catch) p.catch(() => armMusicUnlock());
}

function armMusicUnlock() {
  if (_musicUnlockArmed) return;
  _musicUnlockArmed = true;
  const kick = () => {
    _musicUnlockArmed = false;
    window.removeEventListener('pointerdown', kick, true);
    window.removeEventListener('keydown', kick, true);
    if (musicOn() && _musicMeta && _musicMeta.ok && _musicAudio && _musicAudio.paused) {
      const p = _musicAudio.play();
      if (p && p.catch) p.catch(() => {});
    }
  };
  window.addEventListener('pointerdown', kick, true);
  window.addEventListener('keydown', kick, true);
}

async function applyMusic() {
  const seq = ++_musicSeq;
  const meta = await fetchMusicMeta(musicPath());
  if (seq !== _musicSeq) return;
  _musicMeta = meta;
  const a = _musicEl();
  if (meta.ok && meta.url) {
    if (a.dataset.src !== meta.url) { a.dataset.src = meta.url; a.src = meta.url; }
  } else {
    a.pause();
  }
  a.volume = musicVol() / 100;
  if (musicOn() && meta.ok && musicPlayingPref()) playMusic(); else a.pause();
  paintMusic();
}

function setMusicPath(p) {
  saveNow(MUSIC_KEY.path, p || '');
  const pin = $('#music-path');
  if (pin) pin.value = p || '';
  applyMusic();
}

function bindMusic() {
  const btn = $('#music-toggle');
  if (btn) btn.onchange = () => {
    saveNow(MUSIC_KEY.on, btn.checked ? '1' : '0');
    if (!btn.checked) saveNow(MUSIC_KEY.playing, '0');
    applyMusic();
  };
  bindRange('music-vol', 'music-vol-v', 0, 100, v => {
    persistSetting(MUSIC_KEY.vol, String(v));
    if (_musicAudio) _musicAudio.volume = v / 100;
  });
  const pin = $('#music-path');
  if (pin) {
    pin.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); setMusicPath(pin.value.trim()); pin.blur(); }
    });
  }
  const pk = $('#music-pick');
  if (pk) pk.onclick = async () => {
    const old = pk.textContent;
    pk.disabled = true; pk.textContent = tr('等待选择…');
    try {
      const r = await fetch('/api/pick-music', { headers: { 'X-Menu-Key': '1' } }).then(x => x.json());
      if (r.path) setMusicPath(r.path);
    } catch (e) {
      toast(trf('打开选择框失败：{x}', { x: e.message }), 'err', 6000);
    } finally { pk.disabled = false; pk.textContent = old; }
  };
  const df = $('#music-default');
  if (df) df.onclick = () => setMusicPath('');
  window.addEventListener('resize', () => {
    _npNameLast = undefined;
    setNpName(_musicMeta ? (_musicMeta.name || '') : '');
    _waveDemoDraw();
  });

  const wv = $('#opt-wave');
  if (wv) wv.onchange = () => {
    saveNow(WAVE_KEY.on, wv.checked ? '1' : '0');
    if (wv.checked) { if (_musicAudio && !_musicAudio.paused) _waveStart(); } else _waveStop();
    _waveDemoDraw();
  };
  bindRange('music-bars', 'music-bars-v', 8, 64, v => { persistSetting(WAVE_KEY.bars, String(v)); _waveDemoDraw(); });
  bindRange('music-sens', 'music-sens-v', 20, 300, v => { persistSetting(WAVE_KEY.sens, String(v)); _waveDemoDraw(); });
  const wr = $('#opt-wave-rgb');
  if (wr) wr.onchange = () => { saveNow(WAVE_KEY.rgb, wr.checked ? '1' : '0'); _waveDemoDraw(); };

  const npb = $('#np-toggle');
  if (npb) npb.onclick = () => {
    if (!musicOn()) return;
    const a = _musicEl();
    if (a.paused) playMusic(); else { a.pause(); saveNow(MUSIC_KEY.playing, '0'); }
  };
}

/* 修复图标：任务栏 / 任务管理器图标变回默认时的善后 */
async function fixIcon() {
  const btn = $('#fix-icon');
  if (btn) btn.disabled = true;
  try {
    const r = await api('/api/fix-icon', { method: 'POST', body: '{}' });
    if (r && r.ok) toast(tr('图标已修复'));
    else toast(tr('修复未完成：') + ((r && r.errors || []).join('；') || tr('未知错误')));
  } catch (e) {
    toast(tr('修复失败：') + (e && e.message ? e.message : String(e)));
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* 恢复默认设置：清掉本应用写入的全部设置（localStorage + ui.json）后重载 */
async function resetAllSettings() {
  if (!window.confirm(tr('恢复默认设置？\n所有设置（背景、样式、语言、音乐等）都会回到默认值。'))) return;
  const del = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf('startmenu.') === 0) del.push(k);
    }
  } catch (e) {}
  for (const k of del) { try { localStorage.removeItem(k); } catch (e) {} }
  const body = {};
  for (const k of del) body[k] = '';
  body.bg = '';
  try {
    await fetch('/api/set-ui', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Menu-Key': '1' },
      body: JSON.stringify(body),
    });
  } catch (e) {}
  location.reload();
}

const LS_KEY = 'startmenu.usage.v1';
const NOBOOT = new URLSearchParams(location.search).has('noboot');

let DATA = null;          // {meta, groups, apps}
let ASSET_VER = '';       // 用 builtAt 当图标版本号，重建后立刻换图
let APPS = [];            // 当前分类 + 搜索过滤后的列表
let curGroup = 'all';
let curIdx = -1;   // -1 = 没有键盘选中（开局就是这个状态）
let cols = 1;
let escArm = 0;
let toastTimer = null;

/* 用量表。
   注意：这里不能是 const IIFE —— boot() 里 restoreSettings() 把 ui.json 的
   值写进 localStorage 时它早就构造完了，永远hold着启动那一刻的（空）内容，
   于是「常用优先」重启后一律失效。改成 let + 可重载，restoreSettings 之后调一次。 */
let usage = {};
function reloadUsage() {
  try { usage = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch (e) { usage = {}; }
}
reloadUsage();

function saveUsage() {
  try { persistSetting(LS_KEY, JSON.stringify(usage)); } catch { }
}

function score(app) {
  const u = usage[app.id];
  return u ? (u.n * 1000 + Math.min(u.t, 9e12) / 1e9) : 0;
}

/* ---------------- toast ---------------- */
/* anchor = 触发它的卡片：给了就贴着那张卡片的顶部弹，视线不用往右下角跳 */
function toast(msg, kind = '', ms = 2600, anchor = null) {
  msg = tr(msg);
  const t = $('#toast');
  t.textContent = msg;
  if (anchor && anchor.getBoundingClientRect) {
    const r = anchor.getBoundingClientRect();
    t.className = 'toast show ' + kind + ' pin';
    t.style.left = Math.round(r.left + r.width / 2) + 'px';
    t.style.top = Math.round(r.top - 10) + 'px';
  } else {
    t.className = 'toast show ' + kind;
    t.style.left = '';
    t.style.top = '';
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.className = 'toast ' + kind + (anchor ? ' pin' : '');
  }, ms);
}

/* ---------------- 时钟 ---------------- */
const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const WD_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function tick() {
  const d = new Date();
  $('#clock-time').textContent =
    [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
  $('#clock-date').textContent =
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const wd = $('#clock-wd');
  if (wd) {
    const _en = _lang === 'en';
    wd.textContent = _en ? WD_EN[d.getDay()].slice(0, 1) : WD[d.getDay()].slice(1);
    wd.dataset.ch = wd.textContent;
    wd.title = _en ? WD_EN[d.getDay()] : WD[d.getDay()];
    wd.style.transform = `translateY(${WD_NUDGE[d.getDay()] || 0}px)`;
  }
}
tick();
setInterval(tick, 1000);

/* ---------------- RGB 流动速度（五档） ---------------- */
const SPEEDS = [
  { mul: 2.2,  label: '很慢' },
  { mul: 1.6,  label: '慢'   },
  { mul: 1.0,  label: '标准' },
  { mul: 0.65, label: '快'   },
  { mul: 0.42, label: '很快' },
];
const SPD_KEY = 'startmenu.rgbspeed.v1';
let spdIdx = 2;
try {
  const v = parseInt(localStorage.getItem(SPD_KEY), 10);
  if (Number.isFinite(v) && v >= 0 && v < SPEEDS.length) spdIdx = v;
} catch (e) {}
function applySpeed() {
  const s = SPEEDS[spdIdx];
  document.documentElement.style.setProperty('--rgb-mul', String(s.mul));
  const btn = $('#btn-speed');
  if (btn) btn.textContent = 'RGB ' + tr(s.label);
  // 左上角 logo 的 RGB 渐变用的是 SVG SMIL，只能改它自己的 dur
  const anim = document.querySelector('#gRGB animateTransform');
  if (anim) anim.setAttribute('dur', (5 * s.mul).toFixed(2) + 's');
}
function cycleSpeed() {
  spdIdx = (spdIdx + 1) % SPEEDS.length;
  try { persistSetting(SPD_KEY, String(spdIdx)); } catch (e) {}
  applySpeed();
  toast(trf('RGB 流动 · {x}', { x: tr(SPEEDS[spdIdx].label) }), 'ok', 1200);
}

/* ---------------- 拉数据 ---------------- */
async function api(path, opts = {}) {
  const r = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', 'X-Menu-Key': '1', ...(opts.headers || {}) },
  });
  return r.json();
}

async function boot() {
  tick();
  try {
    if (new URLSearchParams(location.search).get('blank') === '1') {
      DATA = makeDemoData();
    } else {
    DATA = await api('/api/apps');
    }
  } catch (e) {
    $('#boot').innerHTML =
      '<div class="boot-text">' + tr('连不上本地服务 —— 请用「开始菜单」快捷方式打开，而不是直接双击网页') + '</div>';
    return;
  }
  if (!DATA.ok) {
    $('#boot').innerHTML = '<div class="boot-text">' + tr('服务返回异常') + '</div>';
    return;
  }
  document.body.dataset.root = DATA.meta.root || '';

  ASSET_VER = String(DATA.meta.builtAt || '').replace(/\D/g, '');
  DATA.apps.forEach(a => { if (a.missing) a.group = a.group || 'other'; });
  applySpeed();
  applyFontScale();
  applyWallSettings();
  bindSheet();
  applyCardLook();
  bindCardLook();
  applyCtxLook();
  bindCtxLook();
  applySideLook();
  bindSideLook();
  bindCtxMenu();
  bindCustomScroll();
  bindSortOpt();
  bindChrome();
  applySideState();
  checkRootInvalid();
  setTimeout(() => checkUpdate(true), 1200);
  const _vt = document.getElementById('ver-top');
  if (_vt && DATA.meta && DATA.meta.version) _vt.textContent = 'v' + DATA.meta.version;
  const _vn = document.getElementById('ver-num');
  if (_vn && DATA.meta && DATA.meta.version) _vn.textContent = 'v' + DATA.meta.version;
  bindSideToggle();
  applyShowName();
  bindShowName();
  bindRootPick();
  loadRootPath();
  restoreUi();
// 重启时以 data\ui.json 为准：先把它读进来再渲染，避免先闪一帧默认值。
  // 本地文件读取只要几毫秒，不值得为这点时间去赌缓存一致性。
  const _restored = await restoreSettings();
  reloadUsage();      // ui.json 的用量表刚写进 localStorage，必须重新读一次
  applyLang();
  applyCool();
  bindCool();
  bindLang();
  bindMusic();
  applyMusic();
  startLangObserver();
  applyCardLook();
  applyCtxLook();
  applySideLook();
  applyWallSettings();
  applyShowName();
  applySideState();
  bindSortOpt();
  renderSide();
  selectGroup('all', true);
  document.body.classList.add('ready');
  if (NOBOOT) $('#boot').style.display = 'none';
  // 调试：?demo=launch 让第一张卡片停在「进入中」，用来截图核对动画
  if (new URLSearchParams(location.search).get('demo') === 'sheet') { setTimeout(() => openSheet(), 300); }
  if (new URLSearchParams(location.search).get('demo') === 'ctx') {
    setTimeout(() => {
      const n0 = $$('#grid .card')[0];
      const a0 = APPS[0];
      if (n0 && a0) openCtxMenu(a0, n0, null, 'key');
    }, 500);
  }
  if (new URLSearchParams(location.search).get('demo') === 'toast') {
    const n0 = $$('#grid .card')[0];
    if (n0) n0.classList.add('done');
  }
  if (new URLSearchParams(location.search).get('demo') === 'launch') {
    setTimeout(() => { const n = $$('#grid .card')[0]; if (n) n.classList.add('launching'); }, 400);
  }
  setTimeout(() => $('#q').blur(), 60);
}

/* ---------------- 左侧分类 ---------------- */
/* 侧栏顺序：用户拖过就按用户的；没拖过按「全部置顶 + 数量降序 + 同数量按拼音」 */
function sideOrderKey() {
  try { return JSON.parse(localStorage.getItem(SIDE_ORDER_KEY) || 'null'); }
  catch (e) { return null; }
}
function saveSideOrder(list) {
  persistSetting(SIDE_ORDER_KEY, JSON.stringify(list));
}

function arrangeGroups(list) {
  const saved = sideOrderKey();
  const all = list.find(g => g.key === 'all');
  const rest = list.filter(g => g.key !== 'all');

  // 默认排序：只按名字。数字优先，其余按拼音 A-Z（numeric 让「2xx」排在「10xx」前面）
  const byName = (x, y) => String(x.label).localeCompare(String(y.label), 'zh-Hans-CN', { numeric: true });
  const byDefault = rest.slice().sort(byName);

  let ordered = byDefault;
  if (Array.isArray(saved) && saved.length) {
    const rank = new Map(saved.map((k, i) => [k, i]));
    // 用户排过的按用户顺序；没排过的（新分类）接到末尾
    ordered = rest.slice().sort((x, y) => {
      const rx = rank.has(x.key) ? rank.get(x.key) : 9999;
      const ry = rank.has(y.key) ? rank.get(y.key) : 9999;
      if (rx !== ry) return rx - ry;
      return byName(x, y);
    });
  }

  const out = all ? [all, ...ordered] : ordered;
  // 清掉已经不存在的分类，别让旧路径的 key 一直留在记忆里
  const keys = out.map(g => g.key);
  if (Array.isArray(saved) && saved.some(k => !keys.includes(k))) {
    saveSideOrder(keys);
  }
  return out;
}

function renderSide() {
  const wrap = $('#sideItems');
  wrap.innerHTML = '';
  const all = { key: 'all', label: tr('全部'), count: DATA.apps.length };
  const list = arrangeGroups([all, ...DATA.groups.filter(g => g.count > 0)]);

  list.forEach((g, idx) => {
    const b = document.createElement('button');
    b.className = 'side-item' + (g.key === curGroup ? ' on' : '');
    b.dataset.key = g.key;
    b.dataset.idx = idx;
    b.innerHTML = `<span>${tr(g.label)}</span><span class="cnt">${g.count}</span>`;
    b.onclick = () => selectGroup(g.key);
    b.style.setProperty('--side-hue', sideHueOf(g.label, g.key));
  if (g.key === 'all') b.style.setProperty('--side-hue', '186');
    if (g.key !== 'all') attachSideDrag(b);
    wrap.appendChild(b);
  });
  attachSideDropZone();
}

/* ===== 侧栏拖拽排序（实时预览版） ===== */


/* ===== 侧栏拖拽：dragover 时实时移动 DOM，松手存顺序、取消回滚 ===== */
let _dragKey = null;
let _dragHome = null;
let _dragNext = null;
let _dropDone = false;


/* ===== 侧栏子项配色：名字 → 固定色相 =====
   salt 只在换路径时重掷一次，所以：
   · 同一分类名永远是同一个颜色（拖拽换位置也不变色）
   · 换一批快捷方式后重新洗牌一次，避免每次装机的配色都一样
*/
const SIDE_SALT_KEY = 'startmenu.sidesalt.v1';
function readSideSalt() {
  let v = null;
  try { v = localStorage.getItem(SIDE_SALT_KEY); } catch (_) {}
  if (!v) { v = String(Math.random()).slice(2, 8); persistSetting(SIDE_SALT_KEY, v); }
  return v;
}
let _sideSalt = null;

function sideHueOf(label, key) {
  if (!_sideSalt) _sideSalt = readSideSalt();
  const seed = String(label || '') + '|' + String(key || '') + '|' + _sideSalt;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  // 12 个色相档，避免相邻分类撞色太近
  const HUES = [186, 205, 224, 258, 276, 296, 322, 340, 8, 28, 46, 150];
  return HUES[h % HUES.length];
}

function resetSideSalt() {
  const v = String(Math.random()).slice(2, 8);
  _sideSalt = v;
  persistSetting(SIDE_SALT_KEY, v);
}

function sideItemEl(key) {
  return $$('#sideItems .side-item').find(b => b.dataset.key === key) || null;
}

function clearDropHints() {
  $$('#sideItems .side-item').forEach(b => b.classList.remove('drop-before', 'drop-after'));
}

function attachSideDrag(el) {
  if (el.dataset.key === 'all') { el.draggable = false; return; }
  el.draggable = true;

  el.addEventListener('dragstart', (e) => {
    _dragKey = el.dataset.key;
    _dragHome = el.parentNode;
    _dragNext = el.nextElementSibling;
    _dropDone = false;
    el.classList.add('dragging');
    try { e.dataTransfer.setData('text/plain', _dragKey); } catch (_) {}
    e.dataTransfer.effectAllowed = 'move';
  });

  el.addEventListener('dragend', () => {
    el.classList.remove('dragging');
    // 没走 drop 流程 = 被取消，回滚到原位
    if (!_dropDone && _dragKey) {
      const src = sideItemEl(_dragKey);
      if (src && _dragHome) {
        if (_dragNext && _dragNext.parentNode === _dragHome) _dragHome.insertBefore(src, _dragNext);
        else _dragHome.appendChild(src);
      }
    }
    clearDropHints();
    _dragKey = null;
    _dropDone = false;
  });
}

/* 容器上挂一次即可：dragover 实时挪动，drop 落账 */
function attachSideDropZone() {
  const box = $('#sideItems');
  if (!box || box.dataset.dz === '1') return;
  box.dataset.dz = '1';

  box.addEventListener('dragover', (e) => {
    if (!_dragKey) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const target = e.target.closest ? e.target.closest('.side-item') : null;
    if (!target) return;
    if (target.dataset.key === 'all') return;      // 不放行到「全部」上面
    if (target.dataset.key === _dragKey) return;

    const src = sideItemEl(_dragKey);
    if (!src) return;

    const r = target.getBoundingClientRect();
    const after = (e.clientY - r.top) > r.height / 2;

    // 实时让位：直接把源元素挪到目标前/后，别的项自己会被挤开
    if (after) {
      if (target.nextElementSibling !== src) box.insertBefore(src, target.nextSibling);
    } else {
      if (target.previousElementSibling !== src) box.insertBefore(src, target);
    }
    clearDropHints();
  });

  box.addEventListener('drop', (e) => {
    if (!_dragKey) return;
    e.preventDefault();
    _dropDone = true;
    const keys = $$('#sideItems .side-item').map(b => b.dataset.key);
    sideOrder = keys.filter(k => k !== 'all');
    saveSideOrder(sideOrder);
    const src = sideItemEl(_dragKey);
    if (src) src.classList.remove('dragging');
    clearDropHints();
    _dragKey = null;
  });
}
function groupLabel(key) {
  if (key === 'all') return tr('全部');
  const g = (DATA.groups || []).find(x => x.key === key);
  return g ? tr(g.label) : key;
}

function selectGroup(key, silent) {
  curGroup = key;
  document.body.dataset.group = key;
  $$('#sideItems .side-item').forEach(b => b.classList.toggle('on', b.dataset.key === key));
  $('#groupName').textContent = groupLabel(key);
  // 启动（silent）不自动选中第一张 —— 开局不该出现键盘悬停框，等用户按方向键再亮。
  curIdx = silent ? -1 : 0;
  renderGrid();
  if (!silent) focusCard(0, false);
  if (!silent) {
    // 切分类时把网格滚回顶部
    $('.grid').scrollTop = 0;
  }
}

/* ---------------- 网格 ---------------- */
function currentList() {
  const q = ($('#q').value || '').trim().toLowerCase();
  let list = DATA.apps;
  if (curGroup !== 'all') list = list.filter(a => a.group === curGroup);
  if (q) {
    // 只搜「屏幕上看到的那个名字」。之前还匹配 file / target / rel，
    // 于是搜 we 会把 WeChat、WeMeet、POWERPNT.EXE 全捞出来 —— 名字里根本没有 we。
    list = list.filter(a => (a.name || '').toLowerCase().includes(q));
  }
  return sortApps(list);
}

/* 取图标主色，给卡片打一层同色氛围光（网吧菜单那种层次感） */
const _colorCache = new Map();
function dominantColor(img) {
  const k = img.currentSrc || img.src;
  if (_colorCache.has(k)) return _colorCache.get(k);
  let out = null;
  try {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 20;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, 20, 20);
    const d = ctx.getImageData(0, 0, 20, 20).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 60) continue;
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (l < 22 || l > 242) continue;
      r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
    }
    if (n >= 12) out = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  } catch (e) { /* 跨域或解码失败就当没有 */ }
  _colorCache.set(k, out);
  return out;
}

function renderGrid() {
  const grid = $('#grid');
  const tpl = $('#cardTpl');
  APPS = currentList();
  grid.innerHTML = '';
  $('#empty').hidden = APPS.length > 0;
  $('#groupMeta').textContent = trf('{n} 个条目', { n: APPS.length });

  const frag = document.createDocumentFragment();
  APPS = sortApps(APPS);
  APPS.forEach((app, i) => {
    const node = tpl.content.firstElementChild.cloneNode(true);
    node.dataset.id = app.id;
    node.dataset.idx = i;
    node.title = app.path + (app.target ? '\n→ ' + app.target : '');
    const img = $('img', node);
    if (app.iconUrl) {
      img.src = app.iconUrl + (ASSET_VER ? ('?v=' + ASSET_VER) : '');
      img.onerror = () => { node.classList.add('noicon'); };
      img.onload = () => {
        // 只有 16/32px 的老图标，放大后会糊——给它加个发光底衬，看起来才不寒酸
        if (img.naturalWidth && img.naturalWidth < 48) node.classList.add('small-icon');
        if (app.wide) img.classList.add('wide');
        const c = dominantColor(img);
        if (c) node.style.setProperty('--cover', c.join(','));
      };
    } else {
      node.classList.add('noicon');
    }
    $('.fallback', node).textContent = (app.name || '?').trim().charAt(0).toUpperCase();
    $('.name', node).textContent = app.name;
    $('.tag', node).textContent = groupLabel(app.group);
    if (app.missing) { $('.warn', node).hidden = false; }

    node.onclick = () => onCardClick(app, node, i);
    node.oncontextmenu = (e) => {
      e.preventDefault();
      focusCard(i, false, 'mouse');
      openCtxMenu(app, node, { x: e.clientX, y: e.clientY }, 'mouse');
    };
    // 点过的卡标记 .clicked（压掉 hover 圈），鼠标离开再撤
    // 鼠标进出完全由这两个监听维护状态，不依赖 CSS :hover
    node.addEventListener('mouseenter', () => node.classList.add('hovering'));
    node.addEventListener('mouseleave', () => {
      node.classList.remove('hovering');
      node.classList.remove('armed');
    });
    frag.appendChild(node);
  });
  grid.appendChild(frag);
  applyShowName();
  measureCols();
  // curIdx 为 -1 时不要调 focusCard —— 它内部 Math.max(0,...) 会把 -1 夹成 0，
  // 于是「开局不选中」又被这一行点亮第一张。
  if (curIdx >= 0) focusCard(Math.min(curIdx, APPS.length - 1), true);
}

function measureCols() {
  const g = getComputedStyle($('#grid'));
  const parts = (g.gridTemplateColumns || '').trim().split(/\s+/).filter(Boolean);
  cols = Math.max(1, parts.length);
}

function focusCard(i, scroll, by) {
  const cards = $$('#grid .card');
  if (!cards.length) return;
  i = Math.max(0, Math.min(i, cards.length - 1));
  curIdx = i;
  cards.forEach((c, k) => {
    // 鼠标单击（by=mouse）完全不留选中框 —— 单击只是填状态栏，视觉上不该有残留
    const on = (k === i) && by !== 'mouse';
    c.classList.toggle('is-active', on);
    if (on) c.dataset.sel = by || 'key';
    else delete c.dataset.sel;
  });
  const card = cards[i];
  if (scroll) card.scrollIntoView({ block: 'nearest' });
  const app = APPS[i];
  if (app) {
    const tgt = (app.target && app.target !== app.path) ? app.target : '';
    const hint = app.kind === 'appref' ? tr('ClickOnce 部署应用（目标由清单决定）') : tr('未解析到启动目标');
    const right = tgt
      ? '<span class="sbar-arrow">→</span><b>' + escapeHtml(tgt) + '</b>'
      : '<span class="sbar-note">' + escapeHtml(hint) + '</span>';
    $('#selPath').innerHTML = '<b>' + escapeHtml(app.name) + '</b>' + right;
  }
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------------- 启动 ---------------- */
/* 单击 = 选中（给反馈），700ms 内再点同一张 = 启动，图标上转圈表示「进入中」 */
const CLICK_GAP = 700;
let lastHit = { id: null, t: 0 };

function onCardClick(app, node, idx) {
  focusCard(idx, false, 'mouse');   // 鼠标单击：选中但不该常亮
  // 点完立刻压掉这张卡的 hover 圈，鼠标离开后才恢复
  if (node) { node.classList.add('clicked'); if (node.blur) node.blur(); }
  const now = Date.now();
  if (lastHit.id === app.id && now - lastHit.t <= CLICK_GAP) {
    lastHit = { id: null, t: 0 };
    launch(app, node);
    return;
  }
  lastHit = { id: app.id, t: now };
  if (node) {
    node.classList.remove('armed');
    void node.offsetWidth;
    node.classList.add('armed');
    // 不再自动撤 .armed —— 它是「待确认」状态，鼠标离开才清（见 mouseleave）
  }
}

let _pendingRank = false;   // 常用优先的重排延后到动画播完

async function launch(app, node, opts) {
  const isAdmin = !!(opts && opts.admin);
  if (node) {
    if (node.classList.contains('launching')) return;
    node.classList.add('launching');
  }
  try {
    const r = await api(isAdmin ? '/api/launch-admin' : '/api/launch', { method: 'POST', body: JSON.stringify({ id: app.id }) });
    if (r.ok) {
      const u = usage[app.id] || { n: 0, t: 0 };
      u.n += 1; u.t = Date.now();
      usage[app.id] = u;
      saveUsage();

      // 常用优先开着的时候，「刚打开的这个」应该立刻排到最前面。
      // 不能清快照 —— 清了就要靠 computeByUsage 重算，而它的分数是 n*1000，
      // 刚点的这个 n=1，跟另一个只点过一次的项同分，顺序直接退回名称序。
      // 正确做法：把它在快照里挪到第一位，其余项相对顺序不动。
      if (favFirstOn()) {
        const snap = loadAppOrder();
        if (snap.length) {
          const i = snap.indexOf(app.id);
          if (i > 0) { snap.splice(i, 1); snap.unshift(app.id); saveAppOrder(snap); }
          else if (i < 0) { snap.unshift(app.id); saveAppOrder(snap); }
        } else {
          // 还没有快照（第一次开常用优先）：按用量算一次并落快照。
          // 注意用 DATA.apps 而不是 APPS —— APPS 是「当前分类」的列表，
          // 在子分类里只有十几条，拿去存快照会把 76 条的全量顺序删成 17 条。
          const full = (DATA && DATA.apps ? DATA.apps.slice() : APPS.slice());
          computeByUsage(full);
          saveAppOrder(full.map(a => a.id));
        }
        // 重排放到动画之后做 —— 立刻重排会重建整个 #grid，
        // 卡片瞬间重绘，看起来就是「遮罩退出 → 应用置顶 → 再打勾」。
        // 正确顺序：遮罩覆盖 → 转圈 → 打勾 → 遮罩退出 → 再重排。
        _pendingRank = true;
      }
      // 只有进程真的出现才打勾：轮询 /api/proc-status，最多等 12 秒
      if (node) {
        const exe = r.exe || '';
        const already = !!r.already;
        let tries = 0;
        const MAX_TRIES = 50;      // 50 × 300ms ≈ 15s
        let finished = false;

        // 上面 selectGroup(cur, true) 会重建 #grid，原来的 node 已经是孤儿了。
        // 每次用之前都按 data-id 重新找一次活的卡片。
        const liveNode = () =>
          document.querySelector('#grid .card[data-id="' + app.id + '"]') || node;

        // 动画要保证播完，不能因为进程起得快就被跳过：
        //   进程比 MIN_SPIN_MS 快  → 等转圈播完，再打勾
        //   进程比 MIN_SPIN_MS 慢  → 转圈一直转到进程出现，然后打勾
        //   打勾固定 HOLD_MS，到点才淡出
        const MIN_SPIN_MS = 900;
        const HOLD_MS = 1500;
        const t0 = Date.now();

        const finish = (ok) => {
          if (finished) return;
          finished = true;
          const el = liveNode();
          if (!ok) {
            el.classList.remove('launching');
            toast(trf('已发起启动，但没检测到 {x}', { x: (exe || tr('目标进程')) }), 'err', 3600, el);
            return;
          }
          const wait = Math.max(0, MIN_SPIN_MS - (Date.now() - t0));
          setTimeout(() => {
            const live = liveNode();
            live.classList.remove('launching');
            // 强制回流一次，确保 .done 的 transition 真的从头开始
            void live.offsetWidth;
            live.classList.add('done');
            clientLog('done 已加: ' + app.name + ' wait=' + wait + 'ms');
            setTimeout(() => {
              const alive = document.querySelector('#grid .card[data-id="' + app.id + '"]');
              if (alive) alive.classList.remove('done');
              // 打勾和遮罩一起淡出之后，才允许重排（常用优先把刚点的挪到首位）
              if (_pendingRank) {
                _pendingRank = false;
                selectGroup(curGroup, true);
              }
            }, HOLD_MS);
          }, wait);
        };

        const tick = async () => {
          if (finished) return;
          tries++;
          if (already) { finish(true); return; }   // 启动前它就在跑，直接算成功
          if (!exe) { finish(true); return; }      // 判断不了（比如网址），按成功处理
          try {
            const st = await api('/api/proc-status', {
              method: 'POST',
              body: JSON.stringify({ id: app.id }),
            });
            if (st && st.running) { finish(true); return; }
          } catch (e) {}
          if (tries >= MAX_TRIES) { finish(false); return; }
          setTimeout(tick, 300);
        };
        setTimeout(tick, 150);
      }
    } else {
      toast(r.error || tr('启动失败'), 'err', 6000, node);
      if (node) node.classList.remove('launching');
    }
  } catch (e) {
    toast(trf('请求失败：{x}', { x: e.message }), 'err', 5000, node);
    if (node) node.classList.remove('launching');
  }
}

async function openFolder(app) {
  try {
    const r = await api('/api/open-folder', { method: 'POST', body: JSON.stringify({ id: app.id }) });
    if (!r.ok) toast(r.error || tr('打不开'), 'err');
    else toast(tr('已在资源管理器中定位'), 'ok', 1500);
  } catch (e) {
    toast(tr('请求失败'), 'err');
  }
}

/* ---------------- 顶栏按钮 ---------------- */

async function refreshApps() {
  const b = $('#btn-refresh');
  if (b) { b.disabled = true; b.textContent = tr('扫描中'); }
  try {
    const r = await api('/api/refresh', { method: 'POST', body: '{}' });
    if (r.ok) {
      DATA = await api('/api/apps');
      renderSide();
      selectGroup(curGroup === 'all' ? 'all' : curGroup, true);
      toast(trf('已重新扫描 · {n} 个条目', { n: r.count }), 'ok', 2200);
    } else {
      toast(trf('扫描失败：\n{x}', { x: r.log || '' }), 'err', 7000);
    }
  } catch (e) {
    toast(tr('扫描请求失败'), 'err');
  } finally {
    if (b) { b.disabled = false; b.textContent = tr('刷新'); }
  }
}

async function openRootFolder() {
  try { await api('/api/open-root', { method: 'POST', body: '{}' }); } catch { }
}

$('#btn-quit').onclick = quit;

async function quit() {
  try { await api('/api/quit', { method: 'POST', body: '{}' }); } catch { }
  window.close();
  setTimeout(() => { document.body.style.opacity = 0; }, 200);
}

/* ---------------- 键盘 ---------------- */
document.addEventListener('keydown', (e) => {

  // 隐藏入口：搜索框内容为 114514 时按 F8，居中弹出完整性校验码
  if (e.key === 'F8') {
    if (($('#q').value || '').trim() === '114514') {
      e.preventDefault();
      $('#q').value = '';
      $('#q').blur();
      renderGrid();
      showFingerprint();
      return;
    }
  }

  // 键盘一动就进「键盘模式」：hover 的 halo 让位给选中框，避免两张卡同时亮
  if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End' ||
      e.key === 'Enter' || e.key === 'Tab') {
    document.body.classList.add('kbd-mode');
  }
  const inSearch = document.activeElement === $('#q');

  // 右键菜单打开时，键盘只在菜单内活动（不落到卡片导航上）
  if (ctxMenuEl() && !ctxMenuEl().hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closeCtxMenu(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); ctxSelect(_ctxIdx + 1); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); ctxSelect(_ctxIdx - 1); return; }
    if (e.key === 'Enter' && _ctxIdx >= 0) { e.preventDefault(); ctxActivate(_ctxIdx); return; }
    if (e.key === 'Tab') { e.preventDefault(); return; }
    return;
  }

  // 键盘呼出上下文菜单：菜单键 / Shift+F10
  if ((e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) && !inSearch && curIdx >= 0) {
    const cards = $$('#grid .card');
    const n0 = cards[curIdx];
    const a0 = APPS[curIdx];
    if (a0 && n0) {
      e.preventDefault();
      openCtxMenu(a0, n0, null, 'key');
      return;
    }
  }

  if (e.key === 'F11') { e.preventDefault(); toggleFull(); return; }

  if (e.key === '/' && !inSearch) { e.preventDefault(); $('#q').focus(); return; }

  // S 也是搜索（和 / 等价）。守卫 !inSearch 保证在输入框里打 s 不会被吃掉。
  if ((e.key === 's' || e.key === 'S') && !inSearch) {
    e.preventDefault();
    $('#q').focus();
    return;
  }

  if (e.key === 'Escape') {
    if (inSearch || $('#q').value) {
      $('#q').value = ''; $('#q').blur(); renderGrid(); return;
    }
    // 有键盘选中就先取消它 —— 第一次 Esc 只退出选中态，
    // 不直接进「再按一次退出」的计时，否则手一抖就退出程序了。
    // ESC 一律清掉所有环（is-active / armed / hovering / clicked）——
    // 不管环是怎么来的，这一下必须全灭。
    if ($('#grid .card.is-active, #grid .card.armed, #grid .card.hovering')) {
      $$('#grid .card').forEach(c => {
        c.classList.remove('is-active');
        c.classList.remove('armed');
        c.classList.remove('hovering');
        c.classList.remove('clicked');
        delete c.dataset.sel;
      });
      curIdx = -1;
      return;
    }
    const now = Date.now();
    if (now - escArm < 2200) { quit(); return; }
    escArm = now;
    toast(tr('再按一次 Esc 退出开始菜单'), '', 2000);
    return;
  }

  if (inSearch) {
    if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); $('#q').blur(); }
    return;
  }

  switch (e.key) {
    case 'ArrowRight':
      e.preventDefault();
      if (curIdx % cols === cols - 1) focusCard(curIdx + 1); // 换行
      else focusCard(Math.min(curIdx + 1, APPS.length - 1));
      break;
    case 'ArrowLeft':
      e.preventDefault();
      if (curIdx % cols === 0) focusCard(curIdx - 1);
      else focusCard(curIdx - 1);
      break;
    case 'ArrowDown':
      e.preventDefault(); focusCard(curIdx + cols); break;
    case 'ArrowUp':
      e.preventDefault(); focusCard(curIdx - cols); break;
    case 'Enter':
      e.preventDefault();
      // Enter 呼出右键菜单（不直接启动）—— 纯键盘也能走菜单：
      // 第一次 Enter 呼出并高亮「打开」，再按 Enter 才算确认。
      if (APPS[curIdx]) {
        const card0 = $$('#grid .card')[curIdx];
        if (card0) openCtxMenu(APPS[curIdx], card0, null, 'key');
      }
      break;
    case 'Tab':
      e.preventDefault();
      cycleGroup(e.shiftKey ? -1 : 1);
      break;
    case 'PageDown':
      e.preventDefault(); focusCard(curIdx + cols * 3); break;
    case 'PageUp':
      e.preventDefault(); focusCard(curIdx - cols * 3); break;
    case 'Home':
      e.preventDefault(); focusCard(0); break;
    case 'End':
      e.preventDefault(); focusCard(APPS.length - 1); break;
  }
});

function cycleGroup(dir) {
  // 必须从 DOM 读实际顺序 —— DATA.groups 是接口返回的原始顺序，
  // 用户在侧栏拖过、或者默认按名字排过之后，那个顺序早就不是显示顺序了。
  // 用错顺序的表现是「按 Tab 切到的分类和侧栏高亮的不是同一条」。
  const domKeys = $$('#sideItems .side-item')
    .map(b => b.dataset.key)
    .filter(Boolean);
  const keys = domKeys.length ? domKeys : ['all', ...DATA.groups.map(g => g.key)];
  let i = keys.indexOf(curGroup);
  if (i < 0) i = 0;
  i = (i + dir + keys.length) % keys.length;
  selectGroup(keys[i]);
}

async function toggleFull() {
  // WebView2 默认不允许页面调 requestFullscreen（host 的 IsFullScreenAllowed
  // 是关的），必须走 pywebview 暴露的原生方法，它直接改 Win32 窗口样式。
  try {
    if (window.pywebview && window.pywebview.api && window.pywebview.api.toggle_full) {
      await window.pywebview.api.toggle_full();
      return;
    }
  } catch (e) { /* 落到下面 */ }

  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (e) {
    toast(tr('全屏切换失败'), 'err', 2000);
  }
}

/* ---------------- 搜索 / 滚轮 ---------------- */
$('#q').addEventListener('input', () => { curIdx = 0; renderGrid(); });

// 校验码入口改成 F8（见下方 keydown），不再用回车——回车在搜索框焦点下会启动首个卡片

$('.side').addEventListener('wheel', (e) => {
  e.preventDefault();
  cycleGroup(e.deltaY > 0 ? 1 : -1);
}, { passive: false });

window.addEventListener('resize', () => {
  measureCols();
  if (curIdx >= 0) focusCard(curIdx, false);   // curIdx 为 -1（启动未选中）时不要点亮第一张
});

// ============================================================
// 全局兜底：鼠标每次移动都校验一遍 .armed
// ────────────────────────────────────────────────────────────
// mouseleave 依赖 DOM 事件链，卡片被重建 / 鼠标滑过合成层边缘时可能丢。
// 这里不看事件，直接量鼠标坐标和卡片矩形 —— 鼠标压根不在它上面就撤掉 armed。
// 这是「双环」问题的根治手段，不靠撤销事件是否可靠。
// ============================================================
document.addEventListener('mousemove', (e) => {
  const armed = document.querySelectorAll('#grid .card.armed');
  if (!armed.length) return;
  armed.forEach(c => {
    const r = c.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right &&
                   e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) c.classList.remove('armed');
  });
}, { passive: true });

// 鼠标「真的移动」才回到鼠标模式。原来任何一次 mousemove 都退出键盘模式，
// 而键盘按下后系统仍会派发零星的 mousemove（光标微抖、窗口重绘重算位置），
// 于是 kbd-mode 刚加上就被摘掉，hover 的那张又亮了 —— 表现就是两张卡同时有框。
let _lastMx = -1, _lastMy = -1;
window.addEventListener('mousemove', (e) => {
  if (_lastMx < 0) { _lastMx = e.clientX; _lastMy = e.clientY; return; }
  const moved = Math.abs(e.clientX - _lastMx) + Math.abs(e.clientY - _lastMy);
  if (moved < 10) return;            // 抖动不算
  _lastMx = e.clientX;
  _lastMy = e.clientY;
  if (document.body.classList.contains('kbd-mode')) {
    document.body.classList.remove('kbd-mode');
  }
}, { passive: true });

/* 背景光斑元素 */
(function addAurora() {
  const d = document.createElement('div');
  d.className = 'aurora';
  document.body.appendChild(d);
})();

boot();

/* ---------------- 设置面板（背景 / RGB 速度 / 字号） ---------------- */
const FS_KEY = 'startmenu.fs.v1';
const UI_KEY = { veil: 'startmenu.veil.v1', blur: 'startmenu.blur.v1' };

function openSheet() {
  $('#sheet-mask').hidden = false;
  syncSheet();
  // 菜单框常态演示：只有设置栏打开时才让它的两段动画跑起来，
  // 关掉就停 —— 不在后台常驻一个一直在转的 conic-gradient
  const demo = $('.ctx-demo');
  if (demo) demo.classList.add('live');
  _waveDemoStart();
}
function closeSheet() {
  const demo = $('.ctx-demo');
  if (demo) demo.classList.remove('live');
  _waveDemoStop();
  $('#sheet-mask').hidden = true;
}


/* 按图片真实比例设置 #wall 高度：宽度撑满，高度=宽度×比例，不裁不拉伸 */
function fitWallHeight(url) {
  const w = document.getElementById('wall');
  if (!w) return;
  if (!url) { w.style.height = ''; return; }
  const img = new Image();
  img.onload = () => {
    if (!img.naturalWidth || !img.naturalHeight) return;
    const ratio = img.naturalHeight / img.naturalWidth;
    const width = window.innerWidth;
    w.style.height = '';   // 高度交给 CSS（严格限制在内容区）
  };
  img.src = url;
}
window.addEventListener('resize', () => {
  const w = document.getElementById('wall');
  if (w && w.style.backgroundImage) {
    const m = /url\("?(.*?)"?\)/.exec(w.style.backgroundImage);
    if (m) fitWallHeight(m[1]);
  }
});

function setWall(url) {
  const w = $('#wall');
  const th = $('#bg-thumb');
  if (url) {
    w.style.backgroundImage = `url("${url}")`;
    th.style.backgroundImage = `url("${url}")`;
    if (typeof markPreset === 'function') markPreset(url);
    th.textContent = '';
  } else {
    w.style.backgroundImage = '';
    th.style.backgroundImage = '';
    th.textContent = tr('默认深色');
  }
  fitWallHeight(url);
}

function applyWallSettings() {
  const veil = parseFloat(localStorage.getItem(UI_KEY.veil) || '55');
  const blur = parseFloat(localStorage.getItem(UI_KEY.blur) || '0');
  const v = $('#bg-dim'), b = $('#bg-blur');
  if (v) v.value = String(veil);
  const dv = $('#bg-dim-v'); if (dv) dv.value = String(veil);
  if (b) b.value = String(blur);
  const bv = $('#bg-blur-v'); if (bv) bv.value = String(blur);
  document.documentElement.style.setProperty('--bg-veil', String((100 - veil) / 100));
  document.documentElement.style.setProperty('--bg-blur', blur + 'px');
}

function applyFontScale() {
  let fs = parseFloat(localStorage.getItem(FS_KEY) || '1');
  if (!Number.isFinite(fs)) fs = 1;
  document.documentElement.style.zoom = String(fs);
  document.querySelectorAll('#seg-fs button').forEach(b => {
    b.classList.toggle('on', Math.abs(parseFloat(b.dataset.fs) - fs) < 0.001);
  });
}

function syncSheet() {
  // 速度段控
  const seg = $('#seg-speed');
  if (seg && !seg.dataset.built) {
    seg.innerHTML = SPEEDS.map((s, i) =>
      `<button type="button" data-spd="${i}">${tr(s.label)}</button>`).join('');
    seg.dataset.built = '1';
  }
  document.querySelectorAll('#seg-speed button').forEach(b => {
    b.classList.toggle('on', parseInt(b.dataset.spd, 10) === spdIdx);
  });
  applyFontScale();
  applyWallSettings();
}

async function uploadBg(file) {
  if (!file) return;
  if (file.size > 24 * 1024 * 1024) { toast(tr('图片太大（上限 24MB）'), 'bad', 2600); return; }
  toast(tr('正在导入背景…'), 'ok', 1500);
  const b64 = await new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
  try {
    const r = await fetch('/api/upload-bg', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Menu-Key': '1' },
      body: JSON.stringify({ name: file.name, data: b64 }),
    });
    const d = await r.json();
    if (d.ok) { setWall(d.url); toast(tr('背景已导入'), 'ok', 1600); }
    else toast(d.error || tr('导入失败'), 'bad', 2600);
  } catch (e) {
    toast(trf('导入失败：{x}', { x: e.message }), 'bad', 2600);
  }
}

function bindSheet() {
  $('#btn-set').onclick = openSheet;
  $('#sheet-close').onclick = closeSheet;
  $('#sheet-mask').addEventListener('click', e => { if (e.target.id === 'sheet-mask') closeSheet(); });

  const presets = $('#presets');
  if (presets && !presets.dataset.bound) {
    presets.dataset.bound = '1';
    presets.addEventListener('click', async e => {
      const b = e.target.closest('button[data-bg]');
      if (!b) return;
      const url = b.dataset.bg;
      setWall(url);
      markPreset(url);
      try {
        await fetch('/api/set-ui', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Menu-Key': '1' },
          body: JSON.stringify({ bg: url }),
        });
      } catch (err) {}
      toast(tr('背景已切换'), 'ok', 1200);
    });
  }

  $('#bg-pick').onclick = () => $('#bg-file').click();
  $('#bg-file').onchange = e => { uploadBg(e.target.files && e.target.files[0]); e.target.value = ''; };
  $('#bg-clear').onclick = async () => {
    setWall('');
    try {
      await fetch('/api/set-ui', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Menu-Key': '1' },
        body: JSON.stringify({ bg: '' }),
      });
    } catch (e) {}
    toast(tr('已恢复默认背景'), 'ok', 1400);
  };

  bindRange('bg-dim', 'bg-dim-v', 0, 100, v => {
    persistSetting(UI_KEY.veil, String(v));
    document.documentElement.style.setProperty('--bg-veil', String((100 - v) / 100));
  });
  bindRange('bg-blur', 'bg-blur-v', 0, 24, v => {
    persistSetting(UI_KEY.blur, String(v));
    document.documentElement.style.setProperty('--bg-blur', v + 'px');
  });

  $('#seg-speed').addEventListener('click', e => {
    const b = e.target.closest('button[data-spd]');
    if (!b) return;
    spdIdx = parseInt(b.dataset.spd, 10);
    try { persistSetting(SPD_KEY, String(spdIdx)); } catch (err) {}
    applySpeed();
    syncSheet();
  });

  $('#seg-fs').addEventListener('click', e => {
    const b = e.target.closest('button[data-fs]');
    if (!b) return;
    persistSetting(FS_KEY, b.dataset.fs);
    applyFontScale();
  });

  const rs = $('#op-reset');
  if (rs) rs.onclick = resetAllSettings;

  const fx = $('#fix-icon');
  if (fx) fx.onclick = fixIcon;

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('#sheet-mask').hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeSheet();
    }
  }, true);
}

async function restoreUi() {
  try {
    const r = await fetch('/api/ui');
    const d = await r.json();
    if (d && d.bg) setWall(d.bg);
  } catch (e) {}
}



/* 设置同时写后端 ui.json，避免 Edge 被强杀时 localStorage 没落盘 */
function clientLog(msg) {
  try {
    fetch('/api/client-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Menu-Key': '1' },
      body: JSON.stringify({ msg: String(msg) }),
      keepalive: true,
    }).catch(() => {});
  } catch (e) {}
}

const _persistTimers = Object.create(null);
const _pendingUi = Object.create(null);

/* 关键配置专用：写 localStorage + 立刻发请求，绝不等合并窗口。
   开关类「点一下就结束」的操作都用它 —— 用户点完常常马上关窗口，
   合并窗口里那次请求还没发出去就被杀了，下次打开就回到默认值。 */
function saveNow(key, value) {
  try { window.localStorage.setItem(key, String(value)); } catch (e) {}
  delete _pendingUi[key];
  clearTimeout(_persistTimers[key]);
  return fetch('/api/set-ui', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Menu-Key': '1' },
    body: JSON.stringify({ [key]: value }),
    keepalive: true,
  }).catch(() => {});
}

/* ui.json 是唯一真相：所有设置直接写文件，浏览器内存只做临时缓存。
   重启时一定以文件为准，所以强杀进程、换机器都不会丢。 */
function _flushUi() {
  const body = JSON.stringify(_pendingUi);
  if (body === '{}') return;
  const keys = Object.keys(_pendingUi);
  try {
    fetch('/api/set-ui', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', 'X-Menu-Key': '1' },
      body,
    }).catch(() => {});
    for (const k of keys) delete _pendingUi[k];
  } catch (e) {}
}

function persistSetting(key, value) {
  // localStorage 只当「当前会话内的即时回读缓存」，不作权威来源
  try { window.localStorage.setItem(key, String(value)); } catch (e) {}
  _pendingUi[key] = String(value);
  // 第一次改动立刻落盘，同一批后续改动只合并 80ms（再短就没意义了）
  if (!_persistTimers[key]) {
    _persistTimers[key] = 1;
    _flushUi();
  }
  clearTimeout(_persistTimers[key + ':t']);
  _persistTimers[key + ':t'] = setTimeout(() => {
    _flushUi();
    delete _persistTimers[key];
  }, 80);
}

window.addEventListener('beforeunload', _flushUi);
window.addEventListener('pagehide', _flushUi);


/* 启动时用后端的值补齐 localStorage（localStorage 优先） */
async function restoreSettings() {
  // 无条件以 data/ui.json 为准 —— 不看 localStorage 里有没有旧值。
  // 这样改完设置强杀进程、重启几次都不会回退。
  let d = null;
  try {
    const r = await fetch('/api/ui', { headers: { 'X-Menu-Key': '1' } });
    d = await r.json();
  } catch (e) {
    return false;
  }
  if (!d || typeof d !== 'object') return false;

  let n = 0;
  for (const [k, v] of Object.entries(d)) {
    if (k === 'ok') continue;
    if (v === undefined || v === null || v === '') continue;
    try { window.localStorage.setItem(k, String(v)); } catch (e) {}
    n++;
  }
  // 文件里没有的键（比如刚从别的版本升上来）保留内存里的默认值，不动
  return n > 0;
}

/* 滑杆 + 数值输入 双向绑定（回车或失焦生效） */
function bindRange(sliderId, numId, min, max, apply) {
  const sl = $('#' + sliderId);
  const nb = $('#' + numId);
  const set = (raw) => {
    let v = parseFloat(raw);
    if (!Number.isFinite(v)) v = min;
    v = Math.max(min, Math.min(max, Math.round(v)));
    apply(v);
    if (sl) sl.value = String(v);
    if (nb) nb.value = String(v);
  };
  if (sl) {
    sl.oninput = e => set(e.target.value);
    // 松手立刻落盘：拖动过程中只做视觉更新，松手才算一次确定的配置
    sl.addEventListener('change', () => _flushUi(), { passive: true });
  }
  if (nb) {
    const commit = () => set(nb.value);
    nb.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); commit(); nb.blur(); }
    });
    nb.addEventListener('blur', commit);
  }
  return set;
}

/* ---------------- 卡片背景：透明度 / 毛玻璃 ---------------- */
const CARD_RADIUS_KEY = 'startmenu.cardradius.v1';
const CARD_SCALE_KEY = 'startmenu.cardscale.v1';
const CARD_KEY = { alpha: 'startmenu.cardalpha.v1', blur: 'startmenu.cardblur.v1' };

function applyCardLook() {
  const alpha = parseFloat(localStorage.getItem(CARD_KEY.alpha) || '6');   // 0=实心 100=全透
  const blur = parseFloat(localStorage.getItem(CARD_KEY.blur) || '0');
  document.documentElement.style.setProperty('--card-a', String((100 - alpha) / 100));
  document.documentElement.style.setProperty('--card-blur', blur + 'px');
  const cs = parseFloat(localStorage.getItem(CARD_SCALE_KEY) || '100');
  document.documentElement.style.setProperty('--card-scale', String(cs / 100));
  const csEl = $('#card-scale'), csNum = $('#card-scale-v');
  if (csEl) csEl.value = String(cs);
  if (csNum) csNum.value = String(cs);
  const rr = parseFloat(localStorage.getItem(CARD_RADIUS_KEY) || '14');
  document.documentElement.style.setProperty('--card-radius', rr + 'px');
  const rEl0 = $('#card-radius');
  if (rEl0) rEl0.value = String(rr);
  const numEl0 = $('#card-radius-v');
  if (numEl0) numEl0.value = String(rr);
  const a = $('#card-alpha'), b = $('#card-blur');
  if (a) a.value = String(alpha);
  const av = $('#card-alpha-v'); if (av) av.value = String(alpha);
  if (b) b.value = String(blur);
  const bv = $('#card-blur-v'); if (bv) bv.value = String(blur);
}

function bindCardLook() {
  bindRange('card-alpha', 'card-alpha-v', 0, 100, v => {
    persistSetting(CARD_KEY.alpha, String(v));
    document.documentElement.style.setProperty('--card-a', String((100 - v) / 100));
  });
  bindRange('card-scale', 'card-scale-v', 80, 150, v => {
    persistSetting(CARD_SCALE_KEY, String(v));
    document.documentElement.style.setProperty('--card-scale', String(v / 100));
  });
  bindRange('card-blur', 'card-blur-v', 0, 20, v => {
    persistSetting(CARD_KEY.blur, String(v));
    document.documentElement.style.setProperty('--card-blur', v + 'px');
  });
  const radEl = $('#card-radius');
  const radNum = $('#card-radius-v');
  const applyRadius = (v) => {
    v = Math.max(0, Math.min(80, Math.round(v || 0)));
    persistSetting(CARD_RADIUS_KEY, String(v));
    document.documentElement.style.setProperty('--card-radius', v + 'px');
    if (radEl) radEl.value = String(v);
    if (radNum) radNum.value = String(v);
  };
  if (radEl) radEl.oninput = e => applyRadius(parseFloat(e.target.value));
  if (radNum) {
    const commit = () => applyRadius(parseFloat(radNum.value));
    radNum.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); radNum.blur(); } });
    radNum.addEventListener('blur', commit);
  }
}
/* ---------------- 菜单框（右键上下文菜单）外观设置 ---------------- */
const CTX_KEY = {
  alpha: 'startmenu.ctxalpha.v1',
  blur: 'startmenu.ctxblur.v1',
  radius: 'startmenu.ctxradius.v1',
};

function applyCtxLook() {
  const alpha = parseFloat(localStorage.getItem(CTX_KEY.alpha) || '8');
  const blur = parseFloat(localStorage.getItem(CTX_KEY.blur) || '10');
  const radius = parseFloat(localStorage.getItem(CTX_KEY.radius) || '14');
  document.documentElement.style.setProperty('--ctx-a', String((100 - alpha) / 100));
  document.documentElement.style.setProperty('--ctx-blur', blur + 'px');
  document.documentElement.style.setProperty('--ctx-radius', radius + 'px');
  const ids = [['ctx-alpha', 'ctx-alpha-v', alpha], ['ctx-blur', 'ctx-blur-v', blur], ['ctx-radius', 'ctx-radius-v', radius]];
  ids.forEach(([sid, nid, v]) => {
    const s = $('#' + sid), n = $('#' + nid);
    if (s) s.value = String(v);
    if (n) n.value = String(v);
  });
}

function bindCtxLook() {
  bindRange('ctx-alpha', 'ctx-alpha-v', 0, 100, v => {
    persistSetting(CTX_KEY.alpha, String(v));
    document.documentElement.style.setProperty('--ctx-a', String((100 - v) / 100));
  });
  bindRange('ctx-blur', 'ctx-blur-v', 0, 20, v => {
    persistSetting(CTX_KEY.blur, String(v));
    document.documentElement.style.setProperty('--ctx-blur', v + 'px');
  });
  bindRange('ctx-radius', 'ctx-radius-v', 0, 80, v => {
    persistSetting(CTX_KEY.radius, String(v));
    document.documentElement.style.setProperty('--ctx-radius', v + 'px');
  });
}

/* ---------------- 侧边栏：透明度 / 毛玻璃 ---------------- */
const SIDE_LOOK_KEY = { alpha: 'startmenu.sidealpha.v1', blur: 'startmenu.sideblur.v1' };

function applySideLook() {
  const alpha = parseFloat(localStorage.getItem(SIDE_LOOK_KEY.alpha) || '0');   // 0=实心 100=全透
  const blur = parseFloat(localStorage.getItem(SIDE_LOOK_KEY.blur) || '0');
  document.documentElement.style.setProperty('--side-a', String((100 - alpha) / 100));
  document.documentElement.style.setProperty('--side-blur', blur + 'px');
  const ids = [['side-alpha', 'side-alpha-v', alpha], ['side-blur', 'side-blur-v', blur]];
  ids.forEach(([sid, nid, v]) => {
    const s = $('#' + sid), n = $('#' + nid);
    if (s) s.value = String(v);
    if (n) n.value = String(v);
  });
}

function bindSideLook() {
  bindRange('side-alpha', 'side-alpha-v', 0, 100, v => {
    persistSetting(SIDE_LOOK_KEY.alpha, String(v));
    document.documentElement.style.setProperty('--side-a', String((100 - v) / 100));
  });
  bindRange('side-blur', 'side-blur-v', 0, 20, v => {
    persistSetting(SIDE_LOOK_KEY.blur, String(v));
    document.documentElement.style.setProperty('--side-blur', v + 'px');
  });
}


/* ---------------- 右键上下文菜单 ---------------- */
let _ctxApp = null;
let _ctxNode = null;
let _ctxIdx = -1;

function ctxMenuEl() { return document.getElementById('ctxMenu'); }

function ctxItems() {
  const m = ctxMenuEl();
  return m ? Array.from(m.querySelectorAll('.ctx-item')) : [];
}

function ctxSelect(i) {
  const items = ctxItems();
  if (!items.length) return;
  _ctxIdx = Math.max(0, Math.min(i, items.length - 1));
  items.forEach((b, k) => b.classList.toggle('on', k === _ctxIdx));
}

function openCtxMenu(app, node, pos, source) {
  const m = ctxMenuEl();
  if (!m) return;
  _ctxApp = app;
  _ctxNode = node;
  m.hidden = false;
  const w = m.offsetWidth, h = m.offsetHeight;
  const pad = 10;
  let x, y;
  if (source === 'key' || !pos) {
    const r = node.getBoundingClientRect();
    x = Math.round(r.left + r.width / 2 - w / 2);
    y = Math.round(r.top + r.height / 2 - h / 2);
  } else {
    x = Math.round(pos.x);
    y = Math.round(pos.y);
  }
  x = Math.max(pad, Math.min(x, window.innerWidth - w - pad));
  y = Math.max(pad, Math.min(y, window.innerHeight - h - pad));
  m.style.left = x + 'px';
  m.style.top = y + 'px';
  m.dataset.src = source || 'mouse';
  if (source === 'key') {
    ctxSelect(0);                       // 键盘呼出默认停在「打开」上
  } else {
    _ctxIdx = -1;
    ctxItems().forEach(b => b.classList.remove('on'));
  }
}

function closeCtxMenu() {
  const m = ctxMenuEl();
  if (!m || m.hidden) return;
  m.hidden = true;
  _ctxApp = null;
  _ctxNode = null;
  _ctxIdx = -1;
  ctxItems().forEach(b => b.classList.remove('on'));
}

function ctxActivate(i) {
  const items = ctxItems();
  if (!items.length) return;
  if (i < 0) i = 0;
  const it = items[i];
  const act = it && it.dataset.act;
  const app = _ctxApp;
  const node = _ctxNode;
  closeCtxMenu();
  if (!app || !act) return;
  if (act === 'open') launch(app, node);
  else if (act === 'admin') launch(app, node, { admin: true });
  else if (act === 'folder') openFolder(app);
}

function bindCtxMenu() {
  const m = ctxMenuEl();
  if (!m) return;
  ctxItems().forEach((b, k) => {
    b.addEventListener('mouseenter', () => ctxSelect(k));
    b.addEventListener('click', (e) => { e.preventDefault(); ctxActivate(k); });
  });
  m.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('mousedown', (e) => {
    if (m.hidden) return;
    if (!m.contains(e.target)) closeCtxMenu();
  }, true);
  window.addEventListener('blur', () => closeCtxMenu());
  window.addEventListener('resize', () => closeCtxMenu());
  const grid = $('#grid');
  if (grid) grid.addEventListener('scroll', () => closeCtxMenu(), { passive: true });
}

/* ---------------- 自绘滚动条 ---------------- */
function bindCustomScroll() {
  const el = $('#grid');
  const bar = $('.sbar');
  const thumb = $('.sbar-thumb');
  if (!el || !bar || !thumb) return;

  function sync() {
    const trackH = bar.clientHeight;
    const ratio = el.clientHeight / el.scrollHeight;
    if (ratio >= 0.999) { bar.style.display = 'none'; return; }
    bar.style.display = 'block';
    const th = Math.max(34, Math.round(trackH * ratio));
    thumb.style.height = th + 'px';
    const max = trackH - th;
    const p = el.scrollHeight - el.clientHeight;
    const y = p > 0 ? (el.scrollTop / p) * max : 0;
    thumb.style.transform = `translateY(${y}px)`;
  }

  el.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync);
  if (window.ResizeObserver) new ResizeObserver(sync).observe(el);
  sync();
  // 卡片、图标、字体都是异步落位的，头几百毫秒内 scrollHeight 会变，多算几次
  [80, 260, 700, 1500].forEach(t => setTimeout(sync, t));
  Array.from(document.querySelectorAll('#grid img')).forEach(img => img.addEventListener('load', sync, { once: true }));

  // 拖动
  let dragging = false, startY = 0, startTop = 0;
  thumb.addEventListener('mousedown', e => {
    e.preventDefault();
    dragging = true;
    startY = e.clientY;
    startTop = el.scrollTop;
    bar.classList.add('dragging');
    document.body.style.userSelect = 'none';
  });
  window.addEventListener('mousemove', e => {
    if (!dragging) return;
    const trackH = bar.clientHeight;
    const th = thumb.offsetHeight;
    const max = trackH - th;
    if (max <= 0) return;
    const p = el.scrollHeight - el.clientHeight;
    el.scrollTop = startTop + ((e.clientY - startY) / max) * p;
  });
  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    bar.classList.remove('dragging');
    document.body.style.userSelect = '';
  });
  // 点击轨道翻页
  bar.addEventListener('click', e => {
    if (e.target === thumb) return;
    const r = bar.getBoundingClientRect();
    el.scrollTop += (e.clientY - r.top > thumb.offsetTop + thumb.offsetHeight / 2) ? el.clientHeight * 0.9 : -el.clientHeight * 0.9;
  });
}
/* ---------------- 排序：拼音首字母 + 常用优先 ---------------- */
const FAV_KEY = 'startmenu.favfirst.v1';
const zhCollator = new Intl.Collator('zh-Hans-CN-u-co-pinyin', {
  numeric: true, sensitivity: 'base', usage: 'sort',
});

function favFirstOn() {
  try {
    const v = localStorage.getItem(FAV_KEY);
    return v === '1';   // 默认关闭：默认就是名称序
  } catch (e) { return true; }
}

const APPORDER_KEY = 'startmenu.apporder.v1';

function loadAppOrder() {
  try {
    const raw = localStorage.getItem(APPORDER_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}

function saveAppOrder(ids) {
  try { persistSetting(APPORDER_KEY, JSON.stringify(ids)); } catch (e) {}
}

function byName(a, b) {
  const c = zhCollator.compare(a.name || '', b.name || '');
  if (c !== 0) return c;
  return zhCollator.compare(a.rel || '', b.rel || '');
}

/* 按快照还原；快照里没有的（新装/新放入的快捷方式）按名称追加到末尾。
   返回 null 表示「没有可用快照」，调用方自己决定下一步。 */
function applyAppOrder(arr) {
  const snap = loadAppOrder();
  if (!snap.length) return null;
  const rank = new Map(snap.map((id, i) => [id, i]));
  arr.sort((a, b) => {
    const ia = rank.has(a.id) ? rank.get(a.id) : Number.MAX_SAFE_INTEGER;
    const ib = rank.has(b.id) ? rank.get(b.id) : Number.MAX_SAFE_INTEGER;
    if (ia !== ib) return ia - ib;
    return byName(a, b);
  });
  return arr;
}

/* 按使用次数现算一次，并写进快照。只在「用户主动开启常用优先」时调用。 */
function computeByUsage(arr) {
  arr.sort((a, b) => {
    const na = (usage[a.id] && usage[a.id].n) || 0;
    const nb = (usage[b.id] && usage[b.id].n) || 0;
    if (na !== nb) return nb - na;
    const ta = (usage[a.id] && usage[a.id].t) || 0;
    const tb = (usage[b.id] && usage[b.id].t) || 0;
    if (ta !== tb) return tb - ta;
    return byName(a, b);
  });
  if (arr.length) saveAppOrder(arr.map(a => a.id));
  return arr;
}

function sortApps(list) {
  const arr = list.slice();

  // 只有「全量列表」才允许写快照。
  // 点进某个分类时 list 是子集（比如工具 17 条），拿它去 saveAppOrder 会把
  // 76 条的完整快照覆盖成 17 条，回到「全部」就变成「上一子项顺序优先」。
  const isFull = curGroup === 'all' && !($('#q').value || '').trim();

  if (favFirstOn()) {
    if (!applyAppOrder(arr)) computeByUsage(arr);
    if (isFull && arr.length) saveAppOrder(arr.map(a => a.id));
    return arr;
  }

  // 常用优先关掉 → 默认规则：名称序。快照只在「开着」时才有意义。
  arr.sort(byName);
  return arr;
}
function bindSortOpt() {
  const cb = $('#opt-fav');
  if (!cb) return;
  cb.checked = favFirstOn();
  const applyFav = (checked) => {
    const v = checked ? '1' : '0';
    clientLog('fav toggle -> ' + v);
    // 开关是「下次打开必须还是这个状态」的关键配置，不能进 80ms 合并队列——
    // 用户点完往往马上关窗口，合并窗口里那次请求还没发出去就被杀了。
    saveNow(FAV_KEY, v);

    // 关掉：只改开关，**不动快照**。之前这里 removeItem(APPORDER_KEY)，
    // 结果「关 → 开」会丢掉用户已经排好的顺序（点杂项置顶后关一下再开，
    // 又变成按使用次数算的 Everything 第一）。快照是用户的成果，不该被开关抹掉。
    if (checked) {
      // 打开：有快照就沿用；没有才按使用次数算一次并固化
      if (!loadAppOrder().length) {
        const full = (DATA && DATA.apps ? DATA.apps.slice() : APPS.slice());
        computeByUsage(full);
        saveAppOrder(full.map(a => a.id));
      }
    }

    const cur = curGroup;
    selectGroup(cur, true);
    toast(trf('排序 · {x}', { x: checked ? tr('常用优先') : tr('按名称 A-Z 排序') }), 'ok', 1400);
  };

  // change 在某些环境（含 WebView2 的某些版本）点 label 不一定触发，
  // click 更直接。两者都绑，外加去重，保证点了就一定落盘。
  let _lastFav = null;
  const onFavEvent = () => {
    if (cb.checked === _lastFav) return;
    _lastFav = cb.checked;
    applyFav(cb.checked);
  };
  cb.onchange = onFavEvent;
  cb.onclick = () => setTimeout(onFavEvent, 0);   // click 先于 checked 生效，延一帧再读
}

/* 顶栏窗口钮 + 设置里的操作项 */
function bindChrome() {
  const setBtn = $('#btn-set'); if (setBtn) setBtn.onclick = openSheet;
  const maxBtn = $('#btn-max');
  if (maxBtn) maxBtn.onclick = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch (e) { toast(tr('当前环境不支持全屏切换'), 'err', 2000); }
  };
  const quitBtn = $('#btn-quit');
  if (quitBtn) quitBtn.onclick = quit;
  const opRefresh = $('#op-refresh');
  if (opRefresh) opRefresh.onclick = async () => { await refreshApps(); };
  const opFolder = $('#op-folder');
  if (opFolder) opFolder.onclick = async () => { await openRootFolder(); };
  const opQuit = $('#op-quit');
  if (opQuit) opQuit.onclick = quit;
}
function markPreset(url) {
  document.querySelectorAll('#presets button[data-bg]').forEach(b => {
    b.classList.toggle('on', !!url && b.dataset.bg === url);
  });
}


/* 侧栏收起 / 展开 */

function applySideState() {
  const side = $('#side');
  if (!side) return;
  const collapsed = localStorage.getItem(SIDE_KEY) === '1';
  side.classList.toggle('collapsed', collapsed);
  const btn = $('#side-toggle');
  if (btn) btn.title = collapsed ? tr('展开侧栏') : tr('收起侧栏');
}
function bindSideToggle() {
  const btn = $('#side-toggle');
  if (!btn) return;
  btn.onclick = () => {
    const side = $('#side');
    const next = !side.classList.contains('collapsed');
    side.classList.toggle('collapsed', next);
    persistSetting(SIDE_KEY, next ? '1' : '0');
    btn.title = next ? tr('展开侧栏') : tr('收起侧栏');
    // 宽度变化后卡片区的滚动条要重算
    setTimeout(() => {
      const ev = new Event('resize');
      window.dispatchEvent(ev);
    }, 240);
  };
}

/* 是否显示卡片名称 */
function applyShowName() {
  const on = localStorage.getItem(SHOWNAME_KEY) !== '0';
  const g = document.getElementById('grid');
  if (g) g.classList.toggle('hide-name', !on);
  const cb = document.getElementById('opt-name');
  if (cb) cb.checked = on;
  // 卡片本体也打标记，供 CSS 的 .card.noname 用
  document.querySelectorAll('#grid .card').forEach(c => c.classList.toggle('noname', !on));
}
function bindShowName() {
  const cb = $('#opt-name');
  if (!cb) return;
  cb.onchange = e => {
    persistSetting(SHOWNAME_KEY, e.target.checked ? '1' : '0');
    applyShowName();
    setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
  };
}

/* 程序文件夹挂载：显示当前路径 + 选择 + 立即重扫 */
async function loadRootPath() {
  try {
    const lib = await fetch('/api/library', { headers: { 'X-Menu-Key': '1' } }).then(r => r.json());
    const el = $('#root-path');
    if (el) el.value = lib.root || (DATA && DATA.meta && DATA.meta.root) || '';
  } catch (e) {}
}

function bindRootPick() {
  const btn = $('#root-pick');
  const inp = $('#root-path');
  if (!btn) return;

  const mount = async (path) => {
    if (!path) return;
    toast(tr('正在按这个文件夹扫描…'), 'ok', 2500);
    try {
      const r2 = await fetch('/api/set-root', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Menu-Key': '1' },
        body: JSON.stringify({ root: path }),
      }).then(x => x.json());
      if (!r2.ok) { toast(trf('挂载失败：{x}', { x: r2.error || '' }), 'err', 7000); return; }
      inp.value = r2.root || path;
      if (r2.scanning) {
        // 扫描在后台跑，别等这个 HTTP——轮询到结束再刷新界面
        inp.dataset.scanning = '1';
        toast(tr('已挂载，正在扫描快捷方式…'), 'ok', 2500);
        await waitScanDone();
        return;
      }
      DATA = await api('/api/apps');
      ASSET_VER = String(DATA.meta.builtAt || '').replace(/\D/g, '');
      renderSide();
      selectGroup('all', true);
      toast(trf('已挂载 · {n} 个条目 · 重启后自动扫描此路径', { n: r2.count }), 'ok', 3200);
    } catch (e) {
      toast(trf('失败：{x}', { x: e.message }), 'err', 6000);
    }
  };

  btn.onclick = async () => {
    btn.disabled = true;
    const oldText = btn.textContent;
    btn.textContent = tr('等待选择…');
    try {
      const r = await fetch('/api/pick-folder', { headers: { 'X-Menu-Key': '1' } }).then(x => x.json());
      if (!r.path) {
        toast(tr('没选到文件夹。也可以直接把路径粘贴到左边的输入框，按回车挂载'), '', 5000);
        return;
      }
      await mount(r.path);
    } catch (e) {
      toast(trf('打开选择框失败：{x}', { x: e.message }), 'err', 6000);
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  };

  // 手动输入路径 → 回车挂载
  if (inp) {
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); mount(inp.value.trim()); }
    });
  }
}

/* 库路径失效时明确提示，不静默继续 */
function checkRootInvalid() {
  const meta = DATA && DATA.meta;
  if (!meta || !meta.rootInvalid) return;
  const path = meta.root || tr('(未设置)');
  toast(trf('快捷方式文件夹不存在：\n{x}\n请重新挂载', { x: path }), 'err', 12000);
  setTimeout(() => {
    openSheet();
    const el = $('#root-path');
    if (el) { el.value = path; el.focus(); el.select(); }
  }, 400);
}

/* ===== 检查更新：只提示 + 给仓库链接，不做热更新 ===== */
let _updateTimer = null;

function hideUpdateTip(instant) {
  const el = document.getElementById('update-tip');
  if (!el || el.hidden) return;
  if (instant) { el.hidden = true; return; }
  el.classList.add('is-out');
  setTimeout(() => { el.hidden = true; el.classList.remove('is-out'); }, 500);
}

function showUpdateTip(latest, url) {
  const el = document.getElementById('update-tip');
  if (!el) return;
  const txt = el.querySelector('.update-tip-text');
  if (txt) txt.textContent = latest ? trf('有新版本 v{x} · 去仓库看看', { x: latest }) : tr('有新版本 · 去仓库看看');
  el.href = url || 'https://github.com/Doc-Quin/shortcut-launcher';
  el.hidden = false;
  el.classList.remove('is-out');
  clearTimeout(_updateTimer);
  // 每次打开显示 10 秒后自动消失
  _updateTimer = setTimeout(() => hideUpdateTip(false), 10000);
}

async function checkUpdate(silent) {
  try {
    const r = await fetch('/api/update-check' + (silent ? '' : '?force=1'), { headers: { 'X-Menu-Key': '1' } }).then(x => x.json());
    if (!silent) {
      if (!r.ok) toast(tr('检查更新失败：网络不可用或 GitHub 无响应'), 'err', 4500);
      else if (r.hasUpdate) toast(trf('发现新版本 v{x}，顶栏已显示提示', { x: r.latest }), 'ok', 4500);
      else toast(trf('已是最新版本 v{x}', { x: r.current }), 'ok', 3000);
    }
    if (r.ok && r.hasUpdate) showUpdateTip(r.latest, r.releases);
    return r;
  } catch (e) {
    if (!silent) toast(trf('检查更新失败：{x}', { x: e.message }), 'err', 4500);
    return null;
  }
}



/* ===== 「检查更新」按钮（onclick 调用，避免脚本早于按钮执行时绑不上） ===== */
async function runCheckUpdate(btn) {
  if (!btn || btn.dataset.busy === '1') return;
  btn.dataset.busy = '1';

  const oldText = btn.textContent;
  btn.textContent = tr('检查中…');
  btn.disabled = true;
  toast(tr('正在连接 GitHub 检查更新…'), '', 2000);

  try {
    const r = await checkUpdate(true);
    if (!r) {
      toast(tr('检查更新失败：无法连接 GitHub（可能是网络问题）'), 'err', 5000);
    } else if (!r.ok) {
      toast(trf('检查更新失败：{x}', { x: (r.error || tr('未知错误')) }), 'err', 5000);
    } else if (r.hasUpdate) {
      toast(trf('发现新版本 v{x}，顶栏已显示提示', { x: r.latest }), 'ok', 5000);
    } else {
      toast(trf('已是最新版本 v{x}', { x: r.current }), 'ok', 3200);
    }
  } catch (e) {
    toast(trf('检查更新失败：{x}', { x: (e && e.message ? e.message : e) }), 'err', 5000);
  } finally {
    btn.textContent = oldText;
    btn.disabled = false;
    delete btn.dataset.busy;
  }
}
window.runCheckUpdate = runCheckUpdate;

/* 挂载后扫描是后台跑的，轮询到结束再刷新界面 */
async function waitScanDone(maxMs = 60000) {
  const t0 = Date.now();
  let dots = 0;
  const spin = setInterval(() => {
    dots = (dots + 1) % 4;
    const el = $('#root-path');
    if (el && el.dataset.scanning === '1') {
      el.title = tr('正在扫描') + '·'.repeat(dots);
    }
  }, 400);
  try {
    while (Date.now() - t0 < maxMs) {
      await new Promise(r => setTimeout(r, 700));
      let r;
      try {
        r = await fetch('/api/apps', { headers: { 'X-Menu-Key': '1' } }).then(x => x.json());
      } catch (e) {
        continue;   // 扫描期间偶发失败，继续等
      }
      const meta = (r && r.meta) || {};
      if (meta.scanning) continue;
      clearInterval(spin);
      if (meta.scanOk === false) {
        toast(trf('扫描失败：{x}', { x: (meta.scanErr || tr('未知错误')) }), 'err', 6000);
        return false;
      }
      DATA = r;
      APPS = currentList();
      // 换了路径：旧的分类顺序记忆作废，重新按默认规则排一次
      try { localStorage.removeItem(SIDE_ORDER_KEY); } catch (e) {}
      resetSideSalt();   // 换一批快捷方式，配色重新洗一次
      curGroup = 'all';
      renderSide();
      renderGrid();
      curIdx = -1;
      toast(trf('已扫到 {n} 个快捷方式', { n: (r.apps ? r.apps.length : 0) }), 'ok', 3000);
      return true;
    }
    clearInterval(spin);
    toast(tr('扫描超时，请点「重新扫描快捷方式」再试'), 'err', 5000);
    return false;
  } finally {
    clearInterval(spin);
    const el = $('#root-path');
    if (el) { delete el.dataset.scanning; el.title = ''; }
  }
}


/* ================= 调试条（F9） =================
   目的：不再从 CSS 规则推断「环是谁点亮的」，
   直接把每张卡的真实 className 和 halo 的 computed opacity 打出来。 */
let _dbgOn = false;
let _dbgTimer = null;

function dbgScan() {
  const box = document.getElementById('dbg');
  if (!box || box.hidden) return;
  const rows = [];
  const cards = document.querySelectorAll('#grid .card');
  cards.forEach((card, i) => {
    const halo = card.querySelector('.halo');
    if (!halo) return;
    const op = parseFloat(getComputedStyle(halo).opacity) || 0;
    if (op < 0.05) return;                      // 只有亮着的才印
    const name = (card.querySelector('.name') || {}).textContent || '?';
    rows.push(
      '#' + i + ' ' + name +
      '\n   class=[<b>' + card.className + '</b>]' +
      '\n   data-sel=[<i>' + (card.dataset.sel || '') + '</i>]' +
      '   halo.opacity=' + op.toFixed(2) +
      '   focus=' + (document.activeElement === card) +
      '   activeEl=' + (document.activeElement ? document.activeElement.id || document.activeElement.className : 'null')
    );
  });
  box.textContent = '';
  const head = document.createElement('div');
  head.innerHTML = 'kbd-mode=' + document.body.classList.contains('kbd-mode') +
    '  curIdx=' + curIdx +
    '  armed/hovering/is-active 共 ' + rows.length + ' 张亮环\n' +
    '色彩来源：class 类名 + computed opacity（真实值，非推断）\n' +
    '────────────────────────────';
  box.appendChild(head);
  const body = document.createElement('div');
  body.innerHTML = rows.length ? rows.join('\n') : '（无卡片亮环）';
  box.appendChild(body);
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'F9') {
    e.preventDefault();
    const box = document.getElementById('dbg');
    if (!box) return;
    _dbgOn = !_dbgOn;
    box.hidden = !_dbgOn;
    if (_dbgOn) {
      dbgScan();
      _dbgTimer = setInterval(dbgScan, 400);
    } else {
      clearInterval(_dbgTimer);
      _dbgTimer = null;
    }
  }
});


/* ================= 关于面板（版本 + 主页） ================= */
async function loadAbout() {
  try {
    const r = await fetch('/api/fingerprint', { headers: { 'X-Menu-Key': '1' } }).then(x => x.json());
    const vEl = document.getElementById('about-ver');
    const rEl = document.getElementById('about-repo');
    if (vEl) vEl.textContent = 'v' + (r.version || (DATA.meta && DATA.meta.version) || '—');
    if (rEl && r.repo) { rEl.href = r.repo; rEl.textContent = r.repo.replace(/^https?:\/\//, ''); }
  } catch (e) { /* 离线时静默 */ }
}

/* ================= 完整性校验码（隐藏入口） =================
   搜索框输入 114514，然后按 F8。
   不放在「关于」里，也不写进 README —— 它不是给普通用户看的，
   是给「怀疑手里这份被改过」的人自证用的。 */
function showFingerprint() {
  const t = $('#toast');
  t.className = 'toast show center';
  t.innerHTML = '<span class="fp-wait">' + tr('正在校验…') + '</span>';

  fetch('/api/fingerprint?online=1', { headers: { 'X-Menu-Key': '1' } })
    .then(r => r.json())
    .then(r => {
      const fp = r.fingerprint || '—';
      let tail = '';
      const on = r.online || {};
      if (!on.ok) {
        tail = '<span class="fp-wait">' + tr('离线，未与远程基准比对') + '</span>';
      } else if (on.match === true) {
        tail = '<span class="fp-ok">' + trf('与远程基准一致 · v{x}', { x: r.version || '' }) + '</span>';
      } else {
        tail = '<span class="fp-bad">' + trf('与远程基准不一致（远程 {x}）', { x: (on.expected || '?') }) + '</span>';
      }
      t.className = 'toast show center';
      t.innerHTML =
        '<button type="button" class="fp-close" title="关闭">✕</button>' +
        '<span class="fp-code">' + fp + '</span>' +
        '<span class="fp-sub">' + tail + '</span>';
      bindFpClose(t);
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { t.className = 'toast'; }, 9000);
    })
    .catch(() => {
      t.className = 'toast show center';
      t.innerHTML = '<button type="button" class="fp-close" title="关闭">✕</button>' +
                    '<span class="fp-bad">' + tr('读取校验码失败') + '</span>';
      bindFpClose(t);
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { t.className = 'toast'; }, 5000);
    });
}

document.addEventListener('DOMContentLoaded', () => {
  // 首次打开设置时拉一次
  const btn = document.getElementById('btn-set');
  if (btn) btn.addEventListener('click', () => setTimeout(loadAbout, 60), { once: false });
  loadAbout();
});


/* 校验码 toast 的关闭按钮：点一下立刻收起，同时取消自动消失的计时 */
function bindFpClose(t) {
  const btn = t.querySelector('.fp-close');
  if (!btn) return;
  btn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    clearTimeout(toastTimer);
    t.className = 'toast';
  });
}
