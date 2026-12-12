#!/usr/bin/env node
/* test_multiplayer_extreme_cloud_v1168.mjs —— v1168 云端联机零故障加固与极限压力回归测试
 *
 * 覆盖 v1168 联机深检与极限压力测试查出的每一处真实缺陷（每条拆掉对应修复都会立刻变红）：
 *   ① view() 真分数单调防回退：补分后报告更高分数，即使紧接着读到旧副本也不会把 mine 回退成旧分
 *   ② findByCode() 钟差容忍：房主手机钟慢 10 分钟且私密房已开打，按码找房返回 taken（已开打），不再误报「码输错了」
 *   ③ joinRoom() 满房优先判 taken：已占座房间（guestId 非空）即使 status:'away' 也返回 taken 而非 gone
 *   ④ waitForOpponent() 钟差座位快轮询：客人时钟偏差大时用 ackPollMs(1s) 跟进心跳变化，3 倍提速防确认超时
 *   ⑤ 联机压力测试最后 3 例极限种子（faults#28 + sweep#663 + sweep#939，交卷前后断网超 60 秒）全部 0 高/中违例
 *   ⑥ HansenLadderUI._fromRoom 终态/可重试错误分流：断网进匹配屏看得到重试与取消键；登录过期直进登录屏不拉榜
 *   ⑦ 交卷前有待定词时点「先离开」：bgSettle 接管 leaveRoom，不误标 endedBy:'leave'，待定词补齐后写满真分再收尾
 *   ⑧ 两部真手机 + 真 vendor SDK + 模拟云端（高延迟+主从延迟）连续两局天梯排位：比分 100% 镜像、胜负互补、零残留房
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import * as H from './cloudbase_e2e_harness.mjs';

const t = H.checker('v1168 云端联机零故障加固与极限压力回归');
const sleep = H.sleep;

function mkRoomEnv(nowFn) {
  const store = {};
  const ls = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: (i) => Object.keys(store)[i] || null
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
    HANSEN_VOCAB_ALL: {
      animal: [
        { en: 'cat', cn: '猫' }, { en: 'dog', cn: '狗' },
        { en: 'sun', cn: '太阳' }, { en: 'hat', cn: '帽子' }, { en: 'cup', cn: '杯子' }
      ]
    },
    console, Date: FakeDate, Math, JSON, Object, Array, String, Number, Error, TypeError, Promise,
    setTimeout, clearTimeout, setInterval, clearInterval
  };
  ctx.window = ctx;
  ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(H.ROOT, 'hansen_pk_room_v1065.js'), 'utf8'), ctx);
  return ctx.window.HansenPkRoom;
}

/* ══ VM 纯协议确定性回归（① ② ③ ④）═══════════════════════════════ */
t.section('①–④ 协议层单调比分 / 钟差查码 / 满房分类 / 钟差座位快轮询');

/* ① view() 单调真分数防旧副本回退 */
{
  const S = mkRoomEnv();
  S._setMeForTest({ id: 'uH1', name: '房主' });
  S._setTimingForTest({ lagMs: 10 });
  const rid = 'rMonoScore1';
  let staleRead = false;
  const docs = {
    [rid]: {
      _id: rid, proto: 2, kind: 'room', status: 'playing', mode: 'C', seed: 1, wordCount: 5,
      hostId: 'uH1', hostName: '房主', guestId: 'uG1', guestName: '客人', seat: 0,
      hostScore: 100, heartbeatAt: Date.now(), hostBeat: Date.now()
    },
    [rid + '_s0']: {
      _id: rid + '_s0', proto: 2, kind: 'seat', roomId: rid, epoch: 0,
      guestId: 'uG1', guestName: '客人', guestScore: 120, guestBeat: Date.now()
    }
  };
  S._setTransportForTest({
    add: async (d) => ({ id: d._id }),
    read: async (id) => {
      const d = docs[id] ? JSON.parse(JSON.stringify(docs[id])) : null;
      if (d && id === rid && staleRead) d.hostScore = 100;   /* 模拟旧副本回退 */
      return d;
    },
    getMany: async (ids) => ids.map((id) => {
      const d = docs[id] ? JSON.parse(JSON.stringify(docs[id])) : null;
      if (d && id === rid && staleRead) d.hostScore = 100;
      return d;
    }).filter(Boolean),
    patch: async (id, p) => {
      if (!docs[id]) return { updated: 0 };
      Object.assign(docs[id], JSON.parse(JSON.stringify(p)));
      return { updated: 1 };
    },
    remove: async () => ({ deleted: 1 }),
    list: async () => [], listOpen: async () => []
  });
  await S.reportResult(rid, 100);
  staleRead = true;
  const r2 = await S.reportResult(rid, 160);
  await t.ok(r2 && r2.ok && r2.mine === 160 && r2.theirs === 120 && r2.result === 'win',
    `① 补分 100→160 后遇旧副本回读 100，仍保持 mine=160 判 win（got ${JSON.stringify(r2)}）`);
  S.stopHeartbeat();
}

