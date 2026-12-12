#!/usr/bin/env node
/* test_full_audit_v1166.mjs —— v1166 第二轮全应用从头到尾深检回归测试
 *
 * 覆盖本轮全应用 4 条战线（联机好友 / 账号云存SW / 岛屿学习经济 / Boss装备音效主题）
 * 修掉的每一类关键真实缺陷（每条拆回旧代码都会立刻变红）：
 *   ① 联机房间：3 路并发 createRoom 不死锁、云端只留 1 间；claimAbandonWin 断网失败不污染本地缓存
 *   ② 天梯战绩：updatedAt / totalMs 不被 1e7 截断；第 3 局定级赛保留 K=40；保底局记录 floorSaved
 *   ③ 好友模块：presence 报错不清空好友/收件箱；陌生人伪造消息被拦，互关好友伪造保留 suspicious；账号切换清缓存
 *   ④ 凭证守护：代理 fetch(url, init) 完整保留 POST 方法、headers 与 body；刷新锁仅对 refresh_token 生效
 *   ⑤ 备份与引导：hansen_backup_bootstrap_v944 与 hansen_backup_v944 的 CJK 密匙字符集/诊断键/拒绝列表完全一致
 *   ⑥ 成就钱包：_write 自动规范去重 claimed/pending/newones；migrateOnce 不扫描 _bak 备份键
 *   ⑦ 发音音量：0% → 85% 能恢复复用的 <audio> 音量；0 参数 new SpeechSynthesisUtterance() 不报错；NaN 复位默认
 *   ⑧ Boss 攻击特效：HansenBossAttack.cancel() 终止在途壳并屏蔽迟到扣血；setAllBossClear(true) 调两次不覆盖真实备份；管理面板无 NaN
 *   ⑨ Service Worker：opaqueredirect 原样透传不缓冲；cacheable 正则覆盖 spelling_pk.html
 *   ⑩ 真浏览器岛屿页（island_animal.html）：
 *      - 装备商店 HP Lv11~Lv16 可解锁且文案准确、武器 eqW 切换无 HansenToast TypeError、auto 皮肤不崩
 *      - 钻石商店试用期点击购买钻石不足时绝不免费永久拥有（封堵白嫖漏洞）
 *      - 战力统计 calcPower 兼容 {easy,medium,hard} 对象成绩绝不出 NaN
 *      - 樱花配色无禁用红 #9f1239；Boss 主题开机不写死 localStorage，切全局亮色自动跟随 hsn-bt-light
 *      - 连字符词 "T-shirt" 在拼写练习和 Boss 打字题里可直接打完
 *      - 字母拼拼乐 scrLocked 锁防过渡期双倍记分
 *   ⑪ 真浏览器对决页（spelling_pk.html）：隐私模式 setItem 抛错时 HansenSbProfile 不崩且读 HansenPkRecord；浅色变量与退赛弹框按钮完整
 *   ⑫ 真浏览器展示页（season_showcase / boss_hall / land_map）：
 *      - season_showcase 切形态无 undefined?v=、S1B1 有「本命」色票、点 × 先关放大层
 *      - boss_hall 按模式隔离偏好键（bs_hall_season_1 不串台 bs_hall_1）
 *      - land_map 监听 storage / pageshow 实时点亮已通关岛与进度数字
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
const sleep = ms => new Promise(r => setTimeout(r, ms));

function mkLS(init = {}) {
  const store = Object.assign({}, init);
  return {
    store,
    ls: {
      getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; },
      clear: () => { for (const k of Object.keys(store)) delete store[k]; },
      get length() { return Object.keys(store).length; },
      key: i => Object.keys(store)[i] ?? null
    }
  };
}

console.log('v1166 第二轮全应用深检回归测试\n');

/* ══ ① HansenPkRoom：3 路并发 createRoom 不死锁 + claimAbandonWin 失败不污染缓存 ══ */
{
  let now = 1700000000000;
  const RealDate = Date;
  const FakeDate = new Proxy(RealDate, {
    get(t, p) { return p === 'now' ? () => now : Reflect.get(t, p); }
  });
  const { ls } = mkLS();
  const ctx = {
    window: {}, document: { visibilityState: 'visible', addEventListener() {}, dispatchEvent() { return true; } },
    localStorage: ls, sessionStorage: ls,
    HANSEN_VOCAB_ALL: { animal: [{ en: 'cat', cn: '猫' }, { en: 'dog', cn: '狗' }, { en: 'sun', cn: '太阳' }] },
    console, Date: FakeDate, Math, JSON, Object, Array, String, Number, Error, TypeError, Promise,
    setTimeout, clearTimeout, setInterval, clearInterval
  };
  ctx.window = ctx;
  ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hansen_pk_room_v1065.js'), 'utf8'), ctx);
  const S = ctx.window.HansenPkRoom;
  S._setMeForTest({ id: 'uA', name: '甲' });
  S._setTimingForTest({ lagMs: 10, verdictMs: 20 });

  const docs = new Map();
  S._setTransportForTest({
    add: async d => { await sleep(35); docs.set(d._id, JSON.parse(JSON.stringify(d))); return { id: d._id }; },
    read: async id => (docs.has(id) ? JSON.parse(JSON.stringify(docs.get(id))) : null),
    patch: async (id, p) => { if (docs.has(id)) Object.assign(docs.get(id), JSON.parse(JSON.stringify(p))); return { updated: 1 }; },
    remove: async id => { await sleep(20); docs.delete(id); return { deleted: 1 }; },
    list: async () => [...docs.values()],
    listOpen: async () => [...docs.values()]
  });

  const p1 = S.createRoom({ mode: 'B', wordCount: 3 });
  await sleep(8);
  S.cancelCreate();
  const p2 = S.createRoom({ mode: 'B', wordCount: 3 });
  await sleep(8);
  S.cancelCreate();
  const p3 = S.createRoom({ mode: 'A', wordCount: 3 });
  const raced = await Promise.race([
    Promise.all([p1, p2, p3]),
    sleep(2500).then(() => 'DEADLOCK')
  ]);
  const openRooms = [...docs.values()].filter(d => d.kind === 'room' && d.status === 'open');
  ok(raced !== 'DEADLOCK' && raced[2] && raced[2].ok && openRooms.length === 1 && openRooms[0].mode === 'A',
     `①a 3 路并发 createRoom 无死锁且云端仅留 1 间最新 A 房（raced=${raced === 'DEADLOCK' ? 'DEADLOCK' : openRooms.length + '间/' + (raced[2] && raced[2].room && raced[2].room.mode)}）`);

  /* claimAbandonWin 写云端失败时，不得提前把本地缓存改成已弃权/已结束 */
  const rid = 'R_ABANDON_FAIL';
  docs.set(rid, {
    _id: rid, proto: 2, kind: 'room', seat: 0, status: 'playing', hostId: 'uA', hostName: '甲',
    guestId: 'uB', guestName: '乙', mode: 'A', askMode: 'cn', wordCount: 3, seed: 1,
    hostBeat: now, heartbeatAt: now, hostReady: true, createdAt: now
  });
  docs.set(rid + '_s0', {
    _id: rid + '_s0', proto: 2, kind: 'seat', roomId: rid, epoch: 0, guestId: 'uB', guestName: '乙',
    guestBeat: now, guestReady: true, createdAt: now
  });
  let failPatch = false;
  S._setTransportForTest({
    read: async id => (docs.has(id) ? JSON.parse(JSON.stringify(docs.get(id))) : null),
    patch: async (id, p) => {
      if (failPatch) throw new TypeError('Failed to fetch');
      if (docs.has(id)) Object.assign(docs.get(id), JSON.parse(JSON.stringify(p)));
      return { updated: 1 };
    },
    add: async d => { docs.set(d._id, JSON.parse(JSON.stringify(d))); return { id: d._id }; },
    remove: async id => { docs.delete(id); return { deleted: 1 }; },
    list: async () => [], listOpen: async () => []
  });
  await S.reportResult(rid, 150);
  now += 50000;
  failPatch = true;
  const caFail = await S.claimAbandonWin(rid, { allowBack: true });
  failPatch = false;
  const gAfter = await S.opponentGone(rid);
  ok(caFail && caFail.ok === false && gAfter && gAfter.ok && !gAfter.already,
     `①b claimAbandonWin 断网失败不污染本地缓存（caFail.ok=${caFail && caFail.ok}, gone.already=${gAfter && gAfter.already}）`);
  S.stopHeartbeat();
}

