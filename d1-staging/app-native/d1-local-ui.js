/* Native-only local controls; no data mutation or fetch on filtering/copy. */
(function(w){
 'use strict';
 const $=id=>document.getElementById(id);
 function filter(el,rows,key,options,rerender,initial='all'){
  if(!el)return rows;
  const selected=options.some(([id])=>id===el.dataset.filter)?el.dataset.filter:initial;
  el.dataset.filter=selected;
  el.replaceChildren();
  for(const [id,label] of options){const b=document.createElement('button');b.type='button';b.className='btn-outline';b.setAttribute('aria-pressed',String(id===selected));b.textContent=label;const n=document.createElement('span');n.textContent=String(id==='all'?rows.length:rows.filter(x=>x[key]===id).length);b.append(n);b.addEventListener('click',()=>{const focused=initial==='attend'&&document.activeElement===b;el.dataset.filter=id;rerender();if(focused)el.querySelector('button[aria-pressed="true"]')?.focus({preventScroll:true});});el.append(b);}
  return selected==='all'?rows:rows.filter(x=>x[key]===selected);
 }
 // Shared roster controls. Other filters retain their existing all default.
 const rosterStates={attend:['参加','attending'],undecided:['未定','undecided'],absent:['欠席','absent']};
 const rosterOptions=[['all','全件'],['attend','参加'],['undecided','未定'],['absent','欠席']];
 function participantSearch(el){return el?.id?$(el.id+'Search'):null;}
 function normalizeRosterSearch(value){return String(value??'').normalize('NFKC').replace(/\s/gu,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).toLocaleLowerCase('ja');}
 const kanaGroups=[['あ','あいうえおぁぃぅぇぉゔ'],['か','かきくけこがぎぐげごゕゖ'],['さ','さしすせそざじずぜぞ'],['た','たちつてとだぢづでどっ'],['な','なにぬねの'],['は','はひふへほばびぶべぼぱぴぷぺぽ'],['ま','まみむめも'],['や','やゆよゃゅょ'],['ら','らりるれろ'],['わ','わをんゎ']];
 const memberKana=Object.freeze({keys:Object.freeze(['全',...kanaGroups.map(([k])=>k),'他']),group:value=>{const first=normalizeRosterSearch(value)[0];return (first&&kanaGroups.find(([,chars])=>chars.includes(first))?.[0])||'他';}});
 function participantFilter(el,rows,rerender){
  const search=participantSearch(el),kana=el?.id?$(el.id+'Kana'):null;
  if(search){search.disabled=false;search.oninput=rerender;}
  const term=normalizeRosterSearch(search?.value);
  if(!kana){
   const visible=filter(el,rows,'attendanceStatus',rosterOptions,rerender,'attend');
   return term?visible.filter(p=>[p.name,p.nameKana].some(v=>normalizeRosterSearch(v).includes(term))):visible;
  }
  const focusIndex=Array.from(kana.children).indexOf(document.activeElement);
  const key=memberKana.keys.includes(kana.dataset.kana)?kana.dataset.kana:'全';kana.dataset.kana=key;
  kana.replaceChildren();
  for(const v of memberKana.keys){
   const b=document.createElement('button');b.type='button';b.className='btn-outline';b.textContent=v;
   b.setAttribute('aria-label',v==='全'?'全件':v==='他'?'カナ未登録・その他':v+'行');b.setAttribute('aria-pressed',String(v===key));
   b.addEventListener('click',()=>{kana.dataset.kana=v;rerender();});kana.append(b);
  }
  if(focusIndex>=0)kana.children[focusIndex]?.focus({preventScroll:true});
  const visible=rows.filter(p=>(key==='全'||memberKana.group(p.nameKana)===key)&&(!term||[p.name,p.nameKana].some(v=>normalizeRosterSearch(v).includes(term))));
  return filter(el,visible,'attendanceStatus',rosterOptions,rerender,'all');
 }
 function suspendParticipantFilter(el){const search=participantSearch(el);if(search){search.disabled=true;search.oninput=null;}const kana=el?.id?$(el.id+'Kana'):null;if(kana)kana.replaceChildren();}
 function resetParticipantFilter(el){if(el){suspendParticipantFilter(el);const search=participantSearch(el),kana=$(el.id+'Kana');if(search)search.value='';if(kana)kana.dataset.kana='全';el.dataset.filter=kana?'all':'attend';el.replaceChildren();}}
 function visitorSearch(target,rows){
  const prefix='visitorAdmin',search=$(prefix+'Search'),count=$(prefix+'SearchCount'),practice=$(prefix+'Practice');
  if(!search||!count)return;
  if(search.dataset.practice!==practice?.value){search.dataset.practice=practice?.value||'';search.value='';}
  const cards=Array.from(target.children);search.disabled=!rows.length;
  const apply=()=>{
   const current=Array.from(target.children);
   if(cards.length!==rows.length||current.length!==cards.length||cards.some((card,j)=>current[j]!==card)){count.textContent='';return;}
   const term=normalizeRosterSearch(search.value);let shown=0;
   cards.forEach((card,j)=>{const r=rows[j];card.hidden=!!term&&![r.name,r.nameKana,r.requestedByName,r.requestedByNameKana].some(v=>normalizeRosterSearch(v).includes(term));if(!card.hidden)shown++;});
   count.textContent=term?shown+' / '+rows.length+'件'+(shown?'':'（該当なし）'):'';
  };
  search.oninput=rows.length?apply:null;apply();
 }
 function suspendVisitorSearch(prefix,reset=false){
  const search=$(prefix+'Search'),count=$(prefix+'SearchCount');
  if(search){search.disabled=true;search.oninput=null;if(reset)search.value='';}if(count)count.textContent='';
 }
 function participantManagementDetails(card,content){
  const detail=document.createElement('details'),summary=document.createElement('summary');
  detail.className='native-participant-management-details';const head=card.firstElementChild;summary.className=head.className;summary.append(...head.childNodes);head.remove();detail.append(summary,content);card.append(detail);return card;
 }
 const rosterNumber=p=>p.attendanceStatus==='attend'&&Number.isSafeInteger(p.number)&&p.number>0?String(p.number):'';
 function sizeParticipantNumbers(list,people){
  const digits=people.reduce((max,p)=>Math.max(max,rosterNumber(p).length),0);
  list.style.setProperty('--roster-number-width',digits?'calc('+digits+'ch + 0.7ch)':'0px');
  list.style.setProperty('--roster-number-gap',digits?'4px':'0px');
 }
 function participantCard(p,categoryLabel){
  const node=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n;};
  const card=node('article','','participant-card-item'),head=node('div','','participant-card-title');
  const who=node('span','','participant-card-person'),group=node('span','','participant-card-name-group');
  const state=rosterStates[p.attendanceStatus]||rosterStates[p.attending?'attend':'absent'];
  const category=node('span',categoryLabel,'participant-card-category');
  let categoryItem=category;
  if(p.attendanceStatus==='attend'&&Number.isSafeInteger(p.fee)&&p.fee>0){
   categoryItem=node('span','','participation-category-stack');
   categoryItem.append(category,node('small','('+p.fee.toLocaleString('ja-JP')+'円)','participation-fee'));
  }
  group.append(node('span',p.name,'participant-card-name'),categoryItem,node('small',p.nameKana||'カナ未登録','participant-card-kana'));
  if(p.attendanceStatus==='attend'&&['pending','allowed'].includes(p.parkingState))group.append(node('span',p.parkingState==='allowed'?'駐車場利用可':'駐車場調整中','participant-parking-badge '+p.parkingState));
  if(typeof p.memo==='string'&&p.memo.trim())group.append(node('span','📝 '+p.memo,'participant-card-memo'));
  const number=rosterNumber(p);
  who.append(node('span',number?number+'.':'','participant-card-number'),group);
  head.append(who,node('span',state[0],'participant-card-attendance is-'+state[1]));card.append(head);return card;
 }
 function scheduleText(rows,month){
  if(!/^\d{4}-\d{2}$/.test(month)||!Array.isArray(rows)||!rows.length)return '';
  const [y,m]=month.split('-').map(Number);
  const fmt=t=>String(Number(t.slice(0,2)))+t.slice(2);
  const days='日月火水木金土';
  if(rows.some(r=>!r.date?.startsWith(month+'-')||!/^\d{2}:\d{2}$/.test(r.startTime)||!/^\d{2}:\d{2}$/.test(r.endTime)||typeof r.place!=='string'))return '';
  return y+'年'+m+'月\n'+rows.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime)).map(r=>m+'/'+Number(r.date.slice(-2))+'('+days[new Date(r.date+'T00:00:00Z').getUTCDay()]+')'+fmt(r.startTime)+'～'+fmt(r.endTime)+'@'+r.place).join('\n');
 }
 let snapshot='',snapshotMonth='';
 function schedule(rows,month){snapshot=scheduleText(rows,month);snapshotMonth=month;const b=$('scheduleCopy');if(b)b.disabled=!snapshot;}
 // Share only the public LIFF entry. The recipient authenticates as themselves.
 function attendanceShareMessage(liffId){
  if(!/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(liffId||''))throw Error('invalid LIFF');
  const uri='https://liff.line.me/'+liffId+'?entry=attendance';
  const label='参加予定を回答する';
  return {type:'flex',altText:'全力☆スマッシュ 参加連絡',contents:{type:'bubble',size:'mega',
   header:{type:'box',layout:'vertical',backgroundColor:'#102B49',paddingAll:'16px',contents:[{type:'text',text:'ZENRYOKU SMASH',size:'xs',weight:'bold',color:'#BCE7FF'},{type:'text',text:'🏸 全力☆スマッシュ',size:'xl',weight:'bold',color:'#FFFFFF',wrap:true}]},
   body:{type:'box',layout:'vertical',spacing:'md',contents:[{type:'text',text:'参加連絡',size:'lg',weight:'bold',color:'#20374B',wrap:true},{type:'text',text:'練習への参加予定をご回答ください。',size:'sm',color:'#526475',wrap:true}]},
   footer:{type:'box',layout:'vertical',spacing:'sm',contents:[{type:'button',style:'primary',color:'#087AB8',action:{type:'uri',label,uri}}]}}};
 }
 let shareReady=false,sharing=false,shareEpoch=0,sdkPromise=null;
 const sdkUrl='https://static.line-scdn.net/liff/edge/2/sdk.js';
 function validLiffId(){const id=document.body?.dataset?.liffId;return /^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(id||'')?id:'';}
 function scheduleShareReady(ready){shareReady=ready===true;shareEpoch++;syncShare();}
 function syncShare(){const b=$('scheduleLineShare');if(b)b.disabled=!shareReady||sharing||!validLiffId();}
 function getSdk(){
  if(w.liff)return Promise.resolve(w.liff);
  if(sdkPromise)return sdkPromise;
  const task=new Promise((resolve,reject)=>{
   let script=document.querySelector('script[src="'+sdkUrl+'"]'),timer;
   const done=()=>{clearTimeout(timer);if(w.liff)resolve(w.liff);else reject(Error('sdk unavailable'));};
   const fail=()=>{clearTimeout(timer);script.remove();reject(Error('sdk unavailable'));};
   if(!script){script=document.createElement('script');script.src=sdkUrl;script.async=true;script.addEventListener('load',done,{once:true});script.addEventListener('error',fail,{once:true});timer=setTimeout(fail,15000);document.head.append(script);}
   else{script.addEventListener('load',done,{once:true});script.addEventListener('error',fail,{once:true});timer=setTimeout(fail,15000);}
  });
  sdkPromise=task;return task.finally(()=>{if(sdkPromise===task)sdkPromise=null;});
 }
 function shareStatus(kind,text){
  const n=$('schedulePageStatus')||$('scheduleCopyStatus');if(!n)return;
  // The management copy/share notice is a screen-level notice. Reuse the
  // owner's common region, including when a read/error notice already exists.
  const owner=n.closest?.('dialog[data-popup-kind="screen"]');
  if(owner)w.SMStageUX?.messageRegion?.(owner);
  n.className='stage-system-message stage-system-message--'+kind;n.hidden=false;n.textContent=text;
 }
 function bindScheduleShare(isCurrent){
  const button=$('scheduleLineShare');if(!button)return;
  syncShare();
  button.addEventListener('click',async()=>{
   if(button.disabled||!shareReady||sharing||!isCurrent()||w.SMStageUX.isBusy())return;
   sharing=true;syncShare();const epoch=shareEpoch;let pickerOpened=false;
   const current=()=>shareReady&&epoch===shareEpoch&&isCurrent();
   try{
    const id=validLiffId(),message=attendanceShareMessage(id),sdk=await getSdk();
    if(!current())return;
    let timer;try{await Promise.race([sdk.init({liffId:id}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('sdk timeout')),15000);})]);}finally{clearTimeout(timer);}
    if(!current())return;
    if(!sdk.isInClient?.()||!sdk.isLoggedIn?.()||!sdk.isApiAvailable?.('shareTargetPicker')){shareStatus('warning','LINE共有を利用できません。LINEから開き直すか、共有機能の設定を確認してください。');return;}
    pickerOpened=true;const result=await sdk.shareTargetPicker([message],{isMultiple:true});
    if(current()){if(result?.status==='success')shareStatus('success','LINEで共有しました。');else shareStatus('neutral','共有の送信結果は確認されていません。');}
   }catch{if(current())shareStatus('warning',pickerOpened?'共有結果を確認できません。LINEのトークを確認してください。':'LINE共有を開始できません。LINEから開き直してください。');}
   finally{sharing=false;syncShare();}
  });
 }
 function setup(actor){const open=$('d1ArchiveHubOpen');if(open){open.hidden=actor?.developerAvailable!==true;open.disabled=open.hidden;}}
 function bind(){
  const b=$('scheduleCopy'),month=$('scheduleMonth');if(b&&month){
   b.addEventListener('click',async()=>{if(b.disabled||month.disabled||month.value!==snapshotMonth||!snapshot)return;
    try{await navigator.clipboard.writeText(snapshot);shareStatus('success','✅ 日程をコピーしました。');}
    catch{shareStatus('error','❌ コピーできませんでした。');}
   });
   if(!$('schedulePageStatus')&&!$('scheduleCopyStatus')){const n=document.createElement('p');n.id='scheduleCopyStatus';n.className='stage-system-message stage-system-message--neutral';n.setAttribute('role','status');month.closest('.ledger-controls').before(n);}
  }
  $('d1ArchiveHubOpen')?.addEventListener('click',()=>$('d1ArchiveHub').showModal());
  $('d1ArchiveHubClose')?.addEventListener('click',()=>$('d1ArchiveHub').close());
 }
 w.SMD1LocalUI=Object.freeze({filter,memberKana,participantFilter,suspendParticipantFilter,resetParticipantFilter,sizeParticipantNumbers,participantCard,participantManagementDetails,visitorSearch,suspendVisitorSearch,schedule,scheduleText,setup,scheduleShareReady,bindScheduleShare});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
})(window);
