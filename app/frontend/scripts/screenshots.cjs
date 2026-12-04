// Dev helper: headless screenshots of the shell for review.
// Needs `npm install --no-save playwright-core` and a Chromium (CHROMIUM=/usr/bin/chromium by default).
// Usage: BASE=http://127.0.0.1:4201 OUT=screenshots/t0 node scripts/screenshots.cjs
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:4201';
const OUT = process.env.OUT || 'screenshots/t0';
const EXE = process.env.CHROMIUM || '/usr/bin/chromium';

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
];

const SHOTS = [
  { name: 'bienvenue', url: '/bienvenue', session: false },
  { name: 'aujourdhui', url: '/aujourdhui', session: 'nadia' },
  { name: 'ca-monte', url: '/ca-monte', session: 'nadia' },
  { name: 'suivi', url: '/suivi?onglet=rythme', session: 'valerie' },
  { name: 'enfants', url: '/enfants', session: 'karim' },
  { name: 'ui-gallery', url: '/ui', session: false, fullPage: true },
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  const external = [];
  const errors = [];
  const apiFallbacks = [];
  for (const vp of VIEWPORTS) {
    for (const shot of SHOTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, locale: 'fr-FR' });
      const page = await context.newPage();
      page.on('request', (r) => {
        const u = r.url();
        if (!u.startsWith(BASE) && !u.startsWith('data:')) external.push(u);
      });
      page.on('response', (r) => r.url().includes('/api/') && r.status() >= 400 && apiFallbacks.push(`${r.status()} ${new URL(r.url()).pathname}`));
      // "Failed to load resource" lines are the /api calls answered by the dev fixtures (no backend): counted above.
      page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(`${shot.name}: ${m.text()}`));
      page.on('pageerror', (e) => errors.push(`${shot.name}: ${e.message}`));
      if (shot.session) {
        // Log in through the UI (welcome → persona) so the real session flow is exercised.
        await page.goto(`${BASE}/bienvenue`, { waitUntil: 'networkidle' });
        const names = { nadia: 'Nadia', karim: 'Karim', valerie: 'Valérie' };
        await page.getByRole('button', { name: new RegExp(names[shot.session]) }).click();
        await page.waitForURL('**/aujourdhui');
      }
      await page.goto(`${BASE}${shot.url}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      const file = path.join(OUT, `${shot.name}-${vp.name}-${vp.width}x${vp.height}.png`);
      await page.screenshot({ path: file, fullPage: !!shot.fullPage });
      console.log('saved', file);
      await context.close();
    }
  }
  // calm-dark check: set data-theme on <html> on a light page.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/bienvenue`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Nadia/ }).click();
  await page.waitForURL('**/aujourdhui');
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'calm-dark'));
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const file = path.join(OUT, 'aujourdhui-calm-dark-mobile-390x844.png');
  await page.screenshot({ path: file });
  console.log('saved', file);
  console.log(`calm-dark body background: ${before} -> ${after}`);
  // Every route of SPEC §3.5 resolves to a page with one h1 and a "… · Relais" title.
  const ROUTES = ['/aujourdhui', '/retour-du-soir', '/carte', '/ca-monte', '/ca-monte/plan-b', '/ca-monte/apres', '/veille',
    '/suivi', '/suivi?onglet=memoire', '/entraide', '/entraide/nouveau', '/entraide/12', '/enfants', '/reglages', '/reglages/confidentialite'];
  for (const r of ROUTES) {
    await page.goto(`${BASE}${r}`, { waitUntil: 'networkidle' });
    const h1 = await page.locator('main h1').allInnerTexts();
    const title = await page.title();
    const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    console.log(`route ${r.padEnd(26)} h1=${JSON.stringify(h1)} title=${JSON.stringify(title)} theme=${theme ?? 'light'}`);
    if (h1.length !== 1) errors.push(`route ${r}: expected one h1, got ${h1.length}`);
  }
  await browser.close();
  console.log(external.length ? `EXTERNAL REQUESTS:\n${[...new Set(external)].join('\n')}` : 'no external requests');
  console.log(`API calls answered by dev fixtures: ${[...new Set(apiFallbacks)].join(', ') || 'none'}`);
  console.log(errors.length ? `CONSOLE ERRORS:\n${errors.join('\n')}` : 'no console errors');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
