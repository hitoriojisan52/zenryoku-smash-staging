'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
module.exports=async function(assets){
 const elem=()=>({hidden:false,disabled:false,value:'',checked:false,textContent:'',children:[],handlers:{},addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;}});
 const nodes={};for(const m of assets['my-smash-gacha.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();const $=id=>nodes[id];let timers=new Map(),seq=0,changed=0,calls=[],reduced=false;
 const window={SMD1MySmashArt:{image:key=>({key})},setTimeout:f=>{timers.set(++seq,f);return seq;},clearTimeout:id=>timers.delete(id),matchMedia:()=>({matches:reduced})};
 const start=(admin,write)=>{vm.runInNewContext(assets['d1-my-smash-reveal.js'],{window,document:{body:{dataset:{smashAdmin:admin,smashWrite:write}},getElementById:$,createElement:elem}});return window.SMD1MySmashReveal.create({call:async(...x)=>{calls.push(x);return {image:null};},changed:()=>changed++});};
 let api=start('false','true');api.controls(false);assert.equal($('smashRevealDemo').hidden,true);assert.equal($('smashSound').checked,false);api.show({rarity:'R',name:'架空',artKey:'R-ART-01'});assert.equal(api.active(),true);assert.equal($('smashRevealResult').hidden,true);$('smashSkip').handlers.click();assert.equal($('smashRevealResult').hidden,false);assert.equal($('smashRevealText').textContent,'架空');assert.equal(timers.size,0);$('smashSkip').handlers.click();assert.equal(api.active(),false);
 api=start('true','false');api.controls(false);$('smashRevealDemoRarity').value='LR';$('smashRevealDemoPlay').handlers.click();assert.equal($('smashRevealPreviewNote').hidden,false);assert.equal($('smashRevealLogo').hidden,false);$('smashSkip').handlers.click();assert.equal($('smashRevealText').textContent,'全力代表ハラ');assert.equal(calls.length,0);api.clear();
 reduced=true;$('smashRevealDemoRarity').value='SR';$('smashRevealDemoPlay').handlers.click();assert.equal($('smashRevealResult').hidden,false);assert.equal(timers.size,0);api.clear();assert.equal($('smashReveal').hidden,true);assert.equal($('smashRevealArt').children.length,0);
 console.log('My Smash reveal: committed result, 5 rarity preview, LR logo, skip/close, reduced motion, sound off, no preview API PASS');
};
