# 生活费管家 v43：PWA 缓存方案与测试计划

- 工作目录：`~/workspace/college-life-manager-upgrade/`
- 分支：`feat/home-simplify-pwa-v43`，基线 `main@6e1b7b5`（“删除储蓄业务，升级周期统计、最近20天与月底预测”）
- 本文件性质：**只做分析与方案，不改代码**。`index.html` / `service-worker.js` / 测试脚本均未动；不 push、不 merge。
- 精读依据（行号以基线为准）：
  - `service-worker.js` 全文 120 行；`manifest.json` 33 行；
  - `index.html`：SW 注册 8060–8088 行，首页可支配资金卡 2687–2699 行，记账页 2797–2881 行，统计页 3074–3260 行，储备页 3314–3372 行，`setValue`/`setText` 空安全 4292 / 4312 / 7629 行，`fundDelta`/`settleFunds` 3988–4038 行，`openExpenseDetail` 5117–5150 行，`handleExpenseListClick` 7941–7971 行；
  - `tools-e2e-local.py` 276 行（Playwright + Chromium 159 headless，`--scenario normal|overspend`，`--theme light|dark`）；
  - `tools/e2e.mjs` 984 行（Windows + Edge 专用，`C:/Program Files (x86)/Microsoft/Edge/...`，本机跑不了）。

> **基线实测提醒（写测试前必须先读）**：本迭代的两个目标改动在基线里**都还没做**，新断言在基线上应为红，改完后转绿——这是预期的红→绿，不是测试写错了：
>
> 1. 首页仍有应急储备展示：`fundReserveBalance` / `fundReserveTarget`（2693–2694 行）、`openReserveButton`（2699 行）都在。任务书“首页元素已无”指的是**目标态**，不是基线现状。
> 2. 记账页最近 20 天列表**没有折叠开关**：2876–2881 行只有标题 `#recentRecordsTitle` + 说明 `#recentRecordsRange` + 列表 `#expenseList`，无 toggle、无 `hidden`。折叠是本次迭代要加的行为（对标统计页已有的 `#periodSectionToggle` / `#last20SectionToggle` 模式）；若最终决定记账页列表不折叠，则下文 I4–I6 用例改为“列表常驻渲染”断言，不要硬测不存在的开关。
> 3. `tools-e2e-local.py` 现有 H1 断言 `exists("#openReserveButton")`（首页渲染检查），D1–D3 靠点 `#openReserveButton` 进入储备页——首页简化后这两处**必须改**，否则新版必红（见 §4.1）。

---

## 1. Service Worker 现状精读

### 1.1 缓存结构

| 项目 | 现状（基线 v42） |
|---|---|
| 缓存名 | `CACHE_NAME = "college-life-manager-v42"`（`service-worker.js:5`） |
| APP_SHELL 预缓存清单（`service-worker.js:6-14`） | `./index.html`、`./manifest.json`、5 个图标：`icon-192-violet.png`、`icon-512-violet.png`、`icon-splash-violet-512.png`、`icon-maskable-512-violet.png`、`apple-touch-icon-violet.png`。注意：清单里**没有** `service-worker.js` 本身（SW 脚本由浏览器自行拉取，不进 Cache Storage） |
| 注册 | `index.html:8076-8088`：`navigator.serviceWorker.register("./service-worker.js", { updateViaCache: "none" })`，`load` 后注册；`file:` 协议或无 SW 时直接 return |
| manifest | `scope: "./"`、`id: "./"`、`start_url: "./index.html"`、`display: standalone`；SW 文件与 `index.html` 同目录，作用域即应用目录 |

### 1.2 install：预缓存 + skipWaiting（`service-worker.js:17-29`）

- `install` 事件：`caches.open(CACHE_NAME)` → `cache.addAll(APP_SHELL)` → `self.skipWaiting()`。
- 语义：新 SW 一安装完就立即要求接管，不等旧 SW 控制的页面关闭（常规 SW 要等全部受控页关闭才激活）。
- 脆弱点：`cache.addAll` 是**全有或全无**——7 个 URL 中任何一个失败（404、离线、非 200），整个 install 失败，`skipWaiting()` 不执行，新版 SW 永远到不了 activate。7 个都是同源静态文件，正常部署下风险低；但部署时若图标缺失或路径改名，更新会静默卡住（表现为用户一直停在旧版，且无任何报错入口）。

### 1.3 activate：清理旧缓存 + claim + 逐窗 navigate（`service-worker.js:32-59`）

1. `caches.keys()` 取全部缓存名，逐个 `caches.delete(cacheName)`，条件是 `cacheName !== CACHE_NAME`（第 37 行）——即**除当前版本外全部删除**。
2. `self.clients.claim()`：立即接管所有同作用域页面（含已打开的旧页）。
3. `clients.matchAll({ type: "window", includeUncontrolled: true })`，对每个 window client 调用 `client.navigate(client.url)`，失败静默吞掉（`.catch(() => null)`）。`client.navigate` 不存在时（旧浏览器）跳过。

### 1.4 fetch：导航网络优先 + 静态资源缓存优先（`service-worker.js:62-119`）

- 非 GET、跨 origin 请求直接放行（不拦截）。
- `service-worker.js` 本身永远走网络（第 106–109 行），配合注册时的 `updateViaCache: "none"`，SW 脚本更新不受 HTTP 缓存拖延。
- 导航（`request.mode === "navigate"`）：**网络优先**——联网取最新 `index.html`，成功后把响应副本以 `INDEX_URL`（`./index.html` 的绝对 URL）为 key 写回当前缓存；离线/失败时回退 `caches.match(INDEX_URL)`。即：在线用户每次导航都拿到最新 HTML，离线用户拿到上次缓存的首页。
- 静态资源：**缓存优先**——命中直接返回；未命中走网络，仅 `status === 200 && type === "basic"`（同源非 opaque）才写入缓存。
- 注意：导航的 `fetch(event.request)` 用的是默认 cache 模式，会遵守 HTTP 缓存（如 GitHub Pages 给 HTML 的 `Cache-Control: max-age=600`，10 分钟内可能返回 HTTP 缓存里的旧 HTML）。这是 v43 方案的残留风险之一，见 §2.2 第 5 点。

