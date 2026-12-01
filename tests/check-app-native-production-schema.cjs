'use strict';
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {buildPlan,run,approval,schemaSql}=require('../scripts/app-native-production-schema.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:'a'.repeat(40),ZS_APP_PROD_EXPECTED_SHA:'a'.repeat(40),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ACCOUNT_ID:'b'.repeat(32),ZS_APP_PROD_BOOTSTRAP_TOKEN:'fixture-only-not-a-secret',ZS_APP_PROD_SCHEMA_APPROVAL:approval};
const plan=buildPlan(),date=Date.parse('2026-12-02T01:00:00Z'),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',wid='c'.repeat(32);
function fixture({quotaMissing=false,quotaHigh=false,unknown=false,wrongTarget=false,existing=false,stale=false,overBudget=false,reorder=false}={}){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');if(existing)db.exec('CREATE TABLE existing_data(x)');
 const calls=[],events=[],worker={name:wrongTarget?'wrong':spec.worker,id:wid,deployed_on:null,subdomain:{enabled:false,previews_enabled:false}};
 let writes=0,proofs=0;
 const ok=result=>({ok:true,redirected:false,json:async()=>({success:true,result,...(Array.isArray(result)?{result_info:{page:1,count:result.length,total_count:result.length}}:{})})});
 const fetcher=async(url,o)=>{
  const p=url.split('/accounts/'+env.ZS_APP_PROD_ACCOUNT_ID)[1];calls.push([o.method,p]);
  const data={name:spec.database,uuid:id,num_tables:db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND substr(name,1,7)<>'sqlite_'").get().n};
  if(o.method==='GET'){
   if(p.startsWith('/workers/workers?'))return ok([worker]);if(p==='/workers/workers/'+wid)return ok(worker);if(p==='/workers/subdomain')return ok({subdomain:spec.subdomain});if(p.startsWith('/d1/database?'))return ok([data]);if(p==='/d1/database/'+id)return ok(data);throw Error('unexpected GET');
  }
  if(p!=='/d1/database/'+id+'/query')throw Error('unexpected write path');
  const {batch}=JSON.parse(o.body),write=batch.some(x=>/^CREATE /i.test(x.sql));if(write)writes++;
  db.exec('BEGIN IMMEDIATE');let results;try{results=batch.map(x=>({success:true,results:db.prepare(x.sql).all(...x.params).map(r=>reorder?Object.fromEntries(Object.entries(r).reverse()):r),meta:{rows_read:overBudget?50000:1,rows_written:write?1:0}}));db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
  if(write&&unknown)throw Error('response lost after commit');
  return ok(results);
 };
 const quotaCheck=async()=>{if(quotaMissing)throw Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA');return {day:'2026-12-02',observedAt:new Date(date).toISOString(),rowsRead:quotaHigh?3499999:1,rowsWritten:1,withinReserve:true}};
 return {db,calls,events,writes:()=>writes,opts:{fetcher,quotaCheck,plan,proveMain:async()=>!stale||++proofs<2,report:(e,v)=>events.push([e,v]),now:()=>date}};
}
(async()=>{
 const use=async(opts,fn)=>{const x=fixture(opts);try{await fn(x)}finally{x.db.close()}};
 await use({},async x=>{assert.equal((await run(env,'apply',x.opts)).state,'verified');assert.equal(x.writes(),1);assert.equal((await run(env,'inspect',x.opts)).state,'verified');assert.equal(x.writes(),1);await assert.rejects(()=>run(env,'apply',x.opts),/EXISTING_SCHEMA/);assert.equal(x.writes(),1)});
 await use({reorder:true},async x=>{assert.equal((await run(env,'apply',x.opts)).state,'verified');assert.equal(x.writes(),1)});
 await use({overBudget:true},async x=>{await assert.rejects(()=>run(env,'apply',x.opts),/RESERVATION_REACHED/);assert.equal(x.writes(),0)});
 await use({unknown:true},async x=>{await assert.rejects(()=>run(env,'apply',x.opts),/RESULT_UNKNOWN/);assert.equal(x.writes(),1);assert.equal((await run(env,'inspect',x.opts)).state,'verified');assert.equal(x.writes(),1)});
 for(const [cfg,code] of [[{quotaMissing:true},'QUOTA_UNAVAILABLE'],[{quotaHigh:true},'QUOTA_RESERVE'],[{wrongTarget:true},'TARGET'],[{existing:true},'EXISTING_SCHEMA'],[{stale:true},'STALE_PREFLIGHT']])await use(cfg,async x=>{await assert.rejects(()=>run(env,'apply',x.opts),new RegExp(code));assert.equal(x.writes(),0)});
 await use({},async x=>{assert.equal((await run(env,'inspect',x.opts)).state,'empty');assert.equal(x.writes(),0);for(const [k,v] of Object.entries({GITHUB_RUN_ATTEMPT:'2',ZS_APP_PROD_SCHEMA_APPROVAL:'wrong',ZS_APP_PROD_SCOPE_CONFIRMED:'false',ZS_APP_PROD_ACCOUNT_ID:'5817f07a73dbb56011012074ce1b11c5',GITHUB_REF:'refs/heads/other'}))await assert.rejects(()=>run({...env,[k]:v},'apply',x.opts),/PRODUCTION_SCHEMA_NO_GO/);assert.equal(x.writes(),0)});
 console.log('Production D1 schema: actual SQLite replay and rollback, closed target, quota, result-unknown recovery and no replay PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
