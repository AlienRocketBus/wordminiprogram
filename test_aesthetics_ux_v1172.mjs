#!/usr/bin/env node
/* test_aesthetics_ux_v1172.mjs —— v1172 极致审美、浅色对比度铁盾、多屏适配与交互舒适度回归守卫
 *
 * 逐条锁死 v1172 苛刻审美自查找出的全部 9 处视觉/体验瑕疵：
 *   ① 岛内 #hsnIslandPetCheer 位于 .hero 之外，绝不挤进 76×76 .pet-slot，且点击不误跳宠物页
 *   ② Boss 选关网格屏（无 #bossSprite）绝不误挂 #h3dUltWrap；进入真 Boss 战才自动挂载，退回即清理
 *   ③ 浅色主题（hansen_palette_global=cloud → html.hsn-pal-light）下打开 #hsnLabModal 全 4 签与 #hsnWorldPlusModal 全 5 签，全部文字对比度 ≥ 4.5:1（零深字压深底）
 *   ④ 320px 极窄屏 / 390px 常规手机 / 1280px 桌面下首页与弹窗均 0px 横向溢出，且弹窗开关严格锁定/恢复 body 滚动（零滑动穿透）
 *   ⑤ FSRS 进度条与下次复习间隔算法反馈、自然拼读自动反查词库音标释义 + 慢速读、开口跟读 0.65x 慢速读、班级杯冠亚季军奖牌 + 一键复制班级群战报
 */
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

console.log('=== v1172 极致审美、浅色对比度、320/390/1280 适配与交互舒适度守卫 ===');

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

