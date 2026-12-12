#!/usr/bin/env node
/* test_learning_lab_v1170.mjs —— v1170 科学记忆内核（FSRS 遗忘曲线雷达 + 自然拼读 + 开口跟读 + 词串微故事）回归测试 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from './playwright_loader.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const VERSION = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
  '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json'
};

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  OK  ' + msg); }
  else { fail++; console.log('  XX  ' + msg); }
}

console.log('=== v1170 科学记忆内核（FSRS 记忆雷达 + 自然拼读 + 开口跟读 + 词串微故事）回归 ===');

const src = fs.readFileSync(path.join(ROOT, 'hansen_learning_lab_v1170.js'), 'utf8');
ok(!/backdrop-filter/i.test(src), '① 静态红线：hansen_learning_lab_v1170.js 零 backdrop-filter');
ok(!/\brotate\(\s*-?[1-9]\d*(?:\.\d+)?deg\s*\)/i.test(src), '① 静态红线：零平面非零 rotate(deg)');

const islands = fs.readdirSync(ROOT).filter(f => /^island_[a-z0-9_]+\.html$/.test(f)).sort();
ok(islands.length === 27, `① 全库 27 座岛完整（实际 ${islands.length}）`);
const missing = [];
for (const f of ['index.html', 'template.html', 'land_template.html', ...islands]) {
  const txt = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (!txt.includes(`hansen_learning_lab_v1170.js?v=${VERSION}`)) missing.push(f);
}
ok(missing.length === 0, `① 首页 + 模板 + 全部 27 座岛统一接入 hansen_learning_lab_v1170.js?v=${VERSION}` + (missing.length ? '（缺：' + missing.slice(0, 4).join(',') + '）' : ''));
ok(fs.readFileSync(path.join(ROOT, 'sw_v944.js'), 'utf8').includes(`./hansen_learning_lab_v1170.js?v=${VERSION}`),
  '① sw_v944.js 外壳离线预缓存已纳入 hansen_learning_lab_v1170.js');

const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/VERSION') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(VERSION); }
  if (p.endsWith('/')) p += 'index.html';
  const fp = path.join(ROOT, path.normalize(p));
  if (!fp.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.HANSEN_CHROMIUM_PATH, args: ['--no-sandbox'] });

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  await ctx.addInitScript(() => {
    if (window.top !== window) return;
    if (!sessionStorage.getItem('__init1170')) {
      localStorage.clear();
      localStorage.setItem('hansen_onboarded', '1');
      sessionStorage.setItem('__init1170', '1');
    }
  });
  const page = await ctx.newPage();
  const errs = [];
  const misses = [];
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  page.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400) misses.push(`${r.status()} ${r.url()}`); });

  /* 2A: 首页打开 4 大科学记词实验室模块 */
  await page.goto(BASE + 'index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.HansenLearningLab && document.getElementById('hsnLabBar')), null, { timeout: 15000 });

  /* 验证 FSRS 算法数学性质：Again 缩短间隔且列入待抢救，Good/Easy 逐次拉长稳定度 */
  const fsrsCheck = await page.evaluate(() => {
    const L = window.HansenLearningLab;
    const c1 = L.srs.review('elephant', 1, { cn: '大象' });
    const c2 = L.srs.review('watermelon', 3, { cn: '西瓜' });
    const c3 = L.srs.review('watermelon', 4, { cn: '西瓜' });
    L.srs.flush();
    const sm = L.srs.summary();
    const due = L.srs.due(5);
    const ph1 = L.phonics.analyze('elephant');
    const ph2 = L.phonics.analyze('wonderful');
    const ph3 = L.phonics.analyze('unhappy');
    const sc1 = L.speak.score('elephant', 'elephant');
    const sc2 = L.speak.score('elephant', 'elefant');
    return { c1, c2, c3, sm, dueFirst: due[0] && due[0].en, ph1, ph2, ph3, sc1, sc2 };
  });
  ok(fsrsCheck.c1.lapses === 1 && fsrsCheck.c3.s > fsrsCheck.c2.s && fsrsCheck.sm.tracked >= 2,
    `② FSRS 调度算法正确（Again lapses=${fsrsCheck.c1.lapses}, Good→Easy 稳定度 ${fsrsCheck.c2.s}d → ${fsrsCheck.c3.s}d）`);
  ok(fsrsCheck.ph1.syllables.length >= 2 && fsrsCheck.ph2.hints.some(h => /-ful/.test(h)) && fsrsCheck.ph3.hints.some(h => /un-/.test(h)),
    `② 自然拼读音节切分与词根词缀规则命中（elephant=${fsrsCheck.ph1.syllables.join('·')}, wonderful=${fsrsCheck.ph2.hints[0]}）`);
  ok(fsrsCheck.sc1 === 100 && fsrsCheck.sc2 >= 70 && fsrsCheck.sc2 < 100,
    `② 开口跟读发音相似度评分准确（完全一致=${fsrsCheck.sc1}, 近似=${fsrsCheck.sc2}）`);

  /* 依次点开首页 4 个实验室页签完成真机交互 */
  await page.click('#hlabEntrySrs');
  await page.waitForSelector('#hlabSrsReveal', { timeout: 5000 });
  await page.click('#hlabSrsReveal');
  await page.click('#hlabSrsRateRow button[data-rate="3"]');
  const srsStep2 = await page.locator('#hlabBody').textContent();
  ok(/第\s*2\s*\/\s*5\s*词/.test(srsStep2 || ''), '③ 首页「🧠 记忆雷达」交互抢救打分后顺利推进到第 2 词');

  await page.click('.hlab-tab[data-tab="phonics"]');
  await page.fill('#hlabPhonicsInput', 'strawberry');
  await page.click('#hlabPhonicsGo');
  const sylCount = await page.locator('#hlabPhonicsOut .hlab-syl').count();
  ok(sylCount >= 2, `③ 「🔤 自然拼读」自定义拆词 strawberry 拆出 ${sylCount} 个音节块`);

  await page.click('.hlab-tab[data-tab="speak"]');
  await page.click('#hlabSpkStart');
  const spkFb = await page.locator('#hlabSpeakFeedback').textContent();
  ok(spkFb && spkFb.length > 4, `③ 「🎙️ 开口跟读」无麦克风环境优雅降级打卡（${spkFb}）`);

  await page.click('.hlab-tab[data-tab="story"]');
  for (let i = 0; i < 4; i++) {
    await page.click(`#hlabStoryBank button[data-pick="${i}"]`);
  }
  const storyHtml = await page.locator('#hlabBody').textContent();
  ok(/故事通关/.test(storyHtml || ''), '③ 「📖 词串故事」互动填空通关并记录语境巩固');
  await page.click('#hlabCloseBtn');

  /* 2B: 岛内接入 + 答错小课自动增强自然拼读 + 纳入全局备份 */
  await page.goto(BASE + 'island_animal.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.HansenLearningLab && window.HansenMistakeLesson && window.HansenBackup), null, { timeout: 15000 });
  await page.evaluate(() => {
    const b = document.querySelector('#alertModal.show .game-btn.gold, #alertModal.show button');
    if (b) b.click();
    const m = document.getElementById('alertModal');
    if (m) m.classList.remove('show');
  }).catch(() => {});

  const islandCheck = await page.evaluate(() => {
    const L = window.HansenLearningLab;
    window.HansenMistakeLesson.miss('test', 0);
    L.srs.flush();
    window.HansenMistakeLesson.lesson(0, () => {});
    const hasPhonicsInLesson = !!document.querySelector('#hml_lesson .hlab-phonics-box');
    const bak = window.HansenBackup.build();
    const items = bak && bak.items ? (Array.isArray(bak.items) ? bak.items.reduce((a, x) => { a[x.k || x.key] = 1; return a; }, {}) : bak.items) : {};
    return {
      hasBar: !!document.getElementById('hsnLabBar'),
      hasPhonicsInLesson,
      srsInBackup: !!items.hansen_srs_fsrs_v1170,
      statsInBackup: !!items.hansen_lab_stats_v1170
    };
  });
  ok(islandCheck.hasBar && islandCheck.hasPhonicsInLesson,
    `④ 岛内实验室栏就绪且答错小课自动注入自然拼读音节拆分（${JSON.stringify(islandCheck)}）`);
  ok(islandCheck.srsInBackup && islandCheck.statsInBackup,
    '④ hansen_srs_fsrs_v1170 与 hansen_lab_stats_v1170 自动纳入全局备份');

  ok(errs.length === 0 && misses.length === 0, `⑤ 全程零 JS 报错、零本地 404（errs=${errs.length}, misses=${misses.length}）`);
  await ctx.close();
} finally {
  await browser.close();
  srv.close();
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
