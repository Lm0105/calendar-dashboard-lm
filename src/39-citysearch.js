  /* =======================================================================
   * 39-citysearch.js — 城市检索 + 逆地理 + 归一化（高德 Web端 JS API）
   * ---------------------------------------------------------------------
   * · AMap.DistrictSearch 检索（省/市/区县，中文/拼音/首字母）
   * · AMap.Geocoder 逆地理（区县级、简体）
   * · resolvePlace / placeByName —— A 案归一化：一律取「区县中心」坐标，
   *   副标题统一「市 · 省」，使同名地点天气与文字完全一致。
   * 凭证：key 与安全密钥由 build.js 从环境变量注入（占位符见下），源码不落明文。
   * ===================================================================== */
  var AMAP_KEY = '__AMAP_KEY__';
  var AMAP_JSCODE = '__AMAP_JSCODE__';
  /* adcode 前两位 → 省级名（用于结果副标题「市 · 省」） */
  var PROV2 = {'11':'北京市','12':'天津市','13':'河北省','14':'山西省','15':'内蒙古自治区','21':'辽宁省','22':'吉林省',
    '23':'黑龙江省','31':'上海市','32':'江苏省','33':'浙江省','34':'安徽省','35':'福建省','36':'江西省','37':'山东省',
    '41':'河南省','42':'湖北省','43':'湖南省','44':'广东省','45':'广西壮族自治区','46':'海南省','50':'重庆市','51':'四川省',
    '52':'贵州省','53':'云南省','54':'西藏自治区','61':'陕西省','62':'甘肃省','63':'青海省','64':'宁夏回族自治区',
    '65':'新疆维吾尔自治区','71':'台湾省','81':'香港特别行政区','82':'澳门特别行政区'};
  var AMAP_URL = 'https://webapi.amap.com/maps?v=2.0&plugin=AMap.DistrictSearch,AMap.Geocoder&key=';
  var _amapState = 0, _amapWait = [];   /* 0 未加载 · 1 加载中 · 2 可用 · 3 失败 */
  function amapFlush(ok){ var q = _amapWait; _amapWait = []; for(var i=0;i<q.length;i++){ try{ q[i](ok); }catch(e){} } }
  function amapLoad(cb){
    if(_amapState === 2) return cb(true);
    if(_amapState === 3) return cb(false);
    _amapWait.push(cb);
    if(_amapState === 1) return;
    if(!AMAP_KEY || AMAP_KEY.indexOf('__') === 0){ _amapState = 3; amapFlush(false); return; }
    _amapState = 1;
    try{
      window._AMapSecurityConfig = { securityJsCode: AMAP_JSCODE };
      var el = document.createElement('script');
      el.src = AMAP_URL + encodeURIComponent(AMAP_KEY);
      el.onload = function(){ _amapState = 2; amapFlush(true); };
      el.onerror = function(){ _amapState = 3; amapFlush(false); };
      var host = document.head || document.body || document.documentElement;
      host.appendChild(el);
    }catch(e){ _amapState = 3; amapFlush(false); }
  }
  function amapCenter(c){
    if(!c) return null;
    var lon, lat;
    if(typeof c === 'string'){ var a = c.split(','); lon = parseFloat(a[0]); lat = parseFloat(a[1]); }
    else { lon = parseFloat(typeof c.getLng === 'function' ? c.getLng() : c.lng);
           lat = parseFloat(typeof c.getLat === 'function' ? c.getLat() : c.lat); }
    if(isNaN(lat) || isNaN(lon)) return null;
    return { lat: lat, lon: lon };
  }
  function amapProvName(adcode){ return PROV2[String(adcode || '').slice(0, 2)] || ''; }
  /* 检索：命中返回结果数组（可能为空）；AMap 不可用返回 null（交由调用方回退） */
  function amapSearchCity(q, cb){
    amapLoad(function(ok){
      if(!ok){ cb(null); return; }
      try{
        var ds = new AMap.DistrictSearch({ subdistrict: 0, extensions: 'base' });
        ds.search(q, function(status, result){
          if(status !== 'complete' || !result || !result.districtList){ cb([]); return; }
          var out = [];
          for(var i=0;i<result.districtList.length;i++){
            var d = result.districtList[i]; if(!d || !d.name) continue;
            var c = amapCenter(d.center); if(!c) continue;
            var pn = amapProvName(d.adcode);
            out.push({ name: d.name, sub: (pn && pn !== d.name) ? pn : '', level: d.level || '', lat: c.lat, lon: c.lon });
          }
          cb(out);
        });
      }catch(e){ cb(null); }
    });
  }
  /* 逆地理：坐标 → 区县级（简体）；返回 {name, sub, city, province, district} */
  function amapReverseGeo(lat, lon, cb){
    amapLoad(function(ok){
      if(!ok){ cb(null); return; }
      try{
        var geo = new AMap.Geocoder({ radius: 1000, extensions: 'base' });
        geo.getAddress([lon, lat], function(status, result){
          if(status !== 'complete' || !result || !result.regeocode){ cb(null); return; }
          var ac = result.regeocode.addressComponent || {};
          var dist = (typeof ac.district === 'string') ? ac.district : '';
          var city = (typeof ac.city === 'string') ? ac.city : '';
          var prov = ac.province || '';
          if(dist === '[]') dist = '';
          var name = dist || city || prov;
          var parts = [];
          if(city && city !== name) parts.push(city);
          if(prov && prov !== name && prov !== city) parts.push(prov);
          cb({ name: name, sub: parts.join(' \u00b7 '), city: city, province: prov, district: dist,
            adcode: (typeof ac.adcode === 'string' && ac.adcode && ac.adcode !== '[]') ? ac.adcode : '' });
        });
      }catch(e){ cb(null); }
    });
  }
  /* 按行政区名称取中心点；失败回调 null */
  function amapCenterByName(name, cb){
    amapLoad(function(ok){
      if(!ok){ cb(null); return; }
      try{
        var ds = new AMap.DistrictSearch({ subdistrict: 0, extensions: 'base' });
        ds.search(name, function(status, result){
          if(status !== 'complete' || !result || !result.districtList || !result.districtList.length){ cb(null); return; }
          cb(amapCenter(result.districtList[0].center));
        });
      }catch(e){ cb(null); }
    });
  }
  /* A 案①：给一个坐标（GPS/IP），归一化到「区县中心」+「市 · 省」；AMap 不可用回调 null */
  function resolvePlace(lat, lon, cb){
    amapReverseGeo(lat, lon, function(r){
      if(!r || !r.name){ cb(null); return; }
      amapCenterByName(r.name, function(c){
        cb({ name: r.name, sub: r.sub, lat: (c ? c.lat : lat), lon: (c ? c.lon : lon) });
      });
    });
  }
  /* A 案②：给一个具名行政区（搜索/常用位置），取中心坐标并统一「市 · 省」副标题 */
  function placeByName(name, level, lat, lon, cb){
    amapCenterByName(name, function(c){
      var la = (c ? c.lat : lat), lo = (c ? c.lon : lon);
      if(level === 'province'){ cb({ name: name, sub: '', lat: la, lon: lo }); return; }
      amapReverseGeo(la, lo, function(r){
        var sub = '';
        if(r){ sub = (r.city && r.city !== name) ? (r.city + ' \u00b7 ' + (r.province || '')) : (r.province || ''); }
        cb({ name: name, sub: sub, lat: la, lon: lo });
      });
    });
  }
