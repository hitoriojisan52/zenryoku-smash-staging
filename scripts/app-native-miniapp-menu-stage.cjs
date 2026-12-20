'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const base='d1-staging/app-native';
const menuFiles=['miniapp-menu.html','miniapp-menu.css','miniapp-menu.js','miniapp-menu-logo.webp','miniapp-reward-profile.svg','miniapp-reward-gacha.svg'];
function stageMenuAssets(root){
 return Object.fromEntries(menuFiles.map(name=>[name,fs.readFileSync(path.join(root,base,name),name.endsWith('.webp')?'base64':'utf8')]));
}
// Invoked only for dedicated staging assets. Child's original busy/unsaved guards
// still run: insert return immediately before the real terminal close.
const installReturn=`;(function(w){'use strict';const key='zs-miniapp-nav-v1',home='/d1-app/miniapp-menu';function route(){const params=w.location.search.slice(1).split('&'),h=params.filter(p=>/^liff\\.hback=[0-9]{1,3}$/.test(p));if(h.length!==1||params.includes(''))return w.location.pathname+w.location.search;const rest=params.filter(p=>p!==h[0]).join('&');return w.location.pathname+(rest?'?'+rest:'');}function active(){try{const target=route();const ref=new URL(w.document.referrer||'about:blank');const marker=JSON.parse(w.sessionStorage.getItem(key)||'null');const state=w.history.state?.zsMiniAppTarget;return marker?.target===target&&marker.until>Date.now()&&(state===target||(ref.origin===w.location.origin&&ref.pathname===home));}catch{return false;}}if(active()){try{w.history.replaceState({...w.history.state,zsMiniAppTarget:route()},'');}catch{}}w.SMMiniMenuActive=active;w.SMMiniMenuReturn=()=>{if(!active())return false;try{w.sessionStorage.removeItem(key);w.location.replace(home);return true;}catch{return false;}};})(window);\n`;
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
  result[name]=source.replace(anchor,h+anchor)+'\n'+installReturn;
  changed.set(name,createHash('sha256').update(result[name]).digest('hex'));
 }
 const tour='tournament-entry.html',tourClose="try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return}}catch{}try{window.close()}catch{}";
 if(typeof assets[tour]!=='string'||assets[tour].split(tourClose).length!==2)throw Error('Mini App tournament close hook mismatch');
 result[tour]=assets[tour].replace(tourClose,installReturn+h+tourClose);
 const live='live.js';
 if(typeof assets[live]!=='string')throw Error('Mini App live close hook mismatch');
 result[live]=assets[live]+'\n'+installReturn+`;(function(w){'use strict';if(!w.SMMiniMenuActive?.())return;const h=w.document.querySelector('.app-header .header-btns');if(!h)return;const b=w.document.createElement('button');b.type='button';b.className='btn-outline';b.textContent='✕ 閉じる';b.addEventListener('click',()=>{if(w.SMStageUX?.isBusy?.()||w.SMD1Transport?.pending?.()||w.document.querySelector('dialog[open]'))return;w.SMMiniMenuReturn?.();});h.append(b);})(window);\n`;
 changed.set(live,createHash('sha256').update(result[live]).digest('hex'));
 for(const [k,v] of Object.entries(result))if(k.endsWith('.html'))result[k]=v.replace(/(src=")([^"<>?]+)(?:\?v=[A-Za-z0-9_-]+)?(")/g,(all,a,src,b)=>changed.has(src)?a+src+'?v='+changed.get(src)+b:all);
 return result;
}
module.exports={stageMenuAssets,stageMenuLegacy,installReturn};
