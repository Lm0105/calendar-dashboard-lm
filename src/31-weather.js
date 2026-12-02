  /* =======================================================================
   * 天气数据
   * ===================================================================== */
  /* A6：天气码 → [中文描述, 图标名(对应 sprite id 后缀)] */
  var WMO = {0:['晴','sun'],1:['晴间多云','suncloud'],2:['多云','cloud'],3:['阴','cloud'],45:['雾','fog'],48:['雾凇','fog'],
    51:['小毛毛雨','drizzle'],53:['毛毛雨','drizzle'],55:['大毛毛雨','drizzle'],56:['冻毛毛雨','drizzle'],57:['冻毛毛雨','drizzle'],
    61:['小雨','rain'],63:['中雨','rain'],65:['大雨','rain'],66:['冻雨','rain'],67:['冻雨','rain'],
    71:['小雪','snow'],73:['中雪','snow'],75:['大雪','snow'],77:['米雪','snow'],
    80:['阵雨','rain'],81:['阵雨','rain'],82:['强阵雨','rain'],85:['阵雪','snow'],86:['强阵雪','snow'],
    95:['雷阵雨','thunder'],96:['雷暴伴冰雹','thunder'],99:['强雷暴伴冰雹','thunder']};
  var winfo = function(c){ return WMO[c] || ['—','thermo']; };
  var PM25_BP=[[0,35,0,50],[35,75,50,100],[75,115,100,150],[115,150,150,200],[150,250,200,300],[250,350,300,400],[350,500,400,500]];
  var PM10_BP=[[0,50,0,50],[50,150,50,100],[150,250,100,150],[250,350,150,200],[350,420,200,300],[420,500,300,400],[500,600,400,500]];
  function iaqi(c,bp){ for(var i=0;i<bp.length;i++){ var b=bp[i]; if(c<=b[1]) return Math.round((b[3]-b[2])/(b[1]-b[0])*(c-b[0])+b[2]); } return 500; }
  function cnAqi(a,b){ return Math.max(iaqi(a,PM25_BP), iaqi(b,PM10_BP)); }
  /* AQI 六级色：E4 起由主题包令牌驱动（tokens.ext['x-data-status'] → --data-s1..s6）。
     这里的六个常量仅作「无主题包 / 令牌缺失」时的兜底，不再作为实际取色来源。
     兜底值与国标 HJ633 附录 A 原色存在偏差（深底可读性取舍），已知并受控。 */
  var DS_KEYS = ['--data-s1', '--data-s2', '--data-s3', '--data-s4', '--data-s5', '--data-s6'];
  var DS_FALLBACK = ['#7ec699', '#d9d24a', '#e8973a', '#e06c75', '#b06cf0', '#b34b4b'];
  function dataColor(i){
    try{
      var cs = window.getComputedStyle ? window.getComputedStyle(document.documentElement) : null;
      var v = cs ? String(cs.getPropertyValue(DS_KEYS[i]) || '').trim() : '';
      if(/^#[0-9a-fA-F]{6}$/.test(v)) return v;
    }catch(e){}
    return DS_FALLBACK[i];
  }
  function aqiLevel(a){
    var i = a<=50 ? 0 : a<=100 ? 1 : a<=150 ? 2 : a<=200 ? 3 : a<=300 ? 4 : 5;
    var NAME = ['优','良','轻度污染','中度污染','重度污染','严重污染'];
    return [NAME[i], dataColor(i)];
  }
  var DIRS = ['北','东北','东','东南','南','西南','西','西北'];
  function windText(kmh, deg){ return (kmh==null?'--':kmh.toFixed(1)+' km/h') + ' · ' + DIRS[Math.round((deg||0)/45)%8] + '风'; }
  function isNightNow(day){
    try{
      var sr=(day.sunrise[0]||'').slice(11), ss=(day.sunset[0]||'').slice(11);
      if(sr && ss){ var n=bjNow(), cur=n.getUTCHours()*60+n.getUTCMinutes();
        var f=function(s){var a=s.split(':');return (+a[0])*60+(+a[1]);};
        return cur < f(sr) || cur >= f(ss); }
    }catch(e){}
    var h=bjNow().getUTCHours(); return h<6 || h>=19;
  }
  // 兜底数据（离线时展示，标注"离线快照"）
  var FALLBACK = { t:'2026-09-23T09:45', temp:21.0, hum:85, feels:23.8, code:3, wind:2.2, dir:305, pres:1018.2,
    days:[['2026-09-23',23.8,17.7,'06:32','18:40',51],['2026-09-24',24.8,18.9,'06:33','18:38',53],['2026-09-25',24.6,19.7,'06:34','18:37',53],['2026-09-26',21.6,18.9,'06:34','18:35',80]],
    pm25:75, pm10:75.4 };
  function wURL(){ return 'https://api.open-meteo.com/v1/forecast?latitude='+LOC.lat+'&longitude='+LOC.lon+'&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,weather_code&timezone=Asia%2FShanghai&forecast_days=8'; }
  function aURL(){ return 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude='+LOC.lat+'&longitude='+LOC.lon+'&current=pm2_5,pm10&timezone=Asia%2FShanghai'; }

  var curDay = null;   /* 当前已渲染的 daily 结构（v1.17.0：auxDaily 合并 T+7 用） */
  function renderWeather(d, fb){
    var cur = d.current, day = d.daily, wi = winfo(d.current_code);
    curDay = day;   /* 供 auxDaily() 按日期合并 T+7 预报后重绘 */
    $('wIcon').innerHTML = icon(wi[1]);
    $('wTemp').textContent = Math.round(cur.temperature_2m);
    $('wDesc').textContent = wi[0];
    /* 字段降级：高德源无体感 / 气压 / 日出日落 / AQI（v1.16.0） */
    $('wFeels').textContent = cur.apparent_temperature==null ? '—' : Math.round(cur.apparent_temperature);
    $('wHumidity').textContent = cur.relative_humidity_2m==null ? '—' : Math.round(cur.relative_humidity_2m)+'%';
    $('wWind').textContent = windText(cur.wind_speed_10m, cur.wind_direction_10m);
    $('wPressure').textContent = cur.pressure_msl==null ? '—' : Math.round(cur.pressure_msl)+' hPa';
    $('wSun').textContent = ((day.sunrise&&day.sunrise[0])?day.sunrise[0].slice(11):'—')+' / '+((day.sunset&&day.sunset[0])?day.sunset[0].slice(11):'—');
    setAqi(d.pm25, d.pm10);
    renderForecast(day);
    $('wUpdated').textContent = (fb?'离线快照('+(FALLBACK.t||'').slice(5,10)+') · ':'') + '更新 ' + (cur.time||'').slice(11,16);
    /* B4：首屏骨架收尾 + 离线角标 */
    var wp = document.querySelector ? document.querySelector('.panel.weather') : null; if(wp) wp.classList.remove('loading');
    $('wUpdated').classList.toggle('offline', !!fb);
    FX.setWeather(d.current_code, isNightNow(day));
  }
  /* AQI 渲染（v1.17.0 自 renderWeather 抽出）：供主源与辅助源共用 */
  function setAqi(p25, p10){
    if(p25==null || p10==null){
      $('wAqi').textContent = '—'; $('wAqiLabel').textContent = '暂无';
      $('wAqiLabel').style.color = 'var(--dim2)';
      var dot0 = $('aqiDot');
      if(dot0){ dot0.style.background = 'var(--dim2)'; dot0.style.color = 'var(--dim2)'; }
    } else {
      var a = cnAqi(p25, p10), lv = aqiLevel(a);
      $('wAqi').textContent = a; $('wAqiLabel').textContent = lv[0]; $('wAqiLabel').style.color = lv[1];
      var dot = $('aqiDot'); dot.style.background = lv[1]; dot.style.color = lv[1];
    }
  }
  /* 预报条渲染（v1.17.0 自 renderWeather 抽出）：T+7（明天起 7 天），横向滚动查看 */
  function renderForecast(day){
    var box = $('wForecast'); if(!box) return;
    var wk = ['日','一','二','三','四','五','六'], html = '';
    for(var i=1;i<=7 && i<day.time.length;i++){
      var dd = new Date(day.time[i]+'T00:00:00Z');
      var label = i===1?'明天':(i===2?'后天':('周'+wk[dd.getUTCDay()]));
      html += '<div class="fc"><div class="d">'+label+'</div><div class="i">'+icon(winfo(day.weather_code[i])[1])+'</div>'+
              '<div class="t"><b>'+Math.round(day.temperature_2m_max[i])+'°</b> <span>'+Math.round(day.temperature_2m_min[i])+'°</span></div></div>';
    }
    box.innerHTML = html;
  }
  function renderFallback(){
    renderWeather({
      current:{temperature_2m:FALLBACK.temp,relative_humidity_2m:FALLBACK.hum,apparent_temperature:FALLBACK.feels,
        weather_code:FALLBACK.code,wind_speed_10m:FALLBACK.wind,wind_direction_10m:FALLBACK.dir,pressure_msl:FALLBACK.pres,time:FALLBACK.t},
      daily:{time:FALLBACK.days.map(function(x){return x[0];}),temperature_2m_max:FALLBACK.days.map(function(x){return x[1];}),
        temperature_2m_min:FALLBACK.days.map(function(x){return x[2];}),sunrise:FALLBACK.days.map(function(x){return x[0]+'T'+x[3];}),
        sunset:FALLBACK.days.map(function(x){return x[0]+'T'+x[4];}),weather_code:FALLBACK.days.map(function(x){return x[5];})},
      current_code:FALLBACK.code, pm25:FALLBACK.pm25, pm10:FALLBACK.pm10
    }, true);
  }
  /* =======================================================================
   * 高德天气数据源（v1.16.0；v1.16.1 增加 REST 数字签名）：Web 服务 key 注入后优先于 Open-Meteo
   * ---------------------------------------------------------------------
   * · 凭证：AMAP_WS_KEY 占位符由 build.js 注入（「Web服务」类型 key，与 JS API key
   *   是两类凭证，不可混用）；未注入 → 自动跳过高德，走 Open-Meteo 回退链。
   * · AMAP_WS_SIG 占位符为数字签名私钥（控制台安全校验方式=数字签名）：
   *   参数按 key 升序 k=v 以 & 连接 + 私钥取 MD5 附 sig；留空则不带签名。
   *   （注释里刻意不写占位符字面量，以免构建期全局替换把明文带进注释）
   * · 高德天气接口仅支持实况(extensions=base)与 3 日预报(extensions=all)，
   *   city 参数用 adcode（区县编码），由 ensureAdcode() 经高德 JS API 逆地理
   *   补齐并持久化。
   * · 高德无气压 / 日出日落 / AQI 字段（v1.16.2 起体感本地推算、气压走辅助源）：
   *   体感由 feelsLike() 依温度 / 风速 / 湿度本地推算（风寒 / 炎热指数），
   *   气压由 auxPressure() 的 Open-Meteo 单字段请求补齐（失败静默「—」），
   *   日出日落由 sunTimes() 本地天文近似计算（误差约 ±2 分钟）；
   *   v1.17.0 起 AQI 由 auxAir() 补齐、预报 T+7 由 auxDaily() 按日期合并补齐
   *   （失败均静默降级，不影响高德主链路）。
   * ===================================================================== */
  var AMAP_WS_KEY = '__AMAP_WS_KEY__';
  /* 数字签名私钥（该 key 安全校验方式=数字签名时必填；jscode 校验则留空，签名自动省略） */
  var AMAP_WS_SIG = '__AMAP_WS_SIG_SECRET__';
  function amapWsOk(){ return !!AMAP_WS_KEY && AMAP_WS_KEY.indexOf('__') !== 0; }
  /* ---------- 紧凑 MD5（v1.16.1，仅用于高德 REST 数字签名） ----------
    Joseph Myers 紧凑变体，参数全为 ASCII（adcode/key/extensions/sig 十六进制），
     UTF-8 入口保留仅为稳健；已与标准实现全量对拍（含 55/56/64 边界长度）。 */
  var MD5_HEXC = '0123456789abcdef';
  function md5cycle(x, k) {
    function cmn(q, a, b, x, s, t) {
      a = (((a + q) | 0) + ((x + t) | 0)) | 0;
      a = (a << s) | (a >>> (32 - s));
      return (a + b) | 0;
    }
    function ff(a, b, c, d, x, s, t) { return cmn((b & c) | (~b & d), a, b, x, s, t); }
    function gg(a, b, c, d, x, s, t) { return cmn((b & d) | (c & ~d), a, b, x, s, t); }
    function hh(a, b, c, d, x, s, t) { return cmn(b ^ c ^ d, a, b, x, s, t); }
    function ii(a, b, c, d, x, s, t) { return cmn(c ^ (b | ~d), a, b, x, s, t); }
    var a = x[0], b = x[1], c = x[2], d = x[3];
    a = ff(a, b, c, d, k[0], 7, -680876936);   d = ff(d, a, b, c, k[1], 12, -389564586);
    c = ff(c, d, a, b, k[2], 17, 606105819);   b = ff(b, c, d, a, k[3], 22, -1044525330);
    a = ff(a, b, c, d, k[4], 7, -176418897);   d = ff(d, a, b, c, k[5], 12, 1200080426);
    c = ff(c, d, a, b, k[6], 17, -1473231341); b = ff(b, c, d, a, k[7], 22, -45705983);
    a = ff(a, b, c, d, k[8], 7, 1770035416);   d = ff(d, a, b, c, k[9], 12, -1958414417);
    c = ff(c, d, a, b, k[10], 17, -42063);     b = ff(b, c, d, a, k[11], 22, -1990404162);
    a = ff(a, b, c, d, k[12], 7, 1804603682);  d = ff(d, a, b, c, k[13], 12, -40341101);
    c = ff(c, d, a, b, k[14], 17, -1502002290);b = ff(b, c, d, a, k[15], 22, 1236535329);
    a = gg(a, b, c, d, k[1], 5, -165796510);   d = gg(d, a, b, c, k[6], 9, -1069501632);
    c = gg(c, d, a, b, k[11], 14, 643717713);  b = gg(b, c, d, a, k[0], 20, -373897302);
    a = gg(a, b, c, d, k[5], 5, -701558691);   d = gg(d, a, b, c, k[10], 9, 38016083);
    c = gg(c, d, a, b, k[15], 14, -660478335); b = gg(b, c, d, a, k[4], 20, -405537848);
    a = gg(a, b, c, d, k[9], 5, 568446438);    d = gg(d, a, b, c, k[14], 9, -1019803690);
    c = gg(c, d, a, b, k[3], 14, -187363961);  b = gg(b, c, d, a, k[8], 20, 1163531501);
    a = gg(a, b, c, d, k[13], 5, -1444681467); d = gg(d, a, b, c, k[2], 9, -51403784);
    c = gg(c, d, a, b, k[7], 14, 1735328473);  b = gg(b, c, d, a, k[12], 20, -1926607734);
    a = hh(a, b, c, d, k[5], 4, -378558);      d = hh(d, a, b, c, k[8], 11, -2022574463);
    c = hh(c, d, a, b, k[11], 16, 1839030562); b = hh(b, c, d, a, k[14], 23, -35309556);
    a = hh(a, b, c, d, k[1], 4, -1530992060);  d = hh(d, a, b, c, k[4], 11, 1272893353);
    c = hh(c, d, a, b, k[7], 16, -155497632);  b = hh(b, c, d, a, k[10], 23, -1094730640);
    a = hh(a, b, c, d, k[13], 4, 681279174);   d = hh(d, a, b, c, k[0], 11, -358537222);
    c = hh(c, d, a, b, k[3], 16, -722521979);  b = hh(b, c, d, a, k[6], 23, 76029189);
    a = hh(a, b, c, d, k[9], 4, -640364487);   d = hh(d, a, b, c, k[12], 11, -421815835);
    c = hh(c, d, a, b, k[15], 16, 530742520);  b = hh(b, c, d, a, k[2], 23, -995338651);
    a = ii(a, b, c, d, k[0], 6, -198630844);   d = ii(d, a, b, c, k[7], 10, 1126891415);
    c = ii(c, d, a, b, k[14], 15, -1416354905);b = ii(b, c, d, a, k[5], 21, -57434055);
    a = ii(a, b, c, d, k[12], 6, 1700485571);  d = ii(d, a, b, c, k[3], 10, -1894986606);
    c = ii(c, d, a, b, k[10], 15, -1051523);   b = ii(b, c, d, a, k[1], 21, -2054922799);
    a = ii(a, b, c, d, k[8], 6, 1873313359);   d = ii(d, a, b, c, k[15], 10, -30611744);
    c = ii(c, d, a, b, k[6], 15, -1560198380); b = ii(b, c, d, a, k[13], 21, 1309151649);
    a = ii(a, b, c, d, k[4], 6, -145523070);   d = ii(d, a, b, c, k[11], 10, -1120210379);
    c = ii(c, d, a, b, k[2], 15, 718787259);   b = ii(b, c, d, a, k[9], 21, -343485551);
    x[0] = (a + x[0]) | 0; x[1] = (b + x[1]) | 0; x[2] = (c + x[2]) | 0; x[3] = (d + x[3]) | 0;
  }
  function md5blk(s) {
    var b = [], i;
    for (i = 0; i < 64; i += 4)
      b[i >> 2] = s.charCodeAt(i) + (s.charCodeAt(i + 1) << 8) + (s.charCodeAt(i + 2) << 16) + (s.charCodeAt(i + 3) << 24);
    return b;
  }
  function md5core(s) {
    var n = s.length, state = [1732584193, -271733879, -1732584194, 271733878], i;
    for (i = 64; i <= n; i += 64) md5cycle(state, md5blk(s.substring(i - 64, i)));
    s = s.substring(i - 64);
    var tail = [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0];
    for (i = 0; i < s.length; i++) tail[i >> 2] |= s.charCodeAt(i) << ((i % 4) << 3);
    tail[i >> 2] |= 0x80 << ((i % 4) << 3);
    if (i > 55) { md5cycle(state, tail); for (i = 0; i < 16; i++) tail[i] = 0; }
    tail[14] = n * 8;
    md5cycle(state, tail);
    return state;
  }
  function rhex(n) {
    var s = '', j = 0;
    for (; j < 4; j++) s += MD5_HEXC.charAt((n >> (j * 8 + 4)) & 0x0F) + MD5_HEXC.charAt((n >> (j * 8)) & 0x0F);
    return s;
  }
  function md5(s) {
    var x = md5core(unescape(encodeURIComponent(s))), i, r = '';
    for (i = 0; i < 4; i++) r += rhex(x[i]);
    return r;
  }
  /* 高德 REST 数字签名：请求参数按 key 升序，`k=v` 用 & 连接后再拼私钥取 MD5。
     实测口径：无分隔拼接返回 10007，& 分隔通过（服务端以此为准）。 */
  function amapWsUrl(ext){
    var base = { city: LOC.adcode, extensions: ext, key: AMAP_WS_KEY };
    var qs = Object.keys(base).sort().map(function(k){ return k + '=' + base[k]; }).join('&');
    var url = 'https://restapi.amap.com/v3/weather/weatherInfo?' + qs;
    if (AMAP_WS_SIG && AMAP_WS_SIG.indexOf('__') !== 0) url += '&sig=' + md5(qs + AMAP_WS_SIG);
    return url;
  }
  function pad2(n){ n = '' + n; return n.length < 2 ? '0' + n : n; }
  /* 高德中文天气现象 → WMO 码（图标 sprite 与 FX 粒子分支共用） */
  var AMAP_WMO = {'晴':0,'少云':1,'晴间多云':1,'多云':2,'阴':3,'有风':3,'大风':3,'阵雨':80,'强阵雨':82,
    '雷阵雨':95,'雷阵雨伴冰雹':96,'小雨':61,'中雨':63,'大雨':65,'暴雨':65,'大暴雨':65,'特大暴雨':65,
    '雨夹雪':66,'冻雨':66,'小雪':71,'中雪':73,'大雪':75,'暴雪':75,'雾':45,'霾':45,'雾凇':48,
    '浮尘':45,'扬沙':45,'沙尘暴':45,'强沙尘暴':45,'米雪':77,'阵雪':85,'冰雹':96,
    '小雨-中雨':61,'中雨-大雨':63,'大雨-暴雨':65,'暴雨-大暴雨':65,'大暴雨-特大暴雨':65,
    '小雪-中雪':71,'中雪-大雪':73,'大雪-暴雪':75,'雨雪天气':66};
  function amapCode(txt){
    txt = String(txt == null ? '' : txt).trim();
    if(AMAP_WMO[txt] != null) return AMAP_WMO[txt];
    if(/雷/.test(txt)) return 95;
    if(/雪/.test(txt)) return txt.indexOf('雨') >= 0 ? 66 : 71;
    if(/雨/.test(txt)) return 61;
    if(/雾|霾|沙|尘/.test(txt)) return 45;
    if(/阴/.test(txt)) return 3;
    if(/云/.test(txt)) return 2;
    return 0;
  }
  /* 蒲福风级（高德 windpower，形如 '≤3'/'3-4'/'5'）→ km/h 区间中值 */
  var BEAUFORT_KMH = [0,3,9,16,24,34,44,56,68,80,93,104,117,131,150,166,187,203,221,240];
  function beaufortKmh(p){
    var n = parseInt(String(p == null ? '' : p).replace(/[≤＜<]/, ''), 10);
    if(isNaN(n)) n = 1;
    if(n < 0) n = 0;
    if(n > 19) n = 19;
    return BEAUFORT_KMH[n];
  }
  function dirDeg(t){ var i = DIRS.indexOf(String(t || '')); return i < 0 ? 0 : i * 45; }
  /* 体感温度（v1.16.2，高德源本地推算）：
     低温走风寒指数（加拿大 WCI，t≤10°C 且风≥4.8 km/h）；
     高温走炎热指数（NWS 数学式，t≥26°C 且湿度≥40%）；
     中性区间返回气温本身；结果保留一位小数，null 防护。 */
  function feelsLike(t, v, h){
    t = +t; v = +v; h = +h;
    if(isNaN(t)) return null;
    var f;
    if(t <= 10 && v >= 4.8){
      var p = Math.pow(v, 0.16);
      f = 13.12 + 0.6215*t - 11.37*p + 0.3965*t*p;
    } else if(t >= 26 && h >= 40){
      /* NWS/Steadman 公制式：系数取 c9 = -3.582208e-6（T²R² 交叉项），此前误写成 e-3 */
      f = -8.784695 + 1.61139411*t + 2.338549*h - 0.14611605*t*h
        - 0.012308094*t*t - 0.01642502*h*h + 0.002211732*t*t*h
        + 0.00072546*t*h*h - 0.000003582208*t*t*h*h;
    } else f = t;
    return Math.round(f*10)/10;
  }
  /* 气压辅助源（v1.16.2）：高德无气压字段，取 Open-Meteo 单字段轻量请求补齐；
     失败静默保持 renderWeather 的「—」降级；随天气 900s 刷新周期重试。 */
  function auxPressure(){
    if(!LOC) return;
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + LOC.lat + '&longitude=' + LOC.lon +
      '&current=pressure_msl&timezone=Asia%2FShanghai')
      .then(function(r){ return r.json(); })
      .then(function(j){
        var p = j && j.current && j.current.pressure_msl;
        if(p != null && !isNaN(+p)){ var el = $('wPressure'); if(el) el.textContent = Math.round(+p) + ' hPa'; }
      }).catch(function(){});
  }
  /* ---------- 辅助源（v1.17.0）：高德主源缺 AQI 与 T+7 预报，由 Open-Meteo 补齐 ----------
     · auxAir()：air-quality API 取 PM2.5 / PM10 → setAqi() 重绘；失败静默保持「暂无」。
     · auxDaily()：forecast API 取 8 天 daily（今天起 T+7），按日期并入 curDay 后重绘预报条；
       已有日期以主源（高德）为准，仅追加缺失日期；失败静默保持主源天数。
     · 均随天气 900s 刷新周期重试；Open-Meteo 不可达时不影响高德主链路。 */
  function auxAir(){
    if(!LOC) return;
    fetch(aURL())
      .then(function(r){ return r.json(); })
      .then(function(j){
        var c = j && j.current;
        if(c && c.pm2_5 != null && c.pm10 != null) setAqi(c.pm2_5, c.pm10);
      }).catch(function(){});
  }
  /* 按日期合并两组 daily 结构：主源（day）优先，辅助源（ex）只补缺失日期；
     输出与输入同构（sunrise/sunset 缺失日为 null），日期升序。 */
  function mergeDaily(day, ex){
    var m = {}, sr = {}, ss = {}, i;
    for(i = 0; i < day.time.length; i++){
      m[day.time[i]] = { hi: day.temperature_2m_max[i], lo: day.temperature_2m_min[i], code: day.weather_code[i] };
      if(day.sunrise && day.sunrise[i]) sr[day.time[i]] = day.sunrise[i];
      if(day.sunset && day.sunset[i]) ss[day.time[i]] = day.sunset[i];
    }
    for(i = 0; i < ex.time.length; i++){
      if(!m[ex.time[i]] && ex.temperature_2m_max[i] != null)
        m[ex.time[i]] = { hi: ex.temperature_2m_max[i], lo: ex.temperature_2m_min[i], code: ex.weather_code[i] };
    }
    var dates = Object.keys(m).sort();
    var out = { time:[], temperature_2m_max:[], temperature_2m_min:[], sunrise:[], sunset:[], weather_code:[] };
    for(i = 0; i < dates.length; i++){
      var d = dates[i];
      out.time.push(d);
      out.temperature_2m_max.push(m[d].hi);
      out.temperature_2m_min.push(m[d].lo);
      out.weather_code.push(m[d].code);
      out.sunrise.push(sr[d] || null);
      out.sunset.push(ss[d] || null);
    }
    return out;
  }
  function auxDaily(){
    if(!LOC || !curDay) return;
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + LOC.lat + '&longitude=' + LOC.lon +
      '&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=Asia%2FShanghai&forecast_days=8')
      .then(function(r){ return r.json(); })
      .then(function(j){
        var ex = j && j.daily;
        if(!ex || !ex.time || !ex.time.length) return;
        curDay = mergeDaily(curDay, ex);
        renderForecast(curDay);
      }).catch(function(){});
  }
  /* 日出日落（sunrise equation 近似式，误差约 ±2 分钟）：
     返回 {rise:'HH:MM', set:'HH:MM'}（北京时间口径），极昼极夜返回 null。 */
  function sunTimes(lat, lon, y, mo, d){
    try{
      var rad = Math.PI/180, phi = lat*rad;
      var n = Math.round(Date.UTC(y, mo-1, d, 12)/864e5 + 2440587.5 - 2451545.0);
      var Jstar = n - lon/360;
      var M = (357.5291 + 0.98560028*Jstar) % 360; if(M < 0) M += 360;
      var Mr = M*rad;
      var C = 1.9148*Math.sin(Mr) + 0.02*Math.sin(2*Mr) + 0.0003*Math.sin(3*Mr);
      var lam = (M + C + 180 + 102.9372) % 360; if(lam < 0) lam += 360;
      var lamr = lam*rad;
      var Jt = 2451545.0 + Jstar + 0.0053*Math.sin(Mr) - 0.0069*Math.sin(2*lamr);
      var delta = Math.asin(Math.sin(lamr)*Math.sin(23.4397*rad));
      var cosW = (Math.sin(-0.833*rad) - Math.sin(phi)*Math.sin(delta)) / (Math.cos(phi)*Math.cos(delta));
      if(cosW < -1 || cosW > 1) return null;
      var w0 = Math.acos(cosW)*180/Math.PI;
      function hm(J){
        var dt = new Date((J - 2440587.5)*864e5 + 8*3600e3);   // 平移至北京时区后取 UTC 字段
        return pad2(dt.getUTCHours()) + ':' + pad2(dt.getUTCMinutes());
      }
      return { rise: hm(Jt - w0/360), set: hm(Jt + w0/360) };
    }catch(e){ return null; }
  }
  /* 补齐 LOC.adcode：高德 JS API 逆地理（区县级）→ 持久化；失败回调 false */
  function ensureAdcode(cb){
    if(LOC && LOC.adcode){ cb(true); return; }
    if(!LOC){ cb(false); return; }
    try{
      amapReverseGeo(LOC.lat, LOC.lon, function(r){
        if(r && r.adcode && r.adcode !== '[]'){ LOC.adcode = r.adcode; saveLoc(); cb(true); }
        else cb(false);
      });
    }catch(e){ cb(false); }
  }
  /* 高德天气：实况 + 预报合并为 renderWeather 兼容结构；不可用 resolve(null) */
  function amapWeather(){
    return Promise.all([
      fetch(amapWsUrl('base')).then(function(r){ return r.json(); }),
      fetch(amapWsUrl('all')).then(function(r){ return r.json(); })
    ]).then(function(rs){
      var b = rs[0], f = rs[1];
      if(!b || b.status !== '1' || !b.lives || !b.lives.length) return null;
      var live = b.lives[0];
      var casts = (f && f.status === '1' && f.forecasts && f.forecasts.length && f.forecasts[0].casts) ? f.forecasts[0].casts : [];
      var today = String(live.reporttime || '').slice(0, 10) || (casts.length ? casts[0].date : null);
      if(!today) return null;
      var daily = { time:[], temperature_2m_max:[], temperature_2m_min:[], sunrise:[], sunset:[], weather_code:[] };
      for(var i = 0; i < casts.length && i < 7; i++){
        var c = casts[i];
        var st = sunTimes(LOC.lat, LOC.lon, +c.date.slice(0,4), +c.date.slice(5,7), +c.date.slice(8,10));
        daily.time.push(c.date);
        daily.temperature_2m_max.push(parseFloat(c.daytemp));
        daily.temperature_2m_min.push(parseFloat(c.nighttemp));
        daily.sunrise.push(st ? c.date + 'T' + st.rise : null);
        daily.sunset.push(st ? c.date + 'T' + st.set : null);
        daily.weather_code.push(amapCode(c.dayweather));
      }
      if(!daily.time.length) return null;
      var tHM = String(live.reporttime || '').slice(11, 16) || '--:--';
      var temp = parseFloat(live.temperature), hum = parseFloat(live.humidity), wkmh = beaufortKmh(live.windpower);
      return {
        current: { temperature_2m: temp, relative_humidity_2m: hum,
          apparent_temperature: feelsLike(temp, wkmh, hum), weather_code: amapCode(live.weather),
          wind_speed_10m: wkmh, wind_direction_10m: dirDeg(live.winddirection),
          pressure_msl: null, time: today + 'T' + tHM },
        daily: daily, current_code: amapCode(live.weather), pm25: null, pm10: null
      };
    }).catch(function(){ return null; });
  }

  var wTimer=null;
  function loadWeather(){
    clearTimeout(wTimer);
    wTimer = setTimeout(renderFallback, 11000); // 网络超时兜底
    /* 三级数据源：高德(国内直连) → Open-Meteo(境外) → 内置快照（v1.16.0） */
    function goOpenMeteo(){
      Promise.all([
        fetch(wURL()).then(function(r){ return r.json(); }),
        fetch(aURL()).then(function(r){ return r.json(); }).catch(function(){ return {}; })
      ]).then(function(res){
        clearTimeout(wTimer);
        var w = res[0], aq = res[1] || {};
        if(!w || !w.current){ renderFallback(); return; }
        renderWeather({ current:w.current, daily:w.daily, current_code:w.current.weather_code,
          pm25:(aq.current||{}).pm2_5!=null?aq.current.pm2_5:FALLBACK.pm25,
          pm10:(aq.current||{}).pm10!=null?aq.current.pm10:FALLBACK.pm10 }, false);
      }).catch(function(){ clearTimeout(wTimer); renderFallback(); });
    }
    if(amapWsOk() && LOC){
      ensureAdcode(function(ok){
        if(!ok){ goOpenMeteo(); return; }
        amapWeather().then(function(d){
          if(d && d.current){ clearTimeout(wTimer); renderWeather(d, false); auxPressure(); auxAir(); auxDaily(); }
          else goOpenMeteo();
        });
      });
    } else goOpenMeteo();
  }

  /* =======================================================================
   * 定位：设备定位 + 逆地理 + 城市搜索（本地持久化）
   * ===================================================================== */
  var LOC_KEY='dash_loc_v1';
  var DEFAULT_LOC={lat:39.9042,lon:116.4074,city:'北京市',sub:'北京市'};
  var LOC=null, lastResults=[];
  function saveLoc(){ store(LOC_KEY, LOC); }
  function locText(){ return LOC ? (LOC.city||'当前位置') : '定位中…'; }
  function updateLocUI(hint){
    var name = locText();
    var sub = (LOC && LOC.sub) ? '<span class="sub">'+esc(LOC.sub)+'</span>' : '';
    var h = hint ? '<span class="sub">'+esc(hint)+'</span>' : '';
    $('locName').innerHTML = name + sub + h;
    $('brandLoc').textContent = name + ' · 北京时间 UTC+8';
  }
  function reverseGeo(lat,lon,cb){
    /* A 案：优先归一化到「区县中心」（同名地点天气/文字完全一致）；不可用时回退免密钥服务 */
    resolvePlace(lat, lon, function(rp){
      if(rp){ cb(rp); return; }
      fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude='+lat+'&longitude='+lon+'&localityLanguage=zh')
        .then(function(x){ return x.json(); })
        .then(function(g){
          var prov = g.principalSubdivision || '', city = g.city || '', dist = g.locality || '';
          if(dist && dist !== city){ cb({ name:dist, sub:[city, prov].filter(Boolean).join(' \u00b7 '), lat:lat, lon:lon }); }
          else { cb({ name:(city || prov || '当前位置'), sub:prov, lat:lat, lon:lon }); }
        })
        .catch(function(){ cb({ name:'当前位置', sub:'', lat:lat, lon:lon }); });
    });
  }
  function requestGeo(force){
    if(!navigator.geolocation){ onGeoFail('设备不支持定位'); return; }
    updateLocUI('定位中…');
    navigator.geolocation.getCurrentPosition(function(pos){
      LOC = { lat:pos.coords.latitude, lon:pos.coords.longitude, city:'当前位置', sub:'' };
      updateLocUI('定位中…');
      var done = false, finish = function(){ if(done) return; done = true; updateLocUI(); loadWeather(); };
      reverseGeo(LOC.lat, LOC.lon, function(r){
        if(r){ LOC.city = r.name || LOC.city; LOC.sub = r.sub || ''; if(r.lat != null){ LOC.lat = r.lat; LOC.lon = r.lon; } }
        finish();
      });
      setTimeout(finish, 6000);
    }, function(err){ onGeoFail(err && err.code===1 ? '未授权定位' : '定位失败'); },
      { enableHighAccuracy:false, timeout:8000, maximumAge:600000 });
  }
  function ipLocate(cb){
    fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=zh')
      .then(function(r){ return r.json(); })
      .then(function(g){
        if(g && g.latitude!=null && g.longitude!=null){ cb({lat:g.latitude,lon:g.longitude,city:g.city||g.locality||'当前位置',sub:g.principalSubdivision||''}); return; }
        throw new Error('no data');
      })
      .catch(function(){
        fetch('https://ipwho.is/').then(function(r){ return r.json(); }).then(function(g){
          if(g && g.success && g.latitude!=null){ cb({lat:g.latitude,lon:g.longitude,city:g.city||g.region||'当前位置',sub:g.region||g.country||''}); }
          else cb(null);
        }).catch(function(){ cb(null); });
      });
  }
  function onGeoFail(reason){
    var saved = store(LOC_KEY);
    if(saved && saved.manual){ LOC = saved; updateLocUI(); loadWeather(); return; }
    updateLocUI('定位中…');
    var done = false;
    var finish = function(l, tag){ if(done) return; done = true; LOC = l; updateLocUI('（'+tag+' · 可搜索切换）'); loadWeather(); };
    ipLocate(function(loc){
      var nm = loc ? (loc.city || '当前位置') : DEFAULT_LOC.city;
      var la = loc ? loc.lat : DEFAULT_LOC.lat, lo = loc ? loc.lon : DEFAULT_LOC.lon;
      var tag = loc ? 'IP 定位' : reason;
      placeByName(nm, 'city', la, lo, function(r){ finish({ lat:r.lat, lon:r.lon, city:r.name || nm, sub:r.sub || (loc ? loc.sub : '陕西省') }, tag); });
      setTimeout(function(){ finish({ lat:la, lon:lo, city:nm, sub:(loc ? loc.sub : '陕西省') }, tag); }, 6000);
    });
  }
  function setLocManual(l){
    LOC = l; LOC.manual = true; saveLoc(); updateLocUI();
    $('locResults').innerHTML=''; $('cityInput').value=''; $('locSearch').hidden = true;
    loadWeather();
  }
  /* 具名行政区选点：归一到中心坐标 + 「市 · 省」后应用 */
  function placePick(name, level, lat, lon){
    placeByName(name, level || 'city', lat, lon, function(r){
      setLocManual({ lat:r.lat, lon:r.lon, city:r.name || name, sub:r.sub || '' });
    });
  }
  var searchTimer=null, resIdx=-1;
  /* 检索：优先高德 JS API（省/市/区县，支持中文/拼音）；不可用时回退 open-meteo */
  function searchCity(q){
    var box0 = $('locResults'); if(box0) box0.innerHTML='<div class="empty">搜索中…</div>';   /* B3：加载态 */
    amapSearchCity(q, function(list){
      if(list) renderResults(list);
      else searchCityRemote(q);
    });
  }
  function searchCityRemote(q){
    fetch('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(q)+'&count=6&language=zh&format=json')
      .then(function(r){ return r.json(); }).then(function(d){
        renderResults((d.results||[]).map(function(c){
          return { name:c.name, sub:[c.admin1,c.country].filter(Boolean).join(' · '), lat:c.latitude, lon:c.longitude };
        }));
      }).catch(function(){ renderResults([]); });
  }
  function renderResults(list){
    lastResults = list; resIdx = -1;
    var box = $('locResults');
    if(!list.length){ box.innerHTML='<div class="empty">未找到匹配城市，换个关键词试试</div>'; return; }
    box.innerHTML = list.map(function(c,i){
      return '<button data-i="'+i+'">'+esc(c.name)+'<span class="rs">'+esc(c.sub||'')+'</span></button>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('button'), function(b){
      b.addEventListener('click', function(){
        var c = lastResults[+b.getAttribute('data-i')];
        if(c.level != null && typeof placeByName === 'function'){ placePick(c.name, c.level, c.lat, c.lon); }
        else { setLocManual({ lat:c.lat, lon:c.lon, city:c.name, sub:c.sub||'' }); }
      });
    });
  }
  function bootLocation(){
    var saved = store(LOC_KEY);
    if(saved && saved.manual){ LOC = saved; updateLocUI(); loadWeather(); }
    else requestGeo();
  }
  // 定位/搜索 UI
  var mypos = document.createElement('button');
  mypos.innerHTML = icon('pin') + ' 使用我的位置';
  mypos.style.cssText = 'width:100%;margin-bottom:8px;background:rgba(var(--c-teal-rgb),.12);border:1px solid rgba(var(--c-teal-rgb),.4);color:var(--teal);font-size:12px;padding:8px;border-radius:9px;cursor:pointer;font-family:inherit';
  mypos.addEventListener('click', function(){ wipe(LOC_KEY); $('locSearch').hidden=true; requestGeo(true); });
  $('locSearch').insertBefore(mypos, $('locResults'));
  $('locToggle').addEventListener('click', function(){
    var box=$('locSearch'); box.hidden = !box.hidden;
    if(!box.hidden) $('cityInput').focus();
  });
  $('cityInput').addEventListener('input', function(){
    clearTimeout(searchTimer); var q=this.value.trim();
    if(!q){ $('locResults').innerHTML=''; return; }
    searchTimer = setTimeout(function(){ searchCity(q); }, 330);
  });
  /* B3：搜索键盘导航 —— ↑↓ 选择、Enter 确认、Esc 关闭 */
  function highlightResult(){
    var btns = qsa('#locResults button');
    Array.prototype.forEach.call(btns, function(b,i){ b.classList.toggle('active', i===resIdx); });
    if(resIdx>=0 && btns[resIdx] && btns[resIdx].scrollIntoView) btns[resIdx].scrollIntoView({ block:'nearest' });
  }
  $('cityInput').addEventListener('keydown', function(e){
    var btns = qsa('#locResults button');
    if(e.key==='ArrowDown' || e.key==='ArrowUp'){
      if(!btns.length) return; e.preventDefault();
      resIdx = e.key==='ArrowDown' ? Math.min(btns.length-1, resIdx+1) : Math.max(0, resIdx-1);
      highlightResult();
    } else if(e.key==='Enter'){
      if(resIdx>=0 && btns[resIdx]){ e.preventDefault(); btns[resIdx].click(); }
    } else if(e.key==='Escape'){
      $('locSearch').hidden = true;
    }
  });
