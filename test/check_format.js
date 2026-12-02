/* =============================================================================
 * check_format.js — 交付物「格式」体检（结构 / 语法 / 自包含性）
 * 用法：node test/check_format.js
 * 校验对象：dist/calendar-dashboard.html
 * 口径说明：CSS/JS 内部的 { } 与字符串拼接属合法写法，一律先剥离再检查
 * ========================================================================== */
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'calendar-dashboard.html');

const s = fs.readFileSync(DIST, 'utf8');
const blocks = [...s.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const styleBlocks = [...s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]);
const app = blocks[blocks.length - 1];
/* markup = 剥离所有 script/style 之后的纯标记文本（id / 残留检查只在此范围内做） */
const markup = s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');

const cntIn = (str, re) => (str.match(re) || []).length;
const cnt = (re) => cntIn(s, re);

let fails = 0;
const chk = (name, cond, detail) => {
  if (!cond) fails++;
  console.log((cond ? '  PASS ' : '  FAIL ') + name + (detail ? '  → ' + detail : ''));
};
const info = (name, detail) => console.log('  INFO ' + name + (detail ? '  → ' + detail : ''));

console.log('--- 1. 文件与编码 ---');
chk('非空且为 UTF-8 纯文本', s.length > 1000);
chk('无 BOM 头', s.charCodeAt(0) !== 0xFEFF);
chk('首行为 DOCTYPE', /^<!DOCTYPE html>/i.test(s.split('\n')[0].trim()), JSON.stringify(s.slice(0, 20)));
chk('结尾闭合 </html>', /<\/html>\s*$/i.test(s));
chk('换行统一 LF（无 CRLF 混排）', !/\r\n/.test(s));
chk('</html> 唯一', s.indexOf('</html>') === s.lastIndexOf('</html>'));

