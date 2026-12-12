#!/usr/bin/env node
/* test_3d_stage_v1169.mjs —— v1169 3D 立体视觉、全息收藏卡、活体互动宠物、Boss 纵深奥义全链路回归测试 */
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

console.log('=== v1169 3D 立体视觉 + 全息收藏卡 + 活体互动宠物 + Boss 纵深奥义回归 ===');

/* ── 1. 静态护眼安全与全站接入检查 ── */
const src = fs.readFileSync(path.join(ROOT, 'hansen_3d_stage_v1169.js'), 'utf8');
const planarRotate = /\brotate\(\s*-?[1-9]\d*(?:\.\d+)?deg\s*\)/i;
ok(!planarRotate.test(src), '① 静态护眼红线：hansen_3d_stage_v1169.js 零平面非零 rotate(deg)');
ok(!/screenFlash|screenShake|flashScreen/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), '① 静态护眼红线：零全屏闪白/震屏调用');

const islands = fs.readdirSync(ROOT).filter(f => /^island_[a-z0-9_]+\.html$/.test(f)).sort();
ok(islands.length === 27, `① 全库 27 座岛屿完整存在（实际 ${islands.length}）`);
const missingTag = [];
for (const f of ['index.html', 'land_map.html', 'boss_hall.html', 'season_showcase.html', 'template.html', 'land_template.html', ...islands]) {
  const txt = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (!txt.includes(`hansen_3d_stage_v1169.js?v=${VERSION}`)) missingTag.push(f);
}
ok(missingTag.length === 0, `① 全站 33 个核心与岛屿页面统一接入 hansen_3d_stage_v1169.js?v=${VERSION}` + (missingTag.length ? '（缺：' + missingTag.slice(0, 5).join(', ') + '）' : ''));
const swTxt = fs.readFileSync(path.join(ROOT, 'sw_v944.js'), 'utf8');
ok(swTxt.includes(`./hansen_3d_stage_v1169.js?v=${VERSION}`), `① sw_v944.js 已纳入外壳离线预缓存`);

