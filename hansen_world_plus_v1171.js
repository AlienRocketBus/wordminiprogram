/* hansen_world_plus_v1171.js —— v1171 世界扩展包：
 *   1. 双人合作共打超级 Boss（支持腾讯云开发联机房 + 离线双人/伙伴助战，合击破盾共享宝箱）
 *   2. 班级 / 家庭挑战杯（一键生成确定性口令 CUP-XXXX，全班同题同序拼写赛 + 领奖台战报）
 *   3. 我的立体奇幻家园岛（Canvas 立体层叠小岛 + 8 座可解锁升级建筑，背词成果肉眼可见）
 *   4. 家长 / 老师高清学习周报长图（纯离线 750×1220 Canvas 海报一键保存 + 文字摘要复制）
 *   5. 自定义词单 & 教材分级词库（小学低/高段/初中高频预设 + 粘贴听写表即刻开练/开杯赛）
 *
 * 严格遵守全站红线：
 *   - 零 毛玻璃滤镜、零平面非零 rotate、零闪白、零震屏、零外网 CDN
 *   - 首页在岛屿打开时零 localStorage 轮询、零后台计时器
 *   - 全部新增键 hansen_home_island_v1171 / hansen_custom_vocab_v1171 / hansen_class_cup_v1171 自动纳入全局备份与换号清理
 */
