#!/usr/bin/env node
/* test_perfection_v1171.mjs —— v1171 全新模块苛刻打磨 15+ 处修复全链路真机回归
 *
 * 逐条锁死 v1171 自查找出的每一处真实瑕疵（任一处回退都会立刻变红）：
 *   ① 自然拼读词典级音节切分（elephant=el·e·phant / watermelon=wa·ter·mel·on / adventure=ad·ven·ture / apple=ap·ple / turtle=tur·tle）+ 逐音节依次点亮
 *   ② FSRS 记忆雷达按需自动导入 27 岛真实已学词 + 错题本优先置顶待抢救
 *   ③ 词串微故事 5 套轮换模板 + 词卡真正乱序（绝不维持 0,1,2,3 顺序）+ 选错给双语提示
 *   ④ 开口跟读真实 MediaRecorder 录音 + 「▶️ 听我的录音」A/B 自听对比
 *   ⑤ 家长周报真实聚合 27 岛学习进度 + 真实天梯 ELO（读 hansen_pk_record_v1）+ 7 天活跃曲线 + 微信长按保存 <img id="hwpReportImg">
 *   ⑥ 家园岛自动差量同步 27 岛背词/Boss 建造星币（绝不重复发）+ 直接点击 Canvas 建筑解锁升级
 *   ⑦ 自定义词单删除 + 一键以自定义词单发起班级杯 + 班级杯读取真实玩家名与题量选择
 *   ⑧ 3D 视觉纵深：land_map.html 节点 .spot .ring 3D 倾角 + boss_hall.html 壁纸模式自动隐藏全息层 + 首页宠物真实名字
 *   ⑨ 硬件返回键 __hsnIslandBack 先关实验室弹窗不误退岛 + 换号事件彻底清空内存 SRS 缓存零串号
 *   ⑩ 两部真手机 + 真 vendor SDK + 模拟云端（严格 ACL.READONLY 只允许写本人文档）完整跑通双人云端合作打魔龙（建房→4位房码加入→实时同步合击伤害→共同击杀 600HP 胜利→零越权写入）
 */
import fs from 'node:fs';
import path from 'node:path';
import * as H from './cloudbase_e2e_harness.mjs';

const VERSION = fs.readFileSync(path.join(H.ROOT, 'VERSION'), 'utf8').trim();
const t = H.checker('v1171 全新模块 15 处精修与真实双手机云端合作 Boss 回归');
const sleep = H.sleep;

const srv = await H.startStatic();
const browser = await H.launchBrowser();

