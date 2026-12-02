# 模块与调整手册（references/modules.md）

> 改代码前先读本文件。原则：**只改 `src/` 下对应模块 → `node build.js` → `node test/validate.js` 全绿 → 交付 `dist/`。**
> 本文件是"动手前的地图"；`SKILL.md` 是"技能是什么"。当前基线 **v1.10.0**（v1.8.0 功能 + `12-polish.css` / `45-polish.js` 优化层；v1.9.1 移除今日摘要条；v1.9.2 完成 B1 硬编码颜色令牌化收口；v1.10.0 落地 B2 主题替换接口）。

## 0. 架构约定

`build.js` 按固定顺序把 `src/*` 拼成单文件：

```
<head>  10-theme.css → 11-layout.css → 12-polish.css → 01-pretheme.html（内联主题预设脚本）
<body>  20-markup.html（含 SVG 图标 sprite）
<script #1>  core.js                （挂 window.LC，可单独 node 加载）
<script #2>  00-common → 30…44 → 90-app → 45-polish → 46-theme-schema → 47-theme-api（同一 IIFE，共享作用域）
```

- `<script #2>` 内所有文件共享同一作用域，**函数声明可跨文件调用**（如 `90-app.js` 调 `renderAlmanac`）。
- **不要改动拼接顺序**；新增模块文件后在 `build.js` 的 `MODULES` 数组注册，并同步本文件与 `SKILL.md`。
- 切勿手改 `dist/calendar-dashboard.html`（每次构建覆盖）。

## 1. 模块职责与入口

| 文件 | 入口 / 关键符号 | 说明 |
|------|----------------|------|
| `00-common.js` | `$` `PAD` `esc` `store` `wipe` `bjNow` `ts` `qsa` **`icon(name)`** `LAST` | 共享工具。**`bjNow()`** 返回"其 `getUTC*` 即北京墙钟"的 Date（时区无关；**不要**用 `getTimezoneOffset` 叠加）。`icon()` 生成 `<svg><use href="#ic-*">` |
| `01-pretheme.html` | 内联脚本读 `dash_theme_v1` | 首屏前设 `data-theme`，防主题闪烁 |
| `10-theme.css` | `:root`（深色）、`html[data-theme="light"]`（米黄）+ **全部设计令牌** | ★改配色/字号/圆角/语义色只动这里 |
| `11-layout.css` | 布局 / 组件样式 + 自适应断点 | 颜色字号一律引用变量；★改版式只动这里 |
| `12-polish.css` | `:root` 覆盖令牌 + `.w-retry` / `.toast` / `.cmd-pal` | v1.9.1 视觉层，后加载覆盖 10/11 |
| `20-markup.html` | **SVG sprite** + 三栏骨架 + `canvas#fx` | 面板带 `data-panel`；图标加 `<symbol id="ic-*">` |
| `core.js` | `window.LC.*`（§4.1）、`LC.fullInfo(ts)` | 历法核心，纯算法层 |
| `30-fx.js` | `FX.init()` `FX.setWeather(code,isNight)` `FX.setTheme(isLight)` | 粒子；模式由 `fxMode(code)` 映射 |
| `31-weather.js` | `renderWeather(d,fb)` `renderFallback()` `loadWeather()` `bootLocation()` **`amapWeather()` `amapWsUrl()` `md5()` `feelsLike()` `auxPressure()` `ensureAdcode()` `sunTimes()` `amapCode()`** | 天气（三级数据源 + 高德 REST 数字签名 + 体感/气压补齐，§7.1）+ 定位 + 城市搜索（§7.1） |
| `32-almanac.js` | `renderHeader(info)` `renderAlmanac(info)` `pill()` `row()` | 顶栏日期 + 黄历 |
| `33-terms.js` | `renderTerms(info)` `renderTermList(info)` `renderCountdown()` | 节气 / 月相 / 时辰 / 倒计时 / 全年表 |
| `34-calendar.js` | `renderCalendar` `calGo` `setShiftOpen` `setCalMode` `applyBatch` `clearBatch` **`pushUndo`/`doUndo`** | 月历 + 排班（§7.2）；撤销栈 + 键盘 |
| `35-memo.js` | `renderMemo()` `addMemo()` **`exportData()`/`importData()`** | 备忘 + 数据导入导出 |
| `36-theme.js` | `applyTheme()` `effTheme()` `themeMode` | 主题三态 |
| `37-panels.js` | `applyPanels()` `renderCfgList()` `setCfgOpen()` | 面板显隐 / 列内排序（§7.3） |
| `38-signature.js` | **`SIGNATURE`** `renderSignature()` | 手写签名块（独立可替换；v1.5.0 起可被 40 覆盖，§7.5） |
| `39-colors.js` | `applyColors()` `renderColorList()` `COLOR_DEFS` | 本地主题配色：6 锚色覆盖 CSS 令牌 + 对比度校验（§7.6） |
| `40-signature-edit.js` | `activeSignatureCfg()` `renderSignList()` `openSignPop()` | 本地签名档：多档保存/切换，覆盖 38 的内置签名（§7.7） |
| `39-citysearch.js` | **`amapSearchCity(q,cb)`** `amapReverseGeo(lat,lon,cb)` `amapLoad(cb)` | 城市检索 + 逆地理：高德 JS API（懒加载）+ 回退（§7.8） |
| `41-favloc.js` | `renderFavs()` `addFavCurrent()` `useFav(i)` `delFav(i)` | 常用位置：预选地快切 + 收藏/移除（§7.9） |
| `43-reminder.js` | `initReminder()` `checkReminders()` `renderRemStack()` `openRemindPop()` `memoRemindHtml(m)` | 备忘定时提醒：到点浮层 + 时间弹层 + 过期补提（§7.10，v1.8.0） |
| `44-quote.js` | **`Q()` `QUOTE_LIB`** `quoteContext()` `quoteFor(info)` `renderQuote(info)` | 每日寄语顶部横条（§7.13，v1.15.0 起 / v1.15.1 引用 + 手写体 / v1.15.2 精简呈现）；纯本地计算，零网络 / 零存储键 |
| `90-app.js` | `renderInfo()` `tick()` + 启动与刷新频率 | 编排 + 定时器（启动链含 `initReminder()`；`renderInfo` 挂 `renderQuote`） |
| `45-polish.js` | `polishWeatherWatch()` `polishDeleteMemo()` `polishCmdToggle()` `polishEscape()` | v1.9.1 交互层；渐进增强，模拟 DOM 下静默降级 |
| `46-theme-schema.js` | `THEME_SCHEMA` `THEME_SCHEMA_SHA256` | 契约白名单（生成文件，勿手改；§7.12） |
| `47-theme-api.js` | `themeValidate()` `themeDerive()` `themeApply()` `themeRemove()` `themeSync()` | 主题替换接口 `DashTheme.*`（§7.12，v1.10.0） |

