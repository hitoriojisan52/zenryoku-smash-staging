'use strict';
// Read-only deployment preflight. No credentials, network, or migration runner.
const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const schemaFile=path.resolve(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql');
const migrationFiles=Object.freeze(['category-claims','schedules','document','guidance-notice'].map(x=>path.join(path.dirname(schemaFile),'tournament-entry-'+x+'-migration-candidate.sql')));
const capacityMigrationFile=path.join(path.dirname(schemaFile),'tournament-entry-capacity-migration-candidate.sql');
const uploadMigrationFile=path.join(path.dirname(schemaFile),'tournament-entry-upload-migration-candidate.sql');
const migrationSql=()=>migrationFiles.map(f=>fs.readFileSync(f,'utf8')).join('\n');
const namespaceSql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name GLOB 'app_entry_*' AND type IN ('table','index','trigger','view') ORDER BY type,name";
const fail=reason=>{throw Error('ENTRY_DEPLOYMENT_'+reason);};
function definitions(rows){
 if(!Array.isArray(rows)||rows.some(x=>typeof x.name!=='string'||typeof x.type!=='string'||typeof x.tbl_name!=='string'||typeof x.sql!=='string'))fail('SCHEMA_SHAPE');
 // Keep SQL literal content intact. Do not normalize away CHECK constraints,
 // trigger actions, quoted identifiers, whitespace within string values, etc.
 return rows.map(x=>[x.type,x.name,x.tbl_name,x.sql.trim().replace(/;$/,'')]).sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1]));
}
function expectedEntrySchema(version='legacy'){
 if(!['legacy','current','capacity','capacity-upload'].includes(version))fail('VERSION');
 const db=new DatabaseSync(':memory:');
 try{db.exec('CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER)');db.exec(fs.readFileSync(schemaFile,'utf8'));if(version!=='legacy'){db.exec('PRAGMA foreign_keys=ON');db.exec('BEGIN');db.exec(migrationSql());if(['capacity','capacity-upload'].includes(version))db.exec(fs.readFileSync(capacityMigrationFile,'utf8'));if(version==='capacity-upload')db.exec(fs.readFileSync(uploadMigrationFile,'utf8'));db.exec('COMMIT');}return definitions(db.prepare(namespaceSql).all());}finally{db.close();}
}
const rewardMismatchSql="SELECT (SELECT COUNT(*) FROM app_entry_reward_receipts r WHERE NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.kind='tournament_entry' AND j.member_id=r.member_id AND j.source_id=r.tournament_id AND j.operation_id='SMASH-ENTRY:'||r.tournament_id AND j.delta=5 AND j.at_raw=r.awarded_at))+(SELECT COUNT(*) FROM app_smash_ticket_journal j WHERE j.kind='tournament_entry' AND NOT EXISTS(SELECT 1 FROM app_entry_reward_receipts r WHERE r.member_id=j.member_id AND r.tournament_id=j.source_id AND j.operation_id='SMASH-ENTRY:'||r.tournament_id AND j.delta=5 AND j.at_raw=r.awarded_at)) AS bad";
const absentRewardSql="SELECT COUNT(*) AS bad FROM app_smash_ticket_journal WHERE kind='tournament_entry'";
const claimsMismatchSql="SELECT (SELECT COUNT(*) FROM app_entry_player_claims c WHERE NOT EXISTS(SELECT 1 FROM app_entry_players p JOIN app_entry_applications a ON a.application_id=p.application_id AND a.tournament_id=p.tournament_id WHERE p.application_id=c.application_id AND p.member_id=c.member_id AND p.tournament_id=c.tournament_id AND a.status IN ('pending','approved')))+(SELECT COUNT(*) FROM app_entry_players p JOIN app_entry_applications a ON a.application_id=p.application_id AND a.tournament_id=p.tournament_id WHERE p.member_id IS NOT NULL AND a.status IN ('pending','approved') AND NOT EXISTS(SELECT 1 FROM app_entry_player_claims c WHERE c.application_id=p.application_id AND c.member_id=p.member_id AND c.tournament_id=p.tournament_id)) AS bad";
// Exact comparison includes category identity and the event restriction, not
// merely the existence of a claim for a member in an event.
const currentClaimsMismatchSql=`SELECT (
 (SELECT COUNT(*) FROM (SELECT p.tournament_id,a.category_id,p.member_id,p.application_id FROM app_entry_players p JOIN app_entry_applications a USING(application_id,tournament_id) WHERE p.member_id IS NOT NULL AND a.status IN ('pending','approved') EXCEPT SELECT tournament_id,category_id,member_id,application_id FROM app_entry_player_claims))+
 (SELECT COUNT(*) FROM (SELECT tournament_id,category_id,member_id,application_id FROM app_entry_player_claims EXCEPT SELECT p.tournament_id,a.category_id,p.member_id,p.application_id FROM app_entry_players p JOIN app_entry_applications a USING(application_id,tournament_id) WHERE p.member_id IS NOT NULL AND a.status IN ('pending','approved')))+
 (SELECT COUNT(*) FROM (SELECT c.tournament_id,c.member_id FROM app_entry_player_claims c JOIN app_entry_tournaments t USING(tournament_id) WHERE t.multiple_categories_allowed=0 GROUP BY c.tournament_id,c.member_id HAVING COUNT(*)>1))) AS bad`;
