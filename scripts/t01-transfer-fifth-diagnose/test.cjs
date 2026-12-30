'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),pr=require('./proof.cjs'),e=require('./entry.cjs'),p=require('../t01-transfer-begin-smoke/t01-transfer-cold-provider.cjs'),g=require('../t01-transfer-begin-smoke/t01-transfer-cold-gate.cjs'),fourth=require('../t01-transfer-begin-smoke/fourth-stop-proof.cjs'),old=require('../t01-transfer-retained/old-stop-proof.cjs'),third=require('../t01-transfer-cold-smoke/third-stop-proof.cjs'),cfg=require('../../candidate/scripts/t01-transfer-isolated-fixture.cjs');
const F=pr.F,now=F.end+2000,main='a'.repeat(40),permit=9999999999,run=99999999999,created=new Date(now-1000).toISOString(),log=fs.readFileSync(__dirname+'/fifth-log-fixture.log','utf8');
assert(pr.stopped(log));assert.throws(()=>pr.stopped(log.replace('"status":403','"status":200')));assert.throws(()=>pr.stopped(log.replace('"dispatches":1','"dispatches":2')));
const empty={run:{accountId:p.ACCOUNT,dry:true,status:'COMPLETED'},statistics:{abr_level:1},events:{count:0,events:[]}};
assert.equal(pr.telemetry(empty).kind,'NO_TARGET_EVENT');
const event={dataset:'cloudflare-workers',$metadata:{service:p.NAME,type:'cf-worker-event'},$workers:{scriptName:p.NAME,scriptVersion:{id:F.version},eventType:'fetch',outcome:'ok',cpuTimeMs:3,wallTimeMs:238,event:{request:{headers:{'x-zs-t01-trace':F.trace},url:p.ORIGIN+'/d1-app/v1/auth/liff/challenge',method:'POST'},response:{status:403}}}};
const withEvent=x=>({...empty,events:{count:1,events:[x]}});
assert.equal(pr.telemetry(withEvent(event)).kind,'EXACT_TARGET_REFUSED');assert.equal(pr.telemetry(withEvent({...event,$workers:{...event.$workers,scriptVersion:{id:fourth.FOURTH.version}}})).kind,'PRIOR_VERSION_REFUSED');
assert.throws(()=>pr.telemetry(withEvent({...event,$workers:{...event.$workers,scriptVersion:{id:'unknown'}}})));assert.throws(()=>pr.telemetry({...empty,statistics:{abr_level:2}}));
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');sql.exec(cfg.fixtureSql(old.OLD.fixtureId,old.OLD.candidate));
 const browser='e'.repeat(64),challenge='f'.repeat(64),at=Math.floor(old.OLD.authAt/1000);
 sql.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(browser,at+3600);sql.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) VALUES(?,?,?)').run(challenge,browser,at+300);
 const browser3='a'.repeat(64),challenge3='b'.repeat(64),at3=Math.floor(third.THIRD.authIntent/1000);sql.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(browser3,at3+3600);sql.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) VALUES(?,?,?)').run(challenge3,browser3,at3+300);
 const at4=Math.floor(fourth.calls[0].intent/1000),ex4=Math.floor(fourth.calls[1].intent/1000),begin4=Math.floor(fourth.calls[3].intent/1000),browser4='1'.repeat(64),challenge4='2'.repeat(64),session4='3'.repeat(64);
 sql.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(browser4,ex4+3196800);
 sql.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at,claimed_at,completed_at) VALUES(?,?,?,?,?)').run(challenge4,browser4,at4+300,ex4,ex4);
 sql.prepare('INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?,?)').run(session4,challenge4,browser4,'4'.repeat(64),'fictional-ciphertext-0000000000000000','5'.repeat(64),ex4+500,'T01-ADMIN');
 sql.prepare('INSERT INTO app_session_windows(browser_hash,session_hash,source,subject_fingerprint,started_at,last_used_at) VALUES(?,?,?,?,?,?)').run(browser4,session4,'liff','6'.repeat(64),ex4,begin4);
 const oldPdf=fourth.oldPdf,oldFile=oldPdf.files[0];
 sql.prepare('INSERT INTO app_entry_upload_sets VALUES(?,?,?,?,?,?,?,?,?)').run(oldPdf.uploadId,'T01-ADMIN',oldPdf.tournamentId,oldPdf.purpose,oldPdf.expectedVersion,'7'.repeat(64),begin4,begin4+900,'open');
 sql.prepare('INSERT INTO app_entry_upload_files VALUES(?,?,?,?,?,?,?,?,?)').run(oldPdf.uploadId,oldFile.fileNo,oldFile.kind,oldFile.name,oldFile.replaceVersion,oldFile.splitCount,oldFile.sizeBytes,oldFile.contentHash,Math.ceil(oldFile.sizeBytes/87381));
