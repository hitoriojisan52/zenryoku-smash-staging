'use strict';
// Actual generated dialogs/CSS in Chromium. Synthetic data; no real requests.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root),h=assets['live.html'];
const dialog=id=>h.match(new RegExp('<dialog id="'+id+'"[\\s\\S]*?<\\/dialog>'))[0];
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-audit-browser-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const fixture=String.raw`window.calls=[];window.mode='ok';window.SMDate={dateTimeJst:x=>x.slice(0,19).replace('T',' ')};
const at='2026-12-03T00:00:00.000Z',check=(n)=>({at,actor:'架空太郎',label:'集金チェック変更',details:['開催日・日付：2026/12/03','対象：架空'+n],groupKey:'MEM-1|payment|PR-1',counts:n%2?'完了':'解除'});
window.SMD1Transport={call:async(path,b)=>{calls.push([path,b]);if(path.endsWith('audit-members'))return {members:[{memberId:'MEM-1',name:'架空太郎',nameKana:'カクウタロウ',role:'admin',lastAt:at,lastAccessAt:at,lastAccessSource:'access'}]};if(mode==='fail')throw Error('network');if(mode==='pending')return new Promise(resolve=>window.releaseAudit=resolve);
 const draw={at,actor:'架空次郎',label:'ガチャ実行',details:['獲得：URカード','カード名：架空 ＳＲ スマッシャー'],groupKey:'MEM-2|smash.draw',counts:'UR'};
 if(b.scope==='system')return {version:2,entries:[{at,actor:'自動処理',label:'自動欠席処理',details:[],groupKey:null,counts:null}],next:null};
 if(b.group==='smash')return {version:2,entries:[draw],next:null};
 if(b.group==='match'){
  const m=(h,action,s,t,op='対戦表操作')=>({at:'2026-12-03T'+h+':00.000Z',actor:'架空太郎',label:op,details:['操作：'+action],groupKey:op==='対戦表操作'?'MEM-1|match.session|PR-1':null,counts:op==='対戦表操作'?action:null,...(op==='対戦表操作'?{match:{action,s,t}}:{})});
  return {version:2,entries:[m('02:30','delete',0,0,'対戦表削除'),m('02:00','singles',3,2),m('01:30','advance',3,1),m('00:10','start',2,1),m('00:00','create',1,1)],next:null};
 }
 return b.before?{version:2,entries:[check(51),check(52),draw],next:null}:{version:2,entries:Array.from({length:50},(_,i)=>check(i+1)),next:{at,source:'core',cursor:4}};}};
`;
const runner=String.raw`(async()=>{
 const $=id=>document.getElementById(id),check=(v,m)=>{if(!v)throw Error(m)},tick=()=>new Promise(r=>setTimeout(r,25)),list=$('d1AuditRecords'),dlg=$('d1AuditHistoryDialog');
 let step=0;const wait=async(fn)=>{const current=++step;for(let i=0;i<120;i++){if(fn())return;await tick()}throw Error('timeout stage '+current)};
 const pick=t=>[...$('d1AuditMembers').querySelectorAll('button')].find(b=>b.querySelector('strong').textContent===t).click();
 try{
 SMD1AuditUI.setup({developerAvailable:false});check($('d1AuditOpen').hidden,'hidden without developer');
 SMD1AuditUI.setup({developerAvailable:true});$('d1AuditOpen').click();await wait(()=>!!$('d1AuditMembers').querySelector('button'));
 check($('d1AuditMembers').textContent.includes('最終アクセス：')&&!$('d1AuditMembers').textContent.includes('最終操作：'),'latest label');
 const kana=$('d1AuditKana');check(kana.children.length===12,'same kana groups');
 [...kana.children].find(b=>b.textContent==='か').click();check($('d1AuditMembers').textContent.includes('架空太郎')&&!$('d1AuditMembers').textContent.includes('全利用者'),'kana row local filter');
 $('d1AuditSearch').value='ｶｸｳ';$('d1AuditSearch').dispatchEvent(new Event('input'));check($('d1AuditSearchCount').textContent==='1 / 1名','half-width kana');
 [...kana.children].find(b=>b.textContent==='あ').click();check($('d1AuditSearchCount').textContent==='0 / 1名','combined filter');check(calls.length===1,'no kana API');
 $('d1AuditSearchClear').click();check($('d1AuditMembers').textContent.includes('全利用者')&&$('d1AuditSearch').value==='','clear resets both');
 pick('全利用者');await wait(()=>!!list.querySelector('details'));check($('d1AuditPeriod').value==='30'&&[...$('d1AuditPeriod').options].map(x=>x.value).join(',')==='1,7,30,all','period options/default');
 const first=()=>list.querySelector('details');check(!first().open&&first().querySelector('summary').textContent.includes('50件'),'initial collapsed 50');check(first().querySelector('summary').textContent.includes('2026/12/03'),'practice date');
 first().querySelector('summary').click();await wait(()=>first().querySelectorAll('article').length===50);check(calls.length===2,'no expansion API');
 $('d1AuditNext').click();await wait(()=>first().querySelector('summary').textContent.includes('52件'));check(first().open&&first().querySelectorAll('article').length===52,'cross page group and open state');check(list.textContent.includes('ガチャ実行')&&$('d1AuditNext').disabled,'next page');
 $('d1AuditRecordSearch').value='ガチャ';$('d1AuditRecordSearch').dispatchEvent(new Event('input'));check(!list.textContent.includes('集金チェック変更')&&list.textContent.includes('ガチャ実行'),'loaded-only search');check(calls.length===3,'no search API');
 $('d1AuditRecordSearch').value='srｽﾏｯｼｬｰ';$('d1AuditRecordSearch').dispatchEvent(new Event('input'));check(list.textContent.includes('カード名：架空 ＳＲ スマッシャー')&&!list.textContent.includes('集金チェック変更')&&calls.length===3,'normalized card name search without extra reads');
 $('d1AuditRecordSearch').value='';$('d1AuditRecordSearch').dispatchEvent(new Event('input'));
 $('d1AuditGroup').value='match';$('d1AuditGroup').dispatchEvent(new Event('change'));await wait(()=>list.textContent.includes('対戦表削除')&&first()?.querySelector('summary').textContent.includes('4件'));
 check(list.querySelectorAll('details').length===1,'match continuous version group');check(list.querySelector(':scope > article').textContent.includes('対戦表削除'),'delete standalone');
 $('d1AuditGroup').value='smash';$('d1AuditGroup').dispatchEvent(new Event('change'));await wait(()=>list.textContent.includes('ガチャ実行')&&!list.textContent.includes('集金チェック変更'));check(calls.at(-1)[1].group==='smash','filter');
 for(const period of ['1','7','30','all']){$('d1AuditPeriod').value=period;$('d1AuditPeriod').dispatchEvent(new Event('change'));await wait(()=>!$('d1AuditHistoryRefresh').disabled&&list.textContent.includes('ガチャ実行'));check(calls.at(-1)[1].period===period&&calls.at(-1)[1].before===null&&calls.at(-1)[1].group==='smash','period request/reset');}
 mode='fail';$('d1AuditHistoryRefresh').click();await wait(()=>$('d1AuditHistoryStatus').className.includes('--error'));check(!$('d1AuditHistoryRefresh').disabled,'error retry');
 mode='ok';$('d1AuditHistoryRefresh').click();await wait(()=>list.textContent.includes('ガチャ実行'));
 $('d1AuditHistoryClose').click();await wait(()=>!dlg.open&&list.children.length===0);pick('自動処理');await wait(()=>list.textContent.includes('自動欠席処理'));check(calls.at(-1)[1].scope==='system'&&calls.at(-1)[1].period==='30','system scope/default period');
 $('d1AuditHistoryClose').click();await wait(()=>!dlg.open);pick('架空太郎');await wait(()=>!!list.querySelector('details'));check(calls.at(-1)[1].memberId==='MEM-1','member scope');
 mode='pending';$('d1AuditHistoryRefresh').click();await wait(()=>typeof releaseAudit==='function');check($('d1AuditHistoryRefresh').disabled&&!$('d1AuditHistoryClose').disabled,'busy and close');SMD1AuditUI.setup({developerAvailable:false});releaseAudit({version:2,entries:[{at,actor:'架空',label:'late',details:[]}],next:null});await tick();check(!dlg.open&&!$('d1AuditDialog').open&&list.children.length===0,'revocation and stale response');
 mode='ok';SMD1AuditUI.setup({developerAvailable:true});$('d1AuditOpen').click();await wait(()=>!!$('d1AuditMembers').querySelector('button'));pick('全利用者');await wait(()=>!!list.querySelector('details'));document.getElementById('testResult').textContent='AUDIT_HISTORY_PASS';
 }catch(e){document.getElementById('testResult').textContent='FAIL: '+e.message;}
})()
`;
const html='<!doctype html><meta charset="utf-8"><style>'+assets['stage-ui.css']+'\n'+assets['d1-sky-premium.css']+'</style><body class="stage-ui" data-sky-theme="premium-sport"><button id="d1AuditOpen" hidden disabled>操作履歴</button>'+dialog('d1AuditDialog')+dialog('d1AuditHistoryDialog')+'<pre id="testResult">PENDING</pre><script>'+fixture+'</script><script>'+assets['d1-local-ui.js']+'</script><script>'+assets['d1-audit-ui.js']+'</script><script>'+runner+'</script>';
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
 async function command(method,params){const id=++seq,r=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}));});if(r.error||r.result?.exceptionDetails){const detail=r.result?.exceptionDetails;throw Error(detail?.exception?.description||detail?.text||r.error.message);}return r.result;}
 async function evaluate(expression){return (await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true}))?.result?.value;}
 await evaluate('document.open();document.write('+JSON.stringify(html)+');document.close();true');
 let result;for(let i=0;i<100;i++){result=await evaluate('document.getElementById("testResult")?.textContent');if(result&&result!=='PENDING')break;await sleep(100);}
 assert.equal(result,'AUDIT_HISTORY_PASS');
 for(const width of [320,360,390,400,650,900,1100]){
  await command('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});await sleep(100);
  assert.equal(await evaluate('innerWidth'),width);
  const fit=await evaluate('(()=>{const d=document.querySelector("#d1AuditHistoryDialog");return d.open&&d.scrollWidth<=d.clientWidth+1&&[...d.querySelectorAll(".native-audit-card")].every(x=>x.scrollWidth<=x.clientWidth+1)})()');
  assert.equal(fit,true,'audit cards and controls fit '+width);
  const sizes=await evaluate('(()=>["d1AuditDialog","d1AuditHistoryDialog"].map(id=>document.getElementById(id).getBoundingClientRect().width))()');
  for(const size of sizes)assert(Math.abs(size-Math.min(width-16,920))<=2,'audit screen width '+width+' got '+size);
 }
 console.log('Audit history Chromium: 50/50 paging, collapsed summary, cross-page 52 checks, scope/filter/search, refresh/error and permission revocation PASS');
 }finally{if(ws)ws.close();if(chrome)chrome.kill('SIGKILL');await sleep(300);fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
