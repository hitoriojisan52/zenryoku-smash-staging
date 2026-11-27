/* Local preview and (separate server flag) private images.
 * No image persists in local/session storage. Preview-only does not call any API. */
(function(w){
 'use strict';
 function create({call,changed}){
  const $=id=>document.getElementById(id),flag=document.body.dataset,server=flag.smashImage==='true',preview=flag.smashAdmin==='true'&&flag.smashWrite!=='true';
  if(!server&&!preview)return null;
  const panel=$('smashImagePanel'),file=$('smashImageFile'),sample=$('smashSample'),useSample=$('smashImageMode'),test=$('smashImageTest'),box=$('smashImagePreview'),notice=$('smashImageStatus');
  const profileDetails=$('smashProfileDetails'),ownedDetails=$('smashOwnedDetails');
  let wallet=null,picture=null,mode='sample',processing=false,generation=0,selection=0,cardQueue=[],loadedCards=[],running=0,enabled=false,ownRequested=false,ownImage=null;
  const status=(k,m)=>{notice.className='stage-system-message stage-system-message--'+k;notice.textContent=m;notice.hidden=!m;};
  const make=(pic)=>{if(!pic||typeof pic.base64!=='string'||pic.base64.length>218456||! /^[A-Za-z0-9+/]+={0,2}$/.test(pic.base64)||pic.base64.length%4||!Number.isInteger(pic.width)||pic.width<1||pic.width>512||!Number.isInteger(pic.height)||pic.height<1||pic.height>512||!Number.isInteger(pic.bytes)||pic.bytes<1||pic.bytes>163840||Math.ceil(pic.bytes/3)*4!==pic.base64.length)return null;const img=document.createElement('img');img.alt='カード画像';img.decoding='async';img.src='data:image/jpeg;base64,'+pic.base64;return img;};
  function samplePreview(){box.replaceChildren();const img=w.SMD1MySmashArt?.image?.(sample.value);if(img)box.append(img);}
  function renderOwn(){if(mode==='sample')samplePreview();else if(mode==='upload'&&picture){box.replaceChildren(make(picture));}else if(mode==='keep'){box.replaceChildren();if(ownImage)box.append(ownImage);}else box.replaceChildren();}
  function clear(){generation++;selection++;for(const job of loadedCards){try{job.node.replaceChild(job.fallback,job.image);}catch{}job.image.src='';}loadedCards=[];if(ownImage)ownImage.src='';wallet=null;picture=null;mode='sample';processing=false;cardQueue=[];ownRequested=false;ownImage=null;enabled=false;box.replaceChildren();file.value='';file.disabled=true;useSample.disabled=true;test.disabled=true;panel.hidden=true;status('neutral','');}
  function render(v){wallet=v;panel.hidden=false;test.hidden=!preview;$('smashImagePreviewNotice').hidden=!preview;mode=server&&v.profile.hasImage?'keep':'sample';useSample.value=mode==='sample'?'sample':'upload';renderOwn();loadOwn();pump();}
  function controls(d,blocked,active){enabled=!!wallet&&!blocked&&(preview||server&&!d&&active);panel.hidden=useSample.value!=='upload';file.disabled=!enabled||processing||(useSample.value==='sample');useSample.disabled=!enabled||processing;test.disabled=!enabled||processing||(useSample.value==='sample');sample.disabled=!enabled||processing||useSample.value!=='sample';}
  function chooseSample(){if(!enabled||processing||useSample.value!=='sample')return;selection++;picture=null;mode='sample';file.value='';status('neutral','');renderOwn();changed();}
  sample.addEventListener('change',chooseSample);useSample.addEventListener('change',()=>{if(!enabled||processing)return;if((useSample.value==='sample'))chooseSample();else{selection++;picture=null;mode=server&&wallet?.profile.hasImage?'keep':'empty';renderOwn();status('neutral','');changed();}});
  async function chooseImage(selected){if(!enabled||processing||(useSample.value==='sample')||!selected)return;const g=generation,k=++selection;processing=true;changed();status('processing','画像を軽量化しています…');try{
   const result=await w.SMD1MySmashImage.normalize(selected);if(g!==generation||k!==selection)return;const img=make(result);if(!img)throw Error();picture=result;mode='upload';box.replaceChildren(img);status('success',result.width+' × '+result.height+' px ／ '+Math.ceil(result.bytes/1024)+' KB');
  }catch{if(g===generation&&k===selection){picture=null;mode=wallet?.profile.hasImage&&server?'keep':'empty';renderOwn();status('error','画像を読み込めません。JPEG・PNG・WebP（5MB以下）を選択してください。');}}
  finally{if(g===generation&&k===selection){processing=false;file.value='';changed();}}}
  file.addEventListener('change',()=>chooseImage(file.files?.[0]));
  test.addEventListener('click',async()=>{if(!preview||!enabled||processing||(useSample.value==='sample'))return;const g=generation,k=selection;let canvas;try{canvas=document.createElement('canvas');canvas.width=800;canvas.height=600;const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error();ctx.fillStyle='#dceaff';ctx.fillRect(0,0,800,600);ctx.fillStyle='#1767c4';ctx.fillRect(100,100,600,400);ctx.fillStyle='#fff';ctx.font='bold 56px sans-serif';ctx.textAlign='center';ctx.fillText('TEST IMAGE',400,315);const png=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),'image/png'));if(g===generation&&k===selection)await chooseImage(png);}catch{if(g===generation)status('error','テスト画像を作成できませんでした。');}finally{if(canvas){canvas.width=1;canvas.height=1;}}});
  async function loadOwn(){if(!server||!wallet?.profile.hasImage||ownRequested||!profileDetails.open)return;ownRequested=true;const g=generation,v=wallet.viewerKey;try{const res=await call('image/read',{viewerKey:v,own:true});if(g!==generation||wallet?.viewerKey!==v)return;ownImage=make(res?.image);if(mode==='keep')renderOwn();}catch{if(g===generation&&mode==='keep')status('warning','登録画像を表示できませんでした。更新してください。');}}
  function bindCard(c,node,fallback){if(!server||!c.quantity||!c.hasImage)return;cardQueue.push({id:c.cardId,node,fallback});}
  function pump(){if(!server||!wallet||!ownedDetails.open)return;while(running<2&&cardQueue.length){const job=cardQueue.shift(),g=generation,v=wallet.viewerKey;running++;(async()=>{try{const res=await call('image/read',{viewerKey:v,cardId:job.id});if(g===generation&&wallet?.viewerKey===v){const img=make(res?.image);if(img){img.className='smash-card-art';job.node.replaceChild(img,job.fallback);loadedCards.push({...job,image:img});}}}catch{}finally{running--;pump();}})();}}
  profileDetails.addEventListener('toggle',loadOwn);ownedDetails.addEventListener('toggle',pump);
  return {clear,render,controls,bindCard,pending:()=>processing,ready:()=>mode==='sample'||mode==='keep'||mode==='upload'&&!!picture,fields:()=>!server?{}:mode==='upload'&&picture?{imageAction:'upload',jpegBase64:picture.base64}:{imageAction:mode}};
 }
 w.SMD1MySmashImageUI=Object.freeze({create});
})(window);
