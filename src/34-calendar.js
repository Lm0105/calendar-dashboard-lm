  /* =======================================================================
   * 节日
   * ===================================================================== */
  var SOLAR_FEST={'1-1':'元旦','2-14':'情人节','3-8':'妇女节','5-1':'劳动节','6-1':'儿童节','9-10':'教师节','10-1':'国庆节','12-25':'圣诞节'};
  function festival(m,d,lu){
    if(SOLAR_FEST[m+'-'+d]) return SOLAR_FEST[m+'-'+d];
    if(lu.lMonth===1&&lu.lDay===1) return '春节';
    if(lu.lMonth===1&&lu.lDay===15) return '元宵';
    if(lu.lMonth===5&&lu.lDay===5) return '端午';
    if(lu.lMonth===7&&lu.lDay===7) return '七夕';
    if(lu.lMonth===8&&lu.lDay===15) return '中秋';
    if(lu.lMonth===9&&lu.lDay===9) return '重阳';
    if(lu.lMonth===12&&lu.lDay===8) return '腊八';
    return null;
  }


  /* ---------------- 月历 · 排班 ---------------- */
  var SHIFT_KEY='dash_shift_v1';
  var CAL_KEY='dash_cal_v1';                 /* B5：面板展开状态 / 视图月份 持久化 */
  var SHIFT_CYCLE=['早','晚','休'];
  var SHIFT_CLS={'早':'zao','晚':'wan','休':'xiu'};
  var shifts = store(SHIFT_KEY) || {};
  var calPref = store(CAL_KEY) || {};
  var calMode='manual', viewY=null, viewM=null, sbSel='早';
  /* 视图是否跟随当前月份：默认跟随（打开即当前月、跨月自动切换）；手动翻页后暂停，点「今天」恢复 */
  var followToday=true;
  function key3(y,m,d){ return y+'-'+PAD(m)+'-'+PAD(d); }
  function saveShifts(){ store(SHIFT_KEY, shifts); }
  function saveCalPref(){ store(CAL_KEY, { open:shiftOpen }); /* 不再持久化月份：每次打开都从当前月开始 */ }

  /* B1：撤销栈（保存 shifts 快照，最多 20 步） */
  var undoStack=[];
  function updateUndoBtn(){ var b=$('undoBtn'); if(b) b.disabled = !undoStack.length; }
  function pushUndo(){
    try{ undoStack.push(JSON.stringify(shifts)); }catch(e){ undoStack.push('{}'); }
    if(undoStack.length>20) undoStack.shift();
    updateUndoBtn();
  }
  function doUndo(){
    if(!undoStack.length) return;
    try{ shifts = JSON.parse(undoStack.pop()); }catch(e){}
    saveShifts(); renderCalendar(LAST.info); updateUndoBtn(); sbMsg('已撤销上一步');
  }
  $('undoBtn').addEventListener('click', doUndo);
  /* Ctrl/Cmd+Z 撤销（仅在排班面板展开时；guard 兼容无 addEventListener 的环境） */
  if(document.addEventListener){
    document.addEventListener('keydown', function(e){
      if((e.ctrlKey||e.metaKey) && (e.key==='z'||e.key==='Z') && shiftOpen){ e.preventDefault(); doUndo(); }
    });
  }

  function renderCalendar(info){
    if(!info) return;
    if(followToday || viewY===null){ viewY=info.solar.y; viewM=info.solar.m; }
    var y=viewY, m=viewM, ty=info.solar.y, tm=info.solar.m, td=info.solar.d;
    var startWd=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7;
    var dim=new Date(Date.UTC(y,m,0)).getUTCDate();
    var termMap={};
    LC.yearTerms(y).forEach(function(t){ var d=new Date(t.ts); if(d.getUTCMonth()+1===m) termMap[d.getUTCDate()]=t.name; });
    var heads=['一','二','三','四','五','六','日'];
    var html=heads.map(function(h,i){ return '<div class="cal-head'+(i>=5?' wk':'')+'" role="columnheader">'+h+'</div>'; }).join('');
    for(var i=0;i<startWd;i++) html += '<div class="cal-cell empty" role="gridcell" aria-hidden="true"></div>';
    var stat={'早':0,'晚':0,'休':0};
    for(var d=1; d<=dim; d++){
      var lu=LC.solar2lunar(y,m,d), term=termMap[d], fest=term?null:festival(m,d,lu);
      var lunarFull=LC.lunarMonthCn(lu.lMonth,lu.isLeap)+LC.lunarDayCn(lu.lDay);
      /* C5：格内农历仅在 节气/节日/初一 显示，完整信息走 title / aria-label */
      var ld=term?term:(fest?fest:(lu.lDay===1?LC.lunarMonthCn(lu.lMonth,lu.isLeap):''));
      var k3=key3(y,m,d), sh=shifts[k3];
      if(sh) stat[sh]++;
      var isToday=(y===ty && m===tm && d===td);
      var cls='cal-cell'+(isToday?' today':'')+(term?' term':'')+(fest?' holiday':'')+(sh?(' c-'+SHIFT_CLS[sh]):'');
      var mc = term?'term':(fest?'holiday':(lu.lDay===1?'lunar':''));
      var badge = sh ? '<span class="sh-badge sc-'+SHIFT_CLS[sh]+'">'+sh+'</span>' : '';
      var tip = y+'年'+m+'月'+d+'日 · 农历'+lunarFull+(term?(' · 节气'+term):'')+(fest?(' · '+fest):'')+(sh?(' · 班次'+sh):'')+(isToday?' · 今天':'');
      /* B2：roving tabindex —— 今日可 Tab 进入，其余用方向键移动 */
      html += '<div class="'+cls+'" role="gridcell" tabindex="'+(isToday?0:-1)+'" aria-label="'+esc(tip)+'" title="'+esc(tip)+'" data-day="'+d+'">'+
              badge+'<span class="mark '+mc+'"></span><span class="sd">'+d+'</span><span class="ld">'+ld+'</span></div>';
    }
    $('calGrid').innerHTML = html;
    $('calTitle').textContent = y+'年'+m+'月';
    $('calSub').textContent = '农历' + LC.lunarMonthCn(LC.solar2lunar(y,m,15).lMonth, false);
    var sorted = stat['早']+stat['晚']+stat['休'], unset = dim - sorted, worked = stat['早']+stat['晚'];
    /* C4：新增出勤统计 + 一键跳未排 */
    $('shiftStat').innerHTML =
      '<span class="ss sc-zao">早 <b>'+stat['早']+'</b></span>'+
      '<span class="ss sc-wan">晚 <b>'+stat['晚']+'</b></span>'+
      '<span class="ss sc-xiu">休 <b>'+stat['休']+'</b></span>'+
      '<span class="ss ss-dim">未排 <b>'+unset+'</b></span>'+
      '<span class="ss worked">出勤 <b>'+worked+'</b> 天</span>'+
      (unset>0 ? '<span class="ss clickable" id="jumpUnset" title="定位到本月第一个未排日">跳未排 →</span>' : '');
    /* 当前视图不在本月时，高亮「今天」按钮，提示可一键回到当前月 */
    var todayBtn=$('calToday'); if(todayBtn) todayBtn.classList.toggle('active', (y!==ty || m!==tm));
  }

  function calGo(delta){
    if(viewY===null && LAST.info){ viewY=LAST.info.solar.y; viewM=LAST.info.solar.m; }
    followToday=false;                 /* 手动翻页：暂停跟随当前月 */
    var mm=viewM+delta, yy=viewY;
    if(mm<1){ mm=12; yy--; } else if(mm>12){ mm=1; yy++; }
    viewY=yy; viewM=mm; renderCalendar(LAST.info); saveCalPref();
  }
  $('calPrev').addEventListener('click', function(){ calGo(-1); });
  $('calNext').addEventListener('click', function(){ calGo(1); });
  $('calToday').addEventListener('click', function(){ if(LAST.info){ followToday=true; viewY=LAST.info.solar.y; viewM=LAST.info.solar.m; renderCalendar(LAST.info); } });

  // 排班下拉：默认收起，未展开时禁止编辑（防误触）
  var shiftOpen = false;
  function setShiftOpen(open){
    shiftOpen = !!open;
    var body = $('shiftBody'); if(body) body.hidden = !shiftOpen;
    var head = $('shiftHead');
    if(head){ head.classList.toggle('open', shiftOpen); if(head.setAttribute) head.setAttribute('aria-expanded', shiftOpen?'true':'false'); }
    var caret = $('shiftCaret'); if(caret) caret.innerHTML = icon('chevron') + ' ' + (shiftOpen ? '收起' : '展开');
    $('calGrid').classList.toggle('editable', shiftOpen && calMode==='manual');
    sbMsg(shiftOpen ? (calMode==='manual' ? '手动：点击日期格依次切换 早 → 晚 → 休 → 清除' : '选择起止日期，指定固定班次或轮值序列') : '');
    saveCalPref();
  }
  $('shiftHead').addEventListener('click', function(){ setShiftOpen(!shiftOpen); });

  function setCalMode(mode){
    calMode = mode;
    $('segManual').classList.toggle('active', mode==='manual');
    $('segBatch').classList.toggle('active', mode==='batch');
    $('shiftBatch').hidden = (mode!=='batch');
    if(shiftOpen){
      $('calGrid').classList.toggle('editable', mode==='manual');
      sbMsg(mode==='manual' ? '手动：点击日期格依次切换 早 → 晚 → 休 → 清除' : '选择起止日期，指定固定班次或轮值序列');
    }
  }
  $('segManual').addEventListener('click', function(){ setCalMode('manual'); });
  $('segBatch').addEventListener('click', function(){ setCalMode('batch'); });

  /* 手动：仅在「已展开排班 且 手动模式」时生效（点击 / 键盘均走这里） */
  function toggleShiftAt(dimUnused, d){
    var k3 = key3(viewY, viewM, d), cur = shifts[k3];
    var next = SHIFT_CYCLE[SHIFT_CYCLE.indexOf(cur)+1];
    pushUndo();
    if(next===undefined) delete shifts[k3]; else shifts[k3]=next;
    saveShifts(); renderCalendar(LAST.info);
  }
  $('calGrid').addEventListener('click', function(e){
    if(!shiftOpen || calMode!=='manual') return;
    var cell = e.target.closest ? e.target.closest('.cal-cell') : null;
    if(!cell || cell.classList.contains('empty')) return;
    var d = +cell.getAttribute('data-day'); if(!d) return;
    toggleShiftAt(0, d);
  });

  /* B2：日历键盘导航（方向键移动、Enter/Space 切换） */
  function calCells(){ return qsa('#calGrid .cal-cell'); }
  function focusCellIdle(i){
    var cells = calCells(); if(!cells.length) return;
    i = Math.max(0, Math.min(cells.length-1, i));
    if(cells[i].focus) cells[i].focus();
  }
  $('calGrid').addEventListener('keydown', function(e){
    var cells = calCells(); if(!cells.length) return;
    var cur=-1; for(var i=0;i<cells.length;i++){ if(cells[i]===e.target){ cur=i; break; } }
    if(cur<0) return;
    var k=e.key, next=-1;
    if(k==='ArrowRight') next=cur+1;
    else if(k==='ArrowLeft') next=cur-1;
    else if(k==='ArrowDown') next=cur+7;
    else if(k==='ArrowUp') next=cur-7;
    else if(k==='Enter' || k===' ' || k==='Spacebar'){
      e.preventDefault();
      if(shiftOpen && calMode==='manual'){
        var cell=cells[cur];
        if(cell && !cell.classList.contains('empty')){
          var d=+cell.getAttribute('data-day'); if(d){ toggleShiftAt(0, d); focusCellIdle(cur); }
        }
      }
      return;
    } else { return; }
    e.preventDefault(); focusCellIdle(next);
  });

  /* C4：一键跳转到本月第一个未排日并闪烁定位 */
  function firstUnsetDay(y,m,dim){ for(var d=1;d<=dim;d++){ if(!shifts[key3(y,m,d)]) return d; } return 0; }
  $('shiftStat').addEventListener('click', function(e){
    var t = e.target.closest ? e.target.closest('#jumpUnset') : null; if(!t) return;
    var dim = new Date(Date.UTC(viewY,viewM,0)).getUTCDate();
    var d = firstUnsetDay(viewY,viewM,dim);
    if(!d){ sbMsg('本月已排满'); return; }
    var cells = qsa('#calGrid .cal-cell[data-day="'+d+'"]');
    if(cells && cells[0]){
      cells[0].classList.add('flash');
      if(cells[0].scrollIntoView) cells[0].scrollIntoView({ block:'nearest' });
      setTimeout(function(){ cells[0].classList.remove('flash'); }, 1200);
    }
    sbMsg('本月未排：'+d+' 日起');
  });

  setShiftOpen(!!calPref.open); // B5：恢复上次展开状态（默认收起）
  updateUndoBtn();

  // 批量：区间 + 固定班次 或 轮值序列
  function parseD(v){ var p=String(v||'').split('-'); return p.length===3?{y:+p[0],m:+p[1],d:+p[2]}:null; }
  function addDays(b,n){ var t=new Date(Date.UTC(b.y,b.m-1,b.d+n)); return {y:t.getUTCFullYear(),m:t.getUTCMonth()+1,d:t.getUTCDate()}; }
  function rangeDays(s,e){
    var a=s, b=e;
    if(Date.UTC(b.y,b.m-1,b.d) < Date.UTC(a.y,a.m-1,a.d)){ a=e; b=s; }
    return { s:a, n: Math.round((Date.UTC(b.y,b.m-1,b.d)-Date.UTC(a.y,a.m-1,a.d))/86400000)+1 };
  }
  function sbMsg(t){ var el=$('sbMsg'); if(el) el.textContent=t; }
  function normalizeSeq(v){ return String(v||'').replace(/白/g,'早').replace(/夜/g,'晚').split('')
    .filter(function(c){ return SHIFT_CYCLE.indexOf(c)>=0; }).join(''); }
  function applyBatch(){
    var s=parseD($('sbStart').value), e=parseD($('sbEnd').value);
    if(!s||!e){ sbMsg('请先选择起止日期'); return; }
    var r=rangeDays(s,e), seq=normalizeSeq($('sbSeq').value), i, dd;
    pushUndo();
    if(seq){
      for(i=0;i<r.n;i++){ dd=addDays(r.s,i); shifts[key3(dd.y,dd.m,dd.d)] = seq.charAt(i%seq.length); }
      sbMsg('已按序列「'+seq+'」排入 '+r.n+' 天');
    } else {
      for(i=0;i<r.n;i++){ dd=addDays(r.s,i); shifts[key3(dd.y,dd.m,dd.d)] = sbSel; }
      sbMsg('已将区间设为「'+sbSel+'」，共 '+r.n+' 天');
    }
    saveShifts(); followToday=false; viewY=r.s.y; viewM=r.s.m; renderCalendar(LAST.info); saveCalPref();
  }
  function clearBatch(){
    var s=parseD($('sbStart').value), e=parseD($('sbEnd').value);
    if(!s||!e){ sbMsg('请先选择起止日期'); return; }
    var r=rangeDays(s,e), i, dd;
    pushUndo();
    for(i=0;i<r.n;i++){ dd=addDays(r.s,i); delete shifts[key3(dd.y,dd.m,dd.d)]; }
    saveShifts(); sbMsg('已清空该区间，共 '+r.n+' 天'); renderCalendar(LAST.info);
  }
  $('sbApply').addEventListener('click', applyBatch);
  $('sbClear').addEventListener('click', clearBatch);
  Array.prototype.forEach.call(qsa('.shift-pick'), function(b){
    b.addEventListener('click', function(){
      sbSel = b.getAttribute('data-s');
      Array.prototype.forEach.call(qsa('.shift-pick'), function(x){ x.classList.toggle('active', x===b); });
      $('sbSeq').value=''; sbMsg('已选「'+sbSel+'」，或填写轮值序列');
    });
  });
  Array.prototype.forEach.call(qsa('.sb-presets button'), function(b){
    b.addEventListener('click', function(){ $('sbSeq').value=b.getAttribute('data-preset'); sbMsg('序列：'+b.getAttribute('data-preset')); });
  });
  (function initShiftUI(){
    var n=bjNow(), t0={y:n.getUTCFullYear(),m:n.getUTCMonth()+1,d:n.getUTCDate()}, t1=addDays(t0,6);
    $('sbStart').value=key3(t0.y,t0.m,t0.d); $('sbEnd').value=key3(t1.y,t1.m,t1.d);
    setCalMode('manual');
  })();
