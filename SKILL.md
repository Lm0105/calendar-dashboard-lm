---
slug: calendar-dashboard-lm
name: calendar-dashboard-lm
displayName: 日历仪表盘
description: 生成与维护单文件「日历仪表盘」网页（实时天气 / 黄历 / 二十四节气 / 月历排班 / 备忘定时提醒 / 命令面板 / 可撤销删除 / 主题 / 天气粒子）。当用户提到 日历仪表盘、黄历面板、节气看板、月历排班、天气仪表盘，或要新建、重建、修改此类本地单页看板时触发。不适用于：日程/会议事件管理（用 calendar 技能）；仅查询某日黄历或节气（用搜索）。
version: 1.21.0
tags:
  - 仪表盘
  - 天气
  - 黄历
  - 节气
  - 排班
  - 单文件HTML
---

# 日历仪表盘（calendar-dashboard-lm）

## 概述

把一个**单文件、离线可用**的网页看板交付给用户：一屏内呈现 **实时时钟（北京时间）、每日寄语、天气、农历黄历、二十四节气、月历+排班、备忘**，深色/米黄双主题，背景随天气有粒子动效。

本技能的价值在于**模块化源码 + 一键构建**：源码按功能拆成独立文件，改哪块只动哪块，再 `node build.js` 重新拼装成单文件 HTML。**不要直接改 `dist/` 产物**——它每次构建都会被覆盖。

## 每日寄语（v1.15.0 起；v1.15.1 引用 + 手写体；v1.15.2 精简呈现）

顶部横条（topbar 与栅格之间）由 `44-quote.js` 独立维护，**纯本地计算、不联网、不新增 localStorage 键**：

- **语境优先级**：节日（公历 + 农历，复用 `34-calendar.js` 的 `festival()`）→ 节气交节当日 → 月相（初一 / 十五）→ 星期（周一 / 周五 / 周末）→ 月令（月初 / 月末）→ 当前节气所属季段 → 日常兜底。见 `quoteContext(info)`。
- **选句**：按「日期 + 语境」FNV-1a 哈希在 `QUOTE_LIB` 组内确定性取一句——同日恒定、跨日自动更换，刷新与重开结果一致。**换文案只改 `QUOTE_LIB`**，其余模块不动。⚠️ **文案不得自撰**：全部为公有领域的诗 / 词 / 古文 / 典籍 / 古歌辞 / 农谚，逐条用 `Q(正文, 出处)` 标注作者与篇名；现代仍在版权期内的歌词不收录。新增引用须核对原文用字与出处。
- **呈现**（v1.15.2 起）：横条**只保留放大的手写体正文（24px）+ 下方「—— 出处」（12px）**；无语境徽章、无节气信息、无边框与底色块。语境仍由 `quoteContext()` 决定选句，`quoteFor()` 仍返回 `badge` / `meta`（`meta` 日界口径同 `33-terms.js`），只是不再写入 DOM；`data-kind` 属性保留供扩展。`11-layout.css` 的 `--font-hand` 定义中文手写字体栈（霞鹜文楷 → 华文行楷 → 华文楷体 → 楷体 → cursive），纯本地字体、零外链零内嵌；样式不得写进 `:root` 令牌；窄屏正文降到 16px，栅格撑满量 294 / 矮屏 254。
- **挂载**：`90-app.js` 的 `renderInfo()` 调 `renderQuote(info)`，随 60s 历法刷新自动跨日更新；`build.js` 的 `MODULES` 须把 `44-quote.js` 注册在 `34-calendar.js` 之后、`90-app.js` 之前。
- **测试钩子**：`__API.quoteFor`（纯函数）/ `__API.quote` / `__API.quoteLib`；`validate.js` Q1–Q18 断言，期望值均由 `LC.fullInfo(bjTs())` 实时推导，节气交节日用 `LC.yearTerms(y)` 动态取，不写死日期。

## 你的工作方式

