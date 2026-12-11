// Замеры скорости Lighthouse (mobile + desktop, N прогонов, медиана) и проверка бюджета.
//
//   node scripts/perf.mjs                          локально: поднимает `serve dist`, 3+3 прогона, проверка budget.json
//   node scripts/perf.mjs --out reports/after      сохранить отчёты и сводку в папку
//   node scripts/perf.mjs --url https://…/novyj-god-2027 --runs 3   замер внешнего URL (без локального сервера)
//   node scripts/perf.mjs --no-budget              только замер, без падения при превышении
//
// npm run perf = сборка + замер + проверка бюджета; код выхода 1, если бюджет превышен.
// Mobile — стандартная эмуляция Lighthouse (Moto G Power, Slow 4G: RTT 150 мс, 1.6 Мбит/с, CPU ×4).
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';
import * as chromeLauncher from 'chrome-launcher';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const RUNS = +opt('--runs', 3);
const OUT = opt('--out', null);
const PORT = 4174;
const cfg = JSON.parse(readFileSync(join(ROOT, 'site.config.json'), 'utf8'));
let URL_ = opt('--url', null);
const useBudget = !args.includes('--no-budget');

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const kb = (b) => (b / 1024).toFixed(1);

function typeOf(item) {
  const t = item.resourceType;
  if (t === 'Document') return 'html';
  if (t === 'Stylesheet') return 'css';
  if (t === 'Script') return 'js';
  if (t === 'Image') return 'img';
  if (t === 'Font') return 'fonts';
  return 'other';
}

function summarize(lhr) {
  const a = lhr.audits;
  const reqs = a['network-requests'].details.items.filter((r) => !r.url.startsWith('data:'));
  const observed = a.metrics.details.items[0];
  const lcpObserved = observed.observedLargestContentfulPaint;
  const pageHost = new URL(lhr.finalDisplayedUrl).host;
  const beforeLcp = reqs.filter((r) => r.networkRequestTime <= lcpObserved);
  const byType = { html: 0, css: 0, js: 0, img: 0, fonts: 0, other: 0 };
  for (const r of reqs) byType[typeOf(r)] += r.transferSize || 0;
  const lcpEl = a['largest-contentful-paint-element']?.details?.items?.[0]?.items?.[0]?.node;
  return {
    score: Math.round(lhr.categories.performance.score * 100),
    fcp: a['first-contentful-paint'].numericValue,
    lcp: a['largest-contentful-paint'].numericValue,
    cls: a['cumulative-layout-shift'].numericValue,
    tbt: a['total-blocking-time'].numericValue,
    si: a['speed-index'].numericValue,
    totalBytes: a['total-byte-weight'].numericValue,
    byType,
    requests: reqs.length,
    requestsBeforeLcp: beforeLcp.length,
    bytesBeforeLcp: beforeLcp.reduce((s, r) => s + (r.transferSize || 0), 0),
    thirdPartyBeforeLcp: [...new Set(beforeLcp.map((r) => new URL(r.url).host).filter((h) => h !== pageHost))],
    lcpElement: lcpEl ? (lcpEl.selector + ' — ' + (lcpEl.snippet || '').slice(0, 140)) : '—',
    top10: [...reqs].sort((x, y) => (y.transferSize || 0) - (x.transferSize || 0)).slice(0, 10)
      .map((r) => ({ url: r.url.replace(/^https?:\/\/[^/]+/, (m) => (m.includes(pageHost) ? '' : m)), type: typeOf(r), kb: +kb(r.transferSize || 0) })),
  };
}

// Размеры собранных файлов в gzip (бюджет HTML/CSS/JS считаем по dist, а не по сети)
function distSizes() {
  const dir = join(ROOT, 'dist', cfg.PAGE_PATH);
  const sum = { html: 0, css: 0, js: 0 };
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      const ext = extname(f).slice(1);
      if (ext in sum) sum[ext] += gzipSync(readFileSync(p), { level: 9 }).length;
    }
  };
  walk(dir);
  // CSS, встроенный в HTML, тоже считаем
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  const inlineCss = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('');
  sum.cssInline = gzipSync(inlineCss, { level: 9 }).length;
  return sum;
}

