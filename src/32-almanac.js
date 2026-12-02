  /* =========================================================================
   * 32-almanac.js — 黄历模块：顶栏日期 + 农历/干支/宜忌渲染
   * 依赖：00-common（$, LC）
   * 调整点：改黄历显示字段 → renderAlmanac；改顶栏日期/节气徽标 → renderHeader
   * ========================================================================= */
  function pill(k,v,cls,sub){ return '<div class="pl"><div class="k">'+k+'</div><div class="v '+cls+'">'+v+'</div><div class="n">'+sub+'</div></div>'; }
  function row(k,v,cls){ return '<div class="row"><label>'+k+'</label><b class="'+(cls||'')+'">'+v+'</b></div>'; }

  function renderHeader(info){
    var s = info.solar;
    $('dateMain').textContent = s.y+'年'+s.m+'月'+s.d+'日';
    $('dateSub').textContent = '星期'+info.week+' · '+info.constellation;
    $('termBadge').innerHTML = '<i class="mark term"></i>' + info.term.cur.name;
    $('clockSub').textContent = '农历'+info.lunar.monthCn+info.lunar.dayCn+' · '+info.gz.day+'日';
  }

  function renderAlmanac(info){
    var jc = info.jianchu, jcd = LC.JianChuDesc[jc] || {yi:'—',ji:'—'};
    $('almanacGZ').textContent = info.gz.year+'年 · '+info.gz.month+'月';
    $('lunarBig').textContent = info.lunar.monthCn + info.lunar.dayCn;
    $('lunarYear').textContent = info.gz.year + '年 · ' + info.lunar.animal + '年';
    $('lunarGZ').textContent = info.constellation + ' · ' + info.nayin.day;
    $('pillars').innerHTML =
      pill('年柱', info.gz.year, 'yr', info.lunar.animal+'年 · '+info.nayin.year) +
      pill('月柱', info.gz.month, 'mo', info.nayin.month) +
      pill('日柱', info.gz.day, 'dy', info.nayin.day) +
      pill('时柱', info.gz.hour, 'hr', info.shichen.name+' '+info.shichen.range);
    $('yiList').innerHTML = jcd.yi.split('、').map(function(x){ return '<span class="chip">'+x+'</span>'; }).join('');
    $('jiList').innerHTML = jcd.ji.split('、').map(function(x){ return '<span class="chip">'+x+'</span>'; }).join('');
    $('almanacGrid').innerHTML =
      row('建除', jc+'日', 'teal') +
      row('值神', info.valueGod + ' · ' + (LC.HuangDao[info.valueGod]?'黄道':'黑道')) +
      row('冲煞', '冲'+info.chong.animal+' · 煞'+info.chong.sha) +
      row('生肖 / 星座', info.lunar.animal+' / '+info.constellation) +
      row('纳音', info.nayin.year+' · '+info.nayin.month+' · '+info.nayin.day) +
      row('财神 / 喜神', info.fangwei.cai+' / '+info.fangwei.xi, 'gold') +
      row('福神', info.fangwei.fu, 'gold') +
      row('时辰', info.shichen.name+' '+info.shichen.range) +
      row('彭祖百忌', info.peng.gan+'；'+info.peng.zhi) +
      row('月相', info.moon.name);
  }
