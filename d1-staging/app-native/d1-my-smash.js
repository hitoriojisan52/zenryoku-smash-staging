/* Read-only personal activity and completed-match pages; no persistent cache. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),year=$('smashYear'),reload=$('smashReload'),content=$('smashContent'),notice=$('smashStatus'),moreMatch=$('smashMoreMatches'),moreHistory=$('smashMoreHistory');
 const call=(name,body)=>window.SMD1Transport.call('/api/my-smash/'+name,body);
 const num=n=>Number.isSafeInteger(n)&&n>=0,date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x),validCursor=(x,old)=>x===null||date(x)&&(old===null||x<old);
 let busy=false,closed=false,selected=null,historyCursor=null,matchCursor=null,peerRevision=null,matches=0,anonPairs=0,anonOpponents=0,peers=new Map();
 const el=(tag,cls,value)=>{const n=document.createElement(tag);n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
 function row(parent,left,right){const n=el('div','smash-line');n.append(el('span','',left),el('span','',right));parent.append(n);}
 function metric(parent,label,value){const n=el('div','smash-metric');n.append(el('span','',label),el('strong','',value));parent.append(n);}
 function status(kind,message){notice.className='stage-system-message stage-system-message--'+kind;notice.textContent=message;notice.hidden=!message;}
 function controls(){year.disabled=busy||closed;reload.disabled=busy||closed;moreHistory.disabled=busy||closed;moreMatch.disabled=busy||closed;}
 function clear(){window.SMD1MySmashTitles?.clear();content.hidden=true;for(const id of ['smashTotals','smashContribution','smashMonths','smashHistory','smashPeers'])$(id).replaceChildren();historyCursor=null;matchCursor=null;peerRevision=null;matches=0;anonPairs=0;anonOpponents=0;peers=new Map();}
 function showActivity(v,old){
  const t=v?.totals,fields=['practices','hours','venues','duty','shuttle','visitors','tournaments'];
  if(v?.year!==selected||!t||fields.some(k=>!num(t[k]))||!Array.isArray(v.history)||!Array.isArray(v.months)||!validCursor(v.nextBefore,old)||v.history.some(x=>!date(x.date)||typeof x.place!=='string'||!num(x.hours)))throw Error();
  if(old===null){
   for(const [k,label,unit] of [['practices','参加回数','回'],['hours','練習時間','時間'],['venues','会場数','か所']])metric($('smashTotals'),label,t[k]+unit);
   for(const [k,label,unit] of [['duty','当番','回'],['shuttle','シャトル担当','回'],['tournaments','大会当番','回'],['visitors','ビジター招致（延べ）','人']])metric($('smashContribution'),label,t[k]+unit);
   for(const m of v.months){if(!/^\d{4}-\d{2}$/.test(m.month)||!num(m.practices)||!num(m.hours))throw Error();row($('smashMonths'),m.month.replace('-','/'),m.practices+'回 / '+m.hours+'時間');}
   if(!v.months.length)row($('smashMonths'),'記録なし','');
  }
  for(const x of v.history)row($('smashHistory'),window.SMDate.date(x.date)+' '+x.place,x.hours+'時間');
  if(old===null&&!v.history.length)row($('smashHistory'),'記録なし','');
  historyCursor=v.nextBefore;moreHistory.hidden=historyCursor===null;
 }
 function showMatches(v,old){
  if(v?.year!==selected||!num(v.matches)||!num(v.anonymousPairs)||!num(v.anonymousOpponents)||!Array.isArray(v.peers)||!validCursor(v.nextBefore,old)||! /^[a-f0-9]{64}$/.test(v.peerRevision||'')||old!==null&&v.peerRevision!==peerRevision)throw Error();
  peerRevision=v.peerRevision;
  for(const p of v.peers){
   if(!/^[a-f0-9]{64}$/.test(p.peerKey)||typeof p.name!=='string'||!p.name||!num(p.pairs)||!num(p.opponents))throw Error();
   const n=peers.get(p.peerKey)||{name:p.name,pairs:0,opponents:0};n.name=p.name;n.pairs+=p.pairs;n.opponents+=p.opponents;peers.set(p.peerKey,n);
  }
  matches+=v.matches;anonPairs+=v.anonymousPairs;anonOpponents+=v.anonymousOpponents;matchCursor=v.nextBefore;
  $('smashMatchTotal').textContent=(matchCursor===null?'':'集計途中：')+matches+'試合 / ペア '+[...peers.values()].filter(p=>p.pairs>0).length+'人 / 対戦相手 '+[...peers.values()].filter(p=>p.opponents>0).length+'人（有効会員）';
  $('smashAnonymous').textContent='匿名のペア '+anonPairs+'回・対戦相手 '+anonOpponents+'回';
  const list=$('smashPeers');list.replaceChildren();
  for(const p of [...peers.values()].sort((a,b)=>b.pairs-a.pairs||b.opponents-a.opponents||a.name.localeCompare(b.name,'ja')))row(list,p.name,'ペア '+p.pairs+' / 対戦 '+p.opponents);
  if(!peers.size)row(list,'該当する会員記録なし','');
  moreMatch.hidden=matchCursor===null;
 }
 function failed(e){clear();status('error',e?.status===409?'会員情報が更新されました。更新ボタンで再読み込みしてください。':e?.status===403||e?.status===404?'この機能は現在利用できません。':'記録を取得できませんでした。更新してください。');}
 async function load(){
  if(busy||closed)return;busy=true;controls();clear();status('processing','個人活動記録を読み込んでいます…');
  const current=new Date(Date.now()+9*3600000).getUTCFullYear();selected=year.value==='all'?null:year.value==='previous'?current-1:current;
  try{const [a,m]=await Promise.all([call('activity',{year:selected,before:null}),call('matches',{year:selected,before:null})]);if(closed)return;showActivity(a,null);showMatches(m,null);content.hidden=false;window.SMD1MySmashTitles?.ready();status('neutral','');}catch(e){if(!closed)failed(e);}finally{busy=false;controls();}
 }
 async function more(kind){
  const cursor=kind==='activity'?historyCursor:matchCursor;if(busy||closed||cursor===null)return;
  busy=true;controls();status('processing','続きを読み込んでいます…');
  try{const v=await call(kind,{year:selected,before:cursor,...(kind==='matches'?{peerRevision}:{})});if(closed)return;if(kind==='activity')showActivity(v,cursor);else showMatches(v,cursor);status('neutral','');}catch(e){if(!closed)failed(e);}finally{busy=false;controls();}
 }
 $('smashClose').addEventListener('click',()=>{closed=true;clear();notice.hidden=true;year.parentElement.hidden=true;$('smashClosed').hidden=false;controls();try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}try{window.close();}catch{}});
 window.addEventListener?.('pagehide',()=>window.SMD1MySmashTitles?.clear());window.addEventListener?.('pageshow',e=>{if(e.persisted)window.location.reload();});
 year.addEventListener('change',load);reload.addEventListener('click',load);moreMatch.addEventListener('click',()=>more('matches'));moreHistory.addEventListener('click',()=>more('activity'));load();
})();
