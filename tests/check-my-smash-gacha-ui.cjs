'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),{randomUUID}=require('node:crypto');
module.exports=async function(assets){
 const elem=()=>({hidden:false,disabled:false,value:'',checked:false,textContent:'',children:[],handlers:{},open:false,setAttribute(n,v){this[n]=v;},dispatchEvent(e){for(const f of this.handlers[e.type]||[])f();},addEventListener(n,f){(this.handlers[n]??=[]).push(f);},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},showModal(){this.open=true;},close(){this.open=false;}});
 const html=assets['my-smash-gacha.html'];assert.ok(html.indexOf('id="smashDraw"')<html.indexOf('id="smashBalance"')&&html.indexOf('id="smashBalance"')<html.indexOf('id="smashTickets"'));assert.match(html,/id="smashDraw"[^>]*disabled/);const nodes={};for(const m of assets['my-smash-gacha.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();const $=id=>nodes[id],storage=new Map();
 let destination='',calls=[],loss=false,committed=null,profile={version:0,consent:'unaccepted',ownerEnabled:false,developerStopped:false,name:'架空',sampleId:null},balance=0,owned=0;
 const wallet=()=>({viewerKey:'a'.repeat(64),balance,nextBonus:5,catalogOwned:owned?1:0,program:'active',eligible:profile.ownerEnabled,drawState:'running',profile:{...profile},cards:[{cardId:'N-1',rarity:'N',quantity:owned,name:'架空カード',artKey:'S01'}],history:[{kind:'manual',delta:10,at:'2026-11-26T10:00:00.000Z',reason:'検証用チケット <b>理由</b>'},{kind:'first_card',delta:5,at:'2026-11-26T09:00:00.000Z'}],nextOffset:null});
 const window={location:{replace:p=>{destination=p;}},SMD1Transport:{call:async(path,body)=>{const p=path.split('/').at(-1);calls.push([p,body]);if(p==='wallet')return wallet();assert.equal(body.viewerKey,'a'.repeat(64));if(p==='settle')return {};
 if(p==='profile'){profile={version:profile.version+1,consent:body.consent,ownerEnabled:body.ownerEnabled,developerStopped:false,name:body.displayName,sampleId:body.sampleId,effect:body.effect,creatorVisible:body.creatorVisible};if(profile.version===1)balance=5;return {operationId:body.operationId,version:profile.version,awarded:5};}
 if(p==='draw'){balance--;owned++;committed={operationId:body.operationId,rarity:'N',cardId:'N-1',balance};if(loss)throw Error('lost reply');return committed;}
 if(p==='lookup')return committed?{found:true,kind:'draw',result:committed}:{found:false};
 if(p==='cancel')return {found:true,kind:body.kind,result:{operationId:body.operationId,cancelled:true}};
 throw Error(p);}}};
 const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const run=(flag,write='true',marks='false')=>vm.runInNewContext(assets['d1-my-smash-gacha.js'],{window,document:{body:{dataset:{smashStore:flag,smashWrite:write,smashMarks:marks}},getElementById:id=>nodes[id],createElement:elem},localStorage,Event:class{constructor(type){this.type=type;}},crypto:{randomUUID}});
 const fire=async(id,event='click')=>{for(const f of $(id).handlers[event]||[])await f();};const flush=()=>new Promise(r=>setImmediate(r));
 run('false');assert.equal(calls.length,0);run('true');await flush();assert.equal($('smashDraw').disabled,true);assert.equal($('smashCardName').value,'架空');assert.match($('smashTickets').children[0].children[0].textContent,/検証用チケット <b>理由<\/b>/);assert.doesNotMatch($('smashTickets').children[0].children[0].textContent,/開発者付与/);assert.match($('smashTickets').children[1].children[0].textContent,/初回登録/);assert.equal($('smashTickets').children[0].children[1].textContent,'+10枚');
 $('smashConsent').checked=true;await fire('smashConsent','change');assert.equal($('smashProfileDetails').open,true);assert.equal($('smashProfilePrompt').hidden,false);assert.equal($('smashProfileSave').disabled,false);assert.equal($('smashSampleGallery').children.length,24);const sample=$('smashSampleGallery').children[3];assert.equal(sample.disabled,false);await sample.handlers.click[0]();assert.equal($('smashSample').value,'S04');assert.equal(sample['aria-pressed'],'true');
 $('smashEffect').value='glow';await fire('smashEffect','change');await fire('smashProfileSave');assert.equal($('smashGachaConfirm').open,true);assert.equal(balance,0);await fire('smashGachaOk');assert.equal(balance,5);assert.equal(profile.sampleId,'S04');assert.equal(profile.creatorVisible,true);assert.equal(profile.effect,'glow');assert.equal($('smashDraw').disabled,false);assert.equal(storage.size,0);
 loss=true;await fire('smashDraw');await fire('smashGachaOk');assert.equal(balance,4);assert.equal(storage.size,1);assert.equal($('smashDraw').disabled,true);assert.equal($('smashResolve').hidden,false);
 await fire('smashDraw');assert.equal(calls.filter(x=>x[0]==='draw').length,1);
 await fire('smashGachaRefresh');assert.equal(storage.size,1);assert.equal($('smashDraw').disabled,true);
 await fire('smashResolve');assert.equal(storage.size,0);assert.equal(balance,4);assert.equal($('smashReveal').hidden,false);assert.match($('smashRevealText').textContent,/架空カード/);assert.equal($('smashGachaStatus').hidden,true);assert.match($('smashBonus').textContent,/次回の練習参加ボーナスまで/);
 assert.equal($('smashDraw').disabled,false);await fire('smashClose');assert.equal($('smashGacha').hidden,true);assert.equal($('smashCatalog').children.length,0);assert.equal(destination,'/d1-app/liff/my-smash.html');
 await require('./check-my-smash-image-ui.cjs')(assets);
 await require('./check-my-smash-marks-ui.cjs')(assets);
 await require('./check-my-smash-reveal-ui.cjs')(assets);
 console.log('My Smash candidate gacha UI: feature flag, explicit consent/save, no repeat on lost reply, durable lookup, close clears personal data PASS');
};