## 2. 设计令牌与图标系统（v1.2.0）

**令牌全在 `10-theme.css`**，组件禁止写死：

| 类 | 变量 | 说明 |
|----|------|------|
| 字号 | `--fs-2xs…--fs-5xl` / `--fs-d1…--fs-d5` | 文本档 + 展示档 |
| 间距 | `--sp-1…--sp-5` (4/8/12/16/20) | 一律用它，别写裸 px |
| 圆角 | `--r-xs/sm/md/lg/xl` | `--r` 为兼容旧引用 |
| 层级 | `--elev-1`(静息) / `--elev-2`(悬停) | `.panel:hover` 抬升 |
| 语义色 | `--good` `--bad` `--warn` `--info` `--good-tint/-line` `--bad-tint/-line` `--sh-zao/-wan/-xiu` | 宜忌/班次/AQI 用之 |

**可替换色板（v1.9.2 B1）**：`10-theme.css` 的 `:root` 另定义 14 个 `--c-*-rgb`（gold / blue / teal / red / warm / teal-deep / panel / panel-solid / panel-light / panel-light-solid / shadow / shadow-light / neutral / on-accent）与 8 个 `--fx-*-rgb`（rain / flash / snow / fog / cloud-night / cloud-day / star-night / star-day，浅色在 `html[data-theme="light"]` 覆盖）。组件层只写 `rgba(var(--c-*-rgb), α)`，`11-layout.css` / `12-polish.css` / 浅色补丁区的 91 处硬编码色已清零；`30-fx.js` 用 `FX.palette()` 经 CSSOM 读粒子色板，内置常量只作无 CSSOM 时的降级回退。**换整套配色只改色板令牌，不要改组件规则。**

**对比度**：浅色 `--dim2=#7a6c52`(4.55:1)、`--dim=#766a51`(4.72:1)、`--green=#357748`、`--teal=#0c7d72`；深色 `--dim2=#7a8396`。改色后**用脚本复算 WCAG**，勿凭感觉。

**图标**：全部内联 SVG。
- sprite：`20-markup.html` 顶部 `<symbol id="ic-*">`（`ic-sun/suncloud/cloud/fog/drizzle/rain/snow/thunder/thermo/pin/wrench/chevron/gear/undo/download/upload/close/brand/moon0…7`）。
- 生成：`icon('sun')` → `<svg class="ic"><use href="#ic-sun"></use></svg>`；`.ic` 样式在 `11-layout.css`（`stroke:currentColor`）。
- 月相图标用 `idx`（`core.js` `moonPhase` 返回 `idx:0..7`）→ `icon('moon'+idx)`。
- **标记形状**（初一/节气/节日）用 CSS：`.mark.lunar`(金点) / `.mark.term`(青色菱形) / `.mark.holiday`(红环)。**不要再输出 ◆●○ 字形**。

## 3. 自适应布局（`11-layout.css` + `20-markup.html`）

**桌面优先，明确不做手机适配**。

