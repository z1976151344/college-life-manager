// 动画帧率实测（模拟环境）：rAF 帧间隔采样页面切换/折叠/弹窗/按压。
// 用法：先起 node tools/serve.mjs，再 node tools/measure-fps.mjs
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto('http://127.0.0.1:4173/index.html');
await page.waitForSelector('.page.active');
await page.evaluate(() => document.getElementById('splashScreen')?.remove());

async function measure(name, action) {
  await page.evaluate(() => {
    window.__frames = [];
    window.__sampling = (window.__sampling||0)+1; const token=window.__sampling;
    let last = performance.now();
    const loop = (now) => {
      if (window.__sampling !== token) return;
      window.__frames.push(now - last);
      last = now;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  await action();
  await page.waitForTimeout(700);
  const stats = await page.evaluate(() => {
    window.__sampling = (window.__sampling||0)+1;
    const frames = window.__frames.slice(2).filter((f) => f > 0 && f < 1000);
    const sorted = [...frames].sort((a, b) => a - b);
    const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
    return {
      frames: frames.length,
      avgFps: Math.round(1000 / avg),
      p95Ms: Number(sorted[Math.floor(sorted.length * 0.95)].toFixed(1)),
      longFrames: frames.filter((f) => f > 24).length,
      worstMs: Number(sorted[sorted.length - 1].toFixed(1))
    };
  });
  console.log(name, JSON.stringify(stats));
  return stats;
}

await measure('page-switch', async () => {
  for (const target of ['recordPage', 'budgetPage', 'statsPage', 'homePage']) {
    await page.locator(`.nav-button[data-page="${target}"]`).click();
    await page.waitForTimeout(320);
  }
});
await page.locator('.nav-button[data-page="budgetPage"]').click();
await measure('theme-collapse-expand', async () => {
  await page.locator('#themeToggle').click();
  await page.waitForTimeout(400);
  await page.locator('#themeToggle').click();
  await page.waitForTimeout(300);
  await page.locator('#themeToggle').click();
});
await measure('press-nav', async () => {
  for (let i = 0; i < 4; i++) {
    await page.locator('.nav-button[data-page="homePage"]').click();
    await page.waitForTimeout(200);
    await page.locator('.nav-button[data-page="budgetPage"]').click();
    await page.waitForTimeout(200);
  }
});
await browser.close();
