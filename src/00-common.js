  var LC = window.LC;
  var $ = function(id){ return document.getElementById(id); };
  var PAD = function(n){ return (n<10?'0':'')+n; };
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function store(k,v){ try{ if(v===undefined) return JSON.parse(localStorage.getItem(k)||'null'); localStorage.setItem(k, JSON.stringify(v)); }catch(e){ return null; } }
  function wipe(k){ try{ localStorage.removeItem(k); }catch(e){} }

  /* ---------------- 北京时间（时区无关） ---------------- */
  function bjNow(){ return new Date(Date.now() + 8*3600000); }
  function ts(){ return bjNow().getTime(); }

  // 共享工具：DOM 查询
  function qsa(sel){ return document.querySelectorAll ? document.querySelectorAll(sel) : []; }

  // A6：统一图标 —— 引用 20-markup.html 中的 <symbol id="ic-*">
  function icon(n, cls){ return '<svg class="ic'+(cls?(' '+cls):'')+'" aria-hidden="true"><use href="#ic-'+n+'"></use></svg>'; }

  // 共享：最近一次历法信息（各渲染模块读取）
  var LAST={ info:null };
