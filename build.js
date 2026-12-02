#!/usr/bin/env node
/* =============================================================================
 * build.js — 把 src/ 下的各模块拼装为单文件自包含 HTML
 * 用法：node build.js
 * 产物：dist/calendar-dashboard.html（离线可用，双击即开）
 *
 * 拼接顺序（务必保序）：
 *   <head>: 10-theme.css + 11-layout.css + 12-polish.css + [seed-head] + 01-pretheme.html
 *   <body>: 20-markup.html
 *   <script#1>: core.js                （历法核心，挂 window.LC）
 *   <script#2>: 00-common → 31~43 各功能模块 → 90-app → 45-polish → 46/47 主题接口
 *              （同一 IIFE，共享作用域；--theme 时末尾追加预置段）
 *
 * v1.9.1：12-polish.css 与 45-polish.js 为可整层回退的优化层；今日摘要条已移除。
 * v1.9.2：B1 令牌化收口——组件色全部走 10-theme.css 的 --c-*-rgb / --fx-*-rgb。
 * v1.10.0：B2 主题替换接口——46-theme-schema.js（契约白名单）+ 47-theme-api.js
 *         （DashTheme.apply/list/remove/reset）；主题包为纯数据，运行时可换。
 *         注释掉下方的 CSS 注册与 MODULES 末项，即回到 v1.8.0 视觉与交互。
 * v1.10.0 +seed：可选 `--theme <pkg.json>` 把一份合规主题包预置进产物（开箱即该皮肤）。
 *         只调用公开接口 DashTheme.apply，不改任何 src 模块；不带该参数时产物与纯版逐字节一致。
 *         卸载后靠 localStorage 的 dash_theme_seed_v1 标记不再复活。
 * ========================================================================== */
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const R = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
/* P3-3：版本号单源 —— 只认 _meta.json，文档不再各写一份 */
const VERSION = (() => { try { return require('./_meta.json').version; } catch (e) { return 'unknown'; } })();

/* ---------------- 可选：主题包预置（--theme <pkg.json> --out <file>） ---------------- */
const ARGV = process.argv.slice(2);
const argVal = k => { const i = ARGV.indexOf(k); return i >= 0 && ARGV[i + 1] ? ARGV[i + 1] : ''; };
const THEME_FILE = argVal('--theme');
const OUT_FILE = argVal('--out') || path.join('dist', 'calendar-dashboard.html');

