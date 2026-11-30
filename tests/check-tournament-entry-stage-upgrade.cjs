'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const s=require('../scripts/tournament-entry-stage-upgrade.cjs');
const {entryUpgradeBatchPlan}=require('../scripts/tournament-entry-upgrade-batch.cjs');
const w=require('../scripts/tournament-entry-deployment-witness.cjs');
const now=Date.parse('2026-11-30T03:13:00Z'),clock=()=>now;
const env={ZS_APP_STAGE_ENTRY_UPGRADE:'20261130-entry-upgrade-approved',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:'c'.repeat(40),GITHUB_RUN_ID:'12345'};
const c={account:'a'.repeat(32),id:'00000000-0000-0000-0000-000000000000',d1Token:'synthetic-test-token-not-real',analyticsToken:'synthetic-analytics-token-not-real'};
const mode='update-schedule',surface={settings:{bindings:w.entryCoreBindings()}};
const deployment={deployments:[{id:'10000000-0000-0000-0000-000000000000',versions:[{version_id:'20000000-0000-0000-0000-000000000000',percentage:100}]}]};
const quota=(rowsRead=10,rowsWritten=20,date='2026-11-30')=>({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{dimensions:{date},sum:{rowsRead,rowsWritten}}]}]}}});
const reply=b=>({ok:true,redirected:false,json:async()=>b});
const plan=entryUpgradeBatchPlan(),proof=new Map(plan.proof);
function fixture(){const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON; CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER); CREATE TABLE app_smash_ticket_journal(operation_id TEXT,member_id TEXT,kind TEXT,source_id TEXT,delta INTEGER,at_raw TEXT,PRIMARY KEY(operation_id,member_id,kind));');db.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql'),'utf8'));return db;}
function harness(over={}){const db=fixture(),events=[],records=[];let writes=0,gets=0;const args={c,env,mode,surface,expectedVersion:s.activeVersion(deployment),read:sql=>db.prepare(sql).all(),get:async type=>{events.push(type);if(type==='bookmark')return {bookmark:'00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683'};gets++;return deployment;},fetcher:async(url,opt)=>{if(url.endsWith('/graphql')){events.push('quota');assert.equal(opt.headers.authorization,'Bearer '+c.analyticsToken);assert.equal(JSON.parse(opt.body).variables.day,'2026-11-30');return reply(quota());}events.push('ddl');assert.equal(opt.headers.authorization,'Bearer '+c.d1Token);writes++;assert.equal(records[0].phase,'preflight');assert.deepEqual(JSON.parse(opt.body).batch,plan.batch);db.exec('BEGIN IMMEDIATE');try{const result=plan.batch.map(({sql,params},i)=>({success:true,results:db.prepare(sql).all(...params),meta:{rows_read:1,rows_written:1}}));db.exec('COMMIT');if(over.loseReplyAfterCommit)return {ok:true,redirected:false,json:async()=>{throw Error('response lost after commit')}};return reply({success:true,result});}catch(e){db.exec('ROLLBACK');throw e;}},assertMain:async()=>{events.push('main');},record:x=>{records.push(x);events.push(x.phase);},now:clock,...over};return {db,events,records,args,writes:()=>writes,gets:()=>gets};}
(async()=>{
 assert.equal(s.requested({},mode),false);assert.equal(s.requested(env,mode),true);assert.equal(s.requested({...env,ZS_APP_STAGE_ANALYTICS_TOKEN:c.analyticsToken},mode),true);
 for(const token of [undefined,'','short','invalid token that is long enough',c.d1Token]){let calls=0;await assert.rejects(()=>s.readDailyQuota({...c,analyticsToken:token},async()=>{calls++;return reply(quota());},now),/QUOTA_CREDENTIAL/);assert.equal(calls,0);}
 await assert.rejects(()=>s.readDailyQuota({...c,workerToken:c.analyticsToken},async()=>{throw Error('unexpected call')},now),/QUOTA_CREDENTIAL/);
 let quotaCalls=0;await assert.rejects(()=>s.readDailyQuota(c,async(url,opt)=>{quotaCalls++;assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(opt.headers.authorization,'Bearer '+c.analyticsToken);return reply({errors:[{message:'denied'}]});},now),/QUOTA_UNKNOWN/);assert.equal(quotaCalls,1);
 for(const e of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/test'},{GITHUB_EVENT_NAME:'pull_request'},{ZS_APP_STAGE_ENTRY_UPGRADE:'20261129-entry-core-approved'},{ZS_APP_STAGE_ENTRY_CORE:'20261129-entry-core-approved'},{ZS_APP_STAGE_RECEIPT_MANAGEMENT:'anything'},{GITHUB_SHA:''},{ZS_APP_STAGE_SETUP_ACTIVATION:'different'}])assert.throws(()=>s.requested({...env,...e},mode),/APPROVAL_SCOPE|COMBINED_ACTIVATION/);
 for(const b of [null,{},quota(null),quota(-1),quota(1,1,'2026-11-29'),{...quota(),errors:[{message:'denied'}]}])await assert.rejects(()=>s.readDailyQuota(c,async()=>reply(b),now),/QUOTA_UNKNOWN/);
 await assert.rejects(()=>s.readDailyQuota(c,async()=>{throw Error('denied')},now),/QUOTA_UNKNOWN/);
 const q=await s.readDailyQuota(c,async()=>reply(quota()),now);assert(s.requireQuota(q,now));assert.throws(()=>s.requireQuota({...q,rowsRead:3500000},now),/QUOTA_RESERVE/);assert.throws(()=>s.requireQuota({...q,rowsWritten:70000},now),/QUOTA_RESERVE/);assert.throws(()=>s.requireQuota(q,now+360001),/QUOTA_UNKNOWN/);
 const budget=s.createReadBudget({...q,rowsRead:3499990,rowsWritten:69900},now);budget.note({rowsRead:9,rowsWritten:0});budget.assertOpen();assert.throws(()=>budget.assertWriteReserve(100),/QUOTA_RESERVE/);budget.note({rowsRead:1,rowsWritten:0});assert.throws(()=>budget.assertOpen(),/QUOTA_RESERVE/);const unknownBudget=s.createReadBudget(q,now);unknownBudget.note({rowsRead:null,rowsWritten:0});assert.throws(()=>unknownBudget.assertOpen(),/QUOTA_METADATA_UNKNOWN/);
 assert.throws(()=>s.activeVersion({deployments:[{...deployment.deployments[0],versions:[{version_id:deployment.deployments[0].versions[0].version_id,percentage:50},{version_id:'30000000-0000-0000-0000-000000000000',percentage:50}]}]}),/WORKER_VERSION_UNKNOWN/);
 assert.throws(()=>s.boundedSize([{tournaments:1,applications:1,players:1001,player_claims:1,operations:1}]),/MIGRATION_SIZE/);
 let h=harness({budget:s.createReadBudget(q,now)});try{const r=await s.runUpgrade(h.args);assert.equal(r.status,'batch_confirmed');assert.equal(r.rowsRead,59);assert.deepEqual(h.args.budget.summary(),{rowsRead:69,rowsWritten:79});assert.equal(h.writes(),1);assert.equal(w.entrySchemaState(h.args.read),'current');assert.deepEqual(h.events,['quota','deployment','bookmark','main','deployment','preflight','ddl','ddl_confirmed']);assert.equal(h.records[0].revision,env.GITHUB_SHA);await assert.rejects(()=>s.runUpgrade(h.args),/SCHEMA_NOT_LEGACY_NO_RETRY/);assert.equal(h.writes(),1);}finally{h.db.close();}
 for(const over of [{fetcher:async()=>reply(quota(3500000))},{fetcher:async()=>reply({errors:[{message:'permission denied'}]})},{get:async()=>null},{get:async t=>t==='deployment'?deployment:{}},{assertMain:async()=>{throw Error('main changed');}},{surface:{settings:{bindings:[]}}}]){h=harness(over);try{await assert.rejects(()=>s.runUpgrade(h.args));assert.equal(h.writes(),0);assert.equal(w.entrySchemaState(h.args.read),'legacy');}finally{h.db.close();}}
 let n=0;h=harness({get:async t=>t==='bookmark'?{bookmark:'valid-bookmark-12345'}:n++===0?deployment:{deployments:[{...deployment.deployments[0],id:'40000000-0000-0000-0000-000000000000'}]}});try{await assert.rejects(()=>s.runUpgrade(h.args),/DEPLOYMENT_CHANGED/);assert.equal(h.writes(),0);}finally{h.db.close();}
 n=0;h=harness({fetcher:async(url)=>{if(url.endsWith('/graphql'))return reply(quota());n++;throw Error('response lost');}});try{await assert.rejects(()=>s.runUpgrade(h.args),/DDL_RESULT_UNKNOWN_NO_RETRY/);assert.equal(n,1);assert.equal(h.records.length,1);}finally{h.db.close();}
 // A separate, exact manual dashboard witness does not require Analytics.
 const line='entry-quota-witness: 2026-11-30T03:13:00.000Z read=10 written=20';
 const witness=s.parseQuotaWitness('approved-entry-upgrade-20261130: stage\n\n'+line);
 assert.equal(witness.source,'operator-dashboard');assert.equal(s.parseQuotaWitness('ordinary'),null);
 for(const x of [line+'\n'+line,line.replace('10','-1'),line.replace('10','1e3'),line.replace('20','9007199254740992'),line.replace('11-30','11-31'),line.replace('read=10','read=')])assert.throws(()=>s.parseQuotaWitness(x),/QUOTA_WITNESS/);
 assert.equal(await s.quotaForUpgrade({...c,analyticsToken:undefined},async()=>{throw Error('must not call Analytics');},witness,now),witness);
 await assert.rejects(()=>s.quotaForUpgrade(c,async()=>reply(quota()),witness,now+300001),/QUOTA_UNKNOWN/);
 await assert.rejects(()=>s.quotaForUpgrade(c,async()=>reply(quota()),{...witness,rowsRead:3500000},now),/QUOTA_RESERVE/);
 h=harness({quotaWitness:witness,budget:s.createReadBudget(witness,now)});try{await s.runUpgrade(h.args);assert.equal(h.writes(),1);assert(!h.events.includes('quota'));assert.equal(h.records[0].source,'operator-dashboard');}finally{h.db.close();}
 let elapsed=0;h=harness({quotaWitness:witness,budget:s.createReadBudget(witness,now),now:()=>now+elapsed,assertMain:async()=>{elapsed=300001;}});try{await assert.rejects(()=>s.runUpgrade(h.args),/QUOTA_UNKNOWN/);assert.equal(h.writes(),0);assert.equal(w.entrySchemaState(h.args.read),'legacy');}finally{h.db.close();}
 console.log('PASS explicit dashboard quota witness: strict parsing, reserve, expiry before DDL, no Analytics call');
 // Distinguish a lost response AFTER a committed migration from a failure before
 // execution. Current schema permits a later upload-only recovery, never another DDL.
 h=harness({loseReplyAfterCommit:true});try{
  h.db.exec("INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('existing','架空既存大会','2027-02-01','架空会場'); INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count) VALUES('existing','s','シングルス',1); INSERT INTO app_entry_applications(application_id,tournament_id,category_id,owner_member_id,status) VALUES('existing-app','existing','s','a','approved'); INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES('existing-app','existing',1,'a')");
  const old=h.db.prepare('SELECT * FROM app_entry_applications').all();
  await assert.rejects(()=>s.runUpgrade(h.args),/DDL_RESULT_UNKNOWN_NO_RETRY/);
  assert.equal(h.writes(),1);assert.equal(h.records.length,1);
  assert.equal(w.inspectEntryDeployment(h.args.read,{expect:'ready',version:'current'}),'ready');
  assert.deepEqual(h.db.prepare('SELECT * FROM app_entry_applications').all(),old);
  assert.equal(h.db.prepare('SELECT category_id FROM app_entry_player_claims').get().category_id,'s');
  await assert.rejects(()=>s.runUpgrade(h.args),/SCHEMA_NOT_LEGACY_NO_RETRY/);
  assert.equal(h.writes(),1);
  console.log('PASS committed migration with lost HTTP response: retained application and claim, current-only reconciliation, no second DDL');
 }finally{h.db.close();}
 console.log('PASS approved stage upgrade: account day quota, reserve, exclusive markers, active version/bookmark/main fence, exact legacy, bounded size, real SQLite migration through injected transport, unknown result no retry');
})().catch(e=>{console.error(e);process.exitCode=1;});
