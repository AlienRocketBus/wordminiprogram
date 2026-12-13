/* hansen_world_plus_v1171.js —— v1171 世界扩展包：
 *   1. 双人合作共打超级 Boss（真实双手机腾讯云开发联机房 + 离线伙伴助战，合击破盾共享宝箱）
 *   2. 班级 / 家庭挑战杯（一键生成确定性口令 CUP-XXXX，支持自定义词单开赛 + 领奖台战报）
 *   3. 我的立体奇幻家园岛（Canvas 动态立体小岛 + 直接点画布建筑升级 + 自动同步 27 岛背词/Boss星币）
 *   4. 家长 / 老师高清学习周报长图（750×1120 Canvas + 微信长按保存 img + 27 岛真实聚合 + 7天学习柱状图）
 *   5. 自定义词单 & 教材分级词库（小学低/高段/初中预设 + 粘贴听写表 + 删除/开杯赛/自然拼读提示）
 *
 * 严格遵守全站红线：
 *   - 零 毛玻璃滤镜、零平面非零 rotate、零闪白、零震屏、零外网 CDN
 *   - 首页在岛屿打开时零 localStorage 轮询、零后台计时器
 *   - 全部新增键 hansen_home_island_v1171 / hansen_custom_vocab_v1171 / hansen_class_cup_v1171 / hansen_coop_boss_v1171 自动纳入全局备份与换号清理
 */
