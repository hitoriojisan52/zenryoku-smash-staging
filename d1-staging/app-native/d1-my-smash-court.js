/* Original articulated 3D geometry projected onto Canvas2D. No external
 * assets, network, WebGL, sound or persistent state. World units are metres. */
(function(w){
 'use strict';
 const V=(x,y,z)=>[x,y,z],add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,n)=>a.map(x=>x*n),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>V(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]),norm=a=>mul(a,1/(Math.hypot(...a)||1)),mix=(a,b,t)=>add(a,mul(sub(b,a),t)),clamp=t=>Math.max(0,Math.min(1,t)),ease=t=>{t=clamp(t);return t*t*(3-2*t);};
 const shots=Object.freeze({
 N:Object.freeze({name:'ドロップ',color:'#e6f3ff',jump:0,wind:290,flight:1050,land:V(.7,.08,-1.05),descent:3.8,follow:.48,cut:0}),
 R:Object.freeze({name:'カットドロップ',color:'#56c4ff',jump:0,wind:330,flight:1050,land:V(-2.5,.08,-1.4),descent:2.9,follow:.68,cut:1}),
 SR:Object.freeze({name:'スマッシュ',color:'#c99aff',jump:0,wind:250,flight:430,land:V(1.65,.08,-4.1),descent:1.25,follow:1,cut:0}),
 UR:Object.freeze({name:'ジャンプスマッシュ',color:'#ffce5b',jump:.63,wind:480,flight:390,land:V(-1.45,.08,-4.65),descent:1.05,follow:1,cut:0}),
 LR:Object.freeze({name:'スーパージャンプスマッシュ',color:'#fff0b5',jump:1.08,wind:670,flight:340,land:V(.25,.08,-5.6),descent:1,follow:1,cut:0})});
 const LOB=1800,RECOVERY=850;
 const origin=V(0,0,3.6),opponent=V(-.8,0,-4.5);
 function lob(t){t=clamp(t);return V(-.42+1.12*t,2.12+1.55*t+3.7*Math.sin(Math.PI*t),-4.05+7.5*t);}
 const waiting=lob(1);
 // The contact point is derived from the raised racket, not an arbitrary sprite.
 function contact(s){return V(.70,2.61+s.jump,3.45);}
 function ballAt(s,ms){const t=clamp(ms/s.flight),p=mix(contact(s),s.land,t);p[1]=contact(s)[1]+(s.land[1]-contact(s)[1])*Math.pow(t,s.descent);if(s.cut)p[0]+=.55*Math.sin(Math.PI*t);return p;}
 function duration(r){const s=shots[r];return s?s.wind+Math.max(s.flight,RECOVERY)+420:0;}
 function pose(root,{swing=0,ready=0,jump=0,cut=0,op=false}={}){
  const p=(x,y,z)=>add(root,V(x,y+jump,z)),r=ease(ready),f=ease(swing),twist=.17*f,sign=op?-1:1;
  const hip=p(0,.91,0),chest=p(.04*f,1.36,-.12*f*sign),neck=p(.04*f,1.52,-.12*f*sign),head=p(.04*f,1.68,-.12*f*sign);
  const rs=p(.25,1.40,.05*(1-f)*sign),ls=p(-.25,1.40,-.06*(1-f)*sign);
  const elbow=p(.38+.14*r-.16*f,1.20+.50*r+.01*f,(.16+.14*r-.56*f)*sign);
  const hand=p(.44+.13*r-.48*f,1.01+.94*r-.55*f,(.02+.17*r-.50*f)*sign);
  const lEl=p(-.43,1.15+.22*r-.16*f,-.15*sign),lHand=p(-.55,1.02+.48*r-.22*f,-.32*sign);
  const bend=Math.min(.22,jump*.25),lh=p(-.15,.89,0),rh=p(.15,.89,0),lk=p(-.24,.48+bend,.10*sign),rk=p(.25,.50+bend,-.11*sign);
  const lf=p(-.32,.07+bend*.6,(.23+bend)*sign),rf=p(.33,.07+bend*.4,(-.13+bend)*sign);
  const joints={hip,chest,neck,head,rs,ls,elbow,hand,lEl,lHand,lh,rh,lk,rk,lf,rf};
  const dir=norm(V(.23-.60*f-.23*cut*f,.83-1.35*f,(-.29-.48*f)*sign)),racket=add(hand,mul(dir,.66));
  return {joints,dir,racket,root,twist};
 }
 function sample(r,phase,ms){
  const s=shots[r]||shots.N;
  if(phase==='lob'||phase==='waiting'){
   const t=phase==='waiting'?1:clamp(ms/LOB),opSwing=ease(t*6);
   return {player:pose(origin,{ready:ease(t*1.6)}),other:pose(opponent,{ready:1,swing:opSwing,op:true}),shuttle:lob(t),impact:0,landed:false,color:'#b8d9f4',shot:'',hit:false,trail:[]};
  }
  const pre=clamp(ms/s.wind),after=Math.max(0,ms-s.wind),swing=ms<s.wind?0:s.follow*ease(after/(s.jump?300:420)),jump=ms<s.wind?s.jump*Math.sin(pre*Math.PI/2):s.jump*Math.max(0,Math.cos(Math.PI/2*clamp(after/RECOVERY)));
  const player=pose(origin,{ready:1,swing,jump,cut:s.cut}),target=contact(s),hit=ms>=s.wind;
  // Align racket head at contact; smooth transition into follow-through.
  const snap=ms<s.wind?ease(pre):1-ease(after/160);
  player.racket=mix(player.racket,target,snap);player.dir=norm(sub(player.racket,player.joints.hand));
  const shuttle=hit?ballAt(s,after):mix(waiting,target,ease(pre));
  const trail=hit?Array.from({length:10},(_,i)=>ballAt(s,Math.max(0,after-i*28))):[];
  return {player,other:pose(opponent,{ready:.25,swing:.25,op:true}),shuttle,impact:hit?Math.max(0,1-after/480):0,landed:after>=s.flight,color:s.color,shot:s.name,hit,trail,target,land:s.land};
 }
 function renderer(canvas){
  const ctx=canvas?.getContext?.('2d');if(!ctx)return null;
  const W=540,H=620;canvas.width=W;canvas.height=H;
  function paint(scene,rarity='N'){
   const eye=V(6.2,4.5,11.8),focus=V(0,1.1,-.35),forward=norm(sub(focus,eye)),right=norm(cross(forward,V(0,1,0))),up=cross(right,forward);
   function project(a){const d=sub(a,eye),z=Math.max(.15,dot(d,forward)),scale=610/z;return {x:W*.5+dot(d,right)*scale,y:H*.53-dot(d,up)*scale,s:scale,z};}
   const line=(a,b,color,width=1)=>{a=project(a);b=project(b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();};
   const poly=(pts,fill,stroke)=>{ctx.beginPath();pts.map(project).forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}};
   const sphere=(p,r,colors)=>{p=project(p);const n=Math.max(1,r*p.s),g=ctx.createRadialGradient(p.x-n*.3,p.y-n*.45,n*.04,p.x,p.y,n);g.addColorStop(0,colors[0]);g.addColorStop(.55,colors[1]);g.addColorStop(1,colors[2]);ctx.fillStyle=g;ctx.beginPath();ctx.arc(p.x,p.y,n,0,Math.PI*2);ctx.fill();};
   const capsule=(a,b,r,colors)=>{a=project(a);b=project(b);const n=Math.max(2,r*(a.s+b.s)/2),dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,g=ctx.createLinearGradient(a.x-dy/d*n,a.y+dx/d*n,a.x+dy/d*n,a.y-dx/d*n);g.addColorStop(0,colors[2]);g.addColorStop(.4,colors[0]);g.addColorStop(.7,colors[1]);g.addColorStop(1,colors[2]);ctx.strokeStyle=g;ctx.lineWidth=n*2;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();};
   const bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#071222');bg.addColorStop(.55,'#1b3148');bg.addColorStop(1,'#060c17');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
   // Stadium architecture and light banks.
   for(let i=0;i<7;i++){const x=35+i*78;ctx.fillStyle='#b1d5ff22';ctx.fillRect(x,32,46,3);ctx.fillStyle='#c4e4ff';ctx.fillRect(x,32,29,2);}
   poly([V(-4,0,-7.4),V(4,0,-7.4),V(4,0,7.4),V(-4,0,7.4)],'#0a2f38');
   poly([V(-3.05,.015,-6.7),V(3.05,.015,-6.7),V(3.05,.015,6.7),V(-3.05,.015,6.7)],'#14716e');
   for(const x of [-3.05,-2.59,0,2.59,3.05])line(V(x,.025,-6.7),V(x,.025,6.7),'#d5f1e7',1.4);
   for(const z of [-6.7,-5.94,-1.98,1.98,5.94,6.7])line(V(-3.05,.026,z),V(3.05,.026,z),'#d5f1e7',1.4);
   function net(){for(let x=-3.05;x<=3.08;x+=.19)line(V(x,.76,0),V(x,1.54,0),'#cde1e748',.8);for(let y=.76;y<=1.55;y+=.13)line(V(-3.05,y,0),V(3.05,y,0),'#cde1e748',.8);line(V(-3.12,0,0),V(-3.12,1.55,0),'#b4c8df',3);line(V(3.12,0,0),V(3.12,1.55,0),'#b4c8df',3);line(V(-3.12,1.55,0),V(3.12,1.55,0),'#f4faff',2.5);}
   function mannequin(model,far){const j=model.joints,palette=far?['#dde5ef','#8fa6be','#3b536b']:['#f7fbff','#b1c6df','#4b6385'],joint=far?['#bcd0de','#708aa5','#32465d']:['#d7e6f5','#7899be','#304968'];
    const shadow=project(model.root);ctx.fillStyle='#04152188';ctx.beginPath();ctx.ellipse(shadow.x,shadow.y,shadow.s*.55,shadow.s*.20,0,0,Math.PI*2);ctx.fill();
    const limbs=[[j.lh,j.lk,.113],[j.lk,j.lf,.085],[j.rh,j.rk,.113],[j.rk,j.rf,.085],[j.hip,j.chest,.205],[j.ls,j.lEl,.085],[j.lEl,j.lHand,.065],[j.rs,j.elbow,.091],[j.elbow,j.hand,.067],[j.neck,j.head,.068]].sort((a,b)=>project(mix(b[0],b[1],.5)).z-project(mix(a[0],a[1],.5)).z);
    for(const [a,b,r] of limbs)capsule(a,b,r,palette);
    for(const k of ['lh','rh','lk','rk','ls','rs','lEl','elbow','lHand','hand'])sphere(j[k],k==='hand'||k==='lHand'?.075:.09,joint);
    sphere(j.head,.145,palette);capsule(j.lf,add(j.lf,V(0,0,far?.13:-.13)),.08,joint);capsule(j.rf,add(j.rf,V(0,0,far?.13:-.13)),.08,joint);
    const d=model.dir,center=model.racket,shaft=add(j.hand,mul(sub(center,j.hand),.62));line(j.hand,shaft,'#d8e8f7',2.2);
    const axis=norm(cross(d,V(0,0,1))),minor=Math.hypot(...axis)>.01?axis:V(1,0,0),major=d,points=Array.from({length:25},(_,i)=>add(center,add(mul(minor,.105*Math.cos(i/24*Math.PI*2)),mul(major,.15*Math.sin(i/24*Math.PI*2)))));
    for(let i=0;i<24;i++)line(points[i],points[i+1],'#d6edff',2);
    for(let n=-2;n<=2;n++){const u=n/3,k=Math.sqrt(1-u*u);line(add(center,add(mul(minor,u*.105),mul(major,-k*.15))),add(center,add(mul(minor,u*.105),mul(major,k*.15))),'#95d0e4aa',.8);line(add(center,add(mul(major,u*.15),mul(minor,-k*.105))),add(center,add(mul(major,u*.15),mul(minor,k*.105))),'#95d0e4aa',.8);}
   }
   mannequin(scene.other,true);net();mannequin(scene.player,false);
   for(let i=scene.trail.length-1;i>0;i--)line(scene.trail[i],scene.trail[i-1],scene.color,Math.max(1,5-i*.4));
   if(scene.impact>0){const p=project(scene.target),radius=(1-scene.impact)*95+10;ctx.strokeStyle=scene.color;ctx.globalAlpha=scene.impact;ctx.lineWidth=3;ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.stroke();if(rarity==='UR'||rarity==='LR'){for(let i=0;i<12;i++){const a=i*Math.PI/6;ctx.strokeStyle=rarity==='LR'?'hsl('+(i*30)+',90%,75%)':scene.color;ctx.beginPath();ctx.moveTo(p.x+radius*.4*Math.cos(a),p.y+radius*.4*Math.sin(a));ctx.lineTo(p.x+radius*1.3*Math.cos(a),p.y+radius*1.3*Math.sin(a));ctx.stroke();}}ctx.globalAlpha=1;}
   if(scene.landed){const p=project(scene.land);ctx.strokeStyle=scene.color;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(p.x,p.y,20,8,0,0,Math.PI*2);ctx.stroke();}
   const direction=scene.hit?norm(sub(scene.land,scene.shuttle)):V(.12,-.4,.6),tip=scene.shuttle,tail=add(tip,mul(direction,-.16));const u=norm(cross(direction,V(0,1,0))),v=norm(cross(direction,u));poly([tip,add(tail,mul(u,.085)),add(tail,mul(v,.085)),add(tail,mul(u,-.085)),add(tail,mul(v,-.085))],'#f1fbff','#8fb4c4');sphere(tip,.038,['#ffffff','#e7f2f8','#93a4b5']);
   ctx.fillStyle='#d6e5f6';ctx.font='bold 12px sans-serif';ctx.fillText('ZENRYOKU  /  BADMINTON',18,22);
   if(scene.hit){ctx.fillStyle=scene.color;ctx.font='bold 25px sans-serif';ctx.textAlign='center';ctx.fillText(scene.shot,W/2,H-28);ctx.textAlign='start';}
  }
  return paint;
 }
 function create(canvas){
  let paint;try{paint=renderer(canvas);}catch{return null;}if(!paint||typeof w.requestAnimationFrame!=='function'||typeof w.cancelAnimationFrame!=='function')return null;
  let handle=null,generation=0;
  function stop(){generation++;if(handle!==null){w.cancelAnimationFrame(handle);handle=null;}}
  function run(r,phase,length,done){stop();const g=generation;let start=null;
   function tick(ts){if(g!==generation)return;if(start===null)start=ts;const ms=Math.min(length,Math.max(0,ts-start));try{paint(sample(r,phase,ms),r);}catch{stop();done?.(false);return;}if(ms>=length){handle=null;done?.(true);}else handle=w.requestAnimationFrame(tick);}
   handle=w.requestAnimationFrame(tick);
  }
  function still(r,phase,ms){stop();try{paint(sample(r,phase,ms),r);return true;}catch{return false;}}
  return {run,still,stop};
 }
 w.SMD1MySmashCourt=Object.freeze({create,sample,duration,LOB,shots});
})(window);
