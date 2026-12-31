'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{spawn}=require('node:child_process'),{once}=require('node:events'),{setTimeout:delay}=require('node:timers/promises');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {bindingPlan,materializeBundle,materializeInitialReleaseBundle,expectedRetained,closedFlag}=require('../scripts/app-native-production-normal-package.cjs');
const {uploadForm}=require('../scripts/app-native-production-initialization-transport.cjs');
const root=path.resolve(__dirname,'..'),input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
const secret={seed:'s'.repeat(64),lineSecret:'l'.repeat(32)};
function request(socketPath,p,method='GET'){return new Promise((resolve,reject)=>{const req=http.request({socketPath,path:p,method,headers:{host:new URL(spec.origin).host},timeout:5000},res=>{let body='';res.setEncoding('utf8');res.on('data',s=>{body+=s;if(body.length>16384)req.destroy(Error('response too large'))});res.on('end',()=>resolve({status:res.statusCode,body}));res.on('error',reject)});req.on('timeout',()=>req.destroy(Error('local timeout')));req.on('error',reject);req.end(method==='POST'?'{}':undefined)})}
(async()=>{
 const deps=process.env.ZS_OFFLINE_RUNTIME_DIR,tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-normal-runtime-'));let child,exited,stderr='';
 try{
  const plan=bindingPlan(input,secret),init=require('../scripts/app-native-production-initialization-package.cjs').prepareInitializationPackage({input,line:{loginChannelId:input.loginChannelId,messagingChannelId:input.messagingChannelId,loginProviderId:'9000000003',messagingProviderId:'9000000003',loginAppType:'web',callback:spec.origin+'/d1-app/v1/auth/callback',ownerIdSource:'production-login-channel-basic-settings',protectedProviderIds:['2005805063']},ownerLineUserId:'U'+'1'.repeat(32),...secret,mode:'active',from:1796428800,until:1796430600,now:1796428800000,read:p=>fs.readFileSync(path.join(root,p),'utf8')});
  for(const name of ['APP_NATIVE_AUTH_KEY_HEX','APP_NATIVE_AUDIT_HMAC_KEY','APP_NATIVE_LINE_CHANNEL_SECRET'])assert.equal(plan.bindings.find(b=>b.name===name).text,init.metadata.bindings.find(b=>b.name===name).text);
  assert.ok(!plan.bindings.some(b=>expectedRetained.includes(b.name)));assert.equal(plan.bindings.find(b=>b.name===closedFlag).text,'false');assert.equal(plan.deploymentAllowed,false);
  const pack=materializeBundle({input,root,dir:tmp,runtimeDir:deps,builtAt:'2026-12-05T00:00:00.000Z',pdfDist:process.env.ZS_RECEIPT_PDF_DIST});
  assert.ok(pack.bytes<64*1024*1024&&pack.pdf.count>=100&&pack.assets>=180&&!pack.pdf.uploadAllowed);
  assert.equal(pack.pdf.config.run_worker_first,true);
  assert.equal(plan.bindings.filter(b=>b.type==='assets'&&b.name==='APP_NATIVE_PDF_ASSETS').length,1);
  const metadata={main_module:pack.main,compatibility_date:'2026-11-24',observability:{enabled:false},bindings:plan.bindings};
  const body=await new Response(uploadForm({...pack,metadata})).formData();
  assert.deepEqual(JSON.parse(await body.get('metadata').text()),metadata);assert.equal(body.get(pack.main).name,pack.main);assert.equal(await body.get(pack.main).text(),pack.modules[pack.main]);
  const file=path.join(tmp,pack.main);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,pack.modules[pack.main]);
  // Execute the exact bundled module with a trap asset service. A closed
  // request must never call it, even when the path exactly matches the manifest.
  const actual=(await import(require('node:url').pathToFileURL(file).href)).default;
  // #1144: exercise the same pinned Wrangler dry-run transformation on
  // the role renderer only; no credentials/providers or actual deployment.
  const roleDir=path.join(tmp,'role-probe');fs.mkdirSync(roleDir);
  const roleEntry=path.join(roleDir,'entry.mjs'),roleConf=path.join(roleDir,'wrangler.json'),roleOut=path.join(roleDir,'out');
  fs.writeFileSync(roleEntry,'import {renderDeveloperRoleScreen} from '+JSON.stringify(path.join(root,'d1-staging/app-native/developer-role-screen.mjs'))+';export default {fetch(){return new Response(renderDeveloperRoleScreen("fictionalRoleNonce123456"))}};');
  fs.writeFileSync(roleConf,JSON.stringify({name:'zs-role-offline-probe',main:roleEntry,compatibility_date:'2026-11-24',workers_dev:false}));
  const roleBuild=require('node:child_process').spawnSync(path.join(deps,'node_modules','.bin','wrangler'),['deploy','--dry-run','--config',roleConf,'--outdir',roleOut],{cwd:roleDir,env:{PATH:process.env.PATH,HOME:roleDir,CI:'true',WRANGLER_SEND_METRICS:'false'},encoding:'utf8',timeout:120000,maxBuffer:2*1024*1024});
  assert.equal(roleBuild.status,0,String(roleBuild.stderr||'').slice(-1000));
  const roleModules=fs.readdirSync(roleOut).filter(f=>/\.(?:js|mjs)$/.test(f));assert.equal(roleModules.length,1);
  const roleProbe=(await import(require('node:url').pathToFileURL(path.join(roleOut,roleModules[0])).href)).default;
  const sourceRole=(await import('../d1-staging/app-native/developer-role-screen.mjs')).renderDeveloperRoleScreen;
  assert.equal(await (await roleProbe.fetch()).text(),sourceRole('fictionalRoleNonce123456'),'bundled role HTML must be byte-identical to source rendering');
  console.log('#1144 pinned Wrangler dry-run role HTML equals browser-tested source PASS');

  const assetPath='/d1-app/receipt-pdf-6.5.438/build/pdf.mjs';
  let calls=0;const asset={fetch:async()=>{calls++;return new Response('fixture-pdf')}};
  const baseEnv={APP_NATIVE_PDF_ASSETS:asset,APP_NATIVE_BFF_ORIGIN:input.origin,ZS_APP_PRODUCTION_REVISION:input.revision,LINE_LOGIN_CHANNEL_ID:input.loginChannelId,APP_NATIVE_SETUP_ENABLED:'false'};
  const pdfRequest=new Request(input.origin+assetPath);
  assert.equal((await actual.fetch(pdfRequest,{...baseEnv,[closedFlag]:'false'},{})).status,503);
  assert.equal((await actual.fetch(pdfRequest,{...baseEnv,[closedFlag]:'true',LINE_LOGIN_CHANNEL_ID:'wrong'},{})).status,503);
  assert.equal((await actual.fetch(new Request(input.origin+assetPath,{method:'POST'}),{...baseEnv,[closedFlag]:'true'},{})).status,503);
  assert.equal(calls,0);
  assert.equal(await (await actual.fetch(pdfRequest,{...baseEnv,[closedFlag]:'true'},{})).text(),'fixture-pdf');assert.equal(calls,1);
  const socketPath=path.join(tmp,'runtime.sock'),conf=path.join(tmp,'runtime.capnp');
  fs.writeFileSync(conf,'using Workerd = import "/workerd/workerd.capnp";\nconst config :Workerd.Config = (services = [(name = "main", worker = (modules = [(name = '+JSON.stringify(pack.main)+', esModule = embed '+JSON.stringify(pack.main)+')], compatibilityDate = "2026-11-24", globalOutbound = "internet")), (name = "internet", network = (allow = []))], sockets = [(name = "http", address = '+JSON.stringify('unix:'+socketPath)+', http = (), service = "main")]);\n');
  child=spawn(path.join(deps,'node_modules','.bin','workerd'),['serve',conf,'config'],{cwd:tmp,env:{PATH:process.env.PATH,HOME:tmp,LANG:'C.UTF-8'},stdio:['ignore','ignore','pipe']});child.stderr.setEncoding('utf8');child.stderr.on('data',s=>{stderr=(stderr+s).slice(-6000)});exited=once(child,'exit');exited.catch(()=>{});
  const started=Date.now();while(!fs.existsSync(socketPath)){if(child.exitCode!==null||child.signalCode!==null||Date.now()-started>15000)throw Error('workerd startup failed');await delay(50)}
  for(const p of ['/d1-app/','/d1-app/liff/','/d1-app/v1/health','/d1-app/v1/setup/admin','/d1-app/v1/line/webhook','/d1-app/receipt-pdf-6.5.438/build/pdf.mjs']){const r=await request(socketPath,p,p.includes('/setup/')||p.includes('/line/')?'POST':'GET');assert.equal(r.status,503);assert.equal(JSON.parse(r.body).error,'production_not_approved')}
  // GEN24: same build pipeline, separate candidate module. Existing closed
  // deployment must refuse it; no provider or deployment action is invoked.
  const releaseDir=path.join(tmp,'initial-release');fs.mkdirSync(releaseDir);
  const release=materializeInitialReleaseBundle({input,root,dir:releaseDir,runtimeDir:deps,builtAt:'2026-12-05T00:00:00.000Z',pdfDist:process.env.ZS_RECEIPT_PDF_DIST});
  // F4: test the real production-fixed source generated by the same build.
  // No business DB, providers, settings or writes: only a masked fixture.
  const {runProductionPracticeRewardTick}=await import(require('node:url').pathToFileURL(path.join(releaseDir,'src/d1-staging/app-native/production-practice-reward-schedule.mjs')).href);
  const tick={cron:'*/5 * * * *',scheduledTime:Date.parse('2026-12-26T15:00:00Z')};
  let rewardReads=0,rewardCalls=0;
  const rewardDb={prepare(sql){rewardReads++;if(sql.includes('production_guard'))return {bind:()=>({first:async()=>({marker:'ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1'})})};return {first:async()=>({generation:2})};}};
  const rewardFrom='2026-12-26T00:00:00.000Z';
  const rewardEnv={ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',ZS_APP_PRODUCTION_CRON_ENABLED:'true',LINE_LOGIN_CHANNEL_ID:input.loginChannelId,APP_NATIVE_BFF_ORIGIN:input.origin,ZS_APP_PRODUCTION_REVISION:input.revision,APP_NATIVE_LIFF_ID:input.fullLiffId,APP_NATIVE_SETUP_ENABLED:'false',APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_BFF_DB:rewardDb,APP_NATIVE_PRACTICE_REWARDS_FROM:rewardFrom,...Object.fromEntries(['APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED','APP_NATIVE_MY_SMASH_ENABLED','APP_NATIVE_MY_SMASH_STORE_ENABLED','APP_NATIVE_MY_SMASH_MANAGED_ENABLED','APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED'].map(k=>[k,'true']))};
  const rewardOpts={clock:()=>new Date(tick.scheduledTime+1000),settle:async(db,opts)=>{assert.equal(db,rewardDb);assert.equal(opts.fromDate,'2026-12-25');assert.equal(opts.throughDate,'2026-12-26');assert.equal(opts.notBefore,rewardFrom);rewardCalls++;return {ok:true};}};
  for(const patch of [{APP_NATIVE_PRACTICE_REWARDS_FROM:undefined},{ZS_APP_PRODUCTION_CRON_ENABLED:'false'},{APP_NATIVE_BFF_ORIGIN:'https://wrong.invalid'},{APP_NATIVE_DB:{}},{ZS_APP_STAGE_SETUP_ONLY:'true'},{APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED:'false'},{APP_NATIVE_PRACTICE_REWARDS_FROM:'2026-12-28T00:00:00.000Z'}])assert.deepEqual(await runProductionPracticeRewardTick(tick,{...rewardEnv,...patch},rewardOpts),{skipped:true});
  for(const patch of [{cron:'0 15 * * *'},{scheduledTime:tick.scheduledTime-960000},{scheduledTime:tick.scheduledTime+300000}])assert.deepEqual(await runProductionPracticeRewardTick({...tick,...patch},rewardEnv,rewardOpts),{skipped:true});
  // Each of the other 287 valid ticks skips before even the marker read.
  for(let i=1;i<288;i++){
   const other={...tick,scheduledTime:tick.scheduledTime+i*300000};
   assert.deepEqual(await runProductionPracticeRewardTick(other,rewardEnv,{...rewardOpts,clock:()=>new Date(other.scheduledTime+1000)}),{skipped:true});
  }
  assert.deepEqual(await runProductionPracticeRewardTick(tick,rewardEnv,{...rewardOpts,clock:()=>new Date(tick.scheduledTime+900001)}),{skipped:true});
  assert.deepEqual(await runProductionPracticeRewardTick(tick,{...rewardEnv,APP_NATIVE_PRACTICE_REWARDS_FROM:new Date(tick.scheduledTime+1000).toISOString()},{...rewardOpts,clock:()=>new Date(tick.scheduledTime+10000)}),{skipped:true});
  assert.equal(rewardReads,0);
  assert.deepEqual(await runProductionPracticeRewardTick(tick,rewardEnv,rewardOpts),{ok:true});assert.equal(rewardReads,2);assert.equal(rewardCalls,1);
  assert.deepEqual(await runProductionPracticeRewardTick(tick,{...rewardEnv,APP_NATIVE_BFF_DB:{prepare:()=>({bind:()=>({first:async()=>null})})}},rewardOpts),{skipped:true});assert.equal(rewardCalls,1);
  console.log('F4 production deferred reward tick: fixed generated identity, activation, no stage access, exact cron and JST boundary PASS');
  assert.notEqual(release.main,pack.main);
  assert.notEqual(release.digest,pack.digest);
  assert.equal(release.pdf.digest,pack.pdf.digest);
  // Same real pinned builder as the owner-approved upload route, in the
  // credential-free PR runner. The real application source is immutable.
  const {buildPinnedPack}=require('../scripts/app-native-production-apac-version.cjs');
  const pinned=buildPinnedPack({root,input:{...input,revision:'fdded946e2b460e18ccfc5411cbea626c7a66460'},env:process.env,builtAt:'2026-12-09T00:00:00.000Z'});
  assert.equal(pinned.main,release.main);assert.equal(pinned.pdf.digest,release.pdf.digest);
  // The APAC pin is immutable. The current closed package adds the shared
  // scoreboard and T01 bounded-transfer helper only; unrelated stage-only assets stay excluded.
  assert.equal(pinned.assets,187,'unchanged APAC pin inventory');
  assert.equal(release.assets,189,'the current package adds only scoreboard and tournament transfer helper');
  const releaseBody=release.modules[release.main];
  assert.match(releaseBody,/match-scoreboard\.js/);
  assert.match(releaseBody,/d1-tournament-entry-transfer\.js/);
  const menuLogoPrefix=fs.readFileSync(path.join(root,'d1-staging/app-native/miniapp-menu-logo.webp')).toString('base64').slice(0,160);
  assert.ok(!releaseBody.includes(menuLogoPrefix),'verification-only Mini App logo bytes excluded');
  assert.doesNotMatch(releaseBody,/ZS_APP_STAGE_PRACTICE_REWARDS_ENABLED/);
  assert.ok(pinned.bytes>0&&pinned.deploymentAllowed===false&&pinned.releaseAllowed===false);

  assert.equal(release.assets,pack.assets);
  assert.equal(release.releaseAllowed,false);assert.equal(release.deploymentAllowed,false);
  assert.throws(()=>require('../scripts/app-native-production-normal-deployment.cjs').prepareOrdinaryClosedUpload({pack:release}),/PACKAGE/);
  // #731 offline-only artifact through the actual pinned builder. Existing
  // ordinary/initial/public executors must not accept its new module identity.
  const entryTools=require('../scripts/app-native-production-normal-package.cjs'),entryDir=path.join(tmp,'entry-release');fs.mkdirSync(entryDir);
  const entryPack=entryTools.materializeOfflineEntryReleaseBundle({input,root,dir:entryDir,runtimeDir:deps,builtAt:'2026-12-05T00:00:00.000Z',pdfDist:process.env.ZS_RECEIPT_PDF_DIST});
  assert.equal(entryPack.main,entryTools.entryReleaseModuleName);
  assert.notEqual(entryPack.main,release.main);assert.notEqual(entryPack.digest,release.digest);
  assert.equal(entryPack.pdf.digest,release.pdf.digest);assert.equal(entryPack.assets,release.assets);
  assert.equal(entryPack.releaseAllowed,false);assert.equal(entryPack.deploymentAllowed,false);
  const existingExecutors=require('../scripts/app-native-production-normal-deployment.cjs');
  for(const name of ['prepareOrdinaryClosedUpload','prepareInitialReleaseClosedUpload','preparePublicOrdinaryUpdate'])assert.throws(()=>existingExecutors[name]({pack:entryPack}),/PACKAGE/);
  const entryFile=path.join(entryDir,entryPack.main);fs.mkdirSync(path.dirname(entryFile),{recursive:true});fs.writeFileSync(entryFile,entryPack.modules[entryPack.main]);
  const entryActual=(await import(require('node:url').pathToFileURL(entryFile).href)).default;
  const bot='U'+'c'.repeat(32),conn=entryTools.initialReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:bot}),entryConn=entryTools.offlineEntryReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:bot});
  assert.equal(entryConn.remoteAuthorized,false);assert.equal(entryConn.deploymentAllowed,false);assert.equal(entryConn.publicationAllowed,false);assert.equal(entryConn.retryAllowed,false);
  assert.deepEqual(entryConn.cron,[...conn.cron,'*/5 * * * *']);
  assert.deepEqual(entryConn.entryFlags,{APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'false',APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true'});
  assert.throws(()=>entryTools.offlineEntryReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:'U'+'d'.repeat(32)}),/FRIENDSHIP_LINK/);
  let entryAssetCalls=0;
  const fixtureEnv={...baseEnv,APP_NATIVE_PDF_ASSETS:{fetch:async()=>{entryAssetCalls++;return new Response('fixture-pdf')}},...Object.fromEntries(plan.bindings.filter(b=>b.type==='plain_text'||b.type==='secret_text').map(b=>[b.name,b.text])),...conn.desiredPlain,...entryConn.entryFlags,[closedFlag]:'true',APP_NATIVE_BFF_DB:{prepare(){throw Error('UNEXPECTED_D1')}},APP_NATIVE_MESSAGING_SECRET:'c'.repeat(32)};
  for(const patch of [{[closedFlag]:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'true'},{APP_NATIVE_BFF_ORIGIN:'https://wrong.invalid'},{ZS_APP_PRODUCTION_REVISION:'b'.repeat(40)},{APP_NATIVE_PARTICIPANT_TALL_LIFF_ID:'9000000001-Tall1234'}]){
   assert.equal((await entryActual.fetch(pdfRequest,{...fixtureEnv,...patch},{})).status,503);
  }
  assert.equal(entryAssetCalls,0);
  assert.equal(await (await entryActual.fetch(pdfRequest,fixtureEnv,{})).text(),'fixture-pdf');assert.equal(entryAssetCalls,1);
  console.log('PRODUCTION_ENTRY_BUNDLE_OFFLINE: real Wrangler artifact, PDF manifest preserved, strict activation gates, old upload contracts reject distinct module PASS');

  // #1121 actual bundle, distinct from all live entry identities.
  const boundary1121='2030-01-01T15:00:00.000Z',dir1121=path.join(tmp,'entry-1121');fs.mkdirSync(dir1121);
  const pack1121=entryTools.materializeOffline1121Bundle({input,root,dir:dir1121,runtimeDir:deps,builtAt:'2026-12-05T00:00:00.000Z',pdfDist:process.env.ZS_RECEIPT_PDF_DIST},boundary1121);
  assert.equal(pack1121.main,entryTools.entry1121ModuleName);
  assert.notEqual(pack1121.main,entryPack.main);assert.notEqual(pack1121.digest,entryPack.digest);
  assert.equal(pack1121.pdf.digest,entryPack.pdf.digest);assert.equal(pack1121.assets,entryPack.assets);
  assert.equal(pack1121.releaseAllowed,false);assert.equal(pack1121.deploymentAllowed,false);
  for(const name of ['prepareOrdinaryClosedUpload','prepareInitialReleaseClosedUpload','preparePublicOrdinaryUpdate','prepareOfflineEntryOrdinaryPreflight','prepareOfflineEntryReleasePreflight'])assert.throws(()=>existingExecutors[name]({pack:pack1121}),/PACKAGE/);
  const file1121=path.join(dir1121,pack1121.main);fs.mkdirSync(path.dirname(file1121),{recursive:true});fs.writeFileSync(file1121,pack1121.modules[pack1121.main]);
  const actual1121=(await import(require('node:url').pathToFileURL(file1121).href)).default;
  const env1121={...fixtureEnv,...require('../scripts/app-native-production-1121.cjs').proposedBindings(boundary1121)};
  for(const patch of [{[closedFlag]:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM:undefined},{APP_NATIVE_MY_SMASH_SAMPLES_ENABLED:undefined},{APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'false'},{ZS_APP_PRODUCTION_REVISION:'b'.repeat(40)}])assert.equal((await actual1121.fetch(pdfRequest,{...env1121,...patch},{})).status,503);
  assert.equal(entryAssetCalls,1);
  assert.equal(await (await actual1121.fetch(pdfRequest,env1121,{})).text(),'fixture-pdf');assert.equal(entryAssetCalls,2);
  console.log('PRODUCTION_1121_BUNDLE_OFFLINE: exact four bindings, real Wrangler artifact, old executors reject, PDF assets preserved PASS');

  if(process.env.GITHUB_EVENT_NAME==='pull_request'||process.env.ZS_TEST_MINIAPP_CONNECTION==='true'){
   // #1170: consume the exact production-toolchain candidate, not the fixture module.
   const miniDir=path.join(tmp,'miniapp-link');fs.mkdirSync(miniDir);
   const mini=entryTools.materializeOfflineMiniappConnectionBundle({input,root,dir:miniDir,runtimeDir:deps,builtAt:'2026-12-05T00:00:00.000Z',pdfDist:process.env.ZS_RECEIPT_PDF_DIST},boundary1121);
   assert.equal(mini.main,entryTools.miniappConnectionModuleName);
   assert.notEqual(mini.main,pack1121.main);assert.notEqual(mini.digest,pack1121.digest);
   assert.equal(mini.pdf.digest,pack1121.pdf.digest);
   assert.equal(mini.releaseAllowed,false);assert.equal(mini.deploymentAllowed,false);
   for(const name of ['prepareOrdinaryClosedUpload','prepareInitialReleaseClosedUpload','preparePublicOrdinaryUpdate','prepareOfflineEntryOrdinaryPreflight','prepareOfflineEntryReleasePreflight'])assert.throws(()=>existingExecutors[name]({pack:mini}),/PACKAGE/);
   const miniFile=path.join(miniDir,mini.main);fs.mkdirSync(path.dirname(miniFile),{recursive:true});fs.writeFileSync(miniFile,mini.modules[mini.main]);
   const miniActual=(await import(require('node:url').pathToFileURL(miniFile).href)).default;
   const menuRoot='/d1-app/miniapp-menu', newPage=new Request(input.origin+menuRoot);
   const ctx={waitUntil(){}};
   const menuDb={prepare(sql){
    if(sql==='SELECT marker FROM zs_app_business_production_guard WHERE marker=? AND auth_only=1')return {bind(marker){assert.equal(marker,spec.marker);return {async first(){return {marker}}}}};
    if(sql==="SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2")return {async first(){return {generation:2}}};
    throw Error('UNEXPECTED_MENU_D1');
   },batch(){throw Error('UNEXPECTED_MENU_D1_BATCH')}};
   const miniEnv={...env1121,APP_NATIVE_BFF_DB:menuDb};
   const enabled={...miniEnv,ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'true'};
   assert.equal((await miniActual.fetch(newPage,{...enabled,[closedFlag]:'false'},ctx)).status,503);
   for(const flag of [undefined,'false','TRUE',true]){
    assert.equal((await miniActual.fetch(newPage,{...miniEnv,ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:flag},ctx)).status,404);
   }
   // The BFF requires a D1-shaped binding even when this GET performs no batch.
   assert.equal((await miniActual.fetch(newPage,{...enabled,APP_NATIVE_BFF_DB:{prepare:menuDb.prepare}},ctx)).status,404);
   assert.equal((await miniActual.fetch(newPage,enabled,ctx)).status,200);
   assert.equal((await miniActual.fetch(new Request(input.origin+menuRoot+'/menu.js?unexpected=1'),enabled,ctx)).status,404);
   assert.equal((await miniActual.fetch(new Request(input.origin+menuRoot,{method:'POST'}),enabled,ctx)).status,404);
   const original=new Request(input.origin+'/d1-app/liff/');
   const prev=await actual1121.fetch(original,miniEnv,ctx);
   assert.equal(prev.status,200);
   for(const activeEnv of [miniEnv,enabled]){
    const res=await miniActual.fetch(original,activeEnv,ctx);
    assert.equal(res.status,prev.status);
    assert.equal(res.headers.get('location'),prev.headers.get('location'));
    assert.equal(res.headers.get('referrer-policy'),prev.headers.get('referrer-policy'));
   }
   console.log('PRODUCTION_MINIAPP_LINK_BUNDLE_OFFLINE: default deny, strict opt-in, ordinary entry, PDF digest and uploader rejection PASS');
   // Same exact generated worker bytes, but explicitly scoped release package
   // uses the retained V16 module family so immutable prior/rollback witnesses
   // are reused. No live uploader is called in this test.
   const readyDir=path.join(tmp,'miniapp-retain');fs.mkdirSync(readyDir);
   const ready=entryTools.materializeMiniappRetainBundle({input,root,dir:readyDir,runtimeDir:deps,builtAt:'2026-12-05T00:00:00.000Z',pdfDist:process.env.ZS_RECEIPT_PDF_DIST},boundary1121,'enable');
   assert.equal(ready.main,pack1121.main);
   assert.equal(ready.miniappLinkTransition,'enable');
   assert.equal(ready.activationAt,boundary1121);
   assert.equal(ready.digest,mini.digest);
   assert.equal(ready.pdf.digest,mini.pdf.digest);
   assert.equal(ready.deploymentAllowed,false);
   assert.throws(()=>entryTools.materializeMiniappRetainBundle({},boundary1121,'other'),/MINIAPP_LINK_TRANSITION/);
   const js=await miniActual.fetch(new Request(input.origin+menuRoot+'/menu.js'),enabled,ctx);
   assert.equal(js.status,200);
   const jsContent=await js.text();
   assert.match(jsContent,/https:\/\/miniapp.line.me\/2013279512-kzr4aCR2/);
   assert.doesNotMatch(jsContent,/2013279510|2013279511/);
   assert.match(jsContent,/ZENRYOKU SMASH/);
   console.log('#1170 scoped V16 publication module identical to tested offline bytes, fixed Published link and header PASS');
   // Q29 exact current A48 ordinary production build, not just the shared
   // bridge module. No real provider credentials or calls.
   const prodInput={...input,loginChannelId:'2012934945',messagingChannelId:'2012596717',fullLiffId:'2012934945-MPGHJQwN',legacyLine:{messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz',source:'confirmed-old-gas-official-account',approval:'20261202-legacy-official-account-only'}};
   const q29Dir=path.join(tmp,'q29-a48');fs.mkdirSync(q29Dir);
   const q29=entryTools.materializeMiniappRetainBundle({input:prodInput,root,dir:q29Dir,runtimeDir:deps,builtAt:'2026-12-30T00:00:00.000Z',pdfDist:process.env.ZS_RECEIPT_PDF_DIST},boundary1121,'retain-a48');
   assert.ok(require('../scripts/q29-production-ledger-catalog.cjs').bridgeCode(q29.modules[q29.main]));
   assert.equal(q29.main,pack1121.main);assert.equal(q29.pdf.digest,pack1121.pdf.digest);assert.equal(q29.deploymentAllowed,false);
   const q29File=path.join(q29Dir,q29.main);fs.mkdirSync(path.dirname(q29File),{recursive:true});fs.writeFileSync(q29File,q29.modules[q29.main]);
   const q29Actual=(await import(require('node:url').pathToFileURL(q29File).href)).default;
   const f=require('./check-q29-stage-ledger-migration.cjs').fixture({productionCatalog:true});
   try{
    const env={...enabled,LINE_LOGIN_CHANNEL_ID:prodInput.loginChannelId,APP_NATIVE_LIFF_ID:prodInput.fullLiffId,APP_NATIVE_MESSAGING_CHANNEL_ID:prodInput.messagingChannelId,APP_NATIVE_BFF_DB:f.db};
    const health=new Request(prodInput.origin+'/d1-app/v1/health');
    const first=await q29Actual.fetch(health,env,ctx);
    assert.equal(first.status,200);assert.equal(first.headers.get('x-zs-q29-ledger-mode'),'legacy');
    f.execute((await require('../scripts/q29-stage-ledger-migration.cjs').prepareProductionInstallation(f.read)).plan);
    const second=await q29Actual.fetch(health,env,ctx);
    assert.equal(second.status,200);assert.equal(second.headers.get('x-zs-q29-ledger-mode'),'certified');
    assert.equal(second.headers.get('x-zs-q29-source-revision'),prodInput.revision);
    assert.equal((await q29Actual.fetch(health,{...env,[closedFlag]:'false'},ctx)).status,503);
   }finally{f.close();}
   console.log('Q29 actual A48 ordinary build: exact legacy-to-certified health and existing release fence PASS');



  }

  // Exercise the new closed-only contract with the actual Wrangler artifact,
  // not only the miniature source used in the inventory unit fixtures.
  const d=require('../scripts/app-native-production-normal-deployment.cjs'),{publicBindingPlan}=require('../scripts/app-native-production-normal-package.cjs');
  const previous='c'.repeat(40),priorId='11111111-aaaa-aaaa-aaaa-aaaaaaaaaaaa',oldId='22222222-aaaa-aaaa-aaaa-aaaaaaaaaaaa',deploymentId='33333333-aaaa-aaaa-aaaa-aaaaaaaaaaaa',t=Date.parse('2026-12-05T00:00:00Z'),priorTime=t-1000;
  const page=result=>({success:true,result,result_info:{page:1,count:result.length,total_count:result.length,total_pages:1}});
  const previousVersions=page([{id:priorId,number:6,urls:[]}]),previousDeployments={success:true,result:{deployments:[{id:oldId,strategy:'percentage',versions:[{version_id:priorId,percentage:100}],created_on:new Date(priorTime-1000).toISOString()}]},result_info:{page:1,count:1,total_count:1,total_pages:1}};
  const prior=d.verifyOrdinaryPrior({versions:previousVersions,deployments:previousDeployments,priorId,priorRevision:previous,now:priorTime});
  const secretNames=[...d.priorSecrets,'APP_NATIVE_RECEIPT_GAS_KEY'].map(name=>({name,type:'secret_text'})),previousBindings=publicBindingPlan({...input,revision:previous},{lastAccessSchemaVerified:true}).bindings.concat(secretNames);
  const up=d.prepareInitialReleaseClosedUpload({input,pack:release,prior,priorBindings:previousBindings,priorSecretList:secretNames,assetJwt:'fixture.session.token',lastAccessSchemaVerified:true});
  const metadata2=JSON.parse(await up.form.get('metadata').text());assert.equal(metadata2.bindings.find(b=>b.name===closedFlag).text,'false');assert.equal(metadata2.bindings.filter(b=>b.type==='inherit').length,6);assert.equal(await up.form.get(release.main).text(),release.modules[release.main]);
  const newId='44444444-aaaa-aaaa-aaaa-aaaaaaaaaaaa',afterVersions=page([{id:newId,number:7,urls:[]},...previousVersions.result]),afterDeployments={success:true,result:{deployments:[{id:deploymentId,strategy:'percentage',versions:[{version_id:newId,percentage:100}],created_on:new Date(t).toISOString()},...previousDeployments.result.deployments]},result_info:{page:1,count:2,total_count:2,total_pages:1}};
  const version={id:newId,number:7,urls:[],created_on:new Date(t).toISOString(),main_module:release.main,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:{'workers/tag':up.tag},modules:[{name:release.main,content_type:'application/javascript+module',content_base64:Buffer.from(release.modules[release.main]).toString('base64')}],assets:{config:release.pdf.config}};
  assert.equal(d.verifyInitialReleaseClosedReadback({upload:up,pack:release,version,id:newId,bindings:up.expected,secrets:secretNames,afterVersions,afterDeployments,notBefore:priorTime,now:t}).newNumber,7);
  const intent=d.initialReleaseClosedRecoveryWitness({upload:up,pack:release,targetHash:'a'.repeat(64),revision:input.revision,schemaDigest:'b'.repeat(64),notBefore:priorTime});
  assert.equal(d.verifyInitialReleaseClosedRecovery({witness:intent,versions:afterVersions,deployments:afterDeployments,version,bindings:up.expected,secrets:secretNames,settings:{bindings:up.expected},schemaDigest:'b'.repeat(64),now:t}).retryAllowed,false);
  console.log('GEN32 actual initial candidate bundle: closed multipart, exact readback and recovery PASS');
  const releaseFile=path.join(releaseDir,release.main);fs.mkdirSync(path.dirname(releaseFile),{recursive:true});fs.writeFileSync(releaseFile,release.modules[release.main]);
  const candidate=(await import(require('node:url').pathToFileURL(releaseFile).href)).default;
  const trap={prepare(){throw Error('UNEXPECTED_DB')}};
  const fixture={...baseEnv,APP_NATIVE_BFF_DB:trap,APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:input.fullLiffId,ZS_APP_STAGE_MEMBER_ENABLED:'true'};
  for(const p of ['/d1-app/','/d1-app/v1/health',assetPath]){
   assert.equal((await candidate.fetch(new Request(input.origin+p),{...fixture,[closedFlag]:'false'},{})).status,503);
   assert.equal((await candidate.fetch(new Request(input.origin+p),{...fixture,[closedFlag]:'true',APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'},{})).status,503);
  }
  await assert.rejects(candidate.scheduled({cron:'0 15 * * *'},{...fixture,[closedFlag]:'false'}),/PRODUCTION_NOT_APPROVED/);
  assert.deepEqual(await candidate.scheduled({cron:'0 15 * * *'},{...fixture,[closedFlag]:'true'}),{ok:true,skipped:true});
  assert.equal(calls,1);
  assert.equal(await (await candidate.fetch(pdfRequest,{...fixture,[closedFlag]:'true'},{})).text(),'fixture-pdf');assert.equal(calls,2);
  console.log('GEN24 initial-release exact single-module dry-run candidate PASS bytes='+release.bytes+' gzip='+release.gzipBytes+' UI-assets='+release.assets+' PDF-assets='+release.pdf.count+' old transport rejected');
  console.log('GEN129 exact single-module Wrangler dry-run + workerd closed HTTP PASS bytes='+pack.bytes+' gzip='+pack.gzipBytes+' UI-assets='+pack.assets+' PDF-assets='+pack.pdf.count+' bindings='+plan.bindings.length+' retained-bootstrap-inert=2');
 }catch(e){if(stderr)console.error(stderr);throw e}
 finally{if(child&&child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await Promise.race([exited.catch(()=>{}),delay(1000)]);if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await exited.catch(()=>{})}}fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});

