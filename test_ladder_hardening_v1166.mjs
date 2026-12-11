#!/usr/bin/env node
/* test_ladder_hardening_v1166.mjs —— v1166 天梯与联机全链路加固回归测试
 *
 * 覆盖 v1166 彻查修掉的每一类真实缺陷（每条拆掉对应修复都会立刻变红）：
 *   ① 看门狗：访问过公开房间再关掉（.pr_wrap 隐藏留在 DOM），去天梯排位不会 6 秒被误杀
 *   ② 段位图标：HansenPkRecord.tier() 读 tierOf().icon，6 个段位图标全部正确（不再全显示 🐝）
 *   ③ ELO K 值递减：HansenSbLadder.nextRating 兼容 games/gamesPlayed，K 值按 40→32→24 递减
 *   ④ 天梯历史：排位保底/平局显示「🛡保底 / ±0」，不再误写「不计分」
 *   ⑤ 自由房隔离：自由房抢答赛（hostRating=0）不会被低分段天梯排位配进来
 *   ⑥ 建房取消串行化：慢网取消 B 立刻开 A，先彻底删掉 B 再建 A，云端严格只有 1 间房
 *   ⑦ settleRound 断网不吞错：全程读失败返回 {ok:false, kind:'network'}，交卷前会等网通补分
 *   ⑧ loadView 同步记对手心跳：交卷等待期不会把 45 秒前的心跳当成「刚刚还在」；claimAbandonWin 仍能认出对手回来
 *   ⑨ 开机云恢复等云存档就位：hansen_cloud_save 晚到时自动重试，不再永久 skip:'unavailable'
 *   ⑩ 对决成就打通：HansenPkRecord 胜场自动解锁 sbWin1 / sbWin10（不依赖旧键 hansen_sb_ladder_v1002）
 *   ⑪ spelling_pk 兜底天梯页：最长连胜显示数字，不再显示 undefined
 *   ⑫ 排行榜重入防重复 + 结算「再来一局」直走 autoStart + 换房残留/死循环/bgSettle R10/checkStillThere 完备处理
 */
import { chromium } from './playwright_loader.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const VERSION = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon'
};

let pass = 0, fail = 0;
const ok = (c, m) => {
  if (c) { pass++; console.log('  OK  ' + m); }
  else { fail++; console.log('  XX  ' + m); }
};
const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));

console.log('天梯与联机全链路加固回归测试 v1166\n');

/* ══ VM 纯逻辑测试（② ③ ⑥ ⑦ ⑧ ⑨）═══════════════════════════ */

function mkRecordEnv() {
  const store = {};
  const ls = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  const ctx = {
    window: {}, document: { addEventListener() {}, dispatchEvent() { return true; } },
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = (o || {}).detail; } },
    localStorage: ls, console, Date, Math, JSON, Object, Array, String, Number, Error
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hansen_sb_ladder_v1002.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hansen_pk_record_v1103.js'), 'utf8'), ctx);
  return { L: ctx.window.HansenSbLadder, R: ctx.window.HansenPkRecord, store };
}

/* ② 段位图标全部正确（不再永远是 🐝） */
{
  const { L, R, store } = mkRecordEnv();
  const cases = [
    [500, '幼蜂', '🥚'],
    [1050, '工蜂', '🐝'],
    [1250, '侦察蜂', '🔍'],
    [1450, '守卫蜂', '🛡️'],
    [1650, '蜂王', '👑'],
    [1900, '传奇蜂王', '🌟']
  ];
  let bad = [];
  for (const [rating, name, icon] of cases) {
    store.hansen_pk_record_v1 = JSON.stringify({ rating, peakRating: rating, placementGames: 3, wins: 3, losses: 0, history: [] });
    const t = R.summary().tier;
    if (t.name !== name || t.emoji !== icon || t.emoji !== L.tierOf(rating).icon) {
      bad.push(`${rating}:got(${t.name}/${t.emoji}) want(${name}/${icon})`);
    }
  }
  ok(bad.length === 0, `② 全部 6 个段位图标与 HansenSbLadder 一致（异常：${bad.join('; ') || '无'}）`);
}

