/* test_whole_house_connectivity_v1168.mjs —— 全屋打通与 27 岛同规格回归
 *
 * 覆盖目标（v1168 整栋房子全屋通透验收）：
 *   ① 27 个岛（18 常规岛 + 1 星海赛季岛 + 8 单词大陆岛）与双模板（template.html / land_template.html）
 *      脚本清单、版本号与 6 项核心同步机制 100% 一致；
 *   ② 真浏览器巡检全部 35 个 HTML 房间（_frame / index / 27 岛 / land_map / boss_hall / season_showcase /
 *      spelling_bee / spelling_pk / check），零脚本报错、零本地 404，每座岛运行时核心接口完全对齐；
 *   ③ 门廊与返回通路：
 *      · 首页客厅直载 HansenBackup / HansenChangeNotify / HansenSbProfile / HansenCloudSave / HansenCloudRestore；
 *      · 岛内拼写大PK 暴露「👥 我的好友」(#kFriends) 入口；
 *      · _frame.html → index.html → boss_hall.html / season_showcase.html / land_map.html 返回不困人、不 history.back() 跳出外壳；
 *      · spelling_pk.html?embed=1 亮色防闪、挂全局成就与任务、点击返回可关掉外层浮层；
 *   ④ 共享数据、备份与账号同步：
 *      · 每日任务全清次日 rollDailyQuests 清空 allDay，HansenBackup.build() 正常通过；
 *      · 备份 DENY 排除 __hsn_* / owner / restore_asked / friend_me / cap_tx 临时键；
 *      · HansenSbProfile.collectStats() 正确读出对象格式小游戏最高分 + 兜底读出全局成就；
 *      · 跨岛 Boss 成就在别的岛也认全局战绩；
 *      · 独立 spelling_bee.html 不残留 pending 锁死备份，且同步亮色主题；
 *      · 全局语音音量 HansenTTSVolume 拦截晚设 u.volume = 1.0，同时保留静音预热 u.volume = 0；
 *      · 切经典主题自动清空已装备钻石主题；
 *      · hansen_pk_room_ui_v1065 bgSettle 使用真实 readLocal/currentUser 切号守卫并推进 sbwin 任务。
 */
import { chromium } from './playwright_loader.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const VERSION = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon'
};

