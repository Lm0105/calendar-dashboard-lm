/* =============================================================================
 * validate.js — 无头回归校验（模拟 DOM，无浏览器）
 * 用法：node test/validate.js
 * 校验：构建产物 dist/calendar-dashboard.html 的应用脚本能否正常跑完整轮渲染
 * ========================================================================== */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'calendar-dashboard.html');
const PKG_VERSION = require(path.join(ROOT, '_meta.json')).version;
/* E3-a：测试时间口径必须与页面一致（bjNow = now+8h），禁止裸用 Date.now() */
const _time = require(path.join(__dirname, '_time.js'));
_time.applyFrozenClock();   /* DASH_BJ_TS 存在时，页面与期望值同时冻结 */
const bjTs = _time.bjTs;
const realTs = _time.realTs;

global.__DASH_TEST__ = true;
require(path.join(ROOT, 'src', 'core.js')); // 提供 window.LC

const grad = { addColorStop() {} };
const ctx = { clearRect(){}, beginPath(){}, arc(){}, fill(){}, moveTo(){}, lineTo(){}, stroke(){}, fillRect(){},
  createRadialGradient(){ return grad; }, set fillStyle(v){}, set strokeStyle(v){}, set lineWidth(v){}, set lineCap(v){} };
function makeEl(id){
  return { id, textContent:'', innerHTML:'', value:'', hidden:false, className:'', width:0, height:0,
    style:{ cssText:'' }, dataset:{}, _l:{},
    addEventListener(t,f){ (this._l[t]=this._l[t]||[]).push(f); }, insertBefore(){}, focus(){},
    querySelectorAll(){ return []; }, querySelector(){ return null; }, getAttribute(){ return null; }, setAttribute(){},
    classList:{ contains(){ return false; }, add(){}, remove(){}, toggle(){} }, closest(){ return null; },
    getContext(){ return ctx; } };
}
const doc = { _els:{}, getElementById: id => (doc._els[id] = doc._els[id] || makeEl(id)),
  createElement: () => makeEl('tmp'), querySelector: () => null, querySelectorAll: () => [],
  documentElement: (function(){
    const attrs = {}, vars = {};
    return {
      _a:attrs,
      _vars:vars,          /* E2-b：供「写入变量 → 消费点」覆盖率断言读取 */
      setAttribute(k, v){ attrs[k] = v; },
      getAttribute(k){ return attrs[k]; },
      removeAttribute(k){ delete attrs[k]; },
      /* B2：令牌读写需要真实可用的 style，否则「应用 → 回滚」无法验证 */
      style:{ setProperty(k, v){ vars[k] = v; }, getPropertyValue(k){ return vars[k] || ''; },
              removeProperty(k){ delete vars[k]; } }
    };
  })() };
global.window = globalThis;
global.innerWidth = 1440; global.innerHeight = 900;
global.addEventListener = function(){};
let rafQ = [];
global.requestAnimationFrame = cb => { rafQ.push(cb); return rafQ.length; };
function pump(t){ const q = rafQ; rafQ = []; q.forEach(cb => cb(t)); }
global.setInterval = function(){ return 0; };
global.navigator = {};
global.document = doc;
global.fetch = () => Promise.reject(new Error('offline')); // 走离线兜底分支

