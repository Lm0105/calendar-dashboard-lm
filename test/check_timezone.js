/* =============================================================================
 * check_timezone.js — 夜间窗口回归（E3-a）
 * 用法：node test/check_timezone.js
 * 做了什么：用冻结时钟把 validate.js 分别钉在北京时间 00:30 / 03:30 / 07:59
 *          （历史 bug 的必红窗口 00:00–08:00），三次都必须全绿。
 * 为什么：该窗口的失败是确定性的 8 小时时区差，不是 flake；把它做成常驻用例，
 *        避免"见红就忽略"。
 * ========================================================================== */
const path = require('path');
const cp = require('child_process');

const ROOT = path.join(__dirname, '..');
const PROBES = ['2026-11-13T00:30:00Z', '2026-11-13T03:30:00Z', '2026-11-13T07:59:00Z'];
let fails = 0;

console.log('--- 夜间窗口（00:00–08:00）冻结时钟回归 ---');
PROBES.forEach(ts => {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'validate.js')], {
    cwd: ROOT, encoding: 'utf8', env: Object.assign({}, process.env, { DASH_BJ_TS: ts })
  });
  const ok = r.status === 0;
  if (!ok) fails++;
  /* 摘要行取「农历」那条断言的真实 PASS/FAIL，别用整轮退出码冒充它的结论
     （否则 B2-13 之类的失败会把这条摘要也拖成 FAIL，看着像历法挂了） */
  const lunarLine = (r.stdout.split('\n').find(l => /农历与内核一致/.test(l)) || '(未取到)')
    .replace(/^\s*/, '').replace(/^PASS /, '').replace(/^FAIL /, '');
  const lunarOk = /PASS 农历与内核一致/.test(r.stdout);
  console.log((ok ? '  PASS ' : '  FAIL ') + '北京 ' + ts.replace('T', ' ').replace(':00Z', '') + '  '
    + lunarLine + (lunarOk ? '' : '  ← 该断言自身未过'));
  if (!ok) {
    console.log(r.stdout.split('\n').filter(l => /FAIL/.test(l)).slice(0, 5).join('\n'));
  }
});

console.log(fails === 0 ? '\n✓ 夜间窗口三次抽样全部通过' : '\n✗ 有 ' + fails + ' 次未通过');
process.exit(fails === 0 ? 0 : 1);
