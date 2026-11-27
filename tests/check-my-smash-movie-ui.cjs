'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),crypto=require('node:crypto');
module.exports=async function(assets){
 const keys=['COMMON','N','R','SR','UR','LR'],rarities=keys.slice(1),frames={COMMON:55,N:67,R:67,SR:61,UR:78,LR:96};
 const data={};vm.runInNewContext(assets['d1-my-smash-movie-data.js'],{window:data});
 const hashes={"COMMON":"8e5b59899ad1e41c8c9e2c55f4687e30bbf5356f85fd8531acf0511c73c8ad70","N":"045bf9199fd8a5f51250b5c6b9172a19f389c3a577ce2d8acb0fc9f5f392b238","R":"0a1e0592b780ff6586f1ff75ff8ba1caed4eb6df3be1d4631d3bc7620f570b41","SR":"84c64bff41e4f3b852cc9f129c07b42426a2fc3b29c45d9da82f51a7418ca7cd","UR":"db94f0e97f5bf632454af7b1809b21ce95ec2da5e31534fb1e8435591b18b868","LR":"a2ebc8ba6772ced5ddce507d52c09fbd7b39cdc03d31cc05f8a4e44da4b49fa2"};
 let size=0;for(const r of keys){const b=Buffer.from(data.SMD1MySmashMovieData[r].split(',')[1],'base64');assert.equal(b.subarray(4,8).toString(),'ftyp');assert.equal(crypto.createHash('sha256').update(b).digest('hex'),hashes[r]);size+=b.length;}assert.equal(size,400226);assert.ok(size<500*1024);
 const callbacks=new Map();let seq=0,reduced=false,network=0,calls=0,stored='B',played=[];
 const elem=()=>({hidden:false,disabled:false,value:'',textContent:'',children:[],handlers:{},open:false,setAttribute(n,v){this[n]=v;},addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},showModal(){this.open=true;},close(){this.open=false;}});
 const video=r=>({...elem(),duration:frames[r]/30,readyState:0,currentTime:0,seeking:false,error:null,load(){this.readyState=4;},pause(){},play(){played.push(r);return Promise.resolve();},requestVideoFrameCallback(fn){callbacks.set(++seq,fn);return seq;},cancelVideoFrameCallback(id){callbacks.delete(id);}});
 const nodes={};for(const m of assets['my-smash-gacha.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();
 for(const r of keys)nodes['smashMovie'+r]=video(r);
 const doc={body:{dataset:{smashAdmin:'true',smashWrite:'false'}},head:{append(){network++;}},getElementById:id=>nodes[id],createElement:elem};
 const timers=new Map(),w={...data,localStorage:{getItem:()=>stored,setItem:(k,v)=>stored=v},requestAnimationFrame:f=>{callbacks.set(++seq,f);return seq;},cancelAnimationFrame:id=>callbacks.delete(id),setTimeout:(f,ms)=>{timers.set(++seq,f);return seq;},clearTimeout:id=>timers.delete(id),matchMedia:()=>({matches:reduced})};
 vm.runInNewContext(assets['d1-my-smash-movie.js'],{window:w});vm.runInNewContext(assets['d1-my-smash-reveal.js'],{window:w,document:doc});
 const reveal=w.SMD1MySmashReveal.create({call:async()=>{calls++;},changed(){}});reveal.controls(false);
 // Legacy B storage is ignored; even a developer starts with adopted A.
 assert.equal(nodes.smashRevealDemoMode.value,'A');assert.equal(nodes.smashRevealMode,undefined);
 reveal.show({rarity:'LR',name:'確定結果',artKey:'LR-ART-INITIAL'});assert.equal(played.length,0);assert.equal(network,0);nodes.smashRevealTap.handlers.click();nodes.smashSkip.handlers.click();assert.equal(nodes.smashRevealText.textContent,'確定結果');nodes.smashSkip.handlers.click();
 nodes.smashRevealDemoMode.value='B';nodes.smashRevealDemoMode.handlers.change();
 const frame=t=>{const [id,f]=callbacks.entries().next().value;callbacks.delete(id);f(0,{mediaTime:t});};
 for(const r of rarities){
  const before=played.length;nodes.smashRevealDemoRarity.value=r;nodes.smashRevealDemoPlay.handlers.click();assert.deepEqual(played.slice(before),['COMMON']);assert.equal(nodes.smashRevealTap.hidden,true);
  const hint={N:'',R:'',SR:' smash-omen-1',UR:' smash-omen-2',LR:' smash-omen-3'}[r];assert.equal(nodes.smashReveal.className,'smash-reveal smash-reveal-waiting'+hint);
  frame(w.SMD1MySmashMovie.plans.COMMON.impact);assert.equal(nodes.smashRevealTap.hidden,false);assert.deepEqual(played.slice(before),['COMMON']);assert.equal(nodes.smashReveal.className,'smash-reveal smash-reveal-waiting'+hint);
  nodes.smashRevealTap.handlers.click();assert.doesNotMatch(nodes.smashReveal.className,/smash-omen/);assert.deepEqual(played.slice(before),['COMMON',r]);assert.equal(nodes['smashMovie'+r].hidden,false);assert.equal(nodes.smashRevealResult.hidden,true);
  const impact=w.SMD1MySmashMovie.plans[r].impact;frame(impact-.05);assert.equal(nodes.smashRevealResult.hidden,true);frame(impact);assert.equal(nodes.smashRevealResult.hidden,false);assert.match(nodes.smashReveal.className,/smash-movie-impact/);assert.equal(nodes['smashMovie'+r].hidden,false);assert.equal(nodes.smashRevealRarity.textContent,r);assert.equal(timers.size,0);
  nodes.smashSkip.handlers.click();assert.equal(nodes['smashMovie'+r].hidden,true);assert.equal(callbacks.size,0);
 }
 assert.equal(stored,'B'); // old preference is neither read nor written
 // Developer selection is confined to the demo; normal committed results still use A.
 const playedBefore=played.length;reveal.show({rarity:'UR',name:'確定結果2',artKey:'S02'});nodes.smashRevealTap.handlers.click();assert.equal(played.length,playedBefore);nodes.smashSkip.handlers.click();assert.equal(nodes.smashRevealText.textContent,'確定結果2');nodes.smashSkip.handlers.click();
 nodes.smashRevealDemoMode.value='A';nodes.smashRevealDemoRarity.value='LR';nodes.smashRevealDemoPlay.handlers.click();nodes.smashRevealTap.handlers.click();assert.equal(played.length,10);nodes.smashSkip.handlers.click();nodes.smashSkip.handlers.click();
 // One missing clip suppresses B even for another rarity.
 nodes.smashRevealDemoMode.value='B';nodes.smashMovieN.readyState=0;nodes.smashRevealDemoRarity.value='UR';nodes.smashRevealDemoPlay.handlers.click();nodes.smashRevealTap.handlers.click();assert.equal(played.length,10);assert.equal(nodes.smashRevealIntro.hidden,false);nodes.smashSkip.handlers.click();nodes.smashSkip.handlers.click();
 nodes.smashMovieN.readyState=4;nodes.smashRevealDemoPlay.handlers.click();nodes.smashSkip.handlers.click();assert.equal(nodes.smashRevealResult.hidden,false);assert.equal(nodes.smashMovieCOMMON.hidden,true);assert.equal(callbacks.size,0);nodes.smashSkip.handlers.click();
 reduced=true;nodes.smashRevealDemoPlay.handlers.click();assert.doesNotMatch(nodes.smashReveal.className,/smash-omen/);nodes.smashRevealTap.handlers.click();assert.equal(nodes.smashRevealResult.hidden,false);assert.equal(played.length,11);reveal.clear();
 assert.equal(calls,0);assert.equal(network,0);
 // Fresh A-selected renderer must not request movie data; explicit B enable only.
 const light={...w,SMD1MySmashMovieData:undefined,matchMedia:()=>({matches:false})};vm.runInNewContext(assets['d1-my-smash-movie.js'],{window:light});const m=light.SMD1MySmashMovie.create(doc,()=>{},false);assert.equal(network,0);m.enable();m.enable();assert.equal(network,1);
 console.log('My Smash adopted A ignores old B preference; developer-only legacy B comparison, common before TAP, result at landing, no A movie fetch, fallback, skip/reduced-motion PASS');
};
