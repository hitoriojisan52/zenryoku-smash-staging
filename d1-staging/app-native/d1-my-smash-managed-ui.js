/* Managed card editor: only the server-projected role flag enables it. */
(function(){
 'use strict';
 const ds=document.body.dataset;if(ds.smashManaged!=='true'||ds.smashStore!=='true')return;
 const writes=ds.smashWrite==='true',samplesEnabled=ds.smashSamples==='true',call=(path,b)=>window.SMD1Transport.call('/api/my-smash/'+path,b);
 const dlg=document.getElementById('smashManagedConfirm');let confirmDone=null;
 function finish(v){const f=confirmDone;confirmDone=null;if(dlg.open)dlg.close();if(f)f(v);}
 function ask(m){if(confirmDone)return Promise.resolve(false);document.getElementById('smashManagedConfirmText').textContent=m;return new Promise(resolve=>{confirmDone=resolve;dlg.showModal();});}
 document.getElementById('smashManagedConfirmCancel').addEventListener('click',()=>finish(false));document.getElementById('smashManagedConfirmOk').addEventListener('click',()=>finish(true));dlg.addEventListener('cancel',()=>finish(false));
 const el=(tag,t)=>{const x=document.createElement(tag);if(t!==undefined)x.textContent=t;return x;};
 const validOp=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
 function mount(prefix,mode){
  const $=id=>document.getElementById(prefix+id),details=$('Details'),unified=mode==='all',section=unified?details:$( '' ),chooseCard=unified;
  let viewer=null,state=null,pending=null,storageOK=false,busy=false,serial=0,picture=null,keptImage=null,readingFile=false,choices=[],sampleChoices=[],closed=false;
  const modes=unified?['fixed','urAll','sr']:[mode],selected=()=>choices.find(x=>x.cardId===$('Select').value),targetMode=()=>!unified?mode:selected()?.rarity==='SR'?'sr':selected()?.rarity==='UR'?'urAll':'fixed';
  let pendingMode=null;const key=(m=targetMode())=>viewer&&'zs-smash-managed-v1:'+viewer+':'+m;
  function status(k,m){$('Status').className='stage-system-message stage-system-message--'+k;$('Status').textContent=m;$('Status').hidden=!m;}
  function journal(m=targetMode()){const k=key(m);if(!k)throw Error();const raw=localStorage.getItem(k);if(raw===null)return null;const p=JSON.parse(raw);if(!p||Object.keys(p).length!==1||!validOp(p.operationId))throw Error();return p;}
  function readPending(){pendingMode=null;for(const m of modes){const p=journal(m);if(p){pendingMode=m;return p;}}return null;}
  function clear(p){if(!pendingMode||journal(pendingMode)?.operationId!==p.operationId)throw Error();localStorage.removeItem(key(pendingMode));pending=readPending();}
  function img(pic){if(!pic||typeof pic.base64!=='string'||pic.base64.length>218456||!/^[A-Za-z0-9+/]+={0,2}$/.test(pic.base64)||!Number.isInteger(pic.bytes)||pic.bytes<1||pic.bytes>163840||Math.ceil(pic.bytes/3)*4!==pic.base64.length)return null;const x=el('img');x.alt='カード画像';x.src='data:image/jpeg;base64,'+pic.base64;return x;}
  function preview(){if(closed)return;if(!state){$('Art').replaceChildren();$('PreviewName').textContent='';if(unified)$('Creator').textContent='';$('Preview').setAttribute('data-effect','none');return;}const m=$('Mode').value;const a=m==='upload'?img(picture):m==='keep'&&keptImage?img(keptImage):window.SMD1MySmashArt?.image?.(m==='keep'?state?.artKey:$('Sample').value);$('Art').replaceChildren();if(a)$('Art').append(a);$('Preview').setAttribute('data-effect',$('Effect').value);$('PreviewName').textContent=$('Name').value;if(unified)$('Creator').textContent=state.creatorKana||'';$('Preview').className='smash-collectible '+(state?.rarity||(unified?$('Filter').value||'N':'UR'))+' smash-profile-preview';$('Rarity').textContent=state?.rarity||(unified?$('Filter').value||'N':'UR');for(const b of $('Gallery').children)b.setAttribute('aria-pressed',String(b.value===$('Sample').value));}
  function controls(){const blocked=closed||!state||busy||readingFile||!writes||!storageOK||!!pending;const m=$('Mode').value;
   if(unified){$('Info').textContent=state?(state.legacy?'旧UR：独立したカード画像を設定してください。':state.enabled===false?'排出停止中（編集しても再開しません）':state.rarity==='SR'?'本人のマイカードに反映します。':''):$('Select').value?'':'このレアリティの編集可能なカードはありません。';$('Filter').disabled=busy||readingFile||!!pending;}
   for(const id of ['Name','Mode','Effect','Sample','File'])$(id).disabled=blocked;
   if(chooseCard)$('Select').disabled=busy||readingFile||!!pending||!$('Select').value;
   $('Samples').hidden=m!=='sample';$('Upload').hidden=m!=='upload';
   for(const b of $('Gallery').children)b.disabled=blocked;
   $('Save').disabled=blocked||state?.legacy&&m==='keep'||!$('Name').value.trim()||m==='upload'&&!picture||m==='sample'&&!$('Sample').value;
   $('Refresh').disabled=closed||busy||readingFile;$('Resolve').hidden=!pending;$('Resolve').disabled=busy||!storageOK;preview();
  }
  function fillSamples(items,prior=null){$('Sample').replaceChildren();$('Gallery').replaceChildren();const rows=items.slice();if(prior&&!rows.some(x=>x.sampleId===prior))rows.push({sampleId:prior,name:'現在のイラスト（旧版・選択停止）'});for(const item of rows){const k=item.sampleId,o=el('option',item.name);o.value=k;$('Sample').append(o);const b=el('button');b.type='button';b.className='smash-sample-choice';b.value=k;b.setAttribute('aria-label',item.name);b.title=item.name;const a=window.SMD1MySmashArt?.image?.(k);if(a)b.append(a);b.addEventListener('click',()=>{if(b.disabled)return;$('Sample').value=k;preview();});$('Gallery').append(b);}$('Sample').value=prior||rows[0]?.sampleId||'';}
  fillSamples(Array.from({length:24},(_,i)=>({sampleId:'S'+String(i+1).padStart(2,'0'),name:'サンプル '+(i+1)})));
  function params(){return {mode:targetMode(),...(chooseCard?{cardId:$('Select').value}:{})};}
  function filterCards(prior=''){const filter=$('Filter').value||'N',cards=choices.filter(c=>c.rarity===filter);$('Filter').value=filter;$('Select').replaceChildren();for(const c of cards){const o=el('option',(['N','R'].includes(c.rarity)?c.cardId+'　':'')+c.name+(c.ownerName?'（'+c.ownerName+'）':'')+(c.enabled?'':'［停止］'));o.value=c.cardId;$('Select').append(o);}$('Select').value=cards.some(c=>c.cardId===prior)?prior:cards[0]?.cardId||'';}
  async function readCard(g){const p=params(),v=await call('managed/read',{viewerKey:viewer,...p});if(g!==serial)return;
   if(!v||!Number.isSafeInteger(v.controlVersion)||!Number.isSafeInteger(v.version)||typeof v.name!=='string'||typeof v.artKey!=='string'||!['N','R','SR','UR','LR'].includes(v.rarity))throw Error();
   state=v;picture=null;keptImage=null;$('Name').value=v.name;$('Mode').value=v.version===0&&(mode==='ur'||v.legacy)?'sample':'keep';if(samplesEnabled)fillSamples(sampleChoices,v.version>0&&(/^S(?:0[1-9]|1[0-9]|2[0-4])$/.test(v.artKey)||/^S-[a-f0-9]{16}$/.test(v.artKey))?v.artKey:v.version===0&&v.rarity==='UR'?(sampleChoices.find(x=>x.slotId==='S16'||x.sampleId==='S16')?.sampleId??null):null);else $('Sample').value=/^S(?:0[1-9]|1[0-9]|2[0-4])$/.test(v.artKey)?v.artKey:'S01';$('Effect').value=v.effect;$('File').value='';
   if(v.hasImage){const res=await call('managed/image',{viewerKey:viewer,...p});if(g===serial)keptImage=res?.image||null;}
  }
  async function load(){if(closed||busy||readingFile)return false;busy=true;state=null;picture=null;keptImage=null;$('Name').value='';$('File').value='';const g=++serial;controls();status('processing','カード設定を読み込んでいます…');
   try{const w=await call('wallet',{offset:0});if(g!==serial)return;if(!/^[a-f0-9]{64}$/.test(w?.viewerKey||''))throw Error();viewer=w.viewerKey;pending=readPending();storageOK=true;if(samplesEnabled){if(!Array.isArray(w.samples)||!w.samples.length)throw Error();sampleChoices=w.samples;}
    if(chooseCard){const a=await call('managed/read',{viewerKey:viewer,mode:'all'});if(g!==serial)return;const before=$('Select').value;if(!Array.isArray(a?.cards)||a.cards.some(x=>!['N','R','SR','UR','LR'].includes(x.rarity)||typeof x.cardId!=='string'||typeof x.name!=='string'))throw Error();choices=a.cards;filterCards(before);if(!$('Select').value){status(pending?'warning':'neutral',pending?'保存結果を確認してください。':'編集するカードはまだありません。');return true;}}
    await readCard(g);if(g===serial)status(pending?'warning':'neutral',pending?'保存結果を確認してください。':'');return g===serial;
   }catch{if(g===serial){state=null;status('error','設定を取得できませんでした。更新してください。');}return false;}finally{if(g===serial){busy=false;controls();}}
  }
  async function select(){if(busy||pending)return;busy=true;state=null;picture=null;keptImage=null;$('Name').value='';$('File').value='';const g=++serial;controls();try{if(!chooseCard||$('Select').value)await readCard(g);if(g===serial)status('neutral','');}catch{state=null;status('error','カードを取得できませんでした。');}finally{if(g===serial){busy=false;controls();}}}
  async function save(){if($('Save').disabled||!await ask('カードの名称・画像・エフェクトを保存しますか？ 獲得済みのカードにも反映されます。')||$('Save').disabled)return;
   const m=$('Mode').value,op={operationId:crypto.randomUUID()},body={viewerKey:viewer,...params(),...op,expectedVersion:state.controlVersion,cardVersion:state.version,name:$('Name').value.trim(),artKey:m==='keep'?state.artKey:$('Sample').value,effect:$('Effect').value,imageAction:m,...(m==='upload'?{jpegBase64:picture.base64}:{})};
   busy=true;try{if(readPending())throw Error();pendingMode=body.mode;localStorage.setItem(key(pendingMode),JSON.stringify(op));pending=op;controls();status('processing','カードを保存しています…');const res=await call('managed/save',body);if(res?.operationId!==op.operationId||res.version!==body.expectedVersion+1||res.cardVersion!==body.cardVersion+1)throw Error();if(closed)return;clear(op);busy=false;if(await load())status('success','カード設定を保存しました。');}
   catch(e){const reason=window.SMD1Errors?.rejectedMessage(e);status('warning',reason?reason+' 再保存せず、保存結果を確認してください。':'保存結果が不明です。再保存せず、保存結果を確認してください。');}finally{busy=false;controls();}
  }
  async function resolve(){if(!pending||busy)return;busy=true;controls();try{const op=journal(pendingMode),lookupMode=pendingMode;let r=await call('managed/lookup',{viewerKey:viewer,mode:lookupMode,...op});if(!r?.found&&!closed&&await ask('保存が確認できません。未実行の操作を取り消して確認しますか？')&&!closed)r=await call('managed/lookup',{viewerKey:viewer,mode:lookupMode,...op,cancel:true});if(!r?.found||r.result?.operationId!==op.operationId)throw Error();if(closed)return;clear(op);busy=false;if(await load())status('success',r.result.cancelled?'未実行の操作を取り消しました。':'保存を確認しました。');}catch{status('warning','保存結果を確認できません。再保存しないでください。');}finally{busy=false;controls();}}
  $('Mode').addEventListener('change',()=>{picture=null;$('File').value='';controls();});
  $('Sample').addEventListener('change',preview);$('Effect').addEventListener('change',preview);$('Name').addEventListener('input',controls);
  $('File').addEventListener('change',async()=>{const file=$('File').files?.[0];picture=null;if(!file){controls();return;}readingFile=true;controls();try{const p=await window.SMD1MySmashImage.normalize(file);if(!closed){picture=p;status('neutral','');}}catch{status('error','画像を読み込めませんでした。');}finally{readingFile=false;controls();}});
  $('Refresh').addEventListener('click',load);$('Save').addEventListener('click',save);$('Resolve').addEventListener('click',resolve);if(chooseCard){$('Select').addEventListener('change',select);$('Filter').addEventListener('change',()=>{if(busy||pending)return;filterCards();select();});}details.addEventListener('toggle',()=>{if(details.open&&!viewer&&!busy)load();});
  document.getElementById('smashClose').addEventListener('click',()=>{closed=true;serial++;finish(false);picture=null;keptImage=null;state=null;viewer=null;section.hidden=true;$('Art').replaceChildren();$('File').value='';$('Name').value='';});
  section.hidden=false;controls();
 }
 if(ds.smashUr==='true')mount('smashManagedUr','ur');
 if(ds.smashAdmin==='true')mount('smashManagedFixed','all');
})();