const scheduleMismatchSql=`SELECT (SELECT COUNT(*) FROM app_entry_applications a WHERE (SELECT COUNT(*) FROM app_entry_application_schedule s WHERE s.application_id=a.application_id AND s.tournament_id=a.tournament_id AND s.category_id=a.category_id)<>1)+(SELECT COUNT(*) FROM app_entry_schedule_overrides o WHERE o.rank_key<>'' AND NOT EXISTS(SELECT 1 FROM app_entry_categories c,json_each(c.ranks_json) r WHERE c.tournament_id=o.tournament_id AND c.category_id=o.category_id AND r.value=o.rank_key)) AS bad`;
function entrySchemaState(read){
 const actual=definitions(read(namespaceSql));if(!actual.length)return 'absent';
 if(JSON.stringify(actual)===JSON.stringify(expectedEntrySchema('legacy')))return 'legacy';
 if(JSON.stringify(actual)===JSON.stringify(expectedEntrySchema('current')))return 'current';
 if(JSON.stringify(actual)===JSON.stringify(expectedEntrySchema('capacity')))return 'capacity';
 if(JSON.stringify(actual)===JSON.stringify(expectedEntrySchema('capacity-upload')))return 'capacity-upload';
 fail('SCHEMA_MISMATCH');
}
const seedSql="SELECT COUNT(*) AS n,COALESCE(SUM(singleton_key='entry' AND generation=1 AND desired=0 AND lease_id IS NULL AND lease_until_ms=0 AND blocked_until_ms=0),0) AS initial FROM app_entry_menu_sync";
const one=(read,sql)=>{const rows=read(sql);if(!Array.isArray(rows)||rows.length!==1||!rows[0]||typeof rows[0]!=='object')fail('READ_SHAPE');return rows[0];};
const zero=(read,sql,reason)=>{if(one(read,sql).bad!==0)fail(reason);};
function inspectEntryDeployment(read,{expect='absent',version='legacy'}={}){
 if(typeof read!=='function'||!['absent','fresh','ready'].includes(expect))fail('MODE');
 const expected=expectedEntrySchema(version),actual=definitions(read(namespaceSql));
 if(!actual.length){if(expect!=='absent')fail('MISSING_SCHEMA');zero(read,absentRewardSql,'ORPHAN_REWARD');return 'absent';}
 if(JSON.stringify(actual)!==JSON.stringify(expected))fail('SCHEMA_MISMATCH');
 if(expect==='absent')fail('ALREADY_PRESENT');
 const seed=one(read,seedSql);if(seed.n!==1)fail('MENU_SINGLETON');
 zero(read,rewardMismatchSql,'REWARD_MISMATCH');zero(read,version!=='legacy'?currentClaimsMismatchSql:claimsMismatchSql,'CLAIM_MISMATCH');
 if(version!=='legacy')zero(read,scheduleMismatchSql,'SCHEDULE_MISMATCH');
 if(['capacity','capacity-upload'].includes(version)){
  // Explicit capacity-only witness; ordinary legacy/current checks are unchanged.
  zero(read,`SELECT COUNT(*) AS bad FROM app_entry_capacity_versions v WHERE
    (SELECT COUNT(*) FROM app_entry_capacity_parts p WHERE p.operation_id=v.operation_id)<>v.part_count
    OR EXISTS(SELECT 1 FROM app_entry_capacity_parts p WHERE p.operation_id=v.operation_id AND
      (p.part_no<0 OR p.part_no>=v.part_count OR length(p.data)<>CASE WHEN p.part_no=v.part_count-1 THEN ((v.size_bytes-p.part_no*262143+2)/3)*4 ELSE 349524 END
       OR (p.part_no<v.part_count-1 AND instr(p.data,'=')<>0)))`,'CAPACITY_PARTS');
  zero(read,`SELECT CASE WHEN COALESCE(SUM(size_bytes),0)>262144000 THEN 1 ELSE 0 END AS bad FROM
   (SELECT size_bytes FROM app_entry_capacity_guidance UNION ALL SELECT size_bytes FROM app_entry_capacity_originals UNION ALL SELECT size_bytes FROM app_entry_capacity_copies)`,'CAPACITY_STORAGE');
  zero(read,`WITH manifest AS (SELECT t.tournament_id,COALESCE((SELECT COALESCE(json_extract(o.response_json,'$.publicDocuments'),json_extract(o.response_json,'$.originals'),'[]')
    FROM app_entry_tournament_operations o WHERE o.tournament_id=t.tournament_id AND (json_extract(o.response_json,'$.registrationMode')='simple-v1' OR json_type(o.response_json,'$.publicDocuments')='array')
    ORDER BY json_extract(o.response_json,'$.version') DESC LIMIT 1),'[]') AS docs FROM app_entry_tournaments t)
    SELECT COUNT(*) AS bad FROM manifest m,json_each(m.docs) j WHERE
    (json_extract(j.value,'$.kind')='guidance' AND NOT EXISTS(SELECT 1 FROM app_entry_capacity_guidance v WHERE v.tournament_id=m.tournament_id AND v.version=json_extract(j.value,'$.version') AND v.content_hash=json_extract(j.value,'$.contentHash') AND v.size_bytes=json_extract(j.value,'$.sizeBytes')))
    OR (json_extract(j.value,'$.kind')='template' AND NOT EXISTS(SELECT 1 FROM app_entry_capacity_originals v WHERE v.tournament_id=m.tournament_id AND v.version=json_extract(j.value,'$.version') AND v.content_hash=json_extract(j.value,'$.contentHash') AND v.size_bytes=json_extract(j.value,'$.sizeBytes')))
    OR COALESCE(json_extract(j.value,'$.kind'),'') NOT IN ('guidance','template')`,'CAPACITY_MANIFEST');
 }
 if(version==='capacity-upload'){
  // Only the new exact schema enters this branch. Existing capacity witness
  // remains strict and the canonical archive checks above always run.
  zero(read,`SELECT COUNT(*) AS bad FROM app_entry_upload_sets s WHERE
   (s.state='committed' AND (NOT EXISTS(SELECT 1 FROM app_entry_upload_files f WHERE f.upload_id=s.upload_id) OR
      EXISTS(SELECT 1 FROM app_entry_upload_files f LEFT JOIN app_entry_upload_seals v USING(upload_id,file_no) WHERE f.upload_id=s.upload_id AND (v.content_hash IS NULL OR v.content_hash<>f.expected_hash)) OR
      NOT ((s.purpose='tournament' AND EXISTS(SELECT 1 FROM app_entry_tournament_operations o WHERE o.operation_id=s.upload_id AND o.actor_member_id=s.actor_member_id)) OR
           (s.purpose<>'tournament' AND EXISTS(SELECT 1 FROM app_entry_document_operations o WHERE o.operation_id=s.upload_id AND o.actor_member_id=s.actor_member_id)))))
   OR (s.state IN ('committed','expired') AND (EXISTS(SELECT 1 FROM app_entry_upload_chunks c WHERE c.upload_id=s.upload_id) OR EXISTS(SELECT 1 FROM app_entry_upload_proofs p WHERE p.upload_id=s.upload_id)))`,'UPLOAD_TERMINAL');
  zero(read,`SELECT COUNT(*) AS bad FROM app_entry_upload_proofs p LEFT JOIN app_entry_upload_chunks c USING(upload_id,file_no,chunk_no)
    WHERE c.digest IS NULL OR p.chunk_digest<>c.digest
      OR (p.chunk_no=0 AND p.previous_mac<>printf('%064d',0))
      OR (p.chunk_no>0 AND NOT EXISTS(SELECT 1 FROM app_entry_upload_proofs prev WHERE prev.upload_id=p.upload_id AND prev.file_no=p.file_no AND prev.chunk_no=p.chunk_no-1 AND prev.state_mac=p.previous_mac))`,'UPLOAD_PROOF_CHAIN');
  zero(read,`SELECT CASE WHEN (SELECT COUNT(*) FROM app_entry_upload_sets WHERE state='open')>4
    OR COALESCE((SELECT SUM(f.size_bytes) FROM app_entry_upload_files f JOIN app_entry_upload_sets s USING(upload_id) WHERE s.state='open'),0)>12582912
    OR EXISTS(SELECT 1 FROM app_entry_upload_files f JOIN app_entry_upload_sets s USING(upload_id) WHERE s.state='open' GROUP BY f.upload_id HAVING SUM(f.size_bytes)>3145728)
    THEN 1 ELSE 0 END AS bad`,'UPLOAD_RESERVATION');
 }
 if(expect==='fresh'){
  if(seed.initial!==1)fail('NOT_FRESH');
  const tables=expected.filter(x=>x[0]==='table'&&x[1]!=='app_entry_menu_sync').map(x=>x[1]);
  const sql='SELECT '+tables.map(t=>'(SELECT COUNT(*) FROM '+t+')').join('+')+' AS bad';
  zero(read,sql,'NOT_FRESH');
 }
 return expect;
}
// Pure individual-file witness for the separately authorized migration/restore
// runner. One file at a time; no DB calls, logging, or data output here.
function verifyCapacityArchiveFile(metadata,parts){
 const {kind,size_bytes,content_hash,part_count}=metadata;
 if(!['guidance','original','copy'].includes(kind)||!Number.isSafeInteger(size_bytes)||size_bytes<1||size_bytes>(kind==='guidance'?2097152:1048576)||!/^([0-9a-f]{64})$/.test(content_hash)||!Number.isSafeInteger(part_count)||part_count<0||!Array.isArray(parts)||parts.length!==(part_count||1))fail('CAPACITY_FILE');
 if(part_count&&part_count!==Math.ceil(size_bytes/262143))fail('CAPACITY_FILE');
 const hash=require('node:crypto').createHash('sha256');let bytes=0;
 for(const [i,p] of parts.entries()){
  const n=part_count?Math.min(262143,size_bytes-i*262143):size_bytes;
  if(p.part_no!==i||typeof p.data!=='string'||p.data.length!==Math.ceil(n/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(p.data))fail('CAPACITY_FILE');
  const b=Buffer.from(p.data,'base64');
  if(b.length!==n||b.toString('base64')!==p.data)fail('CAPACITY_FILE');
  hash.update(b);bytes+=b.length;
 }
 if(bytes!==size_bytes||hash.digest('hex')!==content_hash)fail('CAPACITY_FILE');
 return true;
}
// The first user-check activation only mounts entry business screens. No send,
// scheduled reward or menu switch flags may be introduced through this path.
const entryBinding='APP_NATIVE_TOURNAMENT_ENTRY_ENABLED';
const entryCoreBindings=()=>[{name:entryBinding,type:'plain_text',text:'true'}];
function entryCoreFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))fail('SURFACE');
 const f=b.filter(x=>typeof x.name==='string'&&x.name.startsWith('APP_NATIVE_TOURNAMENT_ENTRY_'));
 if(!f.length)return false;
 if(f.length!==1||f[0].name!==entryBinding||f[0].type!=='plain_text'||f[0].text!=='true')fail('CORE_SURFACE');
 return true;
}
// The original initial-install witness stays strict. Only the dedicated
// validation deployer recognizes the separately activated exact menu pair.
const entryStageMenuBindings=()=>['APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED'].map(name=>({name,type:'plain_text',text:'true'}));
function entryStageMenuOnlyFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))fail('SURFACE');
 const pair=entryStageMenuBindings(),names=new Set(pair.map(x=>x.name)),found=b.filter(x=>names.has(x.name));
 if(!found.length){entryCoreFromSurface(surface);return false;}
 if(found.length!==2||!pair.every(y=>found.some(x=>x.name===y.name&&x.type===y.type&&x.text===y.text)))fail('MENU_SURFACE');
 if(!entryCoreFromSurface({settings:{bindings:b.filter(x=>!names.has(x.name))}}))fail('MENU_CORE_REQUIRED');
 return true;
}
const {entryRewardActivationAt,benefitKeys,entryStageBenefitsValidationAllowed}=require('../d1-staging/app-native/tournament-entry-release-policy.cjs');
function entryStageBenefitsBindings(from,send='true',rewards='true'){
 if(!entryRewardActivationAt(from)||!['true','false'].includes(send)||!['true','false'].includes(rewards))fail('BENEFITS_START');
 const values=[send,rewards,from];return benefitKeys.map((name,i)=>({name,type:'plain_text',text:values[i]}));
}
function entryStageBenefitsStateFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))fail('SURFACE');
 const found=b.filter(x=>benefitKeys.includes(x.name));if(!found.length)return null;
 const [send,rewards,from]=benefitKeys.map(k=>found.find(x=>x.name===k)?.text);
 if(found.length!==3||!entryRewardActivationAt(from)||!['true','false'].includes(send)||!['true','false'].includes(rewards)||!entryStageBenefitsBindings(from,send,rewards).every(y=>found.some(x=>x.name===y.name&&x.type===y.type&&x.text===y.text)))fail('BENEFITS_SURFACE');
 const safe={settings:{bindings:b.filter(x=>!benefitKeys.includes(x.name))}};
 if(!(entryStageMenuOnlyFromSurface(safe)||entryCoreFromSurface(safe)))fail('BENEFITS_CORE_REQUIRED');
 return {from,send,rewards};
}
function entryStageBenefitsFromSurface(surface){return entryStageBenefitsStateFromSurface(surface)?.from??null;}
function stageBaseSurface(surface){
 if(!entryStageBenefitsFromSurface(surface))return surface;
 return {settings:{bindings:surface.settings.bindings.filter(x=>!benefitKeys.includes(x.name))}};
}
function entryStageMenuFromSurface(surface){return entryStageMenuOnlyFromSurface(stageBaseSurface(surface));}
function entryStageCoreFromSurface(surface){
 const base=stageBaseSurface(surface);
 return entryStageMenuOnlyFromSurface(base)||entryCoreFromSurface(base);
}
// Offline-only first activation contract. The real caller must separately prove
// target, owner approval, current main, exact cron, quota, and one-shot upload.
// Never choose a start time here or treat this plan as an execution permit.
function entryStageBenefitsInitialPlan(surface,from,now){
 if(!(now instanceof Date)||!Number.isFinite(now.getTime())||!entryRewardActivationAt(from)||Date.parse(from)<=now.getTime())fail('BENEFITS_INITIAL_BOUNDARY');
 if(entryStageBenefitsStateFromSurface(surface)!==null||!entryStageMenuFromSurface(surface))fail('BENEFITS_INITIAL_STATE');
 const prior=surface.settings.bindings;
 if(prior.some(b=>!b||typeof b.name!=='string'||!b.name||typeof b.type!=='string')||new Set(prior.map(b=>b.name)).size!==prior.length||prior.some(b=>b.name.startsWith('ZS_APP_PRODUCTION_')))fail('BENEFITS_INITIAL_SCOPE');
 const bindings=entryStageBenefitsBindings(from,'true','true');
 const env=Object.fromEntries([...prior,...bindings].filter(b=>b.type==='plain_text').map(b=>[b.name,b.text]));
 if(env.APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED!=='true'||env.APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED!=='true'||env.APP_NATIVE_MY_SMASH_SAMPLES_ENABLED!=='true'||!entryStageBenefitsValidationAllowed(env,{entryStageValidation:true,entryStageMenuValidation:true,entryStageBenefitsValidation:true},false))fail('BENEFITS_INITIAL_SCOPE');
 return {state:{from,send:'true',rewards:'true'},bindings};
}
// Exact binding delta, no unrelated setting/cron change. Do not log the
// compared provider metadata; the existing full surface witness also applies.
const canonicalBindingValue=v=>Array.isArray(v)?v.map(canonicalBindingValue):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonicalBindingValue(v[k])])):v;
function verifyEntryStageBenefitsInitialReadback(before,after,plan){
 if(!plan||JSON.stringify(plan.state)!==JSON.stringify({from:plan.state?.from,send:'true',rewards:'true'})||JSON.stringify(plan.bindings)!==JSON.stringify(entryStageBenefitsBindings(plan.state.from,'true','true')))fail('BENEFITS_INITIAL_PLAN');
 if(entryStageBenefitsStateFromSurface(before)!==null||!entryStageMenuFromSurface(before)||!entryStageMenuFromSurface(after)||JSON.stringify(entryStageBenefitsStateFromSurface(after))!==JSON.stringify(plan.state))fail('BENEFITS_INITIAL_READBACK');
 const canonicalList=list=>JSON.stringify(list.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(canonicalBindingValue));
 if(!Array.isArray(before.cron)||!Array.isArray(after.cron)||JSON.stringify(before.cron.slice().sort())!==JSON.stringify(after.cron.slice().sort())||canonicalList([...before.settings.bindings,...plan.bindings])!==canonicalList(after.settings.bindings))fail('BENEFITS_INITIAL_READBACK');
 return true;
}
// #1121 owner execution approval 7733397611; normal stage run 49530763368
// observed the five anonymous counts. This is a one-shot configuration permit,
// not an ordinary deploy flag. Fixed future JST midnight reward cutoff;
// notification settings take effect on verified upload, no retrospective sends.
// The existing runtime guards recheck counts, target, quota and exact parent.
const ENTRY_BENEFITS_MARKER='approved-entry-benefits-initial-1121';
const ENTRY_BENEFITS_INITIAL_APPROVAL=Object.freeze({
 "record": 7733397611,
 "parent": "dd2a06c94f64e7b85a109aec2ef1b27a6add5494",
 "subject": "approved-entry-benefits-initial-1121: #1121 stage notifications and rewards only",
 "notBefore": "2026-12-15T13:20:00.000Z",
 "expires": "2026-12-15T14:50:00.000Z",
 "from": "2026-12-15T15:00:00.000Z",
 "counts": Object.freeze({
  "active": 14,
  "admins": 4,
  "applicationRecipients": 0,
  "invalidRecipients": 0,
  "currentOwners": 1
 })
});
const entryBenefitsCountKeys=Object.freeze(['active','admins','applicationRecipients','invalidRecipients','currentOwners']);
function entryBenefitsInitialRequest(env,mode,commitText='',now=new Date(),approved=ENTRY_BENEFITS_INITIAL_APPROVAL){
 const marker=env?.ZS_APP_STAGE_ENTRY_BENEFITS_INITIAL;
 if(!marker)return null;
 const stripped={...env};delete stripped.ZS_APP_STAGE_ENTRY_BENEFITS_INITIAL;
 const validAt=x=>entryRewardActivationAt(x)!==null;
 const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
 if(marker!==ENTRY_BENEFITS_MARKER||!require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(stripped,mode)||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_ACTOR_ID!=='357278270'||env.ZS_RECEIPT_RECOVERY_DIAGNOSE||env.ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF||!approved||!Number.isSafeInteger(approved.record)||approved.record<=0||!sha(approved.parent)||!validAt(approved.notBefore)||!validAt(approved.expires)||!validAt(approved.from)||!(now instanceof Date)||!Number.isFinite(now.getTime()))fail('BENEFITS_APPROVAL_REQUIRED');
 const at=now.toISOString();
 if(approved.notBefore>at||at>=approved.expires||approved.expires>approved.from||Date.parse(approved.expires)-Date.parse(approved.notBefore)>86400000||approved.subject!==ENTRY_BENEFITS_MARKER+': #1121 stage notifications and rewards only')fail('BENEFITS_APPROVAL_WINDOW');
 const split=commitText.indexOf('\n\n'),parents=split<0?[]:commitText.slice(0,split).split('\n').filter(l=>l.startsWith('parent ')),subject=split<0?'':commitText.slice(split+2).split('\n')[0];
 if(parents.length!==2||parents[0]!=='parent '+approved.parent||!sha(parents[1].slice(7))||subject!==approved.subject)fail('BENEFITS_APPROVAL_COMMIT');
 validateEntryBenefitsCounts(approved.counts);
 return approved;
}
const validEntrySubject="length(m.line_user_id)=33 AND substr(m.line_user_id,1,1) IN ('U','u') AND substr(m.line_user_id,2) NOT GLOB '*[^0-9A-Fa-f]*'";
const entryBenefitsRecipientsSql=`SELECT (SELECT COUNT(*) FROM members WHERE active=1) AS active,
 (SELECT COUNT(*) FROM members WHERE active=1 AND is_admin=1) AS admins,
 (SELECT COUNT(*) FROM members m JOIN app_entry_notice_settings s ON s.target='admin:'||m.member_id WHERE m.active=1 AND m.is_admin=1 AND s.enabled=1 AND COALESCE((SELECT enabled FROM app_entry_notice_settings WHERE target='global'),1)=1) AS applicationRecipients,
 (SELECT COUNT(*) FROM members m WHERE m.active=1 AND COALESCE((${validEntrySubject}),0)=0) AS invalidRecipients,
 (SELECT COUNT(DISTINCT m.member_id) FROM members m JOIN app_entry_applications a ON a.owner_member_id=m.member_id WHERE m.active=1 AND a.status IN ('pending','approved')) AS currentOwners`;