### 1.5 index.html 侧的更新配合（8060–8088 行）

- `controllerchange` 监听：SW 控制器一变就 `window.location.reload()`，`refreshing` 标志防重复。
- 与 SW 侧 `client.navigate` 是**双重刷新机制**（SW 推 + 页面自刷新），利弊见 §2.2。

---

## 2. SW 分析结论

### 2.1 (a) 隔离判断：`activate` 里“非当前缓存名全部删除”**会误删同源其他应用的缓存**——结论：是，有依据

**结论先行**：Cache Storage 是**按 origin（源）隔离，不是按 SW 作用域隔离**。`caches.keys()` 返回的是整个源名下的全部缓存名；两个作用域不同的 SW、同源的两个 PWA、甚至页面 JS 直接 `caches.open()` 建的缓存，都在同一个命名空间里。因此第 37 行 `cacheName !== CACHE_NAME` 的删除逻辑，只要同源存在其他应用的缓存，就会把它删掉。

**依据**（已用 `browser.search` 验证，非凭记忆）：

- Service Workers 规范原文精神：缓存“不跨 origin 共享”（`caches are not shared across origins`）——隔离粒度只到 origin，没有更细的作用域一层。
- “Scope is the origin, not the service worker. Every page, worker and service worker registration on `https://app.example.com` sees the same set of caches. Two service workers with different scopes on one origin share them, and so can clobber each other's caches if they use the same names.”（progressivewebapps.com 对 Cache Storage API 的说明）
- 同一结论的另一表述：“the Cache Storage API is shared across the entire origin — all caches are stored in one global namespace, regardless of which service worker created them. … one service worker's cleanup routine could accidentally delete another service worker's cached data.”（多 SW 同域指南）
- MDN `CacheStorage.delete()` 的官方示例本身就是“保留白名单，其余全删”（`cachesToKeep` 模式）——说明“全删”是常见写法，但前提是**该 origin 只有这一个应用**；MDN 同时提醒“按名做版本管理，只用与当前脚本版本兼容的缓存”。

**对本项目的实际影响**：

- 本应用部署在 GitHub Pages（仓库 `z1976151344/college-life-manager`，见 `REPORT.md`），origin 是 `https://z1976151344.github.io`——**该 origin 下该用户的所有项目页共享同一个 Cache Storage**。如果同一 origin 下还有其他 PWA/演示页建了缓存（例如本工作区里的其他项目、或桥以后在同一 origin 放的新应用），v42 的 activate 会在用户每次打开生活费管家并触发 SW 更新时把对方的缓存清掉。
- 破坏程度需校准：删缓存**不删数据**——对方的 IndexedDB / localStorage 不受影响；后果只是对方应用失去离线能力，下次联网打开时重新缓存即可恢复。不是数据丢失，但属于跨应用干扰，且用户无感知、难以排查（对方应用突然离线打不开，原因在另一个应用）。
- 反之，SW **作用域**只决定“拦截哪些页面的请求”（本 SW 只控应用目录下的页面），对缓存可见性没有任何隔离作用。不要把“作用域隔离”和“缓存隔离”混为一谈。
- 第三方 iframe 的存储分区（Chrome 115+）与此无关：那是跨 origin 的隔离；同源应用之间不存在这种保护。

### 2.2 (b) 递增到 v43 是否足够让用户拿到新首页？——够，但有 5 个边界条件；`client.navigate` 利弊如下

**总体判断：够。** v42 → v43 的标准更新链路是完整的：

1. 用户联网打开/导航时，浏览器检查 SW 脚本（`updateViaCache: "none"` + fetch 旁路保证拿到最新脚本）→ 字节变化 → 安装 v43；
2. `install` 预缓存新版 `index.html` 进 `college-life-manager-v43`；
3. `skipWaiting()` 立即激活，不等旧页关闭；
4. `activate` 删掉 v42 缓存（及——按现行逻辑——同源其他缓存），`clients.claim()` 接管；
5. 导航是网络优先，在线用户本来就会拿到新 HTML；`client.navigate` 再把已打开的旧页强制刷新到新版。

**5 个边界条件（v43 到不了用户的情况）**：

1. **离线用户**：拿不到新 SW 脚本，继续用 v42 缓存的旧首页，直到下次联网。这是符合预期的离线行为，不是 bug；但“用户反馈已更新、他那边还是旧版”时先问是否联网过。
2. **已打开、一直不导航的标签页**：浏览器只在导航/注册时检查 SW 更新；一个开着不动的标签页不会自己去拉新 SW。`client.navigate` 只在“新 SW 已安装并激活”那一刻对当时打开的窗口生效，之后再打开的旧标签不在此列——不过新开的标签页走导航，天然拿到新版。
3. **HTTP 缓存拖旧 HTML**：导航 `fetch(event.request)` 遵守 HTTP 缓存头；GitHub Pages 对 HTML 一般给 `max-age=600`，更新后 10 分钟内一次导航可能仍返回旧 HTML（之后自动变新）。`client.navigate` 同样走这个 fetch，同样受影响。可选加固见 §2.3 末尾（非最小改动，不列入必做）。
4. **install 全有或全无**：若 v43 部署时 APP_SHELL 任一文件 404，安装失败，更新静默卡住。发布 v43 后应先在线上实测一次（见 §5 W1–W2）。
5. **旧版用户不经过 activate 就看不到变化**：只改缓存名、不改 `index.html` 内容当然不行——v43 的前提是 `index.html` 本身已是新首页。缓存名递增解决的是“拿到新 HTML 后不被旧缓存顶掉”，不是替代内容更新。

