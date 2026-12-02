  /* =======================================================================
   * 43-reminder.js — 备忘定时提醒（v1.8.0）
   * -----------------------------------------------------------------------
   * 数据契约：提醒直接挂在备忘条目上，不另建表
   *   m.remindAt  一次性时间点（真实 epoch ms）
   *   m.fired     是否已触发（触发即落盘，避免刷新后重复响）
   *   m.ack       是否已点「知道了」（false 且 fired ⇒ 浮层常驻，属"待确认"）
   *
   * 口径：一律北京墙钟 —— 与 00-common 的 bjNow() 一致（epoch+8h 后取 getUTC*）
   * 触发：5s 轮询 → 到点入浮层 + 合成提示音；须手动确认才消失（不自动熄灭）
   * 补提：启动时对「已过期且未触发」的条目立即补弹一次（关机/关页期间的漏提醒）
   * ===================================================================== */
  var REM = { popId:null, day:0, sig:'', audio:null };

  /* ---------------- 时间口径（北京墙钟 ↔ epoch） ---------------- */
  function bjDateOf(epoch){ return new Date(epoch + 8*3600000); }
  function bjEpochOf(y,mo,d,h,mi){ return Date.UTC(y, mo, d, h, mi, 0, 0) - 8*3600000; }
  function bjHM(epoch){ var d=bjDateOf(epoch); return PAD(d.getUTCHours())+':'+PAD(d.getUTCMinutes()); }
  /* 0=今天 1=明天 2=更远（按北京日期比较，非 24h 差） */
  function bjDayDiff(epoch){
    var a=bjDateOf(epoch), n=bjNow();
    return Math.round((Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate()) -
                       Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())) / 86400000);
  }
  function bjRemindLabel(epoch){
    var dd=bjDayDiff(epoch), hm=bjHM(epoch), d=bjDateOf(epoch), n=bjNow();
    if(dd===0) return hm;
    if(dd===1) return '明 '+hm;
    if(d.getUTCFullYear() !== n.getUTCFullYear())
      return d.getUTCFullYear()+'/'+(d.getUTCMonth()+1)+'/'+d.getUTCDate()+' '+hm;
    return (d.getUTCMonth()+1)+'/'+d.getUTCDate()+' '+hm;
  }

  /* ---------------- 可选日期范围（今天 ~ 3 个自然月后） ---------------- */
  var REM_MONTHS = 3;
  function bjDateStr(epoch){
    var d=bjDateOf(epoch);
    return d.getUTCFullYear()+'-'+PAD(d.getUTCMonth()+1)+'-'+PAD(d.getUTCDate());
  }
  function bjAddMonths(y, mo, d, n){
    var first = new Date(Date.UTC(y, mo + n, 1));
    var yy = first.getUTCFullYear(), mm = first.getUTCMonth();
    var last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
    return { y:yy, mo:mm, d:Math.min(d, last) };
  }
  function bjRangeMin(){ return bjDateStr(Date.now()); }
  function bjRangeMax(){
    var n=bjNow(), m=bjAddMonths(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate(), REM_MONTHS);
    return m.y+'-'+PAD(m.mo+1)+'-'+PAD(m.d);
  }
  /* 'YYYY-MM-DD' + 'HH:MM'（北京墙钟）→ epoch；格式非法返回 0 */
  function bjEpochOfInput(ds, hm){
    var md = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ds||''));
    var mt = /^(\d{1,2}):(\d{2})/.exec(String(hm||''));
    if(!md || !mt) return 0;
    return bjEpochOf(+md[1], +md[2]-1, +md[3], Math.min(23,+mt[1]), Math.min(59,+mt[2]));
  }
  function bjClampDateStr(ds){
    var lo = bjRangeMin(), hi = bjRangeMax();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(ds||''))) return lo;
    if(ds < lo) return lo;          /* ISO 日期串可直接字典序比较 */
    if(ds > hi) return hi;
    return ds;
  }
  function memoById(id){
    for(var i=0;i<memos.length;i++) if(memos[i].id===id) return memos[i];
    return null;
  }
  function remindState(m){
    if(!m.remindAt) return 'off';
    if(!m.fired) return 'set';
    return m.ack ? 'acked' : 'due';
  }

  /* ---------------- 条目内的钟形按钮（由 35-memo 的 renderMemo 调用） ---------------- */
  function memoRemindHtml(m){
    var st = remindState(m), label='', title='设置提醒';
    if(m.remindAt){
      label = bjRemindLabel(m.remindAt);
      title = st==='due' ? '提醒已到 · 点击重设'
            : (st==='acked' ? '已提醒 · 点击重设' : '提醒 '+label+' · 点击修改');
    }
    return '<span class="rm rm-'+st+'" data-rm="1" title="'+esc(title)+'">' +
             icon('bell') + '<b>' + esc(label) + '</b></span>';
  }

  /* ---------------- 到点提醒浮层（右上角常驻，手动确认） ---------------- */
  function renderRemStack(force){
    var list=[];
    for(var i=0;i<memos.length;i++){
      var m=memos[i];
      if(m.fired && !m.ack && !m.done) list.push(m);
    }
    var now=Date.now();
    var sig = list.map(function(m){ return m.id + ((now - m.remindAt) > 60000 ? 'L' : 'T'); }).join('|');
    if(!force && sig === REM.sig) return;
    REM.sig = sig;
    var el = $('remStack');
    if(!list.length){ el.innerHTML=''; el.hidden=true; return; }
    el.hidden = false;
    el.innerHTML = list.map(function(m){
      var late = (now - m.remindAt) > 60000;
      return '<div class="rm-card'+(late?' late':'')+'" data-id="'+m.id+'">' +
        '<div class="rm-card-h">' + icon('bell') +
          '<span>'+esc(m.text)+'</span></div>' +
        '<div class="rm-card-m">'+(late?'已错过 · 原定 ':'提醒时间 ')+esc(bjRemindLabel(m.remindAt))+'</div>' +
        '<div class="rm-card-f"><button type="button" class="rm-know">知道了</button></div>' +
      '</div>';
    }).join('');
  }
  function refreshMemoReminders(){ renderRemStack(true); renderMemo(); }

  /* ---------------- 提示音（WebAudio 合成，零外部资源；被策略拦截则静默） ---------------- */
  function unlockAudio(){
    try{
      var AC = window.AudioContext || window.webkitAudioContext; if(!AC) return;
      if(!REM.audio) REM.audio = new AC();
      if(REM.audio.state === 'suspended' && REM.audio.resume) REM.audio.resume();
    }catch(e){}
  }
  function beep(){
    try{
      var AC = window.AudioContext || window.webkitAudioContext; if(!AC) return;
      if(!REM.audio) REM.audio = new AC();
      var ac = REM.audio;
      if(ac.state === 'suspended' && ac.resume) ac.resume();
      var t0 = ac.currentTime;
      [0, 0.17, 0.34].forEach(function(off, i){
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine';
        o.frequency.value = (i === 2) ? 1174 : 988;
        g.gain.setValueAtTime(0.0001, t0+off);
        g.gain.linearRampToValueAtTime(0.16, t0+off+0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0+off+0.16);
        o.connect(g); g.connect(ac.destination);
        o.start(t0+off); o.stop(t0+off+0.18);
      });
    }catch(e){}
  }

  /* ---------------- 轮询：到点触发 + 过期补提 ---------------- */
  function checkReminders(){
    var now = Date.now(), changed = false;
    for(var i=0;i<memos.length;i++){
      var m = memos[i];
      if(!m.remindAt || m.done || m.ack || m.fired) continue;
      if(now >= m.remindAt){ m.fired = true; m.firedAt = now; changed = true; }
    }
    if(changed){
      saveMemo();
      renderMemo();
      renderRemStack(true);
      beep();
    } else {
      renderRemStack(false);
    }
  }

  /* ---------------- 时间选择弹层 ---------------- */
  /* ---------------- 快捷段 + 日期输入（今天 ~ 3 个自然月） ---------------- */
  function markOn(el, on){
    if(!el || !el.classList) return;
    if(on) el.classList.add('on'); else el.classList.remove('on');
  }
  function mdOf(ds){ return ds ? ((+ds.slice(5,7))+'/'+(+ds.slice(8,10))) : ''; }
  function syncRemindSeg(){
    var el = $('rmDate'); var v = el ? String(el.value || '') : '';
    var today = bjRangeMin(), tmr = bjClampDateStr(bjDateStr(Date.now() + 86400000));
    var b0 = $('rmDay0'), b1 = $('rmDay1');
    if(b0){ b0.textContent = '今天 ' + mdOf(today); markOn(b0, v === today); }
    if(b1){ b1.textContent = '明天 ' + mdOf(tmr); markOn(b1, v === tmr); }
  }
  function setRemindDate(ds){
    var el = $('rmDate'); if(!el) return;
    el.value = bjClampDateStr(ds);
    el.min = bjRangeMin();
    el.max = bjRangeMax();
    syncRemindSeg();
  }
  function openRemindPop(id, anchor){
    var m = memoById(id); if(!m) return;
    REM.popId = id;
    var n = bjNow(), ds, t;
    if(m.remindAt){
      ds = bjDateStr(m.remindAt);
      t  = bjHM(m.remindAt);
    } else {
      var hh = n.getUTCHours() + 1;                 /* 默认取最近的未来整点 */
      if(hh >= 24){ ds = bjDateStr(Date.now() + 86400000); t = '00:00'; }
      else { ds = bjRangeMin(); t = PAD(hh) + ':00'; }
    }
    setRemindDate(ds);
    $('rmTime').value = t;
    $('rmClear').disabled = !m.remindAt;
    var pop = $('rmPop');
    pop.hidden = false;
    var r = (anchor && anchor.getBoundingClientRect) ? anchor.getBoundingClientRect() : null;
    if(r && r.width){
      var w = 240, vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
      var left = r.right - w, top = r.bottom + 6;
      if(left < 10) left = 10;
      if(left + w > vw - 10) left = vw - w - 10;
      if(top + 210 > vh - 10) top = Math.max(10, r.top - 216);
      pop.style.left = left+'px';
      pop.style.top  = top+'px';
    } else {
      pop.style.left = 'calc(50% - 120px)';
      pop.style.top  = '30%';
    }
  }
  function closeRemindPop(){ $('rmPop').hidden = true; REM.popId = null; }
  function applyRemind(){
    var m = memoById(REM.popId); if(!m) return;
    var ds = $('rmDate') ? bjClampDateStr(String($('rmDate').value || '')) : bjRangeMin();
    var target = bjEpochOfInput(ds, String($('rmTime').value || ''));
    if(!target){ closeRemindPop(); return; }
    /* 一次性提醒：若落在过去（今天选的时刻已过）→ 顺延至次日同一时刻 */
    var guard = 0;
    while(target <= Date.now() && guard++ < 2) target += 86400000;
    if(target <= Date.now()) target = Date.now() + 60000;
    m.remindAt = target; m.fired = false; m.firedAt = 0; m.ack = false;
    saveMemo(); closeRemindPop(); renderMemo(); checkReminders();
  }
  function clearRemind(){
    var m = memoById(REM.popId); if(!m) return;
    delete m.remindAt; m.fired = false; m.ack = false;
    saveMemo(); closeRemindPop(); refreshMemoReminders();
  }

  /* ---------------- 初始化 ---------------- */
  function initReminder(){
    $('rmDay0').addEventListener('click', function(){ setRemindDate(bjRangeMin()); });
    $('rmDay1').addEventListener('click', function(){ setRemindDate(bjDateStr(Date.now() + 86400000)); });
    if($('rmDate') && $('rmDate').addEventListener) $('rmDate').addEventListener('change', syncRemindSeg);
    $('rmOk').addEventListener('click', applyRemind);
    $('rmClear').addEventListener('click', clearRemind);
    $('rmPop').addEventListener('click', function(e){
      if(e.target && e.target.id === 'rmPop') closeRemindPop();   /* 点弹层空白处收起 */
    });
    $('remStack').addEventListener('click', function(e){
      var t = e.target;
      if(!(t && t.closest && t.closest('.rm-know'))) return;
      var card = t.closest('.rm-card'); if(!card) return;
      var m = memoById(card.getAttribute('data-id')); if(!m) return;
      m.ack = true; saveMemo(); refreshMemoReminders();
    });
    if(window.addEventListener){
      window.addEventListener('pointerdown', unlockAudio, { once:true });
      window.addEventListener('keydown', function(e){ if(e.key === 'Escape') closeRemindPop(); });
    }
    renderRemStack(true);
    checkReminders();                       /* 启动即查 → 过期补提 */
    setInterval(checkReminders, 5000);      /* 5s 轮询（分钟级精度足够） */
  }
