'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),crypto=require('node:crypto');
module.exports=async function(assets){
 const data={};vm.runInNewContext(assets['d1-my-smash-movie-data.js'],{window:data});
 const hashes={UR:'ebea965ca1b05255a2d0b77f1b3395d52b40b2fb5f2c0b2f41e7b999c9c47123',LR:'e4d322af41257f4b3f130636181ca6e23644c94db2348f93c18587fef8ca501f'};
 let size=0;for(const r of ['UR','LR']){const s=data.SMD1MySmashMovieData[r],b=Buffer.from(s.split(',')[1],'base64');assert.equal(b.subarray(4,8).toString(),'ftyp');assert.equal(crypto.createHash('sha256').update(b).digest('hex'),hashes[r]);size+=b.length;}assert.ok(size<500*1024);
 const callbacks=new Map();let seq=0,reduced=false,network=0,plays=0,calls=0;
 const elem=()=>({hidden:false,disabled:false,value:'',textContent:'',children:[],handlers:{},open:false,addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},showModal(){this.open=true;},close(){this.open=false;}});
 const video=(duration)=>({...elem(),duration,readyState:0,currentTime:0,seeking:false,error:null,load(){this.readyState=4;},pause(){},play(){plays++;return Promise.resolve();},requestVideoFrameCallback(fn){callbacks.set(++seq,fn);return seq;},cancelVideoFrameCallback(id){callbacks.delete(id);}});
 const nodes={};for(const m of assets['my-smash-gacha.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();
 nodes.smashMovieUR=video(76/24);nodes.smashMovieLR=video(97/24);nodes.smashRevealDemoMode.value='B';
 const doc={body:{dataset:{smashAdmin:'true',smashWrite:'false'}},head:{append(){network++;}},getElementById:id=>nodes[id],createElement:elem};
 const timers=new Map(),w={...data,requestAnimationFrame:f=>{callbacks.set(++seq,f);return seq;},cancelAnimationFrame:id=>callbacks.delete(id),setTimeout:(f,ms)=>{timers.set(++seq,f);return seq;},clearTimeout:id=>timers.delete(id),matchMedia:()=>({matches:reduced})};
 vm.runInNewContext(assets['d1-my-smash-movie.js'],{window:w});vm.runInNewContext(assets['d1-my-smash-reveal.js'],{window:w,document:doc});
 const reveal=w.SMD1MySmashReveal.create({call:async()=>{calls++;},changed(){}});reveal.controls(false);
 const frame=t=>{const [id,f]=callbacks.entries().next().value;callbacks.delete(id);f(0,{mediaTime:t});};
 for(const r of ['UR','LR']){
  nodes.smashRevealDemoRarity.value=r;nodes.smashRevealDemoPlay.handlers.click();assert.equal(plays,r==='UR'?0:1);assert.equal(nodes.smashRevealTap.hidden,false);
  nodes.smashRevealTap.handlers.click();assert.equal(nodes['smashMovie'+r].hidden,false);assert.equal(nodes.smashRevealResult.hidden,true);
  const impact=w.SMD1MySmashMovie.plans[r].impact;frame(impact-.05);assert.equal(nodes.smashRevealResult.hidden,true);frame(impact);assert.equal(nodes.smashRevealResult.hidden,false);assert.match(nodes.smashReveal.className,/smash-movie-impact/);assert.equal(nodes['smashMovie'+r].hidden,false);assert.equal(nodes.smashRevealRarity.textContent,r);assert.equal(timers.size,0);
  nodes.smashSkip.handlers.click();assert.equal(nodes['smashMovie'+r].hidden,true);assert.equal(callbacks.size,0);
 }
 nodes.smashRevealDemoMode.value='A';nodes.smashRevealDemoRarity.value='LR';nodes.smashRevealDemoPlay.handlers.click();nodes.smashRevealTap.handlers.click();assert.equal(plays,2);assert.equal(nodes.smashMovieLR.hidden,true);nodes.smashSkip.handlers.click();nodes.smashSkip.handlers.click();
 nodes.smashRevealDemoMode.value='B';nodes.smashMovieUR.readyState=0;nodes.smashRevealDemoRarity.value='UR';nodes.smashRevealDemoPlay.handlers.click();nodes.smashRevealTap.handlers.click();assert.equal(plays,2);assert.equal(nodes.smashRevealIntro.hidden,false);nodes.smashSkip.handlers.click();nodes.smashSkip.handlers.click();
 nodes.smashMovieUR.readyState=4;nodes.smashRevealDemoPlay.handlers.click();nodes.smashRevealTap.handlers.click();nodes.smashSkip.handlers.click();assert.equal(nodes.smashRevealResult.hidden,false);assert.equal(nodes.smashMovieUR.hidden,true);assert.equal(callbacks.size,0);nodes.smashSkip.handlers.click();
 reduced=true;nodes.smashRevealDemoPlay.handlers.click();nodes.smashRevealTap.handlers.click();assert.equal(nodes.smashRevealResult.hidden,false);assert.equal(nodes.smashMovieUR.hidden,true);assert.equal(plays,3);reveal.clear();
 assert.equal(calls,0);assert.equal(network,0);
 console.log('My Smash B movie: exact two original assets, budget, actual result at impact frame, A selection, unavailable/skip/reduced-motion, no preview API/asset request PASS');
};
