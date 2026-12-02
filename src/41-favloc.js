  /* =======================================================================
   * 41-favloc.js — 常用位置（预选地快速切换 + 收藏 / 移除）
   * ---------------------------------------------------------------------
   * 位置默认取「当前定位」（31-weather bootLocation）；本模块在「切换地点」
   * 面板顶部列出常用位置，点击即切换（等同手动选城并持久化到 dash_loc_v1）。
   * 存储：dash_fav_v1 = [{name,sub,lat,lon}]；「＋ 收藏当前」收集当前地点。
   * ===================================================================== */
  var FAV_KEY = 'dash_fav_v1';
  function getFavs(){ var a = store(FAV_KEY); return (a && a.length) ? a : []; }
  function saveFavs(a){ store(FAV_KEY, a); }
  function renderFavs(){
    var box = $('locFavs'); if(!box) return;
    var favs = getFavs(), h = '<span class="lf-title">常用位置</span>';
    for(var i=0;i<favs.length;i++){
      h += '<button class="lf-chip" data-fav="'+i+'">'+esc(favs[i].name)+'<i class="lf-x" data-del="'+i+'" title="移除">×</i></button>';
    }
    h += '<button class="lf-add" data-add="1" type="button">＋ 收藏当前</button>';
    box.innerHTML = h;
    Array.prototype.forEach.call(box.querySelectorAll('.lf-chip'), function(b){
      b.addEventListener('click', function(e){
        var t = e && e.target;
        if(t && t.getAttribute && t.getAttribute('data-del') != null) return;
        useFav(+b.getAttribute('data-fav'));
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll('.lf-x'), function(x){
      x.addEventListener('click', function(e){
        if(e && e.stopPropagation) e.stopPropagation();
        delFav(+x.getAttribute('data-del'));
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll('.lf-add'), function(a){
      a.addEventListener('click', addFavCurrent);
    });
  }
  function useFav(i){
    var f = getFavs()[i]; if(!f) return;
    setLocManual({ lat:f.lat, lon:f.lon, city:f.name, sub:f.sub || '' });
    $('locSearch').hidden = true;
  }
  function addFavCurrent(){
    if(!LOC || LOC.lat == null) return;
    var favs = getFavs();
    for(var i=0;i<favs.length;i++){
      if(Math.abs(favs[i].lat - LOC.lat) < 1e-3 && Math.abs(favs[i].lon - LOC.lon) < 1e-3) return;
    }
    favs.push({ name: LOC.city || '当前位置', sub: LOC.sub || '', lat: LOC.lat, lon: LOC.lon });
    saveFavs(favs); renderFavs();
  }
  function delFav(i){
    var favs = getFavs(); if(i < 0 || i >= favs.length) return;
    favs.splice(i, 1); saveFavs(favs); renderFavs();
  }