const html = fs.readFileSync(DIST, 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const app = blocks[blocks.length - 1]; // 最后一个 script 块 = 应用脚本

const E = id => doc.getElementById(id);
const g = id => { const e = E(id); return e.innerHTML || e.textContent || e.value; };
const fire = (id, t, ev) => (E(id)._l[t] || []).forEach(f => f(ev || {}));
const mkCell = d => ({ classList:{ contains(){ return false; } }, getAttribute(){ return String(d); } });
const hasBadge = d => new RegExp('data-day=\"' + d + '\">[^<]*<span class=\"sh-badge').test(g('calGrid').replace(/\n/g, ''));
let fails = 0;
const chk = (name, cond, detail) => { if (!cond) fails++; console.log((cond ? '  PASS ' : '  FAIL ') + name + (!cond && detail ? '  → ' + detail : '')); };

try { eval(app); } catch (e) { console.log('RUNTIME ERROR:', (e && e.stack) || e); process.exit(1); }

setTimeout(() => {
  console.log('--- 基础渲染（期望值由历法内核实时推导，勿写死日期）---');
  /* 反脆弱：农历/干支/节气随「运行当日」变化，期望值必须由 LC.fullInfo 现算 */
  const INF = window.LC.fullInfo(bjTs());
  const expLunar = INF.lunar.monthCn + INF.lunar.dayCn;
  const expGZ = INF.gz.year + '年 · ' + INF.gz.month + '月';
  const expTerm = INF.term.cur.name;
  chk('时钟显示北京时间', /^\d\d:\d\d/.test(g('clock').replace(/<[^>]+>/g, '')));
  chk('农历与内核一致（' + expLunar + '）', g('lunarBig') === expLunar, '实际「' + g('lunarBig') + '」');
  chk('干支与内核一致（' + expGZ + '）', g('almanacGZ') === expGZ);
  chk('当前节气与内核一致（' + expTerm + '）', g('termCur') === expTerm);
  chk('日历默认显示当前月份（' + INF.solar.y + '年' + INF.solar.m + '月）', g('calTitle') === INF.solar.y + '年' + INF.solar.m + '月');
  chk('全年节气列表 24 项', (g('termList').match(/class="tl/g) || []).length === 24);
  chk('节气列表高亮当前节气', new RegExp('class="tl cur"><span>' + expTerm).test(g('termList')));
  /* 口径铁律：节气按「日」归属——交节当天 0 点起即显示该节气（寒露 10/8 14:28 交节，当天清晨即应显示「寒露」） */
  const _hl = window.LC.termEpochBJ(2026, 18); // 寒露
  chk('节气按天口径：交节当日清晨即显示该节气', window.LC.fullInfo(_hl - 12 * 3600000).term.cur.name === '寒露');
  chk('主题已设置', !!doc.documentElement.getAttribute('data-theme'));
  console.log('--- 结构 / 无障碍（A6 B2 C5 C6）---');
  chk('图标 sprite 已内联', /id="ic-sprite"/.test(html));
  chk('面板 data-panel 标记', /data-panel="weather"/.test(html) && /data-panel="terms"/.test(html));
  chk('日历 role=gridcell', /role="gridcell"/.test(g('calGrid')));
  chk('日期格含农历 tooltip', /title="[^"]*农历/.test(g('calGrid')));
  chk('天气图标已 SVG 化', /<use href="#ic-/.test(g('wIcon')));

  console.log('--- 城市检索 / 定位区县 / 常用位置 ---');
  chk('城市检索模块已内置（高德）', /function amapSearchCity/.test(html) && /webapi\.amap\.com\/maps/.test(html));
  chk('保留 open-meteo 检索回退', /function searchCityRemote/.test(html));
  chk('反向地理支持区县级（高德 Geocoder）', /amapReverseGeo/.test(html) && /AMap\.Geocoder/.test(html));
  chk('A 案归一化：resolvePlace + placeByName', /function resolvePlace/.test(html) && /function placeByName/.test(html));
  chk('选点统一走 placePick 归一', /function placePick/.test(html));
  chk('常用位置容器 #locFavs 已内置', /id="locFavs"/.test(html));
  chk('常用位置模块已内置', /function renderFavs/.test(html) && /dash_fav_v1/.test(html));

  console.log('--- 手写签名（v1.3.2 独立模块）---');
  chk('markup 含签名容器 #signBlock', /id="signBlock"/.test(html));
  chk('签名块渲染出签名内容', /class="sign-(img|svg|text|photo)"/.test(g('signBlock')));
  chk('签名墨色令牌 --sign-ink 已定义', /--sign-ink:/.test(html));

  console.log('--- 班次视觉（v1.2.2 A 案：只留描边徽章）---');
  const flat = html.replace(/\s+/g, ' ');
  chk('已移除整格班次底色/彩色边框', !/\.cal-cell\.c-[a-z]+:not\(\.today\)\{background/.test(flat));
  chk('徽章扁平化（无投影）', /\.sh-badge\{[^}]*box-shadow:none/.test(flat));
  chk('徽章描边用 --sc-ink', /\.sh-badge\{[^}]*border:1px solid var\(--sc-ink\)/.test(flat));
  chk('--sh-*-ink 三色令牌齐全', ['zao', 'wan', 'xiu'].every(k => new RegExp('--sh-' + k + '-ink:').test(flat)));
  chk('浅色主题已覆盖班次 ink', /html\[data-theme="light"\]\{[^}]*--sh-zao-ink:/.test(flat));

  console.log('--- 排班（防误触 + 录入 + 撤销）---');
  chk('默认收起', E('shiftBody').hidden === true);
  fire('calGrid', 'click', { target:{ closest(){ return mkCell(20); } } });
  chk('未展开点格无效', !hasBadge(20));
  fire('shiftHead', 'click');
  chk('展开后生效', E('shiftBody').hidden === false);
  fire('calGrid', 'click', { target:{ closest(){ return mkCell(20); } } });
  fire('calGrid', 'click', { target:{ closest(){ return mkCell(20); } } });
  chk('手动点两次→晚', /data-day=\"20\">[^<]*<span class=\"sh-badge[^>]*>晚/.test(g('calGrid')));
  const stat = () => g('shiftStat').replace(/<[^>]+>/g, ' ');
  /* 反脆弱：批量区间跟随「当前视图月」，勿写死年月（否则日期一变即假失败） */
  const YM = INF.solar.y + '-' + String(INF.solar.m).padStart(2, '0');
  E('sbStart').value = YM + '-01'; E('sbEnd').value = YM + '-16'; E('sbSeq').value = '早早晚休休';
  fire('sbApply', 'click');
  chk('批量序列写入', /早\s+7/.test(stat()) && /晚\s+4/.test(stat()));
  fire('sbClear', 'click');
  chk('清空区间', /早\s+0/.test(stat()));
  fire('shiftHead', 'click');
  fire('calGrid', 'click', { target:{ closest(){ return mkCell(22); } } });
  chk('收起后重新锁定', !hasBadge(22));
  chk('C4 出勤统计', /出勤/.test(stat()));
  fire('shiftHead', 'click');
  fire('calGrid', 'click', { target:{ closest(){ return mkCell(22); } } });
  chk('B2 设班次=早', /data-day=\"22\">[^<]*<span class=\"sh-badge[^>]*>早/.test(g('calGrid')));
  fire('undoBtn', 'click');
  chk('B1 撤销栈还原', !hasBadge(22));

  console.log('--- 备忘 / 导航 / 粒子 / 面板 ---');
  E('memoInput').value = '测试备忘'; fire('memoAdd', 'click');
  chk('备忘新增', /1 \/ 1/.test(g('memoCount')));
  /* v1.18.0：按日期分组折叠 */
  chk('备忘按日期分组头渲染', /data-day="/.test(g('memoList')));
  chk('组头含日期标签与计数', /memo-date-tx/.test(g('memoList')) && /memo-date-n/.test(g('memoList')));
  const hdTarget = { target:{ closest(sel){ return sel === '.memo-date' ? { getAttribute(){ return g('memoList').match(/data-day="([^"]*)"/)[1]; } } : null; } } };
  fire('memoList', 'click', hdTarget);
  chk('组头点击折叠', /memo-date closed/.test(g('memoList')) && !/class="memo-item/.test(g('memoList')));
  fire('memoList', 'click', hdTarget);
  chk('组头再点展开', /class="memo-item/.test(g('memoList')) && !/memo-date closed/.test(g('memoList')));
  /* v1.21.0：主按键 ⋯ 操作行（沿用排班管理思路：置顶/子任务/备注/每日/删除收进行内） */
  const MID = window.__API.memo()[0].id;
  const mgT = () => ({ target:{ getAttribute(){ return null; }, closest(sel){
    if(sel === '.memo-date') return null;
    if(sel === '.mg') return {};
    if(sel === '.memo-item') return { getAttribute(){ return MID; } };
    return null;
  } } });
  const opT = opName => ({ target:{ getAttribute(){ return null; }, closest(sel){
    if(sel === '.memo-date' || sel === '.rm' || sel === '.mg' || sel === '.sub-row') return null;
    if(sel === '.op') return { classList:{ contains(c){ return c === opName; } } };
    if(sel === '.memo-item') return { getAttribute(){ return MID; } };
    return null;
  } } });
  chk('主按键 ⋯ 渲染', /class="mg"/.test(g('memoList')));
  fire('memoList', 'click', mgT());
  chk('⋯ 打开操作行（置顶/子任务/备注/每日/删除齐备）',
    /class="memo-ops"/.test(g('memoList')) && /class="op pn/.test(g('memoList')) &&
    /class="op st/.test(g('memoList')) && /class="op nt/.test(g('memoList')) &&
    /class="op rp/.test(g('memoList')) && /class="op dl"/.test(g('memoList')));
  /* v1.19.0：事项进度备注（经操作行） */
  fire('memoList', 'click', opT('nt'));
  chk('✎ 打开行内备注编辑器', /class="note-in"/.test(g('memoList')) && /note-ok/.test(g('memoList')));
  E('noteInput').value = '已初核待反馈';
  fire('memoList', 'click', { target:{ getAttribute(){ return 'note-ok'; }, closest(sel){
    return sel === '.memo-item' ? { getAttribute(){ return MID; } } : null;
  } } });
  chk('备注保存落盘并显示', window.__API.memo()[0].note === '已初核待反馈' && /class="memo-note-tx"/.test(g('memoList')));
  fire('memoList', 'click', opT('nt'));
  chk('备注可再编辑（含「清」除按钮）', /class="note-in"/.test(g('memoList')) && /note-rm/.test(g('memoList')));
  fire('memoList', 'click', { target:{ getAttribute(){ return 'note-rm'; }, closest(sel){
    return sel === '.memo-item' ? { getAttribute(){ return MID; } } : null;
  } } });
  chk('备注清除', !window.__API.memo()[0].note && !/class="memo-note-tx"/.test(g('memoList')));
  /* v1.20.0：子任务 / 每日重复 / 置顶 / 统计 / 拖拽；搜索 UI 已撤，走预留接口 memoSetFilter */
  chk('搜索栏已撤 + 预留接口就位', !/id="memoSearch"/.test(html) && /memoSetFilter/.test(html) && /id="memoStats"/.test(html));
  window.__API.memoSetFilter('zzz无此事项', false);
  chk('搜索无结果显示空态', /没有符合条件/.test(g('memoList')));
  window.__API.memoSetFilter('测试', false);
  chk('搜索命中过滤', /class="memo-item/.test(g('memoList')));
  chk('完成统计渲染', /本周完成/.test(E('memoStats').textContent));
  /* 子任务：开面板 → 添加 → 勾选 → 删 */
  fire('memoList', 'click', opT('st'));
  chk('子任务面板开启', /class="sub-in"/.test(g('memoList')));
  E('subInput').value = '第一步';
  fire('memoList', 'click', { target:{ getAttribute(){ return 'sub-add'; }, closest(sel){
    return sel === '.memo-item' ? { getAttribute(){ return MID; } } : null;
  } } });
  const SUBS = window.__API.memo()[0].subs || [];
  chk('子任务添加 + 进度条渲染', SUBS.length === 1 && /sub-prog/.test(g('memoList')));
  const SID = SUBS[0] && SUBS[0].id;
  fire('memoList', 'click', { target:{ getAttribute(){ return null; }, classList:{ contains(c){ return c === 'scb'; } }, closest(sel){
    if(sel === '.sub-row') return { getAttribute(){ return SID; } };
    if(sel === '.memo-item') return { getAttribute(){ return MID; } };
    return null;
  } } });
  chk('子任务勾选进度 100%', (window.__API.memo()[0].subs[0] || {}).done === true && /width:100%/.test(g('memoList')));
  fire('memoList', 'click', { target:{ getAttribute(){ return 'sub-del'; }, closest(sel){
    if(sel === '.sub-row' || sel === '.sdl') return { getAttribute(){ return SID; } };
    if(sel === '.memo-item') return { getAttribute(){ return MID; } };
    return null;
  } } });
  chk('子任务删除', !(window.__API.memo()[0].subs || []).length);
  /* 每日重复：标记 → 人为造昨日 doneAt → 重渲染自动复位 */
  fire('memoList', 'click', opT('rp'));
  chk('每日重复标记', window.__API.memo()[0].repeat === 'daily' && /rp-flag/.test(g('memoList')));
  const REP = window.__API.memo()[0];
  REP.done = true; REP.doneAt = realTs(-90000000);   /* ~25h 前 */
  window.__API.memoSetFilter('测试', false);          /* 触发重渲染 → 跨日复位 */
  chk('过期每日待办自动复位', window.__API.memo()[0].done === false && window.__API.memo()[0].repeat === 'daily');
  /* 置顶：入置顶组 → 取消 */
  fire('memoList', 'click', opT('pn'));
  chk('置顶组渲染', window.__API.memo()[0].pin === true && /置顶/.test(g('memoList')));
  fire('memoList', 'click', opT('pn'));
  chk('取消置顶', !window.__API.memo()[0].pin);
  /* 拖拽：标记结构与监听静态确认（运行时 DnD 无头环境不可模拟） */
  chk('条目可拖拽 + 拖拽监听已注入', /draggable="true"/.test(g('memoList')) && /dragstart/.test(html));
  chk('备忘列表滚动模式（grow 上限 420px）', /max-height:420px/.test(html));
  /* 还原默认视图，避免影响后续断言 */
  window.__API.memoSetFilter('', false);
  fire('memoList', 'click', opT('rp'));   /* 取消每日重复 */
  fire('memoList', 'click', mgT());       /* 收起操作行 */
  chk('视图状态还原', !window.__API.memo()[0].repeat && !/memo-ops/.test(g('memoList')));
  fire('calNext', 'click');
  const NX = INF.solar.m === 12 ? { y: INF.solar.y + 1, m: 1 } : { y: INF.solar.y, m: INF.solar.m + 1 };
  chk('下月导航 = ' + NX.m + '月', g('calTitle') === NX.y + '年' + NX.m + '月' && /data-day=\"1\"/.test(g('calGrid')));
  let ferr = 0;
  [[0],[2],[3],[45],[51],[61],[71],[75],[80],[95]].forEach(([c]) => {
    try { window.__FX.setWeather(c, false); for (let i = 0; i < 3; i++) pump(100 + i * 16.7); } catch (e) { ferr++; }
  });
  chk('10 个天气粒子分支渲染', ferr === 0);
  let cferr = 0;
  try { fire('cfgToggle', 'click'); fire('cfgList', 'click', { target:{ getAttribute(){ return 'toggle'; }, closest(){ return { getAttribute(){ return 'weather'; } }; }, classList:{ contains(){ return false; } } } }); } catch (e) { cferr++; }
  chk('C6 面板设置交互不报错', cferr === 0);

  console.log('--- 备忘定时提醒（v1.8.0 · 43-reminder.js）---');
  /* 防回归：build.js 若漏注册该模块，36 项历史断言全绿但提醒功能会静默丢失 */
  chk('提醒模块已拼入产物', /src\/43-reminder\.js/.test(html) && /function checkReminders/.test(html));
  chk('提醒浮层/时间弹层标记齐备', ['remStack','rmPop','rmDay0','rmDay1','rmDate','rmTime','rmClear','rmOk']
    .every(id => new RegExp('id="' + id + '"').test(html)));
  chk('钟形图标 ic-bell 已入 sprite', /id="ic-bell"/.test(html));
  chk('提醒样式已注入', /\.rm-stack\{/.test(html) && /\.rm-pop\{/.test(html));
  chk('备忘条目渲染出提醒按钮', /class="rm rm-/.test(g('memoList')));
  let remErr = 0, firedCard = false, acked = false;
  try {
    const remList = window.__API.memo();
    /* 造一条「已过期但未触发」的提醒，模拟关机/关页期间的漏提醒 */
    remList.push({ id:'test-rem-1', text:'到点测试备忘', done:false,
                   remindAt: realTs(-120000), fired:false, ack:false });
    window.__API.remCheck();
    firedCard = /到点测试备忘/.test(g('remStack')) && /class="rm-card/.test(g('remStack'));
    fire('remStack', 'click', { target: {
      closest(sel){
        if(sel === '.rm-know') return {};
        if(sel === '.rm-card') return { getAttribute(){ return 'test-rem-1'; } };
        return null;
      }
    } });
    acked = !/到点测试备忘/.test(g('remStack')) && E('remStack').hidden === true;
  } catch (e) { remErr++; }
  chk('过期提醒补提 → 浮层常驻（不自动熄灭）', firedCard && remErr === 0, remErr ? '运行抛错' : '');
  chk('「知道了」确认后浮层收起', acked && remErr === 0, remErr ? '运行抛错' : '');

  console.log('--- v1.9.2 优化层（交互 / UI / 可访问性防回归）---');
  /* 与提醒模块同理：build.js 若漏注册优化层，历史断言会全绿但优化成果静默丢失 */
  chk('优化层 CSS 与 JS 均已拼入产物', /src\/12-polish\.css/.test(html) && /src\/45-polish\.js/.test(html));
  const PH = window.__API.polish;
  chk('优化层测试钩子可用且版本与包一致（v' + PKG_VERSION + '）', !!PH && PH.version() === PKG_VERSION);
  chk('v1.9.1 摘要条 DOM 已彻底移除',
    !/id="summaryBar"/.test(html) && !/class="summary-bar"/.test(html) &&
    !/id="sb(Date|Weather|Shift|Term)"/.test(html));
  chk('摘要条样式 / 同步逻辑 / 轮询无残留',
    !/\.summary-bar\{/.test(html) && !/\.sb-kpi\{/.test(html) &&
    !/polishSyncSummary/.test(html) && !/setInterval\(polishSyncSummary/.test(html));
  chk('N9 天气失败重试迁移到天气面板（默认隐藏）',
    /id="wRetry"[^>]*hidden/.test(html) && /\.w-retry\[hidden\]\{display:none\}/.test(html) &&
    /polishWeatherWatch/.test(html) && typeof PH.weatherWatch === 'function');
  PH.weatherWatch();
  chk('天气巡检按 wTemp 状态切换重试按钮',
    (function(){ var t=g('wTemp'); var ok=!!t && t!=='--';
      return ok ? E('wRetry').hidden === true : E('wRetry').hidden === false; })());
  chk('N5 统一通知宿主：1 polite + 1 assertive',
    /id="liveRegion"[^>]*aria-live="polite"/.test(html) && /id="alertRegion"[^>]*aria-live="assertive"/.test(html));
  chk('命令面板 / Toast 容器齐备', ['cmdPalette','cmdInput','cmdList','toastHost']
    .every(id => new RegExp('id="' + id + '"').test(html)));
  chk('P2-4 辅助文本令牌提到 11px（后加载覆盖 10px）',
    /--fs-2xs:11px/.test(html) && html.indexOf('--fs-2xs:11px') > html.indexOf('--fs-2xs:10px'));
  chk('N7 减少动效停用无限动画（非压缩时长）', /animation-name:none\s*!important/.test(html));
  chk('P1-3 设置 / 签名弹层统一 fixed 定位', /\.cfg-pop,\.sign-pop\{[\s\S]{0,160}position:fixed/.test(html));
  chk('P1-8 / N4 提醒浮层移至右下避让焦点', /\.rm-stack\{[\s\S]{0,140}bottom:18px/.test(html));
  chk('P1-1 排班入口为原生 button 且带 aria-expanded',
    /<button[^>]*id="shiftHead"[^>]*aria-expanded=/.test(html));
  chk('P1-5 删除入口为 button 且默认常驻可见',
    /class="op dl" aria-label="删除备忘"/.test(html) && /\.memo-item \.dl\{\s*opacity:\.55/.test(html));
  chk('P2-3 中文标题去 uppercase 并收紧字距',
    /\.panel-h,\.cfg-sec\{letter-spacing:1px;text-transform:none\}/.test(html));
  const DK = PH.dataKeys();
  chk('P0-3 / B2-3 导出键 10 项（含面板 / 常用位置 / 主题包）',
    DK.length === 10 && DK.indexOf('dash_panels_v1') >= 0 && DK.indexOf('dash_fav_v1') >= 0 &&
    DK.indexOf('dash_theme_pack_v1') >= 0);
  chk('N1 命令面板注册 8 条命令', PH.cmds().length === 8 && /Ctrl\+K/.test(PH.help()));
  chk('P3-1 时钟轮询由 250ms 降至 1000ms', /setInterval\(tick,\s*1000\)/.test(html));
  chk('N9 天气失败态提供重试入口', /id="wRetry"/.test(html) && /loadWeather/.test(html));
  let delErr = 0, delOk = false, undoneOk = false;
  try {
    const before = window.__API.memo().length, first = window.__API.memo()[0];
    PH.deleteAt(0);
    delOk = window.__API.memo().length === before - 1 && PH.state().undo === true && /撤销/.test(g('toastHost'));
    PH.undoDelete();
    undoneOk = window.__API.memo().length === before && window.__API.memo()[0] === first && PH.state().undo === false;
  } catch (e) { delErr++; }
  chk('P1-5 真实链路：删除 → Toast 撤销 → 数据完整恢复', delOk && undoneOk && delErr === 0);
  let cmdErr = 0, cmdOk = false, cmdClosed = false;
  try {
    PH.cmdToggle(true);
    cmdOk = PH.state().cmdOpen === true && (g('cmdList').match(/class="cmd-item/g) || []).length === 8;
    PH.escape();
    cmdClosed = PH.state().cmdOpen === false;
  } catch (e) { cmdErr++; }
  chk('N1 真实链路：命令面板开合 + 8 条命令渲染', cmdOk && cmdClosed && cmdErr === 0);

  console.log('--- v1.9.2 B1 令牌化（可替换主题色板防回归）---');
  /* 组件层不得再出现硬编码 rgba；10-theme.css 的 --xxx: 定义行属「唯一来源」，例外 */
  const cssBlock = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
  const cssHard = cssBlock.split('\n').filter(l =>
    /rgba\(\d+,\d+,\d+,/.test(l) && !/^\s*--[a-z0-9-]+\s*:/i.test(l) && !/^\s*\/\*/.test(l));
  chk('B1-1 组件层零硬编码 rgba（令牌定义区除外）', cssHard.length === 0);
  const COMPONENT_TOKENS = ['gold','blue','teal','red','warm','teal-deep','panel','panel-solid',
    'panel-light','panel-light-solid','shadow','shadow-light','neutral','on-accent'];
  chk('B1-2 14 个组件色板令牌齐全',
    COMPONENT_TOKENS.every(k => cssBlock.indexOf('--c-' + k + '-rgb:') >= 0));
  const FX_TOKENS = ['rain','flash','snow','fog','cloud-night','cloud-day','star-night','star-day'];
  chk('B1-3 8 个粒子色板令牌 dark / light 双份',
    FX_TOKENS.every(k => (cssBlock.split('--fx-' + k + '-rgb:').length - 1) === 2));
  chk('B1-4 组件颜色一律经 rgba(var(--c-*-rgb), α) 引用', /rgba\(var\(--c-[a-z-]+-rgb\),/.test(cssBlock));
  chk('B1-5 Canvas 粒子色板经 CSSOM 读取（非拼接硬编码）',
    /--fx-rain-rgb/.test(app) && /getComputedStyle/.test(app) && /FX_KEYS/.test(app));
  const FXH = window.__FX;
  chk('B1-6 FX.palette() 钩子在无 CSSOM 环境可降级回退',
    !!FXH && typeof FXH.palette === 'function' && /^\d{1,3},\d{1,3},\d{1,3}$/.test(FXH.palette().rain));
  if (FXH && typeof FXH.setTheme === 'function') {
    FXH.setTheme(true);
    const lightRain = FXH.palette().rain;
    FXH.setTheme(false);
    chk('B1-7 主题切换后色板按 light / dark 重读', lightRain === '122,116,104' && FXH.palette().rain === '170,208,246');
  } else chk('B1-7 主题切换后色板按 light / dark 重读', false);

  console.log('--- v1.10.0 B2 主题替换接口（dash-theme/1 契约落地）---');
  const TH = window.__API.theme;
  const dashApi = (html.match(/window\.DashTheme\s*=\s*\{[\s\S]{0,260}?\};/) || [''])[0];
  chk('B2-1 契约白名单与接口模块已拼入产物，且只暴露契约四方法',
    /src\/46-theme-schema\.js/.test(html) && /src\/47-theme-api\.js/.test(html) &&
    ['apply', 'list', 'remove', 'reset'].every(k => new RegExp('\\b' + k + '\\s*:').test(dashApi)) &&
    Object.keys(window.DashTheme).sort().join(',') === 'apply,list,remove,reset',
    Object.keys(window.DashTheme).join(','));
  chk('B2-2 内嵌白名单标注唯一真源与 sha256',
    /contracts\/dash-theme\/1\/schema\.json/.test(html) && /THEME_SCHEMA_SHA256\s*=\s*'[0-9a-f]{64}'/.test(html));
  const headHtml = html.split('</head>')[0];
  chk('B2-4 前置注入按 base 预算主题包令牌（防 FOUC）',
    /dash_theme_pack_v1/.test(headHtml) && /data-skin/.test(headHtml) && /pack\.base===eff/.test(headHtml));
  chk('B2-5 装饰层与设置弹层「主题包」入口齐备',
    ['themeDecor', 'themePackState', 'themePackMeta', 'themePackImport', 'themePackRemove', 'themeFile']
      .every(id => new RegExp('id="' + id + '"').test(html)));

  /* 自足夹具：不依赖 contracts/ 目录，打包态也能跑 */
  const COLORS = { bg:'#0a0d13', bg2:'#0d1119', txt:'#e7eaf1', dim:'#8b93a6', dim2:'#7a8396',
    gold:'#d9a441', blue:'#5aa9e6', teal:'#4fd1c5', red:'#e06c75', green:'#7ec699', violet:'#9d8cf5' };
  const mkPack = () => ({ schema:'dash-theme/1', id:'demo-skin', name:'演示皮肤', version:'1.0.0',
    license:'personal-use-only', attribution:[{ source:'self', note:'测试夹具，纯自建' }],
    base:'dark', tokens:{ colors:Object.assign({}, COLORS) },
    a11y:{ contrastChecked:true, minBodyRatio:4.5 } });

  const rMin = TH.validate(mkPack());
  chk('B2-6 合法最小包通过运行时校验', rMin.ok === true, JSON.stringify((rMin.errors || []).slice(0, 2)));

  const rejects = [
    ['license 为空', p => { p.license = ''; }, 'E010'],
    ['标识含商标词', p => { p.id = 'titanfall-hud'; }, 'E017'],
    ['decor 选择器越界', p => { p.decor = { css:'body{opacity:.2}' }; }, 'E035'],
    ['正文对比度不足', p => { p.tokens.colors.txt = '#0a0d13'; }, 'E054'],
    ['decor.svg 含脚本标签', p => { p.decor = { svg:[{ id:'x1', viewBox:'0 0 10 10', markup:'<script>x</script>' }] }; }, 'E042'],
  ];
  const rejFail = rejects.filter(([, mut, code]) => {
    const p = mkPack(); mut(p);
    const r = TH.validate(p);
    return !(r.ok === false && r.errors.some(e => e.code === code));
  }).map(([n]) => n);
  chk('B2-7 五类非法包被拒且命中预期错误码', rejFail.length === 0, rejFail.join(' / '));

  /* 派生表对拍：独立实现 mix/lighten/darken 作 oracle，不引用被测代码 */
  const hex = h => { const s = String(h).replace('#', ''); return [0, 2, 4].map(i => parseInt(s.substr(i, 2), 16)); };
  const hx = (r, g, b) => '#' + [r, g, b].map(x => ('0' + Math.round(Math.max(0, Math.min(255, x))).toString(16)).slice(-2)).join('');
  const mx = (a, b, t) => { const A = hex(a), B = hex(b); return hx(A[0] + (B[0]-A[0])*t, A[1] + (B[1]-A[1])*t, A[2] + (B[2]-A[2])*t); };
  const trip = h => hex(h).join(',');

  const pFull = mkPack();
  pFull.tokens.palette = { gold:'#e2b45c', blue:'#4fc3f7', teal:'#35d6c0', red:'#ff6b6b',
    warm:'#9a6a1e', tealDeep:'#0b6e63', panel:'#101a2b', panelSolid:'#16243a',
    panelLight:'#f6f8fc', panelLightSolid:'#ffffff', shadow:'#000000', shadowLight:'#5a4a2e',
    neutral:'#666666', onAccent:'#05080f' };
  pFull.tokens.fx = { rain:'#8fc4f7', flash:'#d5e8ff', snow:'#eef6ff', fog:'#b8cbe0',
    cloudNight:'#6d86ac', cloudDay:'#a8bed8', starNight:'#eef6ff', starDay:'#ffe9ac' };
  const D8 = TH.derive(pFull);
  const exp8 = {
    '--c-gold-rgb':trip('#e2b45c'), '--c-blue-rgb':trip('#4fc3f7'), '--c-teal-rgb':trip('#35d6c0'),
    '--c-red-rgb':trip('#ff6b6b'), '--c-warm-rgb':trip('#9a6a1e'), '--c-teal-deep-rgb':trip('#0b6e63'),
    '--c-panel-rgb':trip('#101a2b'), '--c-panel-solid-rgb':trip('#16243a'),
    '--c-panel-light-rgb':trip('#f6f8fc'), '--c-panel-light-solid-rgb':trip('#ffffff'),
    '--c-shadow-rgb':trip('#000000'), '--c-shadow-light-rgb':trip('#5a4a2e'),
    '--c-neutral-rgb':trip('#666666'), '--c-on-accent-rgb':trip('#05080f'),
    '--fx-rain-rgb':trip('#8fc4f7'), '--fx-flash-rgb':trip('#d5e8ff'), '--fx-snow-rgb':trip('#eef6ff'),
    '--fx-fog-rgb':trip('#b8cbe0'), '--fx-cloud-night-rgb':trip('#6d86ac'), '--fx-cloud-day-rgb':trip('#a8bed8'),
    '--fx-star-night-rgb':trip('#eef6ff'), '--fx-star-day-rgb':trip('#ffe9ac'),
  };
  const wrong8 = Object.keys(exp8).filter(k => D8[k] !== exp8[k]);
  chk('B2-8 派生表：14 色板 + 8 粒子 = 22 个 RGB 令牌逐值一致',
    Object.keys(exp8).length === 22 && wrong8.length === 0,
    wrong8.map(k => k + '=' + D8[k] + '≠' + exp8[k]).join('; '));

  const D9 = TH.derive(mkPack());
  const exp9 = {
    '--gold2': mx(COLORS.gold, '#ffffff', 0.12),
    '--c-warm-rgb': trip(mx(COLORS.gold, '#000000', 0.25)),
    '--c-teal-deep-rgb': trip(mx(COLORS.teal, '#000000', 0.40)),
    '--c-panel-rgb': trip(mx(COLORS.bg, '#ffffff', 0.08)),
    '--c-panel-solid-rgb': trip(mx(COLORS.bg, '#ffffff', 0.12)),
    '--c-shadow-light-rgb': trip(mx(COLORS.gold, '#000000', 0.40)),
    '--c-on-accent-rgb': trip(COLORS.bg),
    '--c-shadow-rgb': '0,0,0',
    '--c-neutral-rgb': '102,102,102',
    '--sign-ink': COLORS.txt,
    '--good-tint': 'rgba(' + trip(COLORS.green) + ',.14)',
    '--panel': 'rgba(' + trip(mx(COLORS.bg, '#ffffff', 0.08)) + ',.5)',
  };
  const wrong9 = Object.keys(exp9).filter(k => D9[k] !== exp9[k]);
  chk('B2-9 缺省键按契约 §4 确定性派生（含 --panel 同源映射）',
    wrong9.length === 0, wrong9.map(k => k + '=' + D9[k] + '≠' + exp9[k]).join('; '));

  const pBad = mkPack(); pBad.license = '';
  const rBad = window.DashTheme.apply(pBad);
  chk('B2-10 事务性：非法包不写状态、不留半套皮肤',
    rBad.ok === false && window.DashTheme.list().length === 0 &&
    doc.documentElement.getAttribute('data-skin') == null);

  const stEl = doc.documentElement.style;
  doc.documentElement.setAttribute('data-theme', 'dark');   /* 与夹具 base 对齐 */
  const rApply = window.DashTheme.apply(pFull);
  const listed = window.DashTheme.list();
  chk('B2-11 apply：状态 / data-skin / 令牌三处同时生效',
    rApply.ok === true && listed.length === 1 && listed[0].id === 'demo-skin' &&
    doc.documentElement.getAttribute('data-skin') === 'demo-skin' &&
    stEl.getPropertyValue('--c-gold-rgb') === '226,180,92' &&
    /^\d+,\d+,\d+$/.test(stEl.getPropertyValue('--fx-rain-rgb')) &&
    stEl.getPropertyValue('--panel').indexOf('rgba(') === 0);

  /* 契约 §7.6：不跨 base 混用 —— 切到 light 暂停、切回 dark 恢复 */
  doc.documentElement.setAttribute('data-theme', 'light');
  TH.sync();
  const pausedOk = TH.state().suspended === true && stEl.getPropertyValue('--c-gold-rgb') === '' &&
    doc.documentElement.getAttribute('data-skin') == null;
  doc.documentElement.setAttribute('data-theme', 'dark');
  TH.sync();
  const resumedOk = TH.state().suspended === false && stEl.getPropertyValue('--c-gold-rgb') === '226,180,92' &&
    doc.documentElement.getAttribute('data-skin') === 'demo-skin';
  chk('B2-11b 跨 base 暂停 / 切回恢复（不混用两套基础层）', pausedOk && resumedOk);

  window.DashTheme.remove();
  chk('B2-12 remove：精确回滚到应用前（快照还原，非 cssText 清空）',
    window.DashTheme.list().length === 0 &&
    doc.documentElement.getAttribute('data-skin') == null &&
    stEl.getPropertyValue('--c-gold-rgb') === '' && stEl.getPropertyValue('--panel') === '');

  /* 同源断言按「内嵌白名单自称的契约版本」去比，而不是写死 /3：
     白名单可以改源（/3 → /4），断言若写死旧版本，切源时必然误报，
     而「误报」比不报更费——它会让人把正常切源当成回归去回滚。 */
  const embeddedVer = (TH.contractId ? TH.contractId() : 'dash-theme/3').replace('dash-theme/', '');
  const contractPath = path.join(ROOT, '..', 'contracts', 'dash-theme', embeddedVer, 'schema.json');
  let shaOk = true, shaNote = '契约目录不可达（打包态），仅校验内嵌哈希存在';
  if (fs.existsSync(contractPath)) {
    const sha = require('crypto').createHash('sha256').update(fs.readFileSync(contractPath)).digest('hex');
    shaOk = TH.schemaSha() === sha;
    shaNote = shaOk ? ('/ ' + embeddedVer + ' 一致 ' + sha.slice(0, 12) + '…')
      : ('不一致：内嵌 ' + TH.schemaSha().slice(0, 12) + '… vs 契约/' + embeddedVer + ' ' + sha.slice(0, 12) + '…');
  }
  chk('B2-13 内嵌白名单与契约 schema.json 同源（' + shaNote + '）', shaOk);
  chk('B2-14 接口版本与包版本一致', TH.version() === PKG_VERSION);

  /* v1.11.0 · dash-theme/2：令牌域扩展 + 受限动画 */
  const mkPack2 = () => ({ schema:'dash-theme/2', id:'demo-skin-v2', name:'演示皮肤二', version:'1.1.0',
    license:'personal-use-only', attribution:[{ source:'self', note:'测试夹具，纯自建' }],
    base:'dark', tokens:{ colors:Object.assign({}, COLORS),
      shape:{ scale:0.6, family:'sharp' }, density:{ space:1.1, font:1.05 },
      elevation:{ level:1.4, tint:0.6, border:1.3 }, motion:{ duration:1.5, easing:'expressive' },
      effects:{ glow:0.7 } },
    decor:{ css:'#themeDecor::after{animation:td-sweep 8s linear infinite}',
      animations:[{ name:'td-sweep', duration:8, keyframes:'0%{transform:translateY(-100%);opacity:0}100%{transform:translateY(100%);opacity:0}' }] },
    a11y:{ contrastChecked:true, minBodyRatio:4.5 } });

  chk('B2-15 /1 包仍被接受（向后兼容）', TH.validate(mkPack()).ok === true,
    JSON.stringify((TH.validate(mkPack()).errors || []).slice(0, 2)));
  chk('B2-16 /2 扩展包通过', TH.validate(mkPack2()).ok === true,
    JSON.stringify((TH.validate(mkPack2()).errors || []).slice(0, 2)));
  const bad1 = mkPack(); bad1.tokens.shape = { scale: 1 };
  chk('B2-17 /1 包使用 v2 字段被拒 [E070]', !TH.validate(bad1).ok && TH.validate(bad1).errors.some(e => e.code === 'E070'));
  const bad2 = mkPack2(); bad2.decor.animations[0].keyframes = '0%{left:0}100%{left:9px}';
  chk('B2-18 动画属性越界被拒 [E083]', !TH.validate(bad2).ok && TH.validate(bad2).errors.some(e => e.code === 'E083'));
  const bad3 = mkPack2(); bad3.decor.animations[0].name = 'sweep';
  chk('B2-19 动画名无 td- 前缀被拒 [E078]', !TH.validate(bad3).ok && TH.validate(bad3).errors.some(e => e.code === 'E078'));

  doc.documentElement.setAttribute('data-theme', 'dark');
  const r2 = window.DashTheme.apply(mkPack2());
  chk('B2-20 /2 令牌派生：shape/density/elevation/motion/effects 均落地',
    r2.ok && stEl.getPropertyValue('--r-xl') === '4px' && stEl.getPropertyValue('--sp-1') === '4.5px'
    && stEl.getPropertyValue('--fs-md') === '13.5px' && /^0 4\.2px 19\.6px/.test(stEl.getPropertyValue('--elev-1'))
    && /^rgba\(/.test(stEl.getPropertyValue('--f3')) && stEl.getPropertyValue('--dur-2') === '0.30s'
    && /cubic-bezier\(\.34/.test(stEl.getPropertyValue('--ease-1')) && /^rgba\(/.test(stEl.getPropertyValue('--glow1')),
    JSON.stringify({ r: stEl.getPropertyValue('--r-xl'), sp: stEl.getPropertyValue('--sp-1'),
      fs: stEl.getPropertyValue('--fs-md'), elev: stEl.getPropertyValue('--elev-1'),
      dur: stEl.getPropertyValue('--dur-2'), ease: stEl.getPropertyValue('--ease-1') }));
  window.DashTheme.remove();
  chk('B2-21 /2 卸载：新增令牌一并回滚（不留空值）',
    window.DashTheme.list().length === 0 && stEl.getPropertyValue('--r-xl') === ''
    && stEl.getPropertyValue('--dur-2') === '' && stEl.getPropertyValue('--ease-1') === '');

  /* v1.11.1 · dash-theme/2 imagery 位图子集 */
  const IMG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAdElEQVR4nM2SOQ6AMAwE9x0cuWzngIT/P4+OAkUJ7igt7fgYGcEsrciZqIhPZMXvZNfriDXzEUNmF4Nhtz0xvOophm6bAYbB9C6G6dIvDB9vfWJQKSrioVLUikCliN0GlaLMDipFNTNUisiuUClKZPG/57sBZNpr47QqkaQAAAAASUVORK5CYII=';
  const IMG_SHA = 'f384d0733e862946e365bc661cab19279d4362e87a35c4f322cfecbcc56703f6';
  const IMG_BYTES = 173;
  const withImagery = p => { const q = mkPack2();
    q.imagery = { textures: [{ id: 'tex-brushed', mime: 'image/png',
      dataUrl: 'data:image/png;base64,' + IMG_B64, bytes: IMG_BYTES, sha256: IMG_SHA, role: 'backdrop' }] };
    if (p) Object.assign(q, p); return q; };

  chk('B2-22 /2 含合规 imagery 通过校验', TH.validate(withImagery()).ok === true,
    JSON.stringify((TH.validate(withImagery()).errors || []).slice(0, 2)));
  const badHash = withImagery(); badHash.imagery.textures[0].sha256 = '0'.repeat(64);
  chk('B2-23 imagery sha256 篡改被拒 [E091]', !TH.validate(badHash).ok && TH.validate(badHash).errors.some(e => e.code === 'E091'));
  const p1img = mkPack(); p1img.imagery = { textures: [{ id: 'x', mime: 'image/png',
    dataUrl: 'data:image/png;base64,' + IMG_B64, bytes: IMG_BYTES, sha256: IMG_SHA, role: 'panel' }] };
  chk('B2-24 /1 包带 imagery 被拒 [E085]', !TH.validate(p1img).ok && TH.validate(p1img).errors.some(e => e.code === 'E085'));
  const r3 = window.DashTheme.apply(withImagery());
  chk('B2-25 含 imagery 的包真实应用', r3.ok === true && window.DashTheme.list().length === 1
    && window.DashTheme.list()[0].name === '演示皮肤二');
  window.DashTheme.remove();

  console.log('--- 本地个性化：主题配色 / 签名档 ---');
  let colErr = 0;
  try { fire('cfgToggle', 'click'); } catch (e) { colErr++; }
  chk('D1 配色区渲染 6 个取色项', (g('colorList').match(/type="color"/g) || []).length === 6 && colErr === 0);
  chk('D2 对比度提示已生成', /对比度/.test(g('colorWarn')));
  let sigErr = 0;
  try { fire('signBlock', 'click'); } catch (e) { sigErr++; }
  chk('D3 签名档弹层渲染（含默认档）', sigErr === 0 && /默认签名/.test(g('signList')));

  console.log('--- E2-b 令牌消费覆盖（写入的每个变量都必须有人读）---');
  {
    /* 富包夹具：一次触发全部令牌分支（/2 五组 + /3 四组 + palette/fx/shift/签名） */
    const p3 = mkPack();
    p3.schema = 'dash-theme/3';
    p3.tokens.palette = { gold:'#e2b45c', blue:'#4fc3f7', teal:'#35d6c0', red:'#ff6b6b',
      warm:'#9a6a1e', tealDeep:'#0b6e63', panel:'#101a2b', panelSolid:'#16243a',
      panelLight:'#f6f8fc', panelLightSolid:'#ffffff', shadow:'#000000', shadowLight:'#5a4a2e',
      neutral:'#666666', onAccent:'#05080f' };
    p3.tokens.fx = { rain:'#8fc4f7', flash:'#d5e8ff', snow:'#eef6ff', fog:'#b8cbe0',
      cloudNight:'#6d86ac', cloudDay:'#a8bed8', starNight:'#eef6ff', starDay:'#ffe9ac' };
    p3.tokens.shift = { zao:'#e6a94c', wan:'#8c8ff2', xiu:'#8fa6b6',
      zaoInk:'#e6a94c', wanInk:'#8c8ff2', xiuInk:'#8fa6b6' };
    p3.tokens.signatureInk = '#e0d8c6';
    p3.tokens.shape = { scale:1.2 };
    p3.tokens.density = { space:1.1, font:1.05 };
    p3.tokens.elevation = { level:1.1, tint:0.3, border:1.4 };
    p3.tokens.motion = { duration:1.3, easing:'expressive' };
    p3.tokens.effects = { glow:0.5, scan:0.3, grain:0.4, pulse:0.2 };
    p3.tokens.border = { width:1, style:'solid', color:'#4a5568' };
    p3.tokens.gradient = { angle:135, stops:[{ at:0, color:'#0a0d13' }, { at:100, color:'#16243a' }] };
    p3.tokens.typography = { scale:1.04, headingWeight:700 };
    p3.tokens.states = { hover:'#16243a', active:'#0f1a2b', focus:'#5aa9e6', disabled:'#7a8396' };

    doc.documentElement.setAttribute('data-theme', 'dark');
    const rRich = window.DashTheme.apply(p3);
    chk('E2-b-0 富包（/3 全组）可应用', rRich.ok === true, JSON.stringify((rRich.errors || []).slice(0, 3)));

    /* 消费点来源：CSS/HTML 里的 var(--x)，以及非 47 模块里以字符串字面量读取的 --x
       （如 30-fx.js 的 FX_KEYS 走 getComputedStyle，不是 var() 语法） */
    const SRC = path.join(ROOT, 'src');
    const consumed = new Set();
    fs.readdirSync(SRC).filter(f => /\.(css|html|js)$/.test(f)).forEach(f => {
      const t = fs.readFileSync(path.join(SRC, f), 'utf8');
      [...t.matchAll(/var\(\s*(--[a-z0-9-]+)/g)].forEach(m => consumed.add(m[1]));
      if (f !== '47-theme-api.js') {
        [...t.matchAll(/['"](--[a-z0-9-]+)['"]/g)].forEach(m => consumed.add(m[1]));
      }
    });

    const written = Object.keys(doc.documentElement._vars || {});
    const uncovered = written.filter(k => !consumed.has(k));
    chk('E2-b-1 写入变量 − 被消费变量 = 0（写入 ' + written.length + ' 个）',
      written.length > 30 && uncovered.length === 0, uncovered.join(', ') || '无');

    /* 动效维度兑现：motion 令牌必须真的改变组件过渡所读的时长变量 */
    const stl = doc.documentElement.style;
    const dur = stl.getPropertyValue('--dur-1');
    const polish = fs.readFileSync(path.join(SRC, '12-polish.css'), 'utf8');
    chk('E2-b-2 动效桥接：--dur-fast/mid/slow 以 --dur-1/2/3 为来源',
      /--dur-fast:\s*min\(\s*var\(--dur-1/.test(polish) && /--dur-mid:\s*min\(\s*var\(--dur-2/.test(polish) &&
      /--dur-slow:\s*min\(\s*var\(--dur-3/.test(polish) && dur === '0.16s', '实际 --dur-1=' + dur);
    chk('E2-b-3 缓动桥接：--ease-polish/--ease-enter 以 --ease-1/--ease-2 为来源',
      /--ease-polish:\s*var\(--ease-1/.test(polish) && /--ease-enter:\s*var\(--ease-2/.test(polish));

    window.DashTheme.remove();
  }

  console.log('--- E2-d / E4 令牌单源与数据色（漂移守卫 + AQI 随主题）---');
  {
    const SRCd = path.join(ROOT, 'src');
    const rd = f => fs.readFileSync(path.join(SRCd, f), 'utf8');

    /* ① 配色选择器的「基线快照」必须与 10-theme.css 一致（防两套默认值分叉） */
    const colSrc = rd('39-colors.js');
    const cssDark = rd('10-theme.css').split('html[data-theme="light"]')[0];
    const cssVar = (css, name) => (new RegExp('--' + name + ':\\s*(#[0-9a-fA-F]{6})').exec(css) || [])[1];
    const pairs = [...colSrc.matchAll(/\{ k:'(\w+)',\s*label:'[^']*',\s*dark:'(#[0-9a-fA-F]{6})',\s*light:'(#[0-9a-fA-F]{6})' \}/g)]
      .map(m => ({ k: m[1], dark: m[2], light: m[3] }));
    const drift = pairs.filter(p => p.k !== 'panel' && cssVar(cssDark, p.k) &&
      cssVar(cssDark, p.k).toLowerCase() !== p.dark.toLowerCase());
    chk('E2-d-1 选择器基线快照与 10-theme.css 深色值一致（' + pairs.length + ' 项，panel 无 hex 令牌跳过）',
      pairs.length === 6 && drift.length === 0, drift.map(p => p.k + '=' + p.dark).join(', ') || '无');

    /* ② AQI 兜底色表必须与 47 的深色默认同源（防两处各写一套） */
    const wSrc = rd('31-weather.js');
    const arrOf = (src, name) => {
      const m = new RegExp(name + '\\s*=\\s*\\[([^\\]]+)\\]').exec(src);
      return m ? m[1].split(',').map(s => s.trim().replace(/['"]/g, '')).filter(Boolean) : [];
    };
    const fb = arrOf(wSrc, 'DS_FALLBACK');
    const dsDark = arrOf(rd('47-theme-api.js'), 'DS_DARK');
    const dsLight = arrOf(rd('47-theme-api.js'), 'DS_LIGHT');
    chk('E2-d-2 AQI 兜底表与主题默认同源（6 阶 × 深/浅）',
      fb.length === 6 && dsDark.length === 6 && dsLight.length === 6 &&
      fb.join(',') === dsDark.join(',') && dsDark.join(',') !== dsLight.join(','),
      'fb=' + fb.join(',') + ' dark=' + dsDark.join(',') + ' light=' + dsLight.join(','));

    /* ③ AQI 六色必须真的随主题切换：浅底一栏与深底不同，且对各自底色 ≥3:1（WCAG 1.4.11 非文本对比） */
    const toRgb = h => [1, 3, 5].map(i => parseInt(String(h).substr(i, 2), 16));
    const lum = rgb => { const a = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
    const ct = (a, b) => { const x = lum(toRgb(a)), y = lum(toRgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const bgDark = cssVar(cssDark, 'bg'), bgLight = cssVar(rd('10-theme.css').split('html[data-theme="light"]')[1], 'bg');
    const badD = dsDark.filter(c => ct(c, bgDark) < 3), badL = dsLight.filter(c => ct(c, bgLight) < 3);
    chk('E4-1 AQI 六阶对各自底色 ≥3:1（深 ' + bgDark + ' / 浅 ' + bgLight + '）',
      badD.length === 0 && badL.length === 0,
      '深底不足 ' + (badD.join(',') || '无') + ' / 浅底不足 ' + (badL.join(',') || '无'));

    /* ④ 富包应用后六个 --data-sN 必须落到 inline style（消费端可读），且可被 x-data-status 覆盖 */
    const pk = mkPack();
    pk.schema = 'dash-theme/3';
    pk.tokens.ext = { 'x-data-status': { s1:'#00e400', s2:'#ffff00', s3:'#ff7e00', s4:'#ff0000', s5:'#99004c', s6:'#7e0023' } };
    doc.documentElement.setAttribute('data-theme', 'dark');
    const rr = window.DashTheme.apply(pk);
    const sv = i => doc.documentElement.style.getPropertyValue('--data-s' + i);
    chk('E4-2 ext.x-data-status 可覆盖六阶（国标 HJ633 原色可被主题包指定）',
      rr.ok === true && sv(1) === '#00e400' && sv(4) === '#ff0000' && sv(6) === '#7e0023',
      '实际 ' + [1,2,3,4,5,6].map(sv).join(','));
    window.DashTheme.remove();
    const sv2 = i => doc.documentElement.style.getPropertyValue('--data-s' + i);
    chk('E4-3 卸载后 --data-sN 回滚（不残留半套数据色）', sv2(1) === '' && sv2(6) === '');
  }

  console.log('--- dash-theme/4 转正：chart / dataStatus（宿主已有图表消费者）---');
  {
    const p4 = mkPack();
    p4.schema = 'dash-theme/4';
    p4.tokens.chart = { series:['#ff0000', '#00ff00'], axis:'#111111', grid:'#222222', legend:'#333333',
      tooltip:{ bg:'#444444', ink:'#eeeeee' }, positive:'#00aa00', negative:'#aa0000', neutral:'#777777' };
    p4.tokens.dataStatus = { s1:'#00e400', s2:'#ffff00', s3:'#ff7e00', s4:'#ff0000', s5:'#99004c', s6:'#7e0023' };
    /* 同时带 /2 与 /3 组：验证 /4 不会因为版本字面量比较而整块跳过旧能力 */
    p4.tokens.shape = { scale:1.2 };
    p4.tokens.states = { hover:'#16243a', active:'#0f1a2b', focus:'#5aa9e6', disabled:'#7a8396' };
    doc.documentElement.setAttribute('data-theme', 'dark');
    const r4 = window.DashTheme.apply(p4);
    const gv = k => doc.documentElement.style.getPropertyValue(k);
    chk('/4-1 /4 包可应用', r4.ok === true, JSON.stringify((r4.errors || []).slice(0, 3)));
    chk('/4-2 chart 九键落到 --chart-*（系列/轴/网格/图例/浮层/正负中性）',
      gv('--chart-s1') === '#ff0000' && gv('--chart-s2') === '#00ff00' && gv('--chart-axis') === '#111111' &&
      gv('--chart-grid') === '#222222' && gv('--chart-legend') === '#333333' && gv('--chart-tipbg') === '#444444' &&
      gv('--chart-tipink') === '#eeeeee' && gv('--chart-pos') === '#00aa00' && gv('--chart-neg') === '#aa0000' &&
      gv('--chart-neutral') === '#777777',
      ['s1','s2','axis','grid','legend','tipbg','tipink','pos','neg','neutral'].map(k => k + '=' + (gv('--chart-' + k) || '空')).join(' '));
    chk('/4-3 dataStatus 正式位优先于 ext 试验位（同包两者都在时取正式位）',
      gv('--data-s1') === '#00e400' && gv('--data-s6') === '#7e0023', 's1=' + gv('--data-s1'));
    chk('/4-4 /4 未丢 /3 手感（shape 圆角 / states / v3 门控属性）',
      gv('--r-xl') !== '' && gv('--state-hover') === '#16243a' &&
      doc.documentElement.getAttribute('data-theme-v3') === '1', 'r-xl=' + gv('--r-xl'));
    /* 1.16.3 起温度趋势曲线已剔除，/4-5 趋势渲染断言随之移除；
       chart 组仍属契约 /4 正式位，令牌落变量与回滚断言保留。 */
    window.DashTheme.remove();
    chk('/4-6 卸载后 chart 令牌精确回滚', gv('--chart-s1') === '' && gv('--chart-pos') === '' && gv('--chart-tipbg') === '');

    /* 低版本不得使用 /4 字段；/4 字段自身非法要拒 */
    const p3c = mkPack(); p3c.schema = 'dash-theme/3';
    p3c.tokens.chart = { series:['#ff0000'] };
    const r3c = TH.validate(p3c);
    chk('/4-7 /3 包带 chart 被拒 [E070]', !r3c.ok && r3c.errors.some(e => e.code === 'E070'),
      JSON.stringify(r3c.errors.slice(0, 2)));

    const p4bad = mkPack(); p4bad.schema = 'dash-theme/4';
    p4bad.tokens.chart = { series:['#ff0000', '#00ff00', '#0000ff', '#111111', '#222222', '#333333', '#444444'] };
    const rbad = TH.validate(p4bad);
    chk('/4-8 chart.series 超 6 项被拒 [E112]', !rbad.ok && rbad.errors.some(e => e.code === 'E112'),
      JSON.stringify(rbad.errors.slice(0, 2)));

    const p4miss = mkPack(); p4miss.schema = 'dash-theme/4';
    p4miss.tokens.dataStatus = { s1:'#00e400', s2:'#ffff00', s3:'#ff7e00', s4:'#ff0000', s5:'#99004c' };
    const rmiss = TH.validate(p4miss);
    chk('/4-9 dataStatus 缺阶被拒 [E115]', !rmiss.ok && rmiss.errors.some(e => e.code === 'E115'),
      JSON.stringify(rmiss.errors.slice(0, 2)));
  }

  console.log('--- 位图瘦身（file:// 下 IndexedDB 不可用后的替代路径）---');
  {
    /* 前置事实：本产物以 file:// 双击打开为主形态，实测 indexedDB.open 请求悬挂
       （无 success / 无 error / 无 blocked）。故不引 IDB，改在写入前把位图变小。
       下面三条把这条决策的「结果」钉住，避免以后有人再"顺手迁回去"。 */
    const POL = window.__API.polish;
    const cfg = POL.sign();
    const fit = POL.signFit;
    const rBig = fit(2000, 1000, cfg.maxEdge);
    chk('S1 signFit 长边超限按比例缩到上限（2000×1000 → ' + rBig.w + '×' + rBig.h + '）',
      rBig.w === cfg.maxEdge && rBig.h === Math.round(1000 * cfg.maxEdge / 2000) && rBig.scaled === true);
    const rSmall = fit(120, 80, cfg.maxEdge);
    chk('S2 signFit 小图不放大（放大只会糊，不会更清）',
      rSmall.w === 120 && rSmall.h === 80 && rSmall.scaled === false);
    const rPortrait = fit(600, 1800, cfg.maxEdge);
    chk('S3 signFit 竖图按高边缩（600×1800 → ' + rPortrait.w + '×' + rPortrait.h + '）',
      rPortrait.h === cfg.maxEdge && rPortrait.w === Math.round(600 * cfg.maxEdge / 1800));

    const s40 = fs.readFileSync(path.join(ROOT, 'src', '40-signature-edit.js'), 'utf8');
    chk('S4 上传路径「先瘦身、再定色、后落盘」且写失败回滚',
      /signShrink\(r\.result/.test(s40) && /if \(!saveSignStrict\(\)\)/.test(s40) &&
      /JSON\.parse\(before\)/.test(s40));
    chk('S5 全库不得引入 indexedDB（file:// 下该 API 悬挂，引回即死路）',
      !fs.readdirSync(path.join(ROOT, 'src')).some(f => /\.(js|html)$/.test(f) &&
        /indexedDB/i.test(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))));
  }

  /* =======================================================================
   * 每日寄语 v1.15.0（44-quote.js）
   * 铁律同基础渲染：期望值一律由 LC.fullInfo(bjTs()) / LC.yearTerms(y) 实时推导，
   * 不写死农历、干支、当前节气；固定公历节日（元旦 / 国庆）属固定事实，不随日历变化。
   * ===================================================================== */
  console.log('--- 每日寄语（语境由历法内核实时推导，勿写死日期值）---');
  {
    const QF = window.__API.quoteFor;
    const nowQ = window.__API.quote();
    const calcQ = QF(INF);
    const KINDS = ['festival', 'term', 'moon', 'week', 'month', 'season', 'daily'];

    chk('Q1 寄语已渲染到 DOM 且与钩子一致',
      !!nowQ && !!nowQ.text && g('quoteText') === nowQ.text, '实际「' + g('quoteText') + '」');
    /* v1.15.2：横条只留正文 + 出处；徽章（星期语境）与节气信息均不再呈现。
       注意：本测试环境的 getElementById 会按需造桩，故「节点不存在」必须查产物 markup 静态串，
       同时校验渲染没有写入内容（桩的 textContent 初始为空）。 */
    chk('Q2 寄语条已无「星期」语境徽章节点',
      !/id="quoteBadge"/.test(html) && g('quoteBadge') === '');
    chk('Q3 寄语条已无「节气」信息节点与日序',
      !/id="quoteMeta"/.test(html) && g('quoteMeta') === '' &&
      !/第\s*[1-9]\d*\s*日/.test(g('dailyQuote')));
    chk('Q4 语境类型合法（' + nowQ.kind + ' / ' + nowQ.key + '）', KINDS.indexOf(nowQ.kind) >= 0);
    chk('Q5 同日确定性（纯函数重算结果不变）',
      QF(INF).text === nowQ.text && QF(INF).badge === nowQ.badge && calcQ.text === nowQ.text);

    const qNext = QF(window.LC.fullInfo(bjTs() + 86400000));
    chk('Q6 相邻两日寄语随日期自适应',
      qNext.meta !== nowQ.meta || qNext.text !== nowQ.text || qNext.badge !== nowQ.badge);

    /* 固定公历节日：验证「节日」优先级压过节气 / 星期 / 月令 */
    const qY = QF(window.LC.fullInfo(Date.UTC(INF.solar.y, 0, 1, 12, 0, 0)));
    chk('Q7 元旦触发节日语境', qY.kind === 'festival' && qY.key === '元旦', JSON.stringify(qY));
    const qN = QF(window.LC.fullInfo(Date.UTC(INF.solar.y, 9, 1, 12, 0, 0)));
    chk('Q8 国庆触发节日语境', qN.kind === 'festival' && qN.key === '国庆节', JSON.stringify(qN));

    /* 交节当日由 yearTerms 动态取（n=20 立冬），不写死日期 */
    const t = window.LC.yearTerms(INF.solar.y)[20];
    const qT = QF(window.LC.fullInfo(t.ts));
    chk('Q9 节气交节当日触发节气语境（' + t.name + '）',
      qT.kind === 'term' && qT.key === t.name, JSON.stringify(qT));

    const s44 = fs.readFileSync(path.join(ROOT, 'src', '44-quote.js'), 'utf8');
    chk('Q10 24 节气专属寄语齐全（按 LC.TermNames 逐项核对）',
      window.LC.TermNames.every(n => new RegExp("'" + n + "'\\s*:").test(s44)));
    chk('Q11 寄语模块零网络请求、零新增存储键',
      !/fetch\(|XMLHttpRequest|localStorage|store\(/.test(s44));

    /* v1.15.1：寄语改为「引用 + 出处」口径，且正文用手写字体 */
    const LIB = window.__API.quoteLib;
    const groups = [];
    Object.keys(LIB).forEach(k => {
      const v = LIB[k];
      if (Array.isArray(v)) groups.push(...v);
      else Object.keys(v).forEach(kk => groups.push(...v[kk]));
    });
    const refs = groups.filter(q => q && typeof q.t === 'string' && typeof q.s === 'string');
    chk('Q12 寄语库全为「正文 + 出处」引用对象',
      groups.length >= 100 && refs.length === groups.length, groups.length + ' 条');
    chk('Q13 每条引用均有出处标记（篇名 / 典籍 / 谚类），无自撰句',
      refs.every(q => q.t.length >= 6 && q.s.length >= 2 && /《|农谚|古谚/.test(q.s)));
    chk('Q14 当天出处已渲染且与钩子一致',
      !!nowQ.source && g('quoteSrc') === '—— ' + nowQ.source, g('quoteSrc'));
    chk('Q15 15 节日 / 24 节气引用齐全且逐条有出处',
      Object.keys(LIB.festival).length === 15 &&
      window.LC.TermNames.every(n => Array.isArray(LIB.term[n]) && LIB.term[n].length > 0 &&
        LIB.term[n].every(q => q.s)));
    const css11 = fs.readFileSync(path.join(ROOT, 'src', '11-layout.css'), 'utf8');
    chk('Q16 寄语正文采用中文手写字体栈（行楷 / 楷体回退）',
      /--font-hand:[\s\S]*?STXingkai/i.test(css11) &&
      /--font-hand:[\s\S]*?KaiTi/i.test(css11) &&
      /\.dq-body\{[^}]*font-family:var\(--font-hand\)/.test(css11));
    const quoteCss = (css11.match(/\.daily-quote\{[\s\S]*?\}/) || [''])[0];
    chk('Q17 寄语条无边框 / 底色块 / 徽章与节气样式',
      !/border|background/.test(quoteCss) &&
      !/\.dq-badge|\.dq-meta|\[data-kind=/.test(css11), quoteCss.slice(0, 60));
    chk('Q18 手写正文与出处字号已放大（24px / 12px）',
      /\.dq-text\{[\s\S]*?font-size:calc\(var\(--fs-d1\) \+ 2px\)/.test(css11) &&
      /\.dq-src\{[\s\S]*?font-size:var\(--fs-sm\)/.test(css11));
  }

  /* --- 天气数据源（W 系列，v1.16.0）：高德 → Open-Meteo → 快照 三级链 --- */
  try{
    const rdW = f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
    const wSrc = rdW('31-weather.js');
    const csSrc = rdW('39-citysearch.js');
    const bdSrc = fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8');
    chk('W1 高德 WS key / 签名私钥占位符注入位（凭证不落源码明文）',
      wSrc.indexOf('__AMAP_WS_KEY__') >= 0 && wSrc.indexOf('__AMAP_WS_SIG_SECRET__') >= 0 && !/\b[0-9a-f]{32}\b/.test(wSrc));
    chk('W2 高德数据源组件齐备（映射/风级/风向/天文/adcode/组装）',
      /function amapCode\(/.test(wSrc) && /function beaufortKmh\(/.test(wSrc) &&
      /function dirDeg\(/.test(wSrc) && /function sunTimes\(/.test(wSrc) &&
      /function ensureAdcode\(/.test(wSrc) && /function amapWeather\(/.test(wSrc));
    chk('W3 三级数据源优先级：高德 → Open-Meteo → 快照',
      /amapWsOk\(\) && LOC/.test(wSrc) && /function goOpenMeteo/.test(wSrc) &&
      /renderFallback\(\)/.test(wSrc) && /restapi\.amap\.com/.test(wSrc));
    chk('W4 体感 / 气压 / AQI / 日出日落空值降级',
      /apparent_temperature==null \? '—'/.test(wSrc) &&
      /pressure_msl==null \? '—'/.test(wSrc) &&
      /p25==null \|\| p10==null/.test(wSrc));
    chk('W5 逆地理回调携带 adcode（JS API 链路）', /adcode:/.test(csSrc));
    chk('W6 build.js 注入 Web 服务 key 占位符',
      /__AMAP_WS_KEY__/.test(bdSrc) && /process\.env\.AMAP_WS_KEY/.test(bdSrc));
    if(window.__API && typeof window.__API.sunTimes === 'function'){
      /* 天文常量验证（固定历史节气日，非当前日期；北京时间口径，默认城市坐标） */
      const sx = window.__API.sunTimes(34.2583, 108.9286, 2026, 6, 21);
      const wx = window.__API.sunTimes(34.2583, 108.9286, 2026, 12, 22);
      chk('W7 天文日落：夏至日落落在 19:00–20:10', sx && sx.set >= '19:00' && sx.set <= '20:10', sx && sx.set);
      chk('W8 天文日出日落：冬至日出 07:20–08:00 且日落 17:00–17:45',
        wx && wx.rise >= '07:20' && wx.rise <= '08:00' && wx.set >= '17:00' && wx.set <= '17:45',
        wx && (wx.rise + '/' + wx.set));
    } else {
      chk('W7 sunTimes 测试钩子缺失', false);
      chk('W8 sunTimes 测试钩子缺失', false);
    }
    /* 数字签名（v1.16.1）：key 安全校验方式=数字签名时请求须附 sig */
    chk('W9 签名组件：&分隔排序拼接 + 私钥后置 MD5',
      /\.sort\(\)\.map\(function\(k\)\{ return k \+ '=' \+ base\[k\]; \}\)\.join\('&'\)/.test(wSrc) &&
      /md5\(qs \+ AMAP_WS_SIG\)/.test(wSrc) && /function md5\(/.test(wSrc));
    if(window.__API && typeof window.__API.md5 === 'function'){
      chk('W10 内置 MD5 与标准实现一致（固定向量 abc）',
        window.__API.md5('abc') === '900150983cd24fb0d6963f7d28e17f72', window.__API.md5('abc'));
    } else {
      chk('W10 md5 测试钩子缺失', false);
    }
    /* 体感推算与气压辅助源（v1.16.2） */
    chk('W11 体感本地推算组件与高德源接驳',
      /function feelsLike\(/.test(wSrc) && /apparent_temperature: feelsLike\(/.test(wSrc));
    if(window.__API && typeof window.__API.feelsLike === 'function'){
      var wc = window.__API.feelsLike(0, 16, 37);    /* 0°C / 16 km/h → 风寒 ≈ -4.6 */
      var hi = window.__API.feelsLike(30, 2, 70);    /* 30°C / 微风 / 70% → 炎热指数 > 30 */
      chk('W11a 风寒指数区间（0°C/16km/h → -5.5~-3.5）', wc >= -5.5 && wc <= -3.5, wc);
      chk('W11b 炎热指数区间（30°C/70% → 30~40 且高于气温）', hi > 30 && hi < 40, hi);
      chk('W11c 中性区间返回气温本身', window.__API.feelsLike(18, 2, 50) === 18);
    } else {
      chk('W11a feelsLike 测试钩子缺失', false);
    }
    chk('W12 气压辅助源：Open-Meteo 单字段补齐、失败静默',
      /function auxPressure\(/.test(wSrc) && /current=pressure_msl/.test(wSrc) &&
      /auxPressure\(\);/.test(wSrc));
    /* AQI 辅助源 + T+7 预报合并（v1.17.0） */
    chk('W13 AQI 辅助源：air-quality API 补齐 PM2.5/PM10、失败静默',
      /function auxAir\(/.test(wSrc) && /function setAqi\(/.test(wSrc) &&
      /auxAir\(\);/.test(wSrc) && /air-quality-api\.open-meteo\.com/.test(wSrc));
    chk('W14 T+7 预报：辅助源按日期合并、预报条渲染 7 天',
      /function mergeDaily\(/.test(wSrc) && /function auxDaily\(/.test(wSrc) &&
      /auxDaily\(\);/.test(wSrc) && /forecast_days=8/.test(wSrc) &&
      /i<=7 && i<day\.time\.length/.test(wSrc));
    if(window.__API && typeof window.__API.mergeDaily === 'function'){
      const a = { time:['2026-11-19','2026-11-20','2026-11-21'], temperature_2m_max:[10,12,14], temperature_2m_min:[2,3,4],
        sunrise:['2026-11-19T07:20',null,null], sunset:['2026-11-19T17:38',null,null], weather_code:[2,1,3] };
      const b = { time:['2026-11-19','2026-11-20','2026-11-21','2026-11-22','2026-11-23'],
        temperature_2m_max:[9,11,15,16,13], temperature_2m_min:[1,2,5,6,3], weather_code:[0,2,61,80,71] };
      const mg = window.__API.mergeDaily(a, b);
      chk('W14a 逐日合并：主源优先、缺失日补齐、日期升序',
        mg.time.length === 5 && mg.time[0] === '2026-11-19' && mg.time[4] === '2026-11-23' &&
        mg.temperature_2m_max[0] === 10 && mg.temperature_2m_max[4] === 13 &&
        mg.weather_code[2] === 3, JSON.stringify(mg.temperature_2m_max));
      chk('W14b 合并保留主源日出日落、缺失日为 null',
        mg.sunrise[0] === '2026-11-19T07:20' && mg.sunrise[1] === null && mg.sunset[0] === '2026-11-19T17:38');
    } else {
      chk('W14a mergeDaily 测试钩子缺失', false);
    }
  }catch(e){ chk('W 组断言执行无异常', false, e && e.message); }

  console.log('\n' + (fails === 0 ? '✓ 全部通过' : ('✗ 失败 ' + fails + ' 项')));
  process.exit(fails === 0 ? 0 : 1);
}, 600);