- 三栏容器： `.col-a | .col-b | .col-c`；面板标记： `<section class="panel xxx" data-panel="weather|calendar|almanac|memo|terms">`。
- **可生长面板**： `.panel.grow`（当前 `calendar`/`memo`/`terms`）吸收本栏剩余高度使三栏底部对齐。
- 断点：宽 `≤1280` 微调 → `≤1120` 两栏（`.col-c{grid-column:1/-1}` 节气横贯） → `≤860` 单栏；高 `≤840` 收紧节奏 → `≤730` 放弃撑满。
- ⚠️ `[hidden]{display:none !important}` —— 用于覆盖 `.panel.grow` 的 `display:flex`，**勿删**（否则隐藏的面板仍显示）。
- 迁移"可生长"面板：markup 加/移 `grow` **且** CSS 补该面板内部填充规则（否则面板变大但内容顶对齐）。

## 4. 核心数据契约

### 4.1 `core.js` 暴露的 API（`window.LC.*`）

常量：`Gan` `Zhi` `Animals` `TermNames` `ValueGod` `JianChu` `JianChuDesc`（建除→`{yi,ji}`，宜忌串以「、」分隔）`HuangDao` `NaYin` `PengGan` `PengZhi` `ShiChen`。

函数：`solar2lunar(y,m,d)→{lYear,lMonth,lDay,isLeap}`、`lunarDayCn`、`lunarMonthCn`、
`yearTerms(y)→[{n:0..23,name,ts}]`、`termAround(bjTs)→{cur,next}`、`termDay`、`termEpochBJ`、
`jdn`/`mod`/`dayGZIndex`/`monthZhiIndex`/`gzStr`/`jianChu`/`valueGod`/`constellation`/**`moonPhase(lDay)→{name,icon,idx}`**/`gzIndexOfMonth`、
**`fullInfo(bjTs)`**（总入口）。`ts` 均为**北京时间戳**。

### 4.2 `fullInfo(bjTs)` 返回结构（加黄历字段看这里）

```
solar {y,m,d,hh,mm,ss}   week '一'..'日'   constellation
lunar {year,month,day,isLeap, monthCn,dayCn, yearCn, animal}
gz {year,month,day,hour, dayIdx, hourBranch}    nayin{wuxing…}
term {cur:{n,name,ts}, next:{n,name,ts}}
jianchu  valueGod  moon{name,icon,idx}  chong{zhi,animal,sha}  peng{gan,zhi}
fangwei {cai,xi,fu}     shichen {name,range,gz}
```

### 4.3 天气数据对象（`renderWeather(d, fb)` 入参）

```
d.current { temperature_2m, relative_humidity_2m, apparent_temperature, weather_code,
            wind_speed_10m, wind_direction_10m, pressure_msl, time }
d.daily   { time[], temperature_2m_max[], temperature_2m_min[], sunrise[], sunset[], weather_code[] }
d.current_code  d.pm25  d.pm10      fb 布尔：true=离线快照
```

`WMO[code] = [中文, 图标名]`；`winfo(code)` 兜底 `['—','thermo']`。

## 5. 浏览器存储（localStorage）

| 键 | 内容 | 写入方 |
|----|------|--------|
| `dash_theme_v1` | `'light' \| 'dark' \| 'auto'` | `36-theme.js` / `01-pretheme.html`(读) |
| `dash_loc_v1` | `{lat,lon,city,sub,manual}`（**仅手动选城持久化**） | `31-weather.js` |
| `dash_memo_v1` | `[{id,text,done,remindAt?,fired?,ack?}]`（新条目 `unshift` 到最前；提醒字段见 §7.10） | `35-memo.js` / `43-reminder.js` |
| `dash_shift_v1` | `{'YYYY-MM-DD':'早'\|'晚'\|'休'}` | `34-calendar.js` |
| `dash_cal_v1` | `{open:bool, y, m}`（排班展开态 + 视图月份） | `34-calendar.js` |
| `dash_panels_v1` | `{hidden:{id:bool}, order:{0:[…],1:[…],2:[…]}}` | `37-panels.js` |
| `dash_colors_v1` | 用户改过的锚色覆盖值（浅/深各一份） | `39-colors.js` |
| `dash_signature_v1` | 多档签名配置 + 当前激活档 | `40-signature-edit.js` |
| `dash_fav_v1` | `[{name,sub,lat,lon}]` 常用位置 | `41-favloc.js` |
| `dash_theme_pack_v1` | `{v:1, pack:{…dash-theme/1…}, tokens:{cssVar:值}, appliedAt}`（主题包 + 已派生令牌） | `47-theme-api.js` / `01-pretheme.html`(读) |

## 6. 外部接口