**`client.navigate` 刷新逻辑的利弊与风险**：

| 利 | 弊 / 风险 |
|---|---|
| 已打开的旧页面**无需用户手动刷新**就能切到新首页，体验好；配合 `skipWaiting`，更新几乎是即时的 | **丢未保存的输入**：正在记账页输了一半的金额/备注、预算页正在改的数字、打开的弹窗（满意度、冲动消费、账单详情 `detailModal`），刷新后全部丢失。无任何“正在编辑，先别刷新”的保护 |
| 对“用户说还是旧版”的客诉有确定性修复：只要新 SW 激活过，旧页必被刷新 | **与 `controllerchange → location.reload()` 双重刷新**：SW 推一次 navigate，页面侧控制器变化又 reload 一次。`refreshing` 标志是按 document 的，navigate 产生新 document，一般不会死循环，但至少多一次整页加载；弱网下体感明显 |
| 失败静默吞掉，不会把页面刷崩 | **滚动位置/弹窗状态丢失**：刷新后回到首页顶部（`openPage` 默认行为），用户正在看的统计页位置没了 |
| `typeof client.navigate === "function"` 守卫，旧浏览器（iOS Safari 16.4 之前无此 API）自动跳过 | **activate 的 `waitUntil` 被 navigate 拖住**：`event.waitUntil` 包含全部 navigate promise；某个窗口导航挂起会拖长激活完成时间（失败会被 catch 吞掉，不会永久卡住，但有延迟） |
| | **无差别刷新全部窗口**：含 `includeUncontrolled` 的窗口（还未被 SW 控制的同作用域页）也会被 navigate；对多标签用户是“所有标签同时闪一下” |

**建议**：保留 `client.navigate`（它是“已打开旧页自动变新”的关键），但接受上述代价；若以后要优化，方向是“只在用户无未保存输入时 navigate”（需页面侧配合暴露状态），**不在 v43 做**。

### 2.3 (c) 最小改动方案：v43 + 只清理 `college-life-manager-` 前缀旧缓存

**改动范围（只动 `service-worker.js` 两处，`index.html` / `manifest.json` 不动）**：

1. 第 5 行缓存名 `v42` → `v43`；
2. 第 33–47 行 activate 清理条件由“非当前名全删”改为“**仅删 `college-life-manager-` 前缀、且非当前名的缓存**”。

**代码草案**（直接可用的替换片段，ES5 风格与现文件一致，`String.prototype.startsWith` 在 SW 全平台可用；`indexOf(...) === 0` 更保守，二选一）：

```js
var CACHE_NAME = "college-life-manager-v43";
var CACHE_PREFIX = "college-life-manager-";

/* 激活时只清理本应用前缀的旧版本缓存，不碰同源其他应用的缓存。 */
self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (cacheNames) {
        return Promise.all(
          cacheNames.map(function (cacheName) {
            if (cacheName !== CACHE_NAME && cacheName.indexOf(CACHE_PREFIX) === 0) {
              return caches.delete(cacheName);
            }
            return null;
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
      .then(function () {
        return self.clients.matchAll({ type: "window", includeUncontrolled: true });
      })
      .then(function (windowClients) {
        return Promise.all(windowClients.map(function (client) {
          if (typeof client.navigate !== "function") {
            return null;
          }
          return client.navigate(client.url).catch(function () {
            return null;
          });
        }));
      })
  );
});
```

**逐行说明**：

- `cacheName !== CACHE_NAME`：保留当前 v43 缓存；
- `cacheName.indexOf(CACHE_PREFIX) === 0`：只删以 `college-life-manager-` 开头的缓存——即本应用自己的 v40/v41/v42 等旧版本。其他前缀（如另一应用的 `other-app-v1`、浏览器/库建的缓存）一律不动；
- 其余逻辑（`claim`、`client.navigate`）原样保留；
- 不引入白名单数组：前缀规则比白名单更耐用（以后 v44/v45 自动适用，不用每次改名单）；但前提是**以后建新缓存必须继续用此前缀**，写进发布检查清单。

**对旧版用户的影响**：

| 用户状态 | v43 上线后的表现 |
|---|---|
| 在线打开应用（最常见） | 浏览器检出新 SW → 安装 v43 → 立即激活 → 删 v42（只删本应用前缀）→ 已开页面被 navigate 到新首页；新开页面网络优先取新 HTML。一次刷新内完成 |
| 离线打开 | 继续用 v42 缓存的旧首页与旧数据（localStorage 不受 SW 影响，账目都在）；联网后下次打开自动升级。无数据风险 |
| 多标签同时打开 | 各标签都被 navigate 一次；正在输入的内容会丢（§2.2 风险，v43 接受） |
| 同源其他应用的用户 | **不再受影响**：对方缓存保留，离线能力完好。这是本次改动相对 v42 的唯一行为变化，也是改动的目的 |
| 极少数“缓存名不带前缀”的本应用旧缓存 | 若历史上存在不带 `college-life-manager-` 前缀的本应用缓存（如早期实验名），新逻辑删不掉它，会永久残留占 quota。核查：基线及 `REPORT.md` 中出现的缓存名只有 `college-life-manager-v42`（及更早同前缀版本），无此情况；发布后用 W3 断言复核（`caches.keys()` 里无本应用旧前缀残留） |
| 更新失败（install 失败/脚本 404） | 停在 v42，旧首页继续可用；不丢数据、不白屏。下次部署修好后自动重试 |

**不做的事（刻意排除在最小改动外）**：不改 fetch 策略（导航网络优先、静态缓存优先已够用）；不改 APP_SHELL 清单（v43 首页改动在 `index.html` 内，无新增图标/文件）；不加 `cache: "reload"`（可缓解 HTTP 缓存 10 分钟旧 HTML，但属于可选加固，改动后需另测离线回退，建议 v43 先不上，见 §5 W6 备注）；不删 `client.navigate`。

