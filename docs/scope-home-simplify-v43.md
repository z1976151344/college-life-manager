# 范围分析：v43 首页简化（home-simplify-pwa-v43）

- 基线：`main@6e1b7b5`，分支 `feat/home-simplify-pwa-v43`，单文件 `index.html`（8561 行）
- Service Worker：`service-worker.js` v42（`CACHE_NAME = "college-life-manager-v42"`，预缓存 `./index.html`）
- 性质：只做分析与草案。本文件不改代码；实施时只改 `index.html`（+ SW 版本号，见 §7 未决问题 6）
- Gemini 草案原文：`/tmp/gemini-v43-draft.md`（模型 `gemini-3.5-flash-lite`，经 `~/workspace/gemini/run-cli.py`，2026-12-03 00:00 调用，interaction id `v1_ChdGTEVRYTlYX0M2ejgtc0FQODRXNnFRaxIXRkxFUWE5WF9DNno4LXNBUDg0VzZxUWs`）

---

## 0. 硬约束（实施红线，全部已核实）

| 不得动 | 位置 | 核实 |
|---|---|---|
| `fundDelta()` | 3988–4007 行 | 五种流水类型分发，储备/生活费双向记账 |
| `settleFunds()` | 4008–4045 行起 | 返回 `reserveBalance / ordinaryAvailable / monthOrdinaryTransfers` 等；`renderDisposableFunds`、`buildMonthForecast`、`calculateStatistics` 均依赖它 |
| `reservePage` 整页 | 3314 行起 | 储备余额/目标/累计存入/取出展示（3324 行 `fund-breakdown`）+ 资金操作区 |
| 4 个储备表单 | `reserveDepositForm` 3335、`reserveTransferForm` 3341、`reserveWithdrawForm` 3346、`reserveSpendForm` 3351 行；提交 handler 在 7698–7790 行一带（均有 `if (form)` 守卫） | 存入 / 生活费划入 / 转回生活费 / 用储备支付应急消费 |
| 20 天口径 | `getExpensesInLastDays(n)` 6833–6845 行：`shiftLocalDate(now, -(n-1))`，即 20 个连续自然日 | 不得改成“有记录的 20 天” |
| 月底预测双模型 | `buildMonthForecast` 7005–7015 行：`modelA_daily = ordinarySpent / elapsedDays`，`modelB_daily = last7OrdinarySpent / 7`，`blendedDaily = 0.6*A + 0.4*B` | 公式、权重、分母一律不动 |

---

## 1. (a) 首页应急储备展示——可删元素清单（精确行号）

位置：`homePage` 内 `disposableFundCard`（`<details class="card collapsible-card" id="disposableFundCard">`，2688 行），其 `.fund-breakdown` 容器 2690–2696 行，CSS 在 2391–2405 行（`.fund-breakdown` / `.fund-breakdown div`，深色 2456 行）。

| 行 | 元素 | 改动 |
|---|---|---|
| 2691 | 月生活费 `fundLiving` | **保留** |
| 2692 | 已记录消费 `fundSpent` | **保留** |
| 2693 | 应急储备余额 `fundReserveBalance` | **删除整行 `<div>`**（纯展示） |
| 2694 | 应急储备目标 `fundReserveTarget` | **删除整行 `<div>`**（纯展示） |
| 2695 | 应急支出预算 `fundEmergency` | **保留**（这是分类预算，不是储备余额，见 §5） |
| 2697 | `fundBasis` 文案 | **改写**（见下） |
| 2699 | `openReserveButton`「应急储备与划转」 | **保留**（唯一进入 `reservePage` 的首页入口） |

改前（2697 行）：

```html
<p class="section-caption" id="fundBasis">可支配资金只扣真实消费和实际划转。预算和储备目标都还不是已经发生的金额。</p>
```

改后建议（采纳 Gemini 的公式化写法，否决其尾句，见 §6）：

```html
<p class="section-caption" id="fundBasis">可支配资金 = 月生活费 + 本月实际划转净额 − 由生活费支付的消费。分类预算与储备目标不预先扣除。</p>
```

