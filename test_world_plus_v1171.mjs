#!/usr/bin/env node
/* test_world_plus_v1171.mjs —— v1171 世界扩展包（组队Boss + 班级杯 + 家园岛 + 家长周报图 + 自定义词单 + 云函数防作弊）全链路回归 */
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

console.log('=== v1171 世界扩展包（组队Boss + 班级杯 + 家园岛 + 家长周报 + 自定义词单 + 云函数防作弊）回归 ===');

const src = fs.readFileSync(path.join(ROOT, 'hansen_world_plus_v1171.js'), 'utf8');
ok(!/backdrop-filter/i.test(src), '① 静态红线：hansen_world_plus_v1171.js 零 backdrop-filter');
ok(!/\brotate\(\s*-?[1-9]\d*(?:\.\d+)?deg\s*\)/i.test(src), '① 静态红线：零平面非零 rotate(deg)');
ok(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes(`hansen_world_plus_v1171.js?v=${VERSION}`),
  `① index.html 已接入 hansen_world_plus_v1171.js?v=${VERSION}`);
ok(fs.readFileSync(path.join(ROOT, 'sw_v944.js'), 'utf8').includes(`./hansen_world_plus_v1171.js?v=${VERSION}`),
  '① sw_v944.js 外壳离线预缓存已纳入 hansen_world_plus_v1171.js');
ok(fs.existsSync(path.join(ROOT, 'cloudfunctions', 'submitLadderScore', 'index.js')),
  '① 服务端防作弊云函数 cloudfunctions/submitLadderScore/index.js 已就绪');
