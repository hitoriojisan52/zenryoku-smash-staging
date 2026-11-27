/* Developer-only UI, never invokes management routes unless the authenticated
 * HTML shell provides the flag. All writes have explicit confirmation and
 * durable terminal lookup. No member names, amounts or reasons stored locally. */
(function(){
 'use strict';
 if(document.body?.dataset?.smashAdmin!=='true'||document.body?.dataset?.smashStore!=='true')return;
 const writes=document.body.dataset.smashWrite==='true',imageEnabled=document.body.dataset.smashImage==='true',validationOnly=document.body.dataset.smashValidation==='true',managed=document.body.dataset.smashManaged==='true',samplesEnabled=document.body.dataset.smashSamples==='true';
 const $=id=>document.getElementById(id),section=$('smashAdmin'),status=(k,m)=>{const e=$('smashAdminStatus');e.className='stage-system-message stage-system-message--'+k;e.textContent=m;e.hidden=!m;};
 const call=(p,b)=>window.SMD1Transport.call('/api/my-smash/admin/'+p,b),el=(tag,s)=>{const e=document.createElement(tag);if(s!==undefined)e.textContent=String(s);return e;};
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
 const actions=['publication','start','retire','pause','resume','grant','formal','stop','editProfile','lr','editCard','lrConfigure','sampleManage'];
 let viewer=null,state=null,pending=null,storageOK=false,busy=false,serial=0,choices=[],confirmAction=null,lrInputs=[],lrPicture=null,lrReading=false,lrGen=0,samplePicture=null,sampleReading=false,sampleGen=0;
 const key=()=>viewer&&'zs-smash-admin-v1:'+viewer;
 function journal(){if(!key())throw Error();const raw=localStorage.getItem(key());if(raw===null)return null;const p=JSON.parse(raw);if(!p||Object.keys(p).length!==2||!uuid(p.operationId)||!actions.includes(p.action))throw Error();return p;}
 function clear(p){const j=journal();if(j?.operationId!==p.operationId||j.action!==p.action)throw Error();localStorage.removeItem(key());pending=null;}
 const member=()=>state?.members.find(x=>x.memberId===$('smashAdminMember').value);
 function fillSampleSelect(id,prior=null,initial=false){const sel=$(id);sel.replaceChildren();if(initial){const o=el('option','部長カード・初期イラスト');o.value='LR-ART-INITIAL';sel.append(o);}const list=(state?.samples||[]).filter(x=>x.selectable);for(const x of list){const o=el('option',x.name);o.value=x.sampleId;sel.append(o);}if(prior&&!list.some(x=>x.sampleId===prior)){const o=el('option','現在のイラスト（旧版・選択停止）');o.value=prior;sel.append(o);}sel.value=prior||(initial?'LR-ART-INITIAL':list[0]?.sampleId||'');}
 const selectedCard=()=>state?.cards?.find(c=>c.cardId===$('smashAdminCardSelect').value);
 function cardPreview(){const box=$('smashAdminCardArtPreview');box.replaceChildren();const img=window.SMD1MySmashArt?.image?.($('smashAdminCardArt').value);if(img)box.append(img);}
 function resetCard(){const c=selectedCard(),art=$('smashAdminCardArt');art.replaceChildren();$('smashAdminCardName').value=c?.name||'';if(c){const keys=c.rarity==='LR'?['LR-ART-INITIAL',...Array.from({length:24},(_,i)=>'S'+String(i+1).padStart(2,'0'))]:Array.from({length:c.rarity==='N'?24:12},(_,i)=>c.rarity+'-'+String(i+1).padStart(2,'0'));for(const k of keys){const o=el('option',k);o.value=k;art.append(o);}art.value=c.artKey;}cardPreview();}
 for(let i=1;i<=24;i++){const o=el('option','サンプル '+i);o.value='S'+String(i).padStart(2,'0');$('smashAdminLRArt').append(o);}
 function lrCards(){return state?.lrCards||[];}
 function lrPreview(){const box=$('smashAdminLRPreview');$('smashAdminLRPreviewName').textContent=$('smashAdminLRName').value.trim()||'カード名称';box.replaceChildren();const upload=managed&&$('smashAdminLRImageMode').value==='upload';let img;if(upload&&lrPicture){img=el('img');img.src='data:image/jpeg;base64,'+lrPicture.base64;img.alt='新しいLR画像';}else if(!upload)img=window.SMD1MySmashArt?.image?.($('smashAdminLRArt').value);if(img)box.append(img);box.setAttribute('data-effect',managed?$('smashAdminLREffect').value:'none');}
 function resetLrImage(){lrGen++;lrPicture=null;lrReading=false;$('smashAdminLRFile').value='';$('smashAdminLRImageMode').value='sample';$('smashAdminLREffect').value='none';$('smashAdminLRImageStatus').textContent='';}
 function lrWeights(){const mode=$('smashAdminLRMode').value,removed=$('smashAdminLRDelete').value,weights=lrInputs.filter(x=>mode!=='remove'||x.cardId!==removed).map(x=>({cardId:x.cardId,weight:Number(x.input.value)}));if(mode==='add')weights.push({cardId:'NEW',weight:Number($('smashAdminLRNewWeight').value)});return weights;}
 function renderLr(){const list=$('smashAdminLRWeights'),select=$('smashAdminLRDelete');list.replaceChildren();select.replaceChildren();lrInputs=[];for(const c of lrCards()){const row=el('label');row.className='smash-lr-weight';const inp=el('input');inp.type='number';inp.min='1';inp.max='100';inp.step='1';inp.value=String(c.weight??0);inp.addEventListener('input',controls);row.append(el('span',c.name),inp);list.append(row);lrInputs.push({cardId:c.cardId,input:inp});const o=el('option',c.name);o.value=c.cardId;select.append(o);}select.value=lrCards()[0]?.cardId||'';$('smashAdminLRMode').value=lrCards().length?'weights':'add';$('smashAdminLRName').value='';$('smashAdminLRNewWeight').value=lrCards().length?'':'100';resetLrImage();if(samplesEnabled)fillSampleSelect('smashAdminLRArt',null,true);lrPreview();}
 const selectedSample=()=>state?.samples?.find(x=>x.slotId===$('smashAdminSampleSlot').value);
 function samplePreview(){if(!samplesEnabled)return;const box=$('smashAdminSamplePreview');box.replaceChildren();if(samplePicture){const a=el('img');a.src='data:image/jpeg;base64,'+samplePicture.base64;a.alt='新しいサンプル';box.append(a);}else{const a=window.SMD1MySmashArt?.image?.(selectedSample()?.sampleId);if(a)box.append(a);}}
 function resetSample(){if(!samplesEnabled)return;sampleGen++;sampleReading=false;samplePicture=null;$('smashAdminSampleFile').value='';$('smashAdminSampleStatus').textContent='';const x=selectedSample();$('smashAdminSampleName').value=x?.name||'';samplePreview();}
 function renderSample(){if(!samplesEnabled)return;if(!Array.isArray(state.samples))throw Error();const sel=$('smashAdminSampleSlot'),prior=sel.value;sel.replaceChildren();const n=el('option','＋ 新しいサンプルを追加');n.value='';sel.append(n);for(const x of state.samples){const o=el('option',x.name+(x.selectable?'':'（選択停止）'));o.value=x.slotId;sel.append(o);}sel.value=state.samples.some(x=>x.slotId===prior)?prior:'';resetSample();}
 function controls(){
  const m=member(),s=state?.state,disabled=!writes||busy||!state||!storageOK||!!pending||!viewer;
  if(samplesEnabled){$('smashAdminSamples').hidden=false;const prior=selectedSample(),blocked=disabled||sampleReading;for(const id of ['smashAdminSampleSlot','smashAdminSampleName','smashAdminSampleFile'])$(id).disabled=blocked;$('smashAdminSampleSave').disabled=blocked||!$('smashAdminSampleName').value.trim()||!prior&&!samplePicture||!!prior&&!samplePicture&&prior.name===$('smashAdminSampleName').value.trim()&&prior.selectable;}
  $('smashAdminStart').disabled=disabled||s?.program!=='inactive';$('smashAdminRetire').disabled=validationOnly||disabled||s?.program!=='active';
  $('smashAdminPause').disabled=disabled||s?.program!=='active'||s?.drawState!=='running';$('smashAdminResume').disabled=disabled||s?.program!=='active'||s?.drawState!=='paused'||s?.poolReady!==1;
  $('smashAdminPublication').hidden=managed;$('smashAdminScopeSave').disabled=managed||validationOnly||disabled||$('smashAdminScope').value==='limited'&&!choices.some(x=>x.checked);
  $('smashAdminFormal').hidden=managed;$('smashAdminFormal').disabled=managed||disabled||!m?.developer;$('smashAdminFormal').textContent=m?.formal?'正式管理者指定を解除':'正式管理者に指定';
  $('smashAdminStop').disabled=disabled||!m?.profileVersion||managed&&(!m.ownerEnabled||m.consent!=='accepted'||m.developerStopped);$('smashAdminStop').textContent=managed?'マイカード排出OFF':m?.developerStopped?'個別停止を解除':'個別停止';
  const n=Number($('smashAdminAmount').value);
  $('smashAdminGrant').disabled=disabled||s?.program!=='active'||!m||m.consent!=='accepted'||!m.ownerEnabled||m.developerStopped||!Number.isSafeInteger(n)||n<1||n>1000||!$('smashAdminReason').value.trim();
  const lrMode=$('smashAdminLRMode').value,removing=lrMode==='remove',adding=lrMode==='add',weights=lrWeights(),total=weights.reduce((n,x)=>n+x.weight,0),upload=managed&&$('smashAdminLRImageMode').value==='upload';
  $('smashAdminLRCustom').hidden=!managed;$('smashAdminLRUpload').hidden=!upload;
  for(const id of ['smashAdminLRImageMode','smashAdminLREffect','smashAdminLRFile'])$(id).disabled=disabled||!managed||!adding||lrReading;
  $('smashAdminLRDeletePanel').hidden=!removing;$('smashAdminLRAddPanel').hidden=!adding;$('smashAdminLRTotal').textContent='LR内合計 '+total+' / 100（全体の排出率は1%）';
  $('smashAdminLRSave').disabled=disabled||!['weights','add','remove'].includes(lrMode)||removing&&lrCards().length<=1||adding&&(!$('smashAdminLRName').value.trim()||lrCards().length>=100||managed&&(lrReading||upload&&!lrPicture))||total!==100||!weights.length||weights.some(x=>!Number.isInteger(x.weight)||x.weight<1||x.weight>100);
  for(const x of lrInputs)x.input.disabled=disabled||removing&&x.cardId===$('smashAdminLRDelete').value;
  for(const id of ['smashAdminLRMode','smashAdminLRDelete','smashAdminLRNewWeight'])$(id).disabled=disabled;
  const card=selectedCard(),name=$('smashAdminCardName').value.trim(),art=$('smashAdminCardArt').value;
  $('smashAdminCardSelect').disabled=disabled||!state?.cards?.length;
  for(const id of ['smashAdminCardName','smashAdminCardArt'])$(id).disabled=disabled||!card;
  $('smashAdminCardSave').disabled=disabled||!card||!name||!art||name===card.name&&art===card.artKey;
  $('smashAdminStart').hidden=!!s&&s.program!=='inactive';
  $('smashAdminPause').hidden=!!s&&s.drawState!=='running';$('smashAdminResume').hidden=!!s&&s.drawState!=='paused';
  $('smashAdminRetire').hidden=validationOnly;
  $('smashAdminResolve').hidden=!pending;$('smashAdminResolve').disabled=busy||!storageOK;$('smashAdminRefresh').disabled=busy||!viewer;
  for(const id of ['smashAdminScope','smashAdminMember','smashAdminAmount','smashAdminReason','smashAdminLRName','smashAdminLRArt'])$(id).disabled=disabled;
  if(validationOnly||managed)$('smashAdminScope').disabled=true;
  if(upload)$('smashAdminLRArt').disabled=true;
  for(const c of choices)c.disabled=managed||validationOnly||disabled||$('smashAdminScope').value!=='limited';
  $('smashAdminMemberInfo').textContent=m?m.name+'：'+m.balance+'枚 / '+(m.consent==='accepted'?(m.ownerEnabled?'排出ON':'排出OFF'):'未了承・撤回')+(m.developerStopped&&!managed?' / 管理停止中':''):'';
 }
 function dismiss(){confirmAction=null;if($('smashAdminConfirm').open)$('smashAdminConfirm').close();}
 function confirm(message,f){if(busy||!viewer||confirmAction)return;$('smashAdminConfirmText').textContent=message;confirmAction=f;$('smashAdminConfirm').showModal();}
 $('smashAdminCancel').addEventListener('click',dismiss);$('smashAdminConfirm').addEventListener('cancel',()=>{confirmAction=null;});$('smashAdminOk').addEventListener('click',()=>{const f=confirmAction;dismiss();if(f)return f();});
 function clean(){window.SMD1MySmashAudit?.close();state=null;lrInputs=[];resetLrImage();if(samplesEnabled){$('smashAdminSampleSlot').replaceChildren();resetSample();}$('smashAdminLRWeights').replaceChildren();$('smashAdminLRDelete').replaceChildren();$('smashAdminLRPreview').replaceChildren();pending=null;storageOK=false;choices=[];for(const id of ['smashAdminMember','smashAdminAllowlist','smashAdminCardPreview','smashAdminCardSelect','smashAdminCardArt','smashAdminCardArtPreview'])$(id).replaceChildren();for(const id of ['smashAdminState','smashAdminPools','smashAdminMemberInfo','smashAdminLR'])$(id).textContent='';for(const id of ['smashAdminAmount','smashAdminReason','smashAdminLRName','smashAdminCardName'])$(id).value='';}
 function close(){serial++;viewer=null;dismiss();clean();section.hidden=true;busy=false;controls();}
 function render(v){
  if(!v?.state||!Number.isSafeInteger(v.state.version)||!['developer','limited','all'].includes(v.state.scope)||!['active','inactive','retired'].includes(v.state.program)||!['running','paused'].includes(v.state.drawState)||!Array.isArray(v.members)||v.members.some(x=>typeof x.memberId!=='string'||typeof x.name!=='string'||!Number.isSafeInteger(x.balance))||!v.pools)throw Error();
  const prev=$('smashAdminMember').value;state=v;window.SMD1MySmashAudit?.setup(viewer);section.hidden=false;try{pending=journal();storageOK=true;}catch{storageOK=false;pending=null;}
  $('smashPreviewNote').hidden=writes;
  const cards=$('smashAdminCardPreview');cards.replaceChildren();for(const c of v.cards||[]){const e=el('div');e.className='smash-collectible '+c.rarity;const pic=window.SMD1MySmashArt?.image?.(c.artKey)||el('span','🏸');pic.className='smash-card-art';e.append(el('strong',c.rarity),pic,el('span',c.name));cards.append(e);}
  const selector=$('smashAdminCardSelect'),oldCard=selector.value;selector.replaceChildren();for(const c of v.cards||[]){const o=el('option',c.rarity+' '+c.name);o.value=c.cardId;selector.append(o);}selector.value=(v.cards||[]).some(c=>c.cardId===oldCard)?oldCard:v.cards?.[0]?.cardId||'';resetCard();
  const s=v.state,program={inactive:'未開始',active:'稼働中',retired:'完全廃止'};
  $('smashAdminState').textContent='プログラム：'+program[s.program]+'\nガチャ：'+(s.drawState==='running'?'稼働中':'停止中')+'\n抽選条件：'+(s.poolReady===1?'成立':'未成立');
  $('smashAdminPools').textContent=['N','R','SR','UR','LR'].map(r=>r+' '+(v.pools[r]||0)+'種').join(' / ')+(managed?'':' ／ 正式管理者 '+s.formalAdmins+'人');
  $('smashAdminScope').value=s.scope;const list=$('smashAdminAllowlist');list.replaceChildren();list.className='smash-admin-choices';choices=[];
  $('smashAdminMember').replaceChildren();
  for(const m of v.members){const option=el('option',m.name);option.value=m.memberId;$('smashAdminMember').append(option);const label=el('label'),check=el('input');check.type='checkbox';check.value=m.memberId;check.checked=m.limited;check.addEventListener('change',controls);choices.push(check);label.append(check,el('span',m.name));list.append(label);}
  $('smashAdminMember').value=v.members.some(m=>m.memberId===prev)?prev:v.members[0]?.memberId||'';
  $('smashAdminLR').textContent='排出中 '+lrCards().length+'種類。削除しても所持済みカードは保持されます。最後の1枚は削除できません。';renderLr();renderSample();
  if(pending)status('warning','前回の管理操作結果を確認してください。');else if(!storageOK)status('error','保存領域を利用できないため管理操作を停止しました。');controls();
 }
 async function fetchState(token){const v=await call('read',{viewerKey:viewer});if(token===serial&&viewer)render(v);}
 async function load(){if(busy||!viewer)return;busy=true;const token=serial;controls();status('processing','管理設定を読み込んでいます…');try{await fetchState(token);if(token===serial&&storageOK&&!pending)status('neutral','');}catch{if(token===serial){clean();section.hidden=false;status('error','管理設定を取得できませんでした。更新してください。');}}finally{if(token===serial){busy=false;controls();}}}
 async function completed(p,r,token){if(!r||r.operationId!==p.operationId||r.cancelled!==true&&(r.action!==p.action||!Number.isSafeInteger(r.version)))throw Error();if(token!==serial)return;clear(p);await fetchState(token);if(token===serial)status('success',r.cancelled?'未完了操作を取り消しました。':'管理設定を保存しました。');}
 async function mutate(action,body={}){if(managed&&action==='publication'||validationOnly&&['publication','retire'].includes(action)||!writes||busy||!viewer||!state||!storageOK||pending)return;busy=true;const token=serial;controls();status('processing','保存しています…');try{if(journal())throw Error();const p={operationId:crypto.randomUUID(),action};localStorage.setItem(key(),JSON.stringify(p));pending=journal();if(pending?.operationId!==p.operationId)throw Error();const r=await call('change',{...body,action,operationId:p.operationId,expectedVersion:state.state.version,viewerKey:viewer});await completed(p,r,token);}catch{if(token===serial){try{pending=journal();}catch{storageOK=false;}status('error','操作結果を確認してください。再実行は行わないでください。');}}finally{if(token===serial){busy=false;controls();}}}
 async function resolve(cancel=false){if(busy||!viewer||!pending)return;busy=true;const token=serial,p=pending;controls();try{const v=await call('lookup',{viewerKey:viewer,operationId:p.operationId,...(cancel?{cancel:true}:{})});if(token!==serial)return;if(v?.found===true)await completed(p,v.result,token);else if(v?.found===false&&!cancel){busy=false;confirm('確定結果が見つかりません。未完了操作を取り消しますか？',()=>resolve(true));}else throw Error();}catch{if(token===serial)status('error','結果を確認できませんでした。');}finally{if(token===serial){busy=false;controls();}}}
 function bind(id,action,msg,body=()=>({})){const e=$(id);e.addEventListener('click',()=>{if(!e.disabled){const b=body();confirm(typeof msg==='function'?msg(b):msg,()=>mutate(action,b));}});}
 bind('smashAdminStart','start','チケットプログラムを開始しますか？ 初回登録と活動実績の付与対象になります。ガチャは停止状態のままです。');
 bind('smashAdminRetire','retire','完全廃止しますか？ 再開できず、新規チケットの獲得も停止します。所持カード・履歴は保持します。',()=>({confirm:'retire'}));
 bind('smashAdminPause','pause','ガチャを一時停止しますか？ 資格のある会員のチケット獲得は継続します。');
 bind('smashAdminResume','resume','排出条件を確認してガチャを再開しますか？');
 bind('smashAdminScopeSave','publication',b=>'公開範囲を「'+({developer:'開発者のみ',limited:'限定公開',all:'全体公開'}[b.scope])+'」へ変更しますか？',()=>({scope:$('smashAdminScope').value,memberIds:$('smashAdminScope').value==='limited'?choices.filter(x=>x.checked).map(x=>x.value):[]}));
 bind('smashAdminFormal','formal',()=>member().name+'の正式管理者指定を変更しますか？ アプリの業務権限は変更しません。',()=>({memberId:member().memberId,enabled:!member().formal}));
 bind('smashAdminStop','stop',()=>managed?member().name+'のマイカード排出をOFFにしますか？ 本人がONに戻せます。所持カード・チケットは保持されます。':member().name+'の個別停止設定を変更しますか？ 本人の了承や排出ON設定は変更しません。',()=>({memberId:member().memberId,enabled:managed||!member().developerStopped,profileVersion:member().profileVersion}));
 bind('smashAdminGrant','grant',b=>member().name+'へ '+b.amount+'枚を付与しますか？ 理由：'+b.reason,()=>({memberId:member().memberId,amount:Number($('smashAdminAmount').value),reason:$('smashAdminReason').value.trim()}));
 bind('smashAdminCardSave','editCard',b=>'カード「'+selectedCard().name+'」を「'+b.name+'」に変更しますか？ 所持枚数・レア度は変わりません。',()=>({cardId:selectedCard().cardId,name:$('smashAdminCardName').value.trim(),artKey:$('smashAdminCardArt').value}));
 $('smashAdminCardSelect').addEventListener('change',()=>{resetCard();controls();});
 $('smashAdminCardName').addEventListener('input',controls);$('smashAdminCardArt').addEventListener('change',()=>{cardPreview();controls();});
 if(samplesEnabled){bind('smashAdminSampleSave','sampleManage','サンプルを選択可能な状態で保存しますか？ 旧イラストを使用しているカードはそのまま保持します。',()=>{const prior=selectedSample();return {mode:prior?'edit':'add',slotId:prior?.slotId||'',sampleVersion:prior?.version||0,name:$('smashAdminSampleName').value.trim(),selectable:true,imageAction:samplePicture?'upload':'keep',...(samplePicture?{jpegBase64:samplePicture.base64}:{})};});$('smashAdminSampleSlot').addEventListener('change',()=>{resetSample();controls();});for(const id of ['smashAdminSampleName'])for(const ev of ['input','change'])$(id).addEventListener(ev,controls);$('smashAdminSampleFile').addEventListener('change',async()=>{if($('smashAdminSampleFile').disabled)return;const file=$('smashAdminSampleFile').files?.[0];if(!file)return;const g=++sampleGen;sampleReading=true;samplePicture=null;controls();$('smashAdminSampleStatus').textContent='画像を軽量化しています…';try{const pic=await window.SMD1MySmashImage.normalize(file);if(g!==sampleGen)return;samplePicture=pic;$('smashAdminSampleStatus').textContent=pic.width+' × '+pic.height+' px';}catch{if(g===sampleGen)$('smashAdminSampleStatus').textContent='画像を読み込めませんでした。';}finally{if(g===sampleGen){sampleReading=false;$('smashAdminSampleFile').value='';samplePreview();controls();}}});}
 bind('smashAdminLRSave','lrConfigure',b=>b.mode==='remove'?'選択したLRの排出を停止しますか？ 所持品は保持されます。':'LRの構成・割合を保存しますか？',()=>{const mode=$('smashAdminLRMode').value;return {mode,weights:lrWeights(),...(mode==='add'?{name:$('smashAdminLRName').value.trim(),artKey:managed&&$('smashAdminLRImageMode').value==='upload'?'S01':$('smashAdminLRArt').value,...(managed?{effect:$('smashAdminLREffect').value,imageAction:$('smashAdminLRImageMode').value,...($('smashAdminLRImageMode').value==='upload'?{jpegBase64:lrPicture.base64}:{})}:{})}:mode==='remove'?{cardId:$('smashAdminLRDelete').value}:{})};});
 for(const id of ['smashAdminLRMode','smashAdminLRDelete','smashAdminLRNewWeight'])for(const ev of ['change','input'])$(id).addEventListener(ev,controls);$('smashAdminLRArt').addEventListener('change',lrPreview);
 $('smashAdminLREffect').addEventListener('change',lrPreview);$('smashAdminLRName').addEventListener('input',lrPreview);
 $('smashAdminLRImageMode').addEventListener('change',()=>{lrGen++;lrReading=false;lrPicture=null;$('smashAdminLRFile').value='';$('smashAdminLRImageStatus').textContent='';lrPreview();controls();});
 $('smashAdminLRFile').addEventListener('change',async()=>{if($('smashAdminLRFile').disabled)return;const file=$('smashAdminLRFile').files?.[0];if(!file)return;const g=++lrGen;lrReading=true;lrPicture=null;controls();$('smashAdminLRImageStatus').textContent='画像を軽量化しています…';try{const p=await window.SMD1MySmashImage.normalize(file);if(g!==lrGen)return;lrPicture=p;$('smashAdminLRImageStatus').textContent=p.width+' × '+p.height+' px';}catch{if(g===lrGen)$('smashAdminLRImageStatus').textContent='画像を読み込めません。再選択してください。';}finally{if(g===lrGen){lrReading=false;$('smashAdminLRFile').value='';lrPreview();controls();}}});
 $('smashAdminMember').addEventListener('change',()=>{controls();});
 for(const id of ['smashAdminScope','smashAdminMember','smashAdminAmount','smashAdminReason','smashAdminLRName'])for(const ev of ['change','input'])$(id).addEventListener(ev,controls);
 $('smashAdminRefresh').addEventListener('click',load);$('smashAdminResolve').addEventListener('click',()=>resolve());$('smashClose').addEventListener('click',close);
 window.addEventListener?.('pagehide',close);
 window.SMD1MySmashAdmin={setup(k){if(!/^[a-f0-9]{64}$/.test(k))return;if(viewer===k&&state)return;if(viewer!==k){close();viewer=k;}section.hidden=false;load();},close};
})();
