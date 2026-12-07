import puppeteer from 'puppeteer-core';
import * as path from 'path';

interface ViewportDef {
  name: string;
  width: number;
  height: number;
}

const viewports: ViewportDef[] = [
  { name: 'Small Mobile (360x640)', width: 360, height: 640 },
  { name: 'Modern Mobile (390x844)', width: 390, height: 844 },
  { name: 'Tablet (768x1024)', width: 768, height: 1024 },
  { name: 'Laptop (1024x768)', width: 1024, height: 768 },
  { name: 'Desktop (1440x900)', width: 1440, height: 900 },
  { name: 'Wide Desktop (1920x1080)', width: 1920, height: 1080 },
];

const routes = [
  '/',
  '/shop',
  '/categories',
  '/cart',
  '/checkout',
  '/account',
  '/account/sign-in',
  '/about',
  '/contact',
  '/faq'
];

async function runStorefrontAudit() {
  console.log('================================================================');
  console.log('   DCLUB STOREFRONT PREMIUM DESIGN & RESPONSIVE AUDIT          ');
  console.log('================================================================\n');

  const executablePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
  });

  let totalTests = 0;
  let passedTests = 0;
  let overflowFailures = 0;

  for (const vp of viewports) {
    console.log(`\n--- Viewport: ${vp.name} ---`);
    for (const route of routes) {
      totalTests++;
      const page = await browser.newPage();
      await page.setViewport({ width: vp.width, height: vp.height });

      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });

      const url = `http://localhost:3000${route}`;
      let status = 0;
      try {
        const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
        status = res ? res.status() : 0;
      } catch (err: any) {
        status = 500;
        console.error(`  [${vp.name}] Failed to load ${route}: ${err.message}`);
      }

      // Check overflow & styling
      const metrics = await page.evaluate(() => {
        const bodyBg = window.getComputedStyle(document.body).backgroundColor;
        const scrollWidth = document.documentElement.scrollWidth;
        const clientWidth = document.documentElement.clientWidth;
        const hasHorizontalOverflow = scrollWidth > clientWidth;

        return {
          bodyBg,
          scrollWidth,
          clientWidth,
          hasHorizontalOverflow
        };
      });

      if (metrics.hasHorizontalOverflow) {
        console.error(`  ❌ OVERFLOW at ${vp.name} on ${route}: scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth}`);
        overflowFailures++;
      } else {
        passedTests++;
        console.log(`  ✅ PASS [${status}] ${route} (${metrics.clientWidth}px) - BodyBg: ${metrics.bodyBg}`);
      }

      await page.close();
    }
  }

  await browser.close();

  console.log('\n================================================================');
  console.log(`Total tests: ${totalTests} | Passed: ${passedTests} | Overflow Failures: ${overflowFailures}`);
  console.log('================================================================\n');

  if (overflowFailures > 0) {
    process.exit(1);
  }
}

runStorefrontAudit().catch((err) => {
  console.error('Audit failed with uncaught error:', err);
  process.exit(1);
});