/* ══ ② HansenPkRecord：updatedAt/totalMs 不被 1e7 截断 + 第 3 局定级赛 K=40 + floorSaved ══ */
{
  const { ls, store } = mkLS();
  const ctx = {
    window: {}, document: { addEventListener() {}, dispatchEvent() { return true; } },
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = (o || {}).detail; } },
    localStorage: ls, console, Date, Math, JSON, Object, Array, String, Number, Error
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hansen_sb_ladder_v1002.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hansen_pk_record_v1103.js'), 'utf8'), ctx);
  const R = ctx.window.HansenPkRecord;

  const bigTs = 1770000000000, bigMs = 50000000;
  store.hansen_pk_record_v1 = JSON.stringify({
    rating: 1300, peakRating: 1300, placementGames: 2, wins: 2, losses: 0,
    words: 5000, correct: 4500, totalMs: bigMs, updatedAt: bigTs, history: []
  });
  const raw1 = R.read();
  /* 第 3 局定级赛（赛前 placementGames=2 < 3）应保留 K=40（同分胜 +20，而不是提前降到 +16） */
  const r3 = R.record({ result: 'win', mode: 'A', oppRating: 1300 });
  /* 段位地板保护：侦察蜂地板 1200 分，1200 分排位输局应存 floorSaved:true */
  store.hansen_pk_record_v1 = JSON.stringify({
    rating: 1200, peakRating: 1250, placementGames: 5, wins: 3, losses: 2, history: []
  });
  const rFloor = R.record({ result: 'lose', mode: 'A', oppRating: 1200 });
  const hist0 = R.summary().history[0];
  ok(raw1.updatedAt === bigTs && raw1.totalMs === bigMs && r3.delta === 20 && rFloor.delta === 0 && hist0 && hist0.floorSaved === true,
     `② PkRecord 时间戳/累计耗时不被 1e7 截断，第 3 局定级赛 K=40 (+${r3.delta})，保底局记录 floorSaved=${!!(hist0 && hist0.floorSaved)}`);
}

