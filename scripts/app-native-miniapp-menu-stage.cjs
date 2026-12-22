'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const base='d1-staging/app-native';
const menuFiles=['miniapp-menu.html','miniapp-menu.css','miniapp-menu.js','miniapp-menu-logo.webp','miniapp-reward-profile.svg','miniapp-reward-gacha.svg'];
function stageMenuAssets(root){
 return Object.fromEntries(menuFiles.map(name=>[name,fs.readFileSync(path.join(root,base,name),name.endsWith('.webp')?'base64':'utf8')]));
}
// Exercise the approved link-only presentation through the existing
// Developing channel. Keep its LIFF ID, proof and session path unchanged.
function stageLinkOnlyMenuAssets(root){
 const assets=stageMenuAssets(root), js=assets['miniapp-menu.js'];
 const replace=(source,from,to)=>{
  if(source.split(from).length!==2)throw Error('STAGE_MINIAPP_LINK_SOURCE_DRIFT');
  return source.replace(from,()=>to);
 };
 const development='2013279510-9W7sLmMY';
 if(!js.includes("liffId:'"+development+"'")||!js.includes("menuUrl='https://miniapp.line.me/"+development+"'")||js.split("officialLineUrl='https://lin.ee/sakOg0H'").length!==2)throw Error('STAGE_MINIAPP_LINK_SOURCE_DRIFT');
 const start="  const shortcut=button('shortcut',async()=>{", end="  });shortcut.textContent='ホーム画面に追加';\n";
 const a=js.indexOf(start),b=js.indexOf(end);
 if(a<0||b<=a||a!==js.lastIndexOf(start)||b!==js.lastIndexOf(end)||!js.slice(a,b).includes('createShortcutOnHomeScreen'))throw Error('STAGE_MINIAPP_LINK_SOURCE_DRIFT');
 let link=js.slice(0,a)+js.slice(b+end.length);
 link=replace(link,'actions.append(shortcut,share);','actions.append(share);');
 if(!link.includes('全力☆スマッシュの総合メニューを開けます。')||!link.includes("label:'総合メニューを開く'"))throw Error('STAGE_MINIAPP_LINK_SOURCE_DRIFT');
 if(/ホーム画面に追加|createShortcutOnHomeScreen|2013279511|2013279512|9nA6uR8/.test(link))throw Error('STAGE_MINIAPP_LINK_SOURCE_DRIFT');
 return {...assets,'miniapp-menu.js':link,'miniapp-menu.css':replace(assets['miniapp-menu.css'],
  '#app .v8-menu-actions{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,1fr);gap:6px}',
  '#app .v8-menu-actions{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}')};
}
// Invoked only for dedicated staging assets. Child's original busy/unsaved guards
// still run: insert return immediately before the real terminal close.
const installReturn=String.raw`;(function(w){'use strict';
 const key='zs-miniapp-nav-v1',backKey='zs-miniapp-nested-return-v1',home='/d1-app/miniapp-menu';
 const attendance='/d1-app/liff/attendance.html',profile='/d1-app/liff/my-smash.html',gacha='/d1-app/liff/my-smash-gacha.html';
 function route(u=w.location){
  const params=u.search.slice(1).split('&'),h=params.filter(p=>/^liff\.hback=[0-9]{1,3}$/.test(p));
  if(h.length!==1||params.includes(''))return u.pathname+u.search;
  const rest=params.filter(p=>p!==h[0]).join('&');return u.pathname+(rest?'?'+rest:'');
 }
 function marker(){try{return JSON.parse(w.sessionStorage.getItem(key)||'null');}catch{return null;}}
 function referrer(){
  try{const ref=new URL(w.document.referrer||'about:blank');return ref.origin===w.location.origin?route(ref):'';}
  catch{return '';}
 }
 function returnedToProfile(){
  if(route()!==profile)return false;
  try{const r=JSON.parse(w.sessionStorage.getItem(backKey)||'null');
   w.sessionStorage.removeItem(backKey);
   return r?.target===profile&&r.until>Date.now();
  }catch{return false;}
 }
 function nested(){return route()===gacha&&(referrer()===profile||w.history.state?.zsMiniAppNested===gacha);}
 function active(){
  const target=route(),m=marker();
  const now=Date.now();
  // LINE's first in-client navigation may supply no usable document referrer.
  // A fresh, same-tab launch record authorizes only these exact two child routes.
  const recent=(target===attendance||target===profile)&&m?.source===home&&
   Number.isFinite(m.openedAt)&&m.openedAt<=now&&now-m.openedAt<=30000;
  return !!(m?.target===target&&m.until>now&&(w.history.state?.zsMiniAppTarget===target||referrer()===home||recent));
 }
 try{
  const back=returnedToProfile(),target=route(),m=marker(),within=nested();
  if(active()||within||back&&m?.target===target&&m.until>Date.now()){
   w.history.replaceState({...w.history.state,...(within?{zsMiniAppNested:gacha}:{zsMiniAppTarget:target})},'');
  }
 }catch{}
 w.SMMiniMenuActive=active;
 w.SMMiniTakePractice=()=>{
  if(route()!==attendance||!active())return '';
  const m=marker(),id=m?.practiceId;
  if(typeof id!=='string'||!id||id.length>200)return '';
  try{delete m.practiceId;w.sessionStorage.setItem(key,JSON.stringify(m));return id;}catch{return '';}
 };
 w.SMMiniMenuReturn=()=>{
  if(nested()){
   try{w.sessionStorage.setItem(backKey,JSON.stringify({target:profile,until:Date.now()+8000}));}catch{}
   w.location.replace(profile);return true;
  }
  if(!active())return false;
  try{w.sessionStorage.removeItem(key);w.location.replace(home);return true;}catch{return false;}
 };
 w.SMMiniMenuClose=()=>{
  if(w.SMMiniMenuReturn())return;
  try{if(w.liff?.isInClient?.()){w.liff.closeWindow();return;}}catch{}
  try{w.close();}catch{}
  const note=w.document.getElementById('smashStandaloneClosed');
  if(note)note.hidden=false;
 };
})(window);
`;
const h='if(window.SMMiniMenuReturn?.())return;';
const before={
 'd1-attendance.js':"try{const sdk=window.liff;if(sdk?.isInClient?.()){sdk.closeWindow();return;}}catch{}",
 'd1-visitor.js':"try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}",
 'd1-visitor-admin.js':"try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}",
 'd1-schedule-master.js':"try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}",
 'd1-participant-view.js':"try{if(window.liff?.isInClient?.())window.liff.closeWindow();else window.close();}catch{}",
 'd1-my-smash.js':"try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}",
 'd1-my-smash-gacha.js':"window.location.replace('/d1-app/liff/my-smash.html');",
 'registration.js':"try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}",
 'match.js':"if(!nativeReadOnly()&&new URLSearchParams(location.search).get('from')!=='line')",
};
function stageMenuLegacy(assets){
 const result={...assets};
 const changed=new Map();
 for(const [name,anchor] of Object.entries(before)){
  const source=assets[name];
  if(typeof source!=='string'||source.split(anchor).length!==2)throw Error('Mini App close hook mismatch: '+name);
  result[name]=source.replace(anchor,name==='d1-my-smash-gacha.js'?'window.SMMiniMenuClose();':h+anchor)+'\n'+installReturn;
  if(name==='d1-attendance.js'){
   const reset="auth.hidden=true;selected='';drafts.clear();render();";
   if(result[name].split(reset).length!==2)throw Error('Mini App attendance focus hook mismatch');
   result[name]=result[name].replace(reset,reset+
    "\n  const wanted=window.SMMiniTakePractice?.();if(wanted&&ids.has(wanted)){select(wanted,true);openCard?.scrollIntoView?.({block:'nearest'});}");
   const select="function select(id){\n  if(busy||closed||uncertain||calendarMode)return;";
   if(result[name].split(select).length!==2)throw Error('Mini App attendance select hook mismatch');
   result[name]=result[name].replace(select,"function select(id,initial=false){\n  if((busy&&!initial)||closed||uncertain||calendarMode)return;");
  }
  changed.set(name,createHash('sha256').update(result[name]).digest('hex'));
 }
 // Reuse the exact two menu drawings at the existing heading dimensions.
 const rewardCss='d1-my-smash.css',profilePage='my-smash.html',gachaPage='my-smash-gacha.html';
 const rewardRules=[
  'body[data-sky-theme] .smash-shell:not(:has(#smashGacha)) .attendance-header h1[data-sky-icon="smash"]::before',
  'body[data-sky-theme] .smash-shell:has(#smashGacha) .attendance-header h1[data-sky-icon="smash"]::before'
 ].map((sel,i)=>sel+'{background-image:url("/d1-app/miniapp-menu/reward-'+(i?'gacha':'profile')+'.svg");background-size:contain;background-position:center;background-repeat:no-repeat}').join('\n');
 result[rewardCss]=assets[rewardCss]+'\n'+rewardRules;
 changed.set(rewardCss,createHash('sha256').update(result[rewardCss]).digest('hex'));
 const gachaLink='<a class="smash-menu-link" href="/d1-app/liff/my-smash-gacha.html">';
 if(assets[profilePage].split(gachaLink).length!==2)throw Error('Mini App nested entry link mismatch');
 result[profilePage]=assets[profilePage].replace(gachaLink,'<a class="smash-menu-link" referrerpolicy="same-origin" href="/d1-app/liff/my-smash-gacha.html">');
 // LINE documents that isInClient and closeWindow need no init. Load the existing
 // SDK on this staging page for close only; do not add login or credentials.
 if(assets[gachaPage].split('</main>').length!==2)throw Error('Mini App gacha main mismatch');
 result[gachaPage]=assets[gachaPage].replace('</main>','<p id="smashStandaloneClosed" role="status" hidden>画面を閉じました。LINEのトークへ戻ってください。</p></main><script src="https://static.line-scdn.net/liff/edge/2/sdk.js" defer></script>');
 const tour='tournament-entry.html',tourClose="try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return}}catch{}try{window.close()}catch{}";
 if(typeof assets[tour]!=='string'||assets[tour].split(tourClose).length!==2)throw Error('Mini App tournament close hook mismatch');
 result[tour]=assets[tour].replace(tourClose,installReturn+h+tourClose);
 const live='live.js';
 if(typeof assets[live]!=='string')throw Error('Mini App live close hook mismatch');
 result[live]=assets[live]+'\n'+installReturn+`;(function(w){'use strict';if(!w.SMMiniMenuActive?.())return;const h=w.document.querySelector('.app-header .header-btns');if(!h)return;const b=w.document.createElement('button');b.type='button';b.className='btn-outline';b.textContent='✕ 閉じる';b.addEventListener('click',()=>{if(w.SMStageUX?.isBusy?.()||w.SMD1Transport?.pending?.()||w.document.querySelector('dialog[open]'))return;w.SMMiniMenuReturn?.();});h.append(b);})(window);\n`;
 changed.set(live,createHash('sha256').update(result[live]).digest('hex'));
 for(const [k,v] of Object.entries(result))if(k.endsWith('.html'))result[k]=v.replace(/((?:src|href)=")([^"<>?]+)(?:\?v=[A-Za-z0-9_-]+)?(")/g,(all,a,src,b)=>changed.has(src)?a+src+'?v='+changed.get(src)+b:all);
 return result;
}
module.exports={stageMenuAssets,stageLinkOnlyMenuAssets,stageMenuLegacy,installReturn};
