
'use strict';
// Actual generated markup and Chromium with fictional APIs; no external dependencies.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..'),assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root),h=assets['live.html'];
const node={addEventListener(){}};const uiContext={window:{},document:{getElementById:()=>node,querySelector:()=>null}};
vm.runInNewContext(fs.readFileSync(path.join(root,'stage-ui.js'),'utf8'),uiContext);
const err=uiContext.window.SMStageUX.errorDetails;
assert.match(err({apiPath:'/api/receipt/upload',status:503,detail:'RECEIPT_SHARING',message:'raw secret'}).message,/共有設定.*再操作せず/);
assert.match(err({apiPath:'/api/receipt/preflight',code:'RECEIPT_PREFLIGHT_STOP',detail:'RECEIPT_SHARING',message:'raw secret'}).message,/今回の保存は開始していません.*共有設定/);
assert.match(err({apiPath:'/api/receipt/get',status:503,detail:'RECEIPT_PERMISSION',message:'raw secret'}).message,/アクセス権限/);
assert.doesNotMatch(err({apiPath:'/api/receipt/get',status:503,detail:'__proto__',message:'raw secret'}).message,/secret/);
assert.match(err({apiPath:'/api/schedule/add',status:503,detail:'RECEIPT_SHARING',message:'raw secret'}).message,/通信/);