/* ② findByCode() 房主钟慢 10 分钟且私密房开打，返回 taken 而非 gone */
{
  const now = 1767600000000;
  const S = mkRoomEnv(() => now);
  S._setMeForTest({ id: 'uG2', name: '客人' });
  S._setTimingForTest({ lagMs: 10, observeMs: 30 });
  const code = 'K7M9';
  const h = S._codeHash(code);
  const playingDoc = {
    _id: 'rPrivSkew1', proto: 2, kind: 'room', status: 'playing', isPrivate: true, codeH: h,
    hostId: 'uH2', hostName: '房主', guestId: 'uG0', seat: 0,
    createdAt: now - 600000, heartbeatAt: now - 600000, hostBeat: now - 600000
  };
  S._setTransportForTest({
    add: async (d) => ({ id: d._id }),
    read: async () => null,
    patch: async () => ({ updated: 0 }),
    remove: async () => ({ deleted: 0 }),
    list: async (cond) => {
      if (cond && cond.status === 'open') return [];
      if (cond && cond.codeH === h) return [JSON.parse(JSON.stringify(playingDoc))];
      return [];
    },
    listOpen: async () => []
  });
  const res = await S.findByCode(code);
  await t.ok(res && res.ok === false && res.kind === 'taken' && /已经开打/.test(res.reason || ''),
    `② 房主钟慢 10 分钟且私密房已开打，findByCode 返回 taken（got kind=${res && res.kind} reason=${res && res.reason}）`);
}

/* ③ joinRoom() 已占座房间即使 status:'away' 优先判 taken */
{
  const now = 1767600000000;
  const S = mkRoomEnv(() => now);
  S._setMeForTest({ id: 'uG3', name: '客人' });
  S._setTimingForTest({ lagMs: 10 });
  const rid = 'rOccAway1';
  const doc = {
    _id: rid, proto: 2, kind: 'room', status: 'away', isPrivate: false, mode: 'C', seed: 1, wordCount: 5,
    hostId: 'uH3', hostName: '房主', guestId: 'uOther', seat: 0,
    createdAt: now - 5000, heartbeatAt: now, hostBeat: now
  };
  S._setTransportForTest({
    add: async (d) => ({ id: d._id }),
    read: async (id) => (id === rid ? JSON.parse(JSON.stringify(doc)) : null),
    patch: async () => ({ updated: 0 }),
    remove: async () => ({ deleted: 0 }),
    list: async () => [], listOpen: async () => []
  });
  const res = await S.joinRoom(rid);
  await t.ok(res && res.ok === false && res.kind === 'taken',
    `③ guestId 非空且 status:'away' 时 joinRoom 返回 taken（got kind=${res && res.kind} reason=${res && res.reason}）`);
}

