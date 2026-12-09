'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {scopeFor,authorize,safeCronWindow,execute}=require('../scripts/app-native-production-release-execution.cjs');
const {pins}=require('../scripts/app-native-production-release-surface.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',workflow='.github/workflows/app-native-production-normal-closed.yml',owner='hitoriojisan52',ownerId=357278270,repoId=1459765623,rev='a'.repeat(40),now=Date.parse('2026-12-09T11:30:00Z'),iso=n=>new Date(now+n).toISOString();
const scope=scopeFor(rev,43);
function fixture(){
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repoId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'publish_initial_surface',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:rev,GITHUB_SHA:rev,GITHUB_RUN_ID:'999',GITHUB_RUN_NUMBER:'43',ZS_APP_PROD_EXPECTED_SHA:rev,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true'};
 const event={repository:{id:repoId},sender:{id:ownerId,login:owner},ref:'main',inputs:{expected_sha:rev,permit_record:'123',initial_release_surface:'true',initial_release_line_cutover:'false',initial_developer_reserve:'false',apac_data_migration:'false',ordinary_closed_update:'false',initial_release_version_upload:'false',initial_release_existing_version_deploy:'false',initial_release_line_menu_prepare:'false',initial_release_line_menu_inspect:'false'}};
 const comment=(id,body,t)=>({id,body,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:iso(t),updated_at:iso(t)});
 const map={
 '/issues/comments/7549125639':comment(7549125639,'本人原文：承認します。後続を進めて下さい。',-50000),
 '/issues/comments/7548754815':comment(7548754815,'今回限定の利用量未取得時の代替条件と正式公開・Cron設定・LINE切替を一括承認します。',-60000),
 '/issues/comments/123':comment(123,JSON.stringify({kind:'zs-prod-release-surface-permit-v1',approvalRecord:124,...scope,validUntil:iso(100000)}),-20000),
 '/issues/comments/124':comment(124,JSON.stringify({kind:'zs-prod-release-surface-approval-v1',...scope}),-30000),
 '/actions/runs/999':{id:999,workflow_id:442113753,run_number:43,run_attempt:1,head_sha:rev,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repoId},head_repository:{id:repoId},created_at:iso(-10000)},
 '/branches/main':{commit:{sha:rev}},'/branches/production':{commit:{sha:'bedbc67e635d4c30c442a9744777e0e9e0295eaa'}}};
 return {env,event,map,args:{env,event,get:async p=>map[p],clock:()=>now}};
}
(async()=>{
 let f=fixture(),a=await authorize(f.args);assert.deepEqual(a.scope,scope);a.claim();assert.throws(()=>a.claim(),/REPLAY/);
 for(const key of ['initial_release_line_cutover','initial_developer_reserve','apac_data_migration','ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect']){
  f=fixture();f.event.inputs[key]='true';await assert.rejects(authorize(f.args),/AUTH/);
 }
 f=fixture();f.env.GITHUB_RUN_ATTEMPT='2';await assert.rejects(authorize(f.args),/AUTH/);
 f=fixture();f.map['/issues/comments/123'].body=JSON.stringify({kind:'zs-prod-line-cutover-permit-v1'});await assert.rejects(authorize(f.args),/PERMIT/);
 f=fixture();a=await authorize(f.args);f.map['/branches/main'].commit.sha='b'.repeat(40);await assert.rejects(a.refresh,/APPROVAL/);assert.throws(()=>a.local());
 f=fixture();f.map['/branches/production'].commit.sha='b'.repeat(40);await assert.rejects(authorize(f.args),/APPROVAL/);
 f=fixture();f.map['/issues/comments/124'].updated_at=iso(-29000);await assert.rejects(authorize(f.args),/APPROVAL/);
 f=fixture();f.map['/actions/runs/999'].run_attempt=2;await assert.rejects(authorize(f.args),/RUN/);
 assert(safeCronWindow(now));for(const hhmm of ['02:45','03:00','03:25','14:45','15:00','15:15'])assert(!safeCronWindow(Date.parse('2026-12-09T'+hhmm+':00Z')));
 // No fictional identifier can pass the real fixed account/worker hash.
 f=fixture();a=await authorize(f.args);let calls=0;
 await assert.rejects(execute({env:{ZS_APP_PROD_ACCOUNT_ID:'5817f07a73dbb56011012074ce1b11c5',ZS_APP_PROD_BOOTSTRAP_TOKEN:'x'.repeat(40),ZS_APP_PROD_ZONE_READ_TOKEN:'y'.repeat(40)},auth:a,fetcher:async()=>{calls++;throw Error('unexpected')},clock:()=>now}),/CONFIG/);assert.equal(calls,0);
 const wf=fs.readFileSync(path.resolve(__dirname,'..',workflow),'utf8');
 for(const name of ['deploy_closed','prepare_line_menu','migrate_apac','reserve_initial_developer']){
  const part=wf.split('\n  '+name+':\n')[1].split(/\n  [a-z_]+:\n/)[0];assert.match(part,/!inputs\.initial_release_surface/);
 }
 const job=wf.split('\n  publish_initial_surface:\n')[1];assert.match(job,/environment: app-native-business-production/);assert.match(job,/needs: offline/);assert.match(job,/github.actor_id == '357278270'/);assert.match(job,/github.run_attempt == '1'/);assert.doesNotMatch(job,/secrets\.ZS_APP_PROD_(ANALYTICS_TOKEN|MESSAGING_SECRET|KEY_SEED|LINE_LOGIN_CHANNEL_SECRET)/);
 console.log('PRODUCTION_RELEASE_EXEC_OFFLINE_OK: exact owner scope, foreign permit/mixed mode/branch/replay refusal, cron windows, job fence; no real requests');
})().catch(e=>{console.error(e);process.exitCode=1});
