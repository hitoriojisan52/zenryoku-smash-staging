'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),{randomUUID}=require('node:crypto');
module.exports=async function(assets){
 const elem=()=>({hidden:true,disabled:false,value:'',textContent:'',children:[],handlers:{},open:false,setAttribute(k,v){this[k]=v;},addEventListener(n,fn){(this.handlers[n]??=[]).push(fn);},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},showModal(){this.open=true;},close(){this.open=false;}});
 const html=assets['my-smash-gacha.html'],nodes={};for(const m of html.matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();const $=id=>nodes[id];
 assert.ok(html.indexOf('id="smashManagedUr"')<html.indexOf('id="smashAdmin"'));
 let calls=[],loss=false,committed=null,version=0,controlVersion=1;const store=new Map(),viewerKey='a'.repeat(64);
 const window={SMD1Transport:{call:async(path,b)=>{calls.push([path,b]);if(path.endsWith('/wallet'))return {viewerKey};assert.equal(b.viewerKey,viewerKey);if(path.endsWith('/managed/read'))return {controlVersion,version,name:'架空UR',artKey:'S01',effect:'none',rarity:'UR',hasImage:false};if(path.endsWith('/managed/save')){version++;controlVersion++;committed={operationId:b.operationId,version:controlVersion,cardVersion:version};if(loss)throw Error('lost');return committed;}if(path.endsWith('/managed/lookup'))return {found:true,result:committed};throw Error(path);}},SMD1MySmashArt:{image:()=>elem()}};
 const localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const run=ds=>vm.runInNewContext(assets['d1-my-smash-managed-ui.js'],{window,document:{body:{dataset:ds},getElementById:$,createElement:elem},crypto:{randomUUID},localStorage});
 const fire=async(id,ev='click')=>{for(const f of $(id).handlers[ev]||[])await f();};const flush=()=>new Promise(r=>setImmediate(r));
 run({smashManaged:'false',smashStore:'true',smashUr:'true'});assert.equal(calls.length,0);assert.equal($('smashManagedUr').hidden,true);
 run({smashManaged:'true',smashStore:'true',smashUr:'true',smashAdmin:'false',smashWrite:'true'});
 assert.equal($('smashManagedUr').hidden,false);assert.equal($('smashManagedFixed').hidden,true);assert.equal(calls.length,0);
 $('smashManagedUrDetails').open=true;await fire('smashManagedUrDetails','toggle');await flush();assert.equal($('smashManagedUrName').value,'架空UR');assert.equal($('smashManagedUrSave').disabled,false);assert.equal($('smashManagedUrMode').value,'sample');
 $('smashManagedUrSample').value='S02';$('smashManagedUrEffect').value='hologram';$('smashManagedUrName').value='架空編集';await fire('smashManagedUrName','input');loss=true;let save=fire('smashManagedUrSave');await flush();assert.equal($('smashManagedConfirm').open,true);await fire('smashManagedConfirmOk');await save;assert.equal(store.size,1);assert.equal($('smashManagedUrSave').disabled,true);assert.equal($('smashManagedUrResolve').hidden,false);
 await fire('smashManagedUrResolve');assert.equal(store.size,0);assert.equal(version,1);assert.equal(calls.filter(([p])=>p.endsWith('/managed/save')).length,1);assert.match($('smashManagedUrStatus').textContent,/確認しました/);await fire('smashClose');assert.equal($('smashManagedUr').hidden,true);
 console.log('Managed editor generated UI: role flag, preview, confirm, lost reply lookup and close PASS');
};
