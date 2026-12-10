// 单元测试：Service Worker 行为（vm 沙箱 mock）+ 备份校验逻辑（从 app.js 提取纯函数段）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ---------- Service Worker ---------- */

function loadServiceWorker(fetchImpl) {
  const handlers = {};
  const cacheStore = new Map();
  const deletedCaches = [];
  let navigated = false;
  const cache = {
    add: async () => {},
    put: async (request, response) => {
      cacheStore.set(typeof request === 'string' ? request : request.url, response);
    },
    match: async (request) => cacheStore.get(typeof request === 'string' ? request : request.url)
  };
  const sandbox = {
    console,
    URL,
    Promise,
    Response,
    fetch: fetchImpl,
    caches: {
      open: async () => cache,
      keys: async () => ['college-life-manager-v56', 'college-life-manager-v57', 'college-life-manager-v58', 'college-life-manager-v59', 'college-life-manager-v60', 'college-life-manager-v2.1.1', 'college-life-manager-v2.1.2', 'college-life-manager-v2.1.3', 'college-life-manager-v2.1.4', 'college-life-manager-v2.1.5', 'college-life-manager-v2.1.6', 'other-app-cache'],
      delete: async (name) => { deletedCaches.push(name); return true; },
      match: async (request) => cache.match(request)
    },
    self: null
  };
  sandbox.self = {
    location: new URL('https://example.github.io/college-life-manager/service-worker.js'),
    registration: { scope: 'https://example.github.io/college-life-manager/' },
    addEventListener: (type, fn) => { handlers[type] = fn; },
    skipWaiting: async () => {},
    clients: {
      claim: async () => {},
      matchAll: async () => [{ url: 'https://example.github.io/other/', navigate: async () => { navigated = true; } }]
    }
  };
  sandbox.self.self = sandbox.self;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8'), sandbox);
  return { handlers, cacheStore, deletedCaches, wasNavigated: () => navigated };
}

function makeEvent(request) {
  const event = {
    request,
    responsePromise: null,
    waitPromises: [],
    respondWith(promise) { this.responsePromise = Promise.resolve(promise); },
    waitUntil(promise) { this.waitPromises.push(Promise.resolve(promise)); }
  };
  return event;
}

function navRequest(url) {
  return { url, method: 'GET', mode: 'navigate' };
}

test('SW: 导航 404 响应不写入缓存', async () => {
  const { handlers, cacheStore } = loadServiceWorker(async () =>
    new Response('not found', { status: 404 }));
  // Response.type 在 Node 中为 default，模拟浏览器 basic
  const event = makeEvent(navRequest('https://example.github.io/college-life-manager/index.html'));
  handlers.fetch(event);
  const response = await event.responsePromise;
  await Promise.all(event.waitPromises);
  assert.equal(response.status, 404);
  assert.equal(cacheStore.size, 0, '错误响应不得缓存');
});

test('SW: 导航 200 响应更新缓存首页', async () => {
  const ok = new Response('<html>ok</html>', { status: 200 });
  Object.defineProperty(ok, 'type', { value: 'basic' });
  const { handlers, cacheStore } = loadServiceWorker(async () => ok);
  const event = makeEvent(navRequest('https://example.github.io/college-life-manager/index.html'));
  handlers.fetch(event);
  const response = await event.responsePromise;
  await Promise.all(event.waitPromises);
  assert.equal(response.status, 200);
  assert.equal(cacheStore.size, 1);
  assert.ok([...cacheStore.keys()][0].endsWith('/index.html'));
});

test('SW: 离线导航回退缓存首页，无缓存时返回 503 说明', async () => {
  const { handlers } = loadServiceWorker(async () => { throw new Error('offline'); });
  const event = makeEvent(navRequest('https://example.github.io/college-life-manager/index.html'));
  handlers.fetch(event);
  const response = await event.responsePromise;
  assert.equal(response.status, 503);
});

test('SW: 激活只删本应用旧缓存且不强制刷新任何窗口', async () => {
  const { handlers, deletedCaches, wasNavigated } = loadServiceWorker(async () =>
    new Response('ok', { status: 200 }));
  const event = makeEvent(null);
  handlers.activate(event);
  await Promise.all(event.waitPromises);
  /* v2.1.5→v2.1.6 升级：旧版缓存删除、当前 v2.1.6 与异应用缓存保留 */
  assert.deepEqual(deletedCaches, ['college-life-manager-v56', 'college-life-manager-v57', 'college-life-manager-v58', 'college-life-manager-v59', 'college-life-manager-v60', 'college-life-manager-v2.1.1', 'college-life-manager-v2.1.2', 'college-life-manager-v2.1.3', 'college-life-manager-v2.1.4', 'college-life-manager-v2.1.5']);
  assert.equal(wasNavigated(), false);
});

test('SW: 作用域外导航不接管', async () => {
  const { handlers } = loadServiceWorker(async () => new Response('ok', { status: 200 }));
  const event = makeEvent(navRequest('https://example.github.io/other-app/index.html'));
  handlers.fetch(event);
  assert.equal(event.responsePromise, null);
});

/* ---------- 备份校验 ---------- */

