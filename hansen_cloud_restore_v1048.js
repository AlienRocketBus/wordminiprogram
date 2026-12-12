/* hansen_cloud_restore_v1048.js —— 开机检查 + 一键从云端恢复
 *
 * 缺口（用户实测暴露）：两台设备的账号标识、地址、上传下载都已对齐，
 * 云端也确实有存档，但在手机 B 上打开应用**仍然是 Lv.1**。
 *
 * 原因：恢复逻辑只挂在「登录成功」那一刻（syncOnLogin）。
 * 而手机 B 早就处于登录状态 —— 打开应用不算"登录"，那段代码根本没被触发。
 * 于是形成一个死角：**已登录的设备永远等不到恢复。**
 *
 * 本模块把恢复从"登录时一次性事件"改为"每次打开都检查的常态"：
 *   ① 应用启动后（空闲时）若已登录，就去云端看一眼；
 *   ② 云端存档比本机新、或本机根本没有进度 → 弹出明确提示，一键恢复；
 *   ③ 提供 HansenCloudRestore.now() 供按钮直接调用，随时可手动恢复；
 *   ④ 恢复成功后自动重新载入页面，否则内存里仍是旧数据（v1026 的教训）。
 *
 * 绝不静默覆盖：任何会替换本机进度的动作都要用户点头。
 */
