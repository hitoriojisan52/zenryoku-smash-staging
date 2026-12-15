/* Lazy lifetime title computation; reuse authenticated match pages.
 * Never marks partial match totals as earned or writes any achievement. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),details=$('smashTitlesDetails'),rows=$('smashTitlesRows'),notice=$('smashTitlesStatus'),count=$('smashTitlesCount'),more=$('smashTitlesMore'),refresh=$('smashTitlesRefresh');
 const call=(p,b)=>window.SMD1Transport.call('/api/my-smash/'+p,b),num=n=>Number.isSafeInteger(n)&&n>=0,el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 let enabled=false,busy=false,serial=0,data=null,cursor=null,revision=null,matches=0,peers=new Set(),complete=false;
 const status=(k,m)=>{notice.className='stage-system-message stage-system-message--'+k;notice.textContent=m;notice.hidden=!m;};
 function controls(){refresh.disabled=!enabled||busy;more.disabled=!enabled||busy;more.hidden=!data||complete||cursor===null;}
 function clear(){serial++;enabled=false;busy=false;data=null;cursor=null;revision=null;matches=0;peers=new Set();complete=false;rows.replaceChildren();count.textContent='';status('neutral','');controls();}
 function ready(){enabled=true;controls();if(details.open&&!data)load();}
 function valid(v){return v&&Array.isArray(v.titles)&&v.titles.length===(v.entryTitlesAvailable===true?37:30)&&new Set(v.titles.map(x=>x.id)).size===v.titles.length&&v.titles.every(x=>typeof x.name==='string'&&typeof x.category==='string'&&typeof x.condition==='string'&&typeof x.metric==='string'&&num(x.threshold)&&x.threshold>0&&(x.progress===null?x.earned===null:num(x.progress)&&x.earned===(x.progress>=x.threshold)));}
 function render(){rows.replaceChildren();let earned=0,pending=0,group=null;for(const x of data.titles){const v=x.metric==='matches'?matches:x.metric==='pairs'?peers.size:x.progress,wait=(x.metric==='matches'||x.metric==='pairs')&&!complete,ok=!wait&&v!==null&&v>=x.threshold;if(ok)earned++;if(wait||v===null)pending++;
   if(x.category!==group){group=x.category;const label=el('p',group);label.className='smash-title-group';rows.append(label);}
   const r=el('div');r.className='smash-title-row'+(ok?' earned':'');r.append(el('strong',(ok?'✓ ':'')+x.name),el('span',wait?'集計途中':v===null?'準備中':ok?'獲得済み':'未獲得'),el('small',x.condition+' ／ '+(v===null?'未集計':v+' / '+x.threshold)));rows.append(r);}
  count.textContent=earned+'/'+data.titles.length+(pending?'（一部未集計）':'');}
 async function matchPages(g){for(let i=0;i<4&&!complete;i++){const old=cursor,v=await call('matches',{year:null,before:old,...(old===null?{}:{peerRevision:revision})});if(g!==serial||!enabled)return;
   if(v?.year!==null||!num(v.matches)||!Array.isArray(v.peers)||v.peers.length>1000||! /^[a-f0-9]{64}$/.test(v.peerRevision||'')||revision!==null&&v.peerRevision!==revision||v.nextBefore!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(v.nextBefore)||old!==null&&v.nextBefore>=old))throw Error();
   for(const p of v.peers){if(!/^[a-f0-9]{64}$/.test(p.peerKey||'')||!num(p.pairs))throw Error();if(p.pairs>0)peers.add(p.peerKey);}
   matches+=v.matches;if(!num(matches))throw Error();revision=v.peerRevision;cursor=v.nextBefore;complete=cursor===null;render();}
 }
 async function load(append=false){if(!enabled||busy)return;const g=++serial;busy=true;if(!append){data=null;cursor=null;revision=null;matches=0;peers=new Set();complete=false;rows.replaceChildren();count.textContent='';}controls();status('processing','通算称号を集計しています…');
  try{if(!append){const v=await call('titles',{});if(g!==serial||!enabled)return;if(!valid(v))throw Error();data=v;render();}
   await matchPages(g);if(g!==serial||!enabled)return;status(complete?'neutral':'warning',complete?'':'試合・交流の称号は集計途中です。続きを確認してください。');
  }catch{if(g===serial){data=null;cursor=null;revision=null;complete=false;rows.replaceChildren();count.textContent='';status('error','称号を取得できませんでした。更新してください。');}}finally{if(g===serial){busy=false;controls();}}
 }
 details.addEventListener('toggle',()=>{if(details.open&&enabled&&!data)load();});refresh.addEventListener('click',()=>load());more.addEventListener('click',()=>load(true));
 window.SMD1MySmashTitles={clear,ready};clear();
})();
