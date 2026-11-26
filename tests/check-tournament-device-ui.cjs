'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
module.exports=async function(assets){
 const nodes={};
 function node(tag='div'){return {tag,hidden:false,disabled:false,open:false,value:'',textContent:'',children:[],handlers:{},attrs:{},get childNodes(){return this.children;},addEventListener(n,fn){this.handlers[n]=fn;},setAttribute(k,v){this.attrs[k]=v;},replaceChildren(...c){this.children=c;},append(...c){this.children.push(...c);},querySelectorAll(s){const all=this.children.flatMap(c=>[c,...(c.querySelectorAll?.('*')||[])]);return s==='*'?all:s==='button'?all.filter(c=>c.tag==='button'):all.filter(c=>c.tag==='input'&&c.checked);},scrollIntoView(){}};}
 for(const m of assets['live.html'].matchAll(/id="(d1Tournament[^"]+)"/g))nodes[m[1]]=node();
 const $=id=>nodes['d1Tournament'+id],dlg=$('Dialog');dlg.showModal=()=>{dlg.open=true;};dlg.close=()=>{dlg.open=false;dlg.handlers.close();};
 const store=new Map(),calls=[],member={memberId:'M-A',name:'架空本人',active:true};let seq=0,events=[{eventId:'TE-SYN-00000001',date:'2026-10-01',name:'架空大会',memo:'',version:1,members:[member]}];
 const call=async(p,b)=>{calls.push([p,b]);if(p.endsWith('/list')){const rows=events.filter(e=>b.year===null||e.date.startsWith(String(b.year)));return {years:[...new Set(events.map(e=>Number(e.date.slice(0,4))))],events:rows,members:rows.length?[{...member,count:rows.length}]:[],available:[member]};}if(p.endsWith('/change')){if(b.action==='delete')events=events.filter(e=>e.eventId!==b.eventId);else events=[{eventId:b.eventId,date:b.date,name:b.name,memo:b.memo,version:b.expectedVersion+1,members:[member]}];return {operationId:b.operationId,eventId:b.eventId,version:b.expectedVersion+1,deleted:b.action==='delete'};}throw Error('unexpected '+p);};
 const window={SMD1Transport:{call},SMDate:{date:x=>x}};
 vm.runInNewContext(assets['d1-tournament-ui.js'],{window,document:{getElementById:id=>nodes[id],createElement:node,createTextNode:text=>({textContent:text})},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},crypto:{randomUUID:()=> 'fictional-'+String(++seq).padStart(12,'0')}});
 const flush=()=>new Promise(r=>setImmediate(r)),ev={preventDefault(){}};
 window.SMD1TournamentUI.setup({role:'member',memberId:'M-A',tournamentAvailable:false});assert.equal($('Open').hidden,true);
 window.SMD1TournamentUI.setup({role:'admin',memberId:'M-A',tournamentAvailable:true});$('Open').handlers.click();await flush();
 assert.deepEqual($('Year').children.map(n=>n.value),['2026','all']);assert.equal($('Year').value,'all');assert.equal($('FormSection').open,false);assert.equal($('Status').hidden,true);
 $('Year').value='2026';$('Year').handlers.change();await flush();assert.equal(calls.at(-1)[1].year,2026);
 $('Members').handlers.click();assert.equal($('FormSection').hidden,true);$('Events').handlers.click();assert.equal($('FormSection').hidden,false);
 $('Add').handlers.click(ev);assert.equal($('FormSection').open,true);assert.equal($('List').hidden,false);$('Name').value='架空大会2';$('Date').value='2026-11-25';$('Choices').querySelectorAll('*').find(c=>c.tag==='input').checked=true;$('Form').handlers.submit(ev);assert.match($('ConfirmText').textContent,/登録しますか/);assert.doesNotMatch($('ConfirmText').textContent,/チケット/);
 $('ConfirmOk').handlers.click();await flush();assert.match($('Status').className,/success/);assert.equal($('Status').textContent,'大会当番担当実績を登録しました。');assert.equal($('FormSection').open,false);
 $('Members').handlers.click();assert.equal($('Status').hidden,true);assert.equal($('Status').textContent,'');$('Events').handlers.click();
 $('List').querySelectorAll('button').find(n=>n.textContent==='削除').handlers.click();assert.doesNotMatch($('ConfirmText').textContent,/チケット/);$('ConfirmOk').handlers.click();await flush();
 assert.deepEqual($('Year').children.map(n=>n.value),['all']);assert.equal($('Year').value,'all');assert.equal(calls.at(-1)[1].year,null);assert.equal($('Status').textContent,'大会当番担当実績を削除しました。');
 $('Close').handlers.click();assert.equal(dlg.open,false);assert.equal($('Status').hidden,true);
 console.log('Tournament generated UI: exact years, empty fallback, folded bottom form, single status icon, clear-on-action and no ticket notice PASS');
};
