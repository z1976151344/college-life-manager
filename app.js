
    (function () {
      "use strict";

      /* ---------- 固定配置和本地存储键名 ---------- */
      var DEFAULT_BUDGET_SETTINGS = {
        living: 2000,
        study: 200,
        fixed: 120,
        entertainment: 80,
        unexpected: 200,
        nonmeal: 150,
        dailyDining: 35
      };
      var LEGACY_BUDGET_KEY = "collegeLifeBudgetV1";
      var BUDGET_SETTINGS_KEY = "collegeLifeBudgetSettingsV2";
      var EXPENSES_KEY = "collegeLifeExpensesV1";
      var THEME_KEY = "collegeLifeThemeV1";
      var THEME_SETTINGS_KEY = "collegeLifeThemeSettingsV2";
      var REVIEW_KEY = "collegeLifeReviewHistoryV1";
      var LEGACY_SUMMARY_KEY = "collegeLifeSummaryV1";
      var FUND_LEDGER_KEY = "collegeLifeFundLedgerV1";
      /* 应急储备业务已删除（见 migrateReserveRemoval）：旧资金账本在首次启动时
       * 整本备份到 FUND_LEDGER_RESERVE_BACKUP_KEY，摘要写到 RESERVE_REMOVAL_KEY，
       * 原键随后移除。备份键只读不写，保留回滚可能。 */
      var FUND_LEDGER_RESERVE_BACKUP_KEY = "collegeLifeFundLedgerV1BackupBeforeReserveRemoval";
      var RESERVE_REMOVAL_KEY = "collegeLifeReserveRemovalV1";
      try {
        window.localStorage.removeItem(LEGACY_SUMMARY_KEY);
      } catch (error) {}
      var UNEXPECTED_CATEGORY = "应急支出";
      var FIXED_CATEGORY = "固定支出";
      var NONMEAL_CATEGORY = "非正餐";
      var CATEGORY_TREE = {
        "正餐": ["早餐", "午餐", "晚餐", "其他"],
        "非正餐": ["奶茶饮料", "咖啡", "零食", "水果", "甜品", "烘焙面包", "便利店", "夜宵", "其他"],
        "娱乐消费": ["游戏", "影音会员", "小说漫画", "社交活动", "景点门票", "电影演出", "运动健身", "KTV桌游", "其他"],
        "学习成长": ["教材资料", "文具用品", "电子资料", "网课会员", "学习软件", "AI工具", "技能培训", "考试报名", "英语学习", "其他"],
        "固定支出": ["话费", "校园网", "水电", "交通出行", "洗衣", "日用品", "个人护理", "服饰鞋包", "数码配件", "宿舍用品", "打印", "会员", "月卡", "其他固定支出"],
        "应急支出": ["突发维修", "就医购药", "紧急出行", "补办证件", "紧急损失", "临时支出", "其他"]
      };
      var STATS_CATEGORY_NAMES = Object.keys(CATEGORY_TREE);
      var LEGACY_CATEGORY_MAP = {
        "早餐": "正餐", "午餐": "正餐", "晚餐": "正餐",
        "水果零食": "非正餐", "奶茶饮料": "非正餐", "零食": "非正餐", "水果": "非正餐", "夜宵": "非正餐", "甜品": "非正餐", "咖啡": "非正餐",
        "娱乐": "娱乐消费", "游戏": "娱乐消费", "影音会员": "娱乐消费", "小说漫画": "娱乐消费", "社交活动": "娱乐消费", "景点门票": "娱乐消费", "人情往来": "娱乐消费",
        "学习": "学习成长", "教材资料": "学习成长", "网课会员": "学习成长", "AI工具": "学习成长", "考试报名": "学习成长", "英语学习": "学习成长", "学习用品": "学习成长",
        "购物": "固定支出", "购物消费": "固定支出", "日用品": "固定支出", "服饰鞋包": "固定支出", "数码配件": "固定支出", "宿舍用品": "固定支出", "交通": "固定支出",
        "医疗健康": "应急支出", "应急支出": "应急支出", "意外支出": "应急支出",
        "固定支出": "固定支出", "水电热水": "固定支出", "话费": "固定支出"
      };
      /* ---------- 页面元素 ---------- */
      var elements = {
        monthLabel: document.getElementById("monthLabel"),
        todayAmount: document.getElementById("todayAmount"),
        suggestedAmount: document.getElementById("suggestedAmount"),
        todayNote: document.getElementById("todayNote"),
        heroCard: document.getElementById("heroCard"),
        safeWarning: document.getElementById("safeWarning"),
        budgetAlert: document.getElementById("budgetAlert"),
        currentConsumableBudget: document.getElementById("currentConsumableBudget"),
        budgetHealthList: document.getElementById("budgetHealthList"),
        homeTodaySpent: document.getElementById("homeTodaySpent"),
        homeWeekSpent: document.getElementById("homeWeekSpent"),
        homeMonthSpent: document.getElementById("homeMonthSpent"),
        smartReminder: document.getElementById("smartReminder"),
        nonmealBudgetAlert: document.getElementById("nonmealBudgetAlert"),
        diningAlert: document.getElementById("diningAlert"),
        themeButtons: Array.prototype.slice.call(document.querySelectorAll("button[data-theme]")),
        regretAmount: document.getElementById("regretAmount"),
        regretPercent: document.getElementById("regretPercent"),
        regretCount: document.getElementById("regretCount"),
        nonmealInsightRanking: document.getElementById("nonmealInsightRanking"),
        satisfactionModal: document.getElementById("satisfactionModal"),
        satisfactionDetails: document.getElementById("satisfactionDetails"),
        satisfactionButtons: Array.prototype.slice.call(
          document.querySelectorAll("[data-satisfaction]")
        ),
        impulseModal: document.getElementById("impulseModal"),
        impulseDetails: document.getElementById("impulseDetails"),
        impulseCountdown: document.getElementById("impulseCountdown"),
        impulseConfirm: document.getElementById("impulseConfirm"),
        impulseCancel: document.getElementById("impulseCancel"),
        budgetForm: document.getElementById("budgetForm"),
        budgetInputs: Array.prototype.slice.call(
          document.querySelectorAll("[data-setting]")
        ),
        amountInput: document.getElementById("amountInput"),
        expenseForm: document.getElementById("expenseForm"),
        expenseDate: document.getElementById("expenseDate"),
        expenseDateDisclosure: document.getElementById("expenseDateDisclosure"),
        expenseDateSummary: document.getElementById("expenseDateSummary"),
        expenseNote: document.getElementById("expenseNote"),
        expenseList: document.getElementById("expenseList"),
        categoryGrid: document.getElementById("categoryGrid"),
        subcategoryGroup: document.getElementById("subcategoryGroup"),
        subcategoryGrid: document.getElementById("subcategoryGrid"),
        subcategoryLegend: document.getElementById("subcategoryLegend"),
        statsPage: document.getElementById("statsPage"),
        recordPage: document.getElementById("recordPage"),
        budgetPage: document.getElementById("budgetPage"),
        insightPage: document.getElementById("insightPage"),
        budgetAssistantPage: document.getElementById("budgetAssistantPage"),
        statsTodaySpent: document.getElementById("statsTodaySpent"),
        statsWeekSpent: document.getElementById("statsWeekSpent"),
        statsMonthSpent: document.getElementById("statsMonthSpent"),
        statsRemainingBudget: document.getElementById("statsRemainingBudget"),
        statsRecordedExpenseCount: document.getElementById("statsRecordedExpenseCount"),
        statsRecordedDayCount: document.getElementById("statsRecordedDayCount"),
        statsRecordedDayAverage: document.getElementById("statsRecordedDayAverage"),
        categoryRanking: document.getElementById("categoryRanking"),
        highestCategory: document.getElementById("highestCategory"),
        highestSpendDay: document.getElementById("highestSpendDay"),
        regretEvaluationCount: document.getElementById("regretEvaluationCount"),
        installButton: document.getElementById("installButton"),
        toast: document.getElementById("toast"),
        navButtons: Array.prototype.slice.call(
          document.querySelectorAll(".nav-button")
        ),
        pages: Array.prototype.slice.call(document.querySelectorAll(".page")),
        categoryButtons: Array.prototype.slice.call(
          document.querySelectorAll("[data-category]")
        )
      };

      /* ---------- 应用状态 ---------- */
      var state = {
        settings: Object.assign({}, DEFAULT_BUDGET_SETTINGS),
        expenses: [],
        selectedCategory: "",
        selectedSubcategory: "",
        theme: "system",
        pendingExpense: null,
        impulseTimer: null,
        budgetEditStart: null,
        /* 本地数据中结构异常、无法参与统计的旧条目：不显示、不统计，
         * 但保存时原样写回，绝不因一次保存把历史数据清掉。 */
        preservedExpenses: [],
        expensesRawCorrupt: false
      };

      /* ---------- 启动品牌展示配置：替换正式图标时只需改 HTML/CSS 占位内容与此处停留时长 ---------- */
      var SPLASH_CONFIG = {
        /* 启动层时间轴：稳定展示 -> 字标收拢 + 首页浮现（同一帧循环驱动） */
        stableMs: 90,
        exitMs: 520,
        /* 首页浮现的起始透明度与位移 */
        homeStartOpacity: 0.35,
        homeStartOffset: 10
      };

      var toastTimer = null;
      var budgetSaveTimer = null;
      var deferredInstallPrompt = null;

      /* ---------- 通用工具函数 ---------- */
      function roundMoney(value) {
        return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
      }

      function formatMoney(value) {
        var normalized = Math.abs(Number(value) || 0);
        return normalized.toFixed(2);
      }

      function formatSignedMoney(value) {
        return (Number(value) < 0 ? "-¥" : "¥") + formatMoney(value);
      }

      function parseBudgetValue(value, fallback, allowZero) {
        var number = Number(value);
        var isValid = Number.isFinite(number) && (allowZero ? number >= 0 : number > 0);
        return isValid ? roundMoney(number) : fallback;
      }

      function getExpenseGroup(item) {
        if (CATEGORY_TREE[item.category]) {
          return item.category;
        }
        return LEGACY_CATEGORY_MAP[item.category] || "固定支出";
      }

      function createId() {
        if (window.crypto && typeof window.crypto.randomUUID === "function") {
          return window.crypto.randomUUID();
        }
        return String(Date.now()) + "-" + Math.random().toString(16).slice(2);
      }

      function toDateKey(date) {
        var year = date.getFullYear();
        var month = String(date.getMonth() + 1).padStart(2, "0");
        var day = String(date.getDate()).padStart(2, "0");
        return year + "-" + month + "-" + day;
      }

      function toMonthKey(date) {
        var year = date.getFullYear();
        var month = String(date.getMonth() + 1).padStart(2, "0");
        return year + "-" + month;
      }

      /* 剩余天数包含今天：例如月底当天返回 1。 */
      function getRemainingDays(date) {
        var lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
        return Math.max(1, lastDay - date.getDate() + 1);
      }

      function getMonthLabel(date) {
        return date.getFullYear() + "年" + (date.getMonth() + 1) + "月";
      }

      function showToast(message) {
        elements.toast.textContent = message;
        elements.toast.classList.add("show");

        if (toastTimer) {
          window.clearTimeout(toastTimer);
        }

        toastTimer = window.setTimeout(function () {
          elements.toast.classList.remove("show");
        }, 2200);
      }

      /* 动态文本进入 innerHTML 前统一转义，防止备注/分类/导入数据注入 HTML。 */
      function escapeHtml(value) {
        return String(value === null || value === undefined ? "" : value)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
      }

      /* ---------- localStorage 安全读写 ----------
       * 所有持久化操作都必须拿到明确的成功/失败结果，调用方据此回滚或提示，
       * 不允许吞掉关键保存异常后假报成功。 */
      function storageGet(key) {
        try {
          return { ok: true, value: window.localStorage.getItem(key) };
        } catch (error) {
          return { ok: false, value: null, error: error };
        }
      }

      function storageSet(key, value) {
        try {
          window.localStorage.setItem(key, value);
          return true;
        } catch (error) {
          return false;
        }
      }

      function storageRemove(key) {
        try {
          window.localStorage.removeItem(key);
          return true;
        } catch (error) {
          return false;
        }
      }

      /* 读取 JSON 数组型历史数据。status 区分：ok / missing（无数据）/
       * corrupt（原文损坏或结构不对，调用方不得覆盖原文）/ unavailable。 */
      function readJsonArray(key) {
        var result = storageGet(key);
        if (!result.ok) {
          return { status: "unavailable", list: [] };
        }
        if (result.value === null) {
          return { status: "missing", list: [] };
        }
        try {
          var parsed = JSON.parse(result.value);
          if (!Array.isArray(parsed)) {
            return { status: "corrupt", list: [] };
          }
          return { status: "ok", list: parsed };
        } catch (error) {
          return { status: "corrupt", list: [] };
        }
      }

      /* 写入 JSON 数组型历史数据；原文损坏时拒绝覆盖，保留原始数据供导出排查。 */
      function writeJsonArray(key, list) {
        if (readJsonArray(key).status === "corrupt") {
          return false;
        }
        return storageSet(key, JSON.stringify(list));
      }

      /* ---------- localStorage 读取和保存 ---------- */
      function parseBudgetSettings(raw) {
        var parsed = {};

        try {
          parsed = JSON.parse(raw || "{}");
        } catch (error) {
          parsed = {};
        }

        return {
          living: parseBudgetValue(parsed.living, DEFAULT_BUDGET_SETTINGS.living, false),
          study: parseBudgetValue(parsed.study, DEFAULT_BUDGET_SETTINGS.study, true),
          fixed: parseBudgetValue(parsed.fixed, DEFAULT_BUDGET_SETTINGS.fixed, true),
          entertainment: parseBudgetValue(
            parsed.entertainment,
            DEFAULT_BUDGET_SETTINGS.entertainment,
            true
          ),
          unexpected: parseBudgetValue(
            parsed.unexpected,
            DEFAULT_BUDGET_SETTINGS.unexpected,
            true
          ),
          nonmeal: parseBudgetValue(
            parsed.nonmeal,
            DEFAULT_BUDGET_SETTINGS.nonmeal,
            true
          ),
          dailyDining: parseBudgetValue(
            parsed.dailyDining,
            DEFAULT_BUDGET_SETTINGS.dailyDining,
            true
          )
        };
      }

      function loadBudgetSettings() {
        var settings = Object.assign({}, DEFAULT_BUDGET_SETTINGS);

        try {
          var raw = window.localStorage.getItem(BUDGET_SETTINGS_KEY);
          if (raw !== null) {
            settings = parseBudgetSettings(raw);
            lastSavedSettings = Object.assign({}, settings);
            return settings;
          }

          // 兼容旧版本只有一个“月预算”的存储数据。
          var legacyBudget = window.localStorage.getItem(LEGACY_BUDGET_KEY);
          if (legacyBudget !== null) {
            settings.living = parseBudgetValue(
              legacyBudget,
              DEFAULT_BUDGET_SETTINGS.living,
              false
            );
          }
        } catch (error) {
          lastSavedSettings = Object.assign({}, settings);
          return settings;
        }

        lastSavedSettings = Object.assign({}, settings);
        return settings;
      }

      /* 最近一次成功持久化的预算快照，保存失败时回滚到这里，
       * 保证输入框、内存设置、持久化设置三者一致。 */
      var lastSavedSettings = null;

      function saveBudgetSettings() {
        clearStatsCache();
        if (storageSet(BUDGET_SETTINGS_KEY, JSON.stringify(state.settings))) {
          lastSavedSettings = Object.assign({}, state.settings);
          return true;
        }
        showToast("浏览器存储不可用，预算未保存，已恢复为上次保存的值");
        return false;
      }

      function isValidDateKey(value) {
        return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
      }

      /* 日期合法性校验（帧率优化）：纯算术 + 缓存，语义与旧版
       * new Date(year, month-1, day) 回读完全一致（年份<100 时旧版因
       * Date 把 0-99 映射到 1900-1999 而返回 false，这里同样拒绝）。
       * 统计计算会对每条记录反复校验，旧版每次构造 Date 是切页
       * 同步阻塞的最大单项成本。 */
      var realDateKeyCache = {};
      function isRealDateKey(value) {
        if (!isValidDateKey(value)) {
          return false;
        }
        var cached = realDateKeyCache[value];
        if (cached !== undefined) return cached;
        var year = Number(value.slice(0, 4));
        var month = Number(value.slice(5, 7));
        var day = Number(value.slice(8, 10));
        var result = false;
        if (year >= 100 && month >= 1 && month <= 12 && day >= 1) {
          var leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
          var daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
          result = day <= daysInMonth;
        }
        if (Object.keys(realDateKeyCache).length > 4096) realDateKeyCache = {};
        realDateKeyCache[value] = result;
        return result;
      }

      function isCountableExpense(item) {
        if (!item || !isRealDateKey(item.date)) {
          return false;
        }
        var amount = Number(item.amount);
        return Number.isFinite(amount) && amount > 0;
      }

      function updateExpenseDateSummary() {
        if (!elements.expenseDate || !elements.expenseDateSummary) return;
        var value = elements.expenseDate.value;
        if (!isValidDateKey(value)) {
          elements.expenseDateSummary.textContent = "选择日期";
          elements.expenseDateSummary.removeAttribute("datetime");
          return;
        }
        var parts = value.split("-");
        elements.expenseDateSummary.textContent = parts[0] + "年" + Number(parts[1]) + "月" + Number(parts[2]) + "日";
        elements.expenseDateSummary.setAttribute("datetime", value);
      }

      function normalizeExpense(item) {
        return {
          id: item.id || createId(),
          amount: roundMoney(Number(item.amount)),
          category: item.category,
          subcategory: typeof item.subcategory === "string" ? item.subcategory : "",
          satisfaction: typeof item.satisfaction === "string" ? item.satisfaction : "",
          date: item.date,
          note: typeof item.note === "string" ? item.note : "",
          createdAt: item.createdAt || ""
        };
      }

      function isLoadableExpense(item) {
        return Boolean(item) && typeof item === "object" && !Array.isArray(item) &&
          Number.isFinite(Number(item.amount)) &&
          Number(item.amount) > 0 &&
          typeof item.category === "string" && item.category !== "" &&
          isRealDateKey(item.date);
      }

      function loadExpenses() {
        state.preservedExpenses = [];
        var result = storageGet(EXPENSES_KEY);
        if (!result.ok || result.value === null) {
          return [];
        }
        var parsed;
        try {
          parsed = JSON.parse(result.value);
        } catch (error) {
          /* 原文损坏：不清空、不覆盖。保留原文在存储中，保存时拒绝覆盖
           * （见 saveExpenses），用户可先导出备份排查。 */
          state.expensesRawCorrupt = true;
          return [];
        }
        if (!Array.isArray(parsed)) {
          state.expensesRawCorrupt = true;
          return [];
        }
        state.expensesRawCorrupt = false;
        var seenIds = {};
        var expenses = [];
        parsed.forEach(function (item) {
          if (!isLoadableExpense(item)) {
            /* 结构异常的旧条目原样保留，保存时写回，不静默删除历史数据。 */
            state.preservedExpenses.push(item);
            return;
          }
          var normalized = normalizeExpense(item);
          if (seenIds[normalized.id]) {
            /* 重复 ID 会导致删一笔删全部：给后续重复条目换新 ID，数据本身保留。 */
            normalized.id = createId();
          }
          seenIds[normalized.id] = true;
          /* 保留 funding 等旧字段，避免保存时丢失历史信息。 */
          if (typeof item.funding === "string") {
            normalized.funding = item.funding;
          }
          expenses.push(normalized);
        });
        return expenses;
      }

      function saveExpenses() {
        clearStatsCache();
        if (state.expensesRawCorrupt) {
          showToast("本地消费数据异常，已保留原始数据，本次未保存。请先导出备份排查");
          return false;
        }
        var all = state.expenses.concat(state.preservedExpenses || []);
        if (storageSet(EXPENSES_KEY, JSON.stringify(all))) {
          return true;
        }
        showToast("浏览器存储不可用，本次记录未保存");
        return false;
      }

      /* 多标签页同时记账时，后保存者可能覆盖先保存者。新增前先把存储中
       * 本页还没有的记录合并进来，缩小竞态窗口（storage 事件负责事后同步）。 */
      function mergeStoredExpenses() {
        var result = storageGet(EXPENSES_KEY);
        if (!result.ok || result.value === null) {
          return;
        }
        var parsed;
        try {
          parsed = JSON.parse(result.value);
        } catch (error) {
          return;
        }
        if (!Array.isArray(parsed)) {
          return;
        }
        var known = {};
        state.expenses.forEach(function (item) { known[item.id] = true; });
        (state.preservedExpenses || []).forEach(function (item) {
          if (item && item.id) known[item.id] = true;
        });
        parsed.forEach(function (item) {
          if (isLoadableExpense(item) && item.id && !known[item.id]) {
            known[item.id] = true;
            var normalized = normalizeExpense(item);
            if (typeof item.funding === "string") {
              normalized.funding = item.funding;
            }
            state.expenses.push(normalized);
          }
        });
      }

      /* ---------- 应急储备业务删除后的一次性数据迁移 ----------
       * 旧版把应急储备当作"第二个钱包"：由资金流水累加储备余额，支出可带
       * funding:"reserve" 表示动用储备支付（不扣生活费）。该业务已下线，现在
       * 只保留「应急支出」这一分类预算。迁移规则：
       *   1. 迁移前把整本旧账本原文备份到 FUND_LEDGER_RESERVE_BACKUP_KEY；
       *   2. 摘要（旧储备余额、流水条数、动用储备的笔数与合计）写入
       *      RESERVE_REMOVAL_KEY，供对账与回滚；
       *   3. 旧储备余额不转入生活费、不转入任何预算——不制造账面增量；
       *   4. 历史 funding:"reserve" 消费不改数据，新版不再特殊对待，自然计入
       *      生活费，影响金额写进摘要。
       * 任一步失败都不改动旧数据，下次启动重试。 */
      var reserveRemovalDone = false;
      function migrateReserveRemoval() {
        if (reserveRemovalDone) return;
        reserveRemovalDone = true;
        var raw = null;
        try { raw = window.localStorage.getItem(FUND_LEDGER_KEY); } catch (error) { return; }
        if (raw === null) return;
        var parsed = null;
        try { parsed = JSON.parse(raw); } catch (error) { parsed = null; }
        if (!parsed || !Array.isArray(parsed.entries)) return;
        try {
          var balance = 0;
          parsed.entries.forEach(function (entry) {
            if (!entry) return;
            var amount = roundMoney(Number(entry.amount) || 0);
            if (entry.type === "存入" && entry.destination === "reserve") balance += amount;
            else if (entry.type === "资金划转" && entry.source === "living" && entry.destination === "reserve") balance += amount;
            else if (entry.type === "取出" && entry.source === "reserve") balance -= amount;
            else if (entry.type === "用于应急消费" && entry.source === "reserve") balance -= amount;
            else if (entry.type === "历史数据调整" && entry.destination === "reserve") balance += amount;
          });
          var legacyExpenses = [];
          try { legacyExpenses = JSON.parse(window.localStorage.getItem(EXPENSES_KEY)) || []; } catch (error) { legacyExpenses = []; }
          if (!Array.isArray(legacyExpenses)) legacyExpenses = [];
          var reserveFunded = legacyExpenses.filter(function (item) {
            return item && item.funding === "reserve";
          });
          window.localStorage.setItem(FUND_LEDGER_RESERVE_BACKUP_KEY, raw);
          window.localStorage.setItem(RESERVE_REMOVAL_KEY, JSON.stringify({
            version: 1,
            time: new Date().toISOString(),
            legacyReserveBalance: roundMoney(balance),
            ledgerEntryCount: parsed.entries.length,
            reserveFundedCount: reserveFunded.length,
            reserveFundedTotal: roundMoney(sumExpenses(reserveFunded)),
            note: "应急储备业务删除：旧账本已备份，余额不转入生活费；动用储备的历史消费改为计入生活费。"
          }));
          window.localStorage.removeItem(FUND_LEDGER_KEY);
        } catch (error) {}
      }

      /* 可支配资金口径（应急储备下线后）：月生活费 − 本月已记录消费。
       * 分类预算不预先扣除；历史 funding:"reserve" 的消费也计入本月消费。 */
      function settleFunds(now) {
        var monthKey = toMonthKey(now || new Date());
        var monthExpenses = state.expenses.filter(function (item) {
          return isCountableExpense(item) && item.date.indexOf(monthKey) === 0;
        });
        var monthSpent = sumExpenses(monthExpenses);
        return {
          monthSpent: monthSpent,
          ordinarySpent: monthSpent,
          ordinaryAvailable: roundMoney(state.settings.living - monthSpent)
        };
      }

      /* ---------- 预算计算 ---------- */
      function calculateMonthData() {
        var now = new Date();
        var books = settleFunds(now);
        var monthItems = getMonthExpenses(now);
        var spent = books.monthSpent;
        var unexpectedSpent = sumExpenses(monthItems.filter(isEmergencyExpense));
        var unexpectedBudget = state.settings.unexpected;
        var unexpectedRemaining = unexpectedBudget > 0 ? unexpectedBudget - unexpectedSpent : null;
        var unexpectedUsageRate = unexpectedBudget > 0 ? (unexpectedSpent / unexpectedBudget) * 100 : null;

        // 可支配资金 = 月生活费 − 本月已记录消费；分类预算不预先扣除。
        var consumableBudget = books.ordinaryAvailable;
        var remaining = books.ordinaryAvailable;
        var remainingDays = getRemainingDays(now);
        var todayAvailable = remaining / remainingDays;

        return {
          date: now,
          monthLabel: getMonthLabel(now),
          remainingDays: remainingDays,
          spent: roundMoney(spent),
          unexpectedSpent: roundMoney(unexpectedSpent),
          unexpectedBudget: roundMoney(unexpectedBudget),
          unexpectedRemaining: roundMoney(unexpectedRemaining),
          unexpectedUsageRate: unexpectedUsageRate,
          consumableBudget: roundMoney(consumableBudget),
          remaining: roundMoney(remaining),
          todayAvailable: roundMoney(todayAvailable),
          ordinarySpent: books.ordinarySpent
        };
      }

      /* ==========================================================================
         移动端生活费 PWA - 新增图表模块 (ES5 / 原生 JS / SVG 字符串拼接)
         口径铁律：isCountableExpense(item)，未记账日期按 0 参与，未设预算不画条
         ========================================================================== */

      /**
       * 1. #homeTrendChart 首页卡片：近14天迷你折线(含面积填充) + 右侧预算环形图
       * data: 可选预传数据，不传则内部实时计算
       */
      function renderHomeTrendChart(data, monthExpenses) {
          var container = document.getElementById('homeTrendChart');
          if (!container) return;

          var now = new Date();
          var days = [];
          var total14 = 0;
          var i, d, key, dayExps, daySum;

          // 1. 收集近14天数据（从13天前到今天）
          for (i = 13; i >= 0; i--) {
              d = shiftLocalDate(now, -i);
              key = toDateKey(d);
              dayExps = (state.expenses || []).filter(function(item) {
                  return item.date === key && isCountableExpense(item);
              });
              daySum = sumExpenses(dayExps);
              total14 += daySum;
              days.push({ key: key, date: d, sum: daySum });
          }

          var dailyAvg = total14 / 14;

          // 2. 本月预算及环形图计算
          var currentMonthExps = monthExpenses || getMonthExpenses(now);
          var totalSpentThisMonth = sumExpenses(currentMonthExps);
          var monthlyBudget = Number(state.settings && state.settings.living) || 0;
          var usagePercent = monthlyBudget > 0 ? Math.min(Math.round((totalSpentThisMonth / monthlyBudget) * 100), 999) : 0;
          var circleRadius = 26;
          var circleCircum = 2 * Math.PI * circleRadius;
          var strokeDashoffset = circleCircum - (Math.min(usagePercent, 100) / 100) * circleCircum;

          // 3. 构造左侧 Sparkline SVG
          var svgWidth = 170, svgHeight = 64;
          var pad = 6;
          var drawW = svgWidth - pad * 2;
          var drawH = svgHeight - pad * 2;
          var maxVal = 0;
          for (i = 0; i < days.length; i++) {
              if (days[i].sum > maxVal) maxVal = days[i].sum;
          }
          if (maxVal === 0) maxVal = 1;

          var points = [];
          var stepX = drawW / (days.length - 1);
          for (i = 0; i < days.length; i++) {
              var px = pad + i * stepX;
              var py = pad + drawH - (days[i].sum / maxVal) * drawH;
              points.push({ x: px, y: py, sum: days[i].sum, key: days[i].key });
          }

          var polylinePoints = '';
          var polygonPoints = pad + ',' + (pad + drawH) + ' ';
          for (i = 0; i < points.length; i++) {
              polylinePoints += points[i].x.toFixed(1) + ',' + points[i].y.toFixed(1) + ' ';
              polygonPoints += points[i].x.toFixed(1) + ',' + points[i].y.toFixed(1) + ' ';
          }
          polygonPoints += (pad + drawW) + ',' + (pad + drawH);

          var sparklineSvg = '<svg class="chart2-sparkline" viewBox="0 0 ' + svgWidth + ' ' + svgHeight + '" width="100%" height="100%">' +
              '<polygon points="' + escapeHtml(polygonPoints) + '" fill="var(--accent-light)" opacity="0.4" />' +
              '<polyline points="' + escapeHtml(polylinePoints) + '" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />' +
              (points.length > 0 ? '<circle cx="' + points[points.length - 1].x.toFixed(1) + '" cy="' + points[points.length - 1].y.toFixed(1) + '" r="3.5" fill="var(--accent)" />' : '') +
              '</svg>';

          // 4. 构造右侧环形图 SVG
          var ringSvg = '<svg class="chart2-ring" viewBox="0 0 70 70" width="60" height="60">' +
              '<circle cx="35" cy="35" r="' + circleRadius + '" fill="none" stroke="var(--line)" stroke-width="6" />' +
              '<circle cx="35" cy="35" r="' + circleRadius + '" fill="none" stroke="var(--accent)" stroke-width="6" stroke-dasharray="' + circleCircum.toFixed(1) + '" stroke-dashoffset="' + strokeDashoffset.toFixed(1) + '" stroke-linecap="round" transform="rotate(-90 35 35)" />' +
              '<text x="35" y="38" text-anchor="middle" font-size="12" font-weight="bold" fill="var(--text)">' + usagePercent + '%</text>' +
              '</svg>';

          // 5. 组装 HTML
          var html = '<div class="chart2-home-wrap" data-total="' + total14.toFixed(2) + '" data-avg="' + dailyAvg.toFixed(2) + '">' +
              '<div class="chart2-home-left">' +
                  '<div class="chart2-sparkline-box">' + sparklineSvg + '</div>' +
                  '<div class="chart2-sparkline-meta"><span>近14天合计：<strong>' + escapeHtml(formatMoney(total14)) + '</strong></span><span>日均：' + escapeHtml(formatMoney(dailyAvg)) + '</span></div>' +
              '</div>' +
              '<div class="chart2-home-right">' +
                  ringSvg +
                  '<div class="chart2-ring-label">本月已花 ' + escapeHtml(formatMoney(totalSpentThisMonth)) + '</div>' +
              '</div>' +
              '</div>' +
              '<div class="chart2-footnote">注：未记账日期按 ¥0 参与趋势（未记账≠没消费）</div>';

          if (total14 === 0 && totalSpentThisMonth === 0) { container.innerHTML = '<p class="empty-records">暂无消费记录，记一笔后这里会显示近14天趋势</p>'; return; }
          container.innerHTML = html;
          container.classList.add('chart-anim');
      }

      /**
       * 2. #budgetUsageChart 预算页：各分类预算用量横向条形
       */
      function renderBudgetUsageChart(monthExpenses) {
          var container = document.getElementById('budgetUsageChart');
          if (!container) return;

          var now = new Date();
          var currentMonthExps = monthExpenses || getMonthExpenses(now);

          var categories = [
              { key: 'study', label: '学习成长' },
              { key: 'fixed', label: '固定支出' },
              { key: 'entertainment', label: '娱乐消费' },
              { key: 'nonmeal', label: '非正餐' },
              { key: 'unexpected', label: '应急支出' }
          ];

          var html = '<div class="chart2-budget-list">';
          var hasAnyBudget = false;

          for (var i = 0; i < categories.length; i++) {
              var cat = categories[i];
              var bData = getCategoryBudgetData(cat.label, Number(state.settings[cat.key]) || 0, currentMonthExps);
        
              var spent = bData.spent || 0;
              var budget = bData.total || 0;
              var hasBudget = bData.budgetSet;
              var usageRate = bData.usageRate || 0;

              if (hasBudget) {
                  hasAnyBudget = true;
              }

              var barWidth = Math.min(usageRate, 100);
              var isOver = usageRate > 100;
              var overAmount = isOver ? spent - budget : 0;

              html += '<div class="chart2-budget-item" data-category="' + escapeHtml(cat.key) + '" data-rate="' + usageRate.toFixed(1) + '">';
              html += '<div class="chart2-budget-header">';
              html += '<span class="chart2-budget-name">' + escapeHtml(cat.label) + '</span>';
              if (hasBudget) {
                  html += '<span class="chart2-budget-nums ' + (isOver ? 'is-over' : '') + '">' +
                      escapeHtml(formatMoney(spent)) + ' / ' + escapeHtml(formatMoney(budget)) + 
                      ' <small>(' + usageRate + '%)</small>' +
                      '</span>';
              } else {
                  html += '<span class="chart2-budget-nums chart2-muted">未设预算</span>';
              }
              html += '</div>';

              if (hasBudget) {
                  html += '<div class="chart2-bar-track">';
                  html += '<div class="chart2-bar-fill ' + (isOver ? 'is-over-fill' : '') + '" style="width: ' + barWidth + '%;"></div>';
                  html += '</div>';
                  if (isOver) {
                      html += '<div class="chart2-budget-alert">已超支 ' + escapeHtml(formatMoney(overAmount)) + '</div>';
                  }
              } else {
                  html += '<div class="chart2-bar-track"><div class="chart2-bar-fill chart2-empty-fill" style="width: 0%;"></div></div>';
              }
              html += '</div>';
          }

          html += '</div>';
          if (!hasAnyBudget) {
              html += '<div class="chart2-empty-tip">您尚未设置生活费预算，建议前往设置页配置。</div>';
          }

          container.innerHTML = html;
          container.classList.add('chart-anim');
      }

      /**
       * 3. #cumulativeChart 统计页：本月累计消费折线 vs 预算节奏线
       */
      function renderCumulativeChart(statistics) {
          var container = document.getElementById('cumulativeChart');
          if (!container) return;

          var now = new Date();
          var year = now.getFullYear();
          var month = now.getMonth();
          var daysInMonth = new Date(year, month + 1, 0).getDate();
          var currentDay = now.getDate();

          var monthlyBudget = Number(state.settings && state.settings.living) || 0;
  
          // 计算每天的实际消费与累计
          var dailyTotals = [];
          var runningSum = 0;
          var i, d, key, daySum, dayList;

          for (i = 1; i <= daysInMonth; i++) {
              d = new Date(year, month, i);
              if (i <= currentDay) {
                  key = toDateKey(d);
                  dayList = (state.expenses || []).filter(function(item) {
                      return item.date === key && isCountableExpense(item);
                  });
                  daySum = sumExpenses(dayList);
                  runningSum += daySum;
                  dailyTotals.push(runningSum);
              } else {
                  dailyTotals.push(null); // 未来日期不计入当前累计
              }
          }

          var currentCumulative = runningSum;
          var expectedPace = (monthlyBudget / daysInMonth) * currentDay;
          var diff = currentCumulative - expectedPace;
          var diffStr = (diff >= 0 ? '超前 ' : '落后 ') + formatMoney(Math.abs(diff));

          // SVG 渲染
          var svgW = 320, svgH = 160;
          var padLeft = 40, padRight = 15, padTop = 15, padBottom = 25;
          var w = svgW - padLeft - padRight;
          var h = svgH - padTop - padBottom;

          // 确定纵轴最大值
          var maxVal = monthlyBudget > 0 ? monthlyBudget : 1;
          for (i = 0; i < dailyTotals.length; i++) {
              if (dailyTotals[i] !== null && dailyTotals[i] > maxVal) {
                  maxVal = dailyTotals[i];
              }
          }

          var stepX = w / (daysInMonth - 1 || 1);
    
          // 生成预算节奏线坐标 (从 0,0 到 daysInMonth, monthlyBudget)
  
          // 生成实际累计消费折线坐标
            var actualPointsList = [];
          for (i = 0; i < dailyTotals.length; i++) {
              if (dailyTotals[i] !== null) {
                  var px = padLeft + i * stepX;
                  var py = padTop + h - (dailyTotals[i] / maxVal) * h;
                  actualPointsList.push({ x: px, y: py, val: dailyTotals[i] });
                    }
          }

          var polylineHtml = '';
          if (actualPointsList.length > 0) {
              var pStr = '';
              for (i = 0; i < actualPointsList.length; i++) {
                  pStr += actualPointsList[i].x.toFixed(1) + ',' + actualPointsList[i].y.toFixed(1) + ' ';
              }
              polylineHtml = '<polyline points="' + escapeHtml(pStr.trim()) + '" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />';
          }

          var svgHtml = '<svg class="chart2-svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" width="100%" height="100%">' +
              // 网格与坐标轴
              '<line x1="' + padLeft + '" y1="' + (padTop + h) + '" x2="' + (padLeft + w) + '" y2="' + (padTop + h) + '" stroke="var(--line)" stroke-width="1" />' +
              '<line x1="' + padLeft + '" y1="' + padTop + '" x2="' + padLeft + '" y2="' + (padTop + h) + '" stroke="var(--line)" stroke-width="1" />' +
              // 预算节奏参考线 (虚线)
              '<line x1="' + padLeft + '" y1="' + (padTop + h) + '" x2="' + (padLeft + w) + '" y2="' + (padTop + h - (monthlyBudget / maxVal) * h).toFixed(1) + '" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4,4" />' +
              // 实际折线
              polylineHtml +
              // 轴标签
              '<text x="' + (padLeft - 5) + '" y="' + (padTop + 5) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + escapeHtml(formatMoney(maxVal)) + '</text>' +
              '<text x="' + (padLeft - 5) + '" y="' + (padTop + h) + '" text-anchor="end" font-size="10" fill="var(--muted)">¥0</text>' +
              '<text x="' + padLeft + '" y="' + (padTop + h + 15) + '" text-anchor="start" font-size="10" fill="var(--muted)">1日</text>' +
              '<text x="' + (padLeft + w) + '" y="' + (padTop + h + 15) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + daysInMonth + '日</text>' +
              '</svg>';

          var html = '<div class="chart2-card" data-current="' + currentCumulative.toFixed(2) + '" data-diff="' + diff.toFixed(2) + '">' +
              '<div class="chart2-legend-row">' +
                  '<span class="chart2-legend-item"><i class="chart2-dot actual"></i>本月累计消费</span>' +
                  '<span class="chart2-legend-item"><i class="chart2-dot pace"></i>预算匀速节奏</span>' +
              '</div>' +
              '<div class="chart2-chart-box">' + svgHtml + '</div>' +
              '<div class="chart2-pace-summary">当前累计 <strong>' + escapeHtml(formatMoney(currentCumulative)) + '</strong>，较预算节奏 <span class="' + (diff >= 0 ? 'is-over' : 'is-safe') + '">' + escapeHtml(diffStr) + '</span></div>' +
              '</div>';

          container.innerHTML = html;
          container.classList.add('chart-anim');
      }

      /**
       * 4. #monthlyCompareChart 统计页：近6个月总消费柱状图 + 星期规律小图
       */
      function renderMonthlyCompareChart() {
          var container = document.getElementById('monthlyCompareChart');
          if (!container) return;

          var now = new Date();
          var monthsData = [];
          var i, y, m, d, mExps, mSum;

          // 1. 收集近6个月数据
          for (i = 5; i >= 0; i--) {
              d = new Date(now.getFullYear(), now.getMonth() - i, 1);
              y = d.getFullYear();
              m = d.getMonth();
        
              // 计算该月消费
              var monthPrefix = y + '-' + String(m + 1).padStart(2, '0');
              mExps = (state.expenses || []).filter(function(item) {
                  return String(item.date).slice(0, 7) === monthPrefix && isCountableExpense(item);
              });
              mSum = sumExpenses(mExps);
              monthsData.push({
                  year: y,
                  month: m,
                  label: (m + 1) + '月',
                  amount: mSum,
                  isCurrent: (i === 0)
              });
          }

          // 2. 星期规律数据计算（基于全部历史数据）
          // 星期 1~7 对应下标 1~6,0
          var weekStats = { 1: {sum:0, count:0}, 2: {sum:0, count:0}, 3: {sum:0, count:0}, 4: {sum:0, count:0}, 5: {sum:0, count:0}, 6: {sum:0, count:0}, 0: {sum:0, count:0} };
          var recordedDays = {}; // 记录有哪些具体日期有消费记录，避免重复计算天数
    
          if (state.expenses && state.expenses.length > 0) {
              for (i = 0; i < state.expenses.length; i++) {
                  var ex = state.expenses[i];
                  if (isCountableExpense(ex)) {
                      var dp = String(ex.date).split('-'); var exDate = new Date(Number(dp[0]), Number(dp[1]) - 1, Number(dp[2]));
                      var dateKey = String(ex.date);
                      var wk = exDate.getDay();
                
                      weekStats[wk].sum += Number(ex.amount) || 0;
                      if (!recordedDays[dateKey + '_' + wk]) {
                          recordedDays[dateKey + '_' + wk] = true;
                          weekStats[wk].count += 1;
                      }
                  }
              }
          }

          var weekLabels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
          var weekOrder = [1, 2, 3, 4, 5, 6, 0]; // 周一到周日
          var weekAvgs = [];
          var maxWeekAvg = 1;

          for (i = 0; i < weekOrder.length; i++) {
              var wDay = weekOrder[i];
              var stat = weekStats[wDay];
              var avg = stat.count > 0 ? (stat.sum / stat.count) : 0;
              if (avg > maxWeekAvg) maxWeekAvg = avg;
              weekAvgs.push({ label: weekLabels[wDay], avg: avg });
          }

          // 3. 渲染每月柱状图 SVG
          var svgW = 320, svgH = 130;
          var padTop = 20, padBottom = 25, padX = 20;
          var w = svgW - padX * 2;
          var h = svgH - padTop - padBottom;
          var maxMonthVal = 1;
          for (i = 0; i < monthsData.length; i++) {
              if (monthsData[i].amount > maxMonthVal) maxMonthVal = monthsData[i].amount;
          }

          var barWidth = w / monthsData.length - 10;
          var monthSvgHtml = '<svg class="chart2-svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" width="100%" height="100%">';
    
          for (i = 0; i < monthsData.length; i++) {
              var mItem = monthsData[i];
              var bH = (mItem.amount / maxMonthVal) * h;
              var bx = padX + i * (w / monthsData.length) + 5;
              var by = padTop + h - bH;
              var fillClass = mItem.isCurrent ? 'var(--accent)' : 'var(--muted)';
              var opacity = mItem.isCurrent ? '1' : '0.4';

              monthSvgHtml += '<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barWidth.toFixed(1) + '" height="' + bH.toFixed(1) + '" rx="4" fill="' + fillClass + '" opacity="' + opacity + '" data-month="' + mItem.label + '" data-amount="' + mItem.amount + '" />';
              // 柱顶金额简写
              if (mItem.amount > 0) {
                  monthSvgHtml += '<text x="' + (bx + barWidth / 2).toFixed(1) + '" y="' + (by - 5).toFixed(1) + '" text-anchor="middle" font-size="9" fill="var(--muted)">' + Math.round(mItem.amount) + '</text>';
              }
              // 月份标签
              monthSvgHtml += '<text x="' + (bx + barWidth / 2).toFixed(1) + '" y="' + (padTop + h + 15).toFixed(1) + '" text-anchor="middle" font-size="10" fill="var(--text)">' + escapeHtml(mItem.label) + '</text>';
          }
          monthSvgHtml += '</svg>';

          // 4. 渲染星期规律小图 SVG
          var wkSvgW = 320, wkSvgH = 100;
          var wkPadTop = 15, wkPadBottom = 20, wkPadX = 20;
          var wkW = wkSvgW - wkPadX * 2;
          var wkH = wkSvgH - wkPadTop - wkPadBottom;
          var wkBarWidth = wkW / weekAvgs.length - 8;

          var weekSvgHtml = '<svg class="chart2-svg" viewBox="0 0 ' + wkSvgW + ' ' + wkSvgH + '" width="100%" height="100%">';
          for (i = 0; i < weekAvgs.length; i++) {
              var wItem = weekAvgs[i];
              var wbH = (wItem.avg / maxWeekAvg) * wkH;
              var wbx = wkPadX + i * (wkW / weekAvgs.length) + 4;
              var wby = wkPadTop + wkH - wbH;

              weekSvgHtml += '<rect x="' + wbx.toFixed(1) + '" y="' + wby.toFixed(1) + '" width="' + wkBarWidth.toFixed(1) + '" height="' + wbH.toFixed(1) + '" rx="3" fill="var(--accent)" opacity="0.7" />';
              weekSvgHtml += '<text x="' + (wbx + wkBarWidth / 2).toFixed(1) + '" y="' + (wkPadTop + wkH + 14).toFixed(1) + '" text-anchor="middle" font-size="10" fill="var(--text)">' + escapeHtml(wItem.label) + '</text>';
          }
          weekSvgHtml += '</svg>';

          // 5. 组装最终HTML
          var html = '<div class="chart2-section">' +
              '<div class="chart2-subtitle">近6个月总消费趋势</div>' +
              '<div class="chart2-chart-box">' + monthSvgHtml + '</div>' +
              '</div>' +
              '<div class="chart2-section chart2-divider">' +
              '<div class="chart2-subtitle">星期消费规律 <small class="chart2-muted">（历史总消费 / 有记录天数）</small></div>' +
              '<div class="chart2-chart-box">' + weekSvgHtml + '</div>' +
              '</div>';

          container.innerHTML = html;
          container.classList.add('chart-anim');
      }

      /* ---------- 渲染首页数据 ---------- */
      function getBudgetHealthStatus(total, spent) {
        if (!(total > 0)) {
          return { key: "yellow", emoji: "🟡", text: "尚未设置" };
        }
        var remaining = total - spent;
        var remainingRatio;

        if (remaining < 0) {
          return { key: "over", emoji: "🚨", text: "已超支" };
        }

        remainingRatio = total > 0 ? (remaining / total) * 100 : 100;

        if (remainingRatio > 50) {
          return { key: "green", emoji: "🟢", text: "正常" };
        }
        if (remainingRatio >= 20) {
          return { key: "yellow", emoji: "🟡", text: "注意控制" };
        }
        return { key: "red", emoji: "🔴", text: "预算紧张" };
      }

      function isEmergencyExpense(item) {
        return getExpenseGroup(item) === UNEXPECTED_CATEGORY;
      }

      function getCategoryBudgetData(categoryName, total, monthExpenses) {
        var spent = sumExpenses(monthExpenses.filter(function (item) {
          return getExpenseGroup(item) === categoryName;
        }));
        var budgetSet = total > 0;
        var remaining = budgetSet ? roundMoney(total - spent) : null;
        var usageRate = budgetSet ? (spent / total) * 100 : null;

        return {
          category: categoryName,
          total: roundMoney(total),
          spent: spent,
          remaining: remaining,
          usageRate: usageRate,
          budgetSet: budgetSet,
          hasRecords: monthExpenses.some(function (item) {
            return getExpenseGroup(item) === categoryName;
          })
        };
      }

      function getEmergencyBudgetData(total, monthExpenses) {
        return getCategoryBudgetData(UNEXPECTED_CATEGORY, total, monthExpenses);
      }

      function getFixedCategoryBudgetData(total, monthExpenses) {
        return getCategoryBudgetData(FIXED_CATEGORY, total, monthExpenses);
      }

      function getNonmealBudgetData(total, monthExpenses) {
        return getCategoryBudgetData(NONMEAL_CATEGORY, total, monthExpenses);
      }

      function isFixedExpense(item) {
        return getExpenseGroup(item) === FIXED_CATEGORY;
      }

      function isNonmealExpense(item) {
        return getExpenseGroup(item) === NONMEAL_CATEGORY;
      }

      function getEmergencyHealthStatus(total, spent) {
        if (!(total > 0)) {
          return { key: "yellow", text: "尚未设置" };
        }
        var remaining = total - spent;
        var ratio = (remaining / total) * 100;
        if (remaining < 0) return { key: "over", text: "已超支" };
        if (ratio >= 80) return { key: "green", text: "安全" };
        if (ratio >= 50) return { key: "yellow", text: "注意" };
        return { key: "red", text: "偏低" };
      }

      function renderHomeBudgetCard(prefix, data) {
        var status = prefix === "unexpected"
          ? getEmergencyHealthStatus(data.total, data.spent)
          : getBudgetHealthStatus(data.total, data.spent);
        var remainingElement = document.getElementById(prefix + "BudgetRemaining");
        var usedElement = document.getElementById(prefix + "BudgetUsed");
        var usageElement = document.getElementById(prefix + "BudgetUsage");
        var batteryElement = document.getElementById(prefix + "BudgetBattery");
        var statusElement = document.getElementById(prefix + "BudgetStatus");
        var progressElement = document.getElementById(prefix + "BudgetProgress");
        var recordedLabel = data.hasRecords ? "已记录 ¥" + formatMoney(data.spent) : "尚未记录";

        if (!data.budgetSet) {
          remainingElement.textContent = recordedLabel;
          usedElement.textContent = "尚未设置预算";
          usageElement.textContent = "尚未设置预算";
          if (batteryElement) batteryElement.textContent = "尚未设置预算";
          statusElement.textContent = "尚未设置";
          statusElement.className = "budget-card-status yellow";
          progressElement.className = "budget-progress-fill yellow";
          progressElement.style.width = "0%";
          return;
        }

        remainingElement.textContent =
          (data.remaining < 0 ? "-¥" : "¥") +
          formatMoney(data.remaining) +
          " / ¥" + formatMoney(data.total);
        usedElement.textContent = recordedLabel;
        usageElement.textContent = data.hasRecords ? formatPercent(data.usageRate) : "尚未记录";
        if (batteryElement) {
          batteryElement.textContent = "使用进度";
        }
        statusElement.textContent = status.text;
        statusElement.className = "budget-card-status " + status.key;
        progressElement.className = "budget-progress-fill " + status.key;
        progressElement.style.width = data.hasRecords ? Math.max(0, Math.min(100, data.usageRate)) + "%" : "0%";
      }

      function renderDisposableFunds(data) {
        var setValue = function (id, value) { var element = document.getElementById(id); if (element) element.textContent = value; };
        setAnimatedMoney(document.getElementById("disposableRemaining"), (data.remaining < 0 ? "-¥" : "¥") + formatMoney(data.remaining));
        setValue("fundLiving", "¥" + formatMoney(state.settings.living));
        setValue("fundSpent", "¥" + formatMoney(data.spent));
        setValue("fundEmergency", "¥" + formatMoney(state.settings.unexpected));
      }

      function renderDailyDiningHome(data, monthExpenses) {
        var now = new Date();
        var daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        var monthlyDiningBudget = roundMoney(state.settings.dailyDining * daysInMonth);
        var monthDiningSpent = sumExpenses(monthExpenses.filter(function (item) { return getExpenseGroup(item) === "正餐"; }));
        var diningRemaining = roundMoney(monthlyDiningBudget - monthDiningSpent);
        var todayDiningBudget = roundMoney(diningRemaining / getRemainingDays(now));
        var todayKey = toDateKey(now);
        var todayDiningSpent = sumExpenses(state.expenses.filter(function (item) { return item.date === todayKey && getExpenseGroup(item) === "正餐"; }));
        var usage = todayDiningBudget > 0 ? (todayDiningSpent / todayDiningBudget) * 100 : 0;
        var status = usage > 100 ? { key: "over", text: "已超支" } : (usage >= 80 ? { key: "red", text: "偏低" } : (usage >= 60 ? { key: "yellow", text: "注意" } : { key: "green", text: "正常" }));
        var setText = function (id, value) { var element = document.getElementById(id); if (element) element.textContent = value; };
        setText("dailyDiningUsageText", "已用 " + formatPercent(usage));
        setText("dailyDiningAmount", "¥" + formatMoney(todayDiningSpent) + " / ¥" + formatMoney(todayDiningBudget));
        setText("dailyDiningRemaining", "剩余 ¥" + formatMoney(todayDiningBudget - todayDiningSpent));
        setText("dailyDiningFormula", "餐饮预算剩余 ¥" + formatMoney(diningRemaining) + " ÷ 剩余" + getRemainingDays(now) + "天 = 今日餐饮预算 ¥" + formatMoney(todayDiningBudget));
        var statusElement = document.getElementById("dailyDiningStatus");
        if (statusElement) { statusElement.textContent = status.text; statusElement.className = "budget-card-status " + status.key; }
        var progressElement = document.getElementById("dailyDiningProgress");
        if (progressElement) { progressElement.className = "budget-progress-fill " + status.key; progressElement.style.width = Math.max(0, Math.min(100, usage)) + "%"; }
      }

      function renderForecastHome() {
        var statistics = calculateStatistics();
        var remainingElement = document.getElementById("forecastBigRemaining");
        var statusElement = document.getElementById("forecastBigStatus");
        var basisElement = document.getElementById("forecastBasis");
        if (statistics.monthExpenseCount === 0) {
          if (remainingElement) remainingElement.textContent = "暂无数据";
          if (statusElement) statusElement.textContent = "本月还没有已记录账目";
          if (basisElement) basisElement.textContent = "未记账 ≠ 当天没消费；记录后再查看估算。";
          return;
        }
        if (remainingElement) remainingElement.textContent = "¥" + formatMoney(statistics.monthSpent);
        if (statusElement) statusElement.textContent = "这是已记录金额，不是月末预测";
        if (basisElement) basisElement.textContent = "本月 " + statistics.recordedDayCount + " 个有记账日期，有记账日均 ¥" + formatMoney(statistics.averageDailySpent) + "。未记账 ≠ 当天没消费。";
      }

      function renderFinancialHealth(data, monthExpenses) {
        var statistics = calculateStatistics();
        var emergency = getEmergencyBudgetData(state.settings.unexpected, monthExpenses);
        var scoreElement = document.getElementById("financialHealthScore");
        var statusElement = document.getElementById("financialHealthStatus");
        var progressElement = document.getElementById("financialHealthProgress");
        var details = document.getElementById("financialHealthDetails");
        if (statistics.recordedDayCount < 3) {
          if (scoreElement) scoreElement.textContent = "—";
          if (statusElement) { statusElement.textContent = "数据不足"; statusElement.className = "budget-card-status yellow"; }
          if (progressElement) { progressElement.className = "budget-progress-fill yellow"; progressElement.style.width = "0%"; }
          if (details) details.textContent = "数据不足，暂无法评估。没有记账不代表消费表现优秀。";
          return;
        }
        var categories = [
          getCategoryBudgetData("学习成长", state.settings.study, monthExpenses),
          getCategoryBudgetData("娱乐消费", state.settings.entertainment, monthExpenses),
          getNonmealBudgetData(state.settings.nonmeal, monthExpenses),
          emergency,
          getFixedCategoryBudgetData(state.settings.fixed, monthExpenses)
        ].filter(function (item) { return item.budgetSet; });
        var parts = [];
        if (categories.length > 0) {
          parts.push({
            label: "已设预算的执行",
            score: categories.reduce(function (total, item) {
              return total + Math.max(0, Math.min(1, item.remaining / item.total));
            }, 0) / categories.length
          });
        }
        parts.push({ label: "本月已过日期中的记账覆盖", score: Math.max(0, Math.min(1, statistics.recordedDayCount / statistics.date.getDate())) });
        if (parts.length < 2) {
          if (scoreElement) scoreElement.textContent = "—";
          if (statusElement) { statusElement.textContent = "数据不足"; statusElement.className = "budget-card-status yellow"; }
          if (progressElement) { progressElement.className = "budget-progress-fill yellow"; progressElement.style.width = "0%"; }
          if (details) details.textContent = "数据不足，暂无法评估。可核对的预算或资金目标还不够。";
          return;
        }
        var score = Math.round(parts.reduce(function (total, item) { return total + item.score; }, 0) / parts.length * 100);
        var status = score >= 80 ? { key: "green", text: "良好" } : (score >= 60 ? { key: "yellow", text: "注意" } : { key: "red", text: "偏低" });
        if (scoreElement) scoreElement.textContent = score + " / 100";
        if (statusElement) { statusElement.textContent = status.text; statusElement.className = "budget-card-status " + status.key; }
        if (progressElement) { progressElement.className = "budget-progress-fill " + status.key; progressElement.style.width = score + "%"; }
        if (details) details.innerHTML = parts.map(function (item) {
          return "<div><span>" + escapeHtml(item.label) + "</span><strong>" + Math.round(item.score * 100) + "</strong></div>";
        }).join("") + "<div><span>综合得分</span><strong>" + score + "/100</strong></div>";
      }

      function renderHomeRecentRecords() {
        var list = document.getElementById("homeRecentRecords");
        if (!list) return;
        list.textContent = "";
        var recent = getRecentExpenses(3);
        if (recent.length === 0) { var empty = document.createElement("p"); empty.className = "empty-records"; empty.textContent = "暂无消费记录"; list.appendChild(empty); return; }
        recent.forEach(function (item) {
          var row = document.createElement("div");
          var visual = getRecordVisual(item.category);
          row.className = "record-item " + visual.className;

          var info = document.createElement("div");
          info.className = "record-info";
          var category = document.createElement("strong");
          category.className = "record-category";
          category.textContent = visual.icon + " " + item.category;
          var date = document.createElement("span");
          date.className = "record-date";
          date.textContent = item.date;
          info.appendChild(category);
          info.appendChild(date);

          var amount = document.createElement("strong");
          amount.className = "record-amount";
          amount.textContent = "¥" + formatMoney(item.amount);
          row.appendChild(info);
          row.appendChild(amount);
          list.appendChild(row);
        });
      }

      function renderHomeHealth(items) {
        elements.budgetHealthList.textContent = "";

        var fragment = document.createDocumentFragment();
        items.forEach(function (item) {
          var status = item.name === "应急支出"
            ? getEmergencyHealthStatus(item.total, item.spent)
            : getBudgetHealthStatus(item.total, item.spent);
          var healthText = status.text === "注意控制" ? "偏高" : (status.text === "预算紧张" ? "紧张" : status.text);
          var row = document.createElement("div");
          row.className = "health-item " + status.key;
          row.textContent = item.name + "预算" + healthText;
          row.addEventListener("click", function () { openPage("budgetPage"); });
          fragment.appendChild(row);
        });

        elements.budgetHealthList.appendChild(fragment);
      }

      function formatLoggedAmount(hasRecords, amount, emptyText) {
        return hasRecords ? "¥" + formatMoney(amount) : emptyText;
      }

      function renderHomeOverview() {
        var statistics = calculateStatistics();

        elements.homeTodaySpent.textContent = formatLoggedAmount(statistics.todayHasRecords, statistics.todaySpent, "尚未记录");
        elements.homeWeekSpent.textContent = formatLoggedAmount(statistics.weekHasRecords, statistics.weekSpent, "尚未记录");
        elements.homeMonthSpent.textContent = formatLoggedAmount(statistics.monthExpenseCount > 0, statistics.monthSpent, "暂无记录");
      }

      function dateFromKey(dateKey) {
        var parts = String(dateKey).split("-");
        return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      }

      function getUniqueExpenseDates() {
        var seen = {};
        state.expenses.forEach(function (item) {
          seen[item.date] = true;
        });
        return Object.keys(seen).sort(function (first, second) {
          return second.localeCompare(first);
        });
      }

      function calculateStreak() {
        var dates = getUniqueExpenseDates();
        if (dates.length === 0) {
          return 0;
        }

        var today = new Date();
        var todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        var latest = dateFromKey(dates[0]);
        var gap = Math.round((todayStart - latest) / 86400000);

        if (gap > 1) {
          return 0;
        }

        var streak = 1;
        for (var index = 1; index < dates.length; index += 1) {
          var previous = dateFromKey(dates[index - 1]);
          var current = dateFromKey(dates[index]);
          var dayGap = Math.round((previous - current) / 86400000);
          if (dayGap !== 1) {
            break;
          }
          streak += 1;
        }
        return streak;
      }

      function getCurrentWeekKey() {
        return getWeekStartKey(new Date());
      }

      function countConsecutiveConfirmedDays(predicate) {
        var dates = getUniqueExpenseDates();
        var count = 0;
        var previous = null;
        for (var index = 0; index < dates.length; index += 1) {
          var current = dateFromKey(dates[index]);
          if (previous) {
            var gap = Math.round((previous - current) / 86400000);
            if (gap !== 1) break;
          }
          previous = current;
          if (!predicate(dates[index])) break;
          count += 1;
        }
        return count;
      }

      function countMilkFreeDays() {
        return countConsecutiveConfirmedDays(function (dayKey) {
          return !state.expenses.some(function (item) {
            return item.date === dayKey &&
              (item.subcategory === "奶茶饮料" || item.category === "奶茶饮料" || item.category === "奶茶");
          });
        });
      }

      function hasWeekReview() {
        var weekKey = getCurrentWeekKey();
        return getReviewHistory().some(function (review) {
          return review && review.week === weekKey;
        });
      }

      function getReviewHistory() {
        return readJsonArray(REVIEW_KEY).list;
      }

      function saveReviewHistory(history) {
        return writeJsonArray(REVIEW_KEY, history);
      }

      /* ---------- 月度与周度复盘 ---------- */
      function renderReviewEntry() {
        var button = document.getElementById("openReviewButton");
        var weekButton = document.getElementById("openWeekReviewButton");
        var tip = document.getElementById("reviewEntryTip");
        var monthKey = toMonthKey(new Date());
        var reviewed = getReviewHistory().some(function (review) {
          return review && review.month === monthKey;
        });
        var weekReviewed = hasWeekReview();
        if (button) {
          button.textContent = reviewed ? "✅ 本月已复盘" : "📋 月复盘";
          button.disabled = reviewed;
        }
        if (weekButton) {
          weekButton.textContent = weekReviewed ? "✅ 本周已复盘" : "📅 周复盘";
          weekButton.disabled = weekReviewed;
        }
        if (tip) {
          tip.textContent = reviewed && weekReviewed
            ? "本周与本月复盘均已完成，下个周期可再次复盘。"
            : reviewed
              ? "本月复盘已完成，还可完成本周复盘。"
              : weekReviewed
                ? "本周复盘已完成，还可完成本月复盘。"
                : "定期回看已记录的消费，逐步了解自己的消费结构。";
        }
      }

      function openReviewModal() {
        var monthKey = toMonthKey(new Date());
        if (getReviewHistory().some(function (review) { return review && review.month === monthKey; })) {
          showToast("本月已完成复盘");
          return;
        }
        var statistics = calculateStatistics();
        var now = new Date();
        var monthExpenses = getMonthExpenses(now);
        var keyword = getMonthlyKeyword();
        document.getElementById("reviewMonthLabel").textContent = now.getFullYear() + " 年 " + (now.getMonth() + 1) + " 月消费复盘";
        document.getElementById("reviewSummary").innerHTML =
          "<div><span>本月支出</span><strong>" + formatLoggedAmount(statistics.monthExpenseCount > 0, statistics.monthSpent, "暂无记录") + "</strong></div>" +
          "<div><span>记账笔数</span><strong>" + monthExpenses.length + " 笔</strong></div>" +
          "<div><span>有记账日期</span><strong>" + statistics.recordedDayCount + " 天</strong></div>" +
          "<div><span>日均（按已过自然日）</span><strong>" + (statistics.monthExpenseCount > 0 ? "¥" + formatMoney(statistics.monthSpent / now.getDate()) : "暂无记录") + "</strong></div>" +
          "<div><span>最高分类</span><strong>" + escapeHtml(statistics.highestCategory ? statistics.highestCategory.category : "暂无") + "</strong></div>";
        var keywordElement = document.getElementById("reviewKeyword");
        if (keyword) {
          keywordElement.textContent = "本月关键词：" + keyword;
          keywordElement.hidden = false;
        } else {
          keywordElement.hidden = true;
        }
        document.getElementById("reviewModal").hidden = false;
        var reviewNote = document.getElementById("reviewAnalysisNote");
        if (reviewNote) {
          reviewNote.textContent = statistics.recordedDayCount < 2
            ? "只有很少的记账日，不能推断整月习惯，也不做环比。"
            : "下月仍按实际记账来看。预算目标不是已经花出的钱。";
        }
      }

      function confirmMonthlyReview() {
        var monthKey = toMonthKey(new Date());
        var history = getReviewHistory();
        var alreadyReviewed = history.some(function (review) {
          return review && review.month === monthKey;
        });
        if (!alreadyReviewed) {
          history.push({ month: monthKey, reviewedAt: new Date().toISOString() });
          if (!saveReviewHistory(history)) {
            showToast("复盘记录保存失败，未标记完成。请检查浏览器存储后重试");
            return;
          }
          showToast("本月复盘已完成");
        } else {
          showToast("本月已完成复盘");
        }
        document.getElementById("reviewModal").hidden = true;
        renderReviewEntry();
      }

      function closeReviewModal() {
        document.getElementById("reviewModal").hidden = true;
      }

      function getWeekReviewData() {
        var weekKey = getCurrentWeekKey();
        var weekStart = dateFromKey(weekKey);
        var weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6);
        var weekEndKey = toDateKey(weekEnd);
        var weekExpenses = state.expenses.filter(function (item) {
          return isCountableExpense(item) && item.date >= weekKey && item.date <= weekEndKey;
        });
        var recordedDays = {};
        weekExpenses.forEach(function (item) { recordedDays[item.date] = true; });
        return {
          weekExpenses: weekExpenses,
          weekSpent: sumExpenses(weekExpenses),
          recordedDayCount: Object.keys(recordedDays).length,
          dailyBudget: Number(state.settings.dailyDining) || 0,
          weekKey: weekKey
        };
      }

      function openWeekReviewModal() {
        if (hasWeekReview()) {
          showToast("本周已完成复盘");
          return;
        }
        var data = getWeekReviewData();
        var weekStart = dateFromKey(data.weekKey);
        var label = (weekStart.getMonth() + 1) + " 月 " + weekStart.getDate() + " 日起的本周";
        document.getElementById("weekReviewLabel").textContent = label + "消费复盘";
        var expected = data.dailyBudget * 7;
        document.getElementById("weekReviewSummary").innerHTML =
          "<div><span>本周支出</span><strong>" + formatLoggedAmount(data.weekExpenses.length > 0, data.weekSpent, "尚未记录") + "</strong></div>" +
          "<div><span>记账笔数</span><strong>" + data.weekExpenses.length + " 笔</strong></div>" +
          "<div><span>有记账日期</span><strong>" + data.recordedDayCount + " 天</strong></div>" +
          "<div><span>餐饮基准</span><strong>¥" + formatMoney(expected) + "</strong></div>" +
          "<div><span>日均（按7个自然日）</span><strong>" + (data.weekExpenses.length > 0 ? "¥" + formatMoney(roundMoney(data.weekSpent / 7)) : "暂无记录") + "</strong></div>";
        document.getElementById("weekReviewModal").hidden = false;
        var weekNote = document.getElementById("weekReviewAnalysisNote");
        if (weekNote) {
          var topCategory = buildCategoryData(data.weekExpenses)[0];
          weekNote.textContent = data.recordedDayCount < 2
            ? "记录天数较少，不能据此判断整周习惯。"
            : "金额最高的分类是" + (topCategory ? topCategory.category : "暂无") + "。建议只对照同样有记录的日期，不把空白日当成零消费。";
        }
      }

      function confirmWeekReview() {
        var history = getReviewHistory();
        if (!hasWeekReview()) {
          history.push({ week: getCurrentWeekKey(), reviewedAt: new Date().toISOString() });
          if (!saveReviewHistory(history)) {
            showToast("复盘记录保存失败，未标记完成。请检查浏览器存储后重试");
            return;
          }
          showToast("本周复盘已完成");
        } else {
          showToast("本周已完成复盘");
        }
        document.getElementById("weekReviewModal").hidden = true;
        renderReviewEntry();
      }

      function closeWeekReviewModal() {
        document.getElementById("weekReviewModal").hidden = true;
      }

      function getMonthlyKeyword() {
        var monthExpenses = getMonthExpenses(new Date());
        var statistics = calculateStatistics();
        if (statistics.monthExpenseCount === 0) return "暂无本月记录";
        var study = getCategoryBudgetData("学习成长", state.settings.study, monthExpenses);
        var entertainment = getCategoryBudgetData("娱乐消费", state.settings.entertainment, monthExpenses);
        var nonmeal = getNonmealBudgetData(state.settings.nonmeal, monthExpenses);
        var milkTeaCount = monthExpenses.filter(function (item) { return item.subcategory === "奶茶饮料" || item.category === "奶茶饮料" || item.category === "奶茶"; }).length;
        if (milkTeaCount === 0 && countMilkFreeDays() >= 7) return "奶茶克星月";
        if (nonmeal.budgetSet && nonmeal.usageRate >= 80) return "非正餐控制月";
        if (entertainment.budgetSet && entertainment.usageRate >= 80) return "娱乐达人月";
        if (study.budgetSet && study.usageRate > 50) return "学习投入月";
        if (statistics.monthSpent > 0 && statistics.monthSpent < statistics.remaining) return "预算大师月";
        if (statistics.monthSpent > 0 && statistics.monthSpent < statistics.consumableBudget * 0.5) return "节俭达人月";
        return "稳健消费月";
      }

      function getMonthlySummary() {
        var statistics = calculateStatistics();
        var monthExpenses = getMonthExpenses(new Date());
        var study = getCategoryBudgetData("学习成长", state.settings.study, monthExpenses);
        var entertainment = getCategoryBudgetData("娱乐消费", state.settings.entertainment, monthExpenses);

        if (statistics.monthExpenseCount === 0) {
          return "本月暂无已记录账目。没有记录不代表本月没有消费。";
        }
        if (entertainment.budgetSet && entertainment.usageRate >= 80) {
          return "本月娱乐消费较高，建议下月控制。";
        }
        if (study.budgetSet && study.usageRate > 50) {
          return "本月学习投入达标，继续保持。";
        }
        return "本月已记录 ¥" + formatMoney(statistics.monthSpent) + "，分布在 " + statistics.recordedDayCount + " 个日期。未记账 ≠ 当天没消费。";
      }

      function getHolidayReminder() {
        var now = new Date();
        var month = now.getMonth() + 1;
        var day = now.getDate();

        if (month === 1 && day === 1) {
          return "🎉 元旦期间建议预留活动预算。";
        }
        if (month === 2) {
          return "🎉 春节期间建议预留活动预算。";
        }
        if ((month === 3 && day <= 15) || (month === 9 && day <= 15)) {
          return "📚 开学季建议增加学习成长预算。";
        }
        if (month === 5 && day <= 7) {
          return "🎉 五一期间建议预留活动预算。";
        }
        if (month === 7 || month === 8) {
          return "🎉 暑假期间建议控制娱乐支出。";
        }
        if (month === 10 && day <= 7) {
          return "🎉 国庆期间建议预留活动预算。";
        }
        if (month === 11 && day <= 11) {
          return "⚠ 双十一期间注意冲动消费。";
        }
        if (month === 12 && day <= 12) {
          return "⚠ 双十二期间注意冲动消费。";
        }
        return "";
      }

      function renderSmartReminder() {
        var keywordElement = document.getElementById("monthlyKeyword");
        var holidayElement = document.getElementById("holidayReminder");
        var summaryElement = document.getElementById("monthlySummary");
        var keyword = getMonthlyKeyword();
        var holiday = getHolidayReminder();
        var summary = getMonthlySummary();

        if (keywordElement) {
          keywordElement.textContent = "📌 月度关键词：" + keyword;
        }
        if (holidayElement) {
          holidayElement.hidden = !holiday;
          holidayElement.textContent = holiday;
        }
        if (summaryElement) summaryElement.textContent = summary;
        if (elements.smartReminder) {
          var statistics = calculateStatistics();
          var monthExpenses = getMonthExpenses(new Date());
          var nonmeal = getNonmealBudgetData(state.settings.nonmeal, monthExpenses);
          var entertainment = getCategoryBudgetData("娱乐消费", state.settings.entertainment, monthExpenses);
          var emergency = getEmergencyBudgetData(state.settings.unexpected, monthExpenses);
          var streak = calculateStreak();
          var reminder = summary;
          if (nonmeal.budgetSet && nonmeal.usageRate >= 100) reminder = "本月非正餐已超预算。";
          else if (nonmeal.budgetSet && nonmeal.usageRate >= 80) reminder = "本月非正餐接近预算。";
          else if (entertainment.budgetSet && entertainment.usageRate >= 100) reminder = "本月娱乐消费已超预算，建议控制。";
          else if (emergency.budgetSet && emergency.remaining / emergency.total < 0.2) reminder = "应急支出预算所剩不多。";
          else if (streak > 0 && streak % 7 === 0) reminder = "连续记账 " + streak + " 天，继续保持。";
          else if (statistics.monthExpenseCount > 0 && statistics.remaining < 0) reminder = "当前可支配资金已经不足。";
          elements.smartReminder.textContent = reminder;
        }
      }

      function getDiningBudgetData() {
        var todayKey = toDateKey(new Date());
        var spent = sumExpenses(state.expenses.filter(function (item) {
          return item.date === todayKey && getExpenseGroup(item) === "正餐";
        }));
        var budget = state.settings.dailyDining;
        return {
          budget: roundMoney(budget),
          spent: spent,
          remaining: roundMoney(budget - spent)
        };
      }

      function renderDailyDiningAlert() {
        if (!elements.diningAlert) {
          return;
        }
        var data = getDiningBudgetData();
        var ratio = data.budget > 0 ? data.remaining / data.budget : 0;
        if (data.budget > 0 && ratio < 0.2) {
          elements.diningAlert.hidden = false;
          elements.diningAlert.textContent = "⚠ 今日餐饮预算剩余较少";
        } else {
          elements.diningAlert.hidden = true;
          elements.diningAlert.textContent = "";
        }
      }

      function getRecordVisual(category) {
        var group = getExpenseGroup({ category: category });
        if (group === "正餐") return { icon: "🍚", className: "record-food" };
        if (group === "学习成长") return { icon: "📚", className: "record-study" };
        if (group === "娱乐消费") return { icon: "🎮", className: "record-fun" };
        if (group === "非正餐") return { icon: "🍟", className: "record-nonmeal" };
        if (group === "应急支出") return { icon: "⚠️", className: "record-unexpected" };
        if (group === "固定支出") return { icon: "🏠", className: "record-fixed" };
        return { icon: "🛒", className: "record-other" };
      }

      function appendStageInsight(target, label, text) {
        var row = document.createElement("div");
        row.className = "stage-insight-row";
        row.setAttribute("role", "listitem");
        var labelElement = document.createElement("span");
        labelElement.className = "stage-insight-label";
        labelElement.textContent = label;
        var textElement = document.createElement("p");
        textElement.className = "stage-insight-copy";
        textElement.textContent = text;
        row.appendChild(labelElement);
        row.appendChild(textElement);
        target.appendChild(row);
      }

      function countRecordedExpenseDays(items) {
        var dates = {};
        items.forEach(function (item) {
          dates[item.date] = true;
        });
        return Object.keys(dates).length;
      }

      function renderSystemStageSummary(target, statistics, monthExpenses, now) {
        if (!target) return;
        target.textContent = "";
        if (monthExpenses.length === 0) {
          appendStageInsight(target, "账单状态", "本月还没有记账记录，暂时无法生成消费总结。记下第一笔后，这里会自动更新。");
          return;
        }

        var topCategory = statistics.highestCategory;
        if (topCategory) {
          var categoryText = topCategory.category + "支出最高，共 " + topCategory.count + " 笔、¥" +
            formatMoney(topCategory.amount) + "，占本月已记录支出的 " + formatPercent(topCategory.percent) + "。";
          if (topCategory.subcategories.length > 0) {
            var topSubcategory = topCategory.subcategories[0];
            categoryText += "其中“" + topSubcategory.name + "”金额最多，¥" + formatMoney(topSubcategory.amount) + "。";
          }
          appendStageInsight(target, "支出结构", categoryText);
        }

        if (statistics.highestSpendDay) {
          var peakDay = statistics.highestSpendDay;
          var monthDay = peakDay.date.slice(5).replace("-", "月") + "日";
          var peakAboveAverage = roundMoney(peakDay.amount - statistics.averageDailySpent);
          var peakComparison = peakAboveAverage > 0
            ? "比 " + statistics.recordedDayCount + " 个记账日的日均高 ¥" + formatMoney(peakAboveAverage)
            : "与 " + statistics.recordedDayCount + " 个记账日的日均持平";
          appendStageInsight(target, "消费节奏", "最高记录日为 " + monthDay + "，共 ¥" + formatMoney(peakDay.amount) +
            "（" + peakDay.count + " 笔）；" + peakComparison + "。");
        }

        var previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        var previousMonthDayCount = new Date(previousMonth.getFullYear(), previousMonth.getMonth() + 1, 0).getDate();
        var comparisonDay = Math.min(now.getDate(), previousMonthDayCount);
        var currentCutoff = toDateKey(now);
        var previousCutoff = toDateKey(new Date(previousMonth.getFullYear(), previousMonth.getMonth(), comparisonDay));
        var currentPeriod = monthExpenses.filter(function (item) { return item.date <= currentCutoff; });
        var previousPeriod = getMonthExpenses(previousMonth).filter(function (item) { return item.date <= previousCutoff; });
        if (currentPeriod.length > 0 && previousPeriod.length > 0) {
          var currentPeriodSpent = sumExpenses(currentPeriod);
          var previousPeriodSpent = sumExpenses(previousPeriod);
          var difference = roundMoney(currentPeriodSpent - previousPeriodSpent);
          var currentPeriodLabel = (now.getMonth() + 1) + "月" + now.getDate() + "日";
          var previousPeriodLabel = (previousMonth.getFullYear() !== now.getFullYear()
            ? previousMonth.getFullYear() + "年"
            : "") + (previousMonth.getMonth() + 1) + "月" + comparisonDay + "日";
          var comparisonText;
          if (difference === 0) {
            comparisonText = "本月截至" + currentPeriodLabel + "的已记录支出与上月同期（截至" + previousPeriodLabel +
              "）持平，均为 ¥" + formatMoney(currentPeriodSpent) + "。";
          } else {
            comparisonText = "本月截至" + currentPeriodLabel + "的已记录支出较上月同期（截至" + previousPeriodLabel + "）" +
              (difference > 0 ? "增加" : "减少") + " ¥" + formatMoney(Math.abs(difference)) +
              "（" + formatPercent(Math.abs(difference) / previousPeriodSpent * 100) + "）。";
          }
          comparisonText += "本月覆盖 " + countRecordedExpenseDays(currentPeriod) + " 个记账日，上月同期覆盖 " +
            countRecordedExpenseDays(previousPeriod) + " 个记账日。";
          appendStageInsight(target, "同期变化", comparisonText);
        }
      }

      function renderInsights() {
        var now = new Date();
        var statistics = calculateStatistics();
        var monthExpenses = getMonthExpenses(now);
        var nonmealCounts = {};
        var nonmealAmounts = {};

        monthExpenses.forEach(function (item) {
          if (isNonmealExpense(item)) {
            var key = item.subcategory || item.category;
            nonmealCounts[key] = (nonmealCounts[key] || 0) + 1;
            nonmealAmounts[key] = roundMoney((nonmealAmounts[key] || 0) + Number(item.amount));
          }
        });

        var nonmealRanking = Object.keys(nonmealCounts)
          .map(function (key) {
            return {
              name: key,
              count: nonmealCounts[key],
              amount: nonmealAmounts[key],
              percent: statistics.monthSpent > 0 ? (nonmealAmounts[key] / statistics.monthSpent) * 100 : 0
            };
          })
          .sort(function (first, second) {
            return second.amount - first.amount || second.count - first.count;
          });

        var monthlySummary = document.getElementById("monthlySummary");
        if (monthlySummary) {
          if (statistics.monthExpenseCount === 0) {
            monthlySummary.textContent = "本月暂无账目。开始记账后，这里会根据真实消费记录整理分类和日期观察。";
          } else {
            monthlySummary.textContent = getMonthLabel(new Date()) + "已记录 " + statistics.monthExpenseCount + " 笔，覆盖 " +
              statistics.recordedDayCount + " 天，共 ¥" + formatMoney(statistics.monthSpent) +
              "；有记账日均 ¥" + formatMoney(statistics.averageDailySpent) + "。";
          }
        }

        var rankingElement = document.getElementById("nonmealInsightRanking");
        var nonmealMeta = document.getElementById("nonmealInsightMeta");
        var nonmealExpenses = monthExpenses.filter(isNonmealExpense);
        if (nonmealMeta) {
          nonmealMeta.textContent = nonmealExpenses.length > 0
            ? "本月 " + nonmealExpenses.length + " 笔 · ¥" + formatMoney(sumExpenses(nonmealExpenses))
            : "本月暂无非正餐记录";
        }
        if (rankingElement) {
          rankingElement.textContent = "";
          if (nonmealRanking.length === 0) {
            var empty = document.createElement("p");
            empty.className = "empty-records";
            empty.textContent = "本月暂无非正餐";
            rankingElement.appendChild(empty);
          } else {
            nonmealRanking.forEach(function (item, index) {
              var row = document.createElement("div");
              row.className = "ranking-item";
              row.textContent = (index + 1) + ". " + item.name + " · " + item.count + " 笔 · ¥" +
                formatMoney(item.amount) + " · 占本月已记录支出 " + formatPercent(item.percent);
              rankingElement.appendChild(row);
            });
          }
        }
        renderSystemStageSummary(document.getElementById("stageSummaryContent"), statistics, monthExpenses, now);
      }

      /* 启动层底色跟随主题（v2.1.1 黑边修复）。 */
      /* 边缘底色唯一口径：状态栏、html 背景、开屏底色、overscroll 露底
       * 全部同色。开屏也跟随主题，不再固定深色造成顶部黑边。 */
      /* v2.1.2 先预览后确认：themeSettings/glassSettings 是待确认的
       * 编辑态，lastSaved* 是已确认生效态。全站边缘色只认已保存。 */
      function edgeColorFor(settings, resolved) {
        if (settings && settings.bgColorMode === "custom") {
          return settings.bgColor1;
        }
        if (resolved === "dark") {
          return settings && settings.black === "pure" ? "#000000" : "#101820";
        }
        return "#f3f5f9";
      }
      function edgeColor(resolved) {
        return edgeColorFor(lastSavedThemeSettings, resolved);
      }
      function syncThemeColor(resolved) {
        var color = edgeColor(resolved);
        var meta = document.querySelector('meta[name="theme-color"]');
        /* 开屏与图标同色（v2.1.3）：冷启动开屏还在时状态栏保持图标
         * 底色 #101820，与桌面图标/系统启动画面/开屏底色一条线；
         * 开屏移除后本函数被再次调用，恢复主题边缘色。无开屏或
         * 减少动态效果时不保持，直接用边缘色。 */
        var splashEl = document.getElementById("splashScreen");
        var splashHolding = splashEl &&
          document.documentElement.getAttribute("data-splash") !== "none" &&
          !(window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches);
        if (meta) meta.setAttribute("content", splashHolding ? "#101820" : color);
        document.documentElement.style.backgroundColor = color;
        document.documentElement.style.colorScheme = resolved;
      }

      /* ---------- 主题系统 V57 ----------
       * 统一设置存 collegeLifeThemeSettingsV2；同时同步旧键
       * collegeLifeThemeV1（模式）与 collegeLifeGlassSettingsV1（玻璃滑杆），
       * 老版本/旧备份/旧测试读到的仍是当前值。保存三键一起写，
       * 任一失败全部回滚到写入前的值，视觉与控件同步回滚并真实提示。 */
      var ACCENT_PRESETS = {
        teal: { name: "青绿", base: "#0d9488", light: "#14b8a6", dark: "#0f766e" },
        cyan: { name: "青蓝", base: "#0891b2", light: "#06b6d4", dark: "#0e7490" },
        violet: { name: "紫色", base: "#6d28d9", light: "#8b5cf6", dark: "#5b21b6" },
        lilac: { name: "浅紫", base: "#7c6bb3", light: "#a78bca", dark: "#5f4f96" },
        blue: { name: "蓝色", base: "#2563eb", light: "#3b82f6", dark: "#1d4ed8" },
        pink: { name: "粉色", base: "#db2777", light: "#ec4899", dark: "#be185d" },
        red: { name: "红色", base: "#dc2626", light: "#ef4444", dark: "#b91c1c" },
        orange: { name: "橙色", base: "#ea580c", light: "#f97316", dark: "#c2410c" },
        yellow: { name: "黄色", base: "#a16207", light: "#ca8a04", dark: "#854d0e" },
        green: { name: "绿色", base: "#16a34a", light: "#22c55e", dark: "#15803d" },
        gray: { name: "灰色", base: "#4b5563", light: "#6b7280", dark: "#374151" }
      };
      var GLASS_PRESETS = {
        none: { intensity: 0, blur: 0, highlight: 0 },
        standard: { intensity: 60, blur: 55, highlight: 60 },
        extreme: { intensity: 100, blur: 90, highlight: 100 }
      };
      var DEFAULT_GLASS_SETTINGS = { intensity: 60, blur: 55, highlight: 60 };
      var DEFAULT_THEME_SETTINGS = {
        mode: "system", black: "standard", accent: "violet", customColor: "#8b5cf6",
        style: "vivid", dock: "fixed", tabAnim: "fade", glassPreset: "standard",
        font: "default", textScaleMode: "system", textScale: 100,
        glow: 60, radius: 22, animSpeed: "standard", heroStyle: "status",
        bgStyle: "glow", cardStyle: "glass", accentGradient: "off",
        splashStyle: "fade", bgColorMode: "theme",
        bgColor1: "#101820", bgColor2: "#1f2937",
        fontWeight: "standard", letterSpacing: "standard", density: "standard",
        edgeGlow: "off", navShape: "capsule", motionCurve: "spring",
        heroLayout: "standard"
      };
      /* 主题预设 V59（Gemini 设计）：一键打包整套设置；手动改任一参与
       * 比对的单项后自动变「自定义」（由 matchThemePreset 推导，不存状态）。
       * textScale/customColor 不参与比对，调字号不丢预设。 */
      var THEME_PRESETS = [
        { id: "campus-morning", name: "早八薄荷", settings: {
          mode: "light", black: "standard", accent: "teal", style: "soft",
          dock: "fixed", tabAnim: "slide", glassPreset: "standard", font: "rounded",
          glow: 35, radius: 24, animSpeed: "standard", heroStyle: "status",
          bgStyle: "glow", cardStyle: "glass", accentGradient: "off",
          splashStyle: "fade", bgColorMode: "custom", bgColor1: "#f0fdf4", bgColor2: "#dcfce7",
          fontWeight: "standard", letterSpacing: "wide", density: "roomy", edgeGlow: "soft", navShape: "capsule", motionCurve: "smooth", heroLayout: "standard" } },
        { id: "taro-boba", name: "芋泥波波", settings: {
          mode: "dark", black: "standard", accent: "violet", style: "vivid",
          dock: "float", tabAnim: "slide", glassPreset: "standard", font: "rounded",
          glow: 50, radius: 28, animSpeed: "standard", heroStyle: "theme",
          bgStyle: "gradient", cardStyle: "glass", accentGradient: "on", splashStyle: "zoom", bgColorMode: "custom", bgColor1: "#181124", bgColor2: "#241a38",
          fontWeight: "bold", letterSpacing: "standard", density: "standard", edgeGlow: "soft", navShape: "capsule", motionCurve: "spring", heroLayout: "center" } },
        { id: "midnight-cyber", name: "赛博深夜", settings: {
          mode: "dark", black: "standard", accent: "cyan", style: "vivid",
          dock: "float", tabAnim: "fade", glassPreset: "extreme", font: "mono",
          glow: 80, radius: 16, animSpeed: "fast", heroStyle: "dark",
          bgStyle: "stars", cardStyle: "glass", accentGradient: "on", splashStyle: "zoom", bgColorMode: "custom", bgColor1: "#050b14", bgColor2: "#0a192f",
          fontWeight: "bold", letterSpacing: "tight", density: "compact", edgeGlow: "strong", navShape: "square", motionCurve: "snappy", heroLayout: "large" } },
        { id: "sunset-campus", name: "夕阳操场", settings: {
          mode: "light", black: "standard", accent: "orange", style: "vivid",
          dock: "fixed", tabAnim: "fade", glassPreset: "standard", font: "default",
          glow: 40, radius: 22, animSpeed: "standard", heroStyle: "theme",
          bgStyle: "gradient", cardStyle: "solid", accentGradient: "on", splashStyle: "glow", bgColorMode: "custom", bgColor1: "#fff7ed", bgColor2: "#ffedd5",
          fontWeight: "standard", letterSpacing: "standard", density: "roomy", edgeGlow: "soft", navShape: "rounded", motionCurve: "smooth", heroLayout: "center" } },
        { id: "sakura-mousse", name: "樱花慕斯", settings: {
          mode: "light", black: "standard", accent: "pink", style: "vivid",
          dock: "float", tabAnim: "slide", glassPreset: "standard", font: "rounded",
          glow: 45, radius: 30, animSpeed: "standard", heroStyle: "theme",
          bgStyle: "gradient", cardStyle: "glass", accentGradient: "on", splashStyle: "glow", bgColorMode: "custom", bgColor1: "#fdf2f8", bgColor2: "#fce7f3",
          fontWeight: "standard", letterSpacing: "wide", density: "roomy", edgeGlow: "soft", navShape: "capsule", motionCurve: "spring", heroLayout: "center" } },
        { id: "matcha-latte", name: "抹茶拿铁", settings: {
          mode: "light", black: "standard", accent: "green", style: "soft",
          dock: "float", tabAnim: "fade", glassPreset: "standard", font: "rounded",
          glow: 25, radius: 26, animSpeed: "standard", heroStyle: "status",
          bgStyle: "glow", cardStyle: "solid", accentGradient: "off", splashStyle: "fade", bgColorMode: "custom", bgColor1: "#f4f7f4", bgColor2: "#e9efe9",
          fontWeight: "light", letterSpacing: "wide", density: "roomy", edgeGlow: "off", navShape: "rounded", motionCurve: "smooth", heroLayout: "standard" } },
        { id: "minimal-mono", name: "极简黑白", settings: {
          mode: "light", black: "standard", accent: "gray", style: "restrained",
          dock: "fixed", tabAnim: "slide", glassPreset: "none", font: "default",
          glow: 0, radius: 12, animSpeed: "slow", heroStyle: "status",
          bgStyle: "pure", cardStyle: "outline", accentGradient: "off", splashStyle: "none", bgColorMode: "custom", bgColor1: "#fafafa", bgColor2: "#f4f4f5",
          fontWeight: "light", letterSpacing: "tight", density: "compact", edgeGlow: "off", navShape: "square", motionCurve: "snappy", heroLayout: "standard" } },
        { id: "cyber-z", name: "Z·极客荧光", settings: {
          mode: "dark", black: "standard", accent: "violet", style: "vivid",
          dock: "float", tabAnim: "slide", glassPreset: "extreme", font: "rounded",
          glow: 75, radius: 20, animSpeed: "fast", heroStyle: "dark",
          bgStyle: "stars", cardStyle: "glass", accentGradient: "on", splashStyle: "zoom", bgColorMode: "custom", bgColor1: "#0b1017", bgColor2: "#1a1230",
          fontWeight: "bold", letterSpacing: "tight", density: "compact", edgeGlow: "strong", navShape: "capsule", motionCurve: "snappy", heroLayout: "large" } }
      ];
      var PRESET_COMPARE_KEYS = ["mode", "black", "accent", "style", "dock",
        "tabAnim", "glassPreset", "font", "glow", "radius", "animSpeed",
        "heroStyle", "bgStyle", "cardStyle", "accentGradient", "splashStyle",
        "bgColorMode", "fontWeight", "letterSpacing", "density", "edgeGlow",
        "navShape", "motionCurve", "heroLayout"];
      function matchThemePreset(settings) {
        for (var i = 0; i < THEME_PRESETS.length; i += 1) {
          var preset = THEME_PRESETS[i].settings;
          var matched = PRESET_COMPARE_KEYS.every(function (key) {
            return settings[key] === preset[key];
          });
          if (matched) return THEME_PRESETS[i];
        }
        return null;
      }
      var themeSettings = Object.assign({}, DEFAULT_THEME_SETTINGS);
      var lastSavedThemeSettings = Object.assign({}, DEFAULT_THEME_SETTINGS);
      var glassSettings = Object.assign({}, DEFAULT_GLASS_SETTINGS);
      var lastSavedGlassSettings = Object.assign({}, DEFAULT_GLASS_SETTINGS);

      function clampGlassValue(value, fallback) {
        var number = Number(value);
        if (!Number.isFinite(number)) return fallback;
        return Math.max(0, Math.min(100, Math.round(number)));
      }

      function sanitizeThemeSettings(raw) {
        var out = Object.assign({}, DEFAULT_THEME_SETTINGS);
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
        if (["system", "light", "dark"].indexOf(raw.mode) !== -1) out.mode = raw.mode;
        if (["standard", "pure"].indexOf(raw.black) !== -1) out.black = raw.black;
        if (ACCENT_PRESETS[raw.accent] || raw.accent === "custom") out.accent = raw.accent;
        if (typeof raw.customColor === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.customColor)) {
          out.customColor = raw.customColor.toLowerCase();
        }
        if (["vivid", "soft", "restrained"].indexOf(raw.style) !== -1) out.style = raw.style;
        if (["fixed", "float"].indexOf(raw.dock) !== -1) out.dock = raw.dock;
        if (["slide", "fade"].indexOf(raw.tabAnim) !== -1) out.tabAnim = raw.tabAnim;
        if (GLASS_PRESETS[raw.glassPreset] || raw.glassPreset === "custom") {
          out.glassPreset = raw.glassPreset;
        }
        if (["default", "rounded", "mono"].indexOf(raw.font) !== -1) out.font = raw.font;
        if (["system", "custom"].indexOf(raw.textScaleMode) !== -1) {
          out.textScaleMode = raw.textScaleMode;
        }
        var scale = Number(raw.textScale);
        if (Number.isFinite(scale)) {
          out.textScale = Math.max(90, Math.min(120, Math.round(scale / 5) * 5));
        }
        var glow = Number(raw.glow);
        if (Number.isFinite(glow)) out.glow = Math.max(0, Math.min(100, Math.round(glow)));
        var radius = Number(raw.radius);
        if (Number.isFinite(radius)) out.radius = Math.max(12, Math.min(40, Math.round(radius)));
        if (["slow", "standard", "fast"].indexOf(raw.animSpeed) !== -1) out.animSpeed = raw.animSpeed;
        if (["status", "theme", "dark"].indexOf(raw.heroStyle) !== -1) out.heroStyle = raw.heroStyle;
        if (["glow", "gradient", "stars", "pure"].indexOf(raw.bgStyle) !== -1) out.bgStyle = raw.bgStyle;
        if (["glass", "solid", "outline"].indexOf(raw.cardStyle) !== -1) out.cardStyle = raw.cardStyle;
        if (["off", "on"].indexOf(raw.accentGradient) !== -1) out.accentGradient = raw.accentGradient;
        if (["none", "zoom", "fade", "glow"].indexOf(raw.splashStyle) !== -1) out.splashStyle = raw.splashStyle;
        if (["theme", "custom"].indexOf(raw.bgColorMode) !== -1) out.bgColorMode = raw.bgColorMode;
        if (typeof raw.bgColor1 === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.bgColor1)) {
          out.bgColor1 = raw.bgColor1.toLowerCase();
        }
        if (typeof raw.bgColor2 === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.bgColor2)) {
          out.bgColor2 = raw.bgColor2.toLowerCase();
        }
        if (["glow", "gradient", "stars", "wave", "pure"].indexOf(raw.bgStyle) !== -1) out.bgStyle = raw.bgStyle;
        if (["light", "standard", "bold"].indexOf(raw.fontWeight) !== -1) out.fontWeight = raw.fontWeight;
        if (["tight", "standard", "wide"].indexOf(raw.letterSpacing) !== -1) out.letterSpacing = raw.letterSpacing;
        if (["compact", "standard", "roomy"].indexOf(raw.density) !== -1) out.density = raw.density;
        if (["off", "soft", "strong"].indexOf(raw.edgeGlow) !== -1) out.edgeGlow = raw.edgeGlow;
        if (["capsule", "rounded", "square"].indexOf(raw.navShape) !== -1) out.navShape = raw.navShape;
        if (["spring", "smooth", "snappy"].indexOf(raw.motionCurve) !== -1) out.motionCurve = raw.motionCurve;
        if (["standard", "center", "large"].indexOf(raw.heroLayout) !== -1) out.heroLayout = raw.heroLayout;
        return out;
      }

      function loadGlassSettings() {
        var result = storageGet(GLASS_SETTINGS_KEY);
        if (!result.ok || result.value === null) {
          return Object.assign({}, DEFAULT_GLASS_SETTINGS);
        }
        try {
          var parsed = JSON.parse(result.value);
          if (!parsed || typeof parsed !== "object") {
            return Object.assign({}, DEFAULT_GLASS_SETTINGS);
          }
          return {
            intensity: clampGlassValue(parsed.intensity, DEFAULT_GLASS_SETTINGS.intensity),
            blur: clampGlassValue(parsed.blur, DEFAULT_GLASS_SETTINGS.blur),
            highlight: clampGlassValue(parsed.highlight, DEFAULT_GLASS_SETTINGS.highlight)
          };
        } catch (error) {
          return Object.assign({}, DEFAULT_GLASS_SETTINGS);
        }
      }

      function deriveGlassPreset(glass) {
        var keys = Object.keys(GLASS_PRESETS);
        for (var i = 0; i < keys.length; i += 1) {
          var preset = GLASS_PRESETS[keys[i]];
          if (preset.intensity === glass.intensity && preset.blur === glass.blur &&
              preset.highlight === glass.highlight) {
            return keys[i];
          }
        }
        return "custom";
      }

      function loadThemeSettings() {
        var result = storageGet(THEME_SETTINGS_KEY);
        if (result.ok && result.value !== null) {
          try {
            return sanitizeThemeSettings(JSON.parse(result.value));
          } catch (error) { /* 损坏则走旧键迁移，不覆盖原文 */ }
        }
        /* 旧用户迁移：模式读旧键，玻璃档位按旧滑杆值推导，外观不变。 */
        var migrated = Object.assign({}, DEFAULT_THEME_SETTINGS);
        migrated.mode = loadThemeSetting();
        migrated.glassPreset = deriveGlassPreset(loadGlassSettings());
        return migrated;
      }

      function hexToRgb(hex) {
        var n = parseInt(hex.slice(1), 16);
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
      }
      function rgbToHex(rgb) {
        function part(v) {
          return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
        }
        return "#" + part(rgb.r) + part(rgb.g) + part(rgb.b);
      }
      /* 配色风格：鲜明=原色，柔和=降饱和提亮，克制=再降一档并压暗。 */
      function adjustColor(hex, style) {
        if (style === "vivid") return hex;
        var rgb = hexToRgb(hex);
        var max = Math.max(rgb.r, rgb.g, rgb.b);
        var min = Math.min(rgb.r, rgb.g, rgb.b);
        var l = (max + min) / 2 / 255;
        var d = max - min;
        var s = d === 0 ? 0 : d / (255 - Math.abs(max + min - 255));
        var h = 0;
        if (d !== 0) {
          if (max === rgb.r) h = ((rgb.g - rgb.b) / d) % 6;
          else if (max === rgb.g) h = (rgb.b - rgb.r) / d + 2;
          else h = (rgb.r - rgb.g) / d + 4;
          h *= 60;
          if (h < 0) h += 360;
        }
        if (style === "soft") { s *= 0.62; l = Math.min(0.72, l + 0.06); }
        else { s *= 0.38; l = Math.max(0.24, Math.min(0.6, l)); }
        var c = (1 - Math.abs(2 * l - 1)) * s;
        var x = c * (1 - Math.abs((h / 60) % 2 - 1));
        var m = l - c / 2;
        var parts = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]];
        var seg = parts[Math.floor(h / 60) % 6];
        return rgbToHex({
          r: (seg[0] + m) * 255, g: (seg[1] + m) * 255, b: (seg[2] + m) * 255
        });
      }

      function accentColors(settings) {
        if (settings.accent === "custom") {
          var base = settings.customColor;
          /* 自定义浅色（如纯黄/白）作按钮底时白字不可读：压暗到可读范围 */
          var rgb0 = hexToRgb(base);
          var lum = (0.299 * rgb0.r + 0.587 * rgb0.g + 0.114 * rgb0.b) / 255;
          if (lum > 0.55) base = adjustColor(base, "restrained");
          return {
            base: adjustColor(base, settings.style),
            light: adjustColor(base, settings.style === "vivid" ? "soft" : settings.style),
            dark: adjustColor(base, "restrained")
          };
        }
        var preset = ACCENT_PRESETS[settings.accent] || ACCENT_PRESETS.violet;
        return {
          base: adjustColor(preset.base, settings.style),
          light: adjustColor(preset.light, settings.style),
          dark: adjustColor(preset.dark, settings.style)
        };
      }

      function resolveMode(mode) {
        if (mode === "system") {
          return window.matchMedia &&
            window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        }
        return mode;
      }

      /* 全站玻璃变量只由已确认设置驱动；待确认滑杆值只进预览模型。 */
      function applyGlassSettings(settings) {
        var applied = {
          intensity: clampGlassValue(settings.intensity, DEFAULT_GLASS_SETTINGS.intensity),
          blur: clampGlassValue(settings.blur, DEFAULT_GLASS_SETTINGS.blur),
          highlight: clampGlassValue(settings.highlight, DEFAULT_GLASS_SETTINGS.highlight)
        };
        var rootStyle = document.documentElement.style;
        rootStyle.setProperty("--lg-i", String(applied.intensity / 100));
        rootStyle.setProperty("--lg-b", String(applied.blur / 100));
        rootStyle.setProperty("--lg-h", String(applied.highlight / 100));
      }
      function syncGlassSliders() {
        document.querySelectorAll("[data-glass-setting]").forEach(function (slider) {
          var key = slider.getAttribute("data-glass-setting");
          if (document.activeElement !== slider) {
            slider.value = String(glassSettings[key]);
          }
          var label = document.getElementById(slider.id + "Value");
          if (label) label.textContent = String(glassSettings[key]);
        });
      }

      function themeSummaryText(settings) {
        var modeName = { system: "跟随系统", light: "浅色", dark: "深色" }[settings.mode];
        var accentName = settings.accent === "custom" ? "自定义色"
          : (ACCENT_PRESETS[settings.accent] || ACCENT_PRESETS.violet).name;
        var glassName = { none: "无玻璃", standard: "标准玻璃", extreme: "极致玻璃", custom: "自定义玻璃" }[settings.glassPreset];
        var preset = matchThemePreset(settings);
        return (preset ? preset.name + " · " : "") + modeName + " · " + accentName +
          " · " + glassName + (settings.black === "pure" ? " · 纯黑" : "");
      }

      function syncThemeControls() {
        document.querySelectorAll("[data-theme-setting]").forEach(function (button) {
          var key = button.getAttribute("data-theme-setting");
          var selected = themeSettings[key] === button.getAttribute("data-value");
          button.classList.toggle("selected", selected);
          button.setAttribute("aria-pressed", selected ? "true" : "false");
        });
        document.querySelectorAll("[data-accent]").forEach(function (button) {
          var selected = themeSettings.accent === button.getAttribute("data-accent");
          button.classList.toggle("selected", selected);
          button.setAttribute("aria-pressed", selected ? "true" : "false");
        });
        var customInput = document.getElementById("accentCustomInput");
        if (customInput && document.activeElement !== customInput) {
          customInput.value = themeSettings.customColor;
        }
        var customSwatch = document.querySelector(".accent-custom");
        if (customSwatch) {
          customSwatch.classList.toggle("selected", themeSettings.accent === "custom");
          customSwatch.style.setProperty("--swatch", themeSettings.customColor);
        }
        var styleSelect = document.getElementById("accentStyleSelect");
        if (styleSelect) styleSelect.value = themeSettings.style;
        var scaleSlider = document.getElementById("textScaleSlider");
        if (scaleSlider && document.activeElement !== scaleSlider) {
          scaleSlider.value = String(themeSettings.textScale);
        }
        var scaleValue = document.getElementById("textScaleValue");
        if (scaleValue) {
          scaleValue.textContent = themeSettings.textScaleMode === "custom"
            ? themeSettings.textScale + "%" : "100%";
        }
        var caption = document.getElementById("glassPresetCaption");
        if (caption) {
          caption.textContent = "当前：" + {
            none: "无", standard: "标准", extreme: "极致", custom: "自定义（滑杆微调）"
          }[themeSettings.glassPreset];
        }
        document.querySelectorAll("[data-theme-slider]").forEach(function (slider) {
          var sliderKey = slider.getAttribute("data-theme-slider");
          if (document.activeElement !== slider) slider.value = String(themeSettings[sliderKey]);
          var label = document.getElementById(slider.id + "Value");
          if (label) label.textContent = String(themeSettings[sliderKey]);
        });
        var matchedPreset = matchThemePreset(themeSettings);
        document.querySelectorAll("[data-theme-preset]").forEach(function (card) {
          var selected = Boolean(matchedPreset) &&
            matchedPreset.id === card.getAttribute("data-theme-preset");
          card.classList.toggle("selected", selected);
          card.setAttribute("aria-pressed", selected ? "true" : "false");
        });
        ["bgColor1Input", "bgColor2Input"].forEach(function (id, index) {
          var input = document.getElementById(id);
          if (input && document.activeElement !== input) {
            input.value = index === 0 ? themeSettings.bgColor1 : themeSettings.bgColor2;
          }
        });
        var presetCaption = document.getElementById("themePresetCaption");
        if (presetCaption) {
          presetCaption.textContent = matchedPreset
            ? "当前：" + matchedPreset.name : "当前：自定义（手动调整）";
        }
        var summary = document.getElementById("themeEntrySummary");
        if (summary) {
          summary.textContent = themeSummaryText(lastSavedThemeSettings) +
            (isThemeDirty() ? " · 有未确认的更改" : "");
        }
        syncGlassSliders();
        syncThemePreview();
        syncThemeConfirmBar();
      }

      function isThemeDirty() {
        return JSON.stringify(themeSettings) !== JSON.stringify(lastSavedThemeSettings) ||
          JSON.stringify(glassSettings) !== JSON.stringify(lastSavedGlassSettings);
      }

      var themeSavedFlashUntil = 0;
      function syncThemeConfirmBar() {
        var bar = document.getElementById("themeConfirmBar");
        var status = document.getElementById("themeConfirmStatus");
        var confirm = document.getElementById("themeConfirmButton");
        var cancel = document.getElementById("themeCancelButton");
        if (!bar || !status || !confirm || !cancel) return;
        var dirty = isThemeDirty();
        bar.classList.toggle("has-pending", dirty);
        confirm.disabled = !dirty;
        cancel.disabled = !dirty;
        if (dirty) {
          status.textContent = "有未确认的更改，点确定后生效";
          confirm.textContent = "确定更改";
        } else if (Date.now() < themeSavedFlashUntil) {
          status.textContent = "已保存";
          confirm.textContent = "已保存";
        } else {
          status.textContent = "已是最新";
          confirm.textContent = "确定更改";
        }
      }

      /* 待确认预览：作用域变量/属性只写进主题展开区与预览模型，
       * 全站 html 属性与变量保持已保存主题不变。 */
      function syncThemePreview() {
        var s = themeSettings;
        var resolved = resolveMode(s.mode);
        var colors = accentColors(s);
        var lightRgb = hexToRgb(colors.light);
        var darkRgb = hexToRgb(colors.dark);
        var body = document.getElementById("themeCollapseBody");
        if (body) {
          body.style.setProperty("--accent", colors.base);
          body.style.setProperty("--accent-light", colors.light);
          body.style.setProperty("--accent-dark", colors.dark);
          body.style.setProperty("--accent-rgb",
            lightRgb.r + ", " + lightRgb.g + ", " + lightRgb.b);
          body.style.setProperty("--accent-dark-rgb",
            darkRgb.r + ", " + darkRgb.g + ", " + darkRgb.b);
        }
        var preview = document.querySelector(".theme-preview");
        if (!preview) return;
        var dark = resolved === "dark";
        var pure = dark && s.black === "pure";
        var palette = pure
          ? { page: "#000000", card: "#0d0d0f", text: "#f2f6f8", muted: "#a7b6c0", line: "rgba(255, 255, 255, 0.14)" }
          : dark
            ? { page: "#101820", card: "#1b2732", text: "#f2f6f8", muted: "#a7b6c0", line: "rgba(167, 182, 192, 0.18)" }
            : { page: "#f3f5f9", card: "#ffffff", text: "#18202f", muted: "#667085", line: "#e4e7ec" };
        var style = preview.style;
        style.setProperty("--page", s.bgColorMode === "custom" ? s.bgColor1 : palette.page);
        style.setProperty("--card", palette.card);
        style.setProperty("--preview-bg", palette.card);
        style.setProperty("--text", palette.text);
        style.setProperty("--muted", palette.muted);
        style.setProperty("--line", palette.line);
        style.setProperty("--bg-c1", s.bgColor1);
        style.setProperty("--bg-c2", s.bgColor2);
        style.setProperty("--glow-i", String(s.glow / 60));
        style.setProperty("--lg-radius", s.radius + "px");
        style.setProperty("--lg-i", String(glassSettings.intensity / 100));
        style.setProperty("--lg-b", String(glassSettings.blur / 100));
        style.setProperty("--lg-h", String(glassSettings.highlight / 100));
        style.setProperty("--text-scale",
          String(s.textScaleMode === "custom" ? s.textScale / 100 : 1));
        style.setProperty("--anim-scale",
          s.animSpeed === "slow" ? "1.45" : s.animSpeed === "fast" ? "0.62" : "1");
        var density = { compact: ["12px", "10px"], standard: ["16px", "14px"], roomy: ["20px", "18px"] }[s.density];
        style.setProperty("--card-pad", density[0]);
        style.setProperty("--card-gap", density[1]);
        preview.setAttribute("data-pv-theme", resolved);
        preview.setAttribute("data-pv-black", s.black);
        preview.setAttribute("data-pv-bg", s.bgStyle);
        preview.setAttribute("data-pv-bg-color", s.bgColorMode);
        preview.setAttribute("data-pv-card", s.cardStyle);
        preview.setAttribute("data-pv-hero", s.heroStyle);
        preview.setAttribute("data-pv-dock", s.dock);
        preview.setAttribute("data-pv-nav-shape", s.navShape);
        preview.setAttribute("data-pv-edge-glow", s.edgeGlow);
        preview.setAttribute("data-pv-hero-layout", s.heroLayout);
        preview.setAttribute("data-pv-accent-gradient", s.accentGradient);
        preview.setAttribute("data-pv-font-weight", s.fontWeight);
        var phone = preview.querySelector(".theme-phone");
        if (phone) {
          phone.style.fontFamily = s.font === "rounded"
            ? 'ui-rounded, "SF Pro Rounded", "PingFang SC", sans-serif'
            : s.font === "mono"
              ? 'ui-monospace, "SF Mono", Menlo, Consolas, "PingFang SC", monospace'
              : "";
          phone.style.fontWeight = s.fontWeight === "light" ? "350"
            : s.fontWeight === "bold" ? "600" : "";
          phone.style.letterSpacing = s.letterSpacing === "tight" ? "-0.02em"
            : s.letterSpacing === "wide" ? "0.035em" : "";
        }
      }

      /* 全站应用已确认设置；待确认编辑态 themeSettings 不被覆盖，
       * 控件/预览仍按待确认同步（syncThemeControls 读编辑态）。 */
      function applyThemeSettings(settings) {
        var applied = sanitizeThemeSettings(settings);
        state.theme = applied.mode;
        var resolved = resolveMode(applied.mode);
        var root = document.documentElement;
        root.setAttribute("data-theme", resolved);
        root.setAttribute("data-black", applied.black);
        root.setAttribute("data-dock", applied.dock);
        root.setAttribute("data-tab-anim", applied.tabAnim);
        root.setAttribute("data-font", applied.font);
        root.setAttribute("data-glass", applied.glassPreset);
        root.setAttribute("data-hero", applied.heroStyle);
        root.setAttribute("data-bg", applied.bgStyle);
        root.setAttribute("data-card", applied.cardStyle);
        root.setAttribute("data-accent-gradient", applied.accentGradient);
        root.setAttribute("data-splash", applied.splashStyle);
        root.setAttribute("data-bg-color", applied.bgColorMode);
        root.setAttribute("data-font-weight", applied.fontWeight);
        root.setAttribute("data-letter-spacing", applied.letterSpacing);
        root.setAttribute("data-density", applied.density);
        root.setAttribute("data-edge-glow", applied.edgeGlow);
        root.setAttribute("data-nav-shape", applied.navShape);
        root.setAttribute("data-motion-curve", applied.motionCurve);
        root.setAttribute("data-hero-layout", applied.heroLayout);
        var splashLogoEl = document.getElementById("splashLogo");
        if (splashLogoEl) splashLogoEl.src = "./icons/splash-lockup.svg";
        root.style.setProperty("--bg-c1", applied.bgColor1);
        root.style.setProperty("--bg-c2", applied.bgColor2);
        root.style.setProperty("--glow-i", String(applied.glow / 60));
        root.style.setProperty("--lg-radius", applied.radius + "px");
        root.style.setProperty("--anim-scale",
          applied.animSpeed === "slow" ? "1.45" :
          applied.animSpeed === "fast" ? "0.62" : "1");
        root.style.setProperty("--text-scale",
          String(applied.textScaleMode === "custom" ? applied.textScale / 100 : 1));
        var colors = accentColors(applied);
        var lightRgb = hexToRgb(colors.light);
        var darkRgb = hexToRgb(colors.dark);
        root.style.setProperty("--accent", colors.base);
        root.style.setProperty("--accent-light", colors.light);
        root.style.setProperty("--accent-dark", colors.dark);
        root.style.setProperty("--accent-rgb", lightRgb.r + ", " + lightRgb.g + ", " + lightRgb.b);
        root.style.setProperty("--accent-dark-rgb", darkRgb.r + ", " + darkRgb.g + ", " + darkRgb.b);
        root.style.setProperty("--accent-soft", "rgba(" + lightRgb.r + ", " + lightRgb.g + ", " + lightRgb.b + ", 0.16)");
        syncThemeColor(resolved);
        syncThemeControls();
        if (elements.statsPage && elements.statsPage.classList.contains("active")) {
          renderStats();
        }
        /* 底栏悬浮/固定切换后导航胶囊位置需重测 */
        navMetrics = null;
        if (typeof moveNavIndicator === "function") moveNavIndicator();
      }

      function loadThemeSetting() {
        try {
          var saved = window.localStorage.getItem(THEME_KEY);
          return ["light", "dark", "system"].indexOf(saved) !== -1 ? saved : "system";
        } catch (error) {
          return "system";
        }
      }

      /* 确认时三键一起保存待确认设置；任一失败按写入前快照回滚存储，
       * 全站保持已保存主题，待确认选择保留可重试，不假报成功。 */
      function persistThemeSettings() {
        var writes = [
          [THEME_SETTINGS_KEY, JSON.stringify(themeSettings)],
          [THEME_KEY, themeSettings.mode],
          [GLASS_SETTINGS_KEY, JSON.stringify(glassSettings)]
        ];
        var before = writes.map(function (pair) {
          var result = storageGet(pair[0]);
          return result.ok ? result.value : null;
        });
        for (var i = 0; i < writes.length; i += 1) {
          if (!storageSet(writes[i][0], writes[i][1])) {
            writes.forEach(function (pair, index) {
              if (before[index] === null) storageRemove(pair[0]);
              else storageSet(pair[0], before[index]);
            });
            showToast("主题设置保存失败，未确认的更改已保留，可重试");
            syncThemeConfirmBar();
            return false;
          }
        }
        lastSavedThemeSettings = Object.assign({}, themeSettings);
        lastSavedGlassSettings = Object.assign({}, glassSettings);
        return true;
      }

      /* 调整主题项只更新待确认编辑态与预览，不全站生效、不写存储。 */
      function updateThemeSettings(patch) {
        themeSettings = sanitizeThemeSettings(Object.assign({}, themeSettings, patch));
        if (patch.glassPreset && GLASS_PRESETS[patch.glassPreset]) {
          glassSettings = Object.assign({}, GLASS_PRESETS[patch.glassPreset]);
        }
        syncThemeControls();
        if (patch.tabAnim) {
          var phone = document.querySelector(".theme-phone");
          if (phone) {
            phone.classList.remove("tp-demo-slide", "tp-demo-fade");
            void phone.offsetWidth;
            phone.classList.add(patch.tabAnim === "slide" ? "tp-demo-slide" : "tp-demo-fade");
          }
        }
      }

      function confirmThemeChanges() {
        if (!isThemeDirty()) return;
        if (!persistThemeSettings()) return;
        applyGlassSettings(lastSavedGlassSettings);
        applyThemeSettings(lastSavedThemeSettings);
        themeSavedFlashUntil = Date.now() + 1800;
        syncThemeConfirmBar();
        window.setTimeout(syncThemeConfirmBar, 1900);
        showToast("主题更改已保存");
      }

      function cancelThemeChanges() {
        if (!isThemeDirty()) return;
        themeSettings = Object.assign({}, lastSavedThemeSettings);
        glassSettings = Object.assign({}, lastSavedGlassSettings);
        syncThemeControls();
        showToast("已取消未确认的主题更改");
      }

      function saveThemeSetting(theme) {
        updateThemeSettings({ mode: theme });
        return lastSavedThemeSettings.mode === theme;
      }

      /* 开屏预览重播：克隆一层全屏开屏按当前样式播放，点击可关，
       * 不影响真实数据与冷启动开屏。reduced-motion 时降级为短淡入。 */
      var SPLASH_DURATIONS = { zoom: 1150, glow: 840, fade: 540 };
      function splashDuration(style, reduced) {
        return reduced ? 360 : (SPLASH_DURATIONS[style] || 640);
      }
      /* 开屏预览与冷启动共用同一套 CSS keyframes（v2.1.1 统一时序），
       * 不再 JS rAF 一套、预览 CSS 一套导致帧衔接不一致。 */
      function playSplashPreview() {
        var style = themeSettings.splashStyle;
        if (style === "none") {
          showToast("当前是「无开屏」，冷启动直接进首页");
          return;
        }
        var reduced = window.matchMedia &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        var playStyle = reduced ? "fade" : style;
        var overlay = document.createElement("div");
        overlay.className = "splash-screen splash-preview-overlay splash-style-" + playStyle;
        overlay.setAttribute("aria-hidden", "true");
        /* 开屏预览用待确认选择：过渡目标底色按待确认设置作用域写入
         * 覆盖层（::before 主题层），不改变全站已保存主题。开屏配色
         * 本身固定为图标原色，不随待确认强调色变化。 */
        var pendingResolved = resolveMode(themeSettings.mode);
        var pendingEdge = edgeColorFor(themeSettings, pendingResolved);
        overlay.style.setProperty("--page", pendingEdge);
        overlay.style.setProperty("--bg-c1", pendingEdge);
        var bg = document.createElement("span");
        bg.className = "splash-bg";
        overlay.appendChild(bg);
        var glow = document.createElement("span");
        glow.className = "splash-glow";
        overlay.appendChild(glow);
        /* 光晕扩散三层（外层柔光/光圈/明亮核心），与冷启动 DOM 一致；
         * 经典淡入时 CSS 全部隐藏，只剩 Logo 透明度变化。 */
        ["splash-halo-outer", "splash-halo-ring", "splash-halo-core"].forEach(function (cls) {
          var halo = document.createElement("span");
          halo.className = "splash-halo " + cls;
          overlay.appendChild(halo);
        });
        /* 灵动轨迹矢量字标：Z 单图层刚性缩放，LIFE 独立层先淡出 */
        var lockup = document.createElement("div");
        lockup.className = "splash-lockup";
        var svgNS = "http://www.w3.org/2000/svg";
        var zSvg = document.createElementNS(svgNS, "svg");
        zSvg.setAttribute("class", "splash-z");
        zSvg.setAttribute("viewBox", "0 0 200 160");
        zSvg.setAttribute("fill", "none");
        var defs = document.createElementNS(svgNS, "defs");
        var grad = document.createElementNS(svgNS, "linearGradient");
        grad.setAttribute("id", "splashZGradientPreview");
        grad.setAttribute("x1", "0%"); grad.setAttribute("y1", "0%");
        grad.setAttribute("x2", "0%"); grad.setAttribute("y2", "100%");
        [["0%", "#9f61fb", "splash-z-stop-1"], ["25%", "#7c65f9", "splash-z-stop-2"],
         ["50%", "#5999d8", "splash-z-stop-3"], ["75%", "#3ebfc3", "splash-z-stop-4"],
         ["100%", "#2fcdb5", "splash-z-stop-5"]].forEach(function (pair) {
          var stop = document.createElementNS(svgNS, "stop");
          stop.setAttribute("class", pair[2]);
          stop.setAttribute("offset", pair[0]);
          stop.setAttribute("stop-color", pair[1]);
          grad.appendChild(stop);
        });
        defs.appendChild(grad);
        zSvg.appendChild(defs);
        var zPath = document.createElementNS(svgNS, "path");
        zPath.setAttribute("class", "splash-z-path");
        zPath.setAttribute("d", "M 45 42 H 155 L 62 118 H 155");
        zPath.setAttribute("stroke", "url(#splashZGradientPreview)");
        zPath.setAttribute("stroke-width", "38");
        zPath.setAttribute("stroke-linecap", "round");
        zPath.setAttribute("stroke-linejoin", "round");
        zPath.setAttribute("stroke-dasharray", "330");
        zPath.setAttribute("stroke-dashoffset", "330");
        zSvg.appendChild(zPath);
        lockup.appendChild(zSvg);
        var life = document.createElement("div");
        life.className = "splash-life";
        life.textContent = "LIFE";
        lockup.appendChild(life);
        overlay.appendChild(lockup);
        var img = document.createElement("img");
        img.className = "splash-logo";
        img.src = "./icons/splash-lockup.svg";
        img.alt = "";
        overlay.appendChild(img);
        document.body.appendChild(overlay);
        document.documentElement.classList.add("splash-playing");
        var removed = false;
        function remove() {
          if (removed) return;
          removed = true;
          document.documentElement.classList.remove("splash-playing");
          if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        }
        overlay.addEventListener("click", function () {
          overlay.classList.add("splash-skip");
          window.setTimeout(remove, 160);
        });
        /* 下一帧再加 playing，保证首帧与 keyframes 0% 完全一致、无跳变 */
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () {
            overlay.classList.add("splash-playing");
          });
        });
        window.setTimeout(remove, splashDuration(playStyle, reduced) + 220);
      }

      /* Origin 式壁纸取色：本地采样图片主色生成强调色+背景双色，
       * 图片本身不保存、不上传；结果走现有主题持久化/回滚/备份。 */
      function mixHex(a, b, t) {
        var ra = hexToRgb(a); var rb = hexToRgb(b);
        return rgbToHex({
          r: ra.r + (rb.r - ra.r) * t,
          g: ra.g + (rb.g - ra.g) * t,
          b: ra.b + (rb.b - ra.b) * t
        });
      }
      function extractWallpaperColor(file) {
        if (file.size > 20 * 1024 * 1024) {
          showToast("图片太大了，换一张 20MB 以内的试试");
          return;
        }
        var url = URL.createObjectURL(file);
        var img = new window.Image();
        img.onload = function () {
          try {
            var size = 64;
            var canvas = document.createElement("canvas");
            canvas.width = size; canvas.height = size;
            var ctx = canvas.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(img, 0, 0, size, size);
            var data = ctx.getImageData(0, 0, size, size).data;
            var buckets = {};
            var fallback = { r: 0, g: 0, b: 0, n: 0 };
            for (var i = 0; i < data.length; i += 16) {
              var r = data[i]; var g = data[i + 1]; var b = data[i + 2];
              if (data[i + 3] < 200) continue;
              fallback.r += r; fallback.g += g; fallback.b += b; fallback.n += 1;
              var max = Math.max(r, g, b); var min = Math.min(r, g, b);
              var sat = max === 0 ? 0 : (max - min) / max;
              var light = max / 255;
              if (sat < 0.18 || light < 0.12 || light > 0.96) continue;
              var hue = 0;
              if (max !== min) {
                if (max === r) hue = ((g - b) / (max - min)) % 6;
                else if (max === g) hue = (b - r) / (max - min) + 2;
                else hue = (r - g) / (max - min) + 4;
                hue *= 60; if (hue < 0) hue += 360;
              }
              var key = Math.floor(hue / 15);
              if (!buckets[key]) buckets[key] = { score: 0, r: 0, g: 0, b: 0, n: 0 };
              var bucket = buckets[key];
              bucket.score += sat * sat; bucket.r += r; bucket.g += g; bucket.b += b; bucket.n += 1;
            }
            var best = null;
            Object.keys(buckets).forEach(function (key) {
              if (!best || buckets[key].score > best.score) best = buckets[key];
            });
            if (!best || best.n === 0) {
              if (fallback.n === 0) throw new Error("no color");
              best = fallback;
            }
            var main = rgbToHex({ r: best.r / best.n, g: best.g / best.n, b: best.b / best.n });
            var dark = resolveMode(themeSettings.mode) === "dark";
            var bg1 = dark ? mixHex(main, "#05070c", 0.82) : mixHex(main, "#ffffff", 0.86);
            var bg2 = dark ? mixHex(main, "#101820", 0.55) : mixHex(main, "#ffffff", 0.62);
            updateThemeSettings({
              accent: "custom", customColor: main, bgColorMode: "custom",
              bgColor1: bg1, bgColor2: bg2, bgStyle: "gradient"
            });
            showToast("已从图片取色生成配色预览，点确定更改后生效");
          } catch (error) {
            showToast("这张图片没取到合适的颜色，换一张试试");
          }
          URL.revokeObjectURL(url);
        };
        img.onerror = function () {
          URL.revokeObjectURL(url);
          showToast("图片读取失败，换一张试试");
        };
        img.src = url;
      }

      function setupGlassSettings() {
        lastSavedGlassSettings = loadGlassSettings();
        glassSettings = Object.assign({}, lastSavedGlassSettings);
        applyGlassSettings(lastSavedGlassSettings);
        lastSavedThemeSettings = loadThemeSettings();
        themeSettings = Object.assign({}, lastSavedThemeSettings);
        applyThemeSettings(lastSavedThemeSettings);

        document.querySelectorAll("[data-theme-setting]").forEach(function (button) {
          button.addEventListener("click", function () {
            var patch = {};
            patch[button.getAttribute("data-theme-setting")] = button.getAttribute("data-value");
            updateThemeSettings(patch);
          });
        });
        document.querySelectorAll("[data-accent]").forEach(function (button) {
          button.addEventListener("click", function () {
            updateThemeSettings({ accent: button.getAttribute("data-accent") });
          });
        });
        document.querySelectorAll("[data-theme-preset]").forEach(function (card) {
          card.addEventListener("click", function () {
            var preset = THEME_PRESETS.filter(function (item) {
              return item.id === card.getAttribute("data-theme-preset");
            })[0];
            if (!preset) return;
            updateThemeSettings(Object.assign({}, preset.settings));
            if (isThemeDirty()) {
              showToast("已预览「" + preset.name + "」主题，点确定更改后生效");
            }
          });
        });
        var customInput = document.getElementById("accentCustomInput");
        if (customInput) {
          customInput.addEventListener("input", function () {
            updateThemeSettings({ accent: "custom", customColor: customInput.value });
          });
        }
        ["bgColor1Input", "bgColor2Input"].forEach(function (id, index) {
          var input = document.getElementById(id);
          if (!input) return;
          input.addEventListener("input", function () {
            var patch = { bgColorMode: "custom" };
            patch[index === 0 ? "bgColor1" : "bgColor2"] = input.value;
            updateThemeSettings(patch);
          });
        });
        var splashPreviewButton = document.getElementById("splashPreviewButton");
        if (splashPreviewButton) {
          splashPreviewButton.addEventListener("click", function () {
            playSplashPreview();
          });
        }
        var wallpaperButton = document.getElementById("wallpaperColorButton");
        var wallpaperInput = document.getElementById("wallpaperColorInput");
        if (wallpaperButton && wallpaperInput) {
          wallpaperButton.addEventListener("click", function () { wallpaperInput.click(); });
          wallpaperInput.addEventListener("change", function () {
            if (wallpaperInput.files && wallpaperInput.files[0]) {
              extractWallpaperColor(wallpaperInput.files[0]);
            }
            wallpaperInput.value = "";
          });
        }
        var accentReset = document.getElementById("accentResetButton");
        if (accentReset) {
          accentReset.addEventListener("click", function () {
            updateThemeSettings({ accent: "violet", style: "vivid", customColor: "#8b5cf6" });
            showToast(isThemeDirty() ? "主题色彩已恢复默认预览，点确定更改后生效" : "主题色彩已是默认");
          });
        }
        var styleSelect = document.getElementById("accentStyleSelect");
        if (styleSelect) {
          styleSelect.addEventListener("change", function () {
            updateThemeSettings({ style: styleSelect.value });
          });
        }
        var scaleSlider = document.getElementById("textScaleSlider");
        if (scaleSlider) {
          scaleSlider.addEventListener("input", function () {
            updateThemeSettings({
              textScaleMode: "custom",
              textScale: Number(scaleSlider.value)
            });
          });
        }
        document.querySelectorAll("[data-theme-slider]").forEach(function (slider) {
          slider.addEventListener("input", function () {
            var patch = {};
            patch[slider.getAttribute("data-theme-slider")] = Number(slider.value);
            updateThemeSettings(patch);
          });
        });
        document.querySelectorAll("[data-glass-setting]").forEach(function (slider) {
          slider.addEventListener("input", function () {
            var key = slider.getAttribute("data-glass-setting");
            var next = Object.assign({}, glassSettings);
            next[key] = clampGlassValue(slider.value, DEFAULT_GLASS_SETTINGS[key]);
            glassSettings = next;
            themeSettings = Object.assign({}, themeSettings, {
              glassPreset: deriveGlassPreset(glassSettings)
            });
            syncThemeControls();
          });
        });
        var resetButton = document.getElementById("glassResetButton");
        if (resetButton) {
          resetButton.addEventListener("click", function () {
            updateThemeSettings({ glassPreset: "standard" });
            showToast(isThemeDirty() ? "已恢复默认玻璃预览，点确定更改后生效" : "已是默认玻璃效果");
          });
        }
        var themeConfirmButton = document.getElementById("themeConfirmButton");
        if (themeConfirmButton) {
          themeConfirmButton.addEventListener("click", confirmThemeChanges);
        }
        var themeCancelButton = document.getElementById("themeCancelButton");
        if (themeCancelButton) {
          themeCancelButton.addEventListener("click", cancelThemeChanges);
        }
        var themeToggle = document.getElementById("themeToggle");
        var themeBody = document.getElementById("themeCollapseBody");
        if (themeToggle && themeBody) {
          var themeAnimTimer = null;
          themeToggle.addEventListener("click", function () {
            var expanded = themeToggle.getAttribute("aria-expanded") === "true";
            themeToggle.setAttribute("aria-expanded", expanded ? "false" : "true");
            /* v2.1.4：展开/收起动画期间临时剥离卡片实时模糊，
             * 首帧布局/绘制不与 backdrop 采样抢帧，停稳恢复。 */
            document.documentElement.classList.add("theme-animating");
            if (themeAnimTimer) window.clearTimeout(themeAnimTimer);
            themeAnimTimer = window.setTimeout(function () {
              document.documentElement.classList.remove("theme-animating");
            }, expanded ? 200 : 340);
            if (expanded) {
              themeBody.classList.add("collapsing");
              window.setTimeout(function () {
                themeBody.hidden = true;
                themeBody.classList.remove("collapsing");
              }, 180);
            } else {
              themeBody.hidden = false;
              themeBody.classList.remove("collapsing");
              themeBody.classList.add("expanding");
              window.setTimeout(function () {
                themeBody.classList.remove("expanding");
                /* v2.1.4：展开停稳后空闲逐组预渲染屏外分组，
                 * 滚动到大分组（更多自定义/Origin）时不再整组
                 * 同步布局/绘制造成长任务。 */
                var groups = themeBody.querySelectorAll(".theme-group");
                var gi = 0;
                var renderNextGroup = function () {
                  if (document.hidden || themeBody.hidden ||
                      themeToggle.getAttribute("aria-expanded") !== "true") return;
                  if (gi >= groups.length) return;
                  var group = groups[gi];
                  gi += 1;
                  group.style.contentVisibility = "visible";
                  void group.offsetHeight;
                  group.style.contentVisibility = "";
                  if (gi < groups.length) scheduleGroup();
                };
                var scheduleGroup = function () {
                  if (typeof window.requestIdleCallback === "function") {
                    window.requestIdleCallback(renderNextGroup, { timeout: 2000 });
                  } else {
                    window.setTimeout(renderNextGroup, 120);
                  }
                };
                scheduleGroup();
              }, 320);
            }
          });
        }
      }

      function shouldAskSatisfaction(expense) {
        return expense.category === "娱乐消费" ||
          expense.category === NONMEAL_CATEGORY ||
          expense.subcategory === "其他";
      }

      function openSatisfactionModal(expense) {
        state.pendingExpense = expense;
        elements.satisfactionDetails.textContent = expense.category + " ¥" + formatMoney(expense.amount) + "，请选择你的感受。";
        elements.satisfactionModal.hidden = false;
      }

      function closeSatisfactionModal() {
        elements.satisfactionModal.hidden = true;
        state.pendingExpense = null;
      }

      function saveExpenseRecord(expense) {
        mergeStoredExpenses();
        state.expenses.push(expense);
        if (!saveExpenses()) {
          state.expenses.pop();
          return false;
        }
        elements.expenseDateDisclosure.open = false;
        elements.amountInput.value = "";
        elements.expenseNote.value = "";
        render();
        var savedLabel = expense.subcategory
          ? expense.category + " · " + expense.subcategory
          : expense.category;
        showToast("已保存：" + savedLabel + " ¥" + formatMoney(expense.amount));
        if (shouldAskSatisfaction(expense)) {
          openSatisfactionModal(expense);
        }
        return true;
      }

      function isLateNight() {
        var now = new Date();
        return now.getHours() > 22 || (now.getHours() === 22 && now.getMinutes() >= 30);
      }

      function processExpenseAfterChecks(expense) {
        if (isLateNight() && ["娱乐", NONMEAL_CATEGORY, "其他"].indexOf(expense.category) !== -1) {
          if (!window.confirm("🌙 深夜消费提醒\n确定需要这笔支出吗？")) {
            return;
          }
        }
        saveExpenseRecord(expense);
      }

      function openImpulseModal(expense) {
        state.pendingExpense = expense;
        elements.impulseDetails.textContent = "单笔消费 ¥" + formatMoney(expense.amount) + "，请确认是否继续。";
        elements.impulseModal.hidden = false;
        elements.impulseConfirm.disabled = true;
        var remaining = 3;
        elements.impulseCountdown.textContent = "请等待 " + remaining + " 秒";
        if (state.impulseTimer) {
          window.clearInterval(state.impulseTimer);
        }
        state.impulseTimer = window.setInterval(function () {
          remaining -= 1;
          if (remaining <= 0) {
            window.clearInterval(state.impulseTimer);
            state.impulseTimer = null;
            elements.impulseCountdown.textContent = "可以确认";
            elements.impulseConfirm.disabled = false;
          } else {
            elements.impulseCountdown.textContent = "请等待 " + remaining + " 秒";
          }
        }, 1000);
      }

      var QUICK_NOTE_OPTIONS = {
        "学习成长": ["教材资料", "网课会员", "AI工具", "考试报名", "英语学习", "其他"],
        "娱乐消费": ["游戏", "影音会员", "小说漫画", "社交活动", "景点门票", "其他"],
        "非正餐": ["奶茶饮料", "零食", "水果", "夜宵", "甜品", "咖啡", "其他"]
      };

      function renderQuickNotes() {
        var group = document.getElementById("quickNoteGroup");
        if (!group) {
          return;
        }
        var options = QUICK_NOTE_OPTIONS[state.selectedCategory] || [];
        group.textContent = "";
        if (options.length === 0) {
          group.hidden = true;
          return;
        }
        group.hidden = false;
        options.forEach(function (note) {
          var button = document.createElement("button");
          button.type = "button";
          button.className = "quick-note-button";
          button.setAttribute("data-quick-note", note);
          button.textContent = note;
          group.appendChild(button);
        });
      }

      function openExpenseDetail(expenseId) {
        var expense = state.expenses.filter(function (item) {
          return item.id === expenseId;
        })[0];
        if (!expense) {
          return;
        }
        state.pendingExpense = expense;
        document.getElementById("detailMeta").textContent =
          expense.date + " · " + expense.category +
          (expense.subcategory ? " · " + expense.subcategory : "") +
          " · ¥" + formatMoney(expense.amount);
        document.getElementById("detailNoteInput").value = expense.note || "";
        document.getElementById("detailModal").hidden = false;
      }

      function closeExpenseDetail() {
        document.getElementById("detailModal").hidden = true;
        state.pendingExpense = null;
      }

      function saveExpenseDetail() {
        if (!state.pendingExpense) {
          return;
        }
        var currentExpense = state.expenses.filter(function (item) {
          return item.id === state.pendingExpense.id;
        })[0];
        if (!currentExpense) {
          closeExpenseDetail();
          render();
          showToast("这条记录已不存在，备注未保存");
          return;
        }
        state.pendingExpense = currentExpense;
        var previousNote = state.pendingExpense.note || "";
        state.pendingExpense.note = document.getElementById("detailNoteInput").value.trim().slice(0, 50);
        if (!saveExpenses()) {
          /* 回滚内存值，但保留用户刚输入的内容和弹窗，方便重试。 */
          state.pendingExpense.note = previousNote;
          return;
        }
        closeExpenseDetail();
        render();
        showToast("备注已保存");
      }

      /* ---------- 备份与恢复 ----------
       * 安全原则：
       * 1. 导出时任一关键数据读取失败就中止，绝不生成不完整备份假装成功。
       * 2. 恢复前先完整校验：应用标识、版本、data 结构、键白名单、每键数据结构。
       *    白名单以外的键一律不写入（未知键跳过并告知），不能覆盖其他应用数据。
       * 3. localStorage 无事务：先快照当前白名单数据，再逐项写入并读回校验，
       *    最后才删除备份中不存在的白名单键；任一步失败按“先删新增键、
       *    再按体积膨胀从大到小恢复”的顺序回滚，避免回滚时再次配额溢出。
       * 4. 绝不先清空再写入，恢复失败不清空任何用户数据。 */
      var LAST_BACKUP_KEY = "collegeLifeLastBackupV1";
      var GLASS_SETTINGS_KEY = "collegeLifeGlassSettingsV1";
      var BACKUP_APP_NAME = "大学生生活费管家";
      var BACKUP_SUPPORTED_VERSION = 1;
      var BACKUP_MAX_FILE_BYTES = 10 * 1024 * 1024;
      var BACKUP_MAX_DATA_CHARS = 6000000;
      var BACKUP_MAX_VALUE_CHARS = 4000000;

      /* 允许恢复的键及其校验类型。旧版成就等遗留数据按 opaque 原样保留，
       * 保证旧备份恢复后不丢历史数据；LEGACY_SUMMARY_KEY 已下线，恢复时跳过。
       * 注意：以后新增 localStorage 键时必须同步加进此白名单并写校验类型，
       * 否则该键导出会包含、恢复时会被跳过（不会误删现有数据）。 */
      var BACKUP_KEY_TYPES = {};
      BACKUP_KEY_TYPES[EXPENSES_KEY] = "expenses";
      BACKUP_KEY_TYPES[BUDGET_SETTINGS_KEY] = "budgetSettings";
      BACKUP_KEY_TYPES[LEGACY_BUDGET_KEY] = "legacyBudget";
      BACKUP_KEY_TYPES[THEME_KEY] = "theme";
      BACKUP_KEY_TYPES[REVIEW_KEY] = "objectArray";
      BACKUP_KEY_TYPES["collegeLifeBudgetHistoryV1"] = "objectArray";
      BACKUP_KEY_TYPES["collegeLifeBudgetAnalysisV1"] = "budgetAnalysis";
      BACKUP_KEY_TYPES["collegeLifeForecastHistoryV1"] = "objectArray";
      BACKUP_KEY_TYPES[LAST_BACKUP_KEY] = "timestamp";
      BACKUP_KEY_TYPES[GLASS_SETTINGS_KEY] = "glassSettings";
      BACKUP_KEY_TYPES[THEME_SETTINGS_KEY] = "themeSettings";
      BACKUP_KEY_TYPES[FUND_LEDGER_KEY] = "fundLedger";
      BACKUP_KEY_TYPES[FUND_LEDGER_RESERVE_BACKUP_KEY] = "jsonObject";
      BACKUP_KEY_TYPES[RESERVE_REMOVAL_KEY] = "jsonObject";
      BACKUP_KEY_TYPES["collegeLifeAchievementsV1"] = "opaque";
      BACKUP_KEY_TYPES["collegeLifeLevelV1"] = "opaque";
      BACKUP_KEY_TYPES["collegeLifeTimelineV1"] = "opaque";
      BACKUP_KEY_TYPES["collegeLifeChallengesV1"] = "opaque";
      BACKUP_KEY_TYPES["collegeLifeAchievementPrefsV1"] = "opaque";

      function hasDangerousKey(value) {
        if (!value || typeof value !== "object") return false;
        return Object.keys(value).some(function (key) {
          return key === "__proto__" || key === "constructor" || key === "prototype";
        });
      }

      function isPlainObject(value) {
        return Boolean(value) && typeof value === "object" && !Array.isArray(value);
      }

      function validateBackupValue(type, raw) {
        /* 返回 { ok, value }，value 为规范化后要写入的字符串。 */
        if (typeof raw !== "string" || raw.length > BACKUP_MAX_VALUE_CHARS) {
          return { ok: false };
        }
        if (type === "opaque" || type === "timestamp") {
          return { ok: true, value: raw };
        }
        if (type === "theme") {
          return ["light", "dark", "system"].indexOf(raw) !== -1
            ? { ok: true, value: raw } : { ok: false };
        }
        if (type === "legacyBudget") {
          return Number.isFinite(Number(raw)) && Number(raw) > 0
            ? { ok: true, value: raw } : { ok: false };
        }
        var parsed;
        try {
          parsed = JSON.parse(raw);
        } catch (error) {
          return { ok: false };
        }
        if (hasDangerousKey(parsed)) {
          return { ok: false };
        }
        if (type === "expenses") {
          if (!Array.isArray(parsed) || parsed.length > 100000) return { ok: false };
          var seenIds = {};
          var fixedDuplicates = 0;
          for (var i = 0; i < parsed.length; i += 1) {
            var item = parsed[i];
            if (!isPlainObject(item) || hasDangerousKey(item)) return { ok: false };
            var fields = Object.keys(item);
            for (var j = 0; j < fields.length; j += 1) {
              var fieldValue = item[fields[j]];
              if (fieldValue !== null &&
                  typeof fieldValue !== "string" &&
                  typeof fieldValue !== "number" &&
                  typeof fieldValue !== "boolean") {
                return { ok: false };
              }
              if (typeof fieldValue === "string" && fieldValue.length > 2000) {
                return { ok: false };
              }
            }
            if (item.amount !== undefined &&
                typeof item.amount !== "number" && typeof item.amount !== "string") {
              return { ok: false };
            }
            if (item.id !== undefined && item.id !== null && item.id !== "") {
              var idKey = String(item.id);
              if (seenIds[idKey]) {
                item.id = createId();
                fixedDuplicates += 1;
              }
              seenIds[String(item.id)] = true;
            }
          }
          return {
            ok: true,
            value: fixedDuplicates > 0 ? JSON.stringify(parsed) : raw,
            expenseCount: parsed.length,
            fixedDuplicates: fixedDuplicates
          };
        }
        if (type === "budgetSettings") {
          if (!isPlainObject(parsed)) return { ok: false };
          var settingKeys = Object.keys(DEFAULT_BUDGET_SETTINGS);
          for (var k = 0; k < settingKeys.length; k += 1) {
            var settingValue = parsed[settingKeys[k]];
            if (settingValue !== undefined &&
                (!Number.isFinite(Number(settingValue)) || Number(settingValue) < 0)) {
              return { ok: false };
            }
          }
          return { ok: true, value: raw };
        }
        if (type === "objectArray") {
          if (!Array.isArray(parsed) || parsed.length > 100000) return { ok: false };
          for (var m = 0; m < parsed.length; m += 1) {
            if (!isPlainObject(parsed[m]) || hasDangerousKey(parsed[m])) return { ok: false };
          }
          return { ok: true, value: raw };
        }
        if (type === "budgetAnalysis") {
          if (!isPlainObject(parsed)) return { ok: false };
          if (parsed.suggestions !== undefined && !Array.isArray(parsed.suggestions)) {
            return { ok: false };
          }
          return { ok: true, value: raw };
        }
        if (type === "glassSettings") {
          if (!isPlainObject(parsed)) return { ok: false };
          var glassFields = ["intensity", "blur", "highlight"];
          for (var g = 0; g < glassFields.length; g += 1) {
            var glassValue = parsed[glassFields[g]];
            if (glassValue !== undefined &&
                (!Number.isFinite(Number(glassValue)) ||
                 Number(glassValue) < 0 || Number(glassValue) > 100)) {
              return { ok: false };
            }
          }
          return { ok: true, value: raw };
        }
        if (type === "themeSettings") {
          if (!isPlainObject(parsed)) return { ok: false };
          return { ok: true, value: JSON.stringify(sanitizeThemeSettings(parsed)) };
        }
        if (type === "fundLedger") {
          if (!isPlainObject(parsed) || !Array.isArray(parsed.entries)) return { ok: false };
          return { ok: true, value: raw };
        }
        if (type === "jsonObject") {
          return isPlainObject(parsed) ? { ok: true, value: raw } : { ok: false };
        }
        return { ok: false };
      }

      function validateBackup(backup) {
        /* 返回 { ok, message, entries, skippedKeys, expenseCount, fixedDuplicates } */
        if (!isPlainObject(backup) || hasDangerousKey(backup)) {
          return { ok: false, message: "备份文件结构无效，无法恢复" };
        }
        if (backup.app !== BACKUP_APP_NAME) {
          return { ok: false, message: "这不是大学生生活费管家的备份文件，无法恢复" };
        }
        if (backup.version !== BACKUP_SUPPORTED_VERSION) {
          return { ok: false, message: "备份版本不受支持（版本 " + String(backup.version) + "），无法恢复" };
        }
        if (!isPlainObject(backup.data) || hasDangerousKey(backup.data)) {
          return { ok: false, message: "备份数据结构无效，无法恢复" };
        }
        var entries = {};
        var skippedKeys = [];
        var totalChars = 0;
        var expenseCount = null;
        var fixedDuplicates = 0;
        var keys = Object.keys(backup.data);
        for (var i = 0; i < keys.length; i += 1) {
          var key = keys[i];
          if (key === LEGACY_SUMMARY_KEY) {
            skippedKeys.push(key);
            continue;
          }
          var type = BACKUP_KEY_TYPES[key];
          if (!type) {
            /* 白名单以外一律不写：跳过并告知，不让备份覆盖其他数据。 */
            skippedKeys.push(key);
            continue;
          }
          var raw = backup.data[key];
          if (typeof raw === "string") totalChars += raw.length;
          if (totalChars > BACKUP_MAX_DATA_CHARS) {
            return { ok: false, message: "备份数据过大，超出浏览器存储容量，无法恢复" };
          }
          var checked = validateBackupValue(type, raw);
          if (!checked.ok) {
            return { ok: false, message: "备份中的数据项「" + key + "」结构异常，无法恢复。当前数据未改动" };
          }
          entries[key] = checked.value;
          if (type === "expenses") {
            expenseCount = checked.expenseCount;
            fixedDuplicates = checked.fixedDuplicates || 0;
          }
        }
        if (Object.keys(entries).length === 0) {
          return { ok: false, message: "备份中没有可恢复的数据，无法恢复" };
        }
        return {
          ok: true,
          entries: entries,
          skippedKeys: skippedKeys,
          expenseCount: expenseCount,
          fixedDuplicates: fixedDuplicates
        };
      }

      function snapshotWhitelistedData() {
        var snapshot = {};
        var keys = Object.keys(BACKUP_KEY_TYPES);
        for (var i = 0; i < keys.length; i += 1) {
          var result = storageGet(keys[i]);
          if (!result.ok) return null;
          snapshot[keys[i]] = result.value;
        }
        return snapshot;
      }

      function rollbackRestore(snapshot, writtenKeys) {
        var ok = true;
        /* 先删除恢复前不存在的键，腾出空间；再按体积膨胀从大到小恢复，
         * 避免回滚本身因配额不足再次失败。 */
        var added = writtenKeys.filter(function (key) { return snapshot[key] === null; });
        var changed = writtenKeys.filter(function (key) { return snapshot[key] !== null; });
        added.forEach(function (key) {
          if (!storageRemove(key)) ok = false;
        });
        changed.sort(function (a, b) {
          var growthA = (storageGet(a).value || "").length - (snapshot[a] || "").length;
          var growthB = (storageGet(b).value || "").length - (snapshot[b] || "").length;
          return growthB - growthA;
        });
        changed.forEach(function (key) {
          if (!storageSet(key, snapshot[key])) ok = false;
        });
        /* 校验回滚结果与快照一致。 */
        writtenKeys.forEach(function (key) {
          if (storageGet(key).value !== snapshot[key]) ok = false;
        });
        return ok;
      }

      function applyRestore(entries) {
        var snapshot = snapshotWhitelistedData();
        if (!snapshot) {
          return { ok: false, message: "浏览器存储不可用，无法恢复。当前数据未改动" };
        }
        var writeKeys = Object.keys(entries).sort(function (a, b) {
          return entries[a].length - entries[b].length;
        });
        var writtenKeys = [];
        var failed = false;
        for (var i = 0; i < writeKeys.length && !failed; i += 1) {
          var key = writeKeys[i];
          if (!storageSet(key, entries[key]) ||
              storageGet(key).value !== entries[key]) {
            failed = true;
            break;
          }
          writtenKeys.push(key);
        }
        if (!failed) {
          /* 全部写入并校验成功后，才删除备份中不存在的白名单键，
           * 使恢复结果与备份一致；白名单以外的键一律不动。 */
          var absentKeys = Object.keys(BACKUP_KEY_TYPES).filter(function (candidate) {
            return !Object.prototype.hasOwnProperty.call(entries, candidate) &&
              snapshot[candidate] !== null;
          });
          for (var j = 0; j < absentKeys.length; j += 1) {
            if (!storageRemove(absentKeys[j])) {
              failed = true;
              break;
            }
            writtenKeys.push(absentKeys[j]);
          }
        }
        if (failed) {
          var rolledBack = rollbackRestore(snapshot, writtenKeys.concat(
            writeKeys.filter(function (candidate) {
              return writtenKeys.indexOf(candidate) === -1 &&
                storageGet(candidate).value !== snapshot[candidate];
            })
          ));
          return {
            ok: false,
            message: rolledBack
              ? "恢复失败，已恢复为恢复前的数据。当前数据未丢失"
              : "恢复失败且回滚未完全成功，请立即导出备份并检查数据"
          };
        }
        return { ok: true };
      }

      function getStorageBackupData() {
        /* 任一读取失败返回 null，调用方中止导出，不生成不完整备份。 */
        var data = {};
        var keys;
        try {
          keys = Object.keys(window.localStorage);
        } catch (error) {
          return null;
        }
        for (var i = 0; i < keys.length; i += 1) {
          var key = keys[i];
          if (key.indexOf("collegeLife") !== 0) continue;
          var result = storageGet(key);
          if (!result.ok) return null;
          if (result.value !== null) data[key] = result.value;
        }
        return data;
      }

      function formatBackupTime(value) {
        if (!value) {
          return "暂无";
        }
        var date = new Date(value);
        return isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", { hour12: false });
      }

      function renderLastBackupTime() {
        var element = document.getElementById("lastBackupTime");
        if (!element) {
          return;
        }
        var result = storageGet(LAST_BACKUP_KEY);
        element.textContent = "最近备份时间：" +
          formatBackupTime(result.ok ? result.value : null);
      }

      function exportBackup() {
        var data = getStorageBackupData();
        if (!data) {
          showToast("读取本地数据失败，未生成备份。请检查浏览器存储后重试");
          return;
        }
        var exportedAt = new Date().toISOString();
        var backup = {
          app: BACKUP_APP_NAME,
          version: BACKUP_SUPPORTED_VERSION,
          exportedAt: exportedAt,
          data: data,
          derived: {
            monthlyKeyword: getMonthlyKeyword(),
            monthlySummary: getMonthlySummary(),
            streak: calculateStreak(),
            date: exportedAt
          }
        };
        var text;
        try {
          text = JSON.stringify(backup, null, 2);
        } catch (error) {
          showToast("备份生成失败，未导出任何文件");
          return;
        }
        var blob = new Blob([text], { type: "application/json" });
        var url = URL.createObjectURL(blob);
        var link = document.createElement("a");
        link.href = url;
        link.download = "life-manager-backup.json";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        /* 延迟释放 Blob URL，避免部分浏览器在下载开始前就取消。 */
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        if (storageSet(LAST_BACKUP_KEY, exportedAt)) {
          renderLastBackupTime();
          showToast("备份文件已生成");
        } else {
          showToast("备份文件已生成，但备份时间记录失败");
        }
      }

      var restoreInProgress = false;

      function restoreBackupFile(file) {
        if (!file) {
          return;
        }
        if (restoreInProgress) {
          showToast("正在恢复备份，请稍候");
          return;
        }
        if (file.size === 0) {
          showToast("备份文件为空，无法恢复。当前数据未改动");
          return;
        }
        if (file.size > BACKUP_MAX_FILE_BYTES) {
          showToast("备份文件过大（超过 10MB），无法恢复。当前数据未改动");
          return;
        }
        var fileName = String(file.name || "").toLowerCase();
        if (fileName && fileName.slice(-5) !== ".json" &&
            file.type && file.type !== "application/json" && file.type !== "text/plain") {
          showToast("请选择 JSON 格式的备份文件。当前数据未改动");
          return;
        }
        restoreInProgress = true;
        var reader = new FileReader();
        reader.onerror = function () {
          restoreInProgress = false;
          showToast("备份文件读取失败，无法恢复。当前数据未改动");
        };
        reader.onabort = reader.onerror;
        reader.onload = function () {
          restoreInProgress = false;
          var backup;
          try {
            backup = JSON.parse(reader.result);
          } catch (error) {
            showToast("备份文件不是有效的 JSON，无法恢复。当前数据未改动");
            return;
          }
          var checked = validateBackup(backup);
          if (!checked.ok) {
            showToast(checked.message);
            return;
          }
          var summary = "恢复备份将覆盖当前数据\n" +
            (checked.expenseCount !== null
              ? "备份中包含 " + checked.expenseCount + " 条消费记录。\n" : "") +
            (checked.fixedDuplicates > 0
              ? "其中 " + checked.fixedDuplicates + " 条重复编号记录将自动换新编号保留。\n" : "") +
            (checked.skippedKeys.length > 0
              ? "有 " + checked.skippedKeys.length + " 个不属于本应用的数据项将被跳过。\n" : "") +
            "建议恢复前先导出一份当前备份。是否继续？";
          if (!window.confirm(summary)) {
            return;
          }
          var result = applyRestore(checked.entries);
          if (!result.ok) {
            showToast(result.message);
            return;
          }
          showToast("备份已恢复，正在刷新");
          window.setTimeout(function () { window.location.reload(); }, 600);
        };
        reader.readAsText(file, "utf-8");
      }

      var BUDGET_HISTORY_KEY = "collegeLifeBudgetHistoryV1";
      var BUDGET_ANALYSIS_KEY = "collegeLifeBudgetAnalysisV1";

      function getMonthDateByOffset(offset) {
        var date = new Date();
        date.setDate(1);
        date.setMonth(date.getMonth() - offset);
        return date;
      }

      function getCategorySpendForMonth(date, key) {
        var monthExpenses = getMonthExpenses(date);
        var matchingExpenses = [];
        if (key === "study") {
          matchingExpenses = monthExpenses.filter(function (item) { return getExpenseGroup(item) === "学习成长"; });
        } else if (key === "entertainment") {
          matchingExpenses = monthExpenses.filter(function (item) { return getExpenseGroup(item) === "娱乐消费"; });
        } else if (key === "nonmeal") {
          matchingExpenses = monthExpenses.filter(isNonmealExpense);
        } else if (key === "fixed") {
          matchingExpenses = monthExpenses.filter(isFixedExpense);
        } else if (key === "unexpected") {
          matchingExpenses = monthExpenses.filter(isEmergencyExpense);
        }
        return {
          month: toMonthKey(date),
          spent: sumExpenses(matchingExpenses),
          count: matchingExpenses.length,
          hasData: matchingExpenses.length > 0
        };
      }

      function clampBudgetSuggestion(key, current, suggested, onlyUp) {
        var limitMap = { study: 30, entertainment: 20, nonmeal: 20, unexpected: 10, fixed: 100 };
        var limit = limitMap[key] || 20;
        var result = Math.max(current * (1 - limit / 100), Math.min(current * (1 + limit / 100), suggested));
        if (onlyUp) result = Math.max(current, result);
        return roundMoney(result);
      }

      function generateBudgetSuggestions() {
        var months = [getMonthDateByOffset(2), getMonthDateByOffset(1)];
        var labels = {
          study: "学习成长预算",
          entertainment: "娱乐消费预算",
          nonmeal: "非正餐预算",
          fixed: "固定支出预算",
          unexpected: "应急支出预算"
        };
        var changeLimit = { study: 30, entertainment: 20, nonmeal: 20, fixed: 100, unexpected: 10 };
        var keys = Object.keys(labels);
        var suggestions = [];
        var omittedCount = 0;

        keys.forEach(function (key) {
          var first = getCategorySpendForMonth(months[0], key);
          var second = getCategorySpendForMonth(months[1], key);
          if (!first.hasData || !second.hasData) {
            omittedCount += 1;
            return;
          }
          var current = Number(state.settings[key]) || 0;
          var average = roundMoney((first.spent + second.spent) / 2);
          var reference = roundMoney(average * 1.1);
          var suggested = current;
          var reason = "两月平均已记录支出 ¥" + formatMoney(average) + "；参考值按平均支出增加10%计算。";
          var status = "ready";

          if (current <= 0) {
            status = "unconfigured";
            reason = "该分类预算尚未设置；先设置预算后再比较账目。";
          } else if (key === "unexpected" && reference < current) {
            reason = "应急支出预算不因近期支出较少而下调；两月平均已记录支出 ¥" + formatMoney(average) + "。";
          } else {
            suggested = clampBudgetSuggestion(key, current, reference, key === "unexpected");
            if (suggested === current) {
              status = "stable";
              reason = "两月平均已记录支出 ¥" + formatMoney(average) + "；当前预算已覆盖该参考金额，建议保持。";
            } else {
              var limitDescription = key === "unexpected"
                ? "应急预算单次最多上调 " + changeLimit[key] + "%"
                : "单次调整限幅为当前预算的 ±" + changeLimit[key] + "%";
              reason = "参考值 = (¥" + formatMoney(first.spent) + " + ¥" + formatMoney(second.spent) +
                ") ÷ 2 × 1.10 = ¥" + formatMoney(reference) +
                "；" + limitDescription + "，建议预算 ¥" + formatMoney(suggested) + "。";
            }
          }

          suggestions.push({
            key: key,
            label: labels[key],
            status: status,
            current: current,
            suggested: suggested,
            average: average,
            first: first,
            second: second,
            reason: reason,
            applied: false
          });
        });

        return {
          status: suggestions.length > 0 ? "ready" : "insufficient",
          omittedCount: omittedCount,
          message: suggestions.length > 0
            ? "仅展示两个对照月都有记账的分类；没有完整依据的分类已略过。"
            : "依据不足：需要某个分类在连续两个完整对照月都有实际账目，当前记录不足，暂不生成预算调整建议。",
          suggestions: suggestions
        };
      }

      function saveBudgetAnalysis(analysis) {
        var value = Object.assign({}, analysis, {
          version: 2,
          monthKey: toMonthKey(new Date()),
          generatedAt: new Date().toISOString()
        });
        return { ok: storageSet(BUDGET_ANALYSIS_KEY, JSON.stringify(value)), value: value };
      }
      function getBudgetAnalysis() {
        var result = storageGet(BUDGET_ANALYSIS_KEY);
        if (!result.ok || result.value === null) return null;
        try {
          var parsed = JSON.parse(result.value);
          if (parsed && parsed.version === 2 && parsed.monthKey === toMonthKey(new Date()) && Array.isArray(parsed.suggestions)) {
            /* 过滤结构异常的建议条目，避免导入的异常数据让页面报错。 */
            parsed.suggestions = parsed.suggestions.filter(function (item) {
              return item && typeof item === "object" &&
                typeof item.key === "string" && typeof item.label === "string" &&
                item.first && item.second &&
                Number.isFinite(Number(item.current)) && Number.isFinite(Number(item.suggested));
            });
            return parsed;
          }
        } catch (error) { return null; }
        return null;
      }
      function getBudgetHistory() {
        return readJsonArray(BUDGET_HISTORY_KEY).list;
      }
      function saveBudgetHistory(history) {
        return writeJsonArray(BUDGET_HISTORY_KEY, history);
      }

      function renderBudgetAssistant() {
        var list = document.getElementById("budgetSuggestions");
        var historyList = document.getElementById("budgetHistoryList");
        var timeElement = document.getElementById("budgetAnalysisTime");
        var basisElement = document.getElementById("budgetAssistantBasis");
        if (!list || !historyList) return;
        var analysis = getBudgetAnalysis();
        if (!analysis) {
          /* 保存失败也展示本次生成结果，不让页面空白；下次进入会重新生成。 */
          analysis = saveBudgetAnalysis(generateBudgetSuggestions()).value;
        }
        if (!analysis) return;
        list.textContent = "";
        if (basisElement) {
          basisElement.textContent = analysis.message || "";
          basisElement.hidden = analysis.status !== "ready";
        }
        if (analysis.status === "insufficient" || analysis.suggestions.length === 0) {
          var empty = document.createElement("p");
          empty.className = "assistant-empty";
          empty.textContent = analysis.message || "账目依据不足，暂不生成调整建议。";
          list.appendChild(empty);
        }
        analysis.suggestions.forEach(function (suggestion) {
          var item = document.createElement("article");
          item.className = "suggestion-item";
          item.setAttribute("data-suggestion-key", suggestion.key);
          var title = document.createElement("strong");
          title.textContent = suggestion.label;
          item.appendChild(title);

          var evidence = document.createElement("p");
          evidence.textContent = suggestion.first.month + " 已记录 " + suggestion.first.count + " 笔 · ¥" +
            formatMoney(suggestion.first.spent) + "；" + suggestion.second.month + " 已记录 " +
            suggestion.second.count + " 笔 · ¥" + formatMoney(suggestion.second.spent) + "。";
          item.appendChild(evidence);

          var recommendation = document.createElement("p");
          if (suggestion.status === "unconfigured") {
            recommendation.textContent = "尚未设置预算。先在预算页设置金额，再使用这两个月的实际账目作参考。";
          } else if (suggestion.suggested === suggestion.current) {
            recommendation.textContent = "当前预算：¥" + formatMoney(suggestion.current) + "；建议保持。";
          } else {
            recommendation.textContent = "当前预算：¥" + formatMoney(suggestion.current) + "；建议预算：¥" + formatMoney(suggestion.suggested) + "。";
          }
          item.appendChild(recommendation);

          var reason = document.createElement("p");
          reason.textContent = "依据：" + suggestion.reason;
          item.appendChild(reason);

          if (suggestion.applied) {
            var applied = document.createElement("span");
            applied.className = "suggestion-applied";
            applied.textContent = "已采用";
            item.appendChild(applied);
          } else if (suggestion.status === "ready" && suggestion.suggested !== suggestion.current) {
            var button = document.createElement("button");
            button.type = "button"; button.className = "suggestion-action"; button.setAttribute("data-apply-key", suggestion.key); button.textContent = "采用建议";
            item.appendChild(button);
          }
          list.appendChild(item);
        });
        var history = getBudgetHistory();
        historyList.textContent = "";
        if (history.length === 0) {
          var empty = document.createElement("p"); empty.className = "empty-records"; empty.textContent = "暂无预算调整记录"; historyList.appendChild(empty);
        } else {
          history.slice().reverse().forEach(function (record) {
            var item = document.createElement("div"); item.className = "history-item";
            var title = document.createElement("strong");
            title.textContent = record.label || "预算调整";
            var details = document.createElement("p");
            details.textContent = formatBackupTime(record.time) + "　¥" + formatMoney(record.before) + " → ¥" + formatMoney(record.after);
            var reason = document.createElement("p");
            reason.textContent = "原因：" + (record.reason || "");
            item.appendChild(title);
            item.appendChild(details);
            item.appendChild(reason);
            historyList.appendChild(item);
          });
        }
        var suggestionsSummary = document.getElementById("budgetSuggestionsSummary");
        if (suggestionsSummary) {
          suggestionsSummary.textContent = analysis.suggestions.length > 0
            ? "共 " + analysis.suggestions.length + " 条建议 · 点按收起/展开"
            : "暂无调整建议";
        }
        var historySummary = document.getElementById("budgetHistorySummary");
        if (historySummary) {
          if (history.length === 0) {
            historySummary.textContent = "暂无预算调整记录";
          } else {
            var latest = history[history.length - 1];
            historySummary.textContent = "共 " + history.length + " 条 · 最近：" + (latest.label || "预算调整") +
              " ¥" + formatMoney(latest.before) + " → ¥" + formatMoney(latest.after);
          }
        }
        if (timeElement) timeElement.textContent = "分析时间：" + formatBackupTime(analysis.generatedAt);
      }

      function applyBudgetSuggestion(key) {
        var analysis = getBudgetAnalysis();
        if (!analysis) return;
        var suggestion = analysis.suggestions.filter(function (item) { return item.key === key; })[0];
        if (!suggestion || suggestion.applied || suggestion.status !== "ready" || suggestion.suggested === suggestion.current) {
          showToast("该建议已处理或当前无需调整");
          return;
        }
        var current = Number(state.settings[key]) || 0;
        if (current !== suggestion.current) {
          showToast("预算已变化，请重新分析后再采用");
          return;
        }
        state.settings[key] = suggestion.suggested;
        if (!saveBudgetSettings()) {
          state.settings[key] = current;
          render(); renderBudgetAssistant();
          return;
        }
        var history = getBudgetHistory();
        history.push({ time: new Date().toISOString(), key: key, label: suggestion.label, before: current, after: suggestion.suggested, reason: suggestion.reason });
        var historySaved = saveBudgetHistory(history);
        suggestion.applied = true;
        var analysisSaved = saveBudgetAnalysis(analysis).ok;
        render(); renderBudgetAssistant();
        if (!historySaved || !analysisSaved) {
          showToast(suggestion.label + "已调整为 ¥" + formatMoney(suggestion.suggested) + "，但调整记录保存失败");
        } else {
          showToast(suggestion.label + "已调整为 ¥" + formatMoney(suggestion.suggested));
        }
      }

      function renderHome() {
        var data = calculateMonthData();
        var monthExpenses = getMonthExpenses(new Date());
        var todayIsNegative = data.todayAvailable < 0;
        var consumableIsNegative = data.consumableBudget < 0;
        var suggestedAmount = Math.max(0, Math.round(data.todayAvailable * 0.95));
        var studyBudget = getCategoryBudgetData("学习成长", state.settings.study, monthExpenses);
        var entertainmentBudget = getCategoryBudgetData("娱乐消费", state.settings.entertainment, monthExpenses);
        var nonmealBudget = getNonmealBudgetData(state.settings.nonmeal, monthExpenses);
        var unexpectedBudget = getEmergencyBudgetData(state.settings.unexpected, monthExpenses);
        var fixedBudget = getFixedCategoryBudgetData(state.settings.fixed, monthExpenses);

        elements.monthLabel.textContent = data.monthLabel;
        var todayText = todayIsNegative
          ? "-¥" + formatMoney(data.todayAvailable)
          : "¥" + formatMoney(data.todayAvailable);
        setAnimatedMoney(elements.todayAmount, todayText);
        var suggestedText = "¥" + suggestedAmount;
        setAnimatedMoney(elements.suggestedAmount, suggestedText);
        elements.currentConsumableBudget.textContent = consumableIsNegative
          ? "-¥" + formatMoney(data.consumableBudget)
          : "¥" + formatMoney(data.consumableBudget);

        elements.heroCard.classList.remove(
          "negative",
          "warning-yellow",
          "warning-orange",
          "warning-red"
        );

        var todayWarning = getTodayWarning(data.todayAvailable);
        if (todayWarning) {
          elements.heroCard.classList.add(todayWarning.className);
          elements.safeWarning.textContent = todayWarning.text;
        } else {
          elements.safeWarning.textContent = "";
        }

        var budgetWarning = getBudgetWarning(data);
        if (budgetWarning) {
          elements.budgetAlert.hidden = false;
          elements.budgetAlert.className = "budget-alert " + budgetWarning.className;
          elements.budgetAlert.textContent = budgetWarning.text;
        } else {
          elements.budgetAlert.hidden = true;
          elements.budgetAlert.className = "budget-alert";
          elements.budgetAlert.textContent = "";
        }

        if (data.remaining < 0) {
          elements.todayNote.textContent =
            "本月已超支 ¥" + formatMoney(data.remaining) +
            "，剩余 " + data.remainingDays + " 天。";
        } else if (data.remaining === 0) {
          elements.todayNote.textContent =
            "可支配资金刚好用完，剩余 " + data.remainingDays + " 天。";
        } else {
          elements.todayNote.textContent =
            "按剩余 " + data.remainingDays + " 天平均计算。";
        }

        renderHomeBudgetCard("study", studyBudget);
        renderHomeBudgetCard("entertainment", entertainmentBudget);
        renderHomeBudgetCard("nonmeal", nonmealBudget);
        renderHomeBudgetCard("unexpected", unexpectedBudget);
        renderHomeBudgetCard("fixed", fixedBudget);
        renderDisposableFunds(data, monthExpenses);
        renderDailyDiningHome(data, monthExpenses);
        renderForecastHome();
        renderFinancialHealth(data, monthExpenses);
        renderHomeRecentRecords();

        if (nonmealBudget.budgetSet && nonmealBudget.usageRate >= 100) {
          elements.nonmealBudgetAlert.hidden = false;
          elements.nonmealBudgetAlert.className = "budget-card-alert red";
          elements.nonmealBudgetAlert.textContent = "🚨 非正餐超预算";
        } else if (nonmealBudget.budgetSet && nonmealBudget.usageRate >= 80) {
          elements.nonmealBudgetAlert.hidden = false;
          elements.nonmealBudgetAlert.className = "budget-card-alert yellow";
          elements.nonmealBudgetAlert.textContent = "⚠ 非正餐接近预算";
        } else {
          elements.nonmealBudgetAlert.hidden = true;
          elements.nonmealBudgetAlert.className = "budget-card-alert";
          elements.nonmealBudgetAlert.textContent = "";
        }

        renderHomeHealth([
          { name: "学习成长", total: studyBudget.total, spent: studyBudget.spent },
          { name: "娱乐消费", total: entertainmentBudget.total, spent: entertainmentBudget.spent },
          { name: "非正餐", total: nonmealBudget.total, spent: nonmealBudget.spent },
          { name: "应急支出", total: unexpectedBudget.total, spent: unexpectedBudget.spent },
          { name: "固定支出", total: fixedBudget.total, spent: fixedBudget.spent }
        ]);
        renderHomeOverview();
        renderHomeTrendChart(data, monthExpenses);
        renderBudgetUsageChart(monthExpenses);
        renderDailyDiningAlert();
        renderSmartReminder();
      }

      /* ---------- 渲染预算输入框 ---------- */
      function renderBudgetInputs() {
        // 用户正在输入时不要覆盖输入内容。
        elements.budgetInputs.forEach(function (input) {
          if (document.activeElement !== input) {
            var settingKey = input.getAttribute("data-setting");
            input.value = formatMoney(state.settings[settingKey]);
          }
        });
      }

      function getRecentExpenses(limit) {
        return state.expenses
          .filter(isCountableExpense)
          .slice()
          .sort(function (first, second) {
            var dateCompare = String(second.date).localeCompare(String(first.date));
            if (dateCompare !== 0) {
              return dateCompare;
            }
            return String(second.createdAt || "").localeCompare(String(first.createdAt || ""));
          })
          .slice(0, limit);
      }

      function renderExpenseList() {
        elements.expenseList.textContent = "";
        var recentExpenses = getExpensesInLastDays(20);
        var recentRangeElement = document.getElementById("recentRecordsRange");
        if (recentRangeElement) {
          var rangeStartKey = toDateKey(shiftLocalDate(new Date(), -19));
          recentRangeElement.textContent = "最近20天（" + rangeStartKey + " 至 " + toDateKey(new Date()) + "），共 " + recentExpenses.length + " 笔。";
        }

        var collapsedSummaryElement = document.getElementById("recentRecordsCollapsedSummary");
        if (collapsedSummaryElement) {
          var collapsedTotal = recentExpenses.reduce(function (sum, item) { return sum + (Number(item.amount) || 0); }, 0);
          var collapsedDays = {};
          recentExpenses.forEach(function (item) { collapsedDays[item.date] = true; });
          collapsedSummaryElement.textContent = "共 " + recentExpenses.length + " 笔 · 合计 ¥" + formatMoney(collapsedTotal) + " · 有记录 " + Object.keys(collapsedDays).length + " 天";
        }

        if (recentExpenses.length === 0) {
          var empty = document.createElement("p");
          empty.className = "empty-records";
          empty.textContent = "最近20天暂无消费记录";
          elements.expenseList.appendChild(empty);
          return;
        }

        var fragment = document.createDocumentFragment();

        recentExpenses.forEach(function (item) {
          var row = document.createElement("article");
          row.className = "record-item";

          var info = document.createElement("div");
          info.className = "record-info";

          var visual = getRecordVisual(item.category);
          row.className = "record-item " + visual.className;
          row.setAttribute("data-record-id", item.id);

          var category = document.createElement("strong");
          category.className = "record-category";
          category.textContent = visual.icon + " " + (item.subcategory
            ? item.category + " · " + item.subcategory
            : item.category);

          var date = document.createElement("span");
          date.className = "record-date";
          date.textContent = item.date;

          info.appendChild(category);
          info.appendChild(date);
          if (item.note) {
            var note = document.createElement("span");
            note.className = "record-note";
            note.textContent = item.note.length > 16 ? item.note.slice(0, 16) + "…" : item.note;
            info.appendChild(note);
          }

          var side = document.createElement("div");
          side.className = "record-side";

          var amount = document.createElement("strong");
          amount.className = "record-amount";
          amount.textContent = "¥" + formatMoney(item.amount);

          var deleteButton = document.createElement("button");
          deleteButton.type = "button";
          deleteButton.className = "delete-button";
          deleteButton.setAttribute("data-delete-id", item.id);
          deleteButton.setAttribute(
            "aria-label",
            "删除" + item.date + " " + item.category + "消费记录"
          );
          deleteButton.textContent = "删除";

          side.appendChild(amount);
          side.appendChild(deleteButton);
          row.appendChild(info);
          row.appendChild(side);
          fragment.appendChild(row);
        });

        elements.expenseList.appendChild(fragment);
      }

      function getWeekStartKey(date) {
        var weekDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        var dayOffset = (weekDate.getDay() + 6) % 7;
        weekDate.setDate(weekDate.getDate() - dayOffset);
        return toDateKey(weekDate);
      }

      function getMonthExpenses(date) {
        var monthKey = toMonthKey(date);
        return state.expenses.filter(function (item) {
          return isCountableExpense(item) && item.date.slice(0, 7) === monthKey;
        });
      }

      function sumExpenses(items) {
        return roundMoney(items.reduce(function (total, item) {
          var amount = Number(item && item.amount);
          return Number.isFinite(amount) && amount > 0 ? total + amount : total;
        }, 0));
      }

      function getStatisticsCategory(item) {
        return getExpenseGroup(item);
      }

      function buildCategoryData(monthExpenses) {
        var total = sumExpenses(monthExpenses);
        var categoryTotals = {};
        var categoryCounts = {};
        var subcategoryTotals = {};

        STATS_CATEGORY_NAMES.forEach(function (category) {
          categoryTotals[category] = 0;
          categoryCounts[category] = 0;
          subcategoryTotals[category] = {};
        });

        monthExpenses.forEach(function (item) {
          if (!isCountableExpense(item)) {
            return;
          }
          var category = getStatisticsCategory(item);
          var subcategory = item.subcategory || item.category;
          if (!Object.prototype.hasOwnProperty.call(categoryTotals, category)) {
            categoryTotals[category] = 0;
            categoryCounts[category] = 0;
            subcategoryTotals[category] = {};
          }
          categoryTotals[category] += Number(item.amount);
          categoryCounts[category] += 1;
          if (!subcategoryTotals[category][subcategory]) {
            subcategoryTotals[category][subcategory] = { amount: 0, count: 0 };
          }
          subcategoryTotals[category][subcategory].amount += Number(item.amount);
          subcategoryTotals[category][subcategory].count += 1;
        });

        return Object.keys(categoryTotals)
          .map(function (category) {
            var amount = roundMoney(categoryTotals[category]);
            return {
              category: category,
              amount: amount,
              count: categoryCounts[category],
              percent: total > 0 ? (amount / total) * 100 : 0,
              subcategories: Object.keys(subcategoryTotals[category])
                .map(function (subcategory) {
                  var detail = subcategoryTotals[category][subcategory];
                  var subAmount = roundMoney(detail.amount);
                  return {
                    name: subcategory,
                    amount: subAmount,
                    count: detail.count,
                    percent: total > 0 ? (subAmount / total) * 100 : 0
                  };
                })
                .sort(function (first, second) { return second.amount - first.amount; })
            };
          })
          .filter(function (item) {
            return item.amount > 0;
          })
          .sort(function (first, second) {
            return second.amount - first.amount;
          });
      }

      function formatPercent(value) {
        var rounded = Math.round(Number(value || 0) * 10) / 10;
        return rounded.toFixed(rounded % 1 === 0 ? 0 : 1) + "%";
      }

      function getBudgetWarning(data) {
        var base = state.settings.living;
        var used = data.ordinarySpent || 0;
        var usageRate = base > 0
          ? (used / base) * 100
          : (used > 0 ? 100 : 0);

        if (usageRate >= 100) {
          return { className: "red", text: "⚠ 已超出本月预算" };
        }
        if (usageRate >= 85) {
          return { className: "orange", text: "⚠ 预算紧张，请控制消费" };
        }
        if (usageRate >= 70) {
          return { className: "yellow", text: "⚠ 请注意，本月预算已使用70%" };
        }
        return null;
      }

      function getTodayWarning(amount) {
        if (amount < 20) {
          return { className: "warning-red", text: "🚨 资金告急模式" };
        }
        if (amount < 30) {
          return { className: "warning-orange", text: "🔴 非常紧张，请减少非必要消费" };
        }
        if (amount < 50) {
          return { className: "warning-yellow", text: "🔴 预算紧张" };
        }
        return null;
      }

      /* 统计缓存：同宏任务内多次调用复用结果，任务结束自动失效，保证数据变更后准确。 */
      var statsCache = null;
      var statsCacheActive = false;
      var statsCacheTimer = null;

      function clearStatsCache() {
        statsCache = null;
        statsCacheActive = false;
        if (statsCacheTimer) {
          window.clearTimeout(statsCacheTimer);
          statsCacheTimer = null;
        }
      }

      function calculateStatistics() {
        if (statsCacheActive && statsCache) {
          return statsCache;
        }
        statsCacheActive = true;
        var now = new Date();
        var todayKey = toDateKey(now);
        var weekStartKey = getWeekStartKey(now);
        var monthExpenses = getMonthExpenses(now);
        var monthSpent = sumExpenses(monthExpenses);
        var todayExpenses = monthExpenses.filter(function (item) {
          return item.date === todayKey;
        });
        var weekExpenses = state.expenses.filter(function (item) {
          return isCountableExpense(item) && item.date >= weekStartKey && item.date <= todayKey;
        });
        var weekSpent = sumExpenses(weekExpenses);
        var books = settleFunds(now);
        var remaining = books.ordinaryAvailable;
        var usageRate = state.settings.living > 0
          ? (books.ordinarySpent / state.settings.living) * 100
          : null;
        var categoryData = buildCategoryData(monthExpenses);
        var highestCategory = categoryData.length > 0 ? categoryData[0] : null;
        var dayTotals = {};
        var dayCounts = {};

        monthExpenses.forEach(function (item) {
          dayTotals[item.date] = roundMoney((dayTotals[item.date] || 0) + Number(item.amount));
          dayCounts[item.date] = (dayCounts[item.date] || 0) + 1;
        });

        var highestSpendDay = null;
        var recordedDayData = Object.keys(dayTotals).sort().map(function (date) {
          return { date: date, amount: dayTotals[date], count: dayCounts[date] };
        });
        recordedDayData.forEach(function (day) {
          if (!highestSpendDay || day.amount > highestSpendDay.amount) {
            highestSpendDay = day;
          }
        });
        var recordedDayCount = recordedDayData.length;
        var averageDailySpent = recordedDayCount > 0 ? roundMoney(monthSpent / recordedDayCount) : 0;
        var todaySpent = sumExpenses(todayExpenses);
        var weekDays = {};
        weekExpenses.forEach(function (item) { weekDays[item.date] = true; });

        statsCache = {
          date: now,
          todaySpent: todaySpent,
          todayHasRecords: todayExpenses.length > 0,
          weekSpent: weekSpent,
          weekHasRecords: weekExpenses.length > 0,
          weekRecordedDayCount: Object.keys(weekDays).length,
          monthSpent: monthSpent,
          monthExpenseCount: monthExpenses.length,
          recordedDayCount: recordedDayCount,
          recordedDayData: recordedDayData,
          averageDailySpent: averageDailySpent,
          remaining: remaining,
          ordinaryAvailable: books.ordinaryAvailable,
          ordinarySpent: books.ordinarySpent,
          usageRate: usageRate,
          categoryData: categoryData,
          highestCategory: highestCategory,
          highestSpendDay: highestSpendDay
        };
        if (!statsCacheTimer) {
          statsCacheTimer = window.setTimeout(function () {
            statsCache = null;
            statsCacheActive = false;
            statsCacheTimer = null;
          }, 0);
        }
        return statsCache;
      }

      function renderCategoryRanking(categoryData) {
        elements.categoryRanking.textContent = "";
        var rankingSummary = document.getElementById("categoryRankingSummary");
        if (rankingSummary) {
          rankingSummary.textContent = categoryData.length === 0
            ? "本月暂无消费记录"
            : "共 " + categoryData.length + " 个分类 · 最高 " + categoryData[0].category + " ¥" + formatMoney(categoryData[0].amount) + " · 按金额排列";
        }

        if (categoryData.length === 0) {
          var empty = document.createElement("p");
          empty.className = "empty-records";
          empty.textContent = "本月暂无消费记录";
          elements.categoryRanking.appendChild(empty);
          return;
        }

        var fragment = document.createDocumentFragment();
        categoryData.forEach(function (item) {
          var group = document.createElement("section");
          group.className = "stats-category";
          group.setAttribute("data-stats-category", item.category);

          var summary = document.createElement("div");
          summary.className = "stats-category-summary";
          var head = document.createElement("span");
          head.className = "ranking-head";
          var name = document.createElement("span");
          name.className = "ranking-name";
          name.textContent = item.category;
          var value = document.createElement("span");
          value.className = "ranking-value";
          value.textContent = "¥" + formatMoney(item.amount);
          head.appendChild(name);
          head.appendChild(value);

          var meta = document.createElement("span");
          meta.className = "stats-category-meta";
          meta.textContent = item.count + " 笔 · 占本月 " + formatPercent(item.percent);
          summary.appendChild(head);
          summary.appendChild(meta);

          var children = document.createElement("div");
          children.className = "stats-subcategory-list";
          item.subcategories.forEach(function (subcategory) {
            var row = document.createElement("div");
            row.className = "stats-subcategory-row";
            var label = document.createElement("span");
            label.textContent = subcategory.name;
            var detail = document.createElement("span");
            detail.textContent = "¥" + formatMoney(subcategory.amount) + " · " + subcategory.count + " 笔 · " + formatPercent(subcategory.percent);
            row.appendChild(label);
            row.appendChild(detail);
            children.appendChild(row);
          });
          group.appendChild(summary);
          group.appendChild(children);
          fragment.appendChild(group);
        });
        elements.categoryRanking.appendChild(fragment);
      }

      function renderRecordedDayTrend() {
        var list = document.getElementById("recordedDayTrend");
        if (!list) return;
        list.textContent = "";
        var today = new Date();
        var windowStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 9);
        var dayTotals = {};
        var dayCounts = {};
        state.expenses.forEach(function (item) {
          if (!isCountableExpense(item)) return;
          var parts = String(item.date || "").split("-");
          if (parts.length !== 3) return;
          var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
          if (Number.isNaN(date.getTime()) || date < windowStart || date > today) return;
          dayTotals[item.date] = roundMoney((dayTotals[item.date] || 0) + Number(item.amount));
          dayCounts[item.date] = (dayCounts[item.date] || 0) + 1;
        });
        var recentDays = Object.keys(dayTotals).sort().map(function (date) {
          return { date: date, amount: dayTotals[date], count: dayCounts[date] };
        });
        if (!recentDays.length) {
          var empty = document.createElement("p");
          empty.className = "empty-records";
          empty.textContent = "近 10 天暂无记账日期";
          list.appendChild(empty);
          return;
        }
        recentDays.slice().reverse().forEach(function (day) {
          var row = document.createElement("div");
          row.className = "recorded-day-row";
          row.setAttribute("data-date", day.date);
          row.setAttribute("data-recorded-day", day.date);
          row.tabIndex = 0;
          row.setAttribute("role", "button");
          row.title = day.date + " 已记录 ¥" + formatMoney(day.amount) + "，点击查看分类";
          var date = document.createElement("span");
          date.className = "recorded-day-date";
          date.textContent = day.date;
          var count = document.createElement("span");
          count.className = "recorded-day-count";
          count.textContent = day.count + " 笔已记录";
          var amount = document.createElement("strong");
          amount.className = "recorded-day-amount";
          amount.textContent = "¥" + formatMoney(day.amount);
          row.appendChild(date);
          row.appendChild(count);
          row.appendChild(amount);
          var panel = document.createElement("div");
          panel.className = "day-detail-panel";
          panel.hidden = true;
          appendDayBreakdown(panel, state.expenses.filter(function (item) {
            return isCountableExpense(item) && item.date === day.date;
          }));
          row.addEventListener("click", function () {
            panel.hidden = !panel.hidden;
          });
          list.appendChild(row);
          list.appendChild(panel);
        });
      }

      function setupRecordedDaySection() {
        var toggle = document.getElementById("recordedDaySectionToggle");
        var list = document.getElementById("recordedDayTrend");
        if (!toggle || !list || toggle.dataset.bound === "true") return;
        toggle.dataset.bound = "true";
        toggle.addEventListener("click", function () {
          var open = toggle.getAttribute("aria-expanded") !== "true";
          toggle.setAttribute("aria-expanded", open ? "true" : "false");
          list.hidden = !open;
        });
      }

      function setupRecentRecordsSection() {
        var toggle = document.getElementById("recentRecordsSectionToggle");
        var body = document.getElementById("recentRecordsSectionBody");
        if (!toggle || !body || toggle.dataset.bound === "true") return;
        toggle.dataset.bound = "true";
        toggle.addEventListener("click", function () {
          var open = toggle.getAttribute("aria-expanded") !== "true";
          toggle.setAttribute("aria-expanded", open ? "true" : "false");
          body.hidden = !open;
        });
      }

      function setupCollapsibleSection(toggleId, bodyId) {
        var toggle = document.getElementById(toggleId);
        var body = document.getElementById(bodyId);
        if (!toggle || !body || toggle.dataset.bound === "true") return;
        toggle.dataset.bound = "true";
        toggle.addEventListener("click", function () {
          var open = toggle.getAttribute("aria-expanded") !== "true";
          toggle.setAttribute("aria-expanded", open ? "true" : "false");
          body.hidden = !open;
        });
      }

      function setupNewCollapsibleSections() {
        setupCollapsibleSection("budgetHistoryToggle", "budgetHistorySectionBody");
        setupCollapsibleSection("forecastSectionToggle", "forecastSectionBody");
        setupCollapsibleSection("budgetSuggestionsToggle", "budgetSuggestions");
        setupCollapsibleSection("categoryRankingToggle", "categoryRankingBody");
      }

      function renderStatisticsAnalysis(statistics) {
        elements.highestCategory.textContent = statistics.highestCategory
          ? statistics.highestCategory.category + " · ¥" + formatMoney(statistics.highestCategory.amount) + " · " + statistics.highestCategory.count + " 笔"
          : "暂无";
        elements.highestSpendDay.textContent = statistics.highestSpendDay
          ? statistics.highestSpendDay.date + " · ¥" + formatMoney(statistics.highestSpendDay.amount) + " · " + statistics.highestSpendDay.count + " 笔"
          : "暂无";

        var maxExpense = null;
        getMonthExpenses(new Date()).forEach(function (item) {
          if (!maxExpense || item.amount > maxExpense.amount) {
            maxExpense = item;
          }
        });
        var maxExpenseNoteElement = document.getElementById("maxExpenseNote");
        if (maxExpenseNoteElement) {
          maxExpenseNoteElement.textContent = maxExpense
            ? getExpenseGroup(maxExpense) + " · ¥" + formatMoney(maxExpense.amount) + (maxExpense.subcategory ? " · " + maxExpense.subcategory : "") + (maxExpense.note ? " · " + maxExpense.note : "")
            : "暂无";
        }
      }

      function shiftLocalDate(date, days) {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
      }

      function inclusiveDayCount(startKey, endKey) {
        var start = dateFromKey(startKey);
        var end = dateFromKey(endKey);
        return Math.round((end - start) / 86400000) + 1;
      }

      function expensesBetween(startKey, endKey) {
        return state.expenses.filter(function (item) {
          return isCountableExpense(item) && item.date >= startKey && item.date <= endKey;
        });
      }

      function summarizeExpenses(items) {
        var spent = sumExpenses(items);
        var days = {};
        var dayTotals = {};
        var maxExpense = null;
        items.forEach(function (item) {
          days[item.date] = true;
          if (!dayTotals[item.date]) dayTotals[item.date] = { amount: 0, count: 0 };
          dayTotals[item.date].amount = roundMoney(dayTotals[item.date].amount + Number(item.amount));
          dayTotals[item.date].count += 1;
          if (!maxExpense || Number(item.amount) > Number(maxExpense.amount)) maxExpense = item;
        });
        var highestDay = null;
        Object.keys(dayTotals).forEach(function (date) {
          var day = dayTotals[date];
          if (!highestDay || day.amount > highestDay.amount) {
            highestDay = { date: date, amount: day.amount, count: day.count };
          }
        });
        return {
          spent: spent,
          count: items.length,
          dayCount: Object.keys(days).length,
          average: Object.keys(days).length > 0 ? roundMoney(spent / Object.keys(days).length) : null,
          categories: buildCategoryData(items),
          highestDay: highestDay,
          maxExpense: maxExpense,
          items: items
        };
      }

      function medianAmount(items) {
        var values = items.map(function (item) { return Number(item.amount); }).sort(function (a, b) { return a - b; });
        if (values.length === 0) return 0;
        var middle = Math.floor(values.length / 2);
        return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
      }

      function resolveStatsPeriod(now) {
        var select = document.getElementById("statsPeriodSelect");
        var preset = select ? select.value : "month";
        var today = toDateKey(now);
        if (preset === "today") {
          var yesterday = toDateKey(shiftLocalDate(now, -1));
          return { preset: preset, label: "今天", start: today, end: today, compareLabel: "昨天", compareStart: yesterday, compareEnd: yesterday };
        }
        if (preset === "last7") {
          return { preset: preset, label: "最近7天", start: toDateKey(shiftLocalDate(now, -6)), end: today, compareLabel: "再往前7天", compareStart: toDateKey(shiftLocalDate(now, -13)), compareEnd: toDateKey(shiftLocalDate(now, -7)) };
        }
        if (preset === "last30") {
          return { preset: preset, label: "最近30天", start: toDateKey(shiftLocalDate(now, -29)), end: today, compareLabel: "再往前30天", compareStart: toDateKey(shiftLocalDate(now, -59)), compareEnd: toDateKey(shiftLocalDate(now, -30)) };
        }
        if (preset === "week" || preset === "lastWeek") {
          var monday = dateFromKey(getWeekStartKey(now));
          var start = preset === "week" ? monday : shiftLocalDate(monday, -7);
          var end = preset === "week" ? now : shiftLocalDate(monday, -1);
          var span = inclusiveDayCount(toDateKey(start), toDateKey(end));
          var previousStart = shiftLocalDate(start, -7);
          return {
            preset: preset,
            label: preset === "week" ? "本周" : "上周",
            start: toDateKey(start),
            end: toDateKey(end),
            compareLabel: "上一周同期",
            compareStart: toDateKey(previousStart),
            compareEnd: toDateKey(shiftLocalDate(previousStart, span - 1))
          };
        }
        if (preset === "lastMonth") {
          var lastStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          var lastEnd = new Date(now.getFullYear(), now.getMonth(), 0);
          var beforeStart = new Date(now.getFullYear(), now.getMonth() - 2, 1);
          var beforeEnd = new Date(now.getFullYear(), now.getMonth() - 1, 0);
          return { preset: preset, label: "上月", start: toDateKey(lastStart), end: toDateKey(lastEnd), compareLabel: "再上一月", compareStart: toDateKey(beforeStart), compareEnd: toDateKey(beforeEnd) };
        }
        if (preset === "custom") {
          var customStart = document.getElementById("statsRangeStart").value;
          var customEnd = document.getElementById("statsRangeEnd").value;
          return { preset: preset, label: "自定义", start: customStart, end: customEnd, compareLabel: "", compareStart: "", compareEnd: "" };
        }
        var monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        var previousStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        var previousLast = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
        var previousEnd = new Date(previousStart.getFullYear(), previousStart.getMonth(), Math.min(now.getDate(), previousLast));
        return { preset: "month", label: "本月至今", start: toDateKey(monthStart), end: today, compareLabel: "上月同期", compareStart: toDateKey(previousStart), compareEnd: toDateKey(previousEnd) };
      }

      function setAnalysisText(id, text) {
        var element = document.getElementById(id);
        if (element) element.textContent = text;
      }

      var monthCompareSpan = 2;

      function renderAmountRows(container, rows, maxAmount) {
        if (!container) return;
        container.textContent = "";
        rows.forEach(function (row) {
          var line = document.createElement("div");
          line.className = "period-row";
          if (row.category) line.setAttribute("data-period-category", row.category);
          var amountText = row.amount > 0 ? "¥" + formatMoney(row.amount) + (row.extra ? " · " + row.extra : "") : row.emptyText || "暂无记录";
          var name = document.createElement("span");
          name.textContent = row.name;
          var track = document.createElement("span");
          track.className = "period-track";
          var fill = document.createElement("span");
          fill.className = "period-fill";
          fill.style.width = maxAmount > 0 && row.amount > 0 ? Math.max(4, Math.round(row.amount / maxAmount * 100)) + "%" : "0%";
          track.appendChild(fill);
          var value = document.createElement("strong");
          value.textContent = amountText;
          var tip = document.createElement("span");
          tip.className = "period-tip";
          tip.textContent = row.tip || (row.name + " " + amountText);
          line.appendChild(name);
          line.appendChild(track);
          line.appendChild(value);
          line.appendChild(tip);
          container.appendChild(line);
        });
      }

      function appendDayBreakdown(panel, items) {
        var categories = buildCategoryData(items);
        if (categories.length === 0) {
          var empty = document.createElement("p");
          empty.textContent = "这一天尚未记录";
          panel.appendChild(empty);
          return;
        }
        categories.forEach(function (category) {
          var line = document.createElement("p");
          line.textContent = category.category + " ¥" + formatMoney(category.amount) + " · " + category.count + " 笔";
          panel.appendChild(line);
          category.subcategories.forEach(function (subcategory) {
            var child = document.createElement("p");
            child.textContent = subcategory.name + " ¥" + formatMoney(subcategory.amount) + " · " + subcategory.count + " 笔";
            panel.appendChild(child);
          });
        });
      }

      function renderRecordedDates(container, items) {
        if (!container) return;
        container.textContent = "";
        var grouped = {};
        items.forEach(function (item) {
          if (!grouped[item.date]) grouped[item.date] = [];
          grouped[item.date].push(item);
        });
        var dates = Object.keys(grouped).sort();
        if (dates.length === 0) {
          var empty = document.createElement("p");
          empty.className = "empty-records";
          empty.textContent = "这个范围尚未记录";
          container.appendChild(empty);
          return;
        }
        dates.forEach(function (date) {
          var dayItems = grouped[date];
          var spent = sumExpenses(dayItems);
          var button = document.createElement("button");
          button.type = "button";
          button.className = "day-detail-button";
          button.setAttribute("data-day-detail", date);
          button.textContent = date + " · ¥" + formatMoney(spent) + " · " + dayItems.length + " 笔";
          var tip = document.createElement("span");
          tip.className = "period-tip";
          tip.textContent = date + " 已记录 ¥" + formatMoney(spent) + "，" + dayItems.length + " 笔。点击查看分类。";
          button.appendChild(tip);
          var panel = document.createElement("div");
          panel.className = "day-detail-panel";
          panel.hidden = true;
          appendDayBreakdown(panel, dayItems);
          button.addEventListener("click", function () {
            panel.hidden = !panel.hidden;
            button.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
          });
          container.appendChild(button);
          container.appendChild(panel);
        });
      }

      function categorySpend(summary, category) {
        if (!summary) return 0;
        var found = summary.categories.filter(function (item) { return item.category === category; })[0];
        return found ? found.amount : 0;
      }

      function subcategoryTotals(items) {
        var map = {};
        items.forEach(function (item) {
          var parent = getExpenseGroup(item);
          var name = item.subcategory || parent;
          var key = parent + "/" + name;
          if (!map[key]) map[key] = { parent: parent, name: name, amount: 0, count: 0 };
          map[key].amount = roundMoney(map[key].amount + Number(item.amount));
          map[key].count += 1;
        });
        return map;
      }

      function subcategoryDeltaText(current, previous) {
        var currentAmount = current ? current.amount : 0;
        var previousAmount = previous ? previous.amount : 0;
        if (!(previousAmount > 0)) return "上期没有该子分类记录，不计算变化比例。";
        var delta = roundMoney(currentAmount - previousAmount);
        return "较上期 " + (delta > 0 ? "+" : "") + "¥" + formatMoney(delta) + "，变化 " + formatPercent(delta / previousAmount * 100) + "。";
      }

      function renderSubcategoryChanges(container, currentSubs, previousSubs, hasCompare) {
        if (!container) return;
        container.textContent = "";
        if (!hasCompare) {
          var note = document.createElement("p");
          note.className = "section-caption";
          note.textContent = "自定义范围不逐项比较子分类。";
          container.appendChild(note);
          return;
        }
        Object.keys(currentSubs).sort().forEach(function (key) {
          var row = document.createElement("p");
          row.className = "section-caption";
          row.textContent = currentSubs[key].parent + " / " + currentSubs[key].name + "：" + subcategoryDeltaText(currentSubs[key], previousSubs[key]);
          container.appendChild(row);
        });
      }

      function renderCompleteMonthCompare(now) {
        var container = document.getElementById("statsMonthCompare");
        if (!container) return;
        container.textContent = "";
        var index = monthCompareSpan;
        for (; index >= 1; index -= 1) {
          var monthDate = new Date(now.getFullYear(), now.getMonth() - index, 1);
          var items = getMonthExpenses(monthDate);
          var summary = summarizeExpenses(items);
          var card = document.createElement("article");
          card.className = "month-compare-card";
          card.setAttribute("data-complete-month", toMonthKey(monthDate));
          var title = document.createElement("strong");
          title.textContent = toMonthKey(monthDate);
          var grid = document.createElement("div");
          grid.className = "month-compare-grid";
          var cells = summary.count === 0
            ? [["已记录", "暂无记录"], ["笔数", "暂无记录"], ["记账日", "暂无记录"], ["日均", "暂无记录"]]
            : [["已记录", "¥" + formatMoney(summary.spent)], ["笔数", summary.count + " 笔"], ["记账日", summary.dayCount + " 天"], ["日均", "¥" + formatMoney(summary.spent / new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate())]];
          STATS_CATEGORY_NAMES.forEach(function (category) {
            var matched = items.filter(function (item) { return getExpenseGroup(item) === category; });
            cells.push([category, matched.length ? "¥" + formatMoney(sumExpenses(matched)) : "暂无记录"]);
          });
          cells.forEach(function (pair) {
            var cell = document.createElement("span");
            cell.textContent = pair[0] + " " + pair[1];
            grid.appendChild(cell);
          });
          card.appendChild(title);
          card.appendChild(grid);
          container.appendChild(card);
        }
      }

      function appendDistributionNotes(container, current, previous) {
        var median = medianAmount(current.items);
        var outlier = null;
        current.items.forEach(function (item) {
          var amount = Number(item.amount);
          if (current.count >= 5 && median > 0 && amount >= median * 2 && amount - median >= 30) {
            if (!outlier || amount > Number(outlier.amount)) outlier = item;
          }
        });
        if (outlier) {
          var outlierLine = document.createElement("p");
          outlierLine.className = "section-caption";
          outlierLine.textContent = "单笔偏离中位数：" + outlier.date + " " + getExpenseGroup(outlier) + " ¥" + formatMoney(outlier.amount) + "，本周期中位数 ¥" + formatMoney(median) + "。这只说明它高于多数已记录金额。";
          container.appendChild(outlierLine);
        }
        var fixedNow = categorySpend(current, "固定支出");
        var fixedThen = categorySpend(previous, "固定支出");
        if (fixedThen > 0) {
          var fixedDelta = roundMoney(fixedNow - fixedThen);
          if (Math.abs(fixedDelta) >= 30 && Math.abs(fixedDelta) / fixedThen >= 0.5) {
            var fixedLine = document.createElement("p");
            fixedLine.className = "section-caption";
            fixedLine.textContent = "固定支出变动：当前 ¥" + formatMoney(fixedNow) + "，对照 ¥" + formatMoney(fixedThen) + "，差额 " + (fixedDelta > 0 ? "+" : "") + "¥" + formatMoney(fixedDelta) + "。";
            container.appendChild(fixedLine);
          }
        }
        var emergencyItems = current.items.filter(isEmergencyExpense);
        var emergencySpent = sumExpenses(emergencyItems);
        if (emergencyItems.length >= 3 && current.spent > 0 && emergencySpent / current.spent >= 0.4) {
          var emergencyLine = document.createElement("p");
          emergencyLine.className = "section-caption";
          emergencyLine.textContent = "应急支出集中：已记录 " + emergencyItems.length + " 笔，共 ¥" + formatMoney(emergencySpent) + "，占本周期 " + formatPercent(emergencySpent / current.spent * 100) + "。建议核对是否集中在少数日期。";
          container.appendChild(emergencyLine);
        }
      }

      function buildPeriodStats(startKey, endKey, compareStartKey, compareEndKey, now) {
        var todayKey = toDateKey(now);
        var actualEndKey = endKey > todayKey ? todayKey : endKey;
        var start = dateFromKey(startKey);
        var end = dateFromKey(actualEndKey);
        var calendarDays = 0;
        if (start && end && start <= end) {
          calendarDays = Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;
        }
        calendarDays = Math.max(0, calendarDays);

        var currentItems = expensesBetween(startKey, actualEndKey);
        var total = sumExpenses(currentItems);
        var dailyAvg = calendarDays > 0 ? roundMoney(total / calendarDays) : 0;
        var count = currentItems.length;

        var recordedDaysSet = {};
        var maxExpense = null;
        var dayTotals = {};

        currentItems.forEach(function (item) {
          recordedDaysSet[item.date] = true;
          if (!dayTotals[item.date]) {
            dayTotals[item.date] = { amount: 0, count: 0, topCategoryMap: {} };
          }
          var amt = Number(item.amount) || 0;
          dayTotals[item.date].amount = roundMoney(dayTotals[item.date].amount + amt);
          dayTotals[item.date].count += 1;
          var cat = getExpenseGroup(item);
          dayTotals[item.date].topCategoryMap[cat] = (dayTotals[item.date].topCategoryMap[cat] || 0) + amt;

          if (!maxExpense || Number(item.amount) > Number(maxExpense.amount)) {
            maxExpense = item;
          }
        });

        var recordedDays = Object.keys(recordedDaysSet).length;

        var dailySeries = [];
        var curr = new Date(start.getTime());
        var endLoop = new Date(end.getTime());
        while (curr <= endLoop) {
          var dk = toDateKey(curr);
          var dayInfo = dayTotals[dk];
          var amt = dayInfo ? dayInfo.amount : 0;
          var cnt = dayInfo ? dayInfo.count : 0;
          var topCat = "无";
          if (dayInfo) {
            var bestCat = "无";
            var bestAmt = -1;
            Object.keys(dayInfo.topCategoryMap).forEach(function (c) {
              if (dayInfo.topCategoryMap[c] > bestAmt) {
                bestAmt = dayInfo.topCategoryMap[c];
                bestCat = c;
              }
            });
            topCat = bestCat;
          }
          dailySeries.push({ date: dk, amount: amt, count: cnt, topCategory: topCat });
          curr.setDate(curr.getDate() + 1);
        }

        var highestDay = null;
        dailySeries.forEach(function (d) {
          if (!highestDay || d.amount > highestDay.amount) {
            highestDay = { date: d.date, amount: d.amount, count: d.count };
          }
        });
        if (total === 0) {
          highestDay = null;
        }

        var catSums = {};
        STATS_CATEGORY_NAMES.forEach(function (c) {
          catSums[c] = { amount: 0, count: 0 };
        });
        currentItems.forEach(function (item) {
          var c = getExpenseGroup(item);
          if (!catSums[c]) catSums[c] = { amount: 0, count: 0 };
          catSums[c].amount = roundMoney(catSums[c].amount + Number(item.amount));
          catSums[c].count += 1;
        });

        var perCategory = STATS_CATEGORY_NAMES.map(function (c) {
          var amt = catSums[c].amount;
          var cnt = catSums[c].count;
          var pct = total > 0 ? (amt / total) * 100 : 0;
          return { category: c, amount: amt, count: cnt, percent: pct };
        }).sort(function (a, b) { return b.amount - a.amount; });

        var topCategory = "无";
        if (total > 0 && perCategory.length > 0 && perCategory[0].amount > 0) {
          topCategory = perCategory[0].category;
        }

        var compare = null;
        if (compareStartKey && compareEndKey) {
          var prevItems = expensesBetween(compareStartKey, compareEndKey);
          var prevTotal = sumExpenses(prevItems);
          var pStart = dateFromKey(compareStartKey);
          var pEnd = dateFromKey(compareEndKey);
          var pCalendarDays = 0;
          if (pStart && pEnd && pStart <= pEnd) {
            pCalendarDays = Math.round((pEnd - pStart) / (1000 * 60 * 60 * 24)) + 1;
          }
          var prevDailyAvg = pCalendarDays > 0 ? roundMoney(prevTotal / pCalendarDays) : 0;
          var prevCatSums = {};
          STATS_CATEGORY_NAMES.forEach(function (c) { prevCatSums[c] = { amount: 0, count: 0 }; });
          prevItems.forEach(function (item) {
            var c = getExpenseGroup(item);
            if (!prevCatSums[c]) prevCatSums[c] = { amount: 0, count: 0 };
            prevCatSums[c].amount = roundMoney(prevCatSums[c].amount + Number(item.amount));
            prevCatSums[c].count += 1;
          });
          var prevPerCategory = STATS_CATEGORY_NAMES.map(function (c) {
            return { category: c, amount: prevCatSums[c].amount, count: prevCatSums[c].count, percent: prevTotal > 0 ? (prevCatSums[c].amount / prevTotal) * 100 : 0 };
          });
          var delta = roundMoney(total - prevTotal);
          var pct = prevTotal > 0 ? roundMoney((delta / prevTotal) * 100) : null;
          compare = {
            delta: delta,
            pct: pct,
            prevTotal: prevTotal,
            prevDailyAvg: prevDailyAvg,
            prevCount: prevItems.length,
            prevPerCategory: prevPerCategory
          };
        }

        return {
          total: total,
          calendarDays: calendarDays,
          dailyAvg: dailyAvg,
          count: count,
          recordedDays: recordedDays,
          highestDay: highestDay,
          maxExpense: maxExpense,
          perCategory: perCategory,
          topCategory: topCategory,
          dailySeries: dailySeries,
          compare: compare
        };
      }

      function buildDailyLineChartSVG(series, opts) {
        if (!series || series.length === 0) {
          return '<p class="empty-records">暂无数据可显示折线图</p>';
        }
        var isDark = document.documentElement.getAttribute("data-theme") === "dark";
        var strokeColor = isDark ? "#42d6e8" : "#2563eb";
        var gridColor = isDark ? "rgba(167,182,192,0.32)" : "rgba(127,140,160,0.25)";
        var textColor = isDark ? "#a7b6c0" : "#64748b";

        var w = 360;
        var h = 180;
        var padLeft = 40;
        var padRight = 15;
        var padTop = 15;
        var padBottom = 25;
        var plotW = w - padLeft - padRight;
        var plotH = h - padTop - padBottom;

        var maxVal = 0;
        series.forEach(function (s) {
          if (s.amount > maxVal) maxVal = s.amount;
        });
        if (maxVal <= 0) maxVal = 10;

        var niceMax = Math.ceil(maxVal / 4) * 4;
        if (niceMax < 4) niceMax = 4;

        var ticks = [0, niceMax * 0.25, niceMax * 0.5, niceMax * 0.75, niceMax];

        var points = [];
        var n = series.length;
        series.forEach(function (s, i) {
          var cx = padLeft + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
          var cy = padTop + plotH - (s.amount / niceMax) * plotH;
          points.push({ x: cx, y: cy, data: s });
        });

        var polylinePoints = points.map(function (p) { return p.x + "," + p.y; }).join(" ");

        var svg = '<div class="chart-box"><svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="auto">';
        
        ticks.forEach(function (t) {
          var ty = padTop + plotH - (t / niceMax) * plotH;
          svg += '<line x1="' + padLeft + '" y1="' + ty + '" x2="' + (w - padRight) + '" y2="' + ty + '" stroke="' + gridColor + '" stroke-width="1" stroke-dasharray="3,3"/>';
          svg += '<text x="' + (padLeft - 5) + '" y="' + (ty + 3) + '" font-size="9" fill="' + textColor + '" text-anchor="end">¥' + Math.round(t) + '</text>';
        });

        svg += '<polyline fill="none" stroke="' + strokeColor + '" stroke-width="2" points="' + polylinePoints + '"/>';

        points.forEach(function (p) {
          svg += '<circle class="chart-point" cx="' + p.x + '" cy="' + p.y + '" r="3.5" fill="' + strokeColor + '" stroke="transparent" stroke-width="14" tabindex="0" role="button" aria-label="' + escapeHtml(p.data.date) + ' ¥' + formatMoney(p.data.amount) + ' · ' + p.data.count + '笔，点击查看当天明细" data-date="' + escapeHtml(p.data.date) + '" data-amount="' + p.data.amount + '" data-count="' + p.data.count + '">';
          svg += '<title>' + escapeHtml(p.data.date) + ' ¥' + formatMoney(p.data.amount) + ' · ' + p.data.count + '笔</title>';
          svg += '</circle>';
        });

        var stepX = n > 6 ? Math.floor(n / 5) : 1;
        points.forEach(function (p, i) {
          if (i % stepX === 0 || i === n - 1) {
            var labelDate = p.data.date.slice(5);
            svg += '<text x="' + p.x + '" y="' + (h - 5) + '" font-size="9" fill="' + textColor + '" text-anchor="middle">' + escapeHtml(labelDate) + '</text>';
          }
        });

        svg += '</svg></div>';
        return svg;
      }

      function buildDonutSVG(perCategory) {
        var donutDark = document.documentElement.getAttribute("data-theme") === "dark";
        var donutLabelColor = donutDark ? "#b8c7d1" : "#64748b";
        var donutTotalColor = donutDark ? "#f1f5f9" : "#0f172a";
        var active = perCategory.filter(function (c) { return c.amount > 0; });
        if (active.length === 0) {
          return { svg: '<p class="empty-records">暂无分类消费数据</p>', legendHtml: '' };
        }
        var totalAmount = active.reduce(function (sum, c) { return sum + c.amount; }, 0);
        var catColors = {
          "正餐": "#8b7cf6",
          "非正餐": "#3db8b0",
          "娱乐消费": "#d4a054",
          "学习成长": "#6f93d8",
          "固定支出": "#8d97a6",
          "应急支出": "#c47d8a"
        };

        var size = 200;
        var cx = 100;
        var cy = 100;
        var r = 70;
        var strokeW = 30;
        var circumference = 2 * Math.PI * r;

        var svg = '<div class="chart-box"><svg viewBox="0 0 ' + size + ' ' + size + '" width="100%" height="auto">';
        svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="rgba(127,140,160,0.15)" stroke-width="' + strokeW + '"/>';

        var accum = 0;
        active.forEach(function (c) {
          var ratio = c.amount / totalAmount;
          var dashArray = (ratio * circumference) + " " + circumference;
          var dashOffset = -accum * circumference;
          var col = catColors[c.category] || "#8b7cf6";
          svg += '<circle class="donut-seg" cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="' + strokeW + '" stroke-dasharray="' + dashArray + '" stroke-dashoffset="' + dashOffset + '" transform="rotate(-90 ' + cx + ' ' + cy + ')" tabindex="0" role="button" aria-label="' + escapeHtml(c.category) + ' ¥' + formatMoney(c.amount) + '，点击查看子分类" data-category-name="' + escapeHtml(c.category) + '" data-category-amount="' + c.amount + '"/>';
          accum += ratio;
        });

        svg += '<text x="' + cx + '" y="' + (cy - 4) + '" font-size="12" fill="' + donutLabelColor + '" text-anchor="middle" pointer-events="none">合计</text>';
        svg += '<text x="' + cx + '" y="' + (cy + 14) + '" font-size="14" font-weight="bold" fill="' + donutTotalColor + '" text-anchor="middle" pointer-events="none">¥' + formatMoney(totalAmount) + '</text>';
        svg += '</svg></div>';

        var legendHtml = '<div class="period-metrics">';
        active.forEach(function (c) {
          var col = catColors[c.category] || "#8b7cf6";
          legendHtml += '<button type="button" class="donut-legend-item" style="border-left: 4px solid ' + col + ';" aria-expanded="false" aria-label="' + escapeHtml(c.category) + ' ¥' + formatMoney(c.amount) + '，点击查看子分类" data-category-name="' + escapeHtml(c.category) + '" data-category-amount="' + c.amount + '"><span>' + escapeHtml(c.category) + ' (' + formatPercent(c.percent) + ')</span><strong>¥' + formatMoney(c.amount) + ' (' + c.count + '笔)</strong></button>';
        });
        legendHtml += '</div>';

        return { svg: svg, legendHtml: legendHtml };
      }

      function renderPeriodTable(container, stats) {
        if (!container) return;
        var series = stats.dailySeries.slice().reverse();
        var html = '<div class="stat-table-wrap"><table class="stat-table"><thead><tr><th>日期</th><th>笔数</th><th>金额</th><th>主要分类</th></tr></thead><tbody>';
        series.forEach(function (row) {
          html += '<tr><td>' + escapeHtml(row.date) + '</td><td>' + row.count + '</td><td>¥' + formatMoney(row.amount) + '</td><td>' + escapeHtml(row.topCategory) + '</td></tr>';
        });
        html += '</tbody></table></div>';
        container.innerHTML = html;
      }

      function buildPeriodAutoSummary(stats, period) {
        var total = stats.total;
        var dailyAvg = stats.dailyAvg;
        var calendarDays = stats.calendarDays;
        var highestDay = stats.highestDay;
        var compare = stats.compare;
        var s1 = "在" + period.label + "（共 " + calendarDays + " 个完整自然日）内，累计消费 ¥" + formatMoney(total) + "，日均消费约 ¥" + formatMoney(dailyAvg) + "。";
        if (total === 0) {
          return s1 + " 这个周期还没有已记录消费，暂不生成更多结论。";
        }
        var top = stats.perCategory && stats.perCategory.length > 0 ? stats.perCategory[0] : null;
        var s2 = "消费占比最高的是" + stats.topCategory;
        if (top) s2 += "（占 " + formatPercent(top.percent) + "）";
        s2 += "。";
        if (highestDay) {
          s2 += "单日消费最高出现在 " + highestDay.date + "（¥" + formatMoney(highestDay.amount) + "，" + highestDay.count + " 笔）。";
        }
        var s3 = "";
        if (!compare || compare.prevTotal === 0) {
          s3 = "数据不足，暂不进行前后周期比较。";
        } else {
          var deltaText = compare.delta > 0 ? "增加 ¥" + formatMoney(compare.delta) : (compare.delta < 0 ? "减少 ¥" + formatMoney(Math.abs(compare.delta)) : "与上期持平");
          var pctText = compare.pct !== null ? "（变动 " + (compare.delta > 0 ? "+" : "") + compare.pct + "%）" : "";
          s3 = "相比" + period.compareLabel + "，总消费" + deltaText + pctText + "。";
        }
        var s4 = "";
        if (compare && compare.prevPerCategory) {
          var watchCat = null;
          var watchRise = 0;
          stats.perCategory.forEach(function (cat) {
            var prev = null;
            compare.prevPerCategory.forEach(function (p) { if (p.category === cat.category) prev = p; });
            if (!prev) return;
            var rise = roundMoney(cat.percent - prev.percent);
            if (rise > watchRise) { watchRise = rise; watchCat = cat; }
          });
          if (watchCat && watchRise >= 5) {
            var prevWatch = null;
            compare.prevPerCategory.forEach(function (p) { if (p.category === watchCat.category) prevWatch = p; });
            s4 = "其中" + watchCat.category + "占比上升最明显（" + formatPercent(prevWatch.percent) + " → " + formatPercent(watchCat.percent) + "），建议适当关注。";
          }
        }
        return s1 + " " + s2 + " " + s3 + (s4 ? " " + s4 : "");
      }

