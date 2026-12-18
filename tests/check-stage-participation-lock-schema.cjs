'use strict';
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {apply,plan,DDL,MARK}=require('../scripts/stage-participation-lock-schema.cjs');
const {NAME,DBNAME}=require('../scripts/app-native-business-stage.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',sha='a'.repeat(40),before='b'.repeat(40),ref='refs/heads/main',id='abcdefab-abcd-abcd-abcd-abcdefabcdef';
const env={GITHUB_REPOSITORY:repo,GITHUB_REF:ref,GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_ACTOR_ID:'357278270',GITHUB_SHA:sha,
 ZS_APP_STAGE_ORIGIN:'https://'+NAME+'.test.workers.dev',ZS_APP_STAGE_ACCOUNT_ID:'e'.repeat(32),ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_READY:'true',
 ZS_APP_STAGE_D1_TOKEN:'d'.repeat(24),ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(24),ZS_APP_STAGE_ANALYTICS_TOKEN:'q'.repeat(24)};
const event={ref,before,sender:{id:357278270},repository:{full_name:repo},after:sha,head_commit:{id:sha,message:MARK+' #1154 [stage-only]'}};
function setup({wrongDb=false,wrongBinding=false,high=false,dropAfterWrite=false}={}){
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE practices(id INTEGER PRIMARY KEY, note TEXT); INSERT INTO practices VALUES(1,'existing'); CREATE TABLE attendances(answer TEXT); INSERT INTO attendances VALUES('existing'); CREATE TABLE app_setup_state(singleton_key,state,generation); INSERT INTO app_setup_state VALUES('app','ready',2)");
 let calls=0,mutations=0,checks=0;
 const reply=result=>Response.json({success:true,result});
 return {db,counts:()=>[calls,mutations,checks],ctl:{env,event,log:()=>{},assertMain:(s,b)=>{assert.equal(s,sha);assert.equal(b,before);checks++;},
  fetcher:async(url,o)=>{
   calls++;assert.match(url,/^https:\/\/api\.cloudflare\.com\//);assert.equal(o.redirect,'manual');
   if(url.endsWith('/graphql'))return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{
    dimensions:{date:new Date().toISOString().slice(0,10)},sum:{rowsRead:high?3490000:20,rowsWritten:10}}]}]}}});
   if(url.endsWith('/settings'))return reply({bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id:wrongBinding?'wrong':id}]});
   if(url.endsWith('/bookmark'))return reply({bookmark:'fictional-stage-bookmark'});
   if(url.endsWith('/'+id))return reply({name:wrongDb?'production-db':DBNAME,uuid:id});
   assert.ok(url.endsWith('/'+id+'/query'));const {sql,batch}=JSON.parse(o.body);
   if(sql){assert.match(sql,/^SELECT /);return reply([{success:true,results:db.prepare(sql).all()}]);}
   mutations++;assert.deepEqual(batch,plan());db.exec('BEGIN');
   let out;try{out=batch.map(({sql:s})=>s===DDL?(db.exec(s),{success:true}):{success:true,results:db.prepare(s).all()});db.exec('COMMIT');}
   catch(e){db.exec('ROLLBACK');throw e;}
   if(dropAfterWrite)throw Error('lost response');
   return reply(out);
  }}};
}
(async()=>{
 for(const patch of [{GITHUB_EVENT_NAME:'pull_request'},{GITHUB_REF:'refs/heads/production'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_ACTOR_ID:'1'},{ZS_APP_STAGE_ORIGIN:'https://prod.test.workers.dev'}]){
  const x=setup();await assert.rejects(()=>apply({...x.ctl,env:{...env,...patch}}));assert.equal(x.counts()[0],0);x.db.close();
 }
 for(const opts of [{wrongDb:true},{wrongBinding:true},{high:true}]){
  const x=setup(opts);await assert.rejects(()=>apply(x.ctl));assert.equal(x.counts()[1],0);x.db.close();
 }
 const x=setup();await apply(x.ctl);assert.deepEqual(x.counts().slice(1),[1,2]);
 assert.deepEqual([...Object.values(x.db.prepare('SELECT * FROM practices').get())],[1,'existing',0]);
 assert.equal(x.db.prepare('SELECT answer FROM attendances').get().answer,'existing');
 assert.throws(()=>x.db.exec('UPDATE practices SET participation_locked=2'));
 await assert.rejects(()=>apply(x.ctl),/ALREADY_PRESENT_READ_ONLY/);assert.equal(x.counts()[1],1);x.db.close();
 const y=setup({dropAfterWrite:true});await assert.rejects(()=>apply(y.ctl),/DDL_RESULT_UNKNOWN_NO_RETRY/);
 assert.equal(y.counts()[1],1);await assert.rejects(()=>apply(y.ctl),/ALREADY_PRESENT_READ_ONLY/);assert.equal(y.counts()[1],1);y.db.close();
 console.log('Participation lock stage-only schema: scope, wrong target, reserve, SQLite default and existing data, reinvocation and lost response PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
