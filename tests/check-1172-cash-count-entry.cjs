'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {SMCashReconcile}=require('../cash-reconcile.js');
const CASH=SMCashReconcile??require('../cash-reconcile.js');
const source=fs.readFileSync(path.join(__dirname,'../live.js'),'utf8');
const start=source.indexOf('const CASH=window.SMCashReconcile;'),end=source.indexOf('function validateCashSnapshot_',start);
assert.ok(start>=0&&end>start);
const nodes=new Map();
function el(){
 return {value:'',children:[],attrs:{},events:{},classList:{add(){},remove(){}},
  append(...kids){this.children.push(...kids);for(const k of kids)if(k.id)nodes.set(k.id,k)},
  replaceChildren(){this.children=[]},addEventListener(n,cb){this.events[n]=cb},setAttribute(k,v){this.attrs[k]=v}};
}
function $(id){if(!nodes.has(id))nodes.set(id,el());return nodes.get(id);}
const context={window:{SMCashReconcile:CASH,SMStageUX:{isBusy:()=>false},SMDate:{date:x=>x}},
 document:{createElement:el},$,today:()=>'2026-12-20',yen:n=>String(n),S:{pending:new Set()}};
vm.runInNewContext(source.slice(start,end)+`
 prepareCashDenominations();
 cashSnapshot={found:true,bookBalance:0,auditDate:'2026-12-20'};
 renderCash();
 this.hydrate=(n,v)=>{cashCountsState[n]=v;renderCash();};
`,context);
for(const n of CASH.DENOMINATIONS){
 const group=$('cashDenominations').children.find(g=>g.children[1].children[1].id==='cashCount'+n);
 const [minus,box,plus]=group.children[1].children,input=x=>{box.value=x;box.events.input()};
 const press=(button,blur)=>{if(blur)box.events.blur();button.events.click()};
 assert.equal(box.inputMode,'numeric');assert.ok(box.attrs['aria-label']);
 input('2');input('');assert.equal($('cashSubtotal'+n).textContent,'0');assert.equal(box.value,'');
 input('5');press(plus,true);assert.equal(box.value,'6');press(plus,false);assert.equal(box.value,'7');
 press(minus,false);assert.equal(box.value,'6');input('20');press(minus,true);assert.equal(box.value,'19');
 assert.equal($('cashSubtotal'+n).textContent,String(19*n));
 for(const invalid of ['123','-1','1.5','abc']){
  input(invalid);assert.equal(box.value,invalid);assert.equal(box.attrs['aria-invalid'],'true');assert.equal($('cashSave').disabled,true);
  press(plus,true);assert.equal(box.value,invalid);assert.equal($('cashActual').textContent,'—');
 }
 input('99');press(plus,true);assert.equal(box.value,'99');
 input('');press(plus,false);assert.equal(box.value,'1');
 input('0');press(minus,true);assert.equal(box.value,'0');
 context.hydrate(n,100);press(minus,false);assert.equal(box.value,'100');assert.equal($('cashSave').disabled,true);
 input('');box.events.blur();assert.equal(box.value,'0');assert.equal($('cashSave').disabled,false);
}
console.log('#1172 cash count entry: all 9 denominations, input/blur/click, invalid and legacy counts');
