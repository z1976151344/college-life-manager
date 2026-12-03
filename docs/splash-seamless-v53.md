# 变更记录：启动层无缝化 + 流畅度收敛 + 状态栏配色

- 基线：`9196e50`（`CACHE_NAME = college-life-manager-v52`）
- 本次：`CACHE_NAME = college-life-manager-v53`
- 涉及文件：`index.html`、`styles.css`、`app.js`、`service-worker.js`、`tools/e2e.mjs`

---

## 1. 启动层：不再出现"卡片贴在一块别的底上"

### 问题

启动画面上，中央内容看起来是一块独立的深色圆角卡片贴在另一个深色底上，边缘可辨。成因有三层：

1. 启动层用 `background: inherit` 继承 `body` 背景，但 `body` 是渐变 + `background-attachment: fixed`，在部分 WebView 里继承后的坐标系与首页不一致，边缘会露出底色差；
2. 中央是「图标 + 四层方框」结构，方框描边在深底上形成可见轮廓；
3. PWA 系统启动页用 `manifest.background_color`（`#101820`）合成，而网页启动层在浅色主题下是浅色渐变，两段底色不同，切换瞬间必然闪一次。

### 改法

| 项 | 之前 | 现在 |
|---|---|---|
| 启动层背景 | `background: inherit`（跟随主题） | 固定品牌深色 `#101820` + 两层静态径向光晕，与 `manifest.background_color` 完全同色 |
| 中央结构 | 透明字标 + 4 层细线方框 | 透明字标 + 一层无边框柔光（`.splash-glow`） |
| 主题切换脚本 | 首帧内联脚本按主题切换字标 | 删掉：底色固定深色，字标固定用 `splash-lockup-dark-512.png` |
| 退出动画 | 1000ms，方框逐层收敛 + 图标缩小 + 首页滑入 | 520ms，字标收拢淡出 + 首页同帧浮现，单条 rAF 时间轴驱动 |
| 系统启动页衔接 | 浅色主题下黑→浅跳色 | 系统页与启动层同底色，不跳色 |

字标素材本身是透明 PNG（不透明像素占 20.6%，无近黑底像素），因此叠在品牌深色上只留发光笔画，不会形成方块。

### 代码收敛

- `SPLASH_CONFIG` 从 10 个字段减到 4 个（`stableMs` / `exitMs` / `homeStartOpacity` / `homeStartOffset`）；
- `startSplashExit()` 删掉逐层插值逻辑与 4 个方框节点的查询，只剩一条缓动时间轴；
- `index.html` 的启动层从 3 层嵌套（`splash-screen > splash-content > splash-stage`）压到 2 个节点。

## 2. 状态栏配色：启动期不换色

`meta[name="theme-color"]` 之前会被 `applyTheme()` 立刻改成主题色。启动层是深色的，浅色主题下状态栏会先变浅，形成"深色画面 + 浅色状态栏"的割裂。

现在：

- `syncThemeColor()` 统一出口，启动层存在期间（`splashActive`）强制 `#101820`；
- 启动层移除的那一刻才按主题切回浅色；
- `prefers-reduced-motion` 下直接移除启动层的分支同样会释放该状态。

## 3. 流畅度：把实时模糊收敛到必要处

原来每张卡片、每个输入框、每个按钮都挂了 `backdrop-filter: blur(24px) saturate(1.85)`。页面底层是静态渐变，卡片上的模糊几乎看不出差别，却让每张卡在滚动时重新采样背景。

| 项 | 之前 | 现在 |
|---|---|---|
| 卡片 / 输入框 / 按钮 | `backdrop-filter` 24px | 关闭，改用「半透明底 + 镜面高光 + 折射描边」呈现 |
| 底部导航 | 30px | 18px（它压在所有内容之上，模糊有意义） |
| 背景光斑 | 两个 66vmax 元素挂 `filter: blur(28px)` | 去掉滤镜，`radial-gradient` 自身足够柔 |
| 玻璃底色 | 0.5 / 0.72 | 提高到 0.6 / 0.8，补偿关掉模糊后的通透度 |
| `prefers-reduced-motion` | 3 个重复媒体查询块 | 合并成 1 个 |

## 4. 验证

jsdom 逻辑回归（无浏览器环境）：

- 启动层：首帧 `theme-color = #101820`，2.5s 后启动层已移除、`theme-color` 切到 `#f3f5f9`，切深色再回到 `#101820`，无 `pageerror`；
- 页面：4 个 tab + 预算助手 + 全部折叠展开 + 深浅色切换，零错误；
- 记账与迁移链路复跑，结果与上一版一致。

`tools/e2e.mjs` 的启动层断言按新设计更新：

- `splash_logo_uses_brand_lockup`（字标换成 lockup 素材）
- `splash_uses_brand_dark_canvas`（背景固定 `rgb(16, 24, 32)`）
- `splash_logo_is_transparent_overlay_no_blend_hack`（不再依赖 `mix-blend-mode`）

## 5. 如果低端机仍然掉帧

按顺序降级，不需要改结构：

1. `--lg-blur` 从 24px 降到 12px；
2. 关掉 `body::before/::after` 的漂移动画；
3. 底部导航也去掉 `backdrop-filter`，底色提到 0.92 不透明。