function loadBackupValidator() {
  const source = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const start = source.indexOf('var BACKUP_APP_NAME');
  const end = source.indexOf('function snapshotWhitelistedData');
  assert.ok(start > 0 && end > start, '备份校验代码段应存在');
  const segment = source.slice(start, end);
  const sandbox = {
    console,
    DEFAULT_BUDGET_SETTINGS: { living: 2000, study: 200, fixed: 120, entertainment: 80, unexpected: 200, nonmeal: 150, dailyDining: 35 },
    EXPENSES_KEY: 'collegeLifeExpensesV1',
    BUDGET_SETTINGS_KEY: 'collegeLifeBudgetSettingsV2',
    LEGACY_BUDGET_KEY: 'collegeLifeBudgetV1',
    THEME_KEY: 'collegeLifeThemeV1',
    REVIEW_KEY: 'collegeLifeReviewHistoryV1',
    FUND_LEDGER_KEY: 'collegeLifeFundLedgerV1',
    FUND_LEDGER_RESERVE_BACKUP_KEY: 'collegeLifeFundLedgerV1BackupBeforeReserveRemoval',
    RESERVE_REMOVAL_KEY: 'collegeLifeReserveRemovalV1',
    LEGACY_SUMMARY_KEY: 'collegeLifeSummaryV1',
    LAST_BACKUP_KEY: 'collegeLifeLastBackupV1',
    GLASS_SETTINGS_KEY: 'collegeLifeGlassSettingsV1',
    THEME_SETTINGS_KEY: 'collegeLifeThemeSettingsV2',
    sanitizeThemeSettings: (raw) => raw,
    createId: () => 'new-id-' + Math.random().toString(16).slice(2)
  };
  vm.createContext(sandbox);
  vm.runInContext(segment + '\nthis.validateBackup = validateBackup;', sandbox);
  return sandbox.validateBackup;
}

const validateBackup = loadBackupValidator();
const goodBackup = () => ({
  app: '大学生生活费管家',
  version: 1,
  exportedAt: '2026-12-05T00:00:00.000Z',
  data: {
    collegeLifeExpensesV1: JSON.stringify([
      { id: 'a', amount: 12.5, category: '非正餐', subcategory: '奶茶饮料', date: '2026-12-01', note: '', createdAt: '' }
    ]),
    collegeLifeBudgetSettingsV2: JSON.stringify({ living: 1900, study: 200 }),
    collegeLifeThemeV1: 'dark',
    collegeLifeGlassSettingsV1: JSON.stringify({ intensity: 80, blur: 40, highlight: 70 })
  }
});

test('备份校验: 合法备份通过并统计笔数', () => {
  const result = validateBackup(goodBackup());
  assert.equal(result.ok, true);
  assert.equal(result.expenseCount, 1);
  assert.equal(Object.keys(result.entries).length, 4);
});

test('备份校验: 应用标识或版本不对拒绝', () => {
  const wrongApp = goodBackup(); wrongApp.app = '其他应用';
  assert.equal(validateBackup(wrongApp).ok, false);
  const wrongVersion = goodBackup(); wrongVersion.version = 99;
  assert.equal(validateBackup(wrongVersion).ok, false);
  const noData = goodBackup(); noData.data = 'x';
  assert.equal(validateBackup(noData).ok, false);
});

test('备份校验: 白名单外键跳过不写入，遗留 summary 跳过', () => {
  const backup = goodBackup();
  backup.data['evilKey'] = 'pwned';
  backup.data['collegeLifeSummaryV1'] = '{}';
  backup.data['otherAppData'] = 'x';
  const result = validateBackup(backup);
  assert.equal(result.ok, true);
  assert.ok(!('evilKey' in result.entries));
  assert.ok(!('otherAppData' in result.entries));
  assert.equal(result.skippedKeys.length, 3);
});

test('备份校验: 结构异常数据项拒绝整份恢复', () => {
  const badExpenses = goodBackup();
  badExpenses.data.collegeLifeExpensesV1 = '{"not":"array"}';
  assert.equal(validateBackup(badExpenses).ok, false);
  const badTheme = goodBackup();
  badTheme.data.collegeLifeThemeV1 = 'rainbow';
  assert.equal(validateBackup(badTheme).ok, false);
  const nested = goodBackup();
  nested.data.collegeLifeExpensesV1 = JSON.stringify([{ id: 'a', amount: 1, category: { x: 1 }, date: '2026-12-01' }]);
  assert.equal(validateBackup(nested).ok, false);
  const nonString = goodBackup();
  nonString.data.collegeLifeExpensesV1 = [{ id: 'a' }];
  assert.equal(validateBackup(nonString).ok, false);
});

test('备份校验: 原型污染键拒绝', () => {
  const backup = JSON.parse('{"app":"大学生生活费管家","version":1,"data":{"__proto__":{"polluted":true},"collegeLifeThemeV1":"dark"}}');
  assert.equal(validateBackup(backup).ok, false);
  assert.equal({}.polluted, undefined);
});

test('备份校验: 重复 ID 自动换新并保留记录', () => {
  const backup = goodBackup();
  backup.data.collegeLifeExpensesV1 = JSON.stringify([
    { id: 'dup', amount: 1, category: '正餐', date: '2026-12-01' },
    { id: 'dup', amount: 2, category: '正餐', date: '2026-12-01' }
  ]);
  const result = validateBackup(backup);
  assert.equal(result.ok, true);
  assert.equal(result.fixedDuplicates, 1);
  const restored = JSON.parse(result.entries.collegeLifeExpensesV1);
  assert.notEqual(restored[0].id, restored[1].id);
  assert.equal(restored.length, 2);
});

test('备份校验: 旧版遗留键与旧预算键兼容', () => {
  const backup = goodBackup();
  backup.data.collegeLifeAchievementsV1 = '{"preserve":true}';
  backup.data.collegeLifeBudgetV1 = '1900';
  backup.data.collegeLifeFundLedgerV1 = JSON.stringify({ entries: [] });
  const result = validateBackup(backup);
  assert.equal(result.ok, true);
  assert.ok('collegeLifeAchievementsV1' in result.entries);
});