| 用途 | 端点 |
|------|------|
| 天气（主） | 高德 `https://restapi.amap.com/v3/weather/weatherInfo?city=<adcode>&extensions=base/all`（需「Web服务」key，v1.16.0；v1.16.1 起自动附 `sig` 数字签名） |
| 气压（辅助） | `https://api.open-meteo.com/v1/forecast?…&current=pressure_msl`（高德无气压字段，v1.16.2 起异步补齐；失败静默「—」） |
| 天气（辅） | `https://api.open-meteo.com/v1/forecast?…&timezone=Asia%2FShanghai&forecast_days=7` |
| 空气质量 | `https://air-quality-api.open-meteo.com/v1/air-quality?…&current=pm2_5,pm10`（仅 Open-Meteo 源时随附；高德源 AQI 显示「暂无」） |
| 城市搜索（主） | 高德 `AMap.DistrictSearch`（省/市/区县；需 key，见 §7.8） |
| 城市搜索（回退） | `https://geocoding-api.open-meteo.com/v1/search?name=&count=6&language=zh&format=json` |
| 逆地理（主） | 高德 `AMap.Geocoder.getAddress`（区县级、简体；§7.9；回调含 adcode） |
| 逆地理（回退）/ IP 定位 | `https://api.bigdatacloud.net/data/reverse-geocode-client?…&localityLanguage=zh` |
| IP 兜底 | `https://ipwho.is/` |

天气三级链（v1.16.0）：**高德（国内直连，adcode 由 `ensureAdcode()` 逆地理补齐）→ Open-Meteo → 内置快照**；高德无气压 / 日出日落 / AQI 字段——体感由 `feelsLike()` 本地推算（风寒/炎热指数，v1.16.2），气压由 `auxPressure()` 单字段请求异步补齐（失败静默「—」，v1.16.2），日出日落由 `sunTimes()` 本地天文近似（±2 分钟），AQI 显示「暂无」。定位三级链：设备定位 → IP 定位 → 内置 `DEFAULT_LOC`（默认城市，可在 `31-weather.js` 中配置）。快照角标 `离线快照(MM-DD)` 标注快照日期。

**高德 REST 数字签名（v1.16.1）**：key 安全校验方式=「数字签名」时请求须附 `sig`——参数按 key 升序 `k=v` 以 **`&` 连接** + 数字签名私钥（`__AMAP_WS_SIG_SECRET__` / `_secrets.env` 的 `AMAP_WS_SIG_SECRET`）取 MD5，由 `amapWsUrl()` 统一构造；私钥留空自动省略。内置零依赖 MD5（Joseph Myers 紧凑变体，对拍校验，钩子 `__API.md5` / `__API.amapWsUrl`，断言 W9/W10）。实测：无分隔拼接报 10007，`&` 分隔通过。

## 7. 运行时约定与交互

- **时间**：全程 `bjNow()` / `ts()`（北京时间）；渲染前把 `Date` 转 UTC 读取。
- **刷新频率**（`90-app.js` / `43-reminder.js` / `45-polish.js`）：时钟 `1000ms`（v1.9.0 由 250ms 降频，仅秒变写 DOM）、历法 `60s`、天气 `900s`、**提醒轮询 `5s`**、**天气失败巡检 `2s`**（v1.9.1 取代摘要同步 `1s`）、**弹层跟踪 `400ms`**；天气请求 11s 兜底；搜索输入防抖 `330ms`。
- **DOM 注入**："📍 使用我的位置"按钮由 `31-weather.js` 运行时 `insertBefore` 进 `#locSearch`（**不在 markup 里**）。
- **粒子**：`#fx` canvas；**不要**因 `prefers-reduced-motion` 直接 `return`（会表现为"粒子未启动"）。CSS 侧只降级过渡。

### 7.1 城市搜索（`31-weather.js`）

`↑↓` 选中（`.active`）、`Enter` 确认、`Esc` 关闭；搜索中显示"搜索中…"；`renderResults` 里重置 `resIdx`。

### 7.2 排班（`34-calendar.js`）