---

## 3. 现有测试基线盘点（改测试前先对齐）

### 3.1 `tools-e2e-local.py`（本机可跑，Playwright + Chromium 159）

- 入口：`python3 tools-e2e-local.py [--scenario normal|overspend] [--theme light|dark]`；本地 `http.server`（127.0.0.1:8321）+ `add_init_script` 种子 localStorage。
- 种子（`build_seed`，normal 场景）：今天及之前 19 天内 17 笔（-19 天至今天，含 1 笔储备支付 `e-3` ¥200 应急就医），前 20 天窗口外 6 笔（-35 至 -23 天）；设置 `living 2000 / emergencyReserve 500` 等；资金流水 6 条（储备存入 500、划入储备 200、储备支付 200、划入储蓄 300、储蓄转回 100、划入储备 100）；预测历史快照 1 条（上月末前 2 天）。
- 已验证的关键期望值（直接复用，不要重算）：可支配资金 `¥1843.00`；储备余额 `¥600.00`；累计存入 `¥800.00`；储备流水 4 行；最近 20 天合计 `¥877.00`、日均 `¥43.85`、11 天有记录、20 行表；最近 7 天日均 `¥77.14`；预测总额 `¥1116.37`（A `¥883.50`、B `¥1465.53`）、预计剩余 `¥783.63`；删除今日咖啡（`e0b` ¥22）后最近 20 天合计变 `¥855.00`。
- **断言计数核实**：静态数 `check(` 调用点 37 处，其中 G1–G6 在循环里一次跑出 6 条；normal 场景实际执行 **42 条**断言（overspend 场景较少）。任务书所称“40/40”与静态计数差 2——以实跑输出为准，改测试时以执行数为准，不要硬凑 40。
- **SW 在该脚本里是被 stub 掉的**：`add_init_script` 把 `navigator.serviceWorker.register` 替换成永远 resolve 的空实现（见 `main` 内 `Object.defineProperty(Navigator.prototype, 'serviceWorker', ...)`）。因此**现有 42 条断言没有一条真正跑过 SW**；SW 相关必须新增独立 harness（§5），不能只在现有脚本里加 `fetch` 断言。
- 检查命名分段（新增用例沿用）：A=无报错，B=储蓄删除，C=迁移，D=储备，E=周期分析，F=最近20天，G=预测，H=首页，I=记账页。

### 3.2 `tools/e2e.mjs`（Windows + Edge 专用，本机跑不了）

- 硬编码 Edge 路径 `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe` 与 `C:/Users/HW/.cache/.../playwright`，路由拦截只放行 `app.local`；**本机无法执行，只能做静态同步**（改完后需在桥的 Windows 电脑上跑，或注明未跑）。
- 规模：约 105 处 `check(` 调用点（含视口循环内动态生成的断言），覆盖：启动/导航、成就系统删除与旧数据保留、splash 配色与图标尺寸、统计口径（本月日均按完整自然日、未记账日按 ¥0、趋势只列有账目日、跨月 10 天、闰年 2 月 29 日、自定义区间跨年/起止颠倒拒绝）、记账（日期折叠、分类/子分类、新增子分类保存与删除、触摸目标 ≥44px、隐私提示不被底栏遮挡、深浅色、横向溢出）、预算助手（零预算显示“尚未设置预算”而非 0%、单次采纳防重复）、资金（储备目标不是期初余额、划转只动现金不动消费、储备支付防重复提交、不超额取款、生活费应急消费不碰储备余额）、备份导出保留旧数据、XSS 分类按文本渲染。
- **SW 在该脚本里也只是静态检查**：`service_worker_updates_open_phone_pages` 仅用正则核对源码含 `updateViaCache: "none"`、`controllerchange`、`client.navigate(client.url)`（`e2e.mjs` 开头 `main` 内）。它**不能证明** SW 真的更新、真的删旧缓存、真的不删别家缓存。v43 的 SW 断言必须落在新 harness 里；`e2e.mjs` 里只需把正则里的 `v42` 期望（如有）同步到 `v43`，并补一条“activate 只删本应用前缀”的源码级断言作为防回归（见 §4.2 SW-S1）。
- 该脚本现有的资金用例（`reserve_target_is_not_opening_balance`、`living_transfer_moves_cash_without_spending` 等）**与首页简化直接冲突**：它们读 `#fundReserveBalance` / 点 `#openReserveButton`。同步修改时按 §4.1 的“新入口”方案改，不要只删断言。

---

## 4. 本次迭代需新增 / 修改的测试用例清单

### 4.0 前置决策（测试写不下去的两个缺口，须先定）

| # | 缺口 | 影响 | 建议 |
|---|---|---|---|
| D-1 | 首页入口删掉后，**储备页 `#reservePage` 从哪进？** 底部导航只有首页/记账/预算/统计 4 项（3379–3382 行），唯一入口就是将被删的 `#openReserveButton`。若不补新入口，储备页将不可达，D 系列测试无从写 | D1–D3 及全部储备功能测试 | 迭代实现时必须补一个入口（建议：预算页“当前可支配资金”卡片旁，或记账页应急分类处，二选一，定一个）；测试按定下的入口写，入口未定前 D 系列先标“待入口” |
| D-2 | 记账页最近 20 天列表是否加折叠？基线无开关（见文件头提醒 2） | I4–I6 是否存在 | 若加折叠，按统计页 `.recorded-day-section-toggle` 模式（`aria-expanded` + `hidden` + 收起行摘要）；若不加，I4–I6 改为常驻渲染断言 |

### 4.1 `tools-e2e-local.py`：修改的用例（首页简化直接影响）

