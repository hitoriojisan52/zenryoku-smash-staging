'use strict';
// Real generated production backend on local workerd only. In CI with the
// existing PDF dist, additionally execute the ordinary complete build.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),runtime=path.resolve(process.argv[2]||process.env.ZS_OFFLINE_RUNTIME_DIR||'.'),resolve=n=>require.resolve(n,{paths:[runtime]});
const {Miniflare,convertV4MiniflareOptions}=require(resolve('miniflare')),esbuild=require(resolve('esbuild')),pkg=require('../scripts/app-native-production-normal-package.cjs'),{spec}=require('../scripts/app-native-production-target.cjs');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'2012934945',messagingChannelId:'2012596717',fullLiffId:'2012934945-MPGHJQwN',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']},legacyLine:{messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz',source:'confirmed-old-gas-official-account',approval:'20261202-legacy-official-account-only'}};
const activationAt='2026-12-17T15:00:00.000Z',builtAt='2027-01-01T00:00:00.000Z';
(async()=>{
 const out=fs.mkdtempSync(path.join(os.tmpdir(),'t01-production-source-'));let mf;
 try{
  let script;
  if(process.env.ZS_RECEIPT_PDF_DIST){
   const pack=pkg.materializeProductionT01Bundle({input,root,dir:out,runtimeDir:runtime,builtAt,pdfDist:process.env.ZS_RECEIPT_PDF_DIST},activationAt);
   a.equal(pack.main,'d1-staging/app-native/production-t01.offline-candidate.mjs');a.equal(pack.releaseAllowed,false);a.equal(pack.deploymentAllowed,false);a.ok(pack.pdf.count>=100);a.ok(pack.assets>=180);script=pack.modules[pack.main];console.log('Complete pinned toolchain production offline package and assets PASS');
  }else{
   const read=q=>fs.readFileSync(path.join(root,q),'utf8'),g=require('../scripts/app-native-production-menu-a48-sync-candidate.cjs').prepareProductionA48Sources(input,read,activationAt,true);
   fs.cpSync(path.join(root,'d1-staging'),path.join(out,'d1-staging'),{recursive:true});
   const gen={'production-normal.generated.mjs':g.worker,'production-auth.generated.mjs':g.auth,'production-rich-menu-tabs.generated.mjs':g.tabs,'production-rich-menu.generated.mjs':g.menus,'production-line-messaging.generated.mjs':g.messaging,'line-messaging.mjs':g.messagingAlias,'runtime-identity.mjs':g.runtimeIdentity,'tournament-entry-menu-sync.mjs':g.a48EpochSource,'line-friendship.mjs':g.friendship,'tournament-entry-navigation.mjs':g.navigation,'tournament-entry-native.mjs':g.entryNative,'miniapp-public-surface.generated.mjs':read('scripts/app-native-miniapp-public-surface.mjs')};
   for(const [f,s] of Object.entries(gen))fs.writeFileSync(path.join(out,'d1-staging/app-native',f),s);
   const source=require('../scripts/production-t01-render-transfer.cjs').wrapProductionTransfer(pkg.renderWorkerEntry({initialRelease:true,miniappConnection:true,ledgerBridge:true,menuAssets:{},childOverrides:{},assets:{"d1-sky-premium.css":"body{}","fixture.js":"void 0","sky-premium-icons.webp":"AA==","smash-nr-v2-N-01.webp":"AA=="},initialOverrides:{},tags:{"smash-nr-v2-N-01.webp":'"'+"a".repeat(64)+'"'},t:g.target,builtAt,pdf:{manifest:{}}}),'active');
   const b=await esbuild.build({stdin:{contents:source,resolveDir:out},format:'esm',platform:'browser',bundle:true,write:false,external:['cloudflare:workers']});script=b.outputFiles[0].text;
   console.log('Exact generated backend with fictional static assets (production package assets NOT measured)');
  }
  const id='U'+'1'.repeat(32),bots={messagingBotId:id,linkedBotId:id};
  const binds={...Object.fromEntries(pkg.publicBindingPlan(input,{lastAccessSchemaVerified:true}).bindings.filter(b=>b.type==='plain_text').map(b=>[b.name,b.text])),...pkg.initialReleaseConnectionPlan(input,bots).desiredPlain,...pkg.offlineEntryReleaseConnectionPlan(input,bots).entryFlags,...require('../scripts/app-native-production-1121.cjs').proposedBindings(activationAt),ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',APP_NATIVE_MESSAGING_SECRET:'1'.repeat(32),APP_NATIVE_LINE_CHANNEL_SECRET:'2'.repeat(32),APP_NATIVE_AUTH_KEY_HEX:'3'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'4'.repeat(64),ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'true'};
  mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,workers:[{name:'production-t01-local',modules:true,script,compatibilityDate:'2026-11-24',durableObjects:{APP_NATIVE_ENTRY_TRANSFER_COMPUTE:{className:'EntryTransferCompute',useSQLite:true}},d1Databases:['APP_NATIVE_BFF_DB'],bindings:binds}]}));
  const db=await mf.getD1Database('APP_NATIVE_BFF_DB'),defs=(await import(pathToFileURL(path.join(root,'d1-staging/app-native/ledger-integrity.mjs')).href)).ledgerIntegrityDefinitions;
  const schema=["CREATE TABLE ledger_rows(ledger_date TEXT,kind TEXT,row_id TEXT,status TEXT)","CREATE TABLE operation_audit(operation TEXT,target_id TEXT,actor_member_id TEXT)","CREATE TABLE zs_app_business_production_guard(marker TEXT,auth_only INTEGER)","INSERT INTO zs_app_business_production_guard VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1)","CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER)","INSERT INTO app_setup_state VALUES('app','ready',2)",...['app_session_windows','app_developer_accounts','app_developer_switches','app_developer_pin_state','app_developer_pin_events','app_developer_master_credentials','app_member_last_access','app_entry_friendship','app_entry_friendship_withdraw','app_entry_friendship_identity_change'].map(n=>'CREATE TABLE '+n+'(fictional INTEGER)'),...defs.map(x=>x[1]),'INSERT INTO app_native_ledger_integrity VALUES(1,0,0,0)'];
  for(const sql of schema)await db.prepare(sql).run();
  const health=await mf.dispatchFetch(spec.origin+'/d1-app/v1/health');a.equal(health.status,200);a.equal(health.headers.get('x-zs-entry-transfer-do'),'active');a.equal(health.headers.get('x-zs-q29-ledger-mode'),'certified');a.equal(health.headers.get('x-zs-q29-source-revision'),input.revision);a.equal((await health.json()).developerMasterEnabled,true);
  const bad=await mf.dispatchFetch(spec.origin+'/d1-app/v1/tournament-entry/upload-begin',{method:'POST',headers:{origin:'https://bad.invalid','x-zs-request':'1'},body:'{}'});a.equal(bad.status,403);
  const denied=await mf.dispatchFetch(spec.origin+'/d1-app/v1/tournament-entry/document-read',{method:'POST',headers:{origin:spec.origin,'x-zs-request':'1'},body:'{}'});a.equal(denied.status,401);
  // Q29 A03: the generated router retains identical static responses even
  // when the financial overlay is invalid; private/dynamic access remains closed.
  const staticPaths=['/d1-app/d1-sky-premium.css','/d1-app/sky-premium-icons.webp','/d1-app/liff/smash-nr-v2-N-01.webp',...(process.env.ZS_RECEIPT_PDF_DIST?[]:['/d1-app/liff/fixture.js?v=abc'])];
  const responses=new Map();
  for(const p of staticPaths){const r=await mf.dispatchFetch(spec.origin+p);a.equal(r.status,200,p);responses.set(p,{body:Buffer.from(await r.arrayBuffer()),headers:[...r.headers].filter(([k])=>k!=='date')});}
  const nr=staticPaths.find(p=>p.includes('smash-nr')),tag=responses.get(nr).headers.find(([k])=>k==='etag')?.[1];a.ok(tag);a.equal((await mf.dispatchFetch(spec.origin+nr,{headers:{'if-none-match':tag}})).status,304);
  const trigger=defs.find(([name])=>name.startsWith('tr_'))[0];await db.prepare('DROP TRIGGER '+trigger).run();
  a.equal((await mf.dispatchFetch(spec.origin+'/d1-app/v1/health')).status,503);
  for(const p of staticPaths){const r=await mf.dispatchFetch(spec.origin+p);a.equal(r.status,200,p);a.deepEqual(Buffer.from(await r.arrayBuffer()),responses.get(p).body);a.deepEqual([...r.headers].filter(([k])=>k!=='date'),responses.get(p).headers);}
  a.equal((await mf.dispatchFetch(spec.origin+'/d1-app/liff/unknown.js')).status,503);
  await db.prepare("UPDATE app_setup_state SET generation=1").run();a.equal((await mf.dispatchFetch(spec.origin+staticPaths[0])).status,503);
  await db.prepare("UPDATE app_setup_state SET generation=2").run();await db.prepare("DELETE FROM zs_app_business_production_guard").run();a.equal((await mf.dispatchFetch(spec.origin+staticPaths[0])).status,503);
  console.log('Q29 A03 generated production static CSS/JS/WebP, ETag, dirty overlay, identity/ready fail closed PASS');
  console.log('Actual generated production A48/auth/ledger backend local SQLite DO and certified health, bad origin/auth refusal PASS');
 }finally{if(mf)await mf.dispose();fs.rmSync(out,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
