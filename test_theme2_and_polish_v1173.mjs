#!/usr/bin/env node
/* test_theme2_and_polish_v1173.mjs —— v1173 主题 2.0 全面焕新 + 全站挑毛病 P0/P1 修复真机回归守卫
 *
 * 锁死 v1173 的全部核心视觉/交互/性能防线：
 *   ① 静态红线：零 backdrop-filter、hansen_cinema_themes 零 rotate / 零 shadowBlur、天梯零平面 rotate(±14deg)、零驼棕残色
 *   ② 首页世界地图：#hsnPalStudioHome 8 套主题快捷氛围坞正常挂载且 1 点即切；亮色主题下 .feedback-big-btn/.foot-brand/.foot-slogan/.how-step .num/.island.misc 高对比无破绽；320px 手机 .island min-height=138px（死 CSS 级联已修）且零横溢；点击岛卡 250ms 后不永久卡在 scale(.97)
 *   ③ land_map.html 1280×800 宽屏：全部 8 座大陆岛 + 女帝均在可视视口内（0 座被切出 overflow:hidden 外），#backBtn / #pclose 达 44px 触控标准
 *   ④ 岛屿页（island_animal.html）：深色模式 .speed-combo 为亮金（非深蓝压深蓝）；亮色模式下分组迷你 UI 预览卡选择器 #hsnPalPicker 原地更新不重建 DOM；HansenToast.say 白字高对比不隐形；#hsnBossThemePicker 晨曦色卡深字可读且 #hsnBossAliveBtn 关闭态保持深底白字；#diamondshopScreen 5 档分类筛选生效且装备 IMAX 主题零多余 blur(48px) 极光层；#gachaScreen 亮色瓷白高对比；#petScreen 箭头可见且光晕无白框；1280px 桌面 .keyboard 宽度受限于 ≤525px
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

console.log('=== v1173 主题 2.0 全面焕新 + 全站 P0/P1 精修真浏览器守卫 ===');

// ── 1. 静态红线体检 ──
const staticTargets = [
  'hansen_palette.js', 'hansen_cinema_themes.js', 'hansen_diamond_shop.js',
  'hansen_boss_theme.js', 'hansen_gacha.js', 'hansen_ladder_ui_v1108.js',
  'hansen_avatar.js', 'hansen_pk_room_ui_v1065.js'
];
const badBackdrop = staticTargets.filter(f => /backdrop-filter\s*:/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
ok(badBackdrop.length === 0, '核心主题与 UI 模块零 backdrop-filter: ' + JSON.stringify(badBackdrop));

const cinemaSrc = fs.readFileSync(path.join(ROOT, 'hansen_cinema_themes.js'), 'utf8');
ok(!/ctx\.rotate\s*\(|\.\s*rotate\s*\(/i.test(cinemaSrc), 'hansen_cinema_themes.js 零平面 rotate 调用');
ok(!/\.shadowBlur\s*=/i.test(cinemaSrc), 'hansen_cinema_themes.js 零每帧 shadowBlur 性能瓶颈');
ok(!/Comic Sans MS/i.test(cinemaSrc), 'hansen_cinema_themes.js 已移除过时 Comic Sans 字体');

const ladderSrc = fs.readFileSync(path.join(ROOT, 'hansen_ladder_ui_v1108.js'), 'utf8');
ok(!/rotate\(\s*-?\d+deg\s*\)/i.test(ladderSrc), 'hansen_ladder_ui_v1108.js 已消除违禁平面 rotate(±14deg)');

const pkRoomSrc = fs.readFileSync(path.join(ROOT, 'hansen_pk_room_ui_v1065.js'), 'utf8');
ok(!/--pk-warn:\s*#b45309/i.test(pkRoomSrc), 'hansen_pk_room_ui_v1065.js 已清除驼棕 --pk-warn:#b45309');

const petShowSrc = fs.readFileSync(path.join(ROOT, 'hansen_pet_showcase.js'), 'utf8');
ok(!/#9a6a12/i.test(petShowSrc), 'hansen_pet_showcase.js 已清除驼棕 #9a6a12');

// ── 启动本地静态服 ──
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/VERSION') { res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return res.end(VERSION); }
  if (p.endsWith('/')) p += 'index.html';
  const fp = path.join(ROOT, path.normalize(p));
  if (!fp.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.HANSEN_CHROMIUM_PATH, args: ['--no-sandbox'] });

try {
  // ── 2. 首页（320px 手机）Theme 2.0 快捷氛围坞 + 亮色对比度 + 手机三列卡片 + 点击回弹 ──
  const ctxHome = await browser.newContext({ viewport: { width: 320, height: 660 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctxHome.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const home = await ctxHome.newPage();
  const homeErrs = [];
  home.on('pageerror', e => homeErrs.push(e.message));
  await home.addInitScript(() => {
    try {
      localStorage.setItem('hansen_onboarded', '1');
      localStorage.setItem('hansen_onboarding_done', '1');
    } catch (e) {}
  });
  await home.goto(BASE + 'index.html', { waitUntil: 'load' });
  await home.waitForFunction(() => !!document.getElementById('hsnPalStudioHome'), null, { timeout: 15000 });

  const homeRes = await home.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    const studio = document.getElementById('hsnPalStudioHome');
    const btnCount = studio ? studio.querySelectorAll('.hps-btn').length : 0;
    const sakuraBtn = studio ? studio.querySelector('.hps-btn[data-pal="sakura"]') : null;
    if (sakuraBtn) sakuraBtn.click();
    await wait(120);
    const hasSakura = document.documentElement.classList.contains('hsn-pal-sakura') && document.documentElement.classList.contains('hsn-pal-light');
    const badgeTxt = (document.getElementById('hsnPalCurBadge') || {}).textContent || '';
    const fbBtn = document.querySelector('.feedback-big-btn');
    const fbColor = fbBtn ? getComputedStyle(fbBtn).color : '';
    const slogan = document.querySelector('.foot-slogan');
    const sloganStroke = slogan ? getComputedStyle(slogan).webkitTextStrokeWidth : '';
    const misc = document.querySelector('.island.misc');
    const miscBg = misc ? getComputedStyle(misc).backgroundImage : '';
    const firstIsland = document.querySelector('.island');
    const islMinH = firstIsland ? parseFloat(getComputedStyle(firstIsland).minHeight) : 999;
    const overflow320 = document.documentElement.scrollWidth - document.documentElement.clientWidth;

    // 触发岛卡点击回弹测试（阻止真正导航，仅检验 click feedback 不永久卡住 scale(.97)）
    let stuckTransform = 'skipped';
    if (firstIsland) {
      firstIsland.addEventListener('click', (e) => e.preventDefault(), { once: true });
      firstIsland.click();
      await wait(240);
      stuckTransform = firstIsland.style.transform;
    }
    return { btnCount, hasSakura, badgeTxt, fbColor, sloganStroke, miscBg, islMinH, overflow320, stuckTransform };
  });

  ok(homeRes.btnCount === 8, '首页挂载 #hsnPalStudioHome 8 套主题氛围按钮: ' + homeRes.btnCount);
  ok(homeRes.hasSakura && /樱花粉/.test(homeRes.badgeTxt), '首页一键切换樱花粉即时生效并刷新徽章: ' + homeRes.badgeTxt);
  ok(homeRes.fbColor === 'rgb(30, 27, 75)', '亮色下 .feedback-big-btn 文字锁深靛蓝(非白压黄): ' + homeRes.fbColor);
  ok(homeRes.sloganStroke === '0px', '亮色下 .foot-slogan 彻底去重描边: ' + homeRes.sloganStroke);
  ok(/71,\s*85,\s*105/.test(homeRes.miscBg), '亮色下 .island.misc 保留深石板底色防白字隐形: ' + homeRes.miscBg.slice(0, 80));
  ok(homeRes.islMinH <= 155, '320px 手机下 .island 生效 min-height=138px(不再是 240px 细长柱): ' + homeRes.islMinH);
  ok(homeRes.overflow320 <= 1, '320px 首页零横向溢出: overflow=' + homeRes.overflow320);
  ok(homeRes.stuckTransform === '', '岛卡点击 240ms 后内联 transform 自动清零不永久缩死: ' + JSON.stringify(homeRes.stuckTransform));
  ok(homeErrs.length === 0, '首页 Theme 2.0 零 JS 报错: ' + JSON.stringify(homeErrs));
  await ctxHome.close();

  // ── 3. land_map.html 1280×800 桌面全 8 岛 + 女帝完整可见可点（hsnViewMode=desktop 直进全屏宽屏态） ──
  const ctxMap = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await ctxMap.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const mapPage = await ctxMap.newPage();
  const mapErrs = [];
  mapPage.on('pageerror', e => mapErrs.push(e.message));
  await mapPage.addInitScript(() => {
    try { localStorage.setItem('hsnViewMode', 'desktop'); } catch (e) {}
  });
  await mapPage.goto(BASE + 'land_map.html?_vm=desktop', { waitUntil: 'load' });
  await mapPage.waitForFunction(() => document.querySelectorAll('#stage .spot').length === 9, null, { timeout: 15000 });
  await mapPage.waitForTimeout(200);

  const mapRes = await mapPage.evaluate(() => {
    const spots = Array.from(document.querySelectorAll('#stage .spot'));
    const outOfView = [];
    for (const s of spots) {
      const r = s.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.left < -2 || r.top < -2 || r.right > window.innerWidth + 2 || r.bottom > window.innerHeight + 2) {
        outOfView.push({ id: s.id || s.textContent.slice(0, 12), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] });
      }
    }
    const back = document.getElementById('backBtn');
    const backH = back ? back.getBoundingClientRect().height : 0;
    const pclose = document.getElementById('pclose');
    const pcloseW = pclose ? parseFloat(getComputedStyle(pclose).width) : 0;
    return { total: spots.length, outOfView, backH, pcloseW };
  });

  ok(mapRes.total === 9 && mapRes.outOfView.length === 0, 'land_map.html 1280×800 全 8 岛+女帝 100% 处于可视区内: total=' + mapRes.total + ' out=' + JSON.stringify(mapRes.outOfView));
  ok(mapRes.backH >= 44 && mapRes.pcloseW >= 44, 'land_map.html 返回键与关闭键均 ≥ 44px: backH=' + mapRes.backH + ' closeW=' + mapRes.pcloseW);
  ok(mapErrs.length === 0, 'land_map.html 宽屏模式零 JS 报错: ' + JSON.stringify(mapErrs));
  await ctxMap.close();

  // ── 4. 岛屿页（island_animal.html 1280×800 桌面全屏）全项深浅色、商店、影院、抽卡、宠物与桌面键盘回归 ──
  const ctxIsl = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await ctxIsl.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const isl = await ctxIsl.newPage();
  const islErrs = [];
  isl.on('pageerror', e => islErrs.push(e.message));
  await isl.addInitScript(() => {
    try {
      localStorage.setItem('hsnViewMode', 'desktop');
      localStorage.setItem('hansen_onboarded', '1');
      localStorage.setItem('hansen_onboarding_done', '1');
      localStorage.setItem('hansen_palette_global', 'cosmos');
    } catch (e) {}
  });
  await isl.goto(BASE + 'island_animal.html?_vm=desktop', { waitUntil: 'load' });
  await isl.waitForFunction(() => typeof window.hansenApplyPalette === 'function' && typeof window.showScreen === 'function' && !!window.HansenDiamondShop && !!window.HansenGacha, null, { timeout: 15000 });
  await isl.waitForTimeout(300);

  // 4A. 深色默认 .speed-combo 与 1280px 键盘宽度检查
  const darkRes = await isl.evaluate(() => {
    const tmp = document.createElement('div');
    tmp.className = 'speed-combo';
    tmp.textContent = '3连击';
    document.body.appendChild(tmp);
    const scCol = getComputedStyle(tmp).color;
    tmp.remove();
    const kb = document.createElement('div');
    kb.className = 'keyboard';
    document.body.appendChild(kb);
    const kbW = kb.getBoundingClientRect().width;
    kb.remove();
    return { scCol, kbW };
  });
  ok(darkRes.scCol === 'rgb(251, 191, 36)', '默认深空模式 .speed-combo 为亮金 #fbbf24(非深蓝隐形): ' + darkRes.scCol);
  ok(darkRes.kbW <= 525, '1280px 桌面 .keyboard 居中限宽 ≤525px(不再撑满全屏): ' + Math.round(darkRes.kbW) + 'px');

  // 4B. 切换樱花粉亮色主题：验证分组选择器、吐司护盾、Boss 晨曦色卡、主题商店筛选、影院零废层、抽卡、宠物
  const lightRes = await isl.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    window.hansenApplyPalette('sakura', true);
    if (typeof window.showScreen === 'function') window.showScreen('settings');
    await wait(250);

    // 验证分组迷你 UI 预览卡与原地刷新
    const picker = document.getElementById('hsnPalPicker');
    const grpCnt = picker ? picker.querySelectorAll('.hsn-pal-grp').length : 0;
    const swBtns = picker ? picker.querySelectorAll('button.hsn-pal-sw').length : 0;
    const firstBtnRef = picker ? picker.querySelector('button.hsn-pal-sw[data-pal="cream"]') : null;
    window.hansenApplyPalette('cream', true);
    await wait(80);
    const sameNode = !!(firstBtnRef && picker && picker.querySelector('button.hsn-pal-sw[data-pal="cream"]') === firstBtnRef);
    const creamOn = !!(firstBtnRef && firstBtnRef.classList.contains('is-on'));

    // 验证 HansenToast.say 在亮色下不被翻成暗字
    let toastCol = '';
    if (window.HansenToast && HansenToast.say) {
      HansenToast.say('亮色吐司高对比核验');
      await wait(120);
      const tEl = document.querySelector('#hsnToastHost > div');
      if (tEl) toastCol = getComputedStyle(tEl).color;
    }

    // 验证 Boss 晨曦色卡深字可读 + 动态立绘关闭态深底白字
    const btLight = document.querySelector('#hsnBossThemePicker .hsn-bt-sw[data-bt="light"]');
    const btLightTxt = btLight ? getComputedStyle(btLight.querySelectorAll('div')[2]).color : '';
    const aliveBtn = document.getElementById('hsnBossAliveBtn');
    if (aliveBtn && aliveBtn.textContent.includes('开启')) aliveBtn.click();
    await wait(80);
    const aliveBtnOff = document.getElementById('hsnBossAliveBtn');
    const aliveOffBg = aliveBtnOff ? getComputedStyle(aliveBtnOff).backgroundImage : '';
    const aliveOffCol = aliveBtnOff ? getComputedStyle(aliveBtnOff).color : '';
    if (aliveBtnOff && aliveBtnOff.textContent.includes('关闭')) aliveBtnOff.click();

    // 验证主题商店分类筛选 + 试用 IMAX 零多余 .hsn-dia-aurora-layer
    let tabCnt = 0, imaxVis = 0, allVis = 0, auroraCnt = -1, hasCinemaCanvas = false;
    if (window.HansenDiamondShop && HansenDiamondShop.open) {
      HansenDiamondShop.open();
      await wait(200);
      tabCnt = document.querySelectorAll('#diamondshopScreen .dia-tab').length;
      window.__hsnDiaTab('imax');
      await wait(60);
      imaxVis = Array.from(document.querySelectorAll('#diamondshopScreen .dia-item')).filter(el => el.offsetParent !== null).length;
      window.__hsnDiaTab('all');
      await wait(60);
      allVis = Array.from(document.querySelectorAll('#diamondshopScreen .dia-item')).filter(el => el.offsetParent !== null).length;
      window.__hsnDiaTry('theme_fireworks');
      await wait(180);
      auroraCnt = document.querySelectorAll('.hsn-dia-aurora-layer').length;
      hasCinemaCanvas = !!document.getElementById('hsnCinemaCanvas');
      window.__hsnDiaStopTrial();
    }

    // 验证抽卡室亮色适配
    let gachaBg = '', gachaCol = '';
    if (window.HansenGacha && typeof HansenGacha.open === 'function') {
      HansenGacha.open();
      await wait(180);
      const gr = document.querySelector('#gachaScreen .gacha-rates');
      if (gr) { gachaBg = getComputedStyle(gr).backgroundColor; gachaCol = getComputedStyle(gr).color; }
    }

    // 验证宠物页箭头亮色可见且 .psw-pethalo 无实白框
    let arwCol = '', haloBg = '';
    if (typeof window.showScreen === 'function') {
      window.showScreen('pet');
      await wait(200);
      const arw = document.querySelector('#petScreen .psw-arw');
      const halo = document.querySelector('#petScreen .psw-pethalo');
      if (arw) arwCol = getComputedStyle(arw).color;
      if (halo) haloBg = getComputedStyle(halo).backgroundImage;
    }

    return { grpCnt, swBtns, sameNode, creamOn, toastCol, btLightTxt, aliveOffBg, aliveOffCol, tabCnt, imaxVis, allVis, auroraCnt, hasCinemaCanvas, gachaBg, gachaCol, arwCol, haloBg };
  });

  ok(lightRes.grpCnt === 2 && lightRes.swBtns === 8, '设置页 #hsnPalPicker 升级为深/亮 2 组 × 8 张迷你 UI 预览按钮卡: grp=' + lightRes.grpCnt + ' sw=' + lightRes.swBtns);
  ok(lightRes.sameNode && lightRes.creamOn, '切换主题原地刷新激活态(零 DOM 拆建闪烁): sameNode=' + lightRes.sameNode + ' on=' + lightRes.creamOn);
  ok(lightRes.toastCol === 'rgb(255, 255, 255)', '亮色下全局 HansenToast.say 保持纯白高对比字(修复暗字压暗底): ' + lightRes.toastCol);
  ok(lightRes.btLightTxt === 'rgb(15, 23, 42)', 'Boss「晨曦」主题卡使用深墨 #0f172a 文字(告别白压白黑晕): ' + lightRes.btLightTxt);
  ok(/71,\s*85,\s*105/.test(lightRes.aliveOffBg) && lightRes.aliveOffCol === 'rgb(255, 255, 255)', 'Boss 动态立绘开关关闭态亮色下保持深灰渐变+纯白字: bg=' + lightRes.aliveOffBg.slice(0, 60));
  ok(lightRes.tabCnt === 5 && lightRes.imaxVis === 8 && lightRes.allVis === 32, '主题商店 5 档分类筛选精准工作: tabs=' + lightRes.tabCnt + ' imax=' + lightRes.imaxVis + ' all=' + lightRes.allVis);
  ok(lightRes.hasCinemaCanvas && lightRes.auroraCnt === 0, '启用 IMAX 影院主题时跳过被遮挡的 blur(48px) 极光层: canvas=' + lightRes.hasCinemaCanvas + ' aurora=' + lightRes.auroraCnt);
  ok(/255,\s*255,\s*255/.test(lightRes.gachaBg) && lightRes.gachaCol === 'rgb(51, 65, 85)', '抽卡室 #gachaScreen 亮色瓷白卡片+深墨文字高对比: bg=' + lightRes.gachaBg + ' col=' + lightRes.gachaCol);
  ok(lightRes.arwCol === 'rgb(15, 23, 42)', '宠物页 #petScreen 切换箭头亮色下深墨清晰可见: ' + lightRes.arwCol);
  ok(!/255,\s*255,\s*255.*238|252,\s*246,\s*234/.test(lightRes.haloBg), '宠物页 .psw-pethalo 不再被错误翻成白底渐变方框: ' + lightRes.haloBg.slice(0, 80));
  ok(islErrs.length === 0, '岛屿页全流程零 JS 报错: ' + JSON.stringify(islErrs));

  await ctxIsl.close();
} finally {
  await browser.close();
  srv.close();
}

console.log(`\n通过 ${pass} 项 · 失败 ${fail} 项`);
process.exit(fail > 0 ? 1 : 0);
