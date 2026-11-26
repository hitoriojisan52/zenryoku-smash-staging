/* Local preview and (separate server flag) private images.
 * No image persists in local/session storage. Preview-only does not call any API. */
(function(w){
 'use strict';
 function create({call,changed}){
  const $=id=>document.getElementById(id),flag=document.body.dataset,server=flag.smashImage==='true',preview=flag.smashAdmin==='true'&&flag.smashWrite!=='true';
  if(!server&&!preview)return null;
  const panel=$('smashImagePanel'),file=$('smashImageFile'),sample=$('smashSample'),reset=$('smashImageSample'),box=$('smashImagePreview'),notice=$('smashImageStatus');
  const profileDetails=$('smashProfileDetails'),ownedDetails=$('smashOwnedDetails');
  let wallet=null,picture=null,mode='sample',processing=false,generation=0,selection=0,cardQueue=[],running=0,enabled=false,ownRequested=false,ownImage=null;
  const status=(k,m)=>{notice.className='stage-system-message stage-system-message--'+k;notice.textContent=m;notice.hidden=!m;};
  const make=(pic)=>{if(!pic||typeof pic.base64!=='string'||pic.base64.length>218456||! /^[A-Za-z0-9+/]+={0,2}$/.test(pic.base64)||pic.base64.length%4||!Number.isInteger(pic.width)||pic.width<1||pic.width>512||!Number.isInteger(pic.height)||pic.height<1||pic.height>512||!Number.isInteger(pic.bytes)||pic.bytes<1||pic.bytes>163840||Math.ceil(pic.bytes/3)*4!==pic.base64.length)return null;const img=document.createElement('img');img.alt='カード画像';img.decoding='async';img.src='data:image/jpeg;base64,'+pic.base64;return img;};
  function samplePreview(){box.replaceChildren();const img=w.SMD1MySmashArt?.image?.(sample.value);if(img)box.append(img);}
  function renderOwn(){if(mode==='sample')samplePreview();else if(mode==='upload'&&picture){box.replaceChildren(make(picture));}else if(mode==='keep'){box.replaceChildren();if(ownImage)box.append(ownImage);}}
  function clear(){generation++;selection++;wallet=null;picture=null;mode='sample';processing=false;cardQueue=[];ownRequested=false;ownImage=null;enabled=false;box.replaceChildren();file.value='';file.disabled=true;reset.disabled=true;panel.hidden=true;status('neutral','');}
  function render(v){wallet=v;panel.hidden=false;$('smashImagePreviewNotice').hidden=!preview||server;mode=server&&v.profile.hasImage?'keep':'sample';renderOwn();loadOwn();pump();}
  function controls(d,blocked,active){enabled=!!wallet&&!blocked&&(preview||server&&!d&&active);file.disabled=!enabled||processing;reset.disabled=!enabled||processing;sample.disabled=!enabled||processing;}
  function chooseSample(){if(!enabled||processing)return;selection++;picture=null;mode='sample';file.value='';status('neutral','');renderOwn();changed();}
  sample.addEventListener('change',chooseSample);reset.addEventListener('click',chooseSample);
  file.addEventListener('change',async()=>{if(!enabled||processing)return;const selected=file.files?.[0];if(!selected)return;const g=generation,k=++selection;processing=true;changed();status('processing','画像を軽量化しています…');try{
   const result=await w.SMD1MySmashImage.normalize(selected);if(g!==generation||k!==selection)return;const img=make(result);if(!img)throw Error();picture=result;mode='upload';box.replaceChildren(img);status('success',result.width+' × '+result.height+' px ／ '+Math.ceil(result.bytes/1024)+' KB');
  }catch{if(g===generation&&k===selection){picture=null;mode=wallet?.profile.hasImage&&server?'keep':'sample';renderOwn();status('error','画像を読み込めません。JPEG・PNG・WebP（5MB以下）を選択してください。');}}
  finally{if(g===generation&&k===selection){processing=false;file.value='';changed();}}});
  async function loadOwn(){if(!server||!wallet?.profile.hasImage||ownRequested||!profileDetails.open)return;ownRequested=true;const g=generation,v=wallet.viewerKey;try{const res=await call('image/read',{viewerKey:v,own:true});if(g!==generation||wallet?.viewerKey!==v)return;ownImage=make(res?.image);if(mode==='keep')renderOwn();}catch{if(g===generation&&mode==='keep')status('warning','登録画像を表示できませんでした。更新してください。');}}
  function bindCard(c,node,fallback){if(!server||!c.quantity||!c.hasImage)return;cardQueue.push({id:c.cardId,node,fallback});}
  function pump(){if(!server||!wallet||!ownedDetails.open)return;while(running<2&&cardQueue.length){const job=cardQueue.shift(),g=generation,v=wallet.viewerKey;running++;(async()=>{try{const res=await call('image/read',{viewerKey:v,cardId:job.id});if(g===generation&&wallet?.viewerKey===v){const img=make(res?.image);if(img){img.className='smash-card-art';job.node.replaceChild(img,job.fallback);}}}catch{}finally{running--;pump();}})();}}
  profileDetails.addEventListener('toggle',loadOwn);ownedDetails.addEventListener('toggle',pump);
  return {clear,render,controls,bindCard,pending:()=>processing,fields:()=>!server?{}:mode==='upload'&&picture?{imageAction:'upload',jpegBase64:picture.base64}:{imageAction:mode}};
 }
 w.SMD1MySmashImageUI=Object.freeze({create});
})(window);
