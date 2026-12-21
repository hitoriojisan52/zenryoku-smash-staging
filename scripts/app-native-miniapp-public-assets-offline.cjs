'use strict';
// Offline only. No live config, release binding, or upload is performed here.
const {stageMenuAssets,installReturn}=require('./app-native-miniapp-menu-stage.cjs');
const {projectLinkOnlyMenu}=require('./app-native-miniapp-link-only-offline.cjs');
const {createHash}=require('node:crypto');
const hash=s=>createHash('sha256').update(s).digest('hex');
const terminal=Object.freeze({
 'd1-attendance.js':"try{const sdk=window.liff;if(sdk?.isInClient?.()){sdk.closeWindow();return;}}catch{}",
 'd1-my-smash.js':"try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}",
 'd1-my-smash-gacha.js':"window.location.replace('/d1-app/liff/my-smash.html');",
 'd1-visitor.js':"try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}",
 'd1-visitor-admin.js':"try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}",
 'd1-schedule-master.js':"try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}",
 'd1-participant-view.js':"try{if(window.liff?.isInClient?.())window.liff.closeWindow();else window.close();}catch{}"
});
function candidateMenuAssets(root){
 const raw=stageMenuAssets(root), projected=projectLinkOnlyMenu({script:raw['miniapp-menu.js'],css:raw['miniapp-menu.css']});
 let js=replace(projected.script, "   if(path==='exchange'&&r.status===401)try{\n    const detail=(await r.json())?.detail;\n    if(detail==='LINE_PROOF'||detail==='LOCAL_SESSION')e.exchangeDetail=detail;\n   }catch{}\n",'');
 js=replace(js,"home.replaceChildren(box);notice('');","home.replaceChildren(box);notice('');return true;");
 js=replace(js,"    step='credentials';const idToken=","    if(!consentAttempted&&await offerProfileConsent(rev,sdk))return;\n    if(rev!==generation)return;\n    step='credentials';const idToken=");
 const marker="  }catch(e){if(rev===generation){menu=undefined;summary=undefined;render();const codes=";
 const a=js.indexOf(marker),b=js.indexOf("\n }\n document.getElementById('closeApp')",a);
 if(a<0||b<0||js.lastIndexOf(marker)!==a)throw Error('MINIAPP_PUBLIC_CHILD_SOURCE_DRIFT');
 js=js.slice(0,a)+"  }catch(e){if(rev===generation){menu=undefined;summary=undefined;render();notice(e?.status===403?'会員情報を確認できませんでした。会員登録済みのLINEでお試しください。':'メニューを開けませんでした。LINEから開き直してください。');}}"+js.slice(b);
 if(/LINE_PROOF|LOCAL_SESSION|exchangeDetail/.test(js))throw Error('MINIAPP_PUBLIC_CHILD_SOURCE_DRIFT');
 return Object.freeze({...raw,'miniapp-menu.js':js,'miniapp-menu.css':projected.css});
}
function replace(s,from,to){
 if(typeof s!=='string'||s.split(from).length!==2)throw Error('MINIAPP_PUBLIC_CHILD_SOURCE_DRIFT');
 return s.replace(from,()=>to);
}
function candidateChildAssets(assets){
 const out={...assets},changed=new Map();
 for(const [name,anchor] of Object.entries(terminal)){
  let js=replace(assets[name],anchor,'if(window.SMMiniMenuReturn?.())return;'+anchor);
  if(name==='d1-attendance.js'){
   const reset="auth.hidden=true;selected='';drafts.clear();render();";
   js=replace(js,reset,reset+"\n  const wanted=window.SMMiniTakePractice?.();if(wanted&&ids.has(wanted)){select(wanted,true);openCard?.scrollIntoView?.({block:'nearest'});}");
   const select="function select(id){\n  if(busy||closed||uncertain||calendarMode)return;";
   js=replace(js,select,"function select(id,initial=false){\n  if((busy&&!initial)||closed||uncertain||calendarMode)return;");
  }
  out[name]=js+'\n'+installReturn;
  changed.set(name,hash(out[name]));
 }
 // Keep the referrer on this same-origin hop only, as in stageMenuLegacy;
 // the existing page-wide no-referrer policy remains in force elsewhere.
 const profile='my-smash.html', gachaPath='/d1-app/liff/my-smash-gacha.html';
 out[profile]=replace(assets[profile],
  '<a class="smash-menu-link" href="'+gachaPath+'">',
  '<a class="smash-menu-link" referrerpolicy="same-origin" href="'+gachaPath+'">');
 const match='match.js',matchClose="if(!nativeReadOnly()&&new URLSearchParams(location.search).get('from')!=='line')";
 out[match]=replace(assets[match],matchClose,'if(window.SMMiniMenuReturn?.())return;'+matchClose)+'\n'+installReturn;
 changed.set(match,hash(out[match]));
 const tour='tournament-entry.html',tourClose="try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return}}catch{}try{window.close()}catch{}";
 out[tour]=replace(assets[tour],tourClose,installReturn+'if(window.SMMiniMenuReturn?.())return;'+tourClose);
 const live='live.js';
 if(typeof assets[live]!=='string'||assets[live].includes('SMMiniMenuActive'))throw Error('MINIAPP_PUBLIC_CHILD_SOURCE_DRIFT');
 out[live]=assets[live]+'\n'+installReturn+`;(function(w){'use strict';if(!w.SMMiniMenuActive?.())return;const h=w.document.querySelector('.app-header .header-btns');if(!h)return;const b=w.document.createElement('button');b.type='button';b.className='btn-outline';b.textContent='✕ 閉じる';b.addEventListener('click',()=>{if(w.SMStageUX?.isBusy?.()||w.SMD1Transport?.pending?.()||w.document.querySelector('dialog[open]'))return;w.SMMiniMenuReturn?.();});h.append(b);})(window);\n`;
 changed.set(live,hash(out[live]));
 for(const [k,v] of Object.entries(out))if(k.endsWith('.html')){
  out[k]=v.replace(/((?:src|href)=")([^"<>?]+)(?:\?v=[A-Za-z0-9_-]+)?(")/g,(all,a,src,b)=>changed.has(src)?a+src+'?v='+changed.get(src)+b:all);
 }
 return Object.freeze(out);
}
module.exports={candidateMenuAssets,candidateChildAssets};
