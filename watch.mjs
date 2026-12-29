// Tesla Model Y watcher. On the Model Y order page, Tesla offers "Similar Designs
// Available Sooner": real cars at nearby stores. This script asks Tesla for that same
// list every few minutes and sends a phone alert (ntfy app) when a car you want appears.
// Tesla refuses plain web requests, so it opens a normal Chrome window, off-screen, and
// asks from inside the order page. Your settings are in config.json (see README.md).
//   node watch.mjs                run until you stop it
//   node watch.mjs --once         check one time
//   node watch.mjs --once --dry   check one time and print the alert instead of sending it
//   node watch.mjs --test-push    send one test alert and stop
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = join(HERE, 'config.json');
if (!existsSync(CONFIG)) { console.error('No config.json yet. Copy config.example.json to config.json and put your settings in it.'); process.exit(1); }
const cfg = { checkEveryMinutes: 5, includeOnTheWay: true, onlyTrims: [], skipTrims: [], debugPort: 9399, ...JSON.parse(readFileSync(CONFIG, 'utf8')) };
const SEEN = join(HERE, 'seen.json');
const LOG = join(HERE, 'watch.log');
const CHROME = cfg.chromePath || {
  win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
}[process.platform] || '/usr/bin/google-chrome';
const PROFILE = join(HERE, 'chrome-profile');
const MODEL_NAME = 'Model Y';
const ORDER_PAGE = 'https://www.tesla.com/modely/design';
const ONCE = process.argv.includes('--once');
const TEST = process.argv.includes('--test-push');
const DRY = process.argv.includes('--dry');
if (!DRY && (!cfg.ntfyTopic || cfg.ntfyTopic.startsWith('CHANGE-ME'))) { console.error('Set your own ntfyTopic in config.json first (see README.md).'); process.exit(1); }

const log = (...a) => { const line = new Date().toISOString() + ' ' + a.join(' '); console.log(line); try { appendFileSync(LOG, line + '\n'); } catch {} };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ascii = s => String(s).replace(/[^\x20-\x7e]/g, '');

async function push(title, body, { click, priority = 'high', tags = 'red_car' } = {}) {
  if (DRY) { log('DRY push:', title, '|', body.replace(/\n/g, ' / ')); return false; }
  const headers = { Title: ascii(title), Priority: priority, Tags: tags };
  if (click) { headers.Click = click; headers.Actions = 'view, Open Tesla, ' + click; }
  const r = await fetch('https://ntfy.sh/' + cfg.ntfyTopic, { method: 'POST', headers, body });
  log('push', r.status, ascii(title));
  return r.ok;
}

if (TEST) {
  await push('Tesla watcher test', 'This is a test. When Tesla marks a ' + MODEL_NAME + ' near ' + cfg.zip + ' as available, you will get an alert like this.', { tags: 'white_check_mark', priority: 'default', click: ORDER_PAGE });
  process.exit(0);
}

// Only one watcher at a time: a second copy exits (exit code 0).
if (!ONCE && !DRY) {
  await new Promise(res => {
    const lock = createServer();
    lock.once('error', () => { console.log('another watcher is already running'); process.exit(0); });
    lock.listen(cfg.debugPort - 1, '127.0.0.1', () => { lock.unref(); res(); });
  });
}
process.on('unhandledRejection', e => log('unexpected error:', e?.message ?? e));

const seen = new Set(existsSync(SEEN) ? JSON.parse(readFileSync(SEEN, 'utf8')) : []);
const saveSeen = () => writeFileSync(SEEN, JSON.stringify([...seen]));

// The question the order page asked in December 2026. Used only when we miss the page's own.
const FALLBACK_QUERY = { country: 'US', lat: 0, lon: 0, model: 'my', language: 'en',
  options: '$APFA,$MDLY,$IBB6,$STY5B,$MTY97,$CPF0,$SC04,$PN01,$WY18P', price: 39990, regionCode: 'CA',
  isApproximateMatch: true, exactMatchUpstream: false, configuratorTrims: ['$MTY97', '$MTY94', '$MTY96', '$MTY83', '$MTY70'],
  configuratorOptions: { PAINT: ['$PN01', '$PPSW', '$PB02', '$PX02', '$PB00', '$PR01', '$PN00', '$PN03'],
    WHEELS: ['$WY18P', '$WY19P', '$WY20B', '$WY19L', '$WY20L', '$WY21A'], INTERIOR_PACKAGE: [], STEERING_WHEEL: [] },
  optionsByGroup: {}, retry: 0, includeAll: true };

