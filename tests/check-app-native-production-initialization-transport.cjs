'use strict';
const assert=require('node:assert/strict');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {closedPackage,buildVersionWitness,buildActivationWitness,deploymentCommitment}=require('../scripts/app-native-production-initialization-package.cjs');
const {targetCommitment}=require('../scripts/app-native-production-initialization-execution.cjs');
const {createHash}=require('node:crypto');
const {validateContext,uploadForm,verifyBindings,verifyContent,createTransport,inspectVersionInventory,verifySingleVersionInventory,buildClosedVersionRequest,verifyClosedVersionReadback,versionHash,verifyRetainedStandardInventory,standardBindings,standardVersionSnapshot,verifyStandardDeploymentList}=require('../scripts/app-native-production-initialization-transport.cjs');
const revision='a'.repeat(40),account='b'.repeat(32),workerId='c'.repeat(32),databaseId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',token='t'.repeat(48);
const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:revision,ZS_APP_PROD_EXPECTED_SHA:revision,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ACCOUNT_ID:account,ZS_APP_PROD_BOOTSTRAP_TOKEN:token};
const now=Date.parse('2026-12-03T00:00:00Z'),quota={withinReserve:true,day:'2026-12-03',observedAt:new Date(now).toISOString(),rowsRead:0,rowsWritten:0};
const main='d1-staging/app-native/production-initialization-worker.generated.mjs',pack={main,modules:{[main]:'export default {};'},metadata:{main_module:main,compatibility_date:'2026-11-24',bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id:databaseId},{name:'APP_NATIVE_BUSINESS_ENABLED',type:'plain_text',text:'false'},{name:'KEY',type:'secret_text',text:'fake-secret'},{name:'RATE',type:'ratelimit',namespace_id:'51701',simple:{limit:20,period:60}}]}};
const observed={revision,workerId,databaseId,targetVerified:true,exclusive:true,previewEnabled:false,routesEmpty:true,cronEmpty:true,freePlan:true,publicEnabled:false,codeState:'empty',schemaVerified:true,ownerVerified:true,lineTargetVerified:true,receiptVerified:true};
const json=(result,result_info)=>new Response(JSON.stringify({success:true,result,...(result_info?{result_info}:{})}),{headers:{'content-type':'application/json'}});
const page={page:1,count:1,total_count:1};
function mock({publicEnabled=false,previewEnabled=false,installed=null,routeUnknown=false,missingScript=false,zoneCount=0,zoneBadPage=false,zoneDenied=false,versionCount=0,versionInfo,unavailableLegacy=false,loseUpload=false,wrongContent=false,loseClose=false,observability=false,logpush=false,versionAfterPublic=false,versionAfterPreview=false,versionBadInventory=false,versionUnknownId=false,loseActivation=false,badDeployment=false,activationPublic=false,activationDrift=false,losePublish=false,publishPreview=false,retainedVersion=null,standardAlternate=false,standardBadAlternate=false,standardBadBindings=false,standardBadRetained=false,standardBadDeployment=false,standardPublic=false,standardIncomplete=false}={}){
 const calls=[];let current=installed,on=publicEnabled,preview=previewEnabled,createdVersion=null,deployment=null;
 const createdId='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
 const fetcher=async(url,init)=>{
  if(url.startsWith('https://api.cloudflare.com/client/v4/zones?')){
   calls.push([init.method,'/zones']);assert.equal(init.headers.authorization,'Bearer '+token);assert.equal(init.redirect,'manual');assert.equal(url,'https://api.cloudflare.com/client/v4/zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal');
   if(zoneDenied)return new Response('',{status:403});
   return json(Array.from({length:zoneCount},()=>({id:'d'.repeat(32)})),{page:zoneBadPage?2:1,count:zoneCount,total_count:zoneCount,total_pages:zoneCount?1:0});
  }
  assert.ok(url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+account));assert.equal(init.headers.authorization,'Bearer '+token);assert.equal(init.redirect,'manual');
  const p=url.split('/accounts/'+account)[1];calls.push([init.method,p]);const w={id:workerId,name:spec.worker,deployed_on:current?new Date(now).toISOString():null,subdomain:{enabled:on,previews_enabled:preview},observability:{enabled:observability},logpush};
  if(p==='/workers/workers?page=1&per_page=100')return json([w],page);
  if(p==='/workers/workers/'+workerId){
   if(init.method==='PATCH'){
    const body=JSON.parse(init.body);assert.equal(typeof body.subdomain.enabled,'boolean');assert.deepEqual(body,{subdomain:{enabled:body.subdomain.enabled,previews_enabled:false}});
    on=body.subdomain.enabled;preview=on&&publishPreview;
    if(on&&losePublish||!on&&loseClose)throw Error('lost');
    return json({...w,subdomain:{enabled:on,previews_enabled:preview}});
   }
   return json(w);
  }
  if(p==='/workers/workers/'+workerId+'/versions?page=1&per_page=100'){
   if(retainedVersion){const vs=[{id:retainedVersion.id,number:2},...(createdVersion?[{id:createdId,number:3}]:[])];return json(vs,standardIncomplete?{page:1,count:vs.length}:{page:1,count:vs.length,total_count:vs.length,total_pages:1});}
   if(createdVersion)return json([{id:createdId}],versionBadInventory?{page:1,count:1}:{page:1,count:1,total_count:1,total_pages:1});
   return json(Array.from({length:versionCount},()=>({id:'d'.repeat(32)})),versionInfo===undefined?{page:1,count:versionCount,total_count:versionCount,total_pages:versionCount?1:0}:versionInfo);
  }
  if(p==='/workers/workers/'+workerId+'/versions?deploy=false'&&init.method==='POST'){
   assert.equal(init.headers['content-type'],'application/json');
   const v=JSON.parse(init.body);assert.deepEqual(v.cache_options,{enabled:false});
   createdVersion={...v,id:createdId,number:1,urls:[],bindings:v.bindings.map(({text,...b})=>b.type==='secret_text'?b:{...b,...(text!==undefined?{text}:{})})};
   if(versionAfterPublic)on=true;if(versionAfterPreview)preview=true;
   if(loseUpload)throw Error('lost');
   return json({id:versionUnknownId?'wrong':createdId});
  }
  if(retainedVersion&&init.method==='GET'&&p==='/workers/workers/'+workerId+'/versions/'+retainedVersion.id+'?include=modules'){
   const v=structuredClone(retainedVersion);
   if(standardBadRetained&&current)v.modules[0].content_base64=Buffer.from('changed').toString('base64');
   if(standardAlternate)delete v.bindings;return json(v);
  }
  if(p==='/workers/workers/'+workerId+'/versions/'+createdId+'?include=modules'&&init.method==='GET'){
   const v=wrongContent?{...createdVersion,modules:[]}:structuredClone(createdVersion);
   if(retainedVersion&&standardBadBindings)v.bindings=v.bindings.filter(b=>b.type!=='d1');
   if(retainedVersion&&standardAlternate)delete v.bindings;
   return json(v);
  }
  if(p==='/d1/database?page=1&per_page=100')return json([{uuid:databaseId,name:spec.database}],page);
  if(p==='/d1/database/'+databaseId)return json({uuid:databaseId,name:spec.database,num_tables:59});
  if(p==='/workers/subdomain')return json({subdomain:spec.subdomain});
  if(p.startsWith('/workers/domains?'))return json([]);
  if(p==='/workers/scripts')return json(missingScript&&!current?[]:[{id:spec.worker,...(!routeUnknown?{routes:[]}: {})}]);
  const tail=p.split('/workers/scripts/'+spec.worker)[1];
  if(tail==='/schedules')return json({schedules:[]});
  if(tail==='/deployments'&&init.method==='POST'){
   assert.deepEqual(JSON.parse(init.body),{strategy:'percentage',versions:[{version_id:createdId,percentage:100}]});
   assert.ok(createdVersion);const {main_module,compatibility_date,bindings,modules}=createdVersion;
   current={main:main_module,metadata:{main_module,compatibility_date,bindings},modules:Object.fromEntries(modules.map(m=>[m.name,Buffer.from(m.content_base64,'base64').toString('utf8')]))};
   deployment={id:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',created_on:new Date(now).toISOString(),strategy:'percentage',versions:[{version_id:createdId,percentage:100}]};
   if(activationPublic)on=true;if(activationDrift)current.modules[main_module]='drift';
   if(loseActivation)throw Error('lost');
   return json(deployment);
  }
  if(tail==='/deployments'&&init.method==='GET'||tail==='/deployments?page=1&per_page=100'&&init.method==='GET')return json({deployments:deployment?[badDeployment||standardBadDeployment?{...deployment,versions:[{version_id:createdId,percentage:50}]}:deployment]:[]});
  if(retainedVersion&&tail?.startsWith('/versions/')&&init.method==='GET'){
   const id=tail.split('/').at(-1),v=id===retainedVersion.id?retainedVersion:createdVersion;
   return json({id:standardBadAlternate?'bad-id':id,number:v.number,resources:{bindings:v.bindings.map(b=>b.type==='d1'?{name:b.name,type:b.type,database_id:b.id}:b)}});
  }
  if(unavailableLegacy&&['/settings','/secrets','/subdomain'].includes(tail))return new Response('',{status:404});
  if(tail==='/settings')return json({bindings:(current?.metadata.bindings??[]).map(({text,...b})=>b.type==='secret_text'?b:{...b,...(text!==undefined?{text}:{})}),compatibility_date:current?.metadata.compatibility_date});
  if(tail==='/secrets')return json((current?.metadata.bindings??[]).filter(b=>b.type==='secret_text').map(b=>({name:b.name,type:b.type})));
  if(tail==='/subdomain'&&init.method==='GET')return json({enabled:on,previews_enabled:preview});
  if(tail==='/content/v2')return new Response(wrongContent?'wrong':Object.values(current.modules)[0],{headers:{'content-type':'application/javascript'}});
  if(tail===''&&init.method==='PUT'){
   const m=JSON.parse(await init.body.get('metadata').text());current={metadata:m,main:m.main_module,modules:{[m.main_module]:await init.body.get(m.main_module).text()}};
   if(retainedVersion){
    assert.deepEqual(m.cache_options,{enabled:false});assert.equal(m.logpush,false);
    createdVersion={id:createdId,number:3,urls:[],main_module:m.main_module,compatibility_date:m.compatibility_date,cache_options:m.cache_options,modules:Object.entries(current.modules).map(([name,source])=>({name,content_type:'application/javascript+module',content_base64:Buffer.from(source).toString('base64')})),bindings:m.bindings.map(({text,...b})=>b.type==='secret_text'?b:{...b,...(text!==undefined?{text}:{})})};
    deployment={id:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',created_on:new Date(now).toISOString(),strategy:'percentage',versions:[{version_id:createdId,percentage:100}]};
    if(standardPublic)on=true;
   }
   if(loseUpload)throw Error('lost');return json({id:spec.worker})
  }
  throw Error('unexpected API');
 };
 return {fetcher,calls};
}
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},reject=async(f,re)=>{await assert.rejects(f,re);n++},throws=f=>{assert.throws(f);n++};
 eq(validateContext(env,'deploy').account,account);for(const change of [{GITHUB_REF:'refs/heads/other'},{GITHUB_RUN_ATTEMPT:'2'},{ZS_APP_PROD_EXPECTED_SHA:'wrong'},{ZS_APP_PROD_ACCOUNT_ID:'5817f07a73dbb56011012074ce1b11c5'}])throws(()=>validateContext({...env,...change},'deploy'));
 const form=uploadForm(pack);eq(await form.get(main).text(),pack.modules[main]);eq(JSON.parse(await form.get('metadata').text()),pack.metadata);
 const nested='d1-staging/app-native/deep/test.mjs',multipartPack={...pack,modules:{...pack.modules,[nested]:'export const nested=1;'}};
 const roundtrip=await new Response(uploadForm(multipartPack)).formData();
 for(const [name,source] of Object.entries(multipartPack.modules)){
  const part=roundtrip.get(name);eq(part.name,name);eq(part.type,'application/javascript+module');eq(await part.text(),source);
 }
 throws(()=>uploadForm({...pack,metadata:{...pack.metadata,keep_bindings:['secret_text']}}));
 eq(verifyBindings(pack.metadata.bindings,pack.metadata.bindings,[{name:'KEY',type:'secret_text'}]),true);
 throws(()=>verifyBindings(pack.metadata.bindings,pack.metadata.bindings,[]));throws(()=>verifyBindings(pack.metadata.bindings,[...pack.metadata.bindings,{name:'other',type:'plain_text'}],[{name:'KEY',type:'secret_text'}]));
 const multipart=new FormData();for(const [name,src] of Object.entries({...pack.modules,'d1-staging/app-native/test.mjs':'export const x=1;'}))multipart.append(name,new Blob([src]),name.split('/').at(-1));eq(await verifyContent(new Response(multipart),{modules:{...pack.modules,'d1-staging/app-native/test.mjs':'export const x=1;'}}),true);
 const setup=(mode,opts={},extra={},permit)=>{const m=mock(opts),authorizations=[];const make=(kind=mode,allow=permit)=>createTransport({...env,...extra},kind,{fetcher:m.fetcher,proveMain:async()=>true,now:()=>now,authorizeMutation:async a=>{authorizations.push(a);assert.deepEqual(a.target,{accountId:account,workerId,databaseId});return allow?allow(a):true}});return {...m,authorizations,make,t:make()}};
 throws(()=>createTransport(env,'deploy',{proveMain:async()=>true}));
 throws(()=>createTransport(env,'close',{proveMain:async()=>true}));
 const combined={d1:quota,worker:{day:quota.day,observedAt:quota.observedAt,requests:0,withinReserve:true}};
 const a={pack,observed,quota:combined,approval:'production-initialization-deploy'};
 let m=setup('deploy');eq(await m.t.uploadClosed(a),true);eq(m.calls.filter(([method])=>method!=='GET').map(x=>x[0]),['PUT']);eq(m.authorizations.map(x=>x.operation),['closed-upload']);
 m=setup('deploy',{loseUpload:true});await reject(()=>m.t.uploadClosed(a),/RESULT_UNKNOWN_NO_RETRY/);eq(m.calls.filter(([method])=>method!=='GET').map(x=>x[0]),['PUT']);eq(m.authorizations.length,1);
 for(const opts of [{routeUnknown:true},{publicEnabled:true},{installed:pack}]){m=setup('deploy',opts);await reject(()=>m.t.uploadClosed(a),/ROUTES_UNKNOWN|TARGET_CHANGED/);eq(m.calls.filter(([method])=>method!=='GET').length,0)}
 m=setup('deploy',{wrongContent:true});await reject(()=>m.t.uploadClosed(a),/CONTENT/);eq(m.calls.filter(([method])=>method!=='GET').length,1);
 const close={approval:'production-initialization-close',expectedPack:pack,expectedTarget:{accountId:account,workerId,databaseId}};
 m=setup('close',{installed:pack,publicEnabled:true});eq(await m.t.closePublic(close),true);eq(m.calls.filter(([method])=>method!=='GET').map(x=>x[0]),['PATCH']);await reject(()=>m.t.replaceClosed(close),/MUTATION_REPEAT_NO_RETRY/);eq(m.calls.filter(([method])=>method!=='GET').map(x=>x[0]),['PATCH']);eq(await m.make('close').replaceClosed(close),true);eq(m.calls.filter(([method])=>method!=='GET').map(x=>x[0]),['PATCH','PUT']);eq(m.authorizations.map(x=>x.operation),['close-route','replace-closed']);
 m=setup('close',{installed:pack,publicEnabled:true,loseClose:true});await reject(()=>m.t.closePublic(close),/RESULT_UNKNOWN_NO_RETRY/);eq(m.calls.filter(([method])=>method!=='GET').length,1);
 m=setup('close',{installed:pack,publicEnabled:true});await reject(()=>m.t.replaceClosed(close),/CLOSE_ROUTE_FIRST/);eq(m.calls.filter(([method])=>method!=='GET').length,0);
 m=setup('deploy');await reject(()=>m.t.uploadClosed({...a,quota:{...combined,d1:{...quota,rowsRead:3450000}}}),/QUOTA/);eq(m.calls.length,0);
 for(const q of [quota,{d1:quota},{...combined,worker:{...combined.worker,requests:69000}},{...combined,worker:{...combined.worker,withinReserve:false}},{...combined,worker:{...combined.worker,observedAt:new Date(now-1).toISOString()}}]){
  m=setup('deploy');await reject(()=>m.t.uploadClosed({...a,quota:q}),/QUOTA|WORKER_RESERVE/);eq(m.calls.length,0);eq(m.authorizations.length,0);
 }
 // A permit can take time to verify. Even if it succeeds, stale quota must
 // stop before the PUT. No second operation may consume the same transport.
 let time=now,permitCalls=0;const late=mock();
 const lateTransport=createTransport(env,'deploy',{fetcher:late.fetcher,proveMain:async()=>true,now:()=>time,authorizeMutation:async()=>{permitCalls++;time=now+300001;return true}});
 await reject(()=>lateTransport.uploadClosed(a),/QUOTA/);eq(permitCalls,1);eq(late.calls.filter(x=>x[0]!=='GET').length,0);
 time=now;await reject(()=>lateTransport.uploadClosed(a),/MUTATION_REPEAT_NO_RETRY/);eq(permitCalls,1);eq(late.calls.filter(x=>x[0]!=='GET').length,0);

 // Version-first representation is independent of the legacy PUT. No live
 // call, deployment or permission is created by this test or helper.
 const from=now/1000,seed='s'.repeat(64);
 const candidate={...pack,digest:createHash('sha256').update(JSON.stringify(Object.entries(pack.modules).sort().map(([p,v])=>[p,createHash('sha256').update(v).digest('hex')]))).digest('hex'),window:{from,until:from+1800},metadata:{...pack.metadata,observability:{enabled:false},bindings:[...pack.metadata.bindings,...Object.entries({ZS_APP_PROD_INIT_FROM:String(from),ZS_APP_PROD_INIT_UNTIL:String(from+1800),ZS_APP_PRODUCTION_INITIALIZATION_ENABLED:'true',ZS_APP_PRODUCTION_SETUP_MODE:'active',ZS_APP_PRODUCTION_REVISION:revision}).map(([name,text])=>({name,type:'plain_text',text}))]}};

 const versionRequest=buildClosedVersionRequest(candidate,workerId);
 eq(versionRequest.path,'/workers/workers/'+workerId+'/versions?deploy=false');
 eq(versionRequest.body.main_module,main);eq(versionRequest.body.cache_options,{enabled:false});
 eq(Buffer.from(versionRequest.body.modules[0].content_base64,'base64').toString('utf8'),pack.modules[main]);
 eq(Object.hasOwn(versionRequest.body,'observability'),false);
 throws(()=>buildClosedVersionRequest({...candidate,metadata:{...candidate.metadata,assets:{}}},workerId));
 throws(()=>buildClosedVersionRequest({...candidate,metadata:{...candidate.metadata,bindings:candidate.metadata.bindings.map(b=>b.name==='APP_NATIVE_BUSINESS_ENABLED'?{...b,text:'true'}:b)}},workerId));
 const versionId='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',version={id:versionId,number:1,urls:[],...versionRequest.body,bindings:versionRequest.body.bindings.map(({text,...b})=>b.type==='secret_text'?b:{...b,...(text!==undefined?{text}:{})})},worker={id:workerId,name:spec.worker,deployed_on:null,subdomain:{enabled:false,previews_enabled:false}};
 const vr={version,versionId,worker,workerId,pack:candidate};
 eq(verifyClosedVersionReadback(vr),{state:'closed-version-verified',deploymentAllowed:false,publicationAllowed:false});
 for(const v of [{...version,urls:['https://example.invalid']},{...version,urls:undefined},{...version,number:2},{...version,modules:[]},{...version,cache_options:{enabled:true}},{...version,bindings:version.bindings.slice(1)}])throws(()=>verifyClosedVersionReadback({...vr,version:v}));
 for(const w of [{...worker,deployed_on:'now'},{...worker,subdomain:{enabled:true,previews_enabled:false}},{...worker,subdomain:{enabled:false,previews_enabled:true}}])throws(()=>verifyClosedVersionReadback({...vr,worker:w}));

 const zoneScope={ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_READ_TOKEN:token};
 m=setup('deploy',{missingScript:true},zoneScope);eq(await m.t.uploadClosed(a),true);eq(m.calls.filter(x=>x[0]!=='GET').map(x=>x[0]),['PUT']);
 m=setup('inspect',{routeUnknown:true},zoneScope);eq((await m.t.surface()).routesEmpty,true);
 m=setup('inspect',{missingScript:true});await reject(()=>m.t.surface(),/ROUTES_UNKNOWN/);eq(m.calls.some(x=>x[1]==='/zones'),false);
 for(const opts of [{zoneCount:1},{zoneBadPage:true},{zoneDenied:true},{versionCount:1}]){
  m=setup('deploy',{missingScript:true,...opts},zoneScope);await reject(()=>m.t.uploadClosed(a),/ZONE_INVENTORY|VERSIONS_PRESENT|VERSIONS_UNVERIFIED/);eq(m.calls.filter(x=>x[0]!=='GET').length,0);
 }
 // Official optional pagination metadata: never infer a missing total as zero.
 const inventory=i=>({success:true,result:[],...(i===undefined?{}:{result_info:i})});
 for(const i of [{page:1,count:0,total_count:0},{total_count:0},{page:1,total_pages:0},{page:1,total_pages:1,count:0},{page:1,count:0,total_count:0,total_pages:0,per_page:100}]){
  eq(inspectVersionInventory(inventory(i)).decision,'verified-empty');
  m=setup('inspect',{missingScript:true,versionInfo:i},zoneScope);
  eq((await m.t.surface()).empty,true);eq(m.calls.filter(x=>x[0]!=='GET').length,0);
 }
 for(const i of [undefined,null,{},[],{page:1,count:0},{total_pages:0},{page:1,total_count:1},{page:2,total_count:0},{page:1,total_count:0,total_pages:2},{page:1,total_count:0,count:1},{total_count:'0'},{total_count:0,per_page:0}]){
  eq(inspectVersionInventory(inventory(i)).decision==='verified-empty',false);
  if(i!==undefined){
   m=setup('deploy',{missingScript:true,versionInfo:i},zoneScope);
   await reject(()=>m.t.uploadClosed(a),/VERSIONS_UNVERIFIED/);eq(m.calls.filter(x=>x[0]!=='GET').length,0);
  }
 }
 eq(inspectVersionInventory({success:true,result:[{id:'must-not-log'}],result_info:{total_count:0}}).decision,'present');
 eq(inspectVersionInventory({success:true,result:{items:[]},result_info:{total_count:0}}).decision,'invalid');
 eq(inspectVersionInventory({success:false,result:[],result_info:{total_count:0}}).decision,'invalid');
 m=setup('inspect',{missingScript:true,unavailableLegacy:true},zoneScope);
 const neverDeployed=await m.t.surface();
 eq(neverDeployed.empty,true);eq(neverDeployed.evidence,'never-deployed-version-inventory');eq(neverDeployed.settings,null);eq(neverDeployed.secrets,null);
 eq(m.calls.filter(x=>/\/(settings|secrets|subdomain)$/.test(x[1])&&x[1].startsWith('/workers/scripts/')).length,0);
 await reject(()=>m.t.exactPackage(pack),/PACKAGE_NOT_INSTALLED/);
 m=setup('deploy',{missingScript:true,unavailableLegacy:true},zoneScope);
 await reject(()=>m.t.uploadClosed(a),/READ_UNAVAILABLE/);eq(m.calls.filter(x=>x[0]!=='GET').length,0);
 m=setup('inspect',{missingScript:true,publicEnabled:true,unavailableLegacy:true},zoneScope);
 await reject(()=>m.t.surface(),/SUBDOMAIN/);
 m=setup('inspect',{installed:pack,unavailableLegacy:true},zoneScope);
 await reject(()=>m.t.surface(),/READ_UNAVAILABLE/);
 const diagnostic=inspectVersionInventory({success:true,result:[{id:'must-not-log',bindings:[{text:'must-not-log'}]}],result_info:{total_count:'must-not-log'}});
 eq(JSON.stringify(diagnostic).includes('must-not-log'),false);
 m=setup('close',{installed:pack,publicEnabled:true,wrongContent:true});
 await reject(()=>m.t.closePublic(close),/CONTENT/);eq(m.calls.filter(x=>x[0]!=='GET').map(x=>x[0]),['PATCH']);
 eq((await m.t.surface()).publicEnabled,false);await reject(()=>m.t.replaceClosed(close),/CONTENT/);eq(m.calls.filter(x=>x[0]!=='GET').map(x=>x[0]),['PATCH']);
 m=setup('close',{installed:pack,publicEnabled:true,previewEnabled:true,routeUnknown:true});
 eq((await m.t.closePublicRouteOnly(close)).state,'workers-dev-closed');eq(m.calls.filter(x=>x[0]!=='GET').map(x=>x[0]),['PATCH']);
 await reject(()=>m.t.closePublicRouteOnly(close),/CLOSE_REPEAT_NO_RETRY/);
 m=setup('close',{installed:pack,publicEnabled:true,loseClose:true});await reject(()=>m.t.closePublicRouteOnly(close),/RESULT_UNKNOWN_NO_RETRY/);await reject(()=>m.t.closePublicRouteOnly(close),/CLOSE_REPEAT_NO_RETRY/);eq(m.calls.filter(x=>x[0]!=='GET').length,1);
 m=setup('close',{installed:pack,publicEnabled:true});await reject(()=>m.t.closePublicRouteOnly({...close,expectedTarget:{...close.expectedTarget,workerId:'d'.repeat(32)}}),/TARGET_CHANGED/);eq(m.calls.filter(x=>x[0]!=='GET').length,0);
 m=setup('close',{installed:pack,publicEnabled:true});await reject(()=>m.t.closePublicRouteOnly({...close,approval:'wrong'}),/CLOSE_SCOPE/);eq(m.calls.length,0);
 m=setup('deploy',{}, {},()=>false);await reject(()=>m.t.uploadClosed(a),/EXECUTION_PROOF_REQUIRED/);await reject(()=>m.t.uploadClosed(a),/MUTATION_REPEAT_NO_RETRY/);eq(m.authorizations.length,1);eq(m.calls.filter(x=>x[0]!=='GET').length,0);
 m=setup('close',{installed:pack,publicEnabled:true},{},()=>{throw Error('permit unavailable')});await reject(()=>m.t.closePublicRouteOnly(close),/permit unavailable/);eq(m.calls.filter(x=>x[0]!=='GET').length,0);
 m=setup('close',{installed:pack},{},a=>a.operation==='close-route');await reject(()=>m.t.replaceClosed(close),/EXECUTION_PROOF_REQUIRED/);eq(m.calls.filter(x=>x[0]!=='GET').length,0);

 // The never-deployed version path never falls back to legacy PUT and does
 // not deploy/enable a route. Actual mutation permit wiring is separate.
 const versionArgs={...a,pack:candidate};
 const versionOptions={missingScript:true,unavailableLegacy:true};
 const onlyWrites=m=>m.calls.filter(x=>x[0]!=='GET').map(x=>x[0]+':'+x[1]);
 const expectedWrite=['POST:/workers/workers/'+workerId+'/versions?deploy=false'];
 m=setup('version',versionOptions,zoneScope);
 eq((await m.t.createClosedVersion(versionArgs)),{state:'closed-version-verified',deploymentAllowed:false,publicationAllowed:false});
 eq(onlyWrites(m),expectedWrite);eq(m.authorizations.map(x=>x.operation),['closed-version-create']);
 eq(m.calls.filter(x=>x[1].startsWith('/workers/scripts/')&&/\/(settings|secrets|subdomain)$/.test(x[1])).length,0);
 await reject(()=>m.t.createClosedVersion(versionArgs),/VERSION_REPEAT_NO_RETRY/);eq(onlyWrites(m),expectedWrite);
 m=setup('version',versionOptions,zoneScope);await reject(()=>m.t.uploadClosed(versionArgs),/DEPLOY_SCOPE/);eq(onlyWrites(m),[]);
 for(const opts of [{publicEnabled:true},{previewEnabled:true},{observability:true},{logpush:true},{zoneCount:1},{versionCount:1},{versionInfo:{page:1,count:0}}]){
  m=setup('version',{...versionOptions,...opts},zoneScope);await reject(()=>m.t.createClosedVersion(versionArgs),/VERSION_CLOSURE|ZONE_INVENTORY|VERSIONS_PRESENT|VERSIONS_UNVERIFIED/);eq(onlyWrites(m),[]);eq(m.authorizations.length,0);
 }
 m=setup('version',{missingScript:false},zoneScope);await reject(()=>m.t.createClosedVersion(versionArgs),/VERSION_LEGACY_PRESENT/);eq(onlyWrites(m),[]);
 for(const opts of [{loseUpload:true},{wrongContent:true},{versionAfterPublic:true},{versionAfterPreview:true},{versionBadInventory:true},{versionUnknownId:true}]){
  m=setup('version',{...versionOptions,...opts},zoneScope);
  await reject(()=>m.t.createClosedVersion(versionArgs),/RESULT_UNKNOWN_NO_RETRY|VERSION_CONTENT|VERSION_CLOSURE|VERSION_INVENTORY_AFTER/);
  eq(onlyWrites(m),expectedWrite);await reject(()=>m.t.createClosedVersion(versionArgs),/VERSION_REPEAT_NO_RETRY/);eq(onlyWrites(m),expectedWrite);
 }
 m=setup('version',versionOptions,zoneScope,()=>false);await reject(()=>m.t.createClosedVersion(versionArgs),/EXECUTION_PROOF_REQUIRED/);eq(onlyWrites(m),[]);
 m=setup('version',versionOptions,zoneScope);await reject(()=>m.t.createClosedVersion({...versionArgs,quota:{...combined,d1:{...quota,rowsRead:3450000}}}),/QUOTA/);eq(m.calls.length,0);
 m=setup('version',versionOptions,zoneScope);await reject(()=>m.t.createClosedVersion({...versionArgs,pack:{...candidate,metadata:{...candidate.metadata,bindings:[...candidate.metadata.bindings,{name:'OTHER',type:'d1',id:databaseId}]}}}),/PACKAGE_TARGET/);eq(onlyWrites(m),[]);
 // Independent version activation, never public-enable or legacy PUT.
 const expectedTarget={accountId:account,workerId,databaseId};
 const activationWitness=buildVersionWitness({pack:candidate,revision,targetHash:targetCommitment(expectedTarget),versionId,seed,runId:123});
 const activationArgs={pack:candidate,expectedTarget,versionId,witness:activationWitness,seed,quota:combined,approval:'production-initialization-deploy'};
 const prepareActivation=async opts=>{const mock=setup('version',{missingScript:true,...opts},zoneScope);await mock.t.createClosedVersion(versionArgs);return mock};
 m=await prepareActivation({});
 const activation=m.make('activate');
 eq(await activation.activateClosedVersion(activationArgs),{state:'closed-deployment-verified',deploymentVerified:true,publicationAllowed:false,window:candidate.window,deploymentHash:deploymentCommitment('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')});
 eq(onlyWrites(m),[...expectedWrite,'POST:/workers/scripts/'+spec.worker+'/deployments']);
 eq(m.authorizations.map(x=>x.operation),['closed-version-create','closed-version-deploy']);
 await reject(()=>activation.activateClosedVersion(activationArgs),/ACTIVATION_REPEAT_NO_RETRY/);
 for(const variant of [{loseActivation:true},{badDeployment:true},{activationPublic:true},{activationDrift:true}]){
  m=await prepareActivation(variant);const t=m.make('activate');
  await reject(()=>t.activateClosedVersion(activationArgs),/RESULT_UNKNOWN_NO_RETRY|ACTIVATION_NOT_VERIFIED|VERSION_CLOSURE|CONTENT/);
  eq(onlyWrites(m),[...expectedWrite,'POST:/workers/scripts/'+spec.worker+'/deployments']);
  await reject(()=>t.activateClosedVersion(activationArgs),/ACTIVATION_REPEAT_NO_RETRY/);
 }
 for(const change of [{witness:{...activationWitness,commitment:'a'.repeat(64)}},{expectedTarget:{...expectedTarget,databaseId:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'}},{quota:{...combined,worker:{...combined.worker,requests:69000}}}]){
  m=await prepareActivation({});
  await reject(()=>m.make('activate').activateClosedVersion({...activationArgs,...change}),/VERSION_WITNESS|WORKER_RESERVE/);
  eq(onlyWrites(m),expectedWrite);
 }
 m=await prepareActivation({});
 await reject(()=>m.make('activate',a=>a.operation==='closed-version-create').activateClosedVersion(activationArgs),/EXECUTION_PROOF_REQUIRED/);eq(onlyWrites(m),expectedWrite);
 // Use fresh quota at delayed activation: the immutable window itself stops it.
 m=await prepareActivation({});const delayed=now+601000,stamp=new Date(delayed).toISOString(),fresh={d1:{...quota,observedAt:stamp},worker:{...combined.worker,observedAt:stamp}};
 const expired=createTransport({...env,...zoneScope},'activate',{fetcher:m.fetcher,proveMain:()=>true,now:()=>delayed,authorizeMutation:async()=>true});
 await reject(()=>expired.activateClosedVersion({...activationArgs,quota:fresh}),/WINDOW_TOO_SHORT/);eq(onlyWrites(m),expectedWrite);
 const preparePublication=async opts=>{
  const p=await prepareActivation(opts);const active=await p.make('activate').activateClosedVersion(activationArgs);
  const activationWitness=buildActivationWitness({versionWitness:activationWitnessForPublication,deploymentHash:active.deploymentHash,seed,runId:124});
  return {p,args:{...activationArgs,versionWitness:activationWitnessForPublication,activationWitness,approval:'production-initialization-publish',observed:{revision,schemaVerified:true,exclusive:true,closureReady:true,ownerReady:true}}};
 };
 const activationWitnessForPublication=activationWitness;
 let pub=await preparePublication({});
 let pubTransport=pub.p.make('publish');
 eq(await pubTransport.publishInitialization(pub.args),{state:'initialization-route-verified',generalReleaseAllowed:false,registrationVerified:false,window:candidate.window});
 eq(onlyWrites(pub.p),[...expectedWrite,'POST:/workers/scripts/'+spec.worker+'/deployments','PATCH:/workers/workers/'+workerId]);
 eq(pub.p.authorizations.map(x=>x.operation),['closed-version-create','closed-version-deploy','publish-initialization']);
 await reject(()=>pubTransport.publishInitialization(pub.args),/PUBLICATION_REPEAT_NO_RETRY/);
 // A separate close permit must close the route, then another permit may
 // replace the exact initialization artifact with the binding-free 503.
 eq((await pub.p.make('close').closePublicRouteOnly({approval:'production-initialization-close',expectedTarget})).state,'workers-dev-closed');
 eq(await pub.p.make('close').replaceClosed({approval:'production-initialization-close',expectedPack:candidate}),true);
 for(const opts of [{losePublish:true},{publishPreview:true}]){
  pub=await preparePublication(opts);pubTransport=pub.p.make('publish');
  await reject(()=>pubTransport.publishInitialization(pub.args),/RESULT_UNKNOWN_NO_RETRY/);
  eq(onlyWrites(pub.p).filter(x=>x.startsWith('PATCH:')).length,1);
  await reject(()=>pubTransport.publishInitialization(pub.args),/PUBLICATION_REPEAT_NO_RETRY/);
  eq(onlyWrites(pub.p).filter(x=>x.startsWith('PATCH:')).length,1);
  eq((await pub.p.make('close').closePublicRouteOnly({approval:'production-initialization-close',expectedTarget})).state,'workers-dev-closed');
 }
 for(const change of [{observed:{revision,schemaVerified:true,exclusive:true,closureReady:false,ownerReady:true}},{activationWitness:{commitment:'a'.repeat(64),runId:124}},{approval:'production-initialization-deploy'}]){
  pub=await preparePublication({});await reject(()=>pub.p.make('publish').publishInitialization({...pub.args,...change}),/PUBLICATION_SCOPE|ACTIVATION_WITNESS/);
  eq(onlyWrites(pub.p).filter(x=>x.startsWith('PATCH:')).length,0);
 }
 pub=await preparePublication({});await reject(()=>pub.p.make('publish',a=>a.operation==='closed-version-deploy').publishInitialization(pub.args),/EXECUTION_PROOF_REQUIRED/);
 eq(onlyWrites(pub.p).filter(x=>x.startsWith('PATCH:')).length,0);
 const firstId='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
 for(const i of [{total_count:1},{page:1,count:1,total_pages:1},{page:1,count:1,total_count:1,total_pages:1,per_page:100}])eq(verifySingleVersionInventory({success:true,result:[{id:firstId}],result_info:i},firstId),true);
 for(const i of [undefined,{}, {page:1,count:1},{total_count:1,page:2},{total_count:1,total_pages:2},{total_count:1,count:0}])throws(()=>verifySingleVersionInventory({success:true,result:[{id:firstId}],result_info:i},firstId));

 // GEN97: existing retained #2, standard PUT #3, never publish. The
 // fabricated inputs are not a substitute for actual application preflight.
 const retainedId='bbbbbbbb-aaaa-bbbb-cccc-dddddddddddd',retainedVersion={...version,id:retainedId,number:2};
 const retainedHash=versionHash(retainedId);
 const args={expectedRetainedVersionHash:retainedHash,expectedPackageDigest:candidate.digest,expectedTarget,observed:{...observed,codeState:'retained-undeployed'},quota:combined,approval:'production-initialization-deploy',preparePackage:async w=>{assert.deepEqual(w,{from,until:from+1800,now});return candidate}};
 const standard=opts=>setup('standard',{retainedVersion,...opts},zoneScope);
 for(const opts of [{},{standardAlternate:true},{missingScript:true}]){
  const x=standard(opts);const done=await x.t.uploadRetainedClosed(args);
  eq(done.state,'standard-closed-deployment-verified');eq(done.publicationAllowed,false);eq(done.registrationVerified,false);eq(done.retainedVersionHash,retainedHash);eq(done.versionHash,versionHash(versionId));eq(x.calls.filter(([method])=>method!=='GET').map(x=>x[0]),['PUT']);eq(x.authorizations.map(a=>a.operation),['standard-closed-upload']);
  await reject(()=>x.t.uploadRetainedClosed(args),/STANDARD_SCOPE/);eq(x.calls.filter(([method])=>method!=='GET').length,1);
 }
 for(const opts of [{standardIncomplete:true},{publicEnabled:true},{previewEnabled:true},{observability:true},{standardAlternate:true,standardBadAlternate:true}]){
  const x=standard(opts);await reject(()=>x.t.uploadRetainedClosed(args),/STANDARD_|SUBDOMAIN/);eq(x.calls.filter(([method])=>method!=='GET').length,0);
 }
 for(const opts of [{standardPublic:true},{standardBadRetained:true},{standardBadBindings:true},{standardBadDeployment:true},{loseUpload:true}]){
  const x=standard(opts);await reject(()=>x.t.uploadRetainedClosed(args),/STANDARD_|BINDINGS|RESULT_UNKNOWN_NO_RETRY/);eq(x.calls.filter(([method])=>method!=='GET').length,1);
  await reject(()=>x.t.uploadRetainedClosed(args),/STANDARD_SCOPE/);eq(x.calls.filter(([method])=>method!=='GET').length,1);
 }
 for(const change of [{expectedRetainedVersionHash:'f'.repeat(64)},{expectedTarget:{...expectedTarget,databaseId:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'}},{observed:{...args.observed,schemaVerified:false}},{quota:{...combined,worker:{state:'NO_DATA',day:quota.day,observedAt:quota.observedAt}}},{preparePackage:async()=>({...candidate,digest:'f'.repeat(64)})}]){
  const x=standard({});await reject(()=>x.t.uploadRetainedClosed({...args,...change}),/STANDARD_|QUOTA|WORKER_RESERVE/);eq(x.calls.filter(([method])=>method!=='GET').length,0);
 }
 // No substitution for explicitly malformed primary evidence.
 await reject(()=>standardVersionSnapshot({version:{...retainedVersion,bindings:null},id:retainedId,number:2,readAlternative:async()=>{throw Error('unexpected alternative')}}),/STANDARD_BINDINGS/);
 throws(()=>standardBindings([{name:'DB',type:'d1',id:databaseId,database_id:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'}]));
 eq(standardBindings([{name:'DB',type:'d1',database_id:databaseId}]),[{name:'DB',type:'d1',id:databaseId}]);

 console.log('Production initialization transport: '+n+' checks PASS (mock Cloudflare only)');
})().catch(e=>{console.error(e);process.exitCode=1});
