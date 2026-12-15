'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
module.exports=async function(assets){
 const elem=()=>({hidden:false,disabled:false,value:'',textContent:'',children:[],handlers:{},setAttribute(n,v){this[n]=v;},parentElement:{hidden:false},addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;}});
 assert.match(assets['my-smash.html'],/href="\/d1-app\/liff\/my-smash-gacha\.html"/);assert.doesNotMatch(assets['my-smash.html'],/id="smashGacha"|d1-my-smash-gacha\.js/);assert.doesNotMatch(assets['my-smash-gacha.html'],/id="smashContent"|src="d1-my-smash\.js"/);
 const nodes={};for(const m of assets['my-smash.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();const $=id=>nodes[id];
 $('smashYear').value='all';
 let calls=[],closed=0,denied=false,gate=null;
 const totals={practices:1,hours:2,venues:1,duty:0,shuttle:0,tournaments:0,visitors:0};
 const window={SMDate:{date:x=>x},liff:{isInClient:()=>true,closeWindow:()=>closed++},SMD1Transport:{call:async(path,body)=>{
  calls.push([path,body]);if(gate)await gate;if(denied)throw Object.assign(Error(),{status:403});
  if(path.endsWith('/activity'))return {year:body.year,totals,months:[{month:'2026-11',practices:1,hours:2}],history:[{date:'2026-11-01',place:'架空',hours:2}],nextBefore:null,asOf:'2026-11-26T00:00:00.000Z',nextPractice:null};
  if(path.endsWith('/matches')){if(body.before)assert.equal(body.peerRevision,'b'.repeat(64));return {peerRevision:'b'.repeat(64),year:body.year,matches:body.before?2:1,anonymousPairs:0,anonymousOpponents:0,peers:[{peerKey:'a'.repeat(64),name:'架空会員',pairs:body.before?2:1,opponents:0}],nextBefore:body.before?null:'2026-11-01'};}
  throw Error('unexpected API');
 }}};
 vm.runInNewContext(assets['d1-my-smash.js'],{window,document:{getElementById:id=>nodes[id],createElement:elem}});
 const flush=()=>new Promise(r=>setImmediate(r));await flush();assert.equal($('smashContent').hidden,false);assert.equal($('smashNextPractice').children[0].textContent,'参加予定なし');assert.equal($('smashMenu').hidden,true);assert.equal($('smashMatchPending').hidden,false);assert.deepEqual($('smashMatchTotal').children.map(x=>x.children[1].textContent),['1試合','1人','0人']);
 await $('smashMoreMatches').handlers.click();assert.deepEqual($('smashMatchTotal').children.map(x=>x.children[1].textContent),['3試合','1人','0人']);assert.equal($('smashMatchPending').hidden,true);assert.equal($('smashPeers'),undefined);assert.equal($('smashMoreMatches').hidden,true);
 denied=true;await $('smashReload').handlers.click();assert.equal($('smashContent').hidden,true);assert.equal($('smashMatchTotal').children.length,0);
 denied=false;let finish;gate=new Promise(r=>finish=r);const pending=$('smashReload').handlers.click();assert.equal($('smashReload').disabled,true);$('smashClose').handlers.click();finish();await pending;assert.equal(closed,1);assert.equal($('smashContent').hidden,true);
 assert.equal(calls.length,7);
 await require('./check-my-smash-titles-ui.cjs')(assets);
 await require('./check-my-smash-v3-browser.cjs')(assets);
 console.log('My Smash standalone generated UI: bounded pages, aggregation, denial clears data, close during load PASS');
};