1. **先明确改什么**：用户要新建看板，还是要调整某个模块（换城市？改配色？改字号？加字段？改布局？）。定位到对应模块文件（见下表）。
2. **只改对应模块**：用 `file_edit` 精确修改 `src/` 下的目标文件，保持其它模块不动。**配色 / 字号 / 圆角等一切视觉令牌都在 `10-theme.css`**，组件样式只引用变量。
3. **构建**：在技能目录执行 `node build.js` → 生成 `dist/calendar-dashboard.html`。
4. **校验（双脚本）**：`node test/validate.js` 功能无头回归，必须**全部 PASS**（新增 JS 行为要同步补断言）；`node test/check_format.js` 交付物**格式体检 + 包体自检**（结构/编码/语法/自包含/id 与图标引用/**敏感串扫描/规模限制**），同样须全绿。
5. **交付**：把 `dist/calendar-dashboard.html` 通过 `provide_file` 给用户，并提示**强制刷新（Ctrl+F5）**排除缓存。
6. **涉及配色/结构等改动时**，若用户偏好不确定，先按其审美给推荐默认值再动手。

## 模块地图（`src/`）

| 文件 | 职责 | 常见调整 |
|------|------|----------|
| `00-common.js` | 共享工具（`$`/`store`/`bjNow`/`qsa`/`icon()`/`LAST`） | 新增全局工具 |
| `01-pretheme.html` | 首屏前预设主题（防闪烁内联脚本） | 极少改 |
| `10-theme.css` | **主题令牌 + 设计令牌**：深色 / 米黄 + 字号·间距·圆角·语义色 | ★改配色/字号/圆角只动这里 |
| `11-layout.css` | 布局与各组件样式 · **含自适应断点** | 改版式、面板外观、响应式断点 |
| `12-polish.css` | **v1.9.1 视觉优化层**（层级 / 字号 / 弹层 / 减少动效 / 天气重试），覆盖式 | 改优化后外观；整层可注释回退 |
| `20-markup.html` | 页面骨架（**SVG 图标 sprite** + 顶栏 + 三栏 + canvas） | 加/删面板、改静态文案、加图标 |
| `core.js` | **历法核心**（农历/干支/节气/黄历算法） | 算法层，可 `node` 单测 |
| `30-fx.js` | 背景粒子（雨/雪/雾/云/晴/雷） | 粒子密度、配色 |
| `31-weather.js` | 天气 + 定位 + 城市搜索（键盘导航） | 换城市、改数据源 |
| `32-almanac.js` | 黄历渲染（顶栏日期 + 农历/干支/宜忌） | 黄历显示字段 |
| `33-terms.js` | 节气/时辰/月相/倒计时 | 节气卡片字段 |
| `34-calendar.js` | 月历 + 排班（手动/批量/防误触/**撤销**/**键盘**） | 班次体系、排班规则 |
| `35-memo.js` | 备忘（**日期分组折叠 · 进度备注 · 子任务 · 每日重复 · 置顶拖拽 · 搜索过滤 · 完成统计**） + **数据导入导出** | 备忘功能 |
| `36-theme.js` | 主题切换（浅/深/系统） | 主题逻辑 |
| `37-panels.js` | **面板设置**（显隐 + 列内排序，持久化） | 面板配置项 |
| `39-citysearch.js` | 城市检索 + 逆地理（高德 JS API，省/市/区县）+ 回退（§7.8/7.9） | 换检索源、结果字段 |
| `41-favloc.js` | 常用位置（预选地快切 + 收藏/移除） | 常用位置逻辑（§7.9） |
| `43-reminder.js` | **备忘定时提醒**（钟按钮 / 时间弹层 / 到点浮层 / 过期补提） | 提醒规则、提示音、可选日期范围（§7.10） |
| `44-quote.js` | **每日寄语**（顶部横条 · 日期 / 节气 / 节日自适应） | 改文案 → `QUOTE_LIB`；改语境优先级 → `quoteContext()` |
| `90-app.js` | 编排与启动（刷新频率、初始化顺序） | 新增模块挂载、刷新频率 |
| `45-polish.js` | **v1.9.1 交互增强层**（撤销 / 快捷键 / 命令面板 / 焦点 / 天气失败巡检） | 交互规则；须拼在 `90-app.js` 之后 |
| `46-theme-schema.js` | **契约白名单**（`dash-theme/1`，由 `contracts/dash-theme/1/schema.json` 生成） | ⚠ 勿手改；改契约后重跑 `analysis/sync-theme-schema.js` |
| `47-theme-api.js` | **主题替换接口**（`DashTheme.apply/list/remove/reset` + 运行时校验/派生/回滚/装饰净化） | 主题加载协议、派生表、回滚逻辑（§7.12） |

> 应用脚本（`00`~`90`）被拼进**同一个 IIFE**，共享作用域、函数声明可跨文件调用；因此**保持 `build.js` 里的拼接顺序**，新增模块文件按需插入并在 `MODULES` 注册。

## 城市检索与定位（v1.6.0 / v1.7.0 起）

顶栏天气「切换地点 → 搜索」支持**省/市/区县三级**，中文、拼音、首字母均可命中；**当前定位也精确到区县**。

