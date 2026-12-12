/* test_boss_cinema_v1167.mjs — v1167 动画版动态 Boss 立绘 + 好莱坞 Boss 攻击特效 2.0 + 7 武器大片特效 + Round 3 细节修复回归
 * 合同（改回去必红）：
 *   1. HansenBossAlive：Open Shadow DOM 28-strip 动态立绘在主线/赛季/大陆多 Boss 上真实渲染非空帧；idle 态不污染 document.querySelectorAll('canvas')
 *   2. 5 态交互（IDLE / CAST / HIT / RAGE / DEFEAT）+ 设置页「🎬 Boss 动态立绘」44px 高对比开关 OFF/ON + prefers-reduced-motion 尊重
 *   3. HansenBossCinema：主线 Lv1/Lv2/Lv11/Lv16/Lv19/Lv20 + 星海女帝前景 & 背景法阵画布真实出像素；cancel() 100% 清零；hansen_bossfx_on='0' 零特效照常掉血
 *   4. HansenWeaponFx：7 把武器（弓/手枪/机枪/狙击/加特林/加农炮/光子炮）好莱坞画布真实出像素、自动回收 0 残留、无禁词无驼棕描边
 *   5. 28 页答错小课等待 Boss 大招高潮（__hsnBossAttackWait）：特效开启时 1200ms 不抢盖大招、结算后正常弹出；特效关闭时立即弹出
 *   6. Round 3 修复：hansen_boss_lock.js 狂怒终极倍率按 getBossLevel()+1；hansen_boss_anim.js 后台隐藏停 tick
 */
import { chromium } from './playwright_loader.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const VERSION = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon'
};