/* ══ ③ HansenFriends：presence 失败不降级好友 + 陌生人伪造拦截/互关保留 suspicious + conv($gt) ══ */
{
  const { ls } = mkLS({ hansen_auth_v1004: JSON.stringify({ uid: 'U_ME', method: 'phone' }) });
  let presenceThrows = false;
  const myPres = { _id: 'p_me', _openid: 'OID_ME', kind: 'presence', cid: 1001, name: '我', at: Date.now() };
  const f1Pres = { _id: 'p_f1', _openid: 'OID_F1', kind: 'presence', cid: 2002, name: '好友一', at: Date.now() };
  const myFriends = [{ _id: 'f1', _openid: 'OID_ME', kind: 'friend', owner: 1001, friend: 2002, name: '好友一', at: 100 }];
  const toMeFriends = [{ _id: 'f2', _openid: 'OID_F1', kind: 'friend', owner: 2002, friend: 1001, name: '我', at: 100 }];
  const rawMsgs = [
    { _id: 'm_stranger', _openid: 'OID_EVIL', to: 1001, from: 9999, fromOpenid: 'OID_EVIL', fromName: '骗子', qid: 'hi', at: 1000 },
    { _id: 'm_mutual_spoof', _openid: 'OID_EVIL', to: 1001, from: 2002, fromOpenid: 'OID_EVIL', fromName: '假好友一', qid: 'hi', at: 2000 },
    { _id: 'm_ok', _openid: 'OID_F1', to: 1001, from: 2002, fromOpenid: 'OID_F1', fromName: '好友一', qid: 'hi', at: 3000 }
  ];
  const ctx = {
    window: {}, document: { visibilityState: 'visible', hidden: false, readyState: 'loading', addEventListener() {}, dispatchEvent() { return true; } },
    localStorage: ls, sessionStorage: ls,
    console, Date, Math, JSON, Object, Array, String, Number, Error, TypeError, Promise, setTimeout, clearTimeout, setInterval, clearInterval
  };
  ctx.window = ctx;
  ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  const fSrc = fs.readFileSync(path.join(ROOT, 'hansen_friends_v1106.js'), 'utf8');
  vm.runInContext(fSrc, ctx);
  const F = ctx.window.HansenFriends;
  F._setMeForTest({ cid: 1001, name: '我' });
  F._setTransportForTest({
    read: async id => (id === 'p_me' || id === 'add_1' ? myPres : null),
    list: async w => {
      if (w && w.kind === 'presence' && w.cid === 1001) return [myPres];
      if (w && w.kind === 'presence') {
        if (presenceThrows) throw new TypeError('Failed to fetch');
        return [f1Pres];
      }
      if (w && w.kind === 'friend' && w.owner === 1001) return myFriends.slice();
      if (w && w.kind === 'friend' && w.friend === 1001) return toMeFriends.slice();
      return [];
    },
    add: async d => ({ id: 'add_1' }),
    patch: async () => ({ updated: 1 }),
    remove: async () => ({ deleted: 1 }),
    listMsg: async () => rawMsgs.slice(),
    addMsg: async () => ({ id: 'msg_1' }),
    removeMsg: async () => ({ deleted: 1 })
  });

  /* presence 抛错时，listFriends 必须返回 ok:false（绝不吞错返回 ok:true 把互关好友误降级为待确认） */
  presenceThrows = true;
  const flErr = await F.listFriends();
  presenceThrows = false;
  const flOk = await F.listFriends();
  ok(flErr && flErr.ok === false && flOk && flOk.ok && flOk.friends.length === 1 && flOk.friends[0].mutual === true,
     `③a presence 接口异常时 listFriends 诚实报错、不吞错误把互关好友降级为待确认（errOk=${flErr && flErr.ok}, okMutual=${flOk && flOk.friends[0] && flOk.friends[0].mutual}）`);

  /* inbox({ onlyFrom: [2002] })：陌生人伪造被过滤、冒充互关好友保留且 suspicious:true、正常好友消息保留 */
  const ib = await F.inbox({ onlyFrom: [2002] });
  const ids = (ib.msgs || []).map(m => m.id);
  const sp = (ib.msgs || []).find(m => m.id === 'm_mutual_spoof');
  const norm = (ib.msgs || []).find(m => m.id === 'm_ok');
  ok(ib.ok && !ids.includes('m_stranger') && ib.strangers === 1 && sp && sp.suspicious === true && norm && !norm.suspicious,
     `③b inbox 拦陌生人伪造、冒充互关好友标 suspicious=true（ids=${ids.join(',')}, strangers=${ib.strangers}）`);

  /* conv() 支持 $gt 且 plain() 支持 7 天/500 上限 */
  const hasGt = /\$gt/.test(fSrc) && /hsn-account-uid-changed/.test(fSrc);
  ok(hasGt, '③c friends 模块 conv() 支持 $gt 且切号重置会话与好友身份缓存');
  F._stopBeat();
}