- **城市检索**（`39-citysearch.js`）：高德 JS API `AMap.DistrictSearch`，**懒加载**（首次搜索才注入 SDK）。结果统一 `{name, sub, lat, lon}`。
- **区县级定位**：设备定位后经 `AMap.Geocoder`（`amapReverseGeo`，简体）反查，名称取**区县**、副标题「市 · 省」。
- **回退**：高德不可用（离线 / 鉴权失败 / key 未配置）时，检索回退 open-meteo、逆地理回退 bigdatacloud（`locality`，可能为繁体）；看板不会硬崩。
- **常用位置**（`41-favloc.js`）：`切换地点` 面板顶部列出预选地，点击即切换（等同手选并持久化）；「＋ 收藏当前」收集当前地点，`×` 移除；存储键 `dash_fav_v1`。默认仍显示**当前定位**天气；点「📍 使用我的位置」随时回到定位。
- **凭证注入**：源码 `39-citysearch.js` 只写占位符 `__AMAP_KEY__` / `__AMAP_JSCODE__`，真实值由 `build.js` 从环境变量 `AMAP_KEY` / `AMAP_SECURITY_CODE` 注入（v1.16.0 起也支持项目根 `_secrets.env` 本地凭证文件，环境变量优先）；未注入 → 自动禁用并回退。**源码与发布副本不落明文 key。**
- ⚠️ 高德 JS API 校验 key 的「域名白名单」；`file://` 打开可能被拒 → 走回退源。

## 天气数据源（v1.16.0 起；v1.16.1 接入数字签名）

三级链：**高德（国内直连，需「Web服务」key）→ Open-Meteo（境外，免 key，字段全）→ 内置快照**；高德不可用或未注入 WS key 时行为与旧版一致。

- **高德天气**（`31-weather.js`）：`amapWeather()` 调 `restapi.amap.com` 实况 + 3 日预报，city 用 **adcode**（由 `ensureAdcode()` 经 JS API 逆地理补齐并持久化）；中文天气现象经 `AMAP_WMO`/`amapCode()` 映射 WMO 码（图标与粒子共用），蒲福风级经 `beaufortKmh()` 换 km/h，风向文字经 `dirDeg()` 换角度，**体感经 `feelsLike()` 本地推算**（风寒/炎热指数，v1.16.2）；**无气压 / 日出日落 / AQI 字段**——气压由 `auxPressure()` 的 Open-Meteo 单字段请求异步补齐（失败静默「—」，v1.16.2），日出日落由 `sunTimes()` 本地天文近似（±2 分钟），AQI 无源显示「暂无」。
- **凭证**：WS key 占位符 `__AMAP_WS_KEY__`（环境变量 / `_secrets.env` 的 `AMAP_WS_KEY`）；**「Web服务」与「Web端(JS API)」是两类 key 不可混用**（REST 接口用 JS API key 报 `USERKEY_PLAT_NOMATCH`）。
- **数字签名**（v1.16.1）：key 安全校验方式=「数字签名」时，REST 请求须附 `sig`——参数按 key 升序 `k=v` 以 **`&` 连接** + 数字签名私钥取 MD5（实测无分隔拼接报 10007）。`amapWsUrl()` 负责签名，私钥占位符 `__AMAP_WS_SIG_SECRET__`（`_secrets.env` 的 `AMAP_WS_SIG_SECRET`），留空自动省略 `sig`；内置零依赖 MD5（Joseph Myers 变体，与标准实现对拍），测试钩子 `__API.md5` / `__API.amapWsUrl`。
- **快照口径**：`FALLBACK` 角标显示 `离线快照(MM-DD) · 更新 HH:MM`，快照为静态数据不随日期更新。

## 设计令牌与图标（v1.2.0 起）

- **令牌**：`10-theme.css` 定义字号(`--fs-*`)、间距(`--sp-*`)、圆角(`--r-*`)、层级(`--elev-*`)与语义色(`--good/--bad/--warn/--info/--sh-*`)。**组件里禁止再写死颜色/字号/圆角**。
- **对比度**：浅色 `--dim2` 已按 WCAG AA(≥4.5:1) 校准；改色后用脚本复算，不要凭感觉。
- **图标**：统一内联 SVG —— sprite 在 `20-markup.html`（`<symbol id="ic-*">`），JS 用 `icon('name')` 生成（`00-common.js`）。新增图标 = 加一个 `<symbol>`；标记形状（初一/节气/节日）用 `.mark.*` CSS 形状，不用字形字符。
- **可替换主题色板（v1.9.2 B1 令牌化收口）**：`10-theme.css` 的 `:root` 新增 14 个 `--c-*-rgb` 组件色板与 8 个 `--fx-*-rgb` 粒子色板（粒子色板在 `html[data-theme="light"]` 另有一套浅色值）。组件层**一律写 `rgba(var(--c-*-rgb), α)`**，alpha 留在组件侧；`11-layout.css` / `12-polish.css` / `10-theme.css` 浅色补丁区共 91 处硬编码色已全部收敛，改造前后 dark/light 各 208 个计算色值逐项一致。`30-fx.js` 的 Canvas 颜色经 `getComputedStyle` 读取 `--fx-*-rgb`（`FX.palette()`），无 CSSOM 时回退到内置常量——**该常量仅用于无头回归环境，不要当配色入口改**。
  - 换整站配色 = 覆盖 `--c-gold-rgb` / `--c-blue-rgb` / `--c-teal-rgb` / `--c-red-rgb` / `--c-warm-rgb` / `--c-teal-deep-rgb` 等令牌，无需改任何组件规则；`--c-warm-rgb` / `--c-teal-deep-rgb` 是浅色补丁专用固定值。
  - **B2 主题替换接口（`DashTheme.apply/list/remove/reset`）与独立生成器 Skill 尚未实施**，本版只提供令牌入口；生成器与本技能互不依赖，主题包须为纯数据。
