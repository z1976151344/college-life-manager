// v2.1.6 性能基线实测（只读实测，不改应用代码）。
// 用法：node tools/baseline-v216.mjs [--cells 900-4-dark-stars,3000-4-dark-stars,...]
//   默认跑全部矩阵：900/3000 条 × 4x/6x 节流 × 深色星点/浅色星点/深色流光。
// 输出：stdout 表格 + work/baseline-v216-raw.json（机器可读原始数据）。
// 注意：模拟环境合成节拍封顶约 60Hz，fps 数字按 rAF 帧间隔换算，
//   不要解读为真机 120Hz 能力；节流用 CDP Emulation.setCPUThrottlingRate。
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const server = spawn('node', ['tools/serve.mjs'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

const CATS = [
  ['正餐', ['早餐', '午餐', '晚餐', '夜宵']],
  ['非正餐', ['奶茶', '零食', '水果', '饮料']],
  ['学习成长', ['书籍', '文具', '课程', '打印']],
  ['固定支出', ['话费', '网费', '水电', '交通卡']],
  ['娱乐', ['电影', '游戏', '聚餐', '运动']],
  ['应急', ['药品', '维修', '其他']]
];
const SETTINGS = { living: 1900, study: 200, fixed: 200, entertainment: 100, unexpected: 100, nonmeal: 200, dailyDining: 40 };

function keyOf(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function genExpenses(n, spanDays) {
  const now = new Date(); const out = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(now); d.setDate(d.getDate() - (i % spanDays));
    const [cat, subs] = CATS[i % CATS.length];
    out.push({ id: 'e' + i, amount: 5 + (i % 60), category: cat, subcategory: subs[i % subs.length], satisfaction: 'worth', date: keyOf(d), note: i % 3 === 0 ? '备注' + i : '', createdAt: '' });
  }
  return out;
}

const THEMES = {
  'dark-stars': { mode: 'dark', black: 'standard', accent: 'violet', customColor: '#8b5cf6', style: 'vivid', dock: 'float', tabAnim: 'slide', glassPreset: 'extreme', font: 'rounded', textScaleMode: 'system', textScale: 100, glow: 75, radius: 20, animSpeed: 'standard', heroStyle: 'dark', bgStyle: 'stars', cardStyle: 'glass', accentGradient: 'on', splashStyle: 'zoom', bgColorMode: 'custom', bgColor1: '#0b1017', bgColor2: '#1a1230', fontWeight: 'bold', letterSpacing: 'standard', density: 'standard', edgeGlow: 'strong', navShape: 'capsule', motionCurve: 'spring', heroLayout: 'standard' },
  'light-stars': { mode: 'light', black: 'standard', accent: 'violet', customColor: '#8b5cf6', style: 'vivid', dock: 'float', tabAnim: 'slide', glassPreset: 'extreme', font: 'rounded', textScaleMode: 'system', textScale: 100, glow: 75, radius: 20, animSpeed: 'standard', heroStyle: 'light', bgStyle: 'stars', cardStyle: 'glass', accentGradient: 'on', splashStyle: 'zoom', bgColorMode: 'custom', bgColor1: '#f0fdf4', bgColor2: '#dcfce7', fontWeight: 'bold', letterSpacing: 'standard', density: 'standard', edgeGlow: 'strong', navShape: 'capsule', motionCurve: 'spring', heroLayout: 'standard' },
  'dark-gradient': { mode: 'dark', black: 'standard', accent: 'violet', customColor: '#8b5cf6', style: 'vivid', dock: 'float', tabAnim: 'slide', glassPreset: 'extreme', font: 'rounded', textScaleMode: 'system', textScale: 100, glow: 75, radius: 20, animSpeed: 'standard', heroStyle: 'dark', bgStyle: 'gradient', cardStyle: 'glass', accentGradient: 'on', splashStyle: 'zoom', bgColorMode: 'custom', bgColor1: '#0b1017', bgColor2: '#1a1230', fontWeight: 'bold', letterSpacing: 'standard', density: 'standard', edgeGlow: 'strong', navShape: 'capsule', motionCurve: 'spring', heroLayout: 'standard' }
};

const ALL_CELLS = [
  { n: 900, span: 30, throttle: 4, theme: 'dark-stars', trace: true },
  { n: 3000, span: 180, throttle: 4, theme: 'dark-stars', trace: true },
  { n: 900, span: 30, throttle: 4, theme: 'light-stars', trace: false },
  { n: 900, span: 30, throttle: 4, theme: 'dark-gradient', trace: false },
  { n: 900, span: 30, throttle: 6, theme: 'dark-stars', trace: false, subset: true }
];
const argCells = process.argv.find((a) => a.startsWith('--cells='));
const CELLS = argCells
  ? argCells.slice(8).split(',').map((s) => { const parts = s.split('-'); return { n: +parts[0], span: +parts[0] === 900 ? 30 : 180, throttle: +parts[1], theme: parts.slice(2).join('-'), trace: false }; })
  : ALL_CELLS;

const RESULTS = [];
const q = (v) => Number(v.toFixed(1));

function frameStats(frames) {
  const f = frames.filter((x) => x > 0 && x < 2000);
  if (!f.length) return { frames: 0 };
  const s = [...f].sort((a, b) => a - b);
  const avg = f.reduce((a, b) => a + b, 0) / f.length;
  const pct = (p) => s[Math.min(s.length - 1, Math.floor(s.length * p))];
  return { frames: f.length, avgFps: q(1000 / avg), p50Ms: q(pct(0.5)), p95Ms: q(pct(0.95)), maxMs: q(s[s.length - 1]), over50ms: f.filter((x) => x > 50).length, over100ms: f.filter((x) => x > 100).length };
}

const BUCKETS = {
  script: ['EvaluateScript', 'FunctionCall', 'TimerFire', 'MajorGC', 'MinorGC', 'V8.Compile', 'ParseHTML', 'EventDispatch'],
  style: ['UpdateLayoutTree', 'RecalculateStyle', 'ScheduleStyleRecalculation'],
  layout: ['Layout', 'UpdateLayerTree'],
  paint: ['Paint', 'PaintImage', 'PrePaint', 'PaintSetup'],
  raster: ['RasterTask', 'Rasterize'],
  composite: ['CompositeLayers', 'BeginFrame', 'DrawFrame']
};
function traceSummary(events) {
  const sum = {}; const cnt = {};
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur) continue;
    sum[e.name] = (sum[e.name] || 0) + e.dur / 1000; cnt[e.name] = (cnt[e.name] || 0) + 1;
  }
  const buckets = {};
  for (const [b, names] of Object.entries(BUCKETS)) buckets[b] = q(names.reduce((a, n) => a + (sum[n] || 0), 0));
  const top = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 10)
    .map(([k, v]) => `${k}=${q(v)}ms/${cnt[k]}`);
  const total = q(Object.values(sum).reduce((a, b) => a + b, 0));
  return { totalMs: total, buckets, top };
}