依据：与 4147–4148 行代码注释逐字一致（「可支配资金 = 本月生活费 + 本月实际划转净额 - 由生活费支付的消费。分类预算、储备目标都不预先扣除。储备支付的消费不重复扣生活费。」）。「未记账 ≠ 当天没消费」不放这里——`fundBasis` 讲的是资金公式，不是记账覆盖率，放这里文不对题。

### JS 引用风险清单

| 引用点 | 行 | 删 DOM 后果 | 是否需守卫 |
|---|---|---|---|
| `renderDisposableFunds` 内 `setValue("fundReserveBalance", …)` | 4296 | 无报错。`setValue` 定义在 4292 行：`var element = document.getElementById(id); if (element) element.textContent = value;`——已有空值守卫，元素不存在时静默跳过 | 不需要。两行可随手删掉做清理（Gemini 草案即此做法），也可保留，零风险 |
| `renderDisposableFunds` 内 `setValue("fundReserveTarget", …)` | 4297 | 同上 | 不需要 |
| `openReserveButton` 点击绑定 | 7810–7811 | 不删按钮则无影响；即使误删按钮，`if (openButton)` 守卫也不会报错，只会丢入口 | 不需要（但按钮必须保留，见上表） |
| `fundBasis` | 2697 | 全仓唯一引用就是这一行 HTML 本身，无 JS 读写 | 不需要 |
| `reservePage` / `reserveBalance` / `reserveTarget` 等 | 3314 行起、3324 行 | 与首页删除无关，储备页自有独立 id（`reserveBalance`、`reserveTarget`），不要混淆 | — |
| `tools-e2e-local.py` | — | E2E 不查 `fundReserveBalance` / `fundReserveTarget`（只查储备页的 `reserveBalance`，188 行）；首页 H2 检查 `disposableRemaining`（184 行）不受影响 | — |

**结论：首页储备展示删除是零 JS 风险改动。** 唯一真正要改的是文案 2697 行；`setValue` 两行删不删都行。

---

## 2. (b) 首页资金划转展示——全部位置

**首页没有独立的划转卡片/区块。**「划转」在首页只出现两处：

| 行 | 位置 | 处理 |
|---|---|---|
| 2697 | `fundBasis` 文案「…和实际划转」 | 随 §1 改写；「本月实际划转净额」是公式的一部分，**应保留**（删了公式就不对了） |
| 2699 | `openReserveButton` 文案「应急储备与划转」 | **保留**。按钮指向的 `reservePage` 内含划转表单（3341 生活费划入储备、3346 储备转回生活费），文案准确 |

其他「划转」出现处均不在首页展示层，不动：

- 3875–3876 行：储蓄划转清理注释；3994、4020 行：`fundDelta` / `settleFunds` 逻辑；4147 行：公式注释；7238 行：洞察页预测注释「资金划转与预算调整不算消费」；7721 行：划转表单提交 handler。

---

## 3. (c) 记账页「最近20天消费记录」折叠方案

### 现有结构（`recordPage`，2797 行起）

| 元素 | 行 | 说明 |
|---|---|---|
| `<section class="card" aria-labelledby="recentRecordsTitle">` | 2877–2884 | 卡片容器，无独立 id |
| `<h2 id="recentRecordsTitle">最近20天消费记录</h2>` | 2878 | 标题 |
| `<p class="section-caption" id="recentRecordsRange">` | 2880 | 摘要，由 `renderExpenseList` 写入「最近20天（起 至 止），共 N 笔。」 |
| `<div class="record-list" id="expenseList">` | 2882 | 列表容器，行由 JS 生成（`article.record-item`，含分类/日期/备注/金额/删除按钮 `data-delete-id`） |
| `renderExpenseList()` | 5607–5688 | 调 `getExpensesInLastDays(20)`（6833 行，20 连续自然日）；空态插 `p.empty-records`「最近20天暂无消费记录」 |
| 调用点 | 7605、7838 行 | 页面切换时刷新列表（删除后也经此刷新） |
| E2E 约束 | `tools-e2e-local.py` 196–199 行 | I1：`#recentRecordsTitle` 文本 ==「最近20天消费记录」；I2：`#expenseList .record-item` 数量 == 17；I3：`#recentRecordsRange` 含「共 17 笔」。其中 `txt()` 用 `textContent`（158–159 行），隐藏元素仍可读 |

