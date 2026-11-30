import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/HW/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = process.env.COLLEGE_LIFE_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT = process.env.COLLEGE_LIFE_SHOTS || path.join(os.tmpdir(), 'college-life-manager-v8-shots');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.css': 'text/css'
};

function dateKey(date) {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

function recentDate(daysAgo) {
  const now = new Date();
  return dateKey(new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - daysAgo)));
}

function monthOffset(offset, day) {
  const now = new Date();
  return dateKey(new Date(now.getFullYear(), now.getMonth() - offset, day));
}

const seed = {
  collegeLifeExpensesV1: JSON.stringify([
    { id: 'today-meal', amount: 22, category: '正餐', subcategory: '午餐', date: recentDate(0), note: '食堂午餐', createdAt: '' },
    { id: 'recent-tea', amount: 18, category: '非正餐', subcategory: '奶茶饮料', date: recentDate(1), note: '', createdAt: '' },
    { id: 'recent-study', amount: 39, category: '学习成长', subcategory: '文具用品', date: recentDate(3), note: '课程笔记', createdAt: '' },
    { id: 'recent-fixed', amount: 12, category: '固定支出', subcategory: '交通出行', date: recentDate(4), note: '', createdAt: '' },
    { id: 'recent-fun', amount: 45, category: '娱乐消费', subcategory: '电影演出', date: recentDate(6), note: '', createdAt: '' },
    { id: 'past-nonmeal-1', amount: 150, category: '非正餐', subcategory: '奶茶饮料', date: monthOffset(1, 10), note: '', createdAt: '' },
    { id: 'past-study-1', amount: 90, category: '学习成长', subcategory: '教材资料', date: monthOffset(1, 12), note: '', createdAt: '' },
    { id: 'past-nonmeal-2', amount: 160, category: '非正餐', subcategory: '奶茶饮料', date: monthOffset(2, 10), note: '', createdAt: '' },
    { id: 'past-study-2', amount: 110, category: '学习成长', subcategory: '教材资料', date: monthOffset(2, 12), note: '', createdAt: '' }
  ]),
  collegeLifeBudgetSettingsV2: JSON.stringify({
    living: 2200,
    savings: 500,
    study: 160,
    fixed: 300,
    entertainment: 180,
    unexpected: 200,
    nonmeal: 130,
    dailyDining: 35,
    emergencyReserve: 1000
  })
};

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await context.addInitScript((seedData) => {
  Object.defineProperty(Navigator.prototype, 'serviceWorker', {
    configurable: true,
    get: () => ({ register: () => Promise.resolve() })
  });
  Object.entries(seedData).forEach(([key, value]) => localStorage.setItem(key, value));
}, seed);
await context.route('**/*', async (route) => {
  const url = new URL(route.request().url());
  if (url.hostname !== 'app.local') {
    await route.abort();
    return;
  }
  const requestPath = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const file = path.join(ROOT, requestPath);
  try {
    await route.fulfill({
      status: 200,
      contentType: MIME[path.extname(file)] || 'application/octet-stream',
      body: fs.readFileSync(file)
    });
  } catch (error) {
    await route.fulfill({ status: 404, body: 'not found' });
  }
});

const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(String(error)));
await page.goto('http://app.local/index.html', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.querySelector('.page.active') !== null, null, { timeout: 6000 });
await page.waitForTimeout(120);
await page.screenshot({ path: path.join(OUT, '00-splash.png') });
await page.waitForFunction(() => {
  const frame = document.querySelector('.splash-frame');
  const color = frame?.style.borderColor.match(/rgba\((\d+),\s*(\d+),\s*(\d+)/);
  return color && Number(color[1]) >= 155 && Number(color[2]) < 145 && Number(color[3]) > 225;
}, null, { timeout: 2000 }).catch(() => {});
if (await page.locator('#splashScreen').count()) {
  await page.screenshot({ path: path.join(OUT, '01-splash-transition.png') });
}
await page.waitForSelector('#splashScreen', { state: 'detached', timeout: 8000 }).catch(() => {});

async function setTheme(theme) {
  await page.evaluate((selected) => {
    const button = Array.from(document.querySelectorAll('[data-theme]')).find((item) => item.getAttribute('data-theme') === selected);
    if (button) button.click();
  }, theme);
  await page.waitForTimeout(120);
}

async function capturePage(name) {
  for (const theme of ['light', 'dark']) {
    await setTheme(theme);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(OUT, name + '-' + theme + '-viewport.png') });
    await page.screenshot({ path: path.join(OUT, name + '-' + theme + '.png'), fullPage: true });
  }
}

await capturePage('home');
await page.locator('.nav-button[data-page="statsPage"]').click();
await capturePage('stats');
for (const theme of ['light', 'dark']) {
  await setTheme(theme);
  const sectionToggle = page.locator('#recordedDaySectionToggle');
  await sectionToggle.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
  if (await sectionToggle.getAttribute('aria-expanded') !== 'false') await sectionToggle.click();
  await page.waitForFunction(() => document.querySelector('#recordedDayTrend')?.hidden === true);
  await page.screenshot({ path: path.join(OUT, 'stats-day-collapsed-' + theme + '-viewport.png') });
  await page.screenshot({ path: path.join(OUT, 'stats-day-collapsed-' + theme + '.png'), fullPage: true });
  await sectionToggle.click();
  await page.waitForFunction(() => document.querySelector('#recordedDayTrend')?.hidden === false);
  await page.screenshot({ path: path.join(OUT, 'stats-day-expanded-' + theme + '-viewport.png') });
  await page.screenshot({ path: path.join(OUT, 'stats-day-expanded-' + theme + '.png'), fullPage: true });
}
await page.evaluate(() => window.scrollTo(0, 0));
await page.locator('#openInsightButton').click();
await capturePage('insights');
await page.locator('#backToStatsButton').click();
await page.locator('.nav-button[data-page="budgetPage"]').click();
await capturePage('budget');
await page.locator('#openBudgetAssistantButton').click();
await capturePage('budget-assistant');
await page.locator('.nav-button[data-page="recordPage"]').click();
await setTheme('dark');
await page.locator('#expenseDateDisclosure > summary').click();
await page.screenshot({ path: path.join(OUT, 'record-date-expanded-dark.png'), fullPage: true });
await page.locator('#expenseDateDisclosure > summary').click();
await capturePage('record');
await page.locator('#amountInput').focus();
await page.screenshot({ path: path.join(OUT, 'record-amount-focused-dark-viewport.png') });

await context.close();
await browser.close();
console.log(JSON.stringify({ root: ROOT, output: OUT, pageErrors, screenshots: fs.readdirSync(OUT) }, null, 2));