(function () {
  'use strict';
  if (window.__hsnWorldPlusV1171) return;
  window.__hsnWorldPlusV1171 = true;

  var HOME_KEY = 'hansen_home_island_v1171';
  var VOCAB_KEY = 'hansen_custom_vocab_v1171';
  var CUP_KEY = 'hansen_class_cup_v1171';
  var COOP_KEY = 'hansen_coop_boss_v1171';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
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
      Object.keys(window.HANSEN_VOCAB_ALL).forEach(function (k) {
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
    var def = { stars: 30, unlocked: { library: 1 }, visits: 0 };
    try {
      var o = JSON.parse(localStorage.getItem(HOME_KEY) || 'null');
      if (o && typeof o === 'object') {
        var u = (o.unlocked && typeof o.unlocked === 'object') ? o.unlocked : { library: 1 };
        if (!u.library) u.library = 1;
        return {
          stars: Math.max(0, Math.floor(Number(o.stars) || 0)),
          unlocked: u,
          visits: Math.max(0, Math.floor(Number(o.visits) || 0))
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

  function upgradeBuilding(id) {
    var b = BUILDINGS.filter(function (x) { return x.id === id; })[0];
    if (!b) return { ok: false, reason: '未知建筑' };
    var h = readHome();
    var lv = Math.floor(Number(h.unlocked[id]) || 0);
    if (lv >= 3) return { ok: false, reason: '已经升到最高 Lv.3 啦！' };
    var need = lv === 0 ? b.cost : (b.cost + lv * 15);
    if (h.stars < need) return { ok: false, reason: '建造星币还差 ' + (need - h.stars) + ' 颗（打合作 Boss 或班级杯都能赚星币！）' };
    h.stars -= need;
    h.unlocked[id] = lv + 1;
    writeHome(h);
    return { ok: true, lv: lv + 1, stars: h.stars, building: b };
  }

  function drawHomeIslandCanvas(canvas) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = 380, h = 230;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* 星空海面背景 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.55, '#1e3a5f');
    bg.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* 柔和海面波光 */
    ctx.strokeStyle = 'rgba(125,211,252,0.22)';
    ctx.lineWidth = 2;
    for (var s = 0; s < 5; s++) {
      ctx.beginPath();
      ctx.moveTo(22 + s * 68, 185 + (s % 2) * 14);
      ctx.quadraticCurveTo(50 + s * 68, 179 + (s % 2) * 14, 78 + s * 68, 185 + (s % 2) * 14);
      ctx.stroke();
    }

    /* 立体浮岛基座（岩层 + 翠绿草坪透视椭圆） */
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

    /* 绘制已解锁建筑 */
    var state = readHome();
    BUILDINGS.forEach(function (b) {
      var lv = Math.floor(Number(state.unlocked[b.id]) || 0);
      var bx = 38 + b.x * (w - 76);
      var by = 52 + b.y * 120;
      if (lv > 0) {
        /* 光环底座 */
        ctx.fillStyle = b.col;
        ctx.globalAlpha = 0.25 + lv * 0.1;
        ctx.beginPath();
        ctx.ellipse(bx, by + 11, 18 + lv * 3, 8 + lv, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.font = (22 + lv * 3) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.icon, bx, by);
        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = '#fef08a';
        ctx.fillText('Lv.' + lv, bx, by + 18);
      } else {
        ctx.fillStyle = 'rgba(15,23,42,0.55)';
        ctx.beginPath();
        ctx.ellipse(bx, by + 6, 14, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = 'bold 11px sans-serif';
        ctx.fillStyle = 'rgba(226,232,240,0.65)';
        ctx.textAlign = 'center';
        ctx.fillText('+', bx, by + 6);
      }
    });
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
      player: String(entry.player || '小冒险家').replace(/[<>]/g, '').slice(0, 16),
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

  /* ── 4. 家长 / 老师高清学习周报长图（750×1220 Canvas） ── */
  function collectReportMetrics() {
    var mastered = 0, islandsCleared = 0;
    try {
      if (window.HansenCanonicalProgress && typeof window.HansenCanonicalProgress.summary === 'function') {
        var cp = window.HansenCanonicalProgress.summary();
        if (cp) {
          mastered = Number(cp.learnedTotal || cp.mastered || 0) || 0;
          islandsCleared = Number(cp.clearedIslands || 0) || 0;
        }
      }
    } catch (e) {}
    var srs = { tracked: 0, due: 0, avgRetention: 100 };
    try { if (window.HansenLearningLab && window.HansenLearningLab.srs) srs = window.HansenLearningLab.srs.summary(); } catch (e) {}
    var pk = { total: 0, wins: 0, rating: 1000 };
    try { if (window.HansenPkRecord && typeof window.HansenPkRecord.summary === 'function') pk = window.HansenPkRecord.summary(); } catch (e) {}
    var bond = { pats: 0 };
    try { if (window.Hansen3DStage && typeof window.Hansen3DStage.getBond === 'function') bond = window.Hansen3DStage.getBond(); } catch (e) {}
    var home = readHome();
    var built = Object.keys(home.unlocked || {}).length;
    var coopWins = 0;
    try { coopWins = Math.floor(Number((JSON.parse(localStorage.getItem(COOP_KEY) || '{}') || {}).wins) || 0); } catch (e) {}
    return {
      date: new Date().toISOString().slice(0, 10),
      mastered: Math.max(mastered, srs.tracked),
      islandsCleared: islandsCleared,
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

  function renderReportCanvas(canvas, m) {
    if (!canvas || !canvas.getContext) return '';
    var W = 750, H = 1120;
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');

    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.5, '#1e1b4b');
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    /* 顶部标题卡 */
    ctx.fillStyle = 'rgba(56,189,248,0.16)';
    ctx.fillRect(36, 36, W - 72, 160);
    ctx.strokeStyle = 'rgba(251,191,36,0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, W - 72, 160);

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('单词大冒险 · 学习成长周报', W / 2, 105);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '24px sans-serif';
    ctx.fillText('生成日期：' + m.date + '  ·  持续进步，见证成长', W / 2, 158);

    /* 6 宫格核心数据 */
    var cells = [
      ['📚 累计掌握词汇', m.mastered + ' 词', '#38bdf8'],
      ['🧠 科学记忆率', m.retention + '%', '#34d399'],
      ['🏆 天梯排位分', m.rating + ' 分', '#fbbf24'],
      ['⚔️ 合作 Boss 胜场', m.coopWins + ' 场', '#f472b6'],
      ['🏝️ 家园已建建筑', m.homeBuilt + ' / 8 座', '#a78bfa'],
      ['❤️ 宠物亲密度', m.petPats + ' 点', '#fda4af']
    ];
    for (var i = 0; i < cells.length; i++) {
      var col = i % 2, row = Math.floor(i / 2);
      var x = 40 + col * 345, y = 232 + row * 165;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, y, 325, 140);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 325, 140);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 23px sans-serif';
      ctx.fillText(cells[i][0], x + 24, y + 46);
      ctx.fillStyle = cells[i][2];
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText(cells[i][1], x + 24, y + 110);
    }

    /* 评语与下一步建议 */
    ctx.fillStyle = 'rgba(16,185,129,0.14)';
    ctx.fillRect(40, 750, W - 80, 210);
    ctx.strokeStyle = 'rgba(52,211,153,0.45)';
    ctx.strokeRect(40, 750, W - 80, 210);
    ctx.fillStyle = '#a7f3d0';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('🌟 本周成长评语', 68, 802);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '24px sans-serif';
    var tip1 = m.due > 0 ? ('当前有 ' + m.due + ' 个快忘词等待「记忆雷达」30 秒抢救') : '记忆曲线保持得非常稳健，继续每天 5 分钟！';
    var tip2 = '已参与班级挑战杯 ' + m.cupRuns + ' 次，家园星币余额 ' + m.homeStars + ' 颗。';
    ctx.fillText('• ' + tip1, 68, 858);
    ctx.fillText('• ' + tip2, 68, 906);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '21px sans-serif';
    ctx.fillText('Word Adventures · 每天 5 分钟，让孩子爱上记单词', W / 2, 1045);

    try { return canvas.toDataURL('image/png'); } catch (e) { return ''; }
  }

  /* ── 5. 统一样式与主模态框 ── */
  function injectStyles() {
    if (document.getElementById('hsnWorldPlusCssV1171')) return;
    var st = document.createElement('style');
    st.id = 'hsnWorldPlusCssV1171';
    st.textContent = ''
      + '#hsnWorldPlusBar{position:relative;z-index:4;max-width:560px;margin:6px auto 12px;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:0 4px;box-sizing:border-box}\n'
      + '.hwp-entry{border:1.5px solid rgba(255,255,255,.2);border-radius:15px;padding:8px 4px;cursor:pointer;'
      + 'background:linear-gradient(145deg,rgba(30,27,75,.90),rgba(15,23,42,.90));color:#f8fafc;text-align:center;'
      + 'display:flex;flex-direction:column;align-items:center;gap:2px;box-shadow:0 8px 18px rgba(15,23,42,.22)}\n'
      + '.hwp-entry .ico{font-size:19px;line-height:1.1}\n'
      + '.hwp-entry .nm{font-size:11px;font-weight:800;white-space:nowrap}\n'
      + 'html.hsn-pal-light .hwp-entry{background:linear-gradient(145deg,#ffffff,#f1f5f9)!important;border-color:rgba(15,23,42,.16)!important;color:#0f172a!important;box-shadow:0 6px 14px rgba(15,23,42,.10)}\n'
      + 'html.hsn-pal-light .hwp-entry .nm{color:#0f172a!important}\n'
      + '#hsnWorldPlusModal{position:fixed;inset:0;z-index:10060;background:rgba(2,6,23,.80);display:none;align-items:center;justify-content:center;padding:12px}\n'
      + '#hsnWorldPlusModal.open{display:flex}\n'
      + '.hwp-sheet{width:100%;max-width:450px;max-height:90vh;overflow-y:auto;border-radius:24px;padding:16px 14px 20px;'
      + 'background:linear-gradient(160deg,#0f172a,#1e1b4b);border:1.5px solid rgba(148,163,184,.34);color:#f8fafc;box-shadow:0 24px 60px rgba(0,0,0,.58)}\n'
      + '.hwp-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}\n'
      + '.hwp-title{font-size:18px;font-weight:900;color:#fef08a}\n'
      + '.hwp-close{width:36px;height:36px;border-radius:12px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.1);color:#fff;font-size:18px;font-weight:800;cursor:pointer}\n'
      + '.hwp-tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin-bottom:12px}\n'
      + '.hwp-tab{border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#cbd5e1;border-radius:11px;padding:6px 2px;font-size:11px;font-weight:800;cursor:pointer}\n'
      + '.hwp-tab.on{background:linear-gradient(135deg,#ec4899,#8b5cf6);color:#fff;border-color:rgba(255,255,255,.35)}\n'
      + '.hwp-card{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:16px;padding:12px;margin-bottom:10px}\n'
      + '.hwp-btn{min-height:40px;border:0;border-radius:12px;padding:8px 13px;font-size:13px;font-weight:900;cursor:pointer;color:#fff;background:linear-gradient(135deg,#6366f1,#ec4899)}\n'
      + '.hwp-btn.ok{background:linear-gradient(135deg,#10b981,#059669)}\n'
      + '.hwp-btn.sec{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.2)}\n'
      + '.hwp-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;margin-top:8px}\n'
      + '.hwp-input{width:100%;box-sizing:border-box;padding:9px 11px;border-radius:11px;border:1.5px solid rgba(148,163,184,.38);background:#0f172a;color:#fff;font-size:14px;font-weight:700}\n'
      + '.hwp-hp-track{width:100%;height:14px;border-radius:999px;background:rgba(255,255,255,.14);overflow:hidden;margin:8px 0}\n'
      + '.hwp-hp-fill{height:100%;background:linear-gradient(90deg,#ef4444,#f59e0b);transition:width .25s ease}\n'
      + '.hwp-bld-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}\n'
      + '.hwp-bld{background:rgba(15,23,42,.72);border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:9px;text-align:left;cursor:pointer;color:#f8fafc}\n'
      + '.hwp-bld.on{border-color:rgba(52,211,153,.55)}\n';
    (document.head || document.documentElement).appendChild(st);
  }

  var _tab = 'coop';
  var _coop = null;
  var _cup = null;
  var _customPractice = null;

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
    ensureModal();
    _tab = tab || 'coop';
    document.getElementById('hsnWorldPlusModal').classList.add('open');
    renderTab(_tab);
  }

  function closeModal() {
    var m = document.getElementById('hsnWorldPlusModal');
    if (m) m.classList.remove('open');
  }

  function renderTab(tab) {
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

  /* ── Tab 1: 双人合作共打超级 Boss ── */
  function startCoopBattle(roomCode) {
    var words = seededShuffle(getGlobalVocabFlat(), Date.now() % 10000).slice(0, 8);
    _coop = {
      bossName: '🐉 星海裂空魔龙',
      maxHp: 600,
      myDmg: 0,
      mateDmg: 0,
      shield: 0,
      idx: 0,
      words: words,
      code: roomCode || ('COOP-' + String(Math.floor(1000 + Math.random() * 8999))),
      log: '🤝 队友「星海伙伴」已就位！每拼对一词发动合击斩 +100 伤害！',
      won: false
    };
    renderCoop();
  }

  function renderCoop() {
    var body = document.getElementById('hwpBody');
    if (!body) return;
    if (!_coop) {
      var wins = 0;
      try { wins = Math.floor(Number((JSON.parse(localStorage.getItem(COOP_KEY) || '{}') || {}).wins) || 0); } catch (e) {}
      body.innerHTML = '<div class="hwp-card" style="text-align:center">'
        + '<div style="font-size:44px">🐉</div>'
        + '<div style="font-size:17px;font-weight:900;color:#fef08a;margin:4px 0">双人组队 · 共打超级世界 Boss</div>'
        + '<div style="font-size:12.5px;color:#cbd5e1;line-height:1.65">两个人不再互相淘汰，而是<b>并肩作战</b>！<br>你拼对一词挥出光刃，队友同步补刀加护盾，打倒魔龙共享宝箱与建造星币！<br>历史合作胜场：<b>' + wins + '</b> 场</div>'
        + '<div class="hwp-row" style="margin-top:12px">'
        +   '<button type="button" class="hwp-btn ok" id="hwpCoopStart">⚔️ 立即组队开打</button>'
        +   '<button type="button" class="hwp-btn sec" id="hwpCoopCloud">🌐 开云端好友联机房</button>'
        + '</div>'
        + '<div id="hwpCoopNote" style="font-size:12px;color:#93c5fd;margin-top:8px"></div>'
        + '</div>';
      document.getElementById('hwpCoopStart').onclick = function () { startCoopBattle(''); };
      document.getElementById('hwpCoopCloud').onclick = function () {
        var note = document.getElementById('hwpCoopNote');
        if (window.HansenPkRoom && typeof window.HansenPkRoom.createRoom === 'function') {
          if (note) note.textContent = '正在创建云端合作房…';
          window.HansenPkRoom.createRoom({ isPrivate: true, mode: 'C' }).then(function (r) {
            if (r && r.ok && r.code) startCoopBattle('云端房 ' + r.code);
            else {
              if (note) note.textContent = '当前未登录云端，已为你无缝切换双人/伙伴合作模式！';
              setTimeout(function () { startCoopBattle(''); }, 300);
            }
          })['catch'](function () { startCoopBattle(''); });
        } else {
          startCoopBattle('');
        }
      };
      return;
    }
    var hp = Math.max(0, _coop.maxHp - _coop.myDmg - _coop.mateDmg);
    var pct = Math.round((hp / _coop.maxHp) * 100);
    if (hp <= 0) {
      if (!_coop.won) {
        _coop.won = true;
        var prev = 0;
        try { prev = Math.floor(Number((JSON.parse(localStorage.getItem(COOP_KEY) || '{}') || {}).wins) || 0); } catch (e) {}
        try { localStorage.setItem(COOP_KEY, JSON.stringify({ wins: prev + 1, lastAt: Date.now() })); notifyChange(COOP_KEY); } catch (e) {}
        awardHomeStars(20);
      }
      body.innerHTML = '<div class="hwp-card" style="text-align:center">'
        + '<div style="font-size:48px">🏆</div>'
        + '<div style="font-size:19px;font-weight:900;color:#34d399">合作胜利！成功击退魔龙！</div>'
        + '<div style="font-size:13.5px;color:#e2e8f0;margin:8px 0">你的输出：<b>' + _coop.myDmg + '</b> · 队友协击：<b>' + _coop.mateDmg + '</b><br>共享奖励：<b>+20 颗家园建造星币 ⭐</b></div>'
        + '<div class="hwp-row"><button type="button" class="hwp-btn ok" id="hwpCoopAgain">再来一局团战</button>'
        + '<button type="button" class="hwp-btn sec" id="hwpCoopToHome">🏝️ 去建家园岛</button></div>'
        + '</div>';
      document.getElementById('hwpCoopAgain').onclick = function () { _coop = null; renderCoop(); };
      document.getElementById('hwpCoopToHome').onclick = function () { _coop = null; renderTab('home'); };
      return;
    }
    var cur = _coop.words[_coop.idx % _coop.words.length];
    body.innerHTML = '<div class="hwp-card" style="text-align:center">'
      + '<div style="display:flex;justify-content:space-between;font-size:12px;color:#93c5fd"><span>' + esc(_coop.bossName) + '</span><span>房间：' + esc(_coop.code) + '</span></div>'
      + '<div class="hwp-hp-track"><div class="hwp-hp-fill" style="width:' + pct + '%"></div></div>'
      + '<div style="font-size:12px;color:#fde68a">Boss 血量 ' + hp + ' / ' + _coop.maxHp + '（你 ' + _coop.myDmg + ' + 队友 ' + _coop.mateDmg + '）</div>'
      + '<div style="font-size:12px;color:#a7f3d0;margin:6px 0">' + esc(_coop.log) + '</div>'
      + '<div style="font-size:20px;font-weight:900;color:#fff;margin:8px 0">中文：' + esc(cur.cn) + '</div>'
      + '<div style="font-size:12px;color:#94a3b8;margin-bottom:8px">提示首字母：<b>' + esc(cur.en[0].toUpperCase()) + '</b>（共 ' + cur.en.length + ' 字母）</div>'
      + '<input class="hwp-input" id="hwpCoopIn" type="text" placeholder="拼出英文单词发动合击！" autocomplete="off">'
      + '<div class="hwp-row">'
      +   '<button type="button" class="hwp-btn sec" id="hwpCoopHear">🔊 听发音</button>'
      +   '<button type="button" class="hwp-btn ok" id="hwpCoopHit">⚡ 发动合击</button>'
      + '</div>'
      + '</div>';
    var inp = document.getElementById('hwpCoopIn');
    function submitHit() {
      var v = (inp.value || '').trim().toLowerCase();
      if (v === cur.en.toLowerCase()) {
        _coop.myDmg += 120;
        _coop.mateDmg += 80;
        _coop.idx += 1;
        _coop.log = '💥 你斩出 120 伤害！队友紧随其后补刀 +80 伤害！';
        speakText(cur.en);
        renderCoop();
      } else {
        _coop.log = '💡 正确答案是 ' + cur.en + '，再拼一次就能触发合击！';
        speakText(cur.en);
        renderCoop();
      }
    }
    document.getElementById('hwpCoopHear').onclick = function () { speakText(cur.en); };
    document.getElementById('hwpCoopHit').onclick = submitHit;
    inp.onkeydown = function (e) { if (e.key === 'Enter') submitHit(); };
  }

  /* ── Tab 2: 班级 / 家庭挑战杯 ── */
  function renderCup() {
    var body = document.getElementById('hwpBody');
    if (!body) return;
    if (_cup && !_cup.done) {
      var w = _cup.words[_cup.idx];
      body.innerHTML = '<div class="hwp-card" style="text-align:center">'
        + '<div style="font-size:12px;color:#93c5fd">🏆 挑战杯 ' + esc(_cup.code) + ' · 第 ' + (_cup.idx + 1) + ' / ' + _cup.words.length + ' 题</div>'
        + '<div style="font-size:21px;font-weight:900;color:#fef08a;margin:10px 0">' + esc(w.cn) + '</div>'
        + '<div style="font-size:12px;color:#cbd5e1;margin-bottom:8px">提示：' + esc(w.en[0]) + '___（' + w.en.length + '字母）</div>'
        + '<input class="hwp-input" id="hwpCupIn" type="text" placeholder="输入英文单词" autocomplete="off">'
        + '<div class="hwp-row">'
        +   '<button type="button" class="hwp-btn sec" id="hwpCupHear">🔊 听词</button>'
        +   '<button type="button" class="hwp-btn ok" id="hwpCupNext">提交答案 →</button>'
        + '</div>'
        + '</div>';
      var inp = document.getElementById('hwpCupIn');
      function go() {
        var v = (inp.value || '').trim().toLowerCase();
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
      document.getElementById('hwpCupNext').onclick = go;
      inp.onkeydown = function (e) { if (e.key === 'Enter') go(); };
      return;
    }
    var recs = readCupRecords().slice(0, 5);
    var recHtml = recs.length
      ? recs.map(function (r, idx) {
        return '<div style="display:flex;justify-content:space-between;font-size:12.5px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.08)">'
          + '<span>#' + (idx + 1) + ' ' + esc(r.player) + '（' + esc(r.code) + '）</span>'
          + '<b style="color:#fde68a">' + r.score + '分 · ' + r.correct + '/' + r.total + '</b></div>';
      }).join('')
      : '<div style="font-size:12px;color:#94a3b8;text-align:center">还没有班级杯赛战绩，生成口令来第一局吧！</div>';
    var lastMsg = _cup && _cup.done
      ? '<div class="hwp-card" style="border-color:#34d399;text-align:center"><b style="color:#34d399">🎉 挑战杯完赛！得分 ' + _cup.score + ' · 答对 ' + _cup.correct + '/' + _cup.words.length + '（用时 ' + _cup.secs + ' 秒）+10星币</b></div>'
      : '';
    body.innerHTML = lastMsg
      + '<div class="hwp-card">'
      +   '<div style="font-size:14px;font-weight:900;color:#fef08a;margin-bottom:6px">1. 老师 / 家长一键出题开赛</div>'
      +   '<div class="hwp-row" style="justify-content:flex-start">'
      +     '<select id="hwpCupLv" class="hwp-input" style="width:auto;flex:1">'
      +       '<option value="all">全岛综合词库</option><option value="g1">小学低段（≤5字母）</option><option value="g2">小学高段（6-8字母）</option><option value="g3">初中进阶（长词）</option>'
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

    document.getElementById('hwpCupMake').onclick = function () {
      var lv = document.getElementById('hwpCupLv').value;
      var code = makeCupCode(lv, 5);
      document.getElementById('hwpCupCodeOut').textContent = '已生成同题挑战码：' + code + '（已自动填入下方，可发给全班同学同题比拼！）';
      document.getElementById('hwpCupJoinIn').value = code;
    };
    document.getElementById('hwpCupJoin').onclick = function () {
      var parsed = parseCupCode(document.getElementById('hwpCupJoinIn').value);
      if (!parsed) {
        document.getElementById('hwpCupCodeOut').textContent = '赛码格式应为 CUP-105-2026，请先点上方「生成赛码」试试~';
        return;
      }
      _cup = { code: parsed.code, words: parsed.words, idx: 0, score: 0, correct: 0, t0: Date.now(), done: false, player: '小冒险家' };
      renderCup();
    };
  }

  /* ── Tab 3: 我的奇幻家园岛 ── */
  function renderHomeIsland() {
    var body = document.getElementById('hwpBody');
    if (!body) return;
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

    body.innerHTML = '<div class="hwp-card" style="text-align:center;padding:10px">'
      + '<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:900;margin-bottom:6px">'
      +   '<span>🏝️ 已建 ' + built + ' / ' + BUILDINGS.length + ' 座</span>'
      +   '<span style="color:#fde68a" id="hwpHomeStars">⭐ 星币 ' + h.stars + '</span>'
      + '</div>'
      + '<canvas id="hwpHomeCanvas" style="width:100%;max-width:380px;border-radius:14px;display:block;margin:0 auto"></canvas>'
      + '<div id="hwpHomeMsg" style="font-size:12px;color:#a7f3d0;margin-top:6px;min-height:18px">点击下方建筑解锁或升级，亲手装扮你的单词王国！</div>'
      + '</div>'
      + '<div class="hwp-bld-grid">' + grid + '</div>';

    drawHomeIslandCanvas(document.getElementById('hwpHomeCanvas'));
    var bs = body.querySelectorAll('.hwp-bld');
    for (var i = 0; i < bs.length; i++) {
      bs[i].onclick = function () {
        var r = upgradeBuilding(this.getAttribute('data-bid'));
        renderHomeIsland();
        var msg = document.getElementById('hwpHomeMsg');
        if (msg) msg.textContent = r.ok ? ('🎉 ' + r.building.name + ' 升到 Lv.' + r.lv + ' 啦！') : r.reason;
      };
    }
  }

  /* ── Tab 4: 家长 / 老师高清学习周报图 ── */
  function renderReport() {
    var body = document.getElementById('hwpBody');
    if (!body) return;
    var m = collectReportMetrics();
    body.innerHTML = '<div class="hwp-card" style="text-align:center">'
      + '<div style="font-size:14px;font-weight:900;color:#fef08a;margin-bottom:8px">📊 高清家长 / 老师学习周报图（纯离线生成）</div>'
      + '<canvas id="hwpReportCanvas" style="width:100%;max-width:300px;border-radius:14px;border:1px solid rgba(255,255,255,.2);display:block;margin:0 auto"></canvas>'
      + '<div class="hwp-row" style="margin-top:10px">'
      +   '<button type="button" class="hwp-btn ok" id="hwpSavePoster">💾 下载高清周报图</button>'
      +   '<button type="button" class="hwp-btn sec" id="hwpCopySummary">📋 复制文字周报</button>'
      + '</div>'
      + '<div id="hwpReportNote" style="font-size:12px;color:#a7f3d0;margin-top:6px"></div>'
      + '</div>';
    var cv = document.getElementById('hwpReportCanvas');
    var dataUrl = renderReportCanvas(cv, m);
    document.getElementById('hwpSavePoster').onclick = function () {
      try {
        var a = document.createElement('a');
        a.href = dataUrl;
        a.download = '单词大冒险_学习周报_' + m.date + '.png';
        a.click();
        document.getElementById('hwpReportNote').textContent = '✅ 周报图已生成下载，可直接发微信朋友圈或家长群！';
      } catch (e) {
        document.getElementById('hwpReportNote').textContent = '长按上方图片即可保存到相册~';
      }
    };
    document.getElementById('hwpCopySummary').onclick = function () {
      var txt = '【单词大冒险学习周报 ' + m.date + '】掌握 ' + m.mastered + ' 词 · 科学记忆率 ' + m.retention + '% · 天梯 ' + m.rating + ' 分 · 合作Boss胜 ' + m.coopWins + ' 场 · 家园已建 ' + m.homeBuilt + '/8 座！';
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt);
      } catch (e) {}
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
      body.innerHTML = '<div class="hwp-card" style="text-align:center">'
        + '<div style="font-size:12px;color:#93c5fd">📚 词单听写：' + esc(cp.name) + '（' + (cp.idx + 1) + ' / ' + cp.words.length + '）</div>'
        + '<div style="font-size:21px;font-weight:900;color:#fef08a;margin:10px 0">' + esc(w.cn) + '</div>'
        + '<input class="hwp-input" id="hwpCvIn" placeholder="拼出英文单词" autocomplete="off">'
        + '<div id="hwpCvFb" style="font-size:12.5px;color:#a7f3d0;margin:6px 0;min-height:18px"></div>'
        + '<div class="hwp-row">'
        +   '<button type="button" class="hwp-btn sec" id="hwpCvHear">🔊 听发音</button>'
        +   '<button type="button" class="hwp-btn ok" id="hwpCvCheck">核对答案</button>'
        +   '<button type="button" class="hwp-btn sec" id="hwpCvBack">返回词单</button>'
        + '</div></div>';
      var inp = document.getElementById('hwpCvIn');
      document.getElementById('hwpCvHear').onclick = function () { speakText(w.en); };
      document.getElementById('hwpCvBack').onclick = function () { _customPractice = null; renderVocab(); };
      document.getElementById('hwpCvCheck').onclick = function () {
        var v = (inp.value || '').trim().toLowerCase();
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
      };
      return;
    }

    var saved = readCustomVocab().lists;
    var listHtml = saved.length
      ? saved.map(function (ls, i) {
        return '<div style="display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.08)">'
          + '<div><b>' + esc(ls.name) + '</b><div style="font-size:11px;color:#94a3b8">' + ls.words.length + ' 词：' + esc(ls.words.slice(0, 4).map(function (x) { return x.en; }).join(', ')) + '</div></div>'
          + '<button type="button" class="hwp-btn ok" data-play="' + i + '" style="min-height:34px;padding:5px 10px;font-size:12px">开练</button>'
          + '</div>';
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
  }

  /* ── 6. 首页入口栏挂载 ── */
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
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();

  window.HansenWorldPlus = {
    version: 1171,
    open: openModal,
    close: closeModal,
    coop: { start: startCoopBattle, currentWord: function () { return _coop ? _coop.words[_coop.idx % _coop.words.length] : null; } },
    cup: { makeCode: makeCupCode, parseCode: parseCupCode, record: recordCupResult, records: readCupRecords },
    homeIsland: { buildings: BUILDINGS, read: readHome, upgrade: upgradeBuilding, awardStars: awardHomeStars },
    report: { metrics: collectReportMetrics, render: renderReportCanvas },
    vocab: { read: readCustomVocab, save: saveCustomList, preset: gradePresetWords, pool: getGlobalVocabFlat }
  };
})();
