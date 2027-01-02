'use strict';
// Real generated production backend on local workerd only. In CI with the
// existing PDF dist, additionally execute the ordinary complete build.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),runtime=path.resolve(process.argv[2]||process.env.ZS_OFFLINE_RUNTIME_DIR||'.'),resolve=n=>require.resolve(n,{paths:[runtime]});
const {Miniflare,convertV4MiniflareOptions}=require(resolve('miniflare')),esbuild=require(resolve('esbuild')),pkg=require('../scripts/app-native-production-normal-package.cjs'),{spec}=require('../scripts/app-native-production-target.cjs');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'2012934945',messagingChannelId:'2012596717',fullLiffId:'2012934945-MPGHJQwN',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']},legacyLine:{messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz',source:'confirmed-old-gas-official-account',approval:'20261202-legacy-official-account-only'}};
const activationAt='2026-12-17T15:00:00.000Z',builtAt='2027-01-01T00:00:00.000Z';
function fixtureSource(out){
   const read=q=>fs.readFileSync(path.join(root,q),'utf8'),g=require('../scripts/app-native-production-menu-a48-sync-candidate.cjs').prepareProductionA48Sources(input,read,activationAt,true);
   fs.cpSync(path.join(root,'d1-staging'),path.join(out,'d1-staging'),{recursive:true});
   const gen={'production-normal.generated.mjs':g.worker,'production-auth.generated.mjs':g.auth,'production-rich-menu-tabs.generated.mjs':g.tabs,'production-rich-menu.generated.mjs':g.menus,'production-line-messaging.generated.mjs':g.messaging,'line-messaging.mjs':g.messagingAlias,'runtime-identity.mjs':g.runtimeIdentity,'tournament-entry-menu-sync.mjs':g.a48EpochSource,'line-friendship.mjs':g.friendship,'tournament-entry-navigation.mjs':g.navigation,'tournament-entry-native.mjs':g.entryNative,'miniapp-public-surface.generated.mjs':read('scripts/app-native-miniapp-public-surface.mjs')};
   for(const [f,s] of Object.entries(gen))fs.writeFileSync(path.join(out,'d1-staging/app-native',f),s);
   const menuAssets={'miniapp-menu.html':'<!doctype html><title>fixture</title>','miniapp-menu.css':'body{}','miniapp-menu.js':'void 0','miniapp-menu-logo.webp':'AA==','miniapp-reward-profile.svg':'<svg/>','miniapp-reward-gacha.svg':'<svg/>'};
   const render=menuAssets=>pkg.renderWorkerEntry({initialRelease:true,miniappConnection:true,ledgerBridge:true,menuAssets,childOverrides:{},assets:{"d1-sky-premium.css":"body{}","fixture.js":"void 0","sky-premium-icons.webp":"AA==","smash-nr-v2-N-01.webp":"AA=="},initialOverrides:{},tags:{"smash-nr-v2-N-01.webp":'"'+"a".repeat(64)+'"'},t:g.target,builtAt,pdf:{manifest:{}}});
   const source=render(menuAssets),entry=path.join(out,'entry-fixture.mjs'),missingEntry=path.join(out,'entry-missing-fixture.mjs');fs.writeFileSync(entry,source);delete menuAssets['miniapp-menu.html'];fs.writeFileSync(missingEntry,render(menuAssets));return {source,entry,missingEntry};
}
// Execute the actual generated production entry on an instrumented fictional
// D1. The provider trap MUST remain untouched; no real D1 or LINE calls.
async function checkGeneratedScheduled(worker,missingWorker,binds,defs){
 const mod=await import(pathToFileURL(path.join(root,'d1-staging/app-native/stage-ledger-rollout.mjs')).href),inv=mod.ledgerNamespaceSql;
 const {entryMenuVisibilitySql:visibility}=await import(pathToFileURL(path.join(root,'d1-staging/app-native/tournament-entry-notice.mjs')).href);
 const {entryMenuIdleSql:idle}=await import(pathToFileURL(path.join(root,'d1-staging/app-native/tournament-entry-menu-sync.mjs')).href);
 const exact=defs.map(([name,sql])=>({name,sql,type:name==='app_native_ledger_integrity'?'table':name.startsWith('tr_')?'trigger':'index'}));
 const marker='SELECT marker FROM zs_app_business_production_guard WHERE marker=? AND auth_only=1',ready="SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2";
 const row={generation:1000002000030,desired:0,pending:0,lease_until_ms:0,blocked_until_ms:0},done={ok:true,processed:0,failed:0,unlinked:0,changed:0};
 const day=Date.parse('2027-01-01T15:00:00.000Z'),tick=n=>({cron:'*/5 * * * *',scheduledTime:day+n*300000});
 function dbFixture({partial=false,idleRows=[row],visible=0,markerOk=true,readyOk=true,probeError=false,heldLease=false,rewardError=false}={}){
  const reads=[],writes=[];let failed=false;
  function stmt(sql,values=[]){return {sql,values,bind(...v){return stmt(sql,v)},async first(){reads.push(sql);if(sql===marker)return {marker:markerOk?values[0]:'wrong'};if(sql===ready)return {generation:readyOk?2:1};if(sql.startsWith('SELECT revision,certified_revision,write_open,'))return {schema_ok:1,revision:0,certified_revision:0,write_open:0};throw Error('unexpected first')},async all(){reads.push(sql);if(sql.startsWith('SELECT p.practice_id,')){if(rewardError)throw Error('fictional reward unknown');return {success:true,results:[]};}a.equal(sql,inv);return {success:true,results:partial?exact.slice(1):exact}},run(){writes.push(sql);throw Error('unexpected run')}}}
  const db={prepare:sql=>stmt(sql),async batch(ss){
   if(ss.length===2&&ss[0].sql.startsWith('UPDATE app_entry_menu_sync SET generation=')&&heldLease){writes.push(ss[0].sql);reads.push(ss[1].sql);return [{success:true,results:[]},{success:true,results:[{...row,lease_id:'held'}]}];}
   return ss.map(s=>{reads.push(s.sql);if(s.sql===visibility){if(probeError&&!failed){failed=true;throw Error('fictional visibility read failure')}return {success:true,results:[{visible}]}}if(s.sql===idle)return {success:true,results:idleRows};throw Error('unexpected batch query')});
  }};
  return {db,reads,writes};
 }
 const prevFetch=globalThis.fetch,prevNow=Date.now;let external=0;globalThis.fetch=()=>{external++;throw Error('no external transport')};
 try{
  let sqlCount=0,fullCount=0;
  for(let n=0;n<288;n++){
   Date.now=()=>day+n*300000+1;const f=dbFixture(),result=await worker.scheduled(tick(n),{...binds,APP_NATIVE_BFF_DB:f.db});
   a.deepEqual(result,done,n);a.deepEqual(f.reads,n%12===0?[inv,marker,ready,visibility,idle]:[marker,ready,visibility,idle]);a.deepEqual(f.writes,[]);
   sqlCount+=f.reads.length;fullCount+=f.reads.filter(x=>x===inv).length;
  }
  a.equal(sqlCount,1176);a.equal(fullCount,24);
  Date.now=()=>day+300001;const dirty=dbFixture({partial:true});a.deepEqual(await worker.scheduled(tick(1),{...binds,APP_NATIVE_BFF_DB:dirty.db}),done);a.equal(dirty.reads.length,4);
  for(const x of [tick(0),tick(12),{cron:'*/5 * * * *',scheduledTime:day+300001},{cron:'*/5 * * * *',scheduledTime:String(day+300000)},{cron:'0 15 * * *',scheduledTime:day},{cron:'0-9 3 * * *',scheduledTime:day}]){
   const f=dbFixture({partial:true});await a.rejects(worker.scheduled(x,{...binds,APP_NATIVE_BFF_DB:f.db}));a.deepEqual(f.reads,[inv]);a.deepEqual(f.writes,[]);
  }
  for(const patch of [{idleRows:[{...row,pending:1}]},{idleRows:[{...row,generation:1000001000030}]},{visible:1},{markerOk:false},{readyOk:false},{probeError:true}]){
   const f=dbFixture({...patch,partial:true});await a.rejects(worker.scheduled(tick(1),{...binds,APP_NATIVE_BFF_DB:f.db}));a.equal(f.reads.at(-1),inv);a.deepEqual(f.writes,[]);
  }
  for(const when of [day,day+600000,day+900000]){
   Date.now=()=>when;const f=dbFixture({partial:true});await a.rejects(worker.scheduled(tick(1),{...binds,APP_NATIVE_BFF_DB:f.db}));a.deepEqual(f.reads,[inv]);
  }
  // Scheduled 23:55 JST event delayed beyond midnight keeps the old full gate.
  Date.now=()=>day+86400000;const crossed=dbFixture({partial:true});await a.rejects(worker.scheduled(tick(287),{...binds,APP_NATIVE_BFF_DB:crossed.db}));a.deepEqual(crossed.reads,[inv]);
  Date.now=()=>day+300001;
  const invalid=dbFixture();await a.rejects(worker.scheduled(tick(1),{...binds,APP_NATIVE_BFF_DB:invalid.db,ZS_APP_PRODUCTION_REVISION:'f'.repeat(40)}));a.deepEqual(invalid.reads,[]);
  const held=dbFixture({idleRows:[{...row,pending:1}],heldLease:true});
  a.deepEqual(await worker.scheduled(tick(1),{...binds,APP_NATIVE_BFF_DB:held.db}),{ok:true,skipped:true});a.equal(held.writes.length,1);a.deepEqual(held.reads.slice(0,5),[marker,ready,visibility,idle,inv]);
  // A transient SELECT failure is reversible; fresh full bridge runs once.
  const failed=dbFixture({probeError:true});a.deepEqual(await worker.scheduled(tick(1),{...binds,APP_NATIVE_BFF_DB:failed.db}),done);a.deepEqual(failed.reads,[marker,ready,visibility,inv,marker,ready,visibility,idle]);a.equal(failed.writes.length,0);
  // Force the exact real midnight execution clock in the generated source.
  // Its existing F4 lag+start gate must still run after the full overlay check.
  const realDate=globalThis.Date,prevInfo=console.info,prevWarn=console.warn;let rewardCounts=0,rewardUnknown=0;
  try{
   console.info=(key,...args)=>{if(key==='ZS_APP_PRODUCTION_PRACTICE_REWARD_COUNTS')rewardCounts++;else prevInfo(key,...args);};
   console.warn=(key,...args)=>{if(key==='ZS_APP_PRODUCTION_PRACTICE_REWARD_UNKNOWN')rewardUnknown++;else prevWarn(key,...args);};
   for(const [lag,expected,rewardError] of [[0,true,false],[900000,true,false],[900001,false,false],[-1,false,false],[100,true,true]]){
    globalThis.Date=class extends realDate{constructor(...args){super(...(args.length?args:[day+lag]));}static now(){return day+lag;}};
    const f=dbFixture({rewardError}),env={...binds,APP_NATIVE_PRACTICE_REWARDS_FROM:'2026-12-27T11:00:00.000Z',APP_NATIVE_BFF_DB:f.db};
    a.deepEqual(await worker.scheduled(tick(0),env),done);a.equal(f.reads[0],inv);a.equal(f.reads.filter(sql=>sql===inv).length,1);
    a.equal(f.reads.filter(sql=>sql.startsWith('SELECT p.practice_id,')).length,expected?1:0);a.deepEqual(f.writes,[]);
   }
   a.equal(rewardCounts,2);a.equal(rewardUnknown,1);
  }finally{globalThis.Date=realDate;console.info=prevInfo;console.warn=prevWarn;}
  // Exact generated B route, including disabled, missing and error scopes.
  const ctx={waitUntil(){throw Error('public asset must not enqueue')}},paths=['/d1-app/miniapp-menu',...['menu.css','menu.js','logo.webp','reward-profile.svg','reward-gacha.svg'].map(x=>'/d1-app/miniapp-menu/'+x)];
  for(const p of paths){
   const f=dbFixture({partial:true}),r=await worker.fetch(new Request(spec.origin+p),{...binds,APP_NATIVE_BFF_DB:f.db},ctx);
   a.equal(r.status,200,p);a.deepEqual(f.reads,[marker,ready]);a.deepEqual(f.writes,[]);
  }
  for(const [target,patch] of [[worker,{ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'false'}],[missingWorker,{}]]){
   const f=dbFixture({partial:true}),r=await target.fetch(new Request(spec.origin+paths[0]),{...binds,...patch,APP_NATIVE_BFF_DB:f.db},ctx);
   a.equal(r.status,503);a.deepEqual(f.reads,[inv]);a.deepEqual(f.writes,[]);
  }
  for(const patch of [{ZS_APP_PRODUCTION_REVISION:'f'.repeat(40)},{ZS_APP_PRODUCTION_RELEASE_ENABLED:'false'},{LINE_LOGIN_CHANNEL_ID:'9876543210'}]){
   const f=dbFixture({partial:true}),r=await worker.fetch(new Request(spec.origin+paths[0]),{...binds,...patch,APP_NATIVE_BFF_DB:f.db},ctx);
   a.equal(r.status,503);a.deepEqual(f.reads,[]);
  }
  for(const patch of [{markerOk:false},{readyOk:false}]){
   const f=dbFixture({partial:true,...patch}),r=await worker.fetch(new Request(spec.origin+paths[0]),{...binds,APP_NATIVE_BFF_DB:f.db},ctx);
   a.equal(r.status,503);a.deepEqual(f.reads,patch.markerOk===false?[marker]:[marker,ready]);a.deepEqual(f.writes,[]);
  }
  a.equal(external,0);
  console.log('Actual generated A48 scheduled: 288 fictional ticks, 1176 SELECTs, 24 full catalog scans, nonidle/unknown/invalid and hourly/F4 boundaries fail closed; no LINE');
 }finally{globalThis.fetch=prevFetch;Date.now=prevNow;}
}
(async()=>{
 const out=fs.mkdtempSync(path.join(os.tmpdir(),'t01-production-source-'));let mf;
 try{
  let script;const fixtureDir=path.join(out,'fixture');fs.mkdirSync(fixtureDir);const fixture=fixtureSource(fixtureDir);
  if(process.env.ZS_RECEIPT_PDF_DIST){
   const pack=pkg.materializeProductionT01Bundle({input,root,dir:out,runtimeDir:runtime,builtAt,pdfDist:process.env.ZS_RECEIPT_PDF_DIST},activationAt);
   a.equal(pack.main,'d1-staging/app-native/production-t01.offline-candidate.mjs');a.equal(pack.releaseAllowed,false);a.equal(pack.deploymentAllowed,false);a.ok(pack.pdf.count>=100);a.ok(pack.assets>=180);script=pack.modules[pack.main];console.log('Complete pinned toolchain production offline package and assets PASS');
  }else{
   const source=require('../scripts/production-t01-render-transfer.cjs').wrapProductionTransfer(fixture.source,'active');
   const b=await esbuild.build({stdin:{contents:source,resolveDir:fixtureDir},format:'esm',platform:'browser',bundle:true,write:false,external:['cloudflare:workers']});script=b.outputFiles[0].text;
   console.log('Exact generated backend with fictional static assets (production package assets NOT measured)');
  }
  const id='U'+'1'.repeat(32),bots={messagingBotId:id,linkedBotId:id};
  const binds={...Object.fromEntries(pkg.publicBindingPlan(input,{lastAccessSchemaVerified:true}).bindings.filter(b=>b.type==='plain_text').map(b=>[b.name,b.text])),...pkg.initialReleaseConnectionPlan(input,bots).desiredPlain,...pkg.offlineEntryReleaseConnectionPlan(input,bots).entryFlags,...require('../scripts/app-native-production-1121.cjs').proposedBindings(activationAt),ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',APP_NATIVE_MESSAGING_SECRET:'1'.repeat(32),APP_NATIVE_LINE_CHANNEL_SECRET:'2'.repeat(32),APP_NATIVE_AUTH_KEY_HEX:'3'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'4'.repeat(64),ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'true'};
  mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,workers:[{name:'production-t01-local',modules:true,script,compatibilityDate:'2026-11-24',durableObjects:{APP_NATIVE_ENTRY_TRANSFER_COMPUTE:{className:'EntryTransferCompute',useSQLite:true}},d1Databases:['APP_NATIVE_BFF_DB'],bindings:binds}]}));
  const db=await mf.getD1Database('APP_NATIVE_BFF_DB'),defs=(await import(pathToFileURL(path.join(root,'d1-staging/app-native/ledger-integrity.mjs')).href)).ledgerIntegrityDefinitions;
  await checkGeneratedScheduled((await import(pathToFileURL(fixture.entry).href)).default,(await import(pathToFileURL(fixture.missingEntry).href)).default,binds,defs);
  const schema=["CREATE TABLE ledger_rows(ledger_date TEXT,kind TEXT,row_id TEXT,status TEXT)","CREATE TABLE operation_audit(operation TEXT,target_id TEXT,actor_member_id TEXT)","CREATE TABLE zs_app_business_production_guard(marker TEXT,auth_only INTEGER)","INSERT INTO zs_app_business_production_guard VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1)","CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER)","INSERT INTO app_setup_state VALUES('app','ready',2)",...['app_session_windows','app_developer_accounts','app_developer_switches','app_developer_pin_state','app_developer_pin_events','app_developer_master_credentials','app_member_last_access','app_entry_friendship','app_entry_friendship_withdraw','app_entry_friendship_identity_change'].map(n=>'CREATE TABLE '+n+'(fictional INTEGER)'),...defs.map(x=>x[1]),'INSERT INTO app_native_ledger_integrity VALUES(1,0,0,0)'];
  for(const sql of schema)await db.prepare(sql).run();
  const health=await mf.dispatchFetch(spec.origin+'/d1-app/v1/health');a.equal(health.status,200);a.equal(health.headers.get('x-zs-entry-transfer-do'),'active');a.equal(health.headers.get('x-zs-q29-ledger-mode'),'certified');a.equal(health.headers.get('x-zs-q29-source-revision'),input.revision);a.equal((await health.json()).developerMasterEnabled,true);
  const bad=await mf.dispatchFetch(spec.origin+'/d1-app/v1/tournament-entry/upload-begin',{method:'POST',headers:{origin:'https://bad.invalid','x-zs-request':'1'},body:'{}'});a.equal(bad.status,403);
  const denied=await mf.dispatchFetch(spec.origin+'/d1-app/v1/tournament-entry/document-read',{method:'POST',headers:{origin:spec.origin,'x-zs-request':'1'},body:'{}'});a.equal(denied.status,401);
  // Q29 A03: the generated router retains identical static responses even
  // when the financial overlay is invalid; private/dynamic access remains closed.
  const menuPaths=['/d1-app/miniapp-menu',...['menu.css','menu.js','logo.webp','reward-profile.svg','reward-gacha.svg'].map(p=>'/d1-app/miniapp-menu/'+p)];
  const staticPaths=[...menuPaths,'/d1-app/d1-sky-premium.css','/d1-app/sky-premium-icons.webp','/d1-app/liff/smash-nr-v2-N-01.webp',...(process.env.ZS_RECEIPT_PDF_DIST?[]:['/d1-app/liff/fixture.js?v=abc'])];
  const responses=new Map();
  for(const p of staticPaths){const r=await mf.dispatchFetch(spec.origin+p);a.equal(r.status,200,p);responses.set(p,{body:Buffer.from(await r.arrayBuffer()),headers:[...r.headers].filter(([k])=>k!=='date')});}
  const nr=staticPaths.find(p=>p.includes('smash-nr')),tag=responses.get(nr).headers.find(([k])=>k==='etag')?.[1];a.ok(tag);a.equal((await mf.dispatchFetch(spec.origin+nr,{headers:{'if-none-match':tag}})).status,304);
  const trigger=defs.find(([name])=>name.startsWith('tr_'))[0];await db.prepare('DROP TRIGGER '+trigger).run();
  a.equal((await mf.dispatchFetch(spec.origin+'/d1-app/v1/health')).status,503);
  for(const p of staticPaths){const r=await mf.dispatchFetch(spec.origin+p);a.equal(r.status,200,p);a.deepEqual(Buffer.from(await r.arrayBuffer()),responses.get(p).body);a.deepEqual([...r.headers].filter(([k])=>k!=='date'),responses.get(p).headers);}
  a.equal((await mf.dispatchFetch(spec.origin+'/d1-app/liff/unknown.js')).status,503);
  for(const p of ['/d1-app/miniapp-menu?liff.state=unknown','/d1-app/miniapp-menu/menu.css?v=test','/d1-app/miniapp-menu?','/d1-app/miniapp-menu/menu%2Ecss','/d1-app/miniapp-menu%2Fmenu.css','/d1-app/miniapp-menu/','/d1-app/miniapp-menu/unknown.svg','/d1-app/v1/miniapp-menu/context','/d1-app/v1/miniapp-menu/summary','/d1-app/liff/smash-sample-managed-S-0000000000000000.jpg','/d1-app/v1/health']){
   a.equal((await mf.dispatchFetch(spec.origin+p)).status,503,p);
  }
  for(const method of ['POST','HEAD'])a.equal((await mf.dispatchFetch(spec.origin+menuPaths[0],{method})).status,503);
  for(const api of ['challenge','exchange','launch'])a.equal((await mf.dispatchFetch(spec.origin+'/d1-app/v1/miniapp-menu/'+api,{method:'POST',body:'{}'})).status,503);

  await db.prepare("UPDATE app_setup_state SET generation=1").run();a.equal((await mf.dispatchFetch(spec.origin+staticPaths[0])).status,503);
  await db.prepare("UPDATE app_setup_state SET generation=2").run();await db.prepare("DELETE FROM zs_app_business_production_guard").run();a.equal((await mf.dispatchFetch(spec.origin+staticPaths[0])).status,503);
  console.log('Q29 A03 generated production static CSS/JS/WebP, ETag, dirty overlay, identity/ready fail closed PASS');
  console.log('Actual generated production A48/auth/ledger backend local SQLite DO and certified health, bad origin/auth refusal PASS');
 }finally{if(mf)await mf.dispose();fs.rmSync(out,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