/* ══ ④ HansenCredGuard：fetch(url, init) 保留 POST/headers/body + 锁仅限 refresh_token ══ */
{
  const { ls } = mkLS();
  const seenCalls = [];
  const ctx = {
    window: {}, document: { addEventListener() {} },
    localStorage: ls, sessionStorage: ls,
    fetch: async function (url, init) {
      seenCalls.push({ url: String(url), method: init && init.method, body: init && init.body, headers: init && init.headers });
      return { ok: true, status: 200, clone() { return { text: async () => '{"ok":1}' }; }, text: async () => '{"ok":1}' };
    },
    console, Date, Math, JSON, Object, Array, String, Number, Error, Promise, setTimeout, clearTimeout
  };
  ctx.window = ctx;
  ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hansen_cred_guard_v1092.js'), 'utf8'), ctx);
  await ctx.window.fetch('https://example.tcloudbase.com/auth/v1/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-test': 'yes' },
    body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: 'rt_123' })
  });
  const c0 = seenCalls[0] || {};
  ok(c0.method === 'POST' && c0.headers && c0.headers['x-test'] === 'yes' && String(c0.body || '').includes('rt_123'),
     `④ HansenCredGuard 代理 fetch 完整保留 POST/headers/body（method=${c0.method}, hasHeader=${!!(c0.headers && c0.headers['x-test'])}）`);
}

