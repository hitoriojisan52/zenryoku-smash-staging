'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
module.exports=async function(assets){
 const elem=()=>({hidden:false,disabled:false,value:'',checked:false,textContent:'',children:[],handlers:{},setAttribute(n,v){this[n]=v;},addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;}});
 const nodes={};for(const m of assets['my-smash-gacha.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();const $=id=>nodes[id];
 let version=0,isNew=true,calls=[],loss=false;
 const viewerKey='a'.repeat(64),wallet=()=>({viewerKey,balance:2,nextBonus:5,catalogOwned:1,program:'active',eligible:true,drawState:'running',profile:{version:1,consent:'accepted',ownerEnabled:true,developerStopped:false,name:'架空',sampleId:'S01'},cards:[{cardId:'N-01',rarity:'N',quantity:1,name:'架空',artKey:'S01',isNew,markVersion:version},{cardId:'N-02',rarity:'N',quantity:0,name:'未所持',artKey:'S02',isNew:false,markVersion:0}],history:[],nextOffset:null});
 const window={location:{replace(){}},SMD1Transport:{call:async(p,b)=>{const key=p.split('/').at(-1);calls.push([key,b]);if(key==='wallet')return wallet();if(key==='settle')return {};if(key==='mark'){assert.equal(b.viewerKey,viewerKey);assert.equal(b.expectedVersion,version);version++;assert.equal(b.action,'acknowledge');isNew=false;if(loss)throw Error();return {cardId:b.cardId,isNew,version};}throw Error(key);}}};
 const run=write=>vm.runInNewContext(assets['d1-my-smash-gacha.js'],{window,document:{body:{dataset:{smashStore:'true',smashWrite:write,smashMarks:'true'}},getElementById:$,createElement:elem},localStorage:{getItem:()=>null}});
 const flush=()=>new Promise(r=>setImmediate(r));const buttons=()=>$('smashCatalog').children[0].children.at(-1).children;
 run('true');await flush();let [fresh]=buttons();assert.equal(buttons().length,1);assert.equal(fresh.hidden,false);assert.equal($('smashCatalog').children[1].children.length,4);
 loss=true;await fresh.handlers.click();assert.equal(isNew,false);assert.equal(fresh.disabled,true);await fresh.handlers.click();assert.equal(calls.filter(x=>x[0]==='mark').length,1);
 loss=false;await $('smashGachaRefresh').handlers.click();[fresh]=buttons();assert.equal(fresh.hidden,true);
 run('false');await flush();[fresh]=buttons();assert.equal(fresh.disabled,true);
 console.log('My Smash marks UI: NEW only, unknown result blocks repeat until refresh, preview disabled PASS');
};
