#!/usr/bin/env node
/**
 * End-to-end verification suite for Subtrak's static web build (`dist/`).
 *
 * Uses zero extra dependencies: Node's built-in HTTP server + WebSocket and a
 * local Chromium/Chrome/Edge headless instance over Chrome DevTools Protocol.
 *
 * Usage:
 *   npm run build:web && npm run test:e2e
 *   node scripts/e2e/run-e2e.mjs --shots=path/to/screenshots
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('Missing dist/index.html. Run "npx expo export --platform web --clear" first.');
  process.exit(1);
}

const shotsArg = process.argv.find((a) => a.startsWith('--shots='));
const shotDir = shotsArg ? path.resolve(shotsArg.slice('--shots='.length)) : null;
if (shotDir) {
  fs.rmSync(shotDir, { recursive: true, force: true });
  fs.mkdirSync(shotDir, { recursive: true });
}

const browserCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const browserBin = browserCandidates.find((p) => fs.existsSync(p));
if (!browserBin) {
  console.error('No Chrome/Edge/Chromium binary found. Set CHROME_PATH to run E2E tests.');
  process.exit(1);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/manifest+json; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
};

function resolveCleanUrl(urlPath) {
  const clean = urlPath.split('?')[0].replace(/\/+$/, '') || '/';
  const candidates =
    clean === '/'
      ? ['index.html']
      : [clean.slice(1), `${clean.slice(1)}.html`, `${clean.slice(1)}/index.html`];
  for (const rel of candidates) {
    const full = path.join(distDir, rel);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
  }
  const notFound = path.join(distDir, '+not-found.html');
  return fs.existsSync(notFound) ? notFound : null;
}

const server = http.createServer((req, res) => {
  const file = resolveCleanUrl(req.url || '/');
  if (!file) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(file);
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  fs.createReadStream(file).pipe(res);
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'subtrak-e2e-'));
const cdpPort = 9310 + Math.floor(Math.random() * 500);

const chrome = spawn(
  browserBin,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${userDataDir}`,
    '--window-size=393,852',
    `${baseUrl}/`,
  ],
  { stdio: 'ignore' }
);

let pages;
for (let i = 0; i < 40; i++) {
  try {
    pages = await (await fetch(`http://127.0.0.1:${cdpPort}/json`)).json();
    if (pages.length > 0) break;
  } catch {
    // Wait for Chrome DevTools Protocol to listen
  }
  await new Promise((r) => setTimeout(r, 250));
}
if (!pages?.length) {
  chrome.kill();
  server.close();
  throw new Error('Chrome DevTools Protocol failed to start');
}

const ws = new WebSocket(pages[0].webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));

const logs = { errors: [], warnings: [], exceptions: [], failedRequests: [] };
let ignoreOfflineErrors = false;
let nextId = 1;
const pending = new Map();

ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const det = msg.params.exceptionDetails || {};
    logs.exceptions.push(`${det.text || ''} | ${det.exception?.description || ''}`);
  } else if (msg.method === 'Runtime.consoleAPICalled') {
    const args = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
    if (ignoreOfflineErrors && /ERR_INTERNET_DISCONNECTED|Failed to fetch|network/i.test(args)) {
      return;
    }
    if (msg.params.type === 'error') logs.errors.push(args);
    else if (msg.params.type === 'warning') logs.warnings.push(args);
  } else if (msg.method === 'Network.responseReceived') {
    const { status, url } = msg.params.response;
    if (status >= 400 && url.startsWith(baseUrl)) {
      logs.failedRequests.push(`${status} ${url}`);
    }
  }
});

const call = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

const wait = (ms = 450) => new Promise((r) => setTimeout(r, ms));

async function evalJs(expression) {
  const res = await call('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  }
  return res.result.value;
}

async function setViewport(width, height, mobile = true) {
  await call('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  });
  await wait(200);
}

async function setMedia(features) {
  await call('Emulation.setEmulatedMedia', { features });
  await wait(120);
}

async function setTheme(mode) {
  await setMedia([{ name: 'prefers-color-scheme', value: mode }]);
  await evalJs(`(() => {
    const raw = localStorage.getItem('subtrak-storage-v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      parsed.state.themePreference = ${JSON.stringify(mode)};
      localStorage.setItem('subtrak-storage-v1', JSON.stringify(parsed));
    }
  })()`);
}

async function navigate(route, waitMs = 950) {
  await call('Page.navigate', { url: `${baseUrl}${route}` });
  await wait(waitMs);
}

async function shot(name) {
  if (!shotDir) return;
  const { data } = await call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(shotDir, `${name}.png`), Buffer.from(data, 'base64'));
}

async function checkLayout(label) {
  return evalJs(`(() => {
    const imgs = Array.from(document.querySelectorAll('img'));
    const broken = imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src);
    return {
      label: ${JSON.stringify(label)},
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      brokenImgs: broken.length,
    };
  })()`);
}

async function setInputValue(selector, value) {
  return evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const proto = el.tagName === 'TEXTAREA'
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
}

const checks = {};
const layouts = [];
const vitals = {};

function record(name, ok, detail) {
  checks[name] = { ok: Boolean(ok), detail };
}

try {
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Network.enable');

  // Install Web Vitals observer on every new document load
  await call('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      window.__vitals = { lcp: 0, cls: 0 };
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) window.__vitals.lcp = Math.round(e.startTime);
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (!e.hadRecentInput) window.__vitals.cls = Number((window.__vitals.cls + e.value).toFixed(4));
          }
        }).observe({ type: 'layout-shift', buffered: true });
      } catch {}
    `,
  });

  // ── 0. Browser Demo Mode: Install Subtrak picker (Android/iPhone/Desktop), demo seed, & save install-gate ──
  await setViewport(393, 852, true);
  await setMedia([{ name: 'prefers-color-scheme', value: 'light' }]);
  await navigate('/', 1000);
  await evalJs(`localStorage.clear()`);
  await navigate('/', 1000);

  const demoFlow = await evalJs(`(async () => {
    const btns = () => Array.from(document.querySelectorAll('[role="button"], button, [role="tab"]'));
    const hasInstallCta = btns().some((b) => b.innerText.trim() === 'Install Subtrak');
    const hasDemoCta = btns().some((b) => b.innerText.trim() === 'Try interactive demo');
    const installBtn = btns().find((b) => b.innerText.trim() === 'Install Subtrak');
    if (installBtn) installBtn.click();
    await new Promise((r) => setTimeout(r, 400));
    const dialogText = document.body.innerText;
    const hasAllPlatformTabs =
      dialogText.includes('Android') && dialogText.includes('iPhone') && dialogText.includes('Desktop');
    const androidTab = btns().find((b) => b.getAttribute('role') === 'tab' && b.innerText.trim() === 'Android');
    if (androidTab) androidTab.click();
    await new Promise((r) => setTimeout(r, 200));
    const androidHasBillingMention =
      document.body.innerText.includes('Open billing page') &&
      document.body.innerText.includes('Download Android APK');
    const doneBtn = btns().find((b) => b.innerText.trim() === 'Done');
    if (doneBtn) doneBtn.click();
    await new Promise((r) => setTimeout(r, 350));

    const demoBtn = btns().find((b) => b.innerText.trim() === 'Try interactive demo');
    if (demoBtn) demoBtn.click();
    await new Promise((r) => setTimeout(r, 1100));
    const hasDemoBanner = document.body.innerText.includes('Interactive demo');
    const seededCount = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{}')?.state?.subscriptions?.length || 0;
    return {
      hasInstallCta,
      hasDemoCta,
      hasAllPlatformTabs,
      androidHasBillingMention,
      hasDemoBanner,
      seededCount,
    };
  })()`);

  await navigate('/app/add', 900);
  const saveGate = await evalJs(`(async () => {
    const beforeCount = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{}')?.state?.subscriptions?.length || 0;
    const btns = () => Array.from(document.querySelectorAll('[role="button"], button'));
    const nf = btns().find((b) => b.innerText.includes('Netflix'));
    if (nf) nf.click();
    await new Promise((r) => setTimeout(r, 300));
    const saveBtn = btns().find((b) => b.innerText.trim() === 'Save subscription' || b.innerText.trim() === 'Save');
    if (saveBtn) saveBtn.click();
    await new Promise((r) => setTimeout(r, 450));
    const gateOpened =
      document.body.innerText.includes('Install Subtrak to save') &&
      document.body.innerText.includes('Netflix') &&
      document.body.innerText.includes('direct link to cancel');
    const afterCount = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{}')?.state?.subscriptions?.length || 0;
    return { gateOpened, didNotAdd: afterCount === beforeCount };
  })()`);

  record(
    'browser-demo-mode-and-install-gate',
    demoFlow.hasInstallCta &&
      demoFlow.hasDemoCta &&
      demoFlow.hasAllPlatformTabs &&
      demoFlow.androidHasBillingMention &&
      demoFlow.hasDemoBanner &&
      demoFlow.seededCount >= 5 &&
      saveGate.gateOpened &&
      saveGate.didNotAdd,
    { ...demoFlow, ...saveGate }
  );

  // ── 1. Installed App Mode — Landing page: Hero copy, aria-checked, CWV, Privacy link, PHP import + cap ──
  await setViewport(393, 852, true);
  await setMedia([{ name: 'prefers-color-scheme', value: 'light' }]);
  await navigate('/', 900);
  await evalJs(`localStorage.clear(); localStorage.setItem('subtrak-preview-bypass', '1');`);
  await navigate('/', 1100);
  layouts.push(await checkLayout('landing-393-light'));
  await shot('393-light-landing');

  vitals.landing = await evalJs(`(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      lcpMs: window.__vitals?.lcp ?? 0,
      cls: window.__vitals?.cls ?? 0,
      domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
      loadMs: nav ? Math.round(nav.loadEventEnd) : 0,
    };
  })()`);

  const landingAudit = await evalJs(`(async () => {
    const heroOk = document.body.innerText.includes('Know before a subscription hits your card.');
    const boxes = Array.from(document.querySelectorAll('[role="checkbox"]'));
    const ariaOk =
      boxes.filter((b) => b.getAttribute('aria-checked') === 'true').length === 3 &&
      boxes.filter((b) => b.getAttribute('aria-checked') === 'false').length === 12;
    const privLink = Array.from(document.querySelectorAll('[role="link"], a')).find(
      (el) => el.innerText.trim() === 'Privacy'
    );
    const allBtns = () => Array.from(document.querySelectorAll('[role="tab"], [role="button"], button'));
    const php = allBtns().find((b) => b.innerText.trim() === 'PHP');
    if (php) php.click();
    await new Promise((r) => setTimeout(r, 250));
    const fourth = document.querySelector('[role="checkbox"][aria-checked="false"]');
    if (fourth) fourth.click();
    await new Promise((r) => setTimeout(r, 300));
    const cta = allBtns().find((b) => /Track first 3 in Subtrak/i.test(b.innerText));
    const wrapText = cta?.parentElement?.innerText || '';
    const capTextOk = wrapText.includes('Free tracks 3 active plans');
    if (cta) cta.click();
    await new Promise((r) => setTimeout(r, 1100));
    const st = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{}')?.state;
    const netflix = (st?.subscriptions || []).find((s) => s.name === 'Netflix');
    return {
      heroOk,
      ariaOk,
      hasPrivacyLink: Boolean(privLink),
      capTextOk,
      homeCurrency: st?.homeCurrency,
      count: st?.subscriptions?.length,
      netflixPhp: netflix?.currency === 'PHP' && netflix?.amount > 500,
    };
  })()`);
  record(
    'landing-hero-aria-cap-php-import',
    landingAudit.heroOk &&
      landingAudit.ariaOk &&
      landingAudit.hasPrivacyLink &&
      landingAudit.capTextOk &&
      landingAudit.homeCurrency === 'PHP' &&
      landingAudit.count === 3 &&
      landingAudit.netflixPhp,
    landingAudit
  );

  // ── 2. First-run Onboarding at 360px: No glass-on-glass, zero clipped AUD, 3-plan cap + Undo ──
  await setViewport(360, 780, true);
  await evalJs(`localStorage.clear(); localStorage.setItem('subtrak-preview-bypass', '1');`);
  await navigate('/app', 1050);
  layouts.push(await checkLayout('onboarding-360-light'));
  await shot('02-onboarding-360-light');

  const onboardingCheck = await evalJs(`(async () => {
    const frostedDocks = document.querySelectorAll('[data-frosted="dock"]').length;
    const frostedPills = document.querySelectorAll('[data-frosted="pill"]').length;
    const currencyTabs = Array.from(document.querySelectorAll('[aria-label="Home currency"] [role="tab"]'));
    const audTab = currencyTabs.find((el) => el.innerText.trim() === 'AUD');
    const card = audTab?.closest('[aria-label="Home currency"]')?.parentElement;
    const audFits = Boolean(
      audTab && card && audTab.getBoundingClientRect().right <= card.getBoundingClientRect().right + 1
    );
    const controls = () => Array.from(document.querySelectorAll('[role="checkbox"], [role="button"], button'));
    const phpTab = currencyTabs.find((el) => el.innerText.trim() === 'PHP');
    if (phpTab) phpTab.click();
    await new Promise((r) => setTimeout(r, 200));
    const yt = controls().find((b) => b.innerText.includes('YouTube Premium'));
    if (yt) yt.click();
    await new Promise((r) => setTimeout(r, 200));
    const disney = controls().find((b) => b.innerText.includes('Disney+'));
    if (disney) disney.click();
    await new Promise((r) => setTimeout(r, 250));
    const capToast = document.body.innerText.includes('Free includes up to 3 active subscriptions');
    const commitBtn = controls().find((b) => /Start tracking 3 plans/i.test(b.innerText));
    if (commitBtn) commitBtn.click();
    await new Promise((r) => setTimeout(r, 450));
    const committedState = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{}')?.state;
    const afterCommit = committedState?.subscriptions?.length || 0;
    const savedInPhp = (committedState?.subscriptions || []).every((s) => s.currency === 'PHP');
    const undoBtn = controls().find((b) => b.innerText.trim() === 'Undo');
    if (undoBtn) undoBtn.click();
    await new Promise((r) => setTimeout(r, 450));
    const afterUndo = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{}')?.state?.subscriptions?.length || 0;
    return {
      frostedDocks,
      frostedPills,
      currencyCount: currencyTabs.length,
      audFits,
      capToast,
      afterCommit,
      savedInPhp,
      afterUndo,
    };
  })()`);
  record(
    'onboarding-360-no-glass-stack-unclipped-currency-and-cap',
    onboardingCheck.frostedDocks === 0 &&
      onboardingCheck.frostedPills === 1 &&
      onboardingCheck.currencyCount === 7 &&
      onboardingCheck.audFits &&
      onboardingCheck.capToast &&
      onboardingCheck.afterCommit === 3 &&
      onboardingCheck.savedInPhp &&
      onboardingCheck.afterUndo === 0,
    onboardingCheck
  );

  // ── 3. Adversarial Form Validation, Stale Template Reset, Free Cap No-Deadlock, Unicode/XSS, Double-Submit & Deep-Link Edit ──
  await setViewport(393, 852, true);
  await navigate('/app/add', 1000);
  layouts.push(await checkLayout('add-pick-393-light'));
  await shot('393-light-add');

  // Tap a template (Netflix), go back to Templates, then tap Create custom -> must clear stale fields
  const customReset = await evalJs(`(async () => {
    const btns = () => Array.from(document.querySelectorAll('[role="button"], button'));
    const nf = btns().find((b) => b.innerText.includes('Netflix'));
    if (nf) nf.click();
    await new Promise((r) => setTimeout(r, 250));
    const back = btns().find((b) => b.innerText.includes('Templates'));
    if (back) back.click();
    await new Promise((r) => setTimeout(r, 250));
    const custom = btns().find((b) => b.innerText.includes('Create custom subscription'));
    if (custom) custom.click();
    await new Promise((r) => setTimeout(r, 250));
    return {
      nameAfterReset: document.querySelector('input[placeholder*="Netflix"]')?.value ?? null,
      amtAfterReset: document.querySelector('input[placeholder="15.49"]')?.value ?? null,
    };
  })()`);
  record(
    'add-custom-resets-stale-template-fields',
    customReset.nameAfterReset === '' && customReset.amtAfterReset === '',
    customReset
  );

  // Empty & spaces-only name + invalid amount
  await setInputValue('input[placeholder*="Netflix"]', '   ');
  await setInputValue('input[placeholder="15.49"]', '15abc');
  await evalJs(`(() => {
    const save = Array.from(document.querySelectorAll('[role="button"], button')).find((b) => b.innerText.trim() === 'Save');
    if (save) save.click();
  })()`);
  await wait(250);
  const formErrors = await evalJs(`({
    nameErr: document.body.innerText.includes('Enter a service name.'),
    amtErr: document.body.innerText.includes('Enter a valid price amount.'),
  })`);

  // Code-like XSS payload + emoji/Unicode + comma price + rapid double click
  const weirdName = '🎬 <img src=x onerror=window.__xss=1> 映画';
  await setInputValue('input[placeholder*="Netflix"]', weirdName);
  await setInputValue('input[placeholder="15.49"]', '1,500');
  await evalJs(`(() => {
    const save = Array.from(document.querySelectorAll('[role="button"], button')).find((b) => b.innerText.trim() === 'Save');
    if (save) { save.click(); save.click(); }
  })()`);
  await wait(850);
  const adversarialSave = await evalJs(`(() => {
    const st = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{}')?.state;
    const matches = (st?.subscriptions || []).filter((s) => s.name === ${JSON.stringify(weirdName)});
    return {
      xssExecuted: Boolean(window.__xss),
      matchCount: matches.length,
      savedAmount: matches[0]?.amount,
      savedId: matches[0]?.id,
    };
  })()`);

  // Deep-link reload edit
  await navigate(`/app/add?id=${adversarialSave.savedId}`, 950);
  const hydratedName = await evalJs(`document.querySelector('input[placeholder*="Netflix"]')?.value || ''`);
  await setInputValue('input[placeholder="15.49"]', '1,650');
  await evalJs(`(() => {
    const save = Array.from(document.querySelectorAll('[role="button"], button')).find((b) => b.innerText.trim() === 'Save');
    if (save) save.click();
  })()`);
  await wait(700);
  const editedAmount = await evalJs(`(() => {
    const st = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{}')?.state;
    return (st?.subscriptions || []).find((s) => s.id === ${JSON.stringify(adversarialSave.savedId)})?.amount;
  })()`);

  record(
    'adversarial-forms-xss-unicode-and-deeplink-edit',
    formErrors.nameErr &&
      formErrors.amtErr &&
      !adversarialSave.xssExecuted &&
      adversarialSave.matchCount === 1 &&
      adversarialSave.savedAmount === 1500 &&
      hydratedName === weirdName &&
      editedAmount === 1650,
    { ...formErrors, ...adversarialSave, hydratedName, editedAmount }
  );

  // ── 4. Backup Round-Trip (Export -> Wipe -> Restore into Empty -> Undo) ──
  const today = new Date().toISOString().slice(0, 10);
  const plusDays = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
  const backupJson = JSON.stringify({
    app: 'Subtrak',
    version: 1,
    exportedAt: new Date().toISOString(),
    homeCurrency: 'PHP',
    paymentMethods: ['GCash', 'Maya', 'BPI'],
    subscriptions: [
      {
        id: 'rt_1',
        templateId: 'netflix',
        name: 'Netflix',
        amount: 549,
        currency: 'PHP',
        cycleUnit: 'month',
        cycleCount: 1,
        nextBillingDate: plusDays(2),
        categoryId: 'entertainment',
        paymentMethod: 'GCash',
        reminderDaysBefore: 3,
        isTrial: false,
        status: 'active',
        color: '#E50914',
        iconText: 'N',
        priceHistory: [{ id: 'p1', amount: 549, currency: 'PHP', changedAt: today }],
        usageCheckins: [{ id: 'u1', checkedInAt: today }, { id: 'u2', checkedInAt: today }],
      },
      {
        id: 'rt_2',
        templateId: 'chatgpt-plus',
        name: 'ChatGPT Plus',
        amount: 1150,
        currency: 'PHP',
        cycleUnit: 'month',
        cycleCount: 1,
        nextBillingDate: plusDays(3),
        trialEndsAt: plusDays(3),
        categoryId: 'ai_productivity',
        paymentMethod: 'Maya',
        reminderDaysBefore: 3,
        isTrial: true,
        status: 'active',
        color: '#10A37F',
        iconText: 'GP',
        priceHistory: [{ id: 'p2', amount: 1150, currency: 'PHP', changedAt: today }],
        usageCheckins: [],
      },
      {
        id: 'rt_3',
        templateId: 'spotify',
        name: 'Spotify',
        amount: 149,
        currency: 'PHP',
        cycleUnit: 'month',
        cycleCount: 1,
        nextBillingDate: plusDays(10),
        categoryId: 'music',
        paymentMethod: 'BPI',
        reminderDaysBefore: 3,
        isTrial: false,
        status: 'cancelled',
        cancelledAt: today,
        color: '#1DB954',
        iconText: 'SP',
        priceHistory: [{ id: 'p3', amount: 149, currency: 'PHP', changedAt: today }],
        usageCheckins: [],
      },
    ],
  });

  await evalJs(`localStorage.clear(); localStorage.setItem('subtrak-preview-bypass', '1');`);
  await navigate('/app/settings', 1000);
  await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll('[role="button"], button')).find((b) => b.innerText.includes('Import backup'));
    if (btn) btn.click();
  })()`);
  await wait(350);
  await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll('[role="button"], button')).find((b) => b.innerText.includes('Or paste backup JSON'));
    if (btn) btn.click();
  })()`);
  await wait(250);
  await setInputValue('textarea', '{ broken');
  await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll('[role="button"], button')).find((b) => /Check pasted backup/i.test(b.innerText));
    if (btn) btn.click();
  })()`);
  await wait(200);
  const badBackupRejected = await evalJs(`document.body.innerText.includes('valid JSON backup')`);

  await setInputValue('textarea', backupJson);
  await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll('[role="button"], button')).find((b) => /Check pasted backup/i.test(b.innerText));
    if (btn) btn.click();
  })()`);
  await wait(250);
  await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll('[role="button"], button')).find((b) => /Restore 3 subscriptions/i.test(b.innerText));
    if (btn) btn.click();
  })()`);
  await wait(450);

  const restoredState = await evalJs(`(() => {
    const st = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{}')?.state;
    return {
      count: st?.subscriptions?.length,
      currency: st?.homeCurrency,
      pms: st?.paymentMethods,
      activeCount: (st?.subscriptions || []).filter((s) => s.status === 'active').length,
      cancelledCount: (st?.subscriptions || []).filter((s) => s.status === 'cancelled').length,
    };
  })()`);
  record(
    'backup-restore-into-empty-copy',
    badBackupRejected &&
      restoredState.count === 3 &&
      restoredState.currency === 'PHP' &&
      restoredState.activeCount === 2 &&
      restoredState.cancelledCount === 1 &&
      restoredState.pms?.includes('BPI'),
    { badBackupRejected, ...restoredState }
  );

  // ── 5. Liquid Glass Fallback (Reduced Transparency & High Contrast) + Keyboard Tab ──
  await navigate('/app', 1000);
  vitals.overview = await evalJs(`(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      lcpMs: window.__vitals?.lcp ?? 0,
      cls: window.__vitals?.cls ?? 0,
      domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
      loadMs: nav ? Math.round(nav.loadEventEnd) : 0,
    };
  })()`);

  await setMedia([
    { name: 'prefers-color-scheme', value: 'dark' },
    { name: 'prefers-reduced-transparency', value: 'reduce' },
    { name: 'prefers-contrast', value: 'more' },
    { name: 'prefers-reduced-motion', value: 'reduce' },
  ]);
  await wait(250);
  const glassFallback = await evalJs(`(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const el = document.querySelector('[data-frosted="pill"]');
    if (!el) return { found: false };
    void el.offsetHeight;
    const cs = getComputedStyle(el);
    return {
      found: true,
      themeAttr: el.getAttribute('data-theme'),
      elStyle: el.getAttribute('style'),
      mqRT: matchMedia('(prefers-reduced-transparency: reduce)').matches,
      mqHC: matchMedia('(prefers-contrast: more)').matches,
      bg: cs.backgroundColor,
      backdropFilter: cs.backdropFilter || cs.webkitBackdropFilter,
    };
  })()`);
  record(
    'liquid-glass-reduced-transparency-fallback',
    glassFallback.found &&
      glassFallback.backdropFilter === 'none' &&
      /^rgb\(/.test(glassFallback.bg),
    glassFallback
  );

  // Reset media and test keyboard Tab traversal + dark-mode high-contrast focus ring (#30D158)
  await setMedia([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await wait(200);
  for (let i = 0; i < 6; i++) {
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  }
  const focusReach = await evalJs(`(() => {
    const el = document.activeElement;
    return {
      tag: el?.tagName,
      role: el?.getAttribute?.('role'),
      notBody: el !== document.body,
      docTheme: document.documentElement.dataset.theme,
      outlineColor: el ? getComputedStyle(el).outlineColor : null,
    };
  })()`);
  record(
    'keyboard-tab-traversal-and-dark-focus-contrast',
    focusReach.notBody &&
      focusReach.docTheme === 'dark' &&
      focusReach.outlineColor === 'rgb(48, 209, 88)',
    focusReach
  );

  // Verify Save button on /app/add never deadlocks after Free 3-active limit opens PlansSheet
  await evalJs(`(() => {
    const raw = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{"state":{},"version":0}');
    const subs = raw.state.subscriptions || [];
    raw.state.subscriptions = subs.map((s) => ({ ...s, status: 'active' }));
    localStorage.setItem('subtrak-storage-v1', JSON.stringify(raw));
  })()`);
  await setMedia([{ name: 'prefers-color-scheme', value: 'light' }]);
  await navigate('/app/add', 950);
  const saveNoDeadlock = await evalJs(`(async () => {
    const btns = () => Array.from(document.querySelectorAll('[role="button"], button'));
    const custom = btns().find((b) => b.innerText.includes('Create custom subscription'));
    if (custom) custom.click();
    await new Promise((r) => setTimeout(r, 250));
    const setIn = (sel, v) => {
      const el = document.querySelector(sel);
      if (!el) return;
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    setIn('input[placeholder*="Netflix"]', 'Fourth Plan');
    setIn('input[placeholder="15.49"]', '9.99');
    await new Promise((r) => setTimeout(r, 150));
    const save = () => btns().find((b) => b.innerText.trim() === 'Save');
    save()?.click();
    await new Promise((r) => setTimeout(r, 350));
    const firstSheetOpened = document.body.innerText.includes('Free plan tracks up to 3') || document.body.innerText.includes('The free plan tracks up to 3');
    const closeBtn = btns().find((b) => /^Done$/i.test(b.innerText.trim()) || /Close/i.test(b.getAttribute('aria-label') || ''));
    closeBtn?.click();
    await new Promise((r) => setTimeout(r, 350));
    save()?.click();
    await new Promise((r) => setTimeout(r, 350));
    const secondSheetOpened = document.body.innerText.includes('Free plan tracks up to 3') || document.body.innerText.includes('The free plan tracks up to 3');
    return { firstSheetOpened, secondSheetOpened };
  })()`);
  record(
    'add-save-no-deadlock-after-free-limit',
    saveNoDeadlock.firstSheetOpened && saveNoDeadlock.secondSheetOpened,
    saveNoDeadlock
  );
  // Restore back to 2 active + 1 cancelled for remaining checks
  await evalJs(`(() => {
    const raw = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{"state":{},"version":0}');
    if (raw.state.subscriptions?.[2]) raw.state.subscriptions[2].status = 'cancelled';
    localStorage.setItem('subtrak-storage-v1', JSON.stringify(raw));
  })()`);
  await navigate('/app', 900);

  // ── 6. 200% Text/Page Zoom Reflow Check ──
  await evalJs(`document.documentElement.style.zoom = '2'`);
  await wait(200);
  const zoom200 = await checkLayout('overview-393-zoom200');
  await evalJs(`document.documentElement.style.zoom = '1'`);
  record('zoom-200-no-horizontal-overflow', zoom200.overflowX === 0, zoom200);

  // ── 7. Offline Resilience & Reconnect ──
  ignoreOfflineErrors = true;
  await call('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  });
  await wait(250);
  const offlineLocalOk = await evalJs(`(() => {
    const raw = localStorage.getItem('subtrak-storage-v1');
    const subs = JSON.parse(raw || '{}')?.state?.subscriptions || [];
    const navBtn = Array.from(document.querySelectorAll('[role="tab"]')).find((el) => el.innerText.includes('Subs'));
    if (navBtn) navBtn.click();
    return { subsCount: subs.length, clickedSubsTab: Boolean(navBtn) };
  })()`);
  await wait(450);
  const offlineRenderedNetflix = await evalJs(`document.body.innerText.includes('Netflix')`);
  await call('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  ignoreOfflineErrors = false;
  await navigate('/privacy', 900);
  const reconnectedPrivacy = await evalJs(`document.body.innerText.includes('Private by default')`);
  record(
    'offline-client-navigation-and-reconnect',
    offlineLocalOk.subsCount === 3 && offlineRenderedNetflix && reconnectedPrivacy,
    { ...offlineLocalOk, offlineRenderedNetflix, reconnectedPrivacy }
  );

  // ── 8. After Screenshots Sweep Across 393px (Light/Dark), 768px, 1280px, 1920px ──
  const sweepRoutes = [
    ['overview', '/app'],
    ['subscriptions', '/app/subscriptions'],
    ['calendar', '/app/calendar'],
    ['settings', '/app/settings'],
    ['add', '/app/add'],
    ['detail', '/app/detail?id=rt_1'],
    ['away', '/app/away'],
    ['account', '/app/account'],
    ['privacy', '/privacy'],
    ['notfound', '/non-existent-route'],
  ];

  await setViewport(393, 852, true);
  await setTheme('dark');
  for (const [name, route] of sweepRoutes) {
    await navigate(route, 850);
    layouts.push(await checkLayout(`${name}-393-dark`));
    await shot(`393-dark-${name}`);
  }

  await setTheme('light');
  for (const [name, route] of [['overview', '/app'], ['calendar', '/app/calendar'], ['privacy', '/privacy'], ['notfound', '/non-existent-route']]) {
    await navigate(route, 850);
    layouts.push(await checkLayout(`${name}-393-light`));
    await shot(`393-light-${name}`);
  }

  await setViewport(768, 1024, true);
  await setTheme('light');
  for (const [name, route] of [['overview', '/app'], ['calendar', '/app/calendar']]) {
    await navigate(route, 850);
    layouts.push(await checkLayout(`${name}-768-light`));
    await shot(`768-light-${name}`);
  }

  await setViewport(1280, 800, false);
  await setTheme('light');
  for (const [name, route] of [['overview', '/app'], ['calendar', '/app/calendar'], ['settings', '/app/settings']]) {
    await navigate(route, 850);
    layouts.push(await checkLayout(`${name}-1280-light`));
    await shot(`1280-light-${name}`);
  }

  await setViewport(1920, 1080, false);
  await setTheme('dark');
  await navigate('/app', 850);
  layouts.push(await checkLayout('overview-1920-dark'));
  await shot('1920-dark-overview');

  // ── 9. 1,000-Record Stress Test ──
  await setViewport(393, 852, true);
  await setTheme('light');
  await evalJs(`(() => {
    const raw = JSON.parse(localStorage.getItem('subtrak-storage-v1') || '{"state":{},"version":0}');
    const baseDay = ${JSON.stringify(today)};
    const many = [];
    for (let i = 0; i < 1000; i++) {
      const dayOffset = (i % 28) + 1;
      const d = new Date(Date.now() + dayOffset * 86400000).toISOString().slice(0, 10);
      many.push({
        id: 'stress_' + i,
        name: 'Service ' + i,
        amount: 9.99,
        currency: 'USD',
        cycleUnit: 'month',
        cycleCount: 1,
        nextBillingDate: d,
        categoryId: 'other',
        paymentMethod: 'Visa',
        reminderDaysBefore: 3,
        isTrial: false,
        status: 'active',
        color: '#8E8E93',
        iconText: 'S',
        priceHistory: [{ id: 'ph_' + i, amount: 9.99, currency: 'USD', changedAt: baseDay }],
        usageCheckins: [],
        createdAt: baseDay,
        updatedAt: baseDay,
      });
    }
    raw.state.subscriptions = many;
    raw.state.hasCompletedOnboarding = true;
    localStorage.setItem('subtrak-storage-v1', JSON.stringify(raw));
  })()`);
  const stressStart = Date.now();
  await navigate('/app', 1100);
  const stressOverview = await evalJs(`({
    has1000: document.body.innerText.includes('1000') || document.body.innerText.includes('1,000'),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  })`);
  await navigate('/app/subscriptions', 1100);
  const stressSubs = await evalJs(`({
    hasCount: document.body.innerText.includes('1000 subscriptions'),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  })`);
  const stressElapsedMs = Date.now() - stressStart;
  record(
    'stress-1000-subscriptions',
    stressOverview.has1000 &&
      stressOverview.overflowX === 0 &&
      stressSubs.hasCount &&
      stressSubs.overflowX === 0,
    { ...stressOverview, ...stressSubs, stressElapsedMs }
  );

  const overflowIssues = layouts.filter((l) => l.overflowX > 0);
  const brokenImgIssues = layouts.filter((l) => l.brokenImgs > 0);
  const failedChecks = Object.entries(checks).filter(([, v]) => !v.ok);

  const summary = {
    checks,
    vitals,
    layoutCount: layouts.length,
    failedCheckCount: failedChecks.length,
    overflowIssues,
    brokenImgIssues,
    consoleErrors: logs.errors,
    consoleWarnings: logs.warnings,
    exceptions: logs.exceptions,
    failedRequests: logs.failedRequests,
  };

  console.log(JSON.stringify(summary, null, 2));

  if (
    failedChecks.length > 0 ||
    overflowIssues.length > 0 ||
    brokenImgIssues.length > 0 ||
    logs.errors.length > 0 ||
    logs.warnings.length > 0 ||
    logs.exceptions.length > 0 ||
    logs.failedRequests.length > 0
  ) {
    process.exitCode = 1;
  }
} finally {
  ws.close();
  chrome.kill();
  server.close();
  await new Promise((r) => setTimeout(r, 300));
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {
    // Ignore Windows temp handle cleanup race
  }
}