console.log('--- 2. 文档头（head）必备项 ---');
chk('html lang 声明', /<html[^>]*\blang\s*=\s*"zh/i.test(s));
chk('meta charset=utf-8', /<meta[^>]*charset\s*=\s*"?utf-8/i.test(s));
chk('meta viewport', /<meta[^>]*name\s*=\s*"viewport"/i.test(s));
chk('title 非空', /<title>[^<]{2,}<\/title>/i.test(s), (s.match(/<title>([^<]*)<\/title>/i) || [])[1]);
chk('head / body 配对', /<\/head>/i.test(s) && /<\/body>/i.test(s));
info('标签名大小写', /<\s*[A-Z][A-Za-z]*[\s>]/.test(markup) ? '发现大写标签' : '全小写，规范');

console.log('--- 3. 自包含性（无外部静态依赖）---');
chk('无外链 <script src>', !/<script[^>]*\bsrc\s*=/i.test(s));
chk('无外链 <link href>', !/<link[^>]*\bhref\s*=\s*["']?(https?:)?\/\//i.test(s));
chk('无外链 <img src>', !/<img[^>]*\bsrc\s*=\s*["']?(https?:)?\/\//i.test(s));
chk('无 @import / 远程 url()', !/@import\s+url\(/i.test(s) && !/url\(\s*["']?https?:\/\//i.test(s));
info('运行时网络请求（预期能力，非静态依赖）', cntIn(s, /fetch\(\s*['"]https?:\/\//g) + ' 处 fetch 字面量接口');

console.log('--- 4. 结构平衡 ---');
['div', 'span', 'section', 'button', 'main', 'h2', 'i', 'b', 'ul', 'li', 'svg', 'style', 'script'].forEach(t => {
  let open;
  if (t === 'style' || t === 'script') open = cnt(new RegExp('<' + t + '\\b', 'gi'));
  else open = cnt(new RegExp('<' + t + '(?=[\\s>/])', 'gi'))
    /* 自闭合减除必须带「标签名右边界」，否则 <line />（SVG 折线网格）会被当成 <li /> 减掉：
       曾因此报「<li> open=1 close=2」，查了半天是 checker 自己的正则吃掉了 SVG 的 <line>。 */
    - cnt(new RegExp('<' + t + '(?=[\\s>])[^>]*/>', 'gi'));
  const close = cnt(new RegExp('</' + t + '>', 'gi'));
  chk('<' + t + '> 开闭配对', open === close, 'open=' + open + ' close=' + close);
});

console.log('--- 5. 内联脚本语法（逐块 node --check）---');
chk('script 块 ≥1', blocks.length >= 1, blocks.length + ' 块');
blocks.forEach((b, i) => {
  const tmp = path.join(os.tmpdir(), 'chk_' + i + '.js');
  try {
    fs.writeFileSync(tmp, b);
    cp.execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
    chk('script#' + i + ' 语法通过 (' + b.length + 'B)', true);
  } catch (e) {
    chk('script#' + i + ' 语法通过', false, String(e.stderr || e).slice(0, 200));
  }
});

console.log('--- 6. 内联样式括号平衡 ---');
styleBlocks.forEach((c, i) => {
  const o = cntIn(c, /{/g), cl = cntIn(c, /}/g);
  chk('style#' + i + ' { } 平衡 (' + c.length + 'B)', o === cl, '{' + o + ' }' + cl);
});

console.log('--- 7. 模板残留 / 占位符（markup 范围内）---');
['TODO', 'FIXME', 'XXX', '{{', '}}', 'undefined</', 'NaN<', '[object Object]', 'lorem'].forEach(k => {
  chk('交付标记无「' + k + '」残留', markup.indexOf(k) < 0);
});
chk('JS 无 debugger 断点', !/\bdebugger\b/.test(app));
info('console.log 数量（调试语句，非错误）', cntIn(app, /console\.log\(/g) + ' 处');

console.log('--- 8. id 引用完整性（JS $(\'x\') ⇒ 标记 id="x"）---');
const refIds = new Set([...app.matchAll(/\$\('([A-Za-z0-9_-]+)'\)/g)].map(m => m[1]));
const missId = [...refIds].filter(id => !new RegExp('id\\s*=\\s*"' + id + '"').test(markup));
chk('JS 引用的 ' + refIds.size + ' 个 id 均存在于标记', missId.length === 0, missId.join(', '));
const allIds = [...markup.matchAll(/\sid\s*=\s*"([^"]+)"/g)].map(m => m[1]);
const dup = allIds.filter((v, i) => allIds.indexOf(v) !== i);
chk('无重复 id', dup.length === 0, [...new Set(dup)].join(', '));
info('标记内 id 总数', allIds.length + ' 个');

console.log('--- 9. SVG sprite 引用完整性（静态 use 引用）---');
const spriteIds = new Set([...s.matchAll(/<symbol[^>]*id="([^"]+)"/g)].map(m => m[1]));
const useRaw = [...s.matchAll(/<use[^>]*href="#([^"]+)"/g)].map(m => m[1]);
const dynUse = useRaw.filter(id => /['"+]/.test(id));           /* 动态拼接，跳过 */
const useIds = useRaw.filter(id => !/['"+]/.test(id));
const missIco = useIds.filter(id => !spriteIds.has(id) && !new RegExp('id\\s*=\\s*"' + id + '"').test(markup));
chk('静态 use 引用的 ' + useIds.length + ' 个符号均存在于 sprite', missIco.length === 0, missIco.join(', '));
info('sprite symbol / 动态拼接引用', spriteIds.size + ' 个 / ' + dynUse.length + ' 处（icon() 生成，属预期）');
const iconNames = [...new Set([...app.matchAll(/icon\('([A-Za-z0-9]+)'\)/g)].map(m => m[1]))];
const missIcoFn = iconNames.filter(n => !spriteIds.has('ic-' + n));
chk('icon(\'x\') 字面量调用的 ' + iconNames.length + ' 个图标均在 sprite', missIcoFn.length === 0, missIcoFn.join(', '));
/* 动态拼接：icon('moon'+idx) → 校验 sprite 存在同前缀系列 */
const iconDyn = [...new Set([...app.matchAll(/icon\('([A-Za-z0-9]+)'\s*\+/g)].map(m => m[1]))];
const missDyn = iconDyn.filter(p => ![...spriteIds].some(id => new RegExp('^ic-' + p + '\\d').test(id)));
chk('icon(\'p\'+idx) 动态前缀 ' + iconDyn.length + ' 组均有 sprite 系列', missDyn.length === 0, missDyn.join(', '));

console.log('--- 10. 交付形态 ---');
const files = fs.readdirSync(path.dirname(DIST));
chk('dist 单文件、无侧车依赖', files.length === 1, files.join(','));
const mode = (fs.statSync(DIST).mode & 0o777).toString(8);
info('文件权限', mode + (mode === '644' ? '（规范）' : '（建议 chmod 644，便于分发）'));
info('体积 / 行数', (Buffer.byteLength(s) / 1024).toFixed(1) + ' KB / ' + s.split('\n').length + ' 行');

console.log('--- 11. 敏感信息扫描（技能包全量）---');
/* 模式用片段拼接构造，避免脚本自身成为命中样本；同时跳过本文件自身 */
const SELF = path.basename(__filename);
const TEXT_EXT = ['.js', '.css', '.html', '.htm', '.json', '.md', '.txt', '.sh', '.py', '.yml', '.yaml', '.xml', '.env'];
const _patterns = [
  [new RegExp('sk' + '-' + '[A-Za-z0-9]{20,}', 'g'), 'OpenAI 风格密钥'],
  [new RegExp('sk' + 'h_' + '[A-Za-z0-9]{16,}', 'g'), 'SkillHub token'],
  [new RegExp('AK' + 'IA[0-9A-Z]{16}', 'g'), 'AWS Access Key ID'],
  [new RegExp('gh' + 'p_[A-Za-z0-9]{20,}', 'g'), 'GitHub token'],
  [new RegExp('xox' + '[baprs]-[A-Za-z0-9-]{10,}', 'g'), 'Slack token'],
  [/-----BEGIN [A-Z ]{0,24}PRIVATE KEY-----/g, '私钥文件片段'],
  [/(?:api[_-]?key|apikey|secret|password|passwd|access[_-]?token|refresh[_-]?token)\s*[:=]\s*["'][^"'\s]{12,}["']/gi, '疑似硬编码凭据'],
];
function walkFiles(dir, out, textOnly) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '__pycache__', '.sources'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;                     /* 平台挂载软链：跳过，避免重复/越界扫描 */
    if (e.isDirectory()) walkFiles(p, out, textOnly);
    else if (!textOnly || TEXT_EXT.includes(path.extname(e.name).toLowerCase())) out.push(p);
  }
  return out;
}
const scanFiles = walkFiles(ROOT, [], true);
const secrets = [];
scanFiles.forEach(f => {
  if (path.basename(f) === SELF) return;                  /* 跳过本脚本自身 */
  let t; try { t = fs.readFileSync(f, 'utf8'); } catch (e) { return; }
  _patterns.forEach(([re, name]) => {
    const m = t.match(re);
    if (m) secrets.push(path.relative(ROOT, f) + ' → ' + name + ' ×' + m.length);
  });
});
chk('技能包无敏感串（扫 ' + scanFiles.length + ' 个文本文件）', secrets.length === 0, secrets.join(' | '));
info('扫描范围', '*.js/.css/.html/.json/.md/.txt/.sh/.py/.yml；跳过软链与二进制');

console.log('--- 12. 包体规模（对照 SkillHub 上传限额）---');
const allFiles = walkFiles(ROOT, [], false);
let tot = 0, biggest = { p: '', s: 0 };
allFiles.forEach(p => { const s = fs.statSync(p).size; tot += s; if (s > biggest.s) biggest = { p: p, s: s }; });
const FILE_MAX = 64, ONE_MAX = 1024 * 1024, TOT_MAX = 10 * 1024 * 1024;   /* 阈值参照：SkillHub 实测 fileCount=22 */
chk('文件数 ≤ ' + FILE_MAX + '（当前 ' + allFiles.length + '）', allFiles.length <= FILE_MAX);
chk('单文件 ≤ 1MB（最大 ' + (biggest.s / 1024).toFixed(1) + ' KB：' + path.relative(ROOT, biggest.p) + '）', biggest.s <= ONE_MAX);
chk('总体积 ≤ 10MB（当前 ' + (tot / 1024 / 1024).toFixed(2) + ' MB）', tot <= TOT_MAX);

console.log('--- 13. 测试时间口径（E3-a）---');
{
  /* 页面统一 bjNow() = Date.now()+8h；测试若裸用 Date.now()，每日 00:00–08:00 必红。
     唯一合法入口是 test/_time.js（bjTs / realTs），此处静态拦截违规。 */
  const testDir = __dirname;
  const files = fs.readdirSync(testDir).filter(f => f.endsWith('.js') && f !== '_time.js' && f !== SELF);
  const bad = [];
  files.forEach(f => {
    const raw = fs.readFileSync(path.join(testDir, f), 'utf8');
    /* 剥注释后再扫，避免说明文字里的示例被误判 */
    const t = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
    if (/\bDate\.now\s*\(\s*\)/.test(t)) bad.push(f + ' → Date.now()');
    if (/new Date\s*\(\s*\)/.test(t)) bad.push(f + ' → new Date()');
  });
  chk('test/ 无裸用 Date.now()／new Date()（扫 ' + files.length + ' 个文件）', bad.length === 0, bad.join(' | '));
  chk('测试时钟单源 test/_time.js 存在且导出 bjTs/realTs',
    fs.existsSync(path.join(testDir, '_time.js')) &&
    /bjTs/.test(fs.readFileSync(path.join(testDir, '_time.js'), 'utf8')) &&
    /realTs/.test(fs.readFileSync(path.join(testDir, '_time.js'), 'utf8')));
}

console.log('--- 14. 版本号单源（E1-d）---');
{
  /* 版本号只允许出现在 _meta.json；源码用 __PKG_VERSION__ 由构建期注入 */
  const SRC = path.join(ROOT, 'src');
  const offenders = [];
  fs.readdirSync(SRC).filter(f => /\.(js|css|html)$/.test(f)).forEach(f => {
    const t = fs.readFileSync(path.join(SRC, f), 'utf8');
    if (/(version|VERSION)\s*[:=]\s*['"]\d+\.\d+\.\d+['"]/.test(t)) offenders.push(f);
  });
  chk('src/ 无硬编码 semver 版本号（只认 _meta.json）', offenders.length === 0, offenders.join(', '));
  chk('CHANGELOG.md 存在且首条版本与 _meta.json 一致',
    (() => {
      const p = path.join(ROOT, 'CHANGELOG.md');
      if (!fs.existsSync(p)) return false;
      const m = fs.readFileSync(p, 'utf8').match(/^##\s*\[?(\d+\.\d+\.\d+)\]?/m);
      return !!m && m[1] === require(path.join(ROOT, '_meta.json')).version;
    })());
}

console.log(fails === 0 ? '\n✓ 格式检查全部通过' : '\n✗ 存在 ' + fails + ' 项未通过');
process.exit(fails === 0 ? 0 : 1);