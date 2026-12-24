'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
module.exports=async function(assets){
 const src=assets['live.js'],a=src.indexOf('function collectionFilter_('),b=src.indexOf('function updateFooter()',a);
 assert.ok(a>=0&&b>a);
 const main=assets['live.html'].match(/<main\b[^>]*>[\s\S]*?<\/main>/)?.[0];assert.ok(main);
 const css=['style.css','live-access.css','live-access-v2.css','stage-ui.css','d1-sky-premium.css'].map(k=>assets[k]).join('\n');
 const cashMenu=assets['live.html'].match(/<button\b[^>]*id="cashCounter"[^>]*>[\s\S]*?<\/button>/)?.[0];assert.ok(cashMenu);
 const inline=[...assets['live.html'].matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
 const script=String.raw`
 const $=id=>document.getElementById(id),check=(v,m)=>{if(!v)throw Error(m)};
 const M={sortParticipants:rows=>rows,normalizeName:n=>n.replace(/ /g,''),CATEGORY_LABEL:{member:'メンバー'}};
 const S={practiceId:'PR-FAKE-001',actor:{role:'duty',collectionAvailable:true,receiptAvailable:true},pending:new Set(),overview:{practice:{practiceId:'PR-FAKE-001',date:'2026-12-24',place:'架空会場',hours:4},ledger:{status:'open',canConfirm:true,adjustment:30,expense:123456},collectionAccess:{canCollect:true},attendingCount:15,completedCount:3,participants:Array.from({length:15},(_,i)=>({participantId:'fictional'+i,number:i+1,name:i===0?'架空超長い氏名超長い氏名':'架空'+i,nameKana:'カクウ'+i,category:'member',fee:500,attending:true,collectionCompleted:i<3,memo:i===0?'備考':undefined}))}};
 const yen=n=>Number(n).toLocaleString('ja-JP')+'円',today=()=> '2026-12-24',setupLongPress=()=>{},clearAmountNotice_=()=>{},setPayment=()=>Promise.resolve(),showPaymentError_=()=>{},renderAdjustment_=(n)=>{$('adjustment').value=n},updateFooter=()=>{$('expenseDisplay').textContent='支出：'+yen(S.overview?.ledger?.expense||0)};
 try{
  $('d1DutyTodo').hidden=false;renderHome();
  const list=$('list'),adj=$('adjustment'),details=$('d1DutyTodo').querySelector('details'),cards=()=>[...list.querySelectorAll('.participant-card')];
  check(details.open&&cards().length===15,'initial rows and TODO');
  const before=list.clientHeight;details.open=false;const after=list.clientHeight;check(after>before,'collapsed list gains height');
  collectionFilter_('uncollected');check(cards().filter(x=>!x.hidden).length===12,'filter retains list');
  check(list.contains(adj)&&list.lastElementChild.contains(adj),'adjustment follows rows in scroll');
  list.scrollTop=list.scrollHeight;check(adj.getBoundingClientRect().bottom<=list.getBoundingClientRect().bottom+2,'adjustment reachable');
  const first=cards().find(c=>!c.hidden),name=first.querySelector('.participant-card-name'),kana=first.querySelector('.participant-card-kana'),box=first.querySelector('input[type=checkbox]');
  check(Math.abs(name.getBoundingClientRect().left-kana.getBoundingClientRect().left)<2,'name-kana aligned');
  check(name.getBoundingClientRect().right<=box.getBoundingClientRect().left+1,'checkbox no overlap');
  check(getComputedStyle($('reimbursementBtn')).display==='none'&&!$('reimbursementBtn').hidden,'other direct route preserved');
  check(getComputedStyle($('expenseDisplay')).whiteSpace==='nowrap'&&$('expenseDisplay').scrollWidth<=$('expenseDisplay').clientWidth+1,'expense value fits');
  renderHome();check(!details.open&&$('adjustment')===adj&&cards().filter(x=>!x.hidden).length===12,'refresh retains collapse/filter and input identity');
  S.overview.ledger.status='confirmed';renderHome();check(cards().every(c=>c.querySelector('input').disabled)&&adj.disabled,'confirmed lock');
  S.overview.practice=null;renderHome();check($('adjustment')===adj&&cards().length===0,'empty render preserves amount input');
  check(document.documentElement.scrollWidth<=innerWidth+1,'no horizontal scroll');
  $('result').textContent='COLLECTION_PASS';
 }catch(e){$('result').textContent='FAIL '+e.message}
 `;
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);assert.ok(bin,'Chromium required');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'1249-collection-'));
 try{for(const [width,height,zoom] of [[360,800,1],[680,1600,2]]){
  const file=path.join(dir,'collection-'+zoom+'.html'),html='<!doctype html><meta charset="utf-8"><style>'+css+'\n'+inline+'\nbody{zoom:'+zoom+'}</style><body class="stage-ui" data-sky-theme="premium-sport">'+main.replace(/<script\b[\s\S]*?<\/script>/g,'')+'<div hidden>'+cashMenu+'</div><pre id="result" hidden>PENDING</pre><script>'+src.slice(a,b)+'\n'+script+'</script></body>';fs.writeFileSync(file,html);
  await require('./exact-browser-fixture.cjs')({bin,file,width,height,profile:path.join(dir,'chrome-'+zoom),resultId:'result',expected:'COLLECTION_PASS'});
 }}finally{fs.rmSync(dir,{recursive:true,force:true});}
 console.log('#1249 collection actual markup/style/render: fixed footer, TODO collapse, filter, high zoom, adjustment reachability, lock PASS');
};