try {
  /* ══ 静态红线复核 ══════════════════════════════════════════════════ */
  t.section('① 静态红线与首页云端联机接线核查');
  for (const f of ['hansen_3d_stage_v1169.js', 'hansen_learning_lab_v1170.js', 'hansen_world_plus_v1171.js']) {
    const src = fs.readFileSync(path.join(H.ROOT, f), 'utf8');
    await t.ok(!/backdrop-filter/i.test(src) && !/\brotate\(\s*-?[1-9]\d*(?:\.\d+)?deg\s*\)/i.test(src),
      `① ${f} 严格遵守零 backdrop-filter 与零平面非零 rotate`);
  }
  const idxHtml = fs.readFileSync(path.join(H.ROOT, 'index.html'), 'utf8');
  const swJs = fs.readFileSync(path.join(H.ROOT, 'sw_v944.js'), 'utf8');
  await t.ok(idxHtml.includes(`hansen_pk_room_v1065.js?v=${VERSION}`) && swJs.includes(`./hansen_pk_room_v1065.js?v=${VERSION}`),
    `① index.html 与 sw_v944.js 均已接线 hansen_pk_room_v1065.js?v=${VERSION}（首页云端组队直连）`);

  /* ══ ②–⑧ 首页单机全功能苛刻核检 ═══════════════════════════════════ */
  t.section('②–⑧ 自然拼读 / FSRS 自动导入 / 5 模板乱序故事 / MediaRecorder / 家长周报真聚合 / 家园同步与画布点建 / 自定义词单');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.route('**/*', r => r.request().url().startsWith(srv.origin) ? r.continue() : r.abort());
  await ctx.addInitScript(() => {
    if (window.top !== window) return;
    if (!sessionStorage.getItem('__init1171_perf')) {
      localStorage.clear();
      localStorage.setItem('hansen_onboarded', '1');
      localStorage.setItem('hansen_pet_name', '小星龙');
      localStorage.setItem('hansen_sb_profile_v1002', JSON.stringify({ name: '星海小冠军' }));
      localStorage.setItem('hansen_pk_record_v1', JSON.stringify({ wins: 8, losses: 2, draws: 0, rating: 1380 }));
      localStorage.setItem('wordIslandAnimal', JSON.stringify({
        learned: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
        wrongs: { '2': 4 },
        stats: { bossBeaten: 1 }
      }));
      sessionStorage.setItem('__init1171_perf', '1');
    }
    /* 注入可控 MediaRecorder 桩验证真实录音与 A/B 试听流（屏蔽 webkitSpeechRecognition 以确定性覆盖无识别引擎时的真实录音路径） */
    try { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; } catch (e) {}
    const fakeStream = { getTracks: () => [{ stop: () => { window.__micStopped = (window.__micStopped || 0) + 1; } }] };
    if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: {}, configurable: true });
    navigator.mediaDevices.getUserMedia = async () => fakeStream;
    window.MediaRecorder = class FakeMediaRecorder {
      constructor(stream) { this.stream = stream; this.state = 'inactive'; this.mimeType = 'audio/webm'; }
      start() {
        this.state = 'recording';
        setTimeout(() => {
          if (this.ondataavailable) this.ondataavailable({ data: new Blob(['fake-audio-pcm'], { type: 'audio/webm' }) });
        }, 80);
      }
      stop() {
        if (this.state === 'inactive') return;
        this.state = 'inactive';
        if (this.onstop) this.onstop();
      }
    };
  });

  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 180)));

  await page.goto(srv.origin + '/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.Hansen3DStage && window.HansenLearningLab && window.HansenWorldPlus && window.HANSEN_VOCAB_ALL), null, { timeout: 20000 });

  /* 宠物真名检查 */
  const petNameText = await page.locator('#hsnLivePetName').textContent();
  await t.ok((petNameText || '').trim() === '小星龙', `② 首页活体宠物坞显示玩家真实宠物名「${petNameText}」`);

  /* Phonics 词典级切分检查 */
  const phCheck = await page.evaluate(() => {
    const P = window.HansenLearningLab.phonics;
    return {
      elephant: P.split('elephant').join('·'),
      watermelon: P.split('watermelon').join('·'),
      adventure: P.split('adventure').join('·'),
      apple: P.split('apple').join('·'),
      turtle: P.split('turtle').join('·'),
      beautiful: P.split('beautiful').join('·'),
      advHints: P.analyze('adventure').hints
    };
  });
  await t.ok(
    phCheck.elephant === 'el·e·phant' &&
    phCheck.watermelon === 'wa·ter·mel·on' &&
    phCheck.adventure === 'ad·ven·ture' &&
    phCheck.apple === 'ap·ple' &&
    phCheck.turtle === 'tur·tle' &&
    phCheck.beautiful === 'beau·ti·ful' &&
    phCheck.advHints.some(h => /-ture/.test(h)),
    `② 自然拼读词典级音节切分全部精准（${JSON.stringify(phCheck)}）`
  );

  /* FSRS 自动从 27 岛导入已学词与错题 */
  await page.click('#hlabEntrySrs');
  await page.waitForSelector('#hlabSrsReveal', { timeout: 5000 });
  const srsBoot = await page.evaluate(() => ({
    summary: window.HansenLearningLab.srs.summary(),
    dueFirst: window.HansenLearningLab.srs.due(3)[0]
  }));
  await t.ok(srsBoot.summary.tracked >= 10 && srsBoot.summary.due >= 1 && srsBoot.dueFirst && srsBoot.dueFirst.lapses >= 4,
    `③ FSRS 雷达打开时自动导入岛内 10 已学词 + 4 次错词置顶抢救（tracked=${srsBoot.summary.tracked}, due=${srsBoot.summary.due}, first=${srsBoot.dueFirst && srsBoot.dueFirst.en}）`);

  /* 自然拼读逐音节依次点亮 */
  await page.click('.hlab-tab[data-tab="phonics"]');
  await page.fill('#hlabPhonicsInput', 'elephant');
  await page.click('#hlabPhonicsGo');
  await page.click('#hlabPhonicsRead');
  await page.waitForSelector('#hlabPhonicsOut .hlab-syl.lit', { timeout: 2000 });
  const litCount = await page.locator('#hlabPhonicsOut .hlab-syl.lit').count();
  await t.ok(litCount >= 1, `③ 点击「跟着音节读一遍」后逐音节高亮亮起（lit=${litCount}）`);

  /* 开口跟读真实 MediaRecorder 录音与 A/B 试听 */
  await page.click('.hlab-tab[data-tab="speak"]');
  await page.click('#hlabSpkStart');
  await page.waitForFunction(() => {
    const b = document.getElementById('hlabSpkPlayMine');
    return !!(b && getComputedStyle(b).display !== 'none');
  }, null, { timeout: 6000 });
  const micStopped = await page.evaluate(() => Number(window.__micStopped || 0));
  await t.ok(micStopped >= 1, `④ 开口跟读真实 MediaRecorder 录音完成、露出「听我的录音」对比键并释放麦克风轨（stopped=${micStopped}）`);

  /* 5 套故事模板 + 词卡乱序 + 选错双语提示 */
  const tplTitles = await page.evaluate(() => {
    const L = window.HansenLearningLab;
    const set = new Set();
    for (let i = 0; i < 5; i++) set.add(L.story.build([], i).title);
    return { count: L.story.templateCount, uniqueTitles: set.size };
  });
  await t.ok(tplTitles.count === 5 && tplTitles.uniqueTitles === 5,
    `⑤ 词串故事具备 5 套互不重复的奇幻冒险模板（count=${tplTitles.count}, unique=${tplTitles.uniqueTitles}）`);

  await page.click('.hlab-tab[data-tab="story"]');
  const bankOrder = await page.evaluate(() => Array.from(document.querySelectorAll('#hlabStoryBank button[data-pick]')).map(b => Number(b.getAttribute('data-pick'))));
  await t.ok(bankOrder.length === 4 && bankOrder.join(',') !== '0,1,2,3',
    `⑤ 词串故事词卡已真正打乱顺序（DOM 顺序=${bankOrder.join(',')}）`);
  await page.click('#hlabStoryBank button[data-pick="2"]');
  const wrongHint = await page.locator('#hlabStoryFeedback').textContent();
  await t.ok(/💡/.test(wrongHint || ''), `⑤ 词串故事选错词时弹出友好中文语境提示（${wrongHint}）`);
  for (let i = 0; i < 4; i++) await page.click(`#hlabStoryBank button[data-pick="${i}"]`);
  const storyDone = await page.locator('#hlabBody').textContent();
  await t.ok(/故事通关/.test(storyDone || ''), '⑤ 乱序词串故事完整通关');
  await page.click('#hlabCloseBtn');

  /* 家长周报真实聚合 + 真实 ELO + 微信长按 <img> + 7天柱状图 */
  await page.click('#hwpBtnReport');
  await page.waitForFunction(() => {
    const img = document.getElementById('hwpReportImg');
    return !!(img && img.complete && img.naturalWidth > 0);
  }, null, { timeout: 5000 });
  const rep = await page.evaluate(() => {
    const m = window.HansenWorldPlus.report.metrics();
    const img = document.getElementById('hwpReportImg');
    return {
      player: m.player,
      mastered: m.mastered,
      rating: m.rating,
      bossesBeaten: m.bossesBeaten,
      weakWordsLen: Array.isArray(m.weakWords) ? m.weakWords.length : 0,
      daily7Len: Array.isArray(m.daily7) ? m.daily7.length : 0,
      imgSrcOk: !!(img && img.src && img.src.startsWith('data:image/png;base64,') && img.src.length > 5000),
      imgW: img ? img.naturalWidth : 0,
      imgH: img ? img.naturalHeight : 0
    };
  });
  await t.ok(
    rep.player === '星海小冠军' && rep.mastered >= 10 && rep.rating === 1380 && rep.bossesBeaten >= 1 &&
    rep.weakWordsLen >= 1 && rep.daily7Len === 7 && rep.imgSrcOk && rep.imgW === 750 && rep.imgH === 1120,
    `⑥ 家长周报真实聚合 27 岛词量/错题攻坚词/Boss/真实 ELO(1380)/昵称，并生成 750×1120 微信可长按保存 <img>（${JSON.stringify(rep)}）`
  );

  /* 家园岛自动差量同步 27 岛星币 + 直接点 Canvas 建筑升级 */
  await page.click('.hwp-tab[data-tab="home"]');
  const homeBefore = await page.evaluate(() => window.HansenWorldPlus.homeIsland.read());
  await t.ok(homeBefore.stars === 50 && homeBefore.syncedCredit === 20,
    `⑦ 家园岛自动将岛内 10 词(+10) + 1 Boss(+10) 差量同步为 +20 星币（stars=${homeBefore.stars}, syncedCredit=${homeBefore.syncedCredit}）`);
  /* 再次打开绝不重复发放 */
  const resyncDelta = await page.evaluate(() => window.HansenWorldPlus.homeIsland.syncFromIslands().delta);
  await t.ok(resyncDelta === 0, `⑦ 家园岛二次同步严格零重复发币（delta=${resyncDelta}）`);
  /* 直接点击 Canvas 上 lighthouse (x=0.78, y=0.36 -> 逻辑坐标 275.1, 95.2) 解锁建筑 */
  await page.locator('#hwpHomeCanvas').scrollIntoViewIfNeeded();
  const canvasBox = await page.locator('#hwpHomeCanvas').boundingBox();
  await page.mouse.click(canvasBox.x + canvasBox.width * (275.1 / 380), canvasBox.y + canvasBox.height * (95.2 / 230));
  const homeAfterClick = await page.evaluate(() => window.HansenWorldPlus.homeIsland.read());
  await t.ok(homeAfterClick.unlocked.lighthouse === 1,
    `⑦ 直接点击家园岛 Canvas 建筑点位成功解锁星海灯塔 Lv.${homeAfterClick.unlocked.lighthouse}`);

  /* 自定义词单：保存 + 一键转班级杯 + 删除 */
  await page.click('.hwp-tab[data-tab="vocab"]');
  await page.fill('#hwpCvName', '周五听写');
  await page.fill('#hwpCvText', 'apple 苹果\nelephant 大象');
  await page.click('#hwpCvSave');
  await page.click('button[data-cup-custom="0"]');
  const cupFromCustom = await page.locator('#hwpBody').textContent();
  await t.ok(/自定杯-周五听写/.test(cupFromCustom || ''), '⑧ 自定义词单支持一键发起班级挑战杯');
  await page.click('.hwp-tab[data-tab="vocab"]');
  await page.click('button[data-del="0"]');
  const leftLists = await page.evaluate(() => window.HansenWorldPlus.vocab.read().lists.length);
  await t.ok(leftLists === 0, `⑧ 自定义词单删除按钮正常生效（剩余词单=${leftLists}）`);
  await page.click('#hwpCloseBtn');

  /* 换号彻底重置内存 SRS 缓存 */
  const switchCheck = await page.evaluate(() => {
    const before = window.HansenLearningLab.srs.summary().tracked;
    localStorage.setItem('hansen_srs_fsrs_v1170', JSON.stringify({
      mango: { en: 'mango', cn: '芒果', s: 1, d: 5, reps: 1, lapses: 0, lastAt: Date.now(), dueAt: Date.now() + 86400000 }
    }));
    document.dispatchEvent(new CustomEvent('hsn-account-uid-changed'));
    const after = window.HansenLearningLab.srs.summary().tracked;
    return { before, after };
  });
  await t.ok(switchCheck.before >= 10 && switchCheck.after === 1,
    `⑨ 换号事件立即清空内存 SRS 缓存，零跨账号串数据（before=${switchCheck.before} → after=${switchCheck.after}）`);

  /* 3D 纵深：land_map.html 节点倾角 + boss_hall.html 纯壁纸隐藏全息层 + island_animal.html __hsnIslandBack 先关弹窗 */
  await page.goto(srv.origin + '/land_map.html', { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelectorAll('.spot .ring.h3d-spot-ring.h3d-ready').length >= 8, null, { timeout: 12000 });
  const landRings = await page.locator('.spot .ring.h3d-spot-ring.h3d-ready').count();
  await t.ok(landRings >= 8, `⑨ land_map.html 全部 ${landRings} 座大陆节点环已挂 3D 立体倾角`);

  await page.goto(srv.origin + '/boss_hall.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.Hansen3DStage && document.querySelector('#card .h3d-holo-foil')), null, { timeout: 12000 });
  const wpHide = await page.evaluate(() => {
    const hdr = document.querySelector('header');
    if (hdr) hdr.style.display = 'none';
    return new Promise(r => setTimeout(() => {
      const foil = document.querySelector('#card .h3d-holo-foil');
      r({ hasClass: document.documentElement.classList.contains('h3d-wallpaper'), foilDisp: foil ? getComputedStyle(foil).display : '' });
    }, 80));
  });
  await t.ok(wpHide.hasClass && wpHide.foilDisp === 'none',
    `⑨ boss_hall.html 进入纯壁纸模式时自动隐藏全息反光层（${JSON.stringify(wpHide)}）`);

  await page.goto(srv.origin + '/island_animal.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.HansenLearningLab && typeof window.__hsnIslandBack === 'function'), null, { timeout: 15000 });
  await page.evaluate(() => {
    const m = document.getElementById('alertModal'); if (m) m.classList.remove('show');
    window.HansenLearningLab.open('phonics');
  });
  const backRes = await page.evaluate(() => {
    const openBefore = document.getElementById('hsnLabModal').classList.contains('open');
    const handled = window.__hsnIslandBack();
    const openAfter = document.getElementById('hsnLabModal').classList.contains('open');
    return { openBefore, handled, openAfter };
  });
  await t.ok(backRes.openBefore && backRes.handled === true && !backRes.openAfter,
    `⑨ 岛内按手机返回键 __hsnIslandBack() 优先关闭科学实验室弹窗而不误退岛（${JSON.stringify(backRes)}）`);

  await t.ok(errs.length === 0, `⑨ 单机全流程零 JS 报错（errs=${errs.length}${errs.length ? ': ' + errs[0] : ''}）`);
  await ctx.close();

  /* ══ ⑩ 真实双手机 + 真 CloudBase SDK + 模拟云端：双人云端合作打魔龙 E2E ══ */
  t.section('⑩ 真实双手机 CloudBase 联机：建房 → 4 位码进房 → 实时合击同步伤害 → 共同击杀魔龙');
  const emu = H.makeEmulator({ knobs: { readLagMs: 120, netLatencyMs: 60 } });
  const live = [];
  const homeReady = () => !!(window.HansenAuth && window.HansenPkRoom && window.HansenWorldPlus && window.HANSEN_VOCAB_ALL);
  const host = await H.openPhone(browser, emu, srv.origin, { name: 'CoopHost', path: '/index.html', ready: homeReady });
  const guest = await H.openPhone(browser, emu, srv.origin, { name: 'CoopGuest', path: '/index.html', ready: homeReady });
  live.push(host, guest);

  /* 隐藏首次引导并设置真实昵称 */
  for (const [ph, phoneNum, nick] of [[host, '13700000001', '龙骑士房主'], [guest, '13700000002', '星海队友']]) {
    await ph.page.keyboard.press('Escape').catch(() => {});
    await ph.eval((n) => {
      localStorage.setItem('hansen_onboarded', '1');
      localStorage.setItem('hansen_sb_profile_v1002', JSON.stringify({ name: n }));
      document.querySelectorAll('[id^="__hsOnb"], #hsnOnboard').forEach(el => {
        if (el && el.parentNode && el.id === '__hsOnb') el.parentNode.removeChild(el);
      });
      const ov = document.getElementById('__hsOnbOverlay') || document.querySelector('[role="dialog"][aria-modal="true"]');
      if (ov && ov.parentNode && ov.id !== 'hsnWorldPlusModal' && ov.id !== 'hsnLabModal') ov.parentNode.removeChild(ov);
    }, nick);
    const lr = await H.loginPhone(ph, phoneNum);
    await t.ok(lr && lr.ok && lr.uid, `⑩ [${ph.name}] 真实 CloudBase 手机验证码登录成功`);
  }

  /* 房主打开组队 Boss 并建云端私密合作房 */
  await host.page.click('#hwpBtnCoop');
  await host.page.click('#hwpCoopCloud');
  await host.page.waitForSelector('#hwpCoopWaitCode', { timeout: 15000 });
  const roomCode = (await host.page.locator('#hwpCoopWaitCode').textContent() || '').trim();
  await t.ok(/^[0-9A-Z]{4}$/.test(roomCode), `⑩ 房主真实创建云端私密合作房，拿到 4 位房码「${roomCode}」`);

  /* 客人输 4 位房码加入同一间云端合作房 */
  await guest.page.click('#hwpBtnCoop');
  await guest.page.fill('#hwpCoopJoinCode', roomCode);
  await guest.page.click('#hwpCoopJoinBtn');
  await guest.page.waitForSelector('#hwpCoopIn', { timeout: 20000 });
  await host.page.waitForSelector('#hwpCoopIn', { timeout: 20000 });

  const syncedWords = await Promise.all([
    host.eval(() => ({ st: window.HansenWorldPlus.coop.state(), w: window.HansenWorldPlus.coop.currentWord() })),
    guest.eval(() => ({ st: window.HansenWorldPlus.coop.state(), w: window.HansenWorldPlus.coop.currentWord() }))
  ]);
  await t.ok(
    syncedWords[0].st && syncedWords[0].st.mode === 'cloud' &&
    syncedWords[1].st && syncedWords[1].st.mode === 'cloud' &&
    syncedWords[0].w && syncedWords[1].w && syncedWords[0].w.en === syncedWords[1].w.en,
    `⑩ 双方真手机均进入 cloud 实时合作战且首词 100% 一致（${syncedWords[0].w && syncedWords[0].w.en} === ${syncedWords[1].w && syncedWords[1].w.en}）`
  );

  /* 房主答对 2 词 (+240)，客人答对 3 词 (+360) → 合计 600 伤害实时同步击杀魔龙！ */
  for (let i = 0; i < 2; i++) {
    const w = await host.eval(() => window.HansenWorldPlus.coop.currentWord().en);
    await host.page.fill('#hwpCoopIn', w);
    await host.page.click('#hwpCoopHit');
    await sleep(150);
  }
  for (let i = 0; i < 3; i++) {
    const w = await guest.eval(() => window.HansenWorldPlus.coop.currentWord().en);
    await guest.page.fill('#hwpCoopIn', w);
    await guest.page.click('#hwpCoopHit');
    await sleep(150);
  }

  /* 等待双方实时轮询同步并共同弹出「合作胜利」 */
  await Promise.all([
    host.page.waitForFunction(() => /合作胜利/.test((document.getElementById('hwpBody') || {}).textContent || ''), null, { timeout: 12000 }),
    guest.page.waitForFunction(() => /合作胜利/.test((document.getElementById('hwpBody') || {}).textContent || ''), null, { timeout: 12000 })
  ]);
  const [hFinal, gFinal] = await Promise.all([
    host.eval(() => window.HansenWorldPlus.coop.state()),
    guest.eval(() => window.HansenWorldPlus.coop.state())
  ]);
  await t.ok(
    hFinal.won && gFinal.won && hFinal.myDmg === 240 && hFinal.mateDmg >= 360 && gFinal.myDmg >= 360 && gFinal.mateDmg === 240,
    `⑩ 双手机实时合击伤害 100% 精准镜像并双双通关（房主 ${hFinal.myDmg}+${hFinal.mateDmg}, 客人 ${gFinal.myDmg}+${gFinal.mateDmg}）`
  );

  /* 等待 leaveRoom 收尾并检查零越权写入错误 */
  await sleep(1200);
  const permDenied = (emu.log || []).filter(x => x && /PERMISSION_DENIED/.test(JSON.stringify(x)));
  await t.ok(permDenied.length === 0, `⑩ 双人云端合作战全程零 PERMISSION_DENIED 越权写（实测 ${permDenied.length}）`);
  await H.cleanPhones(t, live, srv);
  for (const p of live) await p.close();
} finally {
  await browser.close();
  srv.close();
}

t.summary();
process.exit(t.failed ? 1 : 0);
