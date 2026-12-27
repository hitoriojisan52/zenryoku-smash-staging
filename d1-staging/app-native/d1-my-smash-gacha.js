/* Candidate owner UI; separate server feature flag. No personal-data cache. */
(function(){
 'use strict';
 if(document.body?.dataset?.smashStore!=='true')return;
 const writes=document.body.dataset.smashWrite==='true',autoInit=document.body.dataset.smashAutoInit==='true';
 const $=id=>document.getElementById(id),section=$('smashGacha'),call=(p,b)=>window.SMD1Transport.call('/api/my-smash/'+p,b),notice=$('smashGachaStatus');
 const images=window.SMD1MySmashImageUI?.create?.({call,changed:()=>controls()});
 const reveal=window.SMD1MySmashReveal?.create?.({call,changed:()=>controls()});
 const effects=['none','glow','sparkle','warm','mono','cool','vivid','soft','sepia','neon','gold','hologram'];
 const rare=['N','R','SR','UR','LR'],labels={first_card:'初回登録',practice:'練習参加',duty:'当番',shuttle:'シャトル担当',practice_bonus:'練習参加ボーナス',practice_adjust:'練習参加訂正',duty_adjust:'当番訂正',shuttle_adjust:'シャトル担当訂正',practice_bonus_adjust:'練習参加ボーナス訂正',visitor_adjust:'ビジター招致訂正',visitor:'ビジター招致',tournament:'大会当番実績',tournament_entry:'大会参加実績',manual:'開発者付与',draw:'ガチャ',exchange:'重複交換'};
 // Fixed sample IDs; visual gallery and native selection stay synchronized.
 const sampleIds=Array.from({length:24},(_,i)=>'S'+String(i+1).padStart(2,'0')),sampleButtons=[];
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);return e;};
 let wallet=null,closed=false,busy=false,storageOK=false,pending=null,exchangeButtons=[],confirmAction=null,rewardsPending=false,initialOn=true;
 const status=(k,m)=>{notice.className='stage-system-message stage-system-message--'+k;notice.textContent=m;notice.hidden=!m;};
 const key=()=>wallet&&'zs-smash-operation-v1:'+wallet.viewerKey;
 function readPending(){if(!key())throw Error();const v=localStorage.getItem(key());if(v===null)return null;const p=JSON.parse(v);if(!p||Object.keys(p).length!==2||!uuid(p.operationId)||!['profile','draw','exchange'].includes(p.kind))throw Error();return p;}
 function clearPending(p){const v=readPending();if(v?.operationId!==p.operationId||v.kind!==p.kind)throw Error();localStorage.removeItem(key());pending=null;}
 function controls(){
  const d=!writes||busy||closed||!wallet||!storageOK||!!pending,p=wallet?.profile,uninitialized=autoInit&&p?.version===0,active=wallet?.program==='active';
  $('smashDraw').disabled=d||rewardsPending||!!reveal?.active()||!active||!wallet?.eligible||wallet?.drawState!=='running'||wallet.balance<1;
  $('smashProfileSave').disabled=d||uninitialized||!active||!$('smashCardName').value.trim()||!$('smashSample').value||!effects.includes($('smashEffect').value)||!!images?.pending()||!!images&&!images.ready();
  $('smashResolve').hidden=!pending;$('smashResolve').disabled=busy||closed||!storageOK;
  $('smashGachaRefresh').disabled=busy||closed;
  for(const id of ['smashCardName','smashEffect'])$(id).disabled=d;
  const on=p?.consent==='accepted'?p.ownerEnabled:uninitialized?false:initialOn;$('smashOwnerOn').disabled=d||uninitialized||!active;$('smashOwnerOn').setAttribute('aria-pressed',String(!!on));$('smashOwnerOn').textContent=on?'ON':'OFF';$('smashOwnerWarning').hidden=!!on;
  $('smashImageMode').disabled=d||!images;$('smashSampleOptions').hidden=$('smashImageMode').value!=='sample';$('smashSample').disabled=d||$('smashImageMode').value!=='sample';$('smashImagePanel').hidden=!images||$('smashImageMode').value!=='upload';
  images?.controls(d,busy||closed||!wallet||!!pending,active);
  $('smashPreviewName').textContent=$('smashCardName').value;$('smashPreviewCreator').textContent=p?.creatorKana?p.creatorKana:'';$('smashImagePreview').setAttribute('data-effect',$('smashEffect').value||'none');
  for(const b of sampleButtons){b.disabled=$('smashSample').disabled;b.setAttribute('aria-pressed',String(b.value===$('smashSample').value));}
  reveal?.controls(busy||closed||!wallet||!!pending);
  for(const b of exchangeButtons)b.disabled=d||!active||!wallet?.eligible;
 }
 function clean(){reveal?.clear();images?.clear();for(const id of ['smashCatalog','smashOwned','smashExchangeCards','smashTickets'])$(id).replaceChildren();for(const id of ['smashBalance','smashBonus','smashAvailability','smashRevealText'])$(id).textContent='';$('smashCardName').value='';$('smashOwnerOn').setAttribute('aria-pressed','false');$('smashOwnerOn').textContent='OFF';$('smashImageMode').value='sample';$('smashArena').hidden=$('smashTicketPanel').hidden=true;$('smashEffect').value='none';$('smashPreviewName').textContent='';$('smashPreviewCreator').textContent='';$('smashSample').value='';$('smashRevealCreator').textContent='';$('smashImagePreview').replaceChildren();$('smashReveal').hidden=true;exchangeButtons=[];}
 function confirm(message,fn){if(busy||closed||confirmAction)return;$('smashGachaConfirmText').textContent=message;confirmAction=fn;$('smashGachaConfirm').showModal();}
 function dismiss(){confirmAction=null;if($('smashGachaConfirm').open)$('smashGachaConfirm').close();}
 $('smashGachaCancel').addEventListener('click',dismiss);$('smashGachaConfirm').addEventListener('cancel',()=>{confirmAction=null;});
 $('smashGachaOk').addEventListener('click',()=>{const f=confirmAction;dismiss();if(f)return f();});
 const valid=w=>!!w&&/^[a-f0-9]{64}$/.test(w.viewerKey)&&Number.isSafeInteger(w.balance)&&Number.isSafeInteger(w.nextBonus)&&w.nextBonus>=1&&w.nextBonus<=(w.bonusEvery??5)&&[3,5].includes(w.bonusEvery??5)&&Number.isSafeInteger(w.catalogOwned)&&w.catalogOwned>=0&&[36,80].includes(w.catalogTotal??36)&&w.catalogOwned<=(w.catalogTotal??36)&&['active','inactive','retired'].includes(w.program)&&['running','paused'].includes(w.drawState)&&typeof w.eligible==='boolean'&&w.profile&&Number.isSafeInteger(w.profile.version)&&['unaccepted','accepted','withdrawn'].includes(w.profile.consent)&&typeof w.profile.name==='string'&&typeof w.profile.ownerEnabled==='boolean'&&Array.isArray(w.cards)&&w.cards.every(c=>rare.includes(c.rarity)&&typeof c.cardId==='string'&&typeof c.name==='string'&&Number.isSafeInteger(c.quantity)&&c.quantity>=0)&&Array.isArray(w.history)&&w.history.every(x=>Object.hasOwn(labels,x.kind)&&Number.isSafeInteger(x.delta)&&typeof x.at==='string'&&(x.kind!=='manual'||typeof x.reason==='string'&&!!x.reason.trim()&&x.reason.length<=200));
 function card(c){const e=el('div');e.className='smash-collectible '+c.rarity+(c.quantity?'':' unowned');const pic=c.quantity?window.SMD1MySmashArt?.image?.(c.artKey):null;const art=pic||el('span',c.quantity?'🏸':'？');art.className='smash-card-art';e.setAttribute('data-effect',effects.includes(c.effect)?c.effect:'none');e.append(el('strong',c.rarity),art,el('span',c.quantity?c.name:'未獲得'),el('span',c.quantity+'枚'));if(c.quantity&&c.rarity==='SR'&&c.creatorKana){const maker=el('small',c.creatorKana);maker.className='smash-creator';e.append(maker);}images?.bindCard(c,e,art);return e;}
 function history(w){const box=$('smashTickets');box.replaceChildren();for(const x of w.history.slice(0,20)){const line=el('div');line.className='smash-line';line.append(el('span',(window.SMDate?.dateTimeJst?.(x.at)||x.at.slice(0,10))+' '+(x.kind==='manual'?x.reason:labels[x.kind])),el('span',(x.delta>0?'+':'')+x.delta+'枚'));box.append(line);}}
 function render(w){
  if(!valid(w))throw Error();reveal?.clear();images?.clear();wallet=w;section.hidden=false;if(document.body.dataset.smashSamples==='true'){if(!Array.isArray(w.samples)||!w.samples.length)throw Error();renderSamples(w.samples,w.profile.sampleId);}
  try{pending=readPending();storageOK=true;}catch{storageOK=false;pending=null;}
  $('smashBalance').textContent='チケット '+w.balance+'枚';$('smashBonus').textContent='練習参加'+(w.bonusEvery??5)+'回ボーナスまであと '+w.nextBonus+'回';
  $('smashAvailability').textContent=w.program==='retired'?'ガチャは終了しました。':w.program!=='active'?'ガチャの準備中です。':autoInit&&w.profile.version===0?'初期カードが未作成です。管理者へご連絡ください。':w.profile.consent!=='accepted'?'マイカードの排出設定を確認してください。':!w.eligible?'ガチャにはカード排出ONが必要です。':w.drawState!=='running'?'ガチャは一時停止中です。':'排出確率 N50% / R30% / SR15% / UR4% / LR1%';
  $('smashArena').hidden=$('smashTicketPanel').hidden=w.profile.consent!=='accepted'||!w.profile.ownerEnabled;$('smashCardName').value=w.profile.name;$('smashSample').value=w.profile.sampleId||(document.body.dataset.smashSamples==='true'?(w.samples.find(x=>x.slotId==='S16'||x.sampleId==='S16')||w.samples[0]).sampleId:'S16');$('smashEffect').value=effects.includes(w.profile.effect)?w.profile.effect:'none';$('smashImageMode').value=images&&w.profile.hasImage?'upload':'sample';if((!autoInit||w.profile.version!==0)&&(w.profile.consent!=='accepted'||!w.profile.ownerEnabled))$('smashProfileDetails').open=true;$('smashCatalogTitle').textContent='N/Rカード図鑑 '+w.catalogOwned+'/'+(w.catalogTotal??36);
  $('smashCatalog').replaceChildren();$('smashOwned').replaceChildren();$('smashExchangeCards').replaceChildren();exchangeButtons=[];
  for(const c of w.cards){
   $(['N','R'].includes(c.rarity)?'smashCatalog':'smashOwned').append(card(c));
   if(c.quantity>=4){const row=el('div'),button=el('button','交換する');row.className='smash-exchange-row';button.type='button';button.className='btn-blue';button.disabled=true;button.setAttribute('aria-label',c.name+'3枚をチケット1枚に交換する');
    exchangeButtons.push(button);button.addEventListener('click',()=>{if(button.disabled||!exchangeButtons.includes(button)||confirmAction||!wallet?.eligible||wallet.program!=='active')return;return mutate('exchange',{cards:[{cardId:c.cardId,quantity:3}]});});row.append(el('span',c.rarity+' '+c.name+'（'+c.quantity+'枚）'),button);$('smashExchangeCards').append(row);}
  }
  if(!exchangeButtons.length){const empty=el('p','交換できるカードはありません。');empty.className='smash-note';$('smashExchangeCards').append(empty);}
  images?.render(w);if(!images)samplePreview();history(w);window.SMD1MySmashAdmin?.setup?.(w.viewerKey);if(!storageOK)status('error','端末の保存領域を利用できないため、変更操作を停止しました。');else if(pending)status('warning','前回の操作結果を確認してください。');controls();
 }
 async function fetchWallet(settle=false){let w=await call('wallet',{offset:0});if(closed)return false;if(!valid(w))throw Error();let warning=false;if(writes&&settle&&w.program==='active'&&w.profile.consent==='accepted'){try{const res=await call('settle',{viewerKey:w.viewerKey});rewardsPending=res?.mayHaveMore===true;warning=rewardsPending;w=await call('wallet',{offset:0});}catch{warning=true;rewardsPending=true;}}if(!closed)render(w);return warning;}
 async function load(){if(busy||closed)return;busy=true;controls();status('processing','チケットとカードを読み込んでいます…');try{const warning=await fetchWallet(true);if(!closed&&storageOK&&!pending)status(warning?'warning':'neutral',warning?'チケット実績の確認が終わっていません。更新してください。':'');}catch{if(!closed){clean();wallet=null;storageOK=false;window.SMD1MySmashAdmin?.close?.();section.hidden=false;status('error','チケット情報を取得できませんでした。更新してください。');}}finally{busy=false;controls();}}
 async function completed(p,r){
  if(!r||r.operationId!==p.operationId)throw Error();
  if(r.cancelled!==true){if(p.kind==='draw'&&r.stopped!==true&&(!rare.includes(r.rarity)||typeof r.cardId!=='string'))throw Error();if(p.kind==='profile'&&!Number.isSafeInteger(r.version))throw Error();if(p.kind==='exchange'&&![3,5].includes(r.exchanged))throw Error();}
  const identity=wallet.viewerKey;clearPending(p);if(closed)return;try{await fetchWallet();}catch(e){if(p.kind!=='exchange'||r.cancelled===true)throw e;clean();wallet=null;storageOK=false;status('warning','交換は完了しました。最新の所持カードとチケットを読み込めなかったため、更新してください。');return;}if(closed||wallet.viewerKey!==identity)return;
  if(r.cancelled===true){status('success','未完了の操作を取り消しました。');return;}if(r.stopped===true){status('warning','排出条件を満たさないためガチャを停止しました。');return;}
  if(p.kind==='draw'){status('neutral','');const c=wallet.cards.find(x=>x.cardId===r.cardId);if(reveal)reveal.show({rarity:r.rarity,name:c?.name||'カードを獲得しました',artKey:c?.artKey,cardId:r.cardId,hasImage:c?.hasImage,effect:c?.effect,creatorKana:r.rarity==='SR'?c?.creatorKana:'',viewerKey:wallet.viewerKey});else{$('smashReveal').className='smash-reveal '+r.rarity;$('smashRevealText').textContent=r.rarity+' '+(c?.name||'カードを獲得しました');$('smashRevealCreator').textContent=r.rarity==='SR'&&c?.creatorKana?c.creatorKana:'';$('smashReveal').hidden=false;}return;}
  status('success',p.kind==='profile'&&r.awarded===5?'保存しました。初回チケット5枚獲得！':p.kind==='profile'?'設定を保存しました。':'交換しました。');
 }
 async function mutate(kind,body){if(!writes||busy||closed||!wallet||!storageOK||pending)return;busy=true;controls();status('processing','保存しています…');try{if(readPending())throw Error();const p={operationId:crypto.randomUUID(),kind};localStorage.setItem(key(),JSON.stringify(p));pending=readPending();if(!pending||pending.operationId!==p.operationId)throw Error();const r=await call(kind,{...body,viewerKey:wallet.viewerKey,operationId:p.operationId});await completed(p,r);}catch(e){if(!closed){try{pending=readPending();}catch{storageOK=false;}const reason=window.SMD1Errors?.rejectedMessage(e)||'';status('error',(reason?reason+' ':'')+(pending?'保存結果を確認してください。再実行は行わないでください。':'処理できませんでした。更新してください。'));}}finally{busy=false;controls();}}
 async function resolve(cancel=false){if(busy||closed||!pending||!wallet)return;busy=true;controls();status('processing','保存結果を確認しています…');const p=pending;try{const v=await call(cancel?'cancel':'lookup',{viewerKey:wallet.viewerKey,operationId:p.operationId,...(cancel?{kind:p.kind}:{})});if(v?.found===true&&v.kind===p.kind)await completed(p,v.result);else if(v?.found===false&&!cancel){busy=false;controls();confirm('確定結果が見つかりません。未完了操作を取り消しますか？ 既に確定した操作は保持されます。',()=>resolve(true));}else throw Error();}catch{if(!closed)status('error','結果を確認できませんでした。再実行せず、再度確認してください。');}finally{busy=false;controls();}}
 function renderSamples(items,prior=null){const gallery=$('smashSampleGallery');gallery.replaceChildren();$('smashSample').replaceChildren();sampleButtons.length=0;const choices=items.slice();if(prior&&!choices.some(x=>x.sampleId===prior))choices.push({sampleId:prior,name:'現在のイラスト（旧版・選択停止）'});
 for(const [i,item] of choices.entries()){
  const id=item.sampleId,option=el('option',item.name);option.value=id;$('smashSample').append(option);
  const button=el('button');button.type='button';button.className='smash-sample-choice';button.value=id;button.disabled=true;button.setAttribute('aria-pressed','false');button.setAttribute('aria-label',item.name);
  const pic=window.SMD1MySmashArt?.image?.(id);if(pic)button.append(pic);button.append(el('span',String(i+1)));
  button.addEventListener('click',()=>{if(button.disabled||$('smashSample').disabled)return;$('smashSample').value=id;$('smashSample').dispatchEvent(new Event('change'));controls();});gallery.append(button);sampleButtons.push(button);
 }
 $('smashSample').value=prior||choices[0]?.sampleId||'';}
 renderSamples(sampleIds.map((id,i)=>({sampleId:id,name:'サンプル '+(i+1)})));
 function samplePreview(){const box=$('smashImagePreview');box.replaceChildren();const pic=window.SMD1MySmashArt?.image?.($('smashSample').value);if(pic)box.append(pic);}
 $('smashCardName').addEventListener('input',controls);$('smashSample').addEventListener('change',()=>{if(!images)samplePreview();controls();});$('smashEffect').addEventListener('change',controls);$('smashImageMode').addEventListener('change',controls);
 $('smashProfileSave').addEventListener('click',()=>{if($('smashProfileSave').disabled)return;const p=wallet.profile,body={expectedVersion:p.version,consent:'accepted',ownerEnabled:p.consent==='accepted'?p.ownerEnabled:initialOn,displayName:$('smashCardName').value.trim(),sampleId:$('smashSample').value,effect:$('smashEffect').value,creatorVisible:true,...images?.fields()};confirm('マイカード設定を保存しますか？ 名称・画像・作成者カナは獲得した他の会員にも表示されます。',()=>mutate('profile',body));});
 $('smashOwnerOn').addEventListener('click',()=>{if($('smashOwnerOn').disabled)return;const p=wallet.profile;if(p.consent!=='accepted'){initialOn=!initialOn;controls();return;}const on=!p.ownerEnabled;confirm(on?'カード排出をONにしますか？':'カード排出をOFFにしますか？ ガチャ・新規チケット獲得ができなくなります。',()=>mutate('profile',{expectedVersion:p.version,consent:'accepted',ownerEnabled:on,displayName:p.name,sampleId:p.sampleId,effect:p.effect||'none',creatorVisible:p.creatorVisible===true,...(on&&p.developerStopped&&document.body.dataset.smashManaged==='true'?{resumeStopped:true}:{})}));});
 $('smashDraw').addEventListener('click',()=>{if(!$('smashDraw').disabled)confirm('チケット1枚を使ってガチャを引きますか？',()=>mutate('draw',{}));});
 if(!reveal)$('smashSkip').addEventListener('click',()=>{$('smashReveal').hidden=true;});$('smashGachaRefresh').addEventListener('click',load);$('smashResolve').addEventListener('click',()=>resolve());
 window.addEventListener?.('pagehide',()=>{reveal?.clear();images?.clear();});window.addEventListener?.('pageshow',e=>{if(e.persisted)window.location.reload();});
 $('smashClose').addEventListener('click',()=>{closed=true;dismiss();clean();section.hidden=true;window.SMD1MySmashAdmin?.close?.();window.location.replace('/d1-app/liff/my-smash.html');});section.hidden=false;load();
})();
