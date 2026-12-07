'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {DatabaseSync}=require('node:sqlite');
const {spec,validateProductionTarget,prepareProductionSources,prepareInitialIdentity,prepareProductionInitializationSources,assessLegacyCutover,initialDeveloperPlan,prepareProductionSchema}=require('../scripts/app-native-production-target.cjs');
const paths={
  "worker": "d1-staging/app-native/business-stage-worker.mjs",
  "auth": "d1-staging/app-native/auth-bff.mjs",
  "live": "d1-staging/app-native/d1-live-transport.js",
  "registration": "d1-staging/app-native/d1-registration-transport.js",
  "marker": "d1-staging/app-native/business-stage-marker.sql",
  "tabs": "d1-staging/app-native/rich-menu-tabs.mjs",
  "messaging": "d1-staging/app-native/line-messaging.mjs"
};
const root=path.resolve(__dirname,'..'),sources=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,fs.readFileSync(path.join(root,p),'utf8')]));
async function runTests(assert,sources){
 let n=0;const check=(cond,label)=>{assert(cond,label);n++};const rejects=(f,label)=>{let threw=false;try{f()}catch(e){threw=String(e.message).startsWith("PRODUCTION_PREPARATION_NO_GO_")}check(threw,label)};
 const x={revision:"a".repeat(40),accountId:"b".repeat(32),databaseId:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",origin:spec.origin,loginChannelId:"9000000001",messagingChannelId:"9000000002",fullLiffId:"9000000001-AbCd1234",receiptDeploymentId:"fixture-production-gas-deployment",receiptFolderId:"fixture-production-folder",protected:{accountIds:["c".repeat(32)],databaseIds:["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"],origins:["https://zenryoku-smash-app-native-business-stage.fictional.workers.dev"],channelIds:["2012602642","2012771887","2012782629","2012596717","9000000003"],liffIds:["2012771887-50YzlwL5"],receiptDeploymentIds:["fixture-protected-gas-deployment"],receiptFolderIds:["fixture-protected-folder"]}};
 const target=validateProductionTarget(x);check(target.releaseAllowed===false&&target.openingYen===0&&target.initialAdminCount===1&&!target.copyExistingData&&!target.entryEnabled&&!target.cronEnabled&&!target.notificationSendEnabled,"closed initial plan");
 check(target.callback===x.origin+"/d1-app/v1/auth/callback"&&target.fullEndpoint===x.origin+"/d1-app/liff/"&&!Object.hasOwn(target,"tallEndpoint"),"exact endpoints");
 for(const [k,v] of Object.entries({revision:"main",origin:"https://zenryoku-smash-app-native-business-stage.fictional.workers.dev",accountId:x.protected.accountIds[0],databaseId:x.protected.databaseIds[0],loginChannelId:"2012771887",messagingChannelId:"2012602642",fullLiffId:"2012771887-50YzlwL5",receiptDeploymentId:x.protected.receiptDeploymentIds[0],receiptFolderId:x.protected.receiptFolderIds[0]}))rejects(()=>validateProductionTarget({...x,[k]:v}),"reject "+k);
 check(validateProductionTarget(x).workerName==='zenryoku-smash-app-prd'&&validateProductionTarget(x).origin===spec.origin,"brand target");
 for(const origin of ['https://app.zensuma.workers.dev','https://zenryoku-smash-app-stg.zensuma.workers.dev','https://zenryoku-smash-app-prd.hitori-ojisan-52.workers.dev','https://app.hitoriojisan52.workers.dev','https://app.hitori-ojisan-52.workers.dev','https://zenryoku-smash-app-native-production.zensuma.workers.dev','https://hitoriojisan52.github.io','https://app.other.workers.dev'])rejects(()=>validateProductionTarget({...x,origin}),"nonbrand origin");
 rejects(()=>validateProductionTarget({...x,origin:x.origin+"/"}),"origin path");
 rejects(()=>validateProductionTarget({...x,origin:x.origin+".evil.example"}),"suffix attack");
 rejects(()=>validateProductionTarget({...x,secret:"not accepted"}),"unknown fields");
 rejects(()=>validateProductionTarget({...x,tallLiffId:x.loginChannelId+"-OldFixture123"}),"obsolete Tall field rejected");
 rejects(()=>validateProductionTarget({...x,fullLiffId:"9000000003-OtherFixture123"}),"LIFF and Login mismatch rejected");
 rejects(()=>validateProductionTarget({...x,protected:{...x.protected,accountIds:[]}}),"missing inventory");
 rejects(()=>validateProductionTarget({...x,protected:{...x.protected,channelIds:["9000000003"]}}),"missing known old channel");
 rejects(()=>validateProductionTarget({...x,protected:{...x.protected,channelIds:[...x.protected.channelIds,x.messagingChannelId]}}),"protected messaging channel");
 const line={loginChannelId:x.loginChannelId,messagingChannelId:x.messagingChannelId,loginProviderId:'9000000010',messagingProviderId:'9000000010',loginAppType:'web',callback:target.callback,ownerIdSource:'production-login-channel-basic-settings',protectedProviderIds:['9000000020','2005805063']};
 const identityInput={ownerLineUserId:'U'+'a'.repeat(32)};
 const fingerprints=prepareInitialIdentity(x,line,identityInput);
 check(Object.keys(fingerprints).length===1&&Object.values(fingerprints).every(v=>/^[a-f0-9]{64}$/.test(v))&&!JSON.stringify(fingerprints).includes(identityInput.ownerLineUserId),'private identity derived without raw output');
 for(const patch of [{loginChannelId:'2012771887'},{messagingProviderId:'9000000021'},{protectedProviderIds:[line.loginProviderId]},{protectedProviderIds:[]},{callback:target.origin+'/wrong'},{ownerIdSource:'old-provider'},{loginAppType:'native'}])rejects(()=>prepareInitialIdentity(x,{...line,...patch},identityInput),'invalid LINE metadata');
 for(const patch of [{ownerLineUserId:'invalid'},{accessEmail:'owner@example.test'},{extra:'forbidden'}])rejects(()=>prepareInitialIdentity(x,line,{...identityInput,...patch}),'invalid private identity');
 const legacy={messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz',source:'confirmed-old-gas-official-account',approval:'20261202-legacy-official-account-only'};
 const reuse={...x,messagingChannelId:legacy.messagingChannelId,legacyLine:legacy};
 rejects(()=>validateProductionTarget({...x,messagingChannelId:legacy.messagingChannelId}),'confirmed old bot without explicit exception');
 const reused=validateProductionTarget(reuse);
 check(reused.legacyLine.messagingChannelId===legacy.messagingChannelId&&!reused.releaseAllowed&&!reused.notificationSendEnabled&&!reused.cronEnabled,'exact old bot exception remains closed');
 for(const patch of [{messagingChannelId:'2012782629',legacyLine:{...legacy,messagingChannelId:'2012782629'}},{loginChannelId:'2012602642',fullLiffId:'2012602642-AbCd1234'},{legacyLine:{...legacy,approval:'wrong'}},{legacyLine:{...legacy,providerId:'9000000020'}},{legacyLine:{...legacy,botBasicId:'@other-bot'}},{messagingChannelId:'9000000003',legacyLine:{...legacy,messagingChannelId:'9000000003'}},{legacyLine:{...legacy,messagingChannelId:x.messagingChannelId}},{protected:{...x.protected,channelIds:x.protected.channelIds.filter(v=>v!==legacy.messagingChannelId)}}])rejects(()=>validateProductionTarget({...reuse,...patch}),'legacy exception narrowly bounded');
 const reusedLine={...line,messagingChannelId:legacy.messagingChannelId,loginProviderId:legacy.providerId,messagingProviderId:legacy.providerId};
 check(prepareInitialIdentity(reuse,reusedLine,identityInput).PHASE39_BOOTSTRAP_SUB_SHA256===fingerprints.PHASE39_BOOTSTRAP_SUB_SHA256,'same-provider identity');
 for(const patch of [{loginProviderId:'9000000010',messagingProviderId:'9000000010'},{protectedProviderIds:['9000000021']},{messagingChannelId:'2012782629'}])rejects(()=>prepareInitialIdentity(reuse,{...reusedLine,...patch},identityInput),'legacy provider mismatch');
 const cut={messagingChannelId:legacy.messagingChannelId,providerId:legacy.providerId,botBasicId:legacy.botBasicId,oldWebhook:'https://script.google.com/macros/s/fixture-old-gas-deployment/exec',currentWebhook:'https://script.google.com/macros/s/fixture-old-gas-deployment/exec',nextWebhook:target.origin+'/d1-app/v1/line/webhook',oldMenuId:'richmenu-'+'a'.repeat(32),newMenuId:'richmenu-'+'b'.repeat(32),oldSendersStopped:true,newSendersStopped:true,oldWritesStopped:true,newWritesStopped:true,officialAutoReplyStopped:true,rollbackSnapshotVerified:true,freeQuotaVerified:true,approval:'20261202-cutover-exact-target'};
 check(assessLegacyCutover(reuse,cut).executeAllowed===false&&!assessLegacyCutover(reuse,cut).automaticRollback,'offline cutover plan only');
 for(const patch of [{botBasicId:'@wrong'},{currentWebhook:cut.nextWebhook},{nextWebhook:'https://wrong.example/'},{newMenuId:cut.oldMenuId},{oldSendersStopped:false},{newSendersStopped:false},{oldWritesStopped:false},{newWritesStopped:false},{officialAutoReplyStopped:false},{rollbackSnapshotVerified:false},{freeQuotaVerified:false},{approval:'wrong'}])rejects(()=>assessLegacyCutover(reuse,{...cut,...patch}),'cutover rejects ambiguous or unsafe state');
 const c=prepareProductionSources(x,sources);
 const init=prepareProductionInitializationSources(x,sources,fs.readFileSync(path.join(root,'d1-staging/app-native/setup-screen.mjs'),'utf8'));
 check(init.screen.includes('data-recovery')&&init.screen.includes('初期残高は0円のみ')&&init.auth.includes('productionOwnerHash'),'dedicated initialization candidate');
 check([c.auth,init.auth].every(s=>s.includes("if(env?.APP_NATIVE_SHARED_ROLE_ENABLED==='true')deny(503,'unavailable');")),"existing production candidate cannot activate shared role");
 check(!init.auth.includes('if(sharedRoleActions.has(path))return await handleSharedRoleBffCandidate'),"initialization dispatch cannot open shared credential endpoints");
 check(c.worker.includes("u.origin!==PRODUCTION_ORIGIN||env.ZS_APP_PRODUCTION_REVISION!==PRODUCTION_REVISION")&&c.worker.split("u.origin!==PRODUCTION_ORIGIN").length===3,"http and cron both fenced");
 check(c.worker.includes("production_not_approved")&&c.worker.includes("PRODUCTION_NOT_APPROVED")&&!c.worker.includes("export async function handleBusinessStage"),"entry points disabled");
 const entry=c.worker.slice(c.worker.lastIndexOf("export default ")).replace("export default ","");
 const closed=vm.runInNewContext("("+entry.trim().replace(/;$/,"")+")",{reply:(status,data)=>({status,data})});
 check(closed.fetch().status===503,"actual closed fetch");
 let scheduledBlocked=false;try{closed.scheduled()}catch(e){scheduledBlocked=e.message==="PRODUCTION_NOT_APPROVED"}
 check(scheduledBlocked,"actual closed cron");
 const db=new DatabaseSync(':memory:');try{
  db.exec(c.marker);
  check(db.prepare("SELECT marker FROM "+spec.markerTable+" WHERE marker=? AND auth_only=1").get(spec.marker)?.marker===spec.marker,"production marker");
  check(!db.prepare("SELECT marker FROM "+spec.markerTable+" WHERE marker=? AND auth_only=1").get(spec.stageMarker),"stage marker rejected");
  let rejected=false;try{db.prepare("INSERT INTO "+spec.markerTable+" VALUES(?,1)").run(spec.stageMarker)}catch{rejected=true}check(rejected,"stage marker constraint");
 }finally{db.close();}
 const stage=new DatabaseSync(':memory:');try{stage.exec(sources.marker);check(!stage.prepare("SELECT marker FROM "+spec.stageTable+" WHERE marker=? AND auth_only=1").get(spec.marker),"production marker rejected by stage");}finally{stage.close();}
 check(c.marker.includes(spec.marker)&&!c.marker.includes(spec.stageMarker),"separate marker");
 check([c.live,c.registration].every(s=>s.includes("location.origin!=="+JSON.stringify(x.origin))),"exact client origin");
 check(!c.auth.includes("STAGE-PROVISION-ADMIN-V1")&&!c.auth.includes("amountYen:1000"),"fictional initializer removed");
 check(c.worker.includes("env=entryReleaseEnvironment(env);")&&c.worker.includes("ENTRY_PAUSED_HTML"),"entry pause retained");
 // Actual empty SQLite database, never remote. Reuse the existing signed
 // collection migration on zero ledger rows; do not import the stage catalog.
 const empty=new DatabaseSync(':memory:');
 try{
  empty.exec('PRAGMA foreign_keys=ON');
  for(const sql of prepareProductionSchema(x,sources,p=>fs.readFileSync(path.join(root,p),'utf8')))empty.exec(sql);
  const signed=require('../scripts/native-signed-collection.cjs');
  const steps=signed.plan(empty.prepare(signed.schemaSql).all(),empty.prepare(signed.triggerSql).all(),empty.prepare(signed.snapshotSql).get().payload);
  empty.exec('BEGIN IMMEDIATE');try{for(const step of steps)empty.prepare(step.sql).all(...step.params);empty.exec('COMMIT');}catch(e){empty.exec('ROLLBACK');throw e;}
  check(signed.schemaState(empty.prepare(signed.schemaSql).all())==='signed',"signed practice-income schema");
  const stage=require('../scripts/app-native-business-stage.cjs');
  const expected=stage.expectedSchema(...Array(15).fill(true));
  const inventory=type=>empty.prepare("SELECT name FROM sqlite_master WHERE type=? AND name NOT LIKE 'sqlite_%' ORDER BY name").all(type).map(r=>r.name);
  const tables=inventory('table');
  assert.deepEqual(tables,expected.tables.map(n=>n===spec.stageTable?spec.markerTable:n).sort());n++;
  const additionalTriggers=['tr_native_receipt_trash_audit_update','tr_native_receipt_trash_audit_delete','tr_native_receipt_trash_pending_delete','tr_native_receipt_trash_pending_reference'];
  assert.deepEqual(inventory('trigger'),[...new Set([...expected.triggers,...additionalTriggers])].sort());n++;
  const allowed=new Set([spec.markerTable,'app_notification_settings','app_smash_ticket_program','app_smash_publication','app_smash_draw_control','app_smash_program_epoch','app_smash_admin_control','app_smash_sample_catalog']);
  for(const table of tables){if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table))throw Error('unexpected table name');const count=empty.prepare('SELECT COUNT(*) AS n FROM '+table).get().n;if(!allowed.has(table))check(count===0,'empty '+table);else check(count>=1,'static seed '+table);}
  check(empty.prepare('PRAGMA foreign_key_check').all().length===0,"foreign keys");
  check(empty.prepare('PRAGMA integrity_check').get().integrity_check==='ok',"integrity");
  check(empty.prepare("SELECT state FROM app_smash_ticket_program").get().state==='inactive',"reward program disabled");
  check(empty.prepare("SELECT state FROM app_smash_draw_control").get().state==='paused',"draw disabled until catalog");
  console.log('Production empty database rehearsal: '+tables.length+' tables; no business rows; signed collection and guard inventory PASS');
  // Use the actual generated BFF, real SQLite guards, and a mocked LINE issuer.
  // The temporary module is not a deployed asset and is removed in finally.
  const generated=path.join(root,'d1-staging/app-native/.production-fixture-'+process.pid+'-'+crypto.randomUUID()+'.mjs');
  const generatedFiles=[generated,generated.replace('.mjs','-init-auth.mjs'),generated.replace('.mjs','-init-screen.mjs'),generated.replace('.mjs','-init-worker.mjs'),generated.replace('.mjs','-tabs.mjs'),generated.replace('.mjs','-menus.mjs'),generated.replace('.mjs','-messaging.mjs')];
  const localize=s=>s.replaceAll('production-rich-menu-tabs.generated.mjs',path.basename(generatedFiles[4])).replaceAll('production-rich-menu.generated.mjs',path.basename(generatedFiles[5])).replaceAll('production-line-messaging.generated.mjs',path.basename(generatedFiles[6]));
  const written=[];
  try{
   for(const [p,source] of [[generated,localize(c.auth)],[generatedFiles[1],localize(init.auth)],[generatedFiles[2],init.screen],[generatedFiles[4],c.tabs],[generatedFiles[5],localize(c.menus)],[generatedFiles[6],localize(c.messaging)],[generatedFiles[3],init.worker.replace('production-initialization-auth.generated.mjs',path.basename(generatedFiles[1])).replace('production-initialization-screen.generated.mjs',path.basename(generatedFiles[2]))]]){fs.writeFileSync(p,source,{flag:'wx'});written.push(p)}
   const moduleUrl=p=>require('node:url').pathToFileURL(p).href;
   n+=await require('./check-app-native-production-full-menu.cjs').verifyFullMenu(x,await import(moduleUrl(generatedFiles[4])),await import(moduleUrl(generatedFiles[5])),await import(moduleUrl(generatedFiles[6])),await import('../d1-staging/app-native/rich-menu-tabs.mjs'));
   const {handleProductionInitialization:gateway,default:gatewayExport}=await import(require('node:url').pathToFileURL(generatedFiles[3]).href);
   const {handleAppNativeBff:handle}=await import(require('node:url').pathToFileURL(generated).href);
   let revokeAfterWrite=false,subject='U'+'a'.repeat(32),nonce,challenge;
   const owner=subject,now=new Date('2026-12-01T12:00:00Z'),origin=x.origin;
   const db={prepare(q){const bound=(...v)=>({isRead:/^SELECT /i.test(q),async first(){return empty.prepare(q).get(...v)||null},async all(){return {success:true,results:empty.prepare(q).all(...v),meta:{rows_read:1,rows_written:0}}},async run(){return {success:true,results:[],meta:{rows_read:1,rows_written:1,changes:Number(empty.prepare(q).run(...v).changes)}}}});return {...bound(),bind:bound}},async batch(items){empty.exec('BEGIN IMMEDIATE');try{const out=[];for(const s of items)out.push(s.isRead?await s.all():await s.run());empty.exec('COMMIT');if(revokeAfterWrite){revokeAfterWrite=false;empty.exec('UPDATE app_auth_sessions SET revoked_at=1 WHERE revoked_at IS NULL')}return out}catch(e){empty.exec('ROLLBACK');throw e}}};
   const sha=async v=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))).toString('hex');
   const key='k'.repeat(48);
   const env={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',APP_NATIVE_BFF_DB:db,APP_NATIVE_BFF_ORIGIN:origin,LINE_LOGIN_CHANNEL_ID:x.loginChannelId,APP_NATIVE_LINE_CHANNEL_SECRET:'fictional-secret-only',APP_NATIVE_AUTH_KEY_HEX:'a'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'b'.repeat(64),APP_NATIVE_SETUP_ENABLED:'true',PHASE39_BOOTSTRAP_KEY:key,PHASE39_BOOTSTRAP_SUB_SHA256:await sha(owner),ZS_APP_PRODUCTION_REVISION:x.revision,ZS_APP_PRODUCTION_SETUP_MODE:'active'};
   const fetchImpl=async(url,o)=>{const v=new URLSearchParams(o.body);if(url.endsWith('/token')){assert.equal(v.get('redirect_uri'),origin+'/d1-app/v1/auth/callback');assert.equal(Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v.get('code_verifier')))).toString('base64url'),challenge);return Response.json({id_token:'fictional.provider.id_token.123456'})}assert.equal(url,'https://api.line.me/oauth2/v2.1/verify');assert.equal(v.get('nonce'),nonce);assert.equal(v.get('client_id'),x.loginChannelId);return Response.json({iss:'https://access.line.me',aud:x.loginChannelId,sub:subject,iat:Math.floor(now.getTime()/1000)-1,exp:Math.floor(now.getTime()/1000)+600,nonce})};
   const req=(p,method='GET',headers={},body)=>new Request(origin+'/d1-app/v1/'+p,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
   const call=(p,method='GET',headers={},body,e=env)=>handle(req(p,method,headers,body),e,{clock:()=>now,fetchImpl});
   let throttleCalls=0;
   const epoch=Math.floor(now.getTime()/1000);
   const initEnv={...env,...fingerprints,ZS_APP_PRODUCTION_INITIALIZATION_ENABLED:'true',ZS_APP_PROD_INIT_FROM:String(epoch-60),ZS_APP_PROD_INIT_UNTIL:String(epoch+600),ZS_APP_PROD_INIT_RATE:{limit:async({key})=>{check(key==='production-initialization','fixed throttle key');throttleCalls++;return {success:true}}}};
   check(initEnv.PHASE39_BOOTSTRAP_SUB_SHA256===await sha(owner)&&!Object.hasOwn(initEnv,'ZS_APP_PROD_ACCESS_EMAIL_SHA256'),'exact owner fingerprints');
   const options={clock:()=>now,fetchImpl};
   const gatewayCall=(p,method='GET',headers={},body,e=initEnv)=>gateway(req(p,method,headers,body),e,options);
   const pageCall=(p,e=initEnv,opts=options)=>gateway(new Request(origin+p),e,opts);
   let forbiddenDbCalls=0;
   const blockedDb={prepare(){forbiddenDbCalls++;throw Error('DB must not be touched')},batch(){forbiddenDbCalls++;throw Error('DB must not be touched')}};
   const deniedEnv={...initEnv,APP_NATIVE_BFF_DB:blockedDb};
   for(const patch of [{ZS_APP_PROD_INIT_FROM:undefined},{ZS_APP_PROD_INIT_FROM:String(epoch+1)},{ZS_APP_PROD_INIT_UNTIL:String(epoch)},{ZS_APP_PROD_INIT_UNTIL:String(epoch+1801)},{PHASE39_BOOTSTRAP_SUB_SHA256:''},{PHASE39_BOOTSTRAP_KEY:undefined},{ZS_APP_PROD_INIT_RATE:undefined}])check((await pageCall('/d1-app/v1/auth/start',{...deniedEnv,...patch})).status===503,'invalid perimeter fails closed');
   check((await gateway(new Request(origin+'/d1-app/v1/auth/start',{headers:{'x-setup-authorization':key}}),deniedEnv,options)).status===403,'client bootstrap header rejected before D1');
   for(const p of ['/d1-app/v1/line/webhook','/d1-app/liff/','/d1-app/v1/auth/start?bad=1'])check((await pageCall(p,deniedEnv)).status===404,'noninitialization routes before D1');
   check((await pageCall('/d1-app/v1/auth/start',{...deniedEnv,ZS_APP_PROD_INIT_RATE:{limit:async()=>({success:false})}})).status===429,'local rate limit before D1');
   for(const rate of [{limit:async()=>({})},{limit:async()=>{throw Error('unknown')}}])check((await pageCall('/d1-app/v1/auth/start',{...deniedEnv,ZS_APP_PROD_INIT_RATE:rate})).status===503,'rate unavailable before D1');
   check(forbiddenDbCalls===0&&throttleCalls===0,'no D1 or normal throttle on invalid window, config or route');
   check((await pageCall('/d1-app/',env)).status===503,'initialization default closed');
   check((await pageCall('/d1-app/')).status===200,'dedicated landing without Access or extra user authentication');
   const activePage=await pageCall('/d1-app/setup/');const activeHtml=await activePage.text();check(activePage.status===200&&!/id="key"|keyLabel|初期設定許可コード|x-setup-authorization/.test(activeHtml),'no browser bootstrap key input or header');
   const setupPage=await pageCall('/d1-app/setup/',{...initEnv,ZS_APP_PRODUCTION_SETUP_MODE:'recovery'});
   const recoveryHtml=await setupPage.text();check(setupPage.status===200&&recoveryHtml.includes('data-recovery="true"')&&recoveryHtml.includes('初期残高は0円のみ'),'recovery screen and explicit zero');
   for(const p of ['/d1-app/liff/','/d1-app/live.html','/d1-app/v1/schedule/list','/d1-app/v1/auth/liff/challenge','/d1-app/v1/tournament-entry/lookup','/d1-app/v1/line/webhook','/d1-app/setup/?x=1'])check((await pageCall(p)).status===404,'route refused '+p);
   check((await pageCall('/d1-app/',{...initEnv,APP_NATIVE_MEMBER_ENABLED:'true'})).status===503,'business flag refused');
   check((await pageCall('/d1-app/',{...initEnv,ZS_APP_STAGE_AUTH_ONLY:'true'})).status===503,'stage flag refused');
   check((await pageCall('/d1-app/',deniedEnv)).status===200,'anonymous HTML has no D1 access');
   check((await pageCall('/d1-app/setup/',deniedEnv)).status===200,'anonymous setup HTML has no D1 access');
   check((await pageCall('/d1-app/v1/auth/start',deniedEnv)).status===303,'anonymous OIDC start has no D1 access');
   check(forbiddenDbCalls===0,'no anonymous D1 access');
   check((await pageCall('/d1-app/',{...initEnv,ZS_APP_PRODUCTION_REVISION:'f'.repeat(40)})).status===503,'wrong revision refused');
   check((await gateway(new Request('https://wrong.example/d1-app/'),initEnv,{clock:()=>now,fetchImpl})).status===503,'wrong origin refused');
   check(throttleCalls>0,'allowed requests use throttle');
   assert.throws(()=>gatewayExport.scheduled(),/NO_CRON/);n++;
   const cookie=(r,name)=>r.headers.getSetCookie().find(x=>x.startsWith(name+'=')).split(';')[0];
   async function login(who,doCall=call,expectedCallback=303){subject=who;const start=await doCall('auth/start');assert.equal(start.status,303);const u=new URL(start.headers.get('location'));nonce=u.searchParams.get('nonce');challenge=u.searchParams.get('code_challenge');const browser=cookie(start,'__Host-zs_app_browser');const attempt=start.headers.getSetCookie().find(x=>x.startsWith('__Host-zs_prod_oidc_attempt='))?.split(';')[0];const end=await doCall('auth/callback?code=fictional-code-123456&state='+u.searchParams.get('state'),'GET',{cookie:browser+(attempt?'; '+attempt:'')});assert.equal(end.status,expectedCallback);if(expectedCallback!==303)return;const h={cookie:browser+'; '+cookie(end,'__Host-zs_app_session'),'x-zs-request':'1','sec-fetch-site':'same-origin',origin,'content-type':'application/json'};const s=await doCall('auth/session','GET',h);assert.equal(s.status,200);return {...h,'x-csrf-token':(await s.json()).data.csrfToken,'x-setup-authorization':key}}
   const outsider=await login('U'+'b'.repeat(32));
   const authCounts=()=>['app_auth_browsers','app_auth_attempts','app_auth_sessions','app_auth_audit'].map(table=>empty.prepare('SELECT COUNT(*) AS n FROM '+table).get().n);
   const beforeOutsider=authCounts();await login('U'+'b'.repeat(32),gatewayCall,403);n++;
   check(JSON.stringify(authCounts())===JSON.stringify(beforeOutsider),'stranger verified by LINE creates no D1 auth rows');
   const anonStart=await gatewayCall('auth/start');const anonUrl=new URL(anonStart.headers.get('location'));const anonBrowser=cookie(anonStart,'__Host-zs_app_browser'),anonAttempt=cookie(anonStart,'__Host-zs_prod_oidc_attempt');
   const badCallback='auth/callback?code=fixture-code&state='+anonUrl.searchParams.get('state');
   check((await gatewayCall(badCallback,'GET',{cookie:anonBrowser},undefined,deniedEnv)).status===401,'missing encrypted attempt fails before D1');
   check((await gatewayCall(badCallback,'GET',{cookie:anonBrowser+'; '+anonAttempt+'x'},undefined,deniedEnv)).status===401,'tampered attempt fails before D1');
   check((await gatewayCall('auth/session','GET',{cookie:anonBrowser+'; __Host-zs_app_session='+'x'.repeat(43),'x-zs-request':'1'},undefined,deniedEnv)).status===403,'forged session fails before D1');
   check(forbiddenDbCalls===0,'invalid callback or forged cookie has no D1 access');
   const withoutKey=(p,method='GET',headers={},body,e=initEnv)=>{const h={...headers};delete h['x-setup-authorization'];return gatewayCall(p,method,h,body,e)};
   check((await withoutKey('setup/status','GET',{})).status===403,'anonymous setup API rejected');
   check((await gatewayCall('auth/session','GET',outsider)).status===403,'existing nonowner session refused');
   const h=await login(owner,gatewayCall);
   check((await gatewayCall('auth/session','GET',h,undefined,{...initEnv,APP_NATIVE_BFF_DB:{prepare:()=>({bind:()=>({first:async()=>({marker:spec.stageMarker})})}),batch:async()=>[]}})).status===403,'client bootstrap header remains refused');
   const noBootstrap={...h};delete noBootstrap['x-setup-authorization'];
   let wrongMarkerCalls=0;const wrongMarkerDb={prepare(q){wrongMarkerCalls++;return {bind:()=>({all:async()=>({success:true,results:q.includes('pragma_table_list')?[]:[{marker:spec.stageMarker}],meta:{rows_read:1,rows_written:0}})})}},batch(){throw Error('no write')}};
   check((await gatewayCall('auth/session','GET',noBootstrap,undefined,{...initEnv,APP_NATIVE_BFF_DB:wrongMarkerDb})).status===503&&wrongMarkerCalls===2,'wrong D1 marker fails for authenticated owner');
   // Synthetic meta only: SQLite proves semantics, not Cloudflare billing.
   let metricCalls=0;
   for(const meta of [{}, {rows_read:257,rows_written:0},{rows_read:1,rows_written:1}]){
    const metricDb={prepare(){return {bind:()=>({all:async()=>{metricCalls++;return {success:true,results:[],meta}}})}},batch(){throw Error('must stop before writes')}};
    const before=metricCalls;
    check((await gatewayCall('auth/session','GET',noBootstrap,undefined,{...initEnv,APP_NATIVE_BFF_DB:metricDb})).status===503&&metricCalls===before+1,'missing/oversize/unexpected write metrics stop before next query');
   }
   {
   const budget=require('../scripts/app-native-production-init-budget.cjs'),planned=budget.plannedInitialBudget();
   check(planned.reads===35328&&planned.writes===1152&&planned.workerRequests===226,'initial planned allocations including one recovery and five inspections');
   check(planned.readMargin===14672&&planned.writeMargin===848&&planned.workerMargin===774&&!planned.accountQuotaVerified&&!planned.globalCapVerified&&!planned.deploymentAllowed,'plan cannot authorize deployment');
   check(activeHtml.includes('data-budget-day="2026-12-01"')&&activeHtml.includes('reserveProductionRead(path)')&&activeHtml.includes('navigator.locks.request'),'production screen carries day-scoped read journal');
   const vm=require('node:vm'),store=new Map(),localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},document={body:{dataset:{budgetDay:'2026-12-01'}}},navigator={locks:{request:async(k,o,fn)=>{assert.equal(o.mode,'exclusive');return fn()}}};
   const reserve=vm.runInNewContext(budget.browserReadJournalSource()+'\nreserveProductionRead',{localStorage,document,navigator});
   for(let i=0;i<24;i++)await reserve('setup/status');
   await assert.rejects(()=>reserve('setup/status'),/production_budget/);n++;
   const reloaded=vm.runInNewContext(budget.browserReadJournalSource()+'\nreserveProductionRead',{localStorage,document,navigator});
   await assert.rejects(()=>reloaded('setup/status'),/production_budget/);n++;
   await reloaded('setup/lookup');await reloaded('setup/admin');
   const keyBudget='zs-prod-init-read-budget-v1:2026-12-01';
   check(JSON.parse(store.get(keyBudget))['setup/status']===24&&JSON.parse(store.get(keyBudget))['setup/lookup']===1&&!Object.hasOwn(JSON.parse(store.get(keyBudget)),'setup/admin'),'read attempts retained; write journal remains separate');
   store.set(keyBudget,'invalid');await assert.rejects(()=>reserve('auth/session'),/production_budget/);n++;
   const noLock=vm.runInNewContext(budget.browserReadJournalSource()+'\nreserveProductionRead',{localStorage,document,navigator:{}});
   await assert.rejects(()=>noLock('auth/session'),/production_budget/);n++;
   }
   const admin={operationId:'PROD-FIXTURE-ADMIN-01',expectedGeneration:0,displayName:'架空管理者',nameKana:'カクウ'};
   const opening={operationId:'PROD-FIXTURE-OPENING-01',expectedGeneration:1,openingDate:'2026-12-01',amountYen:0};
   check((await call('setup/admin','POST',h,admin,{...env,ZS_APP_PRODUCTION_SETUP_MODE:undefined})).status===404,'default-off setup');
   check((await call('setup/admin','POST',outsider,admin)).status===403,'outsider refused');
   check((await call('setup/admin','POST',{...h,'x-setup-authorization':'x'.repeat(48)},admin)).status===403,'wrong bootstrap key');
   check((await call('setup/admin','POST',h,admin,{...env,LINE_LOGIN_CHANNEL_ID:'2012771887'})).status===503,'stage channel refused');
   check((await call('setup/admin','POST',h,admin,{...env,ZS_APP_PRODUCTION_REVISION:'f'.repeat(40)})).status===503,'wrong revision refused');
   check(empty.prepare('SELECT COUNT(*) AS n FROM members').get().n===0,'no writes on rejection');
   check((await gatewayCall('setup/admin','POST',h,admin)).status===403,'client-supplied bootstrap header refused');
   check((await withoutKey('setup/admin','POST',outsider,admin)).status===403,'outsider even without extra key refused');
   check((await withoutKey('setup/admin','POST',{...h,'x-csrf-token':'wrong'},admin)).status===403,'CSRF remains mandatory');
   check((await withoutKey('setup/status','GET',h)).status===200,'owner status without user-entered key');
   check((await withoutKey('setup/admin','POST',h,admin)).status===201,'owner initial registration without user-entered key');
   check((await call('setup/admin','POST',h,admin)).status===200,'idempotent admin receipt');
   check((await call('setup/admin','POST',h,{...admin,operationId:'PROD-FIXTURE-ADMIN-02'})).status===409,'second admin refused');
   for(const amountYen of [1000,1,-1,null,'0'])check((await call('setup/opening','POST',h,{...opening,amountYen})).status===400,'nonzero or invalid amount rejected');
   check((await call('setup/opening','POST',outsider,opening)).status===403,'outsider opening refused');
   check(empty.prepare('SELECT COUNT(*) AS n FROM ledger_rows').get().n===0,'no opening on rejection');
   revokeAfterWrite=true;
   const unknown=await withoutKey('setup/opening','POST',h,opening);check(unknown.status===503&&(await unknown.json()).error==='result_unknown','lost session after commit');
   const recovered=await login(owner,gatewayCall),recovery={...initEnv,ZS_APP_PRODUCTION_SETUP_MODE:'recovery'};
   const lookup=await withoutKey('setup/lookup','POST',recovered,{operation:'setup.opening',operationId:opening.operationId},recovery);
   check(lookup.status===200&&(await lookup.json()).data.response.amountYen===0,'read-only recovery');
   check((await withoutKey('setup/opening','POST',recovered,opening,recovery)).status===404,'gateway recovery forbids writes');
   const outsiderRelogin=await login('U'+'b'.repeat(32));
   check((await call('setup/lookup','POST',outsiderRelogin,{operation:'setup.opening',operationId:opening.operationId},recovery)).status===403,'foreign receipt denied');
   check((await withoutKey('setup/status','GET',recovered,undefined,{...initEnv,ZS_APP_PROD_INIT_UNTIL:String(epoch)})).status===503,'expired window denies existing owner session');
   check(empty.prepare('SELECT COUNT(*) AS n FROM members WHERE active=1 AND is_admin=1').get().n===1,'one admin');
   check(empty.prepare('SELECT COUNT(*) AS n FROM ledger_rows WHERE kind=\'opening\' AND balance_yen=0 AND status=\'confirmed\'').get().n===1,'one zero opening');
   check(empty.prepare('SELECT COUNT(*) AS n FROM ledger_rows').get().n===1&&empty.prepare('SELECT COUNT(*) AS n FROM practices').get().n===0,'empty practice master');
   check(empty.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation IN ('setup.admin','setup.opening')").get().n===2,'two setup audit receipts');
   // State replay: even an intentionally permissive mock provider cannot
   // duplicate the already committed browser/state/session/audit transaction.
   subject=owner;const repeatStart=await gatewayCall('auth/start'),repeatUrl=new URL(repeatStart.headers.get('location'));
   nonce=repeatUrl.searchParams.get('nonce');challenge=repeatUrl.searchParams.get('code_challenge');
   const repeatHeaders={cookie:cookie(repeatStart,'__Host-zs_app_browser')+'; '+cookie(repeatStart,'__Host-zs_prod_oidc_attempt')};
   const repeatPath='auth/callback?code=fixture-code&state='+repeatUrl.searchParams.get('state');
   check((await gatewayCall(repeatPath,'GET',repeatHeaders)).status===303,'owner callback once');
   const committedCounts=authCounts();
   check((await gatewayCall(repeatPath,'GET',repeatHeaders)).status===503&&JSON.stringify(authCounts())===JSON.stringify(committedCounts),'replayed callback leaves no additional rows');
   while(authCounts()[2]<8)await login(owner,gatewayCall);
   const capCounts=authCounts();
   await login(owner,gatewayCall,503);n++;
   check(JSON.stringify(authCounts())===JSON.stringify(capCounts),'global initial auth record cap rolls back');
   // Reserve, never elevate, only the confirmed initial owner with a recent
   // LIFF proof. Synthetic rows here are not production authentication.
   const memberId=empty.prepare('SELECT member_id FROM members WHERE active=1 AND is_admin=1').get().member_id;
   const proof={subject:owner,ownerHash:await sha(owner),memberId,sessionHash:'c'.repeat(64),browserHash:'d'.repeat(64),now:Math.floor(now.getTime()/1000)};
   const reserve=initialDeveloperPlan(proof);
   function reserveTx(plan){empty.exec('BEGIN IMMEDIATE');try{for(const p of plan)empty.prepare(p.sql).all(...p.params);empty.exec('COMMIT')}catch(e){empty.exec('ROLLBACK');throw e}}
   assert.throws(()=>reserveTx(reserve));n++;
   rejects(()=>initialDeveloperPlan({...proof,subject:'U'+'b'.repeat(32)}),'other owner refused');
   empty.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(proof.browserHash,proof.now+600);
   empty.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at,claimed_at,completed_at) VALUES(?,?,?,?,?)').run('e'.repeat(64),proof.browserHash,proof.now+600,proof.now-400,proof.now-399);
   empty.prepare('INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?,?)').run(proof.sessionHash,'e'.repeat(64),proof.browserHash,'f'.repeat(64),'fixture-only','a'.repeat(64),proof.now+600,memberId);
   assert.throws(()=>reserveTx(reserve));n++;
   empty.prepare('UPDATE app_liff_challenges SET completed_at=? WHERE challenge_hash=?').run(proof.now-1,'e'.repeat(64));
   reserveTx(reserve);
   const pending=empty.prepare('SELECT member_id,phrase_hash,elevated,role_version FROM app_developer_accounts').all();
   check(pending.length===1&&pending[0].member_id===memberId&&pending[0].phrase_hash===null&&pending[0].elevated===0&&pending[0].role_version===0,'one pending developer without privilege elevation');
   assert.throws(()=>reserveTx(reserve));n++;
   check(empty.prepare('PRAGMA foreign_key_check').all().length===0,'post-setup foreign keys');
   console.log('Production initial setup rehearsal: mocked OIDC, one admin, explicit zero, denied stage/stranger/nonzero, unknown receipt recovery, PASS');
  }finally{for(const p of written.reverse())fs.unlinkSync(p);}
 }finally{empty.close();}
 rejects(()=>prepareProductionSources(x,{...sources,worker:sources.worker.replace("const MARK=","const OTHER=")}),"changed marker anchor");
 rejects(()=>prepareProductionSources(x,{...sources,live:sources.live.replace("location.hostname.startsWith","location.hostname.includes")}),"changed client anchor");
 rejects(()=>prepareProductionSources(x,{...sources,auth:sources.auth.replace("amountYen:1000","amountYen:999")}),"changed fixture");
 rejects(()=>prepareProductionSources(x,{...sources,marker:sources.marker+"\n"+spec.stageMarker}),"extra stage marker");
 rejects(()=>prepareProductionSources(x,{...sources,tabs:sources.tabs.replace("version=7","version=9")}),"menu source drift rejected");
 rejects(()=>prepareProductionSources(x,{...sources,messaging:sources.messaging.replace("2012771887-50YzlwL5","unexpected")}),"messaging source drift rejected");
 return n;
}
runTests(assert.ok,sources).then(n=>console.log('Production offline target/source preparation: '+n+' checks PASS')).catch(e=>{console.error(e);process.exitCode=1});