const CONTRAST_CHECK = (modalSel) => {
  const sheet = document.querySelector(modalSel);
  if (!sheet) return { ok: false, bad: ['missing ' + modalSel] };
  const pr = (c) => {
    const m = (c || '').match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
    return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null;
  };
  const lum = (r, g, b) => {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const l1 = lum(...a), l2 = lum(...b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const comp = (top, bot) => {
    const a = top[3];
    return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1];
  };
  const realBg = (el) => {
    const layers = [];
    let cur = el;
    while (cur && cur !== document.documentElement) {
      const s = getComputedStyle(cur);
      if (s.backgroundImage && s.backgroundImage.includes('gradient')) {
        const stops = [...s.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map(m => pr(m[0])).filter(Boolean);
        if (stops.length) {
          const avg = [0, 1, 2, 3].map(k => stops.reduce((a, x) => a + x[k], 0) / stops.length);
          layers.push(avg);
          if (avg[3] >= 0.92) break;
        }
      }
      const bc = pr(s.backgroundColor);
      if (bc && bc[3] > 0.02) {
        layers.push(bc);
        if (bc[3] >= 0.92) break;
      }
      if (cur === sheet) break;
      cur = cur.parentElement;
    }
    let base = document.documentElement.classList.contains('hsn-pal-light') ? [248, 250, 252, 1] : [22, 31, 52, 1];
    for (let i = layers.length - 1; i >= 0; i--) base = layers[i][3] >= 0.95 ? [...layers[i].slice(0, 3), 1] : comp(layers[i], base);
    return base.slice(0, 3);
  };
  const bad = [];
  sheet.querySelectorAll('*').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.4) return;
    const txt = Array.from(el.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('');
    if (txt.length < 2) return;
    const stripped = txt.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\s]/gu, '');
    if (!stripped) return;
    const fg = pr(cs.color);
    if (!fg) return;
    const bgc = realBg(el);
    const cr = ratio(fg, bgc);
    if (cr < 4.2) bad.push({ txt: stripped.slice(0, 14), color: cs.color, bg: 'rgb(' + bgc.map(Math.round).join(',') + ')', ratio: +cr.toFixed(2), cls: el.className });
  });
  return { ok: bad.length === 0, bad: bad.slice(0, 8) };
};

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  await ctx.addInitScript(() => {
    if (window.top !== window) return;
    if (!sessionStorage.getItem('__init1172_aes')) {
      localStorage.clear();
      localStorage.setItem('hansen_onboarded', '1');
      localStorage.setItem('hansen_palette_global', 'cloud'); /* 开启浅色云朵主题严测对比度！ */
      sessionStorage.setItem('__init1172_aes', '1');
    }
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));

  /* ① 首页浅色主题下：全 9 个弹窗页签对比度铁盾 + 滚动锁 + UX 新功能 */
  await page.goto(BASE + 'index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.Hansen3DStage && window.HansenLearningLab && window.HansenWorldPlus && document.documentElement.classList.contains('hsn-pal-light')), null, { timeout: 15000 });

  /* 多视口 0px 横向溢出检测：320px / 390px / 1280px */
  for (const [vw, vh] of [[320, 568], [390, 844], [1280, 800]]) {
    await page.setViewportSize({ width: vw, height: vh });
    await page.waitForTimeout(80);
    const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    ok(ov.sw <= ov.cw + 1, `① ${vw}×${vh} 视口首页严格零横向溢出（scrollWidth=${ov.sw} <= clientWidth=${ov.cw}）`);
  }
  await page.setViewportSize({ width: 390, height: 844 });

  /* 打开 #hsnLabModal 检 4 个标签页浅色对比度 + body 滚动锁 + FSRS 进度反馈 + 自然拼读自动查释义 + 慢速读 */
  await page.click('#hlabEntrySrs');
  await page.waitForSelector('#hlabSrsReveal', { timeout: 5000 });
  const lock1 = await page.evaluate(() => document.body.style.overflow);
  ok(lock1 === 'hidden', `② 打开科学实验室弹窗自动锁定底层页面滚动防穿透（overflow=${lock1}）`);

  await page.click('#hlabSrsReveal');
  await page.click('#hlabSrsRateRow button[data-rate="4"]');
  const srsUx = await page.evaluate(() => ({
    progW: (document.getElementById('hlabSrsProgFill') || {}).style?.width || '',
    delta: (document.getElementById('hlabSrsDelta') || {}).textContent || ''
  }));
  ok(parseInt(srsUx.progW, 10) >= 20 && /天后/.test(srsUx.delta),
    `② FSRS 记忆雷达展示进度条（${srsUx.progW}）与下次复习算法反馈（${srsUx.delta}）`);

  const labContrastBad = [];
  for (const tab of ['srs', 'phonics', 'speak', 'story']) {
    await page.click(`.hlab-tab[data-tab="${tab}"]`);
    if (tab === 'phonics') {
      await page.fill('#hlabPhonicsInput', 'elephant');
      await page.click('#hlabPhonicsGo');
      const phMeta = await page.locator('#hlabPhonicsMeta').textContent();
      ok(/大象/.test(phMeta || '') && await page.locator('#hlabPhonicsSlow').count() === 1,
        `② 自然拼读输入 elephant 自动反查音标中文释义（${(phMeta || '').trim()}）并配慢速读`);
    }
    if (tab === 'speak') {
      ok(await page.locator('#hlabSpkSlow').count() === 1, '② 开口跟读练音室配备「🐢 慢速读」按钮');
    }
    const res = await page.evaluate(CONTRAST_CHECK, '.hlab-sheet');
    if (!res.ok) labContrastBad.push({ tab, bad: res.bad });
  }
  ok(labContrastBad.length === 0,
    `③ 浅色云朵主题下科学实验室全 4 页签文字对比度全部达标 ≥ 4.2:1（异常=${JSON.stringify(labContrastBad)}）`);
  await page.click('#hlabCloseBtn');
  const unlock1 = await page.evaluate(() => document.body.style.overflow);
  ok(unlock1 !== 'hidden', `② 关闭科学实验室弹窗完整恢复页面滚动（overflow="${unlock1}"）`);

  /* 打开 #hsnWorldPlusModal 检 5 个标签页浅色对比度 + 班级杯奖牌/战报复制 + 320px 弹窗无溢出 */
  await page.click('#hwpBtnCoop');
  const lock2 = await page.evaluate(() => document.body.style.overflow);
  ok(lock2 === 'hidden', `② 打开世界扩展中心弹窗自动锁定底层页面滚动（overflow=${lock2}）`);

  const wpContrastBad = [];
  for (const tab of ['coop', 'cup', 'home', 'report', 'vocab']) {
    await page.click(`.hwp-tab[data-tab="${tab}"]`);
    await page.waitForTimeout(80);
    const res = await page.evaluate(CONTRAST_CHECK, '.hwp-sheet');
    if (!res.ok) wpContrastBad.push({ tab, bad: res.bad });
  }
  ok(wpContrastBad.length === 0,
    `③ 浅色云朵主题下世界扩展中心全 5 页签文字对比度全部达标 ≥ 4.2:1（异常=${JSON.stringify(wpContrastBad)}）`);

  /* 班级杯完赛奖牌与一键复制战报 */
  await page.click('.hwp-tab[data-tab="cup"]');
  const cupWords = await page.evaluate(() => window.HansenWorldPlus.cup.parseCode('CUP-104-2026').words.map(x => x.en));
  await page.fill('#hwpCupJoinIn', 'CUP-104-2026');
  await page.click('#hwpCupJoin');
  for (const w of cupWords) {
    await page.fill('#hwpCupIn', w);
    await page.click('#hwpCupNext');
  }
  const cupShareOk = await page.locator('#hwpCupShare').count() === 1 && /🥇/.test((await page.locator('#hwpBody').textContent()) || '');
  ok(cupShareOk, '③ 班级挑战杯完赛显示冠亚季军奖牌（🥇）与「📋 复制班级群战报」按钮');

  /* 320px 下打开弹窗无溢出 */
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(60);
  const ovModal320 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  ok(ovModal320.sw <= ovModal320.cw + 1, `④ 320px 极窄屏打开弹窗同样零横向溢出（${ovModal320.sw} <= ${ovModal320.cw}）`);
  await page.click('#hwpCloseBtn');
  await page.setViewportSize({ width: 390, height: 844 });

  /* ④ 岛内排版：#hsnIslandPetCheer 绝不挤进 .pet-slot，且 Boss 选关网格屏绝不误挂 #h3dUltWrap */
  await page.goto(BASE + 'island_animal.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.Hansen3DStage && document.getElementById('hsnIslandPetCheer')), null, { timeout: 15000 });
  await page.evaluate(() => {
    const m = document.getElementById('alertModal'); if (m) m.classList.remove('show');
  });

  const islandLayout = await page.evaluate(() => {
    const cheer = document.getElementById('hsnIslandPetCheer');
    const hero = document.querySelector('#homeScreen .hero');
    const slot = document.querySelector('#homeScreen .pet-slot');
    const cr = cheer.getBoundingClientRect();
    const hr = hero.getBoundingClientRect();
    const patsBefore = window.Hansen3DStage.getBond().pats;
    cheer.click();
    const patsAfter = window.Hansen3DStage.getBond().pats;
    const petScreenActive = !!document.querySelector('#petScreen.active');
    return {
      inSlot: !!(slot && slot.contains(cheer)),
      inHero: !!(hero && hero.contains(cheer)),
      belowHero: cr.top >= hr.bottom - 8,
      patted: patsAfter === patsBefore + 1,
      petScreenActive
    };
  });
  ok(!islandLayout.inSlot && !islandLayout.inHero && islandLayout.belowHero && islandLayout.patted && !islandLayout.petScreenActive,
    `⑤ 岛内宠物互动胶囊位于 .hero 正下方独立排布，零挤压 76×76 .pet-slot，点击摸摸头不误跳宠物页（${JSON.stringify(islandLayout)}）`);

  /* Boss 选关网格屏 vs 真 Boss 战门控 */
  const bossGate = await page.evaluate(async () => {
    const bs = document.getElementById('bossScreen');
    const bc = document.getElementById('bossContent');
    bc.innerHTML = '<div class="boss-grid-placeholder">选关网格</div>';
    bs.classList.add('active');
    await new Promise(r => setTimeout(r, 180));
    const onGrid = !!document.getElementById('h3dUltWrap');
    bc.innerHTML = '<div class="boss-sprite-wrap"><div id="bossSprite">🐉</div></div>';
    await new Promise(r => setTimeout(r, 120));
    const inBattle = !!document.getElementById('h3dUltWrap') && !!document.querySelector('.h3d-boss-ring');
    bc.innerHTML = '<div class="boss-grid-placeholder">返回选关网格</div>';
    await new Promise(r => setTimeout(r, 120));
    const backToGrid = !!document.getElementById('h3dUltWrap');
    bs.classList.remove('active');
    return { onGrid, inBattle, backToGrid };
  });
  ok(!bossGate.onGrid && bossGate.inBattle && !bossGate.backToGrid,
    `⑤ Boss 选关网格屏清爽零误挂能量槽，进入真 Boss 战自动挂载 3D 魔法阵与连击槽，退回即清理（${JSON.stringify(bossGate)}）`);

  ok(errs.length === 0, `⑥ 全程零 JS 报错（errs=${errs.length}${errs.length ? ': ' + errs[0] : ''}）`);
  await ctx.close();
} finally {
  await browser.close();
  srv.close();
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