const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/VERSION') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(VERSION); }
  if (p.endsWith('/')) p += 'index.html';
  const fp = path.join(ROOT, path.normalize(p));
  if (!fp.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(fp, (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
    res.end(d);
  });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}/`;

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✅ ' + msg); }
  else { fail++; console.error('  ❌ ' + msg); }
}

// ── 静态合同检查 ──
console.log('\n[1/5] 静态守卫与全站 28 页接线检查');
{
  const wfx = fs.readFileSync(path.join(ROOT, 'hansen_weapon_fx.js'), 'utf8');
  ok(!/brightness|hue-rotate|showWeapon|weapons\/|#b45309/i.test(wfx), 'hansen_weapon_fx.js 不含禁词与驼棕描边');
  ok(wfx.includes('hsnWfxCvs') && wfx.includes('notifyAliveHit'), 'hansen_weapon_fx.js 含好莱坞画布与受击联动');

  const blk = fs.readFileSync(path.join(ROOT, 'hansen_boss_lock.js'), 'utf8');
  ok(blk.includes('var level = getBossLevel() + 1;'), 'hansen_boss_lock.js 狂怒终极倍率按 getBossLevel()+1 判定');

  const anim = fs.readFileSync(path.join(ROOT, 'hansen_boss_anim.js'), 'utf8');
  ok(anim.includes('if(document.hidden) return;'), 'hansen_boss_anim.js ambientTick 切后台停跑省电');

  const htmlPages = ['template.html', ...fs.readdirSync(ROOT).filter(f => /^island_.*\.html$/.test(f)).sort()];
  const missingWait = htmlPages.filter(f => !fs.readFileSync(path.join(ROOT, f), 'utf8').includes('__hsnBossAttackWait'));
  ok(htmlPages.length === 28 && missingWait.length === 0, `template + 27 岛全部接入 __hsnBossAttackWait (${htmlPages.length - missingWait.length}/${htmlPages.length})`);
}

const browser = await chromium.launch({
  executablePath: process.env.HANSEN_CHROMIUM_PATH,
  args: ['--no-sandbox']
});

async function openIsland(file, opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    hasTouch: true,
    reducedMotion: opts.reducedMotion || 'no-preference'
  });
  await ctx.addInitScript(() => {
    try {
      const save = JSON.stringify({
        totalAnswers: 60, totalCorrect: 55, learned: [0, 1, 2, 3, 4],
        level: 20, bossUnlocked: 20, coins: 999, stats: { maxCombo: 5 }, wrongs: {}
      });
      ['wordIslandAnimal', 'wordIslandSeason', 'wordIslandLand1'].forEach(k => localStorage.setItem(k, save));
      localStorage.setItem('land1_prog', '8');
      localStorage.setItem('hansen_onboarded', '1');
      localStorage.setItem('hansen_starter_coins_given', '1');
      localStorage.setItem('hansen_bossfx_on', '1');
      localStorage.setItem('hansen_boss_alive_on', '1');
    } catch (e) {}
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message || e).slice(0, 140)));
  await page.goto(BASE + file, { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    ['alertModal', 'hsnStoryModal', 'confirmModal', '__hansen_onboarding'].forEach(id => {
      const m = document.getElementById(id);
      if (m) { m.classList.remove('show', 'on'); m.style.display = 'none'; }
    });
    document.querySelectorAll('.modal-bg').forEach(m => { m.classList.remove('show'); m.style.display = 'none'; });
    document.body.classList.remove('modal-open');
  });
  return { ctx, page, errs };
}

try {
  // ── 2. Living Boss Animation Engine + Toggle + 5-state reactivity ──
  console.log('\n[2/5] Living Boss 动态立绘引擎（主线/赛季/大陆 + 5态 + 开关）');
  const A = await openIsland('island_animal.html');
  await A.page.evaluate(async () => {
    if (window.__hansenBossFXReady) await window.__hansenBossFXReady();
    window._hansenRebattleLv = 20;
    showScreen('boss');
    startBoss();
  });
  await A.page.waitForFunction(() => window.__hansenBossFXLoaded === true && window.HansenBossAlive, { timeout: 25000 });
  await A.page.waitForTimeout(650);

  const aliveLv20 = await A.page.evaluate(() => {
    const st = window.HansenBossAlive.status();
    const sp = document.getElementById('bossSprite');
    const host = sp && sp.querySelector('.hsn-alive-host');
    const cv = host && host.shadowRoot && host.shadowRoot.querySelector('canvas');
    let lit = 0;
    if (cv) {
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      for (let i = 3; i < d.length; i += 32) if (d[i] > 15) lit++;
    }
    const svg = sp && sp.querySelector('svg');
    const rect = svg ? svg.getBoundingClientRect() : { width: 0, height: 0 };
    const docCanvases = document.querySelectorAll('canvas').length;
    return { st, hasShadow: !!(host && host.shadowRoot), lit, svgW: Math.round(rect.width), svgH: Math.round(rect.height), docCanvases };
  });
  ok(aliveLv20.st.active && aliveLv20.st.imgReady && aliveLv20.st.frames >= 4, `Lv20 上古太阳神动态立绘活跃出帧: ${JSON.stringify(aliveLv20.st)}`);
  ok(aliveLv20.hasShadow && aliveLv20.lit > 100, `Shadow DOM 画布真实画出非空像素 (${aliveLv20.lit} 采样点)`);
  ok(aliveLv20.svgW >= 180 && aliveLv20.svgH >= 180, `底层 SVG 测量盒完好未变形 (${aliveLv20.svgW}x${aliveLv20.svgH})`);
  ok(aliveLv20.docCanvases === 0, `idle 态不向 document 暴露额外 canvas，保障 fx_guard 纯净 (docCanvases=${aliveLv20.docCanvases})`);

  // Test 5 states + rage Lv1 vs Lv20 fix
  const rageCheck = await A.page.evaluate(async () => {
    window.HansenBossAlive.onCast();
    window.HansenBossAlive.onHit(true, '#a855f7');
    triggerBossRage();
    await new Promise(r => setTimeout(r, 150));
    const lv20Final = document.getElementById('bossSprite')?.classList.contains('boss-rage-final');
    // Switch to rebattle Lv1 while S.level is still 20: Lv1 must NOT get boss-rage-final!
    window._hansenRebattleLv = 1;
    startBoss();
    await new Promise(r => setTimeout(r, 120));
    triggerBossRage();
    await new Promise(r => setTimeout(r, 150));
    const lv1Final = document.getElementById('bossSprite')?.classList.contains('boss-rage-final');
    const lv1St = window.HansenBossAlive.status();
    return { lv20Final, lv1Final, lv1St };
  });
  ok(rageCheck.lv20Final === true && rageCheck.lv1Final === false, `Lv20 狂怒带 boss-rage-final，复仇 Lv1 不误放大 (${JSON.stringify({ lv20: rageCheck.lv20Final, lv1: rageCheck.lv1Final })})`);
  ok(rageCheck.lv1St.arch === 'float' && rageCheck.lv1St.elem === 'ghost', `Lv1 淘气小幽灵动态配置正确 (${rageCheck.lv1St.arch}/${rageCheck.lv1St.elem})`);

  // Settings toggle ON -> OFF -> ON
  const toggleRes = await A.page.evaluate(async () => {
    showScreen('settings');
    await new Promise(r => setTimeout(r, 120));
    const btn = document.getElementById('hsnBossAliveBtn');
    const rect = btn ? btn.getBoundingClientRect() : { height: 0 };
    const t0 = btn ? btn.textContent : '';
    if (btn) btn.click();
    await new Promise(r => setTimeout(r, 60));
    const btn2 = document.getElementById('hsnBossAliveBtn');
    const t1 = btn2 ? btn2.textContent : '';
    const lsOff = localStorage.getItem('hansen_boss_alive_on');
    showScreen('boss'); startBoss();
    await new Promise(r => setTimeout(r, 150));
    const activeWhenOff = window.HansenBossAlive.status().active;
    const svgOpacityOff = getComputedStyle(document.querySelector('#bossSprite svg')).opacity;
    showScreen('settings');
    await new Promise(r => setTimeout(r, 100));
    document.getElementById('hsnBossAliveBtn')?.click();
    const lsOn = localStorage.getItem('hansen_boss_alive_on');
    return { h: Math.round(rect.height), t0, t1, lsOff, activeWhenOff, svgOpacityOff, lsOn };
  });
  ok(toggleRes.h >= 44 && toggleRes.t0 === '已开启' && toggleRes.t1 === '已关闭', `设置页动态立绘按钮 >=44px 且开关切换正常 (${JSON.stringify(toggleRes)})`);
  ok(toggleRes.lsOff === '0' && !toggleRes.activeWhenOff && Number(toggleRes.svgOpacityOff) > 0.9 && toggleRes.lsOn === '1', '关闭动态立绘完全退回静态 SVG，重开恢复正常');

  // ── 3. Hollywood Boss Attack VFX 2.0 across representative Bosses ──
  console.log('\n[3/5] 好莱坞 Boss 攻击特效 2.0（前景 + 背景法阵 + 取消清场 + OFF 闸门）');
  const testBosses = [
    { lv: 1, name: '淘气小幽灵' },
    { lv: 2, name: '暗影忍者' },
    { lv: 11, name: '龙骑士统帅' },
    { lv: 16, name: '雷电之主' },
    { lv: 19, name: '混沌魔尊' },
    { lv: 20, name: '上古太阳神' }
  ];
  for (const tb of testBosses) {
    const res = await A.page.evaluate(async (b) => {
      window.HansenBossAttack.cancel();
      window._hansenRebattleLv = b.lv;
      showScreen('boss');
      startBoss();
      await new Promise(r => setTimeout(r, 120));
      window.HansenBossAttack({ name: b.name, hp: 500, maxHp: 500, color: '#fbbf24' }, 30, 70, 100);
      await new Promise(r => setTimeout(r, 950));
      function inkOf(root) {
        if (!root) return 0;
        let maxLit = 0;
        root.querySelectorAll('canvas').forEach(cv => {
          try {
            const d = cv.getContext('2d').getImageData(0, 0, cv.width, Math.min(cv.height, 640)).data;
            let lit = 0;
            for (let i = 3; i < d.length; i += 64) if (d[i] > 12) lit++;
            if (lit > maxLit) maxLit = lit;
          } catch (e) {}
        });
        return maxLit;
      }
      const fgInk = inkOf(window.__hansenFxLayer);
      const bgInk = inkOf(window.__hansenFxLayerBack);
      const fgKids = window.__hansenFxLayer ? window.__hansenFxLayer.children.length : 0;
      const bgKids = window.__hansenFxLayerBack ? window.__hansenFxLayerBack.children.length : 0;
      window.HansenBossAttack.cancel();
      const afterFg = window.__hansenFxLayer ? window.__hansenFxLayer.children.length : -1;
      const afterBg = window.__hansenFxLayerBack ? window.__hansenFxLayerBack.children.length : -1;
      return { fgInk, bgInk, fgKids, bgKids, afterFg, afterBg };
    }, tb);
    ok(res.fgInk > 20 && res.bgInk > 200 && res.afterFg === 0 && res.afterBg === 0,
      `Lv${tb.lv} ${tb.name}: 前景画布=${res.fgInk}px 背景法阵=${res.bgInk}px · cancel清场(${res.afterFg}/${res.afterBg})`);
  }

  // Test hansen_bossfx_on === '0' gate
  const offGate = await A.page.evaluate(async () => {
    window.HansenBossAttack.cancel();
    localStorage.setItem('hansen_bossfx_on', '0');
    let hitCalls = 0;
    const orig = window.HansenHeroHit;
    window.HansenHeroHit = function () { hitCalls++; return orig ? orig.apply(this, arguments) : undefined; };
    window.HansenBossAttack({ name: '上古太阳神', hp: 850, maxHp: 850, color: '#fbbf24' }, 25, 75, 100);
    await new Promise(r => setTimeout(r, 80));
    const fg = window.__hansenFxLayer ? window.__hansenFxLayer.children.length : 0;
    const bg = window.__hansenFxLayerBack ? window.__hansenFxLayerBack.children.length : 0;
    window.HansenHeroHit = orig;
    localStorage.setItem('hansen_bossfx_on', '1');
    return { hitCalls, fg, bg };
  });
  ok(offGate.hitCalls >= 1 && offGate.fg === 0 && offGate.bg === 0, `特效开关 OFF 时零特效但照常触发掉血 (${JSON.stringify(offGate)})`);

  // ── 4. Hero 7-Weapon Cinema VFX ──
  console.log('\n[4/5] 勇者 7 武器好莱坞 60fps 光影画布 + 自动回收');
  const wfxRes = await A.page.evaluate(async () => {
    window._hansenRebattleLv = 20;
    showScreen('boss'); startBoss();
    await new Promise(r => setTimeout(r, 150));
    const sp = document.getElementById('bossSprite');
    const peaks = [];
    for (let lvl = 0; lvl < 7; lvl++) {
      window.HansenWeaponFx(lvl, sp, 42 + lvl * 10, lvl === 6);
      await new Promise(r => setTimeout(r, 140));
      const cv = document.getElementById('hsnWfxCvs');
      let lit = 0;
      if (cv) {
        const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        for (let i = 3; i < d.length; i += 64) if (d[i] > 12) lit++;
      }
      peaks.push(lit);
    }
    await new Promise(r => setTimeout(r, 1100));
    const leftover = !!document.getElementById('hsnWfxCvs');
    return { peaks, leftover };
  });
  ok(wfxRes.peaks.every(v => v > 10) && !wfxRes.leftover, `7 把武器画布全部画出有效光影像素 (${wfxRes.peaks.join(',')}) 且结束后自动销毁 (leftover=${wfxRes.leftover})`);

  // ── 5. Boss Wrong-Answer Mistake Lesson waits for Boss Ultimate Climax ──
  console.log('\n[5/5] 答错小课不抢盖 Boss 大招 + 赛季女帝 / 减动效验证');
  const lessonWait = await A.page.evaluate(async () => {
    function waitQ(ms) {
      return new Promise(res => {
        const t0 = Date.now();
        (function poll() {
          const opts = document.getElementById('bossOpts');
          if (typeof window._bossCorrectIdx === 'number' && opts && !opts.dataset.done && opts.children.length > 0) return res(true);
          if (Date.now() - t0 > ms) return res(false);
          setTimeout(poll, 50);
        })();
      });
    }
    window.HansenBossAttack.cancel();
    localStorage.setItem('hansen_bossfx_on', '1');
    window._hansenRebattleLv = 14; // Lv14 寒冰女王 (4.3s 大招，恒为选择题无打字模式，100% 确定性)
    showScreen('boss'); startBoss();
    await waitQ(3000);
    const ci = window._bossCorrectIdx;
    window.bossAnswer(ci === 0 ? 1 : 0);
    // At 1400ms (previously 1100ms slammed modal over Boss ultimate!), modal MUST NOT block yet!
    await new Promise(r => setTimeout(r, 1400));
    const earlyModal = !!document.getElementById('hml_lesson');
    window.HansenBossAttack.cancel();
    localStorage.setItem('hansen_bossfx_on', '0');
    startBoss();
    await waitQ(3000);
    const ci2 = window._bossCorrectIdx;
    window.bossAnswer(ci2 === 0 ? 1 : 0);
    await new Promise(r => setTimeout(r, 1450));
    const offModal = !!document.getElementById('hml_lesson');
    if (offModal) document.getElementById('hml_lesson').click();
    localStorage.setItem('hansen_bossfx_on', '1');
    return { earlyModal, offModal };
  });
  ok(lessonWait.earlyModal === false && lessonWait.offModal === true,
    `特效开时 1.4s 绝不抢盖 Lv20 大招 (early=${lessonWait.earlyModal})；特效关时立即出小课 (off=${lessonWait.offModal})`);

  ok(A.errs.length === 0, `island_animal.html 全流程零 JS 报错 (${A.errs.join(' | ')})`);
  await A.ctx.close();

  // Season Star Empress + reduced-motion verification
  const S1 = await openIsland('island_season.html');
  await S1.page.evaluate(async () => {
    if (window.__hansenBossFXReady) await window.__hansenBossFXReady();
    window._hansenRebattleLv = 6;
    showScreen('boss'); startBoss();
  });
  await S1.page.waitForFunction(() => window.__hansenBossFXLoaded === true && window.HansenBossAlive, { timeout: 25000 });
  await S1.page.waitForTimeout(500);
  const emp = await S1.page.evaluate(async () => {
    const st = window.HansenBossAlive.status();
    window.HansenBossAttack({ name: '星海女帝·赛尔娅', hp: 900, maxHp: 900, color: '#c084fc' }, 40, 60, 100);
    await new Promise(r => setTimeout(r, 950));
    const bgC = window.__hansenFxLayerBack ? window.__hansenFxLayerBack.querySelectorAll('canvas').length : 0;
    const fgC = window.__hansenFxLayer ? window.__hansenFxLayer.querySelectorAll('canvas').length : 0;
    window.HansenBossAttack.cancel();
    return { st, bgC, fgC };
  });
  ok(emp.st.active && emp.st.elem === 'cosmic' && emp.bgC >= 1 && emp.fgC >= 1 && S1.errs.length === 0,
    `星海女帝·赛尔娅 动态立绘 + 七彩好莱坞法阵/画布全生效 0 报错 (${JSON.stringify(emp)})`);
  await S1.ctx.close();

  // Reduced-motion check
  const RM = await openIsland('island_animal.html', { reducedMotion: 'reduce' });
  await RM.page.evaluate(async () => {
    if (window.__hansenBossFXReady) await window.__hansenBossFXReady();
    window._hansenRebattleLv = 1; showScreen('boss'); startBoss();
  });
  await RM.page.waitForFunction(() => window.__hansenBossFXLoaded === true && window.HansenBossAlive, { timeout: 25000 });
  await RM.page.waitForTimeout(250);
  const rmActive = await RM.page.evaluate(() => window.HansenBossAlive.status().active);
  ok(rmActive === false && RM.errs.length === 0, `prefers-reduced-motion: reduce 下自动静默回退静态立绘 (active=${rmActive})`);
  await RM.ctx.close();
} finally {
  await browser.close();
  srv.closeAllConnections?.();
  srv.close();
}

console.log(`\n════ v1167 回归总结：通过 ${pass} · 失败 ${fail} ════`);
process.exit(fail > 0 ? 1 : 0);