(function () {
  'use strict';
  if (window.HansenCloudRestore) return;

  var ASKED_KEY = 'hansen_restore_asked_v1048';   /* 记住"这份云端存档已问过" */

  function signedIn() {
    try {
      var A = window.HansenAuth;
      return !!(A && typeof A.isSignedIn === 'function' && A.isSignedIn());
    } catch (e) { return false; }
  }
  function CS() { return window.HansenCloudSave; }

  /* 🔴v1059: 错误文本统一出口，绝不再吐 [object Object]。 */
  function EText(e) {
    try { if (window.HBErrText) return window.HBErrText(e); } catch (_) {}
    if (e == null) return '';
    if (typeof e === 'string') return e;
    var v = e.error_description || e.errMsg || e.message || e.error || e.reason;
    if (v != null && typeof v !== 'object') return String(v);
    try { var j = JSON.stringify(e); if (j && j !== '{}') return j; } catch (_) {}
    return '(无法解析的错误对象)';
  }

  /* 🔴v1059: 恢复失败时不再是一句 alert 死路。
     用户遇到的真实情况是「云端登录已过期」——这是**能自己修好**的，
     只要重新登录一次。可原来的弹窗只说「恢复没成功：[object Object]」，
     既看不懂、也没有任何下一步，只能干瞪眼。
     现在：会话过期 → 直接问要不要重新登录，答应就把登录面板打开。 */
  function reportFail(r) {
    if (r && r.reason === 'cancelled') return;
    var expired = !!(r && (r.expired || r.sessionDead))
      || /过期|unauthenticated|credentials|not-signed-in/i.test(String((r && r.reason) || ''));
    if (expired) {
      var go = false;
      try {
        go = confirm('云端登录已经过期了，所以拿不到你的存档。\n\n'
                   + '重新登录一次就能恢复（进度不会丢，还在云端）。\n\n'
                   + '现在去登录吗？');
      } catch (e) {}
      if (go) {
        try {
          if (window.HansenAuthUI && typeof HansenAuthUI.open === 'function') { HansenAuthUI.open({ relogin: true }); return; }
        } catch (e) {}
        try { alert('请到「拼写大PK」页面顶部点账号区，重新登录一次。'); } catch (e) {}
      }
      return;
    }
    try { alert('恢复没成功：' + (EText(r && r.reason) || '未知原因')); } catch (e) {}
  }

  function localProgress() {
    var islands = 0, learned = 0, xp = 0;
    try {
      xp = +localStorage.getItem('hansen_wallet_charxp') || 0;
      /* v1133/v1168: 走快照并排除 _bak 备份副本与 Land/Season 重叠重复计数 */
      var _lsk1=(function(){var _o=[];try{for(var _q=0;_q<localStorage.length;_q++){var _kq=localStorage.key(_q);if(_kq)_o.push(_kq);}}catch(_e){}return _o;})();
      var _hasLand=_lsk1.some(function(x){return /^wordIslandLand[1-8]$/.test(x);});
      for(var i=0;i<_lsk1.length;i++){
        var k = _lsk1[i];
        if (k && k.indexOf('wordIsland') === 0 && k.indexOf('_bak') < 0) {
          if (_hasLand && k === 'wordIslandSeason') continue;
          var o = JSON.parse(localStorage.getItem(k) || 'null');
          if (o && o.learned && o.learned.length) { islands++; learned += o.learned.length; }
        }
      }
    } catch (e) {}
    return { islands: islands, learned: learned, xp: xp };
  }

  /* 本机上次成功上传的时间（用于判断云端是不是更新） */
  function localLastUp() {
    try {
      var st = JSON.parse(localStorage.getItem('hansen_cloud_state_v965') || '{}');
      return +st.lastUpAt || 0;
    } catch (e) { return 0; }
  }

  function alreadyAsked(stamp) {
    try { return localStorage.getItem(ASKED_KEY) === String(stamp); } catch (e) { return false; }
  }
  function markAsked(stamp) {
    try { localStorage.setItem(ASKED_KEY, String(stamp)); } catch (e) {}
  }

  /* 立即从云端恢复（供按钮直接调用） */
  function now(opts) {
    opts = opts || {};
    var cs = CS();
    if (!cs || typeof cs.restoreWithKey !== 'function')
      return Promise.resolve({ ok: false, reason: 'cloudsave-unavailable' });
    if (!signedIn())
      return Promise.resolve({ ok: false, reason: 'not-signed-in' });
    return cs.restoreWithKey(cs.ensureKey(), opts.silent === true).then(function (r) {
      if (r && r.ok) {
        if (opts.silent !== true) {
          try { alert('已从云端找回你的进度，页面即将重新载入。'); } catch (e) {}
        }
        /* 必须重载：不然内存里还是旧数据，界面看着毫无变化，
           而且下次保存会用旧数据把刚恢复的覆盖掉（v1026 的教训）。 */
        setTimeout(function () { try { location.reload(); } catch (e) {} }, 600);
        return { ok: true };
      }
      return { ok: false, cancelled: !!(r && r.reason === 'cancelled'), reason: (r && r.reason) || 'restore-failed' };
    }).catch(function (e) {
      /* 🔴v1059: 原来是 String(e.message || e) —— CloudBase 抛的普通对象
         没有 .message，于是整句退化成 '[object Object]'，用户截图里就是它。 */
      return { ok: false, expired: !!(e && e.expired), sessionDead: !!(e && e.sessionDead),
               reason: EText(e).slice(0, 200) };
    });
  }

  /* 开机检查：已登录 + 云端有档 + （本机没进度 或 云端更新）→ 主动询问 */
  function check() {
    if (!signedIn()) return Promise.resolve({ skip: 'not-signed-in' });
    var cs = CS();
    if (!cs || typeof cs.accountCloudInfo !== 'function')
      return Promise.resolve({ skip: 'unavailable' });
    return cs.accountCloudInfo().then(function (info) {
      if (!info || info.exists !== true) return { skip: 'no-cloud-save' };
      var lp = localProgress();
      var cloudAt = +info.updatedAt || 0;
      var localAt = localLastUp();
      var localEmpty = (lp.learned === 0 && lp.xp === 0);
      var cloudNewer = cloudAt > 0 && cloudAt > localAt + 60000;   /* 留 1 分钟容差 */
      if (!localEmpty && !cloudNewer) return { skip: 'local-is-current' };
      if (alreadyAsked(cloudAt)) return { skip: 'already-asked' };
      /* 🔴v1166：若正在联机对战 / 匹配中，不弹 confirm 打断对局 */
      try {
        var U = window.HansenPkRoomUI, b = (U && typeof U.isBusy === 'function') ? U.isBusy() : null;
        if (b && (b.battle || b.waiting || b.joining || b.creating)) return { skip: 'busy' };
        var ls = document.getElementById('hsn_ladder_screen');
        if (ls && ls.classList.contains('on')) return { skip: 'busy' };
      } catch (e) {}
      var when = cloudAt ? new Date(cloudAt).toLocaleString() : '时间未知';
      var msg = localEmpty
        ? ('☁️ 这个账号在云端有一份存档（保存于 ' + when + '）。\n\n'
           + '本机目前没有进度。要现在恢复吗？')
        : ('☁️ 云端有一份更新的存档（保存于 ' + when + '）。\n\n'
           + '本机当前：' + lp.islands + ' 个岛 · 已学 ' + lp.learned + ' 词\n\n'
           + '恢复会用云端进度替换本机当前进度，确定吗？');
      var yes = false;
      try { yes = confirm(msg); } catch (e) {}
      if (!yes) { markAsked(cloudAt); return { skip: 'user-declined' }; }
      return now({ silent: true }).then(function (r) {
        if (r && r.ok) markAsked(cloudAt);
        else reportFail(r);
        return r;
      });
    }).catch(function (e) { return { skip: 'error', reason: EText(e).slice(0, 200) }; });
  }

  /* 🔴审查 R2-5（配额）：岛屿页里同时装着好几层页面（岛 + 几个预热的），以前每层开机都去云端读一次存档 ——
     打开一个岛 6 次读。只让最上面那一层（上一层没有本模块的那一层）去看；藏起来的预热页面不看。 */
  function topRestoreFrame() {
    try {
      var w = window, n = 0;
      while (w && w !== w.top && n++ < 6) {
        var fe = w.frameElement;
        /* 🔴v1166：只要当前 iframe 本身被藏起来（getClientRects 为空，含首页藏起来的岛框和预热框），就不发开机读库 */
        if (fe && !fe.getClientRects().length) return false;
        w = w.parent;
        if (w && w.HansenCloudRestore) return false;
      }
    } catch (e) {}
    return true;
  }
  function boot() {
    var _retryT = null, _checking = false;
    var run = function (tries) {
      var n = Number(tries) || 0;
      if (_retryT) { clearTimeout(_retryT); _retryT = null; }
      var top = topRestoreFrame();
      window.__hsnRestoreBoot = { t: Date.now(), top: top };
      if (!top || _checking) return;
      var cs = CS();
      var ready = !!(window.HansenAuth && cs && typeof cs.accountCloudInfo === 'function');
      if (!ready && n < 34) {
        _retryT = setTimeout(function () { _retryT = null; run(n + 1); }, 300);
        return;
      }
      _checking = true;
      check().then(function (r) { _checking = false; try { window.__hsnRestoreBoot.r = r; } catch (e) {} },
                   function () { _checking = false; });
    };
    if (typeof window.requestIdleCallback === 'function') requestIdleCallback(function () { run(0); }, { timeout: 6000 });
    else setTimeout(function () { run(0); }, 3500);
    /* 登录状态变化后再查一次（刚登录的设备也能立刻收到提示） */
    /* 🔴v1086：登录后**不要急着打云端**。

       读 SDK 源码确认的机制：请求拦截器里有这么一段 ——
           if (withCredentials && resp.error === UNAUTHENTICATED) setCredentials(null)
       **任何一个带凭证的请求，只要服务端回一次 UNAUTHENTICATED，
         SDK 就把整个凭证删掉。** 一次失败的数据库读取，毁掉整个登录会话。

       而这里原本在登录后 **1.2 秒**就发起数据库读取 —— 正好撞上
       用户现场「登录成功 → 凭证 1314 字节 → 约 2 秒后凭证消失」那一幕。
       服务端此刻可能还没完全就绪（新注册用户尤其如此），
       一旦回了 UNAUTHENTICATED，用户的登录就被自己人打掉了。

       改为 4 秒，并且**先确认会话真的可用再读库**：
       ensureSession 本身带重试，探到有效 uid 才继续；
       探不到就安静跳过，等下次时机 —— **宁可晚点提示恢复，
       也不能因为抢跑把人家的登录搞没**。 */
    try {
      document.addEventListener('hsn-auth-changed', function () {
        setTimeout(function () {
          try {
            var A = window.HansenAuth;
            if (A && typeof A.ensureSession === 'function') {
              A.ensureSession().then(function (st) {
                if (st && st.ok) run();
                else try { console.info('[开机恢复] 会话尚未就绪，本次不读库（避免请求被拒导致凭证被清）'); } catch (e) {}
              })['catch'](function () {});
              return;
            }
          } catch (e) {}
          run();
        }, 4000);
      });
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.HansenCloudRestore = { check: check, now: now, reportFail: reportFail,
                                errText: EText, _localProgress: localProgress };
})();