### 参照实现（统计页已有，可直接复用，零新 CSS 变量）

- 样式 `.recorded-day-section-toggle`：1366–1420 行（整宽按钮、56px 最小高、focus-visible 描边、140ms chevron 旋转 `rotate(225deg)`↔`rotate(45deg)`、`[aria-expanded="false"]` 切 chevron 方向）；深色 2232–2262 行；`prefers-reduced-motion` 关过渡 2563 行；`prefers-reduced-transparency` 1623 行。
- 行为 `setupRecordedDaySection()`：6021–6036 行（`aria-expanded` + `list.hidden` 切换，`dataset.bound` 防重复绑定）。
- 懒渲染先例 `setupLast20DaysSection()`：6963–6985 行（首次展开才 `renderLast20Days()`，`data-rendered` 标记）；`setupPeriodSection()`：7519–7545 行（同款切换 + 标题文案「展开查看详细分析」/「收起详细分析」）。
- 接线：`init` 末尾 8351–8352 行调用 `setupRecordedDaySection()` / `setupStatsAnalysis()`。

### 折叠方案（定稿建议）

1. **结构**：卡片改 `<section class="card" id="recentRecordsSection">`；标题区改为 `<button class="recorded-day-section-toggle" id="recentRecordsSectionToggle" aria-expanded="false" aria-controls="recentRecordsSectionBody">`，内含标题 span（**保留 `id="recentRecordsTitle"`**，E2E I1 依赖；可用 `role="heading" aria-level="2"` 的 span，如统计页 3116 行做法）+ chevron span + 摘要 `<span class="section-caption" id="recentRecordsCollapsedSummary">`；列表包进 `<div id="recentRecordsSectionBody" hidden>`，其内保留 `<p id="recentRecordsRange">` 与 `<div id="expenseList">`。
2. **默认收起**：`aria-expanded="false"` + body `hidden`。标题摘要格式：「共 N 笔 · 合计 ¥X · 有记录 M 天」，由 `renderExpenseList` 每次渲染后同步更新（见下）。
3. **操作**：原生 `<button>`，点击 + 键盘（Enter/Space）天然可用；`aria-expanded` 与 `hidden` 同步翻转；标题文案「最近20天消费记录」/「收起最近20天消费记录」切换；动画复用现有 140ms chevron，`prefers-reduced-motion` 下自动无动画——**不新增任何 CSS**（`.recorded-day-section-toggle` 等选择器未限定统计页，全站通用）。
4. **渲染策略：不做懒渲染。** `renderExpenseList()` 保持在页面切换（7605/7838 行）时全量渲染，并在函数内追加一段同步更新 `#recentRecordsCollapsedSummary`（合计用 `formatMoney`，天数用日期去重）。理由：删除按钮依赖列表已渲染；E2E I2 要求切到记账页即有 17 行；20 天内行数有限，渲染成本可忽略。统计页 `last20` 的首次展开才渲染模式**不适用**这里（那是重型图表+表格，记账页只是行列表）。
5. **空态**：0 笔时摘要写「共 0 笔 · 合计 ¥0.00 · 有记录 0 天」，展开后仍显示现有 `empty-records` 文案不变。
6. **新增接线（必须）**：新增 `setupRecentRecordsSection()` 后，必须在 `init`（8351 行附近，与 `setupRecordedDaySection()` 并列）调用一次，否则按钮永远不绑定。**Gemini 草案漏了这一步（见 §6）。**
7. **E2E 影响**：I1、I3 要求保留 `recentRecordsTitle`、`recentRecordsRange` 两个 id 且文本口径不变；I2 要求列表切页即渲染（即第 4 点）。三者都满足则 `tools-e2e-local.py` **零改动**。

---

