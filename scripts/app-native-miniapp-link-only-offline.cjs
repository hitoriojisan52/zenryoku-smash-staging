'use strict';
// #1170: offline projection of the existing menu for the unverified published
// slot. This file grants no routes or privileges and is not called by a Worker.
const ids=Object.freeze({development:'2013279510-9W7sLmMY',published:'2013279512-kzr4aCR2'});
function replaceExactly(text,from,to){
 if(typeof text!=='string'||text.indexOf(from)<0||text.indexOf(from)!==text.lastIndexOf(from))
  throw new Error('MINIAPP_LINK_SOURCE_MISMATCH');
 return text.replace(from,()=>to);
}
function projectLinkOnlyMenu({script,css}){
 let js=replaceExactly(script,"menuUrl='https://miniapp.line.me/"+ids.development+"'","menuUrl='https://miniapp.line.me/"+ids.published+"'");
 js=replaceExactly(js,"liffId:'"+ids.development+"'","liffId:'"+ids.published+"'");
 js=replaceExactly(js,"officialLineUrl='https://lin.ee/sakOg0H'","officialLineUrl='https://lin.ee/9nA6uR8'");
 if(!js.includes('全力☆スマッシュの総合メニューを開けます。')||!js.includes("label:'総合メニューを開く'"))throw Error('MINIAPP_LINK_SOURCE_MISMATCH');
 const begin="  const shortcut=button('shortcut',async()=>{";
 const end="  });shortcut.textContent='ホーム画面に追加';\n";
 const a=js.indexOf(begin), b=js.indexOf(end);
 if(a<0||b<a||a!==js.lastIndexOf(begin)||b!==js.lastIndexOf(end)||!js.slice(a,b).includes('createShortcutOnHomeScreen'))
  throw new Error('MINIAPP_LINK_ACTION_MISMATCH');
 js=js.slice(0,a)+js.slice(b+end.length);
 js=replaceExactly(js,'actions.append(shortcut,share);','actions.append(share);');
 if(/2013279510|2013279511|sakOg0H|createShortcutOnHomeScreen|ホーム画面に追加/.test(js))throw new Error('MINIAPP_LINK_DEVELOPMENT_CONTENT');
 const style=replaceExactly(css,'#app .v8-menu-actions{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,1fr);gap:6px}',
  '#app .v8-menu-actions{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}');
 return Object.freeze({script:js,css:style});
}
module.exports={projectLinkOnlyMenu};
