'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),{randomUUID}=require('node:crypto');
module.exports=async function(assets){
 const elem=()=>({hidden:false,disabled:false,value:'',checked:false,textContent:'',children:[],handlers:{},open:false,addEventListener(n,f){(this.handlers[n]??=[]).push(f);},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},showModal(){this.open=true;},close(){this.open=false;}});
 const nodes={};for(const m of assets['my-smash-gacha.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();const $=id=>nodes[id],storage=new Map();let calls=[],loss=false,committed=null,version=1,balance=5,drawState='paused';
 const state=()=>({state:{version,scope:'developer',program:'active',drawState,poolReady:1,formalAdmins:1},pools:{N:24,R:12,SR:1,UR:1,LR:1},members:[{memberId:'M-A',name:'架空',developer:true,formal:true,limited:false,consent:'accepted',ownerEnabled:true,developerStopped:false,profileVersion:1,cardName:'架空カード',sampleId:'S01',balance}],lr:null});
 const window={SMD1Transport:{call:async(path,b)=>{const p=path.split('/').at(-1);calls.push([p,b]);assert.equal(b.viewerKey,'a'.repeat(64));if(p==='read')return state();if(p==='change'){assert.equal(b.expectedVersion,version);if(b.action==='grant')balance+=b.amount;if(b.action==='resume')drawState='running';committed={operationId:b.operationId,action:b.action,version:++version};if(loss)throw Error();return committed;}if(p==='lookup')return {found:true,result:committed};throw Error();}}};
 const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const run=(flag,write='true')=>vm.runInNewContext(assets['d1-my-smash-admin.js'],{window,document:{body:{dataset:{smashStore:'true',smashAdmin:flag,smashWrite:write}},getElementById:id=>nodes[id],createElement:elem},localStorage,crypto:{randomUUID}});
 const fire=async(id,event='click')=>{for(const f of $(id).handlers[event]||[])await f();},flush=()=>new Promise(r=>setImmediate(r));
 run('false');assert.equal(window.SMD1MySmashAdmin,undefined);run('true');window.SMD1MySmashAdmin.setup('a'.repeat(64));await flush();assert.equal($('smashAdminStart').disabled,true);assert.equal($('smashAdminResume').disabled,false);assert.equal($('smashAdminEditName').value,'架空カード');assert.equal($('smashAdminEditSave').disabled,false);
 await fire('smashAdminResume');assert.equal(drawState,'paused');await fire('smashAdminOk');assert.equal(drawState,'running');assert.equal(storage.size,0);
 $('smashAdminAmount').value='3';$('smashAdminReason').value='架空理由';await fire('smashAdminAmount','input');assert.equal($('smashAdminGrant').disabled,false);loss=true;await fire('smashAdminGrant');await fire('smashAdminOk');assert.equal(balance,8);assert.equal(storage.size,1);assert.equal($('smashAdminGrant').disabled,true);
 await fire('smashAdminResolve');assert.equal(storage.size,0);assert.equal(balance,8);window.SMD1MySmashAdmin.close();assert.equal($('smashAdmin').hidden,true);assert.equal($('smashAdminMember').children.length,0);
 run('true','false');window.SMD1MySmashAdmin.setup('a'.repeat(64));await flush();assert.equal($('smashAdminGrant').disabled,true);assert.equal($('smashAdminPause').disabled,true);assert.equal($('smashAdminEditSave').disabled,true);assert.equal($('smashPreviewNote').hidden,false);window.SMD1MySmashAdmin.close();
 await require('./check-my-smash-admin-inventory-ui.cjs')(assets);
 console.log('My Smash developer UI: server flag, confirmed resume/grant, lost reply blocks duplicate, lookup and cleanup PASS');
};