## 4. (d) 口径冲突文案——先讲清一个关键事实，再逐处定

### 关键发现：产品里并存两个合法的「日均」，分母不同，文案必须标注分母、不得合并

| 日均 | 定义 | 位置 | 现有标注 |
|---|---|---|---|
| 有记账日均 `averageDailySpent` | `monthSpent / recordedDayCount`（5867 行：分母是有记账天数） | 首页「本月已记录」卡片 4336 行；洞察页 4952 行 | 4952 行已正确写「有记账日均 ¥X」；4336 行只写「日均 ¥X」+「空白日期不计入消费」——表述啰嗦但**分母是对的** |
| 自然日日均 | `monthSpent / 当月已过天数`（7574–7576 行：`monthSpent / new Date().getDate()`） | 统计页本月日均卡片，标签「本月日均（按已过自然日）」（3102 行） | 3104 行「日均按本月已过的自然日计算，未记账日期按 ¥0。」——正确 |
| 预测模型 A 日均 | `ordinarySpent / elapsedDays`（7009 行） | `buildMonthForecast`，仅用于预测 | 7238 行注释已说明口径，不面向用户改文案 |

**这就是冲突的根源**：首页卡片与统计页卡片的「日均」本来就不是同一个数。统一文案 ≠ 统一数字；统一的是**解释句**——每处都要说清分母，并补一句「未记账 ≠ 当天没消费」。

### 统一建议文案（核心句）

> **未记账 ≠ 当天没消费。**

- 统计口径句（只用于分母是自然日的统计页/预测）：「未记账日期按 ¥0 统计。」
- 有记账日均句（只用于首页卡片/洞察）：「日均按有记账日期计算。」

### 逐处 改 / 不改

| 行 | 位置与现状 | 决定与改后文案 | 理由 |
|---|---|---|---|
| 2713 | 首页静态 `forecastBasis`「未记账日期不按零消费处理。」 | **改** → 「未记账 ≠ 当天没消费。」 | 静态文案只在首屏 JS 执行前闪现；无记录时谈「按 ¥0 统计」会误导（根本没有日均可算）。短句即可，细节由动态文案 4331/4336 承担。否决 Gemini 的「未记账日期按 ¥0 统计」写法 |
| 4331 | 首页动态，无记录时「未记账日期不按零消费处理；记录后再查看估算。」 | **改** → 「未记账 ≠ 当天没消费；记录后再查看估算。」 | 同上：无记录状态下「按 ¥0」无意义；只换核心句，其余不动。Gemini 对此处只有报告、无 diff，须补 |
| 4336 | 首页动态，有记录时「本月 N 个有记账日期，日均 ¥X。空白日期不计入消费。」 | **改** → 「本月 N 个有记账日期，有记账日均 ¥X。未记账 ≠ 当天没消费。」 | 只把「日均」标注为「有记账日均」（与 4952 行现有正确用法一致）、把绕口的「空白日期不计入消费」换成核心句。**否决 Gemini 的「日均按本月已过自然日计算」**——与 5867 行分母事实不符，会把文案写错 |
| 4726 | `getMonthlySummary()` 内 return「本月已记录 ¥X，分布在 N 个日期。空白日期不按零消费计算。」 | **改** → 「本月已记录 ¥X，分布在 N 个日期。未记账 ≠ 当天没消费。」 | 同 4336：只换尾句，不动金额与日期数 |
| 3077 | 统计页页头「周期分析、最近20天与月底预测按完整自然日统计，未记账日期按 ¥0 计算；各金额只统计已记录账目。」 | **不改** | 已是统一口径的基准句；再加「未记账 ≠…」会超长，页头空间不足。核心句由 3104/3187/7334 三处补 |
| 3104 | 统计页日均 caption「日均按本月已过的自然日计算，未记账日期按 ¥0。」 | **改（只追加）** → 「日均按本月已过的自然日计算，未记账日期按 ¥0。未记账 ≠ 当天没消费。」 | 分母标注本来就对，只补核心句 |
| 3187 | 统计页近 30 天 caption「下面只列出有账目的日期；上方折线图、日均和汇总按完整自然日计算，空白日期按 ¥0。」 | **改（只追加）** → 原句 + 「未记账 ≠ 当天没消费。」 | 同上 |
| 7334 | 动态 `statsCoverage`「这个范围共 N 个日历日期，其中 M 天有记录；日均按 N 个完整自然日计算，未记账日期按 ¥0。」 | **改（只追加）** → 原句 + 「未记账 ≠ 当天没消费。」 | 同上；`setAnalysisText` 写入，长度无卡片空间问题 |

