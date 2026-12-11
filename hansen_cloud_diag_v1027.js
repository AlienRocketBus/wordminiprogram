/* hansen_cloud_diag_v1027.js —— 云同步「逐环自检」诊断面板
 *
 * 为什么要有这个：开发环境连不上腾讯云，我无法端到端验证跨设备存档，
 * 已经连续几版靠推理修改而没能真正解决。与其继续盲改，不如把整条链路
 * 每一步的**真实结果**显示在用户设备上——一张截图就能定位断点。
 *
 * 打开方式：拼写大PK 页面内屏 → 长按标题 3 秒；或控制台 HansenCloudDiag.open()
 */
(function () {
  'use strict';
  if (window.HansenCloudDiag) return;

  var ID = 'hsn_diag';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function short(v, n) {
    var s = (typeof v === 'string') ? v : JSON.stringify(v);
    s = String(s == null ? '' : s);
    return s.length > (n || 90) ? s.slice(0, n || 90) + '…' : s;
  }

  /* 🔴v1059：诊断面板里凡是要显示错误的地方，一律走这里。
     此前 `'…：' + (i.reason || '')` 这种直接拼接，遇到 CloudBase 抛出的
     普通对象就变成 '[object Object]'——用户截图上看到的全是这个，
     真正的 {"error":"unauthenticated","error_description":"credentials not found"}
     被挡了 40 版。诊断面板存在的意义就是把现场显示出来，
     它自己却把最关键的一句吃掉了。 */
  function E(e) {
    try { if (window.HBErrText) return window.HBErrText(e); } catch (_) {}
    if (e == null) return '';
    if (typeof e === 'string') return e;
    var v = e.error_description || e.errMsg || e.message || e.error || e.reason;
    if (v != null && typeof v !== 'object') return String(v);
    try { var j = JSON.stringify(e); if (j && j !== '{}') return j; } catch (_) {}
    return '(无法解析的错误对象)';
  }

  function style() {
    if (document.getElementById('hsn_diag_css')) return;
    var st = document.createElement('style');
    st.id = 'hsn_diag_css';
    st.textContent = [
      '#' + ID + '{position:fixed;inset:0;z-index:2147483600;display:none;overflow-y:auto;',
      '  background:#0b1020;color:#e8eefc;padding:16px 12px 40px;font-size:13px;line-height:1.55}',
      '#' + ID + '.on{display:block}',
      '#' + ID + ' h3{font-size:17px;font-weight:900;margin-bottom:4px}',
      '#' + ID + ' .d_sub{opacity:.7;font-size:12px;margin-bottom:14px}',
      '#' + ID + ' .d_row{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);',
      '  border-radius:10px;padding:10px 12px;margin-bottom:8px;word-break:break-all}',
      '#' + ID + ' .d_k{font-weight:800;font-size:12.5px;opacity:.85}',
      '#' + ID + ' .d_v{white-space:pre-wrap;margin-top:3px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px}',
      '#' + ID + ' .ok{color:#86efac}  #' + ID + ' .bad{color:#fca5a5}  #' + ID + ' .warn{color:#fde68a}',
      '#' + ID + ' .d_btn{width:100%;min-height:46px;border:0;border-radius:12px;font:inherit;font-weight:900;',
      '  cursor:pointer;margin-top:10px;background:linear-gradient(135deg,#4f46e5,#4338ca);color:#fff}',
      '#' + ID + ' .d_close{background:rgba(255,255,255,.14);color:#e8eefc}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }

  function row(k, v, cls) {
    return '<div class="d_row"><div class="d_k">' + esc(k) + '</div>'
      + '<div class="d_v ' + (cls || '') + '">' + esc(v) + '</div></div>';
  }

  function localProgressSummary() {
    var islands = 0, learned = 0, keys = 0;
    try {
      /* v1133: 走快照 —— 边遍历边读会因集合被别的模块改动而漏键 */ var _lsk1=(function(){var _o=[];try{for(var _q=0;_q<localStorage.length;_q++){var _kq=localStorage.key(_q);if(_kq)_o.push(_kq);}}catch(_e){}return _o;})();for(var i=0;i<_lsk1.length;i++){
        var k = _lsk1[i];
        if (!k) continue;
        keys++;
        if (k.indexOf('wordIsland') === 0) {
          var o = JSON.parse(localStorage.getItem(k) || 'null');
          if (o && o.learned && o.learned.length) { islands++; learned += o.learned.length; }
        }
      }
    } catch (e) {}
    return { islands: islands, learned: learned, keys: keys };
  }

  function run() {
    var el = document.getElementById(ID);
    if (!el) return;
    /* 🔴v1140：**「打开变下载」的自查放在最上面。**
       这个问题会让人**根本进不来**，所以比任何云同步项都更该先看到。
       探测是异步的，先占个位，结果回来再填。 */
    var out = '<div id="dlFix" style="margin:8px 0;padding:10px 12px;border-radius:10px;'
            + 'background:rgba(255,255,255,.06);font-size:12.5px;white-space:pre-wrap;'
            + 'line-height:1.7">正在检查「网页会不会被当成文件下载」…</div>'
            + '<h3>☁️ 云同步自检</h3><div class="d_sub">把这一屏截图发给开发者即可定位问题</div>';
    var A = window.HansenAuth, CS = window.HansenCloudSave, B = window.HansenBackup;

    /* 1 模块是否到场 */
    out += row('① 模块到场', '账号=' + (!!A) + ' 云存档=' + (!!CS) + ' 备份=' + (!!B),
      (A && CS && B) ? 'ok' : 'bad');

    /* 2 云配置 */
    var env = '';
    try { env = (window.HANSEN_CLOUD_CONFIG || {}).envId || ''; } catch (e) {}
    out += row('② 云环境 envId', env || '(空)', env ? 'ok' : 'bad');

    /* 3 登录态 */
    var signed = false, lc = {};
    try { signed = A && A.isSignedIn(); lc = (A && A.readLocal()) || {}; } catch (e) {}
    out += row('③ 登录态', signed ? ('已登录 ' + (lc.phone || lc.username || '')) : '未登录',
      signed ? 'ok' : 'bad');

    /* 4 账号 uid 与推导密钥 */
    var uid = '', key = '';
    try { uid = CS && CS.accountUid ? CS.accountUid() : ''; } catch (e) {}
    try { key = CS && CS.ensureKey ? CS.ensureKey() : ''; } catch (e) {}
    /* 🔴v1047: 标识已改为以手机号为准(p:号码)，uid 仅兜底(u:xxx)。
       两台设备上这一行**必须完全相同**，不同就说明会各开各的柜子。 */
    out += row('④ 账号标识（两台设备必须一致）', uid || '(读不到——存档不会跟着账号走)', uid ? 'ok' : 'bad');
    out += row('⑤ 存档密钥', key || '(无)', uid ? 'ok' : 'warn');

    /* 🔴v1031: 本地标记 ≠ 云端会话仍在 —— 这一项专门戳破"以为登录着其实没有" */
    out += '<div class="d_row"><div class="d_k">③b 云端会话(真实探测)</div>'
      + '<div class="d_v warn" id="dSess" style="white-space:pre-wrap">检测中…</div></div>';
    setTimeout(function () {
      var v = document.getElementById('dSess');
      if (!v) return;
      if (!A || typeof A.verifySession !== 'function') { v.textContent = '(旧版本，无此探测)'; return; }
      A.verifySession().then(function (s) {
        /* v1164：按 kind 说清楚是哪一种（超时 / 凭证没了 / 暂时没就绪），再附凭证守护的状态 */
        var guard = '';
        try {
          var G = window.HansenCredGuard;
          if (G && typeof G.status === 'function') {
            var gs = G.status();
            guard = '\n凭证守护：本机凭证' + (gs.hasCred ? '在' : '❗不在') + ' · 影子副本' +
              (gs.hasShadow ? ('有（' + gs.shadowAge + ' 秒前）') : '无') + ' · 已救 ' + gs.rescued + '/' + (gs.maxRescue || 3) + ' 次';
          }
        } catch (e) {}
        v.textContent = (s.ok
          ? ('✅ 有效 uid=' + s.uid + (s.uidFrom ? '（uid 从' + s.uidFrom + '补回）' : '') +
             (s.tries > 1 ? '（重试 ' + s.tries + ' 次后就绪）' : ''))
          : (s.slow
              ? ('⌛ ' + (s.reason || '连接云端超时') + ' —— 网络太慢，换个网络或稍后再试，不必重新登录')
              : (s.notReady
                  ? ('⏳ ' + (s.reason || '云端会话尚未就绪') + ' —— 请稍候再试，不必重新登录')
                  : ('❌ 云端会话已失效 ' + (s.reason || '') + ' —— 读写会失败，请重新登录')))) + guard;
        v.className = 'd_v ' + (s.ok ? 'ok' : 'bad');
        try { if (typeof refreshTrace === 'function') refreshTrace(); } catch (eR) {}
      }).catch(function (e) { v.textContent = '探测出错：' + short(e && e.message || e, 90); v.className = 'd_v bad'; });
    }, 60);

    /* 5 本机进度 */
    var lp = localProgressSummary();
    out += row('⑥ 本机进度', '岛屿 ' + lp.islands + ' 个 · 已学 ' + lp.learned + ' 词 · 存储键 ' + lp.keys + ' 个',
      lp.learned > 0 ? 'ok' : 'warn');

    /* 6 备份能否打包（v1019 曾发现这里长期抛错） */
    var backupN = -1, backupErr = '';
    try {
      var b = B && B.build ? B.build() : null;
      backupN = (b && b.items) ? Object.keys(b.items).length : -1;
    } catch (e) { backupErr = String(e && e.message || e); }
    out += row('⑦ 备份打包', backupErr ? ('失败：' + short(backupErr, 120)) : ('成功，收录 ' + backupN + ' 个键'),
      backupErr ? 'bad' : 'ok');

    /* 7 上次同步时间 */
    var st = {};
    try { st = JSON.parse(localStorage.getItem('hansen_cloud_state_v965') || '{}') || {}; } catch (e) {}
    out += row('⑧ 上次上传', st.lastUpAt ? new Date(st.lastUpAt).toLocaleString() : '(从未上传过)',
      st.lastUpAt ? 'ok' : 'bad');
    out += row('⑨ 自动同步开关', st.enabled ? '已开启' : '未开启（不会自动上传）', st.enabled ? 'ok' : 'warn');

    /* 🔴v1043 最关键的一项：直接问云端"你那儿到底有没有我的存档"。
       此前面板只显示 ⑧「上次上传」——那是**本机记录**，
       在 v1039 之前"跳过写入却返回成功"的情况下，本机会记下时间而云端其实空空。
       所以必须真去云端查一次，这一项才是判断"该上传还是该拉取"的唯一依据。 */
    out += '<div class="d_row"><div class="d_k">⑩ 云端是否已有你的存档（真查）</div>'
      + '<div class="d_v warn" id="dCloud">查询中…</div></div>';
    setTimeout(function () {
      var v = document.getElementById('dCloud');
      if (!v) return;
      if (!CS || typeof CS.accountCloudInfo !== 'function') { v.textContent = '(旧版本，无此查询)'; return; }
      CS.accountCloudInfo().then(function (i) {
        if (!i) { v.textContent = '查询无结果'; v.className = 'd_v bad'; return; }
        if (i.exists === true) {
          var t = i.updatedAt ? new Date(i.updatedAt).toLocaleString() : '时间未知';
          v.textContent = '✅ 有存档，最后保存于 ' + t + '\n → 在新设备上点「⬇ 从云端拉取一次」即可恢复';
          v.className = 'd_v ok';
        } else if (i.exists === false) {
          v.textContent = '❌ 云端还没有你的存档\n → 请到**有进度的那台设备**上点「▶ 立刻上传一次」\n   （在空设备上拉取永远不会成功，因为云端确实是空的）';
          v.className = 'd_v bad';
        } else {
          v.textContent = '⚠️ 查不到（网络或权限）：' + (E(i.reason) || '(无错误信息)');
          v.className = 'd_v warn';
        }
      }).catch(function (e) { v.textContent = '查询出错：' + short(E(e), 160); v.className = 'd_v bad'; });
    }, 120);

    el.innerHTML = out
      + '<button class="d_btn" id="dTest">▶ 实测：立刻上传一次</button>'
      + '<button class="d_btn" id="dPull">⬇ 实测：从云端拉取一次</button>'
      + '<button class="d_btn" id="dRT" style="background:linear-gradient(135deg,#0ea5e9,#0369a1)">🔁 一键往返自检（推荐先点这个）</button>'
      + '<button class="d_btn d_close" id="dClose">关闭</button>'
      /* 🔴v1081：**把版本号摆在最显眼处。**
         此前面板不显示版本，于是开发端无法确认用户手机上跑的到底是哪一版 ——
         v1076~v1080 连改五版，每次都不知道用户是否真的部署了。
         这是个巨大的盲区：修了却看不出有没有生效，等于白修。 */
      /* 🔴v1082：把「页面版本」与「模块版本」分开显示。
         用户反馈「你做的东西可能根本没显示出来」—— 查证属实：
         SW 对导航请求是网络优先、但**有缓存时只等 3 秒**（NAVIGATION_TIMEOUT_MS=3000），
         手机网络稍慢就退回旧缓存；而 HTML 文件名不带版本戳，
         旧 HTML 会被一直复用，里面引用的又全是旧版 JS。
         结果：开发端改了六版，用户手机上跑的仍是旧代码，
         而**双方都看不出来** —— 我据此做的每一次诊断都建立在过期证据上。
         所以这里同时显示两个版本号：不一致就说明缓存卡住了。 */
      + '<div class="d_row" style="border:1px solid #34d399"><div class="d_k">⓪ 当前版本（先确认这个）</div>'
      + '<div class="d_v" style="color:#34d399;font-size:16px;font-weight:700">v'
      + (function(){ try{ return (window.HansenBackup && HansenBackup.appVersion && HansenBackup.appVersion())
                       || window.__HSN_APP_VERSION || '未知'; }catch(e){ return '未知'; } })()
      + '  ·  页面 v' + (function(){ try{
            var m = String(document.documentElement.innerHTML).match(/\?v=(\d+)/);
            return m ? m[1] : '未知';
          }catch(e){ return '未知'; } })()
      + '</div>'
      + '<div class="d_v" style="font-size:12px;color:#94a3b8">'
      + '两个数字不一致 = 浏览器缓存住了旧页面，点下面的按钮强制更新'
      + '</div>'
      + '<button class="d_btn" id="dForce" style="background:linear-gradient(135deg,#f59e0b,#d97706);margin-top:8px">🔄 强制更新到最新版（清缓存并重载）</button>'
      + '</div>'
      + '<div class="d_row" id="dOut" style="margin-top:12px"><div class="d_k">实测结果</div>'
      + '<div class="d_v" id="dOutV">（点上面的按钮）</div></div>'
      /* 🔴v1078：完整轨迹。开发端连不上腾讯云，云端这条链只能靠用户截图来看，
         此前几版都在"猜哪一步坏了"。这里把每一步原样列出来 ——
         探测了几次、每次拿到什么形状的对象、最终结论、原始错误，
         用户截一张图即可直接读出真相，不必再猜。 */
      /* 🔴v1085：凭证生死簿。
         现场事实：登录那一刻 credentials_ 存在 1314 字节，约 2 秒后消失，
         此后 getLoginState() 永远返回 null。
         我为此已猜错三次（匿名冲凭证 / 异步未落定 / 响应缺 expires_in），
         所以改为**抓现行**：劫持 localStorage 写入与删除，
         一旦有人动了凭证就记下调用栈。截图即可看到是哪一行删的。 */
      + '<div class="d_row" style="margin-top:12px;border:1px solid #f87171"><div class="d_k">🪤 凭证生死簿（最关键，务必截这块）</div>'
      + '<div class="d_v" id="dTrap" style="white-space:pre-wrap;font-size:10px;line-height:1.45">（做一次登录或云端操作后出现）</div></div>'
      + '<div class="d_row" style="margin-top:12px"><div class="d_k">🔬 会话探测轨迹（把这块也截给开发者）</div>'
      + '<div class="d_v" id="dTrace" style="white-space:pre-wrap;font-size:11px;line-height:1.5">（做一次云端操作后自动出现）</div></div>';

    /* 🔴v1140 / v1166：填入「打开变下载」自查结果（必须在 innerHTML 挂载 #dlFix 之后执行） */
    try {
      var _dlBox = document.getElementById('dlFix');
      if (window.HansenDownloadFix && typeof HansenDownloadFix.report === 'function') {
        HansenDownloadFix.report().then(function (txt) {
          var box = document.getElementById('dlFix');
          if (box) box.textContent = txt;
        })['catch'](function (e) {
          var box = document.getElementById('dlFix');
          if (box) box.textContent = '检查失败：' + String((e && e.message) || e).slice(0, 60);
        });
      } else if (_dlBox) {
        _dlBox.textContent = '（下载自查模块未加载）';
      }
    } catch (e) {}

    var refreshTrace = function () {
      try {
        var el = document.getElementById('dTrace');
        var A = window.HansenAuth;
        if (el && A && typeof A._trace === 'function') el.textContent = A._trace();
        var tp = document.getElementById('dTrap');
        if (tp && window.HansenCredTrap) {
          tp.textContent = HansenCredTrap.text()
            + '\n\n── 失败的云端请求（谁触发了清除）──\n'
            + (HansenCredTrap.netText ? HansenCredTrap.netText() : '(无)');
        }
      } catch (e) {}
    };
    refreshTrace();
    var say = function (t, cls) {
      var v = document.getElementById('dOutV');
      if (v) { v.textContent = t; v.className = 'd_v ' + (cls || ''); }
      refreshTrace();   /* v1078: 每次出结果都把轨迹一并刷新 */
    };
    document.getElementById('dClose').onclick = close;
    /* 🔴v1037 往返自检：写→立刻读回，把问题定位到 地址/身份/权限 三者之一 */
      /* 🔴v1082 强制更新：注销 SW + 清空全部缓存 + 硬重载。
         SW 对导航是网络优先但只等 3 秒，手机网络稍慢就退回旧缓存；
         而 HTML 不带版本戳，旧页面会被一直复用。
         用户因此可能连着几版都在跑旧代码而双方都不知情 ——
         给一个明确的出口，比让人反复"强刷"可靠。 */
      var fb = document.getElementById('dForce');
      if (fb) fb.onclick = function () {
        fb.disabled = true; fb.textContent = '正在清理…';
        try {
          var vw = (window.top && window.top.HansenVersionWatch) || window.HansenVersionWatch;
          if (vw && typeof vw.forceRefresh === 'function') { vw.forceRefresh(); return; }
        } catch (e) {}
        var jobs = [];
        try {
          if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations)
            jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) {
              return Promise.all(rs.map(function (r) { return r.unregister(); }));
            }));
        } catch (e) {}
        try {
          if (window.caches && caches.keys)
            jobs.push(caches.keys().then(function (ks) {
              return Promise.all(ks.map(function (k) { return caches.delete(k); }));
            }));
        } catch (e) {}
        Promise.all(jobs)['catch'](function () {}).then(function () {
          /* 加时间戳绕过 HTTP 缓存，确保这一次一定从服务器取 */
          try { location.replace(location.pathname + '?_fresh=' + Date.now()); }
          catch (e) { location.reload(); }
        });
      };
    var rt = document.getElementById('dRT');
    if (rt) rt.onclick = function () {
      say('往返测试中…');
      if (!CS || typeof CS.roundTrip !== 'function') { say('请先更新到 v1037 以上版本', 'bad'); return; }
      CS.roundTrip().then(function (r) {
        var lines = [];
        lines.push('环境: ' + (r.envId || '(空)'));
        lines.push('密钥: ' + (r.key || '(无)'));
        lines.push('地址: ' + (r.docId || '(无)'));
        lines.push('写入: ' + (r.wrote === true ? '成功 ✔' : '失败 ✘'));
        lines.push('读回: ' + (r.readBack === true ? '成功 ✔' : (r.readBack === false ? '失败 ✘（写进去了但读不回）' : '未执行')));
        if (r.error) lines.push('原始错误: ' + E(r.error));
        var verdict;
        if (r.step === 'ok') verdict = '【结论】通道完全正常。既然写完能立刻读回，说明你的存档是「从来没被写进去过」，问题不在读取。';
        else if (r.step === 'wrote-but-cannot-read') verdict =
            '【结论】写进去了却读不回。\n\n'
          + '文档确实建出来了，但数据库权限规则判定「这不是你的数据」，\n'
          + '于是返回空结果（所以不报错，只是读不到）。\n\n'
          + '【请这样修，一次就好】\n'
          + '腾讯云控制台 → 文档型数据库 → 集合 hansen_saves\n'
          + '→ 权限设置 → 选预设的「仅创建者可读写」（不要填自定义规则）\n'
          + '（改完等约 1 分钟生效，再回来点一次本自检）\n\n'
          + '⚠️ 不要改成「读取全部数据」：存档的钥匙是从账号身份（手机号）算出来的，\n'
          + '知道手机号的人能解开 —— 谁都能读，就谁都能拿走别的孩子的存档（审查 SEC-2）。\n'
          + '改成「仅创建者可读写」后还读不回，多半是这份存档是用另一个登录身份写的。';
        else if (r.step === 'write-failed') verdict = '【结论】连写都失败 —— 是权限或登录会话问题，看上面的原始错误。';
        else verdict = '【结论】' + r.step;
        lines.push('');
        lines.push(verdict);
        say(lines.join('\n'), r.step === 'ok' ? 'ok' : 'bad');
      }).catch(function (e) { say('往返测试异常：' + short(e && e.message || e, 200), 'bad'); });
    };
    document.getElementById('dTest').onclick = function () {
      say('上传中…');
      if (!CS || !CS.syncNow) { say('云存档模块不可用', 'bad'); return; }
      CS.syncNow({ force: true, rewrite: true }).then(function (r) {   /* 自检要真写一次，不能因为内容没变就跳过 */
        say(r && r.ok ? ('上传成功 ✔ ' + short(r, 120)) : ('上传未成功：' + short(r, 160)),
          (r && r.ok) ? 'ok' : 'bad');
        setTimeout(run, 1200);
      }).catch(function (e) { say('上传报错：' + short(e && e.message || e, 200), 'bad'); });
    };
    document.getElementById('dPull').onclick = function () {
      say('拉取中…');
      if (!CS || !CS.restoreWithKey) { say('云存档模块不可用', 'bad'); return; }
      CS.restoreWithKey(CS.ensureKey()).then(function (r) {
        say(r && r.ok ? '拉取成功 ✔ 关闭后请重新进入页面查看' : ('拉取未成功：' + short(r, 160)),
          (r && r.ok) ? 'ok' : 'bad');
      }).catch(function (e) { say('拉取报错：' + short(e && e.message || e, 200), 'bad'); });
    };
  }

  function host() {
    var el = document.getElementById(ID);
    if (el) return el;
    style();
    el = document.createElement('div');
    el.id = ID;
    el.setAttribute('role', 'dialog');
    (document.body || document.documentElement).appendChild(el);
    return el;
  }
  function open() { host(); run(); document.getElementById(ID).classList.add('on'); }
  function close() { var el = document.getElementById(ID); if (el) el.classList.remove('on'); }

  window.HansenCloudDiag = { open: open, close: close, run: run };
})();