const rows=()=>pr.sql.map(x=>sql.prepare(x.sql).all(...x.params));
assert.equal(pr.database(rows()).newAuthRows,0);
const t=Math.floor(F.intent/1000);sql.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run('8'.repeat(64),t+3600);sql.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) VALUES(?,?,?)').run('9'.repeat(64),'8'.repeat(64),t+300);assert.equal(pr.database(rows()).newAuthRows,1);
const beforeTamper=rows();sql.prepare("UPDATE app_entry_upload_sets SET state='expired'").run();assert.throws(()=>pr.database(rows()));
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:p.REPO,GITHUB_REPOSITORY_ID:String(p.REPO_ID),GITHUB_ACTOR_ID:String(p.OWNER),GITHUB_EVENT_NAME:'issue_comment',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'execute',GITHUB_WORKFLOW_REF:p.REPO+'/'+e.W+'@refs/heads/main',GITHUB_WORKFLOW_SHA:main,GITHUB_SHA:main,GITHUB_RUN_ID:String(run),ZS_ISOLATED_ACCOUNT_ID:p.ACCOUNT,GH_TOKEN:'g'.repeat(40),ZS_ISOLATED_PROVISION_TOKEN:'p'.repeat(40),ZS_ISOLATED_ANALYTICS_TOKEN:'r'.repeat(40)};
const a={action:'created',repository:{id:p.REPO_ID,full_name:p.REPO},sender:{id:p.OWNER},issue:{number:p.ISSUE,state:'open'},comment:{id:permit,user:{id:p.OWNER},author_association:'OWNER',body:e.command(main),created_at:created,updated_at:created}};
const c=e.authorize(env,a,now);for(const x of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_ACTOR_ID:'1'},{GITHUB_REF:'refs/heads/test'},{ZS_ISOLATED_PROVISION_TOKEN:env.ZS_ISOLATED_ANALYTICS_TOKEN}])assert.throws(()=>e.authorize({...env,...x},a,now));assert.throws(()=>e.authorize(env,a,F.end-1));
const repo={id:p.REPO_ID},app={number:1282,state:'open',draft:true,merged:false,head:{sha:p.CANDIDATE,ref:'q29-t01-tournament-document-capacity',repo},base:{ref:'main',repo}};
const ci=Object.entries(g.CI).map(([workflow_id,id])=>({workflow_id:Number(workflow_id),id,head_sha:p.CANDIDATE,head_branch:app.head.ref,repository:repo,head_repository:repo,event:'pull_request',run_attempt:1,status:'completed',conclusion:'success'}));
const r=(id,m,w,wid)=>({id,head_sha:m,path:w,workflow_id:wid,repository:repo,head_repository:repo,head_branch:'main',event:'issue_comment',run_attempt:1,actor:{id:p.OWNER},triggering_actor:{id:p.OWNER}});
const current={...r(run,main,e.W,314),display_title:e.title(permit),status:'in_progress',conclusion:null},previous={...r(F.run,F.main,p.WORKFLOW,F.workflowId),display_title:'T01 transfer begin PDF smoke '+F.permit,status:'completed',conclusion:'failure'};
const proof={main:{object:{sha:main}},current,workflow:{id:314,path:e.W,state:'active'},runs:{total_count:1,workflow_runs:[current]},comment:{...a.comment,issue_url:'https://api.github.com/repos/'+p.REPO+'/issues/'+p.ISSUE},previous,jobs:{total_count:2,jobs:[{id:F.offline,run_id:F.run,name:'offline',status:'completed',conclusion:'success'},{id:F.job,run_id:F.run,name:'execute',status:'completed',conclusion:'failure'}]},app,ci:{total_count:8,workflow_runs:ci}};
assert(e.gate(c,proof,now));assert.throws(()=>e.gate(c,{...proof,runs:{total_count:2,workflow_runs:[current,{...current,id:1}]}},now));assert.throws(()=>e.gate(c,{...proof,app:{...app,draft:false}},now));assert.throws(()=>e.gate(c,{...proof,previous:{...previous,conclusion:'success'}},now));
assert(pr.sql.every(x=>/^SELECT /.test(x.sql)&&x.params.every(y=>typeof y==='string')));
if(process.argv[2]){
 const art=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const v={id:F.version,main_module:'worker.mjs',compatibility_date:'2026-11-24',urls:[],modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(art.source).toString('base64')}],bindings:p.bindings(F.db,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},F.start+880000)};
 assert(pr.version(v,now));assert.throws(()=>pr.version({...v,id:fourth.FOURTH.version},now));
 const inputs=beforeTamper,reply=result=>Response.json({success:true,result}),gh='https://api.github.com/repos/'+p.REPO+'/',cf='https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT;
 const docs={'git/ref/heads/main':proof.main,['actions/runs/'+run]:current,['actions/workflows/'+e.W.split('/').at(-1)]:proof.workflow,['actions/workflows/'+e.W.split('/').at(-1)+'/runs?event=issue_comment&per_page=100']:proof.runs,['issues/comments/'+permit]:proof.comment,['actions/runs/'+F.run]:previous,['actions/runs/'+F.run+'/jobs?filter=latest&per_page=100']:proof.jobs,'pulls/1282':app,['actions/runs?event=pull_request&head_sha='+p.CANDIDATE+'&per_page=100']:proof.ci};
 let reads=0,traces=0;const fetcher=async(url,o)=>{
 if(url.startsWith(gh)){assert.equal(o.method,'GET');assert.equal(o.headers.authorization,'Bearer '+c.gh);return Response.json(docs[url.slice(gh.length)]);}
 assert(url.startsWith(cf));const q=url.slice(cf.length),worker='/workers/workers/'+F.worker,db='/d1/database/'+F.db;
 if(o.method==='POST'){if(q==='/workers/observability/telemetry/query'){assert.equal(o.headers.authorization,'Bearer '+c.ro);assert.deepEqual(JSON.parse(o.body),pr.window);traces++;return reply(empty);}assert.equal(q,db+'/query');assert.equal(o.headers.authorization,'Bearer '+c.cf);assert.deepEqual(JSON.parse(o.body).batch,pr.sql);reads++;return reply(inputs.map(results=>({success:true,results,meta:{rows_read:1,rows_written:0}})));}
 if(q===worker)return reply({...p.workerBody,id:F.worker,deployed_on:'2026-12-30T21:38:02Z',references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]}});
 if(q===db)return reply({uuid:F.db,name:p.DBNAME});
 const vs=[...fourth.prior,{version:F.version,deployment:F.deployment}].reverse();
 if(q===worker+'/versions?page=1&per_page=100')return Response.json({success:true,result:vs.map(x=>({id:x.version})),result_info:{page:1,per_page:100,total_count:vs.length}});
 if(q==='/workers/scripts/'+p.NAME+'/deployments')return reply({deployments:vs.map(x=>({id:x.deployment,versions:[{version_id:x.version,percentage:100}]}))});
 if(q===worker+'/versions/'+F.version+'?include=modules')return reply(v);
 if(q==='/observability/usage/limit')return reply({plan:'free',status:'normal',sample_rate:1,limit:{unit:'events',daily:200000}});
 if(q.startsWith('/workers/observability/usage?'))return reply({events:0,breakdown:[]});
 throw Error('unexpected endpoint');
 };
 e.execute(c,{fetcher,clock:()=>now,loadLog:async id=>({requestedJobId:id,content:log}),quota:async()=>({day:'2026-12-30',observedAt:new Date(now).toISOString(),rowsRead:1,rowsWritten:1,withinReserve:true})}).then(x=>{assert.equal(x.rowsWritten,0);assert.equal(x.appRequests,0);assert.equal(reads,1);assert.equal(traces,1);console.log('PASS exact artifact and whole diagnostic transport mock');}).catch(x=>{console.error(x);process.exitCode=1;});
}
sql.close();console.log('PASS fixed fifth stop, exact telemetry refusal classification, no-event, fictional old-state preservation, changed-auth and changed-business refusal, scoped owner and one-use gates.');