function validateEntryBenefitsCounts(counts,{inspectOnly=false}={}){
 if(!counts||Object.keys(counts).length!==entryBenefitsCountKeys.length||entryBenefitsCountKeys.some(k=>!Number.isSafeInteger(counts[k])||counts[k]<0)||counts.active<1||counts.admins>counts.active||counts.applicationRecipients>counts.admins||counts.currentOwners>counts.active||(!inspectOnly&&(counts.invalidRecipients!==0||counts.applicationRecipients>100)))fail('BENEFITS_RECIPIENT_SCOPE');
 return Object.fromEntries(entryBenefitsCountKeys.map(k=>[k,counts[k]]));
}
// Only anonymous aggregate integers may be emitted by the ordinary stage witness.
function inspectEntryBenefitsRecipientScope(rows){
 if(!Array.isArray(rows)||rows.length!==1)fail('BENEFITS_RECIPIENT_SCOPE');
 const counts=validateEntryBenefitsCounts(rows[0],{inspectOnly:true});
 return {counts,eligible:counts.invalidRecipients===0&&counts.applicationRecipients<=100};
}
function verifyEntryBenefitsRecipientScope(rows,approved){
 if(!Array.isArray(rows)||rows.length!==1||JSON.stringify(validateEntryBenefitsCounts(rows[0]))!==JSON.stringify(validateEntryBenefitsCounts(approved)))fail('BENEFITS_RECIPIENT_CHANGED');
 return true;
}
function entryCoreRequest(marker,event,attempt,ref,mode){
 if(marker===undefined||marker==='')return false;
 if(marker!=='20261129-entry-core-approved'||event!=='push'||attempt!=='1'||ref!=='refs/heads/main'||mode!=='update-schedule')fail('APPROVAL_REQUIRED');
 return true;
}
module.exports={migrationFiles,migrationSql,capacityMigrationFile,uploadMigrationFile,entrySchemaState,verifyCapacityArchiveFile,currentClaimsMismatchSql,scheduleMismatchSql,namespaceSql,expectedEntrySchema,inspectEntryDeployment,rewardMismatchSql,claimsMismatchSql,entryCoreBindings,entryCoreFromSurface,entryStageCoreFromSurface,entryStageMenuBindings,entryStageMenuFromSurface,entryStageBenefitsBindings,entryStageBenefitsFromSurface,entryStageBenefitsStateFromSurface,entryStageBenefitsInitialPlan,verifyEntryStageBenefitsInitialReadback,ENTRY_BENEFITS_MARKER,entryBenefitsInitialRequest,entryBenefitsRecipientsSql,inspectEntryBenefitsRecipientScope,verifyEntryBenefitsRecipientScope,entryCoreRequest};

