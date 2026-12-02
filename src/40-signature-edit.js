  /* =======================================================================
   * 40-signature-edit.js — 本地签名档（多档保存 · 切换 · 恢复默认）
   * · 数据：dash_signature_v1 = { active:'<id>'|'__default__', list:[{id,name,mode,image|text}] }
   * · 覆盖 38-signature.js 的内置 SIGNATURE：activeSignatureCfg() 返回当前激活档，
   *   返回 null 时回退到 38 的源码默认签名。
   * · 入口：点击顶栏手写签名块 → 弹层「签名档」；支持上传透明底 PNG / 输入文字
   * ===================================================================== */
  var SIGN_KEY='dash_signature_v1';
  var signCfg = store(SIGN_KEY);
  if(!signCfg || typeof signCfg!=='object') signCfg = { list:[], active:'__default__' };
  if(!signCfg.list || !(signCfg.list instanceof Array)) signCfg.list = [];
  if(typeof signCfg.active!=='string') signCfg.active = '__default__';
  function saveSign(){ store(SIGN_KEY, signCfg); }
  function signById(id){ for(var i=0;i<signCfg.list.length;i++) if(signCfg.list[i].id===id) return signCfg.list[i]; return null; }

  /* 供 38-signature.js 调用：返回当前激活档的配置；null=用源码默认 */
  function activeSignatureCfg(){
    var s = signById(signCfg.active);
    if(!s) return null;
    if(s.mode==='text') return { show:true, mode:'text', text:s.text||s.name||'签名' };
    return { show:true, mode:'image', text:s.name||'签名', image:s.image, tint:(s.tint===0?0:1) };
  }

  /* =======================================================================
   * 位图瘦身（3B 的事实修正版）
   * ---------------------------------------------------------------------
   * 原方案是把位图迁到 IndexedDB，令牌留 localStorage。实测在**本产物的主形态**
   * （双击打开，file:// 协议）下不可行：indexedDB.open() 既不 success 也不 error，
   * 也不触发 blocked —— 请求悬挂（同页面其它 JS 正常，信标可回传，排除脚本未执行）。
   * http:// 同源下同样悬挂，故与协议无关，是当前 Chromium 内核在无痕/无头+本地文件
   * 场景下禁用了 IndexedDB。结论：换存储后端解决不了问题，得让位图本身变小。
   *
   * 现方案（仍在 localStorage，语义不变，数据可导出可迁移）：
   *   ① 上传即重编码：canvas 下采样到最长边 640px + WebP 0.85，保留 alpha；
   *      手机拍的 3–5 MB PNG 签名 → 通常 20–60 KB，配额压力消失；
   *   ② 落盘前严格写一次，写失败（配额满）回滚内存态并明确告知实际体积；
   *   ③ 存量迁移：早期整图入库的记录做一次性重编码，失败则原样保留，不丢数据。
   * ===================================================================== */
  var SIGN_MAX_EDGE = 640;          /* 最长边上限：印章细线与飞白在此仍可辨 */
  var SIGN_QUALITY = 0.85;          /* WebP 质量：0.8 以下毛笔枯笔开始糊成块 */
  var SIGN_SOFT_LIMIT = 200 * 1024; /* 超过此长度的存量记录触发一次重编码（字符数） */

  function saveSignStrict(){
    try{ localStorage.setItem(SIGN_KEY, JSON.stringify(signCfg)); return true; }
    catch(e){ return false; }
  }
  /* 纯计算，供单测直接喂尺寸；不由 DOM 状态决定，避免「测试里量不到 canvas」 */
  function signFit(w, h, maxEdge){
    var m = Math.max(w || 0, h || 0);
    if (!m) return { w:0, h:0, scaled:false };
    if (m <= maxEdge) return { w:w, h:h, scaled:false };
    var k = maxEdge / m;
    return { w:Math.max(1, Math.round(w * k)), h:Math.max(1, Math.round(h * k)), scaled:true };
  }
  function signShrink(dataUrl, cb){
    if (!dataUrl || dataUrl.length <= SIGN_SOFT_LIMIT * 0.5){ cb(dataUrl); return; }
    try{
      var img = new Image();
      img.onload = function(){
        try{
          var f = signFit(img.naturalWidth || img.width, img.naturalHeight || img.height, SIGN_MAX_EDGE);
          var cv = document.createElement('canvas');
          cv.width = f.w; cv.height = f.h;
          var c = cv.getContext('2d');
          if (!c) { cb(dataUrl); return; }
          c.drawImage(img, 0, 0, f.w, f.h);
          var out = '';
          try{ out = cv.toDataURL('image/webp', SIGN_QUALITY); }catch(e){ out = ''; }
          if (!/^data:image\/webp/.test(out)) out = cv.toDataURL('image/png');
          cb(out && out.length < dataUrl.length ? out : dataUrl);
        }catch(e){ cb(dataUrl); }
      };
      img.onerror = function(){ cb(dataUrl); };
      img.src = dataUrl;
    }catch(e){ cb(dataUrl); }
  }
  /* 存量迁移：只处理超软上限且尚未标记的记录，失败静默保留原图 */
  function migrateSignImages(){
    signCfg.list.forEach(function(s){
      if (s.mode !== 'image' || !s.image || s._shrunk || s.image.length <= SIGN_SOFT_LIMIT) return;
      signShrink(s.image, function(out){
        if (!out || out.length >= s.image.length) return;
        s.image = out; s.bytes = out.length; s._shrunk = 1;
        if (saveSignStrict()) refreshSign();
      });
    });
  }

  function signLabel(s){ return s.name || (s.mode==='text' ? ('文字「'+(s.text||'')+'」') : '签名图片'); }
  function renderSignList(){
    var box=$('signList'); if(!box) return;
    var html = '<div class="sign-item'+(signCfg.active==='__default__'?' on':'')+'" data-id="__default__">'+
      '<span class="nm">默认签名</span><span class="tag">内置</span></div>';
    signCfg.list.forEach(function(s){
      var tintBtn = (s.mode==='image')
        ? '<button class="sign-tint" data-act="tint" data-id="'+s.id+'" type="button" title="切换 原色／着色">'+(s.tint===0?'原色':'着色')+'</button>'
        : '';
      html += '<div class="sign-item'+(signCfg.active===s.id?' on':'')+'" data-id="'+s.id+'">'+
        '<span class="nm">'+esc(signLabel(s))+'</span>'+ tintBtn +
        '<button class="sign-del" data-act="del" data-id="'+s.id+'" type="button" title="删除">✕</button></div>';
    });
    box.innerHTML = html;
  }
  function openSignPop(open){ var p=$('signPop'); if(!p) return; p.hidden = !open; if(open) renderSignList(); }
  function refreshSign(){ if(typeof renderSignature==='function') renderSignature(); }

  function addSignText(){
    var inp=$('sigText'); if(!inp) return;
    var v=(inp.value||'').trim(); if(!v) return;
    var id='s'+Date.now();
    signCfg.list.push({ id:id, name:('文字 '+v), mode:'text', text:v });
    signCfg.active=id; saveSign(); inp.value=''; renderSignList(); refreshSign();
  }
  /* 判定显示方式：不透明占比高（印章/彩色图）→ 原色(0)；低（透明底笔迹）→ 着色(1) */
  function detectTint(dataUrl, cb){
    try{
      var img=new Image();
      img.onload=function(){
        try{
          var w=Math.min(img.naturalWidth||120,120), h=Math.min(img.naturalHeight||120,120);
          var cv=document.createElement('canvas'); cv.width=w; cv.height=h;
          var c=cv.getContext('2d'); c.drawImage(img,0,0,w,h);
          var d=c.getImageData(0,0,w,h).data, solid=0, tot=w*h;
          for(var i=3;i<d.length;i+=4){ if(d[i]>40) solid++; }
          cb(solid/tot>0.5 ? 0 : 1);
        }catch(e){ cb(1); }
      };
      img.onerror=function(){ cb(1); };
      img.src=dataUrl;
    }catch(e){ cb(1); }
  }
  function addSignImage(file){
    if(!file) return;
    var r=new FileReader();
    r.onload=function(){
      /* 先瘦身再定色：下采样会改变 alpha 边缘，先缩后判才和最终观感一致 */
      signShrink(r.result, function(dataUrl){
        detectTint(dataUrl, function(tint){
          var id='s'+Date.now();
          var before = JSON.stringify(signCfg);
          signCfg.list.push({ id:id, name:(file.name||'图片签名'), mode:'image',
            image:dataUrl, tint:tint, bytes:dataUrl.length, _shrunk:1 });
          signCfg.active=id;
          if (!saveSignStrict()){
            signCfg = JSON.parse(before);   /* 回滚内存态，避免留下半条记录 */
            alert('本机存储不足：这张图压缩后仍有 ' + Math.round(dataUrl.length/1024)
              + ' KB。请换更小的图片，或先删掉不用的签名档。');
          }
          renderSignList(); refreshSign();
        });
      });
    };
    r.readAsDataURL(file);
  }
  function delSign(id){
    signCfg.list = signCfg.list.filter(function(s){ return s.id!==id; });
    if(signCfg.active===id) signCfg.active='__default__';
    saveSign(); renderSignList(); refreshSign();
  }
  function pickSign(id){ signCfg.active=id; saveSign(); renderSignList(); refreshSign(); }

  if($('signBlock')) $('signBlock').addEventListener('click', function(){ openSignPop($('signPop').hidden); });
  if($('signClose')) $('signClose').addEventListener('click', function(){ openSignPop(false); });
  if($('signList')){
    $('signList').addEventListener('click', function(e){
      var act = e.target.getAttribute && e.target.getAttribute('data-act');
      var did = e.target.getAttribute && e.target.getAttribute('data-id');
      if(act==='del' && did){ delSign(did); return; }
      if(act==='tint' && did){ var _t=signById(did); if(_t){ _t.tint=(_t.tint===0?1:0); saveSign(); renderSignList(); refreshSign(); } return; }
      var item = e.target.closest ? e.target.closest('.sign-item') : null;
      if(item){ var id=item.getAttribute('data-id'); if(id) pickSign(id); }
    });
  }
  if($('sigFile')) $('sigFile').addEventListener('change', function(e){ if(e.target.files && e.target.files[0]) addSignImage(e.target.files[0]); });
  if($('sigTextAdd')) $('sigTextAdd').addEventListener('click', addSignText);
  if($('sigText')) $('sigText').addEventListener('keydown', function(e){ if(e.key==='Enter'){ e.preventDefault(); addSignText(); } });
  if(document.addEventListener){
    document.addEventListener('click', function(e){
      var p=$('signPop'); if(!p || p.hidden) return;
      var inPop = e.target.closest && e.target.closest('#signPop');
      var onBlk = e.target.closest && e.target.closest('#signBlock');
      if(!inPop && !onBlk) openSignPop(false);
    });
  }
  renderSignList();
  migrateSignImages();   /* 存量超限位图的一次性重编码（异步，失败保留原图） */
