/* global window, document */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core/axe.min.js');
const origin = 'http://127.0.0.1:4179';
const screenshotsDir = process.env.STEP62_SCREENSHOTS_DIR ?? '/home/ubuntu/skill-setu-6-2-screenshots';
const server = spawn('pnpm', ['exec', 'vite', '--host', '127.0.0.1', '--port', '4179', '--strictPort'], { stdio: 'ignore', detached: true });
let browser;
let checked = 0;
const failures = [];
const foundationScreens = ['welcome', 'role', 'phone', 'otp'];
const journeyScreens = ['home', 'jobs', 'create', 'review', 'location', 'location-ready', 'location-denied', 'location-timeout', 'location-unavailable', 'location-invalid', 'location-invalid-manual', 'location-unsupported', 'posted', 'error'];
const screenshotScreens = ['home', 'jobs', 'create', 'review', 'location', 'posted', 'error'];
const screens = [...foundationScreens, ...journeyScreens];
const languages = ['EN', 'TE', 'HI'];
const themes = ['light', 'dark'];
const widths = [320, 360];

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const response = await fetch(`${origin}/tools/step62-a11y-harness.html`);
      if (response.ok) return;
    } catch { /* The local Vite process is still starting. */ }
    await sleep(250);
  }
  throw new Error('Local Step 6.2 accessibility harness did not become ready.');
}

try {
  await mkdir(screenshotsDir, { recursive: true });
  await waitForServer();
  browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 1 });
  for (const screen of screens) {
    for (const language of languages) {
      for (const theme of themes) {
        for (const width of widths) {
          const url = `${origin}/tools/step62-a11y-harness.html?screen=${screen}&language=${language}&theme=${theme}`;
          try {
            await page.setViewportSize({ width, height: 800 });
            await page.goto(url, { waitUntil: 'domcontentloaded' });
            if (foundationScreens.includes(screen)) await page.locator('.foundation-card').waitFor({ state: 'visible' });
            else await page.locator('.customer-journey').waitFor({ state: 'visible' });
            if (screen === 'otp') {
              await page.locator('#auth-phone').fill('9876543210');
              await page.locator('.foundation-primary').click();
              await page.locator('.otp-group').waitFor({ state: 'visible' });
            }
            if (journeyScreens.includes(screen)) {
              const layout = await page.evaluate(() => {
                const root = document.querySelector('.customer-journey');
                const back = document.querySelector('.journey-back');
                const heading = document.querySelector('.journey-heading h1');
                const rootRect = root?.getBoundingClientRect();
                const backRect = back?.getBoundingClientRect();
                const headingRect = heading?.getBoundingClientRect();
                return { overflow: document.documentElement.scrollWidth > window.innerWidth, backOutside: Boolean(rootRect && backRect && (backRect.left < rootRect.left || backRect.right > rootRect.right)), overlap: Boolean(backRect && headingRect && backRect.left < headingRect.right && backRect.right > headingRect.left && backRect.top < headingRect.bottom && backRect.bottom > headingRect.top) };
              });
              if (layout.overflow || layout.backOutside || layout.overlap) failures.push({ screen, language, theme, width, layout });
            }
            await page.addScriptTag({ path: axePath });
            const report = await page.evaluate(async () => {
              const result = await window.axe.run(document, {
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
              });
              return { violations: result.violations.map((item) => ({ id: item.id, impact: item.impact, description: item.description, nodes: item.nodes.map((node) => ({ target: node.target, summary: node.failureSummary })) })) };
            });
            checked += 1;
            if (report.violations.length) failures.push({ screen, language, theme, width, violations: report.violations });
            if (screen === 'create' && width === 360 && language === 'EN' && theme === 'light') {
              await page.goto(`${url}&photos=2`, { waitUntil: 'domcontentloaded' });
              await page.locator('.journey-photo-item').nth(1).waitFor({ state: 'visible' });
              await page.screenshot({ path: path.join(screenshotsDir, 'step62-create-two-photos-EN-light-360.png'), fullPage: true });
            }
            if (screenshotScreens.includes(screen) && width === 360 && (language === 'EN' || theme === 'light')) {
              const name = `step62-${screen}-${language}-${theme}-360.png`;
              await page.screenshot({ path: path.join(screenshotsDir, name), fullPage: true });
            }
          } catch (error) {
            failures.push({ screen, language, theme, width, error: String(error) });
          }
        }
      }
    }
    process.stdout.write(`Checked ${screen} across all 12 configurations.\n`);
  }
  process.stdout.write(`Axe checks: ${checked}/${screens.length * 12} configurations; failures in ${failures.length} configuration(s).\nScreenshots: ${screenshotsDir}\n`);
  if (failures.length) {
    for (const failure of failures) process.stderr.write(`${JSON.stringify(failure)}\n`);
    process.exitCode = 1;
  }
} finally {
  if (browser) await browser.close();
  if (server.pid) {
    try { process.kill(-server.pid, 'SIGTERM'); } catch { /* The local server process group may already have exited. */ }
  }
}