/* ④ waitForOpponent() 钟差座位用 ackPollMs(1s) 轮询，不拖 3s 才复查 */
{
  const S = mkRoomEnv();
  S._setMeForTest({ id: 'uH4', name: '房主' });
  S._setTimingForTest({ waitPollMs: 400, ackPollMs: 40, lagMs: 10, firstSightMs: 15000, seatStaleMs: 5000 });
  const rid = 'rSkewSeat1';
  const sid = rid + '_s0';
  const baseBeat = Date.now() - 300000;   /* 客人钟慢 5 分钟 */
  const docs = {
    [rid]: {
      _id: rid, proto: 2, kind: 'room', status: 'open', mode: 'A', seed: 1, wordCount: 3,
      hostId: 'uH4', hostName: '房主', guestId: '', seat: 0,
      createdAt: Date.now(), heartbeatAt: Date.now(), hostBeat: Date.now()
    },
    [sid]: {
      _id: sid, proto: 2, kind: 'seat', roomId: rid, epoch: 0, nonce: 'n1',
      guestId: 'uG4', guestName: '客人', guestRating: 1000, guestBeat: baseBeat, acked: false
    }
  };
  let polls = 0;
  S._setTransportForTest({
    add: async (d) => ({ id: d._id }),
    read: async (id) => (docs[id] ? JSON.parse(JSON.stringify(docs[id])) : null),
    getMany: async (ids) => {
      polls++;
      if (polls === 2) docs[sid].guestBeat = baseBeat + 3000;
      if (docs[rid].guestId === 'uG4') docs[sid].acked = true;
      return ids.map((id) => (docs[id] ? JSON.parse(JSON.stringify(docs[id])) : null)).filter(Boolean);
    },
    patch: async (id, p) => {
      if (!docs[id]) return { updated: 0 };
      Object.assign(docs[id], JSON.parse(JSON.stringify(p)));
      return { updated: 1 };
    },
    remove: async () => ({ deleted: 1 }),
    list: async () => [], listOpen: async () => []
  });
  const t0 = Date.now();
  const ev = await new Promise((resolve) => {
    const cancel = S.waitForOpponent(rid, (e) => { cancel(); resolve(e); }, 5000);
  });
  const ms = Date.now() - t0;
  await t.ok(ev && ev.joined && ms < 350,
    `④ 钟差客人座位以 ackPollMs 快速确认（joined=${!!(ev && ev.joined)}, 耗时 ${ms}ms < 350ms）`);
  S.stopHeartbeat();
}

/* ══ ⑤ 联机压力测试最后 3 例极限断网种子（faults#28 / sweep#663 / sweep#939）══ */
t.section('⑤ 极限压力测试最后 3 例断网超 60 秒残留种子（faults#28 / sweep#663 / sweep#939）全部清零');
{
  const soakDir = path.join(H.ROOT, '攻坚笔记', 'v1164-v1166_工具与记录', 'scratchpad', 'soak', 'lib');
  const hasSoak = fs.existsSync(path.join(soakDir, 'run.mjs'));
  await t.ok(hasSoak, '⑤ soak 压测引擎文件存在');
  if (hasSoak) {
    const { profileCfg, genSpec } = await import(pathToFileURL(path.join(soakDir, 'scenario.mjs')).href);
    const { runSpec } = await import(pathToFileURL(path.join(soakDir, 'run.mjs')).href);
    const { checkWorld } = await import(pathToFileURL(path.join(soakDir, 'checks.mjs')).href);
    for (const [profName, seed] of [['faults', 28], ['sweep', 663], ['sweep', 939], ['sweep', 942]]) {
      const spec = genSpec(seed, profileCfg(profName));
      const W = await runSpec(spec, { repoDir: H.ROOT });
      const V = checkWorld(W).filter((v) => v.sev === 'high' || v.sev === 'medium');
      if (V.length) {
        for (const v of V) console.log('    [DIAG]', v.sig, '::', v.detail || v.msg || JSON.stringify(v));
        for (const p of (W.players || [])) {
          for (const m of (p.matches || [])) {
            console.log('    [MATCH]', p.label, m.roomId, m.side, 'res=', JSON.stringify(m.result), 'end=', JSON.stringify(m.end), 'rep=', m.reported, 'pendFin=', JSON.stringify(m.pendingAtFinish));
          }
        }
      }
      await t.ok(V.length === 0,
        `⑤ soak ${profName}#${seed} 高/中违例 = 0（实际 ${V.length}${V.length ? '：' + V.map((x) => x.sig).join(', ') : ''}）`);
    }
  }
}

/* ══ 真页面 + 真 vendor SDK + 模拟云端 E2E（⑥ ⑦ ⑧）═══════════════════ */
const srv = await H.startStatic();
const browser = await H.launchBrowser();
const live = [];
let emu = null, names = {}, seq = 10;
const explain = (extra) => H.explainer(emu, () => live, () => names)(extra);