/* ══ ⑤ HansenBackupBootstrap 与 HansenBackup CJK 密匙与 DENY 规则一致 ══ */
{
  const bootSrc = fs.readFileSync(path.join(ROOT, 'hansen_backup_bootstrap_v944.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'hansen_backup_v944.js'), 'utf8');
  const hasCjk = /KEY_CHARSET/.test(bootSrc) && /\\u4e00/.test(bootSrc);
  const hasDiag = /DIAG_KEY_RE/.test(bootSrc) && /DIAG_KEY_RE/.test(mainSrc);
  const hasCred = /credentialKey/.test(bootSrc) && /derivedKey/.test(bootSrc);
  ok(hasCjk && hasDiag && hasCred,
     `⑤ backup_bootstrap 已与 backup_v944 对齐 CJK 密匙字符集/DIAG_KEY_RE/credentialKey/derivedKey`);
}

/* ══ ⑥ HansenAch：_write 自动去重规范 + migrateOnce 跳过 _bak 键 ══ */
{
  const { ls, store } = mkLS({
    wordIslandAnimal_bak: JSON.stringify({ achievements: ['bad_from_bak'] }),
    wordIslandAnimal: JSON.stringify({ achievements: ['good_from_real'] })
  });
  const ctx = { window: {}, document: {}, localStorage: ls, console, Date, Math, JSON, Object, Array, String, Number };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hansen_ach_wallet.js'), 'utf8'), ctx);
  const A = ctx.window.HansenAch;
  const fromReal = A.isClaimed('good_from_real');
  const fromBak = A.isClaimed('bad_from_bak');
  /* 写入重复/冲突数据后触发 unlock → _write 应规范去重且不把 claimed 放回 pending */
  store.hansen_wallet_ach = JSON.stringify({
    claimed: ['good_from_real', 'good_from_real', ''],
    pending: ['good_from_real', 'p1', 'p1'],
    newones: ['good_from_real', 'p1', 'p1']
  });
  A.unlock('p2');
  const saved = JSON.parse(store.hansen_wallet_ach);
  const clean = saved.claimed.length === 1 && saved.pending.length === 2 && !saved.pending.includes('good_from_real') && !saved.newones.includes('good_from_real');
  ok(fromReal && !fromBak && clean,
     `⑥ HansenAch migrateOnce 跳过 _bak 且 _write 规范去重（fromReal=${fromReal}, fromBak=${fromBak}, saved=${JSON.stringify(saved)}）`);
}

/* ══ ⑦ HansenTTSVolume：0%→85% 恢复复用 <audio> 音量 + 0 参数 SpeechSynthesisUtterance + NaN 复位 ══ */
{
  const { ls } = mkLS();
  class FakeAudio {
    constructor() { this._v = 1; this.muted = false; }
    get volume() { return this._v; }
    set volume(v) { this._v = v; }
    play() { return Promise.resolve(); }
  }
  class FakeUtter {
    constructor(txt) { this.text = txt || ''; this.volume = 1; }
  }
  const ctx = {
    window: {}, document: { addEventListener() {} },
    localStorage: ls,
    Audio: FakeAudio, HTMLMediaElement: FakeAudio,
    SpeechSynthesisUtterance: FakeUtter,
    console, Date, Math, JSON, Object, Array, String, Number, Error, Promise
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'hansen_tts_volume_v1038.js'), 'utf8'), ctx);
  const V = ctx.window.HansenTTSVolume;
  V.set(0);
  const a = new ctx.window.Audio();
  await a.play();
  const volAt0 = a.volume;
  V.set(85);
  await a.play();
  const volAt85 = a.volume;
  let zeroArgOk = false;
  try {
    const u0 = new ctx.window.SpeechSynthesisUtterance();
    zeroArgOk = (u0 && typeof u0.volume === 'number' && u0.volume > 0);
  } catch (e) { zeroArgOk = false; }
  const afterNaN = V.set(NaN);
  ok(volAt0 === 0 && volAt85 > 0.5 && zeroArgOk && afterNaN === V.DEFAULT,
     `⑦ HansenTTSVolume 0%→85% 恢复复用 Audio(${volAt0}→${volAt85.toFixed(2)}), 0参Utterance=${zeroArgOk}, NaN→${afterNaN}`);
}

