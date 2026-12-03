# 变更记录：应急储备下线 + 液态玻璃视觉层

- 基线：`main@b0d671b`（`CACHE_NAME = college-life-manager-v50`）
- 本次：`CACHE_NAME = college-life-manager-v51`
- 性质：功能删除（应急储备整套）+ 视觉与交互升级（液态玻璃）
- 涉及文件：`index.html`、`app.js`、`styles.css`、`service-worker.js`、`tools/`（4 个脚本）

---

## 1. 功能变更：只保留「应急支出」

### 1.1 删除面

| 文件 | 删除内容 |
|---|---|
| `index.html` | `#openReserveButton`、`#reservePage` 整页（余额/目标/累计存取 + 4 个资金操作表单 + 流水列表）、预算页 `#emergencyReserveInput`、相关说明文案 |
| `app.js` | `emergencyReserve` 默认值与解析、`fundDelta()`、`postFundEntry()`、`reverseReserveSpend()`、`loadFundLedger()`/`saveFundLedger()`、`migrateSavingsRemoval()`、`renderReservePage()`、`setupReservePage()`、健康度评分项「应急储备相对目标」、预测面板「其中应急储备支付」、统计缓存中的 `reserveBalance`/`reserveSpent`、`getBudgetSettingLabel` 的储备项 |
| `styles.css` | `.reserve-balance`、`.reserve-actions` |
| 死代码顺带清理 | `getChartColors()`、`getUnexpectedWarning()`、`CATEGORY_NAMES`、`LEGACY_EMERGENCY_CATEGORY`、`CHART_COLORS*` |

### 1.2 计算口径（唯一事实来源：`settleFunds()`）

```
可支配资金 = 月生活费 − 本月已记录消费
```

- 不再有"第二个钱包"：`funding: "reserve"` 字段不再写入也不再读取。
- 分类预算（学习成长 / 娱乐消费 / 非正餐 / 应急支出 / 固定支出）沿用 `getCategoryBudgetData()`，不预先从可支配资金扣除。
- 应急支出保留原有阈值语义：剩余 ≥80% 安全、≥50% 注意、<50% 偏低、<0 超支（`getEmergencyHealthStatus`）。

### 1.3 旧数据迁移（`migrateReserveRemoval()`）

启动时执行一次，规则与项目里删除"储蓄业务"的既有范式一致：

1. 旧账本 `collegeLifeFundLedgerV1` 原文备份到 `collegeLifeFundLedgerV1BackupBeforeReserveRemoval`；
2. 摘要写入 `collegeLifeReserveRemovalV1`：`legacyReserveBalance`、`ledgerEntryCount`、`reserveFundedCount`、`reserveFundedTotal`、`time`；
3. **旧储备余额不转入生活费、不转入任何预算**，避免制造账面增量掩盖真实超支；
4. 历史 `funding: "reserve"` 的消费数据不改，新版不再特殊对待，自然计入生活费——影响金额在摘要第 4 项里可对账；
5. 迁移完成后删除原键；任一步失败都不改动旧数据，下次启动重试。

已知一次性影响：升级后「今日还能花」「本月已用」会跳一次，幅度等于摘要里的 `reserveFundedTotal`；财务健康度少一项评分，历史分数不可比。

### 1.4 回滚

旧账本、迁移摘要都在 `localStorage`，键名不变；代码回滚到 `b0d671b` 即可恢复旧行为，数据无需还原。

---

## 2. 视觉：液态玻璃（Liquid Glass）

### 2.1 设计令牌

全部追加在 `styles.css` 末尾的「液态玻璃视觉层」区块，用后置覆盖生效，不改既有布局：

| 令牌 | 作用 |
|---|---|
| `--lg-surface` / `--lg-surface-strong` | 玻璃基底的两档不透明度 |
| `--lg-edge-top` / `--lg-edge-side` / `--lg-edge-bottom` | 上亮、侧淡、下暗的三边折射边缘 |
| `--lg-sheen` | 118° 斜向镜面反光 |
| `--lg-highlight` | 跟随指针的径向高光（`--lg-gx/--lg-gy`） |
| `--lg-shadow` / `--lg-press` | 常规与按压态的阴影 |
| `--lg-blur` / `--lg-saturate` | 26px 模糊 + 1.85 饱和 |