// LAST20 JS
function summarizeDayRange(startKey, endKey, dayCount) {
  var days = [];
  var recordedDays = 0;
  var categoryTotals = {};
  STATS_CATEGORY_NAMES.forEach(function (cat) {
    categoryTotals[cat] = 0;
  });

  var curr = dateFromKey(startKey);
  var end = dateFromKey(endKey);
  
  while (curr <= end) {
    var dateKey = toDateKey(curr);
    days.push({ date: dateKey, amount: 0, count: 0, topCategory: "无" });
    curr = shiftLocalDate(curr, 1);
  }

  days.sort(function (a, b) {
    return b.date.localeCompare(a.date);
  });

  var items = expensesBetween(startKey, endKey);
  var dayMap = {};
  
  days.forEach(function (d) {
    dayMap[d.date] = { amount: 0, count: 0, catMap: {}, items: [] };
  });

  items.forEach(function (item) {
    if (!dayMap[item.date]) {
      dayMap[item.date] = { amount: 0, count: 0, catMap: {}, items: [] };
    }
    var entry = dayMap[item.date];
    var amt = Number(item.amount) || 0;
    entry.amount = roundMoney(entry.amount + amt);
    entry.count += 1;
    entry.items.push(item);
    var cat = getStatisticsCategory(item);
    entry.catMap[cat] = (entry.catMap[cat] || 0) + amt;
  });

  var highestDay = null;
  var totalSpent = 0;

  days.forEach(function (d) {
    var data = dayMap[d.date];
    d.amount = roundMoney(data.amount);
    d.count = data.count;
    d.items = data.items;
    
    if (d.count > 0) {
      recordedDays += 1;
      totalSpent = roundMoney(totalSpent + d.amount);
      
      var bestCat = "无";
      var maxCatAmt = -1;
      Object.keys(data.catMap).forEach(function (c) {
        categoryTotals[c] = roundMoney((categoryTotals[c] || 0) + data.catMap[c]);
        if (data.catMap[c] > maxCatAmt) {
          maxCatAmt = data.catMap[c];
          bestCat = c;
        }
      });
      d.topCategory = bestCat;

      if (!highestDay || d.amount >= highestDay.amount) {
        highestDay = { date: d.date, amount: d.amount, count: d.count };
      }
    }
  });

  var dailyAvg = dayCount > 0 ? roundMoney(totalSpent / dayCount) : 0;
  
  var sortedDaysOldToNew = days.slice().sort(function (a, b) {
    return a.date.localeCompare(b.date);
  });
  
  var last7Spent = 0;
  var prev7Spent = 0;
  if (sortedDaysOldToNew.length >= 7) {
    var last7Slice = sortedDaysOldToNew.slice(sortedDaysOldToNew.length - 7);
    last7Spent = sumExpenses(last7Slice.reduce(function (acc, d) { return acc.concat(d.items || []); }, []));
  }
  if (sortedDaysOldToNew.length >= 14) {
    var prev7Slice = sortedDaysOldToNew.slice(sortedDaysOldToNew.length - 14, sortedDaysOldToNew.length - 7);
    prev7Spent = sumExpenses(prev7Slice.reduce(function (acc, d) { return acc.concat(d.items || []); }, []));
  }

  var anomaly = false;
  days.forEach(function (d) {
    if (dailyAvg > 0 && d.amount >= 2 * dailyAvg && d.amount >= 100) {
      anomaly = true;
    }
  });

  var topCategory = "无";
  var maxGlobalCatAmt = -1;
  Object.keys(categoryTotals).forEach(function (c) {
    if (categoryTotals[c] > maxGlobalCatAmt) {
      maxGlobalCatAmt = categoryTotals[c];
      topCategory = c;
    }
  });

  return {
    startKey: startKey,
    endKey: endKey,
    days: days,
    total: totalSpent,
    dailyAvg: dailyAvg,
    recordedDays: recordedDays,
    highestDay: highestDay,
    topCategory: topCategory,
    last7Spent: last7Spent,
    prev7Spent: prev7Spent,
    anomaly: anomaly,
    categoryTotals: categoryTotals
  };
}

