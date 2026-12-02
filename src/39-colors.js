  /* =======================================================================
   * 39-colors.js — 本地主题配色（自定义关键色，覆盖设计令牌，本地持久化）
   * · 6 个锚色：主色 / 背景 / 面板底 / 正文 / 信息色 / 辅助色；浅·深各自保存
   * · 逐项覆盖：仅覆盖用户改过的项，未改的沿用 10-theme.css 原始令牌
   * · 其余令牌（gold2 / bg2 / dim / dim2）由锚色派生；含 WCAG 对比度校验
   * · 主题包激活时，未自定义的项显示包内锚色（由 47-theme-api.js 同步），不写 CSS 变量
   * · 入口：顶栏齿轮弹层内的「主题配色」区；数据键 dash_colors_v1
   * ===================================================================== */
  var COLOR_KEY='dash_colors_v1';
  /* B2：主题包激活期间置 true —— 未自定义的项不得被 removeProperty 抹掉，
     否则「包写令牌 → applyColors 清空」会互相覆盖，形成半套皮肤。
     优先级仍是：基础令牌 < 主题包 < 用户自定义（本文件只覆盖用户改过的项）。 */
  var COLORS_KEEP=false;
  /* 主题包锚色的「显示层」：只供设置面板控件与对比度提示取值，不写 CSS 变量。
     优先级：用户自定义 > 主题包（base 须与当前明暗一致）> COLOR_DEFS 基线。
     由 47-theme-api.js 的 themeRenderState() 在应用 / 移除 / 恢复 / 明暗切换时同步；
     暂停或卸载时传 null，控件自然回到基线，避免「皮肤已换、面板仍显示默认色」。 */
  var COLOR_OVERLAY=null;
  var COLOR_DEFS=[
    { k:'gold',  label:'主色 / 强调', dark:'#d9a441', light:'#a8781d' },
    { k:'bg',    label:'页面背景',   dark:'#0a0d13', light:'#f7f1e3' },
    { k:'panel', label:'面板底色',   dark:'#0e131e', light:'#fffbf3' },
    { k:'txt',   label:'正文文字',   dark:'#e7eaf1', light:'#3b3325' },
    { k:'blue',  label:'信息色',     dark:'#5aa9e6', light:'#3a6ea8' },
    { k:'teal',  label:'辅助色',     dark:'#4fd1c5', light:'#0c7d72' }
  ];
  var colorCfg = store(COLOR_KEY);
  if(!colorCfg || typeof colorCfg!=='object') colorCfg = { dark:{}, light:{} };
  if(!colorCfg.dark || typeof colorCfg.dark!=='object') colorCfg.dark = {};
  if(!colorCfg.light || typeof colorCfg.light!=='object') colorCfg.light = {};
  function saveColors(){ store(COLOR_KEY, colorCfg); }

  /* ---------------- 颜色工具（hex 运算） ---------------- */
  function colHex(h){
    h=String(h).replace(/^#/,'');
    if(h.length===3) h=h.replace(/./g,function(c){ return c+c; });
    return [parseInt(h.substr(0,2),16), parseInt(h.substr(2,2),16), parseInt(h.substr(4,2),16)];
  }
  function colHexOf(r,g,b){
    return '#'+[r,g,b].map(function(x){ x=Math.round(Math.max(0,Math.min(255,x))); return ('0'+x.toString(16)).slice(-2); }).join('');
  }
  function colLt(h,p){ var c=colHex(h); return colHexOf(c[0]+(255-c[0])*p, c[1]+(255-c[1])*p, c[2]+(255-c[2])*p); }
  function colDk(h,p){ var c=colHex(h); return colHexOf(c[0]*(1-p), c[1]*(1-p), c[2]*(1-p)); }
  function colMix(a,b,t){ var A=colHex(a), B=colHex(b); return colHexOf(A[0]+(B[0]-A[0])*t, A[1]+(B[1]-A[1])*t, A[2]+(B[2]-A[2])*t); }
  function colRgba(h,a){ var c=colHex(h); return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')'; }
  function colLum(h){
    var c=colHex(h).map(function(v){ v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055,2.4); });
    return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];
  }
  function colContrast(a,b){ var l1=colLum(a), l2=colLum(b); var hi=Math.max(l1,l2), lo=Math.min(l1,l2); return (hi+0.05)/(lo+0.05); }

  function curTheme(){ return (document.documentElement && document.documentElement.getAttribute('data-theme')==='light') ? 'light' : 'dark'; }
  function setColorOverlay(ov){
    COLOR_OVERLAY = (ov && ov.colors && typeof ov.colors==='object')
      ? { base: ov.base || 'dark', colors: ov.colors } : null;
    renderColorList();
  }
  function colorOf(k, th){
    var d=null; for(var i=0;i<COLOR_DEFS.length;i++) if(COLOR_DEFS[i].k===k) d=COLOR_DEFS[i];
    if(!d) return '';
    var v = colorCfg[th] && colorCfg[th][k];
    if (v && /^#[0-9a-fA-F]{3,6}$/.test(v)) return v;
    if (COLOR_OVERLAY && COLOR_OVERLAY.base===th){
      var ov = COLOR_OVERLAY.colors[k];
      if (ov && /^#[0-9a-fA-F]{3,6}$/.test(ov)) return ov;
    }
    return d[th];
  }
  function colorIsCustom(k, th){ return !!(colorCfg[th] && colorCfg[th][k]); }

  /* ---------------- 应用：逐项覆盖设计令牌 ---------------- */
  function applyColors(){
    var th = curTheme(), set = colorCfg[th] || {}, root = document.documentElement.style;
    if(!root || !root.setProperty) return;
    if(set.gold){ root.setProperty('--gold', set.gold); root.setProperty('--gold2', th==='dark'?colLt(set.gold,.22):colDk(set.gold,.14)); }
    else if(!COLORS_KEEP) { root.removeProperty('--gold'); root.removeProperty('--gold2'); }
    if(set.bg){ root.setProperty('--bg', set.bg); root.setProperty('--bg2', th==='dark'?colLt(set.bg,.03):colDk(set.bg,.04)); }
    else if(!COLORS_KEEP) { root.removeProperty('--bg'); root.removeProperty('--bg2'); }
    if(set.panel){ root.setProperty('--panel', colRgba(set.panel, th==='dark'?0.5:0.74)); }
    else if(!COLORS_KEEP) { root.removeProperty('--panel'); }
    if(set.txt){
      root.setProperty('--txt', set.txt);
      var bgv = set.bg || (th==='dark'?'#0a0d13':'#f7f1e3');
      root.setProperty('--dim', colMix(set.txt,bgv,0.42));
      root.setProperty('--dim2', colMix(set.txt,bgv,0.52));
    } else if(!COLORS_KEEP) { root.removeProperty('--txt'); root.removeProperty('--dim'); root.removeProperty('--dim2'); }
    if(set.blue){ root.setProperty('--blue', set.blue); } else if(!COLORS_KEEP) { root.removeProperty('--blue'); }
    if(set.teal){ root.setProperty('--teal', set.teal); } else if(!COLORS_KEEP) { root.removeProperty('--teal'); }
  }

  /* ---------------- UI ---------------- */
  function checkContrast(){
    var box=$('colorWarn'); if(!box) return;
    var th=curTheme();
    var txt=colorOf('txt',th), bg=colorOf('bg',th), panel=colorOf('panel',th);
    var c1=colContrast(txt,bg).toFixed(2), c2=colContrast(txt,panel).toFixed(2);
    var bad = (+c1<4.5)||(+c2<4.5);
    box.textContent = '对比度：文字/背景 '+c1+':1 · 文字/面板 '+c2+':1' + (bad?'   ⚠ 低于 4.5:1，可能不易读':'   ✓ 达标');
    box.className = 'color-warn' + (bad?' bad':'');
  }
  function renderColorList(){
    var box=$('colorList'); if(!box) return;
    var th=curTheme();
    box.innerHTML = COLOR_DEFS.map(function(d){
      return '<label class="color-row'+(colorIsCustom(d.k,th)?' on':'')+'">'+
        '<span class="nm">'+d.label+'</span>'+
        '<input type="color" data-k="'+d.k+'" value="'+colorOf(d.k,th)+'" aria-label="'+d.label+'">'+
        '<button class="color-reset" data-act="reset" data-k="'+d.k+'" type="button" title="恢复该项默认">↺</button>'+
        '</label>';
    }).join('');
    checkContrast();
  }
  function setColorItem(k, v){
    var th=curTheme();
    colorCfg[th][k]=v; saveColors(); applyColors(); renderColorList();
  }
  function resetColorItem(k){
    var th=curTheme();
    if(colorCfg[th]) delete colorCfg[th][k];
    saveColors(); applyColors(); renderColorList();
  }
  function resetAllColors(){
    colorCfg = { dark:{}, light:{} }; saveColors(); applyColors(); renderColorList();
  }
  if($('colorList')){
    $('colorList').addEventListener('input', function(e){
      var k = e.target && e.target.getAttribute && e.target.getAttribute('data-k');
      if(k && e.target.type==='color') setColorItem(k, e.target.value);
    });
    $('colorList').addEventListener('click', function(e){
      var act = e.target && e.target.getAttribute && e.target.getAttribute('data-act');
      var k = e.target && e.target.getAttribute && e.target.getAttribute('data-k');
      if(act==='reset' && k) resetColorItem(k);
    });
  }
  if($('colorResetAll')) $('colorResetAll').addEventListener('click', resetAllColors);
  /* 打开设置弹层时刷新配色区（读取当前主题） */
  if($('cfgToggle')) $('cfgToggle').addEventListener('click', function(){ renderColorList(); });

  applyColors();
