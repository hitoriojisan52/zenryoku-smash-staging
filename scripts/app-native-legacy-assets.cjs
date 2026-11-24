'use strict';
const fs=require('node:fs'),path=require('node:path');
const files=['style.css','live-access.css','live-access-v2.css','stage-ui.css','date-format.js','model.js','access-v2-mode.js','live-access.js','stage-ui.js','dialog-close.js','live-access-v2.js','cash-reconcile.js','visitor-approval.js','stage-role-preview.js','live.js','registration.css','registration.js','match.css','access.css','match-confirm.js','match.js','qrcode.min.js','access-ui.js'];
function legacyAssets(root){
 const assets=Object.fromEntries(files.map(name=>[name,fs.readFileSync(path.join(root,name),'utf8')]));
 let html=fs.readFileSync(path.join(root,'live.html'),'utf8');
 const replace=(from,to)=>{if(!html.includes(from))throw Error('legacy UI asset contract changed');html=html.replace(from,to);};
 replace('<script src="runtime-config.js?v=164a"></script>','<script src="d1-live-transport.js"></script>');
 replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js"></script>','');
 replace('href="https://liff.line.me/2012602642-XBSkXduO"','href="/d1-app/"');
 replace('検証用LIFFを開く','認証画面へ戻る');
 replace('</h1><div class="header-btns">','</h1><a href="/d1-app/" class="btn-outline">認証画面</a><div class="header-btns">');
 replace('>接続試験</small>','>D1移行中</small>');
 let registration=fs.readFileSync(path.join(root,'registration.html'),'utf8');
 registration=registration.replace('<script src="runtime-config.js?v=1686-registration-liff"></script>','<script src="d1-registration-transport.js"></script>').replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js"></script>','');
 if(registration.includes('runtime-config.js')||registration.includes('static.line-scdn.net')||!registration.includes('d1-registration-transport.js'))throw Error('registration asset contract changed');
 assets['registration.html']=registration;assets['d1-registration-transport.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-registration-transport.js'),'utf8');
 let match=fs.readFileSync(path.join(root,'match.html'),'utf8');
 match=match.replace('<script src="runtime-config.js?v=163c"></script>','<script src="d1-live-transport.js"></script>').replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js"></script>','').replace('</h1><div id="accessQrHeader"','</h1><a href="/d1-app/liff/live.html" class="btn-outline">戻る</a><div id="accessQrHeader"');
 if(match.includes('runtime-config.js')||match.includes('static.line-scdn.net')||!match.includes('d1-live-transport.js'))throw Error('match asset contract changed');
 for(const m of match.matchAll(/(?:src|href)="([^"]+)"/g)){const v=m[1].split('?')[0];if(v.startsWith('/d1-app/'))continue;if(v!=='d1-live-transport.js'&&!Object.hasOwn(assets,v))throw Error('unexpected match asset: '+v);}
 assets['match.html']=match;
 // Reuse the original guest page and rendering; only swap the API transport.
 let guest=fs.readFileSync(path.join(root,'guest.html'),'utf8');
 guest=guest.replace('connect-src https://zenryoku-smash-staging-api.hitori-ojisan-52.workers.dev','connect-src \'self\'');
 let guestJs=fs.readFileSync(path.join(root,'guest.js'),'utf8');
 guestJs=guestJs.replace("const API='https://zenryoku-smash-staging-api.hitori-ojisan-52.workers.dev/api/match/guest';","const API='/d1-app/v1/match/guest';")
  .replace("headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),cache:'no-store'","headers:{'Content-Type':'application/json','x-zs-request':'1'},credentials:'omit',body:JSON.stringify({token}),cache:'no-store'");
 if(guest.includes('workers.dev')||guestJs.includes('workers.dev')||!guestJs.includes("'x-zs-request':'1'"))throw Error('guest asset contract changed');
 assets['guest.html']=guest;assets['guest.js']=guestJs;
 html=html.replace('<button id="visitorMemberStart"','<button id="memberMatchStart" type="button" class="btn-outline" disabled>🏸 対戦表</button><button id="visitorMemberStart"');
 assets['live.html']=html;assets['d1-live-transport.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-live-transport.js'),'utf8');
 for(const m of html.matchAll(/(?:src|href)="([^"]+)"/g)){const v=m[1].split('?')[0];if(v.startsWith('/d1-app/'))continue;if(!Object.hasOwn(assets,v))throw Error('unexpected UI asset: '+v);}
 return assets;
}
module.exports={legacyAssets};