- **班次渲染（v1.2.2 A 案）**：班次**只由左上角「描边徽章」表达**——`.sh-badge` 透明底 + `1px solid var(--sc-ink)` + 同色文字，无投影。**不要再用整格底色/边框表示班次**（与徽章双重编码，会形成"色块墙"和上下半月视觉断层）。所以：
  - 实色 `--sh-*` 仅用于按钮实底、图例点等需要"实心"的地方（配深色文字）；
  - 文本/描边类场景一律用 `--sh-*-ink`。**浅色主题的 ink 是独立值**（`#7d5109/#4a4fc4/#3f5464`，≥4.5:1）——实色 `#e6a94c` 在米底上只有 **1.7:1**，直接拿实色当文字色会不可读。
  - `.cal-cell.c-zao/c-wan/c-xiu` 类仍保留在 DOM（语义标记），但**不再有样式规则**。

## 手写签名块（v1.3.0 起）

品牌区右侧的「手写签名」是**独立模块** `38-signature.js`——签名内容与样式全部集中在文件顶部的 `SIGNATURE` 配置对象里，**换签名只改这一处**，其它模块一律不动。

- **三种模式**：`'image'`（★当前默认：内嵌 base64 签名图 + CSS mask 着色，完整保留原图 alpha/飞白，随主题换色）、`'path'`（内联矢量笔迹，任意缩放清晰，需自备 SVG path）、`'text'`（文字 + 手写字体栈，最省事但观感取决于本机字体）。
- **换签名** = 改 `SIGNATURE.image`（透明底 PNG 转 base64）/ `SIGNATURE.path` + `viewBox` / `SIGNATURE.text`；`show:false` 可整块隐藏。渲染入口 `renderSignature()` 无需改动。
- **着色**：`image` / `path` 模式都用令牌 `--sign-ink` 上色（深色主题暖米白 / 浅色主题墨黑），随主题自动切换，无需重渲染。
- **尺寸 / 位置**在 `11-layout.css` 的 `.sign-block`（签名高度 `68px`，右倾 5°）；`≤860px` 单栏时自动隐藏。
- 默认签名为文字示例；可在「签名档」中上传透明底 PNG 或输入文字自行更换。

## 本地个性化（v1.5.0 起）

两项纯本地个性化，配置存浏览器 localStorage，离线可用：

- **主题配色**（`39-colors.js`）：顶栏齿轮 →「主题配色」区。开放 6 个锚色（主色/背景/面板底/正文/信息色/辅助色），浅·深各存一份；**只覆盖用户改过的项**，未改项沿用 `10-theme.css` 原始令牌，派生项（gold2/bg2/dim/dim2）由锚色算出。含 WCAG 对比度提示。数据键 `dash_colors_v1`。
- **签名档**（`40-signature-edit.js`）：点击顶栏手写签名块 → 弹层。支持上传透明底 PNG / 输入文字，可保存多档并切换、恢复默认；`activeSignatureCfg()` 覆盖 `38-signature.js` 的内置 `SIGNATURE`（返回 null 时回退默认）。数据键 `dash_signature_v1`。
- 两者均已纳入「数据导出/导入」（`35-memo.js` 的 `DATA_KEYS`），可一键备份/迁移整套个性化。

## 备忘按日期分组折叠（v1.18.0 起）

`35-memo.js` 将备忘按**创建日期（北京时间）**分组归纳渲染：

- **分组依据**：新条目写入 `ct`（epoch ms）；历史数据从 `id` 前 13 位还原，还原不出则归「更早」组。`memoDayKey` / `memoDayLabel` / `memoCt` 纯函数。
- **组头**：「X月X日 · 今天/昨天/前天」（跨年 `YYYY/M/D`），尾部「未完成/总数」计数；点击（或 Enter / Space）折叠展开，箭头 ▾ 旋转指示。
- **折叠状态**：持久化在 `dash_memo_fold_v1`（仅 UI 态，**不进** `DATA_KEYS` 导出）；默认全展开。`dash_memo_v1` 结构未变，导入导出完全兼容。
- 改组头样式只动 `11-layout.css` 的 `.memo-date` 块；条目 HTML 结构与 v1.17 前一致。

