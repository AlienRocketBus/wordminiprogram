/* hansen_3d_stage_v1169.js —— v1169 3D 立体视觉、全息收藏卡、活体互动宠物、Boss 纵深奥义引擎
 *
 * 严格遵守全部护眼与性能红线：
 *   1. 零全屏闪白、零震屏、零平面 rotate(非0deg)（仅使用安全 3D perspective + rotateX/rotateY 与 translate/scale）
 *   2. 首页藏在已打开的岛背后时自动暂停动画并零读 localStorage（保持 test_home_idle_polls_v1165 零轮询）
 *   3. 岛页隐藏时自动静默停表（保持 test_island_hidden_quiet_v1165 零声音零计时）
 *   4. 不触碰 .flyer[data-flyer-theme] 与全局 prefers-reduced-motion 覆写（保持 test_theme_motion_v943 通过）
 *   5. 不遮挡 #bossScreen z-index:-1 背景特效层，不改动锁定 Boss 攻击函数（保持 fx_guard.py 通过）
 *   6. 所有新增存储键走 hansen_pet_bond_v1169（纯 JSON，无尖括号，自动纳入 HansenBackup 与账号切换清理）
 */
(function () {
  'use strict';
  if (window.__hsn3dStageV1169) return;
  window.__hsn3dStageV1169 = true;

  var BOND_KEY = 'hansen_pet_bond_v1169';
  var PREF_KEY = 'hansen_3d_pref_v1169';
  var _enabled = true;
  var _paused = false;
  var _rafId = 0;
  var _skyCanvas = null;
  var _skyCtx = null;
  var _particles = [];
  var _clouds = [];
  var _pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  var _scrollY = 0;
  var _combo = 0;
  var _energy = 0;
  var _ultCount = 0;
  var _bossFxCanvas = null;
  var _bossFxCtx = null;
  var _bossFxRaf = 0;
  var _bossFxWaves = [];
  var _bossFxSparks = [];
  var _bossFxRibbons = [];
  var _audioCtx = null;
  var _bubbleTimer = 0;

  var CHEERS = [
    'High five! 🙌 今天一起攻下一座新单词岛！',
    'You are a star! ⭐ 摸摸头充满冒险能量啦！',
    'Awesome! 🚀 每次拼对单词，我都在悄悄长大呢~',
    'Keep going! 🌈 单词背得越熟，打 Boss 越顺手！',
    'Super smart! ✨ 记得去挑一只最帅的武器哦！',
    'Way to go! 🏆 咱俩已经是最默契的单词拍档啦！',
    'Brilliant! 💎 再来几局，一起冲向更高的进化境界！',
    'Nice job! 🌟 每天玩 5 分钟，英语轻松超过昨天的自己！'
  ];

  function reducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function isIslandFrameOpen() {
    try {
      var w = document.getElementById('islandFrameWrap');
      return !!(w && w.style && w.style.display && w.style.display !== 'none');
    } catch (e) { return false; }
  }

  function isPageHidden() {
    try {
      if (document.hidden || document.visibilityState === 'hidden') return true;
      if (isIslandFrameOpen()) return true;
      if (window.frameElement && typeof window.frameElement.getClientRects === 'function') {
        if (!window.frameElement.getClientRects().length) return true;
      }
    } catch (e) {}
    return false;
  }

  function pageKind() {
    var p = '';
    try { p = (location.pathname || '').split('/').pop().toLowerCase(); } catch (e) {}
    if (!p || p === 'index.html') return 'home';
    if (p === 'land_map.html') return 'land_map';
    if (p === 'boss_hall.html') return 'boss_hall';
    if (p === 'season_showcase.html') return 'season_showcase';
    if (p.indexOf('island_') === 0) return 'island';
    return 'other';
  }

  function loadPref() {
    try {
      var raw = localStorage.getItem(PREF_KEY);
      if (raw === '0' || raw === 'off') _enabled = false;
      else _enabled = true;
    } catch (e) { _enabled = true; }
  }

  function savePref(on) {
    _enabled = !!on;
    try { localStorage.setItem(PREF_KEY, _enabled ? '1' : '0'); } catch (e) {}
    try { document.documentElement.classList.toggle('h3d-off', !_enabled); } catch (e) {}
    if (!_enabled) pause();
    else resume();
    updateToggleLabel();
  }

  function readBond() {
    var def = { pats: 0, today: todayStr(), todayPats: 0, lastPatAt: 0 };
    try {
      var raw = localStorage.getItem(BOND_KEY);
      if (!raw) return def;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return def;
      var t = todayStr();
      return {
        pats: Math.max(0, Math.floor(Number(o.pats) || 0)),
        today: (typeof o.today === 'string' && o.today) ? o.today : t,
        todayPats: o.today === t ? Math.max(0, Math.floor(Number(o.todayPats) || 0)) : 0,
        lastPatAt: Math.max(0, Math.floor(Number(o.lastPatAt) || 0))
      };
    } catch (e) { return def; }
  }

  function writeBond(b) {
    try {
      localStorage.setItem(BOND_KEY, JSON.stringify({
        pats: b.pats,
        today: b.today,
        todayPats: b.todayPats,
        lastPatAt: b.lastPatAt
      }));
      if (window.__hsnChangeNotify) window.__hsnChangeNotify(BOND_KEY);
    } catch (e) {}
  }

  function moodOf(pats) {
    if (pats >= 50) return { label: '灵魂挚友', emoji: '💖', color: '#f472b6' };
    if (pats >= 20) return { label: '超级默契', emoji: '🌟', color: '#fbbf24' };
    if (pats >= 5) return { label: '开心贴贴', emoji: '💛', color: '#34d399' };
    return { label: '初遇伙伴', emoji: '🐣', color: '#38bdf8' };
  }

  function isMuted() {
    try {
      if (window.HansenMute && typeof window.HansenMute.isMuted === 'function' && window.HansenMute.isMuted()) return true;
      if (localStorage.getItem('hansen_muted') === '1') return true;
      if (localStorage.getItem('clickSoundEnabled') === 'false') return true;
    } catch (e) {}
    return false;
  }

  function playCuteChirp(high) {
    if (isPageHidden() || isMuted()) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!_audioCtx) _audioCtx = new AC();
      if (_audioCtx.state === 'suspended' && _audioCtx.resume) _audioCtx.resume();
      var now = _audioCtx.currentTime;
      var o = _audioCtx.createOscillator();
      var g = _audioCtx.createGain();
      o.type = 'sine';
      var f1 = high ? 660 : 520;
      var f2 = high ? 990 : 780;
      o.frequency.setValueAtTime(f1, now);
      o.frequency.exponentialRampToValueAtTime(f2, now + 0.11);
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.08, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      o.connect(g);
      g.connect(_audioCtx.destination);
      o.start(now);
      o.stop(now + 0.19);
    } catch (e) {}
  }

  /* ── 1. 统一样式注入（严格零平面 rotate、零闪白、零震屏） ── */
  function injectStyles() {
    if (document.getElementById('hsn3dStageCssV1169')) return;
    var st = document.createElement('style');
    st.id = 'hsn3dStageCssV1169';
    st.textContent = ''
      + '#hsn3dSkyCanvas{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;opacity:.92;transition:opacity .35s ease}\n'
      + 'html.h3d-off #hsn3dSkyCanvas{display:none!important}\n'
      + 'a.island.h3d-ready{transform-style:preserve-3d;will-change:transform;transition:transform .24s cubic-bezier(.22,.9,.32,1),box-shadow .24s ease}\n'
      + 'a.island.h3d-tilting{transform:perspective(900px) rotateX(var(--h3d-rx,0deg)) rotateY(var(--h3d-ry,0deg)) translateY(-5px)!important;box-shadow:0 22px 44px rgba(15,23,42,.32),0 0 0 1px rgba(255,255,255,.28) inset!important}\n'
      + 'a.island.h3d-ready .island-icon{transition:transform .24s ease}\n'
      + 'a.island.h3d-tilting .island-icon{transform:translateZ(18px) scale(1.08)}\n'
      + 'a.island.h3d-ready::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .25s ease;background:radial-gradient(circle at var(--h3d-gx,50%) var(--h3d-gy,50%),rgba(255,255,255,.32),rgba(255,255,255,.06) 36%,transparent 68%)}\n'
      + 'a.island.h3d-tilting::after{opacity:1}\n'
      + 'html.h3d-off a.island.h3d-tilting{transform:none!important}\n'
      + 'html.h3d-off a.island.h3d-ready::after{display:none!important}\n'

      /* 3D 卡片 & 大陆地图 .spot .ring 立体倾角 */
      + '.h3d-spot-ring{transform-style:preserve-3d;will-change:transform;transition:transform .22s cubic-bezier(.22,.9,.32,1),box-shadow .22s ease}\n'
      + '.h3d-spot-ring.h3d-tilting{transform:perspective(680px) rotateX(var(--h3d-rx,0deg)) rotateY(var(--h3d-ry,0deg)) scale(1.06)!important}\n'
      + 'html.h3d-off .h3d-spot-ring.h3d-tilting{transform:none!important}\n'
      + 'html.h3d-wallpaper .h3d-holo-foil{display:none!important}\n'

      /* 全息 3D 收藏卡 */
      + '.h3d-holo-card{position:relative;transform-style:preserve-3d;will-change:transform;transition:transform .22s cubic-bezier(.22,.9,.32,1)}\n'
      + '.h3d-holo-card.h3d-holo-active{transform:perspective(1000px) rotateX(var(--h3d-rx,0deg)) rotateY(var(--h3d-ry,0deg)) scale(1.015)!important}\n'
      + '.h3d-holo-foil{position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:25;opacity:0;transition:opacity .24s ease;'
      + 'background:radial-gradient(circle at var(--h3d-hx,50%) var(--h3d-hy,50%),rgba(255,255,255,.36) 0%,rgba(125,211,252,.22) 22%,rgba(244,114,182,.20) 44%,rgba(250,204,21,.16) 64%,transparent 82%);'
      + 'mix-blend-mode:screen}\n'
      + '.h3d-holo-card.h3d-holo-active>.h3d-holo-foil{opacity:.92}\n'
      + 'html.h3d-off .h3d-holo-foil{display:none!important}\n'

      /* 首页活体互动宠物坞（星海冒险指挥台顶舱，严格禁用 毛玻璃滤镜，保证 v858 滚动极致丝滑） */
      + '#hsnLivePetDock{position:relative;z-index:4;max-width:720px;width:calc(100% - 8px);box-sizing:border-box;margin:14px auto 6px;padding:12px 15px;border-radius:22px 22px 16px 16px;'
      + 'background:linear-gradient(135deg,rgba(15,23,42,.92),rgba(30,41,59,.90) 58%,rgba(49,46,129,.86));border:1.5px solid rgba(255,255,255,.22);'
      + 'box-shadow:0 14px 32px rgba(15,23,42,.26),inset 0 1px 0 rgba(255,255,255,.22);'
      + 'display:flex;align-items:center;gap:12px;color:#f8fafc;text-align:left;font-family:inherit}\n'
      + 'body.hsn-theme-only #hsn3dSkyCanvas,body.hsn-dia-on #hsn3dSkyCanvas{display:none!important}\n'
      + '.h3d-pet-avatar-btn:focus-visible,.h3d-pill-btn:focus-visible,#hsnIslandPetCheer:focus-visible{outline:2.5px solid #fde047;outline-offset:2px}\n'
      + '.h3d-pet-avatar-btn{position:relative;flex:none;width:62px;height:62px;border-radius:18px;border:2px solid rgba(251,191,36,.65);'
      + 'background:radial-gradient(circle at 50% 35%,rgba(56,189,248,.35),rgba(15,23,42,.85));cursor:pointer;padding:0;overflow:visible;'
      + 'display:flex;align-items:center;justify-content:center;animation:h3dPetBreath 2.8s ease-in-out infinite}\n'
      + '.h3d-pet-avatar-btn img{width:54px;height:54px;object-fit:contain;border-radius:14px;pointer-events:none}\n'
      + '.h3d-pet-avatar-btn .h3d-pet-em{font-size:34px;line-height:1;pointer-events:none}\n'
      + '.h3d-pet-avatar-btn.h3d-hop{animation:h3dPetHop .48s cubic-bezier(.22,1,.36,1)}\n'
      + '.h3d-pet-body{flex:1;min-width:0}\n'
      + '.h3d-pet-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px}\n'
      + '.h3d-pet-name{font-size:14.5px;font-weight:800;color:#fff;letter-spacing:.3px}\n'
      + '.h3d-pet-mood{font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.12);color:#fde68a}\n'
      + '.h3d-pet-bond{font-size:11.5px;font-weight:700;color:#93c5fd;margin-left:auto}\n'
      + '.h3d-pet-bubble{font-size:13px;line-height:1.45;color:#e2e8f0;word-break:break-word}\n'
      + '.h3d-pet-actions{display:flex;flex-direction:column;gap:6px;flex:none}\n'
      + '.h3d-pill-btn{border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:6px 11px;font-size:12px;font-weight:800;cursor:pointer;'
      + 'background:linear-gradient(135deg,#f59e0b,#ec4899);color:#fff;white-space:nowrap;box-shadow:0 4px 12px rgba(236,72,153,.28)}\n'
      + '.h3d-pill-btn.sec{background:rgba(255,255,255,.12);color:#e2e8f0;box-shadow:none}\n'
      + '.h3d-heart-pop{position:fixed;pointer-events:none;z-index:99999;font-size:18px;font-weight:800;will-change:transform,opacity;'
      + 'animation:h3dHeartFloat .85s ease-out forwards}\n'

      /* 岛内活体宠物独立互动胶囊条（干净挂在 .hero 下方，绝不挤进 76×76 圆形 .pet-slot） */
      + '#hsnIslandPetCheer{position:relative;display:flex;align-items:center;justify-content:center;gap:6px;width:calc(100% - 28px);max-width:540px;box-sizing:border-box;margin:-2px auto 10px;padding:7px 14px;min-height:36px;border-radius:999px;'
      + 'background:linear-gradient(135deg,rgba(15,23,42,.82),rgba(30,41,59,.78));border:1px solid rgba(255,255,255,.22);color:#f8fafc;font-size:12.5px;font-weight:800;font-family:inherit;cursor:pointer;'
      + 'box-shadow:0 6px 16px rgba(15,23,42,.20);transition:transform .15s ease}\n'
      + '#hsnIslandPetCheer:active{transform:scale(.98)}\n'
      + '@media (max-width:360px){#hsnIslandPetCheer{width:100%;font-size:11.5px;padding:6px 10px}}\n'
      + 'html.hsn-pal-violet #hsnLivePetDock,html.hsn-pal-aurora #hsnLivePetDock,html.hsn-pal-woods #hsnLivePetDock{background:linear-gradient(135deg,var(--pal-surf-2,#1c1736),var(--pal-surf-1,#131026))!important;border-color:rgba(var(--pal-line-rgb,167,139,250),.36)!important}\n'
      + 'html.hsn-pal-violet #hsnIslandPetCheer,html.hsn-pal-aurora #hsnIslandPetCheer,html.hsn-pal-woods #hsnIslandPetCheer{background:linear-gradient(135deg,var(--pal-surf-2,#1c1736),var(--pal-surf-1,#131026))!important;border-color:rgba(var(--pal-line-rgb,167,139,250),.36)!important}\n'
      + 'html.hsn-pal-light #hsnLivePetDock{background:linear-gradient(135deg,#ffffff,var(--pal-surf-2,#f1f5f9))!important;border-color:rgba(var(--pal-line-rgb,99,102,241),.24)!important;color:var(--pal-ink,#0f172a)!important}\n'
      + 'html.hsn-pal-light .h3d-pet-name,html.hsn-pal-light .h3d-pet-bubble{color:var(--pal-ink,#0f172a)!important}\n'
      + 'html.hsn-pal-light .h3d-pet-mood{background:var(--pal-surf-1,#e0e7ff)!important;color:var(--pal-accent-text,#1e3a8a)!important}\n'
      + 'html.hsn-pal-light .h3d-pet-bond{color:var(--pal-accent-text,#1d4ed8)!important}\n'
      + 'html.hsn-pal-light .h3d-pill-btn.sec{background:var(--pal-surf-1,#e2e8f0)!important;color:var(--pal-ink,#0f172a)!important;border-color:rgba(var(--pal-line-rgb,99,102,241),.22)!important}\n'
      + 'html.hsn-pal-light #hsnIslandPetCheer{background:linear-gradient(135deg,#ffffff,var(--pal-surf-2,#f5f8fe))!important;border-color:rgba(var(--pal-line-rgb,99,102,241),.26)!important;color:var(--pal-ink,#0f172a)!important}\n'
      + '.h3d-hero-alive{animation:h3dPetBreath 3s ease-in-out infinite}\n'
      + '.h3d-hero-hop{animation:h3dPetHop .48s cubic-bezier(.22,1,.36,1)}\n'

      /* Boss 战 3D 纵深双层魔法阵 + 能量槽 + 3D 抛物线伤害字 */
      + '.h3d-boss-ring{position:absolute;left:50%;bottom:-10px;width:176px;height:176px;margin-left:-88px;pointer-events:none;z-index:0;'
      + 'border-radius:50%;border:3px solid rgba(56,189,248,.72);'
      + 'box-shadow:0 0 24px rgba(56,189,248,.52),inset 0 0 26px rgba(168,85,247,.44);'
      + 'background:radial-gradient(circle,rgba(56,189,248,.24) 0%,rgba(168,85,247,.12) 48%,transparent 72%);'
      + 'transform:perspective(560px) rotateX(74deg) scale(1);animation:h3dRingPulse 2.4s ease-in-out infinite}\n'
      + '.h3d-boss-ring::before{content:"";position:absolute;inset:18px;border-radius:50%;border:2px dashed rgba(251,191,36,.62);pointer-events:none}\n'
      + '@media (max-width:380px){#hsnLivePetDock{padding:10px 10px;gap:8px}.h3d-pet-avatar-btn{width:50px;height:50px}.h3d-pet-avatar-btn img{width:42px;height:42px}.h3d-pet-name{font-size:13px}.h3d-pet-bubble{font-size:12px}.h3d-pill-btn{padding:5px 8px;font-size:11px}}\n'
      + '@media (max-width:340px){#hsnLivePetDock{flex-wrap:wrap}.h3d-pet-actions{flex-direction:row;width:100%;justify-content:flex-end}}\n'
      + '#h3dUltWrap{position:relative;z-index:12;max-width:340px;margin:6px auto 4px;padding:6px 12px;border-radius:14px;'
      + 'background:rgba(15,23,42,.72);border:1px solid rgba(56,189,248,.38);color:#f8fafc;display:flex;align-items:center;gap:10px;font-size:12px;font-weight:800}\n'
      + 'html.hsn-bt-light #h3dUltWrap{background:rgba(255,255,255,.94)!important;border-color:rgba(79,70,229,.42)!important;color:#1e293b!important;box-shadow:0 3px 12px rgba(15,23,42,.09)!important}\n'
      + 'html.hsn-bt-light #h3dUltTrack{background:rgba(15,23,42,.12)!important}\n'
      + '#h3dUltTrack{flex:1;height:10px;border-radius:999px;background:rgba(255,255,255,.14);overflow:hidden}\n'
      + '#h3dUltFill{height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,#38bdf8,#a855f7,#f59e0b);transition:width .25s ease}\n'
      + '#h3dUltWrap.ready{border-color:#fbbf24;box-shadow:0 0 18px rgba(251,191,36,.45)}\n'
      + '#h3dBossFxCanvas{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:65;display:none}\n'
      + '.h3d-ult-banner{position:fixed;left:50%;top:22%;transform:translate(-50%,-50%) scale(.92);z-index:68;pointer-events:none;'
      + 'padding:9px 20px;border-radius:999px;background:linear-gradient(135deg,rgba(15,23,42,.92),rgba(88,28,135,.92));'
      + 'border:2px solid #fbbf24;color:#fef08a;font-size:16px;font-weight:900;letter-spacing:1px;'
      + 'box-shadow:0 12px 32px rgba(0,0,0,.45),0 0 24px rgba(251,191,36,.55);animation:h3dBannerPop 1.25s ease-out forwards}\n'
      + '.h3d-dmg-arc{position:fixed;pointer-events:none;z-index:67;font-size:20px;font-weight:900;color:#fef08a;'
      + 'text-shadow:0 2px 10px rgba(0,0,0,.65),0 0 12px rgba(251,191,36,.65);animation:h3dDmgRise .78s cubic-bezier(.18,.88,.32,1) forwards}\n'
      + '.h3d-dmg-arc.crit{font-size:25px;color:#f472b6;text-shadow:0 2px 12px rgba(0,0,0,.7),0 0 18px rgba(244,114,182,.8)}\n'

      /* 安全关键帧（零平面 rotate） */
      + '@keyframes h3dPetBreath{0%,100%{transform:translateY(0) scaleY(1) scaleX(1)}50%{transform:translateY(-3px) scaleY(1.03) scaleX(.98)}}\n'
      + '@keyframes h3dPetHop{0%{transform:translateY(0) scale(1)}35%{transform:translateY(-13px) scale(1.1,.94)}65%{transform:translateY(2px) scale(.95,1.06)}100%{transform:translateY(0) scale(1)}}\n'
      + '@keyframes h3dHeartFloat{0%{opacity:1;transform:translate(-50%,0) scale(.75)}100%{opacity:0;transform:translate(calc(-50% + var(--dx,0px)),-64px) scale(1.25)}}\n'
      + '@keyframes h3dRingPulse{0%,100%{transform:perspective(560px) rotateX(74deg) scale(.96);opacity:.78}50%{transform:perspective(560px) rotateX(74deg) scale(1.06);opacity:1}}\n'
      + '@keyframes h3dBannerPop{0%{opacity:0;transform:translate(-50%,-40%) scale(.8)}18%{opacity:1;transform:translate(-50%,-50%) scale(1.05)}78%{opacity:1;transform:translate(-50%,-52%) scale(1)}100%{opacity:0;transform:translate(-50%,-62%) scale(.96)}}\n'
      + '@keyframes h3dDmgRise{0%{opacity:1;transform:translate(-50%,0) scale(1.25)}55%{opacity:1;transform:translate(calc(-50% + var(--dx,0px)),-44px) scale(1.05)}100%{opacity:0;transform:translate(calc(-50% + var(--dx,0px)),-74px) scale(.82)}}\n';
    (document.head || document.documentElement).appendChild(st);
  }

  /* ── 2. 3D 天幕景深画布（首页 & 大陆地图） ── */
  function themePalette() {
    var cl = document.documentElement && document.documentElement.classList;
    if (cl && cl.contains('hsn-pal-sakura')) return { c1: 'rgba(244,114,182,', c2: 'rgba(192,132,252,', cloud: 'rgba(255,255,255,.26)' };
    if (cl && cl.contains('hsn-pal-cream')) return { c1: 'rgba(251,146,60,', c2: 'rgba(250,204,21,', cloud: 'rgba(255,255,255,.26)' };
    if (cl && cl.contains('hsn-pal-mint')) return { c1: 'rgba(52,211,153,', c2: 'rgba(45,212,191,', cloud: 'rgba(255,255,255,.24)' };
    if (cl && cl.contains('hsn-pal-cloud')) return { c1: 'rgba(99,102,241,', c2: 'rgba(56,189,248,', cloud: 'rgba(255,255,255,.26)' };
    if (cl && cl.contains('hsn-pal-violet')) return { c1: 'rgba(192,132,252,', c2: 'rgba(244,114,182,', cloud: 'rgba(237,233,254,.10)' };
    if (cl && cl.contains('hsn-pal-aurora')) return { c1: 'rgba(45,212,191,', c2: 'rgba(56,189,248,', cloud: 'rgba(204,251,241,.10)' };
    if (cl && cl.contains('hsn-pal-woods')) return { c1: 'rgba(74,222,128,', c2: 'rgba(253,224,71,', cloud: 'rgba(220,252,231,.10)' };
    var t = (document.body && document.body.dataset && document.body.dataset.theme) || 'cosmos';
    if (t === 'ocean') return { c1: 'rgba(125,211,252,', c2: 'rgba(56,189,248,', cloud: 'rgba(255,255,255,.16)' };
    if (t === 'forest') return { c1: 'rgba(167,243,208,', c2: 'rgba(253,224,71,', cloud: 'rgba(255,255,255,.15)' };
    if (t === 'pink' || t === 'peach') return { c1: 'rgba(251,207,232,', c2: 'rgba(253,186,116,', cloud: 'rgba(255,255,255,.18)' };
    if (t === 'rainbow') return { c1: 'rgba(253,224,71,', c2: 'rgba(196,181,253,', cloud: 'rgba(255,255,255,.18)' };
    return { c1: 'rgba(186,230,253,', c2: 'rgba(253,224,71,', cloud: 'rgba(226,232,240,.10)' };
  }

  function initSkyCanvas() {
    var k = pageKind();
    if (k !== 'home' && k !== 'land_map') return;
    if (document.getElementById('hsn3dSkyCanvas')) return;
    var c = document.createElement('canvas');
    c.id = 'hsn3dSkyCanvas';
    c.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(c, document.body.firstChild);
    _skyCanvas = c;
    _skyCtx = c.getContext && c.getContext('2d');
    if (!_skyCtx) return;

    function resize() {
      var w = window.innerWidth || 390;
      var h = window.innerHeight || 844;
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      _skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('scroll', function () {
      _scrollY = window.scrollY || window.pageYOffset || 0;
    }, { passive: true });

    window.addEventListener('pointermove', function (e) {
      if (!_enabled || _paused) return;
      var w = window.innerWidth || 390;
      var h = window.innerHeight || 844;
      _pointer.tx = ((e.clientX / w) - 0.5) * 2;
      _pointer.ty = ((e.clientY / h) - 0.5) * 2;
    }, { passive: true });

    try {
      window.addEventListener('deviceorientation', function (e) {
        if (!_enabled || _paused) return;
        if (typeof e.gamma === 'number' && typeof e.beta === 'number') {
          _pointer.tx = Math.max(-1, Math.min(1, e.gamma / 30));
          _pointer.ty = Math.max(-1, Math.min(1, (e.beta - 45) / 35));
        }
      }, { passive: true });
    } catch (e) {}

    _particles = [];
    for (var i = 0; i < 36; i++) {
      _particles.push({
        x: Math.random(),
        y: Math.random(),
        z: 0.35 + Math.random() * 0.95,
        r: 1.4 + Math.random() * 2.6,
        vx: (Math.random() - 0.5) * 0.00018,
        vy: -0.00008 - Math.random() * 0.00016,
        phase: Math.random() * Math.PI * 2,
        alt: i % 2 === 0
      });
    }
    _clouds = [];
    for (var j = 0; j < 6; j++) {
      _clouds.push({
        x: Math.random(),
        y: 0.08 + j * 0.14 + Math.random() * 0.05,
        z: 0.4 + (j % 3) * 0.35,
        w: 90 + Math.random() * 90,
        h: 26 + Math.random() * 18,
        vx: 0.00005 + Math.random() * 0.00007
      });
    }

    drawSkyFrame(true);
    if (!reducedMotion()) startSkyLoop();
  }

  function drawSkyFrame(staticOnly) {
    if (!_skyCtx || !_skyCanvas) return;
    var w = window.innerWidth || 390;
    var h = window.innerHeight || 844;
    var ctx = _skyCtx;
    ctx.clearRect(0, 0, w, h);
    if (!_enabled) return;
    if (document.body && (document.body.classList.contains('hsn-dia-on') || document.body.classList.contains('hsn-theme-only'))) return;

    _pointer.x += (_pointer.tx - _pointer.x) * 0.07;
    _pointer.y += (_pointer.ty - _pointer.y) * 0.07;
    var pal = themePalette();
    var now = Date.now() * 0.0016;

    /* 远景立体云带 */
    ctx.fillStyle = pal.cloud;
    for (var j = 0; j < _clouds.length; j++) {
      var cl = _clouds[j];
      if (!staticOnly) {
        cl.x += cl.vx * cl.z;
        if (cl.x > 1.25) cl.x = -0.25;
      }
      var cx = cl.x * w + _pointer.x * 16 * cl.z;
      var cy = ((cl.y * h - (_scrollY * 0.08 * cl.z)) % (h + 120) + (h + 120)) % (h + 120) - 60 + _pointer.y * 10 * cl.z;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cl.w * 0.5, cl.h * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cl.w * 0.24, cy + 4, cl.w * 0.34, cl.h * 0.42, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cl.w * 0.26, cy + 3, cl.w * 0.32, cl.h * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    /* 近/中/远三层流萤星光粒子 */
    for (var i = 0; i < _particles.length; i++) {
      var p = _particles[i];
      if (!staticOnly) {
        p.x += p.vx * p.z;
        p.y += p.vy * p.z;
        if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
        if (p.x < -0.05) p.x = 1.05;
        if (p.x > 1.05) p.x = -0.05;
      }
      var px = p.x * w + _pointer.x * 24 * p.z;
      var py = ((p.y * h - (_scrollY * 0.14 * p.z)) % (h + 40) + (h + 40)) % (h + 40) - 20 + _pointer.y * 16 * p.z;
      var a = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(now + p.phase));
      ctx.beginPath();
      ctx.fillStyle = (p.alt ? pal.c1 : pal.c2) + a.toFixed(2) + ')';
      ctx.arc(px, py, p.r * p.z, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function startSkyLoop() {
    if (_rafId || _paused || !_enabled || reducedMotion() || !_skyCtx) return;
    function step() {
      if (_paused || !_enabled || isPageHidden()) {
        _rafId = 0;
        return;
      }
      drawSkyFrame(false);
      _rafId = requestAnimationFrame(step);
    }
    _rafId = requestAnimationFrame(step);
  }

  /* ── 3. 3D 浮岛卡片与全息收藏卡 ── */
  function attach3DTilt(el, maxDeg, isHolo) {
    if (!el || el.__h3dBound) return;
    el.__h3dBound = true;
    if (isHolo) {
      el.classList.add('h3d-holo-card');
      if (!el.querySelector(':scope > .h3d-holo-foil')) {
        var foil = document.createElement('div');
        foil.className = 'h3d-holo-foil';
        foil.setAttribute('aria-hidden', 'true');
        el.appendChild(foil);
      }
    } else {
      el.classList.add('h3d-ready');
    }

    function applyPoint(clientX, clientY) {
      if (!_enabled || reducedMotion()) return;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var nx = Math.max(-1, Math.min(1, ((clientX - r.left) / r.width) * 2 - 1));
      var ny = Math.max(-1, Math.min(1, ((clientY - r.top) / r.height) * 2 - 1));
      var rx = (-ny * maxDeg).toFixed(2) + 'deg';
      var ry = (nx * maxDeg).toFixed(2) + 'deg';
      var gx = Math.round((nx + 1) * 50) + '%';
      var gy = Math.round((ny + 1) * 50) + '%';
      el.style.setProperty('--h3d-rx', rx);
      el.style.setProperty('--h3d-ry', ry);
      if (isHolo) {
        el.style.setProperty('--h3d-hx', gx);
        el.style.setProperty('--h3d-hy', gy);
        el.classList.add('h3d-holo-active');
      } else {
        el.style.setProperty('--h3d-gx', gx);
        el.style.setProperty('--h3d-gy', gy);
        el.classList.add('h3d-tilting');
      }
    }

    function reset() {
      el.classList.remove('h3d-tilting', 'h3d-holo-active');
      el.style.setProperty('--h3d-rx', '0deg');
      el.style.setProperty('--h3d-ry', '0deg');
    }

    el.addEventListener('pointermove', function (e) { applyPoint(e.clientX, e.clientY); }, { passive: true });
    el.addEventListener('pointerdown', function (e) { applyPoint(e.clientX, e.clientY); }, { passive: true });
    el.addEventListener('pointerleave', reset, { passive: true });
    el.addEventListener('pointercancel', reset, { passive: true });
    el.addEventListener('pointerup', function () { setTimeout(reset, 260); }, { passive: true });
  }

  function enhanceCards() {
    var k = pageKind();
    if (k === 'home') {
      var islands = document.querySelectorAll('a.island');
      for (var i = 0; i < islands.length; i++) attach3DTilt(islands[i], 6.5, false);
    }
    if (k === 'land_map') {
      var rings = document.querySelectorAll('.spot .ring');
      for (var r = 0; r < rings.length; r++) {
        rings[r].classList.add('h3d-spot-ring');
        attach3DTilt(rings[r], 10, false);
      }
    }
    if (k === 'boss_hall' || k === 'season_showcase') {
      var c = document.getElementById('card');
      if (c) attach3DTilt(c, 9.5, true);
    }
    var pcv = document.getElementById('pcvCard');
    if (pcv) attach3DTilt(pcv, 9, true);
    var bigCards = document.querySelectorAll('.hsn-card-big, .hc-detail-card');
    for (var b = 0; b < bigCards.length; b++) attach3DTilt(bigCards[b], 8.5, true);
  }

  /* ── 4. 活体互动宠物系统 ── */
  function spawnHearts(x, y) {
    var icons = ['❤️', '✨', '⭐', '💛'];
    for (var i = 0; i < 5; i++) {
      var s = document.createElement('span');
      s.className = 'h3d-heart-pop';
      s.textContent = icons[i % icons.length];
      s.style.left = (x + (Math.random() - 0.5) * 32) + 'px';
      s.style.top = (y - 6) + 'px';
      s.style.setProperty('--dx', Math.round((Math.random() - 0.5) * 56) + 'px');
      document.body.appendChild(s);
      (function (el) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 880); })(s);
    }
  }

  function petPat(anchorEl) {
    var b = readBond();
    var t = todayStr();
    if (b.today !== t) { b.today = t; b.todayPats = 0; }
    b.pats += 1;
    b.todayPats += 1;
    b.lastPatAt = Date.now();
    writeBond(b);
    playCuteChirp(b.pats % 5 === 0);

    var cheer = CHEERS[(b.pats - 1) % CHEERS.length];
    var m = moodOf(b.pats);

    /* 更新首页坞 */
    var dockBtn = document.getElementById('hsnLivePetBtn');
    if (dockBtn) {
      dockBtn.classList.remove('h3d-hop');
      void dockBtn.offsetWidth;
      dockBtn.classList.add('h3d-hop');
    }
    var moodEl = document.getElementById('hsnLivePetMood');
    if (moodEl) moodEl.textContent = m.emoji + ' ' + m.label;
    var bondEl = document.getElementById('hsnLivePetBond');
    if (bondEl) bondEl.textContent = '❤️ 亲密度 ' + b.pats;
    var bub = document.getElementById('hsnLivePetBubble');
    if (bub) { bub.__userPatted = true; bub.textContent = cheer; }

    /* 更新岛内宠物气泡 */
    var isCheer = document.getElementById('hsnIslandPetCheer');
    if (isCheer) {
      isCheer.textContent = m.emoji + ' ' + cheer + '（❤️ ' + b.pats + '）';
    }
    var hp = document.getElementById('heroPet');
    if (hp) {
      hp.classList.remove('h3d-hero-hop');
      void hp.offsetWidth;
      hp.classList.add('h3d-hero-hop');
    }

    var target = anchorEl || dockBtn || hp;
    if (target && target.getBoundingClientRect) {
      var r = target.getBoundingClientRect();
      if (r.width || r.height) spawnHearts(r.left + r.width / 2, r.top + r.height * 0.35);
    }
    clearTimeout(_bubbleTimer);
    return { bond: b, mood: m, cheer: cheer };
  }

  function updateToggleLabel() {
    var tb = document.getElementById('hsn3dToggleBtn');
    if (tb) tb.textContent = _enabled ? '✨ 3D开' : '✨ 3D关';
  }

  function readPetDisplayName() {
    try {
      var raw = String(localStorage.getItem('hansen_pet_name') || '').trim().replace(/[<>\u0000-\u001f\u007f]/g, '');
      if (raw) return raw.slice(0, 10);
    } catch (e) {}
    return '我的单词伙伴';
  }

  function refreshHomePetVisual() {
    if (isIslandFrameOpen()) return;
    var av = document.getElementById('hsnLivePetBtn');
    if (!av) return;
    var img = '';
    try { img = localStorage.getItem('hansen_pet_hero_img') || ''; } catch (e) {}
    if (img && /^[A-Za-z0-9_./-]+\.(?:webp|png|jpg|jpeg|gif|svg)(?:\?.*)?$/i.test(img)) {
      av.innerHTML = '<img src="' + img + '" alt="我的进化宠物">';
    } else {
      av.innerHTML = '<span class="h3d-pet-em">🐣</span>';
    }
    var nmEl = document.getElementById('hsnLivePetName');
    if (nmEl) nmEl.textContent = readPetDisplayName();
    var b = readBond();
    var m = moodOf(b.pats);
    var moodEl = document.getElementById('hsnLivePetMood');
    if (moodEl) moodEl.textContent = m.emoji + ' ' + m.label;
    var bondEl = document.getElementById('hsnLivePetBond');
    if (bondEl) bondEl.textContent = '❤️ 亲密度 ' + b.pats;
    var bub = document.getElementById('hsnLivePetBubble');
    if (bub && !bub.__userPatted) {
      var dueN = 0;
      try {
        if (window.HansenLearningLab && window.HansenLearningLab.srs && typeof window.HansenLearningLab.srs.summary === 'function') {
          dueN = Number(window.HansenLearningLab.srs.summary().due) || 0;
        }
      } catch (e) {}
      if (dueN > 0) {
        bub.textContent = '记忆雷达发现 ' + dueN + ' 个快忘词，点下方「🧠 记忆雷达」30 秒抢救吧！';
      } else if (b.todayPats === 0) {
        bub.textContent = '欢迎回来！点我摸摸头充能，今天一起攻下一座新单词岛吧~';
      } else {
        bub.textContent = '今天已经互动 ' + b.todayPats + ' 次啦，冒险状态满格！✨';
      }
    }
  }

  function mountHomePetDock() {
    if (pageKind() !== 'home') return;
    if (document.getElementById('hsnLivePetDock')) return;
    var islands = document.querySelector('section.islands');
    if (!islands || !islands.parentNode) return;
    var b = readBond();
    var m = moodOf(b.pats);
    var dock = document.createElement('div');
    dock.id = 'hsnLivePetDock';
    dock.setAttribute('role', 'region');
    dock.setAttribute('aria-label', '活体互动宠物伙伴');
    dock.innerHTML = ''
      + '<button type="button" class="h3d-pet-avatar-btn" id="hsnLivePetBtn" aria-label="摸摸我的宠物伙伴"><span class="h3d-pet-em">🐣</span></button>'
      + '<div class="h3d-pet-body">'
      +   '<div class="h3d-pet-top">'
      +     '<span class="h3d-pet-name" id="hsnLivePetName">我的单词伙伴</span>'
      +     '<span class="h3d-pet-mood" id="hsnLivePetMood">' + m.emoji + ' ' + m.label + '</span>'
      +     '<span class="h3d-pet-bond" id="hsnLivePetBond">❤️ 亲密度 ' + b.pats + '</span>'
      +   '</div>'
      +   '<div class="h3d-pet-bubble" id="hsnLivePetBubble">点我摸摸头互动一下吧！每天背词我都会陪你进化哦~</div>'
      + '</div>'
      + '<div class="h3d-pet-actions">'
      +   '<button type="button" class="h3d-pill-btn" id="hsnLivePetPatBtn">摸摸头 ❤️</button>'
      +   '<button type="button" class="h3d-pill-btn sec" id="hsn3dToggleBtn">✨ 3D开</button>'
      + '</div>';
    islands.parentNode.insertBefore(dock, islands);
    refreshHomePetVisual();
    updateToggleLabel();
    var btn = document.getElementById('hsnLivePetBtn');
    var patBtn = document.getElementById('hsnLivePetPatBtn');
    var togBtn = document.getElementById('hsn3dToggleBtn');
    if (btn) btn.addEventListener('click', function () { petPat(btn); });
    if (patBtn) patBtn.addEventListener('click', function () { petPat(btn); });
    if (togBtn) togBtn.addEventListener('click', function () { savePref(!_enabled); });
  }

  function mountIslandLivePet() {
    if (pageKind() !== 'island') return;
    var hp = document.getElementById('heroPet');
    if (!hp) return;
    hp.classList.add('h3d-hero-alive');
    if (!hp.__h3dPetTap) {
      hp.__h3dPetTap = true;
      hp.addEventListener('pointerdown', function () {
        var r = hp.getBoundingClientRect();
        if (r.width || r.height) spawnHearts(r.left + r.width / 2, r.top + 10);
      }, { passive: true });
    }
    if (!document.getElementById('hsnIslandPetCheer')) {
      var heroCard = (typeof hp.closest === 'function' && hp.closest('.hero')) || null;
      var hostParent = (heroCard && heroCard.parentNode) ? heroCard.parentNode : hp.parentNode;
      if (hostParent) {
        var b = readBond();
        var m = moodOf(b.pats);
        var pill = document.createElement('button');
        pill.type = 'button';
        pill.id = 'hsnIslandPetCheer';
        pill.setAttribute('aria-label', '和宠物伙伴打招呼');
        pill.textContent = m.emoji + ' 点我摸摸宠物伙伴打气！（❤️ ' + b.pats + '）';
        pill.addEventListener('click', function (e) {
          e.stopPropagation();
          petPat(pill);
        });
        if (heroCard && heroCard.parentNode) {
          if (heroCard.nextSibling) heroCard.parentNode.insertBefore(pill, heroCard.nextSibling);
          else heroCard.parentNode.appendChild(pill);
        } else if (hp.nextSibling) {
          hp.parentNode.insertBefore(pill, hp.nextSibling);
        } else {
          hp.parentNode.appendChild(pill);
        }
      }
    }
  }

  /* ── 5. Boss 战 3D 纵深魔法阵 + 连击能量槽 + 终极奥义光刃 ── */
  function removeBossUltBar() {
    var wrap = document.getElementById('h3dUltWrap');
    if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap);
  }

  function ensureBossStage(force) {
    if (pageKind() !== 'island') return;
    var bs = document.getElementById('bossScreen');
    if (!bs || !bs.classList.contains('active')) { removeBossUltBar(); return; }
    var sp = document.getElementById('bossSprite');
    /* 仅在真正进入 Boss 战斗（#bossSprite 已渲染）时才挂载魔法阵与能量槽，选关网格屏保持绝对清爽 */
    if (!sp && !force) { removeBossUltBar(); return; }
    if (sp && sp.parentNode && !sp.parentNode.querySelector('.h3d-boss-ring')) {
      var ring = document.createElement('div');
      ring.className = 'h3d-boss-ring';
      ring.setAttribute('aria-hidden', 'true');
      sp.parentNode.style.position = sp.parentNode.style.position || 'relative';
      sp.parentNode.insertBefore(ring, sp);
    }
    if (!document.getElementById('h3dUltWrap')) {
      var wrap = document.createElement('div');
      wrap.id = 'h3dUltWrap';
      wrap.innerHTML = '<span id="h3dComboLbl">⚡ 连击 x0</span>'
        + '<div id="h3dUltTrack"><div id="h3dUltFill"></div></div>'
        + '<span id="h3dUltPct">0%</span>';
      var anchor = sp && sp.parentNode ? sp.parentNode : bs.firstChild;
      if (anchor && anchor.parentNode) {
        if (anchor.nextSibling) anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
        else anchor.parentNode.appendChild(wrap);
      } else {
        bs.appendChild(wrap);
      }
    }
  }

  function paintUltBar() {
    var fill = document.getElementById('h3dUltFill');
    var lbl = document.getElementById('h3dComboLbl');
    var pct = document.getElementById('h3dUltPct');
    var wrap = document.getElementById('h3dUltWrap');
    if (fill) fill.style.width = Math.min(100, _energy) + '%';
    if (lbl) lbl.textContent = '⚡ 连击 x' + _combo;
    if (pct) pct.textContent = Math.min(100, _energy) + '%';
    if (wrap) wrap.classList.toggle('ready', _energy >= 75);
  }

  function spawnArcDamage(bossEl, dmg, isCrit) {
    if (!bossEl || !bossEl.getBoundingClientRect) return;
    var r = bossEl.getBoundingClientRect();
    if (!r.width && !r.height) return;
    var el = document.createElement('div');
    el.className = 'h3d-dmg-arc' + (isCrit ? ' crit' : '');
    el.textContent = (isCrit ? '💥 暴击 ' : '✨ -') + (Number(dmg) || 1);
    el.style.left = (r.left + r.width / 2 + (Math.random() - 0.5) * 44) + 'px';
    el.style.top = (r.top + r.height * 0.25) + 'px';
    el.style.setProperty('--dx', Math.round((Math.random() - 0.5) * 70) + 'px');
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 820);
  }

  function ensureBossFxCanvas() {
    if (_bossFxCanvas && _bossFxCtx) return _bossFxCtx;
    var c = document.createElement('canvas');
    c.id = 'h3dBossFxCanvas';
    c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    _bossFxCanvas = c;
    _bossFxCtx = c.getContext && c.getContext('2d');
    return _bossFxCtx;
  }

  function triggerBossUltimate(bossEl) {
    _ultCount += 1;
    _energy = 0;
    paintUltBar();
    playCuteChirp(true);

    /* 终极奥义横幅（零全屏闪白、零震屏） */
    var ban = document.createElement('div');
    ban.className = 'h3d-ult-banner';
    ban.textContent = '⚡ 终极奥义 · 星海光刃！';
    document.body.appendChild(ban);
    setTimeout(function () { if (ban.parentNode) ban.parentNode.removeChild(ban); }, 1300);

    if (!_enabled || reducedMotion() || isPageHidden()) return;
    var ctx = ensureBossFxCanvas();
    if (!ctx || !_bossFxCanvas) return;

    var w = window.innerWidth || 390;
    var h = window.innerHeight || 844;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    _bossFxCanvas.width = Math.round(w * dpr);
    _bossFxCanvas.height = Math.round(h * dpr);
    _bossFxCanvas.style.display = 'block';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var cx = w * 0.5, cy = h * 0.34;
    if (bossEl && bossEl.getBoundingClientRect) {
      var r = bossEl.getBoundingClientRect();
      if (r.width || r.height) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    }

    _bossFxWaves.push({ x: cx, y: cy, r: 16, maxR: Math.min(w, h) * 0.44, a: 0.92, col: '#38bdf8' });
    _bossFxWaves.push({ x: cx, y: cy, r: 6, maxR: Math.min(w, h) * 0.34, a: 0.88, col: '#fbbf24' });
    _bossFxRibbons.push({ y: cy, t: 0, dur: 28, col1: '#38bdf8', col2: '#f472b6' });
    for (var i = 0; i < 28; i++) {
      var ang = (Math.PI * 2 * i) / 28 + Math.random() * 0.15;
      var spd = 2.4 + Math.random() * 4.2;
      _bossFxSparks.push({
        x: cx, y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.8,
        r: 2 + Math.random() * 3,
        life: 1,
        col: i % 3 === 0 ? '#fef08a' : (i % 3 === 1 ? '#38bdf8' : '#f472b6')
      });
    }

    if (!_bossFxRaf) {
      function tick() {
        if (isPageHidden()) {
          _bossFxWaves.length = 0; _bossFxSparks.length = 0; _bossFxRibbons.length = 0;
          if (_bossFxCanvas) _bossFxCanvas.style.display = 'none';
          _bossFxRaf = 0;
          return;
        }
        ctx.clearRect(0, 0, w, h);

        /* 光带扫掠 */
        for (var ri = _bossFxRibbons.length - 1; ri >= 0; ri--) {
          var rb = _bossFxRibbons[ri];
          rb.t += 1;
          var p = rb.t / rb.dur;
          if (p >= 1) { _bossFxRibbons.splice(ri, 1); continue; }
          var x0 = -w * 0.25 + (w * 1.5) * p;
          var grd = ctx.createLinearGradient(x0 - 110, rb.y - 24, x0 + 110, rb.y + 24);
          grd.addColorStop(0, 'rgba(56,189,248,0)');
          grd.addColorStop(0.5, 'rgba(254,240,138,' + (0.78 * (1 - p)).toFixed(2) + ')');
          grd.addColorStop(1, 'rgba(244,114,182,0)');
          ctx.strokeStyle = grd;
          ctx.lineWidth = 10 * (1 - p * 0.5);
          ctx.beginPath();
          ctx.moveTo(x0 - 110, rb.y + 18);
          ctx.lineTo(x0 + 110, rb.y - 18);
          ctx.stroke();
        }

        /* 立体透视冲击环 */
        for (var wi = _bossFxWaves.length - 1; wi >= 0; wi--) {
          var wv = _bossFxWaves[wi];
          wv.r += (wv.maxR - wv.r) * 0.14 + 2.2;
          wv.a *= 0.9;
          if (wv.a < 0.03 || wv.r >= wv.maxR) { _bossFxWaves.splice(wi, 1); continue; }
          ctx.save();
          ctx.globalAlpha = wv.a;
          ctx.strokeStyle = wv.col;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(wv.x, wv.y, wv.r, wv.r * 0.42, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        /* 星海火花 */
        for (var si = _bossFxSparks.length - 1; si >= 0; si--) {
          var spk = _bossFxSparks[si];
          spk.x += spk.vx;
          spk.y += spk.vy;
          spk.vy += 0.08;
          spk.life -= 0.032;
          if (spk.life <= 0) { _bossFxSparks.splice(si, 1); continue; }
          ctx.save();
          ctx.globalAlpha = spk.life;
          ctx.fillStyle = spk.col;
          ctx.beginPath();
          ctx.arc(spk.x, spk.y, spk.r * spk.life, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (_bossFxWaves.length || _bossFxSparks.length || _bossFxRibbons.length) {
          _bossFxRaf = requestAnimationFrame(tick);
        } else {
          if (_bossFxCanvas) _bossFxCanvas.style.display = 'none';
          _bossFxRaf = 0;
        }
      }
      _bossFxRaf = requestAnimationFrame(tick);
    }
  }

  function wrapWeaponFx() {
    if (pageKind() !== 'island') return;
    function hook() {
      var orig = window.HansenWeaponFx;
      if (typeof orig !== 'function' || orig.__h3dWrapped) return;
      var wrapped = function (weaponLvl, bossEl, dmg, isCrit) {
        var res = orig.apply(this, arguments);
        try {
          ensureBossStage();
          _combo += 1;
          _energy = Math.min(100, _energy + (isCrit ? 35 : 25));
          paintUltBar();
          spawnArcDamage(bossEl || document.getElementById('bossSprite'), dmg, !!isCrit);
          if (_energy >= 100) triggerBossUltimate(bossEl || document.getElementById('bossSprite'));
        } catch (e) {}
        return res;
      };
      wrapped.__h3dWrapped = true;
      window.HansenWeaponFx = wrapped;
    }
    hook();
    /* hansen_weapon_fx.js 可能异步延后加载，观察窗口就绪后补挂一次 */
    if (typeof window.HansenWeaponFx !== 'function') {
      window.addEventListener('load', function () { setTimeout(hook, 400); }, { once: true });
    }
  }

  /* ── 6. 生命周期联动（保活藏页零能耗） ── */
  function pause() {
    _paused = true;
    if (_rafId) { cancelAnimationFrame(_rafId); _rafId = 0; }
  }

  function resume() {
    _paused = false;
    if (!_enabled || isPageHidden()) return;
    if (_skyCtx) {
      if (reducedMotion()) drawSkyFrame(true);
      else startSkyLoop();
    }
    if (pageKind() === 'home') refreshHomePetVisual();
  }

  function setupObservers() {
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pause();
      else resume();
    });

    /* 首页外壳打开/关闭岛屿时即时暂停/恢复 3D 天幕，绝不消耗岛内帧率 */
    var wrap = document.getElementById('islandFrameWrap');
    if (wrap && typeof MutationObserver === 'function') {
      new MutationObserver(function () {
        if (isIslandFrameOpen()) pause();
        else resume();
      }).observe(wrap, { attributes: true, attributeFilter: ['style'] });
    }

    /* 仅定点监听 #bossScreen 自身 class 与 #bossContent 子节点（选关网格→真 Boss 战瞬间自动挂载/退回即清理） */
    var bs = document.getElementById('bossScreen');
    if (bs && typeof MutationObserver === 'function') {
      new MutationObserver(function () {
        if (bs.classList.contains('active')) {
          _combo = 0; _energy = 0;
          ensureBossStage(false);
          setTimeout(function () { ensureBossStage(false); }, 120);
          paintUltBar();
          wrapWeaponFx();
        } else {
          _combo = 0; _energy = 0;
          removeBossUltBar();
          if (_bossFxCanvas) _bossFxCanvas.style.display = 'none';
        }
      }).observe(bs, { attributes: true, attributeFilter: ['class'] });
      var bc = document.getElementById('bossContent');
      if (bc) {
        new MutationObserver(function () {
          if (bs.classList.contains('active')) {
            ensureBossStage(false);
            paintUltBar();
          }
        }).observe(bc, { childList: true });
      }
    }

    /* 仅监听 document.body 直接子节点（#petCardViewer 挂在 body 下，零子树遍历开销） */
    if (document.body && typeof MutationObserver === 'function') {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var added = muts[i].addedNodes;
          for (var n = 0; n < added.length; n++) {
            var nd = added[n];
            if (nd && nd.nodeType === 1 && (nd.id === 'petCardViewer' || (nd.querySelector && nd.querySelector('#pcvCard')))) {
              setTimeout(enhanceCards, 40);
            }
          }
        }
      }).observe(document.body, { childList: true });
    }

    /* 大陆地图节点在页面脚本中动态插入 #stage：监听一次同步挂 3D 倾角 */
    var k = pageKind();
    if (k === 'land_map') {
      var stg = document.getElementById('stage');
      if (stg && typeof MutationObserver === 'function') {
        new MutationObserver(function () { enhanceCards(); }).observe(stg, { childList: true });
      }
      setTimeout(enhanceCards, 180);
    }

    /* Boss殿堂 / 赛季展厅进入纯壁纸模式（header 隐藏）时同步隐藏全息光泽，保持壁纸纯净 */
    if (k === 'boss_hall' || k === 'season_showcase') {
      var hdr = document.querySelector('header');
      if (hdr && typeof MutationObserver === 'function') {
        var syncWp = function () {
          try { document.documentElement.classList.toggle('h3d-wallpaper', hdr.style.display === 'none'); } catch (e) {}
        };
        syncWp();
        new MutationObserver(syncWp).observe(hdr, { attributes: true, attributeFilter: ['style'] });
      }
    }

    /* 账号切换时重置内存状态并刷新首页活体宠物视觉，严防跨账号视觉残留 */
    var onAccountReset = function () {
      _combo = 0; _energy = 0;
      var bub = document.getElementById('hsnLivePetBubble');
      if (bub) bub.__userPatted = false;
      if (pageKind() === 'home' && !isIslandFrameOpen()) refreshHomePetVisual();
    };
    document.addEventListener('hsn-auth-changed', onAccountReset);
    document.addEventListener('hsn-account-uid-changed', onAccountReset);
  }

  function boot() {
    loadPref();
    injectStyles();
    try { document.documentElement.classList.toggle('h3d-off', !_enabled); } catch (e) {}
    initSkyCanvas();
    enhanceCards();
    mountHomePetDock();
    mountIslandLivePet();
    wrapWeaponFx();
    setupObservers();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  window.Hansen3DStage = {
    version: 1172,
    isEnabled: function () { return _enabled; },
    setEnabled: savePref,
    petPat: petPat,
    getBond: readBond,
    refreshPet: refreshHomePetVisual,
    getCombo: function () { return { combo: _combo, energy: _energy, ultimates: _ultCount }; },
    triggerUltimateForTest: function () {
      ensureBossStage(true);
      _combo = Math.max(_combo + 1, 4);
      _energy = 100;
      paintUltBar();
      triggerBossUltimate(document.getElementById('bossSprite'));
      return { combo: _combo, ultimates: _ultCount };
    },
    pause: pause,
    resume: resume,
    isPaused: function () { return _paused || !_rafId; },
    stats: function () {
      return {
        page: pageKind(),
        enabled: _enabled,
        paused: _paused,
        hasSkyCanvas: !!_skyCanvas,
        tiltedIslands: document.querySelectorAll('a.island.h3d-ready').length,
        holoCards: document.querySelectorAll('.h3d-holo-card').length,
        hasLivePetDock: !!document.getElementById('hsnLivePetDock'),
        hasIslandPetCheer: !!document.getElementById('hsnIslandPetCheer'),
        ultimates: _ultCount
      };
    }
  };
})();
