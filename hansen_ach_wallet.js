// hansen_ach_wallet.js v942 — 全局成就钱包
// ============================================================
// 背景: 成就原本各岛独立(存各岛存档 S.achievements)。Hansen 要求成就全局统一——
//   所有岛共享同一套成就(在任何岛达成/领取, 所有岛都认), 累计型成就跨岛汇总。
//   做法仿照全局金币钱包 HansenCoins。
//
// 这个钱包存三样(全局共享, 所有岛读写同一份):
//   - claimed : 已领取奖励的成就id数组
//   - pending : 已达成但待领取的成就id数组
//   - newones : 新达成待查看(NEW标记)的成就id数组
//
// 首次启用自动迁移: 把各岛旧的 S.achievements / S.achPending / S.achNew 【合并】进全局(去重)。
// 零侵入独立文件。岛页里 unlockAch/claimAch 改成读写 HansenAch(后续接入)。
// ============================================================
(function(){
  if(window.__hansenAchWalletLoaded){ return; } window.__hansenAchWalletLoaded = true;

  var ACH_KEY        = 'hansen_wallet_ach';          // 全局成就钱包(JSON: {claimed,pending,newones})
  var MIGRATE_FLAG   = 'hansen_ach_migrated_v1';     // 一次性迁移标记
  var RESET_AT_KEY   = 'hansen_ach_reset_at_v942';

  /* 🔴v1166：成就墙每画一次会连续查上百次 isClaimed/isPending/isNew，
     以前每次都 JSON.parse + 三遍 O(n^2) 去重，4 倍慢 CPU 上白吃几十毫秒。
     按原文字符串缓存（localStorage 原文没变直接复用；写入或别的标签改动自动失效）。 */
  var _cacheRaw = undefined, _cacheObj = null, _cacheMap = null;
  function _toMap(arr){ var m=Object.create(null); for(var i=0;i<arr.length;i++) m[arr[i]]=1; return m; }
  function _readRO(){
    try{
      var raw = localStorage.getItem(ACH_KEY);
      window.__hansenAchReadFailed=false;
      if(raw === _cacheRaw && _cacheObj) return _cacheObj;
      if(!raw){
        _cacheRaw = raw;
        _cacheObj = {claimed:[],pending:[],newones:[]};
        _cacheMap = {c:Object.create(null),p:Object.create(null),n:Object.create(null)};
        return _cacheObj;
      }
      var o = JSON.parse(raw);
      var out={
        claimed: Array.isArray(o.claimed)?o.claimed:[],
        pending: Array.isArray(o.pending)?o.pending:[],
        newones: Array.isArray(o.newones)?o.newones:[]
      };
      out.claimed=out.claimed.filter(function(x,i,a){return typeof x==='string'&&x.length>0&&a.indexOf(x)===i;});
      var cm=_toMap(out.claimed);
      out.pending=out.pending.filter(function(x,i,a){return typeof x==='string'&&x.length>0&&!cm[x]&&a.indexOf(x)===i;});
      var pm=_toMap(out.pending);
      out.newones=out.newones.filter(function(x,i,a){return typeof x==='string'&&x.length>0&&!cm[x]&&!!pm[x]&&a.indexOf(x)===i;});
      _cacheRaw = raw;
      _cacheObj = out;
      _cacheMap = {c:cm,p:pm,n:_toMap(out.newones)};
      return out;
    }catch(e){window.__hansenAchReadFailed=true;_cacheRaw=undefined;_cacheObj=null;_cacheMap=null;return null;}
  }
  function _read(){
    var o=_readRO();
    if(!o) return null;
    return {claimed:o.claimed.slice(),pending:o.pending.slice(),newones:o.newones.slice()};
  }
  function _write(o){
    if(!o||window.__hansenAchReadFailed)return false;
    try{
      var cl=(Array.isArray(o.claimed)?o.claimed:[]).filter(function(x,i,a){return typeof x==='string'&&x.length>0&&a.indexOf(x)===i;});
      var cm=_toMap(cl);
      var pd=(Array.isArray(o.pending)?o.pending:[]).filter(function(x,i,a){return typeof x==='string'&&x.length>0&&!cm[x]&&a.indexOf(x)===i;});
      var pm=_toMap(pd);
      var nw=(Array.isArray(o.newones)?o.newones:[]).filter(function(x,i,a){return typeof x==='string'&&x.length>0&&!cm[x]&&!!pm[x]&&a.indexOf(x)===i;});
      var norm={claimed:cl,pending:pd,newones:nw};
      var raw=JSON.stringify(norm);
      localStorage.setItem(ACH_KEY,raw);
      if(localStorage.getItem(ACH_KEY)!==raw){_cacheRaw=undefined;_cacheObj=null;_cacheMap=null;return false;}
      _cacheRaw=raw;
      _cacheObj={claimed:cl.slice(),pending:pd.slice(),newones:nw.slice()};
      _cacheMap={c:cm,p:pm,n:_toMap(nw)};
      return true;
    }catch(e){_cacheRaw=undefined;_cacheObj=null;_cacheMap=null;return false;}
  }
  function _uniqPush(arr, id){ if(arr.indexOf(id)<0) arr.push(id); }
  function _remove(arr, id){ var i=arr.indexOf(id); if(i>=0) arr.splice(i,1); }

  window.HansenAch = {
    // 查询
    isClaimed: function(id){var o=_readRO();return !!(o&&_cacheMap&&_cacheMap.c[id]);},
    isPending: function(id){var o=_readRO();return !!(o&&_cacheMap&&_cacheMap.p[id]);},
    isNew:     function(id){var o=_readRO();return !!(o&&_cacheMap&&_cacheMap.n[id]);},
    getClaimed:function(){var o=_readRO();return o?o.claimed.slice():[];},
    getPending:function(){var o=_readRO();return o?o.pending.slice():[];},
    getNew:    function(){var o=_readRO();return o?o.newones.slice():[];},
    claimedCount: function(){var o=_readRO();return o?o.claimed.length:0;},
    pendingCount: function(){var o=_readRO();return o?o.pending.length:0;},

    // 达成一个成就 → 进 pending + newones(若尚未领取/未在pending)。返回true表示这次是新达成。
    unlock: function(id){
      var o=_read();
      if(!o)return false;
      if(o.claimed.indexOf(id)>=0) return false;   // 已领取
      if(o.pending.indexOf(id)>=0) return false;   // 已在待领取
      _uniqPush(o.pending, id);
      _uniqPush(o.newones, id);
      return _write(o);
    },
    // 领取一个成就 → 从pending移除, 进claimed, 清newones。返回true表示成功领取(可发金币)。
    claim: function(id){
      var o=_read();
      if(!o)return false;
      if(o.pending.indexOf(id)<0) return false;    // 不在待领取
      _remove(o.pending, id);
      _uniqPush(o.claimed, id);
      _remove(o.newones, id);
      return _write(o);
    },
    // 清除某个NEW标记(看过了)
    seen: function(id){var o=_read();if(!o)return false;_remove(o.newones,id);return _write(o);},
    // 设置页“清成就”：清权威钱包，同时清所有岛主/备份里的旧数组，奖励不回收。
    reset: function(){
      var ts=Date.now(),entries=[],oldWallet=null,oldReset=null;
      try{
        oldWallet=localStorage.getItem(ACH_KEY);oldReset=localStorage.getItem(RESET_AT_KEY);
        var keys=[];for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&/^wordIsland/.test(k)&&!/_tmp$/i.test(k))keys.push(k);}
        keys.forEach(function(k){
          try{var s=JSON.parse(localStorage.getItem(k)||'null');if(!s||typeof s!=='object')return;
            s.achievements=[];s.achPending=[];s.achNew=[];s.lastSaveTime=Math.max(Number(s.lastSaveTime)||0,ts);
            entries.push([k,localStorage.getItem(k),JSON.stringify(s)]);
          }catch(e){}
        });
        if(!_write({claimed:[],pending:[],newones:[]}))throw new Error('全局成就钱包写入失败');
        localStorage.setItem(RESET_AT_KEY,String(ts));if(localStorage.getItem(RESET_AT_KEY)!==String(ts))throw new Error('成就清除水位写入失败');
        entries.forEach(function(x){localStorage.setItem(x[0],x[2]);if(localStorage.getItem(x[0])!==x[2])throw new Error('岛屿成就清理写入失败');});
        return true;
      }catch(e){
        _cacheRaw=undefined;_cacheObj=null;_cacheMap=null;
        entries.forEach(function(x){try{localStorage.setItem(x[0],x[1]);}catch(_e){}});
        try{if(oldWallet===null)localStorage.removeItem(ACH_KEY);else localStorage.setItem(ACH_KEY,oldWallet);}catch(_e){}
        try{if(oldReset===null)localStorage.removeItem(RESET_AT_KEY);else localStorage.setItem(RESET_AT_KEY,oldReset);}catch(_e){}
        return false;
      }
    }
  };

  // ---- 可重入迁移：后来恢复的旧备份也能补进权威钱包 ----
  function migrateOnce(){
    var o=_read();
    if(!o)return false;
    var resetAt=0;try{resetAt=Math.max(0,Number(localStorage.getItem(RESET_AT_KEY))||0);}catch(e){}
    try{
      for(var i=0;i<localStorage.length;i++){
        var key=localStorage.key(i);
        if(!key) continue;
        if(/^wordIsland/.test(key) && !/_bak$|_tmp$|_backup$/i.test(key)){
          try{
            var s=JSON.parse(localStorage.getItem(key));
            if(s && typeof s==='object'){
              if(resetAt&&(Number(s.lastSaveTime)||0)<=resetAt)continue;
              if(Array.isArray(s.achievements)) s.achievements.forEach(function(id){ _uniqPush(o.claimed, id); });
              if(Array.isArray(s.achPending)) s.achPending.forEach(function(id){ if(o.claimed.indexOf(id)<0) _uniqPush(o.pending, id); });
              if(Array.isArray(s.achNew)) s.achNew.forEach(function(id){ if(o.claimed.indexOf(id)<0) _uniqPush(o.newones, id); });
            }
          }catch(e){}
        }
      }
    }catch(e){}
    if(_write(o)){try{ localStorage.setItem(MIGRATE_FLAG,'1'); }catch(e){}}
  }
  migrateOnce();
})();