async function phone(name, nick) {
  const p = await H.openPhone(browser, emu, srv.origin, { name });
  live.push(p);
  const r = await H.loginPhone(p, '136000000' + String(seq++).padStart(2, '0'));
  await t.ok(r && r.ok && r.uid, `[${name}] 手机号验证码登录`, () => explain(JSON.stringify(r)));
  names[r.uid] = nick; p.nick = nick;
  return p;
}
async function closeAll() { await H.cleanPhones(t, live); for (const p of live) await p.close(); live.length = 0; }
async function toLobby(p) {
  await p.tap('#pkRooms');
  await H.answerNameIfAsked(p, p.nick);
  await p.waitScreen(/开一间/, { timeout: 8000 });
}
async function openRoom(p, mode) {
  await p.tap('#prNew');
  await p.tap(`.pr_mode[data-mode="${mode}"]`);
  await p.waitScreen(/等对手进来/, { timeout: 15000 });
  return H.until(() => H.roomDocs(emu).filter((d) => d.kind === 'room' && d._openid === p.cloudUid && d.status === 'open')[0] || null, { timeout: 8000 });
}
async function tapRoom(p, rid) {
  const h = await H.until(async () => {
    const x = await p.hitTest(`button[data-rid="${rid}"]`, { timeout: 400 });
    if (x.ok) return x;
    await p.tap('#prRef').catch(() => {});
    return null;
  }, { timeout: 15000, interval: 900 });
  if (!h) throw new Error(`[${p.name}] 列表里没找到房 ${rid}`);
  await p.tap(`button[data-rid="${rid}"]`);
}
async function inBattle(p, ms) { return H.until(async () => (await H.battleView(p)) ? true : null, { timeout: ms, interval: 350 }); }
async function playSolo(p, words, { before, ms = 180000 } = {}) {
  const typed = new Set(); const t0 = Date.now(); let seen = false;
  while (Date.now() - t0 < ms) {
    const v = await H.battleView(p);
    if (!v) { if (seen) break; await sleep(250); continue; }
    seen = true;
    const w = words[v.round];
    if (v.round >= 0 && !v.disabled && H.typeable(w) && !typed.has(v.round)) {
      typed.add(v.round);
      if (before) await before(v.round);
      await H.typeWord(p, w.en).catch(() => {});
    }
    await sleep(140);
  }
  return typed;
}