async function startServer() {
  const proc = spawn(join(ROOT, 'node_modules/.bin/serve'), ['dist', '-l', String(PORT), '--no-request-logging'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`http://localhost:${PORT}${cfg.PAGE_PATH}`); if (r.ok) return proc; } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill(); throw new Error('serve не запустился');
}

async function measure(formFactor) {
  const results = [];
  for (let i = 1; i <= RUNS; i++) {
    const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-first-run'] });
    try {
      const flags = { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] };
      const r = await lighthouse(URL_, flags, formFactor === 'desktop' ? desktopConfig : undefined);
      if (OUT) writeFileSync(join(OUT, `${formFactor}-${i}.json`), r.report);
      results.push(summarize(r.lhr));
      process.stderr.write(`  ${formFactor} #${i}: ${results.at(-1).score}, LCP ${(results.at(-1).lcp / 1000).toFixed(2)} с\n`);
    } finally { await chrome.kill(); }
  }
  // медиана по каждой метрике; «типичный» прогон (медианный LCP) — для таблиц веса и LCP-элемента
  const typical = [...results].sort((a, b) => a.lcp - b.lcp)[Math.floor(results.length / 2)];
  const m = (k) => median(results.map((r) => r[k]));
  return { ...typical, score: m('score'), fcp: m('fcp'), lcp: m('lcp'), cls: m('cls'), tbt: m('tbt'), si: m('si'), runs: results.map((r) => r.score) };
}

function table(res, sizes) {
  const rows = [];
  for (const ff of ['mobile', 'desktop']) {
    const r = res[ff];
    rows.push(`### ${ff} (медиана ${RUNS} прогонов, Performance по прогонам: ${r.runs.join(', ')})`, '',
      '| Метрика | Значение |', '|---|---|',
      `| Performance | ${r.score} |`,
      `| FCP | ${(r.fcp / 1000).toFixed(2)} с |`,
      `| LCP | ${(r.lcp / 1000).toFixed(2)} с |`,
      `| CLS | ${r.cls.toFixed(3)} |`,
      `| TBT | ${Math.round(r.tbt)} мс |`,
      `| Speed Index | ${(r.si / 1000).toFixed(2)} с |`,
      `| Вес по сети, всего | ${kb(r.totalBytes)} КБ |`,
      ...Object.entries(r.byType).map(([k, v]) => `| — ${k} | ${kb(v)} КБ |`),
      `| Запросов всего | ${r.requests} |`,
      `| Запросов до LCP | ${r.requestsBeforeLcp} |`,
      `| Вес до LCP (первый экран) | ${kb(r.bytesBeforeLcp)} КБ |`,
      `| Сторонние домены до LCP | ${r.thirdPartyBeforeLcp.length ? r.thirdPartyBeforeLcp.join(', ') : '0'} |`,
      `| LCP-элемент | \`${r.lcpElement.replace(/\|/g, '\\|').replace(/`/g, "'")}\` |`, '',
      'Топ-10 ресурсов:', '', '| КБ | Тип | URL |', '|---|---|---|',
      ...r.top10.map((t) => `| ${t.kb} | ${t.type} | ${t.url.slice(0, 110)} |`), '');
  }
  if (sizes) rows.push('### Размеры файлов сборки (gzip -9)', '', '| | КБ |', '|---|---|',
    `| HTML (вместе со встроенным CSS) | ${kb(sizes.html)} |`, `| CSS встроенный | ${kb(sizes.cssInline)} |`,
    `| CSS файлы | ${kb(sizes.css)} |`, `| JS | ${kb(sizes.js)} |`, '');
  return rows.join('\n');
}