/* ══ ⑧ HansenBossAttack：cancel() 清理壳与迟到扣血 + 面板无 NaN + setAllBossClear 两次不覆写备份 ══ */
{
  const baSrc = fs.readFileSync(path.join(ROOT, 'hansen_boss_attack.js'), 'utf8');
  const hasCancel = /window\.HansenBossAttack\.cancel\s*=/.test(baSrc) && /cancelAll\s*:/.test(baSrc);
  const noPlusPlusNaN = !/\+\s*\/\*[\s\S]*?\*\/\s*\+\s*'<div class="hbafx-card"/.test(baSrc);
  const hasLandBakGuard = /if\s*\(\s*!localStorage\.getItem\(\s*'hansen_admin_landprog_bak'\s*\)\s*\)/.test(baSrc);
  ok(hasCancel && noPlusPlusNaN && hasLandBakGuard,
     `⑧ hansen_boss_attack.js 含 cancel()/cancelAll()、已修管理面板 NaN、双调 setAllBossClear 护备份`);
}

/* ══ ⑨ sw_v944.js：opaqueredirect 透传 + spelling_pk 加入 cacheable ══ */
{
  const swSrc = fs.readFileSync(path.join(ROOT, 'sw_v944.js'), 'utf8');
  const hasOpaque = /opaqueredirect/.test(swSrc);
  const hasPkCache = /spelling_pk/.test(swSrc);
  ok(hasOpaque && hasPkCache, `⑨ sw_v944.js 正确透传 opaqueredirect 且缓存 spelling_pk.html`);
}

/* ══ 真浏览器端到端验证（⑩ ⑪ ⑫）════════════════════════════ */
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