try {
  /* ══ ⑥ HansenLadderUI._fromRoom 终态/可重试分流（真页面） ═══════════ */
  t.section('⑥ HansenLadderUI._fromRoom 终态/可重试错误分流');
  emu = H.makeEmulator({ knobs: { permissionMode: 'rules', latencyMs: 30, jitterMs: 20 } });
  names = {};
  {
    const P = await phone('排位手机', '小蜂排位');
    await P.tap('#pkLadder');
    await H.answerNameIfAsked(P, P.nick);
    await P.waitScreen(/开始排位/, { timeout: 8000 });

    /* 6a: 可重试 network 错误 → 进匹配屏（看得到取消键和重试提示，且取消能停掉 run） */
    await P.eval(() => {
      window.HansenLadderUI._fromRoom('rematch', '', { ok: false, kind: 'network', reason: '连不上网络 ⟨net::ERR_FAILED⟩' });
    });
    await sleep(250);
    const netCheck = await P.eval(() => {
      const cancel = document.getElementById('ldCancel2');
      const status = document.getElementById('ldStatus');
      const run = window.HansenLadderUI._runForTest();
      return {
        hasCancel: !!(cancel && cancel.offsetParent !== null),
        statusText: status ? status.textContent : '',
        netFail: run ? run.netFail : -1
      };
    });
    await t.ok(netCheck.hasCancel && /正在重试/.test(netCheck.statusText) && netCheck.netFail === 1,
      `⑥a 可重试断网进匹配屏且显示重试状态与取消键（got ${JSON.stringify(netCheck)}）`, () => explain());
    await P.tap('#ldCancel2');
    await sleep(200);
    const afterCancel = await P.eval(() => window.HansenLadderUI._runForTest());
    await t.ok(afterCancel === null, `⑥a 点「取消，回天梯」彻底停掉后台重连（_run=${JSON.stringify(afterCancel)}）`, () => explain());

    /* 6b: 终态 expired 错误 → 直进重新登录屏，不发多余 listRooms / 排行榜 / 存档云请求
       （排除独立的好友 3s 首启心跳 hansen_friends，避免受机器快慢影响） */
    const reqBefore = emu.log.length;
    await P.eval(() => {
      window.HansenLadderUI._fromRoom('rematch', '', { ok: false, kind: 'expired', expired: true, reason: '云端登录过期了' });
    });
    await sleep(300);
    const expCheck = await P.eval(() => ({
      hasLogin: !!(document.getElementById('ldGoLogin') && document.getElementById('ldGoLogin').offsetParent !== null),
      run: window.HansenLadderUI._runForTest()
    }));
    const extraReqs = emu.log.slice(reqBefore).filter((e) => e.collection !== 'hansen_friends');
    await t.ok(expCheck.hasLogin && expCheck.run === null && extraReqs.length === 0,
      `⑥b 登录过期直进登录屏且零多余排位/榜单云请求（hasLogin=${expCheck.hasLogin}, deltaReq=${extraReqs.length}）`, () => explain());
    await closeAll();
  }

  /* ══ ⑦ 待定词未补齐时点「先离开」：不误判 leave，补齐满真分 ════════ */
  t.section('⑦ 交卷前有待定词时点「先离开」：不误标 leave，bgSettle 补齐满真分再交卷');
  emu = H.makeEmulator({ knobs: { permissionMode: 'rules', latencyMs: 35, jitterMs: 25, consistencyLagMs: 200 } });
  names = {};
  {
    const A = await phone('房主甲', '房主甲'), B = await phone('客人乙', '客人乙');
    await toLobby(A); const R0 = await openRoom(A, 'C'); const rid = R0._id;
    await toLobby(B); await tapRoom(B, rid);
    await t.ok(await inBattle(A, 30000) && await inBattle(B, 30000), '⑦ 两部手机都进入同步赛对战屏', () => explain());
    const words = await H.wordsOfRoom(A, H.roomDocs(emu).find((d) => d._id === rid));
    const typeableIdx = words.map((w, i) => (H.typeable(w) ? i : -1)).filter((i) => i >= 0);
    const last = typeableIdx[typeableIdx.length - 1];
    let faultA = null;
    let aDoneLeave = false;
    /* 房主和客人一起打完前 N-1 词；客人在最后一词前稍等房主先断网交卷并点完「先离开」，
       确保房主最后一词 100% 未被客人抢先写库，从而 100% 确定性触发 pendingR + bgSettle 接管 */
    const pB = playSolo(B, words, {
      before: async (r) => {
        if (r !== last) return;
        const w0 = Date.now();
        while (!aDoneLeave && Date.now() - w0 < 45000) await sleep(100);
      }
    });
    const typedA = await playSolo(A, words, {
      before: async (r) => {
        if (r !== last) return;
        faultA = emu.fault({ uid: A.cloudUid, db: true, do: 'abort' });
      }
    });
    await A.waitScreen(/交卷了/, { timeout: 55000 });
    const pendBeforeLeave = await A.eval(() => Object.keys((window.HansenPkRoomUI._stateForTest() || {}).pendingR || {}).length);
    /* 此时最后一词仍在待定中且断网未恢复：立刻点「先离开」→「先离开」 */
    await A.tap('#prQuit');
    await A.tap('#prQuitYes');
    await sleep(500);
    const docRightAfterLeave = H.roomDocs(emu).find((d) => d._id === rid);
    if (faultA) { faultA.remove(); faultA = null; }
    aDoneLeave = true;
    await t.ok(pendBeforeLeave > 0 && docRightAfterLeave && docRightAfterLeave.endedBy !== 'leave',
      `⑦ 待定词未定（pending=${pendBeforeLeave}）时点「先离开」，房间未被误写 endedBy:'leave'（endedBy=${JSON.stringify(docRightAfterLeave && docRightAfterLeave.endedBy)}）`, () => explain());

    await pB;
    const rB = await H.waitResult(B, 90000);
    const finalDoc = H.roomDocs(emu).find((d) => d._id === rid);
    await t.ok(!!rB && !rB.abandon && finalDoc && finalDoc.hostScore >= 60 * typedA.size,
      `⑦ 断网恢复后 bgSettle 补齐全部得分并正常结算（hostScore=${finalDoc && finalDoc.hostScore}, 客人看到：${rB ? rB.text.split('\n')[0] : '无'}）`, () => explain());
    await t.ok(H.foreignWrites(emu).length === 0, `⑦ 全程零跨身份写文档（foreign=${H.foreignWrites(emu).length}）`, () => explain());
    await closeAll();
  }

  /* ══ ⑧ 两部真手机连续两局天梯排位极限压测（延迟+主从延迟） ══════════ */
  t.section('⑧ 真 SDK 两部手机连续两局天梯排位（高延迟 + 主从延迟）镜像结算与零泄漏');
  emu = H.makeEmulator({ knobs: { permissionMode: 'rules', latencyMs: 50, jitterMs: 40, consistencyLagMs: 350 } });
  names = {};
  {
    const A = await phone('天梯甲', '闪电蜂'), B = await phone('天梯乙', '疾风蜂');
    for (const p of [A, B]) {
      await p.eval(() => { window.__hsnLadderWaitSec = 1; });
      await p.tap('#pkLadder');
      await H.answerNameIfAsked(p, p.nick);
      await p.waitScreen(/开始排位/, { timeout: 8000 });
    }
    for (let round = 1; round <= 2; round++) {
      if (round === 1) {
        await Promise.all([A.tap('#ldGo'), B.tap('#ldGo')]);
      } else {
        await Promise.all([A.tap('#prAgain'), B.tap('#prAgain')]);
      }
      const both = await H.until(async () => (await H.battleView(A)) && (await H.battleView(B)) ? true : null,
        { timeout: 55000, interval: 400 });
      await t.ok(!!both, `⑧ 第 ${round} 局排位：两部手机成功匹配并双双进入对战屏`, () => explain());
      const rid = await A.eval(() => (window.HansenPkRoomUI._stateForTest() || {}).roomId || '');
      const rDoc = H.roomDocs(emu).find((d) => d._id === rid);
      const words = await H.wordsOfRoom(A, rDoc);
      /* 第 1 局 A 快 B 慢，第 2 局 B 快 A 慢，两局都在真延迟下并发抢答 */
      const fast = (round === 1) ? A : B;
      const slow = (round === 1) ? B : A;
      await Promise.all([
        playSolo(fast, words),
        playSolo(slow, words, { before: async () => { await sleep(350); } })
      ]);
      const [rA, rB] = await Promise.all([H.waitResult(A, 90000), H.waitResult(B, 90000)]);
      const outOf = (r) => (!r ? 'none' : r.win ? 'win' : r.lose ? 'lose' : r.draw ? 'draw' : 'other');
      const oA = outOf(rA), oB = outOf(rB);
      const mirrored = !!(rA && rB && rA.mine === rB.theirs && rA.theirs === rB.mine);
      const comp = (oA === 'win' && oB === 'lose') || (oA === 'lose' && oB === 'win') || (oA === 'draw' && oB === 'draw');
      await t.ok(mirrored && comp,
        `⑧ 第 ${round} 局排位结算镜像互补（甲 ${oA} ${rA && rA.mine}:${rA && rA.theirs} / 乙 ${oB} ${rB && rB.mine}:${rB && rB.theirs}）`, () => explain());
    }
    const [smA, smB] = await Promise.all([
      A.eval(() => window.HansenPkRecord.summary()),
      B.eval(() => window.HansenPkRecord.summary())
    ]);
    await t.ok(smA.total === 2 && smB.total === 2 && (smA.wins + smB.wins + smA.draws === 2),
      `⑧ 连打两局战绩与胜负严格守恒（甲 ${smA.wins}胜${smA.losses}负${smA.draws}平 ${smA.rating}分 / 乙 ${smB.wins}胜${smB.losses}负${smB.draws}平 ${smB.rating}分）`, () => explain());
    await sleep(600);
    const openLeft = H.roomDocs(emu).filter((d) => d.kind === 'room' && d.status === 'open');
    await t.ok(openLeft.length === 0 && H.foreignWrites(emu).length === 0,
      `⑧ 两局排位结束后云端零残留公开空房且零跨身份写入（剩余 ${openLeft.length} 间，foreign=${H.foreignWrites(emu).length}）`, () => explain());
    await closeAll();
  }
} catch (e) {
  await t.ok(false, '测试脚本异常：' + String(e && e.stack || e).slice(0, 600), () => explain());
}

t.summary();
for (const p of live) { try { await p.close(); } catch (e) {} }
srv.close();
await browser.close();
process.exit(t.failed ? 1 : 0);
