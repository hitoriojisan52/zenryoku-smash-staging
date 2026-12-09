'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {scopeFor,runCutover,createAuthorization}=require('../scripts/app-native-production-line-menu-cutover.cjs');
const {loadGeneratedMenus}=require('../scripts/app-native-production-line-menu-execution.cjs');
const root=path.resolve(__dirname,'..'),rev='a'.repeat(40),bot='U'+'b'.repeat(32),token='t'.repeat(60);
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-cutover-test-'));
 try{
 const {menus,tabs}=await loadGeneratedMenus(root,dir),d=menus.productionMenuDefinitions(),entries=[['registration',d.registration],...Object.entries(d.tabs)];
 const records=entries.map(([k,v],i)=>({richMenuId:'richmenu-'+(i+1).toString(16).padStart(32,'0'),...v})),aliases=entries.map(([k],i)=>({richMenuAliasId:k==='registration'?menus.registrationAlias:tabs.tabAlias(k,12),richMenuId:records[i].richMenuId}));
 const old='https://script.google.com/macros/s/fixture-old/exec',next='https://zenryoku-smash-app-prd.zensuma.workers.dev/d1-app/v1/line/webhook';
 // Never send network traffic: all responses and legacy endpoint are fictional.
 const groups=new Map(),bytes=entries.map(([k])=>{const g=k==='registration'?'registration':tabs.tabbedImageKey(k);if(!groups.has(g)){const b=Buffer.alloc(100);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(1200,16);b.writeUInt32BE(810,20);b[99]=groups.size;groups.set(g,b)}return groups.get(g)});
 function fixture({mode='inspect',digest=null,initial='manager',hook=old,phase='succeeded',fault=null,tabSwitchRace=false}={}){
  const calls=[],reports=[];let current=initial,claimed=false,remainingCandidateLink=null;
  const auth={scope:mode==='publish'?{...scopeFor(rev,44,'publish','e51d26aa12656c8b29098b5c619a1dc4a1eabd33b29d98434f471d0aaac5dd2c',null,999,888),catalogDigest:digest}:scopeFor(rev,42,mode,digest,mode==='status'?'request-1':null),claim(){assert.equal(claimed,false);claimed=true},local(){},async refresh(){return true}};
  const fetcher=async(u,o)=>{
   assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+token);calls.push([o.method,u,o.body]);
   let v=new URL(u),p=v.pathname.replace('/v2/bot','');const method=o.method;
   const res=(s,b={},h={})=>new Response(JSON.stringify(b),{status:s,headers:h});
   if(p==='/info')return res(200,{userId:bot,basicId:'@983lkprz'});
   if(method==='GET'&&p==='/channel/webhook/endpoint')return res(200,{active:true,endpoint:hook});
   if(method==='PUT'&&p==='/channel/webhook/endpoint'){assert.deepEqual(JSON.parse(o.body),{endpoint:next});hook=next;if(fault==='webhook-put')throw Error('network');return res(200)}
   if(method==='POST'&&p==='/channel/webhook/test'){const body=JSON.parse(o.body);assert.deepEqual(body,hook===old?{endpoint:next}:{});return res(200,{success:fault!==(hook===old?'webhook-pretest':'webhook-posttest'),statusCode:200})}
   if(p==='/richmenu/list')return res(200,{richmenus:fault==='catalog'?[...records,records[0]]:records});
   if(p==='/richmenu/alias/list')return res(200,{aliases});
   if(method==='GET'&&p==='/user/all/richmenu')return current==='manager'?res(403):current==='foreign'?res(200,{richMenuId:'richmenu-'+'f'.repeat(32)}):res(200,{richMenuId:records[0].richMenuId});
   if(p.endsWith('/content')){let i=records.findIndex(x=>p==='/richmenu/'+x.richMenuId+'/content');assert.ok(i>=0);return new Response(fault==='image'?Buffer.alloc(100):bytes[i],{status:200})}
   if(method==='POST'&&p==='/user/all/richmenu/'+records[0].richMenuId){current='candidate';if(fault==='post')throw Error('network');return res(200)}
   if(method==='DELETE'&&p==='/user/all/richmenu'){assert.equal(current,'candidate');current='manager';return res(200)}
   if(method==='POST'&&['/richmenu/validate/batch','/richmenu/batch'].includes(p)){
    assert.deepEqual(JSON.parse(o.body),{operations:records.map(r=>({type:'unlink',from:r.richMenuId}))});
    return p.includes('validate')?res(200):res(202,{}, {'x-line-request-id':'request-1'});
   }
   if(p==='/richmenu/progress/batch'){assert.equal(v.searchParams.get('requestId'),'request-1');if(tabSwitchRace&&phase==='succeeded')remainingCandidateLink=records[1].richMenuId;return res(200,{phase})}
   throw Error('unexpected request');
  };
  return {calls,reports,remainingCandidateLink:()=>remainingCandidateLink,run:()=>runCutover({auth,token,fetcher,menus,tabs,oldHash:require('node:crypto').createHash('sha256').update(old).digest('hex'),wait:async()=>{},report:x=>reports.push(x)})};
 }
 const inspect=fixture();const inspected=await inspect.run();assert.equal(inspected.state,'inspected');assert.equal(inspected.mutations,0);assert.equal(inspected.menuCount,25);assert.equal(inspect.calls.every(x=>x[0]==='GET'),true);const digest=inspected.catalogDigest;
 const activate=fixture({mode:'activate',digest,hook:next});assert.equal((await activate.run()).state,'default_activated');assert.equal(activate.calls.filter(x=>x[0]==='POST').length,1);
 for(const f of [fixture({mode:'activate',digest,hook:old}),fixture({mode:'activate',digest:'0'.repeat(64),hook:next}),fixture({mode:'activate',digest,hook:next,initial:'foreign'}),fixture({fault:'catalog'}),fixture({fault:'image'})]){await assert.rejects(f.run);assert.equal(f.calls.every(x=>x[0]==='GET'),true)}
 const unknown=fixture({mode:'activate',digest,hook:next,fault:'post'});await assert.rejects(unknown.run);assert.equal(unknown.calls.filter(x=>x[0]==='POST').length,1);assert.ok(unknown.reports.some(x=>x.stage==='result_requires_reconciliation'));
 const publication=fixture({mode:'publish',digest});const pub=await publication.run();assert.equal(pub.state,'webhook_and_default_activated');assert.equal(pub.webhookWrites,1);assert.equal(pub.webhookTestRequests,2);assert.equal(pub.mutations,2);assert.equal(pub.workerCalls,null);
 assert.deepEqual(publication.calls.filter(x=>x[0]!=='GET').map(x=>[x[0],new URL(x[1]).pathname]),[
  ['POST','/v2/bot/channel/webhook/test'],['PUT','/v2/bot/channel/webhook/endpoint'],['POST','/v2/bot/channel/webhook/test'],['POST','/v2/bot/user/all/richmenu/'+records[0].richMenuId]]);
 for(const fault of ['webhook-pretest','webhook-put','webhook-posttest']){const f=fixture({mode:'publish',digest,fault});await assert.rejects(f.run);assert.equal(f.calls.filter(x=>x[0]==='PUT').length,fault==='webhook-pretest'?0:1);assert(!f.calls.some(x=>x[0]==='POST'&&x[1].includes('/user/all/richmenu/')))}
 const already=fixture({mode:'publish',digest,hook:next});await assert.rejects(already.run);assert(already.calls.every(x=>x[0]==='GET'));
 assert.throws(()=>scopeFor(rev,44,'publish',digest,null,999,888),/SURFACE_SCOPE/);
 const rollback=fixture({mode:'rollback',digest,initial:'candidate'});const rb=await rollback.run();assert.equal(rb.state,'batch_completed');assert.equal(rb.candidateLinksVerified,false);assert.equal(rb.reconciliationRequired,true);assert.equal(rb.retryAllowed,false);assert.equal(rb.mutations,2);assert.equal(rollback.calls.filter(x=>x[0]==='DELETE').length,1);assert.equal(rollback.calls.filter(x=>x[0]==='POST'&&x[1].endsWith('/richmenu/batch')).length,1);
 const raced=fixture({mode:'rollback',digest,initial:'candidate',tabSwitchRace:true});const race=await raced.run();assert.equal(raced.remainingCandidateLink(),records[1].richMenuId);assert.equal(race.state,'batch_completed');assert.equal(race.candidateLinksVerified,false);assert.equal(race.reconciliationRequired,true);assert.equal(race.retryAllowed,false);assert.equal(raced.calls.filter(x=>x[1].endsWith('/richmenu/batch')).length,1);
 const pending=fixture({mode:'rollback',digest,phase:'ongoing'});const pend=await pending.run();assert.equal(pend.state,'batch_pending');assert.equal(pend.candidateLinksVerified,false);assert.equal(pend.reconciliationRequired,true);assert.equal(pend.retryAllowed,false);assert.equal(pending.calls.filter(x=>x[1].endsWith('/richmenu/batch')).length,1);
 const failed=fixture({mode:'rollback',digest,phase:'failed'});await assert.rejects(failed.run);assert.equal(failed.calls.filter(x=>x[1].endsWith('/richmenu/batch')).length,1);
 for(const phase of ['succeeded','ongoing','failed']){const status=fixture({mode:'status',digest,phase,tabSwitchRace:true});const observed=await status.run();assert.equal(observed.state,'batch_status');assert.equal(observed.phase,phase);assert.equal(observed.candidateLinksVerified,false);assert.equal(observed.reconciliationRequired,true);assert.equal(observed.retryAllowed,false);assert.equal(observed.mutations,0);assert.equal(status.calls.every(x=>x[0]==='GET'),true);if(phase==='succeeded')assert.equal(status.remainingCandidateLink(),records[1].richMenuId)}
 const wf=fs.readFileSync(path.join(root,'.github/workflows/app-native-production-normal-closed.yml'),'utf8');
 for(const name of ['deploy_closed','migrate_apac','reserve_initial_developer']){const part=wf.split('\n  '+name+':\n')[1].split(/\n  [a-z_]+:\n/)[0];assert.match(part,/!inputs\.initial_release_line_cutover/)}
 const job=wf.split('\n  prepare_line_menu:\n')[1].split('\n  # GEN38:')[0];assert.match(job,/environment: app-native-business-production/);assert.match(job,/if: inputs\.initial_release_line_cutover/);assert.doesNotMatch(job,/ZS_APP_PROD_(ACCOUNT_ID|BOOTSTRAP_TOKEN|KEY_SEED|ANALYTICS_TOKEN)/);
 const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repoId=1459765623,workflow='.github/workflows/app-native-production-normal-closed.yml',now=Date.parse('2026-12-09T08:00:00Z'),iso=n=>new Date(now+n).toISOString(),s=scopeFor(rev,42,'inspect');
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repoId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'prepare_line_menu',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:rev,GITHUB_SHA:rev,GITHUB_RUN_ID:'999',GITHUB_RUN_NUMBER:'42',ZS_APP_PROD_EXPECTED_SHA:rev,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true'};
 const event={repository:{id:repoId},sender:{id:ownerId,login:owner},ref:'main',inputs:{expected_sha:rev,permit_record:'123',initial_release_line_cutover:'true',initial_developer_reserve:'false',apac_data_migration:'false',ordinary_closed_update:'false',initial_release_version_upload:'false',initial_release_existing_version_deploy:'false',initial_release_line_menu_prepare:'false',initial_release_line_menu_inspect:'false'}};
 const comment=(id,body,t)=>({id,body:JSON.stringify(body),issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:iso(t),updated_at:iso(t)});
 const map={'/issues/comments/123':comment(123,{kind:'zs-prod-line-cutover-permit-v1',approvalRecord:124,...s,validUntil:iso(100000)},-20000),'/issues/comments/124':comment(124,{kind:'zs-prod-line-cutover-approval-v1',...s},-30000),'/actions/runs/999':{id:999,workflow_id:442113753,run_number:42,run_attempt:1,head_sha:rev,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repoId},head_repository:{id:repoId},created_at:iso(-10000)},'/branches/main':{commit:{sha:rev}},'/branches/production':{commit:{sha:'bedbc67e635d4c30c442a9744777e0e9e0295eaa'}}};
 const args={env,event,get:async p=>map[p],clock:()=>now},a=await createAuthorization(args);a.claim();assert.throws(()=>a.claim());await assert.rejects(createAuthorization({...args,event:{...event,inputs:{...event.inputs,initial_developer_reserve:'true'}}}));map['/branches/main'].commit.sha='b'.repeat(40);await assert.rejects(a.refresh);assert.throws(()=>a.local());

 // Real publication authorization uses the pinned digest, previous run
 // evidence and fresh owner witness; synthetic catalogs never authorize it.
 const pubScope=scopeFor(rev,44,'publish','e51d26aa12656c8b29098b5c619a1dc4a1eabd33b29d98434f471d0aaac5dd2c',null,998,125);
 const pubEnv={...env,GITHUB_RUN_NUMBER:'44'};
 const pubEvent={...event,inputs:{...event.inputs,initial_release_surface:'false'}};
 const sr={...map['/actions/runs/999'],id:998,run_number:43,status:'completed',conclusion:'success',updated_at:iso(-50000)};
 const witness={kind:'zs-prod-release-surface-witness-v1',revision:rev,runId:998,appRevision:'fdded946e2b460e18ccfc5411cbea626c7a66460',activeVersion:9,cronCount:2,publicEnabled:true,previewEnabled:false,healthVerified:true,unauthenticatedRefused:true,realDeviceVerified:true,retryAllowed:false};
 const pubMap={...map,'/branches/main':{commit:{sha:rev}},'/actions/runs/999':{...map['/actions/runs/999'],run_number:44},'/actions/runs/998':sr,
 '/actions/runs/998/jobs?per_page=10':{total_count:3,jobs:[{name:'offline',status:'completed',conclusion:'success'},{name:'publish_initial_surface',status:'completed',conclusion:'success'},{name:'prepare_line_menu',status:'completed',conclusion:'skipped'}]},
 '/issues/comments/125':comment(125,witness,-40000),'/issues/comments/123':comment(123,{kind:'zs-prod-line-cutover-permit-v1',approvalRecord:124,...pubScope,validUntil:iso(100000)},-20000),
 '/issues/comments/124':comment(124,{kind:'zs-prod-line-cutover-approval-v1',...pubScope},-30000)};
 const pa={env:pubEnv,event:pubEvent,get:async p=>pubMap[p],clock:()=>now};
 assert.equal((await createAuthorization(pa)).scope.operation,'publish');
 await assert.rejects(createAuthorization({...pa,event:{...pubEvent,inputs:{...pubEvent.inputs,initial_release_surface:'true'}}}),/AUTH/);
 pubMap['/issues/comments/125']=comment(125,{...witness,realDeviceVerified:false},-40000);await assert.rejects(createAuthorization(pa),/SURFACE_RECORD/);
 pubMap['/issues/comments/125']=comment(125,witness,-40000);sr.updated_at=iso(-3700000);await assert.rejects(createAuthorization(pa),/SURFACE_AGE/);
 sr.updated_at=iso(-50000);pubMap['/actions/runs/998/jobs?per_page=10'].jobs[1].conclusion='failure';await assert.rejects(createAuthorization(pa),/SURFACE_JOBS/);
 console.log('LINE cutover: exact catalog, bounded read/activate/rollback/status, foreign preservation, no replay, partial failure, owner and workflow separation PASS');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
