/* =============================================================================
 * seed-check.js — 预置主题包（--theme）无头验证
 * 用法：node test/seed-check.js [产物路径]
 *
 * 与 validate.js 的分工：
 *   validate.js  跑 __DASH_TEST__ 环境，验证接口与回归（种子被刻意跳过）
 *   本脚本       **不设** __DASH_TEST__，验证「真实打开」时种子是否真把它应用上了
 *
 * 断言：包已持久化 / data-skin 生效 / 令牌与契约派生值一致 / 状态文案正确 /
 *       二次打开不重复写 / 卸载后不复活
 * ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const DIST = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'dist', 'calendar-dashboard-mech.html');

const html = fs.readFileSync(DIST, 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const app = blocks[blocks.length - 1];
/* 前置块（head 种子 / pretheme / core）在 boot() 中按原顺序执行，以贴近真实打开路径 */

let fails = 0;
const chk = (name, cond, extra) => {
  if (!cond) fails++;
  console.log((cond ? '  PASS ' : '  FAIL ') + name + (extra && !cond ? ' → ' + extra : ''));
};

function makeStore() {
  const m = {};
  return {
    _m: m,
    getItem: k => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: k => { delete m[k]; }
  };
}

function makeCtx(store) {
  const grad = { addColorStop() {} };
  const ctx2d = { clearRect(){}, beginPath(){}, arc(){}, fill(){}, moveTo(){}, lineTo(){}, stroke(){}, fillRect(){},
    createRadialGradient(){ return grad; }, set fillStyle(v){}, set strokeStyle(v){}, set lineWidth(v){}, set lineCap(v){} };
  const makeEl = id => ({ id, textContent:'', innerHTML:'', value:'', hidden:false, className:'', width:0, height:0,
    style:{ cssText:'' }, dataset:{}, _l:{},
    addEventListener(t,f){ (this._l[t]=this._l[t]||[]).push(f); }, insertBefore(){}, focus(){},
    querySelectorAll(){ return []; }, querySelector(){ return null; },
    getAttribute(){ return null; }, setAttribute(){}, removeAttribute(){},
    classList:{ contains(){ return false; }, add(){}, remove(){}, toggle(){} }, closest(){ return null; },
    getContext(){ return ctx2d; } });
  const els = {};
  const attrs = {}, vars = {};
  const doc = {
    getElementById: id => (els[id] = els[id] || makeEl(id)),
    createElement: () => makeEl('tmp'),
    querySelector: () => null,
    querySelectorAll: () => [],
    documentElement: {
      setAttribute(k, v) { attrs[k] = v; },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
      removeAttribute(k) { delete attrs[k]; },
      style: { setProperty(k, v) { vars[k] = String(v); }, getPropertyValue(k) { return vars[k] || ''; },
               removeProperty(k) { delete vars[k]; } }
    }
  };
  const sandbox = {
    document: doc, localStorage: store, console,
    navigator: {}, innerWidth: 1440, innerHeight: 900,
    addEventListener() {}, setTimeout, clearTimeout,
    setInterval() { return 0; }, clearInterval() {},
    requestAnimationFrame(cb) { return 1; }, cancelAnimationFrame() {},
    matchMedia() { return { matches:false, addEventListener() {}, addListener() {} }; },
    fetch: () => Promise.reject(new Error('offline')),
    Date, Math, JSON, parseInt, parseFloat, isNaN, String, Number, Array, Object, RegExp, Error
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  return { sandbox, doc, els, attrs, vars };
}

function boot(store) {
  const env = makeCtx(store);
  /* 按真实顺序执行：seed-head → pretheme → core → app（不跳过任何前置块） */
  for (const src of blocks.slice(0, -1)) {
    try { vm.runInContext(src, env.sandbox); } catch (e) {}
  }
  try { vm.runInContext(app, env.sandbox); }
  catch (e) { console.log('  RUNTIME ERROR:', (e && e.stack) || e); process.exit(1); }
  return env;
}

const seedRel = 'test/seed-check.js -> ' + path.relative(ROOT, DIST);
console.log('--- 预置主题包生效验证 ---');
console.log('  产物', seedRel);

/* ① 首次打开：种子应写入持久化并生效 */
const store = makeStore();
const e1 = boot(store);

const savedRaw = store.getItem('dash_theme_pack_v1');
let saved = null;
try { saved = JSON.parse(savedRaw || 'null'); } catch (err) {}

chk('seed 标记写为 applied', store.getItem('dash_theme_seed_v1') === 'applied',
  String(store.getItem('dash_theme_seed_v1')));
chk('主题包已持久化到 dash_theme_pack_v1', !!(saved && saved.pack && saved.pack.id === 'mech-industrial'),
  savedRaw ? savedRaw.slice(0, 60) : 'null');
chk('派生令牌已随包落盘（非空）', !!(saved && saved.tokens && Object.keys(saved.tokens).length >= 20),
  saved && saved.tokens ? String(Object.keys(saved.tokens).length) : '0');
chk('data-skin 已标记为包 id', e1.attrs['data-skin'] === 'mech-industrial', String(e1.attrs['data-skin']));
chk('明暗已对齐到包 base（dark）', e1.attrs['data-theme'] === 'dark', String(e1.attrs['data-theme']));

/* bg #141210 走基础层 --bg（hex），色板 14 键才用 --c-*-rgb */
const bgHex = e1.vars['--bg'];
chk('--bg 与包内 bg 一致（#141210）', bgHex === '#141210', String(bgHex));
chk('--c-gold-rgb 已注入（警示琥珀）', e1.vars['--c-gold-rgb'] === '235,161,51', String(e1.vars['--c-gold-rgb']));
chk('--c-panel-rgb 已按 bg 派生', /^\d+,\d+,\d+$/.test(String(e1.vars['--c-panel-rgb'])), String(e1.vars['--c-panel-rgb']));

const stateTxt = (e1.els['themePackState'] && e1.els['themePackState'].textContent) || '';
chk('设置弹层状态行显示「机甲工业态」', stateTxt.indexOf('机甲工业态') >= 0, stateTxt);
chk('状态行未标记暂停', stateTxt.indexOf('暂停') < 0, stateTxt);

/* ② 再次打开：已有标记与包，不应重复写种子（模拟刷新） */
const before = store.getItem('dash_theme_pack_v1');
const e2 = boot(store);
if (process.env.SEED_DEBUG) console.log('  [debug] e2 attrs =', JSON.stringify(e2.attrs), '| keys =', Object.keys(store._m).join(','));
chk('二次打开仍保持已应用', e2.attrs['data-skin'] === 'mech-industrial', String(e2.attrs['data-skin']));
chk('二次打开未覆盖新持久化内容', store.getItem('dash_theme_pack_v1') === before);

/* ③ 卸载后重开：标记仍在，种子不复活 */
store.removeItem('dash_theme_pack_v1');
const e3 = boot(store);
chk('卸载后重开不被种子复活', e3.attrs['data-skin'] === undefined || e3.attrs['data-skin'] === null,
  String(e3.attrs['data-skin']));
chk('卸载后状态回到基线', !store.getItem('dash_theme_pack_v1'));

console.log(fails === 0 ? '\n✓ 预置主题包验证通过' : '\n✗ 失败 ' + fails + ' 项');
process.exit(fails === 0 ? 0 : 1);
