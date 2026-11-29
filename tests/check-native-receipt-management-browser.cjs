
'use strict';
// Actual generated markup and Chromium with fictional APIs; no external dependencies.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root),h=assets['live.html'];
const dialog=id=>h.match(new RegExp('<dialog id="'+id+'"[\\s\\S]*?<\\/dialog>'))[0];
const fixture=String.raw`window.calls=[];window.failAt=0;window.trashCount=0;window.confirm=()=>true;
window.SMDate={date:x=>x,dateTimeJst:x=>x};window.SMStageUX={isBusy:()=>false,run:async(_,fn)=>fn(),showError:async()=>{}};
window.SMReceiptPdf={clear(){},status(t){document.getElementById('receiptPdfStatus').textContent=t;},open:async()=>{window.pdfOpened=true;}};
let a=(n,state,mode=null)=>({recordId:'RA-'+String(n).repeat(64),rowId:'R-fixture-'+n,date:'2026-11-24',kind:'reimbursement',recordedAt:'2026-11-24T00:00:00Z',state,fileName:'test.pdf',size:24,mode});
window.items=[a(1,'eligible'),a(2,'eligible'),a(3,'used'),a(4,'protected'),a(5,'unknown','trash')];
window.SMD1Transport={call:async(path,b)=>{calls.push([path,b]);if(path.endsWith('review-list'))return {readOnly:true,records:[],next:null};if(path.endsWith('manage-list')){let records=b.after?items.slice(2):items.slice(0,2);return {records:JSON.parse(JSON.stringify(records)),next:b.after?null:items[1].recordId};}if(path.endsWith('manage-preview'))return {rowId:b.rowId,fileName:'test.pdf',mimeType:'application/pdf',base64:btoa('%PDF-1.4 fictional')};if(path.endsWith('manage-trash')){trashCount++;let x=items.find(x=>x.recordId===b.attachmentId);if(trashCount===failAt){x.state='unknown';x.mode='trash';throw Error('lost');}x.state='trashed';return {status:'trashed',attachmentId:b.attachmentId};}if(path.endsWith('manage-reconcile')){let x=items.find(x=>x.recordId===b.attachmentId);x.state='trashed';x.mode=null;return {status:'trashed',attachmentId:b.attachmentId};}throw Error('unexpected route');}};
`;
const runner=String.raw`(async()=>{
 const $=id=>document.getElementById(id),check=(v,m)=>{if(!v)throw Error(m);},btn=(t)=>[...document.querySelectorAll('#d1ReceiptReviewDialog button')].find(b=>b.textContent===t),tick=()=>new Promise(r=>setTimeout(r,30)),has=t=>$('d1ReceiptReviewDialog').textContent.includes(t);
 try{
 SMD1ReceiptReview.setup({role:'duty',receiptAvailable:true,receiptManagementAvailable:true});check($('d1ReceiptReviewOpen').hidden,'duty');
 SMD1ReceiptReview.setup({role:'admin',receiptAvailable:true,receiptManagementAvailable:false});$('d1ReceiptReviewOpen').click();await tick();check(btn('削除可能な領収書を一括削除').closest('section').hidden,'disabled flag');$('d1ReceiptReviewClose').click();await tick();
 SMD1ReceiptReview.setup({role:'admin',receiptAvailable:true,receiptManagementAvailable:true,developerFeaturesEnabled:true,developerAvailable:false});check($('d1ReceiptReviewOpen').hidden,'developer required');
 SMD1ReceiptReview.setup({role:'admin',receiptAvailable:true,receiptManagementAvailable:true});$('d1ReceiptReviewOpen').click();await tick();check(has('読み込み済みの記録（未完了）'),'initial page');
 check(btn('削除可能な領収書を一括削除').disabled,'partial bulk');btn('領収書表示').click();await tick();check(window.pdfOpened,'PDF handoff');$('receiptPreviewDialog').close();await tick();
 btn('次の10件').click();await tick();check(!btn('削除可能な領収書を一括削除').disabled&&has('使用中 1件'),'complete paging');
 failAt=2;btn('削除可能な領収書を一括削除').click();await tick();check(has('1件の完了を確認しました')&&btn('削除可能な領収書を一括削除').disabled&&trashCount===2,'bulk stopped');
 btn('🔄 更新').click();await tick();btn('次の10件').click();await tick();check([...document.querySelectorAll('button')].filter(b=>b.textContent==='削除結果を照合').length===2,'unknown listing');btn('削除結果を照合').click();await tick();check(has('ゴミ箱移動済みと確認しました')&&trashCount===2,'reconcile only');
 $('testResult').textContent='RECEIPT_MANAGEMENT_PASS';
 }catch(e){$('testResult').textContent='RECEIPT_MANAGEMENT_FAIL '+e.message;}
})();`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'receipt-management-browser-'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const source=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-receipt-review.js'),'utf8');
const html='<!doctype html><meta charset="utf-8"><button id="d1ReceiptReviewOpen" hidden disabled>領収書管理</button>'+dialog('d1ReceiptReviewDialog')+dialog('receiptPreviewDialog')+'<pre id="testResult">PENDING</pre><script>'+fixture+'</script><script>'+source+'</script><script>'+runner+'</script>';
(async()=>{
 let chrome,ws;try{
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);
 assert.ok(bin,'Chromium unavailable');
 chrome=cp.spawn(bin,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:['ignore','ignore','ignore']});
 let port;for(let i=0;i<150&&!port;i++){try{port=Number(fs.readFileSync(path.join(dir,'DevToolsActivePort'),'utf8').split('\n')[0]);}catch{}if(!port)await sleep(100);}
 assert.ok(port,'Chromium debugging unavailable');
 const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(2000)})).json();
 ws=new WebSocket(targets.find(x=>x.type==='page').webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let seq=0;const pending=new Map();ws.onmessage=e=>{const x=JSON.parse(e.data);if(pending.has(x.id)){pending.get(x.id)(x);pending.delete(x.id);}};
 async function evaluate(expression){const id=++seq,r=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}));});if(r.error||r.result?.exceptionDetails)throw Error('BROWSER_EVALUATION');return r.result?.result?.value;}
 await evaluate('document.open();document.write('+JSON.stringify(html)+');document.close();true');
 let result;for(let i=0;i<100;i++){result=await evaluate('document.getElementById("testResult")?.textContent');if(result&&result!=='PENDING')break;await sleep(100);}
 assert.equal(result,'RECEIPT_MANAGEMENT_PASS');console.log('Receipt management Chromium: role/flag, paging, PDF viewer handoff, bulk stop, reconciliation without retry PASS');
 }finally{if(ws)ws.close();if(chrome)chrome.kill('SIGKILL');await sleep(300);fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
