// Exercise the production Copper map on real data in desktop and mobile Chromium.
// Local server only, without credentials or external map tile requests.
import { checkMap, copper, full } from './copper-filters.mjs';
import { projectDescription } from '../../../site/copper/project-description.js';
import { verifiedProject } from '../../../site/copper/project-model.js';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const siteDir = resolve(process.argv[2] ?? '../site');
const shots = process.argv[3] ? resolve(process.argv[3]) : null;
const market = JSON.parse(await readFile(join(siteDir, 'market.json'), 'utf8'));
const data = market.developments;
if (!data?.projects?.length) {
  console.log('FAIL  market.json has no development projects');
  process.exit(1);
}
// Each market's full list is its own file (developments/<market>.json), which
// the map downloads when the market opens; check against what it will show.
const headlineCount = data.projects.length;
for (const [city, path] of Object.entries(data.files ?? {})) {
  const file = JSON.parse(await readFile(join(siteDir, path), 'utf8'));
  data.projects = [...data.projects.filter((p) => p.city !== city), ...file.projects];
}
console.log(`market.json: ${headlineCount} headline projects; ${Object.keys(data.files ?? {}).length} market files, ${data.projects.length} projects in all`);
const results = [];
const log = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const iso = /^\d{4}-\d{2}-\d{2}$/;