- **防误触门控**：`shiftOpen`（`#shiftHead` 切换）。仅"已展开 **且** `calMode==='manual'`"时可编辑。
- **手动**：点格或键盘 `Enter/Space` 循环 `早 → 晚 → 休 → 清除`（顺序 = `SHIFT_CYCLE`）。
- **键盘**：日历 `role="grid"`，roving tabindex（今日 `tabindex=0`，其余 `-1`）；方向键 `±1 / ±7` 移动，`focusCellIdle()` 重新聚焦。
- **撤销栈**：`pushUndo()` 在每次改动（手动/批量/清空）前存 `JSON.stringify(shifts)` 快照（≤20）；`#undoBtn` 或 `Ctrl/Cmd+Z`（面板展开时）触发 `doUndo()`。
- **批量**：`#sbStart/#sbEnd` + 固定班次或序列；`normalizeSeq` 把 `白→早`、`夜→晚`；预设按钮读 `.sb-presets[data-preset]`。
- **统计**：`#shiftStat` 含 早/晚/休/未排/**出勤**；`未排>0` 时给出 `#jumpUnset`（`firstUnsetDay` + `.flash` 闪烁定位）。
- ⚠️ 单元格属性顺序：`title/aria-label` 必须在 **`data-day` 之前**（`validate.js` 的正则依赖 `data-day="N">`）。

### 7.3 面板设置（`37-panels.js`）

齿轮 `#cfgToggle` → 弹层 `#cfgPop`：勾选显隐、↑↓ 列内排序；`applyPanels()` 应用（`hidden` + `appendChild` 重排 + 空列 `display:none` + `applyGridCols()` 同步栅格模板，仅桌面三栏区间）。点击外部关闭。

### 7.4 数据导入导出（`35-memo.js`）

`DATA_KEYS`（v1.10.0 起 **10 项**）合并导出为 `dashboard-backup-YYYY-MM-DD.json`（含 `app/v/exportedAt/data`，`v:2`）；导入兼容 v1/v2、写入前二次确认、校验后写回并 `location.reload()`。新增可持久化状态时**记得加进 `DATA_KEYS`**。v1.9.0 补齐了此前遗漏的 `dash_panels_v1` / `dash_fav_v1`；v1.10.0 补 `dash_theme_pack_v1`（主题包随备份迁移）；提醒字段仍挂在备忘条目内，随 `dash_memo_v1` 一起导出，**无需新增键**。

### 7.5 手写签名（`38-signature.js`，v1.3.0 起）

品牌区右侧签名块**独立成模块**：内容 / 样式 / 位置集中在文件顶部 `SIGNATURE` 对象，**换签名只改这一处**。

- `SIGNATURE.mode`：`'image'`（★当前默认：base64 签名图 + CSS mask 着色）/ `'path'`（内联矢量笔迹）/ `'text'`（文字 + 手写字体栈）。
- 换签名：改 `SIGNATURE.image`（`data:image/png;base64,…`，透明底）/ `.path` + `.viewBox` / `.text`；`show:false` 整块隐藏。`renderSignature()` 无需改。
- 着色：`image` / `path` 均用 `--sign-ink`（深色暖米白 / 浅色墨黑）；`image` 模式由 `renderSignature` 给 `.sign-img` 注入 `--sign-src`（mask 源），`.sign-img` 样式在 `11-layout.css`（`background:var(--sign-ink)` + `mask-size:contain`）。
- 容器 `#signBlock`（`20-markup.html` 品牌区内）；位置倾斜在 `11-layout.css` 的 `.sign-block`（签名高度 `68px`，右倾 5°，`≤860px` 隐藏）。
- 默认签名为文字示例；可在「签名档」中上传透明底 PNG 或输入文字自行更换。
- ⚠️ `image` 资源为 272px 高的优化 PNG（约 26 KB → base64 ~35 KB）；换图时保持透明底、高度 ≤ 300px 以控包体。

### 7.8 城市检索 / 逆地理（`39-citysearch.js`，v1.6.0 起）

- 检索入口：`searchCity(q)` → `amapSearchCity(q, cb)`（`cb(null)` = 高德不可用 → `searchCityRemote`）。
- `amapLoad(cb)`：**懒加载**高德 SDK，状态机 `0/1/2/3`；`window._AMapSecurityConfig` 必须在注入 SDK 前设置。
- `amapSearchCity`：`new AMap.DistrictSearch({subdistrict:0, extensions:'base'})`；`sub` 由 adcode 前两位经 `PROV2` 映射省名。
- `amapReverseGeo`：`new AMap.Geocoder().getAddress([lon,lat])` → `addressComponent.district`（区县），组装 `name=区县`、`sub='市 · 省'`。
- 凭证：`AMAP_KEY`/`AMAP_JSCODE` 由 `build.js` 从环境变量注入（占位符 `__AMAP_KEY__`/`__AMAP_JSCODE__`）。

### 7.9 定位与常用位置（`41-favloc.js`，v1.7.0 起）

- **区县级定位**：`reverseGeo(lat,lon,cb)` 先走 `amapReverseGeo`，失败回退 bigdatacloud（`locality`）。
- **常用位置**：存储 `dash_fav_v1=[{name,sub,lat,lon}]`；`renderFavs()` 注入 `#locFavs`（`#locSearch` 顶部）；`useFav(i)`→`setLocManual`，`addFavCurrent()` 去重收集，`delFav(i)` 移除；启动时 `90-app.js` 调 `renderFavs()`。

### 7.10 备忘定时提醒（`43-reminder.js`，v1.8.0 起）

- **数据**（挂在 `dash_memo_v1` 条目上，不另建表）：`m.remindAt` epoch ms、`m.fired`、`m.firedAt`、`m.ack`；状态机 `off → set → due → acked`。提醒随备忘一起导出，**不新增 DATA_KEYS**。
- **北京墙钟**：`bjDateOf(epoch)` / `bjEpochOf(y,mo,d,h,mi)` / `bjHM` / `bjEpochOfInput(ds,hm)`；`bjRangeMin/Max()` 限今天 ~ 3 个自然月，`bjClampDateStr()` 夹逼，按北京**日期**而非 24h 差算今天/明天。
- **渲染**：`35-memo.js` 的 `renderMemo()` 调 `memoRemindHtml(m)` 输出 `.rm` 钟按钮；`renderRemStack(force)` 渲染 `#remStack` 待确认卡片（`force` 绕过 `REM.sig` 去重）。
- **触发**：`checkReminders()` 5s 轮询，命中 `now >= remindAt && !fired && !ack && !done` → 置 `fired` 并落盘 + 重渲染 + `beep()`；`initReminder()` 启动时立即跑一次做**过期补提**（关机/关页期间漏掉的提醒）。
- **浮层**：必须点「知道了」（`m.ack=true`）才收起；超时 1 分钟记 `late`，显示"已错过 · 原定 HH:MM"并转红。
- **弹层**：`#rmPop` 含 `#rmDay0/#rmDay1` 快捷段、`#rmDate`、`#rmTime`、`#rmClear`、`#rmOk`；`openRemindPop(id, anchor)` 按锚点矩形定位（越界回退居中）、`Escape` 关闭；`applyRemind()` 对落在过去的时刻**顺延至次日同一时刻**。
- **提示音**：`beep()` 用 WebAudio 合成三连音，`unlockAudio()` 借首次 `pointerdown` 解锁；被浏览器策略拦截则静默，不阻断提醒。
- **测试钩子**：`90-app.js` 仅当 `__DASH_TEST__` 存在时暴露 `window.__API.memo()` / `remCheck`；`45-polish.js` 在其后追加 `window.__API.polish`（见 §7.11）。`test/validate.js` 据此做「过期补提 → 浮层常驻 → 确认收起」与优化层 19 项回归。
- ⚠️ `build.js` 的 `MODULES` 必须把 `43-reminder.js` 注册在 `41-favloc.js` 与 `90-app.js` 之间；**漏注册不报错但静默丢失整个提醒功能**。



### 7.11 交互与 UI 优化层（`12-polish.css` / `45-polish.js`，v1.9.0 起，v1.9.1 修订）

- **覆盖式，不改既有规则**：`12-polish.css` 在 `10/11` 之后加载，靠同特异性后置覆盖字号令牌、面板分级与弹层定位；`45-polish.js` 在 `90-app.js` 之后执行，仅通过函数包装扩展 `renderRemStack`（提醒折叠），其余能力用事件委托 / MutationObserver / 定时同步实现。
- **可整层回退**：注释 `build.js` 中 `12-polish.css` 注册与 `MODULES` 末项 `45-polish.js` 即回到 v1.8.0；`35-memo.js` 的删除分支带 `typeof polishDeleteMemo === "function"` 守卫，缺层时自动回退为直接删除。
- **新增 DOM 容器**（`20-markup.html`）：`#toastHost` / `#liveRegion` / `#alertRegion` / `#cmdPalette`（body 末尾）、`#wRetry`（天气面板内，默认 `hidden`）。**v1.9.1 已移除 `#summaryBar`。** 新增 id 全部纳入 `check_format.js` 第 ⑧ 组引用完整性检查。
- **新增存储键：无**。`DATA_KEYS` 由 7 项扩到 9 项，是把既有的 `dash_panels_v1` / `dash_fav_v1` 纳入导出，不改变存储结构。
- **快捷键**：`Ctrl+K` / `?` / `/` / `T` / `N` / `P N` / `D` / `S` / `E` / `Esc`；输入框聚焦时不劫持单键。`Ctrl+Z` 仍为排班撤销（仅排班展开时生效）。
- **测试钩子**：`window.__API.polish` = `version` `state` `deleteAt` `undoDelete` `toast` `closeToast` `cmds` `run` `help` `weatherWatch` `cmdToggle` `escape` `track` `dataKeys`。
- **依赖边界**：优化层只读既有渲染结果与其它模块的函数声明，不新增持久化状态；v1.9.1 起 `polishWeatherWatch()` 每 2 秒只切换 `#wRetry.hidden`，不写其它 DOM。
- **验收**：`validate.js` 95 项（优化层 21 项 + B2 主题接口 14 项）、`check_format.js` 12 组 / 53 子断言、浏览器冒烟 31 项（含可见文本 ≤10.5px = 0、删除按钮 opacity 0.55、面板过渡无 transform、无包态色板为基线值）。

### 7.12 主题替换接口（`46-theme-schema.js` / `47-theme-api.js`，v1.10.0 起 · 契约 `dash-theme/1`）

- **契约三件套**在 `contracts/dash-theme/1/`：`SPEC.md`（正文）/ `schema.json`（唯一真源）/ `validate.js`（执行器，`node validate.js --self-test` 23 PASS）。契约已冻结，不兼容变更一律升 `/2`。
- **纯数据**：主题包是 JSON，只声明 11 个语义色 + 可选 `palette`(14) / `fx`(8) / `shift`(6) / `signatureInk` + 受限 `decor`。字号、间距、圆角、层级、动效一律不开放。
- **运行时校验**：`46-theme-schema.js` 由 `schema.json` 生成（含 `THEME_SCHEMA_SHA256`），`47-theme-api.js` 按同错误码（E001–E060）执行；与契约执行器的 17 包对拍由 `analysis/verify-theme-parity.js` 保证。
- **派生**（`themeDerive`）：`mix/lighten/darken` 逐通道 sRGB；`--gold2=lighten(gold,.12)`；14 个 `--c-*-rgb` 缺省按契约 §4.3 派生；`--panel` 按 base 的既有 alpha 跟随 `palette.panel`（否则一级 / 二级面板会呈半套皮肤）。
- **优先级**：基础令牌 < 主题包 < 用户自定义色。`39-colors.js` 的 `COLORS_KEEP` 守卫在包激活时禁止 `removeProperty` 抹掉未自定义项。
- **回滚**：`apply` 前记录每个令牌旧值与 `data-skin`，`remove()` 精确还原；`reset()` 忽略快照直接剥离。全程不写 `style.cssText`。
- **明暗正交**：包 `base` ≠ 当前 `data-theme` 时暂停（清令牌 + 去 `data-skin` + 清装饰），切回自动恢复；`themeSync()` 由 `#themeSwitch` 点击与 `MutationObserver(data-theme)` 双路触发。
- **装饰**：`#themeDecor` 为固定定位背景层（`z-index:-1`，位于 body 背景之上、内容之下）；CSS 仅 `#themeDecor` / `.theme-decor` 前缀、禁 `@` 与尖括号；SVG 经标签/属性白名单 + `DOMParser` 净化后用 `createElementNS` 注入，不用 `innerHTML` 直灌。
- **前置注入**：`01-pretheme.html` 在首屏前按 `pack.base===eff` 应用已持久化令牌，顺序在用户色之前，避免 FOUC 与优先级颠倒。
- **测试钩子**：`window.__API.theme` = `version` `validate` `derive` `schemaSha` `state` `sync` `importFile`；对外 `window.DashTheme` 仅契约四方法。
- **改契约流程**：改 `schema.json` → `node analysis/sync-theme-schema.js` → `node build.js` → `node test/validate.js`（B2-13 核对内嵌哈希）。

### 7.13 每日寄语（`44-quote.js`，v1.15.0 起；v1.15.1 引用 + 手写体；v1.15.2 精简呈现）

> 顶部横条（topbar 与栅格之间），**纯本地计算、零网络请求、零新增存储键**。
> v1.15.1 起文案**一律引用**公有领域诗 / 词 / 古文 / 典籍 / 古歌辞 / 农谚，并逐条标出处；正文用中文手写字体栈。
> v1.15.2 起横条**只留放大的手写体正文 + 出处**，无徽章、无节气信息、无边框与底色块。

- **语境优先级** `quoteContext(info)`：节日（复用 `34-calendar.js` 的 `festival()`，含公历 + 农历）→ 节气交节当日 → 月相（农历初一 / 十五）→ 星期（周一 / 周五 / 周末）→ 月令（公历月初 / 月末）→ 当前节气所属季段（`LC.mod(term.cur.n - 2, 24)/6`）→ 日常兜底。
- **选句** `pickQuote()`：FNV-1a 哈希（日期 + 语境盐）在 `QUOTE_LIB[lib]` 组内取模，同日恒定、跨日自动更换；`season` 组另以「季 + 当前节气名」为盐，故节气交替时文案随之变化。
- **纯函数** `quoteFor(info)`：只依赖 `fullInfo`，不读当前时钟，便于无头回归构造任意日期；返回 `{kind,key,badge,lib,text,source,meta}`，`meta` = 当前节气名 + 节气内第 N 日（日界同 `33-terms.js`），`source` = 该句出处。v1.15.2 起 `badge` / `meta` **仅保留在返回值**，不再写入 DOM（Q6 跨日变化断言仍依赖）。
- **渲染** `renderQuote(info)` 只写 `#quoteText`（纯正文）/ `#quoteSrc`（「—— 出处」）与 `#dailyQuote[data-kind]`；`.dq-body` 把正文与出处包成纵向两行，保证 `#quoteText` 的 textContent 不含出处。横条无 `#quoteBadge` / `#quoteMeta` 节点，也无边框、底色与 `[data-kind]` 配色样式。由 `90-app.js` 的 `renderInfo()` 挂载，60s 历法刷新自动跨日更新。
- **文案库** `QUOTE_LIB`：`Q(正文, 出处)` 构成的引用对象数组，15 节日 + 24 节气 + 月相 / 星期 / 月令 / 四季 / 日常共 143 条，全部出自公有领域古籍与诗词，逐条标作者·篇名；现代仍在版权期内的歌词不收录。改文案只动这一处；`build.js` 的 `MODULES` 须把 `44-quote.js` 排在 `34-calendar.js` 之后、`90-app.js` 之前（依赖 `festival()` 函数声明提升）。
- **手写字体** `11-layout.css` 的 `.daily-quote` 上定义 `--font-hand`（霞鹜文楷 → 华文行楷 → 华文楷体 → 楷体 → cursive），`.dq-body` 继承；纯本地字体、零外链、零内嵌；**不要写进 `:root` 令牌**（会触碰主题契约金样）。v1.15.2 正文 24px（`--fs-d1 + 2px`）/ 出处 12px（`--fs-sm`），860px 以下正文收敛到 16px 并允许长句换行；栅格撑满量 294 / 矮屏 254。
- **测试**：`validate.js` Q1–Q18（Q2/Q3 改判节点不存在，Q17 无边框底色、Q18 字号放大）；测试钩子 `__API.quoteFor` / `__API.quote` / `__API.quoteLib`。断言禁止写死农历 / 干支 / 当前节气，节气交节日由 `LC.yearTerms(y)[20]` 动态取。

## 8. 常见调整 Recipe

- **换默认城市**：`31-weather.js` 的 `DEFAULT_LOC`。
- **天气数据源**：高德为主需在 `_secrets.env` / 环境变量设 `AMAP_WS_KEY`（**Web服务类型 key**，与 `AMAP_KEY` JS API 类型不可混用）；该 key 安全校验方式为「数字签名」时再设 `AMAP_WS_SIG_SECRET`（改为 jscode 校验则留空即可）；改映射 / 换算看 `AMAP_WMO` / `beaufortKmh` / `dirDeg`；日出日落精度调 `sunTimes()`；改数据源优先级改 `loadWeather()`。
- **改每日寄语**：文案只改 `44-quote.js` 的 `QUOTE_LIB`，**必须用 `Q(正文, 出处)` 引用公版诗文、不得自撰**；改语境优先级改 `quoteContext()`；横条外观 / 手写字体栈改 `11-layout.css` 的 `.daily-quote*` / `--font-hand`。⚠️ 横条口径为「只留正文 + 出处」，不要加回徽章、节气信息或边框底色；改字号 / 行数后需同步栅格撑满量（当前 294 / 矮屏 254）。
- **改配色/字号/圆角**：只动 `10-theme.css` 的令牌；改色后复算对比度。
- **备份快照**：改动前源码与产物放 `_backup/<日期>-<主题>/`；`check_format.js` 第 12 节限制项目文件数 ≤ 64，目录内请压成单个同名 `.zip` 归档（保留目录名、解压即用），不要留散文件顶超阈值。
- **加图标**：`20-markup.html` 加 `<symbol id="ic-xxx">` → 用 `icon('xxx')`。
- **黄历增删字段**：`32-almanac.js` 的 `renderAlmanac`（`row(k,v,cls)`）；数据不足先在 `core.js` 的 `fullInfo` 补。
- **班次体系**：`34-calendar.js` 的 `SHIFT_CYCLE`/`SHIFT_CLS` + `11-layout.css` 的 `.sc-*/.c-*`。
- **加面板/配置项**：markup 加 `data-panel` → `37-panels.js` 的 `PANEL_DEF`/`defaultPanelCfg` 同步 → 对应模块写 `renderX` → `90-app.js` 的 `renderInfo` 挂载 → 摘要条已于 v1.9.1 移除，无需再做只读映射。
- **刷新频率**：`90-app.js` 末尾三个 `setInterval`；优化层另有两个（天气失败巡检 2s / 弹层跟踪 400ms）在 `45-polish.js`。
- **换手写签名**：只改 `38-signature.js` 的 `SIGNATURE`（`path`/`image`/`text`、`viewBox`、`show`）；尺寸倾斜在 `11-layout.css` 的 `.sign-block`（签名高度默认 `68px`）。
- **改提醒规则**：`43-reminder.js`（轮询间隔、`REM_MONTHS` 可选月份、提示音、过期顺延策略）；北京墙钟换算函数也在此。
- **加节日**：`34-calendar.js` 的 `SOLAR_FEST` / `festival(m,d,lu)`。

## 9. 历法算法口径（`core.js`，已单测校验）

- 农历：1900–2100 压缩表。节气：Meeus 太阳视黄经精算 + ΔT（日期精确、时刻误差 ≤8 分钟）。
- 日干支：`(JDN + 49) % 60`（已用 `2000-01-01=戊午`、`2026-09-23=庚子` 校准）。月/年柱以十二节、立春为界。
- 建除：`(日支 − 月支) % 12`；值神起例 `start = ((月支 − 2) × 2) % 12`。
- 冲煞方位：`['南','东','北','西'][日支 % 4]`；纳音月柱用 `gzIndexOfMonth(月干,月支)/2`。
- 宜忌为「建除简断」，**非专业择日依据**。

## 10. 交付注意

- 交付后提示用户**强制刷新**（Ctrl+F5）。
- 本地 `file://` 打开时部分浏览器拦截精确定位 → 自动走 IP 定位或城市搜索；天气被拦截则回退离线快照。
- 用户状态存浏览器 `localStorage`，**不随文件传播**；跨设备迁移用备忘面板的「导出/导入」。
- **素材使用边界（2026-11-14 修订）**：许可口径由主题包 `license` 字段自行声明（非空字符串，取值不受限；许可唯一值门禁已解除）。含网络检索素材、CC0 / 公开许可素材、自建素材与风格参考及其衍生组合；`attribution` 必须留痕，IP 主题只做风格化原创，不用官方 logo / 截图 / UI 贴图 / 字体。完整条款见 `SKILL.md`「素材使用边界」。