/* ③ ELO K 值经 HansenPkRecord 真实按 40→32→24 递减 */
{
  const { R, store } = mkRecordEnv();
  const deltas = [];
  for (const prevGames of [0, 3, 20]) {
    store.hansen_pk_record_v1 = JSON.stringify({ rating: 1300, peakRating: 1300, placementGames: prevGames, wins: prevGames, losses: 0, history: [] });
    const res = R.record({ result: 'win', mode: 'A', oppRating: 1300 });
    deltas.push(res.delta);
  }
  ok(deltas[0] === 20 && deltas[1] === 16 && deltas[2] === 12,
     `③ ELO K 值随局数递减 40→32→24：同分胜局涨分 ${deltas.join(' → ')}（应为 20 → 16 → 12）`);
}

function mkRoomEnv(nowFn) {
  const store = {};
  const ls = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: i => Object.keys(store)[i] || null
  };
  const RealDate = Date;
  const FakeDate = nowFn ? new Proxy(RealDate, {
    get(target, prop) {
      if (prop === 'now') return nowFn;
      return Reflect.get(target, prop);
    }
  }) : RealDate;
  const ctx = {
    window: {}, document: { visibilityState: 'visible', addEventListener() {}, dispatchEvent() { return true; } },
    localStorage: ls, sessionStorage: ls,
    HANSEN_VOCAB_ALL: { animal: [{ en: 'cat', cn: '猫' }, { en: 'dog', cn: '狗' }, { en: 'sun', cn: '太阳' }, { en: 'hat', cn: '帽子' }, { en: 'cup', cn: '杯子' }] },
    console, Date: FakeDate, Math, JSON, Object, Array, String, Number, Error, TypeError, Promise,
    setTimeout, clearTimeout, setInterval, clearInterval
  };
  ctx.window = ctx;
  ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hansen_pk_room_v1065.js'), 'utf8'), ctx);
  return ctx.window.HansenPkRoom;
}

/* ⑥ createRoom 取消 B 立刻开 A：先删完 B 再建 A，云端只有 1 间 */
{
  const S = mkRoomEnv();
  S._setMeForTest({ id: 'uM1', name: '小明' });
  S._setTimingForTest({ lagMs: 20 });
  const docs = new Map();
  const events = [];
  S._setTransportForTest({
    add: async d => {
      events.push('add-start:' + d.mode);
      await sleep(120);
      docs.set(d._id, JSON.parse(JSON.stringify(d)));
      events.push('add-done:' + d.mode);
      return { id: d._id };
    },
    read: async id => (docs.has(id) ? JSON.parse(JSON.stringify(docs.get(id))) : null),
    patch: async (id, p) => {
      if (!docs.has(id)) return { updated: 0 };
      Object.assign(docs.get(id), JSON.parse(JSON.stringify(p)));
      return { updated: 1 };
    },
    remove: async id => {
      const m = docs.has(id) ? docs.get(id).mode : '?';
      events.push('rm-start:' + m);
      await sleep(100);
      docs.delete(id);
      events.push('rm-done:' + m);
      return { deleted: 1 };
    },
    list: async () => [...docs.values()],
    listOpen: async () => [...docs.values()]
  });
  const pB = S.createRoom({ mode: 'B', wordCount: 3 });
  await sleep(30);
  S.cancelCreate();
  const pA = S.createRoom({ mode: 'A', wordCount: 3 });
  const [rB, rA] = await Promise.all([pB, pA]);
  const openRooms = [...docs.values()].filter(d => d.kind === 'room' && d.status === 'open');
  const rmBDone = events.indexOf('rm-done:B');
  const addAStart = events.indexOf('add-start:A');
  ok(rB && !rB.ok && rB.cancelled && rA && rA.ok && rA.room.mode === 'A',
     `⑥ 取消 B 立刻开 A：B 被取消、A 建成（rB.cancelled=${!!(rB && rB.cancelled)}, rA.mode=${rA && rA.room && rA.room.mode}）`);
  ok(openRooms.length === 1 && openRooms[0].mode === 'A' && rmBDone >= 0 && addAStart > rmBDone,
     `⑥ 云端严格只剩 1 间 A 房，且 B 删完才建 A（剩 ${openRooms.length} 间，顺序：${events.join(' → ')}）`);
  S.stopHeartbeat();
}

