'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
module.exports=async function(assets){
const source=assets['d1-my-smash-reveal.js'];
const elem=()=>({hidden:false,disabled:false,value:'',textContent:'',children:[],handlers:{},open:false,setAttribute(n,v){this[n]=v;},addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},showModal(){this.open=true;},close(){this.open=false;}});
const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,elem());return nodes.get(id);};
const requests=[],timers=new Map();let seq=0,reduced=false,decodeGate=null;
const w={SMD1MySmashArt:{image:key=>({key})},setTimeout:(f,ms)=>{timers.set(++seq,{f,ms});return seq;},clearTimeout:id=>timers.delete(id),matchMedia:()=>({matches:reduced})};
vm.runInNewContext(source,{window:w,document:{body:{dataset:{smashAdmin:'true',smashWrite:'false'}},getElementById:$,createElement:tag=>{const e=elem();if(tag==='img')e.decode=()=>decodeGate||Promise.resolve();return e;}}});
const api=w.SMD1MySmashReveal.create({call:(path,body)=>new Promise((resolve,reject)=>requests.push({path,body,resolve,reject})),changed:()=>{}});api.controls(false);
const art=$('smashRevealArt'),skip=()=>$('smashSkip').handlers.click(),tap=()=>$('smashRevealTap').handlers.click(),flush=()=>new Promise(r=>setImmediate(r));
const card=(rarity='UR',id='card-1')=>({rarity,name:'test',artKey:'S01',hasImage:true,cardId:id,viewerKey:'viewer'});
const img={image:{base64:'YWJj',bytes:3}};
 for(const rarity of ['N','R','SR','UR','LR']){api.show(card(rarity));const req=requests.at(-1);assert.equal(req.path,'image/read');assert.equal(req.body.cardId,'card-1');assert.equal(art.children.length,0);req.resolve(img);await flush();assert.equal(art.children.length,0);tap();[...timers.values()][0].f();assert.equal(art.children[0].src,'data:image/jpeg;base64,YWJj');skip();}
 api.show(card());const late=requests.at(-1);skip();assert.equal(art.children[0].textContent,'画像を読み込み中…');late.resolve(img);await flush();assert.equal(art.children[0].src,'data:image/jpeg;base64,YWJj');skip();
 api.show(card());requests.at(-1).reject(Error('network'));await flush();skip();assert.equal(art.children[0].textContent,'画像を取得できませんでした。');const retry=art.children[1],count=requests.length;retry.handlers.click();retry.handlers.click();assert.equal(requests.length,count+1);requests.at(-1).resolve(img);await flush();assert.equal(art.children[0].src,'data:image/jpeg;base64,YWJj');skip();
 api.show(card('UR','old'));const stale=requests.at(-1);skip();skip();api.show(card('SR','new'));const current=requests.at(-1);skip();stale.resolve(img);await flush();assert.equal(art.children[0].textContent,'画像を読み込み中…');current.resolve({image:null});await flush();assert.equal(art.children[0].textContent,'画像を取得できませんでした。');skip();
 let finishDecode;decodeGate=new Promise(r=>finishDecode=r);api.show(card());requests.at(-1).resolve(img);await flush();skip();assert.equal(art.children[0].textContent,'画像を読み込み中…');finishDecode();await flush();assert.equal(art.children[0].src,'data:image/jpeg;base64,YWJj');skip();decodeGate=null;
 reduced=true;api.show(card());requests.at(-1).resolve(img);await flush();tap();assert.equal(art.children[0].src,'data:image/jpeg;base64,YWJj');skip();
 const before=requests.length;api.show({rarity:'N',name:'fixed',artKey:'NR2-N-01'});skip();assert.equal(art.children[0].key,'NR2-N-01');skip();api.show(card(),true);skip();assert.equal(art.children[0].key,'S01');skip();assert.equal(requests.length,before);console.log('PASS: five rarities, prefetch, skip, retry, stale response, decode, reduced motion, fixed/demo no API');
};
