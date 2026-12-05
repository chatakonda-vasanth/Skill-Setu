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
const screenshotsDir = process.env.STEP61_SCREENSHOTS_DIR ?? '/home/ubuntu/skill-setu-6-1-screenshots';
const server = spawn('pnpm', ['exec', 'vite', '--host', '127.0.0.1', '--port', '4179', '--strictPort'], { stdio: 'ignore', detached: true });
let browser;
let checked = 0;
const failures = [];
const screens = ['welcome', 'role', 'phone', 'otp'];
const languages = ['EN', 'TE', 'HI'];
const themes = ['light', 'dark'];
const widths = [320, 360];

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const response = await fetch(`${origin}/tools/step61-a11y-harness.html`);
      if (response.ok) return;
    } catch { /* The local Vite process is still starting. */ }
    await sleep(250);
  }
  throw new Error('Local Vite accessibility harness did not become ready.');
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
          const url = `${origin}/tools/step61-a11y-harness.html?screen=${screen}&language=${language}&theme=${theme}`;
          try {
            await page.setViewportSize({ width, height: 800 });
            await page.goto(url, { waitUntil: 'domcontentloaded' });
            await page.locator('.foundation-card').waitFor({ state: 'visible' });
            if (screen === 'otp') {
              await page.locator('#auth-phone').fill('9876543210');
              await page.locator('.foundation-primary').click();
              await page.locator('.otp-group').waitFor({ state: 'visible' });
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
            if (width === 360 && language === 'EN') {
              const state = screen === 'role' ? 'choose-role' : screen === 'phone' ? 'phone-entry' : screen === 'otp' ? 'otp-entry' : 'welcome';
              await page.screenshot({ path: path.join(screenshotsDir, `step61-${state}-${theme}-360.png`), fullPage: true });
            }
          } catch (error) {
            failures.push({ screen, language, theme, width, error: String(error) });
          } finally { /* Reuse the page for the next matrix cell. */ }
        }
      }
    }
    process.stdout.write(`Checked ${screen} across all 12 configurations.\n`);
  }
  process.stdout.write(`Axe checks: ${checked}/48 configurations; violations in ${failures.length} configuration(s).\nScreenshots: ${screenshotsDir}\n`);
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
