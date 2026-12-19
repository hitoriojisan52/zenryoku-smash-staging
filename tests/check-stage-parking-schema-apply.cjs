'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const {authorize,plan,APPROVAL}=require('../scripts/stage-parking-schema-apply.cjs');
const {namespaceSql,inspectParkingSchema}=require('../scripts/stage-parking-schema-shape.cjs');
const SHA='a'.repeat(40),repo='hitoriojisan52/zenryoku-smash-staging';
const env={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_ACTOR_ID:'357278270',GITHUB_SHA:SHA,
 ZS_APP_STAGE_ORIGIN:'https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev',ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_ACCOUNT_ID:'b'.repeat(32),
 ZS_APP_STAGE_DB_ID:'11111111-1111-1111-1111-111111111111',ZS_APP_STAGE_D1_TOKEN:'d'.repeat(30),ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(30),ZS_APP_STAGE_ANALYTICS_TOKEN:'a'.repeat(30)};
const event={sender:{id:357278270},repository:{full_name:repo},ref:'main',inputs:{expected_main_sha:SHA,approval:APPROVAL}};
assert.equal(authorize(env,event).id,env.ZS_APP_STAGE_DB_ID);
for(const patch of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/other'},{GITHUB_ACTOR_ID:'1'},{GITHUB_EVENT_NAME:'push'},{ZS_APP_STAGE_ORIGIN:'https://fictional.invalid'},{ZS_APP_STAGE_D1_TOKEN:env.ZS_APP_STAGE_WORKER_TOKEN}])assert.throws(()=>authorize({...env,...patch},event),/ZS_PARKING_STAGE_/);
for(const patch of [{sender:{id:1}},{ref:'other'},{inputs:{expected_main_sha:'b'.repeat(40),approval:APPROVAL}},{inputs:{expected_main_sha:SHA,approval:'wrong'}}])assert.throws(()=>authorize(env,{...event,...patch}),/ZS_PARKING_STAGE_OWNER_SCOPE/);
const make=()=>{const db=new DatabaseSync(':memory:');db.exec("PRAGMA foreign_keys=ON; CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER); INSERT INTO app_setup_state VALUES('app','ready',2); CREATE TABLE practices(practice_id TEXT PRIMARY KEY); CREATE TABLE members(member_id TEXT PRIMARY KEY,active INTEGER); CREATE TABLE attendances(practice_id TEXT,participant_id TEXT); CREATE TABLE operation_audit(operation TEXT,target_id TEXT,result_json TEXT); INSERT INTO practices VALUES('PR-1'); INSERT INTO members VALUES('M-1',1); INSERT INTO attendances VALUES('PR-1','M-1')");return db;};
function apply(db,list=plan()){
 db.exec('BEGIN');
 try{for(const x of list){if(x.sql.startsWith('SELECT '))assert.equal(db.prepare(x.sql).get()?.authorized,1);else db.exec(x.sql);}db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
}
for(const setup of ["UPDATE app_setup_state SET generation=1","CREATE TABLE zs_app_native_integration_guard(a)","ALTER TABLE practices ADD COLUMN parking_open INTEGER NOT NULL DEFAULT 0"]){
 const db=make();db.exec(setup);assert.throws(()=>apply(db));assert.equal(db.prepare('SELECT count(*) n FROM practices').get().n,1);assert.equal(db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name='practice_parking_requests'").get().n,0);db.close();
}
const db=make();assert.equal(inspectParkingSchema(db.prepare(namespaceSql).all()).present,false);
const rollback=plan();rollback.splice(-1,0,{sql:'CREATE TABLE missing TABLE invalid',params:[]});
assert.throws(()=>apply(db,rollback));assert.equal(inspectParkingSchema(db.prepare(namespaceSql).all()).present,false);
apply(db);assert.equal(inspectParkingSchema(db.prepare(namespaceSql).all()).present,true);
assert.deepEqual(Object.values(db.prepare("SELECT parking_enabled,parking_open,parking_confirmed,parking_revision FROM practices WHERE practice_id='PR-1'").get()),[0,0,0,0]);
assert.equal(db.prepare('SELECT count(*) n FROM attendances').get().n,1);assert.equal(db.prepare('SELECT count(*) n FROM practice_parking_requests').get().n,0);assert.throws(()=>apply(db));db.close();
console.log('#1172 parking DDL fixed owner and commit, exact defaults, preserving existing rows, partial/replay refused, atomic rollback passed');