深色主题在 `html[data-theme="dark"]` 下整套换值，边缘提亮、基底压暗。

### 2.2 玻璃三层结构

每个玻璃表面 = 半透明基底（`background-color`）+ 折射镜面（`::before`）+ 厚度暗线（`::after`）+ 三边渐变描边（`border`），再叠 `backdrop-filter`。伪元素统一 `z-index:-1` 配 `isolation:isolate`，不遮挡内容。

### 2.3 覆盖范围

卡片（`.card` / `.budget-card` / `.modal-card` / `.stat-card`）、底部导航、Hero、表单控件（`.text-input` / `.amount-input` / `.category-button`）、按钮（`.primary-button` / `.secondary-button` / `.install-button`）、状态徽章、Toast、顶部抬头、概览小卡。

### 2.4 背景与动效

- 两团 66vmax 色光（紫 / 青）缓慢漂移，只做 `transform` 动画，GPU 合成；
- 页面切换 260ms 上浮淡入，首页卡片逐级入场（0–120ms 阶梯延迟）；
- 底部导航新增滑动胶囊指示器 `.nav-indicator`，由 `moveNavIndicator()` 按实际宽度定位，切换用 320ms 弹性曲线；
- 全部动效在 `prefers-reduced-motion: reduce` 下关闭，透明效果在 `prefers-reduced-transparency: reduce` 下退化为实色。

### 2.5 代码接入

- `setupLiquidGlass()`：初始化指示器、监听 `resize`/`orientationchange`，并在有悬停能力的设备上按 `requestAnimationFrame` 节流更新指针高光（触摸端不启用跟随，避免多余重绘）；
- `flashAmount()`：金额变化时一次明暗反馈；
- `applyTheme()` 同步 `meta[name=theme-color]`，深色下状态栏不再亮一条。

---

## 3. 交互调整

| 位置 | 改动 | 原因 |
|---|---|---|
| 首页 | 「今日概览」并入「最近消费」卡顶部 | 首屏少一张卡，减少一次滚动 |
| 首页 | 「预算健康度」改为折叠卡 | 明细低频查看，默认收起 |
| 首页 | 折叠卡统一右侧箭头（44px 点击区） | 原来只有投影没有可点提示 |
| 记账页 | 选完大类自动落到「其他」子类 | 原来必须再点一次子项才能保存 |
| 记账页 | 金额输入放大到 30px | 最高频输入，优先级最高 |
| 全局 | 分类按钮、卡片、按钮统一按压反馈 | 触摸端需要即时确认 |
| 全局 | 顶部抬头改为粘性玻璃条 | 滚动时保留月份与标题上下文 |

---

## 4. 验证

无浏览器环境下用 jsdom 做逻辑回归（脚本见提交说明，不入库）：

- 首页渲染：5 张预算卡、4 个 tab、储备按钮/页面/输入框均不存在；
- 迁移：注入 3 条旧流水（存入 500 / 划入 100 / 用储备支付 30）→ 备份存在、摘要 `legacyReserveBalance=570`、`reserveFundedCount=1`、原键删除、reload 后不重复迁移；
- 记账：记 25 元应急支出 → 可支配资金 1850→1825、应急卡 45/100、记录写入且不带 `funding`；
- 预算：改应急支出额度 100→150 → 保存生效，且不再写 `emergencyReserve`；
- 页面：4 个 tab + 预算助手 + 全部 `details` 展开 + 深浅色切换，无 `pageerror`。

浏览器端脚本（`tools/e2e.mjs`、`tools-e2e-local.py`、`tools/sw-e2e-local.py`、`tools/viewport-check.py`）已按新语义改写：断言储备 DOM 不存在、迁移备份存在、应急支出预算可编辑，`viewport-check.py` 移除了 `reservePage` 视口用例。

---

## 5. 待办

- 在真机浏览器复核玻璃层的实际观感（尤其 `backdrop-filter` 在低端机上的帧率）与粘性抬头与安全区的衔接；
- 若低端机出现掉帧，把 `--lg-blur` 从 26px 降到 16px、关闭 `body::before/::after` 漂移动画即可，无需改结构。