const d1ctx={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'d1-staging/app-native/d1-errors.js'),'utf8'),d1ctx);const d1err=d1ctx.window.SMD1Errors.details;
assert.match(d1err({apiPath:'/api/receipt/preflight',code:'RECEIPT_PREFLIGHT_STOP',detail:'RECEIPT_PENDING'}).message,/今回の保存は開始していません/);
assert.match(d1err({apiPath:'/api/ledger/change',code:'conflict',detail:'LEDGER_RECEIPT_PENDING'}).message,/収支の保存を開始していません/);
assert.match(d1err({apiPath:'/api/receipt/upload',code:'RECEIPT_NOT_SAVED'}).message,/再登録できます/);
assert.ok(assets['live.js'].includes('if(receiptOnly){let result;try{result=await uploadReceipt_(file,prior)'));
async function preflightClient(){
 const values=new Map(),calls=[],timeouts=[];let ready=false,uploadFails=false,flag=true,knownNoSave=null,financeEnabled=false,financeState='no_matching_record',overviewFail=false,optional=false,stageMode='ready',attachMode='attached';
 const env={window:{},location:{protocol:'https:',hostname:'zenryoku-smash-app-native-business-stage.example.workers.dev',pathname:'/d1-app/liff/live.html'},localStorage:{get length(){return values.size;},key:i=>[...values.keys()][i]??null,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)},AbortSignal:{timeout(ms){timeouts.push(ms);return AbortSignal.timeout(ms)}},fetch:async(url,opts)=>{
  const route=url.split('/v1/')[1],b=opts.body?JSON.parse(opts.body):null;calls.push(route);
  const data=route==='auth/session'?{authenticated:true,active:true,admin:true,role:'admin',memberId:'M-SYN',csrfToken:'fictional',participationAvailable:true,receiptAvailable:true,receiptPreflightAvailable:flag,receiptLegacyCloseAvailable:flag,financeRecoveryAvailable:financeEnabled,receiptOptionalAvailable:optional,collectionAvailable:true,ledgerAvailable:true}:route==='receipt/optional-stage'?(stageMode==='ready'?{status:'ready',operationId:b.operationId,rowId:b.rowId,ticket:'a'.repeat(64)}:{status:'skipped',reason:stageMode==='unsafe'?'fictional raw secret':'RECEIPT_SHARING'}):route==='receipt/optional-attach'?(attachMode==='attached'?{status:'attached',rowId:b.rowId,version:2,receiptAttached:true,replaced:false}:{status:'not_confirmed'}):route==='receipt/preflight'?{readOnly:true,ready:true,rowId:b.rowId,version:b.expectedVersion}:route==='receipt/upload'?{rowId:b.rowId,version:b.expectedVersion+1,receiptAttached:true,replaced:false}:route==='receipt/lookup'?(typeof knownNoSave==='function'?knownNoSave(b):knownNoSave??{status:'unknown'}):route==='overview'?(overviewFail?{}:{practices:[]}):route==='ledger/lookup'?{status:'unknown'}:route==='finance/recovery-inspect'?{status:financeState,operationId:b.journal.operationId,mode:'ledger.change',target:b.journal.rowId,action:b.journal.action,...(financeState==='no_matching_record'?{observedAt:'2026-12-03T00:00:00Z',proof:'a'.repeat(64)}:{})}:route==='finance/recovery-close'?(financeState='closed_unknown',{status:financeState,operationId:b.journal.operationId,mode:'ledger.change',target:b.journal.rowId,action:b.journal.action}):null;
  if(route==='receipt/preflight'&&!ready)return {ok:false,status:503,json:async()=>({ok:false,error:'unavailable',detail:'RECEIPT_SHARING'})};
  if(route==='receipt/upload'&&uploadFails||route==='receipt/optional-stage'&&stageMode==='lost'||route==='receipt/optional-attach'&&attachMode==='lost')throw Error('lost');
  return {ok:true,status:200,json:async()=>({ok:true,data})};
 }};
 vm.runInNewContext(fs.readFileSync(path.join(root,'d1-staging/app-native/d1-live-transport.js'),'utf8'),env);
 const call=env.window.SMD1Transport.call,b={rowId:'R-SYN-001',operationId:'OP-SYN-RECEIPT-01',expectedVersion:1,fileName:'fictional.pdf',mimeType:'application/pdf',base64:'unused'};
 await assert.rejects(()=>call('/api/receipt/upload',b),e=>e.code==='RECEIPT_PREFLIGHT_STOP');assert.equal(values.size,0);assert.ok(!calls.includes('receipt/upload'));
 ready=true;await call('/api/receipt/upload',b);assert.equal(values.size,0);assert.equal(calls.filter(x=>x==='receipt/upload').length,1);
 uploadFails=true;await assert.rejects(()=>call('/api/receipt/upload',{...b,operationId:'OP-SYN-RECEIPT-02'}));assert.ok(values.has('zs-receipt-pending-v1:row:'+b.rowId));const n=calls.filter(x=>x==='receipt/preflight').length;
 await assert.rejects(()=>call('/api/receipt/upload',{...b,operationId:'OP-SYN-RECEIPT-03'}));assert.equal(calls.filter(x=>x==='receipt/preflight').length,n);assert.equal(calls.filter(x=>x==='receipt/upload').length,2);
 knownNoSave={status:'not_saved',operationId:'OP-SYN-RECEIPT-02',rowId:b.rowId,expectedVersion:1,reason:'RECEIPT_SHARING'};
 await assert.rejects(()=>call('/api/receipt/upload',{...b,operationId:'OP-SYN-RECEIPT-04'}),e=>e.code==='RECEIPT_NOT_SAVED');assert.equal(values.size,0);assert.equal(calls.filter(x=>x==='receipt/upload').length,2);
 uploadFails=false;await call('/api/receipt/upload',{...b,operationId:'OP-SYN-RECEIPT-05'});assert.equal(values.size,0);assert.equal(calls.filter(x=>x==='receipt/upload').length,3);
 const legacy={memberId:'M-SYN',rowId:'R-OLD-001',operationId:'OP-OLD-RECEIPT-01',expectedVersion:1};values.set('zs-receipt-pending-v1',JSON.stringify(legacy));knownNoSave=null;
 await call('/api/receipt/upload',{...b,rowId:'R-NEW-001',operationId:'OP-SYN-RECEIPT-06'});assert.equal(values.get('zs-receipt-pending-v1'),JSON.stringify(legacy));assert.equal(values.size,1);
 const before=calls.filter(x=>x==='receipt/upload').length;await assert.rejects(()=>call('/api/receipt/upload',{...b,rowId:legacy.rowId,operationId:'OP-SYN-RECEIPT-07'}));assert.equal(calls.filter(x=>x==='receipt/upload').length,before);assert.equal(values.get('zs-receipt-pending-v1'),JSON.stringify(legacy));
 uploadFails=true;await assert.rejects(()=>call('/api/receipt/upload',{...b,rowId:'R-NEW-002',operationId:'OP-SYN-RECEIPT-08'}));assert.equal(values.size,2);uploadFails=false;
 await call('/api/receipt/upload',{...b,rowId:'R-NEW-003',operationId:'OP-SYN-RECEIPT-09'});assert.equal(values.size,2);
 const uploadsBeforeClose=calls.filter(x=>x==='receipt/upload').length;
 knownNoSave={status:'closed_unknown',operationId:legacy.operationId,rowId:'R-WRONG',expectedVersion:1};
 await assert.rejects(()=>call('/api/receipt/upload',{...b,rowId:legacy.rowId,operationId:'OP-SYN-RECEIPT-10'}));assert.equal(values.size,2);
 knownNoSave={...knownNoSave,rowId:legacy.rowId};
 await assert.rejects(()=>call('/api/receipt/upload',{...b,rowId:legacy.rowId,operationId:'OP-SYN-RECEIPT-11'}),e=>e.code==='RECEIPT_CLOSED_UNKNOWN');
 assert.equal(values.has('zs-receipt-pending-v1'),false);assert.equal(values.size,1);assert.equal(calls.filter(x=>x==='receipt/upload').length,uploadsBeforeClose);
 // Two attempts on the same row: one known closed, one no matching claim.
 values.clear();const second={...legacy,operationId:'OP-SECOND-RECEIPT-02'};
 values.set('zs-receipt-pending-v1',JSON.stringify(legacy));values.set('zs-receipt-pending-v1:row:'+legacy.rowId,JSON.stringify(second));
 const foreign={...legacy,rowId:'R-OTHER',memberId:'M-OTHER'};values.set('zs-receipt-pending-v1:row:'+foreign.rowId,JSON.stringify(foreign));
 const finance={path:'ledger/change',operationId:'OP-SECOND-FINANCE-01',rowId:legacy.rowId,action:'edit'};
 values.set('zs-collection-pending-v1',JSON.stringify(finance));
 knownNoSave=x=>{assert.equal(x.readOnly,true);return x.operationId===legacy.operationId?{status:'closed_unknown',operationId:legacy.operationId,rowId:legacy.rowId,expectedVersion:1}:{status:'no_matching_claim'};};
 const d=await call('/api/receipt/local-status',{});assert.equal(d.checked,2);assert.equal(d.cleared,1);assert.equal(d.noClaim,1);assert.equal(d.other,1);assert.equal(d.finance,'pending');assert.equal(values.size,3);
 assert.equal(values.get('zs-receipt-pending-v1:row:'+legacy.rowId),JSON.stringify(second));assert.equal(values.get('zs-collection-pending-v1'),JSON.stringify(finance));
 assert.equal(calls.filter(x=>x==='receipt/upload').length,uploadsBeforeClose);
 await assert.rejects(()=>call('/api/overview',{}),e=>e.code==='FINANCE_PENDING_UNKNOWN');assert.equal(values.get('zs-collection-pending-v1'),JSON.stringify(finance));
 values.set('zs-collection-pending-v1','{invalid');await assert.rejects(()=>call('/api/overview',{}),e=>e.code==='FINANCE_PENDING_INVALID');
 values.delete('zs-collection-pending-v1');assert.equal((await call('/api/overview',{})).practices.length,0);assert.equal(values.size,2);
 values.set('zs-collection-pending-v1',JSON.stringify(finance));financeEnabled=true;
 await assert.rejects(()=>call('/api/finance/local-close',{}));assert.equal(calls.filter(x=>x==='finance/recovery-close').length,0);
 assert.equal((await call('/api/finance/local-inspect',{})).status,'no_matching_record');
 values.set('zs-collection-pending-v1',JSON.stringify({...finance,operationId:'OP-REPLACEMENT-FINANCE-01'}));
 await assert.rejects(()=>call('/api/finance/local-close',{}));assert.equal(calls.filter(x=>x==='finance/recovery-close').length,0);
 values.set('zs-collection-pending-v1',JSON.stringify(finance));
 await call('/api/finance/local-inspect',{});assert.equal((await call('/api/finance/local-close',{})).status,'closed_unknown');
 assert.equal(values.get('zs-collection-pending-v1'),JSON.stringify(finance));
 await assert.rejects(()=>call('/api/finance/local-close',{}));assert.equal(calls.filter(x=>x==='finance/recovery-close').length,1);
 overviewFail=true;await assert.rejects(()=>call('/api/overview',{}));assert.equal(values.get('zs-collection-pending-v1'),JSON.stringify(finance));
 overviewFail=false;assert.equal((await call('/api/overview',{})).practices.length,0);assert.equal(values.has('zs-collection-pending-v1'),false);assert.equal(values.size,2);
 // Optional stage must never create a new local journal or start a recovery.
 optional=true;const snapshot=[...values.entries()],lookupCount=calls.filter(x=>x==='receipt/lookup').length;
 const beforeAttach=calls.filter(x=>x==='receipt/optional-attach').length;
 const phases=[];const progress=n=>phases.push(n);
 stageMode='lost';assert.equal((await call('/api/receipt/upload',b,progress)).reason,'RECEIPT_OPTIONAL_RESPONSE');
 stageMode='skipped';assert.equal((await call('/api/receipt/upload',b)).reason,'RECEIPT_SHARING');
 stageMode='unsafe';assert.equal((await call('/api/receipt/upload',b,progress)).reason,'RECEIPT_OPTIONAL_RESPONSE');assert.deepEqual(phases,[]);
 assert.equal(calls.filter(x=>x==='receipt/optional-attach').length,beforeAttach);
 stageMode='ready';attachMode='lost';const lostAttach=await call('/api/receipt/upload',b,progress);assert.equal(lostAttach.status,'not_confirmed');assert.equal(lostAttach.reason,'RECEIPT_OPTIONAL_ACK');
 attachMode='attached';assert.equal((await call('/api/receipt/upload',b,n=>{progress(n);throw Error('display only')})).receiptAttached,true);assert.deepEqual(phases,[2,2]);
 assert.equal(calls.filter(x=>x==='receipt/optional-attach').length,beforeAttach+2);assert.equal(calls.filter(x=>x==='receipt/lookup').length,lookupCount);
 assert.deepEqual([...values.entries()],snapshot);
 assert.equal(timeouts.length,calls.length);for(let i=0;i<calls.length;i++){if(calls[i]==='receipt/optional-stage')assert.equal(timeouts[i],50000);if(calls[i]==='receipt/optional-attach')assert.equal(timeouts[i],30000);}
 values.set('zs-collection-pending-v1',JSON.stringify(finance));const beforeStage=calls.filter(x=>x==='receipt/optional-stage').length;
 await assert.rejects(()=>call('/api/receipt/upload',b));assert.equal(calls.filter(x=>x==='receipt/optional-stage').length,beforeStage);
 values.delete('zs-collection-pending-v1');
 console.log('Optional receipt client: no new journal or lookup; stage timeout skips attach, final response loss not claimed absent, finance journal protected PASS');
 console.log('Finance recovery client: no premature release, no duplicate close, changed journal rejected, exact terminal plus fresh snapshot PASS');
 console.log('Two receipt attempts, exact terminal, no matching claim, foreign owner and independent finance journal diagnosis PASS');
 console.log('Receipt legacy close: exact terminal clears only matching journal; no resend PASS');
 console.log('Receipt scoped journal: legacy remains, different row succeeds, same row refuses, two unknowns preserved PASS');
 console.log('Receipt preflight client: safe refusal/no journal, success, unknown and old journal no-resend PASS');
}