## 备忘进度备注（v1.19.0 起）

`35-memo.js` 为每条备忘提供可选 `note` 字段（≤60 字，随 `dash_memo_v1` 持久化，导入导出兼容）：

- **交互**：条目右侧 ✎ 按钮（`.nt`）或点已显示的 `.memo-note` 文字 → 行内编辑器（`#noteInput` + 存 / 清按钮）；回车存、Esc 取消；同一时刻仅一条编辑态（`memoNoteEdit` 变量）。
- **呈现**：备注金色小字（`✎ ` 前缀）显示于正文下方；已完成条目划线置灰。
- **注意**：`noteInput` 是动态 id，JS 侧须用 `document.getElementById` 而非 `$()`（check_format.js 第 8 节会拦 `$()` 引用不存在的标记 id）。
- **联动**：`43-reminder.js` 的提醒功能不受影响；删除条目时 `note` 随条目一并删除。

## 备忘全功能（v1.18.0–v1.21.0）

`35-memo.js` 备忘条目字段（全部可选、向后兼容，导入导出免迁移）：`ct`（创建时间）/ `note`（进度备注 ≤60 字）/ `subs:[{id,text,done}]`（子任务）/ `repeat:'daily'`（每日重复）/ `pin`（置顶）/ `doneAt`（完成时刻，重复复位与统计的数据源）。

- **分组折叠**：按创建日（北京时间）分组，`memoDayKey/memoDayLabel/memoCt` 纯函数；组头「X月X日 · 今天/昨天/前天」，折叠态存 `dash_memo_fold_v1`（仅 UI 态，不入导出）。置顶项归「📌 置顶」组（组键 `@pin`）置首。
- **主按键操作行（v1.21.0）**：条目主行 = 勾选 + 正文 + 小钟 + **⋯**；置顶/子任务/备注/每日/删除全部在 ⋯ 展开的文字操作行内（`.memo-ops`，带状态高亮），同刻仅一条展开（`memoMenuId` + `memoTool`）。备注显示为只读 `.memo-note-tx`，编辑一律走操作行；动态 id `#noteInput`/`#subInput` 在 JS 侧须用 `document.getElementById` 而非 `$()`（check_format §8 拦截）。
- **每日重复**：勾选记 `doneAt`，跨日自动复位（`bjDayDiff(doneAt)<0`，注意该函数「0=今天 1=明天」、过去为负）；renderMemo 即时复位 + 60s 兜底轮询（兼跨日组头标签刷新）。
- **搜索过滤（v1.21.0 起 UI 撤下）**：逻辑保留为预留接口 `memoSetFilter(q, openOnly)`（`__API` 暴露）；恢复 UI 时在 memo-add 与 memo-list 间补 `.memo-filter` 行即可。
- **滚动模式（v1.21.0）**：列表 grow 上限 420px，超出滚动。
- **统计**：「今日完成 / 本周完成（周一为始）」，基于 `doneAt` + 北京时区计算。
- **拖拽**：条目 `draggable` + HTML5 DnD 重排 `memos` 数组即持久化；无头测试无法模拟 DnD，仅静态断言。

## 备忘定时提醒（v1.8.0 起）

`43-reminder.js` 让每条备忘可挂一个**一次性提醒时间点**，数据直接挂在备忘条目上（不另建表）：

- **数据契约**：`m.remindAt`（真实 epoch ms）、`m.fired`（已触发）、`m.ack`（已确认）；随 `dash_memo_v1` 一起落盘与导出，**无需新增存储键**。
- **时间口径**：一律北京墙钟，与 `bjNow()` 一致；`YYYY-MM-DD` + `HH:MM` 经 `bjEpochOfInput` 转 epoch；可选范围为今天起 3 个自然月内。
- **交互**：备忘条目右侧钟形按钮（`icon('bell')`）→ 弹层 `#rmPop`（今天/明天快捷段 + 日期 + 时刻）；到点后右上角 `#remStack` 浮层常驻，**必须手动点「知道了」才消失**，避免错过。
- **触发**：`90-app.js` 启动时调 `initReminder()` → 立即 `checkReminders()` 做**过期补提**（关机/关页期间漏掉的提醒），随后 5s 轮询；到点播 WebAudio 合成提示音（零外部资源，被浏览器策略拦截则静默）。
- **状态机**：`off → set → due → acked`；`fired` 落盘避免刷新后重复响；`done` 的备忘不再提醒。
- ⚠️ 该模块与 `35-memo.js` **双向调用**（`renderMemo` 调 `memoRemindHtml`，事件处理调 `openRemindPop` / `renderRemStack`），依赖同一 IIFE 内函数声明提升。`build.js` 的 `MODULES` 必须注册 `43-reminder.js`，且位于 `41-favloc.js` 与 `90-app.js` 之间；**漏注册不会报错，但会静默丢失整个提醒功能**——`test/validate.js` 的「备忘定时提醒」组断言专用于拦截此回归。

