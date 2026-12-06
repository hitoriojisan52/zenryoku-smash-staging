'use strict';
// Actual generated HTML, shared Sky CSS/sprite and same-origin CSP in Chromium.
// All identities, credentials and requests are fictional; no LINE/Cloudflare.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const {renderSharedRolePage}=await import('../d1-staging/app-native/shared-role-screen-candidate.mjs');
 const assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root);
 const nonce='fixtureNonce0123456789',html=renderSharedRolePage(nonce),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-role-browser-'));
 const csp="default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"' 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
 let role='member',configured=true,setupAvailable=false,failConfirm=false,failRefresh=false,failAuth=false,confirmCount=0,chrome,ws,requests=[];
 const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost');requests.push(u.pathname);
  res.setHeader('cache-control','no-store');res.setHeader('x-content-type-options','nosniff');
  if(u.pathname==='/d1-app/liff/shared-role.html'){res.setHeader('content-type','text/html; charset=utf-8');res.setHeader('content-security-policy',csp);return res.end(html);}
  const name=u.pathname.split('/').pop();
  if(['d1-sky-premium.css','d1-ui-interaction.js','sky-premium-icons.webp'].includes(name)){res.setHeader('content-type',name.endsWith('.css')?'text/css':name.endsWith('.webp')?'image/webp':'text/javascript');return res.end(name.endsWith('.webp')?Buffer.from(assets[name],'base64'):assets[name]);}
  if(!u.pathname.startsWith('/d1-app/v1/')){res.statusCode=404;return res.end();}
  let raw='';for await(const chunk of req)raw+=chunk;
  const body=raw?JSON.parse(raw):{},op=name;
  const answer=(data,error)=>{res.statusCode=error==='unauthorized'?401:error==='forbidden'?403:error?503:200;res.setHeader('content-type','application/json');res.end(JSON.stringify(error?{ok:false,error}:{ok:true,data}));};
  if(op==='session')return failAuth?answer(null,'unauthorized'):answer({authenticated:true,active:true,sharedRoleAvailable:true,csrfToken:'fictional-csrf',expiresAt:Math.floor(Date.now()/1000)+3600});
  if(failAuth){if(op==='confirm')confirmCount++;return answer(null,'unauthorized')}
  if(req.headers['x-csrf-token']!=='fictional-csrf')return answer(null,'forbidden');
  if(op==='status')return failRefresh?answer(null,'unavailable'):answer({role,configured,setupAvailable,proofExpiresAt:Math.floor(Date.now()/1000)+300,pinChangeState:'idle'});
  if(op==='begin')return answer({request:{from:role,to:body.to,expiresAt:Date.now()+180000},tag:'fictional-ticket'});
  if(op==='confirm'){confirmCount++;if(failConfirm)return answer(null,'result_unknown');role=body.request.to;return answer({changed:true,role});}
  if(op==='pin-status')return answer({current:'01020304',version:1});
  if(op==='pin-change')return answer({changed:true,version:2});
  if(op==='setup'){configured=true;setupAvailable=false;return answer({configured:true});}
  return answer(null,'unavailable');
 });
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/d1-app/liff/shared-role.html';
  const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);assert.ok(bin,'Chromium unavailable');
  // Local test process only: retry one failed startup with a fresh profile,
  // never retry application actions or hide a failed behavioral assertion.
  let port,stderr='';
  for(let attempt=0;attempt<2&&!port;attempt++){
   const profile=path.join(dir,'profile-'+attempt);fs.mkdirSync(profile);
   const stderrFile=path.join(dir,'chrome-'+attempt+'.log'),fd=fs.openSync(stderrFile,'w');
   try{chrome=cp.spawn(bin,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore',fd]});}finally{fs.closeSync(fd)}
   let spawnError=false;chrome.once('error',()=>{spawnError=true;});
   const started=Date.now();while(Date.now()-started<30000&&!spawnError&&chrome.exitCode===null&&chrome.signalCode===null){
    try{const n=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);if(Number.isSafeInteger(n)&&n>0&&n<=65535){const r=await fetch('http://127.0.0.1:'+n+'/json/list',{signal:AbortSignal.timeout(1500)});if(r.ok&&Array.isArray(await r.json())){port=n;break;}}}catch{}
    await sleep(100);
   }
   if(!port){if(chrome.exitCode===null&&chrome.signalCode===null)chrome.kill('SIGKILL');await sleep(200);stderr=fs.readFileSync(stderrFile,'utf8').slice(-2000);console.log('Local Chromium startup failed, attempt '+(attempt+1));}
  }
  assert.ok(port,'Local Chromium CDP startup failed: '+stderr);
  const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(targets.find(x=>x.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let seq=0;const pending=new Map(),exceptions=[];ws.onmessage=e=>{const x=JSON.parse(e.data);if(pending.has(x.id)){pending.get(x.id)(x);pending.delete(x.id)}else if(x.method==='Runtime.exceptionThrown')exceptions.push(x.params.exceptionDetails.text)};
  const command=async(method,params={})=>{const id=++seq,r=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}))});if(r.error||r.result?.exceptionDetails)throw Error(r.error?.message||r.result.exceptionDetails.text);return r.result};
  const evalPage=async expression=>(await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
  const until=async expr=>{for(let i=0;i<100;i++){if(await evalPage(expr))return;await sleep(100)}throw Error('browser state timeout: '+expr)};
  await command('Runtime.enable');await command('Page.navigate',{url});await until("document.getElementById('role')?.textContent==='メンバー'");
  for(const width of [400,720,920,320]){
   await command('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});await sleep(100);
   const layout=await evalPage("(()=>{const h=document.querySelector('h1'),a=document.querySelector('.header-actions'),x=h.getBoundingClientRect(),y=a.getBoundingClientRect();const before=getComputedStyle(h,'::before'),after=getComputedStyle(h,'::after');return {width:innerWidth,fit:document.documentElement.scrollWidth<=innerWidth+1,sameRow:Math.abs(x.top-y.top)<25,icon:before.backgroundImage.includes('sky-premium-icons.webp'),art:after.backgroundImage.includes('linear-gradient'),font:getComputedStyle(h).fontSize,close:!document.getElementById('close').disabled,initial:document.getElementById('target').value,neutral:document.getElementById('message').classList.contains('neutral')}})()");
   assert.equal(layout.width,width);assert.equal(layout.fit,true,'horizontal overflow '+width);if(width>=400)assert.equal(layout.sameRow,true,'header row '+width);assert.equal(layout.icon,true);assert.equal(layout.art,true);assert.equal(layout.font,'20px');assert.equal(layout.close,true);assert.equal(layout.initial,'');assert.equal(layout.neutral,true);
  }
  const choose=async to=>{await evalPage("(()=>{const x=document.getElementById('target');x.value="+JSON.stringify(to)+";x.dispatchEvent(new Event('change'));document.getElementById('begin').click();return true})()");await until("!document.getElementById('challenge').hidden")};
  const confirm=async()=>evalPage("(()=>{document.getElementById('secret').value='01020304';document.getElementById('confirm').click();return true})()");
  await choose('developer');await confirm();await until("document.getElementById('role').textContent==='開発者'&&!document.getElementById('pinManager').hidden");
  assert.equal(confirmCount,1);assert.equal(await evalPage("document.getElementById('secret').value"),'');
  await evalPage("document.getElementById('showPin').click();true");await until("document.getElementById('currentPin').value==='01020304'");
  await evalPage("window.dispatchEvent(new Event('pagehide'));true");assert.equal(await evalPage("document.getElementById('currentPin').value"),'');
  await command('Page.navigate',{url});await until("document.getElementById('role')?.textContent==='開発者'");
  failConfirm=true;await choose('member');await confirm();await until("document.getElementById('message').textContent.includes('再送せず')");assert.equal(confirmCount,2);assert.equal(await evalPage("document.getElementById('switcher').hidden"),true);
  await evalPage("document.getElementById('refresh').click();true");await until("!document.getElementById('switcher').hidden");assert.equal(confirmCount,2);
  failConfirm=false;await choose('member');failAuth=true;await confirm();await until("document.getElementById('role').textContent==='本人認証が必要'");assert.equal(confirmCount,3);assert.equal(await evalPage("document.getElementById('switcher').hidden&&document.getElementById('challenge').hidden&&document.getElementById('secret').value===''&&document.getElementById('reauth').classList.contains('primary')"),true);assert.equal(await evalPage("document.getElementById('reauth').getAttribute('href')"),'/d1-app/liff/?entry=sharedRole');
  failAuth=false;await evalPage("document.getElementById('refresh').click();true");await until("!document.getElementById('switcher').hidden");assert.equal(confirmCount,3);
  await choose('duty');await confirm();await until("document.getElementById('role').textContent==='当番担当'");await choose('admin');await confirm();await until("document.getElementById('role').textContent==='管理者'");await choose('member');await confirm();await until("document.getElementById('role').textContent==='メンバー'");assert.equal(confirmCount,6);
  console.log('GEN204 actual Chromium: session denial / recovery without replay / duty-admin-member UI mock PASS');
  configured=false;setupAvailable=true;role='admin';await command('Page.navigate',{url});await until("!document.getElementById('setup')?.hidden");
  assert.equal(await evalPage("document.getElementById('switcher').hidden"),true);
  assert.ok(requests.includes('/d1-app/liff/d1-sky-premium.css'));assert.ok(requests.includes('/d1-app/liff/sky-premium-icons.webp'));assert.ok(requests.includes('/d1-app/liff/d1-ui-interaction.js'));assert.equal(exceptions.length,0);
  console.log('GEN158 shared role actual Chromium: 400/720/920/320 widths, Sky title/sprite, setup, switch, secret clearing, unknown recovery PASS');
 }finally{if(ws)ws.close();if(chrome)chrome.kill('SIGKILL');server.close();await sleep(200);fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
