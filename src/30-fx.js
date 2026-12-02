  /* =======================================================================
   * 背景粒子特效（随天气切换：雨 / 雪 / 雾 / 云 / 晴 / 雷）
   * B1 令牌化：所有粒子颜色来自 10-theme.css 的 --fx-*-rgb 色板，
   *            主题包覆盖令牌即可换色；无 CSSOM 环境（无头回归 / 极简 DOM）
   *            回退到改造前实测值，功能不中断。
   * ===================================================================== */
  var FX = (function(){
    var cv = $('fx'), ctx = cv.getContext('2d');
    var W=0,H=0,DPR=1, parts=[], mode='cloud', night=false, flash=0, last=0, started=false;
    function rnd(a,b){ return a + Math.random()*(b-a); }
    function build(){
      parts = [];
      var i, n, area = Math.max(1, window.innerWidth*window.innerHeight);
      if(mode==='rain'||mode==='thunder'){
        n = Math.min(380, Math.round(area/4200));
        for(i=0;i<n;i++) parts.push({x:rnd(-40,W),y:rnd(0,H),vy:rnd(12,21)*DPR,vx:-rnd(1.1,2.3)*DPR,l:rnd(13,26)*DPR,a:rnd(.30,.62)});
      } else if(mode==='snow'){
        n = Math.min(260, Math.round(area/5600));
        for(i=0;i<n;i++) parts.push({x:rnd(0,W),y:rnd(0,H),vy:rnd(.5,1.6)*DPR,vx:rnd(-.3,.3)*DPR,r:rnd(1.2,3.4)*DPR,a:rnd(.5,1),ph:rnd(0,6.28),sw:rnd(.18,.6)});
      } else if(mode==='fog'){
        n = 26;
        for(i=0;i<n;i++) parts.push({x:rnd(0,W),y:rnd(0,H),vx:rnd(.1,.4)*DPR,r:rnd(190,420)*DPR,a:rnd(.05,.11)});
      } else if(mode==='clear'){
        n = night ? 130 : 72;
        for(i=0;i<n;i++) parts.push({x:rnd(0,W),y:rnd(0,H),vx:rnd(-.15,.15)*DPR,vy:rnd(-.15,.15)*DPR,r:rnd(.7,night?1.9:2.4)*DPR,a:rnd(.26,.72),ph:rnd(0,6.28),tw:rnd(1.1,2.6)});
      } else {
        n = 26;
        for(i=0;i<n;i++) parts.push({x:rnd(0,W),y:rnd(0,H),vx:rnd(.1,.36)*DPR,r:rnd(180,420)*DPR,a:rnd(.07,.16)});
      }
    }
    function resize(){
      DPR = Math.min(2, window.devicePixelRatio||1);
      W = cv.width = Math.floor(window.innerWidth*DPR);
      H = cv.height = Math.floor(window.innerHeight*DPR);
      cv.style.width = window.innerWidth+'px'; cv.style.height = window.innerHeight+'px';
      build();
    }
    function step(dt){
      var k = dt/16.7, i, p;
      for(i=0;i<parts.length;i++){ p = parts[i];
        if(mode==='rain'||mode==='thunder'){
          p.y += p.vy*k; p.x += p.vx*k;
          if(p.y>H+30){ p.y=-30; p.x=rnd(-40,W); } if(p.x<-40) p.x=W;
        } else if(mode==='snow'){
          p.ph += .02*k; p.y += p.vy*k; p.x += p.vx*k + Math.sin(p.ph)*p.sw*k;
          if(p.y>H+10){ p.y=-10; p.x=rnd(0,W); } if(p.x<-10) p.x=W+10; if(p.x>W+10) p.x=-10;
        } else if(mode==='fog'||mode==='cloud'){
          p.x += p.vx*k; if(p.x-p.r>W) p.x=-p.r;
        } else {
          p.ph += .02*k; p.x += p.vx*k; p.y += p.vy*k;
          if(p.x<-12) p.x=W+12; if(p.x>W+12) p.x=-12; if(p.y<-12) p.y=H+12; if(p.y>H+12) p.y=-12;
        }
      }
      if(mode==='thunder'){ if(Math.random()<0.006) flash=1; if(flash>0) flash=Math.max(0, flash - dt/240); }
    }
    function blob(x,y,r,a,col){
      var g = ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba('+col+','+a+')'); g.addColorStop(1,'rgba('+col+',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x,y,r,0,6.2832); ctx.fill();
    }

    /* ---------------- 粒子色板（B1 令牌化） ----------------
       FX_FALLBACK / FX_LIGHT 仅在 getComputedStyle 不可用时使用（无头回归、
       极简模拟 DOM）。真实浏览器一律读取 10-theme.css 的 --fx-*-rgb，
       主题包运行时覆盖令牌即可换粒子色，无需改本文件。                    */
    var FX_FALLBACK = {
      rain:'170,208,246', flash:'205,225,255', snow:'240,246,255', fog:'214,226,240',
      cloudNight:'135,156,190', cloudDay:'180,197,218',
      starNight:'240,246,255', starDay:'255,238,196'
    };
    var FX_LIGHT = {
      rain:'122,116,104', flash:'150,142,122', snow:'140,131,112', fog:'156,146,126',
      cloudNight:'112,104,88', cloudDay:'154,144,124',
      starNight:'84,74,58', starDay:'190,148,56'
    };
    var FX_KEYS = {
      rain:'--fx-rain-rgb', flash:'--fx-flash-rgb', snow:'--fx-snow-rgb', fog:'--fx-fog-rgb',
      cloudNight:'--fx-cloud-night-rgb', cloudDay:'--fx-cloud-day-rgb',
      starNight:'--fx-star-night-rgb', starDay:'--fx-star-day-rgb'
    };
    var light = false, PAL = null, palTheme = '', palLight = null;
    function fxPalette(){
      var th = '';
      try { th = (document.documentElement && document.documentElement.getAttribute('data-theme')) || ''; } catch(e){}
      /* 缓存键同时含 data-theme 与 FX 主题态：B2 运行时换肤 / 无头回归都能强制重读 */
      if(PAL && palTheme === th && palLight === light) return PAL;
      palTheme = th; palLight = light; PAL = {};
      var cs = null;
      try { cs = window.getComputedStyle ? window.getComputedStyle(document.documentElement) : null; } catch(e){}
      /* 有 CSSOM 时以 CSS 变量为准（随 data-theme 自动切换）；无 CSSOM 时按 FX 主题态回退 */
      var fb = light ? FX_LIGHT : FX_FALLBACK;
      Object.keys(FX_KEYS).forEach(function(k){
        var v = '';
        try { v = cs ? String(cs.getPropertyValue(FX_KEYS[k]) || '').trim() : ''; } catch(e){}
        PAL[k] = /^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$/.test(v) ? v : fb[k];
      });
      return PAL;
    }

    function draw(){
      ctx.clearRect(0,0,W,H);
      var P = fxPalette(), i,p, vlen, a;
      if(mode==='rain'||mode==='thunder'){
        ctx.lineCap='round';
        for(i=0;i<parts.length;i++){ p=parts[i];
          vlen = Math.sqrt(p.vx*p.vx+p.vy*p.vy)||1;
          ctx.strokeStyle='rgba('+P.rain+','+p.a+')'; ctx.lineWidth=1.4*DPR;
          ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(p.x - p.vx/vlen*p.l, p.y - p.vy/vlen*p.l); ctx.stroke();
        }
        if(flash>0){ ctx.fillStyle='rgba('+P.flash+','+(light?flash*0.20:flash*0.32)+')'; ctx.fillRect(0,0,W,H); }
      } else if(mode==='snow'){
        for(i=0;i<parts.length;i++){ p=parts[i];
          ctx.fillStyle='rgba('+P.snow+','+p.a+')';
          ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,6.2832); ctx.fill();
        }
      } else if(mode==='fog'){
        for(i=0;i<parts.length;i++){ p=parts[i]; blob(p.x,p.y,p.r,p.a,P.fog); }
      } else if(mode==='cloud'){
        for(i=0;i<parts.length;i++){ p=parts[i]; blob(p.x,p.y,p.r,p.a, night?P.cloudNight:P.cloudDay); }
      } else {
        for(i=0;i<parts.length;i++){ p=parts[i];
          a = p.a*(0.55+0.45*Math.sin(p.ph*p.tw));
          ctx.fillStyle = 'rgba('+(night?P.starNight:P.starDay)+','+a+')';
          ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,6.2832); ctx.fill();
        }
      }
    }
    function frame(t){
      var dt = Math.min(50, last ? t-last : 16.7); last = t;
      step(dt); draw(); requestAnimationFrame(frame);
    }
    function setWeather(code, isNight){
      var m = fxMode(code);
      if(m!==mode || !!isNight!==night){ mode=m; night=!!isNight; build(); }
    }
    function setTheme(isLight){
      light = !!isLight;
      PAL = null;                       /* 主题切换后强制重读色板 */
      if(cv) cv.style.opacity = light ? '0.5' : '1';
    }
    return {
      init: function(){
        resize();
        window.addEventListener('resize', resize);
        window.addEventListener('load', resize);
        if(document.addEventListener) document.addEventListener('visibilitychange', function(){ if(!document.hidden) last=0; });
        if(!started){ started = true; requestAnimationFrame(frame); }
      },
      setWeather: setWeather,
      setTheme: setTheme,
      palette: fxPalette           /* B2 主题接口 / 冒烟测试可读取当前色板 */
    };
  })();
  function fxMode(code){
    if([95,96,99].indexOf(code)>=0) return 'thunder';
    if([51,53,55,56,57,61,63,65,66,67,80,81,82].indexOf(code)>=0) return 'rain';
    if([71,73,75,77,85,86].indexOf(code)>=0) return 'snow';
    if([45,48].indexOf(code)>=0) return 'fog';
    if([0,1].indexOf(code)>=0) return 'clear';
    return 'cloud';
  }
  if(window.__DASH_TEST__){ window.__FX = FX; }
