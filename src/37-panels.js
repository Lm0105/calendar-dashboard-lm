  /* =======================================================================
   * C6：面板设置（显隐 + 列内排序，本地持久化）
   * 面板通过 [data-panel] 标识；列容器为 .col-a / .col-b / .col-c
   * ===================================================================== */
  var PANEL_KEY='dash_panels_v1';
  var PANEL_DEF=[
    { id:'weather',  name:'天气' },
    { id:'calendar', name:'日历 · 排班' },
    { id:'almanac',  name:'黄历' },
    { id:'memo',     name:'备忘' },
    { id:'terms',    name:'节气 · 时辰' }
  ];
  var COL_CLS=['col-a','col-b','col-c'];
  function defaultPanelCfg(){
    return { hidden:{}, order:{ 0:['weather','calendar'], 1:['almanac','memo'], 2:['terms'] } };
  }
  var panelCfg = store(PANEL_KEY);
  if(!panelCfg || !panelCfg.order) panelCfg = defaultPanelCfg();
  function savePanels(){ store(PANEL_KEY, panelCfg); }
  function q(sel){ return (document.querySelector ? document.querySelector(sel) : null); }
  function panelEl(id){ return q('[data-panel="'+id+'"]'); }
  function colEl(c){ return q('.'+COL_CLS[c]); }
  function colVisible(c){ return (panelCfg.order[c]||[]).some(function(id){ return !panelCfg.hidden[id]; }); }

  function applyPanels(){
    PANEL_DEF.forEach(function(p){ var el=panelEl(p.id); if(el) el.hidden = !!panelCfg.hidden[p.id]; });
    [0,1,2].forEach(function(c){
      var col = colEl(c); if(!col) return;
      (panelCfg.order[c]||[]).forEach(function(id){ var el=panelEl(id); if(el && el.parentNode===col) col.appendChild(el); });
      col.style.display = colVisible(c) ? '' : 'none';
    });
    applyGridCols();
  }
  /* 隐藏整列时同步栅格模板（仅桌面三栏区间；窄屏交回 CSS） */
  function applyGridCols(){
    var g = q('.grid'); if(!g) return;
    var w = window.innerWidth || 1600;
    if(w <= 1120){ g.style.gridTemplateColumns=''; return; }
    var vis = [0,1,2].filter(colVisible);
    if(vis.length===3){ g.style.gridTemplateColumns=''; return; }
    g.style.gridTemplateColumns = vis.length===2 ? '1fr 1.05fr' : '1fr';
  }
  if(window.addEventListener) window.addEventListener('resize', applyGridCols);

  function renderCfgList(){
    var box=$('cfgList'); if(!box) return;
    var html='';
    [0,1,2].forEach(function(c){
      var arr = panelCfg.order[c]||[];
      arr.forEach(function(id, idx){
        var p = PANEL_DEF.filter(function(x){ return x.id===id; })[0]; if(!p) return;
        var on = !panelCfg.hidden[id];
        html += '<div class="cfg-row'+(on?' on':'')+'" data-id="'+id+'">'+
          '<span class="cb" data-act="toggle" role="checkbox" aria-checked="'+on+'" tabindex="0">✓</span>'+
          '<span class="nm">'+p.name+'</span>'+
          '<span class="cfg-move">'+
            '<button data-act="up" '+(idx===0?'disabled':'')+' aria-label="上移">↑</button>'+
            '<button data-act="down" '+(idx===arr.length-1?'disabled':'')+' aria-label="下移">↓</button>'+
          '</span></div>';
      });
    });
    box.innerHTML = html;
  }
  function setCfgOpen(open){ var p=$('cfgPop'); if(p) p.hidden = !open; if(open) renderCfgList(); }

  $('cfgToggle').addEventListener('click', function(){ setCfgOpen($('cfgPop').hidden); });
  $('cfgClose').addEventListener('click', function(){ setCfgOpen(false); });
  $('cfgReset').addEventListener('click', function(){ panelCfg = defaultPanelCfg(); savePanels(); applyPanels(); renderCfgList(); });
  $('cfgList').addEventListener('click', function(e){
    var row = e.target.closest ? e.target.closest('.cfg-row') : null; if(!row) return;
    var id = row.getAttribute('data-id');
    var act = e.target.getAttribute ? e.target.getAttribute('data-act') : null;
    if(act==='toggle' || (e.target.classList && e.target.classList.contains('nm'))){
      panelCfg.hidden[id] = !panelCfg.hidden[id];
    } else if(act==='up' || act==='down'){
      var col=-1; [0,1,2].forEach(function(c){ if((panelCfg.order[c]||[]).indexOf(id)>=0) col=c; });
      if(col<0) return;
      var arr = panelCfg.order[col].slice(), i = arr.indexOf(id), j = (act==='up' ? i-1 : i+1);
      if(j<0 || j>=arr.length) return;
      arr[i]=arr[j]; arr[j]=id; panelCfg.order[col]=arr;
    } else return;
    savePanels(); applyPanels(); renderCfgList();
  });
  /* 键盘：Enter/Space 触发聚焦项 */
  $('cfgList').addEventListener('keydown', function(e){
    if(e.key==='Enter' || e.key===' '){ if(e.target && e.target.click){ e.preventDefault(); e.target.click(); } }
  });
  /* 点击外部关闭（guard 兼容无 document.addEventListener 的环境） */
  if(document.addEventListener){
    document.addEventListener('click', function(e){
      var p=$('cfgPop'); if(!p || p.hidden) return;
      var inPop = e.target.closest && e.target.closest('#cfgPop');
      var onBtn = e.target.closest && e.target.closest('#cfgToggle');
      if(!inPop && !onBtn) setCfgOpen(false);
    });
  }
  applyPanels();
