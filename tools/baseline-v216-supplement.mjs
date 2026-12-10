// v2.1.6 基线补充：给 press-nav-rapid 与 scroll-budget 补 trace 归因，
// 再给 press-nav-rapid 补一段 CPU profile（看 JS 函数级归因）。
// 用法：node tools/baseline-v216-supplement.mjs
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const server = spawn('node', ['tools/serve.mjs'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const CATS = [['正餐', ['午餐']], ['非正餐', ['奶茶']], ['学习成长', ['书籍']], ['固定支出', ['话费']], ['娱乐', ['电影']], ['应急', ['药品']]];
function keyOf(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const expenses = []; const now = new Date();
for (let i = 0; i < 900; i++) { const d = new Date(now); d.setDate(d.getDate() - (i % 30)); const [c, s] = CATS[i % 6]; expenses.push({ id: 'e' + i, amount: 5 + (i % 60), category: c, subcategory: s[0], satisfaction: 'worth', date: keyOf(d), note: '', createdAt: '' }); }
const theme = { mode: 'dark', black: 'standard', accent: 'violet', customColor: '#8b5cf6', style: 'vivid', dock: 'float', tabAnim: 'slide', glassPreset: 'extreme', font: 'rounded', textScaleMode: 'system', textScale: 100, glow: 75, radius: 20, animSpeed: 'standard', heroStyle: 'dark', bgStyle: 'stars', cardStyle: 'glass', accentGradient: 'on', splashStyle: 'zoom', bgColorMode: 'custom', bgColor1: '#0b1017', bgColor2: '#1a1230', fontWeight: 'bold', letterSpacing: 'standard', density: 'standard', edgeGlow: 'strong', navShape: 'capsule', motionCurve: 'spring', heroLayout: 'standard' };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.addInitScript((s) => { Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)); }, {
  collegeLifeExpensesV1: JSON.stringify(expenses),
  collegeLifeBudgetSettingsV2: JSON.stringify({ living: 1900, study: 200, fixed: 200, entertainment: 100, unexpected: 100, nonmeal: 200, dailyDining: 40 }),
  collegeLifeThemeSettingsV2: JSON.stringify(theme),
  collegeLifeGlassSettingsV1: JSON.stringify({ intensity: 100, blur: 90, highlight: 100 }), collegeLifeThemeV1: 'dark'
});
await page.goto('http://127.0.0.1:4173/index.html');
await page.waitForSelector('.page.active');
await page.waitForTimeout(1800);
const clickNav = (id) => page.evaluate((id) => document.querySelector(`.nav-button[data-page="${id}"]`)?.click(), id);
const BUCKETS = { script: ['EvaluateScript', 'FunctionCall', 'TimerFire', 'MajorGC', 'MinorGC', 'V8.Compile', 'ParseHTML', 'EventDispatch'], style: ['UpdateLayoutTree', 'RecalculateStyle', 'ScheduleStyleRecalculation'], layout: ['Layout', 'UpdateLayerTree'], paint: ['Paint', 'PaintImage', 'PrePaint', 'PaintSetup'], raster: ['RasterTask', 'Rasterize'], composite: ['CompositeLayers', 'BeginFrame', 'DrawFrame'] };
async function traced(name, action, settle = 800) {
  const events = []; const onData = (e) => events.push(...e.value);
  cdp.on('Tracing.dataCollected', onData);
  await cdp.send('Tracing.start', { categories: 'devtools.timeline,blink,cc,renderer,disabled-by-default-devtools.timeline.frame', transferMode: 'ReportEvents' });
  await action(); await page.waitForTimeout(settle);
  const done = new Promise((res) => cdp.once('Tracing.tracingComplete', res));
  await cdp.send('Tracing.end'); await done;
  cdp.off('Tracing.dataCollected', onData);
  const sum = {}; const cnt = {};
  for (const e of events) { if (e.ph !== 'X' || !e.dur) continue; sum[e.name] = (sum[e.name] || 0) + e.dur / 1000; cnt[e.name] = (cnt[e.name] || 0) + 1; }
  const buckets = {}; for (const [b, names] of Object.entries(BUCKETS)) buckets[b] = +names.reduce((a, n) => a + (sum[n] || 0), 0).toFixed(1);
  const top = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k}=${v.toFixed(0)}ms/${cnt[k]}`);
  console.log(name, 'buckets=' + JSON.stringify(buckets), 'top:', top.join(' '));
  return { name, buckets, top };
}
const out = [];
await clickNav('homePage'); await page.waitForTimeout(600);
out.push(await traced('press-nav-rapid', async () => {
  for (let i = 0; i < 8; i++) { await clickNav(i % 2 ? 'homePage' : 'budgetPage'); await page.waitForTimeout(130); }
}, 700));
await clickNav('budgetPage'); await page.waitForTimeout(600);
out.push(await traced('scroll-budget', async () => {
  await page.evaluate(() => new Promise((res) => { const max = document.documentElement.scrollHeight - window.innerHeight; const t0 = performance.now(); const step = (n) => { const p = Math.min(1, (n - t0) / 1600); window.scrollTo(0, max * p); p < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); }));
}, 500));
// CPU profile：快速连切底栏，看 JS 热点函数
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
for (let i = 0; i < 8; i++) { await clickNav(i % 2 ? 'homePage' : 'budgetPage'); await page.waitForTimeout(130); }
await page.waitForTimeout(700);
const { profile } = await cdp.send('Profiler.stop');
const nodes = new Map(profile.nodes.map((n) => [n.id, n])); const self = new Map();
profile.samples.forEach((id, i) => { const dt = (profile.timeDeltas[i] || 0) / 1000; const n = nodes.get(id); const f = n?.callFrame; const key = f ? `${f.functionName || '(anon)'} @${(f.url || '').split('/').pop()}:${f.lineNumber}` : '?'; self.set(key, (self.get(key) || 0) + dt); });
console.log('cpu-profile press-nav-rapid:', [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k}=${v.toFixed(0)}ms`).join(' | '));
fs.writeFileSync('work/baseline-v216-supplement.json', JSON.stringify({ out, cpuProfile: [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20) }, null, 2));
await browser.close(); server.kill();
