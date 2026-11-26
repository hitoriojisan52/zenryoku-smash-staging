/* Original procedural skeletal surfaces and WebGL2 court, with Canvas2D fallback. No external
 * assets, network, sound or persistent state. WebGL2 with Canvas2D fallback. World units are metres. */
(function(w){
 'use strict';
 // A-only generated asset: Mannequiny by GDQuest, Luciano Munoz and contributors,
 // CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
 // Original and modifications: scripts/build-my-smash-a-rig.py.
 /* A_RIG_DATA_BEGIN */ const RIG_DATA=null; /* A_RIG_DATA_END */
 const V=(x,y,z)=>[x,y,z],add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,n)=>a.map(x=>x*n),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>V(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]),norm=a=>mul(a,1/(Math.hypot(...a)||1)),mix=(a,b,t)=>add(a,mul(sub(b,a),t)),clamp=t=>Math.max(0,Math.min(1,t)),ease=t=>{t=clamp(t);return t*t*(3-2*t);};
 // Actual supplied mark, drawn only on the visible back of the uniform.
 const uniformLogo=typeof w.Image==='function'&&w.SMD1MySmashUniformLogo?new w.Image():null;
 if(uniformLogo)uniformLogo.src=w.SMD1MySmashUniformLogo;
 function backLogo(ctx,model,eye,project){
  if(!uniformLogo?.complete||!uniformLogo.naturalWidth)return;
  const j=model.joints,side=norm(sub(j.rs,j.ls)),up=norm(sub(j.chest,j.hip)),back=norm(cross(side,up)),center=add(mix(j.hip,j.chest,.67),mul(back,.162));
  if(dot(back,norm(sub(eye,center)))<.22)return;
  const p=project(add(add(center,mul(side,-.19)),mul(up,.064))),q=project(add(add(center,mul(side,.19)),mul(up,.064))),s=project(add(add(center,mul(side,-.19)),mul(up,-.064)));
  if(![p.x,p.y,q.x,q.y,s.x,s.y].every(Number.isFinite))return;
  ctx.save();ctx.transform(q.x-p.x,q.y-p.y,s.x-p.x,s.y-p.y,p.x,p.y);ctx.drawImage(uniformLogo,0,0,1,1);ctx.restore();
 }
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
 // Two-bone arm solve: preserve upper/forearm length while aiming the
 // racket; elbow bends toward its preferred pose rather than stretching.
 function arm(j,a,b,c,goal,l1,l2){
  const root=j[a],delta=sub(goal,root),raw=Math.hypot(...delta),d=norm(delta),len=Math.max(Math.abs(l1-l2)+.001,Math.min(l1+l2-.001,raw));
  const along=(l1*l1-l2*l2+len*len)/(2*len),h=Math.sqrt(Math.max(0,l1*l1-along*along));
  const hint=sub(j[b],root),side=sub(hint,mul(d,dot(hint,d))),bend=Math.hypot(...side)>.0001?norm(side):norm(cross(d,Math.abs(d[1])>.9?V(1,0,0):V(0,1,0)));
  j[b]=add(root,add(mul(d,along),mul(bend,h)));j[c]=add(root,mul(d,len));
 }
 function pose(root,{swing=0,ready=0,jump=0,cut=0,op=false,load=0,drive=0}={}){
  const p=(x,y,z)=>add(root,V(x,y+jump,z)),r=ease(ready),f=ease(swing),twist=.17*f,sign=op?-1:1;
  const hip=p(0,.91,0),chest=p(.04*f,1.36,-.12*f*sign),neck=p(.04*f,1.52,-.12*f*sign),head=p(.04*f,1.68,-.12*f*sign);
  const rs=p(.25,1.40,.05*(1-f)*sign),ls=p(-.25,1.40,-.06*(1-f)*sign);
  const elbow=p(.38+.14*r-.16*f,1.20+.50*r+.01*f,(.16+.14*r-.56*f)*sign);
  const hand=p(.44+.13*r-.48*f,1.01+.94*r-.55*f,(.02+.17*r-.50*f)*sign);
  const lEl=p(-.43,1.15+.22*r-.16*f,-.15*sign),lHand=p(-.55,1.02+.48*r-.22*f,-.32*sign);
  const bend=Math.min(.28,jump*.28),lh=p(-.15,.89,0),rh=p(.15,.89,0),lk=p(-.24,.48+bend,.10*sign),rk=p(.25,.50+bend,-.11*sign);
  const lf=p(-.25,.075+bend*.6,(.19+bend)*sign),rf=p(.25,.075+bend*.4,(-.13+bend)*sign);
  const joints={hip,chest,neck,head,rs,ls,elbow,hand,lEl,lHand,lh,rh,lk,rk,lf,rf};
  // The hips lead the shoulder rotation; bend knees on loading and landing.
  const yaw=sign*(-.50*load+.84*drive),hipYaw=yaw*.38,crouch=.15*load;
  function rotate(k,center,a){const q=sub(joints[k],center),cos=Math.cos(a),sin=Math.sin(a);joints[k]=add(center,V(q[0]*cos+q[2]*sin,q[1],q[2]*cos-q[0]*sin));}
  for(const k of ['chest','neck','head','rs','ls','elbow','hand','lEl','lHand']){rotate(k,hip,yaw);joints[k][1]-=crouch;}
  for(const k of ['hip','lh','rh','lk','rk']){rotate(k,hip,hipYaw);joints[k][1]-=crouch*(k==='lk'||k==='rk'?.55:1);}
  const dir=norm(V(.23-.60*f-.23*cut*f,.83-1.35*f,(-.29-.48*f)*sign));arm(joints,'rs','elbow','hand',joints.hand,.34,.31);arm(joints,'ls','lEl','lHand',joints.lHand,.32,.29);
  // Leg IK keeps feet planted during weight transfer; airborne feet tuck
  // with the root. The knee hints preserve forward flexion.
  arm(joints,'lh','lk','lf',joints.lf,.445,.425);
  arm(joints,'rh','rk','rf',joints.rf,.445,.425);
  return {joints,dir,racket:add(joints.hand,mul(dir,.66)),root,twist:yaw};
 }
 function sample(r,phase,ms){
  const s=shots[r]||shots.N;
  if(phase==='lob'||phase==='waiting'){
   const t=phase==='waiting'?1:clamp(ms/LOB),opSwing=ease(t*6);
   return {player:pose(origin,{ready:ease(t*1.6)}),other:pose(opponent,{ready:1,swing:opSwing,op:true}),shuttle:lob(t),impact:0,landed:false,color:'#b8d9f4',shot:'',hit:false,trail:[]};
  }
  const pre=clamp(ms/s.wind),after=Math.max(0,ms-s.wind),swing=ms<s.wind?0:s.follow*ease(after/(s.jump?300:420)),jump=ms<s.wind?s.jump*Math.sin(Math.PI/2*clamp((pre-.25)/.75)):s.jump*Math.max(0,Math.cos(Math.PI/2*clamp(after/(s.flight*.94))));
  const load=ms<s.wind?Math.sin(Math.PI*pre):s.jump?.76*ease((after-s.flight*.76)/(s.flight*.24))*(1-ease((after-s.flight)/300)):.75*Math.sin(Math.PI*clamp((after-160)/530)),drive=ms<s.wind?ease(clamp((pre-.55)/.45))*.25:mix([.25],[1],ease(after/260))[0];
  const player=pose(origin,{ready:1,swing,jump,cut:s.cut,load,drive}),target=contact(s),hit=ms>=s.wind;
  // The hit is the racket head, not the hand. Resolve elbow and wrist
  // independently so the racket stays at constant length at contact.
  const snap=ms<s.wind?ease(clamp((pre-.30)/.70)):1-ease(after/240),j=player.joints;
  const head=mix(player.racket,target,snap),aim=norm(sub(head,j.rs)),wanted=sub(head,mul(aim,.66));
  if(snap>.001&&Math.hypot(...sub(wanted,j.rs))>.659){const lean=mul(aim,Math.hypot(...sub(wanted,j.rs))-.658);for(const key of ['chest','neck','head','rs','ls','elbow','hand','lEl','lHand'])j[key]=add(j[key],lean);arm(j,'ls','lEl','lHand',j.lHand,.32,.29);}
  arm(j,'rs','elbow','hand',mix(j.hand,wanted,snap),.34,.32);
  player.dir=norm(sub(head,j.hand));player.racket=add(j.hand,mul(player.dir,.66));
  if(ms===s.wind){player.racket=target;player.dir=norm(sub(target,j.hand));}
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
    for(const [a,b,r] of limbs)capsule(a,b,r,a===j.hip&&b===j.chest?['#40536d','#1b2c45','#0b1426']:palette);
    for(const k of ['lh','rh','lk','rk','ls','rs','lEl','elbow','lHand','hand'])sphere(j[k],k==='hand'||k==='lHand'?.075:.09,joint);
    sphere(j.head,.145,palette);capsule(j.lf,add(j.lf,V(0,0,far?.13:-.13)),.08,joint);capsule(j.rf,add(j.rf,V(0,0,far?.13:-.13)),.08,joint);
    const d=model.dir,center=model.racket,shaft=add(j.hand,mul(sub(center,j.hand),.62));line(j.hand,shaft,'#d8e8f7',2.2);
    const axis=norm(cross(d,V(0,0,1))),minor=Math.hypot(...axis)>.01?axis:V(1,0,0),major=d,points=Array.from({length:25},(_,i)=>add(center,add(mul(minor,.105*Math.cos(i/24*Math.PI*2)),mul(major,.15*Math.sin(i/24*Math.PI*2)))));
    for(let i=0;i<24;i++)line(points[i],points[i+1],'#d6edff',2);
    for(let n=-2;n<=2;n++){const u=n/3,k=Math.sqrt(1-u*u);line(add(center,add(mul(minor,u*.105),mul(major,-k*.15))),add(center,add(mul(minor,u*.105),mul(major,k*.15))),'#95d0e4aa',.8);line(add(center,add(mul(major,u*.15),mul(minor,-k*.105))),add(center,add(mul(major,u*.15),mul(minor,k*.105))),'#95d0e4aa',.8);}
   }
   mannequin(scene.other,true);net();mannequin(scene.player,false);backLogo(ctx,scene.player,eye,project);
   for(let i=scene.trail.length-1;i>0;i--)line(scene.trail[i],scene.trail[i-1],scene.color,Math.max(1,5-i*.4));
   if(scene.impact>0){const p=project(scene.target),radius=(1-scene.impact)*95+10;ctx.strokeStyle=scene.color;ctx.globalAlpha=scene.impact;ctx.lineWidth=3;ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.stroke();if(rarity==='UR'||rarity==='LR'){for(let i=0;i<12;i++){const a=i*Math.PI/6;ctx.strokeStyle=rarity==='LR'?'hsl('+(i*30)+',90%,75%)':scene.color;ctx.beginPath();ctx.moveTo(p.x+radius*.4*Math.cos(a),p.y+radius*.4*Math.sin(a));ctx.lineTo(p.x+radius*1.3*Math.cos(a),p.y+radius*1.3*Math.sin(a));ctx.stroke();}}ctx.globalAlpha=1;}
   if(scene.landed){const p=project(scene.land);ctx.strokeStyle=scene.color;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(p.x,p.y,20,8,0,0,Math.PI*2);ctx.stroke();}
   const direction=scene.hit?norm(sub(scene.land,scene.shuttle)):V(.12,-.4,.6),tip=scene.shuttle,tail=add(tip,mul(direction,-.16));const u=norm(cross(direction,V(0,1,0))),v=norm(cross(direction,u));poly([tip,add(tail,mul(u,.085)),add(tail,mul(v,.085)),add(tail,mul(u,-.085)),add(tail,mul(v,-.085))],'#f1fbff','#8fb4c4');sphere(tip,.038,['#ffffff','#e7f2f8','#93a4b5']);
   ctx.fillStyle='#d6e5f6';ctx.font='bold 12px sans-serif';ctx.fillText('ZENRYOKU  /  BADMINTON',18,22);
   if(scene.hit){ctx.fillStyle=scene.color;ctx.font='bold 25px sans-serif';ctx.textAlign='center';ctx.fillText(scene.shot,W/2,H-28);ctx.textAlign='start';}
  }
  return paint;
 }

 // GPU meshes are generated once, before a draw. No URLs, images or imports.
 const rank=r=>Math.max(0,['N','R','SR','UR','LR'].indexOf(r));
 const cinematicDuration=r=>[2200,2700,3400,4400,6000][rank(r)];
 function camera(r,phase,t,scene){
  const k=rank(r),s=shots[r]||shots.N;
  const baseEye=V(6.2,4.5,11.8),baseFocus=V(0,1.1,-.35);
  if(phase==='lob'||phase==='waiting'){
   const u=phase==='waiting'?1:clamp(t/LOB),p=ease(u);
   return {eye:mix(baseEye,add(scene.shuttle,V(3.5,1.1,4.6)),p*.83),focus:mix(baseFocus,mix(scene.player.joints.chest,scene.shuttle,.60),p),zoom:1+p*.22};
  }
  const pre=clamp(t/s.wind),a=Math.max(0,t-s.wind),f=clamp(a/s.flight),after=clamp((a-s.flight)/620);
  const waitEye=mix(baseEye,add(waiting,V(3.5,1.1,4.6)),.83),waitFocus=mix(pose(origin,{ready:1}).joints.chest,waiting,.60);
  const angle=.85+ease(pre)*(k===4?2.1:k===3?1.2:.32+.15*k),dist=k===4?3.5:k===3?4.1:5.0;
  const strikeEye=add(scene.player.joints.chest,V(Math.cos(angle)*dist,k>=3?-.62:1.25,Math.sin(angle)*dist));
  const strikeFocus=mix(scene.player.joints.chest,scene.shuttle,.58);
  let eye=mix(waitEye,strikeEye,ease(pre)),focus=mix(waitFocus,strikeFocus,ease(pre)),zoom=1.22+.13*k*ease(pre);
  if(scene.hit){
   const chase=add(scene.shuttle,k===4?V(1.25,.75,2.7):k===3?V(2.05,.9,3.1):V(2.8,1.05,3.9)),target=mix(scene.shuttle,scene.land,k>=3?.12:.24);
   const q=ease(clamp(a/Math.min(230,s.flight*.7)));
   eye=mix(strikeEye,chase,q);focus=mix(strikeFocus,target,q);zoom=1.25+.10*k*(1-q);
   const endEye=add(scene.land,k===4?V(2.2,1.6,3.2):V(4.1,3.0,4.8));eye=mix(eye,endEye,ease(after));focus=mix(focus,add(scene.land,V(0,.65,0)),ease(after));zoom=mix([zoom],[1.12],ease(after))[0];
   const shake=(1-clamp(a/300))*.025*k;eye[0]+=Math.sin(a*.085)*shake;eye[1]+=Math.cos(a*.063)*shake;
  }
  return {eye,focus,zoom};
 }
 // Hold the hit for high rarities without changing the physical trajectory.
 function logicalTime(r,elapsed,total){
  const s=shots[r]||shots.N,k=rank(r),t=clamp(elapsed/total);
  const windPart=k>=3?.43:.31,holdPart=k>=2?.09+.025*k:0,flightPart=k>=3?.20:.36;
  if(t<windPart)return s.wind*t/windPart;
  const slowSpan=holdPart?Math.min(55,s.flight*.15):0;
  if(t<windPart+holdPart)return s.wind+slowSpan*(t-windPart)/holdPart;
  if(t<windPart+holdPart+flightPart)return s.wind+slowSpan+(s.flight-slowSpan)*(t-windPart-holdPart)/flightPart;
  return s.wind+s.flight+(duration(r)-s.wind-s.flight)*clamp((t-windPart-holdPart-flightPart)/(1-windPart-holdPart-flightPart));
 }
 function gpuRenderer(canvas,ctx){
  const surface=w.document?.createElement?.('canvas');if(!surface)return null;
  const gl=surface.getContext('webgl2',{alpha:false,antialias:false,depth:true,preserveDrawingBuffer:false,powerPreference:'low-power'});if(!gl)return null;
  let lost=false;surface.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;});
  const vs='#version 300 es\nprecision highp float;layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec3 c;layout(location=3) in vec3 a;layout(location=4) in vec3 b;layout(location=5) in vec3 d;layout(location=6) in vec4 tint;uniform vec3 eye,right,up,forward;uniform float zoom,aspect;out vec3 normal;out vec4 color;out float depth;out vec3 viewDir;void main(){vec3 world=c+a*p.x+b*p.y+d*p.z;vec3 q=world-eye;float z=dot(q,forward);gl_Position=vec4(dot(q,right)*zoom/aspect,dot(q,up)*zoom,z*1.004-0.24,z);normal=normalize(a*n.x/max(dot(a,a),.000001)+b*n.y/max(dot(b,b),.000001)+d*n.z/max(dot(d,d),.000001));color=tint;depth=z;viewDir=eye-world;}';
  const fs='#version 300 es\nprecision highp float;in vec3 normal;in vec4 color;in float depth;in vec3 viewDir;out vec4 outColor;void main(){vec3 N=normalize(normal),V=normalize(viewDir),L=normalize(vec3(-.42,.86,.32)),H=normalize(V+L);float key=max(0.,dot(N,L)),fill=max(0.,dot(N,normalize(vec3(.8,.2,-.6)))),rim=pow(1.-max(0.,dot(N,V)),3.),spec=pow(max(0.,dot(N,H)),36.);vec3 base=color.rgb;vec3 lit=base*(.24+.76*key+.26*fill)+vec3(.28,.48,.73)*rim*.32+vec3(1.,.91,.77)*spec*.24;vec3 rgb=mix(lit,base,clamp(color.a,0.,1.));outColor=vec4(mix(rgb,vec3(.025,.045,.085),smoothstep(17.,32.,depth)*.7),1.);}';
  const shader=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){gl.deleteShader(sh);throw Error('SMASH_SHADER');}return sh;};
  const program=gl.createProgram(),v=shader(gl.VERTEX_SHADER,vs),f=shader(gl.FRAGMENT_SHADER,fs);gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('SMASH_LINK');
  gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.clearColor(.022,.037,.070,1);
  const uniforms=Object.fromEntries(['eye','right','up','forward','zoom','aspect'].map(n=>[n,gl.getUniformLocation(program,n)]));
  const sphere=[],cube=[];
  function point(y,x){const a=y*Math.PI/10,b=x*Math.PI/8;return V(Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b));}
  for(let y=0;y<10;y++)for(let x=0;x<16;x++){const a=point(y,x),b=point(y+1,x),c=point(y+1,x+1),d=point(y,x+1);for(const p of [a,b,c,a,c,d])sphere.push(...p,...p);}
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){const n=V(0,0,0);n[axis]=sign;const a=(axis+1)%3,b=(axis+2)%3;for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){const p=n.slice();p[a]=u;p[b]=v;cube.push(...p,...n);}}
  const makeMesh=data=>{const vao=gl.createVertexArray(),base=gl.createBuffer(),instances=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,base);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);}gl.bindBuffer(gl.ARRAY_BUFFER,instances);for(let i=2;i<=6;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===6?4:3,gl.FLOAT,false,64,(i-2)*12);gl.vertexAttribDivisor(i,1);}return {vao,base,instances,count:data.length/6};};
  const ball=makeMesh(sphere),box=makeMesh(cube);
  const balls=[],boxes=[];
  const tint=(hex,e=0)=>[parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255,e];
  const emit=(arr,c,a,b,d,col)=>arr.push(...c,...a,...b,...d,...col);
  const ell=(c,x,y,z,col)=>emit(balls,c,V(x,0,0),V(0,y,0),V(0,0,z),col);
  const block=(c,x,y,z,col)=>emit(boxes,c,V(x,0,0),V(0,y,0),V(0,0,z),col);
  function rod(a,b,x,z,col,arr=balls){const v=sub(b,a),len=Math.hypot(...v);if(len<.0001)return;const y=mul(v,1/len),u=norm(cross(y,Math.abs(y[1])>.92?V(1,0,0):V(0,1,0))),q=cross(u,y);emit(arr,mix(a,b,.5),mul(u,x),mul(y,len/2),mul(q,z),col);}
  const white=tint('#dbe9f2',.3),net=tint('#8295ad'),dark=tint('#101c34'),court=tint('#17665f'),light=tint('#d1edff',.9),gold=tint('#ffd878',.9);
  function stage(){block(V(0,-.16,0),4.4,.14,7.8,dark);block(V(0,-.055,0),3.05,.055,6.7,court);for(const x of [-3.05,-2.59,0,2.59,3.05])block(V(x,.012,0),.018,.012,6.7,white);for(const z of [-6.7,-5.94,-1.98,1.98,5.94,6.7])block(V(0,.016,z),3.05,.012,.018,white);
   for(const x of [-3.12,3.12])block(V(x,.78,0),.045,.78,.045,white);for(let x=-3;x<=3.01;x+=.25)block(V(x,1.15,0),.008,.39,.009,net);for(let y=.77;y<=1.55;y+=.13)block(V(0,y,0),3.05,.008,.009,net);block(V(0,1.55,0),3.12,.018,.017,white);
   for(const side of [-1,1]){block(V(side*4.6,1.0,0),.12,1,8,dark);for(let z=-7;z<=7;z+=2.8){block(V(side*4.6,3.8,z),.13,3.8,.13,net);block(V(side*4.3,6.5,z),.35,.075,.60,light);block(V(side*4.45,.65,z),.05,.035,.85,light);}}
  }
  // Original continuous skeletal mesh: each cross section has two adjacent
  // bone frames, blended across the joint. Rest profile radii are fixed;
  // the deformed surface normals come from the actual ring derivatives.
  // No third-party model, rig, motion asset, or network request.
  const skinMesh=makeMesh([]),skinGroups=[];
  function frame(a,b,reference){
   const y=norm(sub(b,a)),side=sub(reference,mul(y,dot(reference,y)));
   const x=Math.hypot(...side)>.001?norm(side):norm(cross(y,Math.abs(y[1])>.9?V(0,0,1):V(0,1,0)));
   return [x,cross(x,y)];
  }
  function skinSurface(rings,col,segments=12){
   // rings: centre, lateral axis, depth axis, lateral/depth radii.
   const grid=rings.map(([c,x,z,rx,rz])=>Array.from({length:segments},(_,i)=>{
    const a=2*Math.PI*i/segments;return add(c,add(mul(x,rx*Math.cos(a)),mul(z,rz*Math.sin(a))));
   }));
   const normals=grid.map((row,j)=>row.map((p,i)=>{
    const tangent=sub(row[(i+1)%segments],row[(i+segments-1)%segments]);
    const along=sub(grid[Math.min(j+1,grid.length-1)][i],grid[Math.max(j-1,0)][i]);
    const n=norm(cross(along,tangent)),out=sub(p,rings[j][0]);
    return dot(n,out)<0?mul(n,-1):n;
   }));
   const data=[];
   function vert(j,i){data.push(...grid[j][i],...normals[j][i]);}
   for(let j=0;j<grid.length-1;j++)for(let i=0;i<segments;i++){
    const k=(i+1)%segments;vert(j,i);vert(j+1,i);vert(j+1,k);vert(j,i);vert(j+1,k);vert(j,k);
   }
   // Cap both ends so the sleeves and cuffs remain closed in close-up.
   for(const j of [0,grid.length-1]){const k=j===0?1:j-1,n=norm(sub(rings[j][0],rings[k][0]));for(let i=0;i<segments;i++){data.push(...rings[j][0],...n,...grid[j][i],...n,...grid[j][(i+1)%segments],...n);}}
   skinGroups.push({data,col});
  }
  function torso(j,side,shirt){
   const up=norm(sub(j.chest,j.hip)),x=norm(sub(side,mul(up,dot(side,up)))),z=cross(x,up);
   const rings=[[-.13,.165,.105],[-.06,.205,.14],[.10,.194,.135],[.32,.175,.115],[.55,.215,.14],[.78,.252,.145],[.94,.244,.115],[1.07,.115,.075],[1.14,.077,.065]];
   skinSurface(rings.map(([t,a,b])=>[mix(j.hip,j.chest,t),x,z,a,b]),shirt,20);
  }
  function limb(a,b,c,side,profile,col,segments){
   const f=frame(a,b,side),g=frame(b,c,f[0]);
   // Blend offsets in the joint zone with the adjacent bone frames.
   const rings=profile.map(([t,rx,rz])=>{
    const center=t<=1?mix(a,b,t):mix(b,c,t-1),w=ease((t-.76)/.48);
    const x=norm(mix(f[0],g[0],w)),z=norm(mix(f[1],g[1],w));
    return [center,x,z,rx,rz];
   });skinSurface(rings,col,segments);
  }
  function drawSkin(){
   gl.bindVertexArray(skinMesh.vao);
   // Reuse one VAO and two buffers. Material batches use identity transforms.
   const batches=new Map();
   for(const {data,col} of skinGroups){const key=col.join(',');if(!batches.has(key))batches.set(key,{parts:[],count:0,col});const batch=batches.get(key);batch.parts.push(data);batch.count+=data.length;}
   for(const {parts,count,col} of batches.values()){
    const data=new Float32Array(count);let offset=0;for(const part of parts){data.set(part,offset);offset+=part.length;}
    gl.bindBuffer(gl.ARRAY_BUFFER,skinMesh.base);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,skinMesh.instances);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,0,1,0,0,0,1,0,0,0,1,...col]),gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLES,0,data.length/6,1);
   }
  }
  // GPU linear blend skinning of the licensed 45-bone game mesh.
  function buildRig(){
   if(!RIG_DATA||typeof w.atob!=='function')return null;
   const rv='#version 300 es\nprecision highp float;precision highp int;layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in uvec4 joint;layout(location=3) in vec4 weight;uniform mat4 bones[45];uniform vec3 eye,right,up,forward;uniform float zoom,aspect;uniform int materialId;uniform vec3 fabric,metal;out vec3 normal;out vec4 color;out float depth;out vec3 viewDir;void main(){mat4 skin=bones[joint.x]*weight.x+bones[joint.y]*weight.y+bones[joint.z]*weight.z+bones[joint.w]*weight.w;vec3 rest=p/16384.;vec3 world=(skin*vec4(rest,1.)).xyz;vec3 q=world-eye;float z=dot(q,forward);gl_Position=vec4(dot(q,right)*zoom/aspect,dot(q,up)*zoom,z*1.004-.24,z);normal=normalize(mat3(skin)*n);bool cloth=(abs(rest.x)<.29&&rest.y>.55&&rest.y<1.52);vec3 base=materialId==1?vec3(.075,.10,.15):cloth?fabric:metal; if(materialId==2&&cloth)base=mix(fabric,metal,.55);color=vec4(base,0.);depth=z;viewDir=eye-world;}';
   const pr=gl.createProgram(),a=shader(gl.VERTEX_SHADER,rv),b=shader(gl.FRAGMENT_SHADER,fs);
   gl.attachShader(pr,a);gl.attachShader(pr,b);gl.linkProgram(pr);gl.deleteShader(a);gl.deleteShader(b);
   if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error('SMASH_RIG_LINK');
   const uniforms=Object.fromEntries(['eye','right','up','forward','zoom','aspect','bones[0]','materialId','fabric','metal'].map(n=>[n,gl.getUniformLocation(pr,n)]));
   const bytes=s=>Uint8Array.from(w.atob(s),c=>c.charCodeAt(0));
   const parts=RIG_DATA.meshes.map(({vertices,indices,count,material})=>{
    const vao=gl.createVertexArray(),vbo=gl.createBuffer(),ibo=gl.createBuffer();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,bytes(vertices),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.SHORT,false,20,0);
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.BYTE,true,20,6);
    gl.enableVertexAttribArray(2);gl.vertexAttribIPointer(2,4,gl.UNSIGNED_BYTE,20,10);
    gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,4,gl.UNSIGNED_BYTE,true,20,14);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,bytes(indices),gl.STATIC_DRAW);
    return {vao,count,material};
   });
   const names=RIG_DATA.bones.map(x=>x[0]),rest=Object.fromEntries(RIG_DATA.bones),matrices=new Float32Array(45*16);
   const axes=(a,b,ref)=>{const y=norm(sub(b,a)),[x,z]=frame(a,b,ref);return [x,y,z];};
   function transform(name,start,end,reference,restEnd,restRef,stretch=true){
    const p=rest[name],u=axes(p,restEnd,restRef),v=axes(start,end,reference);
    if(stretch)v[1]=mul(v[1],Math.hypot(...sub(end,start))/Math.max(.001,Math.hypot(...sub(restEnd,p))));
    const cols=[0,1,2].map(i=>add(add(mul(v[0],u[0][i]),mul(v[1],u[1][i])),mul(v[2],u[2][i])));
    const offset=sub(start,add(add(mul(cols[0],p[0]),mul(cols[1],p[1])),mul(cols[2],p[2])));
    return [...cols[0],0,...cols[1],0,...cols[2],0,...offset,1];
   }
   function boneMatrices(m,far){
    const j=m.joints,side=norm(sub(far?j.ls:j.rs,far?j.rs:j.ls)),up=norm(sub(j.chest,j.hip)),back=norm(cross(side,up)),front=mul(back,-1),Y=V(0,1,0),X=V(1,0,0),Z=V(0,0,1);
    const target={pelvis:j.hip,spine_01:mix(j.hip,j.chest,.28),spine_02:mix(j.hip,j.chest,.72),neck_01:j.neck,head:add(j.head,mul(up,-.10))};
    const matricesByName={};
    const bone=(name,next,ref,restRef,stretch=true)=>{matricesByName[name]=transform(name,target[name],target[next],ref,rest[next],restRef,stretch);};
    for(const [a,b] of [['pelvis','spine_01'],['spine_01','spine_02'],['spine_02','neck_01'],['neck_01','head']])bone(a,b,side,X);
    matricesByName.head=transform('head',target.head,add(target.head,up),side,add(rest.head,Y),X,false);
    for(const suffix of ['r','l']){
     const right=(suffix==='r')!==far,shoulder=j[right?'rs':'ls'],elbow=j[right?'elbow':'lEl'],grip=j[right?'hand':'lHand'],hip=j[right?'rh':'lh'],knee=j[right?'rk':'lk'],foot=j[right?'rf':'lf'];
     const key=n=>n+'.'+suffix;
     const wrist=mix(elbow,grip,.77),ankle=add(foot,V(0,.035,0));
     target[key('clavicle')]=add(mix(j.chest,shoulder,.18),mul(up,.05));target[key('upperarm')]=shoulder;target[key('lowerarm')]=elbow;target[key('hand')]=wrist;
     target[key('thigh')]=hip;target[key('calf')]=knee;target[key('foot')]=ankle;target[key('ball')]=add(add(ankle,mul(front,.13)),V(0,-.09,0));
     bone(key('clavicle'),key('upperarm'),back,Z);bone(key('upperarm'),key('lowerarm'),back,Z);bone(key('lowerarm'),key('hand'),back,Z);
     const handDir=norm(sub(grip,wrist)),hand=key('hand');
     matricesByName[hand]=transform(hand,wrist,add(wrist,mul(handDir,.1)),back,rest[key('middle_01')],Z,false);
     bone(key('thigh'),key('calf'),side,X);bone(key('calf'),key('foot'),side,X);bone(key('foot'),key('ball'),side,X);
     matricesByName[key('ball')]=matricesByName[key('foot')];
     // Original finger influences retained, hand-relative bind pose for now.
     for(const name of names)if(name.endsWith('.'+suffix)&&!matricesByName[name])matricesByName[name]=matricesByName[hand];
    }
    names.forEach((name,i)=>{const m=matricesByName[name];if(!m||!m.every(Number.isFinite))throw Error('SMASH_RIG_MATRIX');matrices.set(m,i*16);});
   }
   return {paint(m,far,cam,viewRight,viewUp,forward,aspect){
    boneMatrices(m,far);gl.useProgram(pr);
    for(const [key,value] of Object.entries({eye:cam.eye,right:viewRight,up:viewUp,forward}))gl.uniform3fv(uniforms[key],value);
    gl.uniform1f(uniforms.zoom,cam.zoom*1.52);gl.uniform1f(uniforms.aspect,aspect);gl.uniformMatrix4fv(uniforms['bones[0]'],false,matrices);
    gl.uniform3fv(uniforms.fabric,far?[.13,.22,.33]:[.085,.17,.31]);gl.uniform3fv(uniforms.metal,far?[.53,.64,.75]:[.73,.81,.88]);
    for(const p of parts){gl.bindVertexArray(p.vao);gl.uniform1i(uniforms.materialId,p.material);gl.drawElements(gl.TRIANGLES,p.count,gl.UNSIGNED_SHORT,0);}
   }};
  }
  let rig=null;try{rig=buildRig();}catch{/* retain procedural GPU fallback */}
  function athlete(m,far){const j=m.joints,body=tint(far?'#8b9eb4':'#c6d2dd'),joint=tint('#192a43'),trim=tint(far?'#2e9db8':'#64d6ef',.35),shirt=tint(far?'#253d55':'#142b4e'),shorts=tint('#111d30');
   const side=norm(sub(j.rs,j.ls)),up=norm(sub(j.chest,j.hip)),back=norm(cross(side,up)),n=m.root;
   // Layered contact shadow: softer and wider as the body rises.
   const lift=Math.max(0,j.hip[1]-.91);
   for(let i=0;i<4;i++)ell(add(n,V(0,.008+i*.002,0)),.55+lift*.25-i*.07,.005,.36+lift*.12-i*.043,tint(['#19534f','#164945','#123e3d','#0d3031'][i]));
   if(!rig){
   torso(j,side,shirt);
   // Anatomical shoulder sleeves, tapered forearms, thigh/calf contours.
   // Rings share vertices at the elbow/knee; there are no exposed joint balls.
   for(const [a,b,c] of [['ls','lEl','lHand'],['rs','elbow','hand']]){
    const A=j[a],B=j[b],C=j[c];
    limb(A,B,C,back,[[0,.083,.078],[.18,.102,.083],[.38,.089,.075]],shirt,14);
    limb(A,B,C,back,[[.38,.089,.075],[.64,.073,.064],[.85,.059,.055],[1,.058,.054],[1.18,.067,.057],[1.45,.059,.049],[1.75,.044,.039],[2,.036,.033]],body,14);
    const d=norm(sub(C,B));rod(add(C,mul(d,-.035)),add(C,mul(d,.035)),.043,.033,body);
   }
   for(const [a,b,c] of [['lh','lk','lf'],['rh','rk','rf']]){
    const A=j[a],B=j[b],C=j[c];
    limb(A,B,C,side,[[0,.112,.108],[.2,.118,.103],[.48,.109,.092],[.66,.09,.081]],shorts,14);
    limb(A,B,C,side,[[.66,.09,.081],[.85,.076,.071],[1,.065,.064],[1.18,.079,.079],[1.46,.081,.075],[1.76,.048,.05],[2,.045,.045]],body,14);
    const front=mul(back,far?1:-1);
    ell(add(C,mul(front,.065)),.086,.052,.145,joint);
    ell(add(add(C,mul(front,.065)),V(0,-.033,0)),.087,.018,.148,trim);
   }
   rod(j.chest,j.neck,.075,.071,body);
   // Blank stylised human head, oriented with torso, no facial features.
   emit(balls,j.head,mul(side,.12),mul(up,.16),mul(back,.135),body);
   // Collar and sleeve piping use the torso/limb orientation.
   rod(add(j.neck,mul(side,-.075)),add(j.neck,mul(side,.075)),.018,.021,trim);
   }
   rod(j.hand,m.racket,.025,.025,white);
   const d=m.dir,u=norm(cross(d,Math.abs(d[2])>.92?V(0,1,0):V(0,0,1))),center=m.racket,pts=Array.from({length:17},(_,i)=>add(center,add(mul(u,.108*Math.cos(i*Math.PI/8)),mul(d,.153*Math.sin(i*Math.PI/8)))));
   for(let i=0;i<16;i++)rod(pts[i],pts[i+1],.012,.012,trim,boxes);for(let i=-2;i<=2;i++){const x=i/3,k=Math.sqrt(1-x*x);rod(add(center,add(mul(u,x*.108),mul(d,-k*.153))),add(center,add(mul(u,x*.108),mul(d,k*.153))),.004,.004,white,boxes);}
  }
  const rainbow=['#ff73a9','#ffc96b','#e5ff85','#72f3de','#65bcff','#b39bff'].map(x=>tint(x,1));
  function effects(scene,r,phase,t,quality){const k=rank(r),col=tint(shots[r].color,.92),s=shots[r],a=Math.max(0,t-s.wind);
   const shuttle=scene.shuttle,dir=scene.hit?norm(sub(scene.land,shuttle)):V(.12,-.4,.6),tail=add(shuttle,mul(dir,-.17)),u=norm(cross(dir,Math.abs(dir[1])>.92?V(1,0,0):V(0,1,0))),v=cross(dir,u);
   ell(shuttle,.048,.048,.048,white);for(let i=0;i<8;i++){const ang=i*Math.PI/4,p=add(tail,add(mul(u,.085*Math.cos(ang)),mul(v,.085*Math.sin(ang))));rod(shuttle,p,.013,.013,white,boxes);}
   if(phase!=='shot')return;
   for(let i=1;i<scene.trail.length;i++){
    const width=(.020+.013*k)*(1-i/scene.trail.length*.82);
    rod(scene.trail[i-1],scene.trail[i],width,width,r==='LR'?rainbow[i%6]:col,boxes);
    if(k===4)for(const sign of [-1,1]){
     const offset=V(sign*.09*i,Math.sin(i*.65)*.10,0);
     rod(add(scene.trail[i-1],mul(offset,.8)),add(scene.trail[i],offset),width*.45,width*.45,rainbow[(i+sign+6)%6],boxes);
    }
   }
   const charge=!scene.hit&&k>=3?clamp(t/s.wind):0,impact=scene.impact,landing=scene.landed?Math.max(0,1-(a-s.flight)/650):0;
   const ring=(p,radius,count,hue)=>{for(let i=0;i<count;i++){const x=i*2*Math.PI/count,y=(i+1)*2*Math.PI/count;rod(add(p,V(Math.cos(x)*radius,0,Math.sin(x)*radius)),add(p,V(Math.cos(y)*radius,0,Math.sin(y)*radius)),.015+.006*k,.015+.006*k,hue(i),boxes);}};
   if(charge>0){
    ring(add(scene.player.root,V(0,.06,0)),.45+charge*(.7+.22*k),24,i=>r==='LR'?rainbow[i%6]:gold);
    if(k===4){for(let layer=0;layer<3;layer++){
     const center=add(scene.player.root,V(0,.14+charge*(.5+layer*.45),0));
     ring(center,.6+layer*.22+charge*.5,24,i=>rainbow[(i+layer)%6]);
    }}
   }
   if(landing>0)for(let j=0;j<(k>=3?3:1);j++)ring(add(scene.land,V(0,.04+j*.04,0)),.25+(1-landing)*(.9+.65*k)+j*.24,24,i=>r==='LR'?rainbow[i%6]:col);
   const strength=Math.max(impact,landing,charge*.5);if(strength<=0)return;const center=landing>0?scene.land:scene.hit?scene.target:scene.player.joints.chest,count=Math.round((10+k*k*5)*quality);
   for(let i=0;i<count;i++){const theta=i*2.399963,dy=Math.sin(i*1.37)*.72+.35,rad=.12+(1-strength)*(1.2+k*.34)+(i%7)*.09,p=add(center,V(Math.cos(theta)*rad,dy*rad,Math.sin(theta)*rad));ell(p,.024+.007*k,.024+.007*k,.024+.007*k,r==='LR'?rainbow[i%6]:col);}
  }
  function draw(mesh,data){if(!data.length)return;gl.bindVertexArray(mesh.vao);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.instances);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);gl.drawArraysInstanced(gl.TRIANGLES,0,mesh.count,data.length/16);}
  let quality=1,slow=0,last=null,frames=0;
  function paint(scene,r,phase,t){if(lost||gl.isContextLost())throw Error('SMASH_CONTEXT_LOST');const now=w.performance?.now?.()??0;if(last!==null&&now-last<150&&now-last>34)slow++;else slow=Math.max(0,slow-1);last=now;if(slow>=5){quality=Math.max(.5,quality-.1);slow=0;}
   const width=Math.round(540*quality),height=Math.round(620*quality);if(surface.width!==width||surface.height!==height){surface.width=width;surface.height=height;}gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);
   const cam=camera(r,phase,t,scene),forward=norm(sub(cam.focus,cam.eye)),right=norm(cross(forward,V(0,1,0))),up=cross(right,forward);
   for(const [key,value] of Object.entries({eye:cam.eye,right,up,forward}))gl.uniform3fv(uniforms[key],value);gl.uniform1f(uniforms.zoom,cam.zoom*1.52);gl.uniform1f(uniforms.aspect,width/height);
   balls.length=boxes.length=skinGroups.length=0;stage();athlete(scene.other,true);athlete(scene.player,false);effects(scene,r,phase,t,quality);draw(box,boxes);drawSkin();draw(ball,balls);
   if(rig){rig.paint(scene.other,true,cam,right,up,forward,width/height);rig.paint(scene.player,false,cam,right,up,forward,width/height);}
   if((frames++%60===0)&&gl.getError()!==gl.NO_ERROR)throw Error('SMASH_GL_DRAW');
   ctx.drawImage(surface,0,0,canvas.width,canvas.height);const W=canvas.width,H=canvas.height;
   backLogo(ctx,scene.player,cam.eye,p=>{const q=sub(p,cam.eye),z=Math.max(.15,dot(q,forward));return {x:W*(.5+dot(q,right)*cam.zoom*1.52/(2*(W/H)*z)),y:H*(.5-dot(q,up)*cam.zoom*1.52/(2*z))};});
   const shade=ctx.createLinearGradient(0,0,0,H);shade.addColorStop(0,'#04091a99');shade.addColorStop(.22,'#04091a00');shade.addColorStop(.65,'#04091a00');shade.addColorStop(1,'#04091acc');ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
   // Soft bloom around the current hit/landing, with a continuous fade.
   // No full-screen strobe; reduced-motion bypasses the animated path.
   if(phase==='shot'){
    const k=rank(r),s=shots[r],a=Math.max(0,t-s.wind),landing=scene.landed?Math.max(0,1-(a-s.flight)/650):0;
    const intensity=Math.max(scene.impact,landing*.8,(!scene.hit&&k>=3?clamp(t/s.wind)*.35:0));
    if(intensity>0){
     const p=landing>0?scene.land:scene.hit?scene.target:scene.player.racket,q=sub(p,cam.eye),z=Math.max(.15,dot(q,forward)),x=W*(.5+dot(q,right)*cam.zoom*1.52/(2*(W/H)*z)),y=H*(.5-dot(q,up)*cam.zoom*1.52/(2*z)),radius=80+k*27;
     if(x>-radius&&x<W+radius&&y>-radius&&y<H+radius){
      const glow=ctx.createRadialGradient(x,y,0,x,y,radius);glow.addColorStop(0,'#ffffffb0');glow.addColorStop(.23,shots[r].color+'88');glow.addColorStop(1,'#00000000');
      ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=intensity*.6;ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);ctx.restore();
      if(k>=2){ctx.save();ctx.globalAlpha=intensity*.45;ctx.lineWidth=1.5;for(let i=0;i<12+k*3;i++){const angle=i*2*Math.PI/(12+k*3)+t*.0008,inner=radius*(.45+i%3*.13),outer=inner+25+k*8;ctx.strokeStyle=r==='LR'?['#ff73a9','#ffc96b','#72f3de','#65bcff','#b39bff'][i%5]:s.color;ctx.beginPath();ctx.moveTo(x+Math.cos(angle)*inner,y+Math.sin(angle)*inner);ctx.lineTo(x+Math.cos(angle)*outer,y+Math.sin(angle)*outer);ctx.stroke();}ctx.restore();}
     }
    }
   }
   ctx.fillStyle='#d6e5f6';ctx.font='bold 13px sans-serif';ctx.fillText('ZENRYOKU / BADMINTON',18,25);
   if(scene.hit){ctx.textAlign='center';ctx.fillStyle=shots[r].color;ctx.font='900 26px sans-serif';ctx.fillText(scene.shot,W/2,H-35);ctx.textAlign='start';}
  }
  return {paint,model:()=>rig?'skinned-45':'procedural'};
 }
 function create(canvas){
  let paint;try{paint=renderer(canvas);}catch{return null;}if(!paint||typeof w.requestAnimationFrame!=='function'||typeof w.cancelAnimationFrame!=='function')return null;
  let handle=null,generation=0,accelerated=null,selected=null,attempted=false;
  function prepare(){if(attempted)return !!accelerated;attempted=true;try{const ctx=canvas.getContext('2d');accelerated=gpuRenderer(canvas,ctx);if(accelerated)accelerated.paint(sample('N','waiting',0),'N','waiting',0);}catch{accelerated=null;}return !!accelerated;}
  // Do not postpone the draw for GPU setup: if the idle task is not ready, use
  // the already prepared Canvas2D for this entire reveal.
  if(w.document){const warm=()=>{if(handle===null&&selected===null)prepare();};if(typeof w.requestIdleCallback==='function')w.requestIdleCallback(warm,{timeout:800});else w.setTimeout?.(warm,0);}
  function stop(){generation++;if(handle!==null){w.cancelAnimationFrame(handle);handle=null;}}
  function reset(){stop();selected=null;if(!attempted&&w.document){const warm=()=>{if(handle===null&&selected===null)prepare();};if(typeof w.requestIdleCallback==='function')w.requestIdleCallback(warm,{timeout:800});else w.setTimeout?.(warm,0);}}
  function select(){if(selected===null)selected=accelerated?'webgl2':'canvas2d';}
  function render(r,phase,ms){const scene=sample(r,phase,ms);if(selected==='webgl2'&&accelerated){try{accelerated.paint(scene,r,phase,ms);return;}catch{accelerated=null;selected='canvas2d';}}paint(scene,r);}
  function playDuration(r){return selected==='webgl2'?cinematicDuration(r):duration(r);}
  function run(r,phase,length,done,onLanding){stop();select();const g=generation;let start=null;const cinematic=phase==='shot'&&selected==='webgl2';
   function tick(ts){if(g!==generation)return;if(start===null)start=ts;const ms=Math.min(length,Math.max(0,ts-start));try{const t=cinematic?logicalTime(r,ms,length):ms;render(r,phase,t);if(onLanding&&phase==='shot'&&sample(r,phase,t).landed){handle=null;onLanding();return;}}catch{stop();done?.(false);return;}if(ms>=length){handle=null;done?.(true);}else handle=w.requestAnimationFrame(tick);}
   handle=w.requestAnimationFrame(tick);
  }
  function still(r,phase,ms){stop();select();try{render(r,phase,ms);return true;}catch{return false;}}
  return {run,still,stop,reset,prepare,duration:playDuration,mode:()=>selected||'unselected',model:()=>selected==='webgl2'?accelerated?.model?.()||'procedural':'canvas2d'};
 }
 w.SMD1MySmashCourt=Object.freeze({create,sample,duration,LOB,shots,camera,logicalTime,cinematicDuration});
})(window);
