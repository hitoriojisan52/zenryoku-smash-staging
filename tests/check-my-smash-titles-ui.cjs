'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
module.exports=async function(assets){
 const {mySmashTitles}=await import('../d1-staging/app-native/my-smash-titles.mjs');
 const elem=()=>({hidden:false,disabled:false,textContent:'',children:[],handlers:{},open:false,setAttribute(n,v){this[n]=v;},addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;}});
 const nodes={};for(const m of assets['my-smash.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();const $=id=>nodes[id];$('smashTitlesDetails').open=true;let calls=[],n=0,deny=false,wait=null,finish,entryEnabled=false,matchComplete=false;
 const window={SMD1Transport:{call:async(p,b)=>{calls.push([p,b]);if(wait)await wait;if(deny)throw Error();if(p.endsWith('/titles'))return {titles:mySmashTitles({practices:10,draws:1,lr:1,catalog:1,...(matchComplete?{matches:500,pairs:1,opponents:1}:{})},entryEnabled).map(x=>matchComplete&&['matches','pairs','opponents'].includes(x.metric)?{...x,earnedMembers:1}:x),...(matchComplete?{matchTitlesComplete:true}:{}),...(entryEnabled?{entryTitlesAvailable:true}:{})};if(b.before)assert.equal(b.peerRevision,'a'.repeat(64));n++;return {year:null,peerRevision:'a'.repeat(64),matches:100,peers:[{peerKey:'b'.repeat(64),pairs:1,opponents:2}],nextBefore:n===5?null:'2026-11-0'+(9-n)};}}};
 vm.runInNewContext(assets['d1-my-smash-titles.js'],{window,document:{getElementById:$,createElement:elem}});
 const flush=()=>new Promise(r=>setImmediate(r));const allRows=()=>['Earned','Next','Other'].flatMap(k=>$('smashTitles'+k+'Rows').children);const names=k=>$('smashTitles'+k+'Rows').children.map(x=>x.children[0]?.textContent);
 window.SMD1MySmashTitles.ready();await flush();assert.equal(calls.length,5);assert.equal($('smashTitlesMore').hidden,false);assert.ok(!names('Earned').includes('コートマスター'));
 await $('smashTitlesMore').handlers.click();assert.equal(calls.length,6);assert.equal($('smashTitlesMore').hidden,true);assert.ok(names('Earned').includes('コートマスター'));assert.ok(names('Next').includes('フレンドリースマッシャー'));assert.ok(names('Earned').includes('はじめての対戦'));assert.ok(names('Next').includes('コートの挑戦者'));assert.equal(allRows().filter(x=>x.className?.startsWith('smash-title-row')).length,97);
 const earned=$('smashTitlesEarnedRows').children.find(x=>x.children[0]?.textContent==='コートマスター');assert.equal(earned.children[3].children[0].value,100);
 $('smashTitlesEarned').open=true;$('smashTitlesEarned').handlers.toggle();assert.equal(calls.length,6);
 entryEnabled=true;n=4;await $('smashTitlesRefresh').handlers.click();assert.equal(allRows().filter(x=>x.className?.startsWith('smash-title-row')).length,128);assert.equal($('smashTitlesEarned').open,true);
 matchComplete=true;const before=calls.length;await $('smashTitlesRefresh').handlers.click();assert.equal(calls.length,before+1);assert.ok(names('Earned').includes('コートマスター'));
 deny=true;await $('smashTitlesRefresh').handlers.click();assert.equal(allRows().length,0);deny=false;
 wait=new Promise(r=>finish=r);const p=$('smashTitlesRefresh').handlers.click();window.SMD1MySmashTitles.clear();finish();await p;assert.equal(allRows().length,0);
 console.log('My Smash titles UI: lazy, all-time, bounded pages, deduped partners, incomplete/close/error cleanup PASS');
};