let SEED = null;
if (THEME_FILE) {
  const abs = path.isAbsolute(THEME_FILE) ? THEME_FILE : path.resolve(process.cwd(), THEME_FILE);
  SEED = JSON.parse(fs.readFileSync(abs, 'utf8'));
  if (!['dash-theme/1', 'dash-theme/2', 'dash-theme/3', 'dash-theme/4'].includes(SEED.schema)) throw new Error('主题包 schema 须为 dash-theme/1–/4，实际 ' + SEED.schema);
  if (!SEED.id || !SEED.base || !SEED.tokens) throw new Error('主题包缺少 id / base / tokens');
  if (!SEED.license || typeof SEED.license !== 'string') throw new Error('主题包 license 须为非空字符串');
  SEED = JSON.parse(JSON.stringify(SEED).replace(/<\//g, '<\\/'));
}

/* head 段：首次打开前把明暗对齐到包 base，避免「先浅后深」的闪白；卸载后不复活 */
const SEED_HEAD = SEED ? [
  '<script>',
  '(function(){try{var K="dash_theme_v1",M="dash_theme_seed_v1";',
  'if(!localStorage.getItem(M)&&!localStorage.getItem("dash_theme_pack_v1")){localStorage.setItem(K,' + JSON.stringify(JSON.stringify(SEED.base)) + ');}',
  '}catch(e){}})();',
  '</script>'
].join('\n') : '';

/* 应用脚本末尾段：走公开接口 apply，复用校验 / 派生 / 注入 / 持久化全链路 */
const SEED_APP = SEED ? [
  '',
  '/* ============================== 预置主题包（构建期注入，非 src 模块） ============================== */',
  '(function(){',
  '  if (typeof __DASH_TEST__ !== "undefined" && __DASH_TEST__) return;',
  '  try {',
  '    var SEED = ' + JSON.stringify(SEED) + ';',
  '    var MARK = "dash_theme_seed_v1";',
  '    var ls = window.localStorage;',
  '    if (!ls || ls.getItem(MARK)) return;',
  '    if (ls.getItem("dash_theme_pack_v1")) { ls.setItem(MARK, "kept"); return; }',
  '    /* 兜底：head 段未覆盖到（如存储被清）时，这里再把明暗对齐到包 base，避免跨 base 暂停 */',
  '    var cur = document.documentElement.getAttribute("data-theme");',
  '    if (cur !== SEED.base) {',
  '      try { ls.setItem("dash_theme_v1", JSON.stringify(SEED.base)); } catch (e) {}',
  '      if (document.documentElement.setAttribute) document.documentElement.setAttribute("data-theme", SEED.base);',
  '    }',
  '    var res = (window.DashTheme && typeof window.DashTheme.apply === "function")',
  '      ? window.DashTheme.apply(SEED) : { ok:false };',
  '    ls.setItem(MARK, res && res.ok ? "applied" : "failed");',
  '  } catch (e) {}',
  '})();'
].join('\n') : '';

// 应用脚本模块的拼接顺序（作用域共享，顺序有意义）
const MODULES = [
  '00-common.js',
  '30-fx.js',
  '31-weather.js',
  '32-almanac.js',
  '33-terms.js',
  '34-calendar.js',
  '35-memo.js',
  '36-theme.js',
  '37-panels.js',
  '38-signature.js',
  '39-colors.js',
  '39-citysearch.js',
  '40-signature-edit.js',
  '41-favloc.js',
  '43-reminder.js',
  '44-quote.js',      /* 每日寄语：须在 34-calendar（festival）之后、90-app 之前 */
  '90-app.js',
  '45-polish.js',     /* v1.9.1 优化层：须在 90-app 之后（启动已完成，可安全包装与增强） */
  '46-theme-schema.js', /* B2：契约白名单（由 contracts/dash-theme/1/schema.json 生成，勿手改） */
  '47-theme-api.js'     /* B2：主题包替换接口，须在 45-polish 之后（用其 Toast 与设置弹层） */
];

const APP = MODULES
  .map(f => '\n/* ============================== src/' + f + ' ============================== */\n' + R('src/' + f))
  .join('\n');

/* 本地凭证文件：若项目根存在 _secrets.env 则合并进 process.env（环境变量优先），
   键名：AMAP_KEY / AMAP_SECURITY_CODE / AMAP_WS_KEY；无文件时按纯环境变量注入 */
try{
  const fs2 = require('fs'), path2 = require('path');
  const sf = path2.join(__dirname, '_secrets.env');
  if (fs2.existsSync(sf)) {
    fs2.readFileSync(sf, 'utf8').split(/\r?\n/).forEach(function(line){
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
      if (m && process.env[m[1]] == null) process.env[m[1]] = m[2];
    });
  }
}catch(e){ /* 凭证文件缺失不阻塞构建 */ }

/* 从环境变量注入高德凭证（替换源码占位符）；未设置则置空 → 模块自动禁用并回退 */
const APP_CODE = APP
  .replace(/__AMAP_KEY__/g, process.env.AMAP_KEY || '')
  .replace(/__AMAP_JSCODE__/g, process.env.AMAP_SECURITY_CODE || '')
  .replace(/__AMAP_WS_KEY__/g, process.env.AMAP_WS_KEY || '')
  .replace(/__AMAP_WS_SIG_SECRET__/g, process.env.AMAP_WS_SIG_SECRET || '')
  /* E1-d：版本号单源 —— 源码只写 __PKG_VERSION__，构建期由 _meta.json 注入 */
  .replace(/__PKG_VERSION__/g, VERSION);

const html = [
  '<!DOCTYPE html>',
  '<html lang="zh-CN">',
  '<head>',
  '<meta charset="UTF-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
  '<title>日历仪表盘 · 实时天气 · 黄历 · 排班</title>',
  '<style>',
  R('src/10-theme.css'),
  R('src/11-layout.css'),
  '\n/* ============================== src/12-polish.css ============================== */\n' + R('src/12-polish.css'),
  '</style>',
  SEED_HEAD,
  R('src/01-pretheme.html'),
  '</head>',
  '<body>',
  R('src/20-markup.html'),
  '<script>',
  R('src/core.js'),
  '</script>',
  '<script>',
  '(function(){',
  '"use strict";',
  APP_CODE,
  SEED_APP,
  '})();',
  '</script>',
  '</body>',
  '</html>',
  ''
].join('\n');

const out = path.isAbsolute(OUT_FILE) ? OUT_FILE : path.join(ROOT, OUT_FILE);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log('✓ 构建完成: v' + VERSION, path.relative(process.cwd(), out), '(', (Buffer.byteLength(html) / 1024).toFixed(1), 'KB )');
if (SEED) console.log('  · 已预置主题包:', SEED.id, '/', SEED.name, '(base ' + SEED.base + ', license ' + SEED.license + ')');
