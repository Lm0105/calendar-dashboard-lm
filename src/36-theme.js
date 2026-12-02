  /* ---------------- 主题：浅色 / 深色 / 跟随系统 ---------------- */
  var THEME_KEY='dash_theme_v1';
  var themeMode='auto';
  var tv = store(THEME_KEY);
  if(tv==='light'||tv==='dark'||tv==='auto') themeMode=tv;
  function sysDark(){ return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); }
  function effTheme(){ return themeMode==='auto' ? (sysDark()?'dark':'light') : themeMode; }
  function applyTheme(){
    var eff = effTheme();
    if(document.documentElement && document.documentElement.setAttribute) document.documentElement.setAttribute('data-theme', eff);
    FX.setTheme(eff==='light');
    Array.prototype.forEach.call(qsa('.theme-switch button'), function(b){ b.classList.toggle('active', b.getAttribute('data-mode')===themeMode); });
    if(typeof applyColors === 'function') applyColors();
    if(typeof renderColorList === 'function' && $('colorList')) renderColorList();
  }
  Array.prototype.forEach.call(qsa('.theme-switch button'), function(b){
    b.addEventListener('click', function(){ themeMode = b.getAttribute('data-mode'); store(THEME_KEY, themeMode); applyTheme(); });
  });
  if(window.matchMedia){
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var mqh = function(){ if(themeMode==='auto') applyTheme(); };
    if(mq.addEventListener) mq.addEventListener('change', mqh); else if(mq.addListener) mq.addListener(mqh);
  }