function checkBudget(res, sizes) {
  const budget = JSON.parse(readFileSync(join(ROOT, 'budget.json'), 'utf8'));
  const fails = [], passes = [];
  const chk = (name, val, max, unit = '') => ((val <= max ? passes : fails).push(`${name}: ${typeof val === 'number' ? +val.toFixed(3) : val}${unit} (бюджет ≤ ${max}${unit})`));
  for (const b of budget) {
    const r = res[b.formFactor];
    if (!r) continue;
    const t = Object.fromEntries((b.timings || []).map((x) => [x.metric, x.budget]));
    if (t['largest-contentful-paint'] != null) chk(`${b.formFactor} LCP`, r.lcp, t['largest-contentful-paint'], ' мс');
    if (t['cumulative-layout-shift'] != null) chk(`${b.formFactor} CLS`, r.cls, t['cumulative-layout-shift']);
    if (t['total-blocking-time'] != null) chk(`${b.formFactor} TBT`, r.tbt, t['total-blocking-time'], ' мс');
    if (b.performanceScore != null) {
      if (r.score >= b.performanceScore) passes.push(`${b.formFactor} Performance ${r.score} (≥ ${b.performanceScore})`);
      else fails.push(`${b.formFactor} Performance ${r.score} (бюджет ≥ ${b.performanceScore})`);
    }
    const rs = Object.fromEntries((b.resourceSizes || []).map((x) => [x.resourceType, x.budget]));
    if (rs['first-screen'] != null) chk(`${b.formFactor} вес до LCP`, r.bytesBeforeLcp / 1024, rs['first-screen'], ' КБ');
    if (rs.total != null) chk(`${b.formFactor} вес страницы`, r.totalBytes / 1024, rs.total, ' КБ');
    const rc = Object.fromEntries((b.resourceCounts || []).map((x) => [x.resourceType, x.budget]));
    if (rc['before-lcp'] != null) chk(`${b.formFactor} запросов до LCP`, r.requestsBeforeLcp, rc['before-lcp']);
    if (rc['third-party-before-lcp'] != null) chk(`${b.formFactor} сторонних доменов до LCP`, r.thirdPartyBeforeLcp.length, rc['third-party-before-lcp']);
    const gz = Object.fromEntries((b.gzipSizes || []).map((x) => [x.resourceType, x.budget]));
    if (sizes && gz.html != null) chk('HTML gzip', sizes.html / 1024, gz.html, ' КБ');
    if (sizes && gz.css != null) chk('CSS gzip', (sizes.css + sizes.cssInline) / 1024, gz.css, ' КБ');
    if (sizes && gz.js != null) chk('JS gzip', sizes.js / 1024, gz.js, ' КБ');
  }
  return { fails, passes };
}

let server = null;
try {
  if (!URL_) { server = await startServer(); URL_ = `http://localhost:${PORT}${cfg.PAGE_PATH}`; }
  if (OUT) mkdirSync(OUT, { recursive: true });
  console.error(`Lighthouse ${URL_}, ${RUNS} прогона mobile + ${RUNS} desktop`);
  const res = { mobile: await measure('mobile'), desktop: await measure('desktop') };
  const sizes = server ? distSizes() : null;
  const md = `# Lighthouse: ${URL_}\n\n${new Date().toISOString()}\n\n${table(res, sizes)}`;
  console.log(md);
  if (OUT) {
    writeFileSync(join(OUT, 'summary.md'), md);
    writeFileSync(join(OUT, 'summary.json'), JSON.stringify({ url: URL_, sizes, ...res }, null, 2));
  }
  if (useBudget) {
    const { fails, passes } = checkBudget(res, sizes);
    console.log('\n## Бюджет\n\n' + passes.map((p) => '✅ ' + p).join('\n') + (fails.length ? '\n' + fails.map((f) => '❌ ' + f).join('\n') : ''));
    if (fails.length) process.exitCode = 1;
  }
} finally {
  server?.kill();
}