const browser = await chromium.launch(); // 不加 --disable-frame-rate-limit：rAF 按 vsync 约 60Hz，帧间隔才有意义

for (const cell of CELLS) {
  const label = `${cell.n}条/${cell.throttle}x/${cell.theme}`;
  console.log(`\n=== CELL ${label} (span ${cell.span}d) ===`);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cell.throttle });
  await page.addInitScript((seed) => {
    window.__lt = [];
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__lt.push({ t: Math.round(e.startTime), dur: Math.round(e.duration), name: e.name, attr: (e.attribution || []).map((a) => a.name || a.containerType || '').filter(Boolean).join('|') });
        }
      }).observe({ entryTypes: ['longtask'] });
    } catch (e) { /* observer 不可用时只记帧 */ }
    window.__frames = [];
    window.__sampling = 0;
    window.__startSample = () => {
      window.__frames = []; window.__sampling++;
      const token = window.__sampling; let last = performance.now();
      const loop = (now) => { if (window.__sampling !== token) return; window.__frames.push(now - last); last = now; requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    };
    window.__stopSample = () => { window.__sampling++; return window.__frames.slice(); };
    window.__startSample(); // 开屏阶段即开始采样（init 脚本在首绘前执行）
    Object.entries(seed).forEach(([k, v]) => localStorage.setItem(k, v));
  }, {
    collegeLifeExpensesV1: JSON.stringify(genExpenses(cell.n, cell.span)),
    collegeLifeBudgetSettingsV2: JSON.stringify(SETTINGS),
    collegeLifeThemeSettingsV2: JSON.stringify(THEMES[cell.theme]),
    collegeLifeGlassSettingsV1: JSON.stringify({ intensity: 100, blur: 90, highlight: 100 }),
    collegeLifeThemeV1: THEMES[cell.theme].mode
  });

  async function measure(name, action, settle = 700) {
    await page.evaluate(() => { window.__ltMark = window.__lt.length; window.__startSample(); window.__scrollFrom = window.scrollY; });
    const t0 = Date.now();
    await action();
    await page.waitForTimeout(settle);
    const [frames, lt, scrollTo, scrollFrom] = await page.evaluate(() => {
      const f = window.__stopSample();
      return [f, window.__lt.slice(window.__ltMark || 0), window.scrollY, window.__scrollFrom || 0];
    });
    const wall = Date.now() - t0;
    const fs = frameStats(frames);
    const ltTotal = lt.reduce((a, b) => a + b.dur, 0);
    const rec = { cell: label, scenario: name, wallMs: wall, scrollFrom, scrollTo, ...fs, longTasks: lt.length, longTaskTotalMs: ltTotal, longTaskMaxMs: lt.length ? Math.max(...lt.map((x) => x.dur)) : 0, longTaskNames: [...new Set(lt.map((x) => x.name))].slice(0, 6), mainThreadBusyPct: q(100 * ltTotal / wall) };
    RESULTS.push(rec);
    console.log(`  ${name.padEnd(26)} fps=${String(fs.avgFps ?? '-').padStart(3)} p50=${fs.p50Ms ?? '-'} p95=${fs.p95Ms ?? '-'} max=${fs.maxMs ?? '-'} >50ms=${fs.over50ms ?? '-'} LT=${rec.longTasks}x/${ltTotal}ms busy~${rec.mainThreadBusyPct}% wall=${wall}`);
    return rec;
  }

  async function traced(name, action, settle = 800) {
    const events = [];
    const onData = (e) => events.push(...e.value);
    cdp.on('Tracing.dataCollected', onData);
    await cdp.send('Tracing.start', { categories: 'devtools.timeline,blink,cc,renderer,disabled-by-default-devtools.timeline.frame', transferMode: 'ReportEvents' });
    const rec = await measure(name, action, settle);
    const done = new Promise((res) => cdp.once('Tracing.tracingComplete', res));
    await cdp.send('Tracing.end'); await done;
    cdp.off('Tracing.dataCollected', onData);
    rec.trace = traceSummary(events);
    console.log(`    trace total=${rec.trace.totalMs}ms buckets=${JSON.stringify(rec.trace.buckets)} top: ${rec.trace.top.join(' ')}`);
    return rec;
  }

  const clickNav = (id) => page.evaluate((id) => document.querySelector(`.nav-button[data-page="${id}"]`)?.click(), id);
  const scrollFull = (dur = 1600) => page.evaluate((dur) => new Promise((res) => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const t0 = performance.now();
    const step = (n) => { const p = Math.min(1, (n - t0) / dur); window.scrollTo(0, max * p); p < 1 ? requestAnimationFrame(step) : res(); };
    requestAnimationFrame(step);
  }), dur);
  const todayKey = keyOf(new Date());

  // --- 开屏（新鲜加载，不移除 splash；采样器已在 init 脚本中启动）---
  const navT0 = Date.now();
  await page.goto('http://127.0.0.1:4173/index.html');
  await page.waitForSelector('.page.active');
  let splashGoneMs = null;
  try {
    await page.waitForFunction(() => !document.getElementById('splashScreen'), null, { timeout: 6000 });
    splashGoneMs = Date.now() - navT0;
  } catch { splashGoneMs = null; }
  await page.waitForTimeout(400);
  {
    const [frames, lt] = await page.evaluate(() => [window.__stopSample(), window.__lt.slice(0)]);
    const fs = frameStats(frames);
    const ltTotal = lt.reduce((a, b) => a + b.dur, 0);
    const rec = { cell: label, scenario: 'splash-anim', wallMs: Date.now() - navT0, splashGoneMs, ...fs, longTasks: lt.length, longTaskTotalMs: ltTotal, longTaskMaxMs: lt.length ? Math.max(...lt.map((x) => x.dur)) : 0, longTaskNames: [...new Set(lt.map((x) => x.name))].slice(0, 6), mainThreadBusyPct: q(100 * ltTotal / (Date.now() - navT0)) };
    RESULTS.push(rec);
    console.log(`  ${'splash-anim'.padEnd(26)} fps=${fs.avgFps} p50=${fs.p50Ms} p95=${fs.p95Ms} max=${fs.maxMs} >50ms=${fs.over50ms} LT=${rec.longTasks}x/${ltTotal}ms splashGone=${splashGoneMs}ms`);
  }
  await page.waitForTimeout(1200); // 等冷启动/预渲染 settle

  // DOM 规模快照
  const domFacts = await page.evaluate(() => ({
    recordItems: document.querySelectorAll('#expenseList .record-item').length,
    scrollHeights: { home: document.querySelector('#homePage')?.scrollHeight, record: document.querySelector('#recordPage')?.scrollHeight, budget: document.querySelector('#budgetPage')?.scrollHeight, stats: document.querySelector('#statsPage')?.scrollHeight },
    themeGroups: document.querySelectorAll('.theme-group').length
  }));
  console.log('  DOM:', JSON.stringify(domFacts));
  RESULTS.push({ cell: label, scenario: '__dom__', ...domFacts });

  const doTrace = (name, fn, settle) => (cell.trace ? traced(name, fn, settle) : measure(name, fn, settle));
  const SUB = cell.subset;

  await doTrace('page-switch-4pages', async () => {
    for (const id of ['recordPage', 'budgetPage', 'statsPage', 'homePage']) { await clickNav(id); await page.waitForTimeout(350); }
  }, 800);
  await measure('scroll-home', async () => { await page.evaluate(() => window.scrollTo(0, 0)); await scrollFull(); }, 500);
  await clickNav('recordPage'); await page.waitForTimeout(500);
  await page.evaluate(() => { const b = document.getElementById('recentRecordsSectionBody'); if (b && b.hidden) document.getElementById('recentRecordsSectionToggle').click(); });
  await page.waitForTimeout(400);
  await doTrace('scroll-record-list', async () => { await page.evaluate(() => window.scrollTo(0, 0)); await scrollFull(); }, 500);
  await clickNav('budgetPage'); await page.waitForTimeout(500);
  await measure('scroll-budget', async () => { await page.evaluate(() => window.scrollTo(0, 0)); await scrollFull(); }, 500);
  await clickNav('statsPage'); await page.waitForTimeout(500);
  await measure('scroll-stats', async () => { await page.evaluate(() => window.scrollTo(0, 0)); await scrollFull(); }, 500);
  if (!SUB) {
    await clickNav('budgetPage'); await page.waitForTimeout(500);
    await doTrace('theme-expand-collapse', async () => {
      await page.locator('#themeToggle').click(); await page.waitForTimeout(550);
      await page.locator('#themeToggle').click(); await page.waitForTimeout(450);
      await page.locator('#themeToggle').click(); await page.waitForTimeout(200);
    }, 600);
    await page.locator('#themeToggle').click(); await page.waitForTimeout(400); // 收回
    await clickNav('recordPage'); await page.waitForTimeout(500);
    await page.evaluate(() => { const b = document.getElementById('recentRecordsSectionBody'); if (b && b.hidden) document.getElementById('recentRecordsSectionToggle').click(); });
    await page.waitForTimeout(400);
    await measure('modal-open-close', async () => {
      await page.locator('#expenseList .record-item').first().click(); await page.waitForTimeout(450);
      await page.locator('#detailCancel').click(); await page.waitForTimeout(250);
    }, 500);
  }
  await clickNav('homePage'); await page.waitForTimeout(400);
  await doTrace('charts-render-switch-stats', async () => { await clickNav('statsPage'); }, 1200);
  await measure('press-nav-rapid', async () => {
    for (let i = 0; i < 8; i++) { await clickNav(i % 2 ? 'homePage' : 'budgetPage'); await page.waitForTimeout(130); }
  }, 700);
  await clickNav('statsPage'); await page.waitForTimeout(600);
  await measure('button-press-period-toggle', async () => {
    for (let i = 0; i < 3; i++) { await page.locator('#periodSectionToggle').click(); await page.waitForTimeout(320); }
  }, 600);
  // 确保统计区展开
  await page.evaluate(() => { const b = document.getElementById('periodSectionBody'); if (b && b.hidden) document.getElementById('periodSectionToggle').click(); });
  await page.waitForTimeout(400);
  await doTrace('widget-donut-drilldown', async () => {
    await page.locator('.donut-legend-item[data-category-name="正餐"]').click(); await page.waitForTimeout(450);
    await page.locator('.donut-legend-item[data-category-name="正餐"]').click(); await page.waitForTimeout(350);
    await page.locator('.donut-legend-item[data-category-name="非正餐"]').click(); await page.waitForTimeout(250);
  }, 600);
  await doTrace('widget-line-point', async () => {
    const pt = page.locator('#statsPeriodLineChart .chart-point[data-date="' + todayKey + '"]');
    if (await pt.count()) { await pt.first().click(); } else { await page.locator('#statsPeriodLineChart .chart-point').last().click(); }
    await page.waitForTimeout(450);
    await page.locator('#statsPeriodLineChart svg').click({ position: { x: 5, y: 5 } });
    await page.waitForTimeout(250);
  }, 600);
  await page.locator('#forecastSectionToggle').click(); await page.waitForTimeout(500);
  const slider = page.locator('#simDailySlider');
  const sliderEnabled = await slider.isEnabled();
  if (sliderEnabled) {
    const box = await slider.boundingBox();
    await measure('widget-slider-drag', async () => {
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
      await page.mouse.down();
      for (let i = 1; i <= 10; i++) { await page.mouse.move(box.x + box.width * (0.5 + 0.04 * i), box.y + box.height / 2); await page.waitForTimeout(40); }
    }, 200);
    await doTrace('widget-slider-release-recalc', async () => { await page.mouse.up(); }, 900);
  } else {
    console.log('  slider disabled (month-end), skipped');
    RESULTS.push({ cell: label, scenario: 'widget-slider-drag', skipped: 'disabled' });
    RESULTS.push({ cell: label, scenario: 'widget-slider-release-recalc', skipped: 'disabled' });
  }
  // 统计页图表节点规模
  const chartFacts = await page.evaluate(() => ({
    donutSvgNodes: document.querySelectorAll('#statsPeriodDonut svg *').length,
    lineSvgNodes: document.querySelectorAll('#statsPeriodLineChart svg *').length,
    linePoints: document.querySelectorAll('#statsPeriodLineChart .chart-point').length,
    drilldownRows: document.querySelectorAll('#statsDonutDrilldown *').length
  }));
  console.log('  charts:', JSON.stringify(chartFacts));
  RESULTS.push({ cell: label, scenario: '__charts__', ...chartFacts });

  await ctx.close();
}
await browser.close();
fs.writeFileSync('work/baseline-v216-raw.json', JSON.stringify({ generatedAt: new Date().toISOString(), note: '模拟环境合成节拍封顶约60Hz；fps由rAF帧间隔换算。', results: RESULTS }, null, 2));
console.log('\nraw -> work/baseline-v216-raw.json');
server.kill();