(function () {
  'use strict';
  if (window.__hsnWorldPlusV1171) return;
  window.__hsnWorldPlusV1171 = true;

  var HOME_KEY = 'hansen_home_island_v1171';
  var VOCAB_KEY = 'hansen_custom_vocab_v1171';
  var CUP_KEY = 'hansen_class_cup_v1171';
  var COOP_KEY = 'hansen_coop_boss_v1171';
  var DAY_MS = 86400000;

  var ISLAND_MAP = [
    ['action', 'wordIslandVerbs'], ['adjective', 'wordIslandAdj'], ['animal', 'wordIslandAnimal'],
    ['body', 'wordIslandBody'], ['city', 'wordIslandCity'], ['clothes', 'wordIslandClothes'],
    ['color', 'wordIslandColorNum'], ['family', 'wordIslandFamily'], ['food', 'wordIslandFood'],
    ['home', 'wordIslandHouse'], ['job', 'wordIslandPeople'], ['nature', 'wordIslandNature'],
    ['question', 'wordIslandPronouns'], ['school', 'wordIslandSchool'], ['sports', 'wordIslandSports'],
    ['time', 'wordIslandTime'], ['traffic', 'wordIslandTransport'], ['treasure', 'wordIslandMisc'],
    ['season', 'wordIslandSeason']
  ];

  var _tab = 'coop';
  var _coop = null;
  var _coopWaitCancel = null;
  var _coopPollTimer = 0;
  var _cup = null;
  var _customPractice = null;
  var _homeRaf = 0;
  var _homeAnimT = 0;
  var _lastFocusEl = null;
  var _backUnsub = null;
  var _prevBodyOverflow = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  function reducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }

  function isIslandFrameOpen() {
    try {
      var w = document.getElementById('islandFrameWrap');
      return !!(w && w.style && w.style.display && w.style.display !== 'none');
    } catch (e) { return false; }
  }

  function pageKind() {
    var p = '';
    try { p = (location.pathname || '').split('/').pop().toLowerCase(); } catch (e) {}
    if (!p || p === 'index.html') return 'home';
    return 'other';
  }

  function notifyChange(k) {
    try { if (window.__hsnChangeNotify) window.__hsnChangeNotify(k); } catch (e) {}
  }

  function speakText(text) {
    if (!text || document.hidden || isIslandFrameOpen()) return;
    try {
      if (window.HansenMute && typeof window.HansenMute.isMuted === 'function' && window.HansenMute.isMuted()) return;
      if (localStorage.getItem('hansen_muted') === '1') return;
      if (typeof window.speak === 'function') { window.speak(text); return; }
      if (window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function') {
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(String(text));
        u.lang = 'en-US'; u.rate = 0.92;
        window.speechSynthesis.speak(u);
      }
    } catch (e) {}
  }

  function copyTextReliable(txt) {
    var ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(txt)['catch'](function () {});
        ok = true;
      }
    } catch (e) {}
    if (!ok) {
      try {
        var ta = document.createElement('textarea');
        ta.value = txt;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        ok = !!document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e) {}
    }
    return ok;
  }

  function phonicsTipOf(word) {
    try {
      if (window.HansenLearningLab && window.HansenLearningLab.phonics && typeof window.HansenLearningLab.phonics.split === 'function') {
        var parts = window.HansenLearningLab.phonics.split(word);
        if (parts && parts.length > 1) return parts.join(' · ');
      }
    } catch (e) {}
    return '';
  }

  function readPlayerName() {
    var nm = '';
    try {
      if (window.HansenSbProfile && typeof window.HansenSbProfile.displayName === 'function') {
        nm = window.HansenSbProfile.displayName() || '';
      }
    } catch (e) {}
    if (!nm) {
      try {
        var p = JSON.parse(localStorage.getItem('hansen_sb_profile_v1002') || 'null');
        if (p && p.name) nm = String(p.name);
      } catch (e) {}
    }
    if (!nm) {
      try {
        var a = JSON.parse(localStorage.getItem('hansen_auth_v1004') || 'null');
        if (a && (a.nick || a.name)) nm = String(a.nick || a.name);
      } catch (e) {}
    }
    nm = String(nm || '').trim().replace(/[<>]/g, '').slice(0, 14);
    return nm || '小冒险家';
  }

  function getGlobalVocabFlat() {
    var out = [], seen = {};
    function push(w) {
      if (!w || !w.en) return;
      var k = String(w.en).trim().toLowerCase();
      if (!k || seen[k]) return;
      seen[k] = 1;
      out.push({ en: String(w.en).trim(), cn: String(w.cn || ''), pn: String(w.pn || '') });
    }
    if (window.HANSEN_VOCAB_ALL && typeof window.HANSEN_VOCAB_ALL === 'object') {
      Object.keys(window.HANSEN_VOCAB_ALL).sort().forEach(function (k) {
        var arr = window.HANSEN_VOCAB_ALL[k];
        if (Array.isArray(arr)) arr.forEach(push);
      });
    }
    if (!out.length) {
      out = [
        { en: 'apple', cn: '苹果' }, { en: 'tiger', cn: '老虎' }, { en: 'cloud', cn: '云朵' },
        { en: 'smile', cn: '微笑' }, { en: 'music', cn: '音乐' }, { en: 'dream', cn: '梦想' },
        { en: 'planet', cn: '行星' }, { en: 'rainbow', cn: '彩虹' }, { en: 'library', cn: '图书馆' },
        { en: 'journey', cn: '旅程' }, { en: 'courage', cn: '勇气' }, { en: 'dolphin', cn: '海豚' },
        { en: 'elephant', cn: '大象' }, { en: 'adventure', cn: '冒险' }, { en: 'butterfly', cn: '蝴蝶' },
        { en: 'wonderful', cn: '精彩的' }, { en: 'astronaut', cn: '宇航员' }, { en: 'watermelon', cn: '西瓜' }
      ];
    }
    return out;
  }

  /* ── 真实 27 岛学习进度聚合器（仅在打开周报/家园岛时按需读取，首页空闲零开销） ── */
  function collectRealIslandStats() {
    var learnedSets = {};
    var wrongCounts = {};
    var bossesBeaten = 0;
    var vocabAll = (window.HANSEN_VOCAB_ALL && typeof window.HANSEN_VOCAB_ALL === 'object') ? window.HANSEN_VOCAB_ALL : {};

    var idToKey = {};
    ISLAND_MAP.forEach(function (pair) { idToKey[pair[0]] = pair[1]; });
    function vocabListOf(id) {
      var sk = idToKey[id] || id;
      if (Array.isArray(vocabAll[sk])) return vocabAll[sk];
      if (Array.isArray(vocabAll[id])) return vocabAll[id];
      return null;
    }

    function ensureSet(id) { return learnedSets[id] || (learnedSets[id] = {}); }
    function addWrong(id, idx, cnt) {
      var n = Math.max(0, Math.floor(Number(cnt) || 0));
      if (!n) return;
      var list = vocabListOf(id);
      var w = list && list[Number(idx)];
      if (!w || !w.en) return;
      var k = String(w.en).trim().toLowerCase();
      if (!wrongCounts[k] || n > wrongCounts[k].cnt) {
        wrongCounts[k] = { en: String(w.en).trim(), cn: String(w.cn || ''), cnt: n };
      }
    }

    /* 1. 优先复用权威进度账本内存缓存 HansenCanonical.readRO()（严禁绕过缓存直接解析原文） */
    try {
      var cp = (window.HansenCanonical && typeof window.HansenCanonical.readRO === 'function')
        ? window.HansenCanonical.readRO() : null;
      if (cp && cp.islands && typeof cp.islands === 'object') {
        Object.keys(cp.islands).forEach(function (id) {
          var rec = cp.islands[id];
          if (!rec) return;
          var st = ensureSet(id);
          if (Array.isArray(rec.learned)) {
            for (var i = 0; i < rec.learned.length; i++) st[String(rec.learned[i])] = 1;
          }
          if (rec.wrongs && typeof rec.wrongs === 'object') {
            Object.keys(rec.wrongs).forEach(function (ix) { addWrong(id, ix, rec.wrongs[ix]); });
          }
        });
      }
    } catch (e) {}

    /* 2. 常规 18 岛 + 星海终战 + land1..8 传统存档（并集去重 + 累加 Boss 胜场） */
    ISLAND_MAP.forEach(function (pair) {
      var id = pair[0], key = pair[1];
      try {
        var raw = localStorage.getItem(key);
        if (!raw) return;
        var o = JSON.parse(raw);
        if (!o || typeof o !== 'object') return;
        var st = ensureSet(id);
        if (Array.isArray(o.learned)) {
          for (var i = 0; i < o.learned.length; i++) st[String(o.learned[i])] = 1;
        }
        if (o.wrongs && typeof o.wrongs === 'object') {
          Object.keys(o.wrongs).forEach(function (ix) { addWrong(id, ix, o.wrongs[ix]); });
        }
        if (o.stats && typeof o.stats === 'object') {
          bossesBeaten += Math.max(0, Math.floor(Number(o.stats.bossBeaten) || 0));
        }
      } catch (e) {}
    });

    for (var li = 1; li <= 8; li++) {
      try {
        var lraw = localStorage.getItem('wordIslandLand' + li);
        if (!lraw) continue;
        var lo = JSON.parse(lraw);
        if (!lo || typeof lo !== 'object') continue;
        var stS = ensureSet('season');
        var off = (li - 1) * 30;
        if (Array.isArray(lo.learned)) {
          for (var j = 0; j < lo.learned.length; j++) stS[String(off + Number(lo.learned[j]))] = 1;
        }
        if (lo.wrongs && typeof lo.wrongs === 'object') {
          Object.keys(lo.wrongs).forEach(function (ix) { addWrong('season', off + Number(ix), lo.wrongs[ix]); });
        }
        if (lo.stats && typeof lo.stats === 'object') {
          bossesBeaten += Math.max(0, Math.floor(Number(lo.stats.bossBeaten) || 0));
        }
      } catch (e) {}
    }

    var mastered = 0, islandsActive = 0, islandsCleared = 0;
    Object.keys(learnedSets).forEach(function (id) {
      var n = Object.keys(learnedSets[id]).length;
      mastered += n;
      if (n > 0) islandsActive++;
      var vlist = vocabListOf(id);
      var cap = Array.isArray(vlist) ? vlist.length : 30;
      if (cap > 0 && n >= cap) islandsCleared++;
    });

    var weakWords = Object.keys(wrongCounts).map(function (k) { return wrongCounts[k]; })
      .sort(function (a, b) { return b.cnt - a.cnt; }).slice(0, 3);

    /* 计算近 7 天真实活跃度（来自 SRS 复习时间戳 + 班级杯战绩 + 每日签到连签） */
    var daily7 = [0, 0, 0, 0, 0, 0, 0];
    var now = Date.now();
    var todayMid = new Date();
    todayMid.setHours(23, 59, 59, 999);
    var endMs = todayMid.getTime();

    function bumpDay(ts, weight) {
      var n = Number(ts) || 0;
      if (!n || n > endMs + DAY_MS) return;
      var diff = Math.floor((endMs - n) / DAY_MS);
      if (diff >= 0 && diff < 7) daily7[6 - diff] += (weight || 1);
    }

    try {
      var srsMap = JSON.parse(localStorage.getItem('hansen_srs_fsrs_v1170') || 'null');
      if (srsMap && typeof srsMap === 'object') {
        Object.keys(srsMap).forEach(function (k) {
          var c = srsMap[k];
          if (c && c.lastAt) bumpDay(c.lastAt, 1);
        });
      }
    } catch (e) {}
    try {
      var cups = readCupRecords();
      cups.forEach(function (r) { bumpDay(r.at, Math.max(1, r.correct || 1)); });
    } catch (e) {}
    try {
      var streak = Math.min(7, Math.max(0, Math.floor(Number(localStorage.getItem('hansen_checkin_streak')) || 0)));
      for (var s = 0; s < streak; s++) {
        if (daily7[6 - s] === 0) daily7[6 - s] = 2;
      }
    } catch (e) {}
    if (mastered > 0 && daily7[6] === 0) daily7[6] = Math.min(20, mastered);

    return {
      mastered: mastered,
      islandsActive: islandsActive,
      islandsCleared: islandsCleared,
      bossesBeaten: bossesBeaten,
      weakWords: weakWords,
      daily7: daily7
    };
  }

  /* ── 1. 家园岛建筑系统（hansen_home_island_v1171） ── */
  var BUILDINGS = [
    { id: 'library', name: '魔法图书馆', icon: '🏛️', cost: 0, x: 0.24, y: 0.44, col: '#60a5fa', desc: '收藏你掌握的每一个单词宝藏' },
    { id: 'lighthouse', name: '星海灯塔', icon: '🗼', cost: 15, x: 0.78, y: 0.36, col: '#fbbf24', desc: '照亮 27 座群岛的冒险航路' },
    { id: 'treehouse', name: '宠物树屋', icon: '🌳', cost: 20, x: 0.50, y: 0.32, col: '#34d399', desc: '36 阶宠物最爱在这里休息充电' },
    { id: 'fountain', name: '彩虹喷泉', icon: '⛲', cost: 25, x: 0.50, y: 0.58, col: '#38bdf8', desc: '连胜喷出梦幻彩虹水花' },
    { id: 'statue', name: 'Boss 荣耀碑', icon: '🐉', cost: 35, x: 0.22, y: 0.68, col: '#f472b6', desc: '铭刻击败历代守护 Boss 的辉煌' },
    { id: 'orchard', name: '樱花果园', icon: '🌸', cost: 30, x: 0.76, y: 0.64, col: '#fda4af', desc: '每天背词结出甜蜜知识果实' },
    { id: 'observatory', name: '云端天文台', icon: '🔭', cost: 45, x: 0.36, y: 0.22, col: '#a78bfa', desc: '眺望星海女帝与未知星域' },
    { id: 'castle', name: '黄金词堡', icon: '🏰', cost: 60, x: 0.64, y: 0.46, col: '#fde047', desc: '单词大冒险家的终极地标城堡' }
  ];

  function readHome() {
    var def = { stars: 30, unlocked: { library: 1 }, visits: 0, syncedCredit: 0 };
    try {
      var o = JSON.parse(localStorage.getItem(HOME_KEY) || 'null');
      if (o && typeof o === 'object') {
        var u = (o.unlocked && typeof o.unlocked === 'object') ? o.unlocked : { library: 1 };
        if (!u.library) u.library = 1;
        return {
          stars: Math.max(0, Math.floor(Number(o.stars) || 0)),
          unlocked: u,
          visits: Math.max(0, Math.floor(Number(o.visits) || 0)),
          syncedCredit: Math.max(0, Math.floor(Number(o.syncedCredit) || 0))
        };
      }
    } catch (e) {}
    return def;
  }

  function writeHome(h) {
    try {
      localStorage.setItem(HOME_KEY, JSON.stringify(h));
      notifyChange(HOME_KEY);
    } catch (e) {}
  }

  function awardHomeStars(n) {
    var h = readHome();
    h.stars += Math.max(1, Math.floor(Number(n) || 1));
    writeHome(h);
    return h;
  }

  /* 自动同步 27 座岛背词与 Boss 战果为家园建造星币（差量记账，绝不重复发放、绝不丢失） */
  function syncStarsFromIslands() {
    var st = collectRealIslandStats();
    var earned = Math.floor(st.mastered / 5) * 5 + st.bossesBeaten * 10;
    var h = readHome();
    var delta = earned - (h.syncedCredit || 0);
    if (delta > 0) {
      h.stars += delta;
      h.syncedCredit = earned;
      writeHome(h);
      return { delta: delta, stars: h.stars, mastered: st.mastered, bosses: st.bossesBeaten };
    }
    return { delta: 0, stars: h.stars, mastered: st.mastered, bosses: st.bossesBeaten };
  }

  function upgradeBuilding(id) {
    var b = BUILDINGS.filter(function (x) { return x.id === id; })[0];
    if (!b) return { ok: false, reason: '未知建筑' };
    var h = readHome();
    var lv = Math.floor(Number(h.unlocked[id]) || 0);
    if (lv >= 3) return { ok: false, reason: '已经升到最高 Lv.3 啦！' };
    var need = lv === 0 ? b.cost : (b.cost + lv * 15);
    if (h.stars < need) return { ok: false, reason: '建造星币还差 ' + (need - h.stars) + ' 颗（去岛上背词、打 Boss、合作战或班级杯都能赚星币！）' };
    h.stars -= need;
    h.unlocked[id] = lv + 1;
    writeHome(h);
    return { ok: true, lv: lv + 1, stars: h.stars, building: b };
  }

  function buildingPos(b, w) {
    return { x: 38 + b.x * (w - 76), y: 52 + b.y * 120 };
  }

  function stopHomeAnim() {
    if (_homeRaf) { cancelAnimationFrame(_homeRaf); _homeRaf = 0; }
  }

  function drawHomeIslandCanvas(canvas, phase) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = 380, h = 230;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var t = Number(phase) || 0;

    /* 星空海面背景 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.55, '#1e3a5f');
    bg.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* 闪烁星光 */
    for (var st = 0; st < 12; st++) {
      var sx = ((st * 73 + 29) % (w - 20)) + 10;
      var sy = ((st * 37 + 13) % 70) + 8;
      var sa = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.4 + st));
      ctx.fillStyle = 'rgba(254,240,138,' + sa.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, st % 3 === 0 ? 1.8 : 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    /* 柔和海面动态波光 */
    ctx.strokeStyle = 'rgba(125,211,252,0.28)';
    ctx.lineWidth = 2;
    for (var s = 0; s < 5; s++) {
      var dx = Math.sin(t * 0.9 + s) * 6;
      ctx.beginPath();
      ctx.moveTo(22 + s * 68 + dx, 185 + (s % 2) * 14);
      ctx.quadraticCurveTo(50 + s * 68 + dx, 179 + (s % 2) * 14, 78 + s * 68 + dx, 185 + (s % 2) * 14);
      ctx.stroke();
    }

    /* 立体浮岛基座 */
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.ellipse(w / 2, 138, 154, 68, 0, 0, Math.PI * 2);
    ctx.fill();

    var grass = ctx.createRadialGradient(w / 2, 108, 20, w / 2, 122, 160);
    grass.addColorStop(0, '#4ade80');
    grass.addColorStop(0.65, '#16a34a');
    grass.addColorStop(1, '#14532d');
    ctx.fillStyle = grass;
    ctx.beginPath();
    ctx.ellipse(w / 2, 122, 152, 64, 0, 0, Math.PI * 2);
    ctx.fill();

    /* 环形小径 */
    ctx.strokeStyle = 'rgba(254,240,138,0.45)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(w / 2, 124, 96, 36, 0, 0, Math.PI * 2);
    ctx.stroke();

    /* 巡游宠物小访客沿环形小径轻盈跳跃 */
    var petAng = t * 0.45;
    var px = w / 2 + Math.cos(petAng) * 96;
    var py = 122 + Math.sin(petAng) * 34 - Math.abs(Math.sin(t * 3.2)) * 5;
    ctx.fillStyle = 'rgba(251,191,36,0.32)';
    ctx.beginPath();
    ctx.ellipse(px, 128 + Math.sin(petAng) * 34, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🐣', px, py);

    /* 绘制建筑（支持直接点击升级） */
    var state = readHome();
    BUILDINGS.forEach(function (b) {
      var lv = Math.floor(Number(state.unlocked[b.id]) || 0);
      var pos = buildingPos(b, w);
      if (lv > 0) {
        var pulse = 1 + 0.06 * Math.sin(t * 1.8 + b.x * 8);
        ctx.fillStyle = b.col;
        ctx.globalAlpha = 0.24 + lv * 0.1;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + 11, (18 + lv * 3) * pulse, (8 + lv) * pulse, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.font = (22 + lv * 3) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.icon, pos.x, pos.y);
        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = '#fef08a';
        ctx.fillText('Lv.' + lv, pos.x, pos.y + 18);
      } else {
        ctx.fillStyle = 'rgba(15,23,42,0.58)';
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + 6, 15, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254,240,138,0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = 'bold 12px sans-serif';
        ctx.fillStyle = 'rgba(226,232,240,0.85)';
        ctx.textAlign = 'center';
        ctx.fillText('+', pos.x, pos.y + 6);
      }
    });
  }

  function startHomeAnim(canvas) {
    stopHomeAnim();
    drawHomeIslandCanvas(canvas, _homeAnimT);
    if (reducedMotion()) return;
    function step() {
      var m = document.getElementById('hsnWorldPlusModal');
      if (!m || !m.classList.contains('open') || _tab !== 'home' || document.hidden || isIslandFrameOpen() || !document.body.contains(canvas)) {
        _homeRaf = 0;
        return;
      }
      _homeAnimT += 0.032;
      drawHomeIslandCanvas(canvas, _homeAnimT);
      _homeRaf = requestAnimationFrame(step);
    }
    _homeRaf = requestAnimationFrame(step);
  }

  /* ── 2. 自定义词单 & 教材分级词库（hansen_custom_vocab_v1171） ── */
  function readCustomVocab() {
    try {
      var o = JSON.parse(localStorage.getItem(VOCAB_KEY) || 'null');
      if (o && Array.isArray(o.lists)) return o;
    } catch (e) {}
    return { lists: [] };
  }

  function saveCustomList(name, rawText) {
    var cleanName = String(name || '我的听写词单').trim().replace(/[<>]/g, '').slice(0, 24) || '我的听写词单';
    var dict = {};
    getGlobalVocabFlat().forEach(function (w) { dict[w.en.toLowerCase()] = w.cn; });
    var lines = String(rawText || '').split(/[\r\n,;]+/);
    var words = [], seen = {};
    lines.forEach(function (ln) {
      var s = ln.trim().replace(/[<>]/g, '');
      if (!s) return;
      var m = /^([A-Za-z][A-Za-z\s'-]{0,30})(?:\s+(.+))?$/.exec(s);
      if (!m) return;
      var en = m[1].trim();
      var k = en.toLowerCase();
      if (seen[k]) return;
      seen[k] = 1;
      var cn = (m[2] && m[2].trim()) || dict[k] || '自定义词汇';
      words.push({ en: en, cn: cn.slice(0, 32) });
    });
    if (!words.length) return { ok: false, reason: '请至少输入 1 个英文单词（例如：apple 苹果）' };
    var data = readCustomVocab();
    var id = 'cv_' + Date.now().toString(36);
    data.lists.unshift({ id: id, name: cleanName, words: words.slice(0, 60), at: Date.now() });
    data.lists = data.lists.slice(0, 12);
    try {
      localStorage.setItem(VOCAB_KEY, JSON.stringify(data));
      notifyChange(VOCAB_KEY);
    } catch (e) {}
    return { ok: true, list: data.lists[0] };
  }

  function deleteCustomList(idx) {
    var data = readCustomVocab();
    var i = Math.floor(Number(idx));
    if (!(i >= 0 && i < data.lists.length)) return false;
    data.lists.splice(i, 1);
    try {
      localStorage.setItem(VOCAB_KEY, JSON.stringify(data));
      notifyChange(VOCAB_KEY);
    } catch (e) {}
    return true;
  }

  function gradePresetWords(level) {
    var all = getGlobalVocabFlat();
    if (level === 'g1') return all.filter(function (w) { return w.en.length <= 5; }).slice(0, 20);
    if (level === 'g2') return all.filter(function (w) { return w.en.length >= 6 && w.en.length <= 8; }).slice(0, 20);
    if (level === 'g3') return all.filter(function (w) { return w.en.length >= 8; }).slice(0, 20);
    return all.slice(0, 20);
  }

  /* ── 3. 班级 / 家庭挑战杯（确定性口令 CUP-XXXX） ── */
  function seededShuffle(arr, seed) {
    var a = arr.slice();
    var s = (Number(seed) || 1) >>> 0;
    for (var i = a.length - 1; i > 0; i--) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      var j = s % (i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function makeCupCode(level, count) {
    var lv = level === 'g1' ? 1 : level === 'g2' ? 2 : level === 'g3' ? 3 : 0;
    var n = Math.max(4, Math.min(10, Math.floor(Number(count) || 5)));
    var seed = Math.floor(1000 + Math.random() * 8999);
    return 'CUP-' + lv + String(n).padStart(2, '0') + '-' + seed;
  }

  function parseCupCode(code) {
    var m = /^CUP-([0-3])(\d{2})-(\d{4})$/i.exec(String(code || '').trim());
    if (!m) return null;
    var lvMap = ['all', 'g1', 'g2', 'g3'];
    var level = lvMap[Number(m[1])] || 'all';
    var count = Math.max(4, Math.min(10, Number(m[2]) || 5));
    var seed = Number(m[3]) || 1001;
    var pool = level === 'all' ? getGlobalVocabFlat() : gradePresetWords(level);
    var words = seededShuffle(pool, seed).slice(0, count);
    return { code: String(code).trim().toUpperCase(), level: level, count: words.length, seed: seed, words: words };
  }

  function recordCupResult(entry) {
    var board = [];
    try {
      var o = JSON.parse(localStorage.getItem(CUP_KEY) || 'null');
      if (o && Array.isArray(o.records)) board = o.records;
    } catch (e) {}
    board.unshift({
      code: String(entry.code || ''),
      player: String(entry.player || readPlayerName()).replace(/[<>]/g, '').slice(0, 16),
      score: Math.max(0, Math.floor(Number(entry.score) || 0)),
      correct: Math.max(0, Math.floor(Number(entry.correct) || 0)),
      total: Math.max(1, Math.floor(Number(entry.total) || 1)),
      secs: Math.max(1, Math.floor(Number(entry.secs) || 1)),
      at: Date.now()
    });
    board = board.slice(0, 30);
    try {
      localStorage.setItem(CUP_KEY, JSON.stringify({ records: board }));
      notifyChange(CUP_KEY);
    } catch (e) {}
    awardHomeStars(10);
    return board;
  }

  function readCupRecords() {
    try {
      var o = JSON.parse(localStorage.getItem(CUP_KEY) || 'null');
      if (o && Array.isArray(o.records)) return o.records;
    } catch (e) {}
    return [];
  }

  /* ── 4. 家长 / 老师高清学习周报长图（750×1120 Canvas + 微信长按 img） ── */
  function collectReportMetrics() {
    var real = collectRealIslandStats();
    var srs = { tracked: 0, due: 0, avgRetention: 100 };
    try { if (window.HansenLearningLab && window.HansenLearningLab.srs) srs = window.HansenLearningLab.srs.summary(); } catch (e) {}
    var pk = { total: 0, wins: 0, rating: 1000 };
    try {
      if (window.HansenPkRecord && typeof window.HansenPkRecord.summary === 'function') {
        pk = window.HansenPkRecord.summary();
      } else {
        var pr = JSON.parse(localStorage.getItem('hansen_pk_record_v1') || 'null');
        if (pr && typeof pr === 'object') {
          var w = Math.max(0, Math.floor(Number(pr.wins) || 0));
          var l = Math.max(0, Math.floor(Number(pr.losses) || 0));
          var dr = Math.max(0, Math.floor(Number(pr.draws) || 0));
          var rt = Math.floor(Number(pr.rating) || 1000);
          pk = { wins: w, total: w + l + dr, rating: (rt >= 100 && rt <= 4000) ? rt : 1000 };
        }
      }
    } catch (e) {}
    var bond = { pats: 0 };
    try { if (window.Hansen3DStage && typeof window.Hansen3DStage.getBond === 'function') bond = window.Hansen3DStage.getBond(); } catch (e) {}
    var home = readHome();
    var built = Object.keys(home.unlocked || {}).length;
    var coopWins = 0;
    try { coopWins = Math.floor(Number((JSON.parse(localStorage.getItem(COOP_KEY) || '{}') || {}).wins) || 0); } catch (e) {}
    return {
      player: readPlayerName(),
      date: new Date().toISOString().slice(0, 10),
      mastered: Math.max(real.mastered, srs.tracked),
      islandsActive: real.islandsActive,
      islandsCleared: real.islandsCleared,
      bossesBeaten: real.bossesBeaten,
      weakWords: real.weakWords,
      daily7: real.daily7,
      retention: srs.avgRetention,
      due: srs.due,
      pkTotal: pk.total || 0,
      pkWins: pk.wins || 0,
      rating: pk.rating || 1000,
      petPats: bond.pats || 0,
      homeBuilt: built,
      homeStars: home.stars || 0,
      coopWins: coopWins,
      cupRuns: readCupRecords().length
    };
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function rankTitleOf(m) {
    var score = (m.mastered || 0) + (m.bossesBeaten || 0) * 15 + (m.coopWins || 0) * 10;
    if (score >= 400) return '👑 星海传奇词王';
    if (score >= 150) return '🏆 单词大冒险大师';
    if (score >= 40) return '⚔️ 群岛荣耀勇士';
    return '🌱 星海启航学徒';
  }

  function renderReportCanvas(canvas, m) {
    if (!canvas || !canvas.getContext) return '';
    var W = 750, H = 1120;
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');

    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0b1126');
    bg.addColorStop(0.5, '#1e1b4b');
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    /* 背景星光点缀 */
    for (var s = 0; s < 26; s++) {
      ctx.fillStyle = s % 2 === 0 ? 'rgba(254,240,138,0.28)' : 'rgba(125,211,252,0.26)';
      ctx.beginPath();
      ctx.arc((s * 97 + 41) % (W - 40) + 20, (s * 67 + 23) % 210 + 12, s % 3 === 0 ? 2.6 : 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    /* 顶部圆角荣誉标题卡 */
    drawRoundRect(ctx, 36, 28, W - 72, 162, 24);
    var hdGrad = ctx.createLinearGradient(36, 28, W - 36, 190);
    hdGrad.addColorStop(0, 'rgba(56,189,248,0.22)');
    hdGrad.addColorStop(1, 'rgba(168,85,247,0.20)');
    ctx.fillStyle = hdGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.72)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('单词大冒险 · 学习成长周报', W / 2, 84);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '22px sans-serif';
    ctx.fillText('学员：' + (m.player || '小冒险家') + '  ·  日期：' + m.date, W / 2, 126);

    /* 成长称号徽章胶囊 */
    var rankTxt = rankTitleOf(m);
    drawRoundRect(ctx, W / 2 - 140, 142, 280, 36, 18);
    ctx.fillStyle = 'rgba(251,191,36,0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.68)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(rankTxt, W / 2, 167);

    /* 6 宫格圆角核心数据卡 */
    var cells = [
      ['📚 累计掌握词汇', m.mastered + ' 词', '#38bdf8'],
      ['🧠 科学记忆率', m.retention + '%', '#34d399'],
      ['🏆 天梯排位分', m.rating + ' 分', '#fbbf24'],
      ['⚔️ Boss 讨伐数', (m.bossesBeaten + m.coopWins) + ' 次', '#f472b6'],
      ['🏝️ 家园已建建筑', m.homeBuilt + ' / 8 座', '#a78bfa'],
      ['❤️ 宠物亲密度', m.petPats + ' 点', '#fda4af']
    ];
    for (var i = 0; i < cells.length; i++) {
      var col = i % 2, row = Math.floor(i / 2);
      var x = 40 + col * 345, y = 212 + row * 138;
      drawRoundRect(ctx, x, y, 325, 120, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(cells[i][0], x + 22, y + 40);
      ctx.fillStyle = cells[i][2];
      ctx.font = 'bold 39px sans-serif';
      ctx.fillText(cells[i][1], x + 22, y + 95);
    }

    /* 近 7 天学习活跃圆角柱状图 */
    drawRoundRect(ctx, 40, 642, W - 80, 182, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125,211,252,0.36)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 23px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('📈 近 7 天学习活跃曲线（探索岛屿：' + (m.islandsActive || 0) + ' 座）', 64, 680);

    var d7 = Array.isArray(m.daily7) && m.daily7.length === 7 ? m.daily7 : [0, 0, 0, 0, 0, 0, 0];
    var maxV = Math.max.apply(null, [5].concat(d7));
    var labels = ['6天前', '5天前', '4天前', '3天前', '前天', '昨天', '今天'];
    for (var b = 0; b < 7; b++) {
      var bx = 76 + b * 90;
      var bh = Math.max(10, Math.round((d7[b] / maxV) * 78));
      var by = 786 - bh;
      var barG = ctx.createLinearGradient(0, by, 0, 786);
      barG.addColorStop(0, b === 6 ? '#fbbf24' : '#38bdf8');
      barG.addColorStop(1, b === 6 ? '#f59e0b' : '#6366f1');
      drawRoundRect(ctx, bx, by, 42, bh, 8);
      ctx.fillStyle = barG;
      ctx.fill();
      if (d7[b] > 0) {
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(d7[b]), bx + 21, by - 6);
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(labels[b], bx + 21, 808);
    }

    /* 评语与重点词提示圆角卡 */
    drawRoundRect(ctx, 40, 842, W - 80, 184, 20);
    ctx.fillStyle = 'rgba(16,185,129,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(52,211,153,0.48)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#a7f3d0';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('🌟 本周成长评语与重点巩固', 66, 886);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '22px sans-serif';
    var weakTxt = (m.weakWords && m.weakWords.length)
      ? ('重点攻坚词：' + m.weakWords.map(function (w) { return w.en + '(' + (w.cn || '词') + ')'; }).join('、'))
      : (m.due > 0 ? ('当前有 ' + m.due + ' 个快忘词等待「记忆雷达」30 秒抢救') : '记忆曲线保持得非常稳健，继续每天 5 分钟！');
    var tip2 = '已参与班级杯 ' + m.cupRuns + ' 次 · 合作Boss胜 ' + m.coopWins + ' 场 · 星币 ' + m.homeStars + ' 颗';
    ctx.fillText('• ' + weakTxt.slice(0, 34), 66, 936);
    ctx.fillText('• ' + tip2, 66, 984);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px sans-serif';
    ctx.fillText('Word Adventures · 每天 5 分钟，让孩子爱上记单词', W / 2, 1078);

    try { return canvas.toDataURL('image/png'); } catch (e) { return ''; }
  }

  /* ── 5. 统一样式与主模态框 ── */
  function injectStyles() {
    if (document.getElementById('hsnWorldPlusCssV1171')) return;
    var st = document.createElement('style');
    st.id = 'hsnWorldPlusCssV1171';
    st.textContent = ''
      + '#hsnWorldPlusBar{position:relative;z-index:4;max-width:720px;width:calc(100% - 8px);margin:6px auto 14px;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:0;box-sizing:border-box;font-family:inherit}\n'
      + '.hwp-entry{border:1.5px solid rgba(255,255,255,.2);border-radius:14px 14px 18px 18px;padding:8px 4px;min-height:52px;cursor:pointer;font-family:inherit;'
      + 'background:linear-gradient(145deg,rgba(30,27,75,.90),rgba(15,23,42,.90));color:#f8fafc;text-align:center;'
      + 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;box-shadow:0 8px 18px rgba(15,23,42,.22),inset 0 1px 0 rgba(255,255,255,.15);transition:transform .16s ease}\n'
      + '.hwp-entry:active{transform:scale(.96)}\n'
      + '.hwp-entry:focus-visible,.hwp-tab:focus-visible,.hwp-btn:focus-visible,.hwp-close:focus-visible,.hwp-bld:focus-visible{outline:2.5px solid #fde047;outline-offset:2px}\n'
      + '.hwp-entry .ico{font-size:19px;line-height:1.1}\n'
      + '.hwp-entry .nm{font-size:11px;font-weight:800;white-space:nowrap}\n'
      + 'html.hsn-pal-violet .hwp-entry,html.hsn-pal-aurora .hwp-entry,html.hsn-pal-woods .hwp-entry{background:linear-gradient(145deg,var(--pal-surf-2,#1c1736),var(--pal-surf-1,#131026))!important;border-color:rgba(var(--pal-line-rgb,167,139,250),.34)!important}\n'
      + 'html.hsn-pal-violet .hwp-sheet,html.hsn-pal-aurora .hwp-sheet,html.hsn-pal-woods .hwp-sheet{background:linear-gradient(160deg,var(--pal-surf-2,#1c1736),var(--pal-surf-1,#131026))!important;border-color:rgba(var(--pal-line-rgb,167,139,250),.38)!important}\n'
      + 'html.hsn-pal-light .hwp-entry{background:linear-gradient(145deg,#ffffff,var(--pal-surf-2,#f1f5f9))!important;border-color:rgba(var(--pal-line-rgb,99,102,241),.24)!important;color:var(--pal-ink,#0f172a)!important;box-shadow:0 6px 14px rgba(15,23,42,.08)}\n'
      + 'html.hsn-pal-light .hwp-entry .nm{color:var(--pal-ink,#0f172a)!important}\n'
      /* v1174 全站 8 套皮肤统一：深色系宝石深卡 + 亮色系通透瓷白高对比 */
      + '#hsnWorldPlusModal{position:fixed;inset:0;z-index:10060;background:rgba(2,6,23,.74);display:none;align-items:center;justify-content:center;padding:12px 12px max(16px,env(safe-area-inset-bottom));box-sizing:border-box;font-family:inherit;overscroll-behavior:contain}\n'
      + '#hsnWorldPlusModal.open{display:flex}\n'
      + '.hwp-sheet{width:100%;max-width:460px;max-height:90vh;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;box-sizing:border-box;border-radius:24px;padding:16px 14px max(20px,env(safe-area-inset-bottom));'
      + 'background:linear-gradient(160deg,#0f172a,#1e1b4b);border:1.5px solid rgba(148,163,184,.34);color:#f8fafc;box-shadow:0 24px 60px rgba(0,0,0,.58),inset 0 1px 0 rgba(255,255,255,.16);animation:hwpSheetIn .22s cubic-bezier(.22,1,.36,1)}\n'
      + '@keyframes hwpSheetIn{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}\n'
      + '.hwp-tab,.hwp-btn,.hwp-close,.hwp-input,.hwp-bld{font-family:inherit;box-sizing:border-box}\n'
      + '.hwp-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}\n'
      + '.hwp-title{font-size:18px;font-weight:900;color:#fef08a}\n'
      + '.hwp-close{width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.12);color:#fff;font-size:20px;font-weight:800;cursor:pointer;display:grid;place-items:center}\n'
      + '.hwp-tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin-bottom:12px}\n'
      + '.hwp-tab{border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#cbd5e1;border-radius:11px;padding:6px 2px;font-size:11px;font-weight:800;cursor:pointer}\n'
      + '.hwp-tab.on{background:linear-gradient(135deg,#be185d,#6d28d9);color:#fff;border-color:rgba(255,255,255,.35)}\n'
      + '.hwp-card{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:16px;padding:12px;margin-bottom:10px}\n'
      + '.hwp-btn{min-height:40px;border:0;border-radius:12px;padding:8px 13px;font-size:13px;font-weight:900;cursor:pointer;color:#fff;background:linear-gradient(135deg,#4f46e5,#be185d)}\n'
      + '.hwp-btn.ok{background:linear-gradient(135deg,#047857,#065f46)}\n'
      + '.hwp-btn.sec{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.2)}\n'
      + '.hwp-btn.danger{background:rgba(239,68,68,.22);border:1px solid rgba(248,113,113,.45);color:#fecaca}\n'
      + '.hwp-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;margin-top:8px}\n'
      + '.hwp-input{width:100%;box-sizing:border-box;padding:9px 11px;border-radius:11px;border:1.5px solid rgba(148,163,184,.38);background:#0f172a;color:#fff;font-size:14px;font-weight:700}\n'
      + '.hwp-hp-track{width:100%;height:14px;border-radius:999px;background:rgba(255,255,255,.14);overflow:hidden;margin:8px 0}\n'
      + '.hwp-hp-fill{height:100%;background:linear-gradient(90deg,#ef4444,#f59e0b);transition:width .25s ease}\n'
      + '.hwp-boss-hit{animation:hwpBossPulse .35s ease}\n'
      + '@keyframes hwpBossPulse{0%{transform:scale(1)}40%{transform:scale(1.12)}100%{transform:scale(1)}}\n'
      + '.hwp-bld-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}\n'
      + '.hwp-bld{background:rgba(15,23,42,.72);border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:9px;text-align:left;cursor:pointer;color:#f8fafc}\n'
      + '.hwp-bld.on{border-color:rgba(52,211,153,.55)}\n'
      + '.hwp-code-big{font-size:28px;font-weight:900;letter-spacing:6px;color:#fef08a;padding:10px 18px;border-radius:14px;background:rgba(15,23,42,.75);border:2px dashed rgba(251,191,36,.65);display:inline-block;margin:8px 0}\n'
      /* 🎨 v1174 浅色主题全瓷白高对比弹窗（全部对比度 ≥ 5.5:1） */
      + 'html.hsn-pal-light #hsnWorldPlusModal{background:rgba(15,23,42,.42)!important}\n'
      + 'html.hsn-pal-light .hwp-sheet{background:linear-gradient(160deg,#ffffff,var(--pal-surf-2,#f5f8fe))!important;border-color:rgba(var(--pal-line-rgb,99,102,241),.28)!important;color:#0f172a!important;box-shadow:0 22px 54px rgba(15,23,42,.22)!important}\n'
      + 'html.hsn-pal-light .hwp-card,html.hsn-pal-light .hwp-bld{background:#ffffff!important;border-color:rgba(var(--pal-line-rgb,99,102,241),.22)!important;color:#0f172a!important}\n'
      + 'html.hsn-pal-light .hwp-code-big{background:var(--pal-surf-2,#f1f5f9)!important;border-color:var(--pal-accent-text,#3730a3)!important;color:var(--pal-accent-text,#3730a3)!important}\n'
      + 'html.hsn-pal-light .hwp-hp-track{background:rgba(15,23,42,.10)!important}\n'
      + 'html.hsn-pal-light #hsnWorldPlusModal [style*="color:#cbd5e1"],html.hsn-pal-light #hsnWorldPlusModal [style*="color:#e2e8f0"]{color:#334155!important}\n'
      + 'html.hsn-pal-light #hsnWorldPlusModal [style*="color:#94a3b8"]{color:#475569!important}\n'
      + 'html.hsn-pal-light #hsnWorldPlusModal [style*="color:#fff"]{color:#0f172a!important}\n'
      + 'html.hsn-pal-light #hsnWorldPlusModal [style*="color:#fde68a"],html.hsn-pal-light #hsnWorldPlusModal [style*="color:#fef08a"],html.hsn-pal-light #hsnWorldPlusModal [style*="color:#fbbf24"]{color:var(--pal-accent-text,#3730a3)!important}\n'
      + 'html.hsn-pal-light #hsnWorldPlusModal [style*="color:#34d399"],html.hsn-pal-light #hsnWorldPlusModal [style*="color:#a7f3d0"]{color:#065f46!important}\n'
      + 'html.hsn-pal-light #hsnWorldPlusModal [style*="color:#93c5fd"],html.hsn-pal-light #hsnWorldPlusModal [style*="color:#38bdf8"]{color:#1d4ed8!important}\n'
      + 'html.hsn-pal-light #hsnWorldPlusModal [style*="color:#fca5a5"]{color:#991b1b!important}\n'
      + 'html.hsn-pal-light #hsnWorldPlusModal [style*="color:#a78bfa"]{color:#5b21b6!important}\n'
      + 'html.hsn-pal-light #hsnWorldPlusModal [style*="background:#0f172a"]{background:#f8fafc!important;color:#0f172a!important}\n'
      + 'html.hsn-pal-light .hwp-sheet .hwp-title{color:var(--pal-accent-text,#3730a3)!important}\n'
      + 'html.hsn-pal-light .hwp-sheet .hwp-close{background:rgba(15,23,42,.08)!important;border-color:rgba(15,23,42,.16)!important;color:#0f172a!important}\n'
      + 'html.hsn-pal-light .hwp-sheet .hwp-tab:not(.on){background:rgba(15,23,42,.06)!important;border-color:rgba(15,23,42,.12)!important;color:#334155!important}\n'
      + 'html.hsn-pal-light .hwp-sheet .hwp-tab.on{background:linear-gradient(135deg,#be185d,#6d28d9)!important;border-color:transparent!important;color:#ffffff!important}\n'
      + 'html.hsn-pal-light .hwp-sheet .hwp-btn:not(.sec):not(.danger){color:#ffffff!important}\n'
      + 'html.hsn-pal-light .hwp-sheet .hwp-btn.sec{background:rgba(15,23,42,.08)!important;border-color:rgba(15,23,42,.16)!important;color:#0f172a!important}\n'
      + 'html.hsn-pal-light .hwp-sheet .hwp-btn.danger{background:#fee2e2!important;border-color:#dc2626!important;color:#991b1b!important}\n'
      + 'html.hsn-pal-light .hwp-sheet .hwp-input{background:#ffffff!important;color:#0f172a!important;border-color:rgba(15,23,42,.22)!important}\n'
      + '@media (max-width:380px){#hsnWorldPlusBar{gap:4px}.hwp-entry{padding:7px 2px;min-height:48px}.hwp-entry .nm{font-size:10px}}\n'
      + '@media (max-width:340px){.hwp-tabs{gap:3px}.hwp-tab{font-size:9.5px;padding:5px 1px}.hwp-sheet{padding:14px 10px 18px}.hwp-bld-grid{grid-template-columns:1fr}}\n';
    (document.head || document.documentElement).appendChild(st);
  }

  function cleanupCoopCloud() {
    if (_coopPollTimer) { clearInterval(_coopPollTimer); _coopPollTimer = 0; }
    if (_coopWaitCancel) { try { _coopWaitCancel(); } catch (e) {} _coopWaitCancel = null; }
    if (window.HansenPkRoom) {
      try { if (typeof window.HansenPkRoom.cancelCreate === 'function') window.HansenPkRoom.cancelCreate(); } catch (e) {}
      if (_coop && _coop.mode === 'cloud' && _coop.roomId) {
        var rid = _coop.roomId;
        _coop.roomId = '';
        try { window.HansenPkRoom.leaveRoom(rid)['catch'](function () {}); } catch (e) {}
      }
    }
  }

  function ensureModal() {
    var m = document.getElementById('hsnWorldPlusModal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'hsnWorldPlusModal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', '单词大冒险世界扩展中心');
    m.innerHTML = '<div class="hwp-sheet">'
      + '<div class="hwp-hd"><div class="hwp-title">🌟 世界扩展中心</div>'
      + '<button type="button" class="hwp-close" id="hwpCloseBtn" aria-label="关闭扩展中心">×</button></div>'
      + '<div class="hwp-tabs">'
      +   '<button type="button" class="hwp-tab" data-tab="coop">⚔️ 组队Boss</button>'
      +   '<button type="button" class="hwp-tab" data-tab="cup">🏆 班级杯</button>'
      +   '<button type="button" class="hwp-tab" data-tab="home">🏝️ 家园岛</button>'
      +   '<button type="button" class="hwp-tab" data-tab="report">📊 家长周报</button>'
      +   '<button type="button" class="hwp-tab" data-tab="vocab">📚 词库</button>'
      + '</div>'
      + '<div id="hwpBody"></div>'
      + '</div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) { if (e.target === m) closeModal(); });
    document.getElementById('hwpCloseBtn').onclick = closeModal;
    var ts = m.querySelectorAll('.hwp-tab');
    for (var i = 0; i < ts.length; i++) ts[i].onclick = function () { renderTab(this.getAttribute('data-tab')); };
    return m;
  }

  function openModal(tab) {
    _lastFocusEl = document.activeElement || null;
    ensureModal();
    _tab = tab || 'coop';
    var m = document.getElementById('hsnWorldPlusModal');
    if (!m.classList.contains('open')) {
      try { _prevBodyOverflow = document.body.style.overflow || ''; document.body.style.overflow = 'hidden'; } catch (e) {}
    }
    m.classList.add('open');
    if (typeof window.__hsnPushBack === 'function' && !_backUnsub) {
      _backUnsub = window.__hsnPushBack(function () {
        var mm = document.getElementById('hsnWorldPlusModal');
        if (!mm || !mm.classList.contains('open')) return false;
        closeModal();
        return true;
      });
    }
    renderTab(_tab);
    try { var cb = document.getElementById('hwpCloseBtn'); if (cb) cb.focus(); } catch (e) {}
  }

  function closeModal() {
    stopHomeAnim();
    cleanupCoopCloud();
    if (_coop && _coop.phase === 'waiting') _coop = null;
    if (_backUnsub) { try { _backUnsub(); } catch (e) {} _backUnsub = null; }
    var m = document.getElementById('hsnWorldPlusModal');
    var wasOpen = !!(m && m.classList.contains('open'));
    if (m) m.classList.remove('open');
    if (wasOpen) {
      try { document.body.style.overflow = _prevBodyOverflow; } catch (e) {}
    }
    if (wasOpen && _lastFocusEl && typeof _lastFocusEl.focus === 'function') {
      try { _lastFocusEl.focus(); } catch (e) {}
    }
    _lastFocusEl = null;
    return wasOpen;
  }

  function renderTab(tab) {
    if (_tab === 'home' && tab !== 'home') stopHomeAnim();
    _tab = tab || 'coop';
    var m = document.getElementById('hsnWorldPlusModal');
    if (!m) return;
    var ts = m.querySelectorAll('.hwp-tab');
    for (var i = 0; i < ts.length; i++) ts[i].classList.toggle('on', ts[i].getAttribute('data-tab') === _tab);
    if (_tab === 'coop') renderCoop();
    else if (_tab === 'cup') renderCup();
    else if (_tab === 'home') renderHomeIsland();
    else if (_tab === 'report') renderReport();
    else if (_tab === 'vocab') renderVocab();
  }

  /* ── Tab 1: 双人合作共打超级 Boss（真实双手机 CloudBase 联机 + 离线伙伴助战） ── */
  function startCoopBattle(roomCode, opts) {
    opts = opts || {};
    if (opts.mode !== 'cloud') cleanupCoopCloud();
    var words = (Array.isArray(opts.words) && opts.words.length)
      ? opts.words
      : seededShuffle(getGlobalVocabFlat(), Date.now() % 10000).slice(0, 8);
    _coop = {
      phase: 'battle',
      mode: opts.mode === 'cloud' ? 'cloud' : 'buddy',
      roomId: opts.roomId || '',
      mySide: opts.mySide || 'host',
      mateName: opts.mateName || (opts.mode === 'cloud' ? '云端好友' : '星海 AI 伙伴'),
      bossName: '🐉 星海裂空魔龙',
      maxHp: 600,
      myDmg: 0,
      mateDmg: 0,
      combo: 0,
      idx: 0,
      words: words,
      code: roomCode || ('COOP-' + String(Math.floor(1000 + Math.random() * 8999))),
      log: opts.mode === 'cloud'
        ? ('🌐 已连上云端队友「' + (opts.mateName || '云端好友') + '」！两部手机实时合击输出！')
        : '🤖 离线伙伴助战就位！你拼对一词斩 120 伤害，AI 伙伴同步补刀 +80 伤害！',
      won: false,
      mateLeft: false
    };
    if (_coop.mode === 'cloud' && _coop.roomId) startCoopCloudPoll();
    renderCoop();
  }

  function updateCoopHudInPlace() {
    if (!_coop) return;
    var hp = Math.max(0, _coop.maxHp - _coop.myDmg - _coop.mateDmg);
    if (hp <= 0) {
      finishCoopVictory();
      renderCoop();
      return;
    }
    var pct = Math.round((hp / _coop.maxHp) * 100);
    var fill = document.getElementById('hwpCoopHpFill');
    if (fill) fill.style.width = pct + '%';
    var hpt = document.getElementById('hwpCoopHpText');
    if (hpt) hpt.textContent = 'Boss 血量 ' + hp + ' / ' + _coop.maxHp + '（你 ' + _coop.myDmg + ' + ' + _coop.mateName + ' ' + _coop.mateDmg + '）';
    var lg = document.getElementById('hwpCoopLog');
    if (lg) lg.textContent = _coop.log;
    var dr = document.getElementById('hwpCoopDragon');
    if (dr) {
      dr.classList.remove('hwp-boss-hit');
      void dr.offsetWidth;
      dr.classList.add('hwp-boss-hit');
    }
  }

  function startCoopCloudPoll() {
    if (_coopPollTimer) clearInterval(_coopPollTimer);
    _coopPollTimer = setInterval(function () {
      if (!_coop || _coop.mode !== 'cloud' || _coop.phase !== 'battle' || !_coop.roomId || _coop.won) {
        clearInterval(_coopPollTimer); _coopPollTimer = 0; return;
      }
      if (!window.HansenPkRoom || typeof window.HansenPkRoom.roundState !== 'function') return;
      var rid = _coop.roomId;
      window.HansenPkRoom.roundState(rid).then(function (st) {
        if (!_coop || _coop.roomId !== rid || !st || !st.ok) return;
        if (st.oppName && _coop.mateName !== st.oppName) _coop.mateName = st.oppName;
        var oppScore = _coop.mySide === 'host' ? Number(st.guestScore || 0) : Number(st.hostScore || 0);
        if (oppScore > _coop.mateDmg) {
          var gain = oppScore - _coop.mateDmg;
          _coop.mateDmg = oppScore;
          _coop.log = '⚡ 队友「' + _coop.mateName + '」实时斩出 +' + gain + ' 伤害！';
          updateCoopHudInPlace();
        } else if (st.room && ((_coop.mySide === 'host' && st.room.guestLeft) || (_coop.mySide === 'guest' && st.endedBy === 'leave'))) {
          if (!_coop.mateLeft) {
            _coop.mateLeft = true;
            _coop.log = 'ℹ️ 队友暂时离场了，你仍可继续独立斩杀魔龙领取全额奖励！';
            updateCoopHudInPlace();
          }
        }
      })['catch'](function () {});
    }, 1200);
  }

  function finishCoopVictory() {
    if (!_coop || _coop.won) return;
    _coop.won = true;
    if (_coopPollTimer) { clearInterval(_coopPollTimer); _coopPollTimer = 0; }
    var prev = 0;
    try { prev = Math.floor(Number((JSON.parse(localStorage.getItem(COOP_KEY) || '{}') || {}).wins) || 0); } catch (e) {}
    try { localStorage.setItem(COOP_KEY, JSON.stringify({ wins: prev + 1, lastAt: Date.now() })); notifyChange(COOP_KEY); } catch (e) {}
    awardHomeStars(20);
    if (_coop.mode === 'cloud' && _coop.roomId && window.HansenPkRoom) {
      var rid = _coop.roomId;
      var myFinal = _coop.myDmg;
      _coop.roomId = '';
      Promise.resolve(window.HansenPkRoom.reportResult(rid, myFinal))
        ['catch'](function () {})
        .then(function () {
          setTimeout(function () {
            try { window.HansenPkRoom.leaveRoom(rid)['catch'](function () {}); } catch (e) {}
          }, 900);
        });
    }
  }

  function createCloudCoopRoom() {
    var note = document.getElementById('hwpCoopNote');
    if (!window.HansenPkRoom || typeof window.HansenPkRoom.createRoom !== 'function') {
      if (note) note.textContent = '当前页面未加载云端联机模块，可先点上方「🤖 伙伴助战开打」体验！';
      return Promise.resolve({ ok: false, reason: 'no-pk-room' });
    }
    cleanupCoopCloud();
    if (note) note.textContent = '🌐 正在创建云端双人合作房…';
    return window.HansenPkRoom.createRoom({ private: true, mode: 'C', wordCount: 8 }).then(function (r) {
      if (!r || !r.ok || !r.roomId) {
        var msg = (r && r.reason) ? String(r.reason).split('⟨')[0].trim() : '云端建房未成功，请先登录账号再试';
        if (note) note.textContent = '⚠️ ' + msg + '（也可先点「🤖 伙伴助战开打」）';
        return r || { ok: false };
      }
      var code = (r.room && r.room.code) || '';
      _coop = {
        phase: 'waiting',
        mode: 'cloud',
        mySide: 'host',
        roomId: r.roomId,
        code: code,
        words: r.words || [],
        bossName: '🐉 星海裂空魔龙',
        maxHp: 600,
        myDmg: 0,
        mateDmg: 0,
        combo: 0,
        idx: 0,
        log: '等待好友输入房间码加入…',
        won: false
      };
      renderCoop();
      _coopWaitCancel = window.HansenPkRoom.waitForOpponent(r.roomId, function (ev) {
        if (!_coop || _coop.roomId !== r.roomId) return;
        if (ev && ev.joined) {
          _coopWaitCancel = null;
          window.HansenPkRoom.markReady(r.roomId)['catch'](function () {});
          var mate = (ev.room && ev.room.guestName) || '云端好友';
          startCoopBattle(code, { mode: 'cloud', roomId: r.roomId, mySide: 'host', mateName: mate, words: r.words });
        } else if (ev && (ev.timeout || ev.gone || ev.error)) {
          _coopWaitCancel = null;
          cleanupCoopCloud();
          _coop = null;
          renderCoop();
          var n2 = document.getElementById('hwpCoopNote');
          if (n2) n2.textContent = ev.timeout ? '等待好友超时，房间已自动收回。' : ('房间已关闭：' + (ev.error || '请重新开房'));
        }
      }, 120000);
      return { ok: true, roomId: r.roomId, code: code };
    })['catch'](function (e) {
      if (note) note.textContent = '⚠️ 云端连线失败：' + ((e && e.message) || '请检查网络或登录后重试');
      return { ok: false };
    });
  }

  function joinCloudCoopByCode(rawCode) {
    var note = document.getElementById('hwpCoopNote');
    var code = String(rawCode || '').trim().toUpperCase();
    if (!/^[0-9A-Z]{4}$/.test(code)) {
      if (note) note.textContent = '⚠️ 请输入好友发给你的 4 位房间码（例如 K7M9）';
      return Promise.resolve({ ok: false });
    }
    if (!window.HansenPkRoom || typeof window.HansenPkRoom.findByCode !== 'function') {
      if (note) note.textContent = '当前页面未加载云端联机模块';
      return Promise.resolve({ ok: false });
    }
    cleanupCoopCloud();
    if (note) note.textContent = '🔍 正在查找云端合作房 ' + code + ' …';
    return window.HansenPkRoom.findByCode(code).then(function (f) {
      if (!f || !f.ok || !f.roomId) {
        var msg = (f && f.reason) ? String(f.reason).split('⟨')[0].trim() : '没找到这间合作房';
        if (note) note.textContent = '⚠️ ' + msg;
        return f || { ok: false };
      }
      if (note) note.textContent = '🤝 已找到房间，正在加入并同步词表…';
      return window.HansenPkRoom.joinRoom(f.roomId, { code: code }).then(function (jr) {
        if (!jr || !jr.ok) {
          var jmsg = (jr && jr.reason) ? String(jr.reason).split('⟨')[0].trim() : '加入房间失败';
          if (note) note.textContent = '⚠️ ' + jmsg;
          return jr || { ok: false };
        }
        window.HansenPkRoom.markReady(jr.roomId)['catch'](function () {});
        var hostNm = (jr.room && jr.room.hostName) || '房主队友';
        startCoopBattle(code, { mode: 'cloud', roomId: jr.roomId, mySide: 'guest', mateName: hostNm, words: jr.words });
        return { ok: true, roomId: jr.roomId };
      });
    })['catch'](function (e) {
      if (note) note.textContent = '⚠️ 加入失败：' + ((e && e.message) || '请稍后再试');
      return { ok: false };
    });
  }

  function renderCoop() {
    var body = document.getElementById('hwpBody');
    if (!body) return;
    if (!_coop) {
      var wins = 0;
      try { wins = Math.floor(Number((JSON.parse(localStorage.getItem(COOP_KEY) || '{}') || {}).wins) || 0); } catch (e) {}
      body.innerHTML = '<div class="hwp-card" style="text-align:center">'
        + '<div style="font-size:42px">🐉</div>'
        + '<div style="font-size:17px;font-weight:900;color:#fef08a;margin:4px 0">双人组队 · 共打超级世界 Boss</div>'
        + '<div style="font-size:12.5px;color:#cbd5e1;line-height:1.65">两个人不再互相淘汰，而是<b>并肩作战</b>！<br>支持<b>真实双手机云端联机</b>实时合击，也支持随时开一局<b>离线 AI 伙伴助战</b>。<br>历史合作胜场：<b>' + wins + '</b> 场</div>'
        + '<div class="hwp-row" style="margin-top:11px">'
        +   '<button type="button" class="hwp-btn ok" id="hwpCoopStart">🤖 伙伴助战开打</button>'
        +   '<button type="button" class="hwp-btn" id="hwpCoopCloud">🌐 建云端好友房</button>'
        + '</div>'
        + '<div style="display:flex;gap:6px;margin-top:10px">'
        +   '<input id="hwpCoopJoinCode" class="hwp-input" maxlength="4" placeholder="输入好友 4 位房码加入" style="flex:1;text-transform:uppercase">'
        +   '<button type="button" class="hwp-btn sec" id="hwpCoopJoinBtn">🤝 进好友房</button>'
        + '</div>'
        + '<div id="hwpCoopNote" style="font-size:12px;color:#93c5fd;margin-top:8px;min-height:18px"></div>'
        + '</div>';
      document.getElementById('hwpCoopStart').onclick = function () { startCoopBattle(''); };
      document.getElementById('hwpCoopCloud').onclick = function () { createCloudCoopRoom(); };
      document.getElementById('hwpCoopJoinBtn').onclick = function () {
        joinCloudCoopByCode((document.getElementById('hwpCoopJoinCode') || {}).value);
      };
      var jcIn = document.getElementById('hwpCoopJoinCode');
      if (jcIn) jcIn.onkeydown = function (e) { if (e.key === 'Enter') document.getElementById('hwpCoopJoinBtn').click(); };
      return;
    }

    if (_coop.phase === 'waiting') {
      body.innerHTML = '<div class="hwp-card" style="text-align:center">'
        + '<div style="font-size:36px">🌐</div>'
        + '<div style="font-size:16px;font-weight:900;color:#fef08a">云端好友合作房已建好！</div>'
        + '<div style="font-size:12.5px;color:#cbd5e1;margin-top:4px">把下面 4 位房间码发给同桌或家长，对方点「进好友房」即可实时并肩打龙：</div>'
        + '<div class="hwp-code-big" id="hwpCoopWaitCode">' + esc(_coop.code) + '</div>'
        + '<div style="font-size:12px;color:#93c5fd" id="hwpCoopWaitStatus">正在等待队友加入（自动保活中）…</div>'
        + '<div class="hwp-row" style="margin-top:12px">'
        +   '<button type="button" class="hwp-btn ok" id="hwpCoopCopyCode">📋 复制房间码</button>'
        +   '<button type="button" class="hwp-btn sec" id="hwpCoopCancelWait">取消等待</button>'
        + '</div></div>';
      document.getElementById('hwpCoopCopyCode').onclick = function () {
        copyTextReliable(_coop.code);
        var st = document.getElementById('hwpCoopWaitStatus');
        if (st) st.textContent = '✅ 已复制房间码 ' + _coop.code + '，发给好友即可进入！';
      };
      document.getElementById('hwpCoopCancelWait').onclick = function () {
        cleanupCoopCloud();
        _coop = null;
        renderCoop();
      };
      return;
    }

    var hp = Math.max(0, _coop.maxHp - _coop.myDmg - _coop.mateDmg);
    var pct = Math.round((hp / _coop.maxHp) * 100);
    if (hp <= 0) {
      finishCoopVictory();
      body.innerHTML = '<div class="hwp-card" style="text-align:center">'
        + '<div style="font-size:48px">🏆</div>'
        + '<div style="font-size:19px;font-weight:900;color:#34d399">合作胜利！成功击退魔龙！</div>'
        + '<div style="font-size:13.5px;color:#e2e8f0;margin:8px 0">你的输出：<b>' + _coop.myDmg + '</b> · ' + esc(_coop.mateName) + '：<b>' + _coop.mateDmg + '</b><br>共享奖励：<b>+20 颗家园建造星币 ⭐</b></div>'
        + '<div class="hwp-row"><button type="button" class="hwp-btn ok" id="hwpCoopAgain">再来一局团战</button>'
        + '<button type="button" class="hwp-btn sec" id="hwpCoopToHome">🏝️ 去建家园岛</button></div>'
        + '</div>';
      document.getElementById('hwpCoopAgain').onclick = function () { cleanupCoopCloud(); _coop = null; renderCoop(); };
      document.getElementById('hwpCoopToHome').onclick = function () { cleanupCoopCloud(); _coop = null; renderTab('home'); };
      return;
    }

    var cur = _coop.words[_coop.idx % _coop.words.length];
    var phTip = phonicsTipOf(cur.en);
    var hitCls = (_coop.lastHitAt && Date.now() - _coop.lastHitAt < 650) ? ' hwp-boss-hit' : '';
    body.innerHTML = '<div class="hwp-card" style="text-align:center">'
      + '<div style="display:flex;justify-content:space-between;font-size:12px;color:#93c5fd">'
      +   '<span id="hwpCoopBossBadge">' + esc(_coop.bossName) + (_coop.combo >= 2 ? (' · 🔥连击x' + _coop.combo) : '') + '</span>'
      +   '<span>' + (_coop.mode === 'cloud' ? '🌐 云端房 ' : '🤖 ') + esc(_coop.code) + '</span>'
      + '</div>'
      + '<div id="hwpCoopDragon" class="' + hitCls.trim() + '" style="font-size:44px;line-height:1.15;margin:4px 0 2px;display:inline-block;filter:drop-shadow(0 0 14px rgba(244,114,182,.55))">🐉</div>'
      + '<div class="hwp-hp-track"><div class="hwp-hp-fill" id="hwpCoopHpFill" style="width:' + pct + '%"></div></div>'
      + '<div id="hwpCoopHpText" style="font-size:12px;color:#fde68a">Boss 血量 ' + hp + ' / ' + _coop.maxHp + '（你 ' + _coop.myDmg + ' + ' + esc(_coop.mateName) + ' ' + _coop.mateDmg + '）</div>'
      + '<div id="hwpCoopLog" style="font-size:12px;color:#a7f3d0;margin:6px 0">' + esc(_coop.log) + '</div>'
      + '<div style="font-size:20px;font-weight:900;color:#fff;margin:6px 0">中文：' + esc(cur.cn) + '</div>'
      + '<div style="font-size:12px;color:#94a3b8;margin-bottom:8px">提示首字母：<b>' + esc(cur.en[0].toUpperCase()) + '</b>（共 ' + cur.en.length + ' 字母' + (phTip ? (' · 音节 ' + esc(phTip)) : '') + '）</div>'
      + '<input class="hwp-input" id="hwpCoopIn" type="text" placeholder="拼出英文单词发动合击！" autocomplete="off">'
      + '<div class="hwp-row">'
      +   '<button type="button" class="hwp-btn sec" id="hwpCoopHear">🔊 听发音</button>'
      +   '<button type="button" class="hwp-btn ok" id="hwpCoopHit">⚡ 发动合击</button>'
      +   '<button type="button" class="hwp-btn sec" id="hwpCoopQuit">退出</button>'
      + '</div>'
      + '</div>';
    var inp = document.getElementById('hwpCoopIn');
    function submitHit() {
      var v = (inp.value || '').trim().toLowerCase();
      if (!v) return;
      if (v === cur.en.toLowerCase()) {
        _coop.combo = (_coop.combo || 0) + 1;
        _coop.lastHitAt = Date.now();
        if (_coop.mode === 'cloud') {
          var dmg = 120 + (_coop.combo >= 3 ? 30 : 0);
          _coop.myDmg += dmg;
          _coop.idx += 1;
          _coop.log = '💥 你斩出 +' + dmg + ' 伤害！已同步到云端队友屏幕！';
          speakText(cur.en);
          if (_coop.roomId && window.HansenPkRoom && typeof window.HansenPkRoom.reportResult === 'function') {
            var rid = _coop.roomId;
            window.HansenPkRoom.reportResult(rid, _coop.myDmg).then(function (rr) {
              if (!_coop || _coop.roomId !== rid) return;
              if (rr && rr.ok && rr.theirs != null && Number(rr.theirs) > _coop.mateDmg) {
                _coop.mateDmg = Number(rr.theirs);
                updateCoopHudInPlace();
              }
            })['catch'](function () {});
          }
          renderCoop();
        } else {
          _coop.myDmg += 120;
          _coop.mateDmg += 80;
          _coop.idx += 1;
          _coop.log = '💥 你斩出 120 伤害！AI 伙伴紧随其后补刀 +80 伤害！';
          speakText(cur.en);
          renderCoop();
        }
      } else {
        _coop.combo = 0;
        _coop.log = '💡 正确答案是 ' + cur.en + '，再拼一次就能触发合击！';
        speakText(cur.en);
        renderCoop();
      }
    }
    document.getElementById('hwpCoopHear').onclick = function () { speakText(cur.en); };
    document.getElementById('hwpCoopHit').onclick = submitHit;
    document.getElementById('hwpCoopQuit').onclick = function () { cleanupCoopCloud(); _coop = null; renderCoop(); };
    inp.onkeydown = function (e) { if (e.key === 'Enter') submitHit(); };
    try { inp.focus(); } catch (e) {}
  }

  /* ── Tab 2: 班级 / 家庭挑战杯 ── */
  function renderCup() {
    var body = document.getElementById('hwpBody');
    if (!body) return;
    if (_cup && !_cup.done) {
      var w = _cup.words[_cup.idx];
      var phTip = phonicsTipOf(w.en);
      body.innerHTML = '<div class="hwp-card" style="text-align:center">'
        + '<div style="font-size:12px;color:#93c5fd">🏆 挑战杯 ' + esc(_cup.code) + ' · 第 ' + (_cup.idx + 1) + ' / ' + _cup.words.length + ' 题</div>'
        + '<div style="font-size:21px;font-weight:900;color:#fef08a;margin:10px 0">' + esc(w.cn) + '</div>'
        + '<div style="font-size:12px;color:#cbd5e1;margin-bottom:8px">提示：' + esc(w.en[0]) + '___（' + w.en.length + '字母' + (phTip ? (' · ' + esc(phTip)) : '') + '）</div>'
        + '<input class="hwp-input" id="hwpCupIn" type="text" placeholder="输入英文单词" autocomplete="off">'
        + '<div id="hwpCupWarn" style="font-size:12px;color:#fca5a5;min-height:16px;margin-top:4px"></div>'
        + '<div class="hwp-row">'
        +   '<button type="button" class="hwp-btn sec" id="hwpCupHear">🔊 听词</button>'
        +   '<button type="button" class="hwp-btn ok" id="hwpCupNext">提交答案 →</button>'
        + '</div>'
        + '</div>';
      var inp = document.getElementById('hwpCupIn');
      function go(fromEnter) {
        var v = (inp.value || '').trim().toLowerCase();
        if (fromEnter && !v) {
          var wn = document.getElementById('hwpCupWarn');
          if (wn) wn.textContent = '请先输入英文拼写再按回车（或点「提交答案」跳过）';
          return;
        }
        if (v === w.en.toLowerCase()) { _cup.correct++; _cup.score += 100; }
        _cup.idx++;
        if (_cup.idx >= _cup.words.length) {
          _cup.done = true;
          _cup.secs = Math.max(1, Math.round((Date.now() - _cup.t0) / 1000));
          recordCupResult(_cup);
        }
        renderCup();
      }
      document.getElementById('hwpCupHear').onclick = function () { speakText(w.en); };
      document.getElementById('hwpCupNext').onclick = function () { go(false); };
      inp.onkeydown = function (e) { if (e.key === 'Enter') go(true); };
      try { inp.focus(); } catch (e) {}
      return;
    }

    var recs = readCupRecords().slice(0, 5);
    var medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
    var recHtml = recs.length
      ? recs.map(function (r, idx) {
        var acc = Math.round((r.correct / Math.max(1, r.total)) * 100);
        return '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08)">'
          + '<span>' + (medals[idx] || ('#' + (idx + 1))) + ' ' + esc(r.player) + '（' + esc(r.code) + '）</span>'
          + '<b style="color:#fde68a">' + r.score + '分 · ' + acc + '%</b></div>';
      }).join('')
      : '<div style="font-size:12px;color:#94a3b8;text-align:center">还没有班级杯赛战绩，生成口令来第一局吧！</div>';
    var lastMsg = _cup && _cup.done
      ? '<div class="hwp-card" style="border-color:#34d399;text-align:center">'
          + '<b style="color:#34d399">🎉 挑战杯完赛！得分 ' + _cup.score + ' · 答对 ' + _cup.correct + '/' + _cup.words.length + '（用时 ' + _cup.secs + ' 秒）+10星币</b>'
          + '<div class="hwp-row" style="margin-top:8px"><button type="button" class="hwp-btn sec" id="hwpCupShare" style="min-height:34px;padding:5px 12px;font-size:12px">📋 复制班级群战报</button></div>'
        + '</div>'
      : '';
    body.innerHTML = lastMsg
      + '<div class="hwp-card">'
      +   '<div style="font-size:14px;font-weight:900;color:#fef08a;margin-bottom:6px">1. 老师 / 家长一键出题开赛</div>'
      +   '<div class="hwp-row" style="justify-content:flex-start">'
      +     '<select id="hwpCupLv" class="hwp-input" style="width:auto;flex:1">'
      +       '<option value="all">全岛综合词库</option><option value="g1">小学低段（≤5字母）</option><option value="g2">小学高段（6-8字母）</option><option value="g3">初中进阶（长词）</option>'
      +     '</select>'
      +     '<select id="hwpCupCnt" class="hwp-input" style="width:76px">'
      +       '<option value="5">5题</option><option value="8">8题</option><option value="10">10题</option>'
      +     '</select>'
      +     '<button type="button" class="hwp-btn" id="hwpCupMake">生成赛码</button>'
      +   '</div>'
      +   '<div id="hwpCupCodeOut" style="font-size:13px;color:#38bdf8;font-weight:900;margin-top:8px"></div>'
      + '</div>'
      + '<div class="hwp-card">'
      +   '<div style="font-size:14px;font-weight:900;color:#fef08a;margin-bottom:6px">2. 输入赛码参加同题比赛</div>'
      +   '<div style="display:flex;gap:8px">'
      +     '<input id="hwpCupJoinIn" class="hwp-input" placeholder="例如 CUP-105-2026" style="flex:1">'
      +     '<button type="button" class="hwp-btn ok" id="hwpCupJoin">开赛</button>'
      +   '</div>'
      + '</div>'
      + '<div class="hwp-card"><div style="font-size:13px;font-weight:900;color:#cbd5e1;margin-bottom:6px">🏅 最近挑战杯领奖台</div>' + recHtml + '</div>';

    var shareBtn = document.getElementById('hwpCupShare');
    if (shareBtn && _cup && _cup.done) {
      shareBtn.onclick = function () {
        var acc = Math.round((_cup.correct / Math.max(1, _cup.words.length)) * 100);
        var txt = '🏆【单词大冒险 · 班级挑战杯战报】' + (_cup.player || readPlayerName()) + ' 在赛码 ' + _cup.code + ' 中拿到 ' + _cup.score + ' 分（答对 ' + _cup.correct + '/' + _cup.words.length + '，准确率 ' + acc + '%，用时 ' + _cup.secs + ' 秒）！你也来挑战同题赛吧！';
        copyTextReliable(txt);
        this.textContent = '✅ 战报已复制，快发班级群！';
      };
    }

    document.getElementById('hwpCupMake').onclick = function () {
      var lv = document.getElementById('hwpCupLv').value;
      var cnt = Number((document.getElementById('hwpCupCnt') || {}).value) || 5;
      var code = makeCupCode(lv, cnt);
      var out = document.getElementById('hwpCupCodeOut');
      out.innerHTML = '已生成同题挑战码：<b>' + esc(code) + '</b> '
        + '<button type="button" class="hwp-btn sec" id="hwpCupCopyCode" style="min-height:28px;padding:3px 9px;font-size:11.5px;margin-left:6px">📋 复制赛码</button>';
      document.getElementById('hwpCupJoinIn').value = code;
      document.getElementById('hwpCupCopyCode').onclick = function () {
        copyTextReliable(code);
        this.textContent = '✅ 已复制';
      };
    };
    document.getElementById('hwpCupJoin').onclick = function () {
      var parsed = parseCupCode(document.getElementById('hwpCupJoinIn').value);
      if (!parsed) {
        document.getElementById('hwpCupCodeOut').textContent = '赛码格式应为 CUP-105-2026，请先点上方「生成赛码」试试~';
        return;
      }
      _cup = { code: parsed.code, words: parsed.words, idx: 0, score: 0, correct: 0, t0: Date.now(), done: false, player: readPlayerName() };
      renderCup();
    };
  }

  /* ── Tab 3: 我的奇幻家园岛 ── */
  function renderHomeIsland(statusOverride) {
    var body = document.getElementById('hwpBody');
    if (!body) return;
    var synced = syncStarsFromIslands();
    var h = readHome();
    var built = Object.keys(h.unlocked || {}).length;
    var grid = BUILDINGS.map(function (b) {
      var lv = Math.floor(Number(h.unlocked[b.id]) || 0);
      var need = lv === 0 ? b.cost : (b.cost + lv * 15);
      return '<button type="button" class="hwp-bld' + (lv > 0 ? ' on' : '') + '" data-bid="' + b.id + '">'
        + '<div style="font-size:15px;font-weight:900">' + b.icon + ' ' + esc(b.name) + '</div>'
        + '<div style="font-size:11.5px;color:#94a3b8;margin:2px 0">' + esc(b.desc) + '</div>'
        + '<div style="font-size:12px;font-weight:800;color:' + (lv >= 3 ? '#34d399' : '#fde68a') + '">'
        +   (lv >= 3 ? '★ 已满级 Lv.3' : (lv === 0 ? ('🔓 解锁需 ' + need + ' ⭐') : ('⬆️ Lv.' + lv + ' 升级需 ' + need + ' ⭐')))
        + '</div></button>';
    }).join('');

    var defaultMsg = synced.delta > 0
      ? ('🌟 同步了 27 岛背词/Boss 战果，刚刚到账 +' + synced.delta + ' 颗建造星币！')
      : '点击画布上的建筑或下方卡片即可解锁/升级，亲手装扮你的单词王国！';

    body.innerHTML = '<div class="hwp-card" style="text-align:center;padding:10px">'
      + '<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:900;margin-bottom:6px">'
      +   '<span>🏝️ 已建 ' + built + ' / ' + BUILDINGS.length + ' 座</span>'
      +   '<span style="color:#fde68a" id="hwpHomeStars">⭐ 星币 ' + h.stars + '</span>'
      + '</div>'
      + '<canvas id="hwpHomeCanvas" style="width:100%;max-width:380px;border-radius:14px;display:block;margin:0 auto;cursor:pointer"></canvas>'
      + '<div id="hwpHomeMsg" style="font-size:12px;color:#a7f3d0;margin-top:6px;min-height:18px">' + esc(statusOverride || defaultMsg) + '</div>'
      + '</div>'
      + '<div class="hwp-bld-grid">' + grid + '</div>';

    var cv = document.getElementById('hwpHomeCanvas');
    startHomeAnim(cv);

    /* 直接点 Canvas 里的建筑图标也能解锁/升级 */
    if (cv) {
      cv.onclick = function (e) {
        var r = cv.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var cx = ((e.clientX - r.left) / r.width) * 380;
        var cy = ((e.clientY - r.top) / r.height) * 230;
        var best = null, bestD = 32;
        BUILDINGS.forEach(function (b) {
          var p = buildingPos(b, 380);
          var d = Math.hypot(cx - p.x, cy - p.y);
          if (d < bestD) { bestD = d; best = b; }
        });
        if (best) {
          var res = upgradeBuilding(best.id);
          renderHomeIsland(res.ok ? ('🎉 ' + res.building.name + ' 升到 Lv.' + res.lv + ' 啦！') : res.reason);
        }
      };
    }

    var bs = body.querySelectorAll('.hwp-bld');
    for (var i = 0; i < bs.length; i++) {
      bs[i].onclick = function () {
        var r = upgradeBuilding(this.getAttribute('data-bid'));
        renderHomeIsland(r.ok ? ('🎉 ' + r.building.name + ' 升到 Lv.' + r.lv + ' 啦！') : r.reason);
      };
    }
  }

  /* ── Tab 4: 家长 / 老师高清学习周报图（真实 <img> 支持微信长按保存） ── */
  function renderReport() {
    var body = document.getElementById('hwpBody');
    if (!body) return;
    var m = collectReportMetrics();
    body.innerHTML = '<div class="hwp-card" style="text-align:center">'
      + '<div style="font-size:14px;font-weight:900;color:#fef08a;margin-bottom:6px">📊 高清家长 / 老师学习周报图（纯离线生成）</div>'
      + '<div style="font-size:11.5px;color:#93c5fd;margin-bottom:8px">📱 微信内直接长按下方周报图即可保存到相册，电脑可点下载</div>'
      + '<canvas id="hwpReportCanvas" style="display:none"></canvas>'
      + '<img id="hwpReportImg" alt="单词大冒险学习成长周报" style="width:100%;max-width:300px;border-radius:14px;border:1px solid rgba(255,255,255,.22);display:block;margin:0 auto">'
      + '<div class="hwp-row" style="margin-top:10px">'
      +   '<button type="button" class="hwp-btn ok" id="hwpSavePoster">💾 下载高清周报图</button>'
      +   '<button type="button" class="hwp-btn sec" id="hwpCopySummary">📋 复制文字周报</button>'
      + '</div>'
      + '<div id="hwpReportNote" style="font-size:12px;color:#a7f3d0;margin-top:6px"></div>'
      + '</div>';
    var cv = document.getElementById('hwpReportCanvas');
    var dataUrl = renderReportCanvas(cv, m);
    var img = document.getElementById('hwpReportImg');
    if (img && dataUrl) img.src = dataUrl;

    document.getElementById('hwpSavePoster').onclick = function () {
      try {
        var a = document.createElement('a');
        a.href = dataUrl;
        a.download = '单词大冒险_学习周报_' + m.date + '.png';
        a.click();
        document.getElementById('hwpReportNote').textContent = '✅ 周报图已触发下载！微信用户也可直接长按上方图片保存~';
      } catch (e) {
        document.getElementById('hwpReportNote').textContent = '📱 长按上方图片即可保存到相册~';
      }
    };
    document.getElementById('hwpCopySummary').onclick = function () {
      var txt = '【单词大冒险学习周报 ' + m.date + '】学员 ' + m.player + '：掌握 ' + m.mastered + ' 词 · 探索 ' + m.islandsActive + ' 座岛 · 科学记忆率 ' + m.retention + '% · 天梯 ' + m.rating + ' 分 · 讨伐Boss ' + (m.bossesBeaten + m.coopWins) + ' 次 · 家园 ' + m.homeBuilt + '/8 座！';
      copyTextReliable(txt);
      document.getElementById('hwpReportNote').textContent = '✅ 已复制：' + txt;
    };
  }

  /* ── Tab 5: 自定义词单 & 教材分级词库 ── */
  function renderVocab() {
    var body = document.getElementById('hwpBody');
    if (!body) return;
    if (_customPractice) {
      var cp = _customPractice;
      var w = cp.words[cp.idx];
      var phTip = phonicsTipOf(w.en);
      body.innerHTML = '<div class="hwp-card" style="text-align:center">'
        + '<div style="font-size:12px;color:#93c5fd">📚 词单听写：' + esc(cp.name) + '（' + (cp.idx + 1) + ' / ' + cp.words.length + '）</div>'
        + '<div style="font-size:21px;font-weight:900;color:#fef08a;margin:8px 0">' + esc(w.cn) + '</div>'
        + '<div style="font-size:12px;color:#94a3b8;margin-bottom:8px">提示首字母：<b>' + esc(w.en[0].toUpperCase()) + '</b>（' + w.en.length + '字母' + (phTip ? (' · ' + esc(phTip)) : '') + '）</div>'
        + '<input class="hwp-input" id="hwpCvIn" placeholder="拼出英文单词" autocomplete="off">'
        + '<div id="hwpCvFb" style="font-size:12.5px;color:#a7f3d0;margin:6px 0;min-height:18px"></div>'
        + '<div class="hwp-row">'
        +   '<button type="button" class="hwp-btn sec" id="hwpCvHear">🔊 听发音</button>'
        +   '<button type="button" class="hwp-btn ok" id="hwpCvCheck">核对答案</button>'
        +   '<button type="button" class="hwp-btn sec" id="hwpCvBack">返回词单</button>'
        + '</div></div>';
      var inp = document.getElementById('hwpCvIn');
      function checkCustomWord() {
        var v = (inp.value || '').trim().toLowerCase();
        if (!v) return;
        if (v === w.en.toLowerCase()) {
          cp.right++;
          cp.idx++;
          speakText(w.en);
          if (cp.idx >= cp.words.length) {
            awardHomeStars(8);
            _customPractice = null;
            renderVocab();
            var m = document.getElementById('hwpVocabMsg');
            if (m) m.textContent = '🎉 自定义词单全部拼写通关！+8 颗建造星币 ⭐';
          } else renderVocab();
        } else {
          document.getElementById('hwpCvFb').textContent = '正确答案：' + w.en + '，再拼一次！';
          speakText(w.en);
        }
      }
      document.getElementById('hwpCvHear').onclick = function () { speakText(w.en); };
      document.getElementById('hwpCvBack').onclick = function () { _customPractice = null; renderVocab(); };
      document.getElementById('hwpCvCheck').onclick = checkCustomWord;
      inp.onkeydown = function (e) { if (e.key === 'Enter') checkCustomWord(); };
      try { inp.focus(); } catch (e) {}
      return;
    }

    var saved = readCustomVocab().lists;
    var listHtml = saved.length
      ? saved.map(function (ls, i) {
        return '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.08)">'
          + '<div style="min-width:0;flex:1"><b>' + esc(ls.name) + '</b><div style="font-size:11px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + ls.words.length + ' 词：' + esc(ls.words.slice(0, 4).map(function (x) { return x.en; }).join(', ')) + '</div></div>'
          + '<div style="display:flex;gap:4px;flex:none">'
          +   '<button type="button" class="hwp-btn ok" data-play="' + i + '" style="min-height:32px;padding:4px 9px;font-size:11.5px">开练</button>'
          +   '<button type="button" class="hwp-btn sec" data-cup-custom="' + i + '" style="min-height:32px;padding:4px 8px;font-size:11.5px" title="用此词单开班级杯">🏆</button>'
          +   '<button type="button" class="hwp-btn danger" data-del="' + i + '" style="min-height:32px;padding:4px 8px;font-size:11.5px" aria-label="删除词单">🗑️</button>'
          + '</div></div>';
      }).join('')
      : '<div style="font-size:12px;color:#94a3b8">还没有自建词单，粘贴学校单元听写表马上就能练！</div>';

    body.innerHTML = '<div class="hwp-card">'
      + '<div style="font-size:13.5px;font-weight:900;color:#fef08a;margin-bottom:6px">🎓 一键教材分级词包</div>'
      + '<div class="hwp-row">'
      +   '<button type="button" class="hwp-btn sec" data-grade="g1">小学低段</button>'
      +   '<button type="button" class="hwp-btn sec" data-grade="g2">小学高段</button>'
      +   '<button type="button" class="hwp-btn sec" data-grade="g3">初中进阶</button>'
      + '</div>'
      + '</div>'
      + '<div class="hwp-card">'
      +   '<div style="font-size:13.5px;font-weight:900;color:#fef08a;margin-bottom:6px">✏️ 导入学校听写表 / 自定义词单</div>'
      +   '<input id="hwpCvName" class="hwp-input" placeholder="词单名（如：四年级上册 Unit 3）" style="margin-bottom:6px">'
      +   '<textarea id="hwpCvText" class="hwp-input" rows="3" placeholder="每行一个词，例如：\napple 苹果\nelephant 大象\nlibrary 图书馆"></textarea>'
      +   '<div class="hwp-row"><button type="button" class="hwp-btn" id="hwpCvSave">💾 保存词单</button></div>'
      +   '<div id="hwpVocabMsg" style="font-size:12px;color:#a7f3d0;margin-top:6px"></div>'
      + '</div>'
      + '<div class="hwp-card"><div style="font-size:13px;font-weight:900;color:#cbd5e1;margin-bottom:4px">📂 我的自定义词单</div>' + listHtml + '</div>';

    var gbs = body.querySelectorAll('button[data-grade]');
    for (var g = 0; g < gbs.length; g++) {
      gbs[g].onclick = function () {
        var lv = this.getAttribute('data-grade');
        _customPractice = { name: this.textContent + '分级词包', words: gradePresetWords(lv).slice(0, 6), idx: 0, right: 0 };
        renderVocab();
      };
    }
    document.getElementById('hwpCvSave').onclick = function () {
      var r = saveCustomList(document.getElementById('hwpCvName').value, document.getElementById('hwpCvText').value);
      renderVocab();
      var m = document.getElementById('hwpVocabMsg');
      if (m) m.textContent = r.ok ? ('✅ 已保存「' + r.list.name + '」（共 ' + r.list.words.length + ' 词）！') : r.reason;
    };
    var pbs = body.querySelectorAll('button[data-play]');
    for (var p = 0; p < pbs.length; p++) {
      pbs[p].onclick = function () {
        var ls = readCustomVocab().lists[Number(this.getAttribute('data-play'))];
        if (ls && ls.words.length) {
          _customPractice = { name: ls.name, words: ls.words, idx: 0, right: 0 };
          renderVocab();
        }
      };
    }
    var cbs = body.querySelectorAll('button[data-cup-custom]');
    for (var c = 0; c < cbs.length; c++) {
      cbs[c].onclick = function () {
        var ls = readCustomVocab().lists[Number(this.getAttribute('data-cup-custom'))];
        if (ls && ls.words.length) {
          _cup = { code: '自定杯-' + ls.name.slice(0, 8), words: ls.words.slice(0, 10), idx: 0, score: 0, correct: 0, t0: Date.now(), done: false, player: readPlayerName() };
          renderTab('cup');
        }
      };
    }
    var dbs = body.querySelectorAll('button[data-del]');
    for (var d = 0; d < dbs.length; d++) {
      dbs[d].onclick = function () {
        deleteCustomList(Number(this.getAttribute('data-del')));
        renderVocab();
        var m = document.getElementById('hwpVocabMsg');
        if (m) m.textContent = '🗑️ 已删除该词单';
      };
    }
  }

  /* ── 6. 首页入口栏挂载 + 换号清理 ── */
  function mountBar() {
    if (pageKind() !== 'home') return;
    if (document.getElementById('hsnWorldPlusBar')) return;
    var islands = document.querySelector('section.islands');
    if (!islands || !islands.parentNode) return;
    var bar = document.createElement('div');
    bar.id = 'hsnWorldPlusBar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', '世界扩展玩法入口');
    bar.innerHTML = ''
      + '<button type="button" class="hwp-entry" id="hwpBtnCoop" data-tab="coop"><span class="ico">⚔️</span><span class="nm">组队Boss</span></button>'
      + '<button type="button" class="hwp-entry" id="hwpBtnCup" data-tab="cup"><span class="ico">🏆</span><span class="nm">班级杯</span></button>'
      + '<button type="button" class="hwp-entry" id="hwpBtnHome" data-tab="home"><span class="ico">🏝️</span><span class="nm">我的家园</span></button>'
      + '<button type="button" class="hwp-entry" id="hwpBtnReport" data-tab="report"><span class="ico">📊</span><span class="nm">家长周报</span></button>'
      + '<button type="button" class="hwp-entry" id="hwpBtnVocab" data-tab="vocab"><span class="ico">📚</span><span class="nm">自定词库</span></button>';
    islands.parentNode.insertBefore(bar, islands);
    var bs = bar.querySelectorAll('.hwp-entry');
    for (var i = 0; i < bs.length; i++) bs[i].onclick = function () { openModal(this.getAttribute('data-tab')); };
  }

  function boot() {
    injectStyles();
    mountBar();
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeModal();
    });
    var onAccountReset = function () {
      cleanupCoopCloud();
      stopHomeAnim();
      _coop = null;
      _cup = null;
      _customPractice = null;
      closeModal();
    };
    document.addEventListener('hsn-auth-changed', onAccountReset);
    document.addEventListener('hsn-account-uid-changed', onAccountReset);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();

  window.HansenWorldPlus = {
    version: 1172,
    open: openModal,
    close: closeModal,
    coop: {
      start: startCoopBattle,
      createCloud: createCloudCoopRoom,
      joinCloud: joinCloudCoopByCode,
      state: function () { return _coop ? { phase: _coop.phase, mode: _coop.mode, code: _coop.code, roomId: _coop.roomId, myDmg: _coop.myDmg, mateDmg: _coop.mateDmg, maxHp: _coop.maxHp, won: _coop.won } : null; },
      currentWord: function () { return _coop && _coop.words && _coop.words.length ? _coop.words[_coop.idx % _coop.words.length] : null; }
    },
    cup: { makeCode: makeCupCode, parseCode: parseCupCode, record: recordCupResult, records: readCupRecords },
    homeIsland: { buildings: BUILDINGS, read: readHome, upgrade: upgradeBuilding, awardStars: awardHomeStars, syncFromIslands: syncStarsFromIslands },
    report: { metrics: collectReportMetrics, render: renderReportCanvas, islandStats: collectRealIslandStats },
    vocab: { read: readCustomVocab, save: saveCustomList, remove: deleteCustomList, preset: gradePresetWords, pool: getGlobalVocabFlat }
  };
})();