/* ⑦ settleRound 全程断网返回网络失败（不再吞错成 {ok:true, settled:false}） */
{
  const S = mkRoomEnv();
  S._setMeForTest({ id: 'uH1', name: '甲' });
  S._setTimingForTest({ lagMs: 15, settleMs: 60 });
  S._setTransportForTest({
    read: async () => { throw new TypeError('Failed to fetch'); },
    patch: async () => ({ updated: 0 }),
    add: async () => { throw new TypeError('Failed to fetch'); },
    remove: async () => ({ deleted: 0 }),
    list: async () => [], listOpen: async () => []
  });
  const sr = await S.settleRound('rOffline1', 0, 60);
  ok(sr && sr.ok === false && S.kindOf(sr) === 'network',
     `⑦ settleRound 断网返回 network 失败而非假成功（got ok=${sr && sr.ok}, kind=${sr && sr.kind}）`);
}

/* ⑧ loadView 同步记对手心跳 + claimAbandonWin 仍能认出对手回来 */
{
  let now = 1700000000000;
  const S = mkRoomEnv(() => now);
  S._setMeForTest({ id: 'uH', name: '房主' });
  S._setTimingForTest({ lagMs: 10, verdictMs: 20 });
  const docs = {
    R1: { _id: 'R1', proto: 2, kind: 'room', seat: 0, status: 'playing', hostId: 'uH', hostName: '房主',
          guestId: 'uG', guestName: '客人', mode: 'A', askMode: 'cn', wordCount: 3, seed: 1,
          hostBeat: now, heartbeatAt: now, hostReady: true, createdAt: now },
    R1_s0: { _id: 'R1_s0', proto: 2, kind: 'seat', roomId: 'R1', epoch: 0, guestId: 'uG', guestName: '客人',
             guestBeat: now, guestReady: true, createdAt: now }
  };
  S._setTransportForTest({
    read: async id => (docs[id] ? JSON.parse(JSON.stringify(docs[id])) : null),
    patch: async (id, p) => { if (docs[id]) Object.assign(docs[id], JSON.parse(JSON.stringify(p))); return { updated: 1 }; },
    add: async d => { docs[d._id] = JSON.parse(JSON.stringify(d)); return { id: d._id }; },
    remove: async id => { delete docs[id]; return { deleted: 1 }; },
    list: async () => [], listOpen: async () => []
  });
  /* 第 1 步：客人最后一跳是 now+5000，房主此时交卷（loadView 读到它并记入 c.opp.g） */
  now += 5000;
  docs.R1_s0.guestBeat = now;
  const rep = await S.reportResult('R1', 200);
  ok(rep && rep.ok && rep.waiting === true, '⑧a 房主交卷成功并等待客人');
  /* 第 2 步：45 秒内客人没再发心跳 → opponentGone 应直接报告 idleSecs ≈ 45（不再重置成 0） */
  now += 45000;
  const g1 = await S.opponentGone('R1');
  ok(g1 && g1.ok && g1.idleSecs >= 40, `⑧b 交卷等了 45 秒后 opponentGone 立即识别静默 ${g1 && g1.idleSecs} 秒（以前重置成 0）`);
  /* 第 3 步：判离场前客人突然醒来发了一跳新心跳 → claimAbandonWin(allowBack:true) 必须认出 back:true */
  now += 1000;
  docs.R1_s0.guestBeat = now;
  const ca = await S.claimAbandonWin('R1', { allowBack: true });
  ok(ca && ca.ok && ca.back === true, `⑧c 对手醒来新发心跳时 claimAbandonWin 仍认出 back=true（实得 ${JSON.stringify(ca)}）`);
}

