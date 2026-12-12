'use strict';
/**
 * 腾讯云开发（CloudBase）服务端权威天梯计分与防作弊云函数：submitLadderScore
 *
 * 解决客户端直写 sb_profile 排行榜（SEC-4）的防刷分隐患：
 *   1. 由云函数读取真实 OPENID，绝不信任客户端传来的 uid/rating；
 *   2. 校验 hansen_pk_rooms 中真实存在的对局文档与座位文档，确认调用方确为房主或客人且对局已完成；
 *   3. 按 matchId 做幂等去重，防止同一局反复刷分；
 *   4. 由服务端执行 Elo 积分计算并写入权威排行榜字段。
 */
const cloud = require('@cloudbase/node-sdk');

const app = cloud.init({ env: cloud.SYMBOL_CURRENT_ENV });
const db = app.database();

function eloDelta(myRating, oppRating, outcome) {
  const expected = 1 / (1 + Math.pow(10, (oppRating - myRating) / 400));
  const actual = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
  const k = 32;
  return Math.round(k * (actual - expected));
}

exports.main = async (event, context) => {
  const { OPENID } = cloud.getCloudbaseContext ? cloud.getCloudbaseContext(context) : {};
  const uid = OPENID || (context && context.userInfo && context.userInfo.openId) || '';
  if (!uid) return { ok: false, code: 'UNAUTHORIZED', reason: '未检测到有效云端登录身份' };

  const roomId = String((event && event.roomId) || '').trim();
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(roomId)) {
    return { ok: false, code: 'BAD_ROOM', reason: '非法房间编号' };
  }

  const roomRes = await db.collection('hansen_pk_rooms').doc(roomId).get();
  const room = roomRes && roomRes.data && (Array.isArray(roomRes.data) ? roomRes.data[0] : roomRes.data);
  if (!room || room.kind !== 'room') return { ok: false, code: 'NOT_FOUND', reason: '找不到该对局房间' };

  const seatId = `${roomId}_s${Number(room.seat) || 0}`;
  const seatRes = await db.collection('hansen_pk_rooms').doc(seatId).get();
  const seat = seatRes && seatRes.data && (Array.isArray(seatRes.data) ? seatRes.data[0] : seatRes.data);
  if (!seat) return { ok: false, code: 'NO_SEAT', reason: '缺少对手座位记录' };

  const isHost = room._openid === uid;
  const isGuest = seat._openid === uid;
  if (!isHost && !isGuest) return { ok: false, code: 'FORBIDDEN', reason: '当前账号并非该局参赛者' };

  const hostScore = Number(room.hostScore);
  const guestScore = Number(seat.guestScore);
  if (!Number.isFinite(hostScore) || !Number.isFinite(guestScore)) {
    return { ok: false, code: 'UNSETTLED', reason: '该局尚未双方交卷完成' };
  }

  const mine = isHost ? hostScore : guestScore;
  const theirs = isHost ? guestScore : hostScore;
  const outcome = mine > theirs ? 'win' : mine < theirs ? 'lose' : 'draw';

  /* 幂等防重复计分 */
  const receiptId = `ldr_${roomId}_${uid.slice(-12)}`;
  try {
    await db.collection('hansen_ladder_receipts').add({
      _id: receiptId,
      roomId,
      uid,
      outcome,
      mine,
      theirs,
      settledAt: Date.now()
    });
  } catch (e) {
    return { ok: false, code: 'DUPLICATE', reason: '该局已经核算过天梯积分' };
  }

  const profRes = await db.collection('sb_profile').where({ _openid: uid }).limit(1).get();
  const prof = profRes && profRes.data && profRes.data[0];
  const curRating = (prof && Number(prof.rating)) || 1000;
  const oppRating = Number(isHost ? seat.guestRating : room.hostRating) || 1000;
  const delta = eloDelta(curRating, oppRating, outcome);
  const nextRating = Math.max(600, Math.min(3500, curRating + delta));

  if (prof && prof._id) {
    await db.collection('sb_profile').doc(prof._id).update({
      rating: nextRating,
      serverVerified: true,
      updatedAt: Date.now()
    });
  }

  return { ok: true, outcome, curRating, nextRating, delta, serverVerified: true };
};
