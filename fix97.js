const fs = require('fs');
const p = 'D:/DsWorkSpace/game-launcher/web/app.js';
let s = fs.readFileSync(p, 'utf8');

// 去掉之前可能写歪的绑定
s = s.replace(/const _cuBtn = document\.getElementById\('btn-checkupdate'\);\nif \(_cuBtn\) _cuBtn\.addEventListener\('click', \(\) => checkUpdate\(false\)\);\n\n/g, '');

if (!s.includes('bindCheckUpdate')) {
  s += `

/* ===== 「检查更新」按钮：检查中状态 + 结果反馈 ===== */
(function bindCheckUpdate() {
  const btn = document.getElementById('btn-checkupdate');
  if (!btn) return;

  btn.addEventListener('click', async () => {
    if (btn.dataset.busy === '1') return;
    btn.dataset.busy = '1';

    const oldText = btn.textContent;
    btn.textContent = '检查中…';
    btn.disabled = true;
    toast('正在连接 GitHub 检查更新…', '', 2000);

    try {
      const r = await checkUpdate(true);   // silent: 结果由下面统一提示
      if (!r) {
        toast('检查更新失败：无法连接 GitHub（可能是网络问题）', 'err', 5000);
      } else if (!r.ok) {
        toast('检查更新失败：' + (r.error || '未知错误'), 'err', 5000);
      } else if (r.hasUpdate) {
        toast('发现新版本 v' + r.latest + '，顶栏已显示提示', 'ok', 5000);
      } else {
        toast('已是最新版本 v' + r.current, 'ok', 3200);
      }
    } catch (e) {
      toast('检查更新失败：' + e.message, 'err', 5000);
    } finally {
      btn.textContent = oldText;
      btn.disabled = false;
      delete btn.dataset.busy;
    }
  });
})();
`;
  fs.writeFileSync(p, s, 'utf8');
  console.log('bindCheckUpdate added');
} else {
  console.log('already bound');
}
