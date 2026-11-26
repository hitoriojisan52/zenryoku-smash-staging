'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
module.exports=async function(assets){
 const elem=()=>({hidden:false,disabled:false,value:'',textContent:'',children:[],handlers:{},open:false,addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},showModal(){this.open=true;},close(){this.open=false;}});
 const nodes={};for(const m of assets['my-smash-gacha.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();const $=id=>nodes[id];let timers=new Map(),seq=0,changed=0,calls=[],reduced=false;
 const window={SMD1MySmashArt:{image:key=>({key})},setTimeout:(f,ms)=>{timers.set(++seq,{f,ms});return seq;},clearTimeout:id=>timers.delete(id),matchMedia:()=>({matches:reduced})};
 const start=(admin,write)=>{vm.runInNewContext(assets['d1-my-smash-reveal.js'],{window,document:{body:{dataset:{smashAdmin:admin,smashWrite:write}},getElementById:$,createElement:elem}});return window.SMD1MySmashReveal.create({call:async(...x)=>{calls.push(x);return {image:null};},changed:()=>changed++});};
 assert.equal($('smashSound'),undefined);assert.doesNotMatch(assets['d1-my-smash-reveal.js'],/AudioContext|createOscillator|beep/);
 let api=start('false','true');api.controls(false);assert.equal($('smashRevealDemo').hidden,true);
 api.show({rarity:'R',name:'架空',artKey:'R-ART-01'});assert.equal(api.active(),true);assert.equal($('smashReveal').open,true);assert.equal($('smashRevealTap').hidden,false);assert.equal($('smashRevealIntro').hidden,true);assert.equal($('smashRevealResult').hidden,true);assert.equal($('smashRevealText').textContent,'');assert.equal(timers.size,0);
 $('smashRevealTap').handlers.click();assert.equal($('smashRevealIntro').hidden,false);assert.equal(timers.size,1);$('smashRevealTap').handlers.click();assert.equal(timers.size,1);assert.equal($('smashRevealResult').hidden,true);assert.equal($('smashRevealIntro').handlers.click,undefined);let cancelled=false;$('smashReveal').handlers.cancel({preventDefault(){cancelled=true;}});assert.equal(cancelled,true);
 $('smashSkip').handlers.click();assert.equal($('smashRevealResult').hidden,false);assert.equal($('smashRevealText').textContent,'架空');assert.equal(timers.size,0);$('smashSkip').handlers.click();assert.equal(api.active(),false);assert.equal($('smashReveal').open,false);
 api=start('true','false');api.controls(false);
 for(const rarity of ['N','R','SR','UR','LR']){$('smashRevealDemoRarity').value=rarity;$('smashRevealDemoPlay').handlers.click();assert.equal($('smashRevealPreviewNote').hidden,false);assert.equal($('smashRevealLogo').hidden,true);assert.equal($('smashReveal').className,'smash-reveal smash-reveal-waiting'+({N:'',R:'',SR:' smash-omen-1',UR:' smash-omen-2',LR:' smash-omen-3'}[rarity]));assert.equal(timers.size,0);$('smashRevealTap').handlers.click();assert.doesNotMatch($('smashReveal').className,/smash-omen/);assert.equal(timers.size,1);const {f,ms}=[...timers.values()][0];assert.ok(ms>=1750);f();assert.equal($('smashRevealRarity').textContent,rarity);assert.equal($('smashRevealLogo').hidden,rarity!=='LR');$('smashSkip').handlers.click();}
 assert.equal(calls.length,0);reduced=true;$('smashRevealDemoRarity').value='SR';$('smashRevealDemoPlay').handlers.click();assert.equal($('smashRevealResult').hidden,true);$('smashRevealTap').handlers.click();assert.equal($('smashRevealResult').hidden,false);assert.equal(timers.size,0);api.clear();assert.equal($('smashReveal').hidden,true);assert.equal($('smashRevealArt').children.length,0);
 await require('./check-my-smash-court-ui.cjs')(assets);
 await require('./check-my-smash-movie-ui.cjs')(assets);
 console.log('My Smash reveal: silent tap gate, no autoplay, 5 rarities, explicit skip only, LR logo, reduced motion, no preview API PASS');
};