---

## 5. (e) 保留确认：应急支出分类 ≠ 应急储备

| | 应急支出分类 | 应急储备 |
|---|---|---|
| 本质 | 记账分类（花出去的钱归类） | 资金池（存着的钱，`fundLedger` 流水累加） |
| 定义 | `UNEXPECTED_CATEGORY = "应急支出"`（3483 行）；子类 3493 行（突发维修/就医购药/紧急出行/补办证件/紧急损失/临时支出/其他） | `settleFunds()` 的 `reserveBalance`（4008 行起）；储备页展示 3324 行 |
| 入口 | 记账页分类按钮 2829 行；首页应急支出预算卡片 2725 行；预算设置 `unexpectedBudgetInput` 2973 行、3046 行说明「应急支出预算单独统计，不参与可消费预算公式；应急储备目标用于安全管控提示」 | 储备页四表单 3335–3351 行；首页入口按钮 2699 行 |
| 交集（唯一） | `reserveSpendForm`（3351 行）：用储备支付一笔应急消费——分类仍是「应急支出」，资金来源是储备。两者在此交汇，但**分类本身不删、表单不删** | 同左 |

**结论：§1 删除 2693/2694 行只删首页储备余额/目标的展示，不碰 2695 行应急支出预算、不碰分类按钮、不碰储备页。** 实施时 grep `应急支出` 全仓复核（3483、3493、3503、4298、4426、4788、4829、5295、5320、5575、5809–5815、6365、6598、8051、8220 行均为分类逻辑，与储备展示无关）。

---

## 6. Gemini 草案摘要与逐条核对结论

草案共 7 个 diff hunk（任务 A 1 个、D 静态 1 个、C 结构 1 个、清理 1 个、D 动态 2 个、C 逻辑 2 个）+ 一份核对报告。逐条结论：