## 显示口径（v1.4.0 起）

- **节气「按天归属」**：当前节气以「日」为界——节气当天 0 点起即显示该节气名（如寒露 10/8 14:28 交节，10/8 全天显示「寒露」）。实现见 `core.js` 的 `termAround`（比较基准取 `Math.floor(ts/86400000)`）；节气进度条同口径（`33-terms.js`）。
- **命理柱严格按交节时刻**：月柱 / 年柱仍以精确交节时刻为界（`monthZhiIndex` / `ganZhiYearNum` 不变）。故交节当天可能出现「节气名已换、月柱未换」，此为刻意设计。
- **月历「跟随当前月」**：日历视图默认显示当前真实月份（`34-calendar.js` 的 `followToday`）；跨月自动跟随，手动翻页为临时浏览，点「今天」恢复跟随。

## 布局 / 交互 / 可访问性

- **自适应（桌面优先，不做手机适配）**：宽屏三栏 → `≤1280px` 微调 → `≤1120px` 两栏（节气横贯）→ `≤860px` 单栏；高度用 `min-height:calc(100dvh - 190px)` 撑满，`.panel.grow` 让三栏底部对齐。新增"可生长"面板需在 markup 加 `grow` 并在 CSS 补内部填充。
- **可访问性**：日历 `role="grid"` + roving tabindex（方向键移动、Enter/Space 切换班次）；统一 `:focus-visible` 焦点环；搜索支持 `↑↓ / Enter / Esc`。
- **撤销**：排班改动（手动/批量/清空）均可撤销，最多 20 步，按钮或 `Ctrl/Cmd+Z`（面板展开时）。
- **面板配置**：顶栏齿轮 → 勾选显隐、↑↓ 列内排序，持久化到 `dash_panels_v1`。
- ⚠️ `11-layout.css` 有 `[hidden]{display:none !important}`：用于覆盖 `.panel.grow` 的 `display:flex`，勿删。

## 构建与校验

```bash
cd <skill_dir>
node build.js              # 拼装 → dist/calendar-dashboard.html
# 可选：注入高德凭证（未注入则自动禁用高德检索并回退，看板不硬崩）
AMAP_KEY=xxx AMAP_SECURITY_CODE=yyy node build.js
node test/validate.js      # 功能无头回归，须全部 PASS（当前 95 项：提醒 7 + 优化层 21 + B2 14）
node test/check_format.js  # 格式体检 + 包体自检，须全部 PASS（12 组 / 53 子断言）
```

**`validate.js` 铁律**：断言**禁止写死随日历变化的值**（农历、干支、当前节气）——期望值须由 `LC.fullInfo(Date.now())` 实时推导，与 DOM 比对。否则日期一变就假失败（曾因写死"八月十三"，09-24 当天即 FAIL）。pattern: `test:date-coupled-assertion`

**`check_format.js` 12 组**：①编码 ②文档头 ③自包含 ④标签配对 ⑤脚本语法 ⑥样式括号 ⑦残留占位 ⑧id 完整性 ⑨SVG 引用 ⑩交付形态 ⑪**敏感串扫描** ⑫**包体规模**。口径要点：
- 残留 / id 检查只在**剥离 `<script>`/`<style>` 后的标记文本**中进行——CSS `@keyframes{…{…}}`、JS `}catch(e){}}` 属合法嵌套，不视为残留。
- `<use href="#ic-x">` 分两类：静态引用须命中 sprite；`icon('moon'+idx)` 这类**动态拼接**只校验同前缀 sprite 系列（`ic-moon0~7`）。
- ⑪ 敏感串模式**用片段拼接构造**（避免脚本自命中），并跳过脚本自身与平台软链；覆盖 `sk-*/skh_*/AKIA*/ghp_*/xox*/私钥头/硬编码凭据赋值`。
- ⑫ 规模阈值：文件数 ≤64、单文件 ≤1MB、总体积 ≤10MB。**本地文件数与 SkillHub 返回的 `fileCount` 口径一致**（实测均为 22），可用于发布前预判。
- 输出含 INFO 项（文件权限、体积行数、扫描范围），不参与 PASS/FAIL。

**版本基线（v1.10.0）**：源码以桌面在用版 v1.8.0 为功能基底（含 `43-reminder.js`），叠加可整层回退的交互/UI 优化层与主题替换接口。两类内容**刻意不入库**，以保证源码可发布、可重建：

