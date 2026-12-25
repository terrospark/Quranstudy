#!/usr/bin/env node
/**
 * Jariya Flagship App Store & Google Play Screenshot Pipeline
 *
 * Captures the Jariya web build (mobile/dist/), not the phone app, running in headless Chromium via Chrome DevTools Protocol (CDP), then frames
 * them in realistic Titanium iPhone 16 Pro / iPad Pro / Android hardware with
 * matched safe-area status bars, Dynamic Island, and editorial typography.
 *
 * Outputs:
 *   docs/store/screenshots/raw/{iphone-6.7,ipad-12.9,android-phone}/01..06.png
 *   docs/store/screenshots/{iphone-6.7,ipad-12.9,android-phone}/01..06.png
 *   docs/store/screenshots/google-play/feature-graphic-1024x500.png
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const DIST_DIR = path.join(REPO_ROOT, 'mobile/dist');
const FONTS_DIR = path.join(REPO_ROOT, 'mobile/assets/fonts');
const ASSETS_DIR = path.join(REPO_ROOT, 'mobile/assets');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell'),
  path.join(os.homedir(), '.cache/ms-playwright/chromium-1254/chrome-linux64/chrome'),
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
].filter(Boolean);

const CHROME = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME) {
  console.error('Chromium not found.');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.widths': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(rootDir, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(rootDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function launchChrome() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jariya-cdp-'));
  const port = 9222 + Math.floor(Math.random() * 600);
  const args = [
    ...(CHROME.includes('headless-shell') ? [] : ['--headless=new']),
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-crash-reporter',
    '--hide-scrollbars',
    `--user-data-dir=${userDataDir}`,
    `--remote-debugging-port=${port}`,
    'about:blank',
  ];
  const proc = spawn(CHROME, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      XDG_CONFIG_HOME: userDataDir,
      XDG_CACHE_HOME: userDataDir,
      HOME: userDataDir,
    },
  });

  const deadline = Date.now() + 15000;
  let wsUrl = null;
  while (Date.now() < deadline) {
    try {
      const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  if (!wsUrl) {
    proc.kill('SIGKILL');
    throw new Error('Timed out waiting for Chrome DevTools Protocol.');
  }
  return { proc, wsUrl, userDataDir };
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.ws.close();
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function evalJs(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`JS error: ${res.exceptionDetails.text}`);
  }
  return res.result?.value;
}

async function clickByText(cdp, patternSource) {
  return evalJs(
    cdp,
    `(() => {
      const rx = new RegExp(${JSON.stringify(patternSource)}, 'i');
      const els = Array.from(document.querySelectorAll('[role="button"], button, a, [tabindex], div, span'));
      const matches = els.filter((el) => {
        const t = (el.innerText || '').trim();
        if (!t || t.length > 90) return false;
        return rx.test(t);
      });
      matches.sort((a, b) => (a.innerText || '').length - (b.innerText || '').length);
      const target = matches[0];
      if (!target) return null;
      const clickable = target.closest('[role="button"], button, a, [tabindex]') || target;
      clickable.click();
      return (clickable.innerText || '').trim().slice(0, 60);
    })()`,
  );
}

async function patchReaderStorage(cdp, patchObj) {
  await evalJs(
    cdp,
    `(() => {
      const key = 'jariya.reader';
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 };
      parsed.state = Object.assign({}, parsed.state || {}, ${JSON.stringify(patchObj)});
      localStorage.setItem(key, JSON.stringify(parsed));
    })()`,
  );
}

async function patchThemeStorage(cdp, patchObj) {
  await evalJs(
    cdp,
    `(() => {
      const key = 'jariya.theme';
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 };
      parsed.state = Object.assign({}, parsed.state || {}, ${JSON.stringify(patchObj)});
      localStorage.setItem(key, JSON.stringify(parsed));
    })()`,
  );
}

async function waitForAppSettled(cdp, extraMs = 2000) {
  for (let i = 0; i < 35; i++) {
    const ready = await evalJs(
      cdp,
      `(async () => {
        if (document.readyState !== 'complete') return false;
        await document.fonts.ready;
        const root = document.getElementById('root');
        return Boolean(root && root.innerText && root.innerText.trim().length > 10);
      })()`,
    );
    if (ready) break;
    await sleep(300);
  }
  await sleep(extraMs);
}

async function completeOnboarding(cdp, baseUrl) {
  await cdp.send('Page.navigate', { url: `${baseUrl}/` });
  await waitForAppSettled(cdp, 1800);

  const langBtn = await clickByText(cdp, '^Continue$');
  if (langBtn) {
    console.log('Onboarding step 1:', langBtn);
    await sleep(1400);
  }

  const levelBtn =
    (await clickByText(cdp, 'I read comfortably')) ||
    (await clickByText(cdp, 'Skip for now'));
  if (levelBtn) {
    console.log('Onboarding step 2:', levelBtn.replace(/\s+/g, ' '));
    await sleep(1600);
  }
}

async function captureViewport(cdp, outPath, width, height, scale) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: scale,
    mobile: width < 700,
  });
  await sleep(400);
  const { data } = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
  });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
}

const SCREENS = [
  {
    id: '01-mushaf-reader',
    route: '/reader/67',
    statusBarBg: '#F6F1E4',
    statusBarDark: false,
    beforeNavigate: async (cdp) => {
      await patchThemeStorage(cdp, { family: 'lapis', appearance: 'light' });
      await patchReaderStorage(cdp, { mushafStyle: 'green', layout: 'mushaf', motionChosen: true });
    },
    setup: async (cdp) => {
      await waitForAppSettled(cdp, 4000);
      await clickByText(cdp, '^Skip tips$');
      await sleep(700);
      await clickByText(cdp, '^Mushaf$');
      await sleep(1500);
      await clickByText(cdp, '^Skip tips$');
      await clickByText(cdp, '^Start reading$');
      await sleep(3000);
    },
    eyebrow: 'Mushaf reader',
    headline: 'Read the Mushaf<br/>page by page.',
    subtitle: 'The printed Madinah page, with recitation that follows along.',
    themeBg: 'radial-gradient(ellipse 90% 55% at 50% 85%, rgba(200,146,42,0.22) 0%, transparent 65%), linear-gradient(160deg, #0B1133 0%, #192B7A 52%, #0F1846 100%)',
    eyebrowBg: 'rgba(200, 146, 42, 0.22)',
    eyebrowBorder: 'rgba(247, 223, 158, 0.28)',
    eyebrowFg: '#F7DF9E',
    headlineFg: '#FFFFFF',
    subtitleFg: 'rgba(236, 239, 250, 0.84)',
    glowColor: 'rgba(200, 146, 42, 0.28)',
  },
  {
    id: '02-word-study',
    route: '/reader/67',
    statusBarBg: '#FDFBF6',
    statusBarDark: false,
    beforeNavigate: async (cdp) => {
      await patchThemeStorage(cdp, { family: 'lapis', appearance: 'light' });
      await patchReaderStorage(cdp, { mushafStyle: 'green', layout: 'verses' });
    },
    setup: async (cdp) => {
      await waitForAppSettled(cdp, 4000);
      await clickByText(cdp, '^Skip tips$');
      await sleep(700);
    },
    eyebrow: 'Word by word',
    headline: 'Understand<br/>every word.',
    subtitle: 'Meaning under each word, with translation, tafsir and Arabic roots.',
    themeBg: 'radial-gradient(ellipse 80% 50% at 50% 90%, rgba(35,56,154,0.14) 0%, transparent 65%), linear-gradient(165deg, #FAF8F3 0%, #ECEEF7 100%)',
    eyebrowBg: 'rgba(35, 56, 154, 0.09)',
    eyebrowBorder: 'rgba(35, 56, 154, 0.18)',
    eyebrowFg: '#23389A',
    headlineFg: '#141A33',
    subtitleFg: '#3D4460',
    glowColor: 'rgba(35, 56, 154, 0.18)',
  },
  {
    id: '03-arabic-ladder',
    route: '/learn',
    statusBarBg: '#F6F1E4',
    statusBarDark: false,
    beforeNavigate: async (cdp) => {
      await patchThemeStorage(cdp, { family: 'lapis', appearance: 'light' });
    },
    setup: async (cdp) => {
      await waitForAppSettled(cdp, 4000);
    },
    eyebrow: 'Arabic Ladder',
    headline: 'Learn Arabic<br/>step by step.',
    subtitle: 'Short lessons, from the first letters upward.',
    themeBg: 'radial-gradient(ellipse 90% 55% at 50% 85%, rgba(200,146,42,0.22) 0%, transparent 65%), linear-gradient(160deg, #0B1133 0%, #192B7A 52%, #0F1846 100%)',
    eyebrowBg: 'rgba(200, 146, 42, 0.22)',
    eyebrowBorder: 'rgba(247, 223, 158, 0.28)',
    eyebrowFg: '#F7DF9E',
    headlineFg: '#FFFFFF',
    subtitleFg: 'rgba(236, 239, 250, 0.84)',
    glowColor: 'rgba(200, 146, 42, 0.28)',
  },
  {
    id: '04-prayer-times',
    route: '/today',
    statusBarBg: '#F6F1E4',
    statusBarDark: false,
    beforeNavigate: async (cdp) => {
      await patchThemeStorage(cdp, { family: 'lapis', appearance: 'light' });
    },
    setup: async (cdp) => {
      await waitForAppSettled(cdp, 4000);
    },
    eyebrow: 'Today',
    headline: 'Your day,<br/>around the prayer.',
    subtitle: 'Prayer times, Qibla, mosques nearby and your Daily Portion.',
    themeBg: 'radial-gradient(ellipse 80% 50% at 50% 90%, rgba(35,56,154,0.14) 0%, transparent 65%), linear-gradient(165deg, #FAF8F3 0%, #ECEEF7 100%)',
    eyebrowBg: 'rgba(35, 56, 154, 0.09)',
    eyebrowBorder: 'rgba(35, 56, 154, 0.18)',
    eyebrowFg: '#23389A',
    headlineFg: '#141A33',
    subtitleFg: '#3D4460',
    glowColor: 'rgba(35, 56, 154, 0.18)',
  },
  {
    id: '05-adhkar',
    route: '/adhkar',
    statusBarBg: '#192B7A',
    statusBarDark: true,
    homeBarBg: '#F6F1E4',
    homeBarDark: false,
    beforeNavigate: async (cdp) => {
      await patchThemeStorage(cdp, { family: 'lapis', appearance: 'light' });
    },
    setup: async (cdp) => {
      await waitForAppSettled(cdp, 4000);
    },
    eyebrow: 'Fortress of the Muslim',
    headline: 'Adhkar for<br/>every moment.',
    subtitle: 'Arabic, meaning, transliteration and audio.',
    themeBg: 'radial-gradient(ellipse 85% 50% at 50% 88%, rgba(200,146,42,0.16) 0%, transparent 65%), linear-gradient(160deg, #FBF8F1 0%, #EFE4CC 100%)',
    eyebrowBg: 'rgba(122, 86, 16, 0.1)',
    eyebrowBorder: 'rgba(122, 86, 16, 0.22)',
    eyebrowFg: '#7A5610',
    headlineFg: '#141A33',
    subtitleFg: '#3D4460',
    glowColor: 'rgba(200, 146, 42, 0.22)',
  },
  {
    id: '06-mushaf-night',
    route: '/reader/36',
    statusBarBg: '#0D1230',
    statusBarDark: true,
    beforeNavigate: async (cdp) => {
      await patchThemeStorage(cdp, { family: 'lapis', appearance: 'dark' });
      await patchReaderStorage(cdp, { mushafStyle: 'night', layout: 'mushaf', motionChosen: true });
    },
    setup: async (cdp) => {
      await waitForAppSettled(cdp, 4000);
      await clickByText(cdp, '^Skip tips$');
      await sleep(700);
      await clickByText(cdp, '^Mushaf$');
      await sleep(1500);
      await clickByText(cdp, '^Skip tips$');
      await clickByText(cdp, '^Start reading$');
      await sleep(3000);
    },
    eyebrow: 'Free forever',
    headline: 'Calm reading<br/>at night.',
    subtitle: 'No ads. No paywalls. No tracking.',
    themeBg: 'radial-gradient(ellipse 85% 55% at 50% 82%, rgba(224,180,88,0.2) 0%, transparent 65%), linear-gradient(160deg, #060814 0%, #0D122B 55%, #141B3E 100%)',
    eyebrowBg: 'rgba(224, 180, 88, 0.16)',
    eyebrowBorder: 'rgba(224, 180, 88, 0.3)',
    eyebrowFg: '#E8C97F',
    headlineFg: '#F5F6FA',
    subtitleFg: '#B3B8D1',
    glowColor: 'rgba(224, 180, 88, 0.24)',
  },
];

// Capture viewport heights leave room for the realistic status bar + home indicator inside the bezel!
const TARGETS = [
  {
    dir: 'iphone-6.7',
    width: 1290,
    height: 2796,
    viewW: 430,
    scale: 3,
    isTablet: false,
    isAndroid: false,
    paddingTop: 112,
    eyebrowSize: 23,
    headlineSize: 92,
    subtitleSize: 35,
    headerGap: 22,
    deviceMarginTop: 58,
    deviceWidth: 970,
    deviceHeight: 2094,
    deviceRadius: 112,
    bezelPad: 18,
    statusBarH: 108,
    homeBarH: 48,
  },
  {
    dir: 'ipad-12.9',
    width: 2048,
    height: 2732,
    viewW: 1024,
    scale: 2,
    isTablet: true,
    isAndroid: false,
    paddingTop: 96,
    eyebrowSize: 25,
    headlineSize: 98,
    subtitleSize: 38,
    headerGap: 20,
    deviceMarginTop: 54,
    deviceWidth: 1560,
    deviceHeight: 2034,
    deviceRadius: 68,
    bezelPad: 20,
    statusBarH: 64,
    homeBarH: 40,
  },
  {
    dir: 'android-phone',
    width: 1080,
    height: 1920,
    viewW: 360,
    scale: 3,
    isTablet: false,
    isAndroid: true,
    paddingTop: 64,
    eyebrowSize: 18,
    headlineSize: 66,
    subtitleSize: 25,
    headerGap: 14,
    deviceMarginTop: 34,
    deviceWidth: 786,
    deviceHeight: 1388,
    deviceRadius: 72,
    bezelPad: 14,
    statusBarH: 66,
    homeBarH: 34,
  },
];

// The capture has exactly the shape of the frame's opening, so no edge of the screen is trimmed.
for (const t of TARGETS) {
  const openW = t.deviceWidth - 2 * t.bezelPad;
  const openH = t.deviceHeight - 2 * t.bezelPad - t.statusBarH - t.homeBarH;
  t.viewH = Math.round((t.viewW * openH) / openW);
}

const fontUrl = (name) => `file://${path.join(FONTS_DIR, name)}`;
const assetUrl = (name) => `file://${path.join(ASSETS_DIR, name)}`;

function hardwareStatusBar(target, dark, bg) {
  const fg = dark ? '#F1F2F8' : '#141A33';
  const fontSize = target.isTablet ? 24 : target.isAndroid ? 22 : 30;
  const padX = target.isTablet ? 44 : target.isAndroid ? 40 : 62;
  const island =
    !target.isTablet && !target.isAndroid
      ? `<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:220px;height:54px;background:#08090D;border-radius:999px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,0.06);"></div>`
      : target.isAndroid
      ? `<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:26px;height:26px;background:#08090D;border-radius:50%;"></div>`
      : '';

  return `
    <div style="height:${target.statusBarH}px;background:${bg};color:${fg};display:flex;align-items:center;justify-content:space-between;padding:0 ${padX}px;font-weight:600;font-size:${fontSize}px;position:relative;flex-shrink:0;">
      <span>9:41</span>
      ${island}
      <div style="display:flex;align-items:center;gap:12px;">
        <svg width="${fontSize * 1.05}" height="${fontSize * 0.72}" viewBox="0 0 26 18" fill="${fg}"><rect x="1" y="10" width="4" height="7" rx="1"/><rect x="7" y="7" width="4" height="10" rx="1"/><rect x="13" y="4" width="4" height="13" rx="1"/><rect x="19" y="1" width="4" height="16" rx="1"/></svg>
        <svg width="${fontSize * 0.95}" height="${fontSize * 0.72}" viewBox="0 0 24 18" fill="none" stroke="${fg}" stroke-width="2.2" stroke-linecap="round"><path d="M2 6.5C7.5 1.8 16.5 1.8 22 6.5"/><path d="M5.5 10.5C9.2 7.3 14.8 7.3 18.5 10.5"/><circle cx="12" cy="14.8" r="1.8" fill="${fg}" stroke="none"/></svg>
        <svg width="${fontSize * 1.4}" height="${fontSize * 0.72}" viewBox="0 0 36 18" fill="none"><rect x="1" y="2" width="30" height="14" rx="4" stroke="${fg}" stroke-width="2"/><rect x="4" y="5" width="23" height="8" rx="2" fill="${fg}"/><rect x="33" y="6" width="2.5" height="6" rx="1" fill="${fg}"/></svg>
      </div>
    </div>
  `;
}

function buildFramedHtml(screenDef, target, rawPngPath) {
  const innerRadius = Math.max(24, target.deviceRadius - target.bezelPad);
  const homeBg = screenDef.homeBarBg ?? screenDef.statusBarBg;
  const homeDark = screenDef.homeBarDark ?? screenDef.statusBarDark;
  const homePill = homeDark ? 'rgba(241,242,248,0.45)' : 'rgba(20,26,51,0.28)';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<style>
@font-face { font-family: 'Bricolage'; src: url('${fontUrl('BricolageGrotesque-Bold.ttf')}') format('truetype'); font-weight: 700; }
@font-face { font-family: 'Instrument'; src: url('${fontUrl('InstrumentSans-Regular.ttf')}') format('truetype'); font-weight: 400; }
@font-face { font-family: 'Instrument'; src: url('${fontUrl('InstrumentSans-SemiBold.ttf')}') format('truetype'); font-weight: 600; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 100%; height: 100%; overflow: hidden; font-family: 'Instrument', sans-serif; }
.canvas {
  width: 100%; height: 100%;
  background: ${screenDef.themeBg};
  padding-top: ${target.paddingTop}px;
  display: flex; flex-direction: column; align-items: center;
  position: relative; overflow: hidden;
}
.pattern {
  position: absolute; inset: 0; opacity: 0.045; pointer-events: none;
  background-image: url("data:image/svg+xml,%3Csvg width='120' height='120' viewBox='0 0 120 120' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%23C8922A' stroke-width='1.1'%3E%3Cpolygon points='60,10 74,46 110,60 74,74 60,110 46,74 10,60 46,46'/%3E%3Crect x='34' y='34' width='52' height='52' transform='rotate(45 60 60)'/%3E%3Ccircle cx='60' cy='60' r='16'/%3E%3C/g%3E%3C/svg%3E");
  background-size: 160px 160px;
}
.copy {
  position: relative; z-index: 2; text-align: center; width: 88%;
  display: flex; flex-direction: column; align-items: center; gap: ${target.headerGap}px;
}
.eyebrow {
  padding: 10px 24px; border-radius: 999px; font-weight: 600;
  letter-spacing: 0.08em; text-transform: uppercase;
  background: ${screenDef.eyebrowBg};
  border: 1.5px solid ${screenDef.eyebrowBorder};
  color: ${screenDef.eyebrowFg};
  font-size: ${target.eyebrowSize}px;
}
.headline {
  font-family: 'Bricolage', sans-serif; font-weight: 700; line-height: 1.05;
  letter-spacing: -0.028em; color: ${screenDef.headlineFg};
  font-size: ${target.headlineSize}px;
}
.subtitle {
  color: ${screenDef.subtitleFg}; font-size: ${target.subtitleSize}px;
  line-height: 1.38; max-width: ${target.isTablet ? '74%' : '88%'};
}
.device-stage {
  position: relative; z-index: 2;
  margin-top: ${target.deviceMarginTop}px;
  display: flex; justify-content: center;
}
.device-glow {
  position: absolute;
  width: ${Math.round(target.deviceWidth * 1.18)}px;
  height: ${Math.round(target.deviceHeight * 0.72)}px;
  top: 80px;
  background: radial-gradient(ellipse at center, ${screenDef.glowColor} 0%, transparent 70%);
  filter: blur(40px);
  pointer-events: none;
}
.titanium-frame {
  position: relative;
  width: ${target.deviceWidth}px;
  height: ${target.deviceHeight}px;
  border-radius: ${target.deviceRadius}px;
  padding: ${target.bezelPad}px;
  background: linear-gradient(145deg, #4A5164 0%, #232734 24%, #141720 55%, #343A4A 100%);
  box-shadow:
    0 56px 130px rgba(5, 8, 24, 0.48),
    0 20px 44px rgba(5, 8, 24, 0.28),
    inset 0 0 0 2.5px rgba(255, 255, 255, 0.22),
    inset 0 0 0 5px rgba(10, 12, 18, 0.85);
}
.btn-side-l1, .btn-side-l2, .btn-side-r {
  position: absolute;
  width: 6px;
  background: linear-gradient(180deg, #5A6276, #282D3B);
  border-radius: 3px;
}
.btn-side-l1 { left: -6px; top: 300px; height: 110px; }
.btn-side-l2 { left: -6px; top: 440px; height: 110px; }
.btn-side-r  { right: -6px; top: 360px; height: 150px; }
.display-glass {
  width: 100%; height: 100%;
  border-radius: ${innerRadius}px;
  overflow: hidden;
  background: ${screenDef.statusBarBg};
  display: flex; flex-direction: column;
}
.app-shot {
  flex: 1;
  width: 100%;
  min-height: 0;
  overflow: hidden;
}
.app-shot img {
  width: 100%; height: 100%;
  object-fit: cover; object-position: top center; display: block;
}
.home-bar {
  height: ${target.homeBarH}px;
  background: ${homeBg};
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
}
.home-pill {
  width: ${target.isTablet ? 360 : 280}px;
  height: 10px;
  border-radius: 999px;
  background: ${homePill};
}
</style>
</head>
<body>
  <div class="canvas">
    <div class="pattern"></div>
    <div class="copy">
      <div class="eyebrow">${screenDef.eyebrow}</div>
      <h1 class="headline">${screenDef.headline}</h1>
      <p class="subtitle">${screenDef.subtitle}</p>
    </div>
    <div class="device-stage">
      <div class="device-glow"></div>
      <div class="titanium-frame">
        ${target.isTablet ? '' : '<div class="btn-side-l1"></div><div class="btn-side-l2"></div><div class="btn-side-r"></div>'}
        <div class="display-glass">
          ${hardwareStatusBar(target, screenDef.statusBarDark, screenDef.statusBarBg)}
          <div class="app-shot">
            <img src="file://${rawPngPath}" />
          </div>
          <div class="home-bar"><div class="home-pill"></div></div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function buildFeatureGraphicHtml(mushafRawPath, nightRawPath) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<style>
@font-face { font-family: 'Bricolage'; src: url('${fontUrl('BricolageGrotesque-Bold.ttf')}') format('truetype'); font-weight: 700; }
@font-face { font-family: 'Instrument'; src: url('${fontUrl('InstrumentSans-Regular.ttf')}') format('truetype'); font-weight: 400; }
@font-face { font-family: 'Instrument'; src: url('${fontUrl('InstrumentSans-SemiBold.ttf')}') format('truetype'); font-weight: 600; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1024px; height: 500px; overflow: hidden; font-family: 'Instrument', sans-serif; }
.fg {
  width: 1024px; height: 500px;
  background: radial-gradient(circle at 75% 55%, rgba(200,146,42,0.22) 0%, transparent 55%), linear-gradient(135deg, #090E29 0%, #192B7A 54%, #10183E 100%);
  position: relative; display: flex; align-items: center; justify-content: space-between;
  padding: 0 50px; color: #FFFFFF; overflow: hidden;
}
.pattern {
  position: absolute; inset: 0; opacity: 0.05; pointer-events: none;
  background-image: url("data:image/svg+xml,%3Csvg width='120' height='120' viewBox='0 0 120 120' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%23C8922A' stroke-width='1.1'%3E%3Cpolygon points='60,10 74,46 110,60 74,74 60,110 46,74 10,60 46,46'/%3E%3Crect x='34' y='34' width='52' height='52' transform='rotate(45 60 60)'/%3E%3Ccircle cx='60' cy='60' r='16'/%3E%3C/g%3E%3C/svg%3E");
  background-size: 160px 160px;
}
.phone-back, .phone-front {
  position: absolute;
  border-radius: 30px;
  padding: 6px;
  background: linear-gradient(145deg, #4F566A, #1B1F2B);
  box-shadow: 0 28px 65px rgba(0,0,0,0.52), inset 0 0 0 1px rgba(255,255,255,0.2);
}
.phone-back {
  width: 215px; height: 420px;
  right: 26px; top: 88px;
  transform: rotate(6deg);
  z-index: 2;
}
.phone-front {
  width: 230px; height: 448px;
  right: 175px; top: 52px;
  transform: rotate(-4deg);
  z-index: 3;
}
.phone-inner {
  width: 100%; height: 100%; border-radius: 24px; overflow: hidden; background: #FAF7F0;
}
.phone-inner img {
  width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block;
}
</style>
</head>
<body>
  <div class="fg">
    <div class="pattern"></div>
    <div style="position:relative;z-index:4;max-width:520px;display:flex;flex-direction:column;gap:16px;">
      <div style="display:flex;align-items:center;gap:14px;">
        <img src="${assetUrl('icon.png')}" style="width:68px;height:68px;border-radius:17px;border:2px solid rgba(255,255,255,0.25);box-shadow:0 10px 24px rgba(0,0,0,0.35);"/>
        <div>
          <div style="font-family:'Bricolage',sans-serif;font-size:40px;line-height:1;">Jariya</div>
          <div style="font-size:13px;font-weight:600;color:#F7DF9E;letter-spacing:0.09em;text-transform:uppercase;margin-top:4px;">By Alameen Foundation</div>
        </div>
      </div>
      <div style="font-family:'Bricolage',sans-serif;font-size:44px;line-height:1.06;letter-spacing:-0.025em;">
        Read, Learn &amp; Memorize<br/>the Quran — Free Forever.
      </div>
      <div style="font-size:18px;color:rgba(241,242,248,0.86);line-height:1.42;">
        Mushaf · Word by word · Arabic lessons · Adhkar · No ads, no tracking.
      </div>
    </div>

    <div class="phone-back">
      <div class="phone-inner" style="background:#14181F;">
        <img src="file://${nightRawPath}"/>
      </div>
    </div>
    <div class="phone-front">
      <div class="phone-inner">
        <img src="file://${mushafRawPath}"/>
      </div>
    </div>
  </div>
</body>
</html>`;
}

async function main() {
  const useExternal = Boolean(process.env.JARIYA_URL);
  const srv = useExternal ? null : await startStaticServer(DIST_DIR);
  const baseUrl = process.env.JARIYA_URL || srv.baseUrl;
  console.log(`Target Jariya app URL: ${baseUrl}`);

  const chrome = await launchChrome();
  const cdp = new CDP(chrome.wsUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  // Prayer times are guessed from the time zone, so the pictures never show where they were taken.
  await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'Africa/Lagos' });

  try {
    for (const target of TARGETS) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: target.viewW,
        height: target.viewH,
        deviceScaleFactor: target.scale,
        mobile: !target.isTablet,
      });

      await completeOnboarding(cdp, baseUrl);

      const only = process.env.ONLY_SCREENS ? new Set(process.env.ONLY_SCREENS.split(',')) : null;
      for (const screenDef of SCREENS) {
        if (only && !only.has(screenDef.id)) continue;
        // Restore device viewport before navigating to the real app route
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: target.viewW,
          height: target.viewH,
          deviceScaleFactor: target.scale,
          mobile: !target.isTablet,
        });

        // Ensure we are on app origin so localStorage patch works
        if (screenDef.beforeNavigate) {
          await cdp.send('Page.navigate', { url: `${baseUrl}/read` });
          await sleep(600);
          await screenDef.beforeNavigate(cdp);
        }

        await cdp.send('Page.navigate', { url: `${baseUrl}${screenDef.route}` });
        await screenDef.setup(cdp);

        const rawPath = path.join(__dirname, 'raw', target.dir, `${screenDef.id}.png`);
        await captureViewport(cdp, rawPath, target.viewW, target.viewH, target.scale);
        console.log(`Captured REAL raw: raw/${target.dir}/${screenDef.id}.png`);

        const tmpHtml = path.join(os.tmpdir(), `jariya-frame-${Date.now()}.html`);
        fs.writeFileSync(tmpHtml, buildFramedHtml(screenDef, target, rawPath), 'utf8');
        await cdp.send('Page.navigate', { url: `file://${tmpHtml}` });
        await sleep(500);
        const framedPath = path.join(__dirname, target.dir, `${screenDef.id}.png`);
        await captureViewport(cdp, framedPath, target.width, target.height, 1);
        fs.rmSync(tmpHtml, { force: true });
        console.log(`Composed framed:   ${target.dir}/${screenDef.id}.png (${target.width}x${target.height})`);
      }
    }

    const mushafRaw = path.join(__dirname, 'raw/iphone-6.7/01-mushaf-reader.png');
    const nightRaw = path.join(__dirname, 'raw/iphone-6.7/06-mushaf-night.png');
    const tmpFg = path.join(os.tmpdir(), `jariya-fg-${Date.now()}.html`);
    fs.writeFileSync(tmpFg, buildFeatureGraphicHtml(mushafRaw, nightRaw), 'utf8');
    await cdp.send('Page.navigate', { url: `file://${tmpFg}` });
    await sleep(500);
    const fgPath = path.join(__dirname, 'google-play/feature-graphic-1024x500.png');
    await captureViewport(cdp, fgPath, 1024, 500, 1);
    fs.rmSync(tmpFg, { force: true });
    console.log('Composed dual-phone feature graphic: google-play/feature-graphic-1024x500.png (1024x500)');
  } finally {
    cdp.close();
    chrome.proc.kill('SIGKILL');
    try {
      fs.rmSync(chrome.userDataDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup race
    }
    if (srv) srv.server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
