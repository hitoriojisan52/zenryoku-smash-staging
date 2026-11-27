'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
module.exports=async function(assets){
 const callbacks=new Map();let next=0;const w={requestAnimationFrame:f=>{callbacks.set(++next,f);return next;},cancelAnimationFrame:id=>callbacks.delete(id)};
 vm.runInNewContext(assets['d1-my-smash-court.js'],{window:w});const api=w.SMD1MySmashCourt;
 const names=['ドロップ','カットドロップ','スマッシュ','ジャンプスマッシュ','スーパージャンプスマッシュ'];const rarities=['N','R','SR','UR','LR'];
 assert.deepEqual(rarities.map(r=>api.shots[r].name),names);
 // Keep the effect clock independent of the frozen physical pose.
 for(const r of ['UR','LR']){
  const s=api.shots[r],total=api.cinematicDuration(r),start=total*(r==='LR'?.29:.36),n=r==='LR'?3:1;
  for(let v=0;v<n;v++)for(let ms=1;ms<800;ms+=17){
   const frame=api.cinematicFrame(r,start+v*800+ms,total),scene=api.sample(r,'shot',frame.time);
   assert.equal(frame.time,s.wind);assert.equal(frame.view,v);assert.equal(api.bodyAura(r,'shot',frame.time,scene),1,'player aura during every freeze view');
  }
  assert.equal(api.bodyAura(r,'shot',s.wind-1,api.sample(r,'shot',s.wind-1)),1);
  assert.ok(api.bodyAura(r,'shot',s.wind+100,api.sample(r,'shot',s.wind+100))>.5);
  assert.equal(api.bodyAura(r,'shot',s.wind+s.flight*.92,api.sample(r,'shot',s.wind+s.flight*.92)),1);
  assert.ok(api.bodyAura(r,'shot',s.wind+s.flight,api.sample(r,'shot',s.wind+s.flight))>.7);
  const fadeEnd=s.wind+s.flight*.92+Math.max(180,s.flight*.26)+1;
  assert.equal(api.bodyAura(r,'shot',fadeEnd,api.sample(r,'shot',fadeEnd)),0);
  if(r==='LR'){
   const scene=api.sample(r,'shot',s.wind),v1=api.camera(r,'shot',s.wind,scene,1),v2=api.camera(r,'shot',s.wind,scene,2);
   assert.ok(v1.eye[2]<scene.player.root[2]-4&&v2.eye[0]>scene.player.root[0]+3,'front then side');
  }
 }
 // v15: actual swing sparks advance even though the contact pose is frozen.
 for(const r of rarities){
  const s=api.shots[r],waiting=api.sample(r,'waiting',0).other,hit=api.sample(r,'shot',s.wind);
  assert.ok(waiting.joints.elbow[1]<waiting.joints.rs[1]&&waiting.joints.lEl[1]<waiting.joints.ls[1]);
  for(const t of [0,900,1800])assert.deepEqual(api.sample(r,'lob',t).other,waiting);
  assert.deepEqual(hit.other,waiting);
  const a=api.swingSparks(r,hit,s.wind,1800),b=api.swingSparks(r,hit,s.wind,2000);
  assert.ok(a.length>0&&a.every(x=>x.size>0));assert.notDeepEqual(a,b);
 }
 assert.deepEqual(rarities.map(r=>api.shots[r].color),['#ffffff','#56c4ff','#ff4747','#ffce5b','#fff5d5']);
 // v16: the entire body aura is continuous at tap and moves at all freeze views.
 for(const r of rarities){
  const s=api.shots[r],waiting=api.sample(r,'waiting',0),initial=api.sample(r,'shot',0);
  assert.deepEqual(api.bodyEnergyFrame(r,'waiting',0,waiting,api.LOB),api.bodyEnergyFrame(r,'shot',0,initial,api.LOB));
  assert.equal(api.auraMix(r,'shot',0),0);assert.equal(api.auraMix(r,'shot',s.wind),1);
  const hit=api.sample(r,'shot',s.wind),a=api.bodyEnergyFrame(r,'shot',s.wind,hit,2000),b=api.bodyEnergyFrame(r,'shot',s.wind,hit,2100);
  assert.equal(a.arcs.length,3);assert.equal(a.sparks.length,64);assert.notDeepEqual(a.arcs,b.arcs);assert.notDeepEqual(a.sparks,b.sparks);
 }
 for(const r of ['UR','LR']){
  const s=api.shots[r],total=api.cinematicDuration(r),start=total*(r==='LR'?.29:.36),end=start+(r==='LR'?2400:800);
  for(let ms=start+1;ms<end;ms+=17){const f=api.cinematicFrame(r,ms,total),fx=api.bodyEnergyFrame(r,'shot',f.time,api.sample(r,'shot',f.time),ms);assert.equal(f.time,s.wind);assert.equal(fx.arcs.length,3);assert.equal(fx.sparks.length,64);}
 }
 // v18: body fireworks remain visible from every frozen contact camera.
 for(const r of rarities){
  const s=api.shots[r],hit=api.sample(r,'shot',s.wind);
  assert.equal(api.bodyFireworksFrame(r,'shot',0,api.sample(r,'shot',0),0).length,0);
  assert.notDeepEqual(api.bodyFireworksFrame(r,'shot',s.wind,hit,2000),api.bodyFireworksFrame(r,'shot',s.wind,hit,2100));
  assert.ok(api.bodyFireworksFrame(r,'shot',s.wind+s.flight,api.sample(r,'shot',s.wind+s.flight),3000).length>0);
  if(r==='UR'||r==='LR'){
   const T=api.cinematicDuration(r),start=T*(r==='LR'?.29:.36);
   const sub=(a,b)=>a.map((x,i)=>x-b[i]),unit=a=>a.map(x=>x/Math.hypot(...a)),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
   for(let v=0;v<(r==='LR'?3:1);v++)for(let ms=1;ms<800;ms+=23){
    const fr=api.cinematicFrame(r,start+v*800+ms,T),sc=api.sample(r,'shot',fr.time),cam=api.camera(r,'shot',fr.time,sc,fr.view),f=unit(sub(cam.focus,cam.eye)),right=unit(cross(f,[0,1,0])),up=cross(right,f);
    const sparks=api.bodyFireworksFrame(r,'shot',fr.time,sc,start+v*800+ms+api.LOB);
    assert.equal(sparks.length,r==='LR'?120:90);
    const visible=sparks.filter(x=>{const d=sub(x.p,cam.eye),z=dot(d,f);return z>.55&&Math.abs(dot(d,up)*cam.zoom*1.52/z)<.95&&Math.abs(dot(d,right)*cam.zoom*1.52/z/(540/620))<.95&&x.alpha>.4;});
    assert.ok(visible.length>=20,'bright body fireworks in each hold');
   }
  }
 }
 assert.equal(api.shots.SR.flight,360);
 const before=api.sample('N','waiting',0);for(const r of rarities){const s=api.shots[r],hit=api.sample(r,'shot',s.wind),end=api.sample(r,'shot',api.duration(r));assert.equal(hit.hit,true);assert.deepEqual(hit.shuttle,hit.target);assert.deepEqual(hit.player.racket,hit.target);assert.equal(end.landed,true);assert.equal(end.shot,s.name);const netTime=s.wind+s.flight*hit.target[2]/(hit.target[2]-s.land[2]);assert.ok(api.sample(r,'shot',netTime).shuttle[1]>1.55,'shot must clear net: '+r);assert.deepEqual(api.sample(r,'waiting',0).shuttle,before.shuttle);for(const ms of [0,s.wind/2,s.wind,s.wind+70,api.duration(r)]){const p=api.sample(r,'shot',ms);assert.ok(p.shuttle.every(Number.isFinite));assert.ok(Object.values(p.player.joints).every(v=>v.every(Number.isFinite)));}}
 for(const r of rarities){const total=api.cinematicDuration(r);let prev=-1;for(let i=0;i<=100;i++){const at=api.logicalTime(r,total*i/100,total);assert.ok(at>=prev-1e-7);prev=at;const scene=api.sample(r,'shot',at),cam=api.camera(r,'shot',at,scene);assert.ok([...cam.eye,...cam.focus,cam.zoom].every(Number.isFinite));}assert.ok(Math.abs(prev-api.duration(r))<1e-6);}
 assert.ok(api.cinematicDuration('LR')>api.cinematicDuration('UR'));
 for(const r of rarities){const s=api.shots[r];for(const ms of [0,s.wind*.5,s.wind,s.wind+120,s.wind+500]){const model=api.sample(r,'shot',ms).player,j=model.joints,dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));assert.ok(Math.abs(dist(j.rs,j.elbow)-.34)<.002);assert.ok(Math.abs(dist(j.elbow,j.hand)-.32)<.002);assert.ok(Math.abs(dist(j.hand,model.racket)-.66)<.012);}}
 // The new skeletal surfaces use these actual joint positions, not independent
 // decorative primitive transforms. Verify planted feet, fixed leg lengths,
 // common pre-tap pose and no contact-frame teleport across all five shots.
 const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
 for(const r of rarities){
  const s=api.shots[r];
  assert.deepEqual(api.sample(r,'waiting',0).player,before.player);
  assert.deepEqual(api.sample(r,'lob',api.LOB).player,before.player);
  assert.deepEqual(api.sample(r,'shot',0).player,before.player);
  const initial=api.sample(r,'lob',0).player;
  assert.ok(Math.abs(initial.joints.rf[2]-initial.joints.lf[2])<.001);
  assert.ok(Math.abs(before.player.twist)>1.1&&Math.abs(initial.twist)<.001);
  const sub3=(a,b)=>a.map((x,i)=>x-b[i]),unit=a=>a.map(x=>x/Math.hypot(...a)),dot3=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
  for(let t=0;t<=api.LOB;t+=20){
   const p=api.sample(r,'lob',t).player,j=p.joints;
   assert.ok(j.elbow[1]<=j.rs[1]);
   assert.ok(j.elbow[1]<=j.rs[1]+1e-8,'shoulder height');
   const angle=Math.acos(Math.max(-1,Math.min(1,dot3(unit(sub3(j.rs,j.elbow)),unit(sub3(j.hand,j.elbow))))))*180/Math.PI;
   assert.ok(angle>=40&&angle<=95,'progressive elbow bend');
   assert.ok(dot3(unit(sub3(j.hand,j.elbow)),p.dir)>1-1e-6,'straight ready racket');
  }
  const bj=before.player.joints,ear=[bj.head[0]+.14,bj.head[1],bj.head[2]];
  assert.ok(distance(bj.hand,ear)<.20,'right hand near ear');
  assert.ok(bj.elbow[2]-bj.rs[2]>.12,'elbow pulled backward');
  assert.ok(bj.hand[1]>bj.rs[1]&&before.player.racket[1]>bj.hand[1],'hand and racket raised');
  assert.ok(Math.abs(Math.acos(dot3(unit(sub3(bj.rs,bj.elbow)),unit(sub3(bj.hand,bj.elbow))))*180/Math.PI-45)<2,'ready elbow angle');
  for(let t=0;t<=s.wind+s.flight;t+=8){
   const m=api.sample(r,'shot',t).player,j=m.joints;
   assert.ok(j.elbow[1]<=j.rs[1]+1e-8,'elbow below shoulder '+r);
   if(m.stage<=.66)assert.ok(dot3(unit(sub3(j.hand,j.elbow)),m.dir)>1-1e-6,'straight preparation '+r);
   for(const [a,b,len] of [['lh','lk',.445],['lk','lf',.425],['rh','rk',.445],['rk','rf',.425]])assert.ok(Math.abs(distance(j[a],j[b])-len)<.002,'leg length '+r+' '+t);
   if(!s.jump)for(const foot of [j.lf,j.rf])assert.ok(Math.abs(foot[1]-.075)<.045,'planted foot '+r+' '+t);
  }
  const impact=api.sample(r,'shot',s.wind),near=api.sample(r,'shot',s.wind-1),after=api.sample(r,'shot',s.wind+1);
  assert.ok(distance(near.player.racket,impact.player.racket)<.06,'racket approach '+r);
  assert.ok(distance(after.player.racket,impact.player.racket)<.06,'racket follow through '+r);
  const land=api.sample(r,'shot',s.wind+s.flight);
  const beforeLand=api.sample(r,'shot',s.wind+s.flight-1);
  assert.deepEqual(land.other.root,beforeLand.other.root,'opponent stationary until landing');
  const final=api.sample(r,'shot',api.duration(r));
  if(['SR','UR','LR'].includes(r))assert.ok(Math.abs(final.other.root[0])>3.05||Math.abs(final.other.root[2])>6.7,'opponent outside court');
  assert.ok(distance(final.player.joints.hand,final.player.joints.lh)<.25,'left waist finish');
  for(const foot of [land.player.joints.lf,land.player.joints.rf])assert.ok(foot[1]<.14,'settled by shuttle landing '+r);
 }
 // Verify actual posed joints: bow stance, leading left hand, shoulder
 // reversal, scissor foot switch, and cross-body follow-through.
 for(const r of ['SR','UR','LR']){
  const s=api.shots[r],bow=api.sample(r,'waiting',0).player.joints,hit=api.sample(r,'shot',s.wind).player.joints,land=api.sample(r,'shot',s.wind+s.flight).player.joints;
  assert.ok(bow.rs[2]>bow.ls[2]+.15,'side-on bow '+r);
  assert.ok(bow.lHand[1]>bow.ls[1]+.22,'non-racket arm sights shuttle '+r);
  assert.ok(hit.rs[2]<hit.ls[2],'shoulder turns through hit '+r);
  assert.ok(bow.rf[2]>bow.lf[2]&&land.rf[2]<land.lf[2],'scissor foot switch '+r);
  // Through the foot switch the body is still in the portrait frame.
  const viewAt=s.wind+s.flight*.42,scene=api.sample(r,'shot',viewAt),cam=api.camera(r,'shot',viewAt,scene);
  const sub=(a,b)=>a.map((x,i)=>x-b[i]),norm=a=>a.map(x=>x/Math.hypot(...a)),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const forward=norm(sub(cam.focus,cam.eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward);
  for(const p of r==='SR'?[scene.player.joints.lf,scene.player.joints.rf,scene.player.joints.head]:[scene.shuttle]){
   const d=sub(p,cam.eye),z=dot(d,forward);
   assert.ok(z>0&&Math.abs(dot(d,up)*cam.zoom*1.52/z)<.95&&Math.abs(dot(d,right)*cam.zoom*1.52/z/(540/620))<.95,'whole body at switch '+r);
  }
  const finish=api.sample(r,'shot',s.wind+s.flight*.80).player;
  assert.ok(finish.racket[1]<api.sample(r,'shot',s.wind).player.racket[1]-.50,'low follow through '+r);
 }
 // Freeze the same contact pose while the presentation camera changes.
 for(const r of ['UR','LR']){
  const s=api.shots[r],total=api.cinematicDuration(r),views=new Set(),start=r==='LR'?.29:.36,hold=(r==='LR'?2400:800)/total,flight=r==='LR'?.08:.14;
  const base=api.sample(r,'shot',s.wind);
  for(let i=0;i<30;i++){
   const frame=api.cinematicFrame(r,total*(start+hold*(i+.5)/30),total);
   assert.equal(frame.time,s.wind);views.add(frame.view);
   const scene=api.sample(r,'shot',frame.time);assert.deepEqual(scene.player,base.player);assert.deepEqual(scene.shuttle,base.shuttle);
   const cam=api.camera(r,'shot',frame.time,scene,frame.view);
   assert.ok([...cam.eye,...cam.focus,cam.zoom].every(Number.isFinite));
  }
  assert.deepEqual([...views],r==='LR'?[0,1,2]:[0]);
  for(let i=0;i<=100;i++){
   const frame=api.cinematicFrame(r,total*(start+hold+flight*i/100)+.000001,total),scene=api.sample(r,'shot',frame.time),cam=api.camera(r,'shot',frame.time,scene,frame.view);
   assert.equal(frame.view,3);assert.ok(cam.eye[2]<0,'receiver side');
   const sub=(a,b)=>a.map((x,i)=>x-b[i]),unit=a=>a.map(x=>x/Math.hypot(...a)),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
   const f=unit(sub(cam.focus,cam.eye)),right=unit(cross(f,[0,1,0])),up=cross(right,f),d=sub(scene.shuttle,cam.eye),z=dot(d,f);
   assert.ok(z>0&&Math.abs(dot(d,up)*cam.zoom*1.52/z)<.90&&Math.abs(dot(d,right)*cam.zoom*1.52/z/(540/620))<.90,'tracked shuttle in frame');
  }
 }
 assert.ok(api.shots.LR.jump>api.shots.UR.jump&&api.shots.UR.jump>api.shots.SR.jump);assert.ok(api.shots.N.flight>api.shots.SR.flight&&api.shots.R.land[0]<api.shots.N.land[0]);
 const titles=[];const gradient={addColorStop(){}};const ctx=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,fillText:(...a)=>titles.push(a)},{get:(o,k)=>o[k]??(()=>{})});const canvas={getContext:()=>ctx};const court=api.create(canvas);assert.ok(court);assert.ok(court.still('N','waiting',0));
 for(const [i,r] of rarities.entries()){titles.length=0;assert.ok(court.still(r,'shot',api.shots[r].wind));assert.ok(titles.some(a=>a[0]===['DROP','CUT DROP','SMASH','JUMP SMASH','SUPER JUMP SMASH'][i]&&a[2]>500),'English lower title '+r);}
 let completed=0;court.run('LR','shot',api.duration('LR'),ok=>{assert.equal(ok,true);completed++;});const frame=t=>{const [id,f]=callbacks.entries().next().value;callbacks.delete(id);f(t);};frame(0);frame(500);frame(4000);assert.equal(completed,1);assert.equal(callbacks.size,0);
 let landed=0;court.run('N','shot',api.duration('N'),()=>{throw Error('must land first');},()=>landed++);frame(0);frame(api.shots.N.wind+api.shots.N.flight-1);assert.equal(landed,0);frame(api.shots.N.wind+api.shots.N.flight);assert.equal(landed,0);frame(api.duration('N')-1);assert.equal(landed,0);frame(api.duration('N'));assert.equal(landed,1);assert.equal(callbacks.size,0);
 court.run('N','lob',api.LOB,()=>completed++);court.stop();assert.equal(callbacks.size,0);assert.equal(completed,1);
 // State integration: no shot before lob end + tap, explicit skip, no redraw.
 const elem=()=>({hidden:false,disabled:false,value:'',textContent:'',children:[],handlers:{},open:false,setAttribute(n,v){this[n]=v;},addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},showModal(){this.open=true;},close(){this.open=false;}});
 const nodes={};for(const m of assets['my-smash-gacha.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();nodes.smashRevealCourt.getContext=()=>ctx;let timers=new Map(),seq=0,calls=0;
 w.setTimeout=(f,ms)=>{timers.set(++seq,f);return seq;};w.clearTimeout=id=>timers.delete(id);w.matchMedia=()=>({matches:false});
 vm.runInNewContext(assets['d1-my-smash-reveal.js'],{window:w,document:{body:{dataset:{smashAdmin:'true',smashWrite:'false'}},getElementById:id=>nodes[id],createElement:elem}});
 const reveal=w.SMD1MySmashReveal.create({call:async()=>{calls++;},changed(){}});reveal.controls(false);
 nodes.smashRevealDemoRarity.value='UR';nodes.smashRevealDemoPlay.handlers.click();assert.equal(nodes.smashRevealTap.hidden,true);assert.equal(nodes.smashRevealLobStatus.hidden,false);nodes.smashRevealTap.handlers.click();assert.equal(nodes.smashRevealResult.hidden,true);
 frame(0);frame(1800);assert.equal(nodes.smashRevealTap.hidden,false);assert.equal(callbacks.size,0);nodes.smashRevealTap.handlers.click();assert.equal(nodes.smashRevealTap.hidden,true);assert.equal(callbacks.size,1);nodes.smashRevealTap.handlers.click();assert.equal(callbacks.size,1);
 frame(1900);frame(5000);assert.equal(nodes.smashRevealResult.hidden,false);assert.equal(nodes.smashRevealRarity.textContent,'UR');assert.equal(timers.size,0);nodes.smashSkip.handlers.click();assert.equal(reveal.active(),false);
 nodes.smashRevealDemoPlay.handlers.click();nodes.smashSkip.handlers.click();assert.equal(nodes.smashRevealResult.hidden,false);assert.equal(callbacks.size,0);assert.equal(calls,0);reveal.clear();
 console.log('My Smash 3D court: 5 shot trajectories/contact/jump, projected geometry, lob/tap/follow-through, skip/cancel, no network PASS (Canvas mock)');
};