// ---- Data audit: what the menus will be built from.
const byCity = new Map();
for (const p of data.projects) byCity.set(p.city, [...(byCity.get(p.city) ?? []), p]);
const descriptionCounts = {verified:0, scope:0, filing:0};
for(const project of data.projects) descriptionCounts[projectDescription(project, verifiedProject(project)).basis]++;
console.log('Description coverage:', JSON.stringify(descriptionCounts));
console.log(`\nData: ${data.projects.length} projects, as of ${data.asOf}`);
for (const [city, rows] of [...byCity].sort((a, b) => b[1].length - a[1].length)) {
  const noPin = rows.filter((p) => p.lat == null || p.lng == null).length;
  console.log(`  ${city}: ${rows.length} projects, ${rows.length - noPin} with coordinates, ${rows.filter((p) => p.source === 'city').length} city permits`);
}
const tally = (key) => [...data.projects.reduce((m, p) => m.set(p[key], (m.get(p[key]) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
console.log('  Statuses:', JSON.stringify(tally('status')));
console.log('  Work:', JSON.stringify(tally('work')));
console.log('  Public involvement:', JSON.stringify(tally('isPublic')));
const costs = data.projects.map((p) => p.cost).sort((a, b) => a - b);
console.log(`  Cost: min ${costs[0]}, median ${costs[costs.length >> 1]}, max ${costs.at(-1)}`);
const regs = data.projects.map((p) => p.registered).filter(Boolean).sort();
console.log(`  Filed: ${regs[0]} to ${regs.at(-1)}`);
const unknown = data.projects.filter((p) => p.status === 'Unknown status' || p.status === 'Registered' && p.statusCode != null && ![3005, 3008].includes(p.statusCode));
console.log(`  Unknown TABS status codes: ${unknown.length}${unknown.length ? ` ${JSON.stringify([...new Set(unknown.map((p) => p.statusCode))])}` : ''}`);
log('every project has a city, name and id', data.projects.every((p) => p.city && p.name && p.id));
log('every cost is a positive number', data.projects.every((p) => Number.isFinite(p.cost) && p.cost > 0), `${data.projects.filter((p) => !(p.cost > 0)).length} without`);
log('every type of work is New construction or Addition', data.projects.every((p) => ['New construction', 'Addition'].includes(p.work)));
log('filing dates are YYYY-MM-DD or blank', data.projects.every((p) => !p.registered || iso.test(p.registered)), `${data.projects.filter((p) => !p.registered).length} blank`);
log('coordinates come in pairs', data.projects.every((p) => (p.lat == null) === (p.lng == null)));
// Not a failure: the map keys pins by project, not id. Reported because Follow uses the id.
const seen = new Map();
for (const p of data.projects) seen.set(`${p.city}|${p.id}`, [...(seen.get(`${p.city}|${p.id}`) ?? []), p]);
const dups = [...seen.values()].filter((g) => g.length > 1);
console.log(`  Repeated ids within a metro: ${dups.length} ids, ${dups.reduce((n, g) => n + g.length, 0)} projects`);
for (const g of dups.slice(0, 8)) console.log(`    ${g[0].city} ${g[0].id}: ${g.map((p) => `"${p.name}" ${p.address ?? ''} $${p.cost}`).join(' | ')}`);

// ---- Local server.
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.mjs': 'text/javascript' };
const server = createServer(async (req, res) => {
  const raw = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const path = raw.endsWith('/') ? `${raw}index.html` : raw;
  try {
    let body = await readFile(join(siteDir, path));
    const headers = { 'content-type': types[extname(path)] ?? 'application/octet-stream' };
    // Compressed as GitHub Pages serves it, for the slow-phone timing.
    if (/gzip/.test(req.headers['accept-encoding'] ?? '') && /\.(json|js|css|html|mjs|svg)$/.test(path)) {
      body = gzipSync(body);
      headers['content-encoding'] = 'gzip';
    }
    res.writeHead(200, headers).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const biggest = [...byCity].sort((a, b) => b[1].length - a[1].length)[0][0];

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
if (shots) await mkdir(shots, { recursive: true });
for (const vp of [
  { name: 'desktop', width: 1366, height: 1000 },
  { name: 'phone', width: 390, height: 844, mobile: true }
]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.mobile, hasTouch: !!vp.mobile, deviceScaleFactor: 2 });
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r=>r.abort());
  await checkMap({page,base,byCity,biggest,log,v:vp.name,shots});
  log(vp.name+' no map errors',errors.length===0,errors.join(' | '));
  await ctx.close();
}

// A mid-range phone on a slow connection: Lighthouse's "Slow 4G" (150 ms, 1.6 Mbps down) and a 4x slower CPU.
console.log('\nSlow phone (Slow 4G 1.6 Mbps / 150 ms, CPU 4x slower), gzip as GitHub Pages serves it:');
console.log('| Market | market.json (gzip) | Market file (gzip) | Downloaded | Map ready | Full list |');
console.log('|---|---:|---:|---:|---:|---:|');
const gz = async (path) => (gzipSync(await readFile(join(siteDir, path))).length / 1e6).toFixed(2);
for (const city of ['San Antonio', 'Houston'].filter((c) => byCity.has(c))) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6e6 / 8) * 0.9, uploadThroughput: (750e3 / 8) * 0.9 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let bytes = 0;
  cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
  const t0 = Date.now();
  await page.goto(`${base}#markets&tool=map&view=classic&city=${encodeURIComponent(city)}`);
  await copper(page).locator('#cityLabel').waitFor({state:'attached',timeout:180000});
  const map = Date.now() - t0;
  const want = data.projects.filter((p) => p.city === city).length;
  await full(page,want,180000);
  const fullTime = Date.now() - t0;
  const file = data.files?.[city];
  console.log(`| ${city} | ${await gz('market.json')} MB | ${file ? `${await gz(file)} MB` : '-'} | ${(bytes / 1e6).toFixed(1)} MB | ${(map / 1000).toFixed(1)} s | ${(fullTime / 1000).toFixed(1)} s |`);
  await ctx.close();
}

// A saved link without a view must also enter Copper.
{
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await page.goto(`${base}#markets&tool=map&city=${encodeURIComponent(biggest)}`);
  const frame = page.frameLocator('.copper-workspace iframe');
  const count = byCity.get(biggest).length.toLocaleString('en-US');
  await frame.locator('.stats').filter({hasText: count + ' filings'}).waitFor({timeout: 30000});
  log('Copper loads the complete metro data', await frame.locator('#cityLabel').innerText() === biggest);
  log('Copper offers neighborhood shortcuts', await frame.locator('#districtPicks button').count() === 3);
  await frame.locator('#q').fill('unmatched-terra-query-981236');
  log('Copper text filter clears unmatched projects', (await frame.locator('#total').innerText()).startsWith('0 '));
  await page.goto(base + '#markets&tool=map');
  await frame.locator('#cityLabel').waitFor({timeout:30000});
  log('The bare map route opens Copper', await frame.locator('#cityLabel').isVisible());
  await page.close();
}

const {checkCopperPages} = await import('./copper-pages.mjs');
await checkCopperPages(browser,base,data,log);
await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