| 用例 | 改动 | 断言要点 |
|---|---|---|
| H1 `home_renders` | 改 | 去掉 `exists("#openReserveButton")`；保留 `#todayAmount`、`#disposableRemaining`、`#homeQuickRecordButton`；新增首页仍有 `#disposableFundCard`（可支配资金卡本身保留，只删其中两行储备明细） |
| H2 `disposable` | 不改 | 可支配资金仍为 `¥1843.00`（normal 种子）。注意：删首页展示**不改计算**——`settleFunds` 照常算，`fundReserveBalance` 的 `setValue` 是空安全的（4292 行 `if (element)`），删 DOM 不会抛错；断言不变即证明“只删展示、不动口径” |
| D1–D3 储备余额/累计存入/流水 | 改入口 | 入口改为 D-1 定下的新入口；断言值不变（余额 `¥600.00`、累计存入 `¥800.00`、流水 4 行且仅储备）。若 D-1 迟迟未定，D 系列改为“从 localStorage + `settleFunds` 角度验证余额”，并标注 UI 入口待补 |
| B1/B2（储蓄删除） | 不改 | 继续断言无 `储蓄` DOM/文案——与本次“首页删储备展示”正交，回归用 |

### 4.2 `tools-e2e-local.py`：新增用例（按主题分组，命名沿用字母分段；新增段：J=首页去储备化，K=记账页折叠，W=SW，V=视口）

**J 组——首页无应急储备 / 划转展示残留（DOM + 文案 grep，双重断言）**

| 用例 | 断言要点 | 种子 |
|---|---|---|
| J1 `home_no_reserve_dom` | `document.querySelector('#fundReserveBalance') === null` 且 `#fundReserveTarget === null` 且 `#openReserveButton === null`；且 `document.querySelector('#homePage')` 内无 `id` 含 `Reserve` 的元素 | normal 种子（原样复用） |
| J2 `home_no_reserve_text` | `#homePage.innerText` 不含“应急储备”“储备目标”“储备余额”“划转”“应急储备与划转”；`document.body.innerText` 仍可含这些词（储备页、预算页应急预算、统计页预测说明里合法出现），所以**断言必须限定在 `#homePage` 内**，不能全页 grep，否则误杀 | normal 种子 |
| J3 `home_no_reserve_source_grep` | 源码级（读 `index.html` 文本）：`fundReserveBalance`、`fundReserveTarget`、`openReserveButton` 在**首页 section（`#homePage` 起止区间内）出现 0 次**；同时 `reservePage`、`fundDelta`、`settleFunds` 在全文件仍存在（>0 次）——证明“只删首页展示，储备功能代码未动” | 不依赖浏览器，在 `main` 开头读文件断言即可 |
| J4 `home_fund_card_intact` | `#disposableFundCard` 仍存在且可展开；其中保留 `#fundLiving`（月生活费）、`#fundSpent`（已记录消费）、`#fundEmergency`（应急支出预算）；`#fundBasis` 文案仍为“可支配资金只扣真实消费和实际划转。预算和储备目标都还不是已经发生的金额。”——若实现时连这句说明也改了，按新文案更新期望值并在报告里注明 | normal 种子 |
| J5 `home_no_page_errors_after_removal` | 删 DOM 后整页无 `pageerror`（重点防 `openReserveButton` 监听器未删干净、`setValue` 空指针等回归；已知 4292/4312/7629 行 `setValue`/`setText` 均有 `if (element)` 守卫，7810 行监听器有 `if (openButton)` 守卫，理论上安全，断言是防以后有人改丢守卫） | normal 种子 |

**K 组——记账页最近 20 天折叠（以前置决策 D-2“加折叠”为前提）**

| 用例 | 断言要点 | 种子 |
|---|---|---|
| K1 `record_recent20_collapsed_default` | 初始状态：折叠体 `hidden === true`（或等价的收起态）、toggle 的 `aria-expanded === "false"`、收起行摘要含范围与笔数（如“共 17 笔”）；列表 DOM 未渲染或不可见均可，但**数据不得丢失**（localStorage 笔数不变） | normal 种子（17 笔在窗内） |
| K2 `record_expand_shows_rows` | 点 toggle 后 `aria-expanded === "true"`、`hidden === false`，`#expenseList .record-item` 17 行，`#recentRecordsRange` 含“共 17 笔”；标题仍为“最近20天消费记录” | normal 种子 |
| K3 `record_collapse_again` | 再点一次回到收起态（`aria-expanded === "false"` + `hidden`）；两次切换不丢数据、不报错；切换后统计页数值不变 | normal 种子 |
| K4 `record_edit_after_expand` | 展开后点任意一行 → `#detailModal` 出现（`hidden === false`），`#detailMeta` 含该笔日期/分类/金额；改 `#detailNoteInput` 后保存 → localStorage 里该笔 `note` 已更新、toast“备注已保存”、列表重渲染后该行仍在 | normal 种子；编辑目标取 `e0b`（今日咖啡）以外的行，避免与 E11 删除用例抢同一笔 |
| K5 `record_delete_after_expand` | 展开后点某行 `[data-delete-id]` → 确认对话框接受 → 该行消失、行数 17→16；切到统计页，最近 20 天合计同步变 `¥855.00`（与既有 E11/E12 同值，复用其期望）；localStorage 里该笔已删 | normal 种子；与 E11 共用删除路径时注意顺序：K5 与 E11 不要在同一次运行里删同一笔（或把 E11 合并进 K5，二选一） |
| K6 `record_expand_empty_state` | 空种子（`expenses: []`）下展开后列表为空态文案（不崩、不显示 NaN/undefined），收起行摘要为 0 笔 | 空种子（见 §4.4 S-empty） |

**D 组补充——非首页储备功能与划转 / 流水（入口见 D-1；数值沿用既有 D1–D3 与 `e2e.mjs` 资金用例）**