let chrome = null, browser = null, page = null, query = null, pageLoadedAt = 0, browserStartedAt = 0;

async function connect() {
  const url = 'http://127.0.0.1:' + cfg.debugPort;
  try { return await puppeteer.connect({ browserURL: url, defaultViewport: null }); } catch {}
  if (!existsSync(CHROME)) throw new Error('Chrome not found at ' + CHROME + ' (set chromePath in config.json)');
  if (!existsSync(PROFILE)) mkdirSync(PROFILE, { recursive: true });
  chrome = spawn(CHROME, ['--remote-debugging-port=' + cfg.debugPort, '--user-data-dir=' + PROFILE,
    '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-notifications',
    '--window-position=-2400,-2400', '--window-size=1200,800', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { await sleep(1000); try { return await puppeteer.connect({ browserURL: url, defaultViewport: null }); } catch {} }
  throw new Error('Chrome did not start');
}

async function closeBrowser() {
  try { await browser?.close(); } catch {}
  try { chrome?.kill(); } catch {}
  browser = page = chrome = null;
}

async function ensurePage() {
  const now = Date.now();
  if (browser && now - browserStartedAt > 6 * 3600e3) { log('restarting Chrome (6 h)'); await closeBrowser(); }
  if (!browser) { browser = await connect(); browserStartedAt = now; page = null; }
  if (!page || now - pageLoadedAt > 3600e3) {
    page = (await browser.pages())[0] ?? await browser.newPage();
    let base = null;
    const onResp = r => { if (r.url().includes('/configurator/api/v4/is-available')) base ??= r.url(); };
    page.on('response', onResp);
    await page.goto(ORDER_PAGE + '#overview', { waitUntil: 'networkidle2', timeout: 90000 });
    for (let i = 0; i < 20 && !base; i++) await sleep(500);
    page.off('response', onResp);
    if (/access denied/i.test(await page.title())) { page = null; throw new Error('Tesla page says Access Denied'); }
    // Reuse the page's own question when we caught it (it follows Tesla's current option
    // codes); otherwise use the saved one.
    query = base ? JSON.parse(new URL(base).searchParams.get('query')) : structuredClone(FALLBACK_QUERY);
    if (!base) log('note: using the saved question (the page did not ask this time)');
    Object.assign(query, { lat: cfg.lat, lon: cfg.lng, regionCode: cfg.region, isApproximateMatch: true, includeAll: true, retry: 0 });
    pageLoadedAt = now;
  }
}

async function fetchCars() {
  await ensurePage();
  const res = await page.evaluate(async qs => {
    const r = await fetch('/configurator/api/v4/is-available?query=' + encodeURIComponent(qs));
    return { status: r.status, text: await r.text() };
  }, JSON.stringify(query));
  if (res.status !== 200) { pageLoadedAt = 0; throw new Error('Tesla answered ' + res.status); }
  const j = JSON.parse(res.text);
  return [j.ExactMatch, j.ApproximateMatch].flatMap(x => Array.isArray(x) ? x : []);
}

const nice = s => String(s ?? '').trim().toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, m => m.toUpperCase());
const money = n => '$' + Number(n).toLocaleString('en-US');
function describe(c) {
  const price = c.PurchasePrice ?? c.TotalPrice ?? c.Price;
  return [
    [c.Year, c.TrimName].filter(Boolean).join(' '),
    price ? money(price) : null,
    (c.PAINT ?? [])[0] ? nice(c.PAINT[0]) + ' paint' : null,
    isToday(c) ? 'Available today' : 'On its way, about 1-3 weeks',
    'At ' + String(c.FleetAssignedLocationName || c.MetroName || nice(c.City)).trim(),
  ].filter(Boolean).join('\n');
}

// Which cars to alert for. The settings are explained in README.md.
const priceOf = c => Number(c.PurchasePrice ?? c.TotalPrice ?? c.Price);
const isToday = c => c.IsAtLocation === true || c.PreOrderVinLocationStatus === 'AT_LOCATION';
const nameHas = (c, words) => words.some(w => String(c.TrimName ?? '').toLowerCase().includes(w.toLowerCase()));
function wanted(c) {
  if (cfg.maxPrice && !(priceOf(c) <= cfg.maxPrice)) return false;
  if (!cfg.includeOnTheWay && !isToday(c)) return false;
  if (nameHas(c, cfg.skipTrims)) return false;
  return cfg.onlyTrims.length === 0 || nameHas(c, cfg.onlyTrims);
}

// A car that leaves the list and comes back is for sale again, so forget it once a good check
// no longer shows it. Then its return sends a new alert.
function forgetGone(seen, cars) {
  const listed = new Set(cars.map(c => c.Public_Hash));
  let changed = false;
  for (const id of seen) if (!listed.has(id)) { seen.delete(id); changed = true; }
  return changed;
}

let failingSince = 0, lastFailPush = 0;
async function checkOnce() {
  try {
    const cars = await fetchCars();
    failingSince = 0;
    if (forgetGone(seen, cars)) saveSeen();
    const today = cars.filter(wanted);
    const fresh = today.filter(c => c.Public_Hash && !seen.has(c.Public_Hash));
    try { appendFileSync(join(HERE, 'history.jsonl'), JSON.stringify({ at: new Date().toISOString(), cars: cars.map(c => ({ id: c.Public_Hash, trim: c.TrimName, price: priceOf(c), today: c.IsAtLocation === true, where: String(c.FleetAssignedLocationName || c.City || '').trim() })) }) + '\n'); } catch {}
    log('check ok:', cars.length, 'similar cars,', today.length, 'wanted,', fresh.length, 'new');
    if (fresh.length) {
      const body = fresh.map(describe).join('\n\n') + '\n\nBuy: ' + ORDER_PAGE + '\nOn that page, tap "Similar Designs Available Sooner", pick the car, then "Select Design".';
      const nToday = fresh.filter(isToday).length;
      const title = fresh.length === 1
        ? MODEL_NAME + (nToday ? ' available today' : ' available in 1-3 weeks')
        : fresh.length + ' ' + MODEL_NAME + 's available' + (nToday === fresh.length ? ' today' : nToday ? ' (' + nToday + ' today)' : ' in 1-3 weeks');
      if (await push(title, body, { click: ORDER_PAGE, priority: 'urgent' })) { fresh.forEach(c => seen.add(c.Public_Hash)); saveSeen(); }
    }
  } catch (e) {
    log('check failed:', e.message);
    if (!failingSince) failingSince = Date.now();
    if (Date.now() - failingSince > 3600e3 && Date.now() - lastFailPush > 12 * 3600e3) {
      try {
        if (await push('Tesla watcher cannot read the site', 'It has failed for over an hour (' + e.message + '). It keeps trying.', { priority: 'default', tags: 'warning' })) lastFailPush = Date.now();
      } catch (pe) { log('could not send the failure alert:', pe.message); }
    }
    // A refusal ("Access Denied") can stick to a Chrome session for hours, so the next check
    // starts with a fresh one.
    if (/Access Denied|answered 4\d\d/i.test(e.message) && browser) {
      try { const p = (await browser.pages())[0]; const s = await p.createCDPSession(); await s.send('Network.clearBrowserCookies'); log('cleared Tesla cookies'); } catch {}
    }
    await closeBrowser();
  }
}

process.on('SIGINT', async () => { await closeBrowser(); process.exit(0); });
process.on('SIGTERM', async () => { await closeBrowser(); process.exit(0); });

log('watcher started:', MODEL_NAME, 'near', cfg.zip, cfg.maxPrice ? 'up to ' + money(cfg.maxPrice) : 'at any price');
do {
  await checkOnce();
  if (ONCE) break;
  await sleep(Math.max(5, cfg.checkEveryMinutes) * 60e3 * (0.8 + Math.random() * 0.4));
} while (true);
await closeBrowser();
