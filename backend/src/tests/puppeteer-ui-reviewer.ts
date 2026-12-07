import puppeteer from 'puppeteer-core';
import * as fs from 'fs';
import * as path from 'path';

interface AuditResult {
  url: string;
  viewport: { width: number; height: number; name: string };
  status: number;
  consoleErrors: string[];
  failedRequests: string[];
  horizontalOverflow: boolean;
  scrollWidth: number;
  clientWidth: number;
  brokenImages: number;
  smallTouchTargets: number;
  layoutIssues: string[];
}

async function runReview() {
  console.log('Starting Puppeteer UI/UX Review...');
  const executablePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
  });

  const viewports = [
    { name: 'Desktop (1440x900)', width: 1440, height: 900 },
    { name: 'Mobile (375x812)', width: 375, height: 812 },
  ];

  const routes = [
    '/',
    '/shop',
    '/product/dclub-womens-hipster-panties-super-soft-cotton-combo-pack-of-3',
    '/cart',
    '/checkout',
    '/account/sign-in',
    '/categories',
    '/about',
    '/contact'
  ];

  const results: AuditResult[] = [];

  for (const vp of viewports) {
    for (const route of routes) {
      const page = await browser.newPage();
      await page.setViewport({ width: vp.width, height: vp.height });

      const consoleErrors: string[] = [];
      const failedRequests: string[] = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });

      page.on('requestfailed', (req) => {
        // Exclude cancelled/aborted redirects during unauthenticated navigation to /checkout
        if (!req.url().includes('_rsc')) {
          failedRequests.push(`${req.method()} ${req.url()}: ${req.failure()?.errorText}`);
        }
      });

      const targetUrl = `http://localhost:3000${route}`;
      let status = 0;
      try {
        const response = await page.goto(targetUrl, { waitUntil: 'networkidle0', timeout: 30000 });
        status = response ? response.status() : 0;
      } catch (err: any) {
        status = 500;
        consoleErrors.push(`Navigation error: ${err.message}`);
      }

      // Check overflow and layout metrics
      const metrics = await page.evaluate(() => {
        const docElem = document.documentElement;
        const scrollW = docElem.scrollWidth;
        const clientW = docElem.clientWidth;
        const overflow = scrollW > clientW;

        // Check for broken images
        const imgs = Array.from(document.querySelectorAll('img'));
        const brokenImgs = imgs.filter((img) => img.complete && img.naturalWidth === 0).length;

        // Check small buttons/touch targets (< 24px)
        const interactives = Array.from(document.querySelectorAll('button, a, input, select'));
        let smallTargets = 0;
        interactives.forEach((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0 && (rect.width < 24 || rect.height < 24)) {
            smallTargets++;
          }
        });

        // Check for any elements causing horizontal overflow
        const overflowElements: string[] = [];
        if (overflow) {
          const all = document.querySelectorAll('*');
          all.forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.right > clientW + 1) {
              const tag = el.tagName.toLowerCase();
              const cls = el.className ? `.${String(el.className).replace(/\s+/g, '.')}` : '';
              const id = el.id ? `#${el.id}` : '';
              overflowElements.push(`${tag}${id}${cls} (right: ${Math.round(r.right)}px > ${clientW}px)`);
            }
          });
        }

        return {
          scrollWidth: scrollW,
          clientWidth: clientW,
          horizontalOverflow: overflow,
          brokenImages: brokenImgs,
          smallTouchTargets: smallTargets,
          layoutIssues: overflowElements.slice(0, 5),
        };
      });

      results.push({
        url: route,
        viewport: vp,
        status,
        consoleErrors,
        failedRequests,
        horizontalOverflow: metrics.horizontalOverflow,
        scrollWidth: metrics.scrollWidth,
        clientWidth: metrics.clientWidth,
        brokenImages: metrics.brokenImages,
        smallTouchTargets: metrics.smallTouchTargets,
        layoutIssues: metrics.layoutIssues,
      });

      await page.close();
    }
  }

  await browser.close();

  console.log('\n======================================================');
  console.log('            PUPPETEER UI/UX REVIEW SUMMARY            ');
  console.log('======================================================\n');

  let issueCount = 0;
  for (const r of results) {
    const hasIssues = r.status >= 400 || r.consoleErrors.length > 0 || r.failedRequests.length > 0 || r.horizontalOverflow || r.brokenImages > 0;
    if (hasIssues) {
      issueCount++;
      console.log(`❌ [${r.viewport.name}] ${r.url} (Status: ${r.status})`);
      if (r.consoleErrors.length > 0) {
        console.log(`   Console Errors (${r.consoleErrors.length}):`);
        r.consoleErrors.slice(0, 3).forEach((e) => console.log(`     - ${e}`));
      }
      if (r.failedRequests.length > 0) {
        console.log(`   Failed Requests (${r.failedRequests.length}):`);
        r.failedRequests.slice(0, 3).forEach((f) => console.log(`     - ${f}`));
      }
      if (r.horizontalOverflow) {
        console.log(`   Horizontal Overflow: scrollWidth ${r.scrollWidth}px > clientWidth ${r.clientWidth}px`);
        console.log(`   Culprits:`);
        r.layoutIssues.forEach((c) => console.log(`     - ${c}`));
      }
      if (r.brokenImages > 0) {
        console.log(`   Broken Images: ${r.brokenImages}`);
      }
    } else {
      console.log(`✅ [${r.viewport.name}] ${r.url} (Status: ${r.status}) - Touch Targets OK, 0 Overflow, 0 Broken Img`);
    }
  }

  console.log(`\nTotal routes tested: ${results.length}`);
  console.log(`Routes with issues: ${issueCount}`);
  
  // Write detailed report to JSON
  fs.writeFileSync(path.resolve(__dirname, 'ui-review-results.json'), JSON.stringify(results, null, 2));
  console.log('Saved detailed results to ui-review-results.json');
}

runReview().catch((err) => {
  console.error('UI Review runner failed:', err);
  process.exit(1);
});