/* ⑨ HansenCloudRestore 在 HansenCloudSave 晚到时自动等待重试，不再永久 skip:'unavailable' */
{
  let infoCalls = 0;
  const ctx = {
    window: {},
    document: { readyState: 'interactive', addEventListener() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {}, length: 0, key: () => null },
    HansenAuth: { isSignedIn: () => true },
    requestIdleCallback: fn => setTimeout(fn, 10),
    console, Date, Math, JSON, Object, Array, String, Number, Error, Promise, setTimeout, clearTimeout
  };
  ctx.window = ctx;
  ctx.window.top = ctx.window;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hansen_cloud_restore_v1048.js'), 'utf8'), ctx);
  await sleep(150);
  /* 150ms 后才挂上 HansenCloudSave（模拟 defer 顺序 / 慢加载） */
  ctx.window.HansenCloudSave = {
    accountCloudInfo: async () => { infoCalls++; return { exists: false }; }
  };
  await sleep(750);
  const st = ctx.window.__hsnRestoreBoot || {};
  ok(infoCalls >= 1 && st.r && st.r.skip === 'no-cloud-save',
     `⑨ 云存档脚本晚到 150ms 后开机恢复仍自动等到并查询云端（查了 ${infoCalls} 次，结果 ${JSON.stringify(st.r)}）`);
}

/* ══ 真浏览器端到端验证（① ④ ⑤ ⑩ ⑪ ⑫）════════════════════ */
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p === '/VERSION') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(VERSION); }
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
const browser = await chromium.launch({ executablePath: process.env.HANSEN_CHROMIUM_PATH, headless: true, args: ['--no-sandbox'] });

async function openPk(initFn, initArg) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => {
    localStorage.setItem('hansen_auth_v1004', JSON.stringify({ uid: 'U1', method: 'phone', signedAt: Date.now() }));
    localStorage.setItem('hansen_sb_profile_v1002', JSON.stringify({ name: '测试蜂', cid: 1001 }));
  });
  if (initFn) await ctx.addInitScript(initFn, initArg);
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e.message).slice(0, 120)));
  await pg.goto(BASE + 'spelling_pk.html', { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.HansenPkWatchdog && window.HansenLadderUI && window.HansenPkRoomUI && window.HansenPkRoom, null, { timeout: 20000 });
  await sleep(600);
  return { ctx, pg, errs };
}

