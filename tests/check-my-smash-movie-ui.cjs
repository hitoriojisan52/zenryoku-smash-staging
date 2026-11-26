'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),crypto=require('node:crypto');
module.exports=async function(assets){
 const keys=['COMMON','N','R','SR','UR','LR'],rarities=keys.slice(1),frames={COMMON:43,N:59,R:61,SR:58,UR:73,LR:92};
 const data={};vm.runInNewContext(assets['d1-my-smash-movie-data.js'],{window:data});
 const hashes={COMMON:'f3f2d8b9a5b84fea1afdcf55889a42fe8df4a8773280337522deb83141345c7c',N:'4b19eb33356ce1fee382573cfa95cf6f1ee2b50d09b9c674687543ce396f2a96',R:'fe8ef8902498ac66a8a421395790efc8095b8a18700f13c2e7f2c6470a72547f',SR:'ee0067b944c40399a17c7556b5f65cf04084687423acbfd51d80f2146fd01c9a',UR:'d45204503e5a27dbbb3be0aeb3c64bd8cd2446875d6dd28cc9c8f187b1572f4f',LR:'d3d5c6033bf5ced02b44c113770a983873123d86c70314359cb73adbddd85ffd'};
 let size=0;for(const r of keys){const b=Buffer.from(data.SMD1MySmashMovieData[r].split(',')[1],'base64');assert.equal(b.subarray(4,8).toString(),'ftyp');assert.equal(crypto.createHash('sha256').update(b).digest('hex'),hashes[r]);size+=b.length;}assert.ok(size<500*1024);
 const callbacks=new Map();let seq=0,reduced=false,network=0,calls=0,stored='B',played=[];
 const elem=()=>({hidden:false,disabled:false,value:'',textContent:'',children:[],handlers:{},open:false,addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},showModal(){this.open=true;},close(){this.open=false;}});
 const video=r=>({...elem(),duration:frames[r]/24,readyState:0,currentTime:0,seeking:false,error:null,load(){this.readyState=4;},pause(){},play(){played.push(r);return Promise.resolve();},requestVideoFrameCallback(fn){callbacks.set(++seq,fn);return seq;},cancelVideoFrameCallback(id){callbacks.delete(id);}});
 const nodes={};for(const m of assets['my-smash-gacha.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();
 for(const r of keys)nodes['smashMovie'+r]=video(r);
 const doc={body:{dataset:{smashAdmin:'true',smashWrite:'false'}},head:{append(){network++;}},getElementById:id=>nodes[id],createElement:elem};
 const timers=new Map(),w={...data,localStorage:{getItem:()=>stored,setItem:(k,v)=>stored=v},requestAnimationFrame:f=>{callbacks.set(++seq,f);return seq;},cancelAnimationFrame:id=>callbacks.delete(id),setTimeout:(f,ms)=>{timers.set(++seq,f);return seq;},clearTimeout:id=>timers.delete(id),matchMedia:()=>({matches:reduced})};
 vm.runInNewContext(assets['d1-my-smash-movie.js'],{window:w});vm.runInNewContext(assets['d1-my-smash-reveal.js'],{window:w,document:doc});
 const reveal=w.SMD1MySmashReveal.create({call:async()=>{calls++;},changed(){}});reveal.controls(false);
 const frame=t=>{const [id,f]=callbacks.entries().next().value;callbacks.delete(id);f(0,{mediaTime:t});};
 for(const r of rarities){
  const before=played.length;nodes.smashRevealDemoRarity.value=r;nodes.smashRevealDemoPlay.handlers.click();assert.deepEqual(played.slice(before),['COMMON']);assert.equal(nodes.smashRevealTap.hidden,true);
  frame(w.SMD1MySmashMovie.plans.COMMON.impact);assert.equal(nodes.smashRevealTap.hidden,false);assert.deepEqual(played.slice(before),['COMMON']);
  nodes.smashRevealTap.handlers.click();assert.deepEqual(played.slice(before),['COMMON',r]);assert.equal(nodes['smashMovie'+r].hidden,false);assert.equal(nodes.smashRevealResult.hidden,true);
  const impact=w.SMD1MySmashMovie.plans[r].impact;frame(impact-.05);assert.equal(nodes.smashRevealResult.hidden,true);frame(impact);assert.equal(nodes.smashRevealResult.hidden,false);assert.match(nodes.smashReveal.className,/smash-movie-impact/);assert.equal(nodes['smashMovie'+r].hidden,false);assert.equal(nodes.smashRevealRarity.textContent,r);assert.equal(timers.size,0);
  nodes.smashSkip.handlers.click();assert.equal(nodes['smashMovie'+r].hidden,true);assert.equal(callbacks.size,0);
 }
 nodes.smashRevealMode.value='A';nodes.smashRevealMode.handlers.change();assert.equal(stored,'A');
 nodes.smashRevealDemoMode.value='A';nodes.smashRevealDemoRarity.value='LR';nodes.smashRevealDemoPlay.handlers.click();nodes.smashRevealTap.handlers.click();assert.equal(played.length,10);nodes.smashSkip.handlers.click();nodes.smashSkip.handlers.click();
 // One missing clip suppresses B even for another rarity.
 nodes.smashRevealDemoMode.value='B';nodes.smashMovieN.readyState=0;nodes.smashRevealDemoRarity.value='UR';nodes.smashRevealDemoPlay.handlers.click();nodes.smashRevealTap.handlers.click();assert.equal(played.length,10);assert.equal(nodes.smashRevealIntro.hidden,false);nodes.smashSkip.handlers.click();nodes.smashSkip.handlers.click();
 nodes.smashMovieN.readyState=4;nodes.smashRevealDemoPlay.handlers.click();nodes.smashSkip.handlers.click();assert.equal(nodes.smashRevealResult.hidden,false);assert.equal(nodes.smashMovieCOMMON.hidden,true);assert.equal(callbacks.size,0);nodes.smashSkip.handlers.click();
 reduced=true;nodes.smashRevealDemoPlay.handlers.click();nodes.smashRevealTap.handlers.click();assert.equal(nodes.smashRevealResult.hidden,false);assert.equal(played.length,11);reveal.clear();
 assert.equal(calls,0);assert.equal(network,0);
 // Fresh A-selected renderer must not request movie data; explicit B enable only.
 const light={...w,SMD1MySmashMovieData:undefined,matchMedia:()=>({matches:false})};vm.runInNewContext(assets['d1-my-smash-movie.js'],{window:light});const m=light.SMD1MySmashMovie.create(doc,()=>{},false);assert.equal(network,0);m.enable();m.enable();assert.equal(network,1);
 console.log('My Smash 5 rarity B: common before TAP, actual result at landing, saved A, no A movie fetch, fallback across rarities, skip/reduced-motion PASS');
};
