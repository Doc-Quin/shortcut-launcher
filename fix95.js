const fs = require('fs');
const p = 'D:/DsWorkSpace/game-launcher/launcher.py';
const lines = fs.readFileSync(p, 'utf8').split('\n');

const idx = lines.findIndex(l => l.trim() === 'import urllib.parse');
if (idx < 0) { console.log('import line not found'); process.exit(1); }

// 只看模块级（行首无缩进）是否已有 request
const hasTop = lines.some(l => l === 'import urllib.request');
if (!hasTop) {
  lines.splice(idx + 1, 0, 'import urllib.request');
  fs.writeFileSync(p, lines.join('\n'), 'utf8');
  console.log('top-level import inserted at line', idx + 2);
} else {
  console.log('top-level already present');
}

// 顺便把手写请求换成 requests 更稳？保持 urllib，但确认引用正确
const s = fs.readFileSync(p, 'utf8');
if (s.includes('urllib.request.Request')) console.log('Request usage ok');