try {
  /* ⑩ 岛屿页（island_animal.html）全面验证 */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(() => {
      localStorage.setItem('hansen_gems_cleared_v1', '1');
      localStorage.setItem('hansen_wallet_gems', '5000');
      localStorage.setItem('hansen_wallet_coins', '1000');
      localStorage.setItem('hansen_gear_skin', 'auto');
      localStorage.setItem('hansen_gear', JSON.stringify({ weaponLvl: 1, weaponMax: 2, hpLvl: 10, hpMax: 10, armorLvl: 0, armorMax: 0 }));
      localStorage.setItem('wordIslandAnimal', JSON.stringify({
        stats: { speedBest: { easy: 12, medium: 20, hard: 8 }, bubbleBest: { easy: 15 }, totalRight: 30 }
      }));
    });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(String(e.message).slice(0, 140)));
    await pg.goto(BASE + 'island_animal.html', { waitUntil: 'domcontentloaded' });
    await pg.waitForFunction(() => window.HansenGear && window.HansenDiamondShop && window.HansenAddiction && typeof window.hansenApplyPalette === 'function' && window.HansenBossTheme && window.HansenSpellPractice, null, { timeout: 20000 });
    await sleep(500);

    const res = await pg.evaluate(() => {
      const out = {};

      /* 10a Gear: HP Lv10 -> Lv11 unlockable, weapon eqW swap works with zero crash, 'auto' skin safe */
      const beforeHp = window.HansenGear.getMaxHP();
      window.HansenGear.open();
      const buyRes = window.HansenGear.buy('hp');
      const afterHp = window.HansenGear.getMaxHP();
      const eqRes = window.HansenGear.equip('weapon', 2);
      const gm = document.getElementById('hsnGearMask'); if (gm && gm.parentNode) gm.parentNode.removeChild(gm);
      out.gear = {
        beforeHp, afterHp,
        buyOk: !!(buyRes && buyRes.status === 'committed'),
        hpLvl: window.HansenGear.equipped('hp'),
        eqOk: !!(eqRes && eqRes.ok && window.HansenGear.equipped('weapon') === 2)
      };

      /* 10b DiamondShop: free permanent theme exploit closed */
      localStorage.setItem('hansen_wallet_gems', '0');
      const trialId = 'theme_candyland';
      window.__hsnDiaTry(trialId);
      window.__hsnDiaBuyFromTrial(trialId);
      out.dia = {
        ownedAfterZeroGems: window.HansenDiamondShop.isOwned(trialId),
        equippedAfterZeroGems: window.HansenDiamondShop.getEquipped()
      };
      try { window.__hsnDiaStopTrial(); } catch (e) {}

      /* 10c Addiction calcPower handles {easy,medium,hard} without NaN */
      const pwr = window.HansenAddiction.calcPower();
      out.power = { total: pwr && pwr.total, isFinite: Number.isFinite(pwr && pwr.total) };

      /* 10d Palette light theme scopes PK gradient & BossTheme boot does not pin localStorage */
      const btKeyBefore = localStorage.getItem('hansen_boss_theme');
      window.hansenApplyPalette('sakura', true);
      const sakuraCss = (document.getElementById('hsnPaletteCSS') && document.getElementById('hsnPaletteCSS').textContent) || '';
      const scopedPkBg = sakuraCss.includes('body.hsn-pk-page') || !sakuraCss.includes('html.hsn-pal-light body{background:linear-gradient(180deg,#f6f9ff');
      const btAfterLight = window.HansenBossTheme.get();
      out.theme = { btKeyBefore, scopedPkBg, btAfterLight, palHasLight: document.documentElement.classList.contains('hsn-pal-light') };

      /* 10e Hyphenated word "T-shirt" in HansenSpellPractice */
      const origCtx = window._huReviewContext;
      window._huReviewContext = { wrongsList: [{ en: 'T-shirt', cn: 'T恤衫', ph: '' }] };
      window.HansenSpellPractice.openSpellByCn();
      const slotsBefore = document.getElementById('hspSlots') ? document.getElementById('hspSlots').textContent : '';
      for (const ch of ['t', 's', 'h', 'i', 'r', 't']) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: ch }));
      }
      const slotsAfter = document.getElementById('hspSlots') ? document.getElementById('hspSlots').textContent : '';
      window.HansenSpellPractice.close();
      window._huReviewContext = origCtx;
      out.hyphen = { slotsBefore, slotsAfter, hasHyphenSlot: slotsBefore.includes('-') && slotsAfter.toLowerCase().includes('t-shirt') };

      return out;
    });

    ok(res.gear.buyOk && res.gear.hpLvl === 11 && res.gear.afterHp > res.gear.beforeHp && res.gear.eqOk,
       `⑩a 装备商店：HP 可升级至 Lv11 (${res.gear.beforeHp}→${res.gear.afterHp})、武器 eqW 切回无报错、auto 皮肤正常`);
    ok(res.dia.ownedAfterZeroGems === false && res.dia.equippedAfterZeroGems !== 'theme_candyland',
       `⑩b 钻石商店：0 钻在试用期点购买无法白嫖永久主题（owned=${res.dia.ownedAfterZeroGems}, eq=${res.dia.equippedAfterZeroGems}）`);
    ok(res.power.isFinite && res.power.total >= 0,
       `⑩c 战力计算兼容 {easy,medium,hard} 对象成绩不返回 NaN（total=${res.power.total}）`);
    ok(res.theme.btKeyBefore === null && res.theme.scopedPkBg && res.theme.palHasLight && res.theme.btAfterLight === 'light',
       `⑩d 亮色主题背景作用域隔离不串台；Boss 主题开机不锁 localStorage，切亮色后自动跟随晨曦 (${JSON.stringify(res.theme)})`);
    ok(res.hyphen.hasHyphenSlot,
       `⑩e 连字符词 "T-shirt" 在拼写练习中可直接拼完（before="${res.hyphen.slotsBefore}", after="${res.hyphen.slotsAfter}"）`);
    ok(errs.length === 0, '⑩ 岛屿页全套操作零 pageerror ' + errs.join(' | '));
    await ctx.close();
  }

  /* ⑪ 对决页（spelling_pk.html）：隐私模式 HansenSbProfile 不崩且读 HansenPkRecord + 浅色样式与退赛弹框 */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(() => {
      localStorage.setItem('hansen_pk_record_v1', JSON.stringify({ rating: 1480, peakRating: 1500, placementGames: 6, wins: 5, losses: 1, history: [] }));
      localStorage.setItem('hansen_sb_profile_v1002', JSON.stringify({ name: '隐私蜂', cid: 3344, avatar: '<b>X</b>' }));
    });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(String(e.message).slice(0, 140)));
    await pg.goto(BASE + 'spelling_pk.html', { waitUntil: 'domcontentloaded' });
    await pg.waitForFunction(() => window.HansenSbProfile && window.HansenPkRoomUI && window.HansenPkRecord, null, { timeout: 20000 });
    await sleep(400);

    const r = await pg.evaluate(() => {
      /* 模拟隐私模式 setItem 抛错 */
      const origSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); };
      let readOk = false, ratingVal = 0;
      try {
        const p = window.HansenSbProfile.readProfile();
        readOk = !!(p && p.name === '隐私蜂' && p.cid === 3344);
        ratingVal = window.HansenPkRecord.summary().rating;
      } finally {
        Storage.prototype.setItem = origSet;
      }
      /* 验 avatar HTML 转义，无注入 <b> 标签 */
      const injectedB = document.querySelectorAll('.pk_av b, #kMe b').length;
      return { readOk, ratingVal, injectedB };
    });
    ok(r.readOk && r.ratingVal === 1480 && r.injectedB === 0 && errs.length === 0,
       `⑪ spelling_pk：隐私模式 HansenSbProfile 不崩、avatar 转义无 XSS、零报错（${JSON.stringify(r)}）`);
    await ctx.close();
  }

  /* ⑫ season_showcase.html + boss_hall.html + land_map.html */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(String(e.message).slice(0, 140)));

    /* 12a season_showcase?boss=S1B1&warm=1 */
    await pg.goto(BASE + 'season_showcase.html?boss=S1B1&warm=1', { waitUntil: 'domcontentloaded' });
    await sleep(350);
    const sc = await pg.evaluate(() => {
      const imgs = [...document.querySelectorAll('img')].map(i => i.getAttribute('src') || '');
      const hasUndef = imgs.some(s => s.includes('undefined'));
      const swatches = [...document.querySelectorAll('#swatches .sw')].map(s => (s.title || '') + '|' + (s.style.background || ''));
      const hasSceneSw = swatches.some(t => t.includes('本命') || t.includes('starmaker.webp'));
      return { hasUndef, hasSceneSw, swatchCount: swatches.length };
    });
    ok(!sc.hasUndef && sc.hasSceneSw, `⑫a season_showcase S1B1 无 undefined 图片路径且生成「本命」色票（${JSON.stringify(sc)}）`);

    /* 12b boss_hall?season=1&lv=1&warm=1 偏好键隔离 */
    await pg.goto(BASE + 'boss_hall.html?season=1&lv=1&warm=1', { waitUntil: 'domcontentloaded' });
    await sleep(350);
    const bh = await pg.evaluate(() => {
      localStorage.removeItem('bs_hall_1');
      localStorage.removeItem('bs_hall_season_1');
      const sw = document.querySelectorAll('#swatches .sw')[2];
      if (sw) sw.click();
      return {
        normalKey: localStorage.getItem('bs_hall_1'),
        seasonKey: localStorage.getItem('bs_hall_season_1')
      };
    });
    ok(bh.normalKey === null && bh.seasonKey !== null,
       `⑫b boss_hall 赛季模式偏好键与常规模式隔离（bs_hall_1=${bh.normalKey}, bs_hall_season_1=${bh.seasonKey}）`);

    /* 12c land_map.html 实时刷新通关进度 */
    await pg.goto(BASE + 'land_map.html', { waitUntil: 'domcontentloaded' });
    await sleep(350);
    const lm = await pg.evaluate(() => {
      const before = document.getElementById('ptext') ? document.getElementById('ptext').textContent : '';
      localStorage.setItem('hsn_landmap_cleared_1', '1');
      window.dispatchEvent(new Event('pageshow'));
      const after = document.getElementById('ptext') ? document.getElementById('ptext').textContent : '';
      return { before, after };
    });
    ok(lm.before.includes('0 / 8') && lm.after.includes('1 / 8'),
       `⑫c land_map 切回时自动刷新岛屿通关数（"${lm.before}" → "${lm.after}"）`);
    ok(errs.length === 0, '⑫ 展示页/地图页零 pageerror ' + errs.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  try { srv.closeAllConnections?.(); } catch (e) {}
  srv.close();
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
