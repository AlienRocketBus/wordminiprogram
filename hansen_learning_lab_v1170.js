/* hansen_learning_lab_v1170.js —— v1170 科学记忆内核：
 *   1. FSRS / 艾宾浩斯遗忘曲线记忆雷达 + 30秒抢救快忘词冲刺
 *   2. 自然拼读（Phonics）音节拆分 + 词根词缀联想高亮（并自动增强答错小课卡）
 *   3. 开口跟读练音室（Web Speech 实时打分 + MediaRecorder 录音对比兜底）
 *   4. 词串冒险微故事剧场（用刚学的 5–6 个词串成 3 句互动双语小故事）
 *
 * 严格遵守全站红线：
 *   - 零 毛玻璃滤镜、零平面非零 rotate、零闪白、零震屏
 *   - 首页在岛屿打开时零 localStorage 轮询、零后台计时器
 *   - 岛页隐藏时零声音、零后台计时
 *   - 存储键 hansen_srs_fsrs_v1170 / hansen_lab_stats_v1170 自动纳入全局备份与账号切换清理
 */
(function () {
  'use strict';
  if (window.__hsnLearningLabV1170) return;
  window.__hsnLearningLabV1170 = true;

  var SRS_KEY = 'hansen_srs_fsrs_v1170';
  var STATS_KEY = 'hansen_lab_stats_v1170';
  var DAY_MS = 86400000;
  var _srsMem = null;
  var _srsDirty = false;
  var _saveTimer = 0;
  var _sylTimers = [];
  var _activeStream = null;
  var _activeRecorder = null;
  var _recordedUrl = '';
  var _backUnsub = null;
  var _lastFocusEl = null;
  var _storyTplIdx = 0;
  var _prevBodyOverflow = '';
  var _srsLastFeedback = '';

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

  function isPageHidden() {
    try {
      if (document.hidden || document.visibilityState === 'hidden') return true;
      if (isIslandFrameOpen()) return true;
      if (window.frameElement && typeof window.frameElement.getClientRects === 'function' && !window.frameElement.getClientRects().length) return true;
    } catch (e) {}
    return false;
  }

  function pageKind() {
    var p = '';
    try { p = (location.pathname || '').split('/').pop().toLowerCase(); } catch (e) {}
    if (!p || p === 'index.html') return 'home';
    if (p.indexOf('island_') === 0) return 'island';
    return 'other';
  }

  function isMuted() {
    try {
      if (window.HansenMute && typeof window.HansenMute.isMuted === 'function' && window.HansenMute.isMuted()) return true;
      if (localStorage.getItem('hansen_muted') === '1') return true;
    } catch (e) {}
    return false;
  }

  function speakText(text, rate) {
    if (!text || isPageHidden() || isMuted()) return;
    try {
      var r = (typeof rate === 'number' && isFinite(rate)) ? rate : 0.92;
      if (r >= 0.85 && typeof window.speak === 'function') { window.speak(text); return; }
      if (window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function') {
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(String(text));
        u.lang = 'en-US';
        u.rate = r;
        window.speechSynthesis.speak(u);
      } else if (typeof window.speak === 'function') {
        window.speak(text);
      }
    } catch (e) {}
  }

  /* ── 1. 自然拼读（Phonics）音节拆分 + 规则提示 ── */
  var PREFIXES = [
    ['un', 'un- 表示“不、相反”'],
    ['re', 're- 表示“再一次、重新”'],
    ['dis', 'dis- 表示“否定、分开”'],
    ['pre', 'pre- 表示“在…之前”'],
    ['mis', 'mis- 表示“错误地”'],
    ['over', 'over- 表示“过度、在上方”'],
    ['under', 'under- 表示“在下方、不足”']
  ];
  var SUFFIXES = [
    ['tion', '-tion 常见名词后缀（读 /ʃən/）'],
    ['sion', '-sion 常见名词后缀'],
    ['ture', '-ture 常发 /tʃə/（如 adventure / picture）'],
    ['ment', '-ment 表示状态或结果'],
    ['ness', '-ness 构成抽象名词'],
    ['ful', '-ful 表示“充满…的”'],
    ['less', '-less 表示“没有…的”'],
    ['able', '-able 表示“能够…的”'],
    ['ing', '-ing 动词进行或动名词后缀'],
    ['est', '-est 形容词最高级（最…）'],
    ['er', '-er 表示做某事的人/物或比较级'],
    ['ly', '-ly 副词后缀（…地）']
  ];
  var PATTERNS = [
    ['ch', 'ch 常发 /tʃ/（如 chair）'],
    ['sh', 'sh 常发 /ʃ/（如 sheep）'],
    ['th', 'th 轻咬舌尖发 /θ/ 或 /ð/'],
    ['ph', 'ph 组合发 /f/（如 elephant）'],
    ['wh', 'wh 常发 /w/（如 whale）'],
    ['ck', 'ck 组合发 /k/（如 duck）'],
    ['ng', 'ng 鼻音发 /ŋ/（如 sing）'],
    ['ee', 'ee 双元音发长音 /iː/'],
    ['ea', 'ea 常见发长音 /iː/（如 peach）'],
    ['oo', 'oo 常发 /uː/ 或 /ʊ/（如 moon/book）'],
    ['ai', 'ai 组合常发 /eɪ/（如 rain）'],
    ['oa', 'oa 组合常发 /əʊ/（如 boat）'],
    ['ou', 'ou 组合常发 /aʊ/（如 house）'],
    ['ow', 'ow 常发 /aʊ/ 或 /əʊ/'],
    ['ar', 'ar 卷舌音 /ɑː/（如 car）'],
    ['or', 'or 卷舌音 /ɔː/（如 fork）'],
    ['er', 'er 常发 /ə/ 或 /ɜː/']
  ];

  /* 词典级高频易错词音节校准表（优先保证中小学核心词 100% 符合词典音节切分） */
  var SYL_DICT = {
    elephant: ['el', 'e', 'phant'],
    watermelon: ['wa', 'ter', 'mel', 'on'],
    adventure: ['ad', 'ven', 'ture'],
    beautiful: ['beau', 'ti', 'ful'],
    strawberry: ['straw', 'ber', 'ry'],
    butterfly: ['but', 'ter', 'fly'],
    wonderful: ['won', 'der', 'ful'],
    rainbow: ['rain', 'bow'],
    apple: ['ap', 'ple'],
    table: ['ta', 'ble'],
    purple: ['pur', 'ple'],
    little: ['lit', 'tle'],
    bottle: ['bot', 'tle'],
    circle: ['cir', 'cle'],
    middle: ['mid', 'dle'],
    people: ['peo', 'ple'],
    uncle: ['un', 'cle'],
    noodle: ['noo', 'dle'],
    bicycle: ['bi', 'cy', 'cle'],
    chocolate: ['choc', 'o', 'late'],
    vegetable: ['veg', 'e', 'ta', 'ble'],
    favorite: ['fa', 'vo', 'rite'],
    favourite: ['fa', 'vou', 'rite'],
    family: ['fam', 'i', 'ly'],
    animal: ['an', 'i', 'mal'],
    library: ['li', 'brar', 'y'],
    umbrella: ['um', 'brel', 'la'],
    banana: ['ba', 'na', 'na'],
    tomato: ['to', 'ma', 'to'],
    potato: ['po', 'ta', 'to'],
    kangaroo: ['kan', 'ga', 'roo'],
    dinosaur: ['di', 'no', 'saur'],
    crocodile: ['croc', 'o', 'dile'],
    astronaut: ['as', 'tro', 'naut'],
    universe: ['u', 'ni', 'verse'],
    together: ['to', 'geth', 'er'],
    tomorrow: ['to', 'mor', 'row'],
    yesterday: ['yes', 'ter', 'day'],
    remember: ['re', 'mem', 'ber'],
    different: ['dif', 'fer', 'ent'],
    important: ['im', 'por', 'tant'],
    delicious: ['de', 'li', 'cious'],
    dangerous: ['dan', 'ger', 'ous'],
    playground: ['play', 'ground'],
    classroom: ['class', 'room'],
    homework: ['home', 'work'],
    breakfast: ['break', 'fast'],
    computer: ['com', 'pu', 'ter'],
    hospital: ['hos', 'pi', 'tal'],
    mountain: ['moun', 'tain'],
    exercise: ['ex', 'er', 'cise'],
    calendar: ['cal', 'en', 'dar'],
    saturday: ['sat', 'ur', 'day'],
    wednesday: ['wednes', 'day'],
    february: ['feb', 'ru', 'ar', 'y']
  };

  function preserveCaseSplit(orig, parts) {
    var pos = 0;
    return parts.map(function (p) {
      var seg = orig.slice(pos, pos + p.length);
      pos += p.length;
      return seg || p;
    });
  }

  function splitSyllables(word) {
    var clean = String(word || '').trim();
    if (!clean) return [];
    if (clean.indexOf(' ') >= 0) {
      return clean.split(/\s+/).reduce(function (acc, part) {
        return acc.concat(splitSyllables(part));
      }, []);
    }
    var low = clean.toLowerCase().replace(/[^a-z]/g, '');
    if (SYL_DICT[low] && low.length === clean.length) {
      return preserveCaseSplit(clean, SYL_DICT[low]);
    }
    if (low.length <= 4) return [clean];
    /* 优先切分尾缀 -le（辅音+le，如 can-dle / tur-tle / puz-zle） */
    var tailParts = [];
    var workClean = clean;
    var workLow = low;
    if (workLow.length >= 5 && /[^aeiouy]le$/.test(workLow) && !/[aeiouy]ckle$/.test(workLow)) {
      tailParts.unshift(workClean.slice(-3));
      workClean = workClean.slice(0, -3);
      workLow = workLow.slice(0, -3);
    } else if (workLow.length >= 6 && /(?:tion|sion|ture|ment|ness|less|able|ful)$/.test(workLow)) {
      var sfM = /(tion|sion|ture|ment|ness|less|able|ful)$/.exec(workLow);
      if (sfM && workLow.length - sfM[1].length >= 2 && /[aeiouy]/.test(workLow.slice(0, -sfM[1].length))) {
        tailParts.unshift(workClean.slice(-sfM[1].length));
        workClean = workClean.slice(0, -sfM[1].length);
        workLow = workLow.slice(0, -sfM[1].length);
      }
    }
    /* 保留常见元音组合与辅音连缀，按元音核切分音节 */
    var out = [];
    var cur = '';
    var clusters = /^(?:ch|sh|th|ph|wh|ck|tr|dr|br|cr|fr|gr|pr|bl|cl|fl|gl|pl|sl|sp|st|sk|sm|sn|sw|qu|ng|nk)/;
    var vowelTeams = /^(?:ai|ay|ea|ee|ei|ey|ie|oa|oe|oi|oy|oo|ou|ow|ue|ui|au|aw)/;
    var i = 0;
    while (i < workLow.length) {
      var rest = workLow.slice(i);
      var vt = vowelTeams.exec(rest);
      if (vt) {
        cur += workClean.slice(i, i + vt[0].length);
        i += vt[0].length;
      } else {
        cur += workClean[i];
        i++;
      }
      /* 若当前段已包含元音，并且后面还有元音核（排除末尾静音 e） */
      var hasV = /[aeiouy]/i.test(cur);
      var rem = workLow.slice(i);
      var remHasRealVowel = /[aeiouy]/.test(rem) && !(rem.length === 1 && rem === 'e') && !(rem.length === 2 && rem === 'es');
      if (hasV && remHasRealVowel) {
        var cMatch = /^[^aeiouy]+/.exec(rem);
        if (cMatch) {
          var cons = cMatch[0];
          if (cons.length === 1) {
            /* 允许首音节单字母元音切分（如 a·bout / o·pen / i·dea），但确保首段含元音 */
            if (cur.length >= 2 || (out.length === 0 && /^[aeiou]$/i.test(cur))) { out.push(cur); cur = ''; }
          } else if (cons.length === 2) {
            if (clusters.test(cons)) {
              if (cur.length >= 2 || (out.length === 0 && /^[aeiou]$/i.test(cur))) { out.push(cur); cur = ''; }
            } else {
              cur += workClean[i]; i++;
              out.push(cur); cur = '';
            }
          } else {
            var take = clusters.test(cons.slice(-2)) ? cons.length - 2 : cons.length - 1;
            cur += workClean.slice(i, i + take);
            i += take;
            out.push(cur); cur = '';
          }
        }
      }
    }
    if (cur) {
      if (out.length && cur.length === 1 && !/[aeiouy]/i.test(cur)) out[out.length - 1] += cur;
      else out.push(cur);
    }
    var combined = out.concat(tailParts);
    return combined.length ? combined : [clean];
  }

  function analyzePhonics(word) {
    var clean = String(word || '').trim();
    var low = clean.toLowerCase();
    var syllables = splitSyllables(clean);
    var hints = [];
    for (var p = 0; p < PREFIXES.length; p++) {
      if (low.length >= PREFIXES[p][0].length + 3 && low.indexOf(PREFIXES[p][0]) === 0) {
        hints.push(PREFIXES[p][1]);
        break;
      }
    }
    for (var s = 0; s < SUFFIXES.length; s++) {
      var sf = SUFFIXES[s][0];
      if (low.length >= sf.length + 3 && low.slice(-sf.length) === sf) {
        hints.push(SUFFIXES[s][1]);
        break;
      }
    }
    if (/^[a-z]*[aeiou][^aeiouy]e$/.test(low) && low.length >= 4) {
      hints.push('魔法尾音 e（Magic-e）：末尾 e 不发音，前面元音读字母本音');
    }
    for (var k = 0; k < PATTERNS.length && hints.length < 3; k++) {
      if (low.indexOf(PATTERNS[k][0]) >= 0) hints.push(PATTERNS[k][1]);
    }
    if (!hints.length) {
      hints.push(syllables.length > 1 ? ('按 ' + syllables.length + ' 个音节分块朗读，边读边拼记得最牢') : '单音节高频词，直接拼读声母+韵母最顺口');
    }
    return { word: clean, syllables: syllables, hints: hints.slice(0, 3) };
  }

  function phonicsChipsHtml(word) {
    var info = analyzePhonics(word);
    var colors = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#f472b6'];
    var chips = info.syllables.map(function (sy, idx) {
      var c = colors[idx % colors.length];
      return '<span class="hlab-syl" style="border-color:' + c + ';color:' + c + '">' + esc(sy) + '</span>';
    }).join('<span class="hlab-dot">·</span>');
    return '<div class="hlab-phonics-box">'
      + '<div class="hlab-syl-row">' + chips + '</div>'
      + '<div class="hlab-hint">' + esc(info.hints[0]) + '</div>'
      + '</div>';
  }

  /* ── 2. FSRS 遗忘曲线记忆调度引擎 ── */
  function loadSrs() {
    if (_srsMem) return _srsMem;
    var map = {};
    try {
      var raw = localStorage.getItem(SRS_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object' && !Array.isArray(o)) map = o;
      }
    } catch (e) {}
    _srsMem = map;
    return _srsMem;
  }

  function scheduleSaveSrs() {
    _srsDirty = true;
    clearTimeout(_saveTimer);
    _saveTimer = setTimeout(flushSrs, 450);
  }

  function flushSrs() {
    clearTimeout(_saveTimer);
    _saveTimer = 0;
    if (!_srsMem || !_srsDirty) return;
    _srsDirty = false;
    try {
      /* 控制最大词条数防止配额膨胀（保留全部高频活跃词 <= 1500） */
      var keys = Object.keys(_srsMem);
      if (keys.length > 1500) {
        keys.sort(function (a, b) { return ((_srsMem[b] && _srsMem[b].lastAt) || 0) - ((_srsMem[a] && _srsMem[a].lastAt) || 0); });
        var slim = {};
        for (var i = 0; i < 1500; i++) slim[keys[i]] = _srsMem[keys[i]];
        _srsMem = slim;
      }
      localStorage.setItem(SRS_KEY, JSON.stringify(_srsMem));
      if (window.__hsnChangeNotify) window.__hsnChangeNotify(SRS_KEY);
    } catch (e) {}
  }

  function retrievability(card, nowMs) {
    if (!card || !card.lastAt) return 0;
    var s = Math.max(0.25, Number(card.s) || 0.5);
    var elapsedDays = Math.max(0, ((nowMs || Date.now()) - card.lastAt) / DAY_MS);
    return 1 / (1 + elapsedDays / (9 * s));
  }

  /* rating: 1=Again(忘了), 2=Hard(有点模糊), 3=Good(记得), 4=Easy(秒答) */
  function reviewWord(en, rating, meta) {
    var key = String(en || '').trim().toLowerCase();
    if (!key || key.length > 48 || /[<>]/.test(key)) return null;
    var map = loadSrs();
    var now = Date.now();
    var prev = map[key] || { s: 0.5, d: 5.0, reps: 0, lapses: 0, lastAt: 0, dueAt: now, cn: '', pn: '', island: '' };
    var r = Math.max(1, Math.min(4, Math.floor(Number(rating) || 3)));
    var d = Number(prev.d) || 5.0;
    var s = Number(prev.s) || 0.5;
    var reps = Math.floor(Number(prev.reps) || 0);
    var lapses = Math.floor(Number(prev.lapses) || 0);

    if (r === 1) {
      d = Math.min(10, +(d + 0.85).toFixed(2));
      s = Math.max(0.25, +(s * 0.35).toFixed(2));
      lapses += 1;
      /* 忘了 → 10 分钟内立刻待抢救 */
      var dueAgain = now + 600000;
      map[key] = {
        en: String(en).trim(),
        cn: (meta && meta.cn) || prev.cn || '',
        pn: (meta && meta.pn) || prev.pn || '',
        island: (meta && meta.island) || prev.island || '',
        s: s, d: d, reps: reps, lapses: lapses, lastAt: now, dueAt: dueAgain
      };
    } else {
      reps += 1;
      var factor = r === 2 ? 1.25 : (r === 4 ? 2.6 : (1.75 + 0.14 * (10 - d)));
      d = Math.max(1, Math.min(10, +(d + (r === 2 ? 0.2 : r === 4 ? -0.45 : -0.15)).toFixed(2)));
      s = reps === 1
        ? (r === 4 ? 4 : r === 3 ? 1.2 : 0.6)
        : Math.min(365, +(Math.max(1, s * factor)).toFixed(2));
      map[key] = {
        en: String(en).trim(),
        cn: (meta && meta.cn) || prev.cn || '',
        pn: (meta && meta.pn) || prev.pn || '',
        island: (meta && meta.island) || prev.island || '',
        s: s, d: d, reps: reps, lapses: lapses, lastAt: now, dueAt: now + Math.round(s * DAY_MS)
      };
    }
    scheduleSaveSrs();
    return map[key];
  }

  function collectAllVocabPool() {
    var out = [];
    var seen = {};
    function pushWord(w, island) {
      if (!w || !w.en) return;
      var k = String(w.en).trim().toLowerCase();
      if (!k || seen[k]) return;
      seen[k] = 1;
      out.push({ en: String(w.en).trim(), cn: String(w.cn || ''), pn: String(w.pn || ''), ex: String(w.ex || ''), exCn: String(w.exCn || ''), island: island || '' });
    }
    if (Array.isArray(window.allW) && window.allW.length) {
      var curKey = window.__hsnSaveKey || 'current';
      for (var i = 0; i < window.allW.length; i++) pushWord(window.allW[i], curKey);
    }
    if (window.HANSEN_VOCAB_ALL && typeof window.HANSEN_VOCAB_ALL === 'object') {
      var ks = Object.keys(window.HANSEN_VOCAB_ALL);
      for (var j = 0; j < ks.length; j++) {
        var arr = window.HANSEN_VOCAB_ALL[ks[j]];
        if (Array.isArray(arr)) {
          for (var m = 0; m < arr.length; m++) pushWord(arr[m], ks[j]);
        }
      }
    }
    if (!out.length) {
      /* 兜底基础示例词，保证无 vocab_all.js 的单页也能打开演示 */
      out = [
        { en: 'elephant', cn: '大象', pn: '/ˈelɪfənt/', island: 'demo' },
        { en: 'watermelon', cn: '西瓜', pn: '/ˈwɔːtəmelən/', island: 'demo' },
        { en: 'adventure', cn: '冒险', pn: '/ədˈventʃə/', island: 'demo' },
        { en: 'rainbow', cn: '彩虹', pn: '/ˈreɪnbəʊ/', island: 'demo' },
        { en: 'butterfly', cn: '蝴蝶', pn: '/ˈbʌtəflaɪ/', island: 'demo' },
        { en: 'wonderful', cn: '精彩的', pn: '/ˈwʌndəfl/', island: 'demo' }
      ];
    }
    return out;
  }

  function getDueWords(limit) {
    var map = loadSrs();
    var now = Date.now();
    var due = [];
    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i++) {
      var c = map[keys[i]];
      if (!c || !c.en) continue;
      var R = retrievability(c, now);
      if (c.dueAt <= now || R < 0.85) {
        due.push({ card: c, R: R });
      }
    }
    due.sort(function (a, b) { return a.R - b.R; });
    var res = due.slice(0, limit || 5).map(function (x) {
      return {
        en: x.card.en, cn: x.card.cn, pn: x.card.pn, island: x.card.island,
        R: Math.round(x.R * 100), s: x.card.s, lapses: x.card.lapses
      };
    });
    /* 若当前还没积累到足够到期词，自动从词库补足新词/高频易错词供立刻练习 */
    if (res.length < (limit || 5)) {
      var pool = collectAllVocabPool();
      var have = {};
      res.forEach(function (x) { have[x.en.toLowerCase()] = 1; });
      for (var p = 0; p < pool.length && res.length < (limit || 5); p++) {
        var w = pool[p];
        if (!have[w.en.toLowerCase()]) {
          have[w.en.toLowerCase()] = 1;
          res.push({ en: w.en, cn: w.cn, pn: w.pn, island: w.island, R: 72, s: 0.5, lapses: 0, fresh: true });
        }
      }
    }
    return res;
  }

  function srsSummary() {
    var map = loadSrs();
    var now = Date.now();
    var ks = Object.keys(map);
    var due = 0, mastered = 0, sumR = 0;
    for (var i = 0; i < ks.length; i++) {
      var c = map[ks[i]];
      if (!c) continue;
      var R = retrievability(c, now);
      sumR += R;
      if (c.dueAt <= now || R < 0.85) due++;
      if ((Number(c.s) || 0) >= 7) mastered++;
    }
    return {
      tracked: ks.length,
      due: due,
      mastered: mastered,
      avgRetention: ks.length ? Math.round((sumR / ks.length) * 100) : 100
    };
  }

  function readLabStats() {
    var def = { rescues: 0, speaks: 0, stories: 0 };
    try {
      var o = JSON.parse(localStorage.getItem(STATS_KEY) || 'null');
      if (o && typeof o === 'object') {
        return {
          rescues: Math.max(0, Math.floor(Number(o.rescues) || 0)),
          speaks: Math.max(0, Math.floor(Number(o.speaks) || 0)),
          stories: Math.max(0, Math.floor(Number(o.stories) || 0))
        };
      }
    } catch (e) {}
    return def;
  }

  function bumpLabStat(field) {
    var st = readLabStats();
    st[field] = (st[field] || 0) + 1;
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(st));
      if (window.__hsnChangeNotify) window.__hsnChangeNotify(STATS_KEY);
    } catch (e) {}
    return st;
  }

  /* ── 3. 字符串相似度（供开口跟读打分） ── */
  function similarityScore(target, spoken) {
    var a = String(target || '').toLowerCase().replace(/[^a-z]/g, '');
    var b = String(spoken || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!a || !b) return 0;
    if (a === b) return 100;
    if (b.indexOf(a) >= 0) return 96;
    var m = a.length, n = b.length;
    var dp = [];
    for (var i = 0; i <= m; i++) {
      dp[i] = [i];
      for (var j = 1; j <= n; j++) dp[i][j] = i === 0 ? j : 0;
    }
    for (var r = 1; r <= m; r++) {
      for (var c = 1; c <= n; c++) {
        var cost = a[r - 1] === b[c - 1] ? 0 : 1;
        dp[r][c] = Math.min(dp[r - 1][c] + 1, dp[r][c - 1] + 1, dp[r - 1][c - 1] + cost);
      }
    }
    var dist = dp[m][n];
    return Math.max(0, Math.round((1 - dist / Math.max(m, n)) * 100));
  }

  function clearSylTimers() {
    while (_sylTimers.length) clearTimeout(_sylTimers.pop());
  }

  function illuminateSyllables(scopeEl) {
    clearSylTimers();
    if (!scopeEl) return;
    var chips = scopeEl.querySelectorAll('.hlab-syl');
    for (var i = 0; i < chips.length; i++) chips[i].classList.remove('lit');
    for (var j = 0; j < chips.length; j++) {
      (function (chip, idx) {
        _sylTimers.push(setTimeout(function () {
          for (var k = 0; k < chips.length; k++) chips[k].classList.toggle('lit', k === idx);
        }, idx * 260));
      })(chips[j], j);
    }
    _sylTimers.push(setTimeout(function () {
      for (var m = 0; m < chips.length; m++) chips[m].classList.remove('lit');
    }, chips.length * 260 + 360));
  }

  function stopRecording() {
    try {
      if (_activeRecorder && _activeRecorder.state && _activeRecorder.state !== 'inactive') _activeRecorder.stop();
    } catch (e) {}
    _activeRecorder = null;
    try {
      if (_activeStream && typeof _activeStream.getTracks === 'function') {
        _activeStream.getTracks().forEach(function (tr) { try { tr.stop(); } catch (e) {} });
      }
    } catch (e) {}
    _activeStream = null;
  }

  function clearRecordedUrl() {
    if (_recordedUrl) {
      try { if (window.URL && URL.revokeObjectURL) URL.revokeObjectURL(_recordedUrl); } catch (e) {}
      _recordedUrl = '';
    }
  }

  /* 从全部 27 座岛的已学词与错题本按需同步进 FSRS 雷达（仅打开记忆雷达时调用，零启动/空闲开销） */
  var ISLAND_SAVE_TO_VOCAB = {
    wordIslandAnimal: 'animal', wordIslandFood: 'food', wordIslandSports: 'sports',
    wordIslandPeople: 'job', wordIslandColorNum: 'color', wordIslandNature: 'nature',
    wordIslandVerbs: 'action', wordIslandTransport: 'traffic', wordIslandBody: 'body',
    wordIslandCity: 'city', wordIslandClothes: 'clothes', wordIslandHouse: 'home',
    wordIslandFamily: 'family', wordIslandSchool: 'school', wordIslandTime: 'time',
    wordIslandAdj: 'adjective', wordIslandMisc: 'treasure', wordIslandPronouns: 'question',
    wordIslandSeason: 'season'
  };

  var ID_TO_SAVE_KEY = {
    action: 'wordIslandVerbs', adjective: 'wordIslandAdj', animal: 'wordIslandAnimal',
    body: 'wordIslandBody', city: 'wordIslandCity', clothes: 'wordIslandClothes',
    color: 'wordIslandColorNum', family: 'wordIslandFamily', food: 'wordIslandFood',
    home: 'wordIslandHouse', job: 'wordIslandPeople', nature: 'wordIslandNature',
    question: 'wordIslandPronouns', school: 'wordIslandSchool', sports: 'wordIslandSports',
    time: 'wordIslandTime', traffic: 'wordIslandTransport', treasure: 'wordIslandMisc',
    season: 'wordIslandSeason'
  };

  function bootstrapFromIslands() {
    var map = loadSrs();
    var now = Date.now();
    var imported = 0;
    var vocabAll = (window.HANSEN_VOCAB_ALL && typeof window.HANSEN_VOCAB_ALL === 'object') ? window.HANSEN_VOCAB_ALL : {};

    function vocabListOf(idOrKey) {
      var sk = ID_TO_SAVE_KEY[idOrKey] || idOrKey;
      if (window.__hsnSaveKey === sk && Array.isArray(window.allW) && window.allW.length) return window.allW;
      if (Array.isArray(vocabAll[sk])) return vocabAll[sk];
      if (Array.isArray(vocabAll[idOrKey])) return vocabAll[idOrKey];
      return null;
    }

    function seedWord(w, islandKey, isWrong, wrongCnt) {
      if (!w || !w.en) return;
      var k = String(w.en).trim().toLowerCase();
      if (!k || k.length > 48 || /[<>]/.test(k)) return;
      var cur = map[k];
      if (!cur) {
        map[k] = isWrong
          ? { en: String(w.en).trim(), cn: String(w.cn || ''), pn: String(w.pn || ''), island: islandKey || '', s: 0.4, d: 6.2, reps: 0, lapses: Math.max(1, wrongCnt || 1), lastAt: now - 3600000, dueAt: now - 60000 }
          : { en: String(w.en).trim(), cn: String(w.cn || ''), pn: String(w.pn || ''), island: islandKey || '', s: 2.5, d: 4.8, reps: 1, lapses: 0, lastAt: now - Math.round(DAY_MS * 0.5), dueAt: now + Math.round(DAY_MS * 2.0) };
        imported++;
      } else if (isWrong && cur.lapses === 0 && cur.reps <= 1) {
        cur.lapses = Math.max(1, wrongCnt || 1);
        cur.s = Math.min(cur.s || 0.5, 0.45);
        cur.dueAt = Math.min(cur.dueAt || now, now - 60000);
        imported++;
      }
    }

    /* 1. 优先复用权威进度账本内存缓存 HansenCanonical.readRO()（严禁绕过缓存直接解析原文） */
    try {
      var cp = (window.HansenCanonical && typeof window.HansenCanonical.readRO === 'function')
        ? window.HansenCanonical.readRO() : null;
      if (cp && cp.islands && typeof cp.islands === 'object') {
        Object.keys(cp.islands).forEach(function (id) {
          var rec = cp.islands[id];
          var list = vocabListOf(id);
          if (!rec || !list) return;
          if (rec.wrongs && typeof rec.wrongs === 'object') {
            Object.keys(rec.wrongs).forEach(function (ix) {
              var cnt = Number(rec.wrongs[ix]) || 0;
              if (cnt > 0 && list[Number(ix)]) seedWord(list[Number(ix)], id, true, cnt);
            });
          }
          if (Array.isArray(rec.learned)) {
            for (var i = 0; i < rec.learned.length; i++) {
              var w = list[Number(rec.learned[i])];
              if (w) seedWord(w, id, false, 0);
            }
          }
        });
      }
    } catch (e) {}

    /* 2. 扫描传统 wordIsland* 与当前岛的 window.allW（HANSEN_VOCAB_ALL 以 wordIsland* 为主键） */
    try {
      Object.keys(ISLAND_SAVE_TO_VOCAB).forEach(function (sk) {
        var raw = localStorage.getItem(sk);
        if (!raw) return;
        var o = JSON.parse(raw);
        if (!o || typeof o !== 'object') return;
        var vid = ISLAND_SAVE_TO_VOCAB[sk];
        var list = vocabListOf(sk);
        if (!list) return;
        if (o.wrongs && typeof o.wrongs === 'object') {
          Object.keys(o.wrongs).forEach(function (ix) {
            var cnt = Number(o.wrongs[ix]) || 0;
            if (cnt > 0 && list[Number(ix)]) seedWord(list[Number(ix)], vid, true, cnt);
          });
        }
        if (Array.isArray(o.learned)) {
          for (var j = 0; j < o.learned.length; j++) {
            var w2 = list[Number(o.learned[j])];
            if (w2) seedWord(w2, vid, false, 0);
          }
        }
      });
      /* 当前岛若是 land1~8，也直接从当前岛存档与 allW 导入 */
      if (window.__hsnSaveKey && /^wordIslandLand[1-8]$/.test(window.__hsnSaveKey) && Array.isArray(window.allW)) {
        var lo = JSON.parse(localStorage.getItem(window.__hsnSaveKey) || 'null');
        if (lo && typeof lo === 'object') {
          if (lo.wrongs && typeof lo.wrongs === 'object') {
            Object.keys(lo.wrongs).forEach(function (ix) {
              var cnt = Number(lo.wrongs[ix]) || 0;
              if (cnt > 0 && window.allW[Number(ix)]) seedWord(window.allW[Number(ix)], window.__hsnSaveKey, true, cnt);
            });
          }
          if (Array.isArray(lo.learned)) {
            for (var li = 0; li < lo.learned.length; li++) {
              if (window.allW[Number(lo.learned[li])]) seedWord(window.allW[Number(lo.learned[li])], window.__hsnSaveKey, false, 0);
            }
          }
        }
      }
    } catch (e) {}

    if (imported > 0) {
      _srsDirty = true;
      flushSrs();
    }
    return { imported: imported, total: Object.keys(map).length };
  }

  /* ── 4. 词串冒险微故事生成器（5 套奇幻轮换模板 + 乱序词库防按序盲点） ── */
  var STORY_TEMPLATES = [
    function (w0, w1, w2, w3) {
      return {
        id: 'star',
        title: '🚀 星海单词微剧场',
        words: [w0, w1, w2, w3],
        sentences: [
          { parts: ['Today I met a magical ', ' on Star Island!'], answer: w0.en, cn: '今天我在星海岛上遇到了一只神奇的「' + (w0.cn || w0.en) + '」！' },
          { parts: ['It carried a bright ', ' and smiled near the ', '.'], answer: w1.en, extra: w2.en, cn: '它带着闪闪发光的「' + (w1.cn || w1.en) + '」，在「' + (w2.cn || w2.en) + '」旁边冲我微笑。' },
          { parts: ['Together we shouted "', '!" and unlocked the treasure chest!'], answer: w3.en, cn: '我们一起大喊「' + (w3.cn || w3.en) + '！」，成功打开了单词宝箱！' }
        ]
      };
    },
    function (w0, w1, w2, w3) {
      return {
        id: 'forest',
        title: '🌲 魔法森林野餐记',
        words: [w0, w1, w2, w3],
        sentences: [
          { parts: ['In the sunny forest, our pet found a glowing ', '.'], answer: w0.en, cn: '在阳光灿烂的森林里，我们的宠物发现了发光的「' + (w0.cn || w0.en) + '」。' },
          { parts: ['We shared a sweet ', ' under the old ', ' tree.'], answer: w1.en, extra: w2.en, cn: '我们在古老的「' + (w2.cn || w2.en) + '」树下分享了「' + (w1.cn || w1.en) + '」。' },
          { parts: ['A friendly owl sang about "', '" until sunset!'], answer: w3.en, cn: '一只友善的猫头鹰一直唱着关于「' + (w3.cn || w3.en) + '」的歌直到日落！' }
        ]
      };
    },
    function (w0, w1, w2, w3) {
      return {
        id: 'castle',
        title: '🏰 神秘古堡解谜夜',
        words: [w0, w1, w2, w3],
        sentences: [
          { parts: ['The crystal gate opened when I whispered "', '".'], answer: w0.en, cn: '当我轻声说出「' + (w0.cn || w0.en) + '」时，水晶大门缓缓打开。' },
          { parts: ['Inside the hall stood a golden ', ' holding a secret ', '.'], answer: w1.en, extra: w2.en, cn: '大厅里立着金色的「' + (w1.cn || w1.en) + '」，手里拿着神秘的「' + (w2.cn || w2.en) + '」。' },
          { parts: ['With courage and "', '", we solved the final puzzle!'], answer: w3.en, cn: '凭着勇气和「' + (w3.cn || w3.en) + '」，我们解开了最终谜题！' }
        ]
      };
    },
    function (w0, w1, w2, w3) {
      return {
        id: 'ocean',
        title: '🌊 深海潜艇奇遇记',
        words: [w0, w1, w2, w3],
        sentences: [
          { parts: ['Our silver submarine dived past a dancing ', '.'], answer: w0.en, cn: '我们的银色潜艇潜入深海，掠过正在起舞的「' + (w0.cn || w0.en) + '」。' },
          { parts: ['Through the window we spotted a ', ' shining beside the ', '.'], answer: w1.en, extra: w2.en, cn: '透过舷窗，我们看到「' + (w1.cn || w1.en) + '」在「' + (w2.cn || w2.en) + '」旁闪耀。' },
          { parts: ['Captain Pet cheered "', '!" as bubbles rose to the sky!'], answer: w3.en, cn: '宠物船长欢呼「' + (w3.cn || w3.en) + '！」，无数气泡升向海面！' }
        ]
      };
    },
    function (w0, w1, w2, w3) {
      return {
        id: 'carnival',
        title: '🎪 奇幻科学嘉年华',
        words: [w0, w1, w2, w3],
        sentences: [
          { parts: ['At the Sky Carnival, everyone cheered for the flying ', '!'], answer: w0.en, cn: '在天空嘉年华上，大家都在为会飞的「' + (w0.cn || w0.en) + '」喝彩！' },
          { parts: ['A robot mixed a ', ' with a sparkling ', ' on stage.'], answer: w1.en, extra: w2.en, cn: '机器人在舞台上把「' + (w1.cn || w1.en) + '」和闪亮的「' + (w2.cn || w2.en) + '」混合在一起。' },
          { parts: ['Fireworks spelled "', '" across the starry night!'], answer: w3.en, cn: '绚烂烟花在星空中拼出了「' + (w3.cn || w3.en) + '」！' }
        ]
      };
    }
  ];

  function shuffledIndices4() {
    var arr = [0, 1, 2, 3];
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    /* 保证绝不维持 0,1,2,3 原始答案顺序，孩子必须真正看语境选词 */
    if (arr[0] === 0 && arr[1] === 1 && arr[2] === 2 && arr[3] === 3) {
      arr = [2, 0, 3, 1];
    }
    return arr;
  }

  function buildStory(words, tplIndex) {
    var list = (words || []).slice(0, 5);
    var defaults = [
      { en: 'adventure', cn: '冒险' },
      { en: 'rainbow', cn: '彩虹' },
      { en: 'butterfly', cn: '蝴蝶' },
      { en: 'wonderful', cn: '精彩的' }
    ];
    var di = 0;
    while (list.length < 4) list.push(defaults[di++ % defaults.length]);
    var idx = (typeof tplIndex === 'number' && isFinite(tplIndex))
      ? Math.abs(Math.floor(tplIndex)) % STORY_TEMPLATES.length
      : (_storyTplIdx++ % STORY_TEMPLATES.length);
    return STORY_TEMPLATES[idx](list[0], list[1], list[2], list[3]);
  }

  /* ── 5. 统一样式注入（严格零 毛玻璃滤镜、零平面 rotate） ── */
  function injectStyles() {
    if (document.getElementById('hsnLabCssV1170')) return;
    var st = document.createElement('style');
    st.id = 'hsnLabCssV1170';
    st.textContent = ''
      + '#hsnLabBar{position:relative;z-index:4;max-width:720px;width:calc(100% - 8px);box-sizing:border-box;margin:6px auto;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:0;font-family:inherit}\n'
      + '#homeScreen #hsnLabBar{width:100%;max-width:560px;padding:0 14px;margin:0 auto 10px}\n'
      + '.hlab-entry{border:1.5px solid rgba(255,255,255,.22);border-radius:16px;padding:9px 6px;min-height:60px;cursor:pointer;font-family:inherit;'
      + 'background:linear-gradient(145deg,rgba(15,23,42,.90),rgba(30,41,59,.88));color:#f8fafc;text-align:center;'
      + 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;box-shadow:0 8px 20px rgba(15,23,42,.22),inset 0 1px 0 rgba(255,255,255,.16);transition:transform .16s ease,border-color .16s ease}\n'
      + '.hlab-entry:active{transform:scale(.96)}\n'
      + '.hlab-entry:focus-visible,.hlab-tab:focus-visible,.hlab-btn:focus-visible,.hlab-close:focus-visible{outline:2.5px solid #fde047;outline-offset:2px}\n'
      + '.hlab-entry .ico{font-size:20px;line-height:1.1}\n'
      + '.hlab-entry .nm{font-size:12px;font-weight:800;white-space:nowrap}\n'
      + '.hlab-entry .sub{font-size:10.5px;color:#93c5fd;font-weight:700}\n'
      + '.hlab-entry.urgent{border-color:rgba(251,191,36,.65);background:linear-gradient(145deg,rgba(49,46,129,.92),rgba(30,41,59,.90))}\n'
      + 'html.hsn-pal-violet .hlab-entry,html.hsn-pal-aurora .hlab-entry,html.hsn-pal-woods .hlab-entry{background:linear-gradient(145deg,var(--pal-surf-2,#1c1736),var(--pal-surf-1,#131026))!important;border-color:rgba(var(--pal-line-rgb,167,139,250),.34)!important}\n'
      + 'html.hsn-pal-violet .hlab-sheet,html.hsn-pal-aurora .hlab-sheet,html.hsn-pal-woods .hlab-sheet{background:linear-gradient(160deg,var(--pal-surf-2,#1c1736),var(--pal-surf-1,#131026))!important;border-color:rgba(var(--pal-line-rgb,167,139,250),.38)!important}\n'
      + 'html.hsn-pal-light .hlab-entry{background:linear-gradient(145deg,#ffffff,var(--pal-surf-2,#f1f5f9))!important;border-color:rgba(var(--pal-line-rgb,99,102,241),.24)!important;color:var(--pal-ink,#0f172a)!important;box-shadow:0 6px 16px rgba(15,23,42,.08)}\n'
      + 'html.hsn-pal-light .hlab-entry .nm{color:var(--pal-ink,#0f172a)!important}\n'
      + 'html.hsn-pal-light .hlab-entry .sub{color:var(--pal-accent-text,#1d4ed8)!important}\n'
      + 'html.hsn-pal-light .hlab-entry.urgent{background:linear-gradient(145deg,#ffffff,var(--pal-surf-1,#e0e7ff))!important;border-color:rgba(var(--pal-line-rgb,79,70,229),.48)!important}\n'

      /* 模态弹窗（v1174 全站 8 套皮肤统一：深色系宝石深卡 + 亮色系通透瓷白高对比 + 防滚动穿透） */
      + '#hsnLabModal{position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,.72);display:none;align-items:center;justify-content:center;padding:12px 12px max(16px,env(safe-area-inset-bottom));box-sizing:border-box;font-family:inherit;overscroll-behavior:contain}\n'
      + '#hsnLabModal.open{display:flex}\n'
      + '.hlab-sheet{width:100%;max-width:460px;max-height:88vh;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;box-sizing:border-box;border-radius:24px;padding:18px 16px max(20px,env(safe-area-inset-bottom));'
      + 'background:linear-gradient(160deg,#0f172a,#1e293b);border:1.5px solid rgba(148,163,184,.34);color:#f8fafc;'
      + 'box-shadow:0 24px 60px rgba(0,0,0,.58),inset 0 1px 0 rgba(255,255,255,.16);animation:hlabSheetIn .22s cubic-bezier(.22,1,.36,1)}\n'
      + '@keyframes hlabSheetIn{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}\n'
      + '.hlab-prog-track{width:100%;height:7px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden;margin:0 0 10px}\n'
      + '.hlab-prog-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#38bdf8,#a855f7,#34d399);transition:width .28s ease}\n'
      + '.hlab-delta-pill{font-size:12px;font-weight:800;color:#a7f3d0;background:rgba(16,185,129,.18);border:1px solid rgba(52,211,153,.38);border-radius:10px;padding:6px 10px;margin-bottom:10px}\n'
      + '.hlab-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px}\n'
      + '.hlab-title{font-size:18px;font-weight:900;color:#fef08a}\n'
      + '.hlab-close{width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.12);color:#fff;font-size:20px;font-weight:800;cursor:pointer;display:grid;place-items:center}\n'
      + '.hlab-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:14px}\n'
      + '.hlab-tab{border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#cbd5e1;border-radius:12px;padding:7px 4px;font-size:12px;font-weight:800;cursor:pointer}\n'
      + '.hlab-tab.on{background:linear-gradient(135deg,#4f46e5,#2563eb);color:#fff;border-color:rgba(255,255,255,.35)}\n'
      + '.hlab-card{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:18px;padding:14px;margin-bottom:12px;text-align:center}\n'
      + '.hlab-word{font-size:28px;font-weight:900;color:#fff;letter-spacing:.6px;margin:4px 0}\n'
      + '.hlab-pn{font-size:14px;color:#93c5fd;margin-bottom:6px}\n'
      + '.hlab-cn{font-size:16px;font-weight:800;color:#fde68a;margin-bottom:8px}\n'
      + '.hlab-phonics-box{margin:8px auto 4px;padding:8px 10px;border-radius:12px;background:rgba(15,23,42,.65);border:1px solid rgba(56,189,248,.28)}\n'
      + '.hlab-syl-row{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:5px;margin-bottom:5px}\n'
      + '.hlab-syl{padding:4px 10px;border-radius:9px;border:1.5px solid #38bdf8;font-size:16px;font-weight:900;background:rgba(15,23,42,.8);cursor:pointer;transition:transform .18s ease,box-shadow .18s ease,background .18s ease}\n'
      + '.hlab-syl.lit{background:rgba(56,189,248,.30);transform:translateY(-3px) scale(1.10);box-shadow:0 0 14px rgba(56,189,248,.68)}\n'
      /* 🎨 v1174 浅色主题全瓷白高对比弹窗（告别浅色皮肤下突兀黑框，全部对比度 ≥ 5.5:1） */
      + 'html.hsn-pal-light #hsnLabModal{background:rgba(15,23,42,.42)!important}\n'
      + 'html.hsn-pal-light .hlab-sheet{background:linear-gradient(160deg,#ffffff,var(--pal-surf-2,#f5f8fe))!important;border-color:rgba(var(--pal-line-rgb,99,102,241),.28)!important;color:#0f172a!important;box-shadow:0 22px 54px rgba(15,23,42,.22)!important}\n'
      + 'html.hsn-pal-light .hlab-card,html.hsn-pal-light .hlab-phonics-box,html.hsn-pal-light .hlab-stat{background:#ffffff!important;border-color:rgba(var(--pal-line-rgb,99,102,241),.22)!important;color:#0f172a!important}\n'
      + 'html.hsn-pal-light .hlab-prog-track{background:rgba(15,23,42,.10)!important}\n'
      + 'html.hsn-pal-light .hlab-delta-pill{background:#ecfdf5!important;border-color:#10b981!important;color:#065f46!important}\n'
      + 'html.hsn-pal-light #hsnLabModal [style*="color:#cbd5e1"],html.hsn-pal-light #hsnLabModal [style*="color:#e2e8f0"]{color:#334155!important}\n'
      + 'html.hsn-pal-light #hsnLabModal [style*="color:#94a3b8"]{color:#475569!important}\n'
      + 'html.hsn-pal-light #hsnLabModal [style*="color:#fff"]{color:#0f172a!important}\n'
      + 'html.hsn-pal-light #hsnLabModal [style*="color:#fde68a"],html.hsn-pal-light #hsnLabModal [style*="color:#fef08a"],html.hsn-pal-light #hsnLabModal [style*="color:#fbbf24"]{color:var(--pal-accent-text,#3730a3)!important}\n'
      + 'html.hsn-pal-light #hsnLabModal [style*="color:#34d399"],html.hsn-pal-light #hsnLabModal [style*="color:#a7f3d0"]{color:#065f46!important}\n'
      + 'html.hsn-pal-light #hsnLabModal [style*="color:#93c5fd"],html.hsn-pal-light #hsnLabModal [style*="color:#38bdf8"]{color:#1d4ed8!important}\n'
      + 'html.hsn-pal-light #hsnLabModal [style*="color:#a78bfa"]{color:#5b21b6!important}\n'
      + 'html.hsn-pal-light #hsnLabModal [style*="background:#0f172a"]{background:#f8fafc!important;color:#0f172a!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-title,html.hsn-pal-light .hlab-sheet .hlab-cn{color:var(--pal-accent-text,#3730a3)!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-word{color:#0f172a!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-close{background:rgba(15,23,42,.08)!important;border-color:rgba(15,23,42,.16)!important;color:#0f172a!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-tab:not(.on){background:rgba(15,23,42,.06)!important;border-color:rgba(15,23,42,.12)!important;color:#334155!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-tab.on{background:linear-gradient(135deg,#4f46e5,#2563eb)!important;border-color:transparent!important;color:#ffffff!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-btn:not(.hard):not(.sec){color:#ffffff!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-btn.sec{background:#e2e8f0!important;border-color:rgba(15,23,42,.18)!important;color:#0f172a!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-btn.hard{color:#0f172a!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-hint,html.hsn-pal-light .hlab-sheet .hlab-stat .k{color:#334155!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-story-line{background:#ffffff!important;border-color:rgba(var(--pal-line-rgb,99,102,241),.22)!important;color:#0f172a!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-blank{background:#eef2ff!important;border-color:#4f46e5!important;color:#1e3a8a!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-blank.filled{background:#dcfce7!important;border-color:#16a34a!important;color:#14532d!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-pn,html.hsn-pal-light .hlab-sheet .hlab-stat .v{color:#1d4ed8!important}\n'
      + 'html.hsn-pal-light .hlab-sheet .hlab-syl{background:#ffffff!important;border-color:#4f46e5!important;color:#1e3a8a!important}\n'
      + 'html.hsn-pal-light .hlab-sheet input{background:#ffffff!important;color:#0f172a!important;border-color:rgba(15,23,42,.22)!important}\n'
      + '.hlab-tab,.hlab-btn,.hlab-close,input.hlab-in{font-family:inherit;box-sizing:border-box}\n'
      + '@media (max-width:380px){#hsnLabBar{gap:5px}#homeScreen #hsnLabBar{padding:0 10px}.hlab-entry{padding:7px 2px;min-height:54px}.hlab-entry .nm{font-size:11px}.hlab-entry .sub{font-size:9.5px}}\n'
      + '@media (max-width:340px){.hlab-tabs{gap:4px}.hlab-tab{font-size:10.5px;padding:6px 2px}.hlab-sheet{padding:14px 12px 18px}}\n'
      + '.hlab-dot{color:#94a3b8;font-weight:900}\n'
      + '.hlab-hint{font-size:12px;line-height:1.45;color:#cbd5e1}\n'
      + '.hlab-btn-row{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:10px}\n'
      + '.hlab-btn{min-height:42px;border:0;border-radius:13px;padding:8px 14px;font-size:13.5px;font-weight:900;cursor:pointer;color:#fff;background:linear-gradient(135deg,#2563eb,#4f46e5)}\n'
      + '.hlab-btn.good{background:linear-gradient(135deg,#047857,#065f46)}\n'
      + '.hlab-btn.hard{background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#0f172a}\n'
      + '.hlab-btn.again{background:linear-gradient(135deg,#dc2626,#b91c1c)}\n'
      + '.hlab-btn.sec{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.2)}\n'
      + '.hlab-stat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}\n'
      + '.hlab-stat{background:rgba(255,255,255,.07);border-radius:14px;padding:9px 6px;text-align:center}\n'
      + '.hlab-stat .v{font-size:19px;font-weight:900;color:#38bdf8}\n'
      + '.hlab-stat .k{font-size:11px;color:#cbd5e1;margin-top:2px}\n'
      + '.hlab-wave{display:flex;align-items:flex-end;justify-content:center;gap:4px;height:36px;margin:10px auto}\n'
      + '.hlab-wave i{display:block;width:6px;height:10px;border-radius:4px;background:#38bdf8;transition:height .15s ease}\n'
      + '.hlab-wave.live i{animation:hlabWave .7s ease-in-out infinite alternate}\n'
      + '.hlab-story-line{text-align:left;font-size:14.5px;line-height:1.75;padding:9px 11px;border-radius:12px;background:rgba(15,23,42,.65);margin-bottom:8px;border:1px solid rgba(255,255,255,.1)}\n'
      + '.hlab-blank{display:inline-block;min-width:74px;padding:1px 8px;margin:0 3px;border-radius:8px;border:1.5px dashed #fbbf24;color:#fef08a;font-weight:900;text-align:center}\n'
      + '.hlab-blank.filled{border-style:solid;border-color:#34d399;background:rgba(16,185,129,.22);color:#a7f3d0}\n'
      + '@keyframes hlabWave{0%{height:8px}100%{height:32px}}\n';
    (document.head || document.documentElement).appendChild(st);
  }

  /* ── 6. 交互学习实验室弹窗（4 个标签页：记忆雷达 / 自然拼读 / 开口跟读 / 词串故事） ── */
  var _curTab = 'srs';
  var _srsQueue = [];
  var _srsIdx = 0;
  var _speakIdx = 0;
  var _storyState = null;

  function ensureModal() {
    var m = document.getElementById('hsnLabModal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'hsnLabModal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', '科学单词实验室');
    m.innerHTML = '<div class="hlab-sheet">'
      + '<div class="hlab-hd"><div class="hlab-title" id="hlabModalTitle">🧠 科学记词实验室</div>'
      + '<button type="button" class="hlab-close" id="hlabCloseBtn" aria-label="关闭科学记词实验室">×</button></div>'
      + '<div class="hlab-tabs">'
      +   '<button type="button" class="hlab-tab" data-tab="srs">🧠 记忆雷达</button>'
      +   '<button type="button" class="hlab-tab" data-tab="phonics">🔤 自然拼读</button>'
      +   '<button type="button" class="hlab-tab" data-tab="speak">🎙️ 开口跟读</button>'
      +   '<button type="button" class="hlab-tab" data-tab="story">📖 词串故事</button>'
      + '</div>'
      + '<div id="hlabBody"></div>'
      + '</div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) { if (e.target === m) closeLab(); });
    document.getElementById('hlabCloseBtn').addEventListener('click', closeLab);
    var tabs = m.querySelectorAll('.hlab-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () { renderTab(this.getAttribute('data-tab')); });
    }
    return m;
  }

  function closeLab() {
    clearSylTimers();
    stopRecording();
    clearRecordedUrl();
    if (_backUnsub) { try { _backUnsub(); } catch (e) {} _backUnsub = null; }
    var m = document.getElementById('hsnLabModal');
    var wasOpen = !!(m && m.classList.contains('open'));
    if (m) m.classList.remove('open');
    if (wasOpen) {
      try { document.body.style.overflow = _prevBodyOverflow; } catch (e) {}
    }
    refreshBarBadge();
    try { if (window.Hansen3DStage && typeof window.Hansen3DStage.refreshPet === 'function') window.Hansen3DStage.refreshPet(); } catch (e) {}
    if (wasOpen && _lastFocusEl && typeof _lastFocusEl.focus === 'function') {
      try { _lastFocusEl.focus(); } catch (e) {}
    }
    _lastFocusEl = null;
    return wasOpen;
  }

  function openLab(tab) {
    _lastFocusEl = document.activeElement || null;
    _srsLastFeedback = '';
    ensureModal();
    _curTab = tab || 'srs';
    if (_curTab === 'srs') {
      bootstrapFromIslands();
      _srsQueue = getDueWords(5);
      _srsIdx = 0;
    }
    if (_curTab === 'story') {
      _storyState = { story: buildStory(getDueWords(5)), filled: {}, bankOrder: shuffledIndices4(), feedback: '' };
    }
    var m = document.getElementById('hsnLabModal');
    if (!m.classList.contains('open')) {
      try { _prevBodyOverflow = document.body.style.overflow || ''; document.body.style.overflow = 'hidden'; } catch (e) {}
    }
    m.classList.add('open');
    if (typeof window.__hsnPushBack === 'function' && !_backUnsub) {
      _backUnsub = window.__hsnPushBack(function () {
        var mm = document.getElementById('hsnLabModal');
        if (!mm || !mm.classList.contains('open')) return false;
        closeLab();
        return true;
      });
    }
    renderTab(_curTab);
    try { var cb = document.getElementById('hlabCloseBtn'); if (cb) cb.focus(); } catch (e) {}
  }

  function renderTab(tab) {
    clearSylTimers();
    stopRecording();
    _curTab = tab || 'srs';
    var m = document.getElementById('hsnLabModal');
    if (!m) return;
    var tabs = m.querySelectorAll('.hlab-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('on', tabs[i].getAttribute('data-tab') === _curTab);
    }
    if (_curTab === 'srs') { bootstrapFromIslands(); renderSrsTab(); }
    else if (_curTab === 'phonics') renderPhonicsTab();
    else if (_curTab === 'speak') renderSpeakTab();
    else if (_curTab === 'story') renderStoryTab();
  }

  function renderSrsTab() {
    var body = document.getElementById('hlabBody');
    if (!body) return;
    var sm = srsSummary();
    if (!_srsQueue.length) _srsQueue = getDueWords(5);
    var progPct = _srsQueue.length ? Math.round((Math.min(_srsIdx, _srsQueue.length) / _srsQueue.length) * 100) : 0;
    var deltaBanner = _srsLastFeedback ? ('<div class="hlab-delta-pill" id="hlabSrsDelta">' + esc(_srsLastFeedback) + '</div>') : '';
    var top = '<div class="hlab-stat-grid">'
      + '<div class="hlab-stat"><div class="v">' + sm.tracked + '</div><div class="k">已追踪词数</div></div>'
      + '<div class="hlab-stat"><div class="v" style="color:#fbbf24">' + sm.due + '</div><div class="k">快忘待抢救</div></div>'
      + '<div class="hlab-stat"><div class="v" style="color:#34d399">' + sm.avgRetention + '%</div><div class="k">平均记忆率</div></div>'
      + '</div>'
      + '<div class="hlab-prog-track"><div class="hlab-prog-fill" id="hlabSrsProgFill" style="width:' + progPct + '%"></div></div>'
      + deltaBanner;
    if (_srsIdx >= _srsQueue.length) {
      bumpLabStat('rescues');
      body.innerHTML = top
        + '<div class="hlab-card">'
        +   '<div style="font-size:38px">🎉</div>'
        +   '<div class="hlab-word" style="font-size:21px">本轮记忆抢救完成！</div>'
        +   '<div class="hlab-hint">FSRS 遗忘曲线已自动拉长这些词的记忆间隔，等你快忘前再来提醒你。</div>'
        +   '<div class="hlab-btn-row"><button type="button" class="hlab-btn good" id="hlabSrsMore">再来 5 个词 →</button></div>'
        + '</div>';
      document.getElementById('hlabSrsMore').onclick = function () { _srsLastFeedback = ''; _srsQueue = getDueWords(5); _srsIdx = 0; renderSrsTab(); };
      return;
    }
    var item = _srsQueue[_srsIdx];
    body.innerHTML = top
      + '<div class="hlab-card">'
      +   '<div style="font-size:12px;color:#94a3b8">第 ' + (_srsIdx + 1) + ' / ' + _srsQueue.length + ' 词 · 当前记忆保鲜度 ' + item.R + '%</div>'
      +   '<div class="hlab-word">' + esc(item.en) + '</div>'
      +   (item.pn ? '<div class="hlab-pn">' + esc(item.pn) + '</div>' : '')
      +   phonicsChipsHtml(item.en)
      +   '<div id="hlabSrsAns" style="display:none;margin-top:8px"><div class="hlab-cn">' + esc(item.cn || '点击下方评分巩固记忆') + '</div></div>'
      +   '<div class="hlab-btn-row">'
      +     '<button type="button" class="hlab-btn sec" id="hlabSrsSpeak">🔊 听发音</button>'
      +     '<button type="button" class="hlab-btn" id="hlabSrsReveal">👀 看中文释义</button>'
      +   '</div>'
      +   '<div class="hlab-btn-row" id="hlabSrsRateRow" style="display:none">'
      +     '<button type="button" class="hlab-btn again" data-rate="1">😵 忘了</button>'
      +     '<button type="button" class="hlab-btn hard" data-rate="2">🤔 模糊</button>'
      +     '<button type="button" class="hlab-btn good" data-rate="3">✅ 记得</button>'
      +     '<button type="button" class="hlab-btn" data-rate="4">⚡ 秒答</button>'
      +   '</div>'
      + '</div>';
    document.getElementById('hlabSrsSpeak').onclick = function () {
      speakText(item.en);
      illuminateSyllables(body);
    };
    document.getElementById('hlabSrsReveal').onclick = function () {
      document.getElementById('hlabSrsAns').style.display = 'block';
      document.getElementById('hlabSrsRateRow').style.display = 'flex';
      this.style.display = 'none';
      speakText(item.en);
    };
    var rbs = body.querySelectorAll('#hlabSrsRateRow button');
    for (var r = 0; r < rbs.length; r++) {
      rbs[r].onclick = function () {
        var rate = Number(this.getAttribute('data-rate'));
        var updated = reviewWord(item.en, rate, item);
        if (rate === 1) _srsLastFeedback = '🔁 「' + item.en + '」已列入重点巩固，10 分钟后再次抢救！';
        else if (updated) _srsLastFeedback = (rate === 4 ? '⚡ 秒答！' : rate === 3 ? '✅ 记牢了！' : '🤔 已加固！') + '「' + item.en + '」下次复习安排在 ' + updated.s + ' 天后';
        _srsIdx++;
        renderSrsTab();
      };
    }
  }

  function renderPhonicsTab() {
    var body = document.getElementById('hlabBody');
    if (!body) return;
    var pool = collectAllVocabPool().slice(0, 12);
    var cur = pool[0] || { en: 'elephant', cn: '大象' };
    body.innerHTML = '<div class="hlab-card">'
      + '<div style="font-size:13px;color:#cbd5e1;margin-bottom:8px">输入任意英文单词，一键拆解音节与自然拼读规律：</div>'
      + '<div style="display:flex;gap:8px;margin-bottom:10px">'
      +   '<input id="hlabPhonicsInput" type="text" value="' + esc(cur.en) + '" maxlength="32" aria-label="输入英文单词拆音节" '
      +     'style="flex:1;padding:10px 12px;border-radius:12px;border:1.5px solid rgba(148,163,184,.4);background:#0f172a;color:#fff;font-size:15px;font-weight:800">'
      +   '<button type="button" class="hlab-btn" id="hlabPhonicsGo">拆解</button>'
      + '</div>'
      + '<div id="hlabPhonicsOut"></div>'
      + '<div class="hlab-btn-row" id="hlabPhonicsSamples" style="margin-top:10px"></div>'
      + '</div>';
    var allPool = collectAllVocabPool();
    var dictMap = {};
    for (var di = 0; di < allPool.length; di++) dictMap[allPool[di].en.toLowerCase()] = allPool[di];
    function show(w) {
      var info = analyzePhonics(w);
      var out = document.getElementById('hlabPhonicsOut');
      if (!out) return;
      var found = dictMap[info.word.toLowerCase()] || null;
      var metaHtml = found
        ? ('<div id="hlabPhonicsMeta" style="margin:2px 0 6px">'
            + (found.pn ? '<span class="hlab-pn" style="margin-right:8px">' + esc(found.pn) + '</span>' : '')
            + (found.cn ? '<span style="font-size:14px;font-weight:800;color:#fde68a">' + esc(found.cn) + '</span>' : '')
            + '</div>')
        : '';
      out.innerHTML = metaHtml + phonicsChipsHtml(info.word)
        + '<div style="text-align:left;margin-top:8px;font-size:12.5px;color:#e2e8f0;line-height:1.6">'
        + info.hints.map(function (h) { return '<div>✦ ' + esc(h) + '</div>'; }).join('')
        + '</div>'
        + '<div class="hlab-btn-row"><button type="button" class="hlab-btn good" id="hlabPhonicsRead">🔊 跟着音节读一遍</button>'
        + '<button type="button" class="hlab-btn sec" id="hlabPhonicsSlow">🐢 慢速读</button></div>';
      document.getElementById('hlabPhonicsRead').onclick = function () {
        speakText(info.word);
        illuminateSyllables(out);
      };
      document.getElementById('hlabPhonicsSlow').onclick = function () {
        speakText(info.word, 0.65);
        illuminateSyllables(out);
      };
      var sylChips = out.querySelectorAll('.hlab-syl');
      for (var sc = 0; sc < sylChips.length; sc++) {
        sylChips[sc].onclick = function () {
          var el = this;
          el.classList.add('lit');
          speakText(info.word, 0.72);
          setTimeout(function () { el.classList.remove('lit'); }, 360);
        };
      }
    }
    show(cur.en);
    document.getElementById('hlabPhonicsGo').onclick = function () {
      var v = (document.getElementById('hlabPhonicsInput') || {}).value || '';
      if (v.trim()) show(v.trim());
    };
    var phIn = document.getElementById('hlabPhonicsInput');
    if (phIn) phIn.onkeydown = function (e) { if (e.key === 'Enter') document.getElementById('hlabPhonicsGo').click(); };
    var smBox = document.getElementById('hlabPhonicsSamples');
    pool.slice(0, 6).forEach(function (w) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'hlab-btn sec';
      b.style.padding = '5px 10px';
      b.style.minHeight = '34px';
      b.style.fontSize = '12.5px';
      b.textContent = w.en;
      b.onclick = function () {
        document.getElementById('hlabPhonicsInput').value = w.en;
        show(w.en);
        speakText(w.en);
      };
      smBox.appendChild(b);
    });
  }

  function renderSpeakTab() {
    var body = document.getElementById('hlabBody');
    if (!body) return;
    stopRecording();
    clearRecordedUrl();
    var pool = collectAllVocabPool();
    var item = pool[_speakIdx % pool.length];
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    var hasRec = !!(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function' && typeof window.MediaRecorder === 'function');
    body.innerHTML = '<div class="hlab-card">'
      + '<div style="font-size:12px;color:#93c5fd">开口大声读出单词 · 听说读写全打通</div>'
      + '<div class="hlab-word">' + esc(item.en) + '</div>'
      + (item.pn ? '<div class="hlab-pn">' + esc(item.pn) + '</div>' : '')
      + '<div class="hlab-cn">' + esc(item.cn) + '</div>'
      + phonicsChipsHtml(item.en)
      + '<div class="hlab-wave" id="hlabWave"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>'
      + '<div id="hlabSpeakFeedback" style="font-size:13.5px;min-height:22px;color:#fde68a;font-weight:800">'
      +   (SR ? '点下方「开始跟读」大声念出这个单词，系统实时评分' : (hasRec ? '点下方「录音对比」录下你的发音，和标准音 A/B 对比！' : '支持听标准音大声跟读打卡，同步提升记忆率'))
      + '</div>'
      + '<div class="hlab-btn-row">'
      +   '<button type="button" class="hlab-btn sec" id="hlabSpkListen">🔊 标准音</button>'
      +   '<button type="button" class="hlab-btn sec" id="hlabSpkSlow">🐢 慢速读</button>'
      +   '<button type="button" class="hlab-btn good" id="hlabSpkStart">' + (SR ? '🎙️ 开始开口跟读' : (hasRec ? '🎙️ 录音跟读对比' : '🎙️ 我大声跟读了')) + '</button>'
      +   (SR && hasRec ? '<button type="button" class="hlab-btn sec" id="hlabSpkRec">📼 录音自听</button>' : '')
      +   '<button type="button" class="hlab-btn sec" id="hlabSpkPlayMine" style="display:none">▶️ 听我的录音</button>'
      +   '<button type="button" class="hlab-btn sec" id="hlabSpkNext">换一词 →</button>'
      + '</div>'
      + '</div>';
    document.getElementById('hlabSpkListen').onclick = function () { speakText(item.en); illuminateSyllables(body); };
    document.getElementById('hlabSpkSlow').onclick = function () { speakText(item.en, 0.65); illuminateSyllables(body); };
    document.getElementById('hlabSpkNext').onclick = function () { _speakIdx++; renderSpeakTab(); };
    var recBtn = document.getElementById('hlabSpkRec');
    if (recBtn) recBtn.onclick = function () { startMediaRecFallback(); };
    document.getElementById('hlabSpkPlayMine').onclick = function () {
      if (!_recordedUrl) return;
      try {
        var au = new Audio(_recordedUrl);
        au.play()['catch'](function () {});
      } catch (e) {}
    };

    function fallbackShadowCheckIn(msg) {
      bumpLabStat('speaks');
      reviewWord(item.en, 3, item);
      speakText(item.en);
      illuminateSyllables(body);
      var fb = document.getElementById('hlabSpeakFeedback');
      if (fb) fb.textContent = msg || '✅ 跟读打卡成功！记忆稳定度已同步提升 ⭐';
    }

    function startMediaRecFallback() {
      var fb = document.getElementById('hlabSpeakFeedback');
      var wv = document.getElementById('hlabWave');
      if (!hasRec) { fallbackShadowCheckIn(); return; }
      stopRecording();
      var myItemEn = item.en;
      if (wv) wv.classList.add('live');
      if (fb) fb.textContent = '🎙️ 正在录音（2.6 秒），请大声读出 ' + item.en + ' …';
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        var modalEl = document.getElementById('hsnLabModal');
        if (_curTab !== 'speak' || !modalEl || !modalEl.classList.contains('open')) {
          try { stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
          return;
        }
        _activeStream = stream;
        var chunks = [];
        var rec = new window.MediaRecorder(stream);
        _activeRecorder = rec;
        rec.ondataavailable = function (ev) { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
        rec.onstop = function () {
          if (wv) wv.classList.remove('live');
          stopRecording();
          if (_curTab !== 'speak') return;
          if (chunks.length) {
            clearRecordedUrl();
            var blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
            _recordedUrl = URL.createObjectURL(blob);
            var pb = document.getElementById('hlabSpkPlayMine');
            if (pb) pb.style.display = 'inline-block';
            bumpLabStat('speaks');
            reviewWord(myItemEn, 3, item);
            var fb2 = document.getElementById('hlabSpeakFeedback');
            if (fb2) fb2.textContent = '✅ 录音完成！点「▶️ 听我的录音」和「🔊 听标准发音」对比吧 ⭐';
          } else {
            fallbackShadowCheckIn();
          }
        };
        rec.start();
        setTimeout(function () {
          try { if (rec.state && rec.state !== 'inactive') rec.stop(); } catch (e) {}
        }, 2600);
      })['catch'](function () {
        if (wv) wv.classList.remove('live');
        if (_curTab === 'speak') fallbackShadowCheckIn('✅ 未开放麦克风权限，已为你切换标准音跟读打卡 ⭐');
      });
    }

    document.getElementById('hlabSpkStart').onclick = function () {
      var fb = document.getElementById('hlabSpeakFeedback');
      var wv = document.getElementById('hlabWave');
      if (!SR) {
        startMediaRecFallback();
        return;
      }
      try {
        var rec = new SR();
        rec.lang = 'en-US';
        rec.interimResults = false;
        rec.maxAlternatives = 3;
        if (wv) wv.classList.add('live');
        if (fb) fb.textContent = '🎙️ 正在聆听，请大声读出 ' + item.en + ' …';
        rec.onresult = function (e) {
          if (wv) wv.classList.remove('live');
          var best = 0, heard = '';
          for (var i = 0; i < e.results[0].length; i++) {
            var tr = e.results[0][i].transcript || '';
            var sc = similarityScore(item.en, tr);
            if (sc >= best) { best = sc; heard = tr; }
          }
          bumpLabStat('speaks');
          reviewWord(item.en, best >= 85 ? 4 : best >= 65 ? 3 : 2, item);
          if (fb) {
            var stars = best >= 85 ? '⭐⭐⭐' : (best >= 65 ? '⭐⭐' : '⭐');
            fb.textContent = best >= 85
              ? (stars + ' 太棒了！' + best + ' 分（识别到：' + heard + '）')
              : (stars + ' 很接近了！' + best + ' 分（识别到：' + heard + '），点「🐢 慢速读」再冲满分！');
          }
        };
        rec.onerror = function () {
          if (wv) wv.classList.remove('live');
          if (hasRec) startMediaRecFallback();
          else fallbackShadowCheckIn('✅ 未检测到语音权限，已切换标准音跟读打卡 ⭐');
        };
        rec.onend = function () { if (wv) wv.classList.remove('live'); };
        rec.start();
      } catch (err) {
        if (wv) wv.classList.remove('live');
        startMediaRecFallback();
      }
    };
  }

  function renderStoryTab() {
    var body = document.getElementById('hlabBody');
    if (!body) return;
    if (!_storyState) _storyState = { story: buildStory(getDueWords(5)), filled: {}, bankOrder: shuffledIndices4(), feedback: '' };
    var st = _storyState.story;
    var filled = _storyState.filled;
    var order = Array.isArray(_storyState.bankOrder) && _storyState.bankOrder.length === 4 ? _storyState.bankOrder : shuffledIndices4();
    _storyState.bankOrder = order;
    var targets = [st.sentences[0].answer, st.sentences[1].answer, st.sentences[1].extra, st.sentences[2].answer];
    var doneCount = 0;
    for (var d = 0; d < targets.length; d++) if (filled[d]) doneCount++;

    var linesHtml = st.sentences.map(function (s, idx) {
      if (idx === 1) {
        var b1 = filled[1] ? '<span class="hlab-blank filled">' + esc(s.answer) + '</span>' : '<span class="hlab-blank" data-slot="1">___</span>';
        var b2 = filled[2] ? '<span class="hlab-blank filled">' + esc(s.extra) + '</span>' : '<span class="hlab-blank" data-slot="2">___</span>';
        return '<div class="hlab-story-line">' + esc(s.parts[0]) + b1 + esc(s.parts[1]) + b2 + esc(s.parts[2])
          + '<div style="font-size:12px;color:#94a3b8;margin-top:3px">' + esc(s.cn) + '</div></div>';
      }
      var slot = idx === 0 ? 0 : 3;
      var bk = filled[slot] ? '<span class="hlab-blank filled">' + esc(s.answer) + '</span>' : '<span class="hlab-blank" data-slot="' + slot + '">___</span>';
      return '<div class="hlab-story-line">' + esc(s.parts[0]) + bk + esc(s.parts[1])
        + '<div style="font-size:12px;color:#94a3b8;margin-top:3px">' + esc(s.cn) + '</div></div>';
    }).join('');

    /* 按打乱后的 bankOrder 渲染词卡，必须阅读语境而非盲点从左到右 */
    var bankHtml = order.map(function (slotIdx) {
      var w = targets[slotIdx];
      var used = !!filled[slotIdx];
      return '<button type="button" class="hlab-btn ' + (used ? 'sec' : 'good') + '" data-pick="' + slotIdx + '" data-word="' + esc(w) + '" ' + (used ? 'disabled' : '') + '>' + esc(w) + '</button>';
    }).join('');

    body.innerHTML = '<div class="hlab-card">'
      + '<div style="font-size:15px;font-weight:900;color:#fef08a;margin-bottom:8px">' + esc(st.title) + '（' + doneCount + ' / ' + targets.length + '）</div>'
      + linesHtml
      + (doneCount >= targets.length
          ? '<div style="font-size:14px;font-weight:900;color:#34d399;margin:10px 0">🎉 故事通关！这 4 个词已经全部在语境中巩固成功！</div>'
          : '<div style="font-size:12px;color:#cbd5e1;margin:6px 0">根据中文语境，点击下方打乱后的正确单词填入下一个空格：</div>')
      + '<div id="hlabStoryFeedback" style="font-size:12.5px;color:#fde68a;min-height:18px;margin-bottom:4px;font-weight:800">' + esc(_storyState.feedback || '') + '</div>'
      + '<div class="hlab-btn-row" id="hlabStoryBank">' + bankHtml + '</div>'
      + '<div class="hlab-btn-row">'
      +   '<button type="button" class="hlab-btn sec" id="hlabStoryRead">🔊 朗读全篇故事</button>'
      +   '<button type="button" class="hlab-btn" id="hlabStoryNew">✨ 换一组词写新故事</button>'
      + '</div>'
      + '</div>';

    var picks = body.querySelectorAll('#hlabStoryBank button[data-pick]');
    for (var p = 0; p < picks.length; p++) {
      picks[p].onclick = function () {
        var nextSlot = -1;
        for (var k = 0; k < targets.length; k++) { if (!filled[k]) { nextSlot = k; break; } }
        var pickedIdx = Number(this.getAttribute('data-pick'));
        if (nextSlot >= 0 && targets[pickedIdx].toLowerCase() === targets[nextSlot].toLowerCase()) {
          filled[nextSlot] = true;
          _storyState.feedback = '✨ 填对了！' + targets[nextSlot];
          speakText(targets[nextSlot]);
          reviewWord(targets[nextSlot], 3, {});
          var allDone = true;
          for (var j = 0; j < targets.length; j++) if (!filled[j]) allDone = false;
          if (allDone) bumpLabStat('stories');
          renderStoryTab();
        } else {
          var hintWord = st.words && st.words[nextSlot];
          _storyState.feedback = '💡 再看看第 ' + (nextSlot === 0 ? 1 : nextSlot === 3 ? 3 : 2) + ' 句的中文提示「' + ((hintWord && hintWord.cn) || '对应词义') + '」哦~';
          speakText(targets[pickedIdx]);
          var fb = document.getElementById('hlabStoryFeedback');
          if (fb) fb.textContent = _storyState.feedback;
        }
      };
    }
    document.getElementById('hlabStoryRead').onclick = function () {
      var full = st.sentences[0].parts[0] + st.sentences[0].answer + st.sentences[0].parts[1] + ' '
        + st.sentences[1].parts[0] + st.sentences[1].answer + st.sentences[1].parts[1] + st.sentences[1].extra + st.sentences[1].parts[2] + ' '
        + st.sentences[2].parts[0] + st.sentences[2].answer + st.sentences[2].parts[1];
      speakText(full);
    };
    document.getElementById('hlabStoryNew').onclick = function () {
      var pool = collectAllVocabPool();
      var shuf = pool.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 5);
      _storyState = { story: buildStory(shuf), filled: {}, bankOrder: shuffledIndices4(), feedback: '' };
      renderStoryTab();
    };
  }

  /* ── 7. 首页 & 27 岛入口栏 + 自动增强答错小课 ── */
  function refreshBarBadge() {
    if (isIslandFrameOpen()) return;
    var el = document.getElementById('hlabDueSub');
    if (!el) return;
    var sm = srsSummary();
    el.textContent = sm.due > 0 ? (sm.due + '词待抢救') : ('记忆率' + sm.avgRetention + '%');
    var btn = document.getElementById('hlabEntrySrs');
    if (btn) btn.classList.toggle('urgent', sm.due > 0);
  }

  function mountLabBar() {
    var k = pageKind();
    if (k !== 'home' && k !== 'island') return;
    if (document.getElementById('hsnLabBar')) return;
    var sm = srsSummary();
    var bar = document.createElement('div');
    bar.id = 'hsnLabBar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', '科学记词实验室');
    bar.innerHTML = ''
      + '<button type="button" class="hlab-entry' + (sm.due > 0 ? ' urgent' : '') + '" id="hlabEntrySrs" data-tab="srs">'
      +   '<span class="ico">🧠</span><span class="nm">记忆雷达</span><span class="sub" id="hlabDueSub">' + (sm.due > 0 ? (sm.due + '词待抢救') : ('记忆率' + sm.avgRetention + '%')) + '</span>'
      + '</button>'
      + '<button type="button" class="hlab-entry" id="hlabEntryPhonics" data-tab="phonics">'
      +   '<span class="ico">🔤</span><span class="nm">自然拼读</span><span class="sub">音节拆解</span>'
      + '</button>'
      + '<button type="button" class="hlab-entry" id="hlabEntrySpeak" data-tab="speak">'
      +   '<span class="ico">🎙️</span><span class="nm">开口跟读</span><span class="sub">发音练兵</span>'
      + '</button>'
      + '<button type="button" class="hlab-entry" id="hlabEntryStory" data-tab="story">'
      +   '<span class="ico">📖</span><span class="nm">词串故事</span><span class="sub">语境记词</span>'
      + '</button>';

    if (k === 'home') {
      var islands = document.querySelector('section.islands');
      if (islands && islands.parentNode) islands.parentNode.insertBefore(bar, islands);
    } else {
      var home = document.getElementById('homeScreen');
      var grid = home && home.querySelector('.mode-grid');
      if (grid && grid.parentNode) grid.parentNode.insertBefore(bar, grid);
      else if (home) home.appendChild(bar);
    }
    var btns = bar.querySelectorAll('.hlab-entry');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () { openLab(this.getAttribute('data-tab')); });
    }
  }

  /* 自动增强答错小课：答错即写入 FSRS 遗忘曲线，并在揭晓卡里注入自然拼读音节拆分条 */
  function hookMistakeLesson() {
    var ml = window.HansenMistakeLesson;
    if (!ml || ml.__hlabHooked) return;
    ml.__hlabHooked = true;
    if (typeof ml.miss === 'function') {
      var origMiss = ml.miss;
      ml.miss = function (mode, idx) {
        try {
          var w = Array.isArray(window.allW) && window.allW[Number(idx)];
          if (w && w.en) reviewWord(w.en, 1, { cn: w.cn, pn: w.pn, island: window.__hsnSaveKey || '' });
        } catch (e) {}
        return origMiss.apply(this, arguments);
      };
    }
    if (typeof ml.lesson === 'function') {
      var origLesson = ml.lesson;
      ml.lesson = function (idx, next, opts) {
        var r = origLesson.apply(this, arguments);
        try {
          var w = Array.isArray(window.allW) && window.allW[Number(idx)];
          var rev = document.querySelector('#hml_lesson .listen-reveal');
          if (w && w.en && rev && !rev.querySelector('.hlab-phonics-box')) {
            var wrap = document.createElement('div');
            wrap.innerHTML = phonicsChipsHtml(w.en);
            rev.appendChild(wrap.firstChild);
          }
        } catch (e) {}
        return r;
      };
    }
  }

  /* 监听首页硬件返回：弹窗开着时先关弹窗 */
  function setupBackAndLifecycle() {
    var wrap = document.getElementById('islandFrameWrap');
    if (wrap && typeof MutationObserver === 'function') {
      new MutationObserver(function () {
        if (!isIslandFrameOpen()) refreshBarBadge();
      }).observe(wrap, { attributes: true, attributeFilter: ['style'] });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var m = document.getElementById('hsnLabModal');
        if (m && m.classList.contains('open')) closeLab();
      }
    });
    /* 换号时彻底重置内存 SRS 缓存与状态，零跨账号串数据 */
    var onAccountReset = function () {
      clearTimeout(_saveTimer);
      _saveTimer = 0;
      _srsMem = null;
      _srsDirty = false;
      _srsQueue = [];
      _srsIdx = 0;
      _storyState = null;
      closeLab();
      refreshBarBadge();
    };
    document.addEventListener('hsn-auth-changed', onAccountReset);
    document.addEventListener('hsn-account-uid-changed', onAccountReset);
  }

  function boot() {
    injectStyles();
    mountLabBar();
    hookMistakeLesson();
    setupBackAndLifecycle();
    window.addEventListener('pagehide', flushSrs);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  window.HansenLearningLab = {
    version: 1172,
    open: openLab,
    close: closeLab,
    srs: {
      review: reviewWord,
      due: getDueWords,
      summary: srsSummary,
      retrievability: retrievability,
      bootstrap: bootstrapFromIslands,
      flush: flushSrs
    },
    phonics: {
      split: splitSyllables,
      analyze: analyzePhonics,
      html: phonicsChipsHtml,
      illuminate: illuminateSyllables
    },
    speak: {
      score: similarityScore
    },
    story: {
      build: buildStory,
      templateCount: STORY_TEMPLATES.length
    },
    stats: readLabStats
  };
})();
