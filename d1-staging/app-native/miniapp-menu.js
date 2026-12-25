'use strict';
(() => {
 const base='/d1-app/miniapp-menu', api='/d1-app/v1/miniapp-menu/', menuUrl='https://miniapp.line.me/2013279510-9W7sLmMY', officialLineUrl='https://lin.ee/sakOg0H';
 const roles={member:'メンバー',duty:'当番担当',admin:'管理者'};
 const tiles={
  member:[['attendance','参加連絡',0,4],['visitor','ビジター申請',1,2],['participants','参加者一覧',2,4],['match','対戦表閲覧',3,2]],
  duty:[['management','集金管理',4,4],['ledger','全体収支管理表',5,2],['reimbursement','立替精算',4,2],['participantManage','参加者管理',6,2],['matchManage','対戦表操作',3,2]],
  admin:[['scheduleMaster','練習日程マスタ',8,3],['visitorAdmin','ビジター管理',9,3],['access','利用者情報',10,3],['tournamentManage','大会管理',11,3]]
 };
 const extras={member:[['mySmash','マイ☆スマッシュ','reward-profile','活動記録・称号','smash-row'],['mySmashGacha','全力ガチャ','reward-gacha','','gacha-row']],duty:[['dutyManagement','その他管理機能',7]],admin:[['adminManagement','その他管理機能',7]]};
 const home=document.getElementById('homeContent'),note=document.getElementById('miniappNotice');
 const node=(t,c,v)=>{const e=document.createElement(t);if(c)e.className=c;if(v!==undefined)e.textContent=v;return e};
 let menu,summary,tab='member',generation=0,launching=false,shareBusy=false,stopRoleHold=()=>{};
 const timeout=ms=>AbortSignal.timeout(ms);
 async function request(path,body){
  const headers={'x-zs-request':'1'};
  if(body!==undefined)headers['content-type']='application/json';
  const r=await fetch(api+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin',cache:'no-store',redirect:'error',signal:timeout(15000)});
  if(!r.ok){
   const e=Error('menu-request');e.status=r.status;
   if(path==='exchange'&&r.status===401)try{
    const detail=(await r.json())?.detail;
    if(detail==='LINE_PROOF'||detail==='LOCAL_SESSION')e.exchangeDetail=detail;
   }catch{}
   throw e;
  }
  const response=await r.json();if(response.ok!==true)throw Error('menu-response');return response.data;
 }
 const button=(cls,fn)=>{const e=node('button',cls);e.type='button';e.addEventListener('click',fn);return e};
 const art=n=>node('span','art art-'+n);
 const arrow=()=>{const a=node('span','chevron','›');a.setAttribute('aria-hidden','true');return a};
 async function enter(id,practiceId){
  if(launching||!menu?.entries?.includes(id))return;
  launching=true;
  try{
   const {target}=await request('launch',{entry:id}),u=new URL(target,location.origin);
   if(u.origin!==location.origin||!u.pathname.startsWith('/d1-app/liff/')||u.hash)throw Error();
   const now=Date.now(),targetPath=u.pathname+u.search;
   if(id==='attendance'&&u.pathname==='/d1-app/liff/attendance.html'&&!u.search&&typeof practiceId==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(practiceId))u.searchParams.set('practiceId',practiceId);
   try{window.sessionStorage.setItem('zs-miniapp-nav-v1',JSON.stringify({target:targetPath,source:base,openedAt:now,until:now+900000,
    ...(id==='attendance'&&u.searchParams.has('practiceId')?{practiceId:u.searchParams.get('practiceId')}:{})}));}catch{}
   const saved={menuTab:tab,menuScroll:window.scrollY};
   try{window.sessionStorage.setItem('zs-miniapp-home-v1',JSON.stringify(saved));}catch{}
   try{window.history.replaceState({...history.state,...saved},'');}catch{}
   location.assign(u);
  }catch{launching=false;notice('この機能を開けませんでした。LINEから開き直してください。')}
 }
 function tile([id,title,icon,size],cls='menu-tile',desc=''){
  const t=button(cls,()=>enter(id));if(size)t.dataset.span=size;
  const label=node('span',size?'label':'',size?title:undefined);
  if(!size){label.append(node('strong','',title));if(desc)label.append(node('small','',desc))}
  t.append(art(icon),label);if(!size)t.append(arrow());return t;
 }
 const notice=t=>{note.textContent=t};
 function roleHold(pill){
  const events=new AbortController(),opts={signal:events.signal};
  let hold=null,timer;
  const cancel=()=>{hold=null;clearTimeout(timer);};
  stopRoleHold=()=>{cancel();events.abort();};
  pill.classList.add('role-pill-hold');
  pill.addEventListener('contextmenu',e=>e.preventDefault(),opts);
  pill.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0){cancel();return;}
   if(hold||launching||document.hidden)return;
   hold={id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now()};
   function fire(){
    if(!hold||document.hidden||!pill.isConnected){cancel();return;}
    const remaining=3000-(performance.now()-hold.at);
    if(remaining>0){timer=setTimeout(fire,remaining);return;}
    cancel();void enter('roleSwitch');
   }
   timer=setTimeout(fire,3000);
  },opts);
  window.addEventListener('pointermove',e=>{if(hold&&e.pointerId===hold.id&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>6)cancel();},opts);
  window.addEventListener('pointerdown',e=>{if(hold&&e.pointerId!==hold.id)cancel();},opts);
  window.addEventListener('pointerup',cancel,opts);window.addEventListener('pointercancel',cancel,opts);
  window.addEventListener('scroll',cancel,{...opts,capture:true,passive:true});
  window.addEventListener('pagehide',cancel,opts);window.addEventListener('blur',cancel,opts);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();},opts);
 }
 async function shareMenu(){
  if(shareBusy)return;
  const sdk=window.liff;
  if(typeof sdk?.shareTargetPicker!=='function'||sdk.isApiAvailable?.('shareTargetPicker')!==true){
   notice('この環境ではLINE共有をご利用いただけません。');return;
  }
  shareBusy=true;notice('');
  try{await sdk.shareTargetPicker([{type:'flex',altText:'全力☆スマッシュ 総合メニュー',
   contents:{type:'bubble',size:'mega',
    header:{type:'box',layout:'vertical',backgroundColor:'#102B49',paddingAll:'16px',contents:[{type:'text',text:'ZENRYOKU SMASH',size:'xs',weight:'bold',color:'#BCE7FF'},{type:'text',text:'🏸 全力☆スマッシュ',size:'xl',weight:'bold',color:'#FFFFFF',wrap:true}]},
    body:{type:'box',layout:'vertical',contents:[{type:'text',text:'総合メニュー',wrap:true,size:'lg',weight:'bold'},{type:'text',text:'全力☆スマッシュの総合メニューを開けます。',wrap:true,size:'sm',margin:'sm'}]},
    footer:{type:'box',layout:'vertical',contents:[{type:'button',style:'primary',color:'#1769AA',action:{type:'uri',label:'総合メニューを開く',uri:menuUrl}},{type:'button',style:'secondary',margin:'sm',action:{type:'uri',label:'公式LINEはこちら',uri:officialLineUrl}}]}}}]);}
  catch{notice('LINE共有を開けませんでした。LINEから開き直してください。');}
  finally{shareBusy=false;}
 }
 function practiceCard(){
  const state=summary?.practiceState;
  const wrapper=node('div','attendance-shell');wrapper.id='smashContent';
  const card=node('section','smash-card smash-next');wrapper.append(card);
  const top=node('div','smash-next-heading');top.append(node('h2','','次回練習'));card.append(top);
  if(!summary||state!=='ready'||!summary.practice){
   card.append(node('p','smash-note',!summary?'日程を取得しています…':state==='none'?'次回の練習日程は未登録です。':'日程を取得できませんでした。'));
   return wrapper;
  }
  const p=summary.practice, b={attending:'参加',undecided:'未定',absent:'欠席',unanswered:'未回答'}[p.answer];
  const c={attending:'attend',undecided:'undecided',absent:'absent',unanswered:'unanswered'}[p.answer];
  if(c&&c!=='unanswered')card.classList.add('choice-'+c);
  const badge=node('span','attendance-badge '+(c||''),b||'回答状況不明');
  const fee=p.answer==='attending'&&Number.isSafeInteger(p.fee)&&p.fee>0?node('span','amount','('+p.fee.toLocaleString('ja-JP')+'円)'):null;
  if(menu.entries.includes('attendance')){
   const openPractice=()=>enter('attendance',p.practiceId);
   const go=button('next-answer',openPractice);
   card.classList.add('smash-next-linked');
   card.addEventListener('click',e=>{if(!e.target.closest('a,button'))openPractice();});
   go.setAttribute('aria-label','参加連絡を開く');go.append(badge);if(fee)go.append(fee);go.append(arrow());top.append(go);
  }else{const status=node('div','next-answer');status.append(badge);if(fee)status.append(fee);top.append(status);}
  const box=node('div');box.id='smashNextPractice';
  const date=node('div','smash-next-date');date.append(node('strong','',p.dateLabel),node('span','','🕒 '+p.timeLabel));
  const end=node('div','attendance-calendar-final-row v8-next-details'),details=node('div','v8-next-meta');
  if(p.answer==='attending'&&['pending','allowed'].includes(p.parkingStatus))details.append(node('span','participant-parking-badge '+p.parkingStatus,p.parkingStatus==='allowed'?'駐車場利用可':'駐車場調整中'));
  if(p.remark)details.append(node('span','attendance-detail','📝 '+p.remark));
  details.append(node('span','attendance-detail','📍 '+p.place));end.append(details);
  try{
   const calendar=new URL(p.calendarUrl);
   if(calendar.origin==='https://calendar.google.com'&&calendar.pathname==='/calendar/render'&&calendar.searchParams.get('action')==='TEMPLATE'){
    const a=node('a','attendance-calendar-link','📅 Googleカレンダー連携');a.href=calendar.href;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';end.append(a);
   }
  }catch{}
  box.append(date,end);card.append(box);return wrapper;
 }
 function render(){
  stopRoleHold();home.replaceChildren();home.setAttribute('aria-busy','false');
  if(!menu||!Object.hasOwn(roles,menu.role)){
   const box=node('div','feature-card');
   const pending=menu?.state==='pending',fresh=menu?.state==='new';
   box.append(node('h2','',pending?'利用申請を受け付けました':fresh?'利用登録をお願いします':'LINE認証または利用権限を確認できません'),node('p','',pending?'承認後に総合メニューをご利用いただけます。':fresh?'登録後、管理者の承認をお待ちください。':'LINEから開き直してください。'));
   if((pending||fresh)&&menu.entries?.includes('registration'))box.append(tile(['registration',pending?'利用申請状況':'新規登録',9,0],'secondary-row'));
   home.append(box);return;
  }
  const tabs=Object.keys(roles).slice(0,Object.keys(roles).indexOf(menu.role)+1);if(!tabs.includes(tab))tab='member';
  const identity=node('div','menu-user'),pill=node('span','role-pill',roles[menu.role]+(menu.developer===true?' ・開発者':''));
  identity.append(node('span','',menu.displayName+'さん'),pill);
  if(menu.entries.includes('roleSwitch'))roleHold(pill);
  home.append(identity,practiceCard());
  const group=node('section','menu-group');group.dataset.section=tab;group.setAttribute('aria-label',roles[tab]+'メニュー');
  if(tabs.length===1)group.append(node('h2','','メンバーメニュー'));
  else {
   const nav=node('nav','menu-tabs');nav.setAttribute('role','tablist');nav.setAttribute('aria-label','権限別メニュー');
   for(const t of tabs){
    const a=button('tab',()=>{tab=t;render();document.getElementById('menu-tab-'+t)?.focus()});
    a.id='menu-tab-'+t;a.textContent=roles[t];a.setAttribute('role','tab');a.setAttribute('aria-controls','roleMenuPanel');a.setAttribute('aria-selected',String(t===tab));nav.append(a);
   }
   group.append(nav);
  }
  const panel=node('div');panel.id='roleMenuPanel';
  if(tabs.length>1){panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','menu-tab-'+tab)}
  if(menu.entries.includes('tournamentEntry')&&['open','after'].includes(summary?.tournament))
   panel.append(tile(['tournamentEntry','大会エントリー',11,0],'event-band',summary.tournament==='open'?'募集中の大会を確認':'募集終了・大会情報を確認'));
  const grid=node('div','menu-grid');for(const item of tiles[tab])if(menu.entries.includes(item[0]))grid.append(tile(item));
  panel.append(grid);
  for(const [id,label,icon,desc,cls] of extras[tab])if(menu.entries.includes(id))panel.append(tile([id,label,icon,0],'secondary-row '+(cls||''),desc));
  group.append(panel);home.append(group);
  const shortcut=button('shortcut',async()=>{
   try{if(typeof window.liff?.createShortcutOnHomeScreen!=='function')throw Error();notice('');await window.liff.createShortcutOnHomeScreen({url:menuUrl});}
   catch{notice('端末で追加できない場合は、LINEのメニューから「ホーム画面に追加」をお試しください。')}
  });shortcut.textContent='ホーム画面に追加';
  const share=button('shortcut mini-share',shareMenu);share.textContent='LINE共有';
  const actions=node('div','v8-menu-actions');actions.append(shortcut,share);home.append(actions);
 }
 // The developing channel has only openid/profile. requestAll must never
 // request email, messaging or any later/unverified additions.
 function knownConsentScope(sdk){
  const scopes=sdk.getContext?.()?.scope;
  return sdk.isInClient?.()===true&&Array.isArray(scopes)&&scopes.length===2&&scopes.includes('openid')&&scopes.includes('profile');
 }
 async function profilePermission(sdk){
  let timer;
  try{return (await Promise.race([sdk.permission.query('profile'),new Promise(resolve=>{timer=setTimeout(resolve,3000)})]))?.state;}
  finally{clearTimeout(timer);}
 }
 async function offerProfileConsent(rev,sdk){
  try{
   if(!sdk||typeof sdk.permission?.query!=='function'||typeof sdk.permission?.requestAll!=='function'||!knownConsentScope(sdk))return;
   if(await profilePermission(sdk)!=='prompt'||rev!==generation)return;
   const box=node('div','feature-card');
   box.append(node('h2','','LINEの許可を確認してください'),node('p','','LINEの本人確認に必要なプロフィールへのアクセスを、LINEの画面で許可できます。'));
   const allow=button('btn-blue',async()=>{
    if(allow.disabled||rev!==generation)return;
    allow.disabled=true;
    try{
     if(!knownConsentScope(sdk))throw Error();
     await sdk.permission.requestAll();
     if(rev!==generation)return;
     if(await profilePermission(sdk)!=='granted')throw Error();
     if(rev===generation)await open({restore:true,initialized:true,consentAttempted:true});
    }catch{if(rev===generation){allow.disabled=false;notice('LINEの許可を確認できませんでした。続ける場合はもう一度お試しください。');}}
   });
   allow.textContent='LINEで許可を確認する';box.append(allow);
   home.replaceChildren(box);notice('');
  }catch{/* Keep the established failure screen if the SDK state cannot be verified. */}
 }
 async function open({restore=false,reuse=false,initialized=false,consentAttempted=false}={}){
  const rev=++generation;
  let step='sdk';notice('');
  try{
   if(!reuse){
    const sdk=window.liff;if(!sdk)throw Error();
    if(!initialized){let timer;try{await Promise.race([sdk.init({liffId:'2013279510-9W7sLmMY',withLoginOnExternalBrowser:false}),new Promise((_,rej)=>{timer=setTimeout(rej,15000)})]);}finally{clearTimeout(timer)}}
    step='login';if(!sdk.isLoggedIn())throw Error();
    step='credentials';const idToken=sdk.getIDToken(),accessToken=sdk.getAccessToken();if(!idToken||!accessToken)throw Error();
    step='challenge';const {challenge}=await request('challenge',{});
    step='exchange';await request('exchange',{challenge,idToken,accessToken});
   }
   step='membership';menu=await request('context');
   if(rev!==generation)return;
   if(!Array.isArray(menu?.entries)||menu.state==='denied')throw Error();
   let saved=history.state;
   if(restore)try{saved=JSON.parse(window.sessionStorage.getItem('zs-miniapp-home-v1')||'null')??saved;}catch{}
   if(restore&&Object.hasOwn(roles,saved?.menuTab))tab=saved.menuTab;
   summary=undefined;render();
   if(Object.hasOwn(roles,menu.role)){
    const result=await request('summary').catch(()=>({practiceState:'error'}));
    if(rev!==generation)return;summary=result;render();
    if(restore)window.scrollTo(0,Number(saved?.menuScroll)||0);
   }
  }catch(e){if(rev===generation){menu=undefined;summary=undefined;render();const codes={sdk:'LINE接続',login:'LINEログイン状態',credentials:'LINEの認証情報',challenge:'認証セッションの開始',exchange:'LINE本人確認',membership:'会員・権限の確認'};const status=[401,403,404,405,409,415,429,500,503].includes(e?.status)?' / '+e.status:'';const info=step!=='exchange'?'':e?.exchangeDetail==='LINE_PROOF'?'（LINEの認証情報の検証）':e?.exchangeDetail==='LOCAL_SESSION'?'（アプリの認証セッション）':'';notice('確認できなかった箇所：'+codes[step]+status+info);if(!consentAttempted&&step==='exchange'&&e?.exchangeDetail==='LINE_PROOF')await offerProfileConsent(rev,window.liff);}}
 }
 document.getElementById('closeApp').addEventListener('click',()=>{
  if(window.liff?.isInClient?.()){try{window.liff.closeWindow();return}catch{}}
  notice('この画面を閉じて、LINEに戻ってください。');
 });
 window.addEventListener('pageshow',e=>{if(e.persisted){launching=false;void open({restore:true,reuse:true});}});
 void open({restore:true});
})();