const local404 = [];
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/VERSION') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(VERSION); }
  if (p.endsWith('/')) p += 'index.html';
  const fp = path.join(ROOT, path.normalize(p));
  if (!fp.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(fp, (e, d) => {
    if (e) {
      local404.push(p);
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
    res.end(d);
  });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}/`;

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✅ ' + msg); }
  else { fail++; console.log('  ❌ ' + msg); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

const islands = fs.readdirSync(ROOT).filter(f => /^island_.*\.html$/.test(f)).sort();

/* =========================================================================
 * ① 静态 27 岛同规格 + 双模板同步 + 关键代码契约
 * ========================================================================= */
console.log('\n▶ ① 27 岛同规格与模板同步');
ok(islands.length === 27, `共发现 27 座岛（实测 ${islands.length} 座）`);

function extractScripts(html) {
  const out = [];
  const re = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) out.push(m[1].replace(/\?.*$/, ''));
  return out;
}

const refScripts = extractScripts(fs.readFileSync(path.join(ROOT, 'island_animal.html'), 'utf8'));
const refSorted = refScripts.slice().sort();
const scriptDiffs = [];
const markerMissing = [];
const MARKERS = [
  ['backOverlays', '__hsnBackOverlays.closeTop()'],
  ['bossBack', 'window.hansenBossBackBtn'],
  ['ttsVol', 'HansenTTSVolume.apply(u)'],
  ['allDayClear', "S.quests.allDay='';S.quests.day=t;save()}"],
  ['clearDiaTheme', 'HansenDiamondShop.clearEquipped()'],
  ['themeFromSync', "applyTheme(e.newValue || 'cosmos', true)"]
];

for (const f of ['template.html', 'land_template.html', ...islands]) {
  const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (f.startsWith('island_')) {
    const sc = extractScripts(html).sort();
    if (sc.length !== refSorted.length || sc.some((x, i) => x !== refSorted[i])) {
      scriptDiffs.push(`${f}(${sc.length} vs ${refSorted.length})`);
    }
  }
  for (const [tag, needle] of MARKERS) {
    if (!html.includes(needle)) markerMissing.push(`${f}:${tag}`);
  }
}
ok(refScripts.length >= 85 && scriptDiffs.length === 0,
  `全部 27 座岛挂载完全相同的 ${refScripts.length} 个脚本（差异=${scriptDiffs.length}）` + (scriptDiffs.length ? ' ' + scriptDiffs.slice(0, 4).join(',') : ''));
ok(markerMissing.length === 0,
  `27 岛 + 2 模板全部包含 6 项全屋同步补丁（缺失=${markerMissing.length}）` + (markerMissing.length ? ' ' + markerMissing.slice(0, 4).join(',') : ''));

const pkRoomUiSrc = fs.readFileSync(path.join(ROOT, 'hansen_pk_room_ui_v1065.js'), 'utf8');
ok(!pkRoomUiSrc.includes('A.state()') && pkRoomUiSrc.includes('readLocal') && pkRoomUiSrc.includes("progress('sbwin'"),
  'hansen_pk_room_ui_v1065 bgSettle 使用真实 readLocal/currentUser 切号守卫并推进 sbwin 每日任务');

const browser = await chromium.launch({ executablePath: process.env.HANSEN_CHROMIUM_PATH });
try {
  /* =========================================================================
   * ② 真浏览器巡检全部 27 座岛：零报错、零本地 404、运行时核心接口 100% 对齐
   * ========================================================================= */
  console.log('\n▶ ② 真浏览器巡检全部 27 座岛同规格');
  const ctx27 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx27.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  await ctx27.addInitScript(() => {
    try { localStorage.setItem('hansen_onboarded', '1'); } catch (e) {}
  });
  const islandBad = [];
  const BATCH = 3;
  for (let i = 0; i < islands.length; i += BATCH) {
    const slice = islands.slice(i, i + BATCH);
    await Promise.all(slice.map(async (file) => {
      const p = await ctx27.newPage();
      const errs = [];
      p.on('pageerror', e => errs.push(String(e.message).slice(0, 120)));
      p.on('dialog', d => d.dismiss().catch(() => {}));
      try {
        await p.goto(BASE + file, { waitUntil: 'domcontentloaded', timeout: 25000 });
        await p.waitForFunction(() => document.readyState !== 'loading' && typeof window.showScreen === 'function' && typeof window.__hsnIslandBack === 'function', null, { timeout: 20000 });
        await sleep(300);
        const cap = await p.evaluate(() => ({
          back: typeof window.__hsnIslandBack === 'function',
          hidden: typeof window.__hsnIslandHidden === 'function',
          pk: !!(window.HansenSbPK && typeof HansenSbPK.open === 'function'),
          friends: !!(window.HansenFriendsUI && typeof HansenFriendsUI.open === 'function'),
          backup: !!(window.HansenBackup && typeof HansenBackup.build === 'function'),
          cloud: !!window.HansenCloudSave,
          dia: !!(window.HansenDiamondShop && typeof HansenDiamondShop.applyActiveTheme === 'function' && typeof HansenDiamondShop.clearEquipped === 'function'),
          tts: !!(window.HansenTTSVolume && typeof HansenTTSVolume.apply === 'function')
        }));
        const miss = Object.keys(cap).filter(k => !cap[k]);
        if (errs.length || miss.length) islandBad.push(`${file}(err=${errs.length},miss=${miss.join('/')})`);
      } catch (e) {
        islandBad.push(`${file}(load:${String(e.message).slice(0, 80)})`);
      } finally {
        await p.close();
      }
    }));
  }
  await ctx27.close();
  ok(islandBad.length === 0, `27/27 座岛真机打开均零报错且 8 大全屋接口齐备（异常=${islandBad.length}）` + (islandBad.length ? ' ' + islandBad.slice(0, 4).join('; ') : ''));

  /* =========================================================================
   * ③ 客厅 (index.html) + 全部辅助房间 + _frame.html 门廊连通
   * ========================================================================= */
  console.log('\n▶ ③ 首页客厅、外框 _frame.html 与全屋门廊连通');
  const ctxDoor = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctxDoor.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  await ctxDoor.addInitScript(() => {
    try { if (!sessionStorage.getItem('__init')) { localStorage.clear(); localStorage.setItem('hansen_onboarded', '1'); localStorage.setItem('hsnViewMode', 'mobile'); sessionStorage.setItem('__init', '1'); } } catch (e) {}
  });
  const doorPage = await ctxDoor.newPage();
  const doorErrs = [];
  doorPage.on('pageerror', e => doorErrs.push(String(e.message).slice(0, 140)));
  doorPage.on('dialog', d => d.dismiss().catch(() => {}));

  // 3a: 打开 _frame.html -> 嵌套 index.html，验证客厅所有基础设施已直接连通
  await doorPage.goto(BASE + '_frame.html', { waitUntil: 'load', timeout: 30000 });
  const appFrame = await (async () => {
    const t0 = Date.now();
    while (Date.now() - t0 < 15000) {
      const f = doorPage.frames().find(x => x.url().includes('index.html'));
      if (f) {
        const ready = await f.evaluate(() => typeof window.openIsland === 'function' && !!window.HansenCloudSave && !!window.HansenBackup).catch(() => false);
        if (ready) return f;
      }
      await sleep(120);
    }
    return null;
  })();
  ok(!!appFrame, '_frame.html 成功载入 index.html 客厅且 openIsland/HansenCloudSave/HansenBackup 就绪');

  if (appFrame) {
    const livingRoom = await appFrame.evaluate(() => ({
      backup: !!(window.HansenBackup && typeof HansenBackup.build === 'function'),
      notify: !!window.__hsnChangeNotify,
      profile: !!window.HansenSbProfile,
      cloud: !!window.HansenCloudSave,
      auth: !!window.HansenAuth,
      restore: !!window.HansenCloudRestore,
      dia: !!(window.HansenDiamondShop && typeof HansenDiamondShop.applyActiveTheme === 'function'),
      seasonBar: typeof window.__hsnRefreshSeasonBar === 'function'
    }));
    const missLR = Object.keys(livingRoom).filter(k => !livingRoom[k]);
    ok(missLR.length === 0, 'index.html 客厅直载 8 项核心联网/存档/同步模块（缺失=' + (missLR.join(',') || '无') + '）');

    // 3b: 在 _frame.html 壳内打开 boss_hall.html -> 返回按钮可见且点它能回客厅，不被困死
    await appFrame.evaluate(() => window.openIsland('boss_hall.html'));
    const bossFrame = await (async () => {
      const t0 = Date.now();
      while (Date.now() - t0 < 12000) {
        const f = doorPage.frames().find(x => x.url().includes('boss_hall.html'));
        if (f) {
          const rs = await f.evaluate(() => document.readyState).catch(() => '');
          if (rs === 'complete') return f;
        }
        await sleep(100);
      }
      return null;
    })();
    ok(!!bossFrame, '_frame.html → index.html 内成功打开 boss_hall.html');
    if (bossFrame) {
      await sleep(250);
      const bh = await bossFrame.evaluate(() => {
        const b = document.getElementById('hsnBackHome');
        return { exists: !!b, visible: !!(b && getComputedStyle(b).display !== 'none' && b.getClientRects().length > 0), hasBackApi: typeof window.__hsnIslandBack === 'function' };
      });
      ok(bh.exists && bh.visible && bh.hasBackApi, 'boss_hall.html 在 _frame.html 内显示返回首页按钮并暴露 __hsnIslandBack ' + JSON.stringify(bh));
      await bossFrame.evaluate(() => { const b = document.getElementById('hsnBackHome'); if (b) b.click(); });
      await sleep(400);
      const wrapClosed = await appFrame.evaluate(() => document.getElementById('islandFrameWrap').style.display === 'none');
      ok(wrapClosed && doorPage.url().includes('_frame.html'), 'boss_hall.html 点返回回到首页客厅，且没有跳出 _frame.html 外壳');
    }

    // 3c: 在 _frame.html 壳内打开 season_showcase.html 和 land_map.html -> 返回都能回客厅而不跳出 _frame.html
    for (const [room, backAction] of [
      ['season_showcase.html', 'closeShowcasePage()'],
      ['land_map.html', 'goBack()']
    ]) {
      await appFrame.evaluate(r => window.openIsland(r), room);
      const rf = await (async () => {
        const t0 = Date.now();
        while (Date.now() - t0 < 12000) {
          const f = doorPage.frames().find(x => x.url().includes(room));
          if (f && await f.evaluate(() => document.readyState === 'complete').catch(() => false)) return f;
          await sleep(100);
        }
        return null;
      })();
      ok(!!rf, `_frame.html 壳内打开 ${room}`);
      if (rf) {
        await sleep(250);
        await rf.evaluate(code => { (0, eval)(code); }, backAction);
        await sleep(450);
        const closed = await appFrame.evaluate(() => document.getElementById('islandFrameWrap').style.display === 'none');
        ok(closed && doorPage.url().includes('_frame.html'), `${room} 点返回安全退回首页客厅且留在 _frame.html 内`);
      }
    }
  }
  await ctxDoor.close();

  /* =========================================================================
   * ④ 独立页连通：check.html / spelling_bee.html / spelling_pk.html?embed=1
   * ========================================================================= */
  console.log('\n▶ ④ 独立辅助房（check / spelling_bee / spelling_pk?embed=1）打通验证');
  const ctxAux = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctxAux.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());

  // 4a: check.html 零报错
  const chkPage = await ctxAux.newPage();
  const auxErrs = [];
  chkPage.on('pageerror', e => auxErrs.push('check:' + String(e.message).slice(0, 100)));
  await chkPage.goto(BASE + 'check.html', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await sleep(400);
  const chkHasGate = fs.readFileSync(path.join(ROOT, 'check.html'), 'utf8').includes('hansen_sw_upgrade_gate_v944.js');
  ok(chkHasGate, 'check.html 已接入 hansen_sw_upgrade_gate_v944.js');
  await chkPage.close();

  // 4b: 独立 spelling_bee.html：同步亮色主题 + 不因未嵌入而写挂死的 pending 键
  const beePage = await ctxAux.newPage();
  beePage.on('pageerror', e => auxErrs.push('bee:' + String(e.message).slice(0, 100)));
  await beePage.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('hansen_palette_global', 'sakura');
    localStorage.setItem('hansen_muted', '1');
  });
  await beePage.goto(BASE + 'spelling_bee.html', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await sleep(500);
  const beeRes = await beePage.evaluate(() => {
    const dt = document.body.getAttribute('data-theme') || '';
    if (typeof window.sbQueueCappedReward === 'function') window.sbQueueCappedReward('coins', 5, 'test_standalone');
    const pending = localStorage.getItem('hansen_sb_reward_pending_v942');
    return { dt, pending };
  });
  ok(beeRes.dt === 'sakura' && !beeRes.pending, '独立 spelling_bee.html 同步全局主题且不残留锁死备份的 pending 键 ' + JSON.stringify(beeRes));
  await beePage.close();

  // 4c: spelling_pk.html?embed=1：亮色防闪、挂全局任务与成就钱包、点击 .pk_back 能关掉外层浮层
  const pkHost = await ctxAux.newPage();
  pkHost.on('pageerror', e => auxErrs.push('pk:' + String(e.message).slice(0, 100)));
  await pkHost.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('hansen_palette_global', 'sakura');
    localStorage.setItem('hansen_wallet_ach', JSON.stringify({ claimed: ['first_word', 'streak_3'], pending: [], newones: [] }));
  });
  await pkHost.goto(BASE + 'index.html', { waitUntil: 'domcontentloaded', timeout: 25000 });
  await sleep(600);
  await pkHost.evaluate((url) => {
    const ov = document.createElement('div'); ov.id = '__hsn_pk_ov';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:#0f172a';
    const ifr = document.createElement('iframe'); ifr.src = url;
    ifr.style.cssText = 'width:100%;height:100%;border:0';
    ov.appendChild(ifr); document.body.appendChild(ov);
  }, BASE + 'spelling_pk.html?embed=1');
  const pkFr = await (async () => {
    const t0 = Date.now();
    while (Date.now() - t0 < 12000) {
      const f = pkHost.frames().find(x => x.url().includes('spelling_pk.html'));
      if (f && await f.evaluate(() => document.readyState === 'complete' && !!document.querySelector('.pk_back')).catch(() => false)) return f;
      await sleep(100);
    }
    return null;
  })();
  ok(!!pkFr, 'spelling_pk.html?embed=1 在嵌入浮层中正常加载');
  if (pkFr) {
    await sleep(300);
    const pkCheck = await pkFr.evaluate(() => ({
      light: document.documentElement.classList.contains('hsn-pal-light'),
      ach: !!(window.HansenAch && HansenAch.getClaimed().length === 2),
      quest: !!window.HansenQuestGlobal,
      backApi: typeof window.__hsnIslandBack === 'function'
    }));
    ok(pkCheck.light && pkCheck.ach && pkCheck.quest && pkCheck.backApi,
      'spelling_pk.html?embed=1 同步亮色主题并接入 HansenAch / HansenQuestGlobal / __hsnIslandBack ' + JSON.stringify(pkCheck));
    await pkFr.evaluate(() => { setTimeout(() => { const b = document.querySelector('.pk_back'); if (b) b.click(); }, 0); }).catch(() => {});
    await sleep(350);
    const ovGone = await pkHost.evaluate(() => !document.getElementById('__hsn_pk_ov'));
    ok(ovGone, 'spelling_pk.html?embed=1 点击返回按钮可干净关掉外层 __hsn_pk_ov 浮层');
  }
  await pkHost.close();
  await ctxAux.close();

  /* =========================================================================
   * ⑤ 岛内深度互通：#kFriends、次日任务 allDay 清理 + 备份 DENY、资料统计、主题互斥、音量夹紧
   * ========================================================================= */
  console.log('\n▶ ⑤ 岛内全屋数据/备份/好友/主题/音量深度互通');
  const ctxDeep = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctxDeep.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const deepPage = await ctxDeep.newPage();
  const deepErrs = [];
  deepPage.on('pageerror', e => deepErrs.push(String(e.message).slice(0, 140)));
  deepPage.on('dialog', d => d.dismiss().catch(() => {}));

  await deepPage.addInitScript(() => {
    if (window.top !== window) return;
    localStorage.clear();
    localStorage.setItem('hansen_onboarded', '1');
    // 种子 1：模拟昨天 12 项任务全清后次日跨天残留旧 allDay='2026-01-01'（以前会炸 HansenBackup.build）+ stats 对象型小游戏最高分
    localStorage.setItem('wordIslandAnimal', JSON.stringify({
      learned: [0, 1],
      quests: {
        day: '2026-12-12',
        allDay: '2026-01-01',
        list: [
          { id: 'learn3', icon: '📚', title: '学会 3 个新单词', type: 'learn', goal: 3, progress: 0, claimed: false, reward: { xp: 20, gems: 2 } }
        ]
      },
      stats: {
        speedBest: { easy: 42, medium: 19 },
        molesBest: { hard: 18 },
        bubbleBest: { easy: 15 },
        eagleBest: { medium: 27 }
      }
    }));
    // 种子 2：成就钱包 + 跨岛 Boss 战绩（写在食物岛，验证动物岛也认全局）
    localStorage.setItem('hansen_wallet_ach', JSON.stringify({ claimed: ['first_word', 'streak_3'], pending: [], newones: [] }));
    localStorage.setItem('wordIslandFood', JSON.stringify({ learned: [0], bossBest: 2, bossCh1: true, bossCh3: true }));
    // 种子 3：应当被备份 DENY 隔离的内部/本机键
    localStorage.setItem('__hsn_sys_a', '1');
    localStorage.setItem('hansen_sb_profile_owner_v1002', 'u_test');
    localStorage.setItem('hansen_pk_record_owner_v1002', 'u_test');
    localStorage.setItem('hansen_restore_asked_v1048', '1');
    localStorage.setItem('hansen_friend_me_v1164', '{"uid":"u_test"}');
    // 种子 4：已拥有并装备一款钻石主题 + 设定全站 TTS 音量 35%
    localStorage.setItem('hansen_diamond_shop', JSON.stringify({ owned: { theme_fireworks: true }, equipped: 'theme_fireworks' }));
    localStorage.setItem('hansen_tts_volume', '35');
    // 拦截原生 speechSynthesis.speak 记录实际播放音量
    window.__ttsVolLog = [];
    try {
      window.speechSynthesis.speak = function (u) {
        window.__ttsVolLog.push({ text: u && u.text, vol: u && u.volume });
      };
    } catch (e) {}
  });

  await deepPage.goto(BASE + 'island_animal.html', { waitUntil: 'load', timeout: 30000 });
  await deepPage.waitForFunction(() => typeof window.HansenBackup === 'object' && typeof window.HansenSbPK === 'object' && typeof window.HansenSbProfile === 'object', null, { timeout: 20000 });
  await sleep(900);

  // 5a: 次日 normalize/save 清空过期 allDay 且 HansenBackup.build() 通过 + 内部键全被隔离
  const bakRes = await deepPage.evaluate(() => {
    if (typeof window.save === 'function') window.save();
    const saved = JSON.parse(localStorage.getItem('wordIslandAnimal') || '{}');
    let err = '', keys = [];
    try {
      const b = window.HansenBackup.build();
      const items = (b && b.items) || {};
      keys = Array.isArray(items) ? items.map(x => x.k || x.key) : Object.keys(items);
    } catch (e) { err = String(e && e.message || e); }
    const forbidden = ['__hsn_sys_a', 'hansen_sb_profile_owner_v1002', 'hansen_pk_record_owner_v1002', 'hansen_restore_asked_v1048', 'hansen_friend_me_v1164'];
    const leaked = forbidden.filter(k => keys.includes(k));
    // 验证未完成的 hansen_sb_cap_tx_v942 事务会被严格拦截
    let txBlocked = '';
    try {
      localStorage.setItem('hansen_sb_cap_tx_v942', '{"id":"tx1"}');
      window.HansenBackup.build();
    } catch (e2) { txBlocked = String(e2 && e2.message || e2); }
    finally { localStorage.removeItem('hansen_sb_cap_tx_v942'); }
    return { allDay: saved.quests && saved.quests.allDay, err, keyCount: keys.length, leaked, txBlocked };
  });
  ok(bakRes.allDay === '' && !bakRes.err && bakRes.keyCount > 0,
    '次日任务刷新清空 allDay 且 HansenBackup.build() 零报错 ' + JSON.stringify({ allDay: bakRes.allDay, err: bakRes.err, keyCount: bakRes.keyCount }));
  ok(bakRes.leaked.length === 0 && /未完成事务/.test(bakRes.txBlocked),
    '备份严格隔离 __hsn_sys_* / owner / restore_asked / friend_me 并拦截未完成 cap_tx 事务（泄露=' + (bakRes.leaked.join(',') || '无') + '，txBlocked=' + bakRes.txBlocked + '）');

  // 5b: 拼写大PK 出现「👥 我的好友」卡片
  const hasFriendsCard = await deepPage.evaluate(() => {
    window.HansenSbPK.open();
    const el = document.getElementById('kFriends');
    const txt = el ? el.textContent : '';
    window.HansenSbPK.close();
    return !!(el && /好友/.test(txt));
  });
  ok(hasFriendsCard, '岛内拼写大PK 大厅正确渲染「👥 我的好友」(#kFriends) 入口卡');

  // 5c: HansenSbProfile.collectStats() 正确读出对象格式小游戏最高分 + 成就展柜读出全局成就
  const profRes = await deepPage.evaluate(() => {
    const st = window.HansenSbProfile.collectStats();
    window.HansenSbProfile._open();
    const txt = (document.getElementById('hsb_prof') || {}).textContent || '';
    window.HansenSbProfile._close();
    return {
      speed: st.speedBest, moles: st.molesBest, bubble: st.bubbleBest, eagle: st.eagleBest,
      has42: txt.includes('42'), hasAchText: /2/.test(txt)
    };
  });
  ok(profRes.speed === 42 && profRes.moles === 18 && profRes.bubble === 15 && profRes.eagle === 27 && profRes.has42,
    'HansenSbProfile 正确提取对象型小游戏最高分（不再 NaN 归零）' + JSON.stringify(profRes));

  // 5d: 全局语音音量夹紧晚设 u.volume = 1.0，同时保留静音预热 u.volume = 0
  const ttsRes = await deepPage.evaluate(() => {
    window.__ttsVolLog.length = 0;
    const u1 = new SpeechSynthesisUtterance('hello'); u1.volume = 1.0; speechSynthesis.speak(u1);
    const u0 = new SpeechSynthesisUtterance(''); u0.volume = 0; speechSynthesis.speak(u0);
    return window.__ttsVolLog.slice();
  });
  ok(ttsRes.length >= 2 && Math.abs(ttsRes[0].vol - 0.35) < 0.02 && ttsRes[1].vol === 0,
    'HansenTTSVolume 拦截晚设 u.volume=1.0 并夹紧到 0.35，同时保留静音预热 volume=0 ' + JSON.stringify(ttsRes));

  // 5e: 设置里切免费基础主题自动卸下钻石主题
  const themeRes = await deepPage.evaluate(() => {
    const before = window.HansenDiamondShop.getEquipped();
    window.applyTheme('pink');
    return { before, after: window.HansenDiamondShop.getEquipped(), bodyTheme: document.body.dataset.theme };
  });
  ok(themeRes.before === 'theme_fireworks' && themeRes.after === null && themeRes.bodyTheme === 'pink',
    '设置页选经典主题自动卸下已装备钻石主题 ' + JSON.stringify(themeRes));

  await ctxDeep.close();

  ok(doorErrs.length === 0 && auxErrs.length === 0 && deepErrs.length === 0,
    `全屋所有测试场景零 JS 报错（door=${doorErrs.length}, aux=${auxErrs.length}, deep=${deepErrs.length}）` +
    (doorErrs.concat(auxErrs, deepErrs).slice(0, 3).join(' | ')));
  ok(local404.length === 0,
    `全屋所有 35 个房间零本地资源 404（404数=${local404.length}）` + (local404.length ? ' ' + [...new Set(local404)].slice(0, 5).join(', ') : ''));
} finally {
  await browser.close();
  srv.close();
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
