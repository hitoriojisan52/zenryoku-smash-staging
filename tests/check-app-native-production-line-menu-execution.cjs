'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {lineMenuMode,scopeFor,createLineMenuAuthorization,runAuthorizedLineMenu,loadGeneratedMenus,provePinnedSources}=require('../scripts/app-native-production-line-menu-execution.cjs');
const {productionLineMenuTarget:target}=require('../scripts/app-native-production-full-menu.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,workflow='.github/workflows/app-native-production-normal-closed.yml',rev='c'.repeat(40);
const sourceRev='3b0e2c18ab21a2fed9aea951888f27f26819c923',sourceRun=47994715721,sourceRecord=7507792160,runId=48009999999,permitId=880000001,approvalId=880000002;
function fixture(){
 const iso=s=>'2026-12-08T09:'+s+':00.000Z';
 const scope=scopeFor(rev,19),env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'prepare_line_menu',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:rev,GITHUB_SHA:rev,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:'19',ZS_APP_PROD_EXPECTED_SHA:rev,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'g'.repeat(60),ZS_APP_PROD_MESSAGING_SECRET:'a'.repeat(32)};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},ref:'main',inputs:{expected_sha:rev,permit_record:String(permitId),ordinary_closed_update:'false',initial_release_version_upload:'false',initial_release_line_menu_prepare:'true'}};
 const ownerComment=(id,body,created_at)=>({id,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at,updated_at:created_at,minimized:false,body:typeof body==='string'?body:JSON.stringify(body)});
 const run=(id,n,head_sha,status,conclusion,created_at,updated_at)=>({id,workflow_id:442113753,run_number:n,run_attempt:1,head_sha,head_branch:'main',event:'workflow_dispatch',path:workflow,actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repositoryId,full_name:repo},head_repository:{id:repositoryId},status,conclusion,created_at,updated_at});
 const entries=new Map([
  ['/issues/comments/'+permitId,ownerComment(permitId,{kind:'zs-prod-initial-release-line-menu-permit-v2',approvalRecord:approvalId,...scope,validUntil:iso('59')},iso('31'))],
  ['/issues/comments/'+approvalId,ownerComment(approvalId,{kind:'zs-prod-initial-release-line-menu-approval-v2',...scope},iso('30'))],
  ['/actions/runs/'+runId,run(runId,19,rev,'in_progress',null,iso('32'),iso('32'))],
  ['/issues/comments/'+sourceRecord,ownerComment(sourceRecord,['run47994715721 workflow442113753 #15 attempt1',sourceRev,'activeVersion7 unchanged hash'+scope.activeVersionHash,'createdVersion8 hash'+scope.createdVersionHash,'activeDeploymentHash '+scope.activeDeploymentHash,'final release-version-created-not-deployed','lineBotIdentityVerified=true','deploymentAllowed/publicationAllowed/releaseAllowed/retryAllowed=false'].join(' '),iso('00'))],
  ['/actions/runs/'+sourceRun,run(sourceRun,15,sourceRev,'completed','success','2026-12-08T05:30:00.000Z','2026-12-08T05:43:38.000Z')],
  ['/actions/runs/'+sourceRun+'/attempts/1/jobs?per_page=100',{total_count:3,jobs:[[147235202133,'offline','success'],[147236237296,'deploy_closed','success'],[147236240234,'deploy_production_candidate','skipped']].map(([id,name,conclusion])=>({id,name,conclusion,status:'completed',run_id:sourceRun,head_sha:sourceRev,run_attempt:1}))}]
 ]);
 const inspectionRevision='a97940104d280b1bca1c1a5665bfc342e5923e86',inspectionRun=48019871794,inspectionRecord=7511044278;
 const observed={"inspectionState":"absent","candidateMenus":0,"candidateAliases":0,"reservedMenus":0,"reservedAliases":0,"foreignLinks":0,"defaultCandidate":null,"defaultState":"unobservable_403","verifiedImages":0,"stableDuringInspection":true,"calls":10,"mutationCount":0,"publicationAllowed":false,"remoteAuthorized":false,"retryAllowed":false,"state":"line-menu-inspection-only","tokenIssues":1,"lineCalls":11,"cloudflareCalls":0,"deploymentAllowed":false};
 entries.set('/issues/comments/'+inspectionRecord,ownerComment(inspectionRecord,'run48019871794 workflow442113753 #18 attempt1 main '+inspectionRevision+' PRODUCTION_LINE_MENU_RESULT: '+JSON.stringify(observed)+'。','2026-12-08T08:33:05.000Z'));
 entries.set('/actions/runs/'+inspectionRun,run(inspectionRun,18,inspectionRevision,'completed','success','2026-12-08T08:28:17.000Z','2026-12-08T08:31:00.000Z'));
 entries.set('/actions/runs/'+inspectionRun+'/attempts/1/jobs?per_page=100',{total_count:4,jobs:[[147318034225,'offline','success'],[147318815237,'prepare_line_menu','success'],[147318818009,'deploy_production_candidate','skipped'],[147318818595,'deploy_closed','skipped']].map(([id,name,conclusion])=>({id,name,conclusion,status:'completed',run_id:inspectionRun,head_sha:inspectionRevision,run_attempt:1}))});
 const state={now:Date.parse(iso('33')),calls:0,refs:true,httpFailure:false};
 const args={env,event,clock:()=>state.now,proveRefs:async(m,p)=>state.refs&&m===rev&&p===target.revision,fetcher:async(u,o)=>{
  state.calls++;assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+env.GITHUB_TOKEN);
  const key=u.slice(('https://api.github.com/repos/'+repo).length);assert.ok(entries.has(key),key);
  return state.httpFailure?new Response(null,{status:429}):Response.json(entries.get(key));
 }};
 return {args,entries,state};
}
async function verifyLineMenuExecution(root=path.resolve(__dirname,'..'),{realRender=false}={}){
 assert.equal(lineMenuMode({inputs:{}}),false);assert.equal(lineMenuMode({inputs:{initial_release_line_menu_prepare:'false'}}),false);
 assert.throws(()=>lineMenuMode({inputs:{initial_release_line_menu_prepare:'true',initial_release_version_upload:'true'}}));
 assert.throws(()=>lineMenuMode({inputs:{initial_release_line_menu_prepare:true}}));
 assert.equal(lineMenuMode({inputs:{initial_release_line_menu_inspect:'true'}}),true);
 assert.throws(()=>lineMenuMode({inputs:{initial_release_line_menu_inspect:'true',initial_release_line_menu_prepare:'true'}}));
 assert.throws(()=>lineMenuMode({inputs:{initial_release_line_menu_inspect:'true',initial_release_version_upload:'true'}}));
 for(const [key,value] of [['GITHUB_RUN_ATTEMPT','2'],['GITHUB_ACTOR_ID','1'],['GITHUB_JOB','deploy_closed'],['GITHUB_RUN_NUMBER','15'],['ZS_APP_PROD_FREE_CONFIRMED','false']]){
  const f=fixture();f.args.env[key]=value;await assert.rejects(()=>createLineMenuAuthorization(f.args));assert.equal(f.state.calls,0);
 }
 for(const mode of ['old-permit','old-prepare-v1','source-failed','inspection-failed','inspection-record-changed','inspection-jobs-changed','ref-drift','expired','github-429']){
  const f=fixture(),p=f.entries.get('/issues/comments/'+permitId);
  if(mode==='old-permit')p.body=JSON.stringify({...JSON.parse(p.body),kind:'zs-prod-initial-release-version-upload-permit-v2'});
  if(mode==='old-prepare-v1')p.body=JSON.stringify({...JSON.parse(p.body),kind:'zs-prod-initial-release-line-menu-permit-v1'});
  if(mode==='inspection-failed')f.entries.get('/actions/runs/48019871794').conclusion='failure';
  if(mode==='inspection-record-changed')f.entries.get('/issues/comments/7511044278').body='wrong';
  if(mode==='inspection-jobs-changed')f.entries.get('/actions/runs/48019871794/attempts/1/jobs?per_page=100').jobs[1].conclusion='failure';
  if(mode==='source-failed')f.entries.get('/actions/runs/'+sourceRun).conclusion='failure';
  if(mode==='ref-drift')f.state.refs=false;
  if(mode==='expired')f.state.now=Date.parse('2026-12-08T10:00:00Z');
  if(mode==='github-429')f.state.httpFailure=true;
  const a=await createLineMenuAuthorization(f.args);await assert.rejects(a);await assert.rejects(a);
 }
 const refresh=fixture(),auth=await createLineMenuAuthorization(refresh.args);
 assert.equal(await auth(),true);const initialCalls=refresh.state.calls;assert.equal(await auth(),true);assert.equal(refresh.state.calls,initialCalls);
 refresh.state.now+=13000;refresh.entries.get('/issues/comments/'+permitId).updated_at='2026-12-08T09:33:00Z';await assert.rejects(auth);await assert.rejects(auth);
 // GEN58: witness expiry is an absolute ceiling, even inside a cached proof.
 const witnessExpiry=Date.parse('2026-12-09T08:30:53.489Z');
 function boundaryFixture(){
  const f=fixture(),p=f.entries.get('/issues/comments/'+permitId),a=f.entries.get('/issues/comments/'+approvalId),r=f.entries.get('/actions/runs/'+runId);
  a.created_at=a.updated_at='2026-12-09T08:10:00.000Z';
  p.created_at=p.updated_at='2026-12-09T08:11:00.000Z';
  p.body=JSON.stringify({...JSON.parse(p.body),validUntil:'2026-12-09T08:50:00.000Z'});
  r.created_at=r.updated_at='2026-12-09T08:12:00.000Z';
  f.state.now=witnessExpiry-1;
  return f;
 }
 const cachedBoundary=boundaryFixture(),cachedAuth=await createLineMenuAuthorization(cachedBoundary.args);
 assert.equal(await cachedAuth(),true);assert.equal(cachedAuth.assertLocal(),true);
 cachedBoundary.state.now=witnessExpiry;
 assert.throws(()=>cachedAuth.assertLocal(),/LOCAL_PROOF/);await assert.rejects(cachedAuth,/AUTHORITY_TERMINAL/);
 const asyncBoundary=boundaryFixture();
 asyncBoundary.args.proveRefs=async()=>{asyncBoundary.state.now=witnessExpiry;return true};
 const asyncAuth=await createLineMenuAuthorization(asyncBoundary.args);
 await assert.rejects(asyncAuth,/WINDOW/);assert.throws(()=>asyncAuth.assertLocal());
 const sourceBoundary=boundaryFixture(),sourceFetch=sourceBoundary.args.fetcher;
 sourceBoundary.args.fetcher=async(u,o)=>{const r=await sourceFetch(u,o);if(u.endsWith('/attempts/1/jobs?per_page=100')&&u.includes('/48019871794/'))sourceBoundary.state.now=witnessExpiry;return r};
 const sourceAuth=await createLineMenuAuthorization(sourceBoundary.args);
 await assert.rejects(sourceAuth,/WINDOW/);assert.throws(()=>sourceAuth.assertLocal());
 // A permit that expires first remains the effective limit.
 const permitBoundary=fixture(),permitAuth=await createLineMenuAuthorization(permitBoundary.args);
 permitBoundary.state.now=Date.parse('2026-12-08T09:58:59.999Z');
 assert.equal(await permitAuth(),true);permitBoundary.state.now++;
 assert.throws(()=>permitAuth.assertLocal(),/LOCAL_PROOF/);await assert.rejects(permitAuth,/AUTHORITY_TERMINAL/);
 // Exact V12 generator source pin contract; fixture git simulates no drift.
 const gen=fs.readFileSync(path.join(root,'scripts/app-native-production-full-menu.cjs'),'utf8').split('\n// GEN49:')[0]+'\nmodule.exports={prepareFullMenu};';
 const git=(cmd,args)=>{assert.equal(cmd,'git');if(args[0]==='rev-parse')return target.revision;if(args[0]==='show')return gen;if(args[0]==='status'||args[0]==='diff')return '';throw Error('unexpected git')};
 assert.equal(provePinnedSources(root,git),true);
 assert.throws(()=>provePinnedSources(root,(c,a)=>a[0]==='diff'?'d1-staging/drift':git(c,a)));
 const wf=fs.readFileSync(path.join(root,workflow),'utf8'),job=wf.split('  prepare_line_menu:\n')[1].split('  # GEN38:')[0];
 assert.match(job,/environment: app-native-business-production/);assert.match(wf,/group: app-native-business-production/);assert.match(job,/!inputs\.ordinary_closed_update && !inputs\.initial_release_version_upload/);
 assert.match(wf,/!inputs\.initial_release_line_menu_prepare && !inputs\.initial_release_line_menu_inspect &&/);assert.doesNotMatch(job,/ZS_APP_PROD_(?:BOOTSTRAP_TOKEN|ACCOUNT_ID|ZONE_READ_TOKEN|ANALYTICS_TOKEN|GAS_CLASPRC_JSON)/);
 const token='t'.repeat(60),bot='U'+'b'.repeat(32),old='richmenu-'+'f'.repeat(32);
 // Separate read-only permit, exact failed run, no catalog POST in any state.
 function inspectFixture(){
  const f=fixture(),i=f.args.event.inputs,e=f.args.env;
  i.initial_release_line_menu_prepare='false';i.initial_release_line_menu_inspect='true';e.GITHUB_RUN_NUMBER='17';
  const scope=scopeFor(rev,17,true),p=f.entries.get('/issues/comments/'+permitId),a=f.entries.get('/issues/comments/'+approvalId);
  p.body=JSON.stringify({kind:'zs-prod-initial-release-line-menu-inspect-permit-v1',approvalRecord:approvalId,...scope,validUntil:JSON.parse(p.body).validUntil});
  a.body=JSON.stringify({kind:'zs-prod-initial-release-line-menu-inspect-approval-v1',...scope});
  const r=f.entries.get('/actions/runs/'+runId);r.run_number=17;
  f.entries.set('/actions/runs/48010138580',{...r,id:48010138580,run_number:16,head_sha:'b6a7b235a94f383faf378b484722440c997aeeb9',status:'completed',conclusion:'failure'});
  return f;
 }
 for(const mode of ['absent','partial','unexpected-namespace','complete','image-mismatch','changed','old-permit','default-403','complete-default-403','default-404','default-change','other-403','default-429','default-403-retry']){
  const f=inspectFixture();
  if(mode==='old-permit'){const p=f.entries.get('/issues/comments/'+permitId);p.body=JSON.stringify({...JSON.parse(p.body),kind:'zs-prod-initial-release-line-menu-permit-v1'});}
  const auth=await createLineMenuAuthorization(f.args),png=Buffer.alloc(128);
  png.set([137,80,78,71,13,10,26,10]);png.writeUInt32BE(1200,16);png.writeUInt32BE(810,20);
  const folder=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'zs-inspect-fixture-'));
  let catalog,aliasList;try{
   const {menus,tabs}=await loadGeneratedMenus(root,folder),defs=menus.productionMenuDefinitions();
   catalog=[['registration',defs.registration],...Object.entries(defs.tabs)].map(([key,d],n)=>({...d,richMenuId:'richmenu-'+(n+1).toString(16).padStart(32,'0')}));
   aliasList=[['registration',defs.registration],...Object.entries(defs.tabs)].map(([key],n)=>({richMenuAliasId:key==='registration'?menus.registrationAlias:tabs.tabAlias(key,12),richMenuId:catalog[n].richMenuId}));
  }finally{fs.rmSync(folder,{recursive:true,force:true});}
  const records=[{richMenuId:old,name:'legacy'}],aliases=[{richMenuAliasId:'legacy',richMenuId:old}];
  if(['complete','image-mismatch','complete-default-403'].includes(mode)){records.push(...catalog);aliases.push(...aliasList);}
  if(mode==='partial')records.push(catalog[0]);
  if(mode==='unexpected-namespace')records.push({...catalog[0],name:'ZS-D1-PRD-unexpected'});
  let catalogPosts=0,lineCalls=0,listReads=0,defaultReads=0,stop=null;
  const fetcher=async(u,o)=>{const p=new URL(u).pathname;if(p==='/oauth2/v3/token')return Response.json({access_token:token,token_type:'Bearer',expires_in:900});
   lineCalls++;if(o.method!=='GET'){catalogPosts++;throw Error('read-only violation')}
   if(p==='/v2/bot/info')return Response.json({userId:bot,basicId:target.legacyLine.botBasicId});
   if(p==='/v2/bot/channel/webhook/endpoint')return Response.json({endpoint:'https://old.invalid/webhook',active:true});
   if(p==='/v2/bot/richmenu/list'){listReads++;return Response.json({richmenus:mode==='changed'&&listReads===2?[...records,catalog[0]]:records});}
   if(p==='/v2/bot/richmenu/alias/list')return mode==='other-403'?new Response(null,{status:403}):Response.json({aliases});
   if(p==='/v2/bot/user/all/richmenu'){
    defaultReads++;
    if(mode==='default-403-retry')return new Response(null,{status:403,headers:{'Retry-After':'2'}});
    if(mode==='default-429')return new Response(null,{status:429});
    if(['default-403','complete-default-403'].includes(mode)||mode==='default-change'&&defaultReads===1)return new Response(null,{status:403});
    if(mode==='default-404'||mode==='default-change')return new Response(null,{status:404});
    return Response.json({richMenuId:old});
   }
   if(p.endsWith('/content'))return new Response(mode==='image-mismatch'?Buffer.from('mismatch'):png);
   throw Error('unexpected');
  };
  const run=()=>runAuthorizedLineMenu({env:f.args.env,authorize:auth,fetcher,root,renderMenu:()=>png,report:v=>{stop=v}});
  if(['changed','old-permit','default-change','other-403','default-429','default-403-retry'].includes(mode)){
   await assert.rejects(run);
   if(mode==='other-403'){assert.equal(stop.phase,'snapshot_aliases');assert.equal(stop.lastHttpStatus,403);}
   if(['default-429','default-403-retry'].includes(mode)){assert.equal(stop.phase,'snapshot_default');assert.equal(stop.lastHttpStatus,mode==='default-429'?429:403);}
  }else{
   const r=await run();assert.equal(r.state,'line-menu-inspection-only');assert.equal(r.mutationCount,0);assert.equal(r.retryAllowed,false);
   assert.equal(r.inspectionState,['absent','default-403','default-404'].includes(mode)?'absent':mode==='complete'?'complete_verified':mode==='complete-default-403'?'complete_catalog_default_unverified':'partial_or_conflicting');
   assert.equal(r.defaultState,['default-403','complete-default-403'].includes(mode)?'unobservable_403':mode==='default-404'?'not_set':'api_set');
   assert.equal(r.defaultCandidate,['default-403','complete-default-403'].includes(mode)?null:false);
   assert.equal(r.lineCalls,['complete','image-mismatch','complete-default-403'].includes(mode)?36:11);
  }
  assert.equal(catalogPosts,0);assert.ok(lineCalls<=40);const count=lineCalls;await assert.rejects(run);assert.equal(lineCalls,count);
 }
 for(const mode of ['success','render-failure','rate-limit','unknown-ack','bad-ack','wrong-bot','default-known','default-404','default-429','default-retry','other-403','namespace-conflict','default-change','witness-before-post','witness-after-post']){
  const f=mode.startsWith('witness-')?boundaryFixture():fixture(),a=await createLineMenuAuthorization(f.args),oldRecord={richMenuId:old,name:'legacy'},oldAlias={richMenuAliasId:'legacy',richMenuId:old},records=[oldRecord],aliases=[oldAlias],images=new Map(),calls=[];
  let mutation=0,rendered=0,stop=null,defaultReads=0;
  if(mode==='namespace-conflict')records.push({richMenuId:'richmenu-'+'e'.repeat(32),name:'ZS-D1-PRD-unexpected'});
  const png=Buffer.alloc(128);png.set([137,80,78,71,13,10,26,10]);png.writeUInt32BE(1200,16);png.writeUInt32BE(810,20);
  const provider=async(u,o)=>{
   calls.push([u,o.method]);const p=new URL(u).pathname;
   if(p==='/oauth2/v3/token'){assert.equal(new URLSearchParams(o.body).get('client_id'),target.messagingChannelId);return Response.json({access_token:token,token_type:'Bearer',expires_in:900})}
   assert.equal(o.headers.authorization,'Bearer '+token);
   if(o.method==='GET'){
    if(p==='/v2/bot/info')return Response.json({userId:bot,basicId:mode==='wrong-bot'?'@wrong':target.legacyLine.botBasicId});
    if(p==='/v2/bot/channel/webhook/endpoint')return Response.json({endpoint:'https://old.invalid/webhook',active:true});
    if(p==='/v2/bot/richmenu/list')return Response.json({richmenus:records});
    if(p==='/v2/bot/richmenu/alias/list')return mode==='other-403'?new Response(null,{status:403}):Response.json({aliases});
    if(p==='/v2/bot/user/all/richmenu'){
     defaultReads++;
     if(mode==='default-known')return Response.json({richMenuId:old});
     if(mode==='default-404'||mode==='default-change'&&defaultReads>1)return new Response(null,{status:404});
     if(mode==='default-429')return new Response(null,{status:429});
     if(mode==='default-retry')return new Response(null,{status:403,headers:{'Retry-After':'2'}});
     if(mode==='witness-before-post')f.state.now=witnessExpiry;
     return new Response(null,{status:403});
    }
    if(p.endsWith('/content'))return new Response(images.get(p.split('/')[4]));
   }
   if(o.method==='POST'){
    mutation++;
    if(p==='/v2/bot/richmenu'){
     if(mode==='rate-limit')return new Response(null,{status:429});
     const id='richmenu-'+records.length.toString(16).padStart(32,'0');records.push({...JSON.parse(o.body),richMenuId:id});if(mode==='witness-after-post')f.state.now=witnessExpiry;return Response.json({richMenuId:id});
    }
    if(p.endsWith('/content')){images.set(p.split('/')[4],Buffer.from(o.body));if(mode==='unknown-ack')throw Error('unknown');if(mode==='bad-ack')return new Response('invalid');return Response.json({})}
    if(p==='/v2/bot/richmenu/alias'){aliases.push(JSON.parse(o.body));return Response.json({})}
   }
   throw Error('unexpected provider path');
  };
  const run=()=>runAuthorizedLineMenu({env:f.args.env,authorize:a,fetcher:provider,root,report:v=>{stop=v},renderMenu:tiles=>{rendered++;assert.equal(calls.length,0,'render must precede LINE token');if(mode==='render-failure')throw Error('fixture secret must not be logged');return realRender&&mode==='success'?require('../scripts/app-native-rich-menu-deploy.cjs').renderSky(tiles):png}});
  if(mode==='success'){
   const r=await run();assert.equal(r.created,25);assert.equal(r.defaultState,'unobservable_403');assert.equal(r.defaultIdentityVerified,false);assert.equal(r.defaultWriteAttempts,0);assert.equal(r.aliasesCreated,25);assert.equal(r.images,7);assert.equal(rendered,7);assert.equal(r.tokenIssues,1);assert.equal(r.lineCalls,116);assert.equal(mutation,75);assert.equal(r.cloudflareCalls,0);assert.equal(r.accountQuotaVerified,false);assert.equal(r.publicationAllowed,false);assert.equal(r.retryAllowed,false);assert.equal(records.length,26);assert.equal(aliases.length,26);
  }else{await assert.rejects(run);assert.equal(mutation,['wrong-bot','render-failure','default-known','default-404','default-429','default-retry','other-403','namespace-conflict','witness-before-post'].includes(mode)?0:['rate-limit','witness-after-post'].includes(mode)?1:mode==='default-change'?50:2);assert.ok(stop);assert.equal(stop.postAttempts,mutation);assert.equal(stop.writeOutcome,mutation===0?'NO_MENU_POST_ATTEMPT':'RECONCILE_REQUIRED');assert.equal(stop.retryAllowed,false);assert.ok(!JSON.stringify(stop).includes('fixture secret'));if(mode==='render-failure'){assert.equal(stop.phase,'local_render');assert.equal(stop.tokenIssues,0);assert.equal(calls.length,0)}if(mode==='default-retry'){assert.equal(stop.phase,'snapshot_default');assert.equal(stop.lastHttpStatus,403);assert.equal(mutation,0)}if(mode==='default-change'){assert.equal(stop.phase,'snapshot_default');assert.equal(stop.lastHttpStatus,404);assert.equal(mutation,50)}}
  const count=calls.length;await assert.rejects(run);assert.equal(calls.length,count);assert.deepEqual(records[0],oldRecord);assert.deepEqual(aliases[0],oldAlias);
  assert.ok(calls.every(([u])=>/^https:\/\/api(?:-data)?\.line\.me\//.test(u)));
  assert.ok(!calls.some(([u,m])=>m==='POST'&&/\/v2\/bot\/(?:user|channel|message)\//.test(u)));
 }
 console.log('GEN54 isolated LINE owner authorization, exact source pin, workflow separation, full fixture 116 calls+token, 75 POST, old state preservation, terminal/replay denial PASS');
 if(realRender){
  // Use the actual generated Full-only REV4 tabs and existing SKY renderer.
  // Render one PNG per image group, not 48 duplicate images. No provider.
  const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:require('../scripts/app-native-production-target.cjs').spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
  const g=require('../scripts/app-native-production-entry-menu.cjs').prepareOfflineEntryMenuSources(input,p=>fs.readFileSync(path.join(root,p),'utf8'));
  const tabs=await import('data:text/javascript;base64,'+Buffer.from(g.tabs).toString('base64'));
  const {renderSky,checkPng}=require('../scripts/app-native-rich-menu-deploy.cjs'),hashes={};
  for(const version of [14,15]){
   const tiles=tabs.tabbedTiles(input.fullLiffId,null,version),groups=new Set();
   for(const [key,x] of Object.entries(tiles)){
    const group=tabs.tabbedImageKey(key);
    if(groups.has(group))continue;groups.add(group);
    const bytes=renderSky(x);checkPng(bytes);
    hashes[version+':'+group]=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
   }
   assert.equal(groups.size,6);
  }
  assert.equal(Object.keys(hashes).length,12);
  assert.equal(new Set(Object.values(hashes)).size,12);
  console.log('PRODUCTION_ENTRY_REV4_REAL_PNG_OFFLINE '+JSON.stringify(hashes));
 }

}
if(require.main===module)verifyLineMenuExecution(undefined,{realRender:process.argv.includes('--real-render')}).catch(e=>{console.error(e);process.exitCode=1});
module.exports={verifyLineMenuExecution};
