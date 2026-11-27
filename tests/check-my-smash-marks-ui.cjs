'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
module.exports=async function(assets){
 const elem=()=>({hidden:false,disabled:false,value:'',checked:false,textContent:'',children:[],handlers:{},setAttribute(n,v){this[n]=v;},addEventListener(n,f){this.handlers[n]=f;},append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;}});
 const nodes={};for(const m of assets['my-smash-gacha.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]=elem();const $=id=>nodes[id],calls=[];
 const wallet={viewerKey:'a'.repeat(64),balance:2,nextBonus:5,catalogOwned:1,program:'active',eligible:true,drawState:'running',profile:{version:1,consent:'accepted',ownerEnabled:true,developerStopped:false,name:'うまいラーメン',sampleId:'S01'},cards:[{cardId:'N-01',rarity:'N',quantity:1,name:'架空',artKey:'S01',isNew:true,markVersion:0},{cardId:'N-02',rarity:'N',quantity:0,name:'未所持',artKey:'S02'}],history:[],nextOffset:null};
 const window={location:{replace(){}},SMD1Transport:{call:async(p,b)=>{const key=p.split('/').at(-1);calls.push(key);if(key==='wallet')return wallet;if(key==='settle')return {};throw Error(key);}}};
 vm.runInNewContext(assets['d1-my-smash-gacha.js'],{window,document:{body:{dataset:{smashStore:'true',smashWrite:'true',smashMarks:'true'}},getElementById:$,createElement:elem},localStorage:{getItem:()=>null}});
 await new Promise(r=>setImmediate(r));
 assert.equal($('smashCardName').value,'うまいラーメン');assert.equal($('smashCatalog').children.length,2);assert.equal($('smashCatalog').children[0].children.length,5);assert.equal($('smashCatalog').children[1].children.length,4);assert.ok(!calls.includes('mark'));assert.doesNotMatch(assets['d1-my-smash-gacha.js'],/smash-mark-new|changeMark/);
 console.log('Retired NEW UI: existing mark data tolerated, no marker or write; free card name retained PASS');
};
