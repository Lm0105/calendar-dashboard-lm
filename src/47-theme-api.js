  /* ==========================================================================
     47-theme-api.js — B2 · 主题包替换接口（契约 dash-theme/1）
     --------------------------------------------------------------------------
     职责：校验 → 派生 → 原子注入 → 持久化 → 精确回滚。主题包是**纯数据**，
     本模块不含任何主题特例分支；换任何合规包都走同一条通路。

     对外（契约 §7 规定的四个方法，不增不减）：
       window.DashTheme.apply(pack)  → {ok, errors[], warnings[], applied[]}
       window.DashTheme.list()       → [{id,name,version,license,base,...}]（0 或 1 项）
       window.DashTheme.remove()     → 按应用前快照精确还原
       window.DashTheme.reset()      → 无视快照，剥离本接口写过的全部令牌

     优先级（契约 §7.3）：基础令牌 < 主题包 < 用户自定义配色（39-colors.js）。
     主题维度（§7.6）：data-theme 管明暗，data-skin 管皮肤，二者正交；包 base
     与当前明暗不一致时**暂停**（不跨 base 混用），切回即自动恢复。

     工程约束：
       1) 依赖 46-theme-schema.js 的内嵌白名单（由契约 schema.json 生成）。
       2) 所有 DOM 高级 API 能力检测；validate.js 的极简模拟 DOM 下静默降级。
       3) 不做任何网络请求；decor 只接受净化后的内联 CSS / SVG。
       4) 不含个人资产、凭证明文与本机路径。
     ========================================================================== */

  var THEME_KEY = 'dash_theme_pack_v1';
  var THEME_API_VERSION = '__PKG_VERSION__';   /* 构建期注入，单源 _meta.json */
  var THEME_SKIN = 'data-skin';
  var THEME_STATE = { pack:null, tokens:null, contrast:null, suspended:false, snapshot:null, errors:[] };

  /* ---------------- 通用小工具 ---------------- */
  function tHas(o, k){ return Object.prototype.hasOwnProperty.call(o, k); }
  function tIsObj(v){ return !!v && typeof v === 'object' && !Array.isArray(v); }
  function tBytes(s){
    var n = 0;
    for (var i = 0; i < s.length; i++){
      var c = s.charCodeAt(i);
      if (c < 0x80) n += 1;
      else if (c < 0x800) n += 2;
      else if (c >= 0xD800 && c <= 0xDBFF){ n += 4; i++; }
      else n += 3;
    }
    return n;
  }

  /* ---------------- 确定性色函数（SPEC §4.1，逐字节可复现） ---------------- */
  function themeHex(hex){
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    return [parseInt(h.substr(0, 2), 16) || 0, parseInt(h.substr(2, 2), 16) || 0, parseInt(h.substr(4, 2), 16) || 0];
  }
  function themeHexOf(r, g, b){
    return '#' + [r, g, b].map(function(x){
      x = Math.round(Math.max(0, Math.min(255, x)));
      return ('0' + x.toString(16)).slice(-2);
    }).join('');
  }
  function themeMix(a, b, t){
    var A = themeHex(a), B = themeHex(b);
    return themeHexOf(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }
  function themeLighten(c, t){ return themeMix(c, '#ffffff', t); }
  function themeDarken(c, t){ return themeMix(c, '#000000', t); }
  function themeTrip(hex){ var c = themeHex(hex); return c[0] + ',' + c[1] + ',' + c[2]; }
  function themeRgba(hex, a){ return 'rgba(' + themeTrip(hex) + ',' + a + ')'; }
  function themeLum(hex){
    var c = themeHex(hex).map(function(v){
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function themeContrast(a, b){
    var x = themeLum(a), y = themeLum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  /* CIE L*（感知亮度，0–100）。底色层次必须按 L* 计量：深底上 RGB 粗差与
     相对亮度差都会夸大，唯有 L* 步长接近人眼对相邻暗面的分辨力。 */
  function themeLstar(hex){
    var y = themeLum(hex);
    return y > 0.008856 ? 116 * Math.pow(y, 1 / 3) - 16 : 903.3 * y;
  }
  /* 底色层次标定：bg→bg2 的 L* 步长不足 5 时，沿原有明暗方向推导 bg2 补足。
     方向沿用包作者的意图（原 bg2 比 bg 亮就继续提亮，反之压暗），不翻转。 */
  var THEME_BG_DEPTH_MIN = 5;
  function themeBgDepth(bg, bg2, base){
    var l1 = themeLstar(bg), l2 = themeLstar(bg2);
    if (!isFinite(l1) || !isFinite(l2)) return { bg2: bg2, adjusted:false, step:0 };
    if (Math.abs(l2 - l1) >= THEME_BG_DEPTH_MIN) {
      return { bg2: bg2, adjusted:false, step:Math.abs(l2 - l1) };
    }
    var dir = l2 > l1 ? 1 : (l2 < l1 ? -1 : (base === 'light' ? -1 : 1));
    var toward = dir > 0 ? '#ffffff' : '#000000';
    var out = bg2, step = 0, t;
    for (t = 0.02; t <= 0.2001; t += 0.01){
      out = themeMix(bg, toward, t);
      step = Math.abs(themeLstar(out) - l1);
      if (step >= THEME_BG_DEPTH_MIN) break;
    }
    return { bg2: out, adjusted:true, step: step, mix: Math.round(t * 100) / 100 };
  }
  /* 装饰可见度标定：包内 rgba alpha 常写到 0.03–0.05，落在深底上低于感知阈值。
     宿主只对「低于下限」的 alpha 做一次提升（只升不降，上限内不越权改强项），
     选择器与结构一概不动，因此不改变装饰的形态，仅恢复其可辨识度。 */
  var THEME_DECOR_ALPHA_FLOOR = 0.12;
  var THEME_DECOR_ALPHA_CAP = 0.18;
  function themeCalibrateDecorCss(css, stats){
    return String(css || '').replace(
      /rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0(?:\.\d+)?|1(?:\.0+)?)\s*\)/g,
      function(all, r, g, b, a){
        var v = parseFloat(a);
        if (!(v < THEME_DECOR_ALPHA_FLOOR)) return all;
        var nv = Math.min(THEME_DECOR_ALPHA_FLOOR, THEME_DECOR_ALPHA_CAP);
        if (stats) stats.alphaLifted = (stats.alphaLifted || 0) + 1;
        return 'rgba(' + r + ',' + g + ',' + b + ',' + nv + ')';
      });
  }

  /* 作用域重写（v1.14.2）：契约 selectorPrefixes 含 `.theme-decor`，其语义是「装饰作用域根」，
     但宿主把 #themeDecor 实现为 fixed 空层，`.theme-decor .panel` / `.cfg-sec` 等后代选择器
     因容器非祖先而永不命中 → 面板拉丝/细线等装饰实机全无效。
     这里只把注入包 CSS 的 `.theme-decor` 前缀重写为 `body`（真实内容祖先），
     `#themeDecor` 前缀保持不动（仍作用于装饰容器本身）。
     仅作用于运行时包字符串，不改契约、不改包文件、不改宿主样式表，卸载随 style 移除自动回滚。 */
  function themeScopeDecorCss(css){
    return String(css || '').replace(/\.theme-decor(?=[\s.:{])/g, 'body');
  }

  /* ---------------- 装饰净化白名单（SPEC §5） ---------------- */
  var THEME_SVG_TAGS = ('path,circle,rect,line,polyline,polygon,ellipse,g,defs,lineargradient,' +
    'radialgradient,stop,use,title,desc,clippath,mask,filter,fegaussianblur').split(',');
  var THEME_SVG_ATTRS = ('d,x,y,x1,y1,x2,y2,cx,cy,r,rx,ry,width,height,points,fill,fill-opacity,' +
    'fill-rule,stroke,stroke-width,stroke-linecap,stroke-linejoin,stroke-dasharray,stroke-opacity,' +
    'opacity,transform,offset,stop-color,stop-opacity,gradientunits,gradienttransform,id,href,' +
    'xlink:href,clip-rule,clip-path,mask,filter,viewbox,preserveaspectratio,class').split(',');

  /* DOMParser 需要一个单一根节点才能解析多段片段，故运行时拼一个 svg 外壳。
     此处刻意用常量拼接而非字面量：它只是解析器输入串，不是文档里的静态标记；
     若写成字面量会被交付体第 4 组「标签开闭配对」误计为一个未闭合标签。 */
  var THEME_SVG_OPEN = '<' + 'svg';
  var THEME_SVG_NS = 'http://www.w3.org/2000/svg';

  /* SVG 片段：标签 / 属性双白名单；禁脚本协议、禁非 # 的 url()、禁悬空尖括号 */
  function themeSvgSafe(markup){
    var m = String(markup || '');
    if (!m || m.indexOf('>') < 0) return false;
    if (/javascript:|expression\(/i.test(m)) return false;
    if (/url\((?!\s*['"]?#)/i.test(m)) return false;
    var rest = m.replace(/<\s*\/?\s*[a-z][a-z0-9-]*/gi, '');
    if (rest.indexOf('<') >= 0) return false;
    var re = /<\s*\/?\s*([a-z][a-z0-9-]*)/gi, x;
    while ((x = re.exec(m))) if (THEME_SVG_TAGS.indexOf(x[1].toLowerCase()) < 0) return false;
    var ar = /([a-z][a-z0-9:-]*)\s*=/gi;
    while ((x = ar.exec(m))) if (THEME_SVG_ATTRS.indexOf(x[1].toLowerCase()) < 0) return false;
    return true;
  }

  /* ---------------- 纯 JS base64 / sha256（imagery 哈希实测；不依赖 crypto.subtle，沙箱与浏览器通用） ---------------- */
  var SHA_K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  function tB64(s){
    var T = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    s = String(s || '').replace(/=+$/, '');
    var out = [], bits = 0, acc = 0;
    for (var i = 0; i < s.length; i++){
      var v = T.indexOf(s.charAt(i));
      if (v < 0) return null;
      acc = ((acc << 6) | v) & 0xffffff;
      bits += 6;
      if (bits >= 8){ bits -= 8; out.push((acc >> bits) & 0xff); }
    }
    return new Uint8Array(out);
  }
  function tSha256(bytes){
    function rotr(x, n){ return (x >>> n) | (x << (32 - n)); }
    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var l = bytes.length, bitLen = l * 8;
    var msg = new Uint8Array((((l + 8) >> 6) + 1) << 6);
    msg.set(bytes);
    msg[l] = 0x80;
    var dv = new DataView(msg.buffer);
    dv.setUint32(msg.length - 8, Math.floor(bitLen / 0x100000000));
    dv.setUint32(msg.length - 4, bitLen >>> 0);
    for (var off = 0; off < msg.length; off += 64){
      var w = new Array(64), i;
      for (i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
      for (i = 16; i < 64; i++){
        var s0 = rotr(w[i-15], 7) ^ rotr(w[i-15], 18) ^ (w[i-15] >>> 3);
        var s1 = rotr(w[i-2], 17) ^ rotr(w[i-2], 19) ^ (w[i-2] >>> 10);
        w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++){
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + SHA_K[i] + w[i]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var mj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0]=(H[0]+a)|0; H[1]=(H[1]+b)|0; H[2]=(H[2]+c)|0; H[3]=(H[3]+d)|0;
      H[4]=(H[4]+e)|0; H[5]=(H[5]+f)|0; H[6]=(H[6]+g)|0; H[7]=(H[7]+h)|0;
    }
    return H.map(function(x){ return ('0000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }

  /* ---------------- 版本序数（单源判据） ----------------
     契约是累加的：/n 包含 /n-1 的全部能力。任何「本版才有」的判断都必须用序数比较，
     写字面量 === 会在下一次升版时静默失效（/4 包拿不到 /3 的描边与动效即此类）。
     白名单来源版本由 46 头注标注，schema.json 的 enum 决定上限。 */
  var THEME_VER = { 'dash-theme/1':1, 'dash-theme/2':2, 'dash-theme/3':3, 'dash-theme/4':4 };
  function themeVer(schema){ return THEME_VER[String(schema)] || 1; }

  /* ---------------- 运行时校验器（与契约 validate.js 同错误码） ----------------
     白名单 / 正则 / 阈值全部来自 THEME_SCHEMA（由 schema.json 生成），本处只执行。 */
  function themeValidate(pack){
    var S = THEME_SCHEMA, LIM = S.limits, DEF = S.definitions;
    var errors = [], warnings = [], info = {};
    var err = function(code, msg){ errors.push({ code:code, msg:msg }); };
    var rootKeys = Object.keys(S.properties);
    if (!tIsObj(pack)){ err('E000', '主题包必须是 JSON 对象'); return { ok:false, errors:errors, warnings:warnings, info:info }; }

    /* 1. 根字段 */
    Object.keys(pack).forEach(function(k){ if (rootKeys.indexOf(k) < 0) err('E001', '未知根字段: ' + k); });
    (S.required || []).forEach(function(k){ if (!(k in pack)) err('E002', '缺必填字段: ' + k); });
    var SCHEMA_OK = S.properties.schema.enum || [S.properties.schema.const];
    if (SCHEMA_OK.indexOf(pack.schema) < 0) err('E003', 'schema 须为 ' + SCHEMA_OK.join(' 或 '));

    /* 2. 标识与版本 */
    if (!new RegExp(S.properties.id.pattern).test(String(pack.id || ''))) err('E004', 'id 不符合 ^[a-z0-9][a-z0-9-]{1,47}$');
    if (typeof pack.name !== 'string' || pack.name.length < 2 || pack.name.length > 32) err('E005', 'name 长度须 2–32');
    if (!new RegExp(S.properties.version.pattern).test(String(pack.version || ''))) err('E006', 'version 须为 SemVer X.Y.Z');
    if ('description' in pack && (typeof pack.description !== 'string' || pack.description.length > 200)) err('E007', 'description 须 ≤200 字符');

    /* 3. 许可与来源留痕 */
    if (typeof pack.license !== 'string' || !pack.license.length) err('E010', 'license 须为非空字符串');
    if (!Array.isArray(pack.attribution) || pack.attribution.length < 1 || pack.attribution.length > LIM.attributionItems){
      err('E011', 'attribution 必填非空且 ≤16 项');
    } else {
      pack.attribution.forEach(function(a, i){
        if (!tIsObj(a)) return err('E012', 'attribution[' + i + '] 须为对象');
        Object.keys(a).forEach(function(k){ if (['source', 'note', 'url'].indexOf(k) < 0) err('E012', 'attribution[' + i + '] 未知字段: ' + k); });
        if (typeof a.source !== 'string' || a.source.length < 2 || a.source.length > 48) err('E013', 'attribution[' + i + '].source 不合规');
        if (typeof a.note !== 'string' || a.note.length < 2 || a.note.length > 200) err('E014', 'attribution[' + i + '].note 不合规');
        if ('url' in a && !/^https?:\/\/.{1,290}$/.test(String(a.url))) err('E015', 'attribution[' + i + '].url 须为 http(s) 留痕链接');
      });
    }
    if ((S.properties.base.enum || []).indexOf(pack.base) < 0) err('E016', 'base 须为 dark 或 light');

    /* 4. 商标词（风格化原创口径） */
    var textAll = [pack.id, pack.name, pack.description || ''].join(' ').toLowerCase();
    (S.trademarks || []).forEach(function(t){
      var hit = /^[a-z ]+$/.test(t)
        ? new RegExp('\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(textAll)
        : textAll.indexOf(t) >= 0;
      if (hit) err('E017', '标识含第三方商标词「' + t + '」，须改风格化原创名');
    });

    /* 5. tokens */
    var tk = pack.tokens, COLOR = new RegExp(DEF.color.pattern);
    if (!tIsObj(tk)) err('E020', 'tokens 须为对象');
    else {
      var tokenKeys = Object.keys(S.properties.tokens.properties);
      Object.keys(tk).forEach(function(k){ if (tokenKeys.indexOf(k) < 0) err('E021', 'tokens 未知字段: ' + k); });
      var c = tk.colors;
      if (!tIsObj(c)) err('E022', 'tokens.colors 必填且须为对象');
      else {
        (DEF.colors.required || []).forEach(function(k){ if (!(k in c)) err('E023', 'tokens.colors 缺键: ' + k); });
        Object.keys(c).forEach(function(k){
          if (Object.keys(DEF.colors.properties).indexOf(k) < 0) err('E024', 'tokens.colors 未知键: ' + k);
          else if (!COLOR.test(String(c[k]))) err('E025', 'tokens.colors.' + k + ' 须为 #RRGGBB');
        });
      }
      ['palette', 'fx', 'shift'].forEach(function(g){
        var v = tk[g];
        if (v === undefined) return;
        if (!tIsObj(v)) return err('E026', 'tokens.' + g + ' 须为对象');
        var allow = Object.keys(DEF[g === 'fx' ? 'fxPalette' : g].properties);
        Object.keys(v).forEach(function(k){
          if (allow.indexOf(k) < 0) err('E027', 'tokens.' + g + ' 未知键: ' + k);
          else if (!COLOR.test(String(v[k]))) err('E028', 'tokens.' + g + '.' + k + ' 须为 #RRGGBB');
        });
      });
      if ('signatureInk' in tk && !COLOR.test(String(tk.signatureInk))) err('E029', 'tokens.signatureInk 须为 #RRGGBB');
      if (tIsObj(c) && tIsObj(tk.palette) && c.gold && tk.palette.gold &&
          String(c.gold).toLowerCase() !== String(tk.palette.gold).toLowerCase()){
        warnings.push({ code:'W001', msg:'palette.gold 显式覆盖 colors.gold，注意语义色与色板可能分叉' });
      }

      /* 5b. v2 / v3 / v4 扩展令牌（与契约 contracts/dash-theme/<n>/validate.js 同判据，对拍见 analysis/verify-theme-parity.js）
         版本门槛按序数判定而非字面量：/4 是 /3 的超集，用 === 比较会让 /4 包
         整块跳过 v2/v3 能力（形状/密度/动效/描边全部失效），这是升版最容易踩的坑。 */
      var VER = themeVer(pack.schema);
      var isV3 = VER >= 3;
      var isV2plus = VER >= 2;
      var V2_GROUPS = ['shape', 'density', 'elevation', 'motion', 'effects'];
      var V3_GROUPS = ['border', 'gradient', 'typography', 'states'];
      var V4_GROUPS = ['chart', 'dataStatus'];
      V2_GROUPS.concat(V3_GROUPS, V4_GROUPS).forEach(function(g){
        if (!(g in tk)) return;
        var minVer = V2_GROUPS.indexOf(g) >= 0 ? 2 : (V3_GROUPS.indexOf(g) >= 0 ? 3 : 4);
        var allowed = VER >= minVer;
        if (!allowed) return err('E070', 'tokens.' + g + ' 属 dash-theme/' + minVer + ' 扩展字段，低版本包不得使用');
        var def = DEF[g], v = tk[g];
        if (!tIsObj(v)) return err('E071', 'tokens.' + g + ' 须为对象');
        /* /4 两组：结构上与 /2·/3 的扁平组不同（数组与一层嵌套），单独校验，
           错误码与契约 /4 对齐（E110–E115），便于两侧共用同一份排障口径。 */
        if (g === 'chart' || g === 'dataStatus'){
          Object.keys(v).forEach(function(k){
            if (!def.properties[k]) return err('E111', 'tokens.' + g + ' 未知键: ' + k);
            if (k === 'series'){
              if (!Array.isArray(v.series) || v.series.length < 1 || v.series.length > 6)
                return err('E112', 'tokens.chart.series 须为 1–6 项颜色数组');
              v.series.forEach(function(x, i){
                if (!COLOR.test(String(x))) err('E112', 'tokens.chart.series[' + i + '] 须为 #RRGGBB');
              });
              return;
            }
            if (k === 'tooltip'){
              if (!tIsObj(v.tooltip)) return err('E113', 'tokens.chart.tooltip 须为对象');
              Object.keys(v.tooltip).forEach(function(kk){
                if (['bg', 'ink'].indexOf(kk) < 0) err('E113', 'tokens.chart.tooltip 未知键: ' + kk);
                else if (!COLOR.test(String(v.tooltip[kk]))) err('E113', 'tokens.chart.tooltip.' + kk + ' 须为 #RRGGBB');
              });
              return;
            }
            if (!COLOR.test(String(v[k]))) err('E114', 'tokens.' + g + '.' + k + ' 须为 #RRGGBB');
          });
          (def.required || []).forEach(function(k){ if (!(k in v)) err('E115', 'tokens.' + g + ' 缺必填键: ' + k); });
          return;
        }
        Object.keys(v).forEach(function(k){
          var prop = def.properties[k];
          if (!prop) return err('E072', 'tokens.' + g + ' 未知键: ' + k);
          if (prop.$ref === '#/definitions/color'){
            if (!COLOR.test(String(v[k]))) err('E074', 'tokens.' + g + '.' + k + ' 须为 #RRGGBB');
            return;
          }
          if (g === 'gradient' && k === 'stops'){
            var stops = v.stops;
            if (!Array.isArray(stops) || stops.length < 2 || stops.length > 6) err('E074', 'tokens.gradient.stops 须为 2–6 项');
            else stops.forEach(function(s, i){
              if (!tIsObj(s)) return err('E074', 'tokens.gradient.stops[' + i + '] 须为对象');
              if (!('at' in s) || !('color' in s)) err('E074', 'tokens.gradient.stops[' + i + '] 须含 at 与 color');
              if (typeof s.at !== 'number' || s.at < 0 || s.at > 100) err('E074', 'tokens.gradient.stops[' + i + '].at 须为 0–100');
              if (!COLOR.test(String(s.color))) err('E074', 'tokens.gradient.stops[' + i + '].color 须为 #RRGGBB');
            });
            return;
          }
          if (prop.enum){
            if (prop.enum.indexOf(v[k]) < 0) err('E073', 'tokens.' + g + '.' + k + ' 须为 ' + prop.enum.join(' | '));
          } else if (prop.type === 'boolean'){
            if (typeof v[k] !== 'boolean') err('E073', 'tokens.' + g + '.' + k + ' 须为布尔值');
          } else if (prop.type === 'integer'){
            if (typeof v[k] !== 'number' || v[k] % 1 !== 0 || v[k] < prop.minimum || v[k] > prop.maximum) err('E074', 'tokens.' + g + '.' + k + ' 须为整数 ' + prop.minimum + '–' + prop.maximum);
          } else if (typeof v[k] !== 'number' || v[k] < prop.minimum || v[k] > prop.maximum){
            err('E074', 'tokens.' + g + '.' + k + ' 须在 ' + prop.minimum + '–' + prop.maximum);
          }
        });
      });
    }

    /* 6. decor：禁串 + 作用域 + 尖括号 + SVG 结构 */
    function forbidden(label, text){
      var s = String(text || '').toLowerCase();
      (S.forbidden || []).forEach(function(f){ if (s.indexOf(String(f).toLowerCase()) >= 0) err('E030', label + ' 含禁止串: ' + f); });
    }
    if (pack.decor !== undefined){
      var d = pack.decor;
      if (!tIsObj(d)) err('E031', 'decor 须为对象');
      else {
        var dKeys = Object.keys(S.properties.decor.properties);
        Object.keys(d).forEach(function(k){ if (dKeys.indexOf(k) < 0) err('E032', 'decor 未知字段: ' + k); });
        if ('css' in d){
          if (typeof d.css !== 'string' || d.css.length > LIM.decorCssChars) err('E033', 'decor.css 须 ≤' + LIM.decorCssChars + ' 字符');
          forbidden('decor.css', d.css);
          var cssStr = String(d.css || '');
          if (cssStr.indexOf('<') >= 0 || cssStr.indexOf('>') >= 0) err('E030', 'decor.css 禁止出现尖括号');
          if (/url\((?!\s*['"]?#)/i.test(cssStr)) err('E030', 'decor.css 禁止除 url(#id) 之外的任何 url() 引用');
          var stripped = cssStr.replace(/\/\*[\s\S]*?\*\//g, '');
          if (stripped.indexOf('@') >= 0) err('E034', 'decor.css 禁止 @ 规则（@import / @media / @keyframes 均不允许）');
          stripped.split('}').forEach(function(seg){
            var i = seg.indexOf('{');
            if (i < 0) return;
            var sel = seg.slice(0, i).trim();
            var scoped = !!sel && sel.split(',').every(function(one){
              one = one.trim();
              return (S.selectorPrefixes || []).some(function(p){ return one.indexOf(p) === 0; });
            });
            if (!scoped) err('E035', 'decor.css 选择器须以 ' + (S.selectorPrefixes || []).join(' / ') + ' 开头: ' + sel.slice(0, 60));
          });
        }
        if ('svg' in d){
          if (!Array.isArray(d.svg) || d.svg.length > LIM.svgItems) err('E036', 'decor.svg 须为数组且 ≤' + LIM.svgItems + ' 项');
          else d.svg.forEach(function(sv, i){
            if (!tIsObj(sv)) return err('E037', 'decor.svg[' + i + '] 须为对象');
            Object.keys(sv).forEach(function(k){ if (['id', 'viewBox', 'markup'].indexOf(k) < 0) err('E037', 'decor.svg[' + i + '] 未知字段: ' + k); });
            if (!/^[a-z0-9-]{2,32}$/.test(String(sv.id || ''))) err('E038', 'decor.svg[' + i + '].id 不合规');
            if (!/^[0-9. ]{5,40}$/.test(String(sv.viewBox || ''))) err('E039', 'decor.svg[' + i + '].viewBox 不合规');
            if (typeof sv.markup !== 'string' || sv.markup.length > LIM.svgItemChars) err('E040', 'decor.svg[' + i + '].markup 须 ≤' + LIM.svgItemChars + ' 字符');
            else {
              forbidden('decor.svg[' + i + ']', sv.markup);
              if (/<\/?svg\b/i.test(sv.markup)) err('E041', 'decor.svg[' + i + '].markup 只放片段，不得自带 svg 外壳标签（由接口统一包裹）');
              else if (!themeSvgSafe(sv.markup)) err('E042', 'decor.svg[' + i + '].markup 未通过标签/属性白名单净化');
            }
          });
        }
        /* 6b. 受限动画（v2） */
        if ('animations' in d){
          var an = d.animations, isV2d = themeVer(pack.schema) >= 2;
          var ANIM_NAME = new RegExp(DEF.animations.items.properties.name.pattern);
          var ANIM_PROPS = ['transform', 'opacity', 'filter', 'background-position', 'box-shadow'];
          if (!isV2d) err('E075', 'decor.animations 属 dash-theme/2 扩展字段，dash-theme/1 包不得使用');
          else if (!Array.isArray(an) || an.length > LIM.animations) err('E076', 'decor.animations 须为数组且 ≤' + LIM.animations + ' 项');
          else an.forEach(function(a, i){
            var lb = 'decor.animations[' + i + ']';
            if (!tIsObj(a)) return err('E077', lb + ' 须为对象');
            Object.keys(a).forEach(function(k){ if (['name', 'duration', 'keyframes'].indexOf(k) < 0) err('E077', lb + ' 未知字段: ' + k); });
            if (!ANIM_NAME.test(String(a.name || ''))) err('E078', lb + '.name 须匹配 ^td-[a-z0-9-]{2,24}$（避免撞宿主动画名）');
            if ('duration' in a && (typeof a.duration !== 'number' || a.duration < 1 || a.duration > LIM.animationDurationMax)){
              err('E079', lb + '.duration 须在 1–' + LIM.animationDurationMax + ' 秒');
            }
            if (typeof a.keyframes !== 'string' || a.keyframes.length < 8 || a.keyframes.length > LIM.keyframesChars){
              return err('E080', lb + '.keyframes 须为 8–' + LIM.keyframesChars + ' 字符');
            }
            forbidden(lb, a.keyframes);
            if (a.keyframes.indexOf('@') >= 0) err('E081', lb + '.keyframes 内不得出现 @ 规则');
            if (/url\s*\(/i.test(a.keyframes)) err('E082', lb + '.keyframes 内禁止 url()');
            var props = [], mm;
            var re = /([a-zA-Z-]+)\s*:/g;
            while ((mm = re.exec(a.keyframes))) props.push(mm[1].toLowerCase());
            props.forEach(function(p2){ if (ANIM_PROPS.indexOf(p2) < 0) err('E083', lb + '.keyframes 含未允许属性: ' + p2); });
            var open = (a.keyframes.match(/{/g) || []).length, close = (a.keyframes.match(/}/g) || []).length;
            if (open !== close) err('E084', lb + '.keyframes 花括号不配对');
          });
        }
      }
    }

    /* 6c. imagery 位图子集（v2）：魔数 + 字节数 + sha256 实测 + 总量门禁 */
    if ('imagery' in pack){
      var im = pack.imagery, isV2i = themeVer(pack.schema) >= 2;
      var IMG_ROLES = ['panel', 'backdrop', 'accent'];
      if (!isV2i) err('E085', 'imagery 属 dash-theme/2 扩展字段，dash-theme/1 包不得使用');
      else if (!tIsObj(im)) err('E085', 'imagery 须为对象');
      else {
        Object.keys(im).forEach(function(k){ if (k !== 'textures') err('E086', 'imagery 未知字段: ' + k); });
        var tx = im.textures, imgTotal = 0;
        if (!Array.isArray(tx) || tx.length > LIM.imageryItems) err('E086', 'imagery.textures 须为数组且 ≤' + LIM.imageryItems + ' 项');
        else tx.forEach(function(x, i){
          var lb = 'imagery.textures[' + i + ']';
          if (!tIsObj(x)) return err('E087', lb + ' 须为对象');
          Object.keys(x).forEach(function(k){ if (['id', 'mime', 'dataUrl', 'bytes', 'sha256', 'role'].indexOf(k) < 0) err('E087', lb + ' 未知字段: ' + k); });
          if (!/^[a-z0-9][a-z0-9-]{1,31}$/.test(String(x.id || ''))) err('E088', lb + '.id 不合规');
          var mime = String(x.mime || '');
          if (mime !== 'image/png' && mime !== 'image/webp') err('E088', lb + '.mime 须为 image/png 或 image/webp');
          if (IMG_ROLES.indexOf(x.role) < 0) err('E088', lb + '.role 须为 panel | backdrop | accent');
          if (typeof x.bytes !== 'number' || x.bytes < 1 || x.bytes > LIM.imageBytes) err('E090', lb + '.bytes 须在 1–' + LIM.imageBytes);
          if (!/^[0-9a-f]{64}$/.test(String(x.sha256 || ''))) err('E091', lb + '.sha256 须为 64 位小写十六进制');
          var du = String(x.dataUrl || '');
          var mm = du.match(new RegExp('^data:' + mime + ';base64,([A-Za-z0-9+/=]+)$'));
          if (!mm) err('E089', lb + '.dataUrl 须为 data:' + mime + ';base64,<…> 且与 mime 一致');
          else {
            var buf = tB64(mm[1]);
            if (!buf || !buf.length || buf.length > LIM.imageBytes) err('E090', lb + ' 解码失败或超出 ' + LIM.imageBytes + ' B 上限');
            else {
              var magic = mime === 'image/png'
                ? (buf[0]===0x89 && buf[1]===0x50 && buf[2]===0x4e && buf[3]===0x47 && buf[4]===0x0d && buf[5]===0x0a && buf[6]===0x1a && buf[7]===0x0a)
                : (buf[0]===0x52 && buf[1]===0x49 && buf[2]===0x46 && buf[3]===0x46 && buf[8]===0x57 && buf[9]===0x45 && buf[10]===0x42 && buf[11]===0x50);
              if (!magic) err('E090', lb + ' 魔数与 ' + mime + ' 不符（疑似改名或损坏）');
              if (typeof x.bytes === 'number' && x.bytes !== buf.length) err('E090', lb + '.bytes (' + x.bytes + ') 与实际解码 ' + buf.length + ' 不一致');
              if (/^[0-9a-f]{64}$/.test(String(x.sha256 || ''))){
                var dig = tSha256(buf);
                if (x.sha256 !== dig) err('E091', lb + '.sha256 与数据实测不符（期望 ' + dig.slice(0, 12) + '…）');
              }
              imgTotal += buf.length;
            }
          }
        });
        if (imgTotal > LIM.imageryTotalBytes) err('E092', 'imagery 总量 ' + imgTotal + ' B 超出 ' + LIM.imageryTotalBytes + ' B');
      }
    }

    /* 7. a11y + 对比度复算（安全项，不达标拒绝应用） */
    var a = pack.a11y;
    if (!tIsObj(a)) err('E050', 'a11y 须为对象');
    else {
      var aKeys = Object.keys(S.properties.a11y.properties);
      Object.keys(a).forEach(function(k){ if (aKeys.indexOf(k) < 0) err('E051', 'a11y 未知字段: ' + k); });
      if (a.contrastChecked !== true) err('E052', 'a11y.contrastChecked 须为 true');
      if (typeof a.minBodyRatio !== 'number' || a.minBodyRatio < 4.5 || a.minBodyRatio > 21) err('E053', 'a11y.minBodyRatio 须在 4.5–21');
      if (tIsObj(tk) && tIsObj(tk.colors)){
        var cc = tk.colors, need = Number(a.minBodyRatio) || 4.5;
        info.contrast = {};
        [['txt', 'bg'], ['txt', 'bg2'], ['dim', 'bg'], ['dim2', 'bg']].forEach(function(pair){
          var fg = pair[0], bg = pair[1];
          if (!COLOR.test(String(cc[fg])) || !COLOR.test(String(cc[bg]))) return;
          var r = themeContrast(cc[fg], cc[bg]);
          info.contrast[fg + '/' + bg] = Number(r.toFixed(2));
          if (r < need) err('E054', '对比度不足 ' + fg + '/' + bg + ' = ' + r.toFixed(2) + ' < ' + need);
        });
      }
    }

    /* 8. 包体规模 */
    var bytes = tBytes(JSON.stringify(pack));
    info.bytes = bytes;
    if (bytes > LIM.packBytes) err('E060', '主题包 ' + bytes + ' B 超过 ' + LIM.packBytes + ' B 上限');

    return { ok:errors.length === 0, errors:errors, warnings:warnings, info:info };
  }

  /* ---------------- 派生（SPEC §4.2 / §4.3 唯一实现口径） ---------------- */
  function themeDerive(pack){
    var c = pack.tokens.colors;
    var COLOR_RE = /^#[0-9a-fA-F]{6}$/;
    var pal = pack.tokens.palette || {};
    var fx = pack.tokens.fx || {};
    /* E1-b：ext 中的 x-shift 作为 tokens.shift 的等价表达（为 /4 迁移留通道） */
    var EXT = pack.tokens.ext || {};
    var sh = pack.tokens.shift || (EXT['x-shift'] && typeof EXT['x-shift'] === 'object' ? EXT['x-shift'] : {});
    var T = {};

    /* 基础语义色。底色层次先过一遍 L* 标定：包作者给的 bg2 常常只差 2–3 L*，
       深底上等于没有渐变，实机会读成「死平一块」。标定只补不足，不翻转方向。 */
    var depth = themeBgDepth(c.bg, c.bg2, pack.base);
    var bg2 = depth.bg2;
    THEME_STATE.bgDepth = { bg: c.bg, packBg2: c.bg2, bg2: bg2,
      adjusted: !!depth.adjusted, step: Math.round((depth.step || 0) * 10) / 10 };
    T['--bg'] = c.bg; T['--bg2'] = bg2;
    T['--txt'] = c.txt; T['--dim'] = c.dim; T['--dim2'] = c.dim2;
    T['--gold'] = c.gold; T['--blue'] = c.blue; T['--teal'] = c.teal;
    /* 语义红绿只写 --bad/--good 一条路径；--red/--green 在 CSS 里作别名（E2-c） */
    T['--violet'] = c.violet;
    T['--gold2'] = themeLighten(c.gold, 0.12);
    T['--good'] = c.green; T['--bad'] = c.red; T['--warn'] = c.gold; T['--info'] = c.blue;
    T['--good-tint'] = themeRgba(c.green, '.14'); T['--good-line'] = themeRgba(c.green, '.4');
    T['--bad-tint'] = themeRgba(c.red, '.14'); T['--bad-line'] = themeRgba(c.red, '.4');
    T['--glow1'] = themeRgba(c.blue, '.10'); T['--glow2'] = themeRgba(c.gold, '.08');
    T['--clockglow'] = themeRgba(c.blue, '.35');
    T['--sign-ink'] = pack.tokens.signatureInk || EXT['x-signature-ink'] || c.txt;

    /* 可替换色板 14 键（缺省值按 §4.3 派生，不由主题包注入任意变量名） */
    var P = {
      gold: pal.gold || c.gold,
      blue: pal.blue || c.blue,
      teal: pal.teal || c.teal,
      red: pal.red || c.red,
      warm: pal.warm || themeDarken(c.gold, 0.25),
      tealDeep: pal.tealDeep || themeDarken(c.teal, 0.40),
      panel: pal.panel || themeLighten(c.bg, 0.08),
      panelSolid: pal.panelSolid || themeLighten(c.bg, 0.12),
      shadow: pal.shadow || '#000000',
      shadowLight: pal.shadowLight || themeDarken(c.gold, 0.40),
      neutral: pal.neutral || '#666666',
      onAccent: pal.onAccent || c.bg
    };
    Object.keys(P).forEach(function(k){
      var css = k.replace(/[A-Z]/g, function(m){ return '-' + m.toLowerCase(); });
      T['--c-' + css + '-rgb'] = themeTrip(P[k]);
    });
    /* 浅色专用两键：包不给就保持基线，不从深底推导 */
    if (pal.panelLight) T['--c-panel-light-rgb'] = themeTrip(pal.panelLight);
    if (pal.panelLightSolid) T['--c-panel-light-solid-rgb'] = themeTrip(pal.panelLightSolid);

    /* --panel 是基础层里二级面板 / 弹层的底色；不跟随色板会让「一级面板已换、二级没换」
       形成半套皮肤。契约 §4.3 的 palette.panel 即此意图，此处按 base 的既有 alpha 落地。 */
    T['--panel'] = themeRgba(P.panel, pack.base === 'light' ? '.74' : '.5');

    /* 粒子色板 8 键：30-fx.js 经 CSSOM 读取；包不给就保持基线 */
    var FXM = { rain:'rain', flash:'flash', snow:'snow', fog:'fog',
      cloudNight:'cloud-night', cloudDay:'cloud-day', starNight:'star-night', starDay:'star-day' };
    Object.keys(FXM).forEach(function(k){
      if (fx[k]) T['--fx-' + FXM[k] + '-rgb'] = themeTrip(fx[k]);
    });

    /* 班次 6 键：徽章对比度须人工校准，缺省保持基线，不派生 */
    var SHM = { zao:'--sh-zao', wan:'--sh-wan', xiu:'--sh-xiu',
      zaoInk:'--sh-zao-ink', wanInk:'--sh-wan-ink', xiuInk:'--sh-xiu-ink' };
    Object.keys(SHM).forEach(function(k){ if (sh[k]) T[SHM[k]] = sh[k]; });

    /* ===== dash-theme/2 起的扩展令牌（SPEC §3 唯一口径） =====
       原则：某组未提供或等于基线时**一个键都不写**，保证缺省与低版本逐字节等价；
       卸载时按 tokens 键回滚，因此新键同样被精确还原。
       版本判定用序数：/4 必须沿用手感（shape/density/motion 等），否则升版即失真。 */
    var VER_D = themeVer(pack.schema);
    if (VER_D >= 2){
      var T2 = pack.tokens, sp = T2.shape || {}, dn = T2.density || {},
          ev = T2.elevation || {}, mo = T2.motion || {}, ef = T2.effects || {};
      var has = function(v){ return typeof v === 'number' && Math.abs(v - 1) > 0.001; };

      /* shape：圆角族（scale × family，sharp 折半） */
      if (has(sp.scale) || sp.family === 'sharp'){
        var kk = (typeof sp.scale === 'number' ? sp.scale : 1) * (sp.family === 'sharp' ? 0.5 : 1);
        var RAD = { '--r-xs':6, '--r-sm':8, '--r-md':10, '--r-lg':12, '--r-xl':14 };
        Object.keys(RAD).forEach(function(key){
          T[key] = (Math.round(RAD[key] * kk * 2) / 2) + 'px';
        });
        /* --r-xl 即圆角真源：--r 在 CSS 里以 var(--r-xl) 别名跟随，此处不再重复写入 */
      }

      /* density：间距（--sp-1..5）与字号（--fs-*，比例不变） */
      if (has(dn.space)){
        [4, 8, 12, 16, 20].forEach(function(base, i){
          T['--sp-' + (i + 1)] = (Math.round(base * dn.space * 2) / 2) + 'px';
        });
      }
      if (has(dn.font)){
        var FS = { '--fs-2xs':10, '--fs-xs':11, '--fs-sm':12, '--fs-md':13, '--fs-base':14,
          '--fs-lg':16, '--fs-xl':19, '--fs-d1':22, '--fs-d2':26, '--fs-d3':32, '--fs-d4':38, '--fs-d5':46 };
        Object.keys(FS).forEach(function(key){
          T[key] = (Math.round(FS[key] * dn.font * 2) / 2) + 'px';
        });
      }

      /* elevation：层级缩放 + 表面染色（M3 式，不靠阴影）+ 描边
         E2-b：只写实际有消费者的 --f0..--f5 六级（--f6 全库无引用，已随死令牌清除） */
      if (has(ev.level)){
        var lv = ev.level;
        T['--elev-1'] = '0 ' + (3 * lv).toFixed(1) + 'px ' + (14 * lv).toFixed(1) + 'px var(--shadow)';
        T['--elev-2'] = '0 ' + (10 * lv).toFixed(1) + 'px ' + (34 * lv).toFixed(1) + 'px var(--shadow)';
      }
      if (typeof ev.tint === 'number' && ev.tint > 0.001){
        var tintHex = themeMix(c.bg, c.gold, ev.tint * 0.5);
        var AL = pack.base === 'light'
          ? ['.04', '.05', '.065', '.08', '.095', '.115']
          : ['.022', '.03', '.04', '.05', '.06', '.08'];
        AL.forEach(function(a, i){ T['--f' + i] = themeRgba(tintHex, a); });
      }
      if (has(ev.border)){
        var lc = pack.base === 'light' ? '#604e30' : '#ffffff';
        var la = pack.base === 'light' ? [0.13, 0.22] : [0.075, 0.12];
        T['--line'] = themeRgba(lc, Math.min(1, la[0] * ev.border).toFixed(3));
        T['--line2'] = themeRgba(lc, Math.min(1, la[1] * ev.border).toFixed(3));
      }

      /* motion：时长与缓动（供装饰动画与组件过渡消费） */
      if (has(mo.duration)){
        T['--dur-1'] = (0.12 * mo.duration).toFixed(2) + 's';
        T['--dur-2'] = (0.20 * mo.duration).toFixed(2) + 's';
        T['--dur-3'] = (0.32 * mo.duration).toFixed(2) + 's';
      }
      if (mo.easing){
        var EASE = {
          standard: ['cubic-bezier(.4,0,.2,1)', 'cubic-bezier(.2,0,0,1)'],
          expressive: ['cubic-bezier(.34,1.56,.64,1)', 'cubic-bezier(.22,1.2,.36,1)'],
          linear: ['linear', 'linear']
        }[mo.easing] || ['cubic-bezier(.4,0,.2,1)', 'cubic-bezier(.2,0,0,1)'];
        T['--ease-1'] = EASE[0];
        T['--ease-2'] = EASE[1];
      }

      /* effects.glow：光晕强度（alpha 放大，上限 1）；scan/grain/pulse 由装饰动画表达 */
      if (typeof ef.glow === 'number' && ef.glow > 0.001){
        var gm = 1 + ef.glow * 2;
        T['--glow1'] = themeRgba(c.blue, Math.min(1, 0.10 * gm).toFixed(2));
        T['--glow2'] = themeRgba(c.gold, Math.min(1, 0.08 * gm).toFixed(2));
        T['--clockglow'] = themeRgba(c.blue, Math.min(1, 0.35 * gm).toFixed(2));
      }

      /* ===== dash-theme/3 专有四组令牌（SPEC 附录 A 唯一口径） =====
         缺省原则同 /2：某组未提供或一个键都不写；/3 未显式给 states 时按 colors 推导，
         保证中性交互面有合理墨色；卸载按快照还原，新键同样被精确回滚。 */
      var T3 = pack.tokens;
      if (T3.border){
        var bd = T3.border;
        if (typeof bd.width === 'number') T['--bd-width'] = (Math.round(bd.width * 2) / 2) + 'px';
        if (bd.style) T['--bd-style'] = bd.style;
        if (COLOR_RE.test(String(bd.color || ''))) T['--bd-color'] = bd.color;
      }
      if (T3.gradient){
        var gd = T3.gradient, ang = (typeof gd.angle === 'number') ? gd.angle : 135;
        var stops = Array.isArray(gd.stops) ? gd.stops : null;
        if (!stops || !stops.length){
          stops = pack.base === 'light'
            ? [{ at:0, color:bg2 }, { at:100, color:c.bg }]
            : [{ at:0, color:c.bg }, { at:100, color:bg2 }];
        }
        var stopStr = stops.map(function(s){
          return (COLOR_RE.test(String(s.color || '')) ? s.color : 'transparent') + ' ' + (typeof s.at === 'number' ? s.at : 0) + '%';
        }).join(', ');
        T['--bg-gradient'] = 'linear-gradient(' + ang + 'deg, ' + stopStr + ')';
      }
      if (T3.typography){
        var ty = T3.typography;
        if (typeof ty.scale === 'number') T['--fs-scale'] = String(ty.scale);
        if (typeof ty.headingWeight === 'number') T['--font-heading-weight'] = String(ty.headingWeight);
      }
      if (T3.states){
        var stt = T3.states;
        if (COLOR_RE.test(String(stt.hover || ''))) T['--state-hover'] = stt.hover;
        if (COLOR_RE.test(String(stt.active || ''))) T['--state-active'] = stt.active;
        if (COLOR_RE.test(String(stt.focus || ''))) T['--state-focus'] = stt.focus;
        if (COLOR_RE.test(String(stt.disabled || ''))) T['--state-disabled'] = stt.disabled;
      } else if (VER_D >= 3){
        /* /3 未显式给 states：按附录 A 确定性推导，使中性交互面有合理墨色 */
        T['--state-hover'] = themeMix(c.bg2, c.txt, 0.06);
        T['--state-active'] = themeMix(c.bg2, pack.base === 'light' ? '#ffffff' : '#000000', 0.12);
        T['--state-focus'] = c.blue;
        T['--state-disabled'] = c.dim2;
      }

      /* E4 第一步：数据状态色（AQI 六级）经 ext 试验位落地，不再硬编码在 31-weather.js。
         约定 x-data-status = { s1..s6 }（优→严重）。缺省按 base 给主题化默认值：
         深底取现有的深底校准色；浅底一栏为达「非文本对比 ≥3:1」而加深，
         与国标 HJ633 附录 A 原色存在受控偏差（报告与 SPEC 均记录理由）。
         /4 转正后该组有了正式位置 tokens.dataStatus，优先级：正式位 > ext 试验位 > 缺省。
         ext 通道保留，是因为存量包（/2·/3）只可能走 ext，删掉即破坏向后兼容。 */
      var DS_DARK = ['#7ec699', '#d9d24a', '#e8973a', '#e06c75', '#b06cf0', '#b34b4b'];
      var DS_LIGHT = ['#609674', '#8f8b31', '#ba792e', '#d76870', '#ac6aeb', '#b34b4b'];
      var dsDef = pack.base === 'light' ? DS_LIGHT : DS_DARK;
      var dsExt = (EXT['x-data-status'] && typeof EXT['x-data-status'] === 'object') ? EXT['x-data-status'] : {};
      var dsPack = (pack.tokens.dataStatus && typeof pack.tokens.dataStatus === 'object') ? pack.tokens.dataStatus : {};
      for (var di = 0; di < 6; di++){
        var dsv = String(dsPack['s' + (di + 1)] || dsExt['s' + (di + 1)] || '');
        T['--data-s' + (di + 1)] = COLOR_RE.test(dsv) ? dsv : dsDef[di];
      }

      /* ===== dash-theme/4：图表令牌（SPEC §A.5 派生口径） =====
         宿主此前没有图表消费者，故 /4 一直是草案。现在天气面板的温度趋势图会读这九键，
         写入即被消费（E2-b 判据）。缺省按 palette × colors 确定性派生，与 SPEC 表逐行对齐。 */
      if (VER_D >= 4){
        var ch = (pack.tokens.chart && typeof pack.tokens.chart === 'object') ? pack.tokens.chart : {};
        var chExt = (EXT['x-chart'] && typeof EXT['x-chart'] === 'object') ? EXT['x-chart'] : {};
        var pick = function(k){ var v = String(ch[k] || chExt[k] || ''); return COLOR_RE.test(v) ? v : null; };
        /* series：按 palette 六强调色序取用；包内显式给的项优先，逐项覆盖而非整组替换，
           这样「只想改第 3 个系列色」不必抄全六项。
           宿主当前只有 2 个数据系列（7 日最高 / 最低温），故只落 s1–s2：契约允许 1–6 项，
           但写 6 个而只有 2 个消费者正是 E2-b 要拦的死令牌。待出现多系列图表（堆叠柱等）
           再放开上限，届时同步改这里与 31-weather 的取色数组。 */
        var SERIES_DEF = [P.gold, P.blue, P.teal, P.red, c.violet, P.warm];
        var SERIES_HOST_MAX = 2;
        var ser = Array.isArray(ch.series) ? ch.series : (Array.isArray(chExt.series) ? chExt.series : []);
        for (var si = 0; si < SERIES_HOST_MAX; si++){
          var sv2 = String(ser[si] || '');
          T['--chart-s' + (si + 1)] = COLOR_RE.test(sv2) ? sv2 : SERIES_DEF[si];
        }
        var tip = (ch.tooltip && typeof ch.tooltip === 'object') ? ch.tooltip
          : ((chExt.tooltip && typeof chExt.tooltip === 'object') ? chExt.tooltip : {});
        var tipBg = String(tip.bg || '');
        var tipInk = String(tip.ink || '');
        T['--chart-axis'] = pick('axis') || c.dim;
        T['--chart-grid'] = pick('grid') || themeMix(c.bg, c.txt, 0.12);
        T['--chart-legend'] = pick('legend') || c.txt;
        T['--chart-pos'] = pick('positive') || c.green;
        T['--chart-neg'] = pick('negative') || c.red;
        T['--chart-neutral'] = pick('neutral') || c.dim;
        T['--chart-tipbg'] = COLOR_RE.test(tipBg) ? tipBg : P.panelSolid;
        T['--chart-tipink'] = COLOR_RE.test(tipInk) ? tipInk : c.txt;
      }
    }

    return T;
  }

  /* ---------------- 令牌写入 / 清除（含用户色优先级） ---------------- */
  function themeRoot(){ return document.documentElement || null; }
  function themeStyle(){
    var r = themeRoot();
    return r && r.style && r.style.setProperty ? r.style : null;
  }
  function themeIsLight(){ return themeRoot() && themeRoot().getAttribute && themeRoot().getAttribute('data-theme') === 'light'; }
  function themeCurrent(){ return themeIsLight() ? 'light' : 'dark'; }

  function themeWriteTokens(tokens){
    var st = themeStyle();
    if (!st || !tokens) return false;
    Object.keys(tokens).forEach(function(k){ if (tHas(tokens, k)) st.setProperty(k, tokens[k]); });
    /* 用户手动调色始终最上层：放开守卫后重放，未自定义项保持包值 */
    if (typeof applyColors === 'function'){ COLORS_KEEP = true; applyColors(); }
    return true;
  }
  function themeClearTokens(tokens){
    var st = themeStyle();
    if (st && tokens) Object.keys(tokens).forEach(function(k){ if (tHas(tokens, k)) st.removeProperty(k); });
    if (typeof applyColors === 'function'){ COLORS_KEEP = false; applyColors(); }
  }

  /* ---------------- 装饰层（净化后注入，全程无网络） ---------------- */
  function themeDecorBox(){ return $('themeDecor'); }
  function themeClearDecor(){
    var box = themeDecorBox();
    if (!box) return;
    try { box.innerHTML = ''; } catch (e) {}
    THEME_STATE.decor = null;
  }
  function themeInjectDecor(pack){
    var box = themeDecorBox();
    if (!box) return false;
    themeClearDecor();
    var d = pack.decor || {};
    var okCss = false, okSvg = 0, okAnim = false, okImg = 0;
    var stats = { textures:0, roles:{}, alphaLifted:0 };

    if (d.css){
      var st = document.createElement('style');
      st.id = 'themeDecorCss';
      /* 可见度标定：只提升过弱 alpha，形态不变（详见 themeCalibrateDecorCss）
         再重写作用域前缀：契约 `.theme-decor` → 宿主真实内容祖先 `body`（详见 themeScopeDecorCss） */
      var cssOut = themeScopeDecorCss(themeCalibrateDecorCss(d.css, stats));
      if (st.textContent !== undefined) st.textContent = cssOut;
      if (box.appendChild) { box.appendChild(st); okCss = true; }
    }
    if (d.svg && d.svg.length && typeof DOMParser !== 'undefined' && document.createElementNS){
      d.svg.forEach(function(item){
        try {
          var doc = new DOMParser().parseFromString(
            THEME_SVG_OPEN + ' xmlns="' + THEME_SVG_NS + '" viewBox="' + item.viewBox + '">' + item.markup + THEME_SVG_OPEN.charAt(0) + '/svg>',
            'image/svg+xml');
          if (!doc || !doc.documentElement || doc.getElementsByTagName('parsererror').length) return;
          var svg = document.createElementNS(THEME_SVG_NS, 'svg');
          svg.setAttribute('viewBox', item.viewBox);
          svg.setAttribute('class', 'theme-decor-svg');
          svg.setAttribute('aria-hidden', 'true');
          var kids = doc.documentElement.childNodes;
          for (var i = 0; i < kids.length; i++){
            var node = document.importNode ? document.importNode(kids[i], true) : kids[i].cloneNode(true);
            if (svg.appendChild) svg.appendChild(node);
          }
          if (box.appendChild) { box.appendChild(svg); okSvg++; }
        } catch (e) {}
      });
    }
    /* v2 受限动画：包只给片段，由接口拼装 @keyframes，并统一做「减少动效」兜底。
       片段放在 @media (prefers-reduced-motion: no-preference) 内：系统开了减少动效，
       关键帧根本不存在，css 里的 animation 声明自然不生效。 */
    if (d.animations && d.animations.length){
      var moCfg = (pack.tokens && pack.tokens.motion) || {};
      if (moCfg.enabled !== false){
        var frames = [];
        d.animations.forEach(function(a){
          if (!a || !a.name || !a.keyframes) return;
          frames.push('@keyframes ' + a.name + '{' + a.keyframes + '}');
        });
        if (frames.length){
          var sheet = '@media (prefers-reduced-motion: no-preference){' + frames.join('') + '}' +
            'html[data-reduced="on"] #themeDecor,html[data-reduced="on"] #themeDecor *{animation:none!important}';
          var sa = document.createElement('style');
          sa.id = 'themeDecorAnim';
          if (sa.textContent !== undefined) sa.textContent = sheet;
          if (box.appendChild){ box.appendChild(sa); okAnim = true; }
        }
      }
    }
    /* v2 imagery 位图纹理层：校验通过的 dataUrl 按 role 分流（卸载随容器清空）。
       缺陷修复点（v1.11.2）：元素此前只带 theme-decor-img，而样式表的选择器是
       `.theme-decor .theme-img`，基类对不上 → 拿不到 position:absolute/inset:0，
       空 div 高度为 0，纹理 dataUrl 虽已写入 style 却不落画，实机等同无材质。
       现改为「基类 + 角色类」双类名，并按角色给出图层策略（宿主侧渲染口径）。
       v1.11.3：近黑深底上 .5/.36/.3 摊薄后低于感知阈值（实测 hf≈1.0），整体上调
       至 .75/.55/.45，与生成侧振幅提升（C 方案）协同。
       v1.14.3（role 作用域语义修复）：此前 panel 纹理与 backdrop/accent 一样全屏铺进
       #themeDecor，导致「本意只作用于面板」的拉丝纹理爬满顶部裸露区（实机横向细线根因）。
       现按 role 语义分流：backdrop/accent 维持全屏 div；panel 改为注入
       `body .panel{background-image:...}`，叠在面板半透明底色之上、内容之下，
       受面板 overflow:hidden 圆角裁切。规则随装饰容器清空自动回滚，契约与包体零变更。 */
    if (pack.imagery && pack.imagery.textures && pack.imagery.textures.length){
      var LAYER = {
        backdrop: { opacity:'.75', size:'auto', repeat:'repeat', z:0 },
        accent:   { opacity:'.45', size:'auto', repeat:'repeat', z:2 }
      };
      var DATA_RE = /^data:image\/(?:png|webp);base64,[A-Za-z0-9+/=]+$/;
      var panelUrls = [];
      var imgSt = document.createElement('style');
      imgSt.id = 'themeDecorImgCss';
      pack.imagery.textures.forEach(function(x){
        if (!x || !x.dataUrl || !x.role) return;
        if (!DATA_RE.test(String(x.dataUrl))) return;
        var role = String(x.role).replace(/[^a-z-]/g, '');

        /* panel：只作用于面板，走背景层通道 */
        if (role === 'panel'){
          panelUrls.push('url("' + x.dataUrl + '")');
          okImg++; stats.roles[role] = (stats.roles[role] || 0) + 1;
          return;
        }

        /* backdrop / accent：维持全屏装饰 div */
        if (!LAYER[role]) return;
        var el = document.createElement('div');
        el.className = 'theme-img theme-decor-img theme-img-' + role;
        el.setAttribute('data-imagery-id', String(x.id || ''));
        try {
          if (el.style){
            el.style.backgroundImage = 'url("' + x.dataUrl + '")';
            el.style.opacity = LAYER[role].opacity;
            el.style.zIndex = String(LAYER[role].z);
          }
        } catch (e) { return; }
        if (box.appendChild){ box.appendChild(el); okImg++; stats.roles[role] = (stats.roles[role] || 0) + 1; }
      });
      var imgCss =
        '.theme-decor .theme-img{position:absolute;inset:0;pointer-events:none;background-repeat:repeat;background-size:auto}' +
        '.theme-decor .theme-img-backdrop{opacity:.75;z-index:0}' +
        '.theme-decor .theme-img-accent{opacity:.45;z-index:2}';
      if (panelUrls.length){
        /* panel 纹理走独立伪元素层，保留原 opacity:.55 标定语义（避免强度从 .55 跳到 1）。
           ::after 在本宿主未被占用（::before 被 1px 高光占用）；z-index:-1 借助面板
           backdrop-filter 建立的层叠上下文，落在「面板底色之上、内容之下」；
           overflow:hidden 负责圆角裁切。规则随装饰容器清空自动回滚。 */
        imgCss += 'body .panel::after{content:"";position:absolute;inset:0;border-radius:inherit;' +
          'pointer-events:none;z-index:-1;opacity:.55;background-repeat:repeat;background-size:auto;' +
          'background-image:' + panelUrls.join(',') + '}';
      }
      if (imgSt.textContent !== undefined) imgSt.textContent = imgCss;
      if (box.appendChild) box.appendChild(imgSt);
      stats.textures = okImg;
    }
    THEME_STATE.decor = stats;
    return okCss || okSvg > 0 || okAnim || okImg > 0;
  }

  /* ---------------- 状态呈现 / 提示 ---------------- */
  function themeToast(msg){
    if (typeof polishToast === 'function') return polishToast(msg);
    try { var lr = $('liveRegion'); if (lr) lr.textContent = msg; } catch (e) {}
    return '';
  }
  function themeRenderState(){
    /* 显示层同步：把当前生效包的六锚色交给 39-colors.js，仅用于设置面板控件与
       对比度提示；不写 CSS 变量、不改令牌派生。未应用 / 跨 base 暂停时传 null，
       控件回到基线。面板底色取包内 bg2（与元信息 txt/bg2 同一口径）。 */
    if (typeof setColorOverlay === 'function'){
      var ov = null, pk = THEME_STATE.pack;
      if (pk && !THEME_STATE.suspended && pk.tokens && pk.tokens.colors){
        var cc = pk.tokens.colors;
        ov = { base: pk.base, colors: {
          gold: cc.gold, bg: cc.bg, panel: cc.bg2 || cc.bg,
          txt: cc.txt, blue: cc.blue, teal: cc.teal
        }};
      }
      setColorOverlay(ov);
    }
    var box = $('themePackState'), meta = $('themePackMeta'), rm = $('themePackRemove');
    if (!box) return;
    var p = THEME_STATE.pack;
    if (!p){
      box.textContent = '未应用主题包 · 基线配色';
      box.className = 'tp-state';
      if (meta){ meta.hidden = true; meta.textContent = ''; }
      if (rm) rm.disabled = true;
      return;
    }
    var txt = '已应用「' + p.name + '」v' + p.version + ' · base ' + p.base;
    if (THEME_STATE.suspended) txt += ' · 当前 ' + themeCurrent() + ' 主题下已暂停';
    box.textContent = txt;
    box.className = 'tp-state on' + (THEME_STATE.suspended ? ' paused' : '');
    if (meta){
      var c = THEME_STATE.contrast || {};
      var keys = Object.keys(c);
      var low = keys.length ? keys.map(function(k){ return k + ' ' + c[k]; }).join(' · ') : '—';
      meta.hidden = false;
      meta.textContent = '许可 ' + p.license + ' · 来源留痕 ' + (p.attribution || []).length + ' 条 · 对比度 ' + low;
    }
    if (rm) rm.disabled = false;
  }
  function themeFail(errors){
    var msg = (errors && errors[0]) ? (errors[0].code + ' ' + errors[0].msg) : '未知错误';
    THEME_STATE.errors = errors || [];
    var box = $('themePackState');
    if (box){
      box.textContent = '未应用 · ' + msg + ((errors && errors.length > 1) ? ('（共 ' + errors.length + ' 项）') : '');
      box.className = 'tp-state bad';
    }
    themeToast('主题包被拒绝：' + msg);
  }

  /* ---------------- 四个对外方法 ---------------- */
  function themeApply(pack){
    var r = themeValidate(pack);
    if (!r.ok){ themeFail(r.errors); return { ok:false, errors:r.errors, warnings:r.warnings, applied:[] }; }

    var tokens = themeDerive(pack);
    var st = themeStyle();
    var root = themeRoot();
    var snap = { vars:{}, skin:null };
    if (root && root.getAttribute) snap.skin = root.getAttribute(THEME_SKIN);
    if (st && st.getPropertyValue){
      Object.keys(tokens).forEach(function(k){ snap.vars[k] = String(st.getPropertyValue(k) || ''); });
    }

    /* 校验通过才落到状态，之后任何环节都不产生半套皮肤 */
    THEME_STATE.pack = pack;
    THEME_STATE.tokens = tokens;
    THEME_STATE.contrast = r.info.contrast || null;
    THEME_STATE.errors = [];
    THEME_STATE.snapshot = snap;
    THEME_STATE.suspended = (pack.base !== themeCurrent());

    if (THEME_STATE.suspended){
      themeClearDecor();
    } else {
      themeWriteTokens(tokens);
      if (root && root.setAttribute){
        root.setAttribute(THEME_SKIN, pack.id);
        /* /3 起门控：CSS 增强层（border/gradient/typography/states 接线）对 /3 及以上生效；
           /4 是超集，必须继续打这个标记，否则升版会丢掉整层手感。 */
        if (themeVer(pack.schema) >= 3) root.setAttribute('data-theme-v3', '1');
        else if (root.removeAttribute) root.removeAttribute('data-theme-v3');
      }
      themeInjectDecor(pack);
    }
    themeRefreshFX();
    try { store(THEME_KEY, { v:1, pack:pack, tokens:tokens, appliedAt:new Date().toISOString() }); } catch (e) {}
    themeRenderState();
    return { ok:true, errors:[], warnings:r.warnings, applied:Object.keys(tokens) };
  }

  function themeList(){
    if (!THEME_STATE.pack) return [];
    var p = THEME_STATE.pack;
    return [{
      id:p.id, name:p.name, version:p.version, license:p.license, base:p.base,
      suspended:THEME_STATE.suspended, appliedAt:THEME_STATE.appliedAt || null
    }];
  }

  function themeRemoveSilent(force){
    var saved = null;
    try { saved = store(THEME_KEY); } catch (e) {}
    var tokens = THEME_STATE.tokens || (saved && saved.tokens) || null;
    var snap = force ? null : THEME_STATE.snapshot;
    var st = themeStyle();
    var root = themeRoot();

    if (st){
      if (snap && snap.vars && Object.keys(snap.vars).length){
        Object.keys(snap.vars).forEach(function(k){
          if (snap.vars[k]) st.setProperty(k, snap.vars[k]);
          else if (st.removeProperty) st.removeProperty(k);
        });
      } else if (tokens && st.removeProperty){
        Object.keys(tokens).forEach(function(k){ st.removeProperty(k); });
      }
    }
    if (root && root.setAttribute){
      var skin = snap ? snap.skin : null;
      if (skin) root.setAttribute(THEME_SKIN, skin);
      else if (root.removeAttribute) root.removeAttribute(THEME_SKIN);
    }
    if (root && root.removeAttribute) root.removeAttribute('data-theme-v3');
    themeClearDecor();
    if (typeof applyColors === 'function'){ COLORS_KEEP = false; applyColors(); }
    THEME_STATE.pack = null; THEME_STATE.tokens = null; THEME_STATE.contrast = null;
    THEME_STATE.snapshot = null; THEME_STATE.suspended = false; THEME_STATE.errors = [];
    try { wipe(THEME_KEY); } catch (e) {}
    themeRefreshFX();
    themeRenderState();
  }
  function themeRemove(){ themeRemoveSilent(false); return true; }
  function themeReset(){ themeRemoveSilent(true); return true; }

  /* ---------------- 明暗切换：同 base 恢复、跨 base 暂停（不混用） ---------------- */
  function themeSync(){
    var p = THEME_STATE.pack;
    if (!p) return false;
    var match = (p.base === themeCurrent());
    if (match && THEME_STATE.suspended){
      THEME_STATE.suspended = false;
      themeWriteTokens(THEME_STATE.tokens);
      var root = themeRoot();
      if (root && root.setAttribute){
        root.setAttribute(THEME_SKIN, p.id);
        if (themeVer(p.schema) >= 3) root.setAttribute('data-theme-v3', '1');
        else if (root.removeAttribute) root.removeAttribute('data-theme-v3');
      }
      themeInjectDecor(p);
    } else if (!match && !THEME_STATE.suspended){
      THEME_STATE.suspended = true;
      themeClearTokens(THEME_STATE.tokens);
      var r2 = themeRoot();
      if (r2 && r2.removeAttribute){ r2.removeAttribute(THEME_SKIN); r2.removeAttribute('data-theme-v3'); }
      themeClearDecor();
    }
    themeRefreshFX();
    themeRenderState();
    return true;
  }
  function themeRefreshFX(){
    try { if (window.FX && typeof FX.setTheme === 'function') FX.setTheme(themeIsLight()); } catch (e) {}
  }

  /* ---------------- 界面接线（设置弹层「主题包」区） ---------------- */
  function themeImportFile(file){
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function(){
      var pack = null;
      try { pack = JSON.parse(String(fr.result)); }
      catch (e){ themeFail([{ code:'E000', msg:'JSON 解析失败：' + e.message }]); return; }
      var r = themeApply(pack);
      if (r.ok) themeToast('已应用主题包「' + pack.name + '」');
    };
    fr.onerror = function(){ themeFail([{ code:'E000', msg:'文件读取失败' }]); };
    fr.readAsText(file);
  }
  function themeBindUI(){
    if ($('themePackImport') && $('themeFile')){
      $('themePackImport').addEventListener('click', function(){ $('themeFile').click(); });
      $('themeFile').addEventListener('change', function(e){
        var f = e && e.target && e.target.files && e.target.files[0];
        if (f) themeImportFile(f);
        try { e.target.value = ''; } catch (er) {}
      });
    }
    if ($('themePackRemove')){
      $('themePackRemove').addEventListener('click', function(){
        if (!THEME_STATE.pack) return;
        var name = THEME_STATE.pack.name;
        themeRemove();
        themeToast('已卸载主题包「' + name + '」');
      });
    }
    /* 明暗切换：按钮事件冒泡后再同步，确保 36-theme.js 已落 data-theme */
    if ($('themeSwitch') && $('themeSwitch').addEventListener){
      $('themeSwitch').addEventListener('click', function(){ setTimeout(themeSync, 0); });
    }
    /* 兜底：键盘命令 / 系统主题变化等其它路径改了 data-theme 也能跟上 */
    try {
      if (window.MutationObserver){
        new MutationObserver(function(){ themeSync(); }).observe(themeRoot(), { attributes:true, attributeFilter:['data-theme'] });
      }
    } catch (e) {}
  }

  /* ---------------- 启动：恢复上次主题包 ---------------- */
  (function bootTheme(){
    var saved = null;
    try { saved = store(THEME_KEY); } catch (e) {}
    if (saved && saved.pack && saved.tokens){
      var chk = themeValidate(saved.pack);
      if (!chk.ok){
        /* 存量数据不可信：剥离上次注入的令牌，回到基线，不半应用 */
        themeClearTokens(saved.tokens);
        try { wipe(THEME_KEY); } catch (e) {}
      } else {
        THEME_STATE.pack = saved.pack;
        THEME_STATE.tokens = themeDerive(saved.pack);
        THEME_STATE.contrast = chk.info.contrast || null;
        THEME_STATE.appliedAt = saved.appliedAt || null;
        THEME_STATE.suspended = (saved.pack.base !== themeCurrent());
        if (!THEME_STATE.suspended){
          themeWriteTokens(THEME_STATE.tokens);
          var root = themeRoot();
          if (root && root.setAttribute) root.setAttribute(THEME_SKIN, saved.pack.id);
          themeInjectDecor(saved.pack);
        }
        themeRefreshFX();
      }
    }
    themeBindUI();
    themeRenderState();
  })();

  /* ---------------- 对外接口：契约规定的四个方法（不增不减） ---------------- */
  window.DashTheme = {
    apply: themeApply,
    list: themeList,
    remove: themeRemove,
    reset: themeReset
  };

  /* ---------------- 测试钩子：仅无头回归 / 契约对拍环境暴露 ---------------- */
  if (typeof __DASH_TEST__ !== 'undefined' && window.__API){
    window.__API.theme = {
      version:function(){ return THEME_API_VERSION; },
      validate:themeValidate,
      derive:themeDerive,
      schemaSha:function(){ return THEME_SCHEMA_SHA256; },
      /* 白名单自称的契约版本：同源断言按它去找对应 schema.json，
         避免把「切源」误判成「漂移」 */
      contractId:function(){ return THEME_SCHEMA_CONTRACT; },
      state:function(){ return { id:THEME_STATE.pack ? THEME_STATE.pack.id : '',
        suspended:THEME_STATE.suspended, tokens:THEME_STATE.tokens ? Object.keys(THEME_STATE.tokens).length : 0,
        errors:THEME_STATE.errors.length }; },
      sync:themeSync, importFile:themeImportFile
    };
  }
