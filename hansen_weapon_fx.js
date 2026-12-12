// hansen_weapon_fx.js — 七武器差异化攻击特效(Hansen v611 重做 + v1167 好莱坞60fps光影画布增强)
// ============================================================================
// v611(Hansen 要求): 每把武器独立打法, 不再共用一个光球. 攻击从勇者血条左侧武器框射向 boss.
//   弓箭=能量箭矢+翠绿光带 / 手枪=单发枪击+弹孔+金芒 / 机枪=连发扫射+脉冲电光 /
//   狙击=精准光束爆头+音爆环+十字准星 / 加特林=密集弹幕+抛壳火星 /
//   加农炮=熔岩炮弹+火山大爆炸 / 光子炮=双螺旋量子激光束+16射线星爆.
// 防晕铁律: 全程 translate/scale/opacity 为主; 方向元素用静态朝向, 飞行靠 translate.
//   绝不碰 boss 立绘滤镜; 无闪屏·无震屏·无旋转动画; 画布池空自动销毁 0 残留.
// 接入不变: island 答对段调 window.HansenWeaponFx(weaponLvl, bossEl, dmg, isCrit).
// ============================================================================
(function(){
  if(window.__hansenWeaponFxLoaded) return; window.__hansenWeaponFxLoaded = true;
  var WCOLOR = ['#2ec4b6','#f0b429','#38bdf8','#ef4444','#f59e0b','#fb7c3c','#a855f7']; // 弓/手枪/机枪/狙击/加特林/加农炮/光子炮
  var WRGB   = ['46,196,182','240,180,41','56,189,248','239,68,68','245,158,11','251,124,60','168,85,247'];

  function layer(){
    var l=document.getElementById('hsnWfxLayer');
    if(!l){ l=document.createElement('div'); l.id='hsnWfxLayer'; l.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:99990;overflow:hidden'; document.body.appendChild(l); }
    return l;
  }
  function rm(el,t){ setTimeout(function(){ try{el.remove();}catch(e){} }, t); }
  function node(html,x,y){
    var d=document.createElement('div'); d.innerHTML=html;
    d.style.cssText='position:absolute;left:0;top:0;will-change:transform,opacity';
    d.style.transform='translate('+x+'px,'+y+'px)';
    layer().appendChild(d); return d;
  }
  function hyp(a,b){ return Math.sqrt(a*a+b*b); }
  function notifyAliveHit(isCrit, col){
    try{ if(window.HansenBossAlive && typeof window.HansenBossAlive.onHit==='function') window.HansenBossAlive.onHit(isCrit, col); }catch(e){}
  }

  /* ── v1167 好莱坞 60fps 武器加色光影画布引擎（按需创建，池空自动销毁 0 残留） ── */
  var WC = (function(){
    var cv=null, ctx=null, raf=0, lastTs=0;
    var streaks=[], sparks=[], rings=[], helixes=[], flares=[];
    function reduced(){ try{ return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }catch(e){ return false; } }
    function ensure(){
      if(reduced()) return false;
      if(!cv || !cv.isConnected){
        var W=window.innerWidth||390, H=window.innerHeight||844, dpr=Math.min(window.devicePixelRatio||1,2);
        cv=document.createElement('canvas'); cv.id='hsnWfxCvs';
        cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr);
        cv.style.cssText='position:fixed;left:0;top:0;width:'+W+'px;height:'+H+'px;pointer-events:none;z-index:99991';
        layer().appendChild(cv);
        ctx=cv.getContext('2d');
        if(!ctx){ try{cv.remove();}catch(e){} cv=null; return false; }
        ctx.scale(dpr,dpr);
      }
      if(!raf){ lastTs=0; raf=requestAnimationFrame(step); }
      return true;
    }
    function step(ts){
      if(!cv || !ctx || !cv.isConnected){ raf=0; return; }
      if(!lastTs) lastTs=ts;
      var dt=Math.min(45, Math.max(0, ts-lastTs)); lastTs=ts;
      var W=window.innerWidth||390, H=window.innerHeight||844;
      ctx.clearRect(0,0,W,H);
      ctx.save();
      ctx.globalCompositeOperation='lighter';

      var i, p, pr;
      for(i=streaks.length-1;i>=0;i--){
        p=streaks[i]; p.life+=dt;
        if(p.life>=p.max){ streaks.splice(i,1); continue; }
        pr=p.life/p.max;
        var head=Math.min(1, pr*1.65), tail=Math.max(0, head-0.42);
        var x1=p.sx+(p.tx-p.sx)*tail, y1=p.sy+(p.ty-p.sy)*tail;
        var x2=p.sx+(p.tx-p.sx)*head, y2=p.sy+(p.ty-p.sy)*head;
        var a=Math.sin(Math.min(1,pr*1.2)*Math.PI);
        var g=ctx.createLinearGradient(x1,y1,x2,y2);
        g.addColorStop(0,'rgba('+p.rgb+',0)');
        g.addColorStop(0.65,'rgba('+p.rgb+','+(a*0.85).toFixed(3)+')');
        g.addColorStop(1,'rgba(255,255,255,'+(a*0.95).toFixed(3)+')');
        ctx.strokeStyle=g; ctx.lineWidth=p.w*(1-pr*0.35); ctx.lineCap='round';
        ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
      }

      for(i=helixes.length-1;i>=0;i--){
        p=helixes[i]; p.life+=dt;
        if(p.life>=p.max){ helixes.splice(i,1); continue; }
        pr=p.life/p.max;
        var env=pr<0.2?(pr/0.2):(pr>0.68?Math.max(0,(1-pr)/0.32):1);
        var dx=p.tx-p.sx, dy=p.ty-p.sy, L=hyp(dx,dy)||1;
        var ux=dx/L, uy=dy/L, nx=-uy, ny=ux;
        var reach=L*Math.min(1, pr*4.2);
        var segs=22;
        for(var strand=0;strand<2;strand++){
          ctx.beginPath();
          for(var s=0;s<=segs;s++){
            var d=(s/segs)*reach;
            var amp=p.amp*Math.sin((s/segs)*Math.PI)*env;
            var off=Math.sin(d*0.085 - p.life*0.024 + strand*Math.PI)*amp;
            var px=p.sx+ux*d+nx*off, py=p.sy+uy*d+ny*off;
            if(s===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
          }
          ctx.strokeStyle='rgba('+(strand===0?p.rgb:p.rgb2)+','+(env*0.88).toFixed(3)+')';
          ctx.lineWidth=(strand===0?3.4:2.6)*env;
          ctx.stroke();
        }
      }

      for(i=flares.length-1;i>=0;i--){
        p=flares[i]; p.life+=dt;
        if(p.life>=p.max){ flares.splice(i,1); continue; }
        pr=p.life/p.max;
        var fa=Math.sin(Math.min(1,pr*2.4)*Math.PI*0.5)*(1-pr);
        var rad=p.r*(0.45+0.7*pr);
        var fg=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,rad);
        fg.addColorStop(0,'rgba(255,255,255,'+(fa*0.95).toFixed(3)+')');
        fg.addColorStop(0.4,'rgba('+p.rgb+','+(fa*0.72).toFixed(3)+')');
        fg.addColorStop(1,'rgba('+p.rgb+',0)');
        ctx.fillStyle=fg;
        ctx.beginPath(); ctx.arc(p.x,p.y,rad,0,6.2832); ctx.fill();
        ctx.strokeStyle='rgba(255,255,255,'+(fa*0.88).toFixed(3)+')';
        ctx.lineWidth=2.0*(1-pr*0.5);
        ctx.beginPath();
        ctx.moveTo(p.x-rad*1.5,p.y); ctx.lineTo(p.x+rad*1.5,p.y);
        ctx.moveTo(p.x,p.y-rad*0.85); ctx.lineTo(p.x,p.y+rad*0.85);
        ctx.stroke();
      }

      for(i=rings.length-1;i>=0;i--){
        p=rings[i]; p.life+=dt;
        if(p.life>=p.max){ rings.splice(i,1); continue; }
        pr=p.life/p.max;
        var rr=4+p.r*(1-Math.pow(1-pr,2.2));
        ctx.save();
        ctx.translate(p.x,p.y);
        if(p.ang) ctx.rotate(p.ang);
        ctx.strokeStyle='rgba('+p.rgb+','+((1-pr)*0.9).toFixed(3)+')';
        ctx.lineWidth=Math.max(0.7, p.w*(1-pr*0.7));
        ctx.beginPath(); ctx.ellipse(0,0,rr*p.sx,rr*p.sy,0,0,6.2832); ctx.stroke();
        ctx.restore();
      }

      for(i=sparks.length-1;i>=0;i--){
        p=sparks[i]; p.life+=dt;
        if(p.life>=p.max){ sparks.splice(i,1); continue; }
        p.vy+=p.grav*(dt*0.06); p.x+=p.vx*(dt*0.06); p.y+=p.vy*(dt*0.06);
        pr=p.life/p.max;
        ctx.fillStyle='rgba('+p.rgb+','+(1-pr).toFixed(3)+')';
        ctx.beginPath(); ctx.arc(p.x,p.y,Math.max(0.5,p.sz*(1-pr*0.45)),0,6.2832); ctx.fill();
      }

      ctx.restore();
      if(streaks.length===0 && sparks.length===0 && rings.length===0 && helixes.length===0 && flares.length===0){
        raf=0; try{ if(cv&&cv.parentNode) cv.parentNode.removeChild(cv); }catch(e){} cv=null; ctx=null;
        return;
      }
      raf=requestAnimationFrame(step);
    }

    return {
      streak: function(sx,sy,tx,ty,rgb,w,dur){ if(!ensure())return; streaks.push({sx:sx,sy:sy,tx:tx,ty:ty,rgb:rgb,w:w||4,life:0,max:dur||220}); },
      helix: function(sx,sy,tx,ty,rgb,rgb2,amp,dur){ if(!ensure())return; helixes.push({sx:sx,sy:sy,tx:tx,ty:ty,rgb:rgb,rgb2:rgb2||'56,189,248',amp:amp||14,life:0,max:dur||360}); },
      flare: function(x,y,rgb,r,dur){ if(!ensure())return; flares.push({x:x,y:y,rgb:rgb,r:r||48,life:0,max:dur||320}); },
      ring: function(x,y,rgb,r,w,dur,ang,sx,sy){ if(!ensure())return; rings.push({x:x,y:y,rgb:rgb,r:r||44,w:w||3,life:0,max:dur||360,ang:ang||0,sx:sx||1,sy:sy||1}); },
      burst: function(x,y,rgb,n,spd,grav){
        if(!ensure())return;
        for(var i=0;i<n;i++){
          var a=Math.random()*6.2832, v=spd*(0.35+Math.random()*0.9);
          sparks.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-0.6,rgb:(i%4===0?'255,255,255':rgb),sz:1.8+Math.random()*2.8,life:0,max:260+Math.random()*240,grav:grav==null?0.06:grav});
        }
      },
      eject: function(x,y,rgb,n){
        if(!ensure())return;
        for(var i=0;i<n;i++){
          sparks.push({x:x,y:y,vx:1.8+Math.random()*3.2,vy:-(2.2+Math.random()*2.8),rgb:rgb,sz:2.0+Math.random()*1.6,life:0,max:240+Math.random()*160,grav:0.14});
        }
      }
    };
  })();

  // ── 共用爆发组件 ──
  function coreFlash(x,y,color,size){
    var f=node('<div style="width:'+size+'px;height:'+size+'px;background:radial-gradient(circle,#fff 0%,#fff 16%,'+color+' 44%,'+color+'00 72%);border-radius:50%;margin:'+(-size/2)+'px 0 0 '+(-size/2)+'px"></div>', x,y);
    f.firstChild.animate([{transform:'scale(.25)',opacity:0},{transform:'scale(.8)',opacity:1,offset:.25},{transform:'scale(1.25)',opacity:0}], {duration:340,easing:'ease-out'});
    rm(f,360);
  }
  function ring(x,y,color,size,delay,thick){
    var r=node('<div style="width:'+size+'px;height:'+size+'px;border:'+(thick||3)+'px solid '+color+';border-radius:50%;margin:'+(-size/2)+'px 0 0 '+(-size/2)+'px;box-shadow:0 0 12px '+color+',inset 0 0 8px '+color+'"></div>', x,y);
    r.firstChild.animate([{transform:'scale(.2)',opacity:.95},{transform:'scale(1.3)',opacity:0}], {duration:460,delay:delay||0,easing:'ease-out',fill:'backwards'});
    rm(r,(delay||0)+480);
  }
  function shards(x,y,color,n,dist,sz){
    for(var i=0;i<n;i++){
      var a=Math.PI*2*i/n + Math.random()*0.3;
      var d=dist*(0.7+Math.random()*0.5);
      var s=sz*(0.7+Math.random()*0.6);
      var p=node('<div style="width:'+s+'px;height:'+s+'px;background:'+color+';border-radius:50%;margin:'+(-s/2)+'px 0 0 '+(-s/2)+'px;box-shadow:0 0 '+s+'px '+color+'"></div>', x,y);
      p.firstChild.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:'translate('+(Math.cos(a)*d)+'px,'+(Math.sin(a)*d)+'px) scale(.3)',opacity:0}], {duration:420+Math.random()*160,easing:'cubic-bezier(.15,.7,.3,1)'});
      rm(p,620);
    }
  }
  function fireball(x,y,color){
    var f=node('<div style="width:88px;height:88px;background:radial-gradient(circle at 45% 40%,#fff,'+color+' 40%,#7f1d1d 82%,'+color+'00);border-radius:50%;margin:-44px 0 0 -44px"></div>', x,y);
    f.firstChild.animate([{transform:'scale(.3)',opacity:1},{transform:'scale(1.5)',opacity:0}], {duration:480,easing:'ease-out'});
    rm(f,500);
  }

  // ── 方向元素(静态 rotate 朝向 boss·飞行靠 translate·不做旋转动画) ──
  function flyer(innerHtml,sx,sy,tx,ty,deg,dur,easing,onHit){
    var d=document.createElement('div');
    d.style.cssText='position:absolute;left:0;top:0;will-change:transform';
    var inner=document.createElement('div');
    inner.innerHTML=innerHtml;
    inner.style.cssText='transform:rotate('+deg+'deg);transform-origin:center';
    d.appendChild(inner);
    layer().appendChild(d);
    var a=d.animate([{transform:'translate('+sx+'px,'+sy+'px)'},{transform:'translate('+tx+'px,'+ty+'px)'}],{duration:dur,easing:easing||'linear'});
    var done=false; var fin=function(){ if(done)return; done=true; try{d.remove();}catch(e){} if(onHit)onHit(); };
    a.onfinish=fin; setTimeout(fin, dur+180);
    return d;
  }
  function beam(sx,sy,tx,ty,col,thick,dur,onHit){
    var dist=hyp(tx-sx,ty-sy);
    var deg=Math.atan2(ty-sy,tx-sx)*180/Math.PI;
    var d=document.createElement('div');
    d.style.cssText='position:absolute;left:0;top:0;transform:translate('+sx+'px,'+sy+'px) rotate('+deg+'deg);transform-origin:0 50%;will-change:transform,opacity';
    d.innerHTML='<div style="width:'+dist+'px;height:'+thick+'px;margin-top:'+(-thick/2)+'px;background:linear-gradient(90deg,'+col+'dd,#fff 50%,'+col+'dd);border-radius:'+thick+'px;box-shadow:0 0 '+(thick*2.2)+'px '+col+',0 0 '+thick+'px #fff"></div>';
    layer().appendChild(d);
    d.firstChild.animate([{transform:'scaleX(0)',opacity:0},{transform:'scaleX(1)',opacity:1,offset:.22},{transform:'scaleX(1)',opacity:1,offset:.66},{transform:'scaleX(1)',opacity:0}],{duration:dur,easing:'ease-out'});
    var hit=false; setTimeout(function(){ if(hit)return; hit=true; if(onHit)onHit(); }, Math.round(dur*0.32));
    rm(d,dur+60);
  }
  function muzzleCone(sx,sy,deg,col){
    var d=document.createElement('div');
    d.style.cssText='position:absolute;left:0;top:0;transform:translate('+sx+'px,'+sy+'px) rotate('+deg+'deg);transform-origin:0 50%;will-change:transform,opacity';
    d.innerHTML='<div style="width:28px;height:15px;margin:-7.5px 0 0 4px;background:radial-gradient(ellipse at 0% 50%,#fff,'+col+'cc 40%,'+col+'00 75%);border-radius:50%"></div>';
    layer().appendChild(d);
    d.firstChild.animate([{transform:'scaleX(.5)',opacity:.95},{transform:'scaleX(1.25)',opacity:0}],{duration:150,easing:'ease-out'});
    rm(d,165);
  }
  function bulletHole(x,y,col){
    var d=node('<div style="width:13px;height:13px;margin:-6.5px 0 0 -6.5px;border-radius:50%;background:radial-gradient(circle,#0a0a0acc 28%,'+col+'88 58%,transparent);box-shadow:0 0 7px '+col+'"></div>',x,y);
    d.firstChild.animate([{transform:'scale(.4)',opacity:1},{transform:'scale(1.1)',opacity:.9,offset:.3},{transform:'scale(1)',opacity:0}],{duration:540,easing:'ease-out'});
    rm(d,560);
  }
  function crosshair(x,y,col){
    var d=node('<div style="position:relative;width:56px;height:56px;margin:-28px 0 0 -28px">'
      +'<div style="position:absolute;left:50%;top:0;width:2px;height:56px;margin-left:-1px;background:'+col+';box-shadow:0 0 6px '+col+'"></div>'
      +'<div style="position:absolute;top:50%;left:0;height:2px;width:56px;margin-top:-1px;background:'+col+';box-shadow:0 0 6px '+col+'"></div>'
      +'<div style="position:absolute;left:50%;top:50%;width:32px;height:32px;margin:-16px 0 0 -16px;border:2px solid '+col+';border-radius:50%"></div>'
      +'</div>',x,y);
    d.firstChild.animate([{transform:'scale(1.5)',opacity:0},{transform:'scale(1)',opacity:1,offset:.3},{transform:'scale(.9)',opacity:0}],{duration:440,easing:'ease-out'});
    rm(d,460);
  }
  function cannonTrail(sx,sy,bx,by,col,dur){
    for(var i=1;i<=6;i++){ (function(k){ setTimeout(function(){
      var t=k/6; var px=sx+(bx-sx)*t, py=sy+(by-sy)*t;
      var s=node('<div style="width:15px;height:15px;margin:-7.5px 0 0 -7.5px;border-radius:50%;background:radial-gradient(circle,'+col+'aa,'+col+'00)"></div>',px,py);
      s.firstChild.animate([{transform:'scale(1)',opacity:.6},{transform:'scale(.4)',opacity:0}],{duration:300,easing:'ease-out'});
      rm(s,320);
    }, Math.round(dur*(k/6)*0.7)); })(i); }
  }
  function rays(x,y,col){
    for(var i=0;i<8;i++){
      var deg=360*i/8;
      var d=document.createElement('div');
      d.style.cssText='position:absolute;left:0;top:0;transform:translate('+x+'px,'+y+'px) rotate('+deg+'deg);transform-origin:0 50%;will-change:transform,opacity';
      d.innerHTML='<div style="width:42px;height:3px;margin-top:-1.5px;background:linear-gradient(90deg,'+col+',transparent);border-radius:2px;box-shadow:0 0 6px '+col+'"></div>';
      layer().appendChild(d);
      d.firstChild.animate([{transform:'scaleX(.2)',opacity:.9},{transform:'scaleX(1.3)',opacity:0}],{duration:400,easing:'ease-out'});
      rm(d,420);
    }
  }
  function muzzle(wb,col,style){
    if(!wb)return;
    try{
      var sc = style==='recoil'?1.18 : style==='big'?1.16 : style==='charge'?1.2 : 1.13;
      var dur = style==='charge'?360:280;
      wb.animate([{transform:'scale(1)'},{transform:'scale('+sc+')',offset:.32},{transform:'scale(1)'}],{duration:dur,easing:'ease-out'});
      var wr=wb.getBoundingClientRect();
      var fx=wr.left+wr.width*0.5, fy=wr.top+wr.height*0.5;
      var sz = style==='charge'?46 : style==='big'?42 : style==='recoil'?44 : 32;
      var f=node('<div style="width:'+sz+'px;height:'+sz+'px;background:radial-gradient(circle,#fff,'+col+'aa 45%,'+col+'00);border-radius:50%;margin:'+(-sz/2)+'px 0 0 '+(-sz/2)+'px"></div>',fx,fy);
      f.firstChild.animate([{transform:'scale(.4)',opacity:.95},{transform:'scale(1.4)',opacity:0}],{duration:Math.round(dur*0.85),easing:'ease-out'});
      rm(f,dur);
    }catch(e){}
  }

  // 伤害数字(共用·只弹一次·上飘淡出·fill锁住消失态不闪回·v1167 描边改亮金 #d97706 避开驼棕族)
  function popDamage(x,y,dmg,isCrit,col){
    var sz=isCrit?46:34;
    var color=isCrit?'#fde047':'#ffffff';
    var stroke=isCrit?'#d97706':col;
    var txt=(isCrit?'\u26a1 ':'')+'-'+dmg;
    var d=node('<div style="font-size:'+sz+'px;font-weight:900;color:'+color+';line-height:1;white-space:nowrap;text-align:center;width:160px;margin-left:-80px;text-shadow:0 0 9px '+stroke+',0 0 3px '+stroke+',-1px -1px 0 '+stroke+',1px 1px 0 '+stroke+',0 3px 6px rgba(0,0,0,.75)">'+txt+'</div>', x,y);
    d.firstChild.animate([
      {transform:'translateY(6px) scale(.6)',opacity:0,offset:0},
      {transform:'translateY(-2px) scale('+(isCrit?1.25:1.12)+')',opacity:1,offset:.22},
      {transform:'translateY(-26px) scale(1)',opacity:1,offset:.72},
      {transform:'translateY(-44px) scale(1)',opacity:0,offset:1}
    ], {duration:820,easing:'cubic-bezier(.2,.7,.3,1)',fill:'forwards'});
    rm(d,850);
  }

  // ══ 七武器专属特效（DOM 核心 + v1167 好莱坞 Canvas 光影层） ══
  // 0 弓箭: 翠绿灵能箭矢 + 弦弧闪 + 流光羽尾
  function fxBow(sx,sy,bx,by,deg,col,isCrit,wb,popAt){
    muzzle(wb,col,'soft');
    var dur=Math.max(190,Math.min(310,hyp(bx-sx,by-sy)*0.62));
    var ang=deg*Math.PI/180;
    WC.ring(sx,sy,WRGB[0],28,2.6,220,ang,0.45,1.0);
    WC.streak(sx,sy,bx,by,WRGB[0],4.5,dur+90);
    var arrow='<div style="position:relative;width:42px;height:9px;margin:-4.5px 0 0 -21px">'
      +'<div style="position:absolute;left:3px;top:3px;width:28px;height:3px;background:linear-gradient(90deg,'+col+'44,'+col+');border-radius:2px;box-shadow:0 0 7px '+col+'"></div>'
      +'<div style="position:absolute;right:0;top:0.5px;width:0;height:0;border-left:13px solid #fff;border-top:4px solid transparent;border-bottom:4px solid transparent;filter:drop-shadow(0 0 5px '+col+')"></div>'
      +'<div style="position:absolute;left:0;top:0.5px;width:8px;height:8px;background:'+col+';clip-path:polygon(0 0,100% 50%,0 100%);opacity:.85"></div>'
      +'</div>';
    flyer(arrow,sx,sy,bx,by,deg,dur,'cubic-bezier(.2,.5,.5,1)',function(){
      coreFlash(bx,by,col,44); ring(bx,by,col,54,0,3); if(isCrit)ring(bx,by,'#fff',72,80,2);
      shards(bx,by,col,isCrit?14:10,46,6);
      WC.flare(bx,by,WRGB[0],isCrit?58:42,320); WC.burst(bx,by,WRGB[0],isCrit?18:12,4.8,0.03);
      notifyAliveHit(isCrit,col); popAt();
    });
  }
  // 1 手枪: 亮金单发枪击 + 弹孔 + 曳光弹道 + 跳弹火花
  function fxPistol(sx,sy,bx,by,deg,col,isCrit,wb,popAt){
    muzzle(wb,col,'flash'); muzzleCone(sx,sy,deg,col);
    var dur=Math.max(120,Math.min(210,hyp(bx-sx,by-sy)*0.42));
    WC.flare(sx,sy,WRGB[1],22,150);
    WC.streak(sx,sy,bx,by,WRGB[1],3.8,dur+70);
    WC.eject(sx,sy,'253,224,71',3);
    var bullet='<div style="width:17px;height:6px;margin:-3px 0 0 -8.5px;background:linear-gradient(90deg,#fff,'+col+');border-radius:3px;box-shadow:0 0 10px '+col+',0 0 4px #fff"></div>';
    flyer(bullet,sx,sy,bx,by,deg,dur,'cubic-bezier(.4,0,.7,1)',function(){
      coreFlash(bx,by,col,40); ring(bx,by,col,48,0,3); bulletHole(bx,by,col);
      shards(bx,by,col,isCrit?13:9,36,5);
      WC.flare(bx,by,WRGB[1],isCrit?54:38,290); WC.burst(bx,by,WRGB[1],isCrit?16:10,5.2,0.07);
      notifyAliveHit(isCrit,col); popAt();
    });
  }
  // 2 机枪: 连发脉冲扫射(4-5发) + 曳光束
  function fxMachineGun(sx,sy,bx,by,deg,col,isCrit,wb,popAt){
    var n=isCrit?5:4;
    for(var i=0;i<n;i++){ (function(idx){ setTimeout(function(){
      if(idx===0||idx===n-1) muzzle(wb,col,'flash');
      muzzleCone(sx,sy,deg,col);
      var jx=bx+(Math.random()-0.5)*28, jy=by+(Math.random()-0.5)*28;
      var d2=Math.atan2(jy-sy,jx-sx)*180/Math.PI;
      var dur=Math.max(100,Math.min(175,hyp(jx-sx,jy-sy)*0.4));
      WC.streak(sx,sy,jx,jy,WRGB[2],3.2,dur+60);
      WC.eject(sx,sy,'125,211,252',2);
      var bullet='<div style="width:15px;height:5px;margin:-2.5px 0 0 -7.5px;background:linear-gradient(90deg,#fff,'+col+');border-radius:3px;box-shadow:0 0 8px '+col+'"></div>';
      flyer(bullet,sx,sy,jx,jy,d2,dur,'cubic-bezier(.4,0,.7,1)',function(){
        coreFlash(jx,jy,col,28); bulletHole(jx,jy,col); shards(jx,jy,col,5,24,4);
        WC.burst(jx,jy,WRGB[2],6,4.2,0.06);
        if(idx===n-1){
          ring(bx,by,col,54,0,3); WC.flare(bx,by,WRGB[2],isCrit?56:42,300);
          notifyAliveHit(isCrit,col); popAt();
        }
      });
    }, idx*72); })(i); }
  }
  // 3 狙击: 猩红超音速精准光束 + 3道音爆圆锥环 + 爆头十字准星
  function fxSniper(sx,sy,bx,by,deg,col,isCrit,wb,popAt){
    muzzle(wb,col,'big');
    var ang=deg*Math.PI/180;
    WC.streak(sx,sy,bx,by,WRGB[3],6.0,280);
    for(var m=1;m<=3;m++){
      var f=m*0.24;
      WC.ring(sx+(bx-sx)*f, sy+(by-sy)*f, WRGB[3], 18+m*8, 2.4, 280+m*40, ang, 0.35, 1.0);
    }
    beam(sx,sy,bx,by,col,4,260,function(){
      coreFlash(bx,by,'#fff',58); coreFlash(bx,by,col,72);
      ring(bx,by,'#fff',60,0,4); ring(bx,by,col,88,80,3);
      crosshair(bx,by,col); shards(bx,by,col,isCrit?18:14,58,8);
      WC.flare(bx,by,WRGB[3],isCrit?76:58,360); WC.burst(bx,by,WRGB[3],isCrit?24:16,6.4,0.04);
      notifyAliveHit(isCrit,col); popAt();
    });
  }
  // 4 加特林: 炽金密集弹幕风暴(7-9发) + 连续抛壳火花
  function fxGatling(sx,sy,bx,by,deg,col,isCrit,wb,popAt){
    var n=isCrit?9:7;
    for(var i=0;i<n;i++){ (function(idx){ setTimeout(function(){
      muzzleCone(sx,sy,deg,col);
      var jx=bx+(Math.random()-0.5)*42, jy=by+(Math.random()-0.5)*42;
      var d2=Math.atan2(jy-sy,jx-sx)*180/Math.PI;
      var dur=Math.max(90,Math.min(160,hyp(jx-sx,jy-sy)*0.38));
      WC.streak(sx,sy,jx,jy,WRGB[4],3.0,dur+55);
      if(idx%2===0) WC.eject(sx,sy,'251,191,36',2);
      var bullet='<div style="width:13px;height:5px;margin:-2.5px 0 0 -6.5px;background:linear-gradient(90deg,#fff,'+col+');border-radius:3px;box-shadow:0 0 7px '+col+'"></div>';
      flyer(bullet,sx,sy,jx,jy,d2,dur,'cubic-bezier(.4,0,.7,1)',function(){
        coreFlash(jx,jy,col,24); bulletHole(jx,jy,col); shards(jx,jy,col,4,20,3);
        WC.burst(jx,jy,WRGB[4],5,4.6,0.08);
        if(idx===n-1){
          ring(bx,by,col,62,0,3); WC.flare(bx,by,WRGB[4],isCrit?62:48,320);
          notifyAliveHit(isCrit,col); popAt();
        }
      });
    }, idx*44); })(i); }
  }
  // 5 加农炮: 熔岩炮弹 + 烈焰曳光 + 多重火山冲击波大爆炸
  function fxCannon(sx,sy,bx,by,deg,col,isCrit,wb,popAt){
    muzzle(wb,col,'recoil');
    var dur=Math.max(240,Math.min(360,hyp(bx-sx,by-sy)*0.7));
    cannonTrail(sx,sy,bx,by,col,dur);
    WC.flare(sx,sy,WRGB[5],30,200);
    WC.streak(sx,sy,bx,by,WRGB[5],8.5,dur+90);
    var shell='<div style="width:25px;height:19px;margin:-9.5px 0 0 -12.5px;background:radial-gradient(circle at 40% 38%,#fff,'+col+' 48%,#7f1d1d 85%);border-radius:50%;box-shadow:0 0 16px '+col+',0 0 6px #fff"></div>';
    flyer(shell,sx,sy,bx,by,deg,dur,'cubic-bezier(.3,.1,.6,1)',function(){
      fireball(bx,by,col); coreFlash(bx,by,'#fff',62);
      ring(bx,by,col,74,0,4); ring(bx,by,col,102,90,3); ring(bx,by,'#fff',132,180,2);
      shards(bx,by,col,isCrit?22:18,72,9);
      WC.flare(bx,by,WRGB[5],isCrit?86:68,400);
      WC.ring(bx,by,'255,255,255',68,4.0,360); WC.ring(bx,by,WRGB[5],112,3.4,480);
      WC.burst(bx,by,WRGB[5],isCrit?30:22,6.8,0.09);
      notifyAliveHit(isCrit,col); popAt();
    });
  }
  // 6 光子炮: 量子充能环 + 双螺旋量子激光束 + 16射线棱镜超新星爆发
  function fxPhoton(sx,sy,bx,by,deg,col,isCrit,wb,popAt){
    muzzle(wb,col,'charge');
    WC.ring(sx,sy,WRGB[6],34,3.0,320);
    WC.helix(sx,sy,bx,by,WRGB[6],'56,189,248',isCrit?17:13,380);
    beam(sx,sy,bx,by,col,11,340,function(){
      coreFlash(bx,by,'#fff',68); coreFlash(bx,by,col,92);
      ring(bx,by,col,82,0,4); ring(bx,by,'#fff',112,90,3); ring(bx,by,col,142,180,2);
      rays(bx,by,col); shards(bx,by,col,isCrit?22:18,74,9); fireball(bx,by,col);
      WC.flare(bx,by,WRGB[6],isCrit?92:74,420);
      WC.ring(bx,by,'56,189,248',86,3.4,420); WC.ring(bx,by,WRGB[6],124,2.8,520);
      WC.burst(bx,by,WRGB[6],isCrit?26:18,7.0,0.03); WC.burst(bx,by,'56,189,248',12,5.8,0.02);
      notifyAliveHit(isCrit,col); popAt();
    });
  }

  var FX=[fxBow,fxPistol,fxMachineGun,fxSniper,fxGatling,fxCannon,fxPhoton];

  window.HansenWeaponFx = function(weaponLvl, bossEl, dmg, isCrit){
    try{
      if(!bossEl) return;
      try{bossEl=(bossEl.querySelector&&bossEl.querySelector('svg,img'))||bossEl;}catch(e){} /* 🔴v859 量视觉盒: 外层div是230布局盒·svg才是真可见体(v857恒定盒) */
      var lvl=Math.max(0,Math.min(6,weaponLvl|0));
      var col=WCOLOR[lvl];
      var br=bossEl.getBoundingClientRect();
      var bx=br.left+br.width*0.5, by=br.top+br.height*0.42;
      var wb=document.getElementById('heroWeaponBox');
      var sx,sy;
      if(wb && wb.getBoundingClientRect().width>0){
        var wr=wb.getBoundingClientRect();
        sx=wr.left+wr.width*0.5; sy=wr.top+wr.height*0.5;
      } else { sx=bx; sy=by+220; wb=null; }
      var deg=Math.atan2(by-sy,bx-sx)*180/Math.PI;
      var popAt=function(){ popDamage(bx, by-br.height*0.30, dmg, isCrit, col); };
      (FX[lvl]||fxBow)(sx,sy,bx,by,deg,col,isCrit,wb,popAt);
    }catch(e){}
  };
})();
