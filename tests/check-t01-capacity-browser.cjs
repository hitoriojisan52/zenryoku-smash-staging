'use strict';
// Uses existing offline Chromium fixture runner and real common theme; no
// external downloads, credentials, service calls or deployment.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
(async()=>{
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);
 assert.ok(bin,'Chromium required on existing CI runner');
 let html=read('d1-staging/app-native/tournament-entry-candidate.html');
 html=html.replace('<script src="d1-tournament-entry-transfer.js"></script>','<script>'+read('d1-staging/app-native/d1-tournament-entry-transfer.js')+'</script>');
 html=html.replace('<script src="date-format.js"></script>','<script>'+read('date-format.js')+'</script>').replace('<script src="d1-ui-interaction.js"></script>','<script>'+read('d1-staging/app-native/d1-ui-interaction.js')+'</script>').replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js" async></script>','');
 html=html.replace('<!-- FIXTURE TOOLBAR -->','<select id="fixture-role"><option value="admin">管理者</option></select><pre id="t01-result" hidden>PENDING</pre>');
 for(const [name,p] of [['style.css','style.css'],['stage-ui.css','stage-ui.css'],['d1-sky-premium.css','d1-staging/app-native/d1-sky-premium.css']])html=html.replace('<link rel="stylesheet" href="'+name+'">','<style>'+read(p)+'</style>');
 assert.equal((html.match(/async function call\(route,body,\{pdfBinary=false\}=\{\}\)\{[^\n]*\}/g)||[]).length,1);
 html=html.replace(/async function call\(route,body,\{pdfBinary=false\}=\{\}\)\{[^\n]*\}/,m=>m.replace("async function call(","async function realCall(")+"\nasync function call(route,body){if(route==='list')return {isAdmin:true,actorMemberId:'fixture',availableMembers:[],tournaments:[],documentCapacityV2:true,documentUploadV1:true};throw Error('Unexpected offline route: '+route)}");
 // Only the static renderer import is replaced by a synthetic module. The
 // actual viewer UI and authenticated-load callback ordering stay intact.
 const pdfImport="import(pdfBase+'build/pdf.mjs')";
 assert.equal(html.split(pdfImport).length,2);
 html=html.replace(pdfImport,'globalThis.fixturePdfImport()');
 const timingGate="location.origin==='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev'";
 assert.equal(html.split(timingGate).length,2);
 html=html.replace(timingGate,'globalThis.fixtureStageTiming===true');
 // Exact same form function used by the registration button, isolate it from any
 // live authentication or notification navigation. No network allowed by CSP.
 const checks=`
 try{
 const wait=()=>new Promise(r=>setTimeout(r,10));
 const until=async(predicate,label)=>{const deadline=performance.now()+2000;while(!predicate()){if(performance.now()>=deadline)throw Error(label);await wait();}};
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 // Exercise the actual browser fetch adapter with a purely synthetic response.
 const T=globalThis.SMD1TournamentEntryTransfer,realFetch=globalThis.fetch,identity=sessionIdentity;
 const pdf=new Uint8Array([37,80,68,70,45,49,46,52,10,10,37,37,69,79,70,10]),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pdf)),x=>x.toString(16).padStart(2,'0')).join('');
 const makeEnvelope=member=>{const meta=new TextEncoder().encode(JSON.stringify({version:1,sizeBytes:pdf.length,contentHash:hash,actorMemberId:member})),head=new Uint8Array(4);new DataView(head.buffer).setUint32(0,meta.length);return new Response(new Blob([head,meta,pdf]),{headers:{'content-type':T.PDF_MEDIA}})};
 const select={mode:'public-guidance',tournamentId:'fictional',version:1};let requests=0;
 sessionIdentity={memberId:'fixture',csrfToken:'fixture-only'};
 globalThis.fetch=async(url,options)=>{requests++;check(url==='/d1-app/v1/tournament-entry/list'&&options.method==='POST'&&options.credentials==='same-origin'&&options.cache==='no-store'&&options.redirect==='error'&&options.headers.accept===T.PDF_MEDIA&&options.headers['x-csrf-token']==='fixture-only','binary request auth contract');return makeEnvelope('fixture')};
 try{
  const out=await T.download(realCall,select,{expectedHash:hash,expectedSize:pdf.length});check(requests===1&&new Uint8Array(await out.arrayBuffer()).every((x,i)=>x===pdf[i]),'binary exact browser read');
  globalThis.fetch=async()=>makeEnvelope('other');let denied=false;try{await T.download(realCall,select)}catch(e){denied=e.code==='forbidden'}check(denied,'binary actor mismatch');
  globalThis.fetch=async()=>new Response(JSON.stringify({ok:true,data:{version:1,sizeBytes:pdf.length,contentHash:hash,actorMemberId:'fixture',fileBase64:btoa(String.fromCharCode(...pdf))}}),{headers:{'content-type':'application/json'}});const old=await T.download(realCall,select);check(old.size===pdf.length,'old JSON server fallback');
 }finally{globalThis.fetch=realFetch;sessionIdentity=identity;}
 const w=()=>document.querySelector('.simple-entry-wizard');
 const button=(label)=>[...w().querySelectorAll('button')].find(x=>x.textContent.trim()===label);
 const field=(label)=>[...w().querySelectorAll('label')].find(x=>x.textContent.trim()===label)?.querySelector('input');
 const change=(el,value)=>{check(el,'field');el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))};
 const upload=async(name,n)=>{const el=field('大会資料を追加');check(el,'file input');const d=new DataTransfer();d.items.add(new File(['%PDF-1.4\\n',new Uint8Array(n-16),'\\n%%EOF\\n'],name,{type:'application/pdf'}));el.files=d.files;el.dispatchEvent(new Event('change',{bubbles:true}));await wait()};
 state={isAdmin:true,actorMemberId:'fixture',availableMembers:[],tournaments:[],documentCapacityV2:true,documentUploadV1:true};
 view='manage';await show(app,simpleEventForm());
 check(w(),'wizard');change(field('大会名'),'架空大会');w().querySelector('[data-category="MD"]').click();button('次へ').click();
 change(w().querySelector('input[type=date]'),'2099-01-09');change(field('会場'),'架空会場');button('次へ').click();
 check(w().textContent.includes('資料 0 / 6件'),'initial count');
 await upload('excess.pdf',2097153);check(w().textContent.includes('資料 0 / 6件'),'oversize denied');
 await upload('exact.pdf',2097152);check(w().textContent.includes('資料 1 / 6件'),'2MiB accepted');
 await upload('aggregate-excess.pdf',1048577);check(w().textContent.includes('資料 1 / 6件'),'aggregate +1 denied');
 await upload('second.pdf',1048576);check(w().textContent.includes('資料 2 / 6件'),'3MiB accepted');
 check(document.documentElement.scrollWidth<=innerWidth+1,'horizontal overflow');
 // Controlled completion: renderer setup must start before the file arrives,
 // but rendering can begin only after the verified-file callback resolves.
 let trace=[],resolveFile,resolvePdf;globalThis.fixtureStageTiming=true;
 const module={GlobalWorkerOptions:{},PDFWorker:{create(){trace.push('worker-start');return {promise:Promise.resolve(),destroy(){trace.push('worker-destroy')}}}},getDocument(opts){check(!!opts.worker,'worker passed');trace.push('getDocument');return {destroy:async()=>{trace.push('destroy')},promise:Promise.resolve({numPages:1,getPage:async()=>({getViewport:({scale})=>({width:100*scale,height:140*scale}),render(){trace.push('render');return {promise:Promise.resolve(),cancel(){}}}})})}}};
 globalThis.fixturePdfImport=()=>{trace.push('module-start');return new Promise(r=>{resolvePdf=r})};
 const load=()=>{trace.push('file-start');return new Promise(r=>{resolveFile=r})};
 // LINE viewer with a real tournament context: the unnecessary external
 // launch must not be offered even when LIFF exposes openWindow.
 const originalLiff=window.liff,originalCanShare=Object.getOwnPropertyDescriptor(navigator,'canShare');
 let externalCalls=0;window.liff={isInClient:()=>true,openWindow(){externalCalls++}};
 Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false});
 let viewing=openEntryDocument({name:'架空.pdf',kind:'guidance',load,t:{tournamentId:'fictional'}});
 check(trace.join(',')==='module-start,file-start','module and file concurrent');
 resolvePdf(module);await until(()=>trace.includes('worker-start'),'worker initialization');check(!trace.includes('getDocument'),'worker starts before verified bytes');
 resolveFile(new Blob(['synthetic'],{type:'application/pdf'}));await viewing;
 check(trace.includes('getDocument')&&trace.includes('render')&&document.querySelector('#entryDocumentViewer canvas'),'first page');
 check(document.querySelector('#entryDocumentViewer').textContent.includes('検証計測：取得'),'stage-only timing');
 const caption=[...document.querySelector('#entryDocumentViewer').children].find(x=>x.textContent.startsWith('検証計測：取得'));check(caption?.tagName==='P','timing outside action bar; preserves no-download warning');
 const dialog=document.querySelector('#entryDocumentViewer');
 check(![...dialog.querySelectorAll('button')].some(b=>b.textContent==='外部ブラウザで開く'),'LINE PDF external button removed');
 check(externalCalls===0&&caption.previousElementSibling.hidden&&getComputedStyle(caption.previousElementSibling).display==='none','empty action row hidden, no external launch');
 window.liff=originalLiff;if(originalCanShare)Object.defineProperty(navigator,'canShare',originalCanShare);else delete navigator.canShare;
 [...document.querySelector('#entryDocumentViewer').querySelectorAll('button')].find(b=>b.textContent==='✕ 閉じる').click();await until(()=>!document.querySelector('#entryDocumentViewer')&&trace.includes('destroy')&&trace.includes('worker-destroy'),'close cleanup');
 trace=[];viewing=openEntryDocument({name:'close.pdf',kind:'guidance',load});
 check(trace.join(',')==='module-start,file-start','second parallel load');
 document.querySelector('#entryDocumentViewer').close();resolvePdf(module);resolveFile(new Blob(['synthetic'],{type:'application/pdf'}));await viewing;await until(()=>!document.querySelector('#entryDocumentViewer'),'native close cleanup');
 check(!trace.includes('worker-start')&&!trace.includes('getDocument')&&!document.querySelector('#entryDocumentViewer'),'closed viewer never starts worker or renders late');
 trace=[];viewing=openEntryDocument({name:'prepared-close.pdf',kind:'guidance',load});
 resolvePdf(module);await until(()=>trace.includes('worker-start'),'worker ready before close');
 document.querySelector('#entryDocumentViewer').close();resolveFile(new Blob(['synthetic'],{type:'application/pdf'}));await viewing;
 await until(()=>trace.includes('worker-destroy')&&!document.querySelector('#entryDocumentViewer'),'prepared worker disposed on close before data');check(!trace.includes('getDocument'),'no late render after prepared close');
 trace=[];globalThis.fixtureStageTiming=false;viewing=openEntryDocument({name:'ordinary.pdf',kind:'guidance',load});resolvePdf(module);resolveFile(new Blob(['synthetic'],{type:'application/pdf'}));await viewing;
 check(!document.querySelector('#entryDocumentViewer').textContent.includes('検証計測'),'timing not in production-like fixture');
 check([...document.querySelector('#entryDocumentViewer').querySelectorAll('button')].some(b=>b.textContent==='ダウンロード'),'ordinary external browser PDF download retained');
 document.querySelector('#entryDocumentViewer').close();await until(()=>!document.querySelector('#entryDocumentViewer')&&trace.includes('destroy')&&trace.includes('worker-destroy'),'native close cleanup after rendering');
 trace=[];globalThis.fixturePdfImport=()=>Promise.reject(Error('fixture import failed'));
 await openEntryDocument({name:'failed.pdf',kind:'guidance',load:async()=>{throw Error('fixture read failed')}});
 check(document.querySelector('#entryDocumentViewer').textContent.includes('資料を表示できませんでした'),'failed file+module remains handled');
 document.querySelector('#entryDocumentViewer').close();await until(()=>!document.querySelector('#entryDocumentViewer'),'native close cleanup');
 document.querySelector('#t01-result').textContent='T01_BROWSER_PASS';
 }catch(e){document.querySelector('#t01-result').textContent='FAIL: '+e.message}
 `;
 // Replace only final application startup, keeping all real UI functions.
 const start=html.lastIndexOf("if(fixture)fixture.onchange=");
 assert.ok(start>0);html=html.slice(0,start)+checks+'</script></body></html>';
 html=html.replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'none\'">');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'t01-browser-'));try{const file=path.join(dir,'fixture.html');fs.writeFileSync(file,html);for(const width of [320,360,390])await require('./exact-browser-fixture.cjs')({bin,file,width,height:844,profile:path.join(dir,'chrome-'+width),resultId:'t01-result',expected:'T01_BROWSER_PASS'});}finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
 console.log('PASS T01 actual shared theme Chromium: 320/360/390px, 2MiB, aggregate 3MiB and upper boundaries');
})().catch(e=>{console.error(e);process.exitCode=1});

