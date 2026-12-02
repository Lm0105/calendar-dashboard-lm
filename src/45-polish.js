  /* ==========================================================================
     45-polish.js — v1.9.2 交互增强层（渐进增强，可整层回退）
     --------------------------------------------------------------------------
     落地的建议：
       P0-3 导出键全量（改在 35-memo.js）   P1-1 / P1-2 键盘可达
       P1-3 / P1-4 弹层定位、焦点、Esc      P1-5 删除撤销 + 按钮常驻
       P1-6 空态引导                        P1-7 月历重建焦点保持
       P1-8 提醒浮层上限与折叠              N9 天气失败态重试（迁入天气面板）
       N1 命令面板与快捷键体系              N5 统一 Toast / live region
       N7 减少动效识别                      N9 天气失败态与重试
     --------------------------------------------------------------------------
     工程约束：
       1) 本模块拼接在 90-app.js 之后 —— 启动已完成，可安全包装既有函数。
       2) 所有 DOM 高级 API 均做能力检测；validate.js 的极简模拟 DOM 下
          整层静默降级，不影响既有功能回归。
       3) 不含任何个人资产、外部依赖与网络请求；个人签名 / 凭证仍走原通道。
     ========================================================================== */

  var POLISH = {
    version:'__PKG_VERSION__', undo:null, undoToastId:'', toastSeq:0,
    cmdOpen:false, cmdIndex:0, cmdItems:[], pPending:false,
    lastFocus:{}, openPops:{}, reduced:false, folded:false, cache:{}
  };

  /* ---------------- 通用：能力检测 + 只在变化时写 DOM ---------------- */
  function pSafe(fn){ try{ return fn(); }catch(e){ return null; } }
  function pFocus(el){ pSafe(function(){ if(el && el.focus) el.focus(); }); }
  function pVal(el){ if(!el) return ''; return String(el.textContent || el.innerHTML || '').trim(); }
  function pSetTxt(el, v){
    if(!el) return; v=String(v);
    var k=(el.id||'anon')+':t';
    if(POLISH.cache[k]===v) return;
    POLISH.cache[k]=v; el.textContent=v;
  }
  function pClick(id){ pSafe(function(){ var el=$(id); if(el && el.click) el.click(); }); }

  /* ---------------- N9：天气失败态手动重试（v1.9.1 迁入天气面板） ----------------
     摘要条移除后，重试入口改为天气面板内的静态节点 #wRetry（默认 hidden）；
     仅在 wTemp 无效时显示。不改动 31-weather.js，2s 巡检。                    */
  function polishWeatherWatch(){
    return pSafe(function(){
      var btn=$('wRetry'); if(!btn) return;
      var temp=pVal($('wTemp'));
      var ok = !!temp && temp!=='--' && !/^[\s\-–—]*$/.test(temp);
      btn.hidden = ok;
    });
  }

  /* ---------------- N5：统一 Toast（含撤销的 Toast 不自动消失） ---------------- */
  function polishToast(msg, opt){
    opt=opt||{};
    var host=$('toastHost'); if(!host) return '';
    var id='pt'+(++POLISH.toastSeq);
    var html='<div class="toast" data-tid="'+id+'" role="status">'+
      '<span class="t-msg">'+esc(msg)+'</span>'+
      (opt.undo ? '<button type="button" class="t-undo" data-act="undo">撤销</button>' : '')+
      '<button type="button" class="t-close" data-act="close" aria-label="关闭">×</button></div>';
    pSafe(function(){
      if(host.insertAdjacentHTML) host.insertAdjacentHTML('beforeend', html);
      else host.innerHTML=(host.innerHTML||'')+html;
    });
    pSetTxt($('liveRegion'), msg);
    /* 含撤销的 Toast 常驻（需手动撤销 / 关闭 / Esc），普通提示 3.2s 自动收起 */
    if(!opt.undo && opt.ttl!==0) setTimeout(function(){ polishCloseToast(id); }, opt.ttl||3200);
    return id;
  }
  function polishCloseToast(id){
    var host=$('toastHost'); if(!host) return;
    pSafe(function(){
      var nodes = host.querySelectorAll ? host.querySelectorAll('.toast') : [];
      for(var i=0;i<nodes.length;i++){
        var nid = nodes[i].getAttribute ? nodes[i].getAttribute('data-tid') : null;
        if(nid===id){
          if(nodes[i].parentNode && nodes[i].parentNode.removeChild) nodes[i].parentNode.removeChild(nodes[i]);
          else if(nodes[i].remove) nodes[i].remove();
        }
      }
    });
  }

  /* ---------------- P1-5：删除 → 撤销（与排班 20 步撤销统一心智模型） ---------------- */
  function polishDeleteMemo(idx){
    var m=memos[idx]; if(!m) return false;
    POLISH.undo={ memo:m, index:idx };
    memos.splice(idx,1);
    saveMemo(); renderMemo();
    pSafe(function(){ renderRemStack(true); });
    POLISH.undoToastId = polishToast('已删除「'+String(m.text||'备忘').slice(0,14)+'」', {undo:true});
    return true;
  }
  function polishUndoDelete(){
    var u=POLISH.undo; if(!u) return false;
    memos.splice(Math.min(u.index, memos.length), 0, u.memo);
    POLISH.undo=null;
    saveMemo(); renderMemo();
    pSafe(function(){ renderRemStack(true); });
    if(POLISH.undoToastId) polishCloseToast(POLISH.undoToastId);
    POLISH.undoToastId='';
    polishToast('已恢复备忘');
    return true;
  }

  /* ---------------- N1：命令面板 ---------------- */
  function polishHelpText(){
    return 'Ctrl+K 面板 · ? 帮助 · / 搜城市 · T 回今天 · N 加备忘 · P N 排班 · D 主题 · S 设置 · E 导出 · Esc 关闭';
  }
  function polishToggleTheme(){
    var sw=$('themeSwitch'); if(!sw || !sw.querySelectorAll) return;
    var bs=sw.querySelectorAll('button'); if(!bs || bs.length<2) return;
    var root=document.documentElement;
    var cur=(root && root.getAttribute) ? root.getAttribute('data-theme') : 'dark';
    var want = cur==='light' ? 'dark' : 'light';
    for(var i=0;i<bs.length;i++){
      var mode=bs[i].getAttribute ? bs[i].getAttribute('data-mode') : null;
      if(mode===want && bs[i].click) bs[i].click();
    }
  }
  var POLISH_CMDS=[
    {k:'today', t:'回到今天', hint:'T', run:function(){ pClick('calToday'); }},
    {k:'shift', t:'展开 / 收起排班管理', hint:'P N', run:function(){ pSafe(function(){ setShiftOpen(!shiftOpen); }); }},
    {k:'memo',  t:'添加备忘（聚焦输入框）', hint:'N', run:function(){ var el=$('memoInput'); if(el){ pFocus(el); } }},
    {k:'city',  t:'搜索城市 / 切换地点', hint:'/', run:function(){ pClick('locToggle'); }},
    {k:'theme', t:'切换浅色 / 深色主题', hint:'D', run:polishToggleTheme},
    {k:'cfg',   t:'打开面板设置', hint:'S', run:function(){ pSafe(function(){ setCfgOpen(true); }); }},
    {k:'export',t:'导出全部本地数据', hint:'E', run:function(){ pSafe(function(){ exportData(); }); }},
    {k:'help',  t:'查看全部快捷键', hint:'?', run:function(){ polishCmdToggle(true,'?'); }}
  ];
  function polishRenderCmd(filter){
    var list=$('cmdList'); if(!list) return;
    var f=String(filter||'').trim().toLowerCase();
    var arr=POLISH_CMDS.filter(function(c){
      return !f || c.t.toLowerCase().indexOf(f)>=0 || c.k.indexOf(f)>=0;
    });
    if(!arr.length) arr=[{k:'none',t:'没有匹配的命令',hint:'',run:function(){}}];
    POLISH.cmdItems=arr; POLISH.cmdIndex=0;
    list.innerHTML=arr.map(function(c,i){
      return '<div class="cmd-item'+(i===0?' on':'')+'" data-cmd="'+c.k+'" role="option">'+
        '<span>'+esc(c.t)+'</span><kbd>'+esc(c.hint||'')+'</kbd></div>';
    }).join('');
  }
  function polishCmdToggle(open, mode){
    var pal=$('cmdPalette'); if(!pal) return;
    if(open){
      POLISH.lastFocus.cmd = document.activeElement || null;
      pal.hidden=false; POLISH.cmdOpen=true;
      var inp=$('cmdInput'); if(inp) inp.value='';
      polishRenderCmd('');
      pSetTxt($('cmdTip'), mode==='?' ? polishHelpText() : '↑↓ 选择 · Enter 执行 · ? 查看全部快捷键');
      pFocus(inp||pal);
    } else {
      pal.hidden=true; POLISH.cmdOpen=false; POLISH.pPending=false;
      var lf=POLISH.lastFocus.cmd; if(lf && lf.focus) pFocus(lf);
    }
    pSafe(polishTrackPops);
  }
  function polishCmdKey(e){
    var k=e.key||'';
    if(k==='ArrowDown'||k==='ArrowUp'){
      if(e.preventDefault) e.preventDefault();
      var n=Math.max(1,POLISH.cmdItems.length);
      POLISH.cmdIndex=(POLISH.cmdIndex+(k==='ArrowDown'?1:-1)+n)%n;
      pSafe(function(){
        var list=$('cmdList'), items=list.querySelectorAll?list.querySelectorAll('.cmd-item'):[];
        for(var i=0;i<items.length;i++) if(items[i].classList) items[i].classList.toggle('on', i===POLISH.cmdIndex);
      });
      return;
    }
    if(k==='Enter'){
      if(e.preventDefault) e.preventDefault();
      var c=POLISH.cmdItems[POLISH.cmdIndex];
      polishCmdToggle(false);
      if(c && c.run) pSafe(c.run);
    }
  }
  function polishRun(k){
    for(var i=0;i<POLISH_CMDS.length;i++) if(POLISH_CMDS[i].k===k) return pSafe(POLISH_CMDS[i].run);
    return false;
  }

  /* ---------------- P1-4 / P1-3：弹层焦点、Esc、aria-modal ---------------- */
  function polishActivePop(){
    var ids=['cmdPalette','cfgPop','signPop','rmPop'];
    for(var i=0;i<ids.length;i++){ var el=$(ids[i]); if(el && !el.hidden) return el; }
    return null;
  }
  function polishTrackPops(){
    var ids=['cfgPop','signPop','rmPop','cmdPalette'];
    for(var i=0;i<ids.length;i++){
      var id=ids[i], el=$(id); if(!el) continue;
      var open=!el.hidden;
      if(open && !POLISH.openPops[id]){
        POLISH.openPops[id]=true;
        if(id!=='cmdPalette') POLISH.lastFocus[id]=document.activeElement||null;
        if(el.setAttribute) el.setAttribute('aria-modal','true');
        if(id!=='cmdPalette') pSafe(function(){
          var f=el.querySelector?el.querySelector('button,input,[tabindex="0"]'):null;
          if(f) pFocus(f);
        });
      } else if(!open && POLISH.openPops[id]){
        POLISH.openPops[id]=false;
        if(el.setAttribute) el.setAttribute('aria-modal','false');
        var lf=POLISH.lastFocus[id];
        if(id!=='cmdPalette' && lf && lf.focus) pFocus(lf);
      }
    }
  }
  function polishEscape(){
    if(POLISH.cmdOpen){ polishCmdToggle(false); return; }
    var host=$('toastHost');
    if(host && host.querySelectorAll){
      var ts=host.querySelectorAll('.toast');
      for(var i=0;i<ts.length;i++){
        var tid=ts[i].getAttribute?ts[i].getAttribute('data-tid'):null;
        if(tid) polishCloseToast(tid);
      }
    }
    pSafe(function(){ if(typeof closeRemindPop==='function') closeRemindPop(); });
    pSafe(function(){ if(typeof setCfgOpen==='function') setCfgOpen(false); });
    pSafe(function(){ if(typeof openSignPop==='function') openSignPop(false); });
    pSafe(polishTrackPops);
  }

  /* ---------------- P1-1 / P1-2 / 快捷键 / Tab 焦点陷阱 ---------------- */
  function polishBindKeyboard(){
    var sig=$('signBlock');
    if(sig && sig.addEventListener) sig.addEventListener('keydown', function(e){
      var k=e.key||'';
      if(k==='Enter'||k===' '||k==='Spacebar'){
        if(e.preventDefault) e.preventDefault();
        pSafe(function(){ if(typeof openSignPop==='function') openSignPop($('signPop').hidden); });
      }
    });
    if(window.addEventListener){
      window.addEventListener('keydown', function(e){
        var k=e.key||'';
        var tag=(e.target && e.target.tagName) ? String(e.target.tagName).toLowerCase() : '';
        var typing = tag==='input'||tag==='textarea'||tag==='select'||(e.target && e.target.isContentEditable);
        if((e.ctrlKey||e.metaKey) && (k==='k'||k==='K')){
          if(e.preventDefault) e.preventDefault(); polishCmdToggle(true); return;
        }
        if(k==='Escape'){ polishEscape(); return; }
        if(POLISH.cmdOpen){ polishCmdKey(e); return; }
        if(typing) return;
        if(POLISH.pPending){ POLISH.pPending=false; if(k==='n'||k==='N'){ polishRun('shift'); return; } }
        if(k==='?'){ if(e.preventDefault) e.preventDefault(); polishCmdToggle(true,'?'); return; }
        if(k==='/'){ if(e.preventDefault) e.preventDefault(); polishRun('city'); return; }
        if(k==='t'||k==='T'){ polishRun('today'); return; }
        if(k==='n'||k==='N'){ polishRun('memo'); return; }
        if(k==='d'||k==='D'){ polishRun('theme'); return; }
        if(k==='s'||k==='S'){ polishRun('cfg'); return; }
        if(k==='e'||k==='E'){ polishRun('export'); return; }
        if(k==='p'||k==='P'){ POLISH.pPending=true; }
      });
      /* Tab 焦点陷阱：弹层打开时焦点不越界 */
      window.addEventListener('keydown', function(e){
        if((e.key||'')!=='Tab') return;
        var pop=polishActivePop(); if(!pop || !pop.querySelectorAll) return;
        var items=pop.querySelectorAll('button,input,[tabindex="0"]');
        if(!items || !items.length) return;
        var first=items[0], last=items[items.length-1], cur=document.activeElement;
        if(e.shiftKey && cur===first){ if(e.preventDefault) e.preventDefault(); pFocus(last); }
        else if(!e.shiftKey && cur===last){ if(e.preventDefault) e.preventDefault(); pFocus(first); }
      });
    }
  }

  /* ---------------- 事件委托：Toast / 空态 / 天气重试 / 命令项 ---------------- */
  function polishBindDelegates(){
    var host=$('toastHost');
    if(host && host.addEventListener) host.addEventListener('click', function(e){
      var t=e.target, act=(t && t.getAttribute)?t.getAttribute('data-act'):null;
      if(!act) return;
      if(act==='undo') polishUndoDelete();
      var box=(t && t.closest)?t.closest('.toast'):null;
      var tid=box && box.getAttribute?box.getAttribute('data-tid'):null;
      if(tid) polishCloseToast(tid);
    });
    var ml=$('memoList');
    if(ml && ml.addEventListener) ml.addEventListener('click', function(e){
      var t=e.target;
      if(t && t.id==='memoDemo'){
        var inp=$('memoInput');
        if(inp){ inp.value='示例：点右侧小钟可设提醒'; pFocus(inp); }
      }
    });
    var wr=$('wRetry');
    if(wr && wr.addEventListener) wr.addEventListener('click', function(){
      pSafe(function(){ if(typeof loadWeather==='function') loadWeather(); });
      polishToast('正在重新获取天气…');
    });
    var ci=$('cmdInput');
    if(ci && ci.addEventListener) ci.addEventListener('input', function(){ polishRenderCmd(ci.value); });
    var cl=$('cmdList');
    if(cl && cl.addEventListener) cl.addEventListener('click', function(e){
      var t=e.target, item=(t && t.closest)?t.closest('.cmd-item'):null;
      if(!item) return;
      var k=item.getAttribute?item.getAttribute('data-cmd'):null;
      polishCmdToggle(false);
      if(k) polishRun(k);
    });
  }

  /* ---------------- P1-7：月历整表重建后恢复日期格焦点 ---------------- */
  function polishBindCalendarFocus(){
    var grid=$('calGrid'); if(!grid || !grid.addEventListener) return;
    var lastDay=null;
    grid.addEventListener('focusin', function(e){
      var d=(e.target && e.target.getAttribute)?e.target.getAttribute('data-day'):null;
      if(d) lastDay=d;
    });
    if(typeof MutationObserver==='undefined') return;
    pSafe(function(){
      new MutationObserver(function(){
        if(lastDay===null || !grid.querySelectorAll) return;
        var cells=grid.querySelectorAll('.cal-cell[data-day="'+lastDay+'"]');
        if(cells && cells[0]){
          if(cells[0].setAttribute) cells[0].setAttribute('tabindex','0');
          if(document.activeElement!==cells[0]) pFocus(cells[0]);
        }
      }).observe(grid,{childList:true});
    });
  }

  /* ---------------- P1-8：提醒浮层上限 3 条 + 折叠 ---------------- */
  function polishFoldReminders(){
    var host=$('remStack'); if(!host || host.hidden) return;
    var cards=host.querySelectorAll?host.querySelectorAll('.rm-card'):[];
    if(!cards || cards.length<=3){ POLISH.folded=false; return; }
    for(var i=3;i<cards.length;i++) if(cards[i].classList && cards[i].classList.add) cards[i].classList.add('rm-folded');
    if(!POLISH.folded){
      POLISH.folded=true;
      var btn='<button type="button" class="rm-fold-btn" id="rmFold">另有 '+(cards.length-3)+' 条 · 展开全部</button>';
      if(host.insertAdjacentHTML) host.insertAdjacentHTML('beforeend', btn);
      else host.innerHTML=(host.innerHTML||'')+btn;
    }
  }
  function polishWrapReminders(){
    if(typeof renderRemStack!=='function') return;
    var orig=renderRemStack;
    renderRemStack=function(force){
      orig(force);
      POLISH.folded=false;
      pSafe(polishFoldReminders);
    };
    var rs=$('remStack');
    if(rs && rs.addEventListener) rs.addEventListener('click', function(e){
      var t=e.target, fold=(t && t.closest)?t.closest('.rm-fold-btn'):null;
      if(!fold) return;
      pSafe(function(){
        var cards=rs.querySelectorAll?rs.querySelectorAll('.rm-card.rm-folded'):[];
        for(var i=0;i<cards.length;i++) if(cards[i].classList) cards[i].classList.remove('rm-folded');
        if(fold.parentNode && fold.parentNode.removeChild) fold.parentNode.removeChild(fold);
      });
    });
  }

  /* ---------------- N7：识别减少动效偏好（CSS 侧据此停用无限动画与粒子） ---------------- */
  function polishInitMotion(){
    pSafe(function(){
      var mq=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
      POLISH.reduced=!!(mq && mq.matches);
      var root=document.documentElement;
      if(root && root.setAttribute) root.setAttribute('data-reduced', POLISH.reduced?'on':'off');
    });
  }
  function polishInitPopTracking(){
    pSafe(polishTrackPops);
    if(typeof MutationObserver!=='undefined') pSafe(function(){
      var mo=new MutationObserver(function(){ pSafe(polishTrackPops); });
      ['cfgPop','signPop','rmPop','cmdPalette'].forEach(function(id){
        var el=$(id); if(el && el.setAttribute) mo.observe(el,{attributes:true,attributeFilter:['hidden']});
      });
      POLISH.mo=mo;
    });
    /* 兜底轮询：某些环境不触发 hidden 属性变更观察 */
    pSafe(function(){ setInterval(function(){ pSafe(polishTrackPops); }, 400); });
  }

  /* ---------------- 启动 ---------------- */
  (function bootPolish(){
    polishInitMotion();
    pSafe(polishWeatherWatch);
    pSafe(polishBindKeyboard);
    pSafe(polishBindDelegates);
    pSafe(polishBindCalendarFocus);
    pSafe(polishWrapReminders);
    pSafe(polishInitPopTracking);
    pSafe(function(){ polishRenderCmd(''); });
    pSafe(function(){ setInterval(polishWeatherWatch, 2000); });
  })();

  /* ---------------- 测试钩子：仅无头回归环境暴露 ---------------- */
  if(typeof __DASH_TEST__ !== 'undefined' && window.__API){
    window.__API.polish = {
      version:function(){ return POLISH.version; },
      state:function(){ return { undo:!!POLISH.undo, cmdOpen:POLISH.cmdOpen, reduced:POLISH.reduced,
        toasts:POLISH.toastSeq, folded:POLISH.folded }; },
      deleteAt:polishDeleteMemo, undoDelete:polishUndoDelete,
      toast:polishToast, closeToast:polishCloseToast,
      cmds:function(){ return POLISH_CMDS.map(function(c){ return c.k; }); },
      run:polishRun, help:polishHelpText, weatherWatch:polishWeatherWatch,
      cmdToggle:polishCmdToggle, escape:polishEscape, track:polishTrackPops,
      dataKeys:function(){ return DATA_KEYS.slice(); },
      /* 位图瘦身：纯函数与阈值（40-signature-edit.js 定义，同作用域内可见） */
      sign:function(){ return { maxEdge:SIGN_MAX_EDGE, quality:SIGN_QUALITY, softLimit:SIGN_SOFT_LIMIT }; },
      signFit:signFit
    };
  }
