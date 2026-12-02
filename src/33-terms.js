  /* =========================================================================
   * 33-terms.js — 节气模块：当前/下一节气、交节时刻、进度、月相、时辰、全年节气表
   * 依赖：00-common（$, PAD, ts, LAST）, LC
   * 调整点：节气卡片字段 → renderTerms；全年节气列表 → renderTermList；倒计时 → renderCountdown
   * ========================================================================= */
  function termMD(t){ var d=new Date(t.ts); return (d.getUTCMonth()+1)+'/'+d.getUTCDate(); }
  function termTS(t){ var d=new Date(t.ts); return (d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日 '+PAD(d.getUTCHours())+':'+PAD(d.getUTCMinutes()); }

  function renderTerms(info){
    $('termCur').textContent = info.term.cur.name;
    $('termCurTime').textContent = termTS(info.term.cur) + ' 交节';
    $('termNext').textContent = info.term.next.name;
    $('termBarA').textContent = info.term.cur.name+' '+termMD(info.term.cur);
    $('termBarB').textContent = info.term.next.name+' '+termMD(info.term.next);
    $('moonIco').innerHTML = icon('moon' + (info.moon.idx || 0));
    $('moonName').textContent = info.moon.name + ' · ' + info.lunar.dayCn;
    $('shichen').textContent = info.gz.hour + '时';
  }

  function renderTermList(info){
    var list = LC.yearTerms(info.solar.y), cur = info.term.cur;
    $('termList').innerHTML = list.map(function(t){
      return '<div class="tl'+(t.n===cur.n?' cur':'')+'"><span>'+t.name+'</span><span class="d">'+termMD(t)+'</span></div>';
    }).join('');
  }

  function renderCountdown(){
    if(!LAST.info) return;
    var now = ts(), next = LAST.info.term.next, cur = LAST.info.term.cur;
    var diff = Math.max(0, next.ts - now);
    var dd=Math.floor(diff/86400000), hh=Math.floor(diff%86400000/3600000), mm=Math.floor(diff%3600000/60000), ss=Math.floor(diff%60000/1000);
    $('termNextCd').textContent = dd+'天 '+PAD(hh)+':'+PAD(mm)+':'+PAD(ss);
    /* 进度条同按「日」口径：从本节气当天 0 点走到下一节气当天 0 点 */
    var dNow=Math.floor(now/86400000), dCur=Math.floor(cur.ts/86400000), dNext=Math.floor(next.ts/86400000), span=dNext-dCur;
    $('termBar').style.width = (span>0 ? Math.min(100, Math.max(0,(dNow-dCur)/span*100)) : 0).toFixed(2)+'%';
  }