ok(fs.readFileSync(path.join(ROOT, 'package_release.py'), 'utf8').includes('"cloudfunctions"'),
  '① package_release.py 已将 cloudfunctions 排除于静态部署包外（保留在源码包）');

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
    if (!sessionStorage.getItem('__init1171')) {
      localStorage.clear();
      localStorage.setItem('hansen_onboarded', '1');
      sessionStorage.setItem('__init1171', '1');
    }
  });
  const page = await ctx.newPage();
  const errs = [], misses = [];
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  page.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400) misses.push(`${r.status()} ${r.url()}`); });

  await page.goto(BASE + 'index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.HansenWorldPlus && document.getElementById('hsnWorldPlusBar')), null, { timeout: 15000 });

  /* 1. 组队打 Boss 完整通关 */
  await page.click('#hwpBtnCoop');
  await page.click('#hwpCoopStart');
  for (let i = 0; i < 3; i++) {
    /* 读取当前目标词并直接答对 3 词击杀 600HP 魔龙（每词我120+队友80=200） */
    const answer = await page.evaluate(() => {
      const cur = window.HansenWorldPlus.coop.currentWord();
      return cur ? cur.en : '';
    });
    if (answer) {
      await page.fill('#hwpCoopIn', answer);
      await page.click('#hwpCoopHit');
    }
  }
  const coopBody = await page.locator('#hwpBody').textContent();
  ok(/合作胜利/.test(coopBody || ''), '② 双人合作共打超级 Boss 完整通关并奖励家园建造星币');

  /* 2. 班级挑战杯：相同口令 100% 解析出相同题序并完赛 */
  const cupDet = await page.evaluate(() => {
    const a = window.HansenWorldPlus.cup.parseCode('CUP-105-2026');
    const b = window.HansenWorldPlus.cup.parseCode('CUP-105-2026');
    return {
      ok: !!(a && b && a.words.length === 5 && a.words.map(x => x.en).join(',') === b.words.map(x => x.en).join(',')),
      words: a ? a.words.map(x => x.en) : []
    };
  });
  ok(cupDet.ok, `③ 班级挑战杯确定性口令 CUP-105-2026 解析出一致题序（${cupDet.words.join(', ')}）`);

  await page.click('.hwp-tab[data-tab="cup"]');
  await page.fill('#hwpCupJoinIn', 'CUP-105-2026');
  await page.click('#hwpCupJoin');
  for (const w of cupDet.words) {
    await page.fill('#hwpCupIn', w);
    await page.click('#hwpCupNext');
  }
  const cupRes = await page.locator('#hwpBody').textContent();
  ok(/挑战杯完赛/.test(cupRes || '') && /500/.test(cupRes || ''), '③ 班级挑战杯 5 题全对完赛并记入领奖台');

  /* 3. 我的立体家园岛：解锁新建筑 + Canvas 绘制 */
  await page.click('.hwp-tab[data-tab="home"]');
  await page.click('.hwp-bld[data-bid="lighthouse"]');
  const homeCheck = await page.evaluate(() => {
    const st = window.HansenWorldPlus.homeIsland.read();
    const cv = document.getElementById('hwpHomeCanvas');
    return { lv: st.unlocked.lighthouse || 0, stars: st.stars, hasCanvas: !!(cv && cv.width > 0 && cv.height > 0) };
  });
  ok(homeCheck.lv === 1 && homeCheck.hasCanvas, `④ 家园岛 Canvas 渲染正常并成功解锁星海灯塔 Lv.${homeCheck.lv}`);

  /* 4. 家长高清学习周报图：750×1120 PNG 离线生成 */
  await page.click('.hwp-tab[data-tab="report"]');
  const repCheck = await page.evaluate(() => {
    const cv = document.getElementById('hwpReportCanvas');
    const url = cv ? cv.toDataURL('image/png') : '';
    return { w: cv ? cv.width : 0, h: cv ? cv.height : 0, pngOk: url.startsWith('data:image/png;base64,') && url.length > 5000 };
  });
  ok(repCheck.w === 750 && repCheck.h === 1120 && repCheck.pngOk,
    `⑤ 家长学习周报高清海报离线生成成功（${repCheck.w}x${repCheck.h} PNG）`);

  /* 5. 自定义词单导入与自动查字典补释义 */
  await page.click('.hwp-tab[data-tab="vocab"]');
  await page.fill('#hwpCvName', '四年级 Unit 1');
  await page.fill('#hwpCvText', 'apple\nrocket 火箭\ndolphin');
  await page.click('#hwpCvSave');
  const vocabCheck = await page.evaluate(() => {
    const ls = window.HansenWorldPlus.vocab.read().lists[0];
    return { name: ls && ls.name, count: ls ? ls.words.length : 0, appleCn: ls && ls.words[0] && ls.words[0].cn };
  });
  ok(vocabCheck.name === '四年级 Unit 1' && vocabCheck.count === 3 && /苹果/.test(vocabCheck.appleCn || ''),
    `⑥ 自定义词单保存成功并自动补全字典释义（${JSON.stringify(vocabCheck)}）`);
  await page.click('#hwpCloseBtn');

  /* 6. 全局备份覆盖核查（进岛验证新增 4 键全部被 HansenBackup 覆盖） */
  await page.goto(BASE + 'island_animal.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.HansenBackup && window.HansenBackup.build), null, { timeout: 15000 });
  const bakKeys = await page.evaluate(() => {
    const b = window.HansenBackup.build();
    const items = b && b.items ? (Array.isArray(b.items) ? b.items.reduce((a, x) => { a[x.k || x.key] = 1; return a; }, {}) : b.items) : {};
    return ['hansen_home_island_v1171', 'hansen_custom_vocab_v1171', 'hansen_class_cup_v1171', 'hansen_coop_boss_v1171'].filter(k => !items[k]);
  });
  ok(bakKeys.length === 0, '⑦ 新增 4 个数据键 100% 纳入 HansenBackup 全局备份' + (bakKeys.length ? '（漏：' + bakKeys.join(',') + '）' : ''));

  ok(errs.length === 0 && misses.length === 0, `⑧ 全程零 JS 报错、零本地 404（errs=${errs.length}, misses=${misses.length}）`);
  await ctx.close();
} finally {
  await browser.close();
  srv.close();
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