try {
  /* ① 看门狗：进过公开房间再关掉 → 天梯排位不误杀 */
  {
    const { ctx, pg, errs } = await openPk();
    const r = await pg.evaluate(async () => {
      window.__hsnLadderWaitSec = 60;
      window.HansenPkRoom._setMeForTest({ id: 'uU1', name: '测试蜂' });
      window.HansenPkRoom._setTransportForTest({
        read: async () => null, patch: async () => ({ updated: 0 }),
        add: async d => ({ id: d._id }), remove: async () => ({ deleted: 0 }),
        list: async () => [], listOpen: async () => []
      });
      const W = window.HansenPkWatchdog;
      W._pauseForTest();
      W._resetForTest();
      /* 先进公开房间再关掉（让隐藏的 .pr_wrap 留在 DOM 里） */
      window.HansenPkRoomUI.open();
      await new Promise(z => setTimeout(z, 200));
      window.HansenPkRoomUI.close();
      const hiddenPr = !!document.querySelector('#hsn_pkroom_screen');
      /* 接着进天梯点「开始排位」 */
      window.HansenLadderUI.open();
      await new Promise(z => setTimeout(z, 150));
      document.getElementById('ldGo').click();
      await new Promise(z => setTimeout(z, 150));
      const armedBefore = W._stateForTest().armed;
      /* 看门狗 tick 必须看见可见的 .ld_wrap 并撤哨，不能 6 秒后弹 #pkRescue */
      W._tickForTest();
      const armedAfter = W._stateForTest().armed;
      const rescued = !!document.getElementById('pkRescue');
      window.HansenLadderUI.close();
      return { hiddenPr, armedBefore, armedAfter, rescued };
    });
    ok(r.hiddenPr && r.armedBefore === true && r.armedAfter === false && r.rescued === false,
       `① 进过公开房间再进天梯排位：看门狗识别可见的 .ld_wrap 并撤哨、不误弹救援屏（${JSON.stringify(r)}）`);
    ok(errs.length === 0, '① 零页面报错 ' + errs.join(' | '));
    await ctx.close();
  }

  /* ④ 排位历史保底/平局文案 + ⑤ 自由房 hostRating=0 不配进天梯 + ⑫ 排行榜重入 & prAgain */
  {
    const { ctx, pg, errs } = await openPk(() => {
      const now = Date.now();
      localStorage.setItem('hansen_pk_record_v1', JSON.stringify({
        rating: 200, peakRating: 1000, placementGames: 3, wins: 1, losses: 1, draws: 1,
        history: [
          { at: now - 1000, result: 'lose', mode: 'A', opp: '高手', my: 100, oc: 300, delta: 0, ranked: true },
          { at: now - 2000, result: 'draw', mode: 'A', opp: '平手', my: 200, oc: 200, delta: 0, ranked: true },
          { at: now - 3000, result: 'win',  mode: 'C', opp: '自由', my: 300, oc: 100, delta: 0, ranked: false }
        ]
      }));
    });
    const r = await pg.evaluate(async () => {
      window.__hsnLadderWaitSec = 60;
      const now = Date.now();
      let joinAdds = 0;
      const freeA = {
        _id: 'FREE_A', proto: 2, kind: 'room', seat: 0, status: 'open', isPrivate: false,
        guestId: '', hostId: 'uOTHER', hostName: '自由房主', hostRating: 0, hostElo: 1000,
        mode: 'A', askMode: 'cn', wordCount: 5, seed: 1, heartbeatAt: now, createdAt: now
      };
      window.HansenPkRoom._setMeForTest({ id: 'uU1', name: '测试蜂' });
      window.HansenPkRoom._setTransportForTest({
        read: async id => (id === 'FREE_A' ? Object.assign({}, freeA) : null),
        patch: async () => ({ updated: 0 }),
        add: async d => { if (d.kind === 'seat') joinAdds++; return { id: d._id }; },
        remove: async () => ({ deleted: 0 }),
        list: async () => [],
        listOpen: async () => [Object.assign({}, freeA, { heartbeatAt: Date.now() })]
      });
      /* 模拟慢速 + 重入排行榜 */
      let callN = 0;
      window.HansenLadderBoard = {
        fetchTop: () => {
          const id = ++callN;
          return new Promise(res => setTimeout(() => res({
            ok: true, myRank: 0,
            list: [{ uid: 'X1', name: '第一名', rating: 1800 }]
          }), id === 1 ? 250 : 40));
        },
        myRoughRank: () => new Promise(res => setTimeout(() => res({ ok: true, rank: 88 }), 40))
      };
      /* 快速连开两次天梯页，验排行榜不会拼出两行「··· / 你」 */
      window.HansenLadderUI.open();
      window.HansenLadderUI.open();
      await new Promise(z => setTimeout(z, 450));
      const rows = [...document.querySelectorAll('.ld_hi')].map(e => e.innerText.replace(/\s+/g, ' ').trim());
      const dots = ([...document.querySelectorAll('#ldBoard div')].filter(e => e.textContent.trim() === '···')).length;

      /* 点「开始排位」等 3.2 秒：幼蜂(200分) 也不应匹配 hostRating=0 的自由房 */
      document.getElementById('ldGo').click();
      await new Promise(z => setTimeout(z, 3200));
      window.HansenLadderUI.close();

      /* 验结算屏「再来一局」直走 autoStart */
      const boardBeforeAgain = callN;
      const origRep = window.HansenPkRoom.reportResult;
      const origClaim = window.HansenPkRoom.claimRound;
      window.HansenPkRoom.claimRound = async () => ({ ok: true, won: true, first: true, score: 100, winner: 'host', round: 1, winners: ['host'], mode: 'A' });
      window.HansenPkRoom.reportResult = async () => ({ ok: true, waiting: false, result: 'win', mine: 100, theirs: 0 });
      window.HansenPkRoomUI._startMatchForTest([{ en: 'cat', cn: '猫' }], '对手', 'cn', 'A', 'test');
      const st = window.HansenPkRoomUI._stateForTest();
      if (st) st.ladder = true;
      await new Promise(z => setTimeout(z, 200));
      const inp = document.getElementById('prIn');
      if (inp) { inp.value = 'cat'; inp.oninput(); }
      let ag = null;
      for (let k = 0; k < 40 && !ag; k++) {
        await new Promise(z => setTimeout(z, 150));
        ag = document.getElementById('prAgain');
      }
      let afterAgainText = '';
      if (ag) {
        ag.click();
        await new Promise(z => setTimeout(z, 200));
        const w = document.querySelector('#hsn_ladder_screen.on .ld_wrap');
        afterAgainText = w ? w.innerText.replace(/\s+/g, ' ') : '';
      }
      const boardAfterAgain = callN;
      window.HansenPkRoom.reportResult = origRep;
      window.HansenPkRoom.claimRound = origClaim;
      window.HansenLadderUI.close();
      return { rows, dots, joinAdds, afterAgainText, boardDelta: boardAfterAgain - boardBeforeAgain };
    });
    ok(r.rows.length === 3 && /保底/.test(r.rows[0]) && !/不计分/.test(r.rows[0])
       && /±0/.test(r.rows[1]) && !/不计分/.test(r.rows[1]) && /不计分/.test(r.rows[2]),
       `④ 排位历史：保底显示「🛡保底」、平局显示「±0」、自由房显示「不计分」（实得：${r.rows.join(' | ')}）`);
    ok(r.joinAdds === 0, `⑤ 自由房抢答赛（hostRating=0）不会被低分段天梯配进来（尝试抢座 ${r.joinAdds} 次）`);
    ok(r.dots === 1, `⑫a 快速重开天梯页排行榜不重复追加「··· / 你」（分隔符 ${r.dots} 个）`);
    ok(/正在找对手/.test(r.afterAgainText) && r.boardDelta === 0,
       `⑫b 结算屏「再来一局」直接进入匹配且不白拉排行榜（新增榜请求 ${r.boardDelta} 次）`);
    ok(errs.length === 0, '④/⑤/⑫ 零页面报错 ' + errs.join(' | '));
    await ctx.close();
  }

  /* ⑪ spelling_pk 兜底 renderLadder() 不打印 undefined */
  {
    const { ctx, pg, errs } = await openPk(() => {
      localStorage.setItem('hansen_pk_record_v1', JSON.stringify({
        rating: 1120, peakRating: 1120, placementGames: 5, wins: 4, losses: 1, streak: 2, bestStreak: 4, history: []
      }));
    });
    const txt = await pg.evaluate(async () => {
      delete window.HansenLadderUI;
      document.getElementById('pkLadder').click();
      await new Promise(z => setTimeout(z, 200));
      const b = document.getElementById('pkLadderBody');
      return b ? b.innerText.replace(/\s+/g, ' ') : '';
    });
    ok(/4\s*最长连胜/.test(txt) && !/undefined/.test(txt),
       `⑪ spelling_pk 兜底天梯页正确显示最长连胜 4、无 undefined（实际：${txt.slice(0, 120)}）`);
    ok(errs.length === 0, '⑪ 零页面报错 ' + errs.join(' | '));
    await ctx.close();
  }

  /* ⑩ 岛屿页对决成就读取 HansenPkRecord 胜场 */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
    await ctx.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('hansen_onboarded', '1');
      localStorage.setItem('hansen_pk_record_v1', JSON.stringify({
        rating: 1120, peakRating: 1120, placementGames: 12, wins: 10, losses: 2, history: []
      }));
    });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(String(e.message).slice(0, 120)));
    pg.on('dialog', d => d.dismiss().catch(() => {}));
    await pg.goto(BASE + 'island_animal.html', { waitUntil: 'domcontentloaded' });
    await pg.waitForFunction(() => window.__hsnAchUpgraded && window.HansenAch && typeof checkAch === 'function', null, { timeout: 25000 });
    const ach = await pg.evaluate(() => {
      checkAch();
      return {
        sb1: HansenAch.isPending('sbWin1') || HansenAch.isClaimed('sbWin1'),
        sb10: HansenAch.isPending('sbWin10') || HansenAch.isClaimed('sbWin10'),
        sb50: HansenAch.isPending('sbWin50') || HansenAch.isClaimed('sbWin50')
      };
    });
    ok(ach.sb1 && ach.sb10 && !ach.sb50,
       `⑩ HansenPkRecord 10 胜自动解锁「对决」成就 sbWin1 / sbWin10（不靠旧键；实得 ${JSON.stringify(ach)}）`);
    ok(errs.length === 0, '⑩ 零页面报错 ' + errs.join(' | '));
    await ctx.close();
  }

  /* ⑫c 关键防线代码契约（先剥注释再查） */
  {
    const ui = stripComments(fs.readFileSync(path.join(ROOT, 'hansen_pk_room_ui_v1065.js'), 'utf8'));
    const rm = stripComments(fs.readFileSync(path.join(ROOT, 'hansen_pk_room_v1065.js'), 'utf8'));
    const ld = stripComments(fs.readFileSync(path.join(ROOT, 'hansen_ladder_ui_v1108.js'), 'utf8'));

    const iCst = ui.indexOf('function checkStillThere');
    const segCst = ui.slice(iCst, ui.indexOf('function neverCame', iCst));
    ok(/g\.kicked/.test(segCst) && /g\.ended/.test(segCst) && /g\.roomGone/.test(segCst),
       '⑫c checkStillThere 显式处理 kicked / ended / roomGone，不再把它们当对手活着干等 5 分钟');

    const iBg = ui.indexOf('function bgSettle');
    const segBg = ui.slice(iBg, ui.indexOf('function showResult', iBg));
    ok(/!st\._oppSeen\s*&&\s*!g\.oppSeen/.test(segBg) && /g\.kicked\s*\|\|\s*g\.roomGone/.test(segBg),
       '⑫c bgSettle 补齐 R10（对手没进过对战屏不白给胜）与 kicked / roomGone 退出');

    const iSub = ui.indexOf('function submitRound');
    const segSub = ui.slice(iSub, ui.indexOf('function nextWord', iSub));
    ok(!/_state\.words/.test(segSub) && /\)\['catch'\]\(function \(\) \{[\s\S]{0,80}if \(!stillLive\(st\)\) return;/.test(segSub),
       '⑫c submitRound 读 st.words 且 claimRound.catch 先判 stillLive(st)，关屏不抛 TypeError');

    ok(/_switchingMyRid/.test(ui) && /_switchTried/.test(ui) && /lad\.tried/.test(rm),
       '⑫c 天梯换房有 _switchingMyRid 兜底收房 + _switchTried 防死循环切同一间死房');

    ok(/if \(away > 0\) run\.t0 \+= away/.test(ld),
       '⑫c 天梯短切后台（<30 秒）扣除切走时长，回来不直接跳过找房');

    const iMr = rm.indexOf('function markReady');
    const segMr = rm.slice(iMr, rm.indexOf('function reportResult', iMr));
    ok(/retry3\(/.test(segMr) && /c\.myReady = true/.test(segMr),
       '⑫c markReady 带 3 次重试并由心跳顺手补写 ready 标记');
  }
} finally {
  await browser.close();
  srv.close();
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