| 项 | 桌面在用版 | 本工程 | 恢复方式 |
| --- | --- | --- | --- |
| 手写签名 | 内嵌个人 PNG / 矢量笔迹 | `38-signature.js` 保留通用文字默认 | 顶栏「签名档」上传，或改 `SIGNATURE`；个人资产另行保全，不随技能包发布 |
| 高德凭证 | 构建时注入的明文 | `39-citysearch.js` 保留 `__AMAP_KEY__` / `__AMAP_JSCODE__` 占位符 | 构建时设 `AMAP_KEY` / `AMAP_SECURITY_CODE` 环境变量 |

未注入凭证时高德检索/逆地理自动禁用并回退 open-meteo + bigdatacloud。**源码与发布副本不落明文 key**（`check_format.js` 第 ⑪ 组门禁）。


## 交互与 UI 优化层（v1.9.0 起，v1.9.1 移除摘要条）

在 v1.8.0 功能基底上叠加两个**可整层回退**的模块：`12-polish.css`（视觉 / 无障碍）与 `45-polish.js`（交互）。注释掉 `build.js` 中该 CSS 注册与 `MODULES` 末项，即回到 v1.8.0 外观与交互。

| 能力 | 说明 |
| --- | --- |
| ~~今日摘要条~~ | **v1.9.1 按用户反馈移除**：DOM / 样式 / `polishSyncSummary()` 1s 轮询全部删除；原附带的「天气失败重试」迁入天气面板 `#wRetry`（默认隐藏） |
| 删除可撤销 | 备忘删除改为「Toast + 撤销」，与排班 20 步撤销统一心智模型；删除入口改原生 button 且常驻可见 |
| 命令面板 | `Ctrl+K` 打开，8 条命令可搜索；`?` 帮助 / `/` 搜城市 / `T` 回今天 / `N` 加备忘 / `P N` 排班 / `D` 主题 / `S` 设置 / `E` 导出 / `Esc` 关闭 |
| 弹层一致性 | 设置 / 签名弹层统一 `fixed` + `aria-modal` + 焦点陷阱 + Esc 还原；提醒浮层移至右下并设 3 条上限 + 折叠 |
| 可访问性 | 可见辅助文本 ≥11px、触控目标 ≥24px、减少动效下停用无限动画与粒子、统一 1 polite + 1 assertive live region |
| 全量导出 | `DATA_KEYS` 补 `dash_panels_v1` / `dash_fav_v1`，导出升 `v:2`、文件名带日期、导入前二次确认 |

**工程约束**：`45-polish.js` 必须拼在 `90-app.js` 之后（启动完成后才可安全包装 `renderRemStack`）；所有高级 DOM API 均做能力检测，`validate.js` 的极简模拟 DOM 下整层静默降级。回归断言 **95 项**（含优化层 21 项、B2 主题接口 14 项，覆盖「删除 → 撤销」「命令面板开合」「apply → 暂停 → 恢复 → remove」真实链路），另有真实浏览器冒烟 31 项。

## 主题替换接口（v1.10.0 起 · 契约 `dash-theme/1`）

主题包是**纯数据**（JSON），不是 CSS 也不是代码；仪表盘只负责校验 → 派生 → 注入 → 回滚。契约正文 `contracts/dash-theme/1/SPEC.md`，`schema.json` 是唯一真源，`validate.js` 是执行器。

| 方法 | 语义 |
| --- | --- |
| `DashTheme.apply(pack)` | 校验 + 对比度复算 → 派生令牌 → 原子写入 → 持久化；返回 `{ok, errors, warnings, applied}` |
| `DashTheme.list()` | 当前已应用包（0 或 1 项，含 `suspended`） |
| `DashTheme.remove()` | 按应用前快照精确还原（不是 `cssText=''`） |
| `DashTheme.reset()` | 无视快照，剥离接口写过的全部令牌 |

- **入口**：顶栏齿轮 → 「主题包」→ 导入 JSON / 卸载；`dash_theme_pack_v1` 已纳入 `DATA_KEYS`，随导出备份迁移。
- **优先级**：基础令牌 < 主题包 < 用户自定义配色（`39-colors.js` 的 `COLORS_KEEP` 守卫保证未自定义项不被清掉）。
- **明暗正交**：`data-theme` 管明暗、`data-skin` 管皮肤；包 `base` 与当前明暗不一致时**暂停**（不跨 base 混用），切回自动恢复。
- **失败即回滚**：校验或对比度不达标时不写 DOM、不写 `localStorage`，设置区显示首个错误码（`E0xx`）。
- **装饰**：`decor.css` 只接受 `#themeDecor` / `.theme-decor` 前缀、禁 `@` 规则与尖括号；`decor.svg` 走标签/属性白名单净化后注入，全程无网络请求。
- **体积**：单包 ≤64 KB；`dist/` 仍为单文件，主题包不作侧车文件分发。

