'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
module.exports=async function(assets){
 const {mySmashTitles}=await import('../d1-staging/app-native/my-smash-titles.mjs');
 const elem=()=>({hidden:false,disabled:false,textContent:'',children:[],handlers:{},open:false,addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;}});
 const nodes={};for(const m of assets['my-smash.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();const $=id=>nodes[id];let calls=[],n=0,deny=false,wait=null,finish,entryEnabled=false;
 const window={SMD1Transport:{call:async(p,b)=>{calls.push([p,b]);if(wait)await wait;if(deny)throw Error();if(p.endsWith('/titles'))return {titles:mySmashTitles({practices:10,draws:1,lr:1,catalog:1},entryEnabled),...(entryEnabled?{entryTitlesAvailable:true}:{})};if(b.before)assert.equal(b.peerRevision,'a'.repeat(64));n++;return {year:null,peerRevision:'a'.repeat(64),matches:100,peers:[{peerKey:'b'.repeat(64),pairs:1}],nextBefore:n===5?null:'2026-11-0'+(9-n)};}}};
 vm.runInNewContext(assets['d1-my-smash-titles.js'],{window,document:{getElementById:$,createElement:elem}});
 const flush=()=>new Promise(r=>setImmediate(r));window.SMD1MySmashTitles.ready();assert.equal(calls.length,0);$('smashTitlesDetails').open=true;$('smashTitlesDetails').handlers.toggle();await flush();assert.equal(calls.length,5);assert.match($('smashTitlesCount').textContent,/一部未集計/);assert.equal($('smashTitlesMore').hidden,false);
 await $('smashTitlesMore').handlers.click();assert.equal(calls.length,6);assert.equal($('smashTitlesMore').hidden,true);const title=$('smashTitlesRows').children.find(x=>x.children[0]?.textContent==='✓ コートマスター');assert.ok(title);assert.equal($('smashTitlesRows').children.find(x=>x.children[0]?.textContent==='ナイスパートナー').children[1].textContent,'未獲得');
 assert.match($('smashTitlesCount').textContent,/\/30(?:（一部未集計）)?$/);
 entryEnabled=true;n=4;await $('smashTitlesRefresh').handlers.click();assert.match($('smashTitlesCount').textContent,/\/37(?:（一部未集計）)?$/);
 deny=true;await $('smashTitlesRefresh').handlers.click();assert.equal($('smashTitlesRows').children.length,0);deny=false;
 wait=new Promise(r=>finish=r);const p=$('smashTitlesRefresh').handlers.click();window.SMD1MySmashTitles.clear();finish();await p;assert.equal($('smashTitlesRows').children.length,0);
 console.log('My Smash titles UI: lazy, all-time, bounded pages, deduped partners, incomplete/close/error cleanup PASS');
};