function buildLast20Days(now) {
  var today = toDateKey(now);
  var startDate = shiftLocalDate(now, -19);
  var startKey = toDateKey(startDate);
  return summarizeDayRange(startKey, today, 20);
}

function buildLast20DaysDetail(now) {
  var currentSummary = buildLast20Days(now);
  var prevEnd = toDateKey(shiftLocalDate(dateFromKey(currentSummary.startKey), -1));
  var prevStart = toDateKey(shiftLocalDate(dateFromKey(currentSummary.startKey), -20));
  var previousSummary = summarizeDayRange(prevStart, prevEnd, 20);
  return {
    current: currentSummary,
    previous: previousSummary
  };
}

function getExpensesInLastDays(n) {
  var now = new Date();
  var startKey = toDateKey(shiftLocalDate(now, -(n - 1)));
  var endKey = toDateKey(now);
  return state.expenses.filter(function (item) {
    return isCountableExpense(item) && item.date >= startKey && item.date <= endKey;
  }).sort(function (first, second) {
    var cmp = second.date.localeCompare(first.date);
    if (cmp !== 0) return cmp;
    return String(second.createdAt || "").localeCompare(String(first.createdAt || ""));
  });
}

function renderLast20Days() {
  var now = new Date();
  var details = buildLast20DaysDetail(now);
  var curr = details.current;
  var prev = details.previous;

  var collapsedSummaryEl = document.getElementById("last20CollapsedSummary");
  if (collapsedSummaryEl) {
    var oneSentence = "合计 ¥" + formatMoney(curr.total) + "，日均 ¥" + formatMoney(curr.dailyAvg) + "，主要分类为 " + curr.topCategory + "。";
    collapsedSummaryEl.textContent = "最近20天（" + curr.startKey + " 至 " + curr.endKey + "）· 合计 ¥" + formatMoney(curr.total) + " · 日均 ¥" + formatMoney(curr.dailyAvg) + " · " + curr.recordedDays + " 天有记录 · " + oneSentence;
  }

  var tableContainer = document.getElementById("last20Table");
  if (tableContainer) {
    var tableHtml = '<div class="stat-table-wrap"><table class="stat-table"><thead><tr><th>日期</th><th>笔数</th><th>金额</th><th>主要分类</th></tr></thead><tbody>';
    curr.days.forEach(function (d) {
      tableHtml += '<tr><td>' + escapeHtml(d.date) + '</td><td>' + d.count + '</td><td>¥' + formatMoney(d.amount) + '</td><td>' + escapeHtml(d.topCategory) + '</td></tr>';
    });
    tableHtml += '</tbody></table></div>';
    tableContainer.innerHTML = tableHtml;
  }

  var lineChartContainer = document.getElementById("last20LineChart");
  if (lineChartContainer) {
    var oldToNewDays = curr.days.slice().reverse();
    var chartSeries = oldToNewDays.map(function (d) {
      return { date: d.date, amount: d.amount, count: d.count, topCategory: d.topCategory };
    });
    lineChartContainer.innerHTML = buildDailyLineChartSVG(chartSeries, {});
  }

  var detailsContainer = document.getElementById("last20Details");
  if (detailsContainer) {
    detailsContainer.textContent = "";
    var frag = document.createDocumentFragment();
    curr.days.forEach(function (d, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "day-detail-button";
      btn.setAttribute("aria-expanded", "false");
      btn.textContent = d.date + " · ¥" + formatMoney(d.amount) + " · " + d.count + " 笔";

      var panel = document.createElement("div");
      panel.className = "day-detail-panel";
      panel.hidden = true;
      appendDayBreakdown(panel, d.items || []);

      btn.addEventListener("click", function () {
        var expanded = btn.getAttribute("aria-expanded") === "true";
        btn.setAttribute("aria-expanded", !expanded);
        panel.hidden = expanded;
      });

      frag.appendChild(btn);
      frag.appendChild(panel);
    });
    detailsContainer.appendChild(frag);
  }

  var categoriesContainer = document.getElementById("last20Categories");
  if (categoriesContainer) {
    var rows = STATS_CATEGORY_NAMES.map(function (cat) {
      var amt = curr.categoryTotals[cat] || 0;
      var count = 0;
      curr.days.forEach(function (d) {
        (d.items || []).forEach(function (item) {
          if (getStatisticsCategory(item) === cat) {
            count += 1;
          }
        });
      });
      var pct = curr.total > 0 ? formatPercent((amt / curr.total) * 100) : "0%";
      return {
        name: cat,
        category: cat,
        amount: roundMoney(amt),
        extra: count + " 笔 · " + pct
      };
    });
    var maxCategoryAmount = rows.reduce(function (max, row) { return Math.max(max, row.amount); }, 0);
    renderAmountRows(categoriesContainer, rows, maxCategoryAmount);
  }

  var autoSummaryEl = document.getElementById("last20AutoSummary");
  if (autoSummaryEl) {
    var parts = [];
    parts.push("最近20天（" + curr.startKey + " 至 " + curr.endKey + "）累计消费 ¥" + formatMoney(curr.total) + "，日均 ¥" + formatMoney(curr.dailyAvg) + "，共有 " + curr.recordedDays + " 天产生记录。");
    if (curr.highestDay) {
      parts.push("单日最高消费出现在 " + curr.highestDay.date + "，金额为 ¥" + formatMoney(curr.highestDay.amount) + "。");
    }
    parts.push("主要消费分类为 " + curr.topCategory + "。");
    if (prev.total > 0) {
      var delta = roundMoney(curr.total - prev.total);
      var pctVal = Math.abs(Math.round((delta / prev.total) * 100));
      var compStr = delta >= 0 ? "增加 " + pctVal + "%" : "减少 " + pctVal + "%";
      parts.push("相比前20天（合计 ¥" + formatMoney(prev.total) + "），消费" + compStr + "。");
    } else {
      parts.push("前20天没有已记录消费，暂不比较。");
    }
    if (curr.prev7Spent > 0 && curr.last7Spent > 0) {
      var last7Daily = roundMoney(curr.last7Spent / 7);
      var prev7Daily = roundMoney(curr.prev7Spent / 7);
      if (prev7Daily > 0) {
        var diffPct = Math.round(Math.abs((last7Daily - prev7Daily) / prev7Daily) * 100);
        var dirStr = last7Daily >= prev7Daily ? "上升" : "下降";
        parts.push("最近7天日均 ¥" + formatMoney(last7Daily) + "，比之前7天" + dirStr + " " + diffPct + "%。");
      } else {
        parts.push("最近7天日均 ¥" + formatMoney(last7Daily) + "。");
      }
    }
    if (curr.anomaly && curr.highestDay) {
      parts.push(curr.highestDay.date + " 单日消费 ¥" + formatMoney(curr.highestDay.amount) + "，明显高于这20天的日均水平，建议核对。");
    }
    autoSummaryEl.textContent = parts.join(" ");
  }
}