/* ── 2. 真浏览器实测 ── */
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
  /* 2A: index.html 3D 天幕 + 18 浮岛倾斜 + 活体宠物坞 + 开岛即停帧 */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  await ctx.addInitScript(() => {
    if (window.top !== window) return;
    if (!sessionStorage.getItem('__init1169')) {
      localStorage.clear();
      localStorage.setItem('hansen_onboarded', '1');
      sessionStorage.setItem('__init1169', '1');
    }
  });
  const page = await ctx.newPage();
  const errs = [];
  const misses = [];
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  page.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400) misses.push(`${r.status()} ${r.url()}`); });

  await page.goto(BASE + 'index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.Hansen3DStage && document.getElementById('hsnLivePetDock')), null, { timeout: 15000 });
  const homeStats = await page.evaluate(() => window.Hansen3DStage.stats());
  ok(homeStats.hasSkyCanvas && homeStats.tiltedIslands === 18 && homeStats.hasLivePetDock,
    `② index.html 3D 天幕、18 座浮岛与活体宠物坞全部就绪（${JSON.stringify(homeStats)}）`);

  /* 模拟鼠标滑过第一张岛卡触发 3D 倾斜与高光 */
  const tiltCheck = await page.evaluate(() => {
    const card = document.querySelector('a.island.h3d-ready');
    if (!card) return null;
    const r = card.getBoundingClientRect();
    card.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width * 0.85, clientY: r.top + r.height * 0.2 }));
    return {
      tilting: card.classList.contains('h3d-tilting'),
      rx: card.style.getPropertyValue('--h3d-rx'),
      ry: card.style.getPropertyValue('--h3d-ry')
    };
  });
  ok(tiltCheck && tiltCheck.tilting && tiltCheck.rx !== '0deg' && tiltCheck.ry !== '0deg',
    `② 岛屿卡片 3D 倾斜与高光正常响应（${JSON.stringify(tiltCheck)}）`);

  /* 活体宠物互动：点击摸摸头，亲密度 +1 并持久化 */
  await page.click('#hsnLivePetPatBtn');
  await page.click('#hsnLivePetBtn');
  const bond1 = await page.evaluate(() => ({
    bond: window.Hansen3DStage.getBond(),
    text: (document.getElementById('hsnLivePetBond') || {}).textContent || '',
    bubble: (document.getElementById('hsnLivePetBubble') || {}).textContent || ''
  }));
  ok(bond1.bond.pats === 2 && /2/.test(bond1.text) && bond1.bubble.length > 5,
    `② 活体宠物摸摸头互动成功，亲密度=2 且弹出鼓励台词（${bond1.text}）`);

  /* 3D 开关按钮 */
  await page.click('#hsn3dToggleBtn');
  const offState = await page.evaluate(() => ({ enabled: window.Hansen3DStage.isEnabled(), cls: document.documentElement.classList.contains('h3d-off') }));
  await page.click('#hsn3dToggleBtn');
  const onState = await page.evaluate(() => ({ enabled: window.Hansen3DStage.isEnabled(), cls: document.documentElement.classList.contains('h3d-off') }));
  ok(!offState.enabled && offState.cls && onState.enabled && !onState.cls,
    '② 3D 开关按钮一键切换正常并持久化偏好');

  /* 打开动物岛：首页背后 3D 天幕必须立刻暂停，零空转 */
  await page.evaluate(() => window.openIsland('island_animal.html'));
  await page.waitForFunction(() => {
    const w = document.getElementById('islandFrameWrap');
    const f = document.getElementById('islandFrame');
    try { return w && w.style.display === 'block' && f && f.contentDocument && f.contentDocument.readyState === 'complete'; } catch (e) { return false; }
  }, null, { timeout: 20000 });
  await page.waitForTimeout(300);
  const pausedInIsland = await page.evaluate(() => window.Hansen3DStage.isPaused());
  ok(pausedInIsland === true, '② 打开岛屿后首页背后 3D 天幕立即暂停（零后台空转）');

  /* 验证岛内活体宠物 + 备份覆盖 + Boss 3D 魔法阵与终极奥义 */
  const fr = page.frames().find(f => f.parentFrame() === page.mainFrame() && /island_animal\.html/.test(f.url()));
  await fr.waitForFunction(() => !!(window.Hansen3DStage && document.getElementById('hsnIslandPetCheer')), null, { timeout: 15000 });
  /* 避开首次进岛 600ms 后弹出的每日签到弹窗遮挡：先收起弹窗再触发岛内宠物互动按钮 */
  await fr.evaluate(() => {
    const b = document.querySelector('#alertModal.show .game-btn.gold, #alertModal.show button');
    if (b) b.click();
    const m = document.getElementById('alertModal');
    if (m) m.classList.remove('show');
    const cheer = document.getElementById('hsnIslandPetCheer');
    if (cheer) cheer.click();
  });
  const islandCheck = await fr.evaluate(() => {
    const b = window.Hansen3DStage.getBond();
    const bak = window.HansenBackup && window.HansenBackup.build ? window.HansenBackup.build() : null;
    const items = bak && bak.items ? (Array.isArray(bak.items) ? bak.items.reduce((a, x) => { a[x.k || x.key] = 1; return a; }, {}) : bak.items) : {};
    /* 激活 Boss 舞台验证 3D 魔法阵 + 连击能量槽 + 终极奥义 */
    const bs = document.getElementById('bossScreen');
    if (bs) bs.classList.add('active');
    const ult = window.Hansen3DStage.triggerUltimateForTest();
    return {
      pats: b.pats,
      inBackup: !!items.hansen_pet_bond_v1169,
      hasRing: !!document.querySelector('.h3d-boss-ring'),
      hasUltBar: !!document.getElementById('h3dUltWrap'),
      hasBanner: !!document.querySelector('.h3d-ult-banner'),
      ultimates: ult.ultimates
    };
  });
  ok(islandCheck.pats === 3 && islandCheck.inBackup,
    `③ 岛内宠物互动互通（亲密度累加至 ${islandCheck.pats}）且 hansen_pet_bond_v1169 自动纳入全局备份`);
  ok(islandCheck.hasUltBar && islandCheck.hasBanner && islandCheck.ultimates === 1,
    `③ Boss 战连击能量槽与终极奥义演出正常触发（${JSON.stringify(islandCheck)}）`);

  /* 回到首页：天幕自动恢复，宠物亲密度实时同步到 3 */
  await page.evaluate(() => window.closeIsland && window.closeIsland());
  await page.waitForTimeout(300);
  const backHome = await page.evaluate(() => ({
    bondText: (document.getElementById('hsnLivePetBond') || {}).textContent || '',
    paused: window.Hansen3DStage.isPaused()
  }));
  ok(/3/.test(backHome.bondText) && backHome.paused === false,
    `③ 回到首页后 3D 天幕自动恢复，宠物亲密度实时同步（${backHome.bondText}）`);

  /* 2B: land_map.html / boss_hall.html / season_showcase.html 全息 3D 卡校验 */
  for (const sub of ['land_map.html', 'boss_hall.html', 'season_showcase.html']) {
    const sp = await ctx.newPage();
    const sErr = [];
    sp.on('pageerror', e => sErr.push(String(e.message).slice(0, 140)));
    await sp.goto(BASE + sub, { waitUntil: 'load' });
    await sp.waitForFunction(() => !!window.Hansen3DStage, null, { timeout: 15000 });
    const st = await sp.evaluate(() => {
      const card = document.getElementById('card');
      if (card) {
        const r = card.getBoundingClientRect();
        card.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width * 0.8, clientY: r.top + r.height * 0.25 }));
      }
      return {
        stats: window.Hansen3DStage.stats(),
        holoActive: !!(card && card.classList.contains('h3d-holo-active')),
        hasFoil: !!(card && card.querySelector('.h3d-holo-foil'))
      };
    });
    if (sub === 'land_map.html') {
      ok(st.stats.hasSkyCanvas && sErr.length === 0, `④ ${sub} 3D 天幕正常启动且零报错`);
    } else {
      ok(st.holoActive && st.hasFoil && sErr.length === 0, `④ ${sub} 全息 3D 收藏卡倾斜与镭射反光层生效且零报错`);
    }
    await sp.close();
  }

  ok(errs.length === 0 && misses.length === 0, `⑤ 全程零 JS 报错且零本地 404（errs=${errs.length}, misses=${misses.length}）`);
  await ctx.close();

  /* 2C: reducedMotion: 'reduce' 降动效兼容检查 */
  const ctxRm = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await ctxRm.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const pRm = await ctxRm.newPage();
  const rmErrs = [];
  pRm.on('pageerror', e => rmErrs.push(String(e.message).slice(0, 140)));
  await pRm.goto(BASE + 'index.html', { waitUntil: 'load' });
  await pRm.waitForFunction(() => !!window.Hansen3DStage, null, { timeout: 15000 });
  const rmPaused = await pRm.evaluate(() => window.Hansen3DStage.isPaused());
  ok(rmPaused === true && rmErrs.length === 0, '⑥ reduced-motion 模式下自动静帧零报错');
  await ctxRm.close();
} finally {
  await browser.close();
  srv.close();
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
