'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const w=require('../scripts/tournament-entry-deployment-witness.cjs');
const schema=fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql'),'utf8');
const base=`PRAGMA foreign_keys=ON; CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER); INSERT INTO members VALUES('fictional','U00000000000000000000000000000000',1,1); CREATE TABLE app_smash_ticket_journal(operation_id TEXT,member_id TEXT,kind TEXT,source_id TEXT,delta INTEGER,at_raw TEXT,PRIMARY KEY(operation_id,member_id,kind)); INSERT INTO app_smash_ticket_journal VALUES('old','fictional','tournament','old-event',2,'2026-11-01T00:00:00.000Z');`;
const db=new DatabaseSync(':memory:');db.exec(base);
const read=s=>{assert.match(s,/^SELECT /);assert(!s.includes(';'));return db.prepare(s).all();};
const before=JSON.stringify(read("SELECT * FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name"));
assert.equal(w.inspectEntryDeployment(read),'absent');
db.exec("CREATE TABLE app_entry_partial(id TEXT)");assert.throws(()=>w.inspectEntryDeployment(read),/SCHEMA_MISMATCH/);db.exec('DROP TABLE app_entry_partial');
db.exec("INSERT INTO app_smash_ticket_journal VALUES('forged','fictional','tournament_entry','cup',5,'2026-11-01T00:00:00.000Z')");assert.throws(()=>w.inspectEntryDeployment(read),/ORPHAN_REWARD/);db.exec("DELETE FROM app_smash_ticket_journal WHERE operation_id='forged'");
db.exec(schema);assert.equal(w.inspectEntryDeployment(read,{expect:'fresh'}),'fresh');assert.throws(()=>w.inspectEntryDeployment(read),/ALREADY_PRESENT/);
assert.equal(JSON.stringify(read("SELECT * FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT GLOB 'app_entry_*' ORDER BY name")),before);assert.equal(read('SELECT SUM(delta) AS n FROM app_smash_ticket_journal')[0].n,2);
assert.throws(()=>db.exec(schema));assert.equal(w.inspectEntryDeployment(read,{expect:'fresh'}),'fresh');
db.exec("INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('cup','架空大会','2026-11-01','架空体育館'); INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count) VALUES('cup','cat','架空種目',1); INSERT INTO app_entry_applications(application_id,tournament_id,category_id,owner_member_id,status) VALUES('app','cup','cat','fictional','approved'); INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES('app','cup',1,'fictional')");
assert.throws(()=>w.inspectEntryDeployment(read,{expect:'fresh'}),/NOT_FRESH/);assert.equal(w.inspectEntryDeployment(read,{expect:'ready'}),'ready');
db.exec("DELETE FROM app_entry_player_claims WHERE application_id='app'");assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready'}),/CLAIM_MISMATCH/);db.exec("INSERT INTO app_entry_player_claims VALUES('cup','fictional','app')");
db.exec("INSERT INTO app_entry_reward_receipts VALUES('cup','fictional','app',1,'2026-11-01T15:00:00.000Z','2026-11-01T15:00:00.000Z','run')");assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready'}),/REWARD_MISMATCH/);
db.exec("INSERT INTO app_smash_ticket_journal VALUES('SMASH-ENTRY:cup','fictional','tournament_entry','cup',5,'2026-11-01T15:00:00.000Z')");assert.equal(w.inspectEntryDeployment(read,{expect:'ready'}),'ready');
db.exec("UPDATE app_entry_applications SET status='rejected' WHERE application_id='app'");assert.equal(w.inspectEntryDeployment(read,{expect:'ready'}),'ready');
db.exec("UPDATE app_smash_ticket_journal SET delta=6 WHERE kind='tournament_entry'");assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready'}),/REWARD_MISMATCH/);db.exec("UPDATE app_smash_ticket_journal SET delta=5 WHERE kind='tournament_entry'");
db.exec('DROP TRIGGER app_entry_reward_no_update');assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready'}),/SCHEMA_MISMATCH/);
console.log('PASS tournament entry deployment preflight: absent/fresh/ready, partial schema, exact definitions, existing rows/objects, no reapply, claims, reward receipts and retained credits');
// Also use the existing project's actual schema assembly and duty-ticket SQL,
// rather than only minimal fixtures. No existing rows are changed by entry DDL.
const full=new DatabaseSync(':memory:');
try{
 full.exec('PRAGMA foreign_keys=ON');
 full.exec(require('../scripts/app-native-business-stage.cjs').schemaText());
 full.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/my-smash-candidate.sql'),'utf8'));
 const readFull=s=>full.prepare(s).all();
 const prior=JSON.stringify(readFull("SELECT * FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name"));
 const tables=readFull("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map(r=>r.name);
 const snapshot=()=>JSON.stringify(tables.map(t=>[t,readFull('SELECT * FROM '+t)]));
 const data=snapshot();
 assert.equal(w.inspectEntryDeployment(readFull),'absent');full.exec(schema);
 assert.equal(w.inspectEntryDeployment(readFull,{expect:'fresh'}),'fresh');
 full.exec('BEGIN IMMEDIATE');full.exec(w.migrationSql());full.exec('COMMIT');
 assert.equal(w.inspectEntryDeployment(readFull,{expect:'fresh',version:'current'}),'fresh');
 assert.equal(snapshot(),data);assert.equal(JSON.stringify(readFull("SELECT * FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT GLOB 'app_entry_*' ORDER BY name")),prior);
 console.log('PASS actual existing schema assembly + existing tournament duty journal: additive only, existing definitions and data unchanged');
}finally{full.close();}

// The real ordinary D1 stage transport accepts SELECT + no semicolon only.
// Exercise BOTH installed capacity schema variants through that exact boundary,
// with real old-inline metadata plus tampered published manifests, not mocks.
const capDb=new DatabaseSync(':memory:');
try{
 capDb.exec(base);capDb.exec(schema);capDb.exec('BEGIN');capDb.exec(w.migrationSql());capDb.exec('COMMIT');
 capDb.exec("INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('capacity-cup','架空大会','2026-11-01','架空体育館')");
 const h='a'.repeat(64),ts='2026-11-01T00:00:00.000Z';
 capDb.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run('guide-op','fictional',h,'{"_entryWriteVersion":2}',ts);
 capDb.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run('original-op','fictional',h,'{"_entryWriteVersion":2}',ts);
 capDb.prepare('INSERT INTO app_entry_guidance_originals VALUES(?,?,?,?,?,?)').run('capacity-cup',1,'guide-op',h,'AA==',1);
 capDb.prepare('INSERT INTO app_entry_originals VALUES(?,?,?,?,?,?)').run('capacity-cup',1,'original-op',h,'AA==',1);
 const insert=capDb.prepare('INSERT INTO app_entry_tournament_operations VALUES(?,?,?,?,?,?,?,?)');
 const docs=[{kind:'guidance',version:1,contentHash:h,sizeBytes:1},{kind:'template',version:1,contentHash:h,sizeBytes:1}];
 const record=(op,version,manifest,legacy=false)=>insert.run(op,'capacity-cup','fictional',h,ts,'{}','{}',JSON.stringify({_entryWriteVersion:2,registrationMode:'simple-v1',version,[legacy?'originals':'publicDocuments']:manifest}));
 record('legacy-manifest',1,docs,true);
 capDb.exec(fs.readFileSync(w.capacityMigrationFile,'utf8'));
 const capRead=sql=>{assert.match(sql,/^SELECT /);assert(!sql.includes(';'));return capDb.prepare(sql).all();};
 for(const version of ['capacity','capacity-upload']){
  if(version==='capacity-upload')capDb.exec(fs.readFileSync(w.uploadMigrationFile,'utf8'));
  assert.equal(w.entrySchemaState(capRead),version);
  const beforeRead=JSON.stringify(capRead('SELECT total_changes() AS n'));
  assert.equal(w.inspectEntryDeployment(capRead,{expect:'ready',version}),'ready');
  assert.equal(JSON.stringify(capRead('SELECT total_changes() AS n')),beforeRead);
  for(const [i,bad] of [[0,{...docs[0],sizeBytes:2}],[1,{...docs[1],contentHash:'b'.repeat(64)}],[0,{...docs[0],kind:'other'}]]){
   capDb.exec('BEGIN');try{const changed=docs.map((x,j)=>j===i?bad:x);record('tampered-manifest',2,changed);assert.throws(()=>w.inspectEntryDeployment(capRead,{expect:'ready',version}),/CAPACITY_MANIFEST/);}finally{capDb.exec('ROLLBACK');}
  }
 }
 console.log('PASS actual capacity/capacity-upload ordinary SELECT-only transport; valid old manifest and tampering refusal; no writes');
}finally{capDb.close();}

// Activation is explicit and isolated; regular deploys do not request DDL.
assert.equal(w.entryCoreRequest('', 'push','1','refs/heads/main','update-schedule'),false);
const marker='20261129-entry-core-approved';
assert.equal(w.entryCoreRequest(marker,'push','1','refs/heads/main','update-schedule'),true);
for(const args of [[marker,'pull_request','1','refs/heads/main','update-schedule'],[marker,'push','2','refs/heads/main','update-schedule'],[marker,'push','1','refs/heads/other','update-schedule'],[marker,'push','1','refs/heads/main','inspect'],['wrong','push','1','refs/heads/main','update-schedule']])assert.throws(()=>w.entryCoreRequest(...args),/APPROVAL_REQUIRED/);
const sf=bindings=>({settings:{bindings}});
assert.equal(w.entryCoreFromSurface(sf([])),false);assert.equal(w.entryCoreFromSurface(sf(w.entryCoreBindings())),true);
for(const extra of [{name:'APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED',type:'plain_text',text:'true'},{name:'APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED',type:'plain_text',text:'true'},{name:'APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED',type:'plain_text',text:'true'},{name:'APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED',type:'plain_text',text:'true'}])assert.throws(()=>w.entryCoreFromSurface(sf([...w.entryCoreBindings(),extra])),/CORE_SURFACE/);
assert.throws(()=>w.entryCoreFromSurface(sf([...w.entryCoreBindings(),...w.entryCoreBindings()])),/CORE_SURFACE/);
assert.throws(()=>w.entryCoreFromSurface(sf([{...w.entryCoreBindings()[0],text:'false'}])),/CORE_SURFACE/);
// Stage-only HTTP exception: fixed build opt-in, identity and side-effect fences.
const policy=require('../d1-staging/app-native/tournament-entry-release-policy.cjs');
const stage={APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',ZS_APP_STAGE_AUTH_ONLY:'true',ZS_APP_STAGE_SETUP_ONLY:'true',ZS_APP_STAGE_MEMBER_ENABLED:'true',APP_NATIVE_LIFF_ENABLED:'true',LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_LIFF_ID:'2012771887-50YzlwL5',APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629',APP_NATIVE_BFF_ORIGIN:'https://zenryoku-smash-app-native-business-stage.fixture.workers.dev'};
const stageOpt={entryStageValidation:true};
assert.equal(policy.ENTRY_RELEASE_PAUSED,true);assert.equal(policy.ENTRY_STAGE_VALIDATION,true);
assert.equal(policy.entryStageValidationAllowed(stage,stageOpt,false,false),true);
assert.equal(policy.entryReleasePaused(stage,stageOpt),true,'build option alone does not bypass scheduled fence');
for(const [key,value] of Object.entries(stage)){assert.equal(policy.entryStageValidationAllowed({...stage,[key]:undefined},stageOpt,false,false),false,key);}
for(const extra of [{ZS_APP_PRODUCTION_RELEASE_ENABLED:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_OTHER_ENABLED:'unexpected'},{APP_NATIVE_BFF_ORIGIN:'https://production.example.invalid'},{LINE_LOGIN_CHANNEL_ID:'wrong'}])assert.equal(policy.entryStageValidationAllowed({...stage,...extra},stageOpt,false,false),false,JSON.stringify(extra));
assert.equal(policy.entryStageValidationAllowed(stage,{},false,false),false);assert.equal(policy.entryStageValidationAllowed(stage,stageOpt,true,false),false);assert.equal(policy.entryStageValidationAllowed(stage,stageOpt,false,true),false);
// The independently approved menu pair does not weaken the old exception.
const menuStage={...stage,ZS_APP_STAGE_MESSAGING_ENABLED:'true',ZS_APP_STAGE_CRON_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true'};
const menuOpt={...stageOpt,entryStageMenuValidation:true};
assert.equal(policy.entryStageMenuValidationAllowed(menuStage,menuOpt,false),true);
assert.equal(policy.entryStageValidationAllowed(menuStage,menuOpt,false,false),false);
assert.equal(policy.entryReleasePaused(menuStage,menuOpt),true);
assert.equal(policy.entryStageMenuValidationAllowed(menuStage,stageOpt,false),false);
assert.equal(policy.entryStageMenuValidationAllowed(menuStage,menuOpt,true),false);
for(const key of Object.keys(menuStage))assert.equal(policy.entryStageMenuValidationAllowed({...menuStage,[key]:undefined},menuOpt,false),false,key);
for(const extra of [{APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_OTHER_ENABLED:'true'},{ZS_APP_PRODUCTION_RELEASE_ENABLED:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true'},{APP_NATIVE_MESSAGING_CHANNEL_ID:'2012602642'}])assert.equal(policy.entryStageMenuValidationAllowed({...menuStage,...extra},menuOpt,false),false,JSON.stringify(extra));
const masked=policy.entryReleaseEnvironment(menuStage,true);assert.equal(masked.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED,'false');
assert.equal(policy.entryStageMenuValidationAllowed(masked,menuOpt,false),false);
console.log('PASS stage menu exception: separate opt-in, exact pair, production/send/reward refused, publication fence retained');
const from='2026-12-16T15:00:00.000Z',benefitOpt={...menuOpt,entryStageBenefitsValidation:true};
const benefitEnv={...menuStage,APP_NATIVE_MY_SMASH_ENABLED:'true',APP_NATIVE_MY_SMASH_STORE_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM:from};
assert.equal(policy.entryStageBenefitsValidationAllowed(benefitEnv,benefitOpt,false),true);
assert.equal(policy.entryStageMenuValidationAllowed(benefitEnv,benefitOpt,false),true);
assert.equal(policy.entryStageValidationAllowed(benefitEnv,benefitOpt,false,false),false);
assert.equal(policy.entryStageBenefitsValidationAllowed(benefitEnv,benefitOpt,true),false);
assert.equal(policy.entryStageBenefitsValidationAllowed(benefitEnv,menuOpt,false),false);
for(const key of Object.keys(benefitEnv).filter(k=>!k.includes('MENU')))assert.equal(policy.entryStageBenefitsValidationAllowed({...benefitEnv,[key]:undefined},benefitOpt,false),false,key);
for(const patch of [{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM:'2026-02-30T00:00:00.000Z'},{APP_NATIVE_TOURNAMENT_ENTRY_OTHER_ENABLED:'true'},{ZS_APP_PRODUCTION_RELEASE_ENABLED:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'false'}])assert.equal(policy.entryStageBenefitsValidationAllowed({...benefitEnv,...patch},benefitOpt,false),false);
const noMenu={...benefitEnv};delete noMenu.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED;delete noMenu.APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED;
assert.equal(policy.entryStageBenefitsValidationAllowed(noMenu,benefitOpt,false),true);
assert.equal(policy.entryStageMenuValidationAllowed(noMenu,benefitOpt,false),false);
for(const [send,rewards] of [['true','false'],['false','true'],['false','false']]){
 const paused={...benefitEnv,APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:send,APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:rewards};
 assert.equal(policy.entryStageBenefitsValidationAllowed(paused,benefitOpt,false),true);
 assert.equal(policy.entryStageMenuValidationAllowed(paused,benefitOpt,false),true);
 const pausedSurface=sf([...w.entryCoreBindings(),...w.entryStageMenuBindings(),...w.entryStageBenefitsBindings(from,send,rewards)]);
 assert.deepEqual(w.entryStageBenefitsStateFromSurface(pausedSurface),{from,send,rewards});assert.equal(w.entryStageBenefitsFromSurface(pausedSurface),from);
}
const benefitBindings=w.entryStageBenefitsBindings(from);
assert.equal(w.entryStageBenefitsFromSurface(sf([...w.entryCoreBindings(),...benefitBindings])),from);
assert.equal(w.entryStageCoreFromSurface(sf([...w.entryCoreBindings(),...benefitBindings])),true);
assert.equal(w.entryStageMenuFromSurface(sf([...w.entryCoreBindings(),...w.entryStageMenuBindings(),...benefitBindings])),true);
assert.throws(()=>w.entryCoreFromSurface(sf([...w.entryCoreBindings(),...benefitBindings])),/CORE_SURFACE/);
for(const b of [benefitBindings,[...w.entryCoreBindings(),benefitBindings[0]],[...w.entryCoreBindings(),...benefitBindings,benefitBindings[0]]])assert.throws(()=>w.entryStageBenefitsFromSurface(sf(b)),/ENTRY_DEPLOYMENT_/);
console.log('PASS approved benefit candidate: exact bindings, fixed boundary, old core strict, production refused');
const deploy=require('../scripts/app-native-business-stage.cjs');
const core=w.entryCoreBindings(),pair=w.entryStageMenuBindings(),surfaceMenu=sf([...core,...pair]);
assert.equal(w.entryStageMenuFromSurface(sf(core)),false);
assert.equal(w.entryStageMenuFromSurface(surfaceMenu),true);
assert.equal(w.entryStageCoreFromSurface(surfaceMenu),true);
assert.throws(()=>w.entryCoreFromSurface(surfaceMenu),/CORE_SURFACE/);
for(const b of [[...core,pair[0]],pair,[...core,...pair,pair[0]],[...core,pair[0],{...pair[1],text:'false'}],[...core,...pair,{name:'APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED',type:'plain_text',text:'true'}]])assert.throws(()=>w.entryStageMenuFromSurface(sf(b)),/ENTRY_DEPLOYMENT_/);
const baseCron=[deploy.CRON,deploy.NOTIFICATION_VALIDATION_CRON],menuCron=[...baseCron,deploy.ENTRY_STAGE_MENU_CRON];
assert.equal(deploy.entryMenuCronTriple(menuCron),true);
for(const c of [baseCron,[...menuCron,deploy.ENTRY_STAGE_MENU_CRON],[...baseCron,'*/4 * * * *'],[deploy.CRON,deploy.ENTRY_STAGE_MENU_CRON]])assert.equal(deploy.entryMenuCronTriple(c),false);
const followBindings=[...deploy.notificationApplicationBindings(),...deploy.notificationFollowBindings(),{name:'APP_NATIVE_NOTIFICATION_ENABLED',type:'plain_text',text:'true'}].filter((x,i,a)=>a.findIndex(y=>y.name===x.name)===i);
const activeSurface={settings:{bindings:[...core,...pair,...followBindings]},cron:menuCron};
assert.equal(deploy.entryMenuSteadyState(activeSurface),true);
assert.equal(deploy.stageNotificationCronSurface(activeSurface),true);
assert.equal(deploy.entryMenuSteadyState({...sf(core),cron:baseCron}),false);
assert.throws(()=>deploy.entryMenuSteadyState({...activeSurface,cron:baseCron}),/PARTIAL_NO_RETRY/);
assert.throws(()=>deploy.entryMenuSteadyState({...sf(core),cron:menuCron}),/PARTIAL_NO_RETRY/);
assert.throws(()=>deploy.entryMenuSteadyState({...surfaceMenu,cron:menuCron}),/PARTIAL_NO_RETRY/);
const activeBenefits={...activeSurface,settings:{bindings:[...activeSurface.settings.bindings,...w.entryStageBenefitsBindings(from)]}};
assert.equal(deploy.entryMenuSteadyState(activeBenefits),true);
assert.equal(w.entryStageBenefitsFromSurface(activeBenefits),from);
assert.throws(()=>w.entryStageBenefitsFromSurface({...activeBenefits,settings:{bindings:activeBenefits.settings.bindings.filter(x=>x.name!=='APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM')}}),/BENEFITS_SURFACE/);
console.log('PASS stage menu steady-state: exact pair + triple only, partial rejected, initial core witness remains strict');
// #1121 first activation preflight: read-only exact future boundary and exact
// three new bindings; normal deployments still preserve absent/current state.
const initialBefore={...activeSurface,settings:{bindings:Object.entries({...menuStage,APP_NATIVE_MY_SMASH_ENABLED:'true',APP_NATIVE_MY_SMASH_STORE_ENABLED:'true',APP_NATIVE_MY_SMASH_SAMPLES_ENABLED:'true',APP_NATIVE_NOTIFICATION_ENABLED:'true',APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED:'true',APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED:'true'}).map(([name,text])=>({name,type:'plain_text',text}))}};
const initialNow=new Date('2026-12-15T12:00:00.000Z'),initialSaved=JSON.stringify(initialBefore),initialPlan=w.entryStageBenefitsInitialPlan(initialBefore,from,initialNow);
assert.deepEqual(initialPlan,{state:{from,send:'true',rewards:'true'},bindings:w.entryStageBenefitsBindings(from)});
assert.equal(JSON.stringify(initialBefore),initialSaved);
const initialAfter={...initialBefore,settings:{bindings:[...initialBefore.settings.bindings,...initialPlan.bindings]}};
assert.equal(w.verifyEntryStageBenefitsInitialReadback(initialBefore,initialAfter,initialPlan),true);
assert.equal(w.verifyEntryStageBenefitsInitialReadback(initialBefore,{...initialAfter,settings:{bindings:initialAfter.settings.bindings.slice().reverse()},cron:initialAfter.cron.slice().reverse()},initialPlan),true);
for(const bad of ['invalid',initialNow.toISOString(),'2026-12-14T15:00:00.000Z'])assert.throws(()=>w.entryStageBenefitsInitialPlan(initialBefore,bad,initialNow),/BENEFITS_INITIAL_BOUNDARY/);
assert.throws(()=>w.entryStageBenefitsInitialPlan(initialAfter,from,initialNow),/BENEFITS_INITIAL_STATE/);
for(const key of ['APP_NATIVE_MY_SMASH_SAMPLES_ENABLED','APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED','APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED','APP_NATIVE_BFF_ORIGIN','APP_NATIVE_MESSAGING_CHANNEL_ID']){
 const b={...initialBefore,settings:{bindings:initialBefore.settings.bindings.filter(x=>x.name!==key)}};
 assert.throws(()=>w.entryStageBenefitsInitialPlan(b,from,initialNow),/ENTRY_DEPLOYMENT_/);
}
for(const extra of [{name:'ZS_APP_PRODUCTION_RELEASE_ENABLED',type:'plain_text',text:'false'},initialBefore.settings.bindings[0],initialPlan.bindings[0]]){
 assert.throws(()=>w.entryStageBenefitsInitialPlan({...initialBefore,settings:{bindings:[...initialBefore.settings.bindings,extra]}},from,initialNow),/ENTRY_DEPLOYMENT_/);
}
for(const after of [{...initialAfter,cron:baseCron},{...initialAfter,settings:{bindings:initialAfter.settings.bindings.filter(x=>x.name!=='APP_NATIVE_MY_SMASH_SAMPLES_ENABLED')}},{...initialAfter,settings:{bindings:[...initialAfter.settings.bindings,{name:'OTHER',type:'plain_text',text:'true'}]}},{...initialAfter,settings:{bindings:initialAfter.settings.bindings.map(x=>x.name==='APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED'?{...x,text:'false'}:x)}}]){
 assert.throws(()=>w.verifyEntryStageBenefitsInitialReadback(initialBefore,after,initialPlan),/ENTRY_DEPLOYMENT_/);
}
console.log('PASS first benefit activation plan: future fixed boundary, exact stage binding delta, no replay, no unrelated mutation (offline only)');
const releaseMarker=w.ENTRY_BENEFITS_MARKER,releaseParent='a'.repeat(40),releaseSubject=releaseMarker+': #1121 stage notifications and rewards only';
const releaseEnv={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:'hitoriojisan52/zenryoku-smash-staging/.github/workflows/app-native-business-stage.yml@refs/heads/main',GITHUB_RUN_ID:'12345',GITHUB_SHA:'b'.repeat(40),GITHUB_EVENT_NAME:'push',GITHUB_ACTOR_ID:'357278270',ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_APP_STAGE_ENTRY_BENEFITS_INITIAL:releaseMarker};
const releaseCounts={active:3,admins:1,applicationRecipients:1,invalidRecipients:0,currentOwners:1},releasePermit={record:123,parent:releaseParent,subject:releaseSubject,notBefore:'2026-12-15T11:00:00.000Z',expires:'2026-12-15T13:00:00.000Z',from,counts:releaseCounts},releaseCommit='tree '+'d'.repeat(40)+'\nparent '+releaseParent+'\nparent '+'c'.repeat(40)+'\n\n'+releaseSubject+'\n';
assert.equal(w.entryBenefitsInitialRequest({...releaseEnv,ZS_APP_STAGE_ENTRY_BENEFITS_INITIAL:''},'update-schedule',releaseCommit,initialNow,releasePermit),null);
assert.throws(()=>w.entryBenefitsInitialRequest(releaseEnv,'update-schedule',releaseCommit,initialNow,null),/BENEFITS_APPROVAL_REQUIRED/);
assert.deepEqual(w.entryBenefitsInitialRequest(releaseEnv,'update-schedule',releaseCommit,initialNow,releasePermit),releasePermit);
for(const extra of [{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_ACTOR_ID:'0'},{GITHUB_REF:'refs/heads/production'},{ZS_APP_STAGE_ENTRY_REV4_SYNC:'old'},{ZS_RECEIPT_RECOVERY_DIAGNOSE:'old'}])assert.throws(()=>w.entryBenefitsInitialRequest({...releaseEnv,...extra},'update-schedule',releaseCommit,initialNow,releasePermit),/ENTRY_DEPLOYMENT_/);
for(const changed of [releaseCommit.replace(releaseParent,'f'.repeat(40)),releaseCommit.replace(releaseSubject,'unrelated')])assert.throws(()=>w.entryBenefitsInitialRequest(releaseEnv,'update-schedule',changed,initialNow,releasePermit),/BENEFITS_APPROVAL_COMMIT/);
assert.throws(()=>w.entryBenefitsInitialRequest(releaseEnv,'update-schedule',releaseCommit,new Date(releasePermit.expires),releasePermit),/BENEFITS_APPROVAL_WINDOW/);
// Actual fixed permit uses only the reviewed anonymous aggregate, not a live DB.
// A different parent, replay, expired window or changed count remains rejected.
const fixedPermit={"record":7733397611,"parent":"dd2a06c94f64e7b85a109aec2ef1b27a6add5494","subject":"approved-entry-benefits-initial-1121: #1121 stage notifications and rewards only","notBefore":"2026-12-15T13:20:00.000Z","expires":"2026-12-15T14:50:00.000Z","from":"2026-12-15T15:00:00.000Z","counts":{"active":14,"admins":4,"applicationRecipients":0,"invalidRecipients":0,"currentOwners":1}};
const fixedCommit='tree '+'d'.repeat(40)+'\nparent '+fixedPermit.parent+'\nparent '+'c'.repeat(40)+'\n\n'+fixedPermit.subject+'\n';
const fixedNow=new Date('2026-12-15T13:30:00.000Z');
assert.deepEqual(w.entryBenefitsInitialRequest(releaseEnv,'update-schedule',fixedCommit,fixedNow),fixedPermit);
assert.equal(w.entryBenefitsInitialRequest({...releaseEnv,ZS_APP_STAGE_ENTRY_BENEFITS_INITIAL:''},'update-schedule',fixedCommit,fixedNow),null);
for(const at of [new Date('2026-12-15T13:19:59.999Z'),new Date(fixedPermit.expires),new Date(fixedPermit.from)])assert.throws(()=>w.entryBenefitsInitialRequest(releaseEnv,'update-schedule',fixedCommit,at),/BENEFITS_APPROVAL_WINDOW/);
assert.throws(()=>w.entryBenefitsInitialRequest(releaseEnv,'update-schedule',fixedCommit.replace(fixedPermit.parent,'f'.repeat(40)),fixedNow),/BENEFITS_APPROVAL_COMMIT/);
assert.throws(()=>w.entryBenefitsInitialRequest({...releaseEnv,GITHUB_RUN_ATTEMPT:'2'},'update-schedule',fixedCommit,fixedNow),/BENEFITS_APPROVAL_REQUIRED/);
assert.equal(w.verifyEntryBenefitsRecipientScope([fixedPermit.counts],fixedPermit.counts),true);
assert.throws(()=>w.verifyEntryBenefitsRecipientScope([{...fixedPermit.counts,applicationRecipients:1}],fixedPermit.counts),/BENEFITS_RECIPIENT_CHANGED/);
assert.equal(w.verifyEntryBenefitsRecipientScope([releaseCounts],releaseCounts),true);
assert.deepEqual(w.inspectEntryBenefitsRecipientScope([releaseCounts]),{counts:releaseCounts,eligible:true});
const invalidCounts={...releaseCounts,invalidRecipients:1};
assert.deepEqual(w.inspectEntryBenefitsRecipientScope([invalidCounts]),{counts:invalidCounts,eligible:false});
for(const rows of [[],[{...releaseCounts,unexpected:'fictional-private-value'}],[{...releaseCounts,currentOwners:4}]])assert.throws(()=>w.inspectEntryBenefitsRecipientScope(rows),/ENTRY_DEPLOYMENT_/);
for(const rows of [[],[{...releaseCounts,active:4}],[{...releaseCounts,invalidRecipients:1}],[{...releaseCounts,applicationRecipients:2}]])assert.throws(()=>w.verifyEntryBenefitsRecipientScope(rows,releaseCounts),/ENTRY_DEPLOYMENT_/);
const rosterDb=new DatabaseSync(':memory:');try{
 rosterDb.exec("CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER); CREATE TABLE app_entry_notice_settings(target TEXT PRIMARY KEY,enabled INTEGER); CREATE TABLE app_entry_applications(owner_member_id TEXT,status TEXT);");
 const put=rosterDb.prepare('INSERT INTO members VALUES(?,?,?,?)');
 put.run('fictional1','U'+'a'.repeat(32),1,1);put.run('fictional2','U'+'b'.repeat(32),1,0);put.run('fictional3','U'+'c'.repeat(32),1,0);
 rosterDb.exec("INSERT INTO app_entry_notice_settings VALUES('admin:fictional1',1); INSERT INTO app_entry_applications VALUES('fictional2','approved'),('fictional2','pending'),('fictional3','rejected');");
 // Exercise the actual deployer query/CLI guard, not just SQLite syntax.
 // Stub the only subprocess dispatch; no real command, token or network.
 const cp=require('node:child_process'),originalSpawn=cp.spawnSync;
 let dispatched=0;
 const context={account:'fictional-account',d1Token:'fictional-token'};
 try{
  cp.spawnSync=(cmd,args)=>{
   dispatched++;
   assert.equal(cmd,'npx');
   assert.deepEqual(args.slice(2),['d1','execute','APP_NATIVE_BFF_DB','--remote','--config','fictional-config','--command',w.entryBenefitsRecipientsSql,'--json']);
   return {status:0,stdout:JSON.stringify([{success:true,results:rosterDb.prepare(args[args.indexOf('--command')+1]).all(),meta:{rows_read:1,rows_written:0}}])};
  };
  assert.throws(()=>deploy.query(context,'fictional-config',w.entryBenefitsRecipientsSql.replace('SELECT ','SELECT\n')),/NOT_READ_ONLY/);
  assert.throws(()=>deploy.query(context,'fictional-config',w.entryBenefitsRecipientsSql+';'),/NOT_READ_ONLY/);
  assert.equal(dispatched,0);
  assert.equal(w.verifyEntryBenefitsRecipientScope(deploy.query(context,'fictional-config',w.entryBenefitsRecipientsSql),releaseCounts),true);
  assert.equal(dispatched,1);
 }finally{cp.spawnSync=originalSpawn;}
 const rows=()=>rosterDb.prepare(w.entryBenefitsRecipientsSql).all();
 assert.equal(w.verifyEntryBenefitsRecipientScope(rows(),releaseCounts),true);
 rosterDb.exec("INSERT INTO app_entry_notice_settings VALUES('global',0)");
 assert.equal(rows()[0].applicationRecipients,0);
 rosterDb.exec("UPDATE members SET line_user_id='invalid' WHERE member_id='fictional2'");
 assert.equal(rows()[0].invalidRecipients,1);
 assert.throws(()=>w.verifyEntryBenefitsRecipientScope(rows(),releaseCounts),/ENTRY_DEPLOYMENT_/);
}finally{rosterDb.close();}
console.log('PASS fixed stage benefit authorization: absent/actual fixed permit, first main merge only, scope and window, anonymous SQL recipient proof');


const legacy=deploy.expectedSchema(...Array(15).fill(true)),withEntry=deploy.expectedSchema(...Array(16).fill(true));
const defs=w.expectedEntrySchema('current');
assert.deepEqual(withEntry.tables.filter(n=>!n.startsWith('app_entry_')),legacy.tables);
assert.deepEqual(withEntry.triggers.filter(n=>!n.startsWith('app_entry_')),legacy.triggers);
assert.deepEqual(withEntry.tables.filter(n=>n.startsWith('app_entry_')),defs.filter(x=>x[0]==='table').map(x=>x[1]).sort());
assert.deepEqual(withEntry.triggers.filter(n=>n.startsWith('app_entry_')),defs.filter(x=>x[0]==='trigger').map(x=>x[1]).sort());
assert.throws(()=>deploy.expectedSchema(...Array(15).fill(false),true),/ENTRY_SCHEMA_SCOPE/);
// Old tournament detection accepts the new namespace only as a distinct flag,
// never replaces the existing duty feature's binding.
assert.equal(deploy.tournamentFromSurface(sf(w.entryCoreBindings())),false);
assert.throws(()=>deploy.tournamentFromSurface(sf([{name:'APP_NATIVE_TOURNAMENT_UNKNOWN',type:'plain_text',text:'true'}])),/TOURNAMENT_SURFACE_INVALID/);
console.log('PASS entry core activation: main first push only, exact distinct binding, side-effect flags refused, additive tables/triggers in existing deployment inventory');