| 用例 | 断言要点 | 种子 |
|---|---|---|
| D4 `reserve_transfer_moves_cash` | 储备页划入 ¥200 → `#reserveBalance` +200、`#disposableRemaining` −200、expenses 笔数不变（划转不是消费）；再转回 ¥100 → 余额与可支配同步回 | 空账本 + `living 2000 / emergencyReserve 500`（沿用 `e2e.mjs` fundContext 种子） |
| D5 `reserve_spend_once` | 用储备支付应急消费 ¥40（就医购药）→ 只产生 1 笔 expense（`funding === "reserve"`）、流水里“用于应急消费”只 1 条；重复提交一次仍为 1 笔（防重复提交回归）；储备余额 −40、可支配不变、应急预算已用 +40 | 同 D4 种子，串联在 D4 之后 |
| D6 `reserve_external_deposit` | 外部存入 ¥200（备注“家长转入”）→ 储备余额 +200、可支配不变、流水文案含备注 | 同上串联 |
| D7 `reserve_withdraw_rejected` | 取出 ¥9999（超余额）→ 拒绝、余额不变、无新流水、无 toast 成功 | 同上串联 |
| D8 `reserve_ordinary_emergency_keeps_reserve` | 记账页记一笔生活费应急 ¥30 → 储备余额不变、可支配 −30、该笔 `funding !== "reserve"` | 同上串联 |
| D9 `reserve_delete_reverses` | 删除一笔储备支付的应急消费 → 储备余额冲回（+该笔金额）、流水补一条冲回记录、可支配不变 | normal 种子（含 `e-3` 储备支付 ¥200）：删 `e-3` 后储备余额 `¥600.00` → `¥800.00` |

**E/F/G 组补充——统计页、预测、口径（在既有 E/F/G 上补边界，见 §4.4）**

| 用例 | 断言要点 |
|---|---|
| E13 `period_custom_future_truncated` | 自定义区间含未来日期（如开始今天−5、结束今天+10）→ 统计只算到今天，`#statsPeriodRange` 不含未来日期、日均分母不含未来天数；不报错 |
| E14 `period_cross_month` | 周期选“最近30天”且跨月时，表中含上月日期行、月度对照不断；上月完整月数据与本月分开汇总 |
| E15 `period_zero_month` | 当月消费为零（空种子或仅上月有记录）→ 周期表全为 `¥0.00 / 无` 行、日均 `¥0.00`、自动总结明说“数据不足/暂无记录”，不编造趋势 |
| F6 `last20_gap_days` | 连续多天无记录（如 −19 天窗口内只有 −19、−10、今天 3 天有记录）→ 20 行表仍为 20 行，空白日为 `0 笔 / ¥0.00 / 无`，折线图不断线（0 元日落基线），“N 天有记录”= 3 |
| F7 `last20_mixed_window` | 20 天混合：有记录日 + 空白日 + 储备支付日 → 合计含储备支付（全部口径），但“普通生活费”相关小计不含储备支付；分类汇总与表合计自洽 |
| G8 `forecast_reserve_only` | 仅储备支付的当月（如只有 1 笔储备支付 ¥200，无普通消费）→ 普通已消费 `¥0.00`、模型 A/B 日均 `¥0.00`、预计月底总消费 `¥0.00`、风险“正常”、预测说明含“应急储备支付的消费另计”；不把储备支付算进普通预测 |
| G9 `forecast_zero_month` | 当月普通消费为零 → 预测区显示 `¥0.00` 相关值或“暂无数据”，不出现 NaN / Infinity / 负的预计剩余 |
| G10 `forecast_accuracy_no_history` | 无符合条件的历史快照时，`#forecastAccuracy` 显示“暂无可评估的历史月份”，不编造准确率 |
| H3 `home_stats_same_totals` | 首页“本月已记录”与统计页本月合计一致（今日/本月口径一致，沿用 `e2e.mjs` 的 `home_and_stats_use_the_same_period_totals` 思路，补进 py） |
| K7 `wording_unified` | 全页口径文案统一抽查：统计页副标题含“未记账日期按 ¥0 计算”；首页 `#forecastBasis` 为“未记账日期不按零消费处理。”（首页卡片保持原貌，不跟统计口径混用）；预测区含“预测只作参考，不会写入真实账单”与“应急储备支付的消费另计，不重复扣生活费”；无“外推/预计月末”字样出现在“已记录”卡片（防把预测写成已发生） |

**S 组——深浅色（在既有 `--theme` 参数上补断言，不只截图）**

| 用例 | 断言要点 |
|---|---|
| S1 `dark_theme_vars` | `--theme dark` 启动：`documentElement[data-theme="dark"]`、`--page` 为 `#101820`、`colorScheme === "dark"`；图表 SVG 填充色为深色适配值（非 CSS 变量直出）；`#statsPeriodTable`、`#last20Table` 文字与背景对比可读（取 `getComputedStyle` 颜色亮度差阈值，或至少断言深色下表格非透明底） |
| S2 `light_dark_no_overflow` | 深/浅各跑一次视口循环（见 V 组），每页 `scrollWidth <= clientWidth` |

### 4.3 `tools/e2e.mjs`：同步修改（静态同步，本机不跑）

| 位置 | 改动 |
|---|---|
| `service_worker_updates_open_phone_pages`（文件头静态检查） | 正则补一条：SW 源码含 `college-life-manager-v43` 且 activate 清理条件含 `college-life-manager-` 前缀判断（防以后有人改回“全删”）；命名为 `service_worker_v43_prefix_only_cleanup`，与旧检查并列，不要删旧检查（`updateViaCache` / `controllerchange` / `client.navigate` 仍有效） |
| fundContext 系列（`reserve_target_is_not_opening_balance` 等 6 条） | `#fundReserveBalance` / `#openReserveButton` 改为 D-1 新入口；期望值不变（目标不是期初余额、划转只动现金、储备支付不重复、外部存入不进可支配、超额取款拒绝、生活费应急不碰储备） |
| `responsive_width_*` 循环（已有 320/360/390/585 四档 × 深浅 × 6 页） | 补 1280 档（任务书要求 320/360/390/1280；现有 585 档保留，1280 是新增）；每档断言 `scrollWidth <= clientWidth` 不变；截图目录 `work/period-shots` 下按 `主题-宽度.png` 落盘 |
| 其余统计/记账/预算用例 | 不动。`e2e.mjs` 的统计口径用例（闰年、跨月、自定义区间、零预算、XSS 分类）与本次迭代正交，只作回归 |

