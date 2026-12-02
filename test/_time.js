/* =============================================================================
 * _time.js — 测试时间口径单源（E3-a）
 * -----------------------------------------------------------------------------
 * 背景：页面统一用 bjNow() = Date.now() + 8h（src/00-common.js），而历法内核
 *       LC.fullInfo() 按 UTC 字段取「日」。若测试直接喂 Date.now()，则每日
 *       北京时间 00:00–08:00 期望值会比页面早一天 → 断言必红（非 flake）。
 * 规则：test/ 下禁止裸用 Date.now()／new Date()，一律经本模块取时间戳。
 *       test/check_format.js 第 13 节会扫描并拦截违规。
 * 冻结时钟：DASH_BJ_TS="2026-11-13T00:30:00Z"（把北京时间写成 UTC 字面量）
 *       调用 applyFrozenClock() 后，页面与期望值同时钉在该时刻，
 *       用于验证 00:00–08:00 高危窗口。
 * ========================================================================== */
const BJ_OFFSET = 8 * 3600000;

const FROZEN = (function () {
  const v = process.env.DASH_BJ_TS;
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
})();

/* 北京时间的"当前时间戳"，可按需加减偏移（毫秒） */
function bjTs(offsetMs) {
  if (FROZEN !== null) return FROZEN + (offsetMs || 0);
  return Date.now() + BJ_OFFSET + (offsetMs || 0);
}

/* 北京时间的 Date 对象（与页面 bjNow() 等价） */
function bjNow(offsetMs) {
  return new Date(bjTs(offsetMs));
}

/* 冻结时钟：让页面侧 bjNow() 也落在 DASH_BJ_TS 指定的时刻 */
function applyFrozenClock() {
  if (FROZEN === null) return false;
  const frozen = FROZEN;
  Date.now = function () { return frozen - BJ_OFFSET; };
  return true;
}

/* 真实 epoch（不做 +8h 位移）：用于 remindAt 这类「以真实时间戳落库」的字段。
   43-reminder.js 的到期判定用的是裸 Date.now()，故测试侧也必须用真实 epoch。 */
function realTs(offsetMs) {
  return Date.now() + (offsetMs || 0);
}

module.exports = { BJ_OFFSET, FROZEN, bjTs, bjNow, realTs, applyFrozenClock };
