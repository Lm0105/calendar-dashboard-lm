  /* =========================================================================
   * 90-app.js — 编排与启动
   * 一次刷新 = 顶栏 + 每日寄语 + 黄历 + 节气 + 月历(排班) + 倒计时
   * 调整点：刷新频率在下方 setInterval；新增模块时在 renderInfo 里挂上其 render 函数
   * ========================================================================= */
  function renderInfo(){
    var info = LC.fullInfo(ts());
    LAST.info = info;
    renderHeader(info);
    renderQuote(info);          /* 每日寄语：随 60s 历法刷新自动跨日更新 */
    renderAlmanac(info);
    renderTerms(info);
    renderTermList(info);
    renderCalendar(info);
    /* P3-1：倒计时统一由 tick() 秒级驱动，不再在 renderInfo 里重复调用 */
  }

  /* ---------------- 时钟（P3-1：1s 轮询，仅在秒值变化时写 DOM） ---------------- */
  var LAST_CLOCK_SEC = -1;
  function tick(){
    var d = bjNow(), s = d.getUTCSeconds();
    if(s !== LAST_CLOCK_SEC){
      LAST_CLOCK_SEC = s;
      $('clock').innerHTML = PAD(d.getUTCHours())+':'+PAD(d.getUTCMinutes())+'<span class="cs">'+PAD(s)+'</span>';
    }
    renderCountdown();
  }

  /* ---------------- 启动 ---------------- */
  FX.init();
  applyTheme();
  renderSignature();
  renderInfo();
  renderMemo();
  renderFavs();
  initReminder();                  /* 备忘定时提醒：恢复待确认浮层 + 启动轮询（含过期补提） */
  $('locName').textContent = '定位中…';
  bootLocation();
  tick();
  setInterval(tick, 1000);         // 时钟（P3-1：250ms → 1000ms）
  setInterval(renderInfo, 60000);  // 历法信息
  setInterval(loadWeather, 900000);// 天气（15 分钟）

  /* 测试钩子：仅当 __DASH_TEST__ 存在时暴露内部函数（浏览器生产环境不生效） */
  if(typeof __DASH_TEST__ !== 'undefined'){ window.__API = { loc:function(){ return LOC; }, placePick:placePick, resolvePlace:resolvePlace, setLocManual:setLocManual,
    memo:function(){ return memos; }, memoSetFilter:memoSetFilter, remCheck:checkReminders, sunTimes:sunTimes, md5:md5, amapWsUrl:amapWsUrl, feelsLike:feelsLike, mergeDaily:mergeDaily,
    quoteFor:quoteFor, quote:function(){ return LAST.quote; }, quoteLib:QUOTE_LIB }; }
