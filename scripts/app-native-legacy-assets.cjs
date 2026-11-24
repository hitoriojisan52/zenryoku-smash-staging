'use strict';
const fs=require('node:fs'),path=require('node:path');
const files=['style.css','live-access.css','live-access-v2.css','stage-ui.css','date-format.js','model.js','access-v2-mode.js','live-access.js','stage-ui.js','dialog-close.js','live-access-v2.js','cash-reconcile.js','visitor-approval.js','stage-role-preview.js','live.js','registration.css','registration.js','match.css','access.css','match-confirm.js','match.js','qrcode.min.js','access-ui.js'];
const receiptUiEdits=[
  [
    "(S.actor?.collectionAvailable===true&&(id==='receiptBtn'||id==='reimbursementBtn'&&!S.actor.ledgerAvailable))",
    "(S.actor?.collectionAvailable===true&&(id==='receiptBtn'&&(!S.actor.receiptAvailable||!ledger||ledger.status==='confirmed')||id==='reimbursementBtn'&&!S.actor.ledgerAvailable))"
  ],
  [
    "ledger.status==='confirmed'||S.actor?.collectionAvailable===true",
    "ledger.status==='confirmed'||S.actor?.receiptAvailable!==true"
  ],
  [
    "$('ledgerReimbursementReceipt').disabled=!reimb||S.actor?.ledgerAvailable===true;",
    "$('ledgerReimbursementReceipt').disabled=!reimb||S.actor?.receiptAvailable!==true;"
  ],
  [
    "kind==='reimbursement'&&!S.actor?.ledgerAvailable?await prepareReceiptFile_",
    "kind==='reimbursement'&&S.actor?.receiptAvailable===true?await prepareReceiptFile_"
  ],
  [
    "const file=S.actor?.ledgerAvailable?null:await prepareReceiptFile_",
    "const file=S.actor?.receiptAvailable!==true?null:await prepareReceiptFile_"
  ],
  [
    "$('reimbursementReceipt').disabled=S.actor?.ledgerAvailable===true;",
    "$('reimbursementReceipt').disabled=S.actor?.receiptAvailable!==true;"
  ],
  [
    "const row=(ledgerResult?.ledger||[]).find(r=>r.rowId===rowId);",
    "const row=ledgerResult?.rowId===rowId&&Number.isSafeInteger(ledgerResult.version)?{rowId,version:ledgerResult.version}:null;"
  ],
  [
    "S.receiptPartialWarning='収支は保存済みですが領収書の添付だけ失敗しました。収支を再登録せず、収支表の「修正」から再添付してください。'+e.message;",
    "S.receiptPartialWarning=e?.code==='D1_OPERATION_UNKNOWN'?'収支は保存済みですが領収書の保存結果が不明です。収支・領収書を再登録せず更新で確認してください。確認できない場合は管理者へ連絡してください。':'収支は保存済みですが領収書の添付だけ失敗しました。収支を再登録せず、収支表の「修正」から再添付してください。'+e.message;"
  ],
  [
    "notice.textContent=S.actor.guestShareAvailable?'D1移行中：集金・会計・対戦表・閲覧QRが利用できます。領収書は未接続です。':'D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QRは未接続です。';",
    "notice.textContent=S.actor.receiptAvailable?'D1移行中：集金・会計・対戦表・領収書'+(S.actor.guestShareAvailable?'・閲覧QR':'')+'が利用できます。':S.actor.guestShareAvailable?'D1移行中：集金・会計・対戦表・閲覧QRが利用できます。領収書は未接続です。':'D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QRは未接続です。';"
  ]
];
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
 // Native-only admin archive review, reusing the standard toolbar and busy/error handling.
 replace('<span class="manage-section-heading" role="heading" aria-level="3">検証用メニュー</span>','<button id="d1ArchiveOpen" type="button" class="btn-outline" hidden disabled>削除履歴の確認</button><span class="manage-section-heading" role="heading" aria-level="3">検証用メニュー</span>');
 replace('<script src="date-format.js?v=1664"></script>','<dialog id="d1ArchiveDialog" class="stage-has-toolbar" aria-labelledby="d1ArchiveTitle"><div class="stage-dialog-toolbar"><h2 id="d1ArchiveTitle">削除履歴の確認</h2><div class="stage-dialog-toolbar-actions"><button id="d1ArchiveClose" type="button" class="btn-outline stage-dialog-top-close">✕ 閉じる</button></div></div><p id="d1ArchiveNotice" class="stage-system-message stage-system-message--neutral">削除済み日程の保全状況を確認できます。復元・再実行・削除は行いません。</p><div id="d1ArchiveRecords"></div><div class="modal-actions"><button id="d1ArchiveRefresh" type="button" class="btn-outline">更新</button><button id="d1ArchiveOlder" type="button" class="btn-outline" disabled>次の5件</button></div></dialog><script src="date-format.js?v=1664"></script>');
 replace('<script src="d1-live-transport.js"></script>','<script src="d1-live-transport.js"></script><script src="d1-archive-review.js"></script>');
 assets['d1-archive-review.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-archive-review.js'),'utf8');
 const live=assets['live.js'];
 const marker=" const admin=S.actor.role==='admin',participation=S.actor.participationAvailable===true,manager=['admin','duty'].includes(S.actor.role);";
 if(!live.includes(marker)||!live.includes('領収書・閲覧QR等は未接続です。'))throw Error('native archive UI contract changed');
 assets['live.js']=live.replace(marker,marker+"\n window.SMD1ArchiveReview?.setup(S.actor);").replace("notice.textContent='D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QR等は未接続です。';","notice.textContent=S.actor.guestShareAvailable?'D1移行中：集金・会計・対戦表・閲覧QRが利用できます。領収書は未接続です。':'D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QRは未接続です。';");
 for(const [from,to] of receiptUiEdits){if(assets['live.js'].split(from).length!==2)throw Error('native receipt UI contract changed');assets['live.js']=assets['live.js'].replace(from,to);}
 assets['live.html']=html;assets['d1-live-transport.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-live-transport.js'),'utf8');
 for(const m of html.matchAll(/(?:src|href)="([^"]+)"/g)){const v=m[1].split('?')[0];if(v.startsWith('/d1-app/'))continue;if(!Object.hasOwn(assets,v))throw Error('unexpected UI asset: '+v);}
 return assets;
}
module.exports={legacyAssets,receiptUiEdits};