function setupLast20DaysSection() {
  var toggleBtn = document.getElementById("last20SectionToggle");
  var sectionBody = document.getElementById("last20SectionBody");
  if (!toggleBtn || toggleBtn.dataset.bound === "true" || !sectionBody) return;
  toggleBtn.dataset.bound = "true";
  if (toggleBtn && sectionBody) {
    toggleBtn.addEventListener("click", function () {
      var isHidden = sectionBody.hidden;
      sectionBody.hidden = !isHidden;
      toggleBtn.setAttribute("aria-expanded", isHidden ? "true" : "false");
      var last20Title = document.getElementById("last20ToggleTitle");
      if (last20Title) last20Title.textContent = isHidden ? "收起20天明细" : "展开查看20天明细";
      if (isHidden && !toggleBtn.getAttribute("data-rendered")) {
        toggleBtn.setAttribute("data-rendered", "true");
        renderLast20Days();
      }
    });
  }
}

      /* ---------- 月底预测核心逻辑与渲染 ---------- */
      function buildMonthForecast(now) {
        var books = settleFunds(now);
        var year = now.getFullYear();
        var month = now.getMonth();
        var daysInMonth = new Date(year, month + 1, 0).getDate();
        var elapsedDays = now.getDate();
        var remainingDaysAfterToday = Math.max(0, daysInMonth - elapsedDays);
        var livingBudget = state.settings.living;

        var monthSpent = books.monthSpent;
        var ordinarySpent = books.ordinarySpent;

        var modelA_daily = elapsedDays > 0 ? roundMoney(ordinarySpent / elapsedDays) : 0;
        var last7StartKey = toDateKey(shiftLocalDate(now, -6));
        var todayKey = toDateKey(now);
        var last7Items = expensesBetween(last7StartKey, todayKey);
        var last7OrdinarySpent = sumExpenses(last7Items);
        var modelB_daily = roundMoney(last7OrdinarySpent / 7);

        var blendedDaily = roundMoney(modelA_daily * 0.6 + modelB_daily * 0.4);
        var forecastFuture = roundMoney(blendedDaily * remainingDaysAfterToday);
        var forecastOrdinaryTotal = roundMoney(ordinarySpent + forecastFuture);

        var modelA_total = roundMoney(ordinarySpent + modelA_daily * remainingDaysAfterToday);
        var modelB_total = roundMoney(ordinarySpent + modelB_daily * remainingDaysAfterToday);

        var rangeLow = roundMoney(ordinarySpent + Math.min(modelA_daily, modelB_daily) * remainingDaysAfterToday);
        var rangeHigh = roundMoney(ordinarySpent + Math.max(modelA_daily, modelB_daily) * remainingDaysAfterToday);

        var ordinaryAvailable = books.ordinaryAvailable;
        var forecastRemaining = roundMoney(ordinaryAvailable - forecastFuture);
        var usageRate = livingBudget > 0 ? (forecastOrdinaryTotal / livingBudget) * 100 : null;

        var risk = "正常";
        if (ordinaryAvailable < 0) {
          risk = "已超支";
        } else if (forecastRemaining < 0) {
          risk = "风险";
        } else if (livingBudget > 0 && forecastRemaining < livingBudget * 0.1) {
          risk = "关注";
        }

        var confidence = "高";
        var diffRatio = Math.abs(modelA_total - modelB_total) / Math.max(modelA_total, 1);
        if (elapsedDays < 4) {
          confidence = "低";
        } else if (elapsedDays < 10 || diffRatio > 0.3) {
          confidence = "中";
        }

        return {
          monthSpent: roundMoney(monthSpent),
          ordinarySpent: roundMoney(ordinarySpent),
          livingBudget: roundMoney(livingBudget),
          ordinaryAvailable: roundMoney(ordinaryAvailable),
          elapsedDays: elapsedDays,
          remainingDaysAfterToday: remainingDaysAfterToday,
          daysInMonth: daysInMonth,
          last7OrdinarySpent: roundMoney(last7OrdinarySpent),
          modelA_daily: roundMoney(modelA_daily),
          modelB_daily: roundMoney(modelB_daily),
          blendedDaily: roundMoney(blendedDaily),
          forecastFuture: forecastFuture,
          forecastOrdinaryTotal: forecastOrdinaryTotal,
          modelA_total: modelA_total,
          modelB_total: modelB_total,
          rangeLow: rangeLow,
          rangeHigh: rangeHigh,
          forecastRemaining: forecastRemaining,
          usageRate: usageRate,
          risk: risk,
          confidence: confidence
        };
      }

      var FORECAST_HISTORY_KEY = "collegeLifeForecastHistoryV1";

      function recordForecastSnapshot(forecast, now) {
        var existing = readJsonArray(FORECAST_HISTORY_KEY);
        if (existing.status === "corrupt" || existing.status === "unavailable") {
          /* 原文损坏或存储不可用：不覆盖，保留原始数据。 */
          return false;
        }
        var list = existing.list;
        var todayKey = toDateKey(now);
        var snapshot = {
          date: todayKey,
          monthKey: toMonthKey(now),
          forecastOrdinaryTotal: forecast.forecastOrdinaryTotal,
          blendedDaily: forecast.blendedDaily,
          ordinarySpent: forecast.ordinarySpent,
          ordinaryAvailable: forecast.ordinaryAvailable
        };
        var foundIndex = -1;
        for (var i = 0; i < list.length; i++) {
          if (list[i] && list[i].date === todayKey) {
            foundIndex = i;
            break;
          }
        }
        if (foundIndex >= 0) {
          var prev = list[foundIndex];
          if (prev.monthKey === snapshot.monthKey &&
              prev.forecastOrdinaryTotal === snapshot.forecastOrdinaryTotal &&
              prev.blendedDaily === snapshot.blendedDaily &&
              prev.ordinarySpent === snapshot.ordinarySpent &&
              prev.ordinaryAvailable === snapshot.ordinaryAvailable) {
            return true;
          }
          list[foundIndex] = snapshot;
        } else {
          list.push(snapshot);
        }
        return storageSet(FORECAST_HISTORY_KEY, JSON.stringify(list));
      }

      function evaluateLastMonthForecast(now) {
        try {
          var raw = window.localStorage.getItem(FORECAST_HISTORY_KEY);
          var list = [];
          try {
            list = JSON.parse(raw);
          } catch (e) {
            list = [];
          }
          if (!Array.isArray(list)) {
            return null;
          }

          var currentMonthKey = toMonthKey(now);
          var completedSnapshots = {};
          list.forEach(function (item) {
            if (!item || !item.monthKey || item.monthKey >= currentMonthKey || !item.date) {
              return;
            }
            var parts = item.monthKey.split("-");
            var y = Number(parts[0]);
            var m = Number(parts[1]);
            if (!y || !m) return;
            var lastDay = new Date(y, m, 0).getDate();
            var last3Start = y + "-" + String(m).padStart(2, "0") + "-" + String(lastDay - 2).padStart(2, "0");
            var lastDayKey = y + "-" + String(m).padStart(2, "0") + "-" + String(lastDay).padStart(2, "0");
            if (item.date >= last3Start && item.date <= lastDayKey) {
              completedSnapshots[item.monthKey] = item;
            }
          });

          var keys = Object.keys(completedSnapshots).sort();
          if (keys.length === 0) {
            return null;
          }
          var targetMonthKey = keys[keys.length - 1];
          var snap = completedSnapshots[targetMonthKey];

          var targetParts = targetMonthKey.split("-");
          var targetDate = new Date(Number(targetParts[0]), Number(targetParts[1]) - 1, 1);
          var monthItems = getMonthExpenses(targetDate);
          var actualOrdinary = sumExpenses(monthItems);

          var predicted = Number(snap.forecastOrdinaryTotal) || 0;
          var error = roundMoney(Math.abs(predicted - actualOrdinary));
          var errorRate = actualOrdinary > 0 ? error / actualOrdinary : null;

          return {
            monthKey: targetMonthKey,
            predicted: predicted,
            actual: actualOrdinary,
            error: error,
            errorRate: errorRate
          };
        } catch (e) {
          return null;
        }
      }

      function renderMonthForecast() {
        var container = document.getElementById("forecastBody");
        if (!container) return;

        var now = new Date();
        var forecast = buildMonthForecast(now);

        var hasCountable = getMonthExpenses(now).length > 0;
        if (hasCountable || forecast.elapsedDays >= 1) {
          recordForecastSnapshot(forecast, now);
        }

        var usageText = forecast.usageRate !== null ? formatPercent(forecast.usageRate) : "未设置预算";
        var alertClass = "forecast-alert";
        if (forecast.risk === "已超支") {
          alertClass += " risk";
        } else if (forecast.risk === "风险") {
          alertClass += " risk";
        } else if (forecast.risk === "关注") {
          alertClass += " warn";
        } else {
          alertClass += " ok";
        }

        var alertMsg = "预计月底不会超出可用生活费。";
        if (forecast.risk === "关注") {
          alertMsg = "预计月底剩余不足月生活费的10%，建议留意。";
        } else if (forecast.risk === "风险") {
          alertMsg = "按当前速度，预计月底将超出可用生活费。";
        } else if (forecast.risk === "已超支") {
          alertMsg = "本月普通生活费已超支。";
        }

        var confidenceNote = "样本充足，两模型接近";
        if (forecast.elapsedDays < 4) {
          confidenceNote = "本月仅 " + forecast.elapsedDays + " 天样本";
        } else {
          var diffRatio = Math.abs(forecast.modelA_total - forecast.modelB_total) / Math.max(forecast.modelA_total, 1);
          if (forecast.elapsedDays < 10 || diffRatio > 0.3) {
            confidenceNote = "两模型差异较大";
          }
        }

        var forecastSummary = document.getElementById("forecastCollapsedSummary");
        if (forecastSummary) {
          forecastSummary.textContent = "综合预计 ¥" + formatMoney(forecast.forecastOrdinaryTotal) +
            " · 预计剩余 " + formatSignedMoney(forecast.forecastRemaining) +
            " · " + forecast.risk + " · 双模型 60% + 40%";
        }

        var html = "";
        html += '<div class="forecast-grid">';

        html += '<div class="forecast-item"><span class="forecast-label">本月已消费（全部口径）</span><strong class="forecast-value">¥' + formatMoney(forecast.monthSpent) + '</strong></div>';
        html += '<div class="forecast-item"><span class="forecast-label">普通生活费已消费</span><strong class="forecast-value">¥' + formatMoney(forecast.ordinarySpent) + '</strong></div>';
        html += '<div class="forecast-item"><span class="forecast-label">本月已过天数</span><strong class="forecast-value">' + forecast.elapsedDays + ' 天</strong></div>';
        
        html += '<div class="forecast-item"><span class="forecast-label">本月剩余天数</span><strong class="forecast-value">' + forecast.remainingDaysAfterToday + ' 天</strong></div>';
        html += '<div class="forecast-item"><span class="forecast-label">本月日均（普通口径）</span><strong class="forecast-value">¥' + formatMoney(forecast.modelA_daily) + '</strong></div>';
        html += '<div class="forecast-item"><span class="forecast-label">最近7天日均（普通口径）</span><strong class="forecast-value">¥' + formatMoney(forecast.modelB_daily) + '</strong></div>';
        html += '<div class="forecast-item"><span class="forecast-label">模型A预计月底</span><strong class="forecast-value">¥' + formatMoney(forecast.modelA_total) + '</strong></div>';

        html += '<div class="forecast-item"><span class="forecast-label">模型B预计月底</span><strong class="forecast-value">¥' + formatMoney(forecast.modelB_total) + '</strong></div>';
        html += '<div class="forecast-item"><span class="forecast-label">综合预计月底总消费（普通口径）</span><strong class="forecast-value">¥' + formatMoney(forecast.forecastOrdinaryTotal) + '</strong></div>';
        html += '<div class="forecast-item"><span class="forecast-label">预计月底剩余生活费</span><strong class="forecast-value">' + formatSignedMoney(forecast.forecastRemaining) + '</strong></div>';
        html += '<div class="forecast-item"><span class="forecast-label">生活费预计使用率</span><strong class="forecast-value">' + usageText + '</strong></div>';

        html += '<div class="forecast-item"><span class="forecast-label">预测区间</span><strong class="forecast-value">¥' + formatMoney(forecast.rangeLow) + ' - ¥' + formatMoney(forecast.rangeHigh) + '</strong></div>';
        html += '<div class="forecast-item"><span class="forecast-label">超支风险</span><strong class="forecast-value">' + forecast.risk + '</strong></div>';
        html += '<div class="forecast-item" style="grid-column: 1 / -1;"><span class="forecast-label">预测可信度</span><strong class="forecast-value">' + forecast.confidence + '（' + confidenceNote + '）</strong></div>';

        html += '</div>';

        html += '<div class="' + alertClass + '">' + alertMsg + '</div>';
        if (forecast.remainingDaysAfterToday === 0) {
          html += '<p class="forecast-note">本月最后一天，预测即实际。</p>';
        }
        html += '<p class="forecast-note" style="margin-top: 8px; color: var(--muted); font-size: 13px;">预测基于普通生活费口径：预算调整不算消费，未记账不等于当天没有消费。</p>';

        html += '<h3 class="stats-sheet-label" style="margin-top: 20px;">历史预测准确度</h3>';
        html += '<div id="forecastAccuracy"></div>';

        container.innerHTML = html;

        var accContainer = document.getElementById("forecastAccuracy");
        if (accContainer) {
          var evalResult = evaluateLastMonthForecast(now);
          if (!evalResult) {
            accContainer.innerHTML = '<p class="section-caption">暂无可评估的历史月份</p>';
          } else {
            var errRateText = evalResult.errorRate !== null ? formatPercent(evalResult.errorRate * 100) : "N/A";
            var tableHtml = '';
            tableHtml += '<div class="stat-table-wrap"><table class="stat-table">';
            tableHtml += '<thead><tr><th>月份</th><th>月底预测</th><th>实际消费</th><th>误差</th><th>误差率</th></tr></thead>';
            tableHtml += '<tbody>';
            tableHtml += '<tr>';
            tableHtml += '<td>' + escapeHtml(evalResult.monthKey) + '</td>';
            tableHtml += '<td>¥' + formatMoney(evalResult.predicted) + '</td>';
            tableHtml += '<td>¥' + formatMoney(evalResult.actual) + '</td>';
            tableHtml += '<td>¥' + formatMoney(evalResult.error) + '</td>';
            tableHtml += '<td>' + errRateText + '</td>';
            tableHtml += '</tr>';
            tableHtml += '</tbody>';
            tableHtml += '</table></div>';
            accContainer.innerHTML = tableHtml;
          }
        }
        renderForecastSimulator(forecast);
      }

      /* ---------- 统计页交互小组件（v2.1.5） ----------
       * 1) 环形图点选钻取 2) 折线图点选看当天 3) 月底预测模拟器
       * 只读展示：不改统计口径、不写账单、不写预算、不写 localStorage。
       * 动画只用 transform/opacity；滑杆只在松手（change）时重算。 */
      var statsDonutSelectedCategory = null;
      var statsLineSelectedDate = null;
      var statsCurrentPeriodItems = [];
      var statsWidgetsBound = false;

      /* 纯函数：模拟试算。forecast 取 buildMonthForecast 的返回值原样。 */
      function simulateForecast(forecast, dailyX) {
        var remaining = forecast.remainingDaysAfterToday;
        var x = Math.max(0, Number(dailyX) || 0);
        var simulatedTotal = roundMoney(forecast.ordinarySpent + x * remaining);
        var simulatedRemaining = roundMoney(forecast.ordinaryAvailable - x * remaining);
        var simulatedUsage = forecast.livingBudget > 0 ? (simulatedTotal / forecast.livingBudget) * 100 : null;
        var risk = "正常";
        if (forecast.ordinaryAvailable < 0) {
          risk = "已超支";
        } else if (simulatedRemaining < 0) {
          risk = "风险";
        } else if (forecast.livingBudget > 0 && simulatedRemaining < forecast.livingBudget * 0.1) {
          risk = "关注";
        }
        return {
          dailyX: x,
          simulatedTotal: simulatedTotal,
          simulatedRemaining: simulatedRemaining,
          simulatedUsage: simulatedUsage,
          risk: risk
        };
      }

      function buildDonutDrilldownData(items, category) {
        var subs = [];
        var subMap = subcategoryTotals(items);
        Object.keys(subMap).forEach(function (key) {
          var sub = subMap[key];
          if (sub.parent === category) subs.push(sub);
        });
        subs.sort(function (a, b) { return b.amount - a.amount; });
        var records = items.filter(function (item) { return getExpenseGroup(item) === category; })
          .sort(function (a, b) {
            var byDate = b.date.localeCompare(a.date);
            if (byDate !== 0) return byDate;
            return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
          })
          .slice(0, 5);
        return { subs: subs, records: records };
      }

      function clearStatsWidgetPanels() {
        var drill = document.getElementById("statsDonutDrilldown");
        if (drill) drill.textContent = "";
        var detail = document.getElementById("statsLineDetail");
        if (detail) detail.textContent = "";
      }

      function syncDonutExpanded() {
        var donut = document.getElementById("statsPeriodDonut");
        if (!donut) return;
        var targets = donut.querySelectorAll("[data-category-name]");
        Array.prototype.forEach.call(targets, function (el) {
          el.setAttribute("aria-expanded", el.getAttribute("data-category-name") === statsDonutSelectedCategory ? "true" : "false");
        });
      }

      /* v2.1.6：小组件展开/收起瞬间临时剥离玻璃实时模糊（300ms，
       * 与切页/主题展开的运动降级同 pattern），只影响展开那一帧
       * 的重光栅，停稳立即恢复；静止视觉与交互行为不变。 */
      var widgetAnimTimer = null;
      function pulseWidgetAnimating() {
        document.documentElement.classList.add("widget-animating");
        if (widgetAnimTimer) window.clearTimeout(widgetAnimTimer);
        widgetAnimTimer = window.setTimeout(function () {
          document.documentElement.classList.remove("widget-animating");
        }, 300);
      }

      function renderDonutDrilldown() {
        var container = document.getElementById("statsDonutDrilldown");
        if (!container) return;
        pulseWidgetAnimating();
        container.textContent = "";
        syncDonutExpanded();
        if (!statsDonutSelectedCategory) return;
        var data = buildDonutDrilldownData(statsCurrentPeriodItems, statsDonutSelectedCategory);
        var catTotal = data.subs.reduce(function (sum, sub) { return roundMoney(sum + sub.amount); }, 0);
        var panel = document.createElement("div");
        panel.className = "stats-widget-panel";
        var head = document.createElement("p");
        head.className = "stats-widget-title";
        head.textContent = statsDonutSelectedCategory + " · ¥" + formatMoney(catTotal) + "，再点一次收起";
        panel.appendChild(head);
        /* v2.1.6 打磨：本分类本月已花 / 预算占比。只读展示，复用已有
         * 分类预算口径（正餐 = 每日餐饮预算 × 本月天数，其余取对应
         * 月预算）；周期本身的合计与子分类口径不动。 */
        var nowForBudget = new Date();
        var daysInMonth = new Date(nowForBudget.getFullYear(), nowForBudget.getMonth() + 1, 0).getDate();
        var monthBudgetByCategory = {
          "正餐": (Number(state.settings.dailyDining) || 0) * daysInMonth,
          "非正餐": Number(state.settings.nonmeal) || 0,
          "娱乐消费": Number(state.settings.entertainment) || 0,
          "学习成长": Number(state.settings.study) || 0,
          "固定支出": Number(state.settings.fixed) || 0,
          "应急支出": Number(state.settings.unexpected) || 0
        };
        var monthBudget = monthBudgetByCategory[statsDonutSelectedCategory];
        var budgetData = (typeof monthBudget === "number")
          ? getCategoryBudgetData(statsDonutSelectedCategory, monthBudget, getMonthExpenses(nowForBudget))
          : null;
        var budgetLine = document.createElement("p");
        budgetLine.className = "section-caption";
        if (budgetData && budgetData.budgetSet) {
          budgetLine.textContent = "本月已花 ¥" + formatMoney(budgetData.spent) + " / 预算 ¥" +
            formatMoney(budgetData.total) + " · 已用 " + formatPercent(budgetData.usageRate) +
            (budgetData.usageRate > 100
              ? "（已超支 ¥" + formatMoney(budgetData.spent - budgetData.total) + "）" : "");
        } else if (budgetData) {
          budgetLine.textContent = "本月已花 ¥" + formatMoney(budgetData.spent) + " · 未设该分类预算";
        }
        if (budgetData) panel.appendChild(budgetLine);
        if (data.subs.length === 0) {
          var empty = document.createElement("p");
          empty.className = "section-caption";
          empty.textContent = "这个周期该分类下暂无子分类记录。";
          panel.appendChild(empty);
        } else {
          data.subs.forEach(function (sub) {
            var row = document.createElement("p");
            row.className = "section-caption";
            row.textContent = sub.name + " · ¥" + formatMoney(sub.amount) + " · " + sub.count + " 笔";
            panel.appendChild(row);
          });
        }
        if (data.records.length > 0) {
          var recentTitle = document.createElement("p");
          recentTitle.className = "stats-widget-subtitle";
          recentTitle.textContent = "最近几笔";
          panel.appendChild(recentTitle);
          data.records.forEach(function (item) {
            var row = document.createElement("p");
            row.className = "section-caption";
            row.textContent = item.date + " · " + (item.subcategory || statsDonutSelectedCategory) + " · ¥" + formatMoney(item.amount);
            panel.appendChild(row);
          });
        }
        container.appendChild(panel);
      }

      function renderLineDayDetail() {
        var container = document.getElementById("statsLineDetail");
        if (!container) return;
        pulseWidgetAnimating();
        container.textContent = "";
        if (!statsLineSelectedDate) return;
        var dayItems = statsCurrentPeriodItems.filter(function (item) { return item.date === statsLineSelectedDate; });
        var total = sumExpenses(dayItems);
        var panel = document.createElement("div");
        panel.className = "stats-widget-panel";
        var head = document.createElement("p");
        head.className = "stats-widget-title";
        if (dayItems.length === 0) {
          /* v2.1.6 打磨：当天没记账要明说，不要让人以为是 0 消费。 */
          head.textContent = statsLineSelectedDate + " · 当天未记账，再点一次收起";
          panel.appendChild(head);
          var noRecord = document.createElement("p");
          noRecord.className = "section-caption";
          noRecord.textContent = "当天未记账，未记账 ≠ 当天没消费。";
          panel.appendChild(noRecord);
          container.appendChild(panel);
          return;
        }
        head.textContent = statsLineSelectedDate + " · 共 " + dayItems.length + " 笔 · 合计 ¥" + formatMoney(total) + "，再点一次收起";
        panel.appendChild(head);
        var maxItem = dayItems.reduce(function (max, item) {
          return (Number(item.amount) || 0) > (Number(max.amount) || 0) ? item : max;
        }, dayItems[0]);
        var maxLine = document.createElement("p");
        maxLine.className = "section-caption";
        maxLine.textContent = "最大一笔：" + (maxItem.subcategory || getExpenseGroup(maxItem)) +
          " · ¥" + formatMoney(maxItem.amount);
        panel.appendChild(maxLine);
        appendDayBreakdown(panel, dayItems);
        container.appendChild(panel);
      }

      function toggleDonutCategory(category, amount) {
        if (!(amount > 0)) return;
        statsDonutSelectedCategory = statsDonutSelectedCategory === category ? null : category;
        renderDonutDrilldown();
      }

      function toggleLineDate(dateKey) {
        statsLineSelectedDate = statsLineSelectedDate === dateKey ? null : dateKey;
        renderLineDayDetail();
      }

      function bindStatsWidgets() {
        if (statsWidgetsBound) return;
        var donut = document.getElementById("statsPeriodDonut");
        var line = document.getElementById("statsPeriodLineChart");
        if (!donut || !line) return;
        statsWidgetsBound = true;
        donut.addEventListener("click", function (e) {
          var target = e.target && e.target.closest ? e.target.closest("[data-category-name]") : null;
          if (!target) return;
          toggleDonutCategory(target.getAttribute("data-category-name"), Number(target.getAttribute("data-category-amount") || 0));
        });
        donut.addEventListener("keydown", function (e) {
          if (e.key !== "Enter" && e.key !== " ") return;
          var target = e.target && e.target.closest ? e.target.closest("[data-category-name]") : null;
          if (!target) return;
          e.preventDefault();
          toggleDonutCategory(target.getAttribute("data-category-name"), Number(target.getAttribute("data-category-amount") || 0));
        });
        line.addEventListener("click", function (e) {
          var point = e.target && e.target.closest ? e.target.closest(".chart-point") : null;
          if (point) {
            toggleLineDate(point.getAttribute("data-date"));
          } else {
            statsLineSelectedDate = null;
            renderLineDayDetail();
          }
        });
        line.addEventListener("keydown", function (e) {
          if (e.key !== "Enter" && e.key !== " ") return;
          var point = e.target && e.target.closest ? e.target.closest(".chart-point") : null;
          if (!point) return;
          e.preventDefault();
          toggleLineDate(point.getAttribute("data-date"));
        });
      }

      function renderForecastSimulator(forecast) {
        var container = document.getElementById("forecastSimulator");
        if (!container) return;
        var defaultDaily = Math.round(Number(forecast.blendedDaily) || 0);
        var isLastDay = forecast.remainingDaysAfterToday === 0;
        var maxDaily = Math.max(200, Math.ceil(defaultDaily / 50) * 50);
        container.innerHTML = "";
        var box = document.createElement("div");
        box.className = "forecast-simulator";
        var title = document.createElement("p");
        title.className = "stats-widget-title";
        title.textContent = "试算：如果接下来每天花";
        box.appendChild(title);
        var row = document.createElement("div");
        row.className = "sim-control-row";
        var slider = document.createElement("input");
        slider.type = "range";
        slider.id = "simDailySlider";
        slider.min = "0";
        slider.max = String(maxDaily);
        slider.step = "1";
        slider.value = String(defaultDaily);
        slider.setAttribute("aria-label", "如果接下来每天花多少钱");
        if (isLastDay) slider.disabled = true;
        row.appendChild(slider);
        var val = document.createElement("strong");
        val.id = "simDailyVal";
        val.textContent = "¥" + defaultDaily;
        row.appendChild(val);
        var reset = document.createElement("button");
        reset.type = "button";
        reset.id = "simResetBtn";
        reset.className = "secondary-button";
        reset.textContent = "重置";
        if (isLastDay) reset.disabled = true;
        row.appendChild(reset);
        box.appendChild(row);
        var result = document.createElement("div");
        result.id = "simResultBox";
        result.className = "sim-result";
        box.appendChild(result);
        /* v2.1.6 打磨：给一句可执行的建议。上限 = 剩余可支配资金 ÷
         * 剩余天数（向下取整），只读试算，不写真实账单与预算。 */
        var advice = document.createElement("p");
        advice.id = "simAdvice";
        advice.className = "section-caption";
        box.appendChild(advice);
        var note = document.createElement("p");
        note.className = "section-caption";
        note.textContent = isLastDay
          ? "本月最后一天，预测即实际。仅模拟试算，不会改动真实账单与预算。"
          : "仅模拟试算，不会改动真实账单与预算。松开滑杆后计算。";
        box.appendChild(note);
        container.appendChild(box);

        var updateResult = function (dailyX) {
          var res = simulateForecast(forecast, dailyX);
          result.textContent = "模拟月底总消费 ¥" + formatMoney(res.simulatedTotal) +
            " · 预计剩余 " + formatSignedMoney(res.simulatedRemaining) +
            (res.simulatedUsage === null ? "" : " · 预计使用率 " + formatPercent(res.simulatedUsage)) +
            " · " + res.risk;
          if (isLastDay) {
            advice.textContent = "本月最后一天，预测即实际。";
          } else if (forecast.ordinaryAvailable < 0) {
            advice.textContent = "本月已超支 ¥" + formatMoney(-forecast.ordinaryAvailable) +
              "，接下来每天不花也回不到预算内。";
          } else {
            var maxDaily = Math.floor(forecast.ordinaryAvailable / forecast.remainingDaysAfterToday);
            if (res.simulatedRemaining >= 0) {
              advice.textContent = "接下来每天控制在 ¥" + maxDaily + " 以内就不会超支。";
            } else {
              advice.textContent = "按每天 ¥" + res.dailyX + " 会超支 ¥" +
                formatMoney(-res.simulatedRemaining) + "，降到每天 ¥" + maxDaily + " 以内就不会超支。";
            }
          }
        };
        slider.addEventListener("input", function () {
          val.textContent = "¥" + slider.value;
        });
        slider.addEventListener("change", function () {
          val.textContent = "¥" + slider.value;
          updateResult(Number(slider.value));
        });
        reset.addEventListener("click", function () {
          slider.value = String(defaultDaily);
          val.textContent = "¥" + defaultDaily;
          updateResult(defaultDaily);
        });
        updateResult(defaultDaily);
      }

      function renderPeriodAnalysis() {
        var now = new Date();
        statsDonutSelectedCategory = null;
        statsLineSelectedDate = null;
        clearStatsWidgetPanels();
        var period = resolveStatsPeriod(now);
        if (!isRealDateKey(period.start) || !isRealDateKey(period.end) || period.start > period.end) {
          setAnalysisText("statsPeriodRange", "开始日期不能晚于结束日期。");
          setAnalysisText("statsCoverage", "");
          setAnalysisText("statsCompare", "");
          return;
        }
        var todayKey = toDateKey(now);
        var effectiveEndKey = period.end > todayKey ? todayKey : period.end;
        setAnalysisText("statsPeriodRange", period.label + "：" + period.start + " 至 " + effectiveEndKey + (period.end > todayKey ? "（已截断到今天，未来日期不计入统计）" : ""));

        var stats = buildPeriodStats(period.start, period.end, period.compareStart, period.compareEnd, now);

        var collapsedSummary = document.getElementById("periodCollapsedSummary");
        if (collapsedSummary) {
          var shortSummary = stats.total > 0
            ? "本周期累计消费 ¥" + formatMoney(stats.total) + "，日均 ¥" + formatMoney(stats.dailyAvg) + "；" + stats.topCategory + "占比最高。"
            : "本周期还没有已记录消费。";
          collapsedSummary.textContent = "周期：" + period.label + " " + period.start + " 至 " + effectiveEndKey + " · 合计 ¥" + formatMoney(stats.total) + " · 日均 ¥" + formatMoney(stats.dailyAvg) + " · " + shortSummary;
        }

        var summary = document.getElementById("statsPeriodSummary");
        if (summary) {
          summary.innerHTML = "";
          if (stats.count === 0) {
            var empty = document.createElement("p");
            empty.className = "empty-records";
            empty.textContent = "这个周期尚未记录";
            summary.appendChild(empty);
          } else {
            var metrics = document.createElement("div");
            metrics.className = "period-metrics";
            [
              ["已记录", "¥" + formatMoney(stats.total)],
              ["笔数", stats.count + " 笔"],
              ["完整自然日", stats.calendarDays + " 天"],
              ["日均（按完整自然日）", "¥" + formatMoney(stats.dailyAvg)]
            ].forEach(function (pair) {
              var cell = document.createElement("div");
              var label = document.createElement("span");
              label.textContent = pair[0];
              var value = document.createElement("strong");
              value.textContent = pair[1];
              cell.appendChild(label);
              cell.appendChild(value);
              metrics.appendChild(cell);
            });
            summary.appendChild(metrics);
            if (stats.maxExpense) {
              var maxLine = document.createElement("p");
              maxLine.className = "section-caption";
              maxLine.textContent = "最大单笔：" + stats.maxExpense.date + " · " + getExpenseGroup(stats.maxExpense) + " · ¥" + formatMoney(stats.maxExpense.amount);
              summary.appendChild(maxLine);
            }
            if (stats.highestDay) {
              var dayLine = document.createElement("p");
              dayLine.className = "section-caption";
              dayLine.textContent = "单日最高：" + stats.highestDay.date + " · ¥" + formatMoney(stats.highestDay.amount) + " · " + stats.highestDay.count + " 笔";
              summary.appendChild(dayLine);
            }
          }
        }

        setAnalysisText("statsCoverage", "这个范围共 " + stats.calendarDays + " 个日历日期，其中 " + stats.recordedDays + " 天有记录；日均按 " + stats.calendarDays + " 个完整自然日计算，未记账日期按 ¥0。未记账 ≠ 当天没消费。");

        var chart = document.getElementById("statsPeriodChart");
        if (chart) {
          var maxCategory = stats.perCategory.reduce(function (max, item) { return Math.max(max, item.amount); }, 0);
          renderAmountRows(chart, stats.perCategory.map(function (item) {
            return { name: item.category, category: item.category, amount: item.amount, extra: item.count + " 笔 · " + formatPercent(item.percent) };
          }), maxCategory);
        }

        renderPeriodTable(document.getElementById("statsPeriodTable"), stats);

        var lineChartEl = document.getElementById("statsPeriodLineChart");
        if (lineChartEl) {
          lineChartEl.innerHTML = buildDailyLineChartSVG(stats.dailySeries);
        }

        var donutEl = document.getElementById("statsPeriodDonut");
        if (donutEl) {
          var donutResult = buildDonutSVG(stats.perCategory);
          donutEl.innerHTML = donutResult.svg + donutResult.legendHtml;
        }

        var autoSummaryEl = document.getElementById("statsPeriodAutoSummary");
        if (autoSummaryEl) {
          autoSummaryEl.textContent = buildPeriodAutoSummary(stats, period);
        }

        var compareText = "数据不足，暂不比较。";
        var previous = null;
        if (period.compareStart && period.compareEnd) {
          previous = summarizeExpenses(expensesBetween(period.compareStart, period.compareEnd));
          if (previous.count === 0) {
            compareText = "数据不足，暂不比较。对照范围 " + period.compareStart + " 至 " + period.compareEnd + " 没有已记录消费。";
          } else {
            var amountDelta = roundMoney(stats.total - previous.spent);
            var percentText = previous.spent > 0 ? "，变化 " + formatPercent(amountDelta / previous.spent * 100) : "。对照金额为 0 时不计算变化比例";
            compareText = period.compareLabel + " " + period.compareStart + " 至 " + period.compareEnd + " 已记录 ¥" + formatMoney(previous.spent) + "，" + previous.count + " 笔，" + previous.dayCount + " 个记账日。当前范围差额 " + (amountDelta > 0 ? "+" : "") + "¥" + formatMoney(amountDelta) + percentText + "。";
            if (previous.dayCount > 0 && (stats.recordedDays >= previous.dayCount * 2 || previous.dayCount >= stats.recordedDays * 2)) {
              compareText += " 两边记账天数相差较大，总金额不宜直接当成消费增长。";
            }
          }
        } else {
          compareText = "自定义范围不自动和另一段日期比较。";
        }
        setAnalysisText("statsCompare", compareText);

        var currentItems = expensesBetween(period.start, period.end > toDateKey(now) ? toDateKey(now) : period.end);
        var nonmeal = document.getElementById("statsNonmeal");
        if (nonmeal) nonmeal.textContent = "";
        var nonmealItems = currentItems.filter(function (item) { return getExpenseGroup(item) === "非正餐"; });
        var nonmealSummary = summarizeExpenses(nonmealItems);
        var previousItems = period.compareStart && period.compareEnd ? expensesBetween(period.compareStart, period.compareEnd) : [];
        var currentSubs = subcategoryTotals(currentItems);
        var previousSubs = subcategoryTotals(previousItems);
        if (nonmeal && nonmealSummary.count === 0) {
          var noNonmeal = document.createElement("p");
          noNonmeal.className = "empty-records";
          noNonmeal.textContent = "这个周期尚未记录非正餐";
          nonmeal.appendChild(noNonmeal);
        } else if (nonmeal) {
          nonmeal.innerHTML = "";
          nonmealSummary.categories.forEach(function (category) {
            category.subcategories.forEach(function (subcategory) {
              var row = document.createElement("p");
              row.className = "section-caption";
              var share = nonmealSummary.spent > 0 ? subcategory.amount / nonmealSummary.spent * 100 : 0;
              var key = "非正餐/" + subcategory.name;
              row.textContent = subcategory.name + " · ¥" + formatMoney(subcategory.amount) + " · " + subcategory.count + " 笔 · 占非正餐 " + formatPercent(share) + "。" + subcategoryDeltaText(currentSubs[key], previousSubs[key]);
              nonmeal.appendChild(row);
            });
          });
        }
        renderSubcategoryChanges(document.getElementById("statsSubcategoryChanges"), currentSubs, previousSubs, Boolean(period.compareStart));

        renderRecordedDates(document.getElementById("statsTrend7"), expensesBetween(toDateKey(shiftLocalDate(now, -6)), toDateKey(now)));
        renderRecordedDates(document.getElementById("statsTrend30"), expensesBetween(toDateKey(shiftLocalDate(now, -29)), toDateKey(now)));

        var monthRows = [];
        var monthMax = 0;
        for (var offset = 5; offset >= 0; offset -= 1) {
          var monthDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
          var monthItems = getMonthExpenses(monthDate);
          var monthSpent = sumExpenses(monthItems);
          monthMax = Math.max(monthMax, monthSpent);
          monthRows.push({ name: toMonthKey(monthDate), amount: monthSpent, emptyText: "暂无记录", extra: monthItems.length > 0 ? monthItems.length + " 笔" : "" });
        }
        renderAmountRows(document.getElementById("statsMonthTrend"), monthRows, monthMax);
        renderCompleteMonthCompare(now);

        var categorySelect = document.getElementById("statsCategoryTrendSelect");
        var categoryName = categorySelect && categorySelect.value ? categorySelect.value : "非正餐";
        var categoryRows = monthRows.map(function (month) {
          var monthDate = dateFromKey(month.name + "-01");
          var matched = getMonthExpenses(monthDate).filter(function (item) { return getExpenseGroup(item) === categoryName; });
          return { name: month.name, category: categoryName, amount: sumExpenses(matched), emptyText: "暂无记录", extra: matched.length > 0 ? matched.length + " 笔" : "" };
        });
        renderAmountRows(document.getElementById("statsCategoryTrend"), categoryRows, categoryRows.reduce(function (max, row) { return Math.max(max, row.amount); }, 0));

        var median = medianAmount(currentItems);
        var frequent = document.getElementById("statsFrequent");
        var frequentGroups = {};
        currentItems.forEach(function (item) {
          var key = item.subcategory || getExpenseGroup(item);
          if (!frequentGroups[key]) frequentGroups[key] = { name: key, count: 0, spent: 0, days: {} };
          frequentGroups[key].count += 1;
          frequentGroups[key].spent = roundMoney(frequentGroups[key].spent + Number(item.amount));
          frequentGroups[key].days[item.date] = true;
        });
        var frequentRows = Object.keys(frequentGroups).map(function (key) { return frequentGroups[key]; }).filter(function (group) {
          var average = group.spent / group.count;
          return group.count >= 4 && average <= median && group.spent >= 20;
        });
        if (frequent) {
          frequent.innerHTML = "";
          if (stats.recordedDays < 2 || frequentRows.length === 0) {
            var quiet = document.createElement("p");
            quiet.className = "section-caption";
            quiet.textContent = stats.recordedDays < 2 ? "历史数据不足，暂不汇总重复消费。" : "这个周期没有达到重复出现条件的小额项目。";
            frequent.appendChild(quiet);
          } else {
            frequentRows.forEach(function (group) {
              var row = document.createElement("p");
              row.className = "section-caption";
              row.textContent = group.name + "已记录 " + group.count + " 笔，共计 ¥" + formatMoney(group.spent) + "，平均单笔 ¥" + formatMoney(group.spent / group.count) + "。这是累计金额，不代表这些消费不合理。";
              frequent.appendChild(row);
            });
          }
        }

        var duplicates = {};
        currentItems.forEach(function (item) {
          var key = item.date + "|" + getExpenseGroup(item) + "|" + (item.subcategory || "") + "|" + formatMoney(item.amount);
          duplicates[key] = (duplicates[key] || 0) + 1;
        });
        var duplicateKeys = Object.keys(duplicates).filter(function (key) { return duplicates[key] >= 2; });
        var anomaly = document.getElementById("statsAnomaly");
        if (anomaly) {
          anomaly.innerHTML = "";
          if (stats.recordedDays < 3 || !previous || previous.dayCount < 3) {
            var limited = document.createElement("p");
            limited.className = "section-caption";
            limited.textContent = "历史数据不足，暂不进行异常判断。";
            anomaly.appendChild(limited);
          } else if (stats.recordedDays >= previous.dayCount * 2 || previous.dayCount >= stats.recordedDays * 2) {
            var uneven = document.createElement("p");
            uneven.className = "section-caption";
            uneven.textContent = "两边记账覆盖相差较大，暂不判断消费异常。";
            anomaly.appendChild(uneven);
          } else {
            var found = false;
            stats.perCategory.forEach(function (category) {
              var previousCategory = previous.categories.filter(function (item) { return item.category === category.category; })[0];
              var previousAmount = previousCategory ? previousCategory.amount : 0;
              var delta = roundMoney(category.amount - previousAmount);
              if (previousAmount > 0 && delta >= 30 && delta / previousAmount >= 0.5) {
                found = true;
                var row = document.createElement("p");
                row.className = "section-caption";
                row.textContent = category.category + "较" + period.compareLabel + "增加 ¥" + formatMoney(delta) + "。当前 ¥" + formatMoney(category.amount) + "，对照 ¥" + formatMoney(previousAmount) + "，变化 " + formatPercent(delta / previousAmount * 100) + "。可以打开该分类的子分类看看增加来自哪里。";
                anomaly.appendChild(row);
              }
            });
            if (!found) {
              var stable = document.createElement("p");
              stable.className = "section-caption";
              stable.textContent = "按当前对照范围，没有达到需要提醒的分类增幅。";
              anomaly.appendChild(stable);
            }
            appendDistributionNotes(anomaly, { items: currentItems, count: currentItems.length, spent: stats.total, categories: stats.perCategory }, previous);
          }
          duplicateKeys.forEach(function (key) {
            var row = document.createElement("p");
            row.className = "section-caption";
            row.textContent = "同一天出现了 " + duplicates[key] + " 笔相同分类和金额（" + key.split("|")[0] + "）。请核对是否重复记账，系统不会自动删除。";
            anomaly.appendChild(row);
          });
        }
        statsCurrentPeriodItems = currentItems;
        bindStatsWidgets();
      }

      function setupPeriodSection() {
        var toggle = document.getElementById("periodSectionToggle");
        var body = document.getElementById("periodSectionBody");
        if (!toggle || toggle.dataset.bound === "true" || !body) return;
        toggle.dataset.bound = "true";
        toggle.addEventListener("click", function () {
          var isHidden = body.hasAttribute("hidden");
          if (isHidden) {
            body.removeAttribute("hidden");
            toggle.setAttribute("aria-expanded", "true");
            var periodTitle = document.getElementById("periodToggleTitle");
            if (periodTitle) periodTitle.textContent = "收起详细分析";
          } else {
            body.setAttribute("hidden", "");
            toggle.setAttribute("aria-expanded", "false");
            var periodTitle2 = document.getElementById("periodToggleTitle");
            if (periodTitle2) periodTitle2.textContent = "展开查看详细分析";
          }
        });
      }

      function setupStatsAnalysis() {
        setupPeriodSection();
        setupLast20DaysSection();
        var select = document.getElementById("statsPeriodSelect");
        var apply = document.getElementById("statsRangeApply");
        var categorySelect = document.getElementById("statsCategoryTrendSelect");
        if (!select || select.dataset.bound === "true") return;
        select.dataset.bound = "true";
        STATS_CATEGORY_NAMES.forEach(function (category) {
          var option = document.createElement("option");
          option.value = category;
          option.textContent = category;
          if (category === "非正餐") option.selected = true;
          categorySelect.appendChild(option);
        });
        select.addEventListener("change", function () {
          document.getElementById("statsCustomRange").hidden = select.value !== "custom";
          if (select.value !== "custom") renderStats();
        });
        apply.addEventListener("click", renderStats);
        categorySelect.addEventListener("change", renderStats);
        document.querySelectorAll("[data-month-span]").forEach(function (button) {
          button.addEventListener("click", function () {
            monthCompareSpan = Number(button.getAttribute("data-month-span")) || 2;
            renderStats();
          });
        });
      }

      function renderStats() {
        renderReviewEntry();
        var statistics = calculateStatistics();

        elements.statsTodaySpent.textContent = formatLoggedAmount(statistics.todayHasRecords, statistics.todaySpent, "尚未记录");
        elements.statsWeekSpent.textContent = formatLoggedAmount(statistics.weekHasRecords, statistics.weekSpent, "尚未记录");
        elements.statsMonthSpent.textContent = formatLoggedAmount(statistics.monthExpenseCount > 0, statistics.monthSpent, "暂无记录");
        elements.statsRemainingBudget.textContent = formatSignedMoney(statistics.remaining);
        elements.statsRecordedExpenseCount.textContent = statistics.monthExpenseCount + " 笔";
        elements.statsRecordedDayCount.textContent = statistics.recordedDayCount + " 天";
        elements.statsRecordedDayAverage.textContent = statistics.monthExpenseCount > 0
          ? "¥" + formatMoney(statistics.monthSpent / new Date().getDate())
          : "暂无记录";

        renderCategoryRanking(statistics.categoryData);
        renderRecordedDayTrend();
        renderStatisticsAnalysis(statistics);

        var evaluatedExpenses = getMonthExpenses(new Date()).filter(function (item) {
          return item.satisfaction === "worth" || item.satisfaction === "neutral" || item.satisfaction === "regret";
        });
        var regretExpenses = evaluatedExpenses.filter(function (item) {
          return item.satisfaction === "regret";
        });
        var regretAmount = sumExpenses(regretExpenses);
        var regretBase = sumExpenses(evaluatedExpenses);
        var regretPercent = regretBase > 0 ? (regretAmount / regretBase) * 100 : 0;
        elements.regretEvaluationCount.textContent = evaluatedExpenses.length + " 笔";
        elements.regretAmount.textContent = evaluatedExpenses.length > 0 ? "¥" + formatMoney(regretAmount) : "暂无评价";
        elements.regretPercent.textContent = evaluatedExpenses.length > 0 ? formatPercent(regretPercent) : "暂无评价";
        elements.regretCount.textContent = regretExpenses.length + " 笔";
        renderCumulativeChart(statistics);
        renderMonthlyCompareChart();
        renderPeriodAnalysis();
        renderLast20Days();
        renderMonthForecast();
      }

      /* ---------- 帧率优化：页面脏标记 + 空闲预渲染 ----------
       * 切页动画期间同步整页渲染是掉帧主因（统计页最重）。
       * 数据变化后只把非当前页标脏，浏览器空闲时提前渲染好；
       * 切页时干净的页面直接显示（数据仍是最新），脏的页面等
       * 入场动画首帧后再渲染，不阻塞动画。 */
      var pageRenderDirty = {
        statsPage: true, recordPage: true, insightPage: true,
        budgetPage: true, budgetAssistantPage: true
      };
      var idlePrerenderHandle = null;
      function renderPageById(pageId) {
        if (pageId === "statsPage") {
          renderStats();
          renderReviewEntry();
        } else if (pageId === "recordPage") {
          renderExpenseList();
        } else if (pageId === "insightPage") {
          renderInsights();
        } else if (pageId === "budgetPage") {
          renderBudgetInputs();
        } else if (pageId === "budgetAssistantPage") {
          renderBudgetAssistant();
        } else {
          return;
        }
        pageRenderDirty[pageId] = false;
      }
      function scheduleIdlePrerender() {
        if (idlePrerenderHandle !== null) return;
        var run = function () {
          idlePrerenderHandle = null;
          if (document.hidden) return;
          var ids = Object.keys(pageRenderDirty);
          for (var i = 0; i < ids.length; i++) {
            if (pageRenderDirty[ids[i]]) {
              renderPageById(ids[i]);
              /* v2.1.4 预绘：display:none 的页面切入时才首次
               * 布局/栅格化（切页长任务主因）。空闲时隐形预绘
               * 一帧缓存图层，切页只剩合成。用户中途切入该页
               * 时 openPage 会立即摘掉预绘类。 */
              var el = document.getElementById(ids[i]);
              if (el && !el.classList.contains("active")) {
                el.classList.add("page-prewarm");
                void el.offsetHeight;
                var clearPrewarm = function () {
                  el.classList.remove("page-prewarm");
                };
                window.requestAnimationFrame(function () {
                  window.requestAnimationFrame(clearPrewarm);
                });
                /* 兜底：页面转入后台时 rAF 暂停，超时也必须摘类 */
                window.setTimeout(clearPrewarm, 600);
              }
              break;
            }
          }
          if (ids.some(function (id) { return pageRenderDirty[id]; })) {
            scheduleIdlePrerender();
          }
        };
        if (typeof window.requestIdleCallback === "function") {
          idlePrerenderHandle = window.requestIdleCallback(run, { timeout: 1500 });
        } else {
          idlePrerenderHandle = window.setTimeout(run, 350);
        }
      }
      function markPagesDirty() {
        Object.keys(pageRenderDirty).forEach(function (id) {
          pageRenderDirty[id] = true;
        });
        scheduleIdlePrerender();
      }

      function render() {
        renderHome();

        // 按当前激活页面按需渲染，避免无关页面重复计算（各页面数据在 openPage 时刷新）。
        if (elements.recordPage && elements.recordPage.classList.contains("active")) {
          renderExpenseList();
        }
        if (elements.budgetPage && elements.budgetPage.classList.contains("active")) {
          renderBudgetInputs();
        }
        if (elements.statsPage.classList.contains("active")) {
          renderStats();
        }
        if (elements.insightPage && elements.insightPage.classList.contains("active")) {
          renderInsights();
        }
        if (elements.budgetAssistantPage && elements.budgetAssistantPage.classList.contains("active")) {
          renderBudgetAssistant();
        }
        /* 数据已变化：非当前页标脏并空闲预渲染，当前页刚渲染完为干净。 */
        markPagesDirty();
        Object.keys(pageRenderDirty).forEach(function (id) {
          var el = document.getElementById(id);
          if (el && el.classList.contains("active")) pageRenderDirty[id] = false;
        });
      }

      /* ---------- 液态玻璃：底部导航滑动胶囊 ---------- */
      var navIndicator = null;
      var navIndicatorNav = null;
      function ensureNavIndicator() {
        var nav = document.querySelector(".bottom-nav");
        if (!nav) return null;
        if (navIndicator && navIndicatorNav === nav) return navIndicator;
        navIndicator = document.createElement("span");
        navIndicator.className = "nav-indicator";
        navIndicator.setAttribute("aria-hidden", "true");
        navIndicator.style.opacity = "0";
        nav.insertBefore(navIndicator, nav.firstChild);
        navIndicatorNav = nav;
        return navIndicator;
      }

      /* 导航胶囊的位置只在布局变化时量一次：切页时不再读 rect，
       * 避免每次切换都强制一次同步布局。 */
      var navMetrics = null;
      function measureNav(nav) {
        var navRect = nav.getBoundingClientRect();
        var buttons = Array.prototype.slice.call(nav.querySelectorAll(".nav-button"));
        navMetrics = buttons.map(function (button) {
          var rect = button.getBoundingClientRect();
          return { left: rect.left - navRect.left, width: rect.width };
        });
      }

      function moveNavIndicator() {
        var indicator = ensureNavIndicator();
        if (!indicator) return;
        var nav = indicator.parentNode;
        var buttons = Array.prototype.slice.call(nav.querySelectorAll(".nav-button"));
        var index = -1;
        for (var i = 0; i < buttons.length; i++) {
          if (buttons[i].classList.contains("active")) { index = i; break; }
        }
        if (index < 0) {
          indicator.style.opacity = "0";
          return;
        }
        if (!navMetrics || navMetrics.length !== buttons.length) measureNav(nav);
        var metric = navMetrics[index];
        if (!metric || !metric.width) {
          measureNav(nav);
          metric = navMetrics[index];
          if (!metric || !metric.width) return;
        }
        indicator.style.width = metric.width + "px";
        indicator.style.transform = "translate3d(" + Math.round(metric.left) + "px, 0, 0)";
        indicator.style.opacity = "1";
      }

      /* 金额变化时用一次短促的计数过渡代替生硬跳变。
       * 只改文本，不动布局；同一元素重复触发会取消上一次动画，避免数字互相追赶。 */
      var MONEY_ANIM_MS = 360;
      function setAnimatedMoney(element, nextText) {
        if (!element) return;
        if (element.textContent === nextText) return;
        var prevText = String(element.textContent);
        var prev = Number(prevText.replace(/[^\d.-]/g, ""));
        var next = Number(String(nextText).replace(/[^\d.-]/g, ""));
        if (!Number.isFinite(prev) || !Number.isFinite(next) || Math.abs(next - prev) < 0.005) {
          element.textContent = nextText;
          return;
        }
        var sign = next < 0 ? "-¥" : "¥";
        var fromValue = Math.abs(prev);
        var toValue = Math.abs(next);
        var startTime = 0;
        if (element._moneyFrame) window.cancelAnimationFrame(element._moneyFrame);
        if (typeof window.requestAnimationFrame !== "function" ||
            document.hidden ||
            document.documentElement.classList.contains("is-scrolling")) {
          element.textContent = nextText;
          return;
        }
        function step(now) {
          if (!startTime) startTime = now;
          var progress = Math.min((now - startTime) / MONEY_ANIM_MS, 1);
          var eased = 1 - Math.pow(1 - progress, 3);
          element.textContent = sign + (fromValue + (toValue - fromValue) * eased).toFixed(2);
          if (progress < 1) {
            element._moneyFrame = window.requestAnimationFrame(step);
          } else {
            element._moneyFrame = 0;
            element.textContent = nextText;
          }
        }
        element._moneyFrame = window.requestAnimationFrame(step);
      }

      /* ---------- 页面切换 ---------- */
      var pageAnimTimer = null;
      function openPage(pageId) {
        document.documentElement.classList.add("page-animating");
        if (pageAnimTimer) window.clearTimeout(pageAnimTimer);
        pageAnimTimer = window.setTimeout(function () {
          document.documentElement.classList.remove("page-animating");
          var home = document.getElementById("homePage");
          if (home && pageId === "homePage") home.classList.add("home-animated");
        }, 300);
        elements.pages.forEach(function (page) {
          page.classList.remove("page-prewarm");
          page.classList.toggle("active", page.id === pageId);
        });

        var parentPageId = pageId === "insightPage" ? "statsPage"
          : (pageId === "budgetAssistantPage" ? "budgetPage" : pageId);
        elements.navButtons.forEach(function (button) {
          var isActive = button.getAttribute("data-page") === parentPageId;
          button.classList.toggle("active", isActive);
          if (isActive) {
            button.setAttribute("aria-current", "page");
          } else {
            button.removeAttribute("aria-current");
          }
        });

        /* 干净页面直接显示（空闲预渲染已备好最新数据）；
         * 脏页面等入场动画首帧画完再渲染，不阻塞动画。 */
        if (pageRenderDirty[pageId]) {
          var targetPageId = pageId;
          window.requestAnimationFrame(function () {
            window.requestAnimationFrame(function () {
              var el = document.getElementById(targetPageId);
              if (el && el.classList.contains("active") && pageRenderDirty[targetPageId]) {
                renderPageById(targetPageId);
              }
            });
          });
        }

        window.scrollTo(0, 0);
        moveNavIndicator();
      }

      /* ---------- 记账事件 ---------- */
      function renderSubcategoryButtons(category) {
        var options = CATEGORY_TREE[category] || [];
        elements.subcategoryGrid.textContent = "";
        elements.subcategoryLegend.textContent = category + "子分类";
        elements.subcategoryGroup.hidden = options.length === 0;

        options.forEach(function (subcategory) {
          var button = document.createElement("button");
          button.type = "button";
          button.className = "category-button";
          button.setAttribute("data-subcategory", subcategory);
          button.setAttribute("aria-pressed", "false");
          button.textContent = subcategory;
          elements.subcategoryGrid.appendChild(button);
        });
      }

      function selectCategory(category) {
        state.selectedCategory = category;
        state.selectedSubcategory = "";
        elements.categoryButtons.forEach(function (button) {
          var isSelected = button.getAttribute("data-category") === category;
          button.classList.toggle("selected", isSelected);
          button.setAttribute("aria-pressed", isSelected ? "true" : "false");
        });
        renderSubcategoryButtons(category);
        var options = CATEGORY_TREE[category] || [];
        if (options.length > 0) {
          selectSubcategory(options.indexOf("其他") >= 0 ? "其他" : options[options.length - 1]);
        }
        renderQuickNotes();
      }

      function selectSubcategory(subcategory) {
        state.selectedSubcategory = subcategory;
        Array.prototype.slice.call(elements.subcategoryGrid.querySelectorAll("[data-subcategory]")).forEach(function (button) {
          var isSelected = button.getAttribute("data-subcategory") === subcategory;
          button.classList.toggle("selected", isSelected);
          button.setAttribute("aria-pressed", isSelected ? "true" : "false");
        });
      }

      function handleExpenseSubmit(event) {
        event.preventDefault();
        if (elements.impulseModal && !elements.impulseModal.hidden) {
          return;
        }

        var amount = Number(elements.amountInput.value);
        if (!Number.isFinite(amount) || amount <= 0 || roundMoney(amount) <= 0) {
          showToast("请输入大于 0 的消费金额");
          elements.amountInput.focus();
          return;
        }

        if (!state.selectedCategory) {
          showToast("请先选择消费分类");
          return;
        }

        if (!state.selectedSubcategory) {
          showToast("请选择具体消费子项");
          return;
        }

        var expenseDate = elements.expenseDate.value;
        if (!isValidDateKey(expenseDate)) {
          showToast("请选择有效的消费日期");
          elements.expenseDateDisclosure.open = true;
          elements.expenseDate.focus();
          return;
        }

        var now = new Date();
        var expense = {
          id: createId(),
          amount: roundMoney(amount),
          category: state.selectedCategory,
          subcategory: state.selectedSubcategory,
          satisfaction: "",
          date: expenseDate,
          note: elements.expenseNote.value.trim().slice(0, 50),
          createdAt: now.toISOString()
        };

        if (expense.amount >= 50) {
          openImpulseModal(expense);
          return;
        }

        processExpenseAfterChecks(expense);
      }

      /* ---------- 删除消费记录 ---------- */
      function handleExpenseListClick(event) {
        var deleteButton = event.target.closest("[data-delete-id]");
        if (deleteButton) {
          var expenseId = deleteButton.getAttribute("data-delete-id");
          var recordExists = state.expenses.some(function (item) {
            return item.id === expenseId;
          });

          if (!recordExists || !window.confirm("确定删除该记录？")) {
            return;
          }
          if (!state.expenses.some(function (item) { return item.id === expenseId; })) {
            render();
            showToast("这条记录已不存在");
            return;
          }

          var previousExpenses = state.expenses;
          state.expenses = state.expenses.filter(function (item) {
            return item.id !== expenseId;
          });

          if (!saveExpenses()) {
            state.expenses = previousExpenses;
            render();
            return;
          }
          render();
          showToast("消费记录已删除");
          return;
        }

        var row = event.target.closest(".record-item");
        if (row && row.getAttribute("data-record-id")) {
          openExpenseDetail(row.getAttribute("data-record-id"));
        }
      }


      /* ---------- 预算事件：输入有效值后自动保存 ---------- */
      function getBudgetInputValue(input) {
        var settingKey = input.getAttribute("data-setting");
        var value = Number(input.value);
        var minimum = settingKey === "living" ? 0.01 : 0;

        if (input.value.trim() === "" || !Number.isFinite(value) || roundMoney(value) < minimum) {
          return null;
        }

        return roundMoney(value);
      }

      /* 防抖期间所有被改过但尚未持久化的预算键。保存失败时必须全部回滚，
       * 否则快速连改两个输入框时，先改的那个会留在未保存状态。 */
      var pendingBudgetValues = {};

      function rollbackPendingBudget() {
        var fallback = lastSavedSettings || DEFAULT_BUDGET_SETTINGS;
        Object.keys(pendingBudgetValues).forEach(function (key) {
          state.settings[key] = fallback[key];
          elements.budgetInputs.forEach(function (input) {
            if (input.getAttribute("data-setting") === key &&
                Number(input.value) === pendingBudgetValues[key]) {
              input.value = formatMoney(fallback[key]);
            }
          });
        });
        pendingBudgetValues = {};
      }

      function handleBudgetInput(event) {
        var input = event.target;
        var settingKey = input.getAttribute("data-setting");
        var value = getBudgetInputValue(input);

        if (!settingKey) {
          return;
        }
        if (value === null) {
          /* 输入变为空/无效时取消待保存，避免中间值在用户清空后仍落盘。 */
          if (budgetSaveTimer) {
            window.clearTimeout(budgetSaveTimer);
            budgetSaveTimer = null;
          }
          return;
        }

        state.settings[settingKey] = value;
        pendingBudgetValues[settingKey] = value;
        if (budgetSaveTimer) {
          window.clearTimeout(budgetSaveTimer);
        }
        budgetSaveTimer = window.setTimeout(function () {
          budgetSaveTimer = null;
          if (saveBudgetSettings()) {
            pendingBudgetValues = {};
          } else {
            rollbackPendingBudget();
            renderHome();
          }
        }, 400);
        renderHome();
      }

      function handleBudgetChange(event) {
        var input = event.target;
        var settingKey = input.getAttribute("data-setting");
        var value = getBudgetInputValue(input);

        if (!settingKey) {
          return;
        }

        if (value === null) {
          if (budgetSaveTimer) {
            window.clearTimeout(budgetSaveTimer);
            budgetSaveTimer = null;
          }
          delete pendingBudgetValues[settingKey];
          var savedValue = lastSavedSettings ? lastSavedSettings[settingKey] : state.settings[settingKey];
          state.settings[settingKey] = savedValue;
          input.value = formatMoney(savedValue);
          renderHome();
          showToast("请输入有效的预算金额，已恢复为上次保存的值");
          return;
        }

        if (budgetSaveTimer) {
          window.clearTimeout(budgetSaveTimer);
          budgetSaveTimer = null;
        }
        var before = state.settings[settingKey];
        var startValue = state.budgetEditStart && state.budgetEditStart[settingKey];
        var rollbackValue = startValue !== undefined && Number.isFinite(Number(startValue))
          ? Number(startValue)
          : before;
        state.settings[settingKey] = value;
        pendingBudgetValues[settingKey] = value;
        if (!saveBudgetSettings()) {
          rollbackPendingBudget();
          state.settings[settingKey] = rollbackValue;
          input.value = formatMoney(rollbackValue);
          render();
          return;
        }
        pendingBudgetValues = {};
        if (!state.budgetEditStart) state.budgetEditStart = {};
        state.budgetEditStart[settingKey] = value;

        if (startValue !== undefined && Number.isFinite(Number(startValue)) && Number(startValue) !== Number(value)) {
          var history = getBudgetHistory();
          history.push({
            time: new Date().toISOString(),
            key: settingKey,
            label: getBudgetSettingLabel(settingKey),
            before: Number(startValue),
            after: Number(value),
            reason: "手动调整"
          });
          if (!saveBudgetHistory(history)) {
            render();
            showToast("预算已保存，但调整记录保存失败");
            return;
          }
        }
        render();
        showToast("预算已自动保存");
      }

      function getBudgetSettingLabel(key) {
        var labels = {
          living: "月生活费",
          study: "学习成长预算",
          fixed: "固定支出预算",
          entertainment: "娱乐消费预算",
          unexpected: "应急支出预算",
          nonmeal: "非正餐预算",
          dailyDining: "每日餐饮预算"
        };
        return labels[key] || key;
      }

      /* ---------- 液态玻璃：指针高光与导航指示器初始化 ---------- */
      function setupLiquidGlass() {
        moveNavIndicator();
        window.addEventListener("resize", function () {
          navMetrics = null;
          moveNavIndicator();
        });
        window.addEventListener("orientationchange", function () {
          window.setTimeout(function () {
            navMetrics = null;
            moveNavIndicator();
          }, 240);
        });
        var canHover = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
        if (!canHover) return;
        var glassSelector = ".card, .budget-card, .modal-card, .hero";
        var lastTarget = null;
        var ticking = false;
        var pendingPoint = null;
        document.addEventListener("pointermove", function (event) {
          pendingPoint = event;
          if (ticking) return;
          ticking = true;
          window.requestAnimationFrame(function () {
            ticking = false;
            var point = pendingPoint;
            if (!point || !point.target || !point.target.closest) return;
            var target = point.target.closest(glassSelector);
            if (lastTarget && lastTarget !== target) {
              lastTarget.style.removeProperty("--lg-gx");
              lastTarget.style.removeProperty("--lg-gy");
            }
            lastTarget = target;
            if (!target) return;
            var rect = target.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            target.style.setProperty("--lg-gx", ((point.clientX - rect.left) / rect.width * 100).toFixed(1) + "%");
            target.style.setProperty("--lg-gy", ((point.clientY - rect.top) / rect.height * 100).toFixed(1) + "%");
          });
        }, { passive: true });
      }

      /* ---------- PWA：注册独立 Service Worker ---------- */
      function registerServiceWorker() {
        if (!("serviceWorker" in navigator) || window.location.protocol === "file:") {
          return;
        }

        if (typeof navigator.serviceWorker.addEventListener === "function") {
          /* 首次安装接管不刷新（页面已经是最新）；只有更新接管才刷新，
           * 且用户有未保存输入时延迟到页面切后台再刷新，不丢表单内容。 */
          var hadController = Boolean(navigator.serviceWorker.controller);
          var refreshing = false;
          var reloadPending = false;
          var hasUnsavedInput = function () {
            if (elements.amountInput && elements.amountInput.value.trim() !== "") return true;
            if (elements.expenseNote && elements.expenseNote.value.trim() !== "") return true;
            if (Object.keys(pendingBudgetValues).length > 0) return true;
            var detailModal = document.getElementById("detailModal");
            if (detailModal && !detailModal.hidden) return true;
            if (elements.impulseModal && !elements.impulseModal.hidden) return true;
            return false;
          };
          document.addEventListener("visibilitychange", function () {
            if (document.hidden && reloadPending && !refreshing) {
              refreshing = true;
              window.location.reload();
            }
          });
          navigator.serviceWorker.addEventListener("controllerchange", function () {
            if (!hadController) {
              hadController = true;
              return;
            }
            if (refreshing) {
              return;
            }
            if (hasUnsavedInput()) {
              reloadPending = true;
              showToast("新版本已就绪，保存当前内容后切后台将自动更新");
              return;
            }
            refreshing = true;
            window.location.reload();
          });
        }

        var register = function () {
          navigator.serviceWorker.register("./service-worker.js", { updateViaCache: "none" }).catch(function () {
            // file:// 或非 HTTPS 环境无法注册，部署到 HTTPS 后即可自动缓存。
          });
        };

        if (document.readyState === "complete") {
          register();
        } else {
          window.addEventListener("load", register);
        }
      }

      function setupInstallPrompt() {
        var isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent);

        // iOS 没有 beforeinstallprompt，直接提供操作提示。
        if (isIos) {
          elements.installButton.style.display = "block";
        }

        window.addEventListener("beforeinstallprompt", function (event) {
          event.preventDefault();
          deferredInstallPrompt = event;
          elements.installButton.style.display = "block";
        });

        elements.installButton.addEventListener("click", function () {
          if (deferredInstallPrompt) {
            var promptEvent = deferredInstallPrompt;
            deferredInstallPrompt = null;
            promptEvent.prompt();
            promptEvent.userChoice.then(function () {
              elements.installButton.style.display = "none";
            }).catch(function () {});
            return;
          }

          showToast("请点击浏览器分享按钮，再选择“添加到主屏幕”。");
        });

        window.addEventListener("appinstalled", function () {
          deferredInstallPrompt = null;
          elements.installButton.style.display = "none";
          showToast("已添加到桌面");
        });
      }

      /* ---------- 事件绑定和初始化 ---------- */
      elements.categoryButtons.forEach(function (button) {
        button.addEventListener("click", function () {
          selectCategory(button.getAttribute("data-category"));
        });
      });

      if (elements.subcategoryGrid) {
        elements.subcategoryGrid.addEventListener("click", function (event) {
          var button = event.target.closest("[data-subcategory]");
          if (button) {
            selectSubcategory(button.getAttribute("data-subcategory"));
          }
        });
      }

      var quickNoteGroup = document.getElementById("quickNoteGroup");
      if (quickNoteGroup) {
        quickNoteGroup.addEventListener("click", function (event) {
          var button = event.target.closest("[data-quick-note]");
          if (!button) {
            return;
          }
          elements.expenseNote.value = button.getAttribute("data-quick-note").slice(0, 50);
          elements.expenseNote.focus();
        });
      }

      document.getElementById("detailCancel").addEventListener("click", closeExpenseDetail);
      document.getElementById("detailSave").addEventListener("click", saveExpenseDetail);

      var openReviewButton = document.getElementById("openReviewButton");
      if (openReviewButton) {
        openReviewButton.addEventListener("click", openReviewModal);
      }
      var reviewCancel = document.getElementById("reviewCancel");
      var reviewConfirm = document.getElementById("reviewConfirm");
      if (reviewCancel) {
        reviewCancel.addEventListener("click", closeReviewModal);
      }
      if (reviewConfirm) {
        reviewConfirm.addEventListener("click", confirmMonthlyReview);
      }
      [
        ["openInsightButton", "insightPage"],
        ["backToStatsButton", "statsPage"],
        ["openBudgetAssistantButton", "budgetAssistantPage"],
        ["backToBudgetButton", "budgetPage"]
      ].forEach(function (entry) {
        var button = document.getElementById(entry[0]);
        if (button) {
          button.addEventListener("click", function () {
            openPage(entry[1]);
          });
        }
      });

      var openWeekReviewButton = document.getElementById("openWeekReviewButton");
      if (openWeekReviewButton) {
        openWeekReviewButton.addEventListener("click", openWeekReviewModal);
      }
      var weekReviewCancel = document.getElementById("weekReviewCancel");
      var weekReviewConfirm = document.getElementById("weekReviewConfirm");
      if (weekReviewCancel) {
        weekReviewCancel.addEventListener("click", closeWeekReviewModal);
      }
      if (weekReviewConfirm) {
        weekReviewConfirm.addEventListener("click", confirmWeekReview);
      }

      var exportBackupButton = document.getElementById("exportBackupButton");
      var importBackupButton = document.getElementById("importBackupButton");
      var backupFileInput = document.getElementById("backupFileInput");
      if (exportBackupButton) {
        exportBackupButton.addEventListener("click", exportBackup);
      }
      if (importBackupButton && backupFileInput) {
        importBackupButton.addEventListener("click", function () {
          backupFileInput.click();
        });
        backupFileInput.addEventListener("change", function () {
          restoreBackupFile(backupFileInput.files[0]);
          backupFileInput.value = "";
        });
      }

      elements.themeButtons.forEach(function (button) {
        button.addEventListener("click", function () {
          saveThemeSetting(button.getAttribute("data-theme"));
        });
      });

      var emergencyRecordButton = document.getElementById("emergencyRecordButton");
      if (emergencyRecordButton) {
        emergencyRecordButton.addEventListener("click", function () {
          var records = getMonthExpenses(new Date()).filter(isEmergencyExpense).slice(0, 5);
          if (records.length === 0) {
            showToast("本月暂无应急支出记录");
            return;
          }
          window.alert(records.map(function (item) { return item.date + "  " + item.category + "  ¥" + formatMoney(item.amount) + (item.note ? "  " + item.note : ""); }).join("\n"));
        });
      }

      var homeQuickRecordButton = document.getElementById("homeQuickRecordButton");
      if (homeQuickRecordButton) {
        homeQuickRecordButton.addEventListener("click", function () {
          openPage("recordPage");
          elements.amountInput.focus();
        });
      }

      var analyzeBudgetButton = document.getElementById("analyzeBudgetButton");
      var budgetSuggestions = document.getElementById("budgetSuggestions");
      if (analyzeBudgetButton) analyzeBudgetButton.addEventListener("click", function () { var result = saveBudgetAnalysis(generateBudgetSuggestions()); renderBudgetAssistant(); showToast(result.ok ? "预算分析已更新" : "预算分析已生成，但保存失败"); });
      if (budgetSuggestions) budgetSuggestions.addEventListener("click", function (event) { var button = event.target.closest("[data-apply-key]"); if (button) applyBudgetSuggestion(button.getAttribute("data-apply-key")); });

      elements.satisfactionButtons.forEach(function (button) {
        button.addEventListener("click", function () {
          if (!state.pendingExpense) {
            return;
          }
          var expense = state.expenses.filter(function (item) {
            return item.id === state.pendingExpense.id;
          })[0];
          if (!expense) {
            closeSatisfactionModal();
            render();
            showToast("这条记录已不存在，评价未保存");
            return;
          }
          var previousSatisfaction = expense.satisfaction || "";
          expense.satisfaction = button.getAttribute("data-satisfaction");
          if (!saveExpenses()) {
            expense.satisfaction = previousSatisfaction;
            return;
          }
          closeSatisfactionModal();
          render();
          showToast("消费评价已保存");
        });
      });

      elements.impulseCancel.addEventListener("click", function () {
        if (state.impulseTimer) {
          window.clearInterval(state.impulseTimer);
          state.impulseTimer = null;
        }
        elements.impulseModal.hidden = true;
        state.pendingExpense = null;
      });

      elements.impulseConfirm.addEventListener("click", function () {
        if (!state.pendingExpense || elements.impulseConfirm.disabled) {
          return;
        }
        var expense = state.pendingExpense;
        if (state.impulseTimer) {
          window.clearInterval(state.impulseTimer);
          state.impulseTimer = null;
        }
        elements.impulseModal.hidden = true;
        state.pendingExpense = null;
        processExpenseAfterChecks(expense);
      });

      elements.expenseDate.addEventListener("change", function () {
        updateExpenseDateSummary();
        elements.expenseDateDisclosure.open = false;
      });
      elements.expenseForm.addEventListener("submit", handleExpenseSubmit);
      elements.expenseList.addEventListener("click", handleExpenseListClick);

      // 预算表单不需要提交按钮，阻止回车提交，输入事件负责自动保存。
      elements.budgetForm.addEventListener("submit", function (event) {
        event.preventDefault();
      });

      elements.budgetInputs.forEach(function (input) {
        input.addEventListener("input", handleBudgetInput);
        input.addEventListener("change", handleBudgetChange);
        input.addEventListener("focus", function () {
          var settingKey = input.getAttribute("data-setting");
          if (!settingKey) return;
          if (!state.budgetEditStart) state.budgetEditStart = {};
          state.budgetEditStart[settingKey] = Number(state.settings[settingKey]);
        });
      });

      elements.navButtons.forEach(function (button) {
        button.addEventListener("click", function () {
          openPage(button.getAttribute("data-page"));
        });
      });

      // 页面重新获得焦点时刷新当前页（后台恢复不会重复播放启动动画）。
      function flushPendingBudget() {
        if (Object.keys(pendingBudgetValues).length === 0) return;
        if (budgetSaveTimer) {
          window.clearTimeout(budgetSaveTimer);
          budgetSaveTimer = null;
        }
        if (saveBudgetSettings()) {
          pendingBudgetValues = {};
        }
      }

      document.addEventListener("visibilitychange", function () {
        if (document.hidden) {
          flushPendingBudget();
        } else {
          mergeStoredExpenses();
          render();
        }
      });
      window.addEventListener("pagehide", function () {
        flushPendingBudget();
        /* 未确认的主题更改随页面关闭丢弃，不偷偷保存。 */
      });
      /* 低端设备降级：核少/内存小/省流量时减少模糊与背景动画，保帧率 */
      try {
        if ((navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
            (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
            (navigator.connection && navigator.connection.saveData)) {
          document.documentElement.classList.add("low-end");
        }
      } catch (error) {}
      var scrollIdleTimer = null;
      var scrollIdleDeadline = 0;
      window.addEventListener("scroll", function () {
        /* 120Hz 下滚动事件很密：只在状态变化时动 DOM，
         * 定时器按截止时间续期，不每事件 clear/set。 */
        var now = Date.now();
        if (!document.documentElement.classList.contains("is-scrolling")) {
          document.documentElement.classList.add("is-scrolling");
        }
        if (now < scrollIdleDeadline - 40) return;
        scrollIdleDeadline = now + 160;
        if (scrollIdleTimer) window.clearTimeout(scrollIdleTimer);
        scrollIdleTimer = window.setTimeout(function () {
          document.documentElement.classList.remove("is-scrolling");
          scrollIdleDeadline = 0;
        }, 160);
      }, { passive: true });

      // 每分钟对比日期，仅在跨天时重载数据并渲染，避免无效的全量刷新。
      var lastRenderDayKey = toDateKey(new Date());
      window.setInterval(function () {
        var todayKey = toDateKey(new Date());
        if (todayKey !== lastRenderDayKey) {
          lastRenderDayKey = todayKey;
          clearStatsCache();
          state.settings = loadBudgetSettings();
          state.expenses = loadExpenses();
          render();
        }
      }, 60000);

      // 如果同一浏览器打开了多个页面，保持数据同步。
      window.addEventListener("storage", function (event) {
        var key = event ? event.key : null;
        if (key === THEME_KEY || key === THEME_SETTINGS_KEY || key === GLASS_SETTINGS_KEY) {
          var wasDirty = isThemeDirty();
          var oldSaved = JSON.stringify(lastSavedThemeSettings) +
            JSON.stringify(lastSavedGlassSettings);
          lastSavedGlassSettings = loadGlassSettings();
          lastSavedThemeSettings = loadThemeSettings();
          if (!wasDirty) {
            glassSettings = Object.assign({}, lastSavedGlassSettings);
            themeSettings = Object.assign({}, lastSavedThemeSettings);
          }
          applyGlassSettings(lastSavedGlassSettings);
          applyThemeSettings(lastSavedThemeSettings);
          if (wasDirty && oldSaved !== JSON.stringify(lastSavedThemeSettings) +
              JSON.stringify(lastSavedGlassSettings)) {
            showToast("其他标签页已更新主题，你未确认的更改已保留");
          }
          return;
        }
        if (key !== null && key !== EXPENSES_KEY && key !== BUDGET_SETTINGS_KEY &&
            key !== LEGACY_BUDGET_KEY && key !== REVIEW_KEY) {
          return;
        }
        clearStatsCache();
        if (budgetSaveTimer) {
          window.clearTimeout(budgetSaveTimer);
          budgetSaveTimer = null;
        }
        pendingBudgetValues = {};
        state.settings = loadBudgetSettings();
        state.expenses = loadExpenses();
        render();
      });

      // 窗口尺寸变化时防抖重绘图表，避免连续 resize 触发重复统计。
      var statsResizeTimer = null;
      window.addEventListener("resize", function () {
        if (statsResizeTimer) {
          window.clearTimeout(statsResizeTimer);
        }
        statsResizeTimer = window.setTimeout(function () {
          if (elements.statsPage && elements.statsPage.classList.contains("active")) {
            renderStats();
          }
        }, 120);
      });

      registerServiceWorker();
      setupLiquidGlass();
      setupInstallPrompt();
      setupRecordedDaySection();
      setupRecentRecordsSection();
      setupNewCollapsibleSections();
      setupStatsAnalysis();

      setupGlassSettings();
      /* v2.1.4 空闲预热主题子树样式：首次展开强制布局曾达
       * 189ms（CPU 节流模拟），空闲时分片预计算各分组样式，
       * 展开时只剩首屏布局/绘制。不改 hidden 语义、不闪烁。 */
      (function prewarmThemeStyles() {
        var groups = document.querySelectorAll("#themeCollapseBody .theme-group");
        if (!groups.length) return;
        var index = 0;
        var step = function () {
          if (document.hidden) return;
          var end = Math.min(groups.length, index + 3);
          for (; index < end; index += 1) {
            void window.getComputedStyle(groups[index]).contentVisibility;
          }
          if (index < groups.length) schedule();
        };
        var schedule = function () {
          if (typeof window.requestIdleCallback === "function") {
            window.requestIdleCallback(step, { timeout: 3000 });
          } else {
            window.setTimeout(step, 600);
          }
        };
        schedule();
      })();
      if (window.matchMedia) {
        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
          if (lastSavedThemeSettings.mode === "system" || themeSettings.mode === "system") {
            applyThemeSettings(lastSavedThemeSettings);
          }
        });
      }

      elements.expenseDate.value = toDateKey(new Date());
      updateExpenseDateSummary();
      state.settings = loadBudgetSettings();
      state.expenses = loadExpenses();
      migrateReserveRemoval();
      renderQuickNotes();
      renderLastBackupTime();

      // V6.7：首页渲染放到首帧绘制之后执行，
      // 先让启动画面与 Logo 入场动画获得干净的起始帧（首帧只画启动层）。
      var homeRendered = false;
      function bootRenderHome() {
        if (homeRendered) return;
        homeRendered = true;
        render();
        // V6.9：渲染完成后即预提首页合成层（静态展示期间完成光栅化），
        // 使过渡动画开始后无层提升成本，帧率更稳定。
        var homeEl = document.getElementById("homePage");
        if (homeEl) {
          homeEl.style.willChange = "transform, opacity";
        }
        maybeStartSplashExit();
      }
      if (window.requestAnimationFrame) {
        window.requestAnimationFrame(function () {
          window.setTimeout(bootRenderHome, 0);
        });
      }
      // 兜底：rAF 被系统节流/暂停时也能完成首页初始化。
      window.setTimeout(bootRenderHome, 300);
      // V6.7：启动过渡 —— 图标稳定展示后缓慢缩小（100% -> 65%）并淡出，
      // 首页在同色深色背景上同步淡入显现，形成连续视觉过渡。
      // 动画开始条件：稳定停留时间到，且首页首屏渲染已完成（避免空壳显现）。
      var splashStableReached = false;
      var splashExitStarted = false;
      // V6.10: wait for the logo image decode before exit to avoid pop-in.
      var splashImageReady = false;

      function markSplashImageReady() {
        if (splashImageReady) {
          return;
        }
        splashImageReady = true;
        maybeStartSplashExit();
      }

      function maybeStartSplashExit() {
        if (splashExitStarted || !homeRendered || !splashStableReached || !splashImageReady) {
          return;
        }
        startSplashExit();
      }

      // V6.11：统一插帧时间轴 —— 图标缩放/淡出、启动层淡出与首页显现由同一帧循环
      // 驱动，所有属性逐帧插值且相位一致：即使某帧被丢弃，各元素仍保持同步，
      // 消除阶段错位造成的边缘割裂感；结束后同帧释放启动层。
      // 启动层退出：字标收拢淡出 + 首页同帧浮现 + 启动层整体淡出，
      // 三段由同一个 rAF 循环驱动，掉帧时各元素仍保持同相位。
      var splashSkipRequested = false;
      /* v2.1.1：冷启动与预览共用同一套 CSS keyframes。灵动轨迹为
       * 矢量 Z 单图层笔画绘出后加速放大冲出屏幕（1150ms），
       * 光晕扩散为三层光圈由中心扩散（840ms），经典淡入为
       * Logo 静止纯透明度淡入淡出（540ms），三者一眼可分。 */
      function startSplashExit() {
        splashExitStarted = true;
        var splash = document.getElementById("splashScreen");
        var splashStyle = (lastSavedThemeSettings && lastSavedThemeSettings.splashStyle) ||
          document.documentElement.getAttribute("data-splash") || "fade";
        var reduced = window.matchMedia &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!splash || splashStyle === "none" || reduced) {
          if (splash && splash.parentNode) splash.parentNode.removeChild(splash);
          syncThemeColor(document.documentElement.getAttribute("data-theme") || "light");
          return;
        }
        splash.classList.add("splash-style-" + splashStyle);
        var done = false;
        function finishSplash() {
          if (done) return;
          done = true;
          document.documentElement.classList.remove("splash-home-playing");
          if (splash.parentNode) splash.parentNode.removeChild(splash);
          syncThemeColor(document.documentElement.getAttribute("data-theme") || "light");
        }
        splash.__finishSplash = finishSplash;
        if (splashSkipRequested) {
          splash.classList.add("splash-skip");
          window.setTimeout(finishSplash, 160);
          return;
        }
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () {
            if (done) return;
            if (splashSkipRequested) {
              splash.classList.add("splash-skip");
              window.setTimeout(finishSplash, 160);
              return;
            }
            document.documentElement.classList.add("splash-home-playing");
            splash.classList.add("splash-playing");
          });
        });
        window.setTimeout(finishSplash, splashDuration(splashStyle, false) + 260);
      }

      /* 点击开屏可跳过：退出前点击直接进首页，退出中点击立即收尾 */
      var splashClickEl = document.getElementById("splashScreen");
      if (splashClickEl) {
        document.addEventListener("click", function () {
          if (!splashClickEl.isConnected) return;
          splashSkipRequested = true;
          if (!splashExitStarted) {
            splashStableReached = true;
            splashImageReady = true;
            startSplashExit();
          } else {
            splashClickEl.classList.add("splash-skip");
            document.documentElement.classList.remove("splash-home-playing");
            if (splashClickEl.__finishSplash) {
              window.setTimeout(splashClickEl.__finishSplash, 160);
            }
          }
        });
      }
      // 系统开启减少动态效果或选了「无开屏」时，不播放过渡，直接移除启动层。
      if ((window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
          document.documentElement.getAttribute("data-splash") === "none") {
        var splashFast = document.getElementById("splashScreen");
        if (splashFast && splashFast.parentNode) {
          splashFast.parentNode.removeChild(splashFast);
        }
        syncThemeColor(document.documentElement.getAttribute("data-theme") || "light");
      } else {
        // 仅等待与 PWA manifest 共用的启动图完成解码，避免图标闪烁。
        var splashImage = document.getElementById("splashLogo");
        if (splashImage && typeof splashImage.decode === "function" &&
            !(splashImage.complete && splashImage.naturalWidth > 0)) {
          splashImage.decode().then(markSplashImageReady).catch(markSplashImageReady);
        } else {
          markSplashImageReady();
        }
        window.setTimeout(markSplashImageReady, 1500);
        window.setTimeout(function () {
          splashStableReached = true;
          maybeStartSplashExit();
        }, SPLASH_CONFIG.stableMs);
        // 兜底：保证即使渲染状态异常也能进入首页。
        window.setTimeout(function () {
          splashStableReached = true;
          maybeStartSplashExit();
        }, SPLASH_CONFIG.stableMs + SPLASH_CONFIG.exitMs);
      }
    })();
  