| # | Gemini 草案点 | 核对结论 |
|---|---|---|
| A1 | 删 2693/2694 两行 | **采纳**。行号、内容与实测一致 |
| A2 | `fundBasis` 改写为「可支配资金 = 月生活费 + 本月实际划转净额 - 由生活费支付的消费。未记账 ≠ 当天没消费。」 | **部分采纳**：公式部分采纳（与 4147 行注释一致）；尾句「未记账 ≠…」**否决**——放错位置，见 §1 |
| B | 确认首页无独立划转卡片 | **采纳**。与 grep 结果一致（首页仅 2697、2699 两处） |
| C1 | 记账页卡片改折叠结构（新 id `recentRecordsSectionToggle` / `recentRecordsSectionBody` / `recentRecordsCollapsedSummary`，复用 `.recorded-day-section-toggle`） | **采纳方向，否决细节**：① hunk 上下文与实测不符——草案写 `@@ -2875` 且删的是无属性的 `<section class="card">`，实际是 2877 行带 `aria-labelledby="recentRecordsTitle"`，按草案打补丁会失败；② 草案把 `recentRecordsTitle` 改名为 `recentRecordsToggleTitle`，会**破坏 E2E I1**（`tools-e2e-local.py` 196 行）；③ 草案用内联 `style="margin-top: 12px;"` / `style="margin: 0;"`，与全仓 class 样式惯例不符，应改用现有 class 或补少量 CSS；④ 摘要格式「共 N 笔 · 合计 ¥X · 有记录 M 天」采纳 |
| C2 | `renderExpenseList` 内同步更新折叠摘要（合计 + 去重天数） | **采纳**。不懒渲染的策略正确（E2E I2、删除刷新、7605/7838 调用点都要求列表常驻渲染） |
| C3 | 新增 `setupRecentRecordsSection()`（`aria-expanded` + `hidden` 切换，`dataset.bound` 防重绑） | **否决（缺接线）**：函数本身写法正确，但草案**没有在 `init`（8351 行附近）调用它**，按钮永远不会绑定，属未完成草案。实施时必须补接线 |
| D1 | 2713 改为「未记账日期按 ¥0 统计（未记账 ≠ 当天没消费）。」 | **否决**。无记录/首屏状态谈「按 ¥0 统计」误导，见 §4 |
| D2 | 4331 只报告、无 diff | **否决（不完整）**。须按 §4 表格补改后文案 |
| D3 | 4336 改为「…日均按本月已过自然日计算（未记账日期按 ¥0…）」 | **否决（事实错误）**。`averageDailySpent = monthSpent / recordedDayCount`（5867 行），分母是有记账天数，不是已过自然日。Gemini 核对报告中「必须将分母口径收敛到自然日」的论证是它自己编造的前提，与代码不符 |
| D4 | 4726 改为「…日均按本月已过自然日计算（未记账日期按 ¥0…）」 | **否决（事实错误）**。同 D3，`getMonthlySummary()` 用的是同一 `statistics.averageDailySpent` |
| D5 | 统计页 3077/3104/3187/7334「保持现有」 | **部分否决**：3077 不改同意；3104/3187/7334 应追加核心句「未记账 ≠ 当天没消费。」（见 §4） |
| — | 草案报告其他硬伤 | ① 称 `statsCoverage` 在「3334 行」，实际 7334 行；② 称 `calculateStatistics()`「在 `buildMonthForecast` 或统计相关函数中定义」，实际定义在 5825 行，表述含糊且未实测；③ 报告含乱码「4336 行���空白日期」；④ 未核对 E2E（I1/I2/I3）与 `init` 接线 |

**核对总结论**：Gemini 草案在任务 A/B 上基本可用，在任务 C 上方向对但缺接线、错 id、错行号，在任务 D 上**分母事实判断错误**，4336/4726 两处改后文案若照抄会把正确的分母写错。**本文件 §1–§4 的定稿建议以我逐行核实的代码事实为准，Gemini 输出仅作草案参考。** 另核实：草案未动 `fundDelta` / `settleFunds`、未动 20 天自然日口径、未动 60/40 公式——三条红线均守住。

---

## 7. 未决问题

1. **2699 按钮文案**：保留「应急储备与划转」还是简化为「应急储备」？建议保留——储备页内含两张划转表单，改名会失真。等桥定。
2. **2697 改后文案长度**：建议句约 40 字，`section-caption` 在窄屏可能折 3 行，是否接受？或缩为「可支配资金 = 月生活费 + 本月划转净额 − 生活费消费。」等桥定。
3. **首次记账后是否自动展开**：折叠默认收起后，新用户第一次保存记录时，列表藏在折叠里、可能以为没保存成功。建议：保存成功且本次是从 0 笔变为有记录时，自动展开一次。需桥定（涉及 `expenseForm` 提交 handler）。
4. **4336/4726 的「有记账日均」**：只在正文标注，还是同时在卡片标题处标注？卡片空间小，建议只改正文。
5. **统计页 3077 页头**：本文件定为不改；若桥坚持每处都要出现核心句，可改为「…未记账日期按 ¥0 计算（未记账 ≠ 当天没消费）；各金额只统计已记录账目。」但会更长。
6. **Service Worker 版本**：`service-worker.js` 预缓存 `./index.html`，`CACHE_NAME` 为 `college-life-manager-v42`。`index.html` 一改，必须同步升为 v43 否则已安装用户收不到更新。这是 v43 实施的配套改动，不在本次「只动首页展示」口径内，实施时确认。
7. **E2E 测试**：按 §3 方案实施则 `tools-e2e-local.py` 零改动；若实施中改了 `recentRecordsTitle` / `recentRecordsRange` 任一 id 或「共 N 笔」文案口径，必须同步改 I1/I3 断言。