⚠ `46-theme-schema.js` 由契约生成，**不要手改**：改 `schema.json` 后重跑 `node analysis/sync-theme-schema.js`；`validate.js` 的 B2-13 断言会比对内嵌哈希与契约文件，不一致即 FAIL。

详细调整手册、数据结构、外部接口见 `references/modules.md`——**动手改之前先读它**。

## 工作流示例

**示例 A · 新建一份看板**
> 用户：「给我做一个日历仪表盘」
1. 读 `references/modules.md`，确认默认项（城市/主题/字段）。
2. `31-weather.js` 改 `DEFAULT_LOC` 为用户所在城市。
3. `node build.js` → `node test/validate.js` + `node test/check_format.js`（全绿）。
4. `provide_file dist/calendar-dashboard.html` + 提示强制刷新。

**示例 B · 调整既有看板**
> 用户：「浅色换成护眼绿」「把班次加一个『中班』」
1. 定位模块：配色 → `10-theme.css`；班次 → `34-calendar.js` 的 `SHIFT_CYCLE`/`SHIFT_CLS`，再在 `10-theme.css` 补该班次的 `--sh-*` 与 `--sh-*-ink`（浅色主题的 ink 须单独校准 ≥4.5:1）。
2. 只改对应文件 → `node build.js` → `node test/validate.js`。
3. 交付 `dist/` 产物。**切忌直接改 `dist/`**。

**示例 C · 调整布局 / 交互**
> 用户：「三栏在窄一点时挤在一起」「加一个撤销」「面板能隐藏吗」
1. 布局 → `11-layout.css`（断点、`.grid`、`.panel.grow`）；交互 → 对应模块（撤销在 `34-calendar.js`）。
2. 需要时在 `20-markup.html` 加/移 `grow`、`col-*`、`data-panel` 标记类。
3. `node build.js` → `node test/validate.js`（**新行为要补断言**）→ 交付。

**示例 D · 替换手写签名**
> 用户：「换成我的签名」「换个名字」「签名再斜一点 / 放大 / 藏起来」
1. 内容 → 只改 `38-signature.js` 顶部 `SIGNATURE`（`path`/`image`/`text`，及 `viewBox`、`show`）；尺寸/位置/倾斜 → `11-layout.css` 的 `.sign-block`（签名高度默认 `68px`）。
2. `node build.js` → `node test/validate.js` → 交付。**其它模块不必动**。

## 边界

- 本技能只产出**本地单文件看板**；不涉及日程/会议事件管理（那是 `calendar` 技能）。
- 布局按**桌面优先**设计，不做手机端适配；极窄窗口仅做单栏优雅降级。
- 天气/定位需联网；天气走**三级数据源**（高德 → Open-Meteo → 内置快照，v1.16.0），定位与检索走高德 JS API（可回退）；其余模块完全离线可用。
- 用户的班次、备忘、主题、地点、面板配置存在浏览器 `localStorage`，不随文件传播；备忘面板提供「导出/导入」JSON 迁移。

## 素材使用边界（2026-11-14 修订）

> 许可口径由主题包 `license` 字段自行声明；素材来源须留痕、IP 主题须风格化原创。

本条为素材来源与 IP 合规约束，适用于本技能及其衍生的主题生成器、主题包与全部产物；许可唯一值门禁已于 2026-11-14 解除。

| 项 | 口径 |
| --- | --- |
| 覆盖范围 | 网络检索所得素材、CC0 / 公开许可素材、自建素材（纯 CSS、内联 SVG、生成纹理）、风格参考，以及上述素材的任何衍生组合；含图像、字体、纹理、SVG、HUD 图形与主题包内嵌资产 |
| 来源合规 | 网络检索所得素材、CC0 / 公开许可素材、自建素材及其衍生组合均可在 `attribution` 留痕后使用（2026-11-14 解除第三方素材门禁）；网络检索须避免直接搬运官方素材，IP 主题一律做**风格化原创**，不使用官方 logo、游戏截图、UI 贴图或官方字体 |
| 契约要求 | 主题包 `dash-theme/1–/4` 须含 `license` 字段（非空字符串），取值由产出方自行声明；生成器与打包脚本不再做许可值准入校验 |

合规取向参考（2026-11-12 公开页面核查，非法律意见）：CCP《内容创作用户条款》允许非商业使用官方素材并附免责声明；《EA 内容政策》不鼓励在网站上使用其标志或游戏美术。上述为素材来源合规提示；许可口径不再由本项目统一限定，若对外分发须由产出方自行按目标渠道复核。