const dialog=id=>h.match(new RegExp('<dialog id="'+id+'"[\\s\\S]*?<\\/dialog>'))[0];
const fixture=String.raw`window.calls=[];window.failAt=0;window.listFail=false;window.trashCount=0;window.confirm=()=>{throw Error("browser confirm forbidden");};
window.SMDate={date:x=>x,dateTimeJst:x=>x};window.SMStageUX={isBusy:()=>false,run:async(_,fn)=>fn(),showError:async()=>{}};
window.SMReceiptPdf={clear(){},status(t){document.getElementById('receiptPdfStatus').textContent=t;},open:async()=>{window.pdfOpened=true;}};
let a=(n,state,mode=null)=>({recordId:'RA-'+String(n).repeat(64),rowId:'R-fixture-'+n,date:'2026-11-24',kind:'reimbursement',recordedAt:'2026-11-24T00:00:00Z',state,fileName:'test.pdf',size:24,mode});
window.items=[a(1,'eligible'),a(2,'eligible'),a(3,'used'),a(4,'protected'),a(5,'unknown','trash')];
window.financePending=false;window.financeWrites=0;window.financeMode='no_matching_record';window.legacyPending=false;window.closeWrites=0;window.closeMode='eligible';window.closeLost=false;
window.groupConfig={name:'架空グループ',version:1,registered:true,enabled:true};window.groupWrites=0; if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:()=> '00000000-0000-4000-8000-000000000001'});
window.SMD1Transport={call:async(path,b)=>{calls.push([path,b]);if(path.endsWith('group-config-save')){groupWrites++;if(b.expectedVersion!==groupConfig.version)throw Error('version');return groupConfig={name:b.name,version:groupConfig.version+1,registered:false,enabled:false};}if(path.endsWith('group-config'))return {...groupConfig};if(path.endsWith('local-status'))return {checked:0,cleared:0,pending:0,noClaim:0,unknown:0,other:0,invalid:0,incomplete:false,finance:financePending?'pending':'none',financeKind:'収支修正'};if(path.endsWith('local-inspect'))return {status:financeMode,kind:'収支修正'};if(path.endsWith('local-close')){financeWrites++;financeMode='closed_unknown';return {status:financeMode,kind:'収支修正'};}if(path.endsWith('review-list')){if(window.delayReview)return new Promise(resolve=>window.releaseReview=resolve);return {readOnly:true,records:legacyPending?[{operationId:'OP-SYN-LEGACY-CLOSE',status:'pending',kind:'reimbursement',date:'2026-11-24',startedAt:'2026-11-24T00:00:00Z',replacement:false}]:[],next:null};}if(path.endsWith('review-inspect')){return {readOnly:true,operationId:b.operationId,status:closeMode==='eligible'?'unknown':'unverifiable',diagnostic:{observation:closeMode==='eligible'?'none':'ambiguous',fence:'unknown'},closeEligible:closeMode==='eligible'};}if(path.endsWith('review-close')){closeWrites++;if(b.operationId!=='OP-SYN-LEGACY-CLOSE'||b.confirm!=='close_legacy_unknown')throw Error('wrong body');if(closeLost)throw Error('lost');legacyPending=false;return {status:'closed_unknown',operationId:b.operationId,rowId:'R-fixture-close',expectedVersion:2};}if(path.endsWith('manage-list')){if(window.listFail)throw Error('read failed');let records=b.after?items.slice(2):items.slice(0,2);return {records:JSON.parse(JSON.stringify(records)),next:b.after?null:items[1].recordId};}if(path.endsWith('manage-preview'))return {rowId:b.rowId,fileName:'test.pdf',mimeType:'application/pdf',base64:btoa('%PDF-1.4 fictional')};if(path.endsWith('manage-trash')){trashCount++;if(window.delayTrash)await new Promise(resolve=>window.releaseTrash=resolve);let x=items.find(x=>x.recordId===b.attachmentId);if(trashCount===failAt){x.state='unknown';x.mode='trash';throw Error('lost');}x.state='trashed';return {status:'trashed',attachmentId:b.attachmentId};}if(path.endsWith('manage-reconcile')){let x=items.find(x=>x.recordId===b.attachmentId);x.state='trashed';x.mode=null;return {status:'trashed',attachmentId:b.attachmentId};}throw Error('unexpected route');}};
`;
const runner=String.raw`(async()=>{
 const $=id=>document.getElementById(id),check=(v,m)=>{if(!v)throw Error(m);},btn=(t)=>[...document.querySelectorAll('#d1ReceiptReviewDialog button')].find(b=>b.textContent===t),tick=()=>new Promise(r=>setTimeout(r,30)),has=t=>$('d1ReceiptReviewDialog').textContent.includes(t);
 const waitFor=async(condition,label)=>{
  for(let attempt=0;attempt<100;attempt++){
   if(condition())return;
   await tick();
  }
  throw Error('Timed out: '+label);
 };
 const status=$('d1ReceiptManagementStatus');
 const waitForLastPage=()=>waitFor(()=>has('全取得済み')&&!btn('🔄 更新').disabled,'final receipt page rendered');
 const waitForFirstPage=()=>waitFor(()=>has('読み込み済みの記録（未完了）')&&!btn('次の10件').disabled,'first receipt page rendered');
 const count=k=>document.querySelector('[data-receipt-state='+k+'] .native-system-metric-value')?.textContent,tile=k=>document.querySelector('[data-receipt-state='+k+']');
 try{
 SMD1ReceiptReview.setup({role:'duty',receiptAvailable:true,receiptManagementAvailable:true});check($('d1ReceiptReviewOpen').hidden,'duty');
 SMD1ReceiptReview.setup({role:'admin',receiptAvailable:true,receiptManagementAvailable:false});$('d1ReceiptReviewOpen').click();await waitFor(()=>has('保存結果が不明な領収書はありません。'),'review-only screen rendered');check(btn('削除可能な領収書を一括削除').closest('section').hidden,'disabled flag');$('d1ReceiptReviewClose').click();
 SMD1ReceiptReview.setup({role:'admin',receiptAvailable:true,receiptManagementAvailable:true,developerFeaturesEnabled:true,developerAvailable:false});check($('d1ReceiptReviewOpen').hidden,'developer required');
 SMD1ReceiptReview.setup({role:'admin',receiptAvailable:true,receiptManagementAvailable:true});$('d1ReceiptReviewOpen').click();await waitForFirstPage();check($('d1ReceiptManagementStatus').parentElement.classList.contains('stage-message-region')&&$('d1ReceiptManagementStatus').parentElement.previousElementSibling.classList.contains('stage-dialog-toolbar')&&$('d1ReceiptManagementStatus').getAttribute('role')==='status','single upper message region');check(document.querySelectorAll('#d1ReceiptReviewDialog .stage-message-region').length===1,'no duplicate region');check(btn('🔄 更新').parentElement.classList.contains('d1-section-heading')&&$('d1ReceiptReviewRefresh').parentElement.classList.contains('d1-section-heading'),'section update placement');check(document.querySelector('#d1ReceiptReviewDialog .native-receipt-record .btn-blue').textContent==='領収書表示','shared card and view button');check(has('読み込み済みの記録（未完了）')&&count('eligible')==='2'&&count('used')==='0'&&tile('eligible').classList.contains('is-warning'),'initial page metrics');
 check(btn('削除可能な領収書を一括削除').disabled,'partial bulk');btn('領収書表示').click();await waitFor(()=>window.pdfOpened,'PDF handoff');$('receiptPreviewDialog').close();await waitFor(()=>!$('receiptPreviewInfo').textContent,'preview cleared');
 btn('次の10件').focus();btn('次の10件').click();await waitForLastPage();check(document.activeElement.textContent==='全取得済み','last page focuses the non-destructive status');check(!btn('削除可能な領収書を一括削除').disabled&&has('全取得済み')&&['used','eligible','protected','unknown','trashed'].map(count).join(',')==='1,2,1,1,0'&&tile('protected').getAttribute('aria-label').includes('復旧用・判定不能')&&tile('unknown').classList.contains('is-error'),'complete paging');
 btn('削除可能な領収書を一括削除').click();await waitFor(()=>$('d1SharedConfirm')?.open,'confirmation shown');check(trashCount===0,'no delete before confirmation');$('d1SharedConfirm').querySelector('.btn-outline').click();await waitFor(()=>!$('d1SharedConfirm'),'confirmation cancelled');check(trashCount===0&&!$('d1SharedConfirm'),'cancel');
 failAt=2;btn('削除可能な領収書を一括削除').focus();btn('削除可能な領収書を一括削除').click();await waitFor(()=>$('d1SharedConfirm')?.open,'confirmation shown again');$('d1SharedConfirm').querySelector('.btn-danger').click();await waitFor(()=>status.classList.contains('stage-system-message--warning'),'bulk warning shown');check(has('1件の完了を確認しました')&&btn('削除可能な領収書を一括削除').disabled&&trashCount===2&&count('eligible')==='—'&&$('d1ReceiptManagementStatus').classList.contains('stage-system-message--warning')&&!$('d1ReceiptManagementStatus').dataset.skyTransient&&!$('d1ReceiptManagementStatus').textContent.startsWith('⚠'),'bulk stopped, persistent warning');check(document.activeElement===btn('🔄 更新')&&document.activeElement.getAttribute('aria-label')!==$('d1ReceiptReviewRefresh').getAttribute('aria-label'),'partial failure focuses the classification refresh');
 btn('🔄 更新').click();await waitForFirstPage();btn('次の10件').click();await waitForLastPage();check([...document.querySelectorAll('button')].filter(b=>b.textContent==='削除結果を照合').length===2,'unknown listing');btn('削除結果を照合').focus();btn('削除結果を照合').click();await waitFor(()=>has('ゴミ箱移動済みと確認しました'),'trash reconciliation');check(document.activeElement===btn('🔄 更新'),'successful reconciliation restores classification focus');check(has('ゴミ箱移動済みと確認しました')&&trashCount===2&&$('d1ReceiptManagementStatus').dataset.skyTransient==='true'&&!$('d1ReceiptManagementStatus').textContent.startsWith('✅'),'reconcile only, shared success icon');
 window.listFail=true;btn('🔄 更新').click();await waitFor(()=>status.classList.contains('stage-system-message--error'),'list failure shown');check(has('集計未取得')&&count('used')==='—'&&count('eligible')==='—'&&btn('削除可能な領収書を一括削除').disabled,'failed read not zero');
 window.listFail=false;btn('🔄 更新').click();await waitForFirstPage();btn('次の10件').click();await waitForLastPage();check(count('trashed')==='2'&&count('unknown')==='1','refreshed counts');
 const overview=document.querySelector('.native-receipt-overview'),style=getComputedStyle(tile('used'));check(style.fontSize&&style.borderTopWidth==='2px'&&getComputedStyle(overview).display==='grid','shared metric style');
 const bounds=overview.getBoundingClientRect();check([...overview.children].every(t=>{const b=t.getBoundingClientRect();return b.left>=bounds.left-1&&b.right<=bounds.right+1;}),'metrics fit');
 window.runReceiptNoticeCheck=async()=>{btn('削除結果を照合').click();await waitFor(()=>status.dataset.skyTransient==='true','completed notice');const b=document.createElement('button');b.id='receiptNoticeTestAction';b.type='button';b.textContent='テスト操作';$('d1ReceiptManagementStatus').parentElement.append(b);b.click();check($('d1ReceiptManagementStatus').textContent!=='','synthetic action preserves success');b.focus();return true;};
 window.runRevocationChecks=async()=>{
  const admin={role:'admin',receiptAvailable:true,receiptManagementAvailable:true};
  const duty={...admin,role:'duty'},reviewOnly={...admin,receiptManagementAvailable:false};
  const openReceipt=async(actor=admin)=>{
   const previousReads=calls.filter(([route])=>route.endsWith('review-list')).length;
   SMD1ReceiptReview.setup(actor);$('d1ReceiptReviewOpen').click();
   await waitFor(()=>$('d1ReceiptReviewDialog').open&&calls.filter(([route])=>route.endsWith('review-list')).length>previousReads,'receipt review opened');
   await waitFor(()=>$('d1ReceiptReviewRecords').children.length>0,'receipt review rendered');
  };
  $('d1ReceiptReviewClose').click();await tick();
  items[0].state=items[1].state='eligible';items[0].mode=items[1].mode=null;
  await openReceipt();
  window.pdfOpened=false;btn('領収書表示').click();
  await waitFor(()=>window.pdfOpened,'receipt preview loaded');
  SMD1ReceiptReview.setup(duty);
  check(!$('d1ReceiptReviewDialog').open&&!$('receiptPreviewDialog').open&&!$('receiptPreviewInfo').textContent,'revocation hides and clears the preview');
  await tick();await openReceipt();
  btn('削除').click();
  await waitFor(()=>$('d1SharedConfirm')?.open,'delete confirmation opened');
  SMD1ReceiptReview.setup(reviewOnly);
  await waitFor(()=>!$('d1SharedConfirm'),'delete confirmation dismissed');
  check(!$('d1SharedConfirm')&&trashCount===2,'management flag withdrawal cancels confirmation');
  await openReceipt(reviewOnly);
  check($('d1ReceiptReviewDialog').open&&has('保存結果が不明な領収書はありません。')&&btn('削除可能な領収書を一括削除').closest('section').hidden,'read-only review remains available');
  delayReview=true;$('d1ReceiptReviewRefresh').click();
  await waitFor(()=>typeof window.releaseReview==='function','review request in flight');
  SMD1ReceiptReview.setup(duty);delayReview=false;
  releaseReview({readOnly:true,records:[{operationId:'old',status:'pending',kind:'practice',date:'2026-12-01',startedAt:'2026-12-01'}],next:null});await tick();
  check(!$('d1ReceiptReviewRecords').children.length,'late response cannot restore revoked review data');
  await openReceipt();
  btn('次の10件').click();
  await waitFor(()=>has('全取得済み')&&!btn('削除可能な領収書を一括削除').disabled,'all receipt pages loaded');
  delayTrash=true;
  btn('削除可能な領収書を一括削除').click();
  await waitFor(()=>$('d1SharedConfirm')?.open,'bulk confirmation opened');
  $('d1SharedConfirm').querySelector('.btn-danger').click();
  await waitFor(()=>typeof window.releaseTrash==='function','bulk request in flight');
  check(trashCount===3,'first bulk request is in flight');
  SMD1ReceiptReview.setup(duty);delayTrash=false;releaseTrash();await tick();
  check(trashCount===3&&!$('d1ReceiptReviewDialog').open,'no additional bulk request after revocation');
  return true;
 };
 window.runLegacyCloseChecks=async()=>{
  const enabled={role:'admin',receiptAvailable:true,receiptManagementAvailable:true,receiptLegacyCloseAvailable:true};
  const inspectButton=()=>btn('保存先を照合'),closeButton=()=>btn('復旧処理を終了');
  legacyPending=true;closeMode='eligible';
  const reopen=async(actor=enabled)=>{
   if($('d1ReceiptReviewDialog').open)$('d1ReceiptReviewClose').click();
   await tick();SMD1ReceiptReview.setup(actor);$('d1ReceiptReviewOpen').click();
   await waitFor(()=>inspectButton()&&closeButton(),'legacy review card');
   check(closeButton().hidden,'closure not exposed before inspection');
  };
  await reopen({...enabled,receiptLegacyCloseAvailable:false});inspectButton().click();await waitFor(()=>has('保存されていないとは断定できません'),'default-off inspection');check(closeButton().hidden&&closeWrites===0,'flag off');
  await reopen();closeMode='ambiguous';inspectButton().click();await waitFor(()=>has('整合性を確認できません'),'ambiguous inspection');check(closeButton().hidden,'ambiguous refused');
  closeMode='eligible';inspectButton().click();await waitFor(()=>!closeButton().hidden,'eligible only');
  closeButton().click();await waitFor(()=>$('d1SharedConfirm')?.open,'closure confirmation');check(closeWrites===0,'no write before explicit confirm');
  $('d1SharedConfirm').querySelector('.btn-outline').click();await waitFor(()=>!$('d1SharedConfirm')&&!closeButton().disabled,'closure cancelled');check(closeWrites===0,'cancel no write');
  closeButton().click();await waitFor(()=>$('d1SharedConfirm')?.open,'closure confirmation again');SMD1ReceiptReview.setup({...enabled,receiptLegacyCloseAvailable:false});await waitFor(()=>!$('d1SharedConfirm'),'revoked close dismissed');check(closeWrites===0&&!$('d1ReceiptReviewDialog').open,'revocation before confirmation');
  await reopen();inspectButton().click();await waitFor(()=>!closeButton().hidden,'eligible after reopen');closeLost=true;closeButton().click();await waitFor(()=>$('d1SharedConfirm')?.open,'lost confirmation');$('d1SharedConfirm').querySelector('.btn-danger').click();
  await waitFor(()=>has('終了結果を確認できません'),'lost response warning');check(closeWrites===1&&closeButton().hidden,'unknown cannot retry directly');await tick();check(closeWrites===1,'no automatic resend');
  closeLost=false;await reopen();inspectButton().click();await waitFor(()=>!closeButton().hidden,'fresh explicit inspection');closeButton().click();await waitFor(()=>$('d1SharedConfirm')?.open,'fresh explicit confirmation');$('d1SharedConfirm').querySelector('.btn-danger').click();
  await waitFor(()=>has('保存結果不明のまま復旧処理を終了しました')&&has('保存結果が不明な領収書はありません。'),'closure terminal and refreshed review');
  check(closeWrites===2&&!legacyPending,'one explicit close after fresh observation');check(calls.filter(([route])=>route.endsWith('review-close')).length===2,'no duplicate close');return true;
 };
 window.runFinanceRecoveryChecks=async()=>{
  const enabled={role:'admin',receiptAvailable:true,receiptManagementAvailable:true,receiptLegacyCloseAvailable:true,financeRecoveryAvailable:true};
  if($('d1ReceiptReviewDialog').open)$('d1ReceiptReviewClose').click();await tick();
  financePending=true;financeMode='no_matching_record';SMD1ReceiptReview.setup(enabled);$('d1ReceiptReviewOpen').click();
  const inspect=()=>btn('保存結果を照合'),close=()=>btn('会計操作の復旧を終了');
  await waitFor(()=>inspect()&&close(),'finance card');check(close().hidden,'finance closure hidden before inspect');
  inspect().click();await waitFor(()=>!close().hidden,'finance closure eligible');close().click();await waitFor(()=>$('d1SharedConfirm')?.open,'finance confirmation');check(financeWrites===0,'finance not sent before confirm');
  $('d1SharedConfirm').querySelector('.btn-outline').click();await waitFor(()=>!$('d1SharedConfirm')&&!close().disabled,'finance cancel');check(financeWrites===0,'finance cancel no write');
  close().click();await waitFor(()=>$('d1SharedConfirm')?.open,'finance explicit confirm');$('d1SharedConfirm').querySelector('.btn-danger').click();await waitFor(()=>has('復旧処理を終了しました。元の操作は再送できません。集金管理に戻り、更新してください。'),'finance closure terminal');
  check(financeWrites===1&&close().hidden,'finance no repeat');
  SMD1ReceiptReview.setup({...enabled,financeRecoveryAvailable:false});await waitFor(()=>!$('d1ReceiptReviewDialog').open,'finance revoke closes dialog');
  financePending=false;return true;
 };
 window.runGroupChecks=async()=>{
 $('d1ReceiptReviewClose').click();
 const actor={role:'admin',developerAvailable:true,notificationAvailable:true};
 SMD1NotificationUI.setup({...actor,developerAvailable:false});check($('d1NoticeOpen').hidden&&$('d1NoticeOpen').disabled,'ordinary administrator cannot access history');SMD1NotificationUI.setup(actor);check(!$('d1NoticeOpen').hidden&&!$('d1NoticeOpen').disabled,'developer history available');
 const confirmation=()=>$('d1SharedConfirm');
 const name=$('d1GroupConfigName'),save=$('d1GroupConfigSave');
 const openSettings=async()=>{
  SMD1NotificationUI.setup(actor);$('d1GroupConfigOpen').click();
  await waitFor(()=>name.value===groupConfig.name,'group configuration loaded');
  name.value='架空変更';name.dispatchEvent(new Event('input'));
  check(!save.disabled,'group save enabled');
 };
 const confirmSave=async()=>{
  save.click();
  await waitFor(()=>confirmation()?.open,'group confirmation opened');
 };
 await openSettings();await confirmSave();check(groupWrites===0,'group confirmation before save');
 confirmation().querySelector('.btn-outline').click();
 await waitFor(()=>!confirmation(),'group confirmation cancelled');check(groupWrites===0,'group cancel');
 await confirmSave();SMD1NotificationUI.setup({...actor,developerAvailable:false});
 await waitFor(()=>!confirmation(),'group confirmation dismissed after access loss');
 check(groupWrites===0,'group permission revoked prevents a write');
 await openSettings();await confirmSave();
 confirmation().querySelector('.btn-green').click();
 await waitFor(()=>groupWrites===1&&!confirmation(),'single confirmed group save');
 check(groupConfig.name==='架空変更'&&groupConfig.enabled===false,'updated group state');
 return true;};
 $('testResult').textContent='RECEIPT_MANAGEMENT_PASS';
 }catch(e){$('testResult').textContent='RECEIPT_MANAGEMENT_FAIL '+e.message;}
})();`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'receipt-management-browser-'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const source=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-receipt-review.js'),'utf8');
const html='<!doctype html><meta charset="utf-8"><style>'+assets['stage-ui.css']+'</style><body class="stage-ui"><button id="d1ReceiptReviewOpen" hidden disabled>領収書管理</button>'+dialog('d1ReceiptReviewDialog')+dialog('receiptPreviewDialog')+'<button id="d1NoticeOpen" hidden disabled>通知履歴</button><button id="d1GroupConfigOpen" hidden disabled>配信設定</button><div id="d1GroupNoticeSettings" hidden></div>'+dialog('d1NoticeHistory')+dialog('d1GroupConfigDialog')+'<pre id="testResult">PENDING</pre><script>'+fixture+'</script><script>'+assets['d1-ui-interaction.js']+'</script><script>'+assets['d1-notification-ui.js']+'</script><script>'+source+'</script><script>'+runner+'</script>';
(async()=>{
 let chrome,ws;try{
 await preflightClient();
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);
 assert.ok(bin,'Chromium unavailable');
 chrome=cp.spawn(bin,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:['ignore','ignore','ignore']});
 let port;for(let i=0;i<150&&!port;i++){try{port=Number(fs.readFileSync(path.join(dir,'DevToolsActivePort'),'utf8').split('\n')[0]);}catch{}if(!port)await sleep(100);}
 assert.ok(port,'Chromium debugging unavailable');
 const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(2000)})).json();
 ws=new WebSocket(targets.find(x=>x.type==='page').webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let seq=0;const pending=new Map();ws.onmessage=e=>{const x=JSON.parse(e.data);if(pending.has(x.id)){pending.get(x.id)(x);pending.delete(x.id);}};
 async function command(method,params){const id=++seq,r=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}));});if(r.error||r.result?.exceptionDetails){const detail=r.result?.exceptionDetails;throw Error(detail?.exception?.description||detail?.text||r.error.message);}return r.result;}
 async function evaluate(expression){return (await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true}))?.result?.value;}
 await evaluate('document.open();document.write('+JSON.stringify(html)+');document.close();true');
 let result;for(let i=0;i<100;i++){result=await evaluate('document.getElementById("testResult")?.textContent');if(result&&result!=='PENDING')break;await sleep(100);}
 assert.equal(result,'RECEIPT_MANAGEMENT_PASS');
 for(const width of [320,390,400]){await command('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});await sleep(100);assert.equal(await evaluate('innerWidth'),width,'actual receipt viewport');const layout=await evaluate(`(()=>{const o=document.querySelector('.native-receipt-overview'),r=o.getBoundingClientRect();return {columns:getComputedStyle(o).gridTemplateColumns.split(' ').length,fit:r.left>=0&&r.right<=innerWidth+1&&[...o.children].every(t=>{const b=t.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1&&t.scrollWidth<=t.clientWidth+1;})};})()`);assert.deepEqual(layout,{columns:width<=340?2:6,fit:true},'metric layout '+width);}
 assert.equal(await evaluate('window.runReceiptNoticeCheck()'),true);
 await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 assert.equal(await evaluate('document.getElementById("d1ReceiptManagementStatus").textContent'),'', 'trusted operation clears success');
 assert.equal(await evaluate('window.runRevocationChecks()'),true);
 assert.equal(await evaluate('window.runLegacyCloseChecks()'),true);
 assert.equal(await evaluate('window.runFinanceRecoveryChecks()'),true);
 assert.equal(await evaluate('window.runGroupChecks()'),true);
 console.log('Receipt management Chromium: role/flag, paging, PDF viewer handoff, bulk stop, reconciliation without retry, permission loss, focus recovery, group confirmation PASS');

 // Use the actual generated form handlers and actual dialog markup in Chromium.
 // Only backend, image decoder and application-wide refresh are fictional.
 const generated=assets['live.js'];
 const slice=(start,end)=>{const a=generated.indexOf(start),b=generated.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,'optional form source: '+start);return generated.slice(a,b);};
 const handlers=[
  slice('function toast(message,success=false){','function renderGasProfile_('),
  slice('async function guard(action,','// v0.16.76:'),
  slice('async function receiptBase64_(file){','/* Do not auto-click'),
  slice('async function attachAfterLedgerSave_(','function syncPayoutWeekday_('),
  slice('function updateLedgerAmountValidity_(){','function getReimbursementPayload(prefix)'),
  slice('function getReimbursementPayload(prefix)','// v0.16.37b:'),
  slice(' let homeReceiptTarget=null;', " $('homeReceiptView').addEventListener")
 ].join('\n');
 const formFixture=String.raw`
 const $=id=>document.getElementById(id),S={actor:{role:'admin',receiptAvailable:true,receiptOptionalAvailable:true,receiptPreflightAvailable:true},pending:new Set(),mode:'add',ledgerRow:null,receiptPartialWarning:'',overview:{ledger:{rowId:'P-FIXTURE',version:3,status:'open',receiptFileId:'old-receipt'}}};
 const PERF_MODE=false,D1_STANDARD_PATH=true,D1_TRANSPORT={pending:()=>false},M={normalizeName:x=>x},uuid=()=>crypto.randomUUID();
 let calls=[],errors=[],warnings=[],progress=[],mode='attached',busy=false,finFail=false,readFail=false,decodeFail=false,missingRow=false,oldFile='old-receipt';
 const check=(v,m)=>{if(!v)throw Error(m)};
 window.SMStageUX={isBusy:()=>busy,receiptProgress:n=>{check(busy,'progress outside guard');progress.push(n)},run:async(_,fn)=>{busy=true;try{return await fn()}finally{busy=false}},showError:async e=>errors.push(e.code||e.message),showWarning:async e=>{check(!busy,'warning after busy');check(!$('toast').textContent,'warning before notice');warnings.push(e.code)},showWarningNotice:()=>false};
 window.SMD1Errors={rejectedMessage:()=>false};
 function gateEdit(){if(!['admin','duty'].includes(S.actor.role))throw Error('forbidden')}
 function close(id){$(id).close()}
 async function reload(){calls.push('reload');if(readFail)throw Error('actual refresh failure')}
 async function loadLedger(){calls.push('ledger-read')}
 async function prepareReceiptFile_(file){calls.push('prepare');if(decodeFail)throw Error('fictional image failure');return file}
 async function call(path,p,phase){
  calls.push(path);
  if(path==='/api/ledger/change'){if(finFail)throw Object.assign(Error('actual finance failure'),{code:'finance_error'});return missingRow?{}:{rowId:p.rowId,version:(p.expectedVersion||0)+1};}
  if(path==='/api/receipt/upload'){if(mode==='throw')throw Error('fictional upload failure');if(mode==='attached'||mode==='not_confirmed')phase?.(2);if(mode==='attached'){oldFile='new-receipt';return {receiptAttached:true,status:'attached'}}return {status:mode};}
  throw Error('unexpected route');
 }
 function clear(){calls=[];errors=[];warnings=[];progress=[];mode='attached';finFail=false;readFail=false;decodeFail=false;missingRow=false;oldFile='old-receipt';S.receiptPartialWarning='';S.receiptPartialReason='';S.actor.receiptOptionalAvailable=true;S.mode='add';S.ledgerRow=null;$('toast').textContent='';$('toast').className='toast';for(const id of ['ledgerEditDialog','reimbursementDialog'])if($(id).open)$(id).close();for(const id of ['ledgerReimbursementReceipt','reimbursementReceipt','homeReceipt'])$(id).value='';}
 function file(id){const data=new DataTransfer();data.items.add(new File(['%PDF-1.4 fictional'],'fixture.pdf',{type:'application/pdf'}));$(id).files=data.files}
 function fill(prefix){const ledger=prefix==='ledger';$(ledger?'ledgerPayoutDate':'payoutDate').value='2026-12-03';$(ledger?'ledgerReimbursementItem':'reimbursementItem').value='架空費目';$(ledger?'ledgerReimbursementPayee':'reimbursementPayee').value='架空担当';$(ledger?'ledgerReimbursementAmount':'reimbursementAmount').value='100';if(ledger)$('ledgerKind').value='reimbursement';}
 const event={preventDefault(){}},count=p=>calls.filter(x=>x===p).length,first=p=>calls.indexOf(p),warning=()=>$('toast').textContent;
 const yellow=()=>getComputedStyle($('toast')).backgroundColor==='rgb(255, 243, 205)'&&$('toast').classList.contains('receipt-optional-warning')&&$('toast').getAttribute('role')==='status';
 const checkSkip=label=>{check(yellow(),label+' yellow warning');check(warning().includes('添付せず')||warning().includes('添付できません'),label+' accurate skip warning');check(!errors.length&&warnings.length===1,label+' one warning dialog');check(oldFile==='old-receipt',label+' old receipt retained');};
 window.runOptionalFormChecks=async()=>{
  // Header reimbursement: no attachment, successful attachment, conversion error, storage error and final response lost.
  for(const scenario of ['none','attached','decode','skipped','throw','not_confirmed','missing-row','finance-error','refresh-error']){
   clear();fill('header');$('reimbursementDialog').showModal();if(scenario!=='none')file('reimbursementReceipt');
   if(scenario==='decode')decodeFail=true;else if(scenario==='finance-error')finFail=true;else if(scenario==='refresh-error'){mode='skipped';readFail=true}else if(scenario==='missing-row')missingRow=true;else if(scenario!=='none')mode=scenario;
   await submitReimbursement(event);
   check(count('/api/ledger/change')===1,'header finance once '+scenario);
   if(scenario==='finance-error'){check(count('/api/receipt/upload')===0&&errors.includes('finance_error')&&$('reimbursementDialog').open,'finance failure protected');continue}
   check(!$('reimbursementDialog').open,'header closed after confirmed finance '+scenario);
   if(scenario==='none'){check(!count('prepare')&&!count('/api/receipt/upload')&&!errors.length,'no file normal');continue}
   if(scenario==='missing-row'){check(!count('/api/receipt/upload'),'missing row never attach');checkSkip(scenario);continue}
   check(first('/api/ledger/change')<first('prepare'),'finance precedes conversion '+scenario);
   if(scenario==='decode'){check(!count('/api/receipt/upload'),'decode never sent');checkSkip(scenario)}
   else if(scenario==='attached'){check(oldFile==='new-receipt'&&!errors.length&&!yellow(),'normal attach')}
   else if(scenario==='not_confirmed'){check(yellow()&&warning().includes('収支は登録済み')&&!warning().includes('添付せず')&&!errors.length,'final ack loss truthful')}
   else if(scenario==='refresh-error'){check(errors.includes('actual refresh failure')&&yellow(),'real refresh failure preserved')}
   else checkSkip(scenario);
   check(count('/api/receipt/upload')<=1,'no UI retry '+scenario);
   check(JSON.stringify(progress)===JSON.stringify(scenario==='attached'?[0,1,2,3]:scenario==='decode'?[0,null]:scenario==='not_confirmed'?[0,1,2,null]:[0,1,null]),'truthful header progress '+scenario+' '+JSON.stringify(progress));
  }
  // Ledger add/edit, and receipt-only replacement: finance is not repeated.
  for(const scenario of ['add','edit','receipt-only','receipt-only-ack-loss']){
   clear();fill('ledger');$('ledgerEditDialog').showModal();file('ledgerReimbursementReceipt');mode=scenario.endsWith('ack-loss')?'not_confirmed':'skipped';
   if(scenario!=='add'){S.mode='edit';S.ledgerRow={rowId:'R-FIXTURE',version:3,date:'2026-12-03',item:'架空費目',payee:'架空担当',expense:scenario==='edit'?99:100}}
   updateEditorKind();check($('ledgerEditForm').checkValidity(),'fixture validity '+scenario+' '+[...$('ledgerEditForm').elements].filter(e=>e.willValidate&&!e.validity.valid).map(e=>e.id).join(','));
   await submitEditor(event);check(!$('ledgerEditDialog').open,'ledger closed '+scenario+' errors='+errors.join(','));
   const only=scenario.startsWith('receipt-only');check(count('/api/ledger/change')===(only?0:1),'ledger finance count '+scenario);
   if(!only)check(first('/api/ledger/change')<first('prepare'),'ledger finance first '+scenario);
   check(count('/api/receipt/upload')===1,'single attach '+scenario);
   check(JSON.stringify(progress)===JSON.stringify(scenario.endsWith('ack-loss')?[0,1,2,null]:[0,1,null]),'ledger progress '+scenario);
   if(scenario.endsWith('ack-loss'))check(yellow()&&warning().includes('収支表で確認')&&!errors.length,'standalone final ack truthful');
   else checkSkip(scenario);
  }
  // Existing header expense attachment is separate from money edits. Real event
  // handlers must never announce success when optional storage fails.
  for(const scenario of ['skipped','not_confirmed','attached']){
   clear();mode=scenario;S.overview.ledger.status='open';$('homeReceipt').disabled=false;$('receiptBtn').disabled=false;
   $('receiptBtn').click();file('homeReceipt');$('homeReceipt').dispatchEvent(new Event('change'));
   for(let i=0;i<100&&(busy||!count('reload'));i++)await new Promise(r=>setTimeout(r,10));
   check(count('/api/ledger/change')===0&&count('/api/receipt/upload')===1&&!busy,'home single attachment '+scenario);
   check($('homeReceipt').value==='','home file cleared '+scenario);
   check(JSON.stringify(progress)===JSON.stringify(scenario==='attached'?[0,1,2,3]:scenario==='not_confirmed'?[0,1,2,null]:[0,1,null]),'home progress '+scenario);
   if(scenario==='skipped')checkSkip(scenario);
   else if(scenario==='not_confirmed')check(yellow()&&!errors.length&&warning().includes('収支表で確認'),'home final ack truthful');
   else check(oldFile==='new-receipt'&&!yellow()&&!errors.length,'home normal attach');
  }
  // Existing flag-off behavior remains: a failed pre-save conversion is not silently ignored.
  clear();S.actor.receiptOptionalAvailable=false;fill('header');$('reimbursementDialog').showModal();file('reimbursementReceipt');decodeFail=true;
  await submitReimbursement(event);check(!count('/api/ledger/change')&&errors.length===1&&$('reimbursementDialog').open,'flag-off preserved');
  clear();return true;
 };
`;
 const formHtml='<!doctype html><meta charset="utf-8"><style>'+assets['style.css']+'</style><body class="stage-ui"><div id="toast" class="toast" role="status" aria-live="polite"></div>'+dialog('ledgerEditDialog')+dialog('reimbursementDialog')+'<button id="receiptBtn" type="button">領収書登録</button><input id="homeReceipt" type="file" hidden><script>'+formFixture+'</script><script>'+handlers+'</script>';
 await evaluate('document.open();document.write('+JSON.stringify(formHtml)+');document.close();true');
 assert.equal(await evaluate('window.runOptionalFormChecks()'),true);
 console.log('Optional receipt generated forms in Chromium: all 3 routes, finance-before-prepare, no file, conversion/storage/response loss, receipt-only, existing flag-off and true finance/read failure PASS');

 // #1104: actual generated collection home + shared CSS + exact generated
 // control sync/filter functions. Only business data are fictional.
 const todoMain=h.match(/<main class="container">[\s\S]*?<\/main>/)?.[0];
 assert.ok(todoMain&&todoMain.includes('id="d1DutyTodo"'));
 const inline=[...h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
 const todoFixture=String.raw`
 const $=id=>document.getElementById(id),today=()=> '2026-12-13';
 const CASH={};
 const S={practiceId:'PR-todo-fixture',actor:{role:'duty',collectionAvailable:true,ledgerAvailable:true,receiptAvailable:true},pending:new Set(),overview:{practice:{practiceId:'PR-todo-fixture',date:'2026-12-13'},participants:Array.from({length:11},(_,i)=>({attending:true,collectionCompleted:i<10})),ledger:{status:'open',expense:3570,expenseRecorded:true,receiptFileId:'',receiptCheckPending:false,canConfirm:true},collectionAccess:{canCollect:true}}};
 $('date').append(new Option('2026/12/13(日)13:30～16:00@練習会場','PR-todo-fixture'));
 $('place').textContent='場所：練習会場';$('hours').textContent='時間区分：3h';$('expense').value='3570';
 for(let i=0;i<11;i++){const p=document.createElement('div');p.className='participant-card'+(i<10?' checked':'');p.dataset.id=String(i);p.innerHTML='<div class="info"><div class="name-row"><span class="name">'+(i+1)+'. 架空利用者</span><span class="type">メンバー</span><span class="amount">(700円)</span></div></div><div class="checkbox-container"><input type="checkbox" '+(i<10?'checked':'')+'></div>'; $('collectionRows').append(p);}
 $('confirm').textContent='収支を確定';$('income').textContent='集金額：7,000円 / 7,700円';$('expenseDisplay').textContent='支出：3,570円';
 window.todoCheck=()=>{
  const d=$('d1DutyTodo'),l=S.overview.ledger,tiles=[...d.querySelectorAll('.native-duty-todo-tile')],summary=d.querySelector('output'),states=()=>tiles.map(t=>t.dataset.state).join(','),check=(v,m)=>{if(!v)throw Error(m)};
  S.actor.role='duty';S.homeReadFailed=false;l.status='open';l.receiptCheckPending=false;syncPaymentControls();
  check(states()==='pending,done,pending,pending'&&summary.textContent==='1/4 完了','open state');
  const cash=$('homeCashCounter'),confirm=$('confirm'),c=cash.getBoundingClientRect(),f=confirm.getBoundingClientRect();check(!cash.disabled&&c.right<=f.left+1&&Math.abs(c.top-f.top)<2&&c.height>=30&&Math.abs(c.height-f.height)<2,'cash shortcut placement and active: '+JSON.stringify({disabled:cash.disabled,cash:{left:c.left,right:c.right,top:c.top,height:c.height},confirm:{left:f.left,right:f.right,top:f.top,height:f.height}}));
  S.pending.add('payment');syncPaymentControls();check(cash.disabled,'cash disabled during pending');S.pending.clear();syncPaymentControls();check(!cash.disabled,'cash restored');
  const r=d.getBoundingClientRect(),list=$('list').getBoundingClientRect(),footer=document.querySelector('.home-footer-bar').getBoundingClientRect(),filter=$('d1CollectionFilter').getBoundingClientRect();
  check(!d.hidden&&r.left>=0&&r.right<=innerWidth+1&&r.height<=130&&filter.top>=r.bottom-1&&list.top>=filter.bottom-1&&list.height>0&&footer.bottom<=innerHeight+1,'compact home layout');
  check(tiles.every(t=>{const b=t.getBoundingClientRect(),a=t.querySelector('.native-duty-todo-label'),v=t.querySelector('.native-duty-todo-value');return b.left>=r.left-1&&b.right<=r.right+1&&t.scrollWidth<=t.clientWidth+1&&getComputedStyle(a).fontSize==='14px'&&getComputedStyle(v).fontSize==='14px'}),'14px tile fit');
  check(d.querySelectorAll('button,input,select,a').length===0,'read only');
  collectionFilter_('uncollected',true);check([...$('collectionRows').querySelectorAll('.participant-card')].filter(p=>!p.hidden).length===1,'filter preserved');collectionFilter_('all',true);
  l.status='confirmed';syncPaymentControls();check(!cash.disabled&&confirm.disabled,'confirmed cash read still allowed');check(states()==='na,done,na,done'&&summary.textContent==='2/2 完了'&&tiles[0].textContent.includes('11名中10名・対象外'),'closed exclusion');
  check(getComputedStyle(tiles[0]).backgroundColor==='rgb(232, 237, 242)','Sky neutral grey');
  l.status='open';syncPaymentControls();check(states()==='pending,done,pending,pending','reopen');
  S.homeReadFailed=true;syncPaymentControls();check(cash.disabled,'failed home cash disabled');check(states()==='unknown,unknown,unknown,unknown'&&!d.querySelector('progress').hasAttribute('value'),'unknown');S.homeReadFailed=false;
  S.actor.role='member';syncPaymentControls();check(d.hidden&&cash.disabled,'non-duty hidden and cash unavailable');S.actor.role='duty';syncPaymentControls();
  return {height:r.height,participants:list.height,footer:footer.bottom};
 };
 `;
 const todoCashMenu=h.match(/<button\b[^>]*id="cashCounter"[^>]*>[\s\S]*?<\/button>/)[0];
 const todoSource=[slice('function homeCashAvailable_(){','function openCash(){'),slice('function nativeHomeMenuAllowed_(){','function nativeHomeAuthorityError_(e){'),slice('function syncPaymentControls(){','function drainPaymentQueue_(){'),slice('function collectionFilter_(','function renderHome(){')].join('\n');
 const todoHtml='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+assets['style.css']+assets['live-access.css']+assets['live-access-v2.css']+assets['stage-ui.css']+inline+assets['d1-sky-premium.css']+'</style><body class="stage-ui" data-sky-theme="premium-sport">'+todoMain+'<div hidden>'+todoCashMenu+'</div><script>;(function(){try{'+todoFixture+'\n'+todoSource+'\n}catch(e){window.todoCheck=()=>{throw e};}})();</script>';
 await evaluate('document.open();document.write('+JSON.stringify(todoHtml)+');document.close();true');
 for(const width of [320,390,400]){
  await command('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});
  assert.equal(await evaluate('innerWidth'),width);
  console.log('Duty TODO actual generated home '+width+'px:',await evaluate('window.todoCheck()'));
 }
 // Actual generated stage-ui.js already embeds the native error catalog.
 const warningHtml='<!doctype html><meta charset="utf-8"><style>'+assets['style.css']+assets['stage-ui.css']+'</style><body class="stage-ui"><main></main>'+dialog('manageDialog')+dialog('ledgerDialog')+dialog('stageBusyDialog')+dialog('stageErrorDialog')+'<script>'+assets['stage-ui.js']+'</script><script>'+assets['d1-ui-interaction.js']+'</script>';
 await evaluate('document.open();document.write('+JSON.stringify(warningHtml)+');document.close();true');
 for(const width of [320,390,400]){
  await command('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});
  assert.equal(await evaluate(`(async()=>{const d=document.getElementById('stageBusyDialog'),label=document.getElementById('stageBusyLabel');await SMStageUX.run('通常処理',async()=>{if(d.querySelector('.stage-receipt-progress'))throw Error('unrelated progress');for(const n of [0,1,2,3]){SMStageUX.receiptProgress(n);const p=d.querySelector('.stage-receipt-progress'),steps=[...p.children],r=p.getBoundingClientRect();if(!d.open||!document.querySelector('main').inert||steps.length!==4||steps[n].dataset.state!=='active'||steps.slice(0,n).some(s=>s.dataset.state!=='done')||steps.slice(n+1).some(s=>s.dataset.state!=='waiting')||r.left<0||r.right>innerWidth||steps.some(s=>s.scrollWidth>s.clientWidth+1)||label.getAttribute('aria-live')!=='polite')throw Error('progress layout');}SMStageUX.receiptProgress(null);if(d.querySelector('.stage-receipt-progress')||!d.open)throw Error('failure cleanup');SMStageUX.receiptProgress(0);});return !d.open&&!d.querySelector('.stage-receipt-progress')&&!document.querySelector('main').inert;})()`),true,'real busy progress and lock '+width);
  const visible=await evaluate(`(()=>{const $=id=>document.getElementById(id);$('manageDialog').showModal();$('ledgerDialog').showModal();window.warningDone=false;window.originalPopupBodyClass=$('stageErrorMessage').className;SMStageUX.showWarning({apiPath:'/api/receipt/upload',code:'RECEIPT_SHARING',message:'fictional raw secret'}).then(()=>{SMStageUX.showWarningNotice('今回の領収書を添付せずに登録しました。');window.warningDone=true});const box=$('stageErrorDialog'),r=box.getBoundingClientRect();return box.open&&box.dataset.popupKind==='warning'&&$('stageErrorMessage').classList.contains('stage-system-message--warning')&&$('stageErrorMessage').textContent.includes('共有設定')&&!$('stageErrorMessage').textContent.includes('secret')&&document.activeElement.id==='stageErrorOkay'&&!document.querySelector('.stage-inline-warning')&&r.left>=-1&&r.right<=innerWidth+1;})()`);
  assert.equal(visible,true,'real warning before notice '+width);
  await evaluate('document.getElementById("stageErrorOkay").click();true');
  assert.equal(await evaluate(`(async()=>{for(let i=0;i<50&&!window.warningDone;i++)await new Promise(r=>setTimeout(r,10));const d=document.getElementById('ledgerDialog'),note=d.querySelector('.stage-inline-warning'),err=document.getElementById('stageErrorDialog');return !!(window.warningDone&&!err.open&&err.dataset.popupKind==='error'&&document.getElementById('stageErrorMessage').className===window.originalPopupBodyClass&&d.open&&note?.textContent.includes('添付せず')&&note.getAttribute('role')==='status'&&note.getBoundingClientRect().width>0&&!document.getElementById('manageDialog').querySelector('.stage-inline-warning'));})()`),true,'notice on ledger after acknowledgement '+width);
  await evaluate(`(()=>{document.querySelector('.stage-inline-warning')?.remove();document.getElementById('ledgerDialog').close();document.getElementById('manageDialog').close();return true})()`);
 }
 console.log('Shared real warning popup: safe reason, before acknowledgement, ledger top layer, 320/390/400px, restored error styling PASS');

 }finally{if(ws)ws.close();if(chrome)chrome.kill('SIGKILL');await sleep(300);fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
