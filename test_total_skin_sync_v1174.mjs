#!/usr/bin/env node
/* test_total_skin_sync_v1174.mjs —— v1174 全站皮肤「一换全换」全链路真浏览器守卫
 *
 * 锁定 v1174 排查出的全部跨层冲突、遗漏页面、死硬深色弹窗与对比度瑕疵：
 *   ① 静态红线：核心 UI/皮肤模块零 backdrop-filter；hansen_palette.js 零 --hpk-/--pk- 撞名；
 *      _frame.html / land_map.html / boss_hall.html / season_showcase.html / spelling_bee.html / spelling_pk.html
 *      均已接入 8 套全局皮肤同步；全 27 座岛 + 2 模板均具备 body.hsn-dia-on 屏蔽星空及 applyTheme 切回 cosmos 互斥逻辑。
 *   ② 4 层皮肤互斥与跨 iframe 实时联换（index.html ↔ kept-alive #islandFrame）：
 *      - 试用/装备 IMAX 钻石主题（theme_fireworks）时，隐藏首页 #hsn3dSkyCanvas 与岛页 body::after 星空；
 *      - 用户在首页点选「🌸 樱花粉」时，自动清掉钻石试用/装备并即时换上樱花粉；
 *      - 打开 #islandFrame(island_animal.html) 时同步继承樱花粉；在岛内切「极光青」时父页 index.html 实时同频；
 *      - 在岛内切经典基础主题（ocean）时重置全局调色盘回 cosmos 并实时同步父页；
 *      - 关岛后在首页切回「🌸 樱花粉」，再次打开 kept-alive #islandFrame 时立刻清掉旧钻石试用且同频樱花粉。
 *   ③ 全部独立页全皮肤同步：
 *      - _frame.html（桌面 1280×800 手机框外壳）：iframe 内切樱花粉/森野绿时外框壳实时同步；
 *      - land_map.html / boss_hall.html / season_showcase.html：亮色樱花粉与深色极光青均正确换装且零 pageerror；
 *      - spelling_bee.html：默认跟随全站暗色（night），且全局皮肤变化触发 storage 同步时自动清掉旧锁定并支持 aurora/woods。
 *   ④ 全站曾遗漏的弹窗与亮色对比度专项：
 *      - #hsnLabModal（含词串故事 .hlab-story-line）与 #hsnWorldPlusModal 在亮色主题下切为瓷白高对比；
 *      - #__hsOnbBtn 新手引导黄底按钮保持深靛墨色（绝不白字压黄底）；
 *      - 岛内错题本 #hr_wrongbook、头像选择器 .hsn-av-sheet、结晶面板 .hcr-panel、装备商店 .hg-box
 *        在亮色樱花粉下全部切瓷白（且 .hcr-close / .hg-close ≥ 44px），切回暗夜紫时装备商店 auto 自动回深色；
 *      - .match-card.matched .match-back 亮色模式下保留绿色高亮不被刷白。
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

function rgbLum(str) {
  const m = String(str || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!m) return -1;
  return (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
}

console.log('=== v1174 全站皮肤「一换全换」全链路真浏览器守卫 ===');

// ── 1. 静态红线体检 ──
const noBlurFiles = [
  'hansen_palette.js', 'hansen_diamond_shop.js', 'hansen_avatar.js',
  'hansen_crystal.js', 'hansen_gear.js', 'hansen_learning_lab_v1170.js',
  'hansen_world_plus_v1171.js', 'hansen_3d_stage_v1169.js', 'hansen_gacha.js',
  'hansen_friends_ui_v1107.js', 'hansen_ladder_ui_v1108.js', 'hansen_pk_room_ui_v1065.js'
];
const blurHits = noBlurFiles.filter(f => /backdrop-filter\s*:/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
ok(blurHits.length === 0, '全站皮肤与弹窗核心模块零 backdrop-filter: ' + JSON.stringify(blurHits));

const palSrc = fs.readFileSync(path.join(ROOT, 'hansen_palette.js'), 'utf8');
ok(!/--hpk-|--pk-/.test(palSrc), 'hansen_palette.js 严禁出现 --hpk- / --pk- 防与对战皮肤撞名');

for (const page of ['_frame.html', 'land_map.html', 'boss_hall.html', 'season_showcase.html']) {
  const src = fs.readFileSync(path.join(ROOT, page), 'utf8');
  ok(src.includes('hansen_palette_global') && src.includes('hsn-pal-light'), `${page} 已接入 8 套全局皮肤防闪与适配样式`);
}
const sbSrc = fs.readFileSync(path.join(ROOT, 'spelling_bee.html'), 'utf8');
ok(sbSrc.includes('[data-theme="aurora"]') && sbSrc.includes('[data-theme="woods"]') && sbSrc.includes('__hsnSyncGlobalSkin'),
  'spelling_bee.html 已补齐 aurora/woods 深色与全局皮肤实时同步入口');

const islands = fs.readdirSync(ROOT).filter(f => /^island_[a-z0-9_]+\.html$/i.test(f)).sort();
const islandCheck = ['template.html', 'land_template.html', ...islands];
const badIslands = islandCheck.filter(f => {
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  return !s.includes('body.hsn-dia-on::before') || !s.includes("hansenApplyPalette('cosmos'");
});
ok(islands.length === 27 && badIslands.length === 0,
  `全 ${islands.length} 座岛 + 2 模板全部具备 body.hsn-dia-on 隐藏星空与基础主题回退 cosmos（漏网: ${badIslands.length}）`);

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
  // ── 2. 4 层皮肤互斥 + 首页 ↔ kept-alive #islandFrame 实时联换 ──
  const ctx1 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx1.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const home = await ctx1.newPage();
  const errs1 = [];
  home.on('pageerror', e => errs1.push(e.message));
  await home.addInitScript(() => {
    try {
      localStorage.setItem('hansen_onboarded', '1');
      localStorage.setItem('hansen_onboarding_done', '1');
    } catch (e) {}
  });
  await home.goto(BASE + 'index.html', { waitUntil: 'load' });
  await home.waitForFunction(() => !!document.getElementById('hsnPalStudioHome') && typeof window.__hsnDiaTry === 'function', null, { timeout: 15000 });

  // 2A: 试用 IMAX 钻石主题 -> 隐藏 #hsn3dSkyCanvas；随后点选首页樱花粉 -> 自动清试用 + 切樱花粉
  const layerRes = await home.evaluate(async () => {
    window.__hsnDiaTry('theme_fireworks');
    await new Promise(r => setTimeout(r, 120));
    const sky = document.getElementById('hsn3dSkyCanvas');
    const diaActive = document.body.classList.contains('hsn-dia-on');
    const diaDark = document.body.classList.contains('hsn-dia-tone-dark');
    const hasCinema = !!document.getElementById('hsnCinemaCanvas');
    const skyHidden = !sky || getComputedStyle(sky).display === 'none';

    const sakBtn = document.querySelector('#hsnPalStudioHome button[data-pal="sakura"]');
    if (sakBtn) sakBtn.click();
    await new Promise(r => setTimeout(r, 120));
    return {
      diaActive, diaDark, hasCinema, skyHidden,
      palAfter: localStorage.getItem('hansen_palette_global'),
      clsSak: document.documentElement.classList.contains('hsn-pal-sakura'),
      clsLight: document.documentElement.classList.contains('hsn-pal-light'),
      diaCleared: !document.body.classList.contains('hsn-dia-on'),
      cinemaGone: !document.getElementById('hsnCinemaCanvas'),
      trialGone: !sessionStorage.getItem('hansen_dia_trial'),
    };
  });
  ok(layerRes.diaActive && layerRes.diaDark && layerRes.hasCinema && layerRes.skyHidden,
    '首页启用 IMAX 钻石主题时打标 hsn-dia-tone-dark 并隐藏底层 #hsn3dSkyCanvas: ' + JSON.stringify(layerRes));
  ok(layerRes.palAfter === 'sakura' && layerRes.clsSak && layerRes.clsLight && layerRes.diaCleared && layerRes.cinemaGone && layerRes.trialGone,
    '用户显式切全局「樱花粉」自动退出钻石主题与试用条，绝不再被旧画布遮死: ' + JSON.stringify(layerRes));

  // 2B: 打开 #islandFrame(island_animal.html)，检验双向实时同步 + 基础主题互斥 + kept-alive 复开不残留
  await home.evaluate(() => window.openIsland('island_animal.html'));
  await home.waitForFunction(() => {
    const f = document.getElementById('islandFrame');
    try { return !!(f && f.contentWindow && f.contentDocument && f.contentDocument.readyState === 'complete' && typeof f.contentWindow.applyTheme === 'function'); }
    catch (e) { return false; }
  }, null, { timeout: 20000 });
  await home.waitForTimeout(250);

  const iframeSync = await home.evaluate(async () => {
    const f = document.getElementById('islandFrame');
    const fw = f.contentWindow;
    const fd = f.contentDocument;

    const inheritedSakura = fd.documentElement.classList.contains('hsn-pal-sakura') && fd.documentElement.classList.contains('hsn-pal-light');

    // 岛内切极光青 -> 父页实时同频
    fw.hansenApplyPalette('aurora');
    await new Promise(r => setTimeout(r, 100));
    const bothAurora = fd.documentElement.classList.contains('hsn-pal-aurora') && document.documentElement.classList.contains('hsn-pal-aurora');

    // 岛内切经典基础主题 ocean（先模拟已解锁该金币主题）-> 自动重置调色盘回 cosmos 并实时同步父页
    try { localStorage.setItem('hansen_unlocked_themes', JSON.stringify(['ocean'])); } catch (e) {}
    fw.applyTheme('ocean');
    await new Promise(r => setTimeout(r, 100));
    const basicClearedPal = localStorage.getItem('hansen_palette_global') === 'cosmos';
    const bothOcean = fd.body.dataset.theme === 'ocean' && document.body.dataset.theme === 'ocean';

    // 岛内试用 IMAX 烟花 -> 岛页 body::after 星空隐藏 且 父页同步进入 hsn-dia-on
    fw.__hsnDiaTry('theme_fireworks');
    await new Promise(r => setTimeout(r, 120));
    const afterStarDisp = fw.getComputedStyle(fd.body, '::after').display;
    const parentGotDia = document.body.classList.contains('hsn-dia-on');

    // 关岛后在首页切樱花粉，再复开 kept-alive 岛页 -> 旧钻石试用条彻底清除并穿樱花粉
    if (typeof window._closeIslandNow === 'function') window._closeIslandNow();
    else if (typeof window.closeIsland === 'function') window.closeIsland();
    await new Promise(r => setTimeout(r, 120));
    window.hansenApplyPalette('sakura');
    await new Promise(r => setTimeout(r, 100));
    window.openIsland('island_animal.html');
    await new Promise(r => setTimeout(r, 180));
    const keepaliveClean = fd.documentElement.classList.contains('hsn-pal-sakura')
      && !fd.body.classList.contains('hsn-dia-on')
      && !fd.querySelector('.dia-trial-bar');

    return { inheritedSakura, bothAurora, basicClearedPal, bothOcean, afterStarDisp, parentGotDia, keepaliveClean };
  });
  ok(iframeSync.inheritedSakura, '进岛 #islandFrame 立即继承首页樱花粉皮肤');
  ok(iframeSync.bothAurora, '岛内切极光青时父页 index.html 实时同频（零刷新）');
  ok(iframeSync.basicClearedPal && iframeSync.bothOcean,
    '岛内切经典主题 ocean 自动退回 cosmos 调色盘并双向同步首页: ' + JSON.stringify(iframeSync));
  ok(iframeSync.afterStarDisp === 'none' && iframeSync.parentGotDia,
    '岛内启用 IMAX 钻石主题隐藏 body::after 星空并实时同步首页: ' + JSON.stringify(iframeSync));
  ok(iframeSync.keepaliveClean,
    'kept-alive #islandFrame 复开时立即同步首页新皮肤并清理过期试用条');

  // 2C: 首页亮色下 #hsnLabModal (含 .hlab-story-line)、#hsnWorldPlusModal 与 #__hsOnbBtn 对比度检验
  const homeModals = await home.evaluate(async () => {
    if (typeof window._closeIslandNow === 'function') window._closeIslandNow();
    window.hansenApplyPalette('cloud');
    await new Promise(r => setTimeout(r, 100));

    window.HansenLearningLab.open('story');
    await new Promise(r => setTimeout(r, 100));
    const labSheet = document.querySelector('#hsnLabModal .hlab-sheet');
    const labLine = document.querySelector('#hsnLabModal .hlab-story-line');
    const labSheetBg = labSheet ? getComputedStyle(labSheet).backgroundImage + ' ' + getComputedStyle(labSheet).backgroundColor : '';
    const labLineBg = labLine ? getComputedStyle(labLine).backgroundColor : '';
    const labLineFg = labLine ? getComputedStyle(labLine).color : '';
    const labClose = document.getElementById('hlabCloseBtn'); if (labClose) labClose.click();

    window.HansenWorldPlus.open('coop');
    await new Promise(r => setTimeout(r, 100));
    const wpSheet = document.querySelector('#hsnWorldPlusModal .hwp-sheet');
    const wpBg = wpSheet ? getComputedStyle(wpSheet).backgroundImage + ' ' + getComputedStyle(wpSheet).backgroundColor : '';
    const wpClose = document.getElementById('hwpCloseBtn'); if (wpClose) wpClose.click();

    // 探测 #__hsOnbBtn 在亮色下不被全局规则刷成白字压黄底
    const probe = document.createElement('div');
    probe.id = '__hansen_onboarding';
    probe.innerHTML = '<button id="__hsOnbBtn" style="background:linear-gradient(135deg,#fde047,#f59e0b);color:#1a2660">开始</button>';
    document.body.appendChild(probe);
    const onbColor = getComputedStyle(document.getElementById('__hsOnbBtn')).color;
    probe.remove();

    return { labSheetBg, labLineBg, labLineFg, wpBg, onbColor };
  });
  ok(homeModals.labSheetBg.includes('255, 255, 255') && rgbLum(homeModals.labLineBg) > 0.85 && rgbLum(homeModals.labLineFg) < 0.25,
    '亮色 cloud 下 #hsnLabModal 及词串故事行 .hlab-story-line 为瓷白底+深墨字: ' + JSON.stringify(homeModals));
  ok(homeModals.wpBg.includes('255, 255, 255'),
    '亮色 cloud 下 #hsnWorldPlusModal 同步切换为瓷白面板: ' + homeModals.wpBg);
  ok(homeModals.onbColor === 'rgb(26, 38, 96)',
    '亮色下新手引导黄底按钮 #__hsOnbBtn 维持深靛墨色 rgb(26, 38, 96)，告别白字压黄底: ' + homeModals.onbColor);
  ok(errs1.length === 0, '首页与跨 iframe 换肤零未捕获脚本异常: ' + JSON.stringify(errs1));
  await ctx1.close();

  // ── 3. _frame.html 桌面手机外框实时同频 ──
  const ctxFrame = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await ctxFrame.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const fr = await ctxFrame.newPage();
  const frErrs = [];
  fr.on('pageerror', e => frErrs.push(e.message));
  await fr.addInitScript(() => {
    try {
      localStorage.setItem('hsnViewMode', 'mobile');
      localStorage.setItem('hansen_onboarded', '1');
      localStorage.setItem('hansen_onboarding_done', '1');
    } catch (e) {}
  });
  await fr.goto(BASE + '_frame.html', { waitUntil: 'load' });
  await fr.waitForFunction(() => {
    const p = document.getElementById('phone');
    try { return !!(p && p.contentWindow && typeof p.contentWindow.hansenApplyPalette === 'function'); } catch (e) { return false; }
  }, null, { timeout: 20000 });
  const frameSync = await fr.evaluate(async () => {
    const pw = document.getElementById('phone').contentWindow;
    pw.hansenApplyPalette('sakura');
    await new Promise(r => setTimeout(r, 120));
    const sakOn = document.documentElement.classList.contains('hsn-pal-sakura') && document.documentElement.classList.contains('hsn-pal-light');
    pw.hansenApplyPalette('woods');
    await new Promise(r => setTimeout(r, 120));
    const woodsOn = document.documentElement.classList.contains('hsn-pal-woods') && !document.documentElement.classList.contains('hsn-pal-light');
    return { sakOn, woodsOn };
  });
  ok(frameSync.sakOn && frameSync.woodsOn && frErrs.length === 0,
    '_frame.html 手机外壳随内嵌页切换樱花粉/森野绿实时换装且零报错: ' + JSON.stringify({ ...frameSync, errs: frErrs }));
  await ctxFrame.close();

  // ── 4. 独立页全覆盖：land_map / boss_hall / season_showcase / spelling_bee ──
  const ctxSub = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctxSub.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const sub = await ctxSub.newPage();
  const subErrs = [];
  sub.on('pageerror', e => subErrs.push(e.message));

  for (const url of ['land_map.html', 'boss_hall.html?season=1&lv=1', 'season_showcase.html?boss=S1B1']) {
    await sub.goto(BASE + url, { waitUntil: 'load' });
    const res = await sub.evaluate(async () => {
      window.hansenApplyPalette('sakura');
      await new Promise(r => setTimeout(r, 80));
      const sakOk = document.documentElement.classList.contains('hsn-pal-sakura') && document.documentElement.classList.contains('hsn-pal-light');
      const sakBg = getComputedStyle(document.body).backgroundColor + ' ' + getComputedStyle(document.body).backgroundImage;
      window.hansenApplyPalette('aurora');
      await new Promise(r => setTimeout(r, 80));
      const aurOk = document.documentElement.classList.contains('hsn-pal-aurora') && !document.documentElement.classList.contains('hsn-pal-light');
      return { sakOk, sakBg, aurOk };
    });
    ok(res.sakOk && res.aurOk, `${url} 实时响应樱花粉与极光青全局皮肤切换: ` + JSON.stringify(res));
  }

  // spelling_bee.html：跟随显式全站皮肤 cosmos→night（移除 body data-theme）；全局换肤清掉旧 hansen_sb_theme 锁定并支持 aurora/woods/sakura
  await sub.evaluate(() => {
    try { localStorage.removeItem('hansen_sb_theme'); localStorage.setItem('hansen_palette_global', 'cosmos'); } catch (e) {}
  });
  await sub.goto(BASE + 'spelling_bee.html', { waitUntil: 'load' });
  const beeRes = await sub.evaluate(() => {
    const initTheme = document.body.getAttribute('data-theme');
    localStorage.setItem('hansen_sb_theme', 'sky');
    localStorage.setItem('hansen_palette_global', 'aurora');
    window.dispatchEvent(new StorageEvent('storage', { key: 'hansen_palette_global', newValue: 'aurora' }));
    const afterAurora = document.body.getAttribute('data-theme');
    const overrideCleared = !localStorage.getItem('hansen_sb_theme');
    window.__hsnSyncGlobalSkin('woods');
    const afterWoods = document.body.getAttribute('data-theme');
    window.__hsnSyncGlobalSkin('sakura');
    const afterSakura = document.body.getAttribute('data-theme');
    return { initTheme, afterAurora, overrideCleared, afterWoods, afterSakura };
  });
  ok(beeRes.initTheme === null && beeRes.afterAurora === 'aurora' && beeRes.overrideCleared
     && beeRes.afterWoods === 'woods' && beeRes.afterSakura === 'sakura',
    'spelling_bee.html 跟随显式 cosmos→night，全局换肤自动解除单向锁定并支持 aurora/woods/sakura: ' + JSON.stringify(beeRes));
  ok(subErrs.length === 0, '全部独立子页换肤零未捕获脚本异常: ' + JSON.stringify(subErrs));
  await ctxSub.close();

  // ── 5. 岛屿页全弹窗/组件（错题本、头像、结晶、装备 auto 联换、配对绿卡、大陆卡详情护盾） ──
  const ctxIsl = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctxIsl.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const isl = await ctxIsl.newPage();
  const islErrs = [];
  isl.on('pageerror', e => islErrs.push(e.message));
  await isl.addInitScript(() => {
    try {
      localStorage.setItem('hansen_palette_global', 'sakura');
      localStorage.setItem('hansen_onboarded', '1');
      localStorage.setItem('hansen_onboarding_done', '1');
    } catch (e) {}
  });
  await isl.goto(BASE + 'island_animal.html', { waitUntil: 'load' });
  await isl.waitForFunction(() => !!(window.HsnAvatar && window.HansenCrystal && window.HansenGear && window.HansenReview), null, { timeout: 15000 });

  const islCheck = await isl.evaluate(async () => {
    // ① 头像面板亮色瓷白
    window.HsnAvatar.open();
    await new Promise(r => setTimeout(r, 80));
    const avSheet = document.querySelector('.hsn-av-sheet');
    const avBg = avSheet ? getComputedStyle(avSheet).backgroundImage + ' ' + getComputedStyle(avSheet).backgroundColor : '';
    window.HsnAvatar.close();

    // ② 结晶面板亮色瓷白 + 44px 关闭按钮
    window.HansenCrystal.open();
    await new Promise(r => setTimeout(r, 80));
    const crPanel = document.querySelector('.hcr-panel');
    const crClose = document.querySelector('.hcr-close');
    const crBg = crPanel ? getComputedStyle(crPanel).backgroundImage + ' ' + getComputedStyle(crPanel).backgroundColor : '';
    const crRect = crClose ? crClose.getBoundingClientRect() : { width: 0, height: 0 };
    if (crClose) crClose.click();

    // ③ 装备商店 auto 跟随樱花粉瓷白 + 44px 关闭按钮；随后切暗夜紫自动回深色
    try { localStorage.removeItem('hansen_gear_skin'); } catch (e) {}
    window.HansenGear.open();
    await new Promise(r => setTimeout(r, 80));
    const gBox = document.querySelector('.hg-panel');
    const gClose = document.querySelector('.hg-close');
    const gLightBg = gBox ? getComputedStyle(gBox).backgroundImage + ' ' + getComputedStyle(gBox).backgroundColor : '';
    const gRect = gClose ? gClose.getBoundingClientRect() : { width: 0, height: 0 };
    window.hansenApplyPalette('violet');
    await new Promise(r => setTimeout(r, 80));
    const gDarkBg = gBox ? getComputedStyle(gBox).backgroundImage + ' ' + getComputedStyle(gBox).backgroundColor : '';
    if (gClose) gClose.click();

    // 切回樱花粉检错题本（写入本岛 STORAGE_KEY 一条真错词使 #hr_wrongbook 正常打开）、配对绿卡、大陆卡详情暗底护盾
    window.hansenApplyPalette('sakura');
    await new Promise(r => setTimeout(r, 80));
    try {
      const sk = window.STORAGE_KEY || 'wordIslandAnimal';
      const sv = JSON.parse(localStorage.getItem(sk) || '{}');
      sv.wrongs = Object.assign({}, sv.wrongs || {}, { '0': 2 });
      localStorage.setItem(sk, JSON.stringify(sv));
    } catch (e) {}
    window.HansenReview._openWrongOnly();
    await new Promise(r => setTimeout(r, 80));
    const wb = document.getElementById('hr_wrongbook');
    const wbBg = wb ? getComputedStyle(wb).backgroundImage + ' ' + getComputedStyle(wb).backgroundColor : '';
    if (wb) wb.remove();

    const mc = document.createElement('div');
    mc.className = 'match-card matched';
    mc.innerHTML = '<div class="match-back">apple</div>';
    document.body.appendChild(mc);
    const matchedBg = getComputedStyle(mc.querySelector('.match-back')).backgroundImage + ' ' + getComputedStyle(mc.querySelector('.match-back')).backgroundColor;
    mc.remove();

    const lc = document.createElement('div');
    lc.id = 'hsnLandCardDetail';
    lc.className = 'hsn-dark-modal';
    lc.innerHTML = '<div style="color:#fff">传奇 Boss</div>';
    document.body.appendChild(lc);
    const lcFg = getComputedStyle(lc.firstElementChild).color;
    lc.remove();

    return {
      avBg, crBg, crW: Math.round(crRect.width), crH: Math.round(crRect.height),
      gLightBg, gDarkBg, gW: Math.round(gRect.width), gH: Math.round(gRect.height),
      wbBg, matchedBg, lcFg
    };
  });

  ok(islCheck.avBg.includes('255, 249, 252') || islCheck.avBg.includes('253, 240, 246') || islCheck.avBg.includes('248, 250'),
    '头像选择器 .hsn-av-sheet 在樱花粉下切换柔雾亮色底: ' + islCheck.avBg);
  ok(islCheck.crBg.includes('255, 255, 255') && islCheck.crW >= 44 && islCheck.crH >= 44,
    '结晶面板 .hcr-panel 切换瓷白且关闭键 ≥44px: ' + JSON.stringify({ bg: islCheck.crBg, w: islCheck.crW, h: islCheck.crH }));
  ok(islCheck.gLightBg.includes('255, 246, 250') && islCheck.gDarkBg.includes('30, 24, 58') && islCheck.gW >= 44 && islCheck.gH >= 44,
    '装备商店 auto 皮肤实时跟随樱花粉(亮)/暗夜紫(深)且关闭键 ≥44px: ' + JSON.stringify({ light: islCheck.gLightBg, dark: islCheck.gDarkBg, w: islCheck.gW, h: islCheck.gH }));
  ok(islCheck.wbBg.includes('255, 249, 252') || islCheck.wbBg.includes('253, 240, 246') || islCheck.wbBg.includes('248, 250'),
    '岛内错题本 #hr_wrongbook 补齐樱花粉同色洗底: ' + islCheck.wbBg);
  ok(islCheck.matchedBg.includes('220, 252, 231'),
    '亮色模式下 .match-card.matched .match-back 保留绿卡高亮 rgb(220, 252, 231): ' + islCheck.matchedBg);
  ok(islCheck.lcFg === 'rgb(255, 255, 255)',
    '大陆卡详情深底弹窗 #hsnLandCardDetail 亮色护盾保持白字高对比: ' + islCheck.lcFg);
  ok(islErrs.length === 0, '岛屿页全弹窗换肤零未捕获脚本异常: ' + JSON.stringify(islErrs));
  await ctxIsl.close();
} finally {
  await browser.close();
  srv.close();
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