### 4.4 种子数据思路与边界矩阵

**基础种子**：复用 `tools-e2e-local.py:build_seed("normal")`（17 笔窗内 + 6 笔窗外 + 6 条流水）与 `overspend`（2 笔超支）。新增种子只改“账目/流水/设置”三张表，期望值一律在 Python 里从种子现算（沿用既有 `expct` 做法），不要手写死数字。

| 种子变体 | 构造 | 覆盖边界 |
|---|---|---|
| S-empty | `expenses: []`、流水 `[]`、设置默认 | 无记录日、当月消费为零、预测无数据、最近 20 天全空白、记账页空态（K6、E15、G9、G10） |
| S-gaps | 窗内仅 3 天有记录（−19、−10、今天），其余 17 天空白；其中一天 2 笔 | 连续多天无记录、20 行表补零行、折线不断线、“3 天有记录”（F6） |
| S-mixed20 | 20 天混合：有记录日 11 天、空白日 9 天、其中 1 天为储备支付、1 天跨月（今天是 1–3 号时窗口自然跨月；否则用冻结日期，见下） | 20 天混合、储备支付口径分离（F7、G8） |
| S-reserve-only | 当月仅 1 笔储备支付 ¥200，无普通消费 | 仅储备支付、预测普通口径为零（G8） |
| S-cross-month | 冻结“今天”为某月 3 日（如 2026-12-03，沿用 `e2e.mjs` 的 `FrozenDate` 做法；py 侧用 `unittest.mock` 或直接以 `TODAY` 为锚点构造跨月日期——若实跑当天就是月初则天然跨月，否则需冻结） | 跨月窗口、完整月份对照、自定义区间含未来日期（E13、E14） |
| S-future-custom | 在 S-cross-month 上，自定义区间结束日 = 今天+10 | 自定义区间含未来日期截断到今天（E13） |
| S-transfer-heavy | 多笔划转：划入储备 3 笔、转回 1 笔、外部存入 2 笔、储备支付 2 笔（含 1 笔后被删除） | 划转、改删账单、删除冲回（D4–D9） |
| S-overspend | 沿用既有 overspend（`living 500`、2 笔大额） | 超支风险、预测负剩余（既有 G1/G2 overspend） |

**日期锚点注意事项**：py 脚本以 `date.today()` 为锚，期望值随运行日期变——这是既有设计（`expct` 现算），新增用例必须同样现算，禁止写死“¥877.00”之外的任何日期相关期望。跨月用例若不冻结日期，在月末/月初跑会有不同窗口，断言要写成“窗口内行数 == 窗口天数”而非固定 20 行之外的死值；`e2e.mjs` 已有 `FrozenDate` 先例，py 侧建议照搬（`--frozen-date` 参数或环境变量，二选一，写进测试说明）。

---

## 5. SW v43 专项测试（新 harness，不进现有两脚本的 stub 路径）

**为什么必须新写**：两个现有脚本都 stub 了 SW（py 是 `add_init_script` 替换 `register`，mjs 是路由拦截 + 静态正则），没有一个真正安装过 SW。v43 的核心风险（旧缓存删没删、别家缓存动没动、离线能不能开）只能用真 SW 测。

**建议形态**：新增 `tools/sw-e2e-local.py`（复用 `tools-e2e-local.py` 的 `http.server` + Playwright 写法，Chromium 159 headless），**不 stub `navigator.serviceWorker`**，不拦截 SW 请求。测试分两阶段跑在同一个浏览器上下文里（localStorage 与 Cache Storage 都是按 origin 存，两阶段同 origin 才能测到升级）：

| 用例 | 步骤 | 断言 |
|---|---|---|
| W1 `sw_v42_installs` | 阶段一：部署 v42 版 SW（从 git 取 `main@6e1b7b5` 的 `service-worker.js` 或保留一份 fixture），起 server，打开首页，等 `navigator.serviceWorker.ready` | `caches.keys()` 含 `college-life-manager-v42`；`APP_SHELL` 7 个 URL 均在缓存内（`cache.match` 逐个查）；页面为旧首页（含 `#openReserveButton`） |
| W2 `sw_v43_upgrades_and_cleans_own_old` | 阶段二：把 server 上的 SW 换成 v43、把 `index.html` 换成新首页（实现后的版本），**不换 origin、不清浏览器数据**，重新导航（`page.goto` 同 URL）→ 等新 SW `activate`（轮询 `registration.active.scriptURL` 或 `caches.keys()` 变化，超时 15s） | `caches.keys()` 恰为 `["college-life-manager-v43"]`（无 v42 残留）；页面为新首页（`#openReserveButton === null` 且 `#homePage` 正常渲染）；`localStorage` 账目原样保留（升级不丢数据） |
| W3 `sw_v43_keeps_foreign_cache` | W1 之前先在页面里 `caches.open("other-app-v1")` 并 `put` 一个假响应（模拟同源其他应用）；W2 结束后复查 | `caches.keys()` 仍含 `other-app-v1` 且内容可 `match` 到；**这是本次前缀改动的核心回归断言**。另放一个 `college-life-manager-v99` 假缓存（带前缀的旧版本模拟），W2 后应被删掉，证明前缀规则删自己、不删别人 |
| W4 `sw_offline_serves_cached_home` | W2 完成后 `context.setOffline(true)`，重新导航 | 页面仍渲染（新首页，来自 v43 缓存）；再 `setOffline(false)` 恢复 |
| W5 `sw_open_page_navigated` | W2 之前保持一个已打开的旧页标签不动，升级后不断言立即刷新（时序不稳定），改为：等 5s 后查该页是否为新首页 DOM | 若已是新首页，记 pass 并记录耗时；若不是，记“需手动刷新”并在报告里写明（`client.navigate` 的实际触发时序因浏览器而异，不宜写成硬断言 flaky） |
| W6 `sw_no_double_reload_loop`（可选） | 升级后 30s 内统计 `controllerchange` / `load` 次数 | 无无限刷新循环（`load` 次数 ≤ 3）；若出现循环即为 blocker |

