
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
        dailyDining: 35,
        emergencyReserve: 0
      };
      var LEGACY_BUDGET_KEY = "collegeLifeBudgetV1";
      var BUDGET_SETTINGS_KEY = "collegeLifeBudgetSettingsV2";
      var EXPENSES_KEY = "collegeLifeExpensesV1";
      var THEME_KEY = "collegeLifeThemeV1";
      var REVIEW_KEY = "collegeLifeReviewHistoryV1";
      var LEGACY_SUMMARY_KEY = "collegeLifeSummaryV1";
      var FUND_LEDGER_KEY = "collegeLifeFundLedgerV1";
      /* 储蓄业务已删除（见 migrateSavingsRemoval）：旧储蓄流水在首次加载时
       * 从 fundLedger 剥离，原账本整体备份到 FUND_LEDGER_SAVINGS_BACKUP_KEY，
       * 迁移记录写到 SAVINGS_REMOVAL_KEY；应急储备流水全部保留。 */
      var FUND_LEDGER_SAVINGS_BACKUP_KEY = "collegeLifeFundLedgerV1BackupBeforeSavingsRemoval";
      var SAVINGS_REMOVAL_KEY = "collegeLifeSavingsRemovalV1";
      try {
        window.localStorage.removeItem(LEGACY_SUMMARY_KEY);
      } catch (error) {}
      var UNEXPECTED_CATEGORY = "应急支出";
      var LEGACY_EMERGENCY_CATEGORY = "意外支出";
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
      var CATEGORY_NAMES = Object.keys(CATEGORY_TREE);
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
      var CHART_COLORS = [
        "#2563eb", "#3b82f6", "#60a5fa", "#93c5fd",
        "#1d4ed8", "#0ea5e9", "#7dd3fc", "#38bdf8",
        "#6366f1", "#a5b4fc", "#818cf8"
      ];
      /* V6.8：深色主题下使用更高亮度的分类色，保证深色卡片上数据系列可区分；
       * 同一主题内各页面颜色保持一致（浅色模式仍使用 CHART_COLORS）。 */
      var CHART_COLORS_DARK = [
        "#42d6e8", "#60a5fa", "#34d399", "#fbbf24",
        "#f472b6", "#a78bfa", "#fb923c", "#4ade80",
        "#22d3ee", "#f87171", "#c4b5fd"
      ];
      function getChartColors() {
        return document.documentElement.getAttribute("data-theme") === "dark"
          ? CHART_COLORS_DARK
          : CHART_COLORS;
      }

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
        themeButtons: Array.prototype.slice.call(document.querySelectorAll("[data-theme]")),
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
        fundLedger: { version: 1, entries: [] },
        reserveSpendToken: "",
        selectedCategory: "",
        selectedSubcategory: "",
        theme: "system",
        pendingExpense: null,
        impulseTimer: null,
        budgetEditStart: null
      };

      /* ---------- 启动品牌展示配置：替换正式图标时只需改 HTML/CSS 占位内容与此处停留时长 ---------- */
      var SPLASH_CONFIG = {
        /* V7.0：启动过渡动画时间轴（稳定 -> 多层方框收敛 + 图标缩小 + 首页显现 -> 移除启动层）。 */
        stableMs: 120,
        /* rAF 主时间轴总时长 */
        shrinkMs: 1000,
        uiMs: 620,
        fadeMs: 640,
        /* 多层方框：单层收敛时长与逐层启动时间差 */
        frameMs: 700,
        frameGapMs: 70,
        /* 中央图标开始缩小与首页开始显现的时机/时长 */
        logoStartMs: 380,
        logoDurMs: 620,
        /* 启动层整体淡出（收尾阶段），结束点与总时长对齐 */
        slideStartMs: 640,
        slideDurMs: 360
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
          ),
          emergencyReserve: parseBudgetValue(
            parsed.emergencyReserve,
            DEFAULT_BUDGET_SETTINGS.emergencyReserve,
            true
          )
        };
      }

      function loadBudgetSettings() {
        var settings = Object.assign({}, DEFAULT_BUDGET_SETTINGS);

        try {
          var raw = window.localStorage.getItem(BUDGET_SETTINGS_KEY);
          if (raw !== null) {
            return parseBudgetSettings(raw);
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
          return settings;
        }

        return settings;
      }

      function saveBudgetSettings() {
        clearStatsCache();
        try {
          window.localStorage.setItem(BUDGET_SETTINGS_KEY, JSON.stringify(state.settings));
          return true;
        } catch (error) {
          showToast("浏览器存储不可用，本次修改只在当前页面有效");
          return false;
        }
      }

      function isValidDateKey(value) {
        return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
      }

      function isRealDateKey(value) {
        if (!isValidDateKey(value)) {
          return false;
        }
        var parts = value.split("-");
        var year = Number(parts[0]);
        var month = Number(parts[1]);
        var day = Number(parts[2]);
        var date = new Date(year, month - 1, day);
        return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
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

      function loadExpenses() {
        try {
          var parsed = JSON.parse(window.localStorage.getItem(EXPENSES_KEY) || "[]");
          if (!Array.isArray(parsed)) {
            return [];
          }

          // 对本地数据做一次清理，避免错误数据影响计算。
          return parsed
            .filter(function (item) {
              return item &&
                Number.isFinite(Number(item.amount)) &&
                Number(item.amount) > 0 &&
                typeof item.category === "string" &&
                isValidDateKey(item.date);
            })
            .map(function (item) {
              return {
                id: item.id || createId(),
                amount: roundMoney(Number(item.amount)),
                category: item.category,
                subcategory: typeof item.subcategory === "string" ? item.subcategory : "",
                satisfaction: typeof item.satisfaction === "string" ? item.satisfaction : "",
                date: item.date,
                note: typeof item.note === "string" ? item.note : "",
                createdAt: item.createdAt || "",
                funding: item.funding === "reserve" ? "reserve" : "living"
              };
            });
        } catch (error) {
          return [];
        }
      }

      function saveExpenses() {
        clearStatsCache();
        try {
          window.localStorage.setItem(EXPENSES_KEY, JSON.stringify(state.expenses));
          return true;
        } catch (error) {
          showToast("浏览器存储不可用，本次记录只在当前页面有效");
          return false;
        }
      }

      function emptyFundLedger() {
        return { version: 1, entries: [] };
      }

      /* ---------- 储蓄业务删除后的一次性数据迁移 ----------
       * 旧版 fundLedger 同时存应急储备与储蓄流水。迁移只剥离储蓄流水
       * （destination/source 为 "savings" 的条目），应急储备流水原样保留。
       * 迁移前把原始账本全文备份到 FUND_LEDGER_SAVINGS_BACKUP_KEY，并把
       * 迁移摘要（删除条数、涉及金额、净储蓄额）写到 SAVINGS_REMOVAL_KEY，
       * 失败时（写备份/写迁移记录抛错）返回未剥离的原始账本，不丢失数据。
       * 储蓄金额不转入应急储备、不转入生活费之外的任何去处：储蓄划转条目
       * 删除后，该笔生活费划转视为不存在，对应金额回到当月生活费可用余额
       * （settleFunds 只按剩余流水计算）；储蓄目标字段一并丢弃。
       * 旧储蓄目标调整历史（collegeLifeSavingsHistoryV1）随迁移清理。 */
      function migrateSavingsRemoval(raw, parsed) {
        try {
          var savingsEntries = parsed.entries.filter(function (entry) {
            return entry && (entry.destination === "savings" || entry.source === "savings");
          });
          if (savingsEntries.length === 0) {
            try { window.localStorage.removeItem("collegeLifeSavingsHistoryV1"); } catch (error) {}
            return { removed: 0, removedTotal: 0, netSavings: 0, backupWritten: false };
          }
          var removedTotal = 0;
          var netSavings = 0;
          savingsEntries.forEach(function (entry) {
            var amount = roundMoney(Number(entry.amount) || 0);
            removedTotal = roundMoney(removedTotal + amount);
            if (entry.destination === "savings") netSavings = roundMoney(netSavings + amount);
            if (entry.source === "savings") netSavings = roundMoney(netSavings - amount);
          });
          window.localStorage.setItem(FUND_LEDGER_SAVINGS_BACKUP_KEY, raw);
          var record = {
            version: 1,
            time: new Date().toISOString(),
            removedCount: savingsEntries.length,
            removedTotal: removedTotal,
            netSavingsRemoved: netSavings,
            note: "储蓄业务删除：剥离 destination/source 为 savings 的流水；应急储备流水全部保留；储蓄金额不转入应急储备。"
          };
          window.localStorage.setItem(SAVINGS_REMOVAL_KEY, JSON.stringify(record));
          try { window.localStorage.removeItem("collegeLifeSavingsHistoryV1"); } catch (error) {}
          return { removed: savingsEntries.length, removedTotal: removedTotal, netSavings: netSavings, backupWritten: true };
        } catch (error) {
          return null;
        }
      }

      function loadFundLedger() {
        try {
          var raw = window.localStorage.getItem(FUND_LEDGER_KEY);
          if (raw === null) {
            var created = emptyFundLedger();
            saveFundLedger(created);
            return created;
          }
          var parsed = JSON.parse(raw);
          if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.entries)) {
            return emptyFundLedger();
          }
          var migration = migrateSavingsRemoval(raw, parsed);
          var keptEntries = migration === null
            ? parsed.entries
            : parsed.entries.filter(function (entry) {
              return entry && entry.destination !== "savings" && entry.source !== "savings";
            });
          return {
            version: 1,
            entries: keptEntries.filter(function (entry) {
              return entry && Number.isFinite(Number(entry.amount)) && Number(entry.amount) > 0 && typeof entry.type === "string";
            }).map(function (entry) {
              return {
                id: entry.id || createId(),
                amount: roundMoney(Number(entry.amount)),
                type: entry.type,
                source: typeof entry.source === "string" ? entry.source : "",
                destination: typeof entry.destination === "string" ? entry.destination : "",
                expenseId: typeof entry.expenseId === "string" ? entry.expenseId : "",
                reverses: typeof entry.reverses === "string" ? entry.reverses : "",
                clientToken: typeof entry.clientToken === "string" ? entry.clientToken : "",
                date: isValidDateKey(entry.date) ? entry.date : toDateKey(new Date()),
                note: typeof entry.note === "string" ? entry.note : "",
                createdAt: entry.createdAt || "",
                reserveAfter: roundMoney(Number(entry.reserveAfter) || 0)
              };
            })
          };
        } catch (error) {
          return emptyFundLedger();
        }
      }

      function saveFundLedger(ledger) {
        try {
          window.localStorage.setItem(FUND_LEDGER_KEY, JSON.stringify(ledger || state.fundLedger));
          return true;
        } catch (error) {
          showToast("浏览器存储不可用，本次资金变动只在当前页面有效");
          return false;
        }
      }

      /* 储蓄删除迁移的落盘步骤：先备份+写迁移记录（migrateSavingsRemoval 内
       * 完成），成功后再把剥离后的账本写回；任一步失败都不动原始账本，
       * 下次启动重试。loadFundLedger 本身也会在内存层面过滤储蓄流水兜底。 */
      function runSavingsRemovalMigration() {
        try {
          var raw = window.localStorage.getItem(FUND_LEDGER_KEY);
          if (raw === null) return;
          var parsed = JSON.parse(raw);
          if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.entries)) return;
          var result = migrateSavingsRemoval(raw, parsed);
          if (!result || result.removed === 0) return;
          var cleaned = {
            version: 1,
            entries: parsed.entries.filter(function (entry) {
              return entry && entry.destination !== "savings" && entry.source !== "savings";
            })
          };
          window.localStorage.setItem(FUND_LEDGER_KEY, JSON.stringify(cleaned));
        } catch (error) {}
      }

      function fundDelta(entry) {
        var amount = roundMoney(entry.amount);
        var reserve = 0;
        var ordinary = 0;
        if (entry.type === "存入" && entry.destination === "reserve" && entry.source === "external") {
          reserve += amount;
        } else if (entry.type === "资金划转" && entry.source === "living" && entry.destination === "reserve") {
          reserve += amount;
          ordinary -= amount;
        } else if (entry.type === "取出" && entry.source === "reserve" && entry.destination === "living") {
          reserve -= amount;
          ordinary += amount;
        } else if (entry.type === "用于应急消费" && entry.source === "reserve") {
          reserve -= amount;
        } else if (entry.type === "历史数据调整" && entry.destination === "reserve") {
          reserve += amount;
        }
        return { reserve: reserve, ordinary: ordinary };
      }

      function settleFunds(now) {
        var monthKey = toMonthKey(now || new Date());
        var reserve = 0;
        var monthOrdinary = 0;
        var deposited = 0;
        var withdrawn = 0;
        state.fundLedger.entries.forEach(function (entry) {
          var delta = fundDelta(entry);
          reserve = roundMoney(reserve + delta.reserve);
          if (String(entry.date).indexOf(monthKey) === 0) {
            monthOrdinary = roundMoney(monthOrdinary + delta.ordinary);
          }
          if ((entry.type === "存入" || (entry.type === "资金划转" && entry.destination === "reserve")) && delta.reserve > 0) {
            deposited = roundMoney(deposited + delta.reserve);
          }
          if (entry.type === "取出" && entry.source === "reserve") {
            withdrawn = roundMoney(withdrawn + entry.amount);
          }
        });
        var monthExpenses = state.expenses.filter(function (item) {
          return isCountableExpense(item) && item.date.indexOf(monthKey) === 0;
        });
        var ordinarySpent = sumExpenses(monthExpenses.filter(function (item) {
          return item.funding !== "reserve";
        }));
        var reserveSpent = sumExpenses(monthExpenses.filter(function (item) {
          return item.funding === "reserve";
        }));
        var ordinaryAvailable = roundMoney(state.settings.living + monthOrdinary - ordinarySpent);
        return {
          reserveBalance: reserve,
          deposited: deposited,
          withdrawn: withdrawn,
          monthSpent: sumExpenses(monthExpenses),
          ordinarySpent: ordinarySpent,
          reserveSpent: reserveSpent,
          monthOrdinaryTransfers: monthOrdinary,
          ordinaryAvailable: ordinaryAvailable
        };
      }

      function clearStatsCache() {
        statsCache = null;
        statsCacheActive = false;
        if (statsCacheTimer) {
          window.clearTimeout(statsCacheTimer);
          statsCacheTimer = null;
        }
      }

      function postFundEntry(draft) {
        var amount = roundMoney(draft.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
          showToast("请输入大于 0 的金额");
          return false;
        }
        if (draft.clientToken && state.fundLedger.entries.some(function (entry) {
          return entry.clientToken && entry.clientToken === draft.clientToken;
        })) {
          showToast("这笔资金变动已经入账");
          return false;
        }
        if (draft.expenseId && state.fundLedger.entries.some(function (entry) {
          return entry.expenseId === draft.expenseId && entry.type === draft.type;
        })) {
          showToast("这笔消费已经关联过储备流水");
          return false;
        }
        var probe = {
          amount: amount,
          type: draft.type,
          source: draft.source || "",
          destination: draft.destination || "",
          date: draft.date || toDateKey(new Date())
        };
        var before = settleFunds(new Date());
        var delta = fundDelta(probe);
        var nextReserve = roundMoney(before.reserveBalance + delta.reserve);
        var nextOrdinary = roundMoney(before.ordinaryAvailable + delta.ordinary);
        if (nextReserve < 0 || nextOrdinary < 0) {
          showToast("余额不足，没有记入流水");
          return false;
        }
        var entry = {
          id: createId(),
          amount: amount,
          type: draft.type,
          source: probe.source,
          destination: probe.destination,
          expenseId: draft.expenseId || "",
          reverses: draft.reverses || "",
          clientToken: draft.clientToken || "",
          date: probe.date,
          note: typeof draft.note === "string" ? draft.note.trim().slice(0, 50) : "",
          createdAt: new Date().toISOString(),
          reserveAfter: nextReserve
        };
        state.fundLedger.entries.push(entry);
        if (!saveFundLedger(state.fundLedger)) {
          state.fundLedger.entries.pop();
          return false;
        }
        clearStatsCache();
        return true;
      }

      function reverseReserveSpend(expense) {
        var linked = state.fundLedger.entries.filter(function (entry) {
          return entry.expenseId === expense.id && entry.type === "用于应急消费";
        })[0];
        if (!linked) {
          return;
        }
        if (state.fundLedger.entries.some(function (entry) { return entry.reverses === linked.id; })) {
          return;
        }
        postFundEntry({
          amount: expense.amount,
          type: "历史数据调整",
          source: "expense",
          destination: "reserve",
          expenseId: expense.id,
          reverses: linked.id,
          note: "删除应急消费后冲回储备",
          date: toDateKey(new Date())
        });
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

        // 可支配资金 = 本月生活费 + 本月实际划转净额 - 由生活费支付的消费。
        // 分类预算、储备目标都不预先扣除。储备支付的消费不重复扣生活费。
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
          reserveBalance: books.reserveBalance,
          ordinarySpent: books.ordinarySpent,
          reserveSpent: books.reserveSpent
        };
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
        setValue("disposableRemaining", (data.remaining < 0 ? "-¥" : "¥") + formatMoney(data.remaining));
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
        if (state.settings.emergencyReserve > 0) {
          parts.push({ label: "应急储备相对目标", score: Math.max(0, Math.min(1, data.reserveBalance / state.settings.emergencyReserve)) });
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
          return "<div><span>" + item.label + "</span><strong>" + Math.round(item.score * 100) + "</strong></div>";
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
        try {
          var parsed = JSON.parse(window.localStorage.getItem(REVIEW_KEY) || "[]");
          return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
          return [];
        }
      }

      function saveReviewHistory(history) {
        try {
          window.localStorage.setItem(REVIEW_KEY, JSON.stringify(history));
        } catch (error) {
          // 复盘记录写入失败时忽略，不影响主流程。
        }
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
          "<div><span>最高分类</span><strong>" + (statistics.highestCategory ? statistics.highestCategory.category : "暂无") + "</strong></div>";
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
          saveReviewHistory(history);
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
          saveReviewHistory(history);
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

      function applyTheme(theme) {
        state.theme = theme;
        var resolved = theme;
        if (theme === "system") {
          resolved = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        }
        document.documentElement.setAttribute("data-theme", resolved);
        document.querySelectorAll("[data-theme]").forEach(function (button) {
          button.classList.toggle("active", button.getAttribute("data-theme") === theme);
        });
        // 主题切换后重绘统计图表，保持图表与主题一致。
        if (elements.statsPage && elements.statsPage.classList.contains("active")) {
          renderStats();
        }
      }

      function loadThemeSetting() {
        try {
          var saved = window.localStorage.getItem(THEME_KEY);
          return ["light", "dark", "system"].indexOf(saved) !== -1 ? saved : "system";
        } catch (error) {
          return "system";
        }
      }

      function saveThemeSetting(theme) {
        state.theme = theme;
        try {
          window.localStorage.setItem(THEME_KEY, theme);
        } catch (error) {
          // 主题保存失败时不阻断使用。
        }
        applyTheme(theme);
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
        state.expenses.push(expense);
        saveExpenses();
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
        state.pendingExpense.note = document.getElementById("detailNoteInput").value.trim().slice(0, 50);
        saveExpenses();
        closeExpenseDetail();
        render();
        showToast("备注已保存");
      }

      function getStorageBackupData() {
        var data = {};
        try {
          Object.keys(window.localStorage).forEach(function (key) {
            if (key.indexOf("collegeLife") === 0) {
              data[key] = window.localStorage.getItem(key);
            }
          });
        } catch (error) {
          // 忽略读取失败，导出已读取内容。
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
        try {
          element.textContent = "最近备份时间：" + formatBackupTime(window.localStorage.getItem("collegeLifeLastBackupV1"));
        } catch (error) {
          element.textContent = "最近备份时间：暂无";
        }
      }

      function exportBackup() {
        var exportedAt = new Date().toISOString();
        var backup = {
          app: "大学生生活费管家",
          version: 1,
          exportedAt: exportedAt,
          data: getStorageBackupData(),
          derived: {
            monthlyKeyword: getMonthlyKeyword(),
            monthlySummary: getMonthlySummary(),
            streak: calculateStreak(),
            date: exportedAt
          }
        };
        var blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
        var url = URL.createObjectURL(blob);
        var link = document.createElement("a");
        link.href = url;
        link.download = "life-manager-backup.json";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        try {
          window.localStorage.setItem("collegeLifeLastBackupV1", exportedAt);
        } catch (error) {
          // 文件名已生成，时间记录失败不阻断。
        }
        renderLastBackupTime();
        showToast("备份文件已生成");
      }

      function restoreBackupFile(file) {
        if (!file) {
          return;
        }
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var backup = JSON.parse(reader.result);
            if (!backup || !backup.data || typeof backup.data !== "object") {
              throw new Error("invalid backup");
            }
            if (!window.confirm("恢复备份将覆盖当前数据\n是否继续？")) {
              return;
            }
            Object.keys(window.localStorage).forEach(function (key) {
              if (key.indexOf("collegeLife") === 0) {
                window.localStorage.removeItem(key);
              }
            });
            Object.keys(backup.data).forEach(function (key) {
              if (key !== LEGACY_SUMMARY_KEY && typeof backup.data[key] === "string") {
                window.localStorage.setItem(key, backup.data[key]);
              }
            });
            showToast("备份已恢复，正在刷新");
            window.setTimeout(function () { window.location.reload(); }, 600);
          } catch (error) {
            showToast("备份文件无效，无法恢复");
          }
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
        try {
          var value = Object.assign({}, analysis, {
            version: 2,
            monthKey: toMonthKey(new Date()),
            generatedAt: new Date().toISOString()
          });
          window.localStorage.setItem(BUDGET_ANALYSIS_KEY, JSON.stringify(value));
        } catch (error) {}
      }
      function getBudgetAnalysis() {
        try {
          var parsed = JSON.parse(window.localStorage.getItem(BUDGET_ANALYSIS_KEY) || "null");
          if (parsed && parsed.version === 2 && parsed.monthKey === toMonthKey(new Date()) && Array.isArray(parsed.suggestions)) return parsed;
        } catch (error) { return null; }
        return null;
      }
      function getBudgetHistory() {
        try { var parsed = JSON.parse(window.localStorage.getItem(BUDGET_HISTORY_KEY) || "[]"); return Array.isArray(parsed) ? parsed : []; } catch (error) { return []; }
      }
      function saveBudgetHistory(history) { try { window.localStorage.setItem(BUDGET_HISTORY_KEY, JSON.stringify(history)); } catch (error) {} }

      function renderBudgetAssistant() {
        var list = document.getElementById("budgetSuggestions");
        var historyList = document.getElementById("budgetHistoryList");
        var timeElement = document.getElementById("budgetAnalysisTime");
        var basisElement = document.getElementById("budgetAssistantBasis");
        if (!list || !historyList) return;
        var analysis = getBudgetAnalysis();
        if (!analysis) { saveBudgetAnalysis(generateBudgetSuggestions()); analysis = getBudgetAnalysis(); }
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
        saveBudgetSettings();
        var history = getBudgetHistory();
        history.push({ time: new Date().toISOString(), key: key, label: suggestion.label, before: current, after: suggestion.suggested, reason: suggestion.reason });
        saveBudgetHistory(history);
        suggestion.applied = true;
        saveBudgetAnalysis(analysis);
        render(); renderBudgetAssistant(); showToast(suggestion.label + "已调整为 ¥" + formatMoney(suggestion.suggested));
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
        elements.todayAmount.textContent = todayIsNegative
          ? "-¥" + formatMoney(data.todayAvailable)
          : "¥" + formatMoney(data.todayAvailable);
        elements.suggestedAmount.textContent = "¥" + suggestedAmount;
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

      function getUnexpectedWarning(usageRate) {
        if (usageRate >= 100) {
          return { className: "red", text: "⚠ 已超出应急支出预算" };
        }
        if (usageRate >= 85) {
          return { className: "orange", text: "⚠ 应急支出预算紧张" };
        }
        if (usageRate >= 70) {
          return { className: "yellow", text: "⚠ 本月应急支出较高" };
        }
        return null;
      }

      /* 统计缓存：同宏任务内多次调用复用结果，任务结束自动失效，保证数据变更后准确。 */
      var statsCache = null;
      var statsCacheActive = false;
      var statsCacheTimer = null;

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
          reserveBalance: books.reserveBalance,
          ordinarySpent: books.ordinarySpent,
          reserveSpent: books.reserveSpent,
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

        var dailyMap = {};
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
        var gridColor = "rgba(127,140,160,0.25)";
        var textColor = "#64748b";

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
          var labelDate = p.data.date.slice(5);
          svg += '<circle class="chart-point" cx="' + p.x + '" cy="' + p.y + '" r="3.5" fill="' + strokeColor + '" data-date="' + p.data.date + '" data-amount="' + p.data.amount + '" data-count="' + p.data.count + '">';
          svg += '<title>' + p.data.date + ' ¥' + formatMoney(p.data.amount) + ' · ' + p.data.count + '笔</title>';
          svg += '</circle>';
        });

        var stepX = n > 6 ? Math.floor(n / 5) : 1;
        points.forEach(function (p, i) {
          if (i % stepX === 0 || i === n - 1) {
            var labelDate = p.data.date.slice(5);
            svg += '<text x="' + p.x + '" y="' + (h - 5) + '" font-size="9" fill="' + textColor + '" text-anchor="middle">' + labelDate + '</text>';
          }
        });

        svg += '</svg></div>';
        return svg;
      }

      function buildDonutSVG(perCategory) {
        var donutDark = document.documentElement.getAttribute("data-theme") === "dark";
        var donutLabelColor = donutDark ? "#94a3b8" : "#64748b";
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
          svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="' + strokeW + '" stroke-dasharray="' + dashArray + '" stroke-dashoffset="' + dashOffset + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>';
          accum += ratio;
        });

        svg += '<text x="' + cx + '" y="' + (cy - 4) + '" font-size="12" fill="' + donutLabelColor + '" text-anchor="middle">合计</text>';
        svg += '<text x="' + cx + '" y="' + (cy + 14) + '" font-size="14" font-weight="bold" fill="' + donutTotalColor + '" text-anchor="middle">¥' + formatMoney(totalAmount) + '</text>';
        svg += '</svg></div>';

        var legendHtml = '<div class="period-metrics">';
        active.forEach(function (c) {
          var col = catColors[c.category] || "#8b7cf6";
          legendHtml += '<div style="border-left: 4px solid ' + col + ';"><span>' + c.category + ' (' + formatPercent(c.percent) + ')</span><strong>¥' + formatMoney(c.amount) + ' (' + c.count + '笔)</strong></div>';
        });
        legendHtml += '</div>';

        return { svg: svg, legendHtml: legendHtml };
      }

      function renderPeriodTable(container, stats) {
        if (!container) return;
        var series = stats.dailySeries.slice().reverse();
        var html = '<div class="stat-table-wrap"><table class="stat-table"><thead><tr><th>日期</th><th>笔数</th><th>金额</th><th>主要分类</th></tr></thead><tbody>';
        series.forEach(function (row) {
          html += '<tr><td>' + row.date + '</td><td>' + row.count + '</td><td>¥' + formatMoney(row.amount) + '</td><td>' + row.topCategory + '</td></tr>';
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
  var total = 0;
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
  var recordedCount = 0;

  days.forEach(function (d) {
    var data = dayMap[d.date];
    d.amount = roundMoney(data.amount);
    d.count = data.count;
    d.items = data.items;
    
    if (d.count > 0) {
      recordedDays += 1;
      recordedCount += 1;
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
      tableHtml += '<tr><td>' + d.date + '</td><td>' + d.count + '</td><td>¥' + formatMoney(d.amount) + '</td><td>' + d.topCategory + '</td></tr>';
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

        var monthItems = getMonthExpenses(now);
        var monthSpent = books.monthSpent;
        var ordinarySpent = books.ordinarySpent;
        var reserveSpent = books.reserveSpent;

        var modelA_daily = elapsedDays > 0 ? roundMoney(ordinarySpent / elapsedDays) : 0;
        var last7StartKey = toDateKey(shiftLocalDate(now, -6));
        var todayKey = toDateKey(now);
        var last7Items = expensesBetween(last7StartKey, todayKey).filter(function (item) {
          return item.funding !== "reserve";
        });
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
          reserveSpent: roundMoney(reserveSpent),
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

      function recordForecastSnapshot(forecast, now) {
        try {
          var historyKey = "collegeLifeForecastHistoryV1";
          var raw = window.localStorage.getItem(historyKey);
          var list = [];
          try {
            list = JSON.parse(raw);
          } catch (e) {
            list = [];
          }
          if (!Array.isArray(list)) {
            list = [];
          }
          var todayKey = toDateKey(now);
          var monthKey = toMonthKey(now);
          var snapshot = {
            date: todayKey,
            monthKey: monthKey,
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
            list[foundIndex] = snapshot;
          } else {
            list.push(snapshot);
          }
          window.localStorage.setItem(historyKey, JSON.stringify(list));
        } catch (err) {
          // ignore storage failure
        }
      }

      function evaluateLastMonthForecast(now) {
        try {
          var historyKey = "collegeLifeForecastHistoryV1";
          var raw = window.localStorage.getItem(historyKey);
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
          var actualOrdinary = sumExpenses(monthItems.filter(function (item) {
            return item.funding !== "reserve";
          }));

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

        var html = "";
        html += '<div class="forecast-grid">';

        html += '<div class="forecast-item"><span class="forecast-label">本月已消费（全部口径）</span><strong class="forecast-value">¥' + formatMoney(forecast.monthSpent) + '</strong></div>';
        html += '<div class="forecast-item"><span class="forecast-label">其中应急储备支付</span><strong class="forecast-value">¥' + formatMoney(forecast.reserveSpent) + '</strong></div>';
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
        html += '<p class="forecast-note" style="margin-top: 8px; color: var(--muted); font-size: 13px;">预测为普通生活费口径：应急储备支付的消费另计，不重复扣生活费；资金划转与预算调整不算消费。</p>';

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
            tableHtml += '<td>' + evalResult.monthKey + '</td>';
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
      }

      function renderPeriodAnalysis() {
        var now = new Date();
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

        var coverage = stats.calendarDays > 0 ? Math.round(stats.recordedDays / stats.calendarDays * 1000) / 10 : 0;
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
        renderPeriodAnalysis();
        renderLast20Days();
        renderMonthForecast();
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
        var reservePage = document.getElementById("reservePage");
        if (reservePage && reservePage.classList.contains("active")) {
          renderReservePage();
        }
      }

      /* ---------- 页面切换 ---------- */
      function renderReservePage() {
        var books = settleFunds(new Date());
        var target = state.settings.emergencyReserve;
        var setText = function (id, value) {
          var element = document.getElementById(id);
          if (element) element.textContent = value;
        };
        setText("reserveBalance", (books.reserveBalance < 0 ? "-¥" : "¥") + formatMoney(books.reserveBalance));
        setText("reserveTarget", "¥" + formatMoney(target));
        setText("reserveDeposited", "¥" + formatMoney(books.deposited));
        setText("reserveWithdrawn", "¥" + formatMoney(books.withdrawn));
        setText("reserveProgress", target > 0 ? formatPercent(books.reserveBalance / target * 100) : "尚未设置目标");
        var notice = document.getElementById("reserveNotice");
        if (notice) {
          if (target > 0 && books.reserveBalance < target) {
            notice.textContent = "储备还低于目标。有余力时可以再存入，目标本身不是余额。";
          } else if (target > 0) {
            notice.textContent = "储备已达到目标。目标调整不会改变这笔余额。";
          } else {
            notice.textContent = "还没有储备目标。已保存的旧目标也不会自动变成余额。";
          }
        }
        var filter = document.getElementById("reserveFilter");
        var selected = filter ? filter.value : "";
        var list = document.getElementById("reserveLedger");
        if (!list) return;
        list.textContent = "";
        var rows = state.fundLedger.entries.filter(function (entry) {
          return !selected || entry.type === selected;
        });
        if (rows.length === 0) {
          var empty = document.createElement("p");
          empty.className = "empty-records";
          empty.textContent = "还没有资金流水";
          list.appendChild(empty);
          return;
        }
        rows.slice().reverse().forEach(function (entry) {
          var item = document.createElement("div");
          item.className = "history-item";
          item.setAttribute("data-ledger-id", entry.id);
          var title = document.createElement("strong");
          title.textContent = entry.type + " ¥" + formatMoney(entry.amount);
          var detail = document.createElement("p");
          detail.textContent = entry.date + " · " + (entry.source || "未标明") + " → " + (entry.destination || "未标明") + " · 储备余额 ¥" + formatMoney(entry.reserveAfter);
          item.appendChild(title);
          item.appendChild(detail);
          if (entry.note || entry.expenseId) {
            var note = document.createElement("p");
            note.textContent = (entry.note || "") + (entry.expenseId ? " · 账目 " + entry.expenseId : "");
            item.appendChild(note);
          }
          list.appendChild(item);
        });
      }

      function readMoneyInput(id) {
        var element = document.getElementById(id);
        var value = element ? Number(element.value) : NaN;
        return Number.isFinite(value) ? roundMoney(value) : 0;
      }

      function setupReservePage() {
        var subcategory = document.getElementById("reserveSpendSubcategory");
        if (subcategory && subcategory.options.length === 0) {
          (CATEGORY_TREE[UNEXPECTED_CATEGORY] || []).forEach(function (name) {
            var option = document.createElement("option");
            option.value = name;
            option.textContent = name;
            subcategory.appendChild(option);
          });
        }
        var depositForm = document.getElementById("reserveDepositForm");
        if (depositForm) {
          depositForm.addEventListener("submit", function (event) {
            event.preventDefault();
            if (postFundEntry({
              amount: readMoneyInput("reserveDepositAmount"),
              type: "存入",
              source: "external",
              destination: "reserve",
              note: document.getElementById("reserveDepositNote").value
            })) {
              depositForm.reset();
              render();
              showToast("已存入应急储备");
            }
          });
        }
        var transferForm = document.getElementById("reserveTransferForm");
        if (transferForm) {
          transferForm.addEventListener("submit", function (event) {
            event.preventDefault();
            if (postFundEntry({
              amount: readMoneyInput("reserveTransferAmount"),
              type: "资金划转",
              source: "living",
              destination: "reserve",
              note: "生活费划入应急储备"
            })) {
              transferForm.reset();
              render();
              showToast("已从生活费划入储备");
            }
          });
        }
        var withdrawForm = document.getElementById("reserveWithdrawForm");
        if (withdrawForm) {
          withdrawForm.addEventListener("submit", function (event) {
            event.preventDefault();
            if (postFundEntry({
              amount: readMoneyInput("reserveWithdrawAmount"),
              type: "取出",
              source: "reserve",
              destination: "living",
              note: "储备转回生活费"
            })) {
              withdrawForm.reset();
              render();
              showToast("已转回生活费");
            }
          });
        }
        var spendForm = document.getElementById("reserveSpendForm");
        if (spendForm) {
          ["reserveSpendAmount", "reserveSpendNote", "reserveSpendSubcategory"].forEach(function (id) {
            var field = document.getElementById(id);
            if (field) {
              field.addEventListener("input", function () {
                state.reserveSpendToken = "";
              });
            }
          });
          spendForm.addEventListener("submit", function (event) {
            event.preventDefault();
            var amount = readMoneyInput("reserveSpendAmount");
            if (!state.reserveSpendToken) {
              state.reserveSpendToken = createId();
            }
            var token = state.reserveSpendToken;
            if (state.fundLedger.entries.some(function (entry) { return entry.clientToken === token; })) {
              showToast("这笔资金变动已经入账");
              return;
            }
            var expenseId = createId();
            if (!postFundEntry({
              amount: amount,
              type: "用于应急消费",
              source: "reserve",
              destination: "expense",
              expenseId: expenseId,
              clientToken: token,
              note: document.getElementById("reserveSpendNote").value
            })) {
              return;
            }
            state.expenses.push({
              id: expenseId,
              amount: amount,
              category: UNEXPECTED_CATEGORY,
              subcategory: document.getElementById("reserveSpendSubcategory").value,
              satisfaction: "",
              date: toDateKey(new Date()),
              note: document.getElementById("reserveSpendNote").value.trim().slice(0, 50),
              createdAt: new Date().toISOString(),
              funding: "reserve"
            });
            if (!saveExpenses()) {
              state.expenses.pop();
              state.fundLedger.entries = state.fundLedger.entries.filter(function (entry) {
                return entry.expenseId !== expenseId;
              });
              saveFundLedger(state.fundLedger);
              return;
            }
            spendForm.reset();
            state.reserveSpendToken = token;
            clearStatsCache();
            render();
            showToast("已用储备支付应急消费");
          });
        }
        var filter = document.getElementById("reserveFilter");
        if (filter) filter.addEventListener("change", renderReservePage);
        var openButton = document.getElementById("openReserveButton");
        if (openButton) openButton.addEventListener("click", function () { openPage("reservePage"); });
        var backButton = document.getElementById("backFromReserveButton");
        if (backButton) backButton.addEventListener("click", function () { openPage("homePage"); });
      }

      function openPage(pageId) {
        elements.pages.forEach(function (page) {
          page.classList.toggle("active", page.id === pageId);
        });

        var parentPageId = pageId === "insightPage" ? "statsPage"
          : (pageId === "budgetAssistantPage" ? "budgetPage"
          : (pageId === "reservePage" ? "homePage" : pageId));
        elements.navButtons.forEach(function (button) {
          var isActive = button.getAttribute("data-page") === parentPageId;
          button.classList.toggle("active", isActive);
          if (isActive) {
            button.setAttribute("aria-current", "page");
          } else {
            button.removeAttribute("aria-current");
          }
        });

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
        } else if (pageId === "reservePage") {
          renderReservePage();
        }

        window.scrollTo(0, 0);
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

        var amount = Number(elements.amountInput.value);
        if (!Number.isFinite(amount) || amount <= 0) {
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
          createdAt: now.toISOString(),
          funding: "living"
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

          var removed = state.expenses.filter(function (item) {
            return item.id === expenseId;
          })[0];
          if (removed && removed.funding === "reserve") {
            reverseReserveSpend(removed);
          }
          state.expenses = state.expenses.filter(function (item) {
            return item.id !== expenseId;
          });

          saveExpenses();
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

        if (input.value.trim() === "" || !Number.isFinite(value) || value < minimum) {
          return null;
        }

        return roundMoney(value);
      }

      function handleBudgetInput(event) {
        var input = event.target;
        var settingKey = input.getAttribute("data-setting");
        var value = getBudgetInputValue(input);

        if (!settingKey || value === null) {
          return;
        }

        state.settings[settingKey] = value;
        if (budgetSaveTimer) {
          window.clearTimeout(budgetSaveTimer);
        }
        budgetSaveTimer = window.setTimeout(function () {
          budgetSaveTimer = null;
          saveBudgetSettings();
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
          input.value = formatMoney(state.settings[settingKey]);
          showToast("请输入有效的预算金额");
          return;
        }

        var before = state.settings[settingKey];
        state.settings[settingKey] = value;
        saveBudgetSettings();

        var startValue = state.budgetEditStart && state.budgetEditStart[settingKey];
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
          saveBudgetHistory(history);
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
          dailyDining: "每日餐饮预算",
          emergencyReserve: "应急储备目标"
        };
        return labels[key] || key;
      }

      /* ---------- PWA：注册独立 Service Worker ---------- */
      function registerServiceWorker() {
        if (!("serviceWorker" in navigator) || window.location.protocol === "file:") {
          return;
        }

        if (typeof navigator.serviceWorker.addEventListener === "function") {
          var refreshing = false;
          navigator.serviceWorker.addEventListener("controllerchange", function () {
            if (refreshing) {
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
            deferredInstallPrompt.prompt();
            deferredInstallPrompt.userChoice.then(function () {
              deferredInstallPrompt = null;
              elements.installButton.style.display = "none";
            });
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
      if (analyzeBudgetButton) analyzeBudgetButton.addEventListener("click", function () { saveBudgetAnalysis(generateBudgetSuggestions()); renderBudgetAssistant(); showToast("预算分析已更新"); });
      if (budgetSuggestions) budgetSuggestions.addEventListener("click", function (event) { var button = event.target.closest("[data-apply-key]"); if (button) applyBudgetSuggestion(button.getAttribute("data-apply-key")); });

      elements.satisfactionButtons.forEach(function (button) {
        button.addEventListener("click", function () {
          if (!state.pendingExpense) {
            return;
          }
          var expense = state.expenses.filter(function (item) {
            return item.id === state.pendingExpense.id;
          })[0];
          if (expense) {
            expense.satisfaction = button.getAttribute("data-satisfaction");
            saveExpenses();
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
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) {
          render();
        }
      });

      // 每分钟对比日期，仅在跨天时重载数据并渲染，避免无效的全量刷新。
      var lastRenderDayKey = toDateKey(new Date());
      window.setInterval(function () {
        var todayKey = toDateKey(new Date());
        if (todayKey !== lastRenderDayKey) {
          lastRenderDayKey = todayKey;
          clearStatsCache();
          state.settings = loadBudgetSettings();
          state.expenses = loadExpenses();
          state.fundLedger = loadFundLedger();
          render();
        }
      }, 60000);

      // 如果同一浏览器打开了多个页面，保持数据同步。
      window.addEventListener("storage", function () {
        clearStatsCache();
        state.settings = loadBudgetSettings();
        state.expenses = loadExpenses();
        state.fundLedger = loadFundLedger();
        render();
      });

      // 窗口尺寸变化时防抖重绘图表，避免连续 resize 触发重复统计。
      var statsResizeTimer = null;
      window.addEventListener("resize", function () {
        if (statsResizeTimer) {
          window.clearTimeout(statsResizeTimer);
        }
        statsResizeTimer = window.setTimeout(renderStats, 120);
      });

      registerServiceWorker();
      setupInstallPrompt();
      setupRecordedDaySection();
      setupRecentRecordsSection();
      setupStatsAnalysis();

      applyTheme(loadThemeSetting());
      if (window.matchMedia) {
        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
          if (state.theme === "system") {
            applyTheme("system");
          }
        });
      }

      elements.expenseDate.value = toDateKey(new Date());
      updateExpenseDateSummary();
      state.settings = loadBudgetSettings();
      state.expenses = loadExpenses();
      runSavingsRemovalMigration();
      state.fundLedger = loadFundLedger();
      setupReservePage();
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

      // 先在同源 Canvas 中去掉图标自带的深紫色底版，再允许启动动画开始。
      // 不依赖 SVG filter（部分移动端 WebView 对外部 IMG 的 SVG filter 支持不一致）。
      function prepareSplashLogo(image) {
        if (!image) {
          markSplashImageReady();
          return;
        }

        var completed = false;
        var prepareTimeout = window.setTimeout(function () {
          // 处理失败时隐藏原始方形底版，优先保证背景连续。
          finish(false);
        }, 1800);

        function finish(showLogo) {
          if (completed) {
            return;
          }
          completed = true;
          window.clearTimeout(prepareTimeout);
          if (showLogo) {
            image.classList.add("is-ready");
          } else {
            image.style.display = "none";
          }
          markSplashImageReady();
        }

        function median(values) {
          values.sort(function (a, b) { return a - b; });
          var middle = Math.floor(values.length / 2);
          return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
        }

        function clampByte(value) {
          return Math.max(0, Math.min(255, Math.round(value)));
        }

        function processImage() {
          if (completed) {
            return;
          }
          var width = image.naturalWidth;
          var height = image.naturalHeight;
          if (!width || !height) {
            finish(false);
            return;
          }

          try {
            var canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            var context = canvas.getContext("2d", { willReadFrequently: true });
            if (!context) {
              finish(false);
              return;
            }

            context.drawImage(image, 0, 0, width, height);
            var imageData = context.getImageData(0, 0, width, height);
            var pixels = imageData.data;
            var channels = [[], [], []];
            var sampleColors = [];
            var step = Math.max(1, Math.floor(Math.min(width, height) / 128));
            var x1 = Math.floor(width * 0.08);
            var x2 = Math.ceil(width * 0.22);
            var y1 = Math.floor(height * 0.08);
            var y2 = Math.ceil(height * 0.22);
            var cornerPatches = [
              [x1, y1, x2, y2],
              [width - x2, y1, width - x1, y2],
              [x1, height - y2, x2, height - y1],
              [width - x2, height - y2, width - x1, height - y1]
            ];

            // 四角均避开 Logo 主体；只取不透明暗色像素估算底版颜色。
            cornerPatches.forEach(function (patch) {
              for (var y = patch[1]; y < patch[3]; y += step) {
                for (var x = patch[0]; x < patch[2]; x += step) {
                  var offset = (y * width + x) * 4;
                  var red = pixels[offset];
                  var green = pixels[offset + 1];
                  var blue = pixels[offset + 2];
                  if (pixels[offset + 3] > 240 && Math.max(red, green, blue) < 112) {
                    channels[0].push(red);
                    channels[1].push(green);
                    channels[2].push(blue);
                    sampleColors.push([red, green, blue]);
                  }
                }
              }
            });

            var sampleCount = channels[0].length;
            if (sampleCount < 24) {
              // 如果源图已经带透明背景，不重复处理。
              finish(true);
              return;
            }

            var matte = [
              median(channels[0]),
              median(channels[1]),
              median(channels[2])
            ];
            var spread = [];
            for (var sampleIndex = 0; sampleIndex < sampleCount; sampleIndex += 1) {
              var sampleColor = sampleColors[sampleIndex];
              spread.push(Math.max(
                Math.abs(sampleColor[0] - matte[0]),
                Math.abs(sampleColor[1] - matte[1]),
                Math.abs(sampleColor[2] - matte[2])
              ));
            }
            if (Math.max(matte[0], matte[1], matte[2]) > 112 || median(spread) > 16) {
              // 底版不够均匀或不是暗色时不猜测颜色，避免误伤 Logo。
              finish(true);
              return;
            }

            var changedPixels = 0;
            var lowThreshold = 8;
            var fullThreshold = 44;
            for (var pixelOffset = 0; pixelOffset < pixels.length; pixelOffset += 4) {
              var sourceAlpha = pixels[pixelOffset + 3];
              if (sourceAlpha === 0) {
                continue;
              }
              var dr = pixels[pixelOffset] - matte[0];
              var dg = pixels[pixelOffset + 1] - matte[1];
              var db = pixels[pixelOffset + 2] - matte[2];
              var distance = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db));

              if (distance <= lowThreshold) {
                pixels[pixelOffset + 3] = 0;
                changedPixels += 1;
                continue;
              }
              if (distance >= fullThreshold) {
                continue;
              }

              // 对抗锯齿边缘做去底色反算，避免在新背景上留下紫色描边。
              var coverage = (distance - lowThreshold) / (fullThreshold - lowThreshold);
              pixels[pixelOffset] = clampByte(matte[0] + dr / coverage);
              pixels[pixelOffset + 1] = clampByte(matte[1] + dg / coverage);
              pixels[pixelOffset + 2] = clampByte(matte[2] + db / coverage);
              pixels[pixelOffset + 3] = clampByte(sourceAlpha * coverage);
              changedPixels += 1;
            }

            if (changedPixels < width * height * 0.02) {
              finish(true);
              return;
            }

            context.putImageData(imageData, 0, 0);
            var keyedDataUrl = canvas.toDataURL("image/png");
            image.addEventListener("load", function () {
              finish(true);
            }, { once: true });
            image.addEventListener("error", function () {
              finish(false);
            }, { once: true });
            image.src = keyedDataUrl;
            if (image.complete && image.naturalWidth > 0) {
              finish(true);
            }
          } catch (error) {
            // Canvas 被禁用或像素读取失败时，不展示带色块的原图。
            finish(false);
          }
        }

        if (image.complete && image.naturalWidth > 0) {
          processImage();
        } else {
          image.addEventListener("load", processImage, { once: true });
          image.addEventListener("error", function () {
            finish(false);
          }, { once: true });
        }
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
      function startSplashExit() {
        splashExitStarted = true;
        var splash = document.getElementById("splashScreen");
        var logo = document.getElementById("splashLogo");
        var home = document.getElementById("homePage");
        if (!splash || !logo) {
          finishSplash();
          return;
        }
        // 动画期间禁止点击穿透遮罩。
        splash.style.pointerEvents = "none";
        if (home) {
          // 首页以低透明度+轻微位移起始，与图标缩小同步显现（不参与 .page.active 淡入）。
          home.style.opacity = "0.25";
          home.style.transform = "translateY(12px)";
          // V6.9：动画期间提升为合成层，避免首页整层在动画帧中反复光栅化。
          home.style.willChange = "transform, opacity";
        }
        // 极旧环境兜底：退回 CSS 过渡实现（保留原有 .splash-exit 类动画）。
        if (typeof window.requestAnimationFrame !== "function") {
          splash.classList.add("splash-exit");
          window.setTimeout(finishSplash, Math.max(SPLASH_CONFIG.shrinkMs, SPLASH_CONFIG.fadeMs) + 80);
          return;
        }
        var totalMs = SPLASH_CONFIG.shrinkMs;
        var frameMs = SPLASH_CONFIG.frameMs;
        var frameGapMs = SPLASH_CONFIG.frameGapMs;
        var logoStartMs = SPLASH_CONFIG.logoStartMs;
        var logoDurMs = SPLASH_CONFIG.logoDurMs;
        var slideStartMs = SPLASH_CONFIG.slideStartMs;
        var slideDurMs = SPLASH_CONFIG.slideDurMs;
        var frameEls = Array.prototype.slice.call(document.querySelectorAll(".splash-frame"));
        var startTime = null;

        function easeInOut(t) {
          return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        }

        function easeOut(t) {
          return 1 - Math.pow(1 - t, 3);
        }

        function clamp01(v) {
          return v < 0 ? 0 : (v > 1 ? 1 : v);
        }

        function finishSplash() {
          if (finishSplash.done) {
            return;
          }
          finishSplash.done = true;
          if (logo) {
            logo.style.transform = "";
            logo.style.opacity = "";
          }
          if (splash && splash.parentNode) {
            splash.parentNode.removeChild(splash);
          }
          if (home) {
            home.style.transition = "";
            home.style.opacity = "";
            home.style.transform = "";
            home.style.willChange = "";
          }
        }

        // V7.0：多层方框收敛 + 图标缩小 + 首页浮现，全部由同一帧循环逐帧插值，
        // 任一帧被丢弃时各元素仍同相位，保证收敛过程连续无跳变。
        function frame(now) {
          if (startTime === null) {
            startTime = now;
          }
          var ms = now - startTime;
          var t = Math.min(ms / totalMs, 1);
          // 方框：逐层启动（间隔 frameGapMs），100% -> 76% 缓入缓出收敛并淡出。
          for (var i = 0; i < frameEls.length; i++) {
            var fp = clamp01((ms - i * frameGapMs) / frameMs);
            var fe = easeInOut(fp);
            var baseAlpha = [0.07, 0.06, 0.05, 0.04][i] || 0.05;
            var red = Math.round(150 + (167 - 150) * fe);
            var green = Math.round(130 + (139 - 130) * fe);
            var blue = Math.round(188 + (250 - 188) * fe);
            frameEls[i].style.transform = "translate(-50%, -50%) scale(" + (1 - 0.38 * fe).toFixed(4) + ")";
            frameEls[i].style.borderColor = "rgba(" + red + ", " + green + ", " + blue + ", " + (baseAlpha + 0.03 * (1 - fe)).toFixed(3) + ")";
            frameEls[i].style.opacity = (0.42 * (1 - fe)).toFixed(4);
          }
          // 中央图标：前半段保持稳定清晰，后半段轻微缩小（100% -> 65%）并淡出。
          var lp = clamp01((ms - logoStartMs) / logoDurMs);
          var le = easeInOut(lp);
          logo.style.transform = "scale(" + (1 - 0.35 * le).toFixed(4) + ")";
          logo.style.opacity = (1 - easeOut(lp)).toFixed(4);
          if (home) {
            // 首页与图标同轴浮现：0.25 -> 1，位移 12px -> 0。
            var he = easeOut(lp);
            home.style.opacity = (0.25 + 0.75 * he).toFixed(4);
            home.style.transform = "translateY(" + (12 * (1 - he)).toFixed(2) + "px)";
          }
          // 启动层收尾淡出：最后几层方框淡出时主页已基本显现。
          var sp = clamp01((ms - slideStartMs) / slideDurMs);
          splash.style.opacity = (1 - easeInOut(sp)).toFixed(4);
          if (t < 1) {
            window.requestAnimationFrame(frame);
          } else {
            finishSplash();
          }
        }

        // 兜底：rAF 被系统节流（后台/省电）时也保证完成并释放启动层。
        window.setTimeout(finishSplash, totalMs + 300);
        window.requestAnimationFrame(frame);
      }

      // 系统开启减少动态效果时，不播放过渡，直接移除启动层。
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        var splashFast = document.getElementById("splashScreen");
        if (splashFast && splashFast.parentNode) {
          splashFast.parentNode.removeChild(splashFast);
        }
      } else {
        // Logo 完成像素级去底并解码后再启动过渡，避免紫色底板闪现。
        var splashImage = document.getElementById("splashLogo");
        prepareSplashLogo(splashImage);
        window.setTimeout(function () {
          splashStableReached = true;
          maybeStartSplashExit();
        }, SPLASH_CONFIG.stableMs);
        // 兜底：保证即使渲染状态异常也能进入首页。
        window.setTimeout(function () {
          splashStableReached = true;
          maybeStartSplashExit();
        }, SPLASH_CONFIG.stableMs + SPLASH_CONFIG.shrinkMs);
      }
    })();
  