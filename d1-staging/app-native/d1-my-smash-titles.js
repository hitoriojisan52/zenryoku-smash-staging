/* Authenticated lifetime title computation; reuse authenticated match pages.
 * Never marks partial match totals as earned or writes any achievement. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),details=$('smashTitlesDetails'),notice=$('smashTitlesStatus'),more=$('smashTitlesMore'),refresh=$('smashTitlesRefresh');
 const call=(p,b)=>window.SMD1Transport.call('/api/my-smash/'+p,b),num=n=>Number.isSafeInteger(n)&&n>=0,el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const groups=[['earned','smashTitlesEarnedRows','smashTitlesEarnedCount'],['next','smashTitlesNextRows','smashTitlesNextCount'],['other','smashTitlesOtherRows','smashTitlesOtherCount']];
 function clearRows(){for(const [,row,count] of groups){$(row).replaceChildren();$(count).textContent='';}}
 let enabled=false,busy=false,serial=0,data=null,cursor=null,groupCursor=null,revision=null,matches=0,peers=new Set(),opponents=new Set(),complete=false;
 const status=(k,m)=>{notice.className='stage-system-message stage-system-message--'+k;notice.textContent=m;notice.hidden=!m;};
 function controls(){refresh.disabled=!enabled||busy;more.disabled=!enabled||busy;more.hidden=!data||complete||cursor===null&&groupCursor===null;}
 function clear(){serial++;enabled=false;busy=false;data=null;cursor=null;groupCursor=null;revision=null;matches=0;peers=new Set();opponents=new Set();complete=false;clearRows();status('neutral','');controls();}
 function ready(){enabled=true;controls();if(!data&&!busy)load();}
 const validGroupCursor=x=>typeof x==='string'&&x.length<=16000&&/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(x);
 function valid(v){return v&&Array.isArray(v.titles)&&v.titles.length===(v.entryTitlesAvailable===true?128:97)&&new Set(v.titles.map(x=>x.id)).size===v.titles.length&&(v.matchTitlesComplete===undefined||typeof v.matchTitlesComplete==='boolean')&&(v.matchTitleCursor===undefined||v.matchTitleCursor===null||v.matchTitlesComplete===false&&(v.matchTitleCursor==='start'||validGroupCursor(v.matchTitleCursor)))&&v.titles.every(x=>typeof x.name==='string'&&typeof x.category==='string'&&typeof x.condition==='string'&&typeof x.metric==='string'&&num(x.threshold)&&x.threshold>0&&(x.progress===null?x.earned===null:num(x.progress)&&x.earned===(x.progress>=x.threshold))&&(!Object.hasOwn(x,'earnedMembers')||num(x.earnedMembers))&&(v.matchTitlesComplete!==true||!['matches','pairs','opponents'].includes(x.metric)||num(x.progress)&&num(x.earnedMembers)));}
 function render(){
  clearRows();
  const next=new Map(),items=data.titles.map(x=>{
   const local=['matches','pairs','opponents'].includes(x.metric)&&data.matchTitlesComplete!==true,wait=local&&!complete;
   const v=wait?null:local?(x.metric==='matches'?matches:x.metric==='pairs'?peers.size:opponents.size):x.progress;
   return {x,v,wait,earned:v!==null&&v>=x.threshold};
  });
  for(const {x,v,earned} of items)if(v!==null&&!earned&&(!next.has(x.metric)||x.threshold<next.get(x.metric)))next.set(x.metric,x.threshold);
  const buckets={earned:[],next:[],other:[]};
  for(const item of items){const {x,v,earned}=item;buckets[earned?'earned':v!==null&&next.get(x.metric)===x.threshold&&Math.floor(v/x.threshold*100)>=1?'next':'other'].push(item);}
  for(const [kind,rowId,countId] of groups){
   const parent=$(rowId);$(countId).textContent=complete?buckets[kind].length+'種類':'集計途中';
   for(const {x,v,wait} of buckets[kind]){
    const r=el('div');r.className='smash-title-row smash-title-'+kind;
    const name=el('button',x.name);name.type='button';name.className='smash-title-name';name.title=x.name;name.setAttribute('aria-expanded','false');
    const owners=el('span',Number.isSafeInteger(x.earnedMembers)&&x.earnedMembers>=0?'獲得 '+x.earnedMembers+'名':'獲得人数 未集計');
    owners.className='smash-title-owners';
    const amount=el('small',wait?'集計途中':v===null?'準備中':v+' / '+x.threshold);amount.title=x.condition;
    const progress=el('div');progress.className='smash-title-progress';
    if(v!==null){
     const pct=Math.min(100,Math.floor(v/x.threshold*100)),meter=el('progress');meter.max=100;meter.value=pct;meter.setAttribute('aria-label',x.name+'の達成度');
     const label=el('span',pct+'%');label.className='smash-title-pct';progress.append(meter,label);
    }else progress.append(el('span','未集計'));
    const condition=el('small',x.condition);condition.className='smash-title-condition';condition.hidden=true;name.addEventListener('click',()=>{condition.hidden=!condition.hidden;name.setAttribute('aria-expanded',String(!condition.hidden));});
    r.append(name,owners,condition,amount,progress);parent.append(r);
   }
   if(!buckets[kind].length)parent.append(el('p','該当する称号なし'));
  }
 }
 async function matchPages(g){for(let i=0;i<4&&!complete;i++){
   if(groupCursor!==null){
    const old=groupCursor,v=await call('titles',{matchTitleCursor:old});if(g!==serial||!enabled)return;
    if(v?.matchTitlesComplete===true){
     const local=data.titles.filter(x=>['matches','pairs','opponents'].includes(x.metric));
     if(v.matchTitleCursor!==null||!Array.isArray(v.matchTitles)||v.matchTitles.length!==local.length||new Set(v.matchTitles.map(x=>x.id)).size!==local.length)throw Error();
     for(const x of v.matchTitles){const target=local.find(t=>t.id===x.id);if(!target||!num(x.progress)||!num(x.earnedMembers)||x.earned!==(x.progress>=target.threshold))throw Error();Object.assign(target,{progress:x.progress,earned:x.earned,earnedMembers:x.earnedMembers});}
     data.matchTitlesComplete=true;groupCursor=null;complete=true;render();continue;
    }
    if(v?.matchTitlesComplete===false&&v.matchTitlesLimited===true&&v.matchTitleCursor===null&&!Object.hasOwn(v,'matchTitles')){data.matchTitlesLimited=true;groupCursor=null;continue;}
    if(v?.matchTitlesComplete!==false||!validGroupCursor(v.matchTitleCursor)||v.matchTitleCursor===old||Object.hasOwn(v,'matchTitles'))throw Error();groupCursor=v.matchTitleCursor;continue;
   }
const old=cursor,v=await call('matches',{year:null,before:old,...(old===null?{}:{peerRevision:revision})});if(g!==serial||!enabled)return;
   if(v?.year!==null||!num(v.matches)||!Array.isArray(v.peers)||v.peers.length>1000||! /^[a-f0-9]{64}$/.test(v.peerRevision||'')||revision!==null&&v.peerRevision!==revision||v.nextBefore!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(v.nextBefore)||old!==null&&v.nextBefore>=old))throw Error();
   for(const p of v.peers){if(!/^[a-f0-9]{64}$/.test(p.peerKey||'')||!num(p.pairs)||!num(p.opponents))throw Error();if(p.pairs>0)peers.add(p.peerKey);if(p.opponents>0)opponents.add(p.peerKey);}
   matches+=v.matches;if(!num(matches))throw Error();revision=v.peerRevision;cursor=v.nextBefore;complete=cursor===null;render();}
 }
 async function load(append=false){if(!enabled||busy)return;const g=++serial;busy=true;if(!append){data=null;cursor=null;groupCursor=null;revision=null;matches=0;peers=new Set();opponents=new Set();complete=false;clearRows();for(const [,row,count] of groups)$(count).textContent='集計中';}controls();status('processing','通算称号を集計しています…');
  try{if(!append){const v=await call('titles',{});if(g!==serial||!enabled)return;if(!valid(v))throw Error();data=v;groupCursor=v.matchTitleCursor??null;if(v.matchTitlesComplete===true)complete=true;render();}
   await matchPages(g);if(g!==serial||!enabled)return;status(complete&&!data.matchTitlesLimited?'neutral':'warning',complete?(data.matchTitlesLimited?'全会員の対戦実績は集計上限を超えています。獲得人数は未集計です。':''):'試合・交流の称号は集計途中です。続きを確認してください。');
  }catch{if(g===serial){data=null;cursor=null;groupCursor=null;revision=null;complete=false;clearRows();for(const [,row,count] of groups)$(count).textContent='取得失敗';status('error','称号を取得できませんでした。更新してください。');}}finally{if(g===serial){busy=false;controls();}}
 }
 for(const d of [details,$('smashTitlesEarned'),$('smashTitlesOther')])d.addEventListener('toggle',()=>{if(d.open&&enabled&&!data)load();});refresh.addEventListener('click',()=>load());more.addEventListener('click',()=>load(true));
 window.SMD1MySmashTitles={clear,ready};clear();
})();
