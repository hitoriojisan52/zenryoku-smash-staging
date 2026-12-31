'use strict';
const a=require('node:assert/strict'),p=require('../scripts/t01-transfer-do-plan.cjs'),q=require('../scripts/t01-transfer-do-quota.cjs'),g=require('../scripts/t01-transfer-do-gate.cjs'),provider=require('../scripts/t01-transfer-do-provider.cjs'),relay=require('../scripts/t01-transfer-seventh-smoke/t01-transfer-local-relay.cjs');
const now=Date.parse('2026-12-31T04:25:00Z'),day='2026-12-31',main='a'.repeat(40),version='22222222-2222-2222-2222-222222222222',db='11111111-1111-1111-1111-111111111111',ns={id:'b'.repeat(32),class:p.CLASS,script:p.WORKER,use_sqlite:true};
a.equal(q.verifyFreePlan(q.FREE_OBSERVATION,now),true);
for(const p0 of [{plan:'Paid'},{monthlyUsd:5},{account:'other'},{at:now-3600001}])a.throws(()=>q.verifyFreePlan({...q.FREE_OBSERVATION,...p0},now),/PLAN_EVIDENCE/);
a.equal(provider.verifyStorage([{file_size:1000}]),true);a.throws(()=>provider.verifyStorage([{file_size:3499999999}]),/D1_STORAGE_RESERVE/);
const field=(name,description,type)=>({name,description,type:{kind:'NON_NULL',name:null,ofType:{kind:'LIST',name:null,ofType:{kind:'OBJECT',name:type}}}}),type=(name,fields)=>({name,fields});
const schema={data:{__schema:{types:[
 type('ActualAccount',[field('durableObjectsInvocationsAdaptiveGroups','','Inv'),field('durableObjectsPeriodicGroups','','Per'),field('durableObjectsSqlStorageGroups','','Sto')]),
 type('Inv',[field('sum','','InvSum')]),type('Per',[field('sum','','PerSum')]),type('Sto',[field('max','','StoMax'),field('dimensions','','StoDim')]),
 type('InvSum',[field('requests','Requests','int')]),type('PerSum',[field('duration','Duration in GB-seconds','int'),field('inboundWebsocketMsgCount','count','int'),field('rowsRead','rows','int'),field('rowsWritten','rows','int')]),type('StoMax',[field('storedBytes','bytes','int')]),type('StoDim',[field('namespaceId','ID','string')]),
 type('AccountSettings',[field('durableObjectsInvocationsAdaptiveGroups','','Setting'),field('durableObjectsPeriodicGroups','','Setting'),field('durableObjectsSqlStorageGroups','','Setting')]),type('Setting',[field('maxDuration','seconds','int')])
]}}};
a.equal(q.verifyMetricSchema(schema),'GB_SECONDS');
const bad=structuredClone(schema);bad.data.__schema.types.find(x=>x.name==='PerSum').fields[0].description='Milliseconds';a.throws(()=>q.verifyMetricSchema(bad),/DURATION_UNIT/);bad.data.__schema.types.find(x=>x.name==='PerSum').fields[0].description='Seconds';a.throws(()=>q.verifyMetricSchema(bad),/DURATION_UNIT/);
const miss=structuredClone(schema);miss.data.__schema.types.find(x=>x.name==='StoDim').fields=[];a.throws(()=>q.verifyMetricSchema(miss),/SCHEMA_FIELD/);
a.equal(q.classifyGraphQL({data:{__schema:{}}}), 'OK');a.equal(q.classifyGraphQL({errors:[{message:'Cannot query field private value'}]}),'SCHEMA');a.equal(q.classifyGraphQL({errors:[{message:'not allowed'}]}),'ACCESS');a.equal(q.classifyGraphQL({errors:[],data:null}),'EMPTY');a.equal(q.classifyGraphQL({data:{},errors:'bad'}),'MALFORMED');
const legacyAudit=require('../scripts/shared-role-isolated-reference-audit.cjs'),legacyId='5d5a776ed15e45bdbff8d7c4ad6d5ca7',legacyName='zenryoku-smash-shared-role-isolated';
const legacyFixture={id:legacyId,name:legacyName,deployed_on:'2026-12-07T11:27:11Z',subdomain:{enabled:false,previews_enabled:false},logpush:false,observability:{enabled:false,logs:{enabled:false},traces:{enabled:false}},tail_consumers:[],tags:['zs-shared-role-isolated-20261206'],references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[{worker_id:legacyId,worker_name:legacyName,namespace_id:q.DASHBOARD.namespace}],queues:[],workers:[]}};
const legacySummary=legacyAudit.summarize(legacyFixture);a.equal(legacySummary.routeClosed&&legacySummary.otherTargetChecks&&legacySummary.onlySelfReferenceCandidate,true);a.equal(legacyAudit.summarize({...legacyFixture,references:{...legacyFixture.references,workers:[{id:'foreign'}]}}).onlySelfReferenceCandidate,false);
const oldNs={id:q.DASHBOARD.namespace,script:'zenryoku-smash-shared-role-isolated',class:'SharedCredentialObjectCandidate',use_sqlite:true},nsList=[oldNs];
const graph=(name,rows)=>({data:{viewer:{accounts:[{[name]:rows}]}}});
const usage={invocations:graph(q.DATASETS[0],[{sum:{requests:32}}]),periodic:graph(q.DATASETS[1],[{sum:{duration:1.28,rowsRead:0,rowsWritten:0,inboundWebsocketMsgCount:3}}]),storage:graph(q.DATASETS[2],[{dimensions:{namespaceId:oldNs.id},max:{storedBytes:24576}}])};
a.deepEqual(q.parseUsage(usage,'GB_SECONDS',nsList).q,{doRequests:35,doGbSeconds:2,doStorageBytes:24576,doRowsRead:0,doRowsWritten:0});
const empty=Object.fromEntries(Object.entries(usage).map(([k,v],i)=>[k,graph(q.DATASETS[i],[])]));
a.equal(q.parseUsage(empty,'GB_SECONDS',nsList).q,null);
const closed={verified:true,account:p.ACCOUNT,oldNamespace:oldNs.id,namespaceIds:[oldNs.id],at:now};
a.equal(q.parseUsage(empty,'GB_SECONDS',nsList,closed,now).mode,'DASHBOARD_BASELINE_BOUNDED');
a.equal(q.parseUsage(empty,'GB_SECONDS',nsList,closed,now).q.doRequests,500);
a.equal(q.parseUsage(empty,'GB_SECONDS',nsList,{...closed,verified:false},now).q,null);
a.equal(q.parseUsage(empty,'GB_SECONDS',nsList,closed,now+3600001).q,null);
a.equal(q.parseUsage({...empty,invocations:{errors:[{message:'no'}]}},'GB_SECONDS',nsList,closed,now).q,null);
a.throws(()=>q.parseUsage({...empty,invocations:graph(q.DATASETS[0],[{sum:{requests:501}}])},'GB_SECONDS',nsList,closed,now),/UNEXPECTED_USAGE/);
a.deepEqual(q.parseLogQuota({plan:'free',status:'normal',sample_rate:1,limit:{unit:'bytes',daily:500000000}},{events:2,breakdown:[{bin:day+'T00:00:00Z',count:2,eventSize:400}]},day),{logUnit:'bytes',logLimit:500000000,logUsage:400});
a.throws(()=>q.parseLogQuota({plan:'paid'}, {},day),/LOG_QUOTA/);
a.deepEqual(provider.exactPage({result:[ns],result_info:{page:1,per_page:100,count:1,total_count:1}}),[ns]);a.throws(()=>provider.exactPage({result:[ns],result_info:{page:1,per_page:100,count:1,total_count:2}}),/PAGINATION/);
const prior={result:{deployments:Array.from({length:12},(_,i)=>({id:'old'+i}))}},deployed={result:{deployments:[{id:'33333333-3333-3333-3333-333333333333',versions:[{version_id:version,percentage:100}]},...prior.result.deployments]}};
a.equal(provider.historyPlus(deployed,prior,version),deployed.result.deployments[0].id);a.throws(()=>provider.historyPlus({result:{deployments:deployed.result.deployments.slice(0,-1)}},prior,version),/HISTORY_SIZE/);
const secret='a'.repeat(64),headers={origin:'https://t01-capacity-isolated.invalid','sec-fetch-site':'same-origin','x-zs-request':'1',authorization:'Bearer '+secret,'x-zs-t01-trace':'1'.repeat(16)},calls=[];
const mf={dispatchFetch:async(...args)=>{calls.push(args);return 'passed';}},origin='https://t01-capacity-isolated.invalid/d1-app/v1/';
const allowed=relay.relayFetcher(mf,secret,false,version,true),normal=relay.relayFetcher(mf,secret,false,version,false);
const u={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:g.REPO,GITHUB_REPOSITORY_ID:String(g.RID),GITHUB_ACTOR_ID:String(g.OWNER),GITHUB_EVENT_NAME:'issue_comment',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'execute',GITHUB_WORKFLOW_REF:g.REPO+'/'+g.WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:main,GITHUB_SHA:main,GITHUB_RUN_ID:'52900000000',ZS_ISOLATED_ACCOUNT_ID:p.ACCOUNT,CLOUDFLARE_ACCOUNT_ID:p.ACCOUNT,CLOUDFLARE_API_TOKEN:'b'.repeat(32),ZS_ISOLATED_PROVISION_TOKEN:'b'.repeat(32),ZS_ISOLATED_ANALYTICS_TOKEN:'c'.repeat(32),GH_TOKEN:'d'.repeat(32)};
const time=new Date(now-1000).toISOString(),event={action:'created',repository:{id:g.RID,full_name:g.REPO},sender:{id:g.OWNER},issue:{number:731,state:'open'},comment:{id:8245000000,user:{id:g.OWNER},author_association:'OWNER',body:g.command(main),created_at:time,updated_at:time}};
a.equal(g.authorize(u,event,now).permit,event.comment.id);
for(const z of [{GITHUB_ACTOR_ID:'1'},{GITHUB_RUN_ATTEMPT:'2'},{CLOUDFLARE_ACCOUNT_ID:'x'},{GITHUB_JOB:'offline'}])a.throws(()=>g.authorize({...u,...z},event,now),/ENV/);
a.throws(()=>g.authorize(u,{...event,comment:{...event.comment,body:'unrelated'}},now),/EVENT/);
a.throws(()=>g.authorize(u,{...event,comment:{...event.comment,id:g.PRIOR_PERMIT}},now),/EVENT/);
a.throws(()=>g.authorize(u,{...event,comment:{...event.comment,body:g.command(main).replace('V3 prior-preflight=52899932864','V1')}},now),/EVENT/);
(async()=>{a.equal(await allowed(origin+'t01-compute/readiness',{method:'GET',headers,redirect:'manual'}),'passed');
 a.equal(await allowed(origin+'tournament-entry/document-save',{method:'POST',headers,redirect:'manual'}),'passed');
 await a.rejects(()=>normal(origin+'t01-compute/readiness',{method:'GET',headers,redirect:'manual'}),/REQUEST_SCOPE/);
 await a.rejects(()=>allowed(origin+'admin/delete',{method:'POST',headers,redirect:'manual'}),/REQUEST_SCOPE/);
 await a.rejects(()=>allowed(origin+'tournament-entry/document-save',{method:'POST',headers:{...headers,'cloudflare-workers-version-overrides':'evil'},redirect:'manual'}),/REQUEST_SCOPE/);
 a.equal(calls.length,2);a.throws(()=>relay.localOptions(secret,{},false,undefined,true),/DO_PROFILE/);
 console.log('PASS DO provider boundary, provider quota schema/units, no-data refusal, complete inventory, exact old history, protected event, fixed relay scope');
})().catch(x=>{console.error(x);process.exitCode=1});
