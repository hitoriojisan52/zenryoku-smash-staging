'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {DatabaseSync}=require('node:sqlite');
const {spec,validateProductionTarget,prepareProductionSources,prepareProductionSchema}=require('../scripts/app-native-production-target.cjs');
const paths={
  "worker": "d1-staging/app-native/business-stage-worker.mjs",
  "auth": "d1-staging/app-native/auth-bff.mjs",
  "live": "d1-staging/app-native/d1-live-transport.js",
  "registration": "d1-staging/app-native/d1-registration-transport.js",
  "marker": "d1-staging/app-native/business-stage-marker.sql"
};
const root=path.resolve(__dirname,'..'),sources=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,fs.readFileSync(path.join(root,p),'utf8')]));
function runTests(assert,sources){
 let n=0;const check=(cond,label)=>{assert(cond,label);n++};const rejects=(f,label)=>{let threw=false;try{f()}catch(e){threw=String(e.message).startsWith("PRODUCTION_PREPARATION_NO_GO_")}check(threw,label)};
 const x={revision:"a".repeat(40),accountId:"b".repeat(32),databaseId:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",origin:"https://zenryoku-smash-app-native-production.fictional.workers.dev",loginChannelId:"9000000001",messagingChannelId:"9000000002",fullLiffId:"9000000001-AbCd1234",tallLiffId:"9000000001-EfGh5678",receiptDeploymentId:"fixture-production-gas-deployment",receiptFolderId:"fixture-production-folder",protected:{accountIds:["c".repeat(32)],databaseIds:["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"],origins:["https://zenryoku-smash-app-native-business-stage.fictional.workers.dev"],channelIds:["2012602642","2012771887","2012782629","9000000003"],liffIds:["2012771887-50YzlwL5"],receiptDeploymentIds:["fixture-protected-gas-deployment"],receiptFolderIds:["fixture-protected-folder"]}};
 const target=validateProductionTarget(x);check(target.releaseAllowed===false&&target.openingYen===0&&target.initialAdminCount===1&&!target.copyExistingData&&!target.entryEnabled&&!target.cronEnabled&&!target.notificationSendEnabled,"closed initial plan");
 check(target.callback===x.origin+"/d1-app/v1/auth/callback"&&target.tallEndpoint.endsWith("/participants-tall.html"),"exact endpoints");
 for(const [k,v] of Object.entries({revision:"main",origin:"https://zenryoku-smash-app-native-business-stage.fictional.workers.dev",accountId:x.protected.accountIds[0],databaseId:x.protected.databaseIds[0],loginChannelId:"2012771887",messagingChannelId:"2012602642",fullLiffId:"2012771887-50YzlwL5",tallLiffId:x.fullLiffId,receiptDeploymentId:x.protected.receiptDeploymentIds[0],receiptFolderId:x.protected.receiptFolderIds[0]}))rejects(()=>validateProductionTarget({...x,[k]:v}),"reject "+k);
 rejects(()=>validateProductionTarget({...x,origin:x.origin+"/"}),"origin path");
 rejects(()=>validateProductionTarget({...x,origin:x.origin+".evil.example"}),"suffix attack");
 rejects(()=>validateProductionTarget({...x,secret:"not accepted"}),"unknown fields");
 rejects(()=>validateProductionTarget({...x,protected:{...x.protected,accountIds:[]}}),"missing inventory");
 rejects(()=>validateProductionTarget({...x,protected:{...x.protected,channelIds:["9000000003"]}}),"missing known old channel");
 rejects(()=>validateProductionTarget({...x,protected:{...x.protected,channelIds:[...x.protected.channelIds,x.messagingChannelId]}}),"protected messaging channel");
 const c=prepareProductionSources(x,sources);
 check(c.worker.includes("u.origin!==PRODUCTION_ORIGIN||env.ZS_APP_PRODUCTION_REVISION!==PRODUCTION_REVISION")&&c.worker.split("u.origin!==PRODUCTION_ORIGIN").length===3,"http and cron both fenced");
 check(c.worker.includes("production_not_approved")&&c.worker.includes("PRODUCTION_NOT_APPROVED")&&!c.worker.includes("export async function handleBusinessStage"),"entry points disabled");
 const entry=c.worker.slice(c.worker.lastIndexOf("export default ")).replace("export default ","");
 const closed=vm.runInNewContext("("+entry.trim().replace(/;$/,"")+")",{reply:(status,data)=>({status,data})});
 check(closed.fetch().status===503,"actual closed fetch");
 let scheduledBlocked=false;try{closed.scheduled()}catch(e){scheduledBlocked=e.message==="PRODUCTION_NOT_APPROVED"}
 check(scheduledBlocked,"actual closed cron");
 const db=new DatabaseSync(':memory:');try{
  db.exec(c.marker);
  check(db.prepare("SELECT marker FROM "+spec.markerTable+" WHERE marker=? AND auth_only=1").get(spec.marker)?.marker===spec.marker,"production marker");
  check(!db.prepare("SELECT marker FROM "+spec.markerTable+" WHERE marker=? AND auth_only=1").get(spec.stageMarker),"stage marker rejected");
  let rejected=false;try{db.prepare("INSERT INTO "+spec.markerTable+" VALUES(?,1)").run(spec.stageMarker)}catch{rejected=true}check(rejected,"stage marker constraint");
 }finally{db.close();}
 const stage=new DatabaseSync(':memory:');try{stage.exec(sources.marker);check(!stage.prepare("SELECT marker FROM "+spec.stageTable+" WHERE marker=? AND auth_only=1").get(spec.marker),"production marker rejected by stage");}finally{stage.close();}
 check(c.marker.includes(spec.marker)&&!c.marker.includes(spec.stageMarker),"separate marker");
 check([c.live,c.registration].every(s=>s.includes("location.origin!=="+JSON.stringify(x.origin))),"exact client origin");
 check(!c.auth.includes("STAGE-PROVISION-ADMIN-V1")&&!c.auth.includes("amountYen:1000"),"fictional initializer removed");
 check(c.worker.includes("env=entryReleaseEnvironment(env);")&&c.worker.includes("ENTRY_PAUSED_HTML"),"entry pause retained");
 // Actual empty SQLite database, never remote. Reuse the existing signed
 // collection migration on zero ledger rows; do not import the stage catalog.
 const empty=new DatabaseSync(':memory:');
 try{
  empty.exec('PRAGMA foreign_keys=ON');
  for(const sql of prepareProductionSchema(x,sources,p=>fs.readFileSync(path.join(root,p),'utf8')))empty.exec(sql);
  const signed=require('../scripts/native-signed-collection.cjs');
  const steps=signed.plan(empty.prepare(signed.schemaSql).all(),empty.prepare(signed.triggerSql).all(),empty.prepare(signed.snapshotSql).get().payload);
  empty.exec('BEGIN IMMEDIATE');try{for(const step of steps)empty.prepare(step.sql).all(...step.params);empty.exec('COMMIT');}catch(e){empty.exec('ROLLBACK');throw e;}
  check(signed.schemaState(empty.prepare(signed.schemaSql).all())==='signed',"signed practice-income schema");
  const stage=require('../scripts/app-native-business-stage.cjs');
  const expected=stage.expectedSchema(...Array(15).fill(true));
  const inventory=type=>empty.prepare("SELECT name FROM sqlite_master WHERE type=? AND name NOT LIKE 'sqlite_%' ORDER BY name").all(type).map(r=>r.name);
  const tables=inventory('table');
  assert.deepEqual(tables,expected.tables.map(n=>n===spec.stageTable?spec.markerTable:n).sort());n++;
  const additionalTriggers=['tr_native_receipt_trash_audit_update','tr_native_receipt_trash_audit_delete','tr_native_receipt_trash_pending_delete','tr_native_receipt_trash_pending_reference'];
  assert.deepEqual(inventory('trigger'),[...new Set([...expected.triggers,...additionalTriggers])].sort());n++;
  const allowed=new Set([spec.markerTable,'app_notification_settings','app_smash_ticket_program','app_smash_publication','app_smash_draw_control','app_smash_program_epoch','app_smash_admin_control','app_smash_sample_catalog']);
  for(const table of tables){if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table))throw Error('unexpected table name');const count=empty.prepare('SELECT COUNT(*) AS n FROM '+table).get().n;if(!allowed.has(table))check(count===0,'empty '+table);else check(count>=1,'static seed '+table);}
  check(empty.prepare('PRAGMA foreign_key_check').all().length===0,"foreign keys");
  check(empty.prepare('PRAGMA integrity_check').get().integrity_check==='ok',"integrity");
  check(empty.prepare("SELECT state FROM app_smash_ticket_program").get().state==='inactive',"reward program disabled");
  check(empty.prepare("SELECT state FROM app_smash_draw_control").get().state==='paused',"draw disabled until catalog");
  console.log('Production empty database rehearsal: '+tables.length+' tables; no business rows; signed collection and guard inventory PASS');
 }finally{empty.close();}
 rejects(()=>prepareProductionSources(x,{...sources,worker:sources.worker.replace("const MARK=","const OTHER=")}),"changed marker anchor");
 rejects(()=>prepareProductionSources(x,{...sources,live:sources.live.replace("location.hostname.startsWith","location.hostname.includes")}),"changed client anchor");
 rejects(()=>prepareProductionSources(x,{...sources,auth:sources.auth.replace("amountYen:1000","amountYen:999")}),"changed fixture");
 rejects(()=>prepareProductionSources(x,{...sources,marker:sources.marker+"\n"+spec.stageMarker}),"extra stage marker");
 return n;
}
console.log('Production offline target/source preparation: '+runTests(assert.ok,sources)+' checks PASS');
