'use strict';
// Offline-only package builder. No API transport, tokens, deployment or D1 execution.
// The existing ordinary stage deployer intentionally remains unchanged.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process'),{gzipSync}=require('node:zlib');
const {NAME,DBNAME}=require('./app-native-business-stage.cjs');
const stop=code=>{throw Error('SHARED_STAGE_PACKAGE_NO_GO_'+code)};
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
const cls='SharedCredentialObjectCandidate',binding='SHARED_CREDENTIAL_OBJECT',tag='shared-role-sqlite-v1';
const schemaParts=Object.freeze(['shared-role-state-candidate.sql','shared-role-config-candidate.sql','shared-role-last-admin-candidate.sql','shared-role-legacy-retirement-candidate.sql']);
const oldFlags=Object.freeze(['APP_NATIVE_DEVELOPER_ENABLED','APP_NATIVE_DEVELOPER_PIN_ENABLED','APP_NATIVE_DEVELOPER_MASTER_ENABLED']);
const requiredSecrets=Object.freeze(['SHARED_ROLE_SERVICE_KEY','SHARED_CREDENTIAL_PEPPER']);
const addedTables=Object.freeze(['app_shared_role_config','app_shared_role_demotion_witness','app_shared_role_legacy_retirement','app_shared_role_legacy_witness','app_shared_role_state']);
const removedTriggers=Object.freeze(['tr_developer_master_last_admin_update','tr_developer_member_role']);
const inventorySql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
const snapshot=db=>db.prepare(inventorySql).all().map(x=>({...x}));
const ident=s=>{if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(s))stop('IDENTIFIER');return '"'+s+'"'};
const key=x=>x.type+':'+x.name;
// Use a local in-memory reference schema only. Derive complete trigger SQL from
// SQLite itself; never split SQL at semicolons or import live business data.
function migrationPlan(db,root){
 if(db.prepare('PRAGMA database_list').all().some(x=>x.file))stop('LOCAL_ONLY');
 const before=snapshot(db),prior=new Map(before.map(x=>[key(x),x]));
 if(addedTables.some(x=>prior.has('table:'+x))||removedTriggers.some(x=>!prior.has('trigger:'+x)))stop('PREIMAGE');
 db.exec('SAVEPOINT shared_role_offline_plan');
 try{
  for(const f of schemaParts)db.exec(fs.readFileSync(path.join(root,'d1-staging/app-native',f),'utf8'));
  const after=snapshot(db),next=new Map(after.map(x=>[key(x),x]));
  const removed=before.filter(x=>!next.has(key(x))),added=after.filter(x=>!prior.has(key(x)));
  if(JSON.stringify(removed.map(x=>x.name).sort())!==JSON.stringify([...removedTriggers].sort())||removed.some(x=>x.type!=='trigger')||JSON.stringify(added.filter(x=>x.type==='table').map(x=>x.name).sort())!==JSON.stringify(addedTables)||added.some(x=>!['table','trigger','index'].includes(x.type)||!/^tr_shared_|^app_shared_role_/.test(x.name)))stop('DDL_SCOPE');
  if(before.some(x=>next.has(key(x))&&JSON.stringify(x)!==JSON.stringify(next.get(key(x)))))stop('OLD_SCHEMA_CHANGED');
  // Preserve creation order, including the relative order of new triggers.
  const ordered=db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY rowid").all().filter(x=>!prior.has(key(x))&&next.has(key(x)));
  const sql=ordered.map(x=>({sql:x.sql,params:[]}));
  sql.push(...removed.map(x=>({sql:'DROP TRIGGER '+ident(x.name),params:[]})));
  // Projection and its guard are in the same eventual D1 batch as DDL. No
  // marker for the no-legacy-account case, no credential copy or deletion.
  sql.push({sql:"INSERT INTO app_shared_role_legacy_retirement SELECT 'legacy-retirement',unixepoch(),COUNT(*) FROM app_developer_accounts HAVING COUNT(*)>0",params:[]});
  const guard=(condition,...params)=>({sql:"SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('SHARED_STAGE_MIGRATION_GUARD','$.x') END AS authorized",params});
  const compare=(objects)=>[
   guard("("+inventorySql.replace('SELECT type,name,tbl_name,sql','SELECT COUNT(*)').replace(' ORDER BY type,name','')+")=?",objects.length),
   ...objects.map(x=>guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type=? AND name=? AND tbl_name=? AND sql=?)",x.type,x.name,x.tbl_name,x.sql))];
  const batch=[...compare(before),guard("EXISTS(SELECT 1 FROM app_setup_state z JOIN members m ON m.member_id=z.bootstrap_admin_member_id WHERE z.singleton_key='app' AND z.state='ready' AND z.generation>=2 AND m.active=1 AND m.is_admin=1)"),...sql,...compare(after),guard("NOT EXISTS(SELECT 1 FROM app_shared_role_config) AND NOT EXISTS(SELECT 1 FROM app_shared_role_demotion_witness) AND NOT EXISTS(SELECT 1 FROM app_shared_role_legacy_witness) AND ((NOT EXISTS(SELECT 1 FROM app_developer_accounts) AND NOT EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement) AND NOT EXISTS(SELECT 1 FROM app_shared_role_state)) OR EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement r WHERE r.account_count=(SELECT COUNT(*) FROM app_developer_accounts) AND r.account_count=(SELECT COUNT(*) FROM app_shared_role_state)))")];
  if(batch.length>1000||batch.some(x=>Buffer.byteLength(x.sql)>100000||x.params.length>100)||Buffer.byteLength(JSON.stringify({batch}))>900000)stop('BATCH_LIMIT');
  return {beforeDigest:sha(JSON.stringify(before)),afterDigest:sha(JSON.stringify(after)),batch,digest:sha(JSON.stringify(batch)),addedTables:[...addedTables],removedTriggers:[...removedTriggers],deploymentAllowed:false};
 }finally{db.exec('ROLLBACK TO shared_role_offline_plan; RELEASE shared_role_offline_plan')}
}
function materializeStageBundle({root,dir,runtimeDir,revision}){
 if(![root,dir,runtimeDir].every(p=>typeof p==='string'&&path.isAbsolute(p))||!/^[a-f0-9]{40}$/.test(revision))stop('BUILD_CONFIG');
 const base=path.join(root,'d1-staging/app-native'),entry=path.join(dir,'entry.mjs'),out=path.join(dir,'out'),conf=path.join(dir,'wrangler.json');
 const nr=require('./my-smash-nr-delivery.cjs'),delivery=nr.prepareNrDelivery(root,require('./app-native-legacy-assets.cjs').legacyAssets(root));
 const options={legacyAssets:delivery.assets,nrInitialAssetOverrides:delivery.initialOverrides,nrImageEtags:nr.nrDeliveryEtags(delivery.assets),buildInfo:{revision,builtAt:new Date().toISOString()}};
 // A separate exact-version fence keeps this package closed by default; the
 // existing business-stage handler additionally verifies origin, marker and mode.
 fs.writeFileSync(entry,'import {handleBusinessStage,handleBusinessStageScheduled} from '+JSON.stringify(path.join(base,'business-stage-worker.mjs'))+';\nexport {SharedCredentialObjectCandidate} from '+JSON.stringify(path.join(base,'shared-role-credential-object-candidate.mjs'))+';\nconst options='+JSON.stringify(options)+';\nconst admitted=e=>e?.ZS_APP_STAGE_SHARED_ROLE_REVISION==='+JSON.stringify(revision)+'&&e.APP_NATIVE_SHARED_ROLE_ENABLED==="true"&&'+JSON.stringify(oldFlags)+'.every(k=>e[k]===undefined);\nconst closed=()=>new Response(null,{status:503,headers:{"cache-control":"no-store"}});\nexport default {fetch:(req,env,ctx)=>admitted(env)?handleBusinessStage(req,env,{...options,waitUntil:ctx.waitUntil.bind(ctx)}):closed(),scheduled:async(c,e)=>{if(!admitted(e))return;await handleBusinessStageScheduled(c,e)}};\n');
 const config={name:NAME,main:entry,compatibility_date:'2026-11-24',workers_dev:false,preview_urls:false,observability:{enabled:false},d1_databases:[{binding:'APP_NATIVE_BFF_DB',database_name:DBNAME,database_id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'}],durable_objects:{bindings:[{name:binding,class_name:cls}]},migrations:[{tag,new_sqlite_classes:[cls]}]};
 fs.writeFileSync(conf,JSON.stringify(config));
 const run=spawnSync(path.join(runtimeDir,'node_modules','.bin','wrangler'),['deploy','--dry-run','--config',conf,'--outdir',out],{cwd:root,env:{PATH:process.env.PATH||'',HOME:dir,CI:'true',WRANGLER_SEND_METRICS:'false'},encoding:'utf8',timeout:120000,maxBuffer:2*1024*1024});
 if(run.error||run.status!==0)stop('OFFLINE_BUILD');
 const files=fs.readdirSync(out).filter(p=>/\.(?:js|mjs)$/.test(p));if(files.length!==1)stop('MODULE_COUNT');
 const source=fs.readFileSync(path.join(out,files[0]),'utf8'),bytes=Buffer.byteLength(source),gzipBytes=gzipSync(source).length;
 if(!bytes||bytes>64*1024*1024||!source.includes(cls)||!source.includes('ZS_APP_STAGE_SHARED_ROLE_REVISION'))stop('BUNDLE');
 return {source,bytes,gzipBytes,digest:sha(source),revision,config,requiredSecrets,oldFlags,releaseAllowed:false,deploymentAllowed:false};
}
module.exports={migrationPlan,materializeStageBundle,addedTables,removedTriggers,requiredSecrets,oldFlags};
