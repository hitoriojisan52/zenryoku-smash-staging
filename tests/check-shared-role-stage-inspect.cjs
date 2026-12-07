'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const d=require('../scripts/app-native-business-stage.cjs'),m=require('../scripts/app-native-messaging-deploy.cjs');
const {stageReference,inventorySql}=require('../scripts/shared-role-stage-package.cjs');
const {runInspect,MODE,readySql}=require('../scripts/shared-role-stage-inspect.cjs');
const {planStageBindings,uploadMetadata,verifySharedBindingSurface,prepareVersionRequest,verifyPreparedVersion}=require('../scripts/shared-role-stage-bindings.cjs');
const {assetConfig}=require('../scripts/native-receipt-pdf-assets.cjs');
const root=path.resolve(__dirname,'..'),now=Date.parse('2026-12-06T06:00:00.000Z'),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',version='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',deployment='cccccccc-cccc-cccc-cccc-cccccccccccc';
const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:'a'.repeat(40),GITHUB_RUN_ID:'123',GH_TOKEN:'g'.repeat(43),ZS_SHARED_ROLE_INSPECT_REQUEST:'SR-20261206-GEN163-001',ZS_APP_STAGE_MODE:MODE,ZS_APP_STAGE_ACCOUNT_ID:'a'.repeat(32),ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_ORIGIN:'https://zenryoku-smash-app-native-business-stage.fixture.workers.dev',ZS_APP_STAGE_LINE_CHANNEL_ID:'2012771887',ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(43),ZS_APP_STAGE_D1_TOKEN:'d'.repeat(43),ZS_APP_STAGE_ANALYTICS_TOKEN:'q'.repeat(43),ZS_APP_STAGE_LINE_SECRET:'a'.repeat(32),ZS_APP_STAGE_KEY_SEED:'s'.repeat(64),ZS_APP_STAGE_SETUP_APPROVAL:'a'.repeat(64)+':'+('0123456789abcdef'.repeat(4)),ZS_APP_STAGE_MESSAGING_CHANNEL_ID:'2012782629',ZS_APP_STAGE_MESSAGING_SECRET:'b'.repeat(32),ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved'};
const c=d.readConfig(env),approval=d.parseSetupApproval(env.ZS_APP_STAGE_SETUP_APPROVAL),liff='2012771887-50YzlwL5',receipt='https://script.google.com/macros/s/'+'A'.repeat(50)+'/exec';
const bindings=d.metadata(c).bindings.concat(d.setupBindings(approval),d.liffBindings(c,liff),d.scheduleBindings(),d.memberBindings(),d.guestBindings(),d.receiptBindings(c,receipt),d.longBindings(),d.developerBindings(),d.pinBindings(),d.masterBindings(),m.bindings(c,'U'+'f'.repeat(32))).map(x=>x.type==='secret_text'?{name:x.name,type:x.type}:x);
const settings={bindings},secrets=bindings.filter(x=>x.type==='secret_text'),workerId='e'.repeat(32),workerRow={id:workerId,name:d.NAME,subdomain:{url:c.origin,enabled:true,previews_enabled:false},observability:{enabled:false},references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]}};
(async()=>{
 const plan=planStageBindings(c,{settings,secrets,cron:[d.CRON]},approval,version,env.GITHUB_SHA,workerId);
 const pdf={jwt:'aaa.bbb.ccc',config:assetConfig},upload=uploadMetadata(c,plan,pdf),out=upload.metadata;
 assert.equal(upload.deploymentAllowed,false);assert.equal(upload.query,'deploy=false');assert.equal(upload.apiContract,'exact-version-json-only');assert.equal(upload.path,'/accounts/'+c.account+'/workers/workers/'+workerId+'/versions');assert.deepEqual(upload.requiredObservability,{enabled:false});assert.equal(out.observability,undefined);assert.equal(out.keep_bindings,undefined);assert.equal(out.keep_assets,undefined);const {_headers,...jsonConfig}=assetConfig;assert.deepEqual(out.assets,{jwt:pdf.jwt,config:jsonConfig});assert.deepEqual(upload.headersModule,{name:'_headers',content_type:'text/plain',content_base64:Buffer.from(_headers).toString('base64')});assert.deepEqual(out.bindings.filter(x=>x.type==='d1'),[{name:'APP_NATIVE_BFF_DB',type:'d1',database_id:c.id}]);assert.deepEqual(out.migrations,{new_tag:'shared-role-sqlite-v1',new_sqlite_classes:['SharedCredentialObjectCandidate']});
 assert.ok(out.bindings.filter(x=>x.type==='inherit').every(x=>x.version_id===version&&!Object.hasOwn(x,'text')));assert.equal(out.bindings.filter(x=>x.type==='inherit').length,secrets.length);
 const newSecrets=out.bindings.filter(x=>x.type==='secret_text');assert.equal(newSecrets.length,2);assert.notEqual(newSecrets[0].text,newSecrets[1].text);assert.ok(newSecrets.every(x=>/^[a-f0-9]{64}$/.test(x.text)));assert.ok(!JSON.stringify(plan).includes(newSecrets[0].text));
 assert.deepEqual(uploadMetadata(c,plan,pdf),upload);assert.throws(()=>uploadMetadata(c,{...plan,workerId:'f'.repeat(32)},pdf),/PLAN/);assert.throws(()=>planStageBindings(c,{settings,secrets,cron:[d.CRON]},approval,version,env.GITHUB_SHA,d.NAME),/TARGET_VERSION/);assert.throws(()=>uploadMetadata(c,{...plan,preserved:plan.preserved.slice(1)},pdf),/PLAN/);assert.throws(()=>uploadMetadata(c,plan,{...pdf,config:{}}),/PDF_ASSETS/);
 const badAdded=plan.added.map(x=>x.name==='APP_NATIVE_SHARED_ROLE_ENABLED'?{...x,text:'false'}:x),badExpected=[...plan.preserved,...badAdded].sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0),forged={...plan,added:badAdded,expected:badExpected,digest:require('node:crypto').createHash('sha256').update(JSON.stringify({workerId:plan.workerId,originalVersion:plan.originalVersion,revision:plan.revision,before:plan.before,expected:badExpected})).digest('hex')};assert.throws(()=>uploadMetadata(c,forged,pdf),/PLAN_SHAPE/);
 const source='export class SharedCredentialObjectCandidate{}; const ZS_APP_STAGE_SHARED_ROLE_REVISION="'+plan.revision+'"; export default {};',bundle={source,bytes:Buffer.byteLength(source),digest:require('node:crypto').createHash('sha256').update(source).digest('hex'),revision:plan.revision,releaseAllowed:false,deploymentAllowed:false,config:{name:d.NAME,workers_dev:false,preview_urls:false,compatibility_date:'2026-11-24',observability:{enabled:false},migrations:[{tag:'shared-role-sqlite-v1',new_sqlite_classes:['SharedCredentialObjectCandidate']}],durable_objects:{bindings:[{name:'SHARED_CREDENTIAL_OBJECT',class_name:'SharedCredentialObjectCandidate'}]}}};
 const req=prepareVersionRequest(c,plan,pdf,bundle),body=JSON.parse(req.body);
 assert.equal(req.url,'https://api.cloudflare.com/client/v4'+upload.path+'?deploy=false');assert.equal(req.method,'POST');assert.equal(req.deploymentAllowed,false);assert.equal(body.modules.length,2);assert.equal(Buffer.from(body.modules[0].content_base64,'base64').toString(),source);assert.deepEqual(body.modules[1],upload.headersModule);assert.ok(!JSON.stringify(req.expected).includes(newSecrets[0].text));
 for(const altered of [{...bundle,digest:'b'.repeat(64)},{...bundle,revision:'b'.repeat(40)},{...bundle,config:{...bundle.config,preview_urls:true}},{...bundle,releaseAllowed:true}])assert.throws(()=>prepareVersionRequest(c,plan,pdf,altered),/BUNDLE/);
 const newVersion='dddddddd-dddd-dddd-dddd-dddddddddddd',detail={id:newVersion,main_module:body.main_module,compatibility_date:body.compatibility_date,modules:body.modules,assets:{config:jsonConfig},migrations:body.migrations,urls:[],bindings:plan.expected};
 assert.throws(()=>verifyPreparedVersion(plan,{...req.expected,workerId:'f'.repeat(32)},newVersion,detail),/VERSION_READBACK/);assert.deepEqual(verifyPreparedVersion(plan,req.expected,newVersion,detail),{version:newVersion,artifactMatched:true,bindingNamesMatched:true,secretValuesVerified:false,drainProven:false,activationAllowed:false});
 for(const altered of [{...detail,id:version},{...detail,modules:detail.modules.slice(1)},{...detail,assets:{config:{...jsonConfig,run_worker_first:true}}},{...detail,migration_tag:'old'},{...detail,urls:['https://old.example.invalid']},{...detail,bindings:detail.bindings.slice(1)},{...detail,bindings:detail.bindings.map(x=>x.type==='durable_object_namespace'?{...x,namespace_id:'a'.repeat(32)}:x)}])assert.throws(()=>verifyPreparedVersion(plan,req.expected,newVersion,altered),/VERSION_|MODULE_/);
 const namespace='a'.repeat(32),actual=plan.expected.map(x=>x.type==='durable_object_namespace'?{...x,namespace_id:namespace}:x),surface={settings:{bindings:actual},secrets:actual.filter(x=>x.type==='secret_text')};
 assert.equal(verifySharedBindingSurface(plan,surface,namespace).matched,true);assert.equal(verifySharedBindingSurface(plan,surface,namespace).activationAllowed,false);assert.throws(()=>verifySharedBindingSurface(plan,surface,'b'.repeat(32)),/NAMESPACE/);
 for(const rows of [actual.slice(1),[...actual,{name:'APP_NATIVE_DEVELOPER_PIN_ENABLED',type:'plain_text',text:'true'}],actual.map(x=>x.type==='d1'?{...x,id:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'}:x),actual.map(x=>x.type==='durable_object_namespace'?{...x,script_name:'production'}:x)])assert.throws(()=>verifySharedBindingSurface(plan,{...surface,settings:{bindings:rows}}));
 assert.throws(()=>verifySharedBindingSurface(plan,{...surface,secrets:surface.secrets.slice(1)}),/SECRET_NAMES/);
 const db=await stageReference(root,{entry:true});const inventory=db.prepare(inventorySql).all();db.close();
 const counts={stage:1,ready:1,legacy:3,pending:0,locked:0};
 const ok=result=>Response.json({success:true,result});
 const mock=(opts={})=>{let calls=[],reads=0,deploys=0,workerReads=0,namespaceReads=0,main=0,logs=[];
 const fetcher=async(url,o)=>{calls.push({url,method:o.method});assert.equal(o.redirect,'manual');
  if(url.startsWith('https://api.github.com/')){
   assert.equal(o.method,'GET');assert.equal(o.headers.authorization,'Bearer '+env.GH_TOKEN);
   const run={id:123,run_number:12,workflow_id:7,path:'.github/workflows/app-native-business-stage.yml',repository:{full_name:env.GITHUB_REPOSITORY},head_branch:'main',head_sha:env.GITHUB_SHA,display_title:'Shared role inspect '+env.ZS_SHARED_ROLE_INSPECT_REQUEST,run_attempt:1,event:'workflow_dispatch',status:'in_progress',conclusion:null,created_at:'2026-12-06T05:59:00Z'};
   if(url.endsWith('/runs/123'))return Response.json(opts.badRun?{...run,run_attempt:2}:run);
   const rs=[run,...(opts.duplicate?[{...run,id:122,run_number:11,status:'completed'}]:[]),...(opts.busy?[{...run,id:121,run_number:10,display_title:'Other operation',status:'in_progress'}]:[])];
   return Response.json({total_count:rs.length,workflow_runs:rs});
  }
  if(url.endsWith('/graphql')){assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_STAGE_ANALYTICS_TOKEN);return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:opts.noData?[]:[{dimensions:{date:'2026-12-06'},sum:{rowsRead:opts.over?3500000:1000,rowsWritten:10}}]}]}}});}
  if(url.endsWith('/query')){reads++;assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_STAGE_D1_TOKEN);assert.deepEqual(JSON.parse(o.body),{batch:[{sql:inventorySql,params:[]},{sql:readySql,params:[]}]});if(opts.readFailure)throw Error('connection closed');
   return ok([{success:true,results:opts.tamper?inventory.slice(1):inventory,meta:{rows_read:inventory.length,rows_written:0}},{success:true,results:[{...counts,...opts.counts}],meta:{rows_read:5,rows_written:opts.writes?1:0}}]);}
  assert.equal(o.method,'GET');
  if(url.endsWith('/d1/database/'+id))return ok({name:opts.wrongDb?'production':d.DBNAME,uuid:id});
  if(url.endsWith('/workers/workers/'+d.NAME)){
   workerReads++;assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_STAGE_WORKER_TOKEN);
   if(opts.workerTransport)throw Error('connection closed');
   if(opts.workerProviderStop)throw Error('SHARED_INSPECT_PROVIDER_STOP');
   if(opts.workerHttp)return new Response('not returned',{status:opts.workerHttp});
   if(opts.workerBadJson)return new Response('not json');
   if(opts.workerRetryAfter)return new Response('{}',{headers:{'retry-after':'60'}});
   const row={...workerRow,...opts.workerPatch,...(opts.workerChanged&&workerReads>1?{id:'f'.repeat(32)}:{})};
   if(opts.workerOptionalUrl){row.subdomain={...row.subdomain};delete row.subdomain.url;}
   return Response.json({success:!opts.workerEnvelopeFailure,result:opts.workerArray?[row]:row,errors:opts.workerErrors});
  }
  if(url.endsWith('/workers/subdomain')&&!url.includes('/scripts/')){
   assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_STAGE_WORKER_TOKEN);
   if(opts.originHttp)return new Response('{}',{status:opts.originHttp});
   return Response.json({success:true,result:{subdomain:opts.originWrong?'wrong':'fixture'},errors:opts.originErrors});
  }
  if(url.endsWith('/workers/workers/'+workerId+'/versions/'+version)){assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_STAGE_WORKER_TOKEN);return ok({id:version,bindings,urls:[],...opts.versionPatch});}
  if(url.endsWith('/workers/durable_objects/namespaces?page=1&per_page=100')){
   namespaceReads++;assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_STAGE_WORKER_TOKEN);
   const rows=opts.namespaceExisting||opts.namespaceLate&&namespaceReads>1?[{id:'fictional-namespace',script:d.NAME,class:'SharedCredentialObjectCandidate'}]:opts.unrelatedNamespace?[{id:'fictional-other',script:'other-worker',class:'OtherClass'}]:[];
   const info={page:1,per_page:100,count:rows.length,total_count:rows.length,total_pages:opts.namespacePartial?2:rows.length?1:0,...opts.namespaceInfoPatch};
   if(opts.namespaceOptionalPages)delete info.total_pages;
   if(opts.namespaceMissingTotal)delete info.total_count;
   return Response.json({success:true,result:rows,result_info:info,errors:opts.namespaceErrors});
  }
  if(url.endsWith('/settings'))return ok(opts.settings||settings);
  if(url.endsWith('/secrets'))return ok(secrets);
  if(url.endsWith('/schedules'))return ok({schedules:[{cron:d.CRON}]});
  if(url.endsWith('/subdomain'))return ok({enabled:true,previews_enabled:false});
  if(url.includes('/workers/domains?'))throw Error('UNNECESSARY_DOMAIN_LIST');
  if(url.endsWith('/workers/scripts')){
   assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_STAGE_WORKER_TOKEN);
   if(opts.routeProviderStop)throw Error('SHARED_INSPECT_PROVIDER_STOP');
   if(opts.routeHttp)return new Response('{}',{status:opts.routeHttp});
   if(opts.routeRetryAfter)return new Response('{}',{headers:{'retry-after':'60'}});
   const routeRow={id:d.NAME,tag:workerId,routes:[],...opts.routePatch};
   return Response.json({success:true,result:opts.routeDuplicate?[routeRow,routeRow]:[routeRow],errors:opts.routeErrors});
  }
  if(url.endsWith('/deployments')){deploys++;return ok({deployments:[{id:deployment,versions:[{version_id:opts.changed&&deploys>1?id:version,percentage:100}]}]});}
  throw Error('unexpected request');
 };
 return {fetcher,clock:()=>now,assertMain:()=>{main++;if(opts.stale&&main>1)throw Error('MAIN_CHANGED')},log:s=>logs.push(s),calls,logs,reads:()=>reads};
 };
 let f=mock();const result=await runInspect(env,MODE,f);assert.equal(result.deploymentAllowed,false);assert.equal(result.closureVerified,false);assert.equal(result.bindingPlanDigest,plan.digest);assert.equal(result.workerIdentityDigest,require('node:crypto').createHash('sha256').update(workerId).digest('hex'));assert.equal(result.versionUrlsEnabled,false);assert.equal(result.observabilityEnabled,false);assert.deepEqual(result.legacyDo,{activeVersion:version,namespaceAbsent:true,migrationAbsent:true,versionUrlCount:0,drainProven:false});assert.deepEqual(result.referenceCounts,{dispatch_namespace_outbounds:0,domains:0,durable_objects:0,queues:0,workers:0});assert.equal(result.preservedBindings,plan.preserved.length);assert.equal(result.addedBindings,plan.added.length);assert.equal(result.legacyAccounts,3);assert.equal(result.entry,true);assert.equal(f.reads(),1);assert.equal(f.logs.length,1);const positions=f.calls.map(x=>x.url.split('/').pop());assert.ok(positions.indexOf('deployments')<positions.indexOf('settings'));assert.ok(positions.lastIndexOf('deployments')>positions.indexOf('query'));assert.ok(!f.logs[0].includes('CREATE TABLE'));assert.ok(!f.logs[0].includes(env.ZS_APP_STAGE_D1_TOKEN));assert.ok(result.schemaDigest!==result.plannedSchemaDigest);assert.equal(f.calls.some(x=>x.url.includes('/workers/domains?')),false);assert.equal(f.calls.filter(x=>x.url.endsWith('/workers/scripts')).length,1);
 for(const [opts,pattern,reads] of [[{duplicate:true},/REQUEST_REUSED_OR_BUSY/,0],[{busy:true},/REQUEST_REUSED_OR_BUSY/,0],[{badRun:true},/RUN_SCOPE/,0],[{noData:true},/NO_DATA/,0],[{over:true},/QUOTA_RESERVE/,0],[{wrongDb:true},/DB_NAME_UUID_MISMATCH/,0],[{workerArray:true},/BETA_WORKER_IDENTITY/,0],[{workerPatch:{name:'other-worker'}},/BETA_WORKER_IDENTITY/,0],[{workerPatch:{subdomain:{url:'https://wrong.invalid',enabled:true,previews_enabled:false}}},/BETA_WORKER_SURFACE/,0],[{workerPatch:{references:{domains:[]}}},/BETA_WORKER_REFERENCES/,0],[{workerPatch:{references:{...workerRow.references,workers:[{id:'f'.repeat(32),name:'other'}]}}},/BETA_WORKER_EXTERNAL_REFERENCE/,0],[{versionPatch:{migration_tag:'prior'}},/DO_VERSION_EXISTING/,0],[{versionPatch:{id}},/DO_VERSION_UNKNOWN/,0],[{versionPatch:{bindings:undefined}},/DO_VERSION_UNKNOWN/,0],[{versionPatch:{urls:['https://old.example.invalid']}},/DO_VERSION_URL_CONFLICT/,0],[{versionPatch:{exports:{Other:{type:'durable-object'}}}},/DO_VERSION_EXISTING/,0],[{namespaceExisting:true},/DO_NAMESPACE_EXISTING/,0],[{namespacePartial:true},/DO_NAMESPACE_UNKNOWN/,0],[{namespaceLate:true},/DO_NAMESPACE_EXISTING/,1],[{workerChanged:true},/BETA_WORKER_CHANGED/,1],[{settings:{bindings:[]}},/LEGACY_SURFACE/,0],[{tamper:true},/STAGE_PREIMAGE/,1],[{writes:true},/READ_METRICS/,1],[{readFailure:true},/READ_UNKNOWN_NO_RETRY/,1],[{changed:true},/VERSION_CHANGED/,1],[{stale:true},/MAIN_CHANGED/,1],[{counts:{legacy:1001}},/TARGET_STATE/,1]]){
  f=mock(opts);await assert.rejects(()=>runInspect(env,MODE,f),pattern);assert.equal(f.reads(),reads);assert.equal(f.logs.length,0);
 }
 // No unfiltered beta Worker list. Exact target twice; optional URL is
 // independently proved by the account's single subdomain, never guessed.
 assert.equal(f.calls.some(x=>x.url.includes('/workers/workers?page=')),false);
 for(const opts of [{workerOptionalUrl:true},{workerOptionalUrl:true,workerErrors:null},{workerErrors:[]}]){
  f=mock(opts);const observed=await runInspect(env,MODE,f);assert.equal(observed.workerIdentityDigest,result.workerIdentityDigest);assert.equal(observed.deploymentAllowed,false);
  assert.equal(f.calls.filter(x=>x.url.endsWith('/workers/workers/'+d.NAME)).length,2);
  assert.equal(f.calls.filter(x=>x.url.endsWith('/workers/subdomain')&&!x.url.includes('/scripts/')).length,opts.workerOptionalUrl?2:0);
  assert.equal(f.calls.some(x=>x.url.includes('/workers/workers?page=')),false);
 }
 for(const [opts,pattern] of [[{workerPatch:{id:'invalid'}},/BETA_WORKER_IDENTITY/],[{workerPatch:{subdomain:{url:null,enabled:true,previews_enabled:false}}},/BETA_WORKER_SURFACE/],[{workerPatch:{subdomain:{enabled:false,previews_enabled:false}}},/BETA_WORKER_SURFACE/],[{workerErrors:[{code:1000}]},/BETA_WORKER_UNKNOWN_ENVELOPE/],[{workerEnvelopeFailure:true},/BETA_WORKER_UNKNOWN_ENVELOPE/],[{workerHttp:403},/BETA_WORKER_UNKNOWN_ACCESS_DENIED/],[{workerHttp:401},/BETA_WORKER_UNKNOWN_ACCESS_DENIED/],[{workerHttp:429},/BETA_WORKER_UNKNOWN_RATE_LIMIT/],[{workerHttp:500},/BETA_WORKER_UNKNOWN_HTTP/],[{workerRetryAfter:true},/BETA_WORKER_UNKNOWN_RATE_LIMIT/],[{workerBadJson:true},/BETA_WORKER_UNKNOWN_JSON/],[{workerTransport:true},/BETA_WORKER_UNKNOWN_TRANSPORT/],[{workerProviderStop:true},/SHARED_INSPECT_PROVIDER_STOP/],[{workerOptionalUrl:true,originWrong:true},/BETA_WORKER_ORIGIN_UNKNOWN/],[{workerOptionalUrl:true,originHttp:403},/BETA_WORKER_ORIGIN_UNKNOWN/],[{workerOptionalUrl:true,originErrors:[{code:1000}]},/BETA_WORKER_ORIGIN_UNKNOWN/]]){
  f=mock(opts);await assert.rejects(()=>runInspect(env,MODE,f),pattern);assert.equal(f.reads(),0);assert.equal(f.logs.length,0);assert.equal(f.calls.filter(x=>x.url.endsWith('/workers/workers/'+d.NAME)).length,1);assert.ok(f.calls.at(-1).url.endsWith('/workers/workers/'+d.NAME)||f.calls.at(-1).url.endsWith('/workers/subdomain'));assert.equal(f.calls.some(x=>x.url.includes('/workers/workers?page=')),false);
 }
 // No broader domains call in the exact inspection path. Nonempty domain
 // references must still stop before any route or fixed SQL read.
 f=mock({workerPatch:{references:{...workerRow.references,domains:[{id:'fictional-domain'}]}}});await assert.rejects(()=>runInspect(env,MODE,f),/BETA_WORKER_EXTERNAL_REFERENCE/);assert.equal(f.reads(),0);assert.ok(!f.calls.some(x=>x.url.includes('/workers/domains?')||x.url.endsWith('/workers/scripts')));
 for(const [opts,pattern] of [[{routeProviderStop:true},/SHARED_INSPECT_PROVIDER_STOP/],[{routeHttp:403},/ROUTE_INVENTORY_UNKNOWN/],[{routeHttp:429},/ROUTE_INVENTORY_UNKNOWN/],[{routeRetryAfter:true},/ROUTE_INVENTORY_UNKNOWN/],[{routeErrors:[{code:1000}]},/ROUTE_INVENTORY_UNKNOWN/],[{routePatch:{routes:undefined}},/ROUTE_INVENTORY_UNKNOWN/],[{routePatch:{routes:null}},/ROUTE_INVENTORY_UNKNOWN/],[{routePatch:{id:'other'}},/ROUTE_IDENTITY/],[{routePatch:{tag:'f'.repeat(32)}},/ROUTE_IDENTITY/],[{routeDuplicate:true},/ROUTE_IDENTITY/],[{routePatch:{routes:[{pattern:'fixture.invalid/*'}]}},/ROUTES_NOT_EMPTY/]]){
  f=mock(opts);await assert.rejects(()=>runInspect(env,MODE,f),pattern);assert.equal(f.reads(),0);assert.equal(f.logs.length,0);assert.ok(f.calls.at(-1).url.endsWith('/workers/scripts'));assert.ok(!f.calls.some(x=>x.url.includes('/workers/domains?')));
 }
 for(const opts of [{namespaceOptionalPages:true},{namespaceOptionalPages:true,unrelatedNamespace:true}]){
  f=mock(opts);assert.equal((await runInspect(env,MODE,f)).legacyDo.namespaceAbsent,true);
 }
 for(const opts of [{namespaceOptionalPages:true,namespaceMissingTotal:true},{namespaceInfoPatch:{total_pages:null}},{namespaceInfoPatch:{total_count:2}},{namespaceInfoPatch:{count:2}},{namespaceErrors:[{code:1000}]}]){
  f=mock(opts);await assert.rejects(()=>runInspect(env,MODE,f),/DO_NAMESPACE_UNKNOWN/);assert.equal(f.reads(),0);assert.equal(f.logs.length,0);
 }
 f=mock({unrelatedNamespace:true});assert.equal((await runInspect(env,MODE,f)).legacyDo.namespaceAbsent,true);assert.ok(!f.logs[0].includes('fictional-other'));
 f=mock({counts:{locked:1}});assert.equal((await runInspect(env,MODE,f)).legacyLocked,true);
 for(const patch of [{ZS_SHARED_ROLE_INSPECT_REQUEST:''},{GITHUB_REF:'refs/heads/shared-role-authority-gen141'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'push'},{ZS_APP_STAGE_DEVELOPER_ACTIVATION:'true'},{ZS_APP_STAGE_LINE_CHANNEL_ID:'9000000001'},{ZS_APP_STAGE_ANALYTICS_TOKEN:env.ZS_APP_STAGE_D1_TOKEN}]){
  f=mock();await assert.rejects(()=>runInspect({...env,...patch},MODE,f));assert.equal(f.calls.length,0);
 }
 console.log('GEN165 exact binding preservation/inherit/DO readback and stage read-only preflight: real SQLite schema, main-only, separate quota, fixed two SELECT, active version fence, no mutation, no retry PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
