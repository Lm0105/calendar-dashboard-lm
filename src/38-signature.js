  /* =========================================================================
   * 38-signature.js — 手写签名（独立模块 · 可随时替换）
   * -------------------------------------------------------------------------
   * 签名块与其它模块解耦：内容 / 样式 / 位置全部集中在下方 SIGNATURE 配置里，
   * 「替换签名」只需改这一处，无需触碰其它任何模块。
   *
   * 三种模式（SIGNATURE.mode）：
   *   'image' ★当前默认 —— 内嵌图片（base64 data URL），配合 CSS mask 让笔迹
   *           随主题自动换墨色、并完整保留原图的 alpha / 飞白纹理。
   *           换签名：把 SIGNATURE.image 换成你签名的透明底 PNG（转 base64）。
   *   'path'  —— 内联矢量笔迹（自包含、任意缩放清晰，但需自备 SVG path）。
   *           换签名：改 SIGNATURE.path + SIGNATURE.viewBox。
   *   'text'  —— 文字 + 手写字体栈渲染（最省事，观感取决于本机字体）。
   *
   * 渲染入口 renderSignature() 无需随签名内容改动；换签名 = 只改 SIGNATURE。
   * ========================================================================= */
  var SIGNATURE = {
    show: true,
    mode: 'text',
    text: '签名',
    image: '',
    path: '',
    viewBox: '0 0 1000 1000'
  };

  function renderSignature(){
    /* 优先取用户本地激活签名档（40-signature-edit.js），否则回退源码默认 SIGNATURE */
    var S = SIGNATURE;
    if(typeof activeSignatureCfg === 'function'){ var _c = activeSignatureCfg(); if(_c) S = _c; }
    var box = $('signBlock'); if(!box) return;
    if(!S.show){ box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    var html;
    if(S.mode === 'image' && S.image){
      if(S.tint === 0){
        /* 原色显示：印章 / 彩色图 —— 直接显示图片本身（按比例自适应，不改色） */
        box.innerHTML = '<img class="sign-photo" alt="' + esc(S.text) + '" src="' + S.image + '">';
        return;
      }
      /* 用 CSS mask 取签名 alpha 着色，笔迹随 --sign-ink 换色（深浅主题通用） */
      box.innerHTML = '<span class="sign-img" role="img" aria-label="手写签名：' + esc(S.text) + '"></span>';
      var el = box.querySelector ? box.querySelector('.sign-img') : null;
      if(el && el.style && el.style.setProperty){
        el.style.setProperty('--sign-src', 'url("' + S.image + '")');
      }
      return;
    }
    if(S.mode === 'text' && S.text){
      html = '<span class="sign-text">' + esc(S.text) + '</span>';
    } else {
      html = '<svg class="sign-svg" viewBox="' + S.viewBox + '" role="img" aria-label="手写签名：' + esc(S.text) + '">'
           + '<path class="sign-ink" d="' + S.path + '"></path></svg>';
    }
    box.innerHTML = html;
  }