**Harness 实现要点**：

- 两阶段切换 SW/HTML 的做法：server 目录用两个子目录（`v42/`、`v43/`）+ 按阶段改路由，或直接覆盖工作目录文件后重启 server；**不要**用两个不同 origin（不同端口即不同 origin，Cache Storage 不共享，测不到升级）。
- 超时与等待：SW 安装/激活是异步的，用 `wait_for_function` 轮询 `caches.keys()`，不要 `sleep` 死等。
- 失败定位：W2 失败时先区分是“新 SW 没安装”（`registration.installing` 卡住 → 查 APP_SHELL 是否有 404）还是“旧缓存没删”（`caches.keys()` 残留 → 查 activate 条件），两者修法完全不同。
- `e2e.mjs` 侧不重复做真 SW 测试（Windows Edge 环境与本机 Chromium 行为可能有差异，真 SW 用例以本机 Chromium 为准，mjs 只保留源码级前缀断言 SW-S1）。

---

## 6. 视口与深浅色矩阵（V 组，补进两个脚本）

| 视口 | 覆盖页 | 断言（每格） |
|---|---|---|
| 320×700 | 首页/记账/预算/统计/储备页/洞察页 | `scrollWidth <= clientWidth`；无横向溢出；关键按钮（记账提交、折叠 toggle、储备表单提交）可点中且高度 ≥44px（沿用 `e2e.mjs` 的触摸目标断言） |
| 360×780 | 同上 | 同上 |
| 390×844 | 同上（既有主视口） | 同上；另跑深浅两套 |
| 1280×900 | 同上（桌面宽屏新增） | 同上；另查统计表 `.stat-table-wrap` 横向滚动正常、图表 SVG 不溢出容器 |

- 深浅色：每个视口 × `light` / `dark`（`documentElement[data-theme]` 切换 + `--theme` 参数跑两遍）；断言见 S1/S2；截图落 `work/v43-shots/<主题>-<宽度>-<页>.png`（沿用 `e2e.mjs` 的 `work/period-shots` 惯例）。
- 注意：`e2e.mjs` 现有循环是 320/360/390/**585**，任务书要求 1280——585 保留（历史回归），1280 新增，不要替换。

---

## 7. 执行顺序与通过标准

1. **先定 D-1（储备页新入口）与 D-2（记账页是否折叠）**，再写 D/K 用例；未定前先写 J/W/V/S 组（不依赖这两个决策）。
2. 在基线（未改 `index.html`）上跑新用例：J1–J3、K1–K5 应为红（证明测试能抓到未改的状态）；H1/D1–D3 按 §4.1 改完入口后在基线上也应为红（入口还没补）。
3. 实现首页简化 + SW v43 后全量跑：`tools-e2e-local.py`（normal + overspend × light + dark）+ 新 `tools/sw-e2e-local.py` 全绿；`tools/e2e.mjs` 在桥的 Windows 机上跑（本机跑不了，报告里写明执行环境）。
4. 通过标准：零 `pageerror`；J 组全绿；D 组数值与既有期望一致（余额 ¥600.00 等）；W2/W3 全绿（无 v42 残留、别家缓存完好）；视口矩阵零溢出；离线（W4）可开新首页。
5. 回归红线：任何一个既有断言（B/C/E/F/G/H2/I）变红，先停下定位，不要为让新用例变绿而放宽旧断言——尤其是 H2（可支配资金 ¥1843.00）与 G 组预测值，动了就是口径改了，必须单独说明。

---

## 8. 附：本次精读的关键行号索引

- SW：缓存名 `service-worker.js:5`；APP_SHELL `:6-14`；install `:17-29`；activate 全删逻辑 `:32-59`（关键行 `:37`）；导航网络优先 `:62-79`；静态缓存优先 `:82-103`；SW 脚本走网络 `:106-109`。
- 注册：`index.html:8060-8088`（`controllerchange`  reload `:8065-8074`；`updateViaCache: "none"` `:8077`）。
- 首页待删元素：`index.html:2693-2694`（`fundReserveBalance` / `fundReserveTarget`）、`:2699`（`openReserveButton`）；保留的资金卡 `:2687-2698`；`setValue` 空安全 `:4292`；`openReserveButton` 监听守卫 `:7810-7811`。
- 保留的储备功能：储备页 `:3314-3372`（余额 `#reserveBalance`、目标 `#reserveTarget`、累计 `#reserveDeposited`、四表单 `reserveDepositForm` / `reserveTransferForm` / `reserveWithdrawForm` / `reserveSpendForm`、流水 `#reserveLedger`）；`fundDelta` `:3988`；`settleFunds` `:4008`。
- 记账页：列表 `:2876-2881`（无折叠开关）；行 `data-record-id` `:5635`、删除键 `:5666`、点击处理 `:7941-7971`、详情编辑 `:5117-5150`（目前仅改备注）。
- 统计页折叠模式（记账页折叠的参照）：周期 `:3146-3153`、最近20天 `:3210-3226`、预测 `:3230-3237`。
- 口径文案：统计页副标题 `:3077`；首页 `#forecastBasis` `:2713`；预测说明 `:7214` / `:7238`。
