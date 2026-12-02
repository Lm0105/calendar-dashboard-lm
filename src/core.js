/* ============================================================
 * 日历仪表盘 · 历法核心（农历 / 干支 / 二十四节气 / 黄历）
 * 纯前端、无依赖。浏览器与 Node 均可加载。
 * 算法口径：
 *  - 农历转换：1900–2100 压缩表（通用实现）
 *  - 日干支：儒略日 (JDN + 49) % 60，0 = 甲子（已用 2000-01-01=戊午 校准）
 *  - 节气：太阳视黄经精算（Meeus 低精度算法 + ΔT），精确到分钟
 *  - 月柱/年柱：以节气（立春、十二节）为界
 *  - 建除十二神 / 值神黄黑道：由月支与日支推得
 * ============================================================ */
(function (global) {
  'use strict';

  var Gan = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var Zhi = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  var Animals = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
  var GanSX = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
  var ZhiSX = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'];
  var LunarDayCn = ['初', '十', '廿', '卅'];
  var LunarDayNum = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  var MonthNames = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];

  // 60 甲子纳音
  var NaYin = ['海中金', '炉中火', '大林木', '路旁土', '剑锋金', '山头火', '涧下水', '城头土', '白蜡金', '杨柳木',
    '泉中水', '屋上土', '霹雳火', '松柏木', '长流水', '砂中金', '山下火', '平地木', '壁上土', '金箔金',
    '覆灯火', '天河水', '大驿土', '钗钏金', '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水'];

  // 彭祖百忌
  var PengGan = ['甲不开仓财物耗散', '乙不栽植千株不长', '丙不修灶必见灾殃', '丁不剃头头必生疮',
    '戊不受田田主不祥', '己不破券二比并亡', '庚不经络织机虚张', '辛不合酱主人不尝',
    '壬不汲水更难提防', '癸不词讼理弱敌强'];
  var PengZhi = ['子不问卜自惹祸殃', '丑不冠带主不还乡', '寅不祭祀神鬼不尝', '卯不穿井水泉不香',
    '辰不哭泣必主重丧', '巳不远行财物伏藏', '午不苫盖屋主更张', '未不服药毒气入肠',
    '申不安床鬼祟入房', '酉不会客醉坐颠狂', '戌不吃犬作怪上床', '亥不嫁娶不利新郎'];

  // 方位（按日干）
  var CaiShen = ['东北', '东北', '西南', '西南', '正北', '正北', '正东', '正东', '正南', '正南']; // 财神
  var XiShen = ['东北', '西北', '西南', '正南', '东南', '东北', '西北', '西南', '正南', '东南']; // 喜神
  var FuShen = ['东南', '东南', '正东', '正东', '正北', '正南', '西南', '西南', '西北', '正西']; // 福神

  // 建除十二神
  var JianChu = ['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'];
  var JianChuDesc = {
    '建': { yi: '出行、赴任、祈福、见贵、上表', ji: '动土、开仓、乘船、出货' },
    '除': { yi: '除服、疗病、扫舍、解除、沐浴', ji: '求财、开市、出行' },
    '满': { yi: '祈福、祭祀、结亲、开市、交易', ji: '服药、栽种、下葬' },
    '平': { yi: '修饰垣墙、平治道涂、祭祀、沐浴', ji: '嫁娶、入宅、安床、出行' },
    '定': { yi: '宴请、协议、嫁娶、进人口、开市', ji: '诉讼、出行、交涉' },
    '执': { yi: '祈福、祭祀、捕捉、修造、嫁娶', ji: '开市、出财、迁移' },
    '破': { yi: '破屋、坏垣、求医治病', ji: '嫁娶、开市、动土、签约' },
    '危': { yi: '祭祀、祈福、安床、出行', ji: '登高、行船、动土' },
    '成': { yi: '结婚、开市、赴任、入学、签约、搬家', ji: '诉讼、安葬' },
    '收': { yi: '纳财、收账、进人口、安葬', ji: '开市、出行、放债' },
    '开': { yi: '开市、交易、求职、入学、出行', ji: '安葬、破土、动土' },
    '闭': { yi: '安葬、筑堤、填穴、修补', ji: '开市、出行、求医、动土' }
  };

  // 十二值神（黄道/黑道），index 与月支起例
  var ValueGod = ['青龙', '明堂', '天刑', '朱雀', '金匮', '天德', '白虎', '玉堂', '天牢', '玄武', '司命', '勾陈'];
  var HuangDao = { '青龙': 1, '明堂': 1, '金匮': 1, '天德': 1, '玉堂': 1, '司命': 1 };

  // 时辰名
  var ShiChen = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  var ShiChenRange = ['23-01', '01-03', '03-05', '05-07', '07-09', '09-11', '11-13', '13-15', '15-17', '17-19', '19-21', '21-23'];

  // 24 节气名（按 n：0=小寒 … 23=冬至）
  var TermNames = ['小寒', '大寒', '立春', '雨水', '惊蛰', '春分', '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
    '小暑', '大暑', '立秋', '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至'];
  var sTermInfo = [0, 21208, 42467, 63836, 85337, 107014, 128867, 150921, 173149, 195551, 218072, 240693,
    263343, 285989, 308563, 331033, 353350, 375494, 397447, 419210, 440795, 462224, 483532, 504758];

  // 农历年压缩表 1900–2100
  var lunarInfo = [
    0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2, // 1900-1909
    0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977, // 1910-1919
    0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970, // 1920-1929
    0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950, // 1930-1939
    0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557, // 1940-1949
    0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0, // 1950-1959
    0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0, // 1960-1969
    0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6, // 1970-1979
    0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570, // 1980-1989
    0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x05ac0, 0x0ab60, 0x096d5, 0x092e0, // 1990-1999
    0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5, // 2000-2009
    0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930, // 2010-2019
    0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530, // 2020-2029
    0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45, // 2030-2039
    0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0, // 2040-2049
    0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0, // 2050-2059
    0x0a2e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4, // 2060-2069
    0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0, // 2070-2079
    0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160, // 2080-2089
    0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252, // 2090-2099
    0x0d520]; // 2100

  function mod(a, n) { return ((a % n) + n) % n; }

  // ---------- 农历 ----------
  function leapMonth(y) { return lunarInfo[y - 1900] & 0xf; }
  function leapDays(y) {
    if (leapMonth(y)) return (lunarInfo[y - 1900] & 0x10000) ? 30 : 29;
    return 0;
  }
  function monthDays(y, m) { return (lunarInfo[y - 1900] & (0x10000 >> m)) ? 30 : 29; }
  function lYearDays(y) {
    var sum = 348;
    for (var i = 0x8000; i > 0x8; i >>= 1) sum += (lunarInfo[y - 1900] & i) ? 1 : 0;
    return sum + leapDays(y);
  }

  // 公历 -> 农历
  function solar2lunar(y, m, d) {
    var offset = (Date.UTC(y, m - 1, d) - Date.UTC(1900, 0, 31)) / 86400000;
    var i, temp = 0;
    for (i = 1900; i < 2101 && offset > 0; i++) { temp = lYearDays(i); offset -= temp; }
    if (offset < 0) { offset += temp; i--; }
    var year = i;
    var leap = leapMonth(i);
    var isLeap = false;
    for (i = 1; i < 13 && offset > 0; i++) {
      if (leap > 0 && i === (leap + 1) && !isLeap) { --i; isLeap = true; temp = leapDays(year); }
      else { temp = monthDays(year, i); }
      if (isLeap && i === (leap + 1)) isLeap = false;
      offset -= temp;
    }
    if (offset === 0 && leap > 0 && i === leap + 1) {
      if (isLeap) { isLeap = false; } else { isLeap = true; --i; }
    }
    if (offset < 0) { offset += temp; --i; }
    return { lYear: year, lMonth: i, lDay: offset + 1, isLeap: isLeap };
  }

  function lunarDayCn(d) {
    if (d === 10) return '初十';
    if (d === 20) return '二十';
    if (d === 30) return '三十';
    return LunarDayCn[Math.floor(d / 10)] + LunarDayNum[d % 10 - 1];
  }
  function lunarMonthCn(m, isLeap) { return (isLeap ? '闰' : '') + MonthNames[m - 1] + '月'; }

  // ---------- 节气（太阳黄经精算，Meeus 低精度算法）----------
  function rad(d) { return d * Math.PI / 180; }
  // 太阳视黄经（度），输入 JD(TT)
  function sunLong(jdTT) {
    var T = (jdTT - 2451545.0) / 36525;
    var L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    var M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
    var Mr = rad(M);
    var C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mr)
      + (0.019993 - 0.000101 * T) * Math.sin(2 * Mr)
      + 0.000289 * Math.sin(3 * Mr);
    var omega = 125.04 - 1934.136 * T;
    var lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(omega));
    return mod(lambda, 360);
  }
  // ΔT（TT-UT，秒），Espenak/Meeus 近似
  function deltaT(year) {
    var t = year - 2000;
    return 62.92 + 0.32217 * t + 0.005589 * t * t;
  }
  // 节气 n（0=小寒 … 23=冬至）在 year 的精确时刻；返回"北京墙钟"时间戳
  function termEpochBJ(year, n) {
    var target = mod(285 + 15 * n, 360);
    var month = Math.floor(n / 2) + 1;
    var guessDay = new Date(31556925974.7 * (year - 1900) + sTermInfo[n] * 60000 + Date.UTC(1900, 0, 6, 2, 5)).getUTCDate();
    var jd = jdn(year, month, guessDay); // 初值：正午
    for (var i = 0; i < 12; i++) {
      var d = mod(target - sunLong(jd) + 180, 360) - 180;
      jd += d / 0.9856473;
      if (Math.abs(d) < 1e-7) break;
    }
    var utEpoch = (jd - deltaT(year) / 86400 - 2440587.5) * 86400000;
    return utEpoch + 8 * 3600000; // 转成"北京墙钟"时间线
  }
  function termDay(y, n) { return new Date(termEpochBJ(y, n)).getUTCDate(); }

  // 返回某年 24 节气 [{n,name,ts}]
  function yearTerms(y) {
    var out = [];
    for (var n = 0; n < 24; n++) out.push({ n: n, name: TermNames[n], ts: termEpochBJ(y, n) });
    return out;
  }

  // 当前所处节气 & 下一个
  function termAround(bjTs) {
    var y = new Date(bjTs).getUTCFullYear();
    var list = yearTerms(y - 1).concat(yearTerms(y)).concat(yearTerms(y + 1));
    list.sort(function (a, b) { return a.ts - b.ts; });
    var cur = list[0], next = list[1];
    /* 显示口径：按「日」归属 —— 节气当天 0 点起即算该节气（大众日历习惯）。
       注意：命理用的月柱/年柱仍严格按精确交节时刻（见 monthZhiIndex / ganZhiYearNum），二者刻意分离。 */
    var d0 = Math.floor(bjTs / 86400000);
    for (var i = 0; i < list.length; i++) {
      if (Math.floor(list[i].ts / 86400000) <= d0) { cur = list[i]; next = list[i + 1]; }
      else break;
    }
    return { cur: cur, next: next };
  }

  // ---------- 干支 ----------
  function jdn(y, m, d) {
    var a = Math.floor((14 - m) / 12);
    var yy = y + 4800 - a;
    var mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  function dayGZIndex(y, m, d) { return mod(jdn(y, m, d) + 49, 60); }

  // 十二节：index->支（小寒=丑月）
  var JIE_N = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
  var JIE_ZHI = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0];

  function monthZhiIndex(bjTs) {
    var y = new Date(bjTs).getUTCFullYear();
    var res = null;
    for (var i = 0; i < 12; i++) {
      if (bjTs >= termEpochBJ(y, JIE_N[i])) res = JIE_ZHI[i];
    }
    return res === null ? 0 : res; // 小寒前归上一年子月
  }

  // 八字年（以立春为界）
  function ganZhiYearNum(bjTs) {
    var y = new Date(bjTs).getUTCFullYear();
    return bjTs >= termEpochBJ(y, 2) ? y : y - 1; // 2 = 立春
  }

  function gzStr(index) { return Gan[index % 10] + Zhi[index % 12]; }

  // ---------- 建除 / 值神 ----------
  function jianChu(monthZhi, dayZhi) { return JianChu[mod(dayZhi - monthZhi, 12)]; }
  function valueGod(monthZhi, dayZhi) {
    var start = mod((monthZhi - 2) * 2, 12); // 寅月青龙起子
    return ValueGod[mod(dayZhi - start, 12)];
  }

  // ---------- 星座 / 月相 ----------
  function constellation(m, d) {
    var arr = ['摩羯座', '水瓶座', '双鱼座', '白羊座', '金牛座', '双子座', '巨蟹座', '狮子座', '处女座', '天秤座', '天蝎座', '射手座'];
    var cut = [20, 19, 21, 20, 21, 22, 23, 23, 23, 24, 23, 22];
    return d < cut[m - 1] ? arr[(m - 1 + 12) % 12] : arr[m % 12];
  }
  function moonPhase(lDay) {
    if (lDay === 1) return { name: '新月', icon: '🌑', idx: 0 };
    if (lDay <= 6) return { name: '娥眉月', icon: '🌒', idx: 1 };
    if (lDay <= 8) return { name: '上弦月', icon: '🌓', idx: 2 };
    if (lDay <= 14) return { name: '盈凸月', icon: '🌔', idx: 3 };
    if (lDay <= 17) return { name: '满月', icon: '🌕', idx: 4 };
    if (lDay <= 22) return { name: '亏凸月', icon: '🌖', idx: 5 };
    if (lDay <= 24) return { name: '下弦月', icon: '🌗', idx: 6 };
    return { name: '残月', icon: '🌘', idx: 7 };
  }

  // ---------- 汇总：给定北京时间戳，输出全部历法信息 ----------
  function fullInfo(bjTs) {
    var dt = new Date(bjTs);
    var y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate();
    var hh = dt.getUTCHours(), mm = dt.getUTCMinutes(), ss = dt.getUTCSeconds();
    var lu = solar2lunar(y, m, d);

    // 农历年干支（以正月初一为界）
    var lunYIdx = mod(lu.lYear - 4, 60);
    // 八字年干支（以立春为界）
    var gzY = ganZhiYearNum(bjTs);
    var gzYIdx = mod(gzY - 4, 60);
    // 月支 + 月干
    var mZhi = monthZhiIndex(bjTs);
    var yGan = gzYIdx % 10;
    var monthNo = mod(mZhi - 2, 12); // 0=寅月
    var mGan = mod((yGan % 5) * 2 + 2 + monthNo, 10);
    // 日干支
    var dIdx = dayGZIndex(y, m, d);
    // 时干支
    var hZhi = Math.floor(mod(hh + 1, 24) / 2);
    var hGan = mod((dIdx % 5) * 2 + hZhi, 10);

    var dGan = dIdx % 10, dZhi = dIdx % 12;
    var t = termAround(bjTs);

    return {
      solar: { y: y, m: m, d: d, hh: hh, mm: mm, ss: ss },
      week: ['日', '一', '二', '三', '四', '五', '六'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()],
      lunar: { year: lu.lYear, month: lu.lMonth, day: lu.lDay, isLeap: lu.isLeap,
        monthCn: lunarMonthCn(lu.lMonth, lu.isLeap), dayCn: lunarDayCn(lu.lDay),
        yearCn: gzStr(lunYIdx) + '年', animal: Animals[mod(lu.lYear - 4, 12)] },
      gz: {
        year: gzStr(gzYIdx), month: Gan[mGan] + Zhi[mZhi], day: Gan[dGan] + Zhi[dZhi],
        hour: Gan[hGan] + Zhi[hZhi], dayIdx: dIdx, hourBranch: hZhi
      },
      nayin: { year: NaYin[Math.floor(gzYIdx / 2)], month: NaYin[Math.floor(gzIndexOfMonth(mGan, mZhi) / 2)], day: NaYin[Math.floor(dIdx / 2)] },
      wuxing: { year: GanSX[gzYIdx % 10] + ZhiSX[mod(gzYIdx, 12)], month: GanSX[mGan] + ZhiSX[mZhi], day: GanSX[dGan] + ZhiSX[dZhi] },
      constellation: constellation(m, d),
      moon: moonPhase(lu.lDay),
      term: { cur: t.cur, next: t.next },
      jianchu: jianChu(mZhi, dZhi),
      valueGod: valueGod(mZhi, dZhi),
      chong: { zhi: Zhi[mod(dZhi + 6, 12)], animal: Animals[mod(dZhi + 6, 12)], sha: ['南', '东', '北', '西'][dZhi % 4] },
      peng: { gan: PengGan[dGan], zhi: PengZhi[dZhi] },
      fangwei: { cai: CaiShen[dGan], xi: XiShen[dGan], fu: FuShen[dGan] },
      shichen: { name: ShiChen[hZhi] + '时', range: ShiChenRange[hZhi], gz: Gan[hGan] + Zhi[hZhi] }
    };
  }

  // 月干支的 60 序号（用于纳音）
  function gzIndexOfMonth(gan, zhi) {
    for (var i = 0; i < 60; i++) if (i % 10 === gan && i % 12 === zhi) return i;
    return 0;
  }

  global.LC = {
    Gan: Gan, Zhi: Zhi, Animals: Animals, TermNames: TermNames, ValueGod: ValueGod,
    JianChu: JianChu, JianChuDesc: JianChuDesc, HuangDao: HuangDao, NaYin: NaYin,
    PengGan: PengGan, PengZhi: PengZhi, ShiChen: ShiChen,
    mod: mod, jdn: jdn, solar2lunar: solar2lunar, lunarDayCn: lunarDayCn, lunarMonthCn: lunarMonthCn,
    termEpochBJ: termEpochBJ, termDay: termDay, yearTerms: yearTerms, termAround: termAround,
    dayGZIndex: dayGZIndex, monthZhiIndex: monthZhiIndex, gzStr: gzStr, jianChu: jianChu,
    valueGod: valueGod, constellation: constellation, moonPhase: moonPhase, fullInfo: fullInfo,
    gzIndexOfMonth: gzIndexOfMonth
  };
})(typeof window !== 'undefined' ? window : globalThis);
