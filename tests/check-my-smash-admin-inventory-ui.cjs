'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
module.exports=async function(assets){
 const elem=()=>({hidden:false,disabled:false,value:'',textContent:'',children:[],handlers:{},open:false,addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;}});
 const nodes={};for(const m of assets['my-smash-gacha.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();const $=id=>nodes[id];
 let calls=[],wait=null,finish,deny=false;const viewer='a'.repeat(64);
 const window={SMD1Transport:{call:async(p,b)=>{calls.push([p,b]);assert.equal(b.viewerKey,viewer);if(wait)await wait;if(deny)throw Error();return {mode:b.mode,target:b.target,offset:b.offset,choices:b.offset?null:Array.from({length:50},(_,i)=>({id:'M-'+i,name:'架空'+i,nameKana:'カクウ'+i})),rows:b.mode==='history'?[{memberName:'架空',kind:'manual',delta:3,at:'2026-11-26T00:00:00Z',reason:'架空理由'}]:[{memberName:'架空',cardName:'架空カード',rarity:'N',quantity:2}],nextOffset:b.offset?null:50};}}};
 const run=flag=>vm.runInNewContext(assets['d1-my-smash-admin-inventory.js'],{window,document:{body:{dataset:{smashAdmin:flag,smashStore:'true'}},getElementById:$,createElement:elem}});
 run('false');assert.equal(window.SMD1MySmashAudit,undefined);run('true');window.SMD1MySmashAudit.setup(viewer);assert.equal(calls.length,0);
 $('smashAuditDetails').open=true;$('smashAuditDetails').handlers.toggle();const flush=()=>new Promise(r=>setImmediate(r));await flush();assert.equal(calls.length,1);assert.equal($('smashAuditRows').children[0].children[1].textContent,'2枚');assert.equal($('smashAuditMore').hidden,false);$('smashAuditTarget').value='M-0';$('smashAuditSearch').value='かくう ４９';$('smashAuditSearch').handlers.input();assert.deepEqual($('smashAuditTarget').children.map(o=>o.value),['','M-0','M-49']);assert.equal($('smashAuditTarget').value,'M-0');assert.equal(calls.length,1);$('smashAuditTarget').value='';$('smashAuditSearch').value='';$('smashAuditSearch').handlers.input();assert.equal($('smashAuditTarget').children.length,51);
 await $('smashAuditMore').handlers.click();await flush();assert.equal(calls[1][1].offset,50);assert.equal($('smashAuditRows').children.length,2);
 $('smashAuditMode').value='history';$('smashAuditMode').handlers.change();await flush();assert.match($('smashAuditRows').children[0].children[0].textContent,/架空理由/);
 deny=true;await $('smashAuditRefresh').handlers.click();await flush();assert.equal($('smashAuditRows').children.length,0);deny=false;
 wait=new Promise(r=>finish=r);const p=$('smashAuditRefresh').handlers.click();window.SMD1MySmashAudit.close();finish();await p;assert.equal($('smashAuditRows').children.length,0);
 console.log('My Smash developer inventory UI: lazy read, mode/offset, errors and close cleanup PASS');
};
