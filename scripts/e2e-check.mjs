import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

// Optional smoke test — requires a running app and a local Chrome/Edge.
// Usage: npm run preview   (in another terminal)
//        npm run test:e2e -- http://127.0.0.1:4173/
const base = process.argv[2] || 'http://127.0.0.1:4173/';
await mkdir('screenshots', { recursive: true });

const browserCandidates = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter(Boolean);
const executablePath = browserCandidates.find((candidate) => existsSync(candidate));
if (!executablePath) {
  console.error('Chrome 또는 Edge 실행 파일을 찾지 못했어요. BROWSER_PATH 환경변수로 지정해 주세요.');
  process.exit(1);
}

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--force-color-profile=srgb', '--ignore-gpu-blocklist'],
});

const passed = [];
const step = async (name, fn) => {
  try {
    await fn();
    passed.push(name);
    console.log('  PASS', name);
  } catch (error) {
    console.error('  FAIL', name);
    throw error;
  }
};

const collectLogs = (page) => {
  const logs = [];
  page.on('console', (msg) => {
    if (!['error', 'warning'].includes(msg.type())) return;
    if (msg.text().includes('Service Worker registration blocked')) return;
    logs.push(`[${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (error) => logs.push(`[pageerror] ${error.message}`));
  return logs;
};

const swatchHexes = async (page) =>
  page.locator('.swatch__main').evaluateAll((els) =>
    els.map((el) => el.getAttribute('aria-label').split(' ')[0]),
  );

const waitForExtraction = async (page, timeout = 25000) => {
  await page.waitForTimeout(300);
  await page.waitForFunction(
    () => {
      if (document.querySelector('.extract-error')) return true;
      const list = document.querySelector('.extract-color-list');
      if (!list) return false;
      const busy =
        list.classList.contains('is-loading') ||
        Boolean(document.querySelector('.results-overlay')) ||
        Boolean(document.querySelector('.extract-preview__loading'));
      return !busy && list.querySelectorAll('.extract-color:not(.extract-color--skeleton)').length > 0;
    },
    null,
    { timeout },
  );
  await page.waitForTimeout(350);
};

const extractHexes = async (page) =>
  page.locator('.extract-color__info strong').allInnerTexts();

/* ========================================================================== */
/* Desktop                                                                    */
/* ========================================================================== */

const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  colorScheme: 'light',
  locale: 'ko-KR',
  serviceWorkers: 'block',
  permissions: ['clipboard-read', 'clipboard-write'],
});
const page = await context.newPage();
const logs = collectLogs(page);
const readClipboard = () => page.evaluate(() => navigator.clipboard.readText());

console.log('\n[desktop]');
await page.goto(base, { waitUntil: 'load' });
await page.waitForSelector('canvas.chroma-canvas');
await page.waitForTimeout(1200);

await step('hero renders with live canvas, 5 swatches and synced URL', async () => {
  assert.equal(await page.locator('canvas.chroma-canvas').count(), 1);
  assert.equal(await page.locator('.scene-fallback').count(), 0);
  assert.equal((await swatchHexes(page)).length, 5);
  assert.match(await page.locator('h1').innerText(), /play/);
  const url = new URL(page.url());
  assert.match(url.searchParams.get('p') ?? '', /^[0-9A-F-]+$/);
  assert.equal((await page.locator('.palette-grid .palette-card').count()), 12);
});

await step('Space generates a fresh palette when body is focused', async () => {
  const before = await swatchHexes(page);
  await page.keyboard.press('Space');
  await page.waitForTimeout(700);
  const after = await swatchHexes(page);
  assert.notDeepEqual(after, before);
  assert.equal(after.length, 5);
  assert.match(await page.locator('.studio-dock__title h2').innerText(), /팔레트/);
});

await step('locking a swatch survives regeneration and C copies all hex codes', async () => {
  await page.locator('.swatch__lock').nth(0).click();
  const before = await swatchHexes(page);
  await page.keyboard.press('Space');
  await page.waitForTimeout(650);
  const after = await swatchHexes(page);
  assert.equal(after[0], before[0], 'locked color must be preserved');
  assert.notDeepEqual(after, before);
  assert.equal(await page.locator('.swatch__lock').nth(0).getAttribute('aria-pressed'), 'true');

  await page.keyboard.press('c');
  await page.waitForTimeout(250);
  assert.equal(await readClipboard(), after.join(', '));
  assert.ok((await page.locator('.toast').last().innerText()).includes('HEX 코드를 복사했어요'));

  // Unlock for later checks.
  await page.locator('.swatch__lock').nth(0).click();
  await page.waitForTimeout(150);
});

await step('all-locked guard prevents generation', async () => {
  for (let i = 0; i < 5; i += 1) await page.locator('.swatch__lock').nth(i).click();
  const before = await swatchHexes(page);
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  assert.deepEqual(await swatchHexes(page), before);
  assert.ok((await page.locator('.toast').last().innerText()).includes('모든 색이 잠겨 있어요'));
  for (let i = 0; i < 5; i += 1) await page.locator('.swatch__lock').nth(i).click();
});

await step('mode chip generates with that mood', async () => {
  await page.getByRole('button', { name: '비비드', exact: true }).click();
  await page.waitForTimeout(800);
  assert.equal(await page.locator('.mood-chip.is-active').innerText(), '비비드');
  assert.ok((await page.locator('.studio-dock__title h2').innerText()).includes('비비드'));
  const colors = await swatchHexes(page);
  assert.equal(colors.length, 5);
  // Saving this generated palette adds it to the collection.
  await page.locator('.studio-dock__actions .dock-action').first().click();
  await page.waitForTimeout(350);
  assert.equal((await page.locator('.collection-button__count').innerText()).trim(), '1');
});

await step('native anchor navigation lands on Explore below the fixed header', async () => {
  await page.locator('.primary-nav__link', { hasText: '팔레트 탐색' }).click();
  await page.waitForFunction(
    () => {
      const title = document.getElementById('explore-title');
      if (!title) return false;
      const top = title.getBoundingClientRect().top;
      return top > 40 && top < 260;
    },
    null,
    { timeout: 5000 },
  );
  const headingTop = await page.locator('#explore-title').evaluate((el) => Math.round(el.getBoundingClientRect().top));
  assert.ok(headingTop > 40 && headingTop < 260, `heading top was ${headingTop}`);
});

await step('search, color-family filter and URL sync work', async () => {
  await page.locator('#palette-search').fill('말차');
  await page.waitForTimeout(350);
  assert.equal(await page.locator('.palette-grid .palette-card').count(), 1);
  assert.equal(await page.locator('.palette-card__title').innerText(), '말차 라떼');
  await page.locator('.search-field__clear').click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.palette-grid .palette-card').count(), 12);

  await page.getByRole('button', { name: '브라운', exact: true }).click();
  await page.waitForTimeout(450);
  assert.equal(await page.locator('.palette-grid .palette-card').count(), 11);
  assert.ok(new URL(page.url()).searchParams.get('family') === 'brown');
  assert.ok((await page.locator('.explore-meta').innerText()).includes('브라운 무드'));
  await page.locator('#palette-search').fill('#FF4D6D');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.palette-grid .palette-card').count(), 0);
  assert.ok(await page.locator('.explore-empty').isVisible());
  await page.locator('.explore-empty .btn').click();
  await page.waitForTimeout(450);
  assert.equal(new URL(page.url()).searchParams.get('family'), null);
  assert.equal(await page.locator('.palette-grid .palette-card').count(), 12);
});

await step('sorting and load-more paginate the library', async () => {
  await page.locator('#palette-sort').selectOption('newest');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.palette-card__title').first().innerText(), '열대야');
  await page.locator('.explore-more .btn').click();
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.palette-grid .palette-card').count(), 24);
  await page.locator('#palette-sort').selectOption('popular');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.palette-card__title').first().innerText(), '사이버 펑크');
});

await step('detail dialog: colors, copy, save, export and close', async () => {
  await page.locator('.palette-card__colors').first().click();
  await page.waitForSelector('dialog.detail-dialog[open]');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#detail-title').innerText(), '사이버 펑크');
  const bands = await page.locator('.detail__band').allInnerTexts();
  assert.equal(bands.length, 5);
  assert.ok(bands[0].includes('#0D0221'));
  assert.equal(await page.locator('.grade').count(), 5);

  await page.locator('.detail__band').nth(1).click();
  await page.waitForTimeout(200);
  assert.equal(await readClipboard(), '#3A0CA3');

  const cssCopy = page.waitForTimeout(150);
  await page.getByRole('button', { name: /CSS 변수/ }).click();
  await cssCopy;
  assert.ok((await readClipboard()).startsWith(':root {'));
  await page.getByRole('button', { name: /Tailwind v4/ }).click();
  await page.waitForTimeout(150);
  assert.ok((await readClipboard()).startsWith('@theme {'));
  await page.getByRole('button', { name: /JSON/ }).click();
  await page.waitForTimeout(150);
  assert.equal(JSON.parse(await readClipboard()).colors[0], '#0D0221');

  // Save from the dialog + export PNG.
  await page.locator('.detail__action-row .btn').first().click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.detail__action-row .btn').first().getAttribute('aria-pressed'), 'true');
  assert.equal((await page.locator('.collection-button__count').innerText()).trim(), '2');
  const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
  await page.getByRole('button', { name: /PNG 이미지/ }).click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /^chroma-.*\.png$/);
  const filePath = await download.path();
  const { statSync } = await import('node:fs');
  assert.ok(statSync(filePath).size > 20000, 'PNG export should not be empty');
  await page.getByRole('button', { name: /스튜디오에서 놀기|이 팔레트로 놀기/ }).click();
  void download;
});

await step('applying a curated palette updates dock, URL and scrolls to studio', async () => {
  await page.waitForFunction(() => !document.querySelector('dialog.detail-dialog[open]'));
  await page.waitForFunction(() => window.scrollY < 5, null, { timeout: 4000 });
  const colors = await swatchHexes(page);
  assert.deepEqual(colors, ['#0D0221', '#3A0CA3', '#F72585', '#4CC9F0', '#F9F871']);
  assert.equal(await page.locator('.studio-dock__title h2').innerText(), '사이버 펑크');
  assert.equal(
    new URL(page.url()).searchParams.get('p'),
    '0D0221-3A0CA3-F72585-4CC9F0-F9F871',
  );
});

await step('theme toggle uses View Transitions and persists across reloads', async () => {
  await page.locator('.site-header .header-icon').click();
  await page.waitForTimeout(900);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('canvas.chroma-canvas');
  await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.deepEqual(await swatchHexes(page), ['#0D0221', '#3A0CA3', '#F72585', '#4CC9F0', '#F9F871']);
  assert.equal(await page.locator('.collection-button__count').innerText(), '2');
  await page.locator('.site-header .header-icon').click();
  await page.waitForTimeout(800);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
});

await step('detail dialog closes with Escape and restores page', async () => {
  await page.locator('.primary-nav__link', { hasText: '팔레트 탐색' }).click();
  await page.waitForTimeout(700);
  await page.locator('.palette-card__title').first().click();
  await page.waitForSelector('dialog.detail-dialog[open]');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.detail-dialog[open]'));
});

await step('share link inside the dock copies a valid palette URL', async () => {
  await page.locator('.primary-nav__link', { hasText: '스튜디오' }).click();
  await page.waitForTimeout(800);
  await page.locator('.studio-dock__actions .dock-action').nth(1).click();
  await page.waitForTimeout(250);
  const clip = await readClipboard();
  assert.match(clip, /[?&]p=0D0221-3A0CA3-F72585-4CC9F0-F9F871/);
});

await step('image extractor: upload, validation, sample, k slider, boost and loupe picks', async () => {
  await page.locator('.primary-nav__link', { hasText: '이미지 추출' }).click();
  await page.waitForTimeout(850);
  assert.ok(await page.locator('.dropzone').isVisible());

  // Real upload through the hidden file input.
  await page.locator('input[type=file]').setInputFiles('public/icons/icon-512.png');
  await waitForExtraction(page);
  const uploaded = await extractHexes(page);
  assert.ok(uploaded.length >= 4 && uploaded.length <= 5, `uploaded extracted ${uploaded.length}`);
  assert.ok((await page.locator('.preview-bar__file').innerText()).includes('icon-512.png'));

  // Invalid file is rejected and previous source stays intact.
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not an image'),
  });
  await page.waitForSelector('.extract-alert');
  assert.ok((await page.locator('.extract-alert').innerText()).includes('이미지 파일만'));
  await page.getByRole('button', { name: '오류 메시지 닫기' }).click();
  assert.equal((await extractHexes(page)).length, uploaded.length);

  // Load the neon sample.
  await page.locator('.sample-row--compact .sample-pill').nth(2).click();
  await waitForExtraction(page);
  const neon5 = await extractHexes(page);
  assert.ok(neon5.length >= 4 && neon5.length <= 5, `neon extracted ${neon5.length}`);
  assert.ok((await page.locator('.extract-color__share').first().innerText()).includes('%'));

  // Change k to 8 and enable chroma boost.
  await page.getByRole('button', { name: '8가지 색 추출' }).click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: /생동감 부스트/ }).click();
  await waitForExtraction(page);
  const neon8 = await extractHexes(page);
  assert.ok(neon8.length >= 5 && neon8.length <= 8, `neon8 extracted ${neon8.length}`);
  assert.equal(await page.locator('.extract-color').count(), neon8.length);
  assert.ok(await page.locator('.boost-toggle.is-active').count() === 1);

  // Loupe + eyedropper picks.
  const preview = page.locator('.extract-preview__canvas');
  await preview.scrollIntoViewIfNeeded();
  const box = await preview.boundingBox();
  assert.ok(box && box.width > 200 && box.height > 200);
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.45);
  await page.waitForTimeout(250);
  assert.equal(await page.locator('.loupe.is-visible').count(), 1);
  assert.match(await page.locator('.loupe__hex').innerText(), /^#[0-9A-F]{6}$/);
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.45);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.pick-chip').count(), 1);
  // Same pixel again -> no duplicate pick.
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.45);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.pick-chip').count(), 1);
  // Different pixel -> second pick.
  await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.2);
  await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.2);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.pick-chip').count(), 2);
  assert.equal(await page.locator('.picks-count').innerText(), '2 / 8');

  // Save extracted palette to collection, then apply it to the studio.
  await page.locator('.results-actions .btn').nth(1).click();
  await page.waitForTimeout(300);
  assert.ok(await page.locator('.results-actions .btn.is-active').count() === 1);
  await page.locator('.results-actions__primary').click();
  await page.waitForFunction(() => window.scrollY < 5, null, { timeout: 4000 });
  await page.waitForTimeout(500);
  const dockColors = await swatchHexes(page);
  assert.deepEqual(dockColors, neon8);
  assert.ok((await page.locator('.studio-dock__title h2').innerText()).startsWith('이미지 추출 ·'));
  assert.equal(await page.locator('.collection-button__count').innerText(), '3');
  // The dock grid now shows all extracted colors on a single row on desktop.
  // offsetTop ignores the hover lift transform on a single swatch.
  const ys = await page.locator('.swatch').evaluateAll((els) => els.map((el) => el.offsetTop));
  assert.equal(new Set(ys).size, 1, 'swatches should sit on one row');
});

await step('collection drawer lists, opens, removes and clears saved palettes', async () => {
  await page.locator('.collection-button').click();
  await page.waitForSelector('dialog.drawer-dialog[open]');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.saved-item').count(), 3);
  const firstName = await page.locator('.saved-item__meta strong').first().innerText();
  await page.locator('.saved-item__open').first().click();
  await page.waitForFunction(() => !document.querySelector('dialog.drawer-dialog[open]'));
  await page.waitForFunction(() => window.scrollY < 5, null, { timeout: 4000 });
  assert.equal(await page.locator('.studio-dock__title h2').innerText(), firstName);
  assert.equal(await page.locator('.collection-button__count').innerText(), '3');

  await page.locator('.collection-button').click();
  await page.waitForSelector('dialog.drawer-dialog[open]');
  await page.waitForTimeout(300);
  await page.locator('.saved-item__remove').first().click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.saved-item').count(), 2);
  assert.equal(await page.locator('.collection-button__count').innerText(), '2');
  await page.locator('.drawer__clear').click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.saved-item').count(), 0);
  assert.ok((await page.locator('.collection-empty').innerText()).includes('아직 저장한 팔레트가 없어요'));
  await page.locator('.collection-empty .btn').click();
  await page.waitForFunction(() => !document.querySelector('dialog.drawer-dialog[open]'));
  await page.waitForTimeout(700);
  assert.equal(await page.locator('.collection-button__count').innerText(), '0');
});

await step('no console errors or warnings during the desktop flow', async () => {
  assert.deepEqual(logs, []);
});

await context.close();

/* ========================================================================== */
/* Deep link in a fresh context                                               */
/* ========================================================================== */

console.log('\n[deep link]');
const deepContext = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  colorScheme: 'light',
  locale: 'ko-KR',
  serviceWorkers: 'block',
});
const deepPage = await deepContext.newPage();
const deepLogs = collectLogs(deepPage);
await deepPage.goto(`${base}?p=FFE5D9-FFCAD4-F4ACB7-D88C9A-9D8189&family=brown`, {
  waitUntil: 'load',
});
await deepPage.waitForSelector('canvas.chroma-canvas');
await deepPage.waitForTimeout(1000);

await step('shared palette + family query restore from the URL', async () => {
  assert.deepEqual(await swatchHexes(deepPage), ['#FFE5D9', '#FFCAD4', '#F4ACB7', '#D88C9A', '#9D8189']);
  assert.equal(await deepPage.locator('.studio-dock__title h2').innerText(), '공유된 팔레트');
  assert.equal(await deepPage.locator('.family-chip.is-active').innerText(), '브라운');
  assert.equal(await deepPage.locator('.palette-grid .palette-card').count(), 11);
  assert.deepEqual(deepLogs, []);
});
await deepContext.close();

/* ========================================================================== */
/* Mobile                                                                     */
/* ========================================================================== */

console.log('\n[mobile]');
const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  colorScheme: 'light',
  locale: 'ko-KR',
  serviceWorkers: 'block',
  permissions: ['clipboard-read', 'clipboard-write'],
});
const mobile = await mobileContext.newPage();
const mobileLogs = collectLogs(mobile);
await mobile.goto(base, { waitUntil: 'load' });
await mobile.waitForSelector('canvas.chroma-canvas');
await mobile.waitForTimeout(1100);

await step('mobile hero has no horizontal overflow and shows bottom navigation', async () => {
  const metrics = await mobile.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.equal(metrics.scrollWidth, metrics.innerWidth);
  assert.ok(await mobile.locator('.mobile-nav').isVisible());
  assert.equal(await mobile.locator('.mobile-nav__item').count(), 3);
  assert.equal(await mobile.locator('.primary-nav').isVisible(), false);
});

await step('mobile bottom navigation, detail sheet and backdrop close work', async () => {
  await mobile.locator('.mobile-nav__item', { hasText: '탐색' }).click();
  await mobile.waitForTimeout(900);
  const top = await mobile.locator('#explore-title').evaluate((el) => Math.round(el.getBoundingClientRect().top));
  assert.ok(top > 40 && top < 260, `mobile explore title top ${top}`);
  await mobile.locator('.palette-card__colors').first().click();
  await mobile.waitForSelector('dialog.detail-dialog[open]');
  await mobile.waitForTimeout(450);
  const box = await mobile.locator('dialog.detail-dialog').boundingBox();
  assert.ok(box && box.width === 390, 'mobile sheet should span the viewport');
  await mobile.touchscreen.tap(195, 16);
  await mobile.waitForFunction(() => !document.querySelector('dialog.detail-dialog[open]'));
});

await step('mobile extractor taps and dock stay overflow-free', async () => {
  await mobile.locator('.mobile-nav__item', { hasText: '이미지 추출' }).click();
  await mobile.waitForTimeout(850);
  await mobile.locator('.sample-card').nth(1).click();
  await waitForExtraction(mobile);
  const colors = await extractHexes(mobile);
  assert.ok(colors.length >= 4);
  const metrics = await mobile.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.equal(metrics.scrollWidth, metrics.innerWidth);
  await mobile.locator('.results-actions__primary').tap();
  await mobile.waitForFunction(() => window.scrollY < 5, null, { timeout: 4000 });
  await mobile.waitForTimeout(500);
  assert.deepEqual(await swatchHexes(mobile), colors);
  await mobile.locator('.studio-dock').evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 72, behavior: 'instant' }));
  await mobile.waitForTimeout(400);
  await mobile.screenshot({ path: 'screenshots/mobile-final-dock.png' });
  const swatches = await mobile.locator('.swatch').evaluateAll((els) =>
    els.map((el) => ({
      boxW: Math.round(el.getBoundingClientRect().width),
      hexW: Math.round(el.querySelector('.swatch__hex').getBoundingClientRect().width),
      hexSW: el.querySelector('.swatch__hex').scrollWidth,
    })),
  );
  for (const item of swatches) {
    assert.ok(item.hexSW <= item.boxW, `hex label overflows swatch (${JSON.stringify(item)})`);
  }
});

await step('mobile generation works with touch and update palette', async () => {
  await mobile.locator('.mobile-nav__item', { hasText: '스튜디오' }).click();
  await mobile.waitForTimeout(800);
  const before = await swatchHexes(mobile);
  await mobile.locator('.hero__actions .btn--primary').tap();
  await mobile.waitForTimeout(750);
  const after = await swatchHexes(mobile);
  assert.equal(after.length, 5);
  assert.notDeepEqual(after, before);
  await mobile.screenshot({ path: 'screenshots/mobile-final-hero.png' });
});

await step('no console errors or warnings during the mobile flow', async () => {
  assert.deepEqual(mobileLogs, []);
});
await mobileContext.close();

await browser.close();
console.log(`\nALL PASSED (${passed.length} checks)`);
