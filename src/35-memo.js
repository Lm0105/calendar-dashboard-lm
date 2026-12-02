  /* =======================================================================
   * 备忘（本地持久化）
   * ===================================================================== */
  var MEMO_KEY='dash_memo_v1';
  var MEMO_FOLD_KEY='dash_memo_fold_v1';   /* v1.18.0：按日期分组折叠状态（仅 UI 态，不入导出） */
  var memos = store(MEMO_KEY) || [];
  var memoFolded = store(MEMO_FOLD_KEY) || {};
  var memoMenuId = null;                   /* v1.21.0：展开操作行的条目 id（主按键 ⋯ 控制） */
  var memoTool = null;                     /* v1.21.0：操作行内子编辑器 'note' | 'subs' | null */
  var memoQuery = '';                      /* v1.20.0：搜索关键词（UI 已撤，预留接口见 memoSetFilter） */
  var memoOpenOnly = false;                /* v1.20.0：只看未完成（同上，预留） */
  var memoDragId = null;                   /* v1.20.0：拖拽排序拖起条目 id */
  function saveMemo(){ store(MEMO_KEY, memos); }
  /* ---- 按创建日期（北京时间）分组归纳（v1.18.0） ---- */
  /* 创建时间：新条目显式记 ct；旧数据从 id 前 13 位（Date.now）还原，越界视为无日期 */
  function memoCt(m){
    if(m.ct) return m.ct;
    var t = parseInt(String(m.id).slice(0,13),10);
    return (t >= 1577836800000 && t < 1893456000000) ? t : 0;   /* 2020-01-01 ~ 2030-01-01 */
  }
  function memoDayKey(m){
    var ct = memoCt(m); if(!ct) return '';
    var d = bjDateOf(ct);
    return d.getUTCFullYear()+'-'+PAD(d.getUTCMonth()+1)+'-'+PAD(d.getUTCDate());
  }
  function memoDayLabel(key){
    if(key==='@pin') return '📌 置顶';
    if(!key) return '更早';
    var p=key.split('-'), y=+p[0], mo=+p[1]-1, d=+p[2], n=bjNow();
    var md=(mo+1)+'月'+d+'日';
    if(y!==n.getUTCFullYear()) return y+'/'+(mo+1)+'/'+d;
    var diff=Math.round((Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate())-
                         Date.UTC(y,mo,d))/86400000);
    if(diff===0) return md+' · 今天';
    if(diff===1) return md+' · 昨天';
    if(diff===2) return md+' · 前天';
    return md;
  }
  function memoNewId(){ return Date.now()+''+Math.floor(Math.random()*999); }
  /* ---- v1.20.0：过滤（搜索 + 只看未完成） ---- */
  function memoMatch(m){
    if(memoOpenOnly && m.done) return false;
    if(memoQuery){
      var hay=(m.text+' '+(m.note||'')+' '+((m.subs||[]).map(function(s){return s.text;}).join(' '))).toLowerCase();
      if(hay.indexOf(memoQuery.toLowerCase())<0) return false;
    }
    return true;
  }
  /* ---- v1.20.0：每日重复 —— 跨日自动复位 done ---- */
  function memoDailyReset(){
    var ch=false;
    memos.forEach(function(m){
      if(m.repeat==='daily' && m.done && m.doneAt && bjDayDiff(m.doneAt)<0){ m.done=false; delete m.doneAt; ch=true; }
    });
    if(ch) saveMemo();
    return ch;
  }
  /* ---- v1.20.0：完成统计（今日 / 本周，周一为始，北京时区） ---- */
  function memoStats(){
    var today=0, week=0, n=bjNow();
    var ws=Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate())-((n.getUTCDay()+6)%7)*86400000;
    memos.forEach(function(m){
      if(!m.done || !m.doneAt) return;
      if(bjDayDiff(m.doneAt)===0) today++;
      if(m.doneAt>=ws && m.doneAt<ws+7*86400000) week++;
    });
    return { today:today, week:week };
  }
  function memoItemHtml(m){
    /* P1-5：删除入口改为原生 button，键盘可达且默认可见 */
    /* v1.19.0 进度备注 / v1.20.0 子任务 / v1.21.0 主按键 ⋯ + 操作行（沿用排班管理思路：
       条目主行只留 勾选 + 正文 + 小钟 + ⋯，置顶/子任务/备注/每日/删除全部收进操作行，防误触） */
    var menu = memoMenuId === m.id;
    var editing = menu && memoTool === 'note';
    var subs = m.subs || [];
    var sd = subs.filter(function(s){ return s.done; }).length;
    var progHtml = subs.length ?
      '<span class="sub-prog" title="子任务进度"><span class="sub-bar"><i style="width:'+Math.round(sd/subs.length*100)+'%"></i></span>'+sd+'/'+subs.length+'</span>' : '';
    var noteHtml = m.note ? '<span class="memo-note-tx">'+esc(m.note)+'</span>' : '';
    var flags = (m.pin?'<span class="pin-flag">置顶</span>':'')+(m.repeat==='daily'?'<span class="rp-flag">每日</span>':'');
    var subsHtml = (menu && memoTool === 'subs') ?
      '<div class="memo-subs">'+subs.map(function(s){
        return '<div class="sub-row" data-sid="'+s.id+'"><span class="scb'+(s.done?' on':'')+'">✓</span>'+
          '<span class="stx'+(s.done?' done':'')+'">'+esc(s.text)+'</span>'+
          '<button type="button" class="sdl" data-act="sub-del" aria-label="删除子任务" title="删除子任务">✕</button></div>';
      }).join('')+
      '<div class="sub-add"><input id="subInput" type="text" class="sub-in" maxlength="40" placeholder="添加子任务，回车确认…">'+
      '<button type="button" data-act="sub-add" title="添加子任务">＋</button></div></div>' : '';
    var editHtml = editing ?
      '<div class="memo-note-edit"><input id="noteInput" type="text" class="note-in" maxlength="60" placeholder="进度备注，回车保存 / Esc 取消…" value="'+esc(m.note||'')+'">'+
      '<button type="button" class="note-ok" data-act="note-ok" title="保存备注">存</button>'+
      (m.note?'<button type="button" class="note-rm" data-act="note-rm" title="清除备注">清</button>':'')+'</div>' : '';
    var opsHtml = menu ?
      '<div class="memo-ops">'+
      '<button type="button" class="op pn'+(m.pin?' on':'')+'" title="'+(m.pin?'取消置顶':'置顶')+'">'+(m.pin?'取消置顶':'📌 置顶')+'</button>'+
      '<button type="button" class="op st'+(memoTool==='subs'?' on':'')+'">☰ 子任务</button>'+
      '<button type="button" class="op nt'+(memoTool==='note'?' on':'')+'">✎ 备注</button>'+
      '<button type="button" class="op rp'+(m.repeat==='daily'?' on':'')+'" title="完成后次日自动复位">'+(m.repeat==='daily'?'取消每日':'↻ 每日')+'</button>'+
      '<button type="button" class="op dl" aria-label="删除备忘" title="删除（Toast 可撤销）">删除</button>'+
      '</div>' : '';
    return '<li class="memo-item'+(m.done?' done':'')+(editing?' editing':'')+(m.pin?' pinned':'')+(memoDragId===m.id?' dragging':'')+'" data-id="'+m.id+'" draggable="true">'+
      '<span class="cb">✓</span>'+
      '<span class="memo-main"><span class="tx">'+esc(m.text)+'</span>'+flags+progHtml+noteHtml+'</span>'+
      memoRemindHtml(m)+
      '<button type="button" class="mg" aria-label="操作" aria-expanded="'+(menu?'true':'false')+'" title="操作（置顶 / 子任务 / 备注 / 每日 / 删除）">⋯</button>'+
      subsHtml+opsHtml+editHtml+'</li>';
  }
  function memoGroupHtml(key, items){
    var open = !memoFolded[key];
    var left = items.filter(function(m){ return !m.done; }).length;
    return '<li class="memo-date'+(key==='@pin'?' pin':'')+(open?'':' closed')+'" data-day="'+key+'" role="button" tabindex="0" aria-expanded="'+(open?'true':'false')+'" title="点击'+(open?'折叠':'展开')+'">'+
      '<span class="memo-date-arrow" aria-hidden="true">▾</span>'+
      '<span class="memo-date-tx">'+esc(memoDayLabel(key))+'</span>'+
      '<span class="memo-date-n">'+left+'/'+items.length+'</span></li>'+
      (open ? items.map(memoItemHtml).join('') : '');
  }
  function renderMemo(){
    var list=$('memoList'); if(!list) return;
    memoDailyReset();
    /* P1-6：空态给出下一步动作（点示例 / 直接输入） */
    if(!memos.length){ list.innerHTML='<li class="memo-empty">还没有备忘 · <button type="button" id="memoDemo">添加一条示例</button>，或在上方输入后回车</li>'; }
    else{
      var view = memos.filter(memoMatch);
      if(!view.length){ list.innerHTML='<li class="memo-empty">没有符合条件的事项'+(memoQuery?'（关键词：'+esc(memoQuery)+'）':'')+'</li>'; }
      else{
        /* v1.20.0：置顶组置首；其余按日期分组（memos 本身新→旧，分组天然按日期倒序） */
        var pins = view.filter(function(m){ return m.pin; });
        var rest = view.filter(function(m){ return !m.pin; });
        var groups=[], idx={};
        rest.forEach(function(m){
          var k=memoDayKey(m);
          if(!idx[k]){ idx[k]=[]; groups.push({ key:k, items:idx[k] }); }
          idx[k].push(m);
        });
        list.innerHTML = (pins.length ? memoGroupHtml('@pin',pins) : '') +
          groups.map(function(g){ return memoGroupHtml(g.key, g.items); }).join('');
      }
    }
    var left = memos.filter(function(m){ return !m.done; }).length;
    $('memoCount').textContent = left + ' / ' + memos.length + ' 条';
    var st = memoStats();
    $('memoStats').textContent = '今日完成 ' + st.today + ' · 本周完成 ' + st.week;
  }
  function addMemo(){
    var v=$('memoInput').value.trim(); if(!v) return;
    memos.unshift({ id: memoNewId(), ct: Date.now(), text:v, done:false });
    $('memoInput').value=''; saveMemo(); renderMemo();
  }
  function toggleMemoFold(k){
    if(memoFolded[k]) delete memoFolded[k]; else memoFolded[k]=1;
    store(MEMO_FOLD_KEY, memoFolded); renderMemo();
  }
  /* v1.19.0：进度备注 —— 保存 / 清除（v1.21.0：编辑器收起，操作行保持展开） */
  function memoIdx(id){ for(var i=0;i<memos.length;i++) if(memos[i].id===id) return i; return -1; }
  function noteAction(id, act){
    var idx=memoIdx(id); if(idx<0) return;
    if(act==='note-ok'){
      var inp=document.getElementById('noteInput');
      var v=inp ? String(inp.value||'').trim() : '';
      if(v) memos[idx].note=v; else delete memos[idx].note;
    }
    else delete memos[idx].note;
    memoTool=null; saveMemo(); renderMemo();
  }
  /* v1.20.0：子任务 —— 添加 / 勾选 / 删除 */
  function subAction(id, act, sid){
    var idx=memoIdx(id); if(idx<0) return;
    var m=memos[idx]; if(!m.subs) m.subs=[];
    if(act==='sub-add'){
      var inp=document.getElementById('subInput');
      var v=inp ? String(inp.value||'').trim() : '';
      if(v) m.subs.push({ id:memoNewId(), text:v, done:false });
    }
    else if(act==='sub-del') m.subs=m.subs.filter(function(s){ return s.id!==sid; });
    else if(act==='sub-toggle') m.subs.forEach(function(s){ if(s.id===sid) s.done=!s.done; });
    if(!m.subs.length && act==='sub-del') delete m.subs;
    saveMemo(); renderMemo();
  }
  /* v1.21.0：搜索 / 过滤预留接口（UI 已撤，供后续版本或测试钩子调用） */
  function memoSetFilter(q, openOnly){
    memoQuery=String(q||'').trim(); memoOpenOnly=!!openOnly; renderMemo();
  }
  $('memoAdd').addEventListener('click', addMemo);
  $('memoInput').addEventListener('keydown', function(e){ if(e.key==='Enter'){ e.preventDefault(); addMemo(); } });
  /* v1.21.0：搜索栏 UI 已撤（预留接口 memoSetFilter，见 90-app __API 与本函数），监听一并撤除 */
  $('memoList').addEventListener('click', function(e){
    /* v1.18.0：日期组头点击折叠 / 展开 */
    var hd = e.target.closest ? e.target.closest('.memo-date') : null;
    if(hd){ toggleMemoFold(hd.getAttribute('data-day')); return; }
    /* v1.19.0 / v1.20.0：行内编辑器动作（备注 存/清 · 子任务 添加/删） */
    var act = e.target.getAttribute ? e.target.getAttribute('data-act') : null;
    if(act==='note-ok' || act==='note-rm' || act==='sub-add' || act==='sub-del'){
      var liA = e.target.closest ? e.target.closest('.memo-item') : null;
      if(!liA) return;
      var idA = liA.getAttribute('data-id');
      if(act==='note-ok' || act==='note-rm') noteAction(idA, act);
      else{
        var rowA = e.target.closest ? e.target.closest('.sub-row') : null;
        subAction(idA, act, rowA ? rowA.getAttribute('data-sid') : null);
      }
      return;
    }
    var li = e.target.closest ? e.target.closest('.memo-item') : null; if(!li) return;
    var id = li.getAttribute('data-id');
    var idx = memoIdx(id); if(idx<0) return;
    /* 小钟：打开提醒时间弹层（由 43-reminder 承载；主行保留钟形作状态显示 + 直达入口） */
    var rmEl = (e.target.closest && e.target.closest('.rm')) || null;
    if(rmEl){ openRemindPop(id, rmEl); return; }
    /* v1.20.0：子任务行（勾选 / 删） */
    var row = e.target.closest ? e.target.closest('.sub-row') : null;
    if(row){
      var sid = row.getAttribute('data-sid');
      if(e.target.classList.contains('scb')){ subAction(id,'sub-toggle',sid); return; }
      if(e.target.closest('.sdl')){ subAction(id,'sub-del',sid); return; }
      return;
    }
    /* v1.21.0：主按键 ⋯ —— 开 / 合操作行（同时收起子编辑器） */
    if(e.target.closest && e.target.closest('.mg')){
      memoMenuId = (memoMenuId===id) ? null : id;
      memoTool = null;
      renderMemo(); return;
    }
    /* v1.21.0：操作行内功能键 */
    var opEl = e.target.closest ? e.target.closest('.op') : null;
    if(opEl){
      if(opEl.classList.contains('pn')){
        memos[idx].pin=!memos[idx].pin; if(!memos[idx].pin) delete memos[idx].pin;
        saveMemo(); renderMemo(); return;
      }
      if(opEl.classList.contains('st')){
        memoTool = (memoTool==='subs') ? null : 'subs'; renderMemo();
        var sin=document.getElementById('subInput'); if(sin && sin.focus) sin.focus();
        return;
      }
      if(opEl.classList.contains('nt')){
        memoTool = (memoTool==='note') ? null : 'note'; renderMemo();
        var nin=document.getElementById('noteInput'); if(nin && nin.focus) nin.focus();
        return;
      }
      if(opEl.classList.contains('rp')){
        if(memos[idx].repeat==='daily'){ delete memos[idx].repeat; }
        else memos[idx].repeat='daily';
        saveMemo(); renderMemo(); return;
      }
      if(opEl.classList.contains('dl')){
        memoMenuId=null; memoTool=null;
        if(typeof polishDeleteMemo === 'function'){ polishDeleteMemo(idx); return; }
        memos.splice(idx,1); saveMemo(); renderMemo(); renderRemStack(true); return;
      }
      return;
    }
    if(e.target.classList.contains('cb')){
      memos[idx].done = !memos[idx].done;
      if(memos[idx].done) memos[idx].doneAt=Date.now(); else delete memos[idx].doneAt;
    }
    else return;
    saveMemo(); renderMemo(); renderRemStack(true);
  });
  /* v1.20.0：拖拽排序（HTML5 DnD，落点即新序，随 memos 数组持久化） */
  $('memoList').addEventListener('dragstart', function(e){
    var li = e.target.closest ? e.target.closest('.memo-item') :
      (e.target.classList && e.target.classList.contains('memo-item') ? e.target : null);
    if(!li) return;
    memoDragId = li.getAttribute('data-id');
    li.classList.add('dragging');
    if(e.dataTransfer){ e.dataTransfer.effectAllowed='move'; try{ e.dataTransfer.setData('text/plain', memoDragId); }catch(ex){} }
  });
  $('memoList').addEventListener('dragover', function(e){ if(memoDragId && e.preventDefault) e.preventDefault(); });
  $('memoList').addEventListener('drop', function(e){
    if(!memoDragId) return;
    if(e.preventDefault) e.preventDefault();
    var li = e.target.closest ? e.target.closest('.memo-item') : null;
    if(li){
      var tid = li.getAttribute('data-id');
      var a = memoIdx(memoDragId);
      if(tid && tid!==memoDragId && a>=0){
        var it = memos.splice(a,1)[0];
        memos.splice(memoIdx(tid), 0, it);
        saveMemo();
      }
    }
    memoDragId=null; renderMemo();
  });
  $('memoList').addEventListener('dragend', function(){ memoDragId=null; renderMemo(); });
  /* v1.18.0：组头键盘可达（Enter / Space 折叠）；v1.19.0：备注编辑器 Enter 存 / Esc 取消；
     v1.20.0：子任务输入框 Enter 添加 / Esc 收起 */
  $('memoList').addEventListener('keydown', function(e){
    var cls = e.target.classList;
    var inNote = cls && cls.contains('note-in');
    var inSub = cls && cls.contains('sub-in');
    if(inNote && e.key==='Enter'){
      e.preventDefault();
      var liE = e.target.closest ? e.target.closest('.memo-item') : null;
      if(liE) noteAction(liE.getAttribute('data-id'), 'note-ok');
      return;
    }
    if(inSub && e.key==='Enter'){
      e.preventDefault();
      var liS = e.target.closest ? e.target.closest('.memo-item') : null;
      if(liS) subAction(liS.getAttribute('data-id'), 'sub-add', null);
      return;
    }
    if((inNote || inSub) && e.key==='Escape'){
      memoTool=null; renderMemo(); return;
    }
    if(e.key!=='Enter' && e.key!==' ') return;
    var hd = e.target.closest ? e.target.closest('.memo-date') : null;
    if(hd){ e.preventDefault(); toggleMemoFold(hd.getAttribute('data-day')); }
  });
  /* v1.20.0：每分钟重渲染备忘 —— 兜底每日重复复位 + 跨日后组头「今天/昨天」标签自动刷新 */
  setInterval(renderMemo, 60000);

  /* =======================================================================
   * B6：数据导出 / 导入（主题·地点·备忘·排班·视图 合并为单个 JSON）
   * ===================================================================== */
  /* P0-3：补齐面板显隐/排序、常用位置两键 —— 导出才是真正的全量备份 */
  /* B2：补 dash_theme_pack_v1 —— 主题包随导出走，跨设备可迁移（契约 §7.4） */
  var DATA_KEYS=['dash_theme_v1','dash_loc_v1','dash_memo_v1','dash_shift_v1','dash_cal_v1',
    'dash_colors_v1','dash_signature_v1','dash_panels_v1','dash_fav_v1','dash_theme_pack_v1'];
  function exportData(){
    var out={ app:'calendar-dashboard-lm', v:2, exportedAt:new Date().toISOString(), data:{} };
    try{ DATA_KEYS.forEach(function(k){ var v=localStorage.getItem(k); if(v!=null) out.data[k]=v; }); }catch(e){}
    var blob=new Blob([JSON.stringify(out,null,2)],{type:'application/json'});
    var url=URL.createObjectURL(blob), a=document.createElement('a');
    var d=bjNow();
    a.href=url; a.download='dashboard-backup-'+d.getUTCFullYear()+'-'+PAD(d.getUTCMonth()+1)+'-'+PAD(d.getUTCDate())+'.json';
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); if(a.remove) a.remove(); },0);
  }
  function importData(file){
    var r=new FileReader();
    r.onload=function(){
      try{
        var o=JSON.parse(r.result);
        if(!o || !o.data) throw new Error('bad');
        /* v1 / v2 都兼容；导入会覆盖本地数据，先给用户一次反悔机会 */
        if(window.confirm && !window.confirm('导入将覆盖当前主题、备忘、排班等本地数据，确定继续？')) return;
        Object.keys(o.data).forEach(function(k){ if(DATA_KEYS.indexOf(k)>=0) localStorage.setItem(k, o.data[k]); });
        location.reload();
      }catch(e){ alert('导入失败：文件格式不正确'); }
    };
    r.readAsText(file);
  }
  $('dataExport').addEventListener('click', exportData);
  $('dataImport').addEventListener('click', function(){ $('importFile').click(); });
  $('importFile').addEventListener('change', function(e){ if(e.target.files && e.target.files[0]) importData(e.target.files[0]); });
