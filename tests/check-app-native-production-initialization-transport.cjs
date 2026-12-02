'use strict';
const assert=require('node:assert/strict');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {closedPackage}=require('../scripts/app-native-production-initialization-package.cjs');
const {validateContext,uploadForm,verifyBindings,verifyContent,createTransport}=require('../scripts/app-native-production-initialization-transport.cjs');
const revision='a'.repeat(40),account='b'.repeat(32),workerId='c'.repeat(32),databaseId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',token='t'.repeat(48);
const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:revision,ZS_APP_PROD_EXPECTED_SHA:revision,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ACCOUNT_ID:account,ZS_APP_PROD_BOOTSTRAP_TOKEN:token};
const now=Date.parse('2026-12-03T00:00:00Z'),quota={withinReserve:true,day:'2026-12-03',observedAt:new Date(now).toISOString(),rowsRead:0,rowsWritten:0};
const main='d1-staging/app-native/production-initialization-worker.generated.mjs',pack={main,modules:{[main]:'export default {};'},metadata:{main_module:main,compatibility_date:'2026-11-24',bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id:databaseId},{name:'APP_NATIVE_BUSINESS_ENABLED',type:'plain_text',text:'false'},{name:'KEY',type:'secret_text',text:'fake-secret'},{name:'RATE',type:'ratelimit',namespace_id:'51701',simple:{limit:20,period:60}}]}};
const observed={revision,workerId,databaseId,targetVerified:true,exclusive:true,previewEnabled:false,routesEmpty:true,cronEmpty:true,freePlan:true,publicEnabled:false,codeState:'empty',schemaVerified:true,ownerVerified:true,lineTargetVerified:true,receiptVerified:true};
const json=(result,result_info)=>new Response(JSON.stringify({success:true,result,...(result_info?{result_info}:{})}),{headers:{'content-type':'application/json'}});
const page={page:1,count:1,total_count:1};
function mock({publicEnabled=false,installed=null,routeUnknown=false,loseUpload=false,wrongContent=false,loseClose=false}={}){
 const calls=[];let current=installed,on=publicEnabled;
 const fetcher=async(url,init)=>{
  assert.ok(url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+account));assert.equal(init.headers.authorization,'Bearer '+token);assert.equal(init.redirect,'manual');
  const p=url.split('/accounts/'+account)[1];calls.push([init.method,p]);const w={id:workerId,name:spec.worker,deployed_on:current?'date':null,subdomain:{enabled:on,previews_enabled:false}};
  if(p==='/workers/workers?page=1&per_page=100')return json([w],page);
  if(p==='/workers/workers/'+workerId)return json(w);
  if(p==='/d1/database?page=1&per_page=100')return json([{uuid:databaseId,name:spec.database}],page);
  if(p==='/d1/database/'+databaseId)return json({uuid:databaseId,name:spec.database,num_tables:59});
  if(p==='/workers/subdomain')return json({subdomain:spec.subdomain});
  if(p.startsWith('/workers/domains?'))return json([]);
  if(p==='/workers/scripts')return json([{id:spec.worker,...(!routeUnknown?{routes:[]}: {})}]);
  const tail=p.split('/workers/scripts/'+spec.worker)[1];
  if(tail==='/schedules')return json({schedules:[]});
  if(tail==='/settings')return json({bindings:(current?.metadata.bindings??[]).map(({text,...b})=>b.type==='secret_text'?b:{...b,...(text!==undefined?{text}:{})}),compatibility_date:current?.metadata.compatibility_date});
  if(tail==='/secrets')return json((current?.metadata.bindings??[]).filter(b=>b.type==='secret_text').map(b=>({name:b.name,type:b.type})));
  if(tail==='/subdomain'&&init.method==='GET')return json({enabled:on,previews_enabled:false});
  if(tail==='/content/v2')return new Response(wrongContent?'wrong':Object.values(current.modules)[0],{headers:{'content-type':'application/javascript'}});
  if(tail===''&&init.method==='PUT'){const m=JSON.parse(await init.body.get('metadata').text());current={metadata:m,main:m.main_module,modules:{[m.main_module]:await init.body.get(m.main_module).text()}};if(loseUpload)throw Error('lost');return json({id:spec.worker})}
  if(tail==='/subdomain'&&init.method==='POST'){assert.deepEqual(JSON.parse(init.body),{enabled:false,previews_enabled:false});on=false;if(loseClose)throw Error('lost');return json({enabled:false,previews_enabled:false})}
  throw Error('unexpected API');
 };
 return {fetcher,calls};
}
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},reject=async(f,re)=>{await assert.rejects(f,re);n++},throws=f=>{assert.throws(f);n++};
 eq(validateContext(env,'deploy').account,account);for(const change of [{GITHUB_REF:'refs/heads/other'},{GITHUB_RUN_ATTEMPT:'2'},{ZS_APP_PROD_EXPECTED_SHA:'wrong'},{ZS_APP_PROD_ACCOUNT_ID:'5817f07a73dbb56011012074ce1b11c5'}])throws(()=>validateContext({...env,...change},'deploy'));
 const form=uploadForm(pack);eq(await form.get(main).text(),pack.modules[main]);eq(JSON.parse(await form.get('metadata').text()),pack.metadata);
 throws(()=>uploadForm({...pack,metadata:{...pack.metadata,keep_bindings:['secret_text']}}));
 eq(verifyBindings(pack.metadata.bindings,pack.metadata.bindings,[{name:'KEY',type:'secret_text'}]),true);
 throws(()=>verifyBindings(pack.metadata.bindings,pack.metadata.bindings,[]));throws(()=>verifyBindings(pack.metadata.bindings,[...pack.metadata.bindings,{name:'other',type:'plain_text'}],[{name:'KEY',type:'secret_text'}]));
 const multipart=new FormData();for(const [name,src] of Object.entries({...pack.modules,'d1-staging/app-native/test.mjs':'export const x=1;'}))multipart.append(name,new Blob([src]),name.split('/').at(-1));eq(await verifyContent(new Response(multipart),{modules:{...pack.modules,'d1-staging/app-native/test.mjs':'export const x=1;'}}),true);
 const setup=(mode,opts={})=>{const m=mock(opts);return {...m,t:createTransport(env,mode,{fetcher:m.fetcher,proveMain:async()=>true,now:()=>now})}};
 const a={pack,observed,quota,approval:'production-initialization-deploy'};
 let m=setup('deploy');eq(await m.t.uploadClosed(a),true);eq(m.calls.filter(([method])=>method!=='GET').map(x=>x[0]),['PUT']);
 m=setup('deploy',{loseUpload:true});await reject(()=>m.t.uploadClosed(a),/RESULT_UNKNOWN_NO_RETRY/);eq(m.calls.filter(([method])=>method!=='GET').map(x=>x[0]),['PUT']);
 for(const opts of [{routeUnknown:true},{publicEnabled:true},{installed:pack}]){m=setup('deploy',opts);await reject(()=>m.t.uploadClosed(a),/ROUTES_UNKNOWN|TARGET_CHANGED/);eq(m.calls.filter(([method])=>method!=='GET').length,0)}
 m=setup('deploy',{wrongContent:true});await reject(()=>m.t.uploadClosed(a),/CONTENT/);eq(m.calls.filter(([method])=>method!=='GET').length,1);
 const close={approval:'production-initialization-close',expectedPack:pack};
 m=setup('close',{installed:pack,publicEnabled:true});eq(await m.t.closePublic(close),true);eq(m.calls.filter(([method])=>method!=='GET').map(x=>x[0]),['POST']);eq(await m.t.replaceClosed(close),true);eq(m.calls.filter(([method])=>method!=='GET').map(x=>x[0]),['POST','PUT']);
 m=setup('close',{installed:pack,publicEnabled:true,loseClose:true});await reject(()=>m.t.closePublic(close),/RESULT_UNKNOWN_NO_RETRY/);eq(m.calls.filter(([method])=>method!=='GET').length,1);
 m=setup('close',{installed:pack,publicEnabled:true});await reject(()=>m.t.replaceClosed(close),/CLOSE_ROUTE_FIRST/);eq(m.calls.filter(([method])=>method!=='GET').length,0);
 m=setup('deploy');await reject(()=>m.t.uploadClosed({...a,quota:{...quota,rowsRead:3450000}}),/QUOTA/);eq(m.calls.length,0);
 console.log('Production initialization transport: '+n+' checks PASS (mock Cloudflare only)');
})().catch(e=>{console.error(e);process.exitCode=1});
