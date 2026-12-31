// Issue #731: isolated candidate; not mounted. BFF must supply session-bound DB,
// verified subject, server clock and audit key. Never trust a body role/subject.
import {normalizeFields,normalizeFee,normalizeAnswers,externalRegistrationYear,TKA_FIELD_ID,isTrioCategory,teamComposition,validateTeamDefinition} from './tournament-entry-fields.mjs';
import {uploadSchemaEnabled,loadUploadManifest,readSealedUploadBytes,stagedCapacityInserts,uploadCommitStatements} from './tournament-entry-upload.mjs';
import {submissionBytes,guidanceBytes,validateRegistrationWorkbook,validateRegistrationWorkbookBytes,capacityDb,capacityInserts,assertCapacityBytes,capacityFile,capacityFileColumns,capacityFileJoin,capacityFileOrder,entryCapacityTotal,capacityStorageQuery,checkCapacityStorage} from './tournament-entry-originals.mjs';
import {associationUrl} from './tournament-entry-association.mjs';
import {entryDutyListStatement,projectEntryDuties,entryDutyDeleteSafeSql,entryDutyScheduleSafeSql,lookupEntryDuty} from './tournament-native.mjs';
function guidanceUrl(value){if(value===null||value==='')return null;try{if(typeof value!=='string'||!value.startsWith('https://'))throw Error();const u=associationUrl(value);if(!/\.pdf$/i.test(new URL(u).pathname))throw Error();return u;}catch{deny('invalid_input','ENTRY_GUIDANCE_URL');}}
const q=(db,sql,...v)=>db.prepare(sql).bind(...v);
const deny=(code,detail)=>{throw Object.assign(new Error(code),{code,detail});};
const guard=(db,sql,...v)=>q(db,`SELECT CASE WHEN (${sql}) THEN 1 ELSE json_extract('ENTRY_GUARD','$.ok') END AS authorized`,...v);
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)";
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const op=x=>id(x)&&x.length>=12;
const version=x=>Number.isSafeInteger(x)&&x>=0&&x<Number.MAX_SAFE_INTEGER;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const txt=(x,n,required=false)=>{if(typeof x!=='string'||x.trim().length>n||required&&!x.trim())deny('invalid_input');return x.trim();};
const gender=x=>{if(x!==null&&!['male','female'].includes(x))deny('invalid_input');return x;};
const exact=(b,k)=>{if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==k.length||k.some(x=>!Object.hasOwn(b,x)))deny('invalid_input');};
const optional=(b,required,extra)=>{if(!b||typeof b!=='object'||Array.isArray(b)||required.some(k=>!Object.hasOwn(b,k))||Object.keys(b).some(k=>!required.includes(k)&&!extra.includes(k)))deny('invalid_input');};
// Japan has no DST after 1951. Avoid an expensive cold Intl time-zone
// initialization on modern requests, retain exact historical fallback.
let historicalJstFormatter;
const dateJst=now=>{
 const t=now.getTime();
 if(Number.isFinite(t)&&t>=Date.UTC(1952,0,1)&&t<Date.UTC(9999,11,30))return new Date(t+32400000).toISOString().slice(0,10);
 return (historicalJstFormatter??=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'})).format(now);
};
const slotOpen=(t,slot,at,today)=>!!slot&&t.recruitment_open===1&&slot.event_date>=today&&(!slot.recruitment_deadline||at<slot.recruitment_deadline)&&(!slot.association_deadline_at||at<slot.association_deadline_at);
// Existing date-only schema: compare in JST, never browser/UTC calendar days.
const withinAssociationDay=(deadline,associationDay)=>associationDay===null||deadline!==null&&dateJst(new Date(deadline))<=associationDay;
const allowedCategory=(category,actorGender)=>!['male','female'].includes(actorGender)||!['male','female'].includes(category.genderRule)||category.genderRule===actorGender;
const active="EXISTS(SELECT 1 FROM members WHERE member_id=? AND active=1)";
const auth=(db,sub,a,admin=false)=>guard(db,ready+" AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1"+(admin?' AND is_admin=1':'')+')',a.member_id,sub);
async function actor(db,sub,admin=false){
 if(typeof sub!=='string'||!/^U[a-f0-9]{32}$/i.test(sub))deny('forbidden');
 const a=await q(db,`SELECT member_id,is_admin FROM members WHERE line_user_id=? AND active=1 AND ${ready}`,sub).first();
 if(!a||admin&&a.is_admin!==1)deny('forbidden');return a;
}
async function batch(db,ss){const r=await db.batch(ss);if(!Array.isArray(r)||r.length!==ss.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))deny('unavailable');return r.map(x=>x.results);}
async function hash(key,value){if(typeof key!=='string'||key.length<32)deny('unavailable');const e=new TextEncoder(),k=await crypto.subtle.importKey('raw',e.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',k,e.encode(JSON.stringify(value)))),x=>x.toString(16).padStart(2,'0')).join('');}
const receipt=(db,table,operationId)=>q(db,`SELECT actor_member_id,request_hash,response_json FROM ${table} WHERE operation_id=?`,operationId);
// Internal writer protocol marker in existing operation receipts. Do not expose it in API results.
export const encodeEntryReceipt=response=>JSON.stringify({...response,_entryWriteVersion:2});
export function decodeEntryReceipt(raw){const result=JSON.parse(raw);delete result._entryWriteVersion;return result;}
function replay(rows,a,h){if(!rows.length)return null;const r=rows[0];if(r.actor_member_id!==a.member_id||r.request_hash!==h)deny('conflict');return decodeEntryReceipt(r.response_json);}
async function write({db,sub,a,admin,table,operationId,h,ss,response,onCommitted}){
 try{await batch(db,ss);if(onCommitted)try{await onCommitted()}catch{/* notification failure must never reverse or obscure the confirmed write */}return response;}
 catch{
  let rows;try{[,rows]=await batch(db,[auth(db,sub,a,admin),receipt(db,table,operationId)]);}catch{deny('result_unknown');}
  const prior=replay(rows,a,h);if(prior)return prior;
  // No receipt is not proof of no commit; caller must not auto-resend.
  deny('result_unknown');
 }
}
export function ageOn(birth,at){if(!day(birth)||!day(at)||birth>at)return null;return Number(at.slice(0,4))-Number(birth.slice(0,4))-(at.slice(5)<birth.slice(5)?1:0);}
// Reuse the same projection in member.manage.list's existing admin/session-fenced batch.
export function entryProfileStatements(db,now,personal=false){return [q(db,`SELECT m.member_id,m.display_name,m.name_kana,m.is_admin,${personal?'p.gender,p.birth_date,':''}COALESCE(p.version,0) AS version FROM members m LEFT JOIN app_entry_member_profiles p ON p.member_id=m.member_id WHERE m.active=1 ORDER BY m.name_kana,m.member_id LIMIT 1001`),q(db,`SELECT y.* FROM app_entry_association_years y JOIN members m ON m.member_id=y.member_id WHERE m.active=1 ORDER BY y.association_year DESC LIMIT 10001`),q(db,rankEventSql('m.active=1')+' LIMIT 10001',dateJst(now)),q(db,rankManualSql('m.active=1')+' LIMIT 2001'),q(db,"SELECT target,enabled,version FROM app_entry_notice_settings WHERE target='global' OR EXISTS(SELECT 1 FROM members m WHERE m.active=1 AND m.is_admin=1 AND target='admin:'||m.member_id) LIMIT 1002")];}
export function projectEntryProfiles(rows,now,personal=false){
 const [members,years,rankEvents,rankManuals,noticeSettings]=rows; if(members.length>1000||years.length>10000||rankEvents.length>10000||rankManuals.length>2000||noticeSettings.length>1001)deny('unavailable');
 const map=new Map();for(const y of years){if(!map.has(y.member_id))map.set(y.member_id,[]);map.get(y.member_id).push({year:y.association_year,status:y.registration_status});}
 const currentRanks=rankMap(rankEvents,rankManuals);
 const notices=new Map(noticeSettings.map(r=>[r.target,{enabled:r.enabled===1,version:r.version}]));
 return {entryNotice:notices.get('global')??{enabled:true,version:0},members:members.map(m=>({...(m.is_admin===1?{entryNotice:notices.get('admin:'+m.member_id)??{enabled:false,version:0}}:{}),memberId:m.member_id,name:m.display_name,nameKana:m.name_kana,isAdmin:m.is_admin===1,...(personal?{gender:m.gender??null,birthDate:m.birth_date??null,age:ageOn(m.birth_date,dateJst(now))}:{}),version:m.version,associationYears:map.get(m.member_id)??[],ranks:Object.fromEntries(['singles','doubles'].map(k=>[k,currentRanks.get(m.member_id+'|'+k)??rankView(null,null)]))}))};
}
export async function readEntryProfiles({db,verifiedLineSubject:sub,body:b,now=new Date()}){
 exact(b,[]);const a=await actor(db,sub,true);
 const [, ...rows]=await batch(db,[auth(db,sub,a,true),...entryProfileStatements(db,now,true)]);
 return {actorMemberId:a.member_id,...projectEntryProfiles(rows,now,true)};
}
export async function saveEntryProfile({db,verifiedLineSubject:sub,body:b,auditHmacKey,now=new Date()}){
 optional(b,['operationId','memberId','expectedVersion','gender','birthDate'],['associationYears','rankChanges']);
 if(!op(b.operationId)||!id(b.memberId)||!version(b.expectedVersion)||b.birthDate!==null&&(!day(b.birthDate)||ageOn(b.birthDate,dateJst(now))===null)||b.associationYears!==undefined&&(!Array.isArray(b.associationYears)||b.associationYears.length>100))deny('invalid_input');
 const g=gender(b.gender),years=b.associationYears?.map(y=>{exact(y,['year','status']);if(!Number.isSafeInteger(y.year)||y.year<1900||y.year>9999||!['registered','not_registered','unset'].includes(y.status))deny('invalid_input');return {year:y.year,status:y.status};}).sort((x,y)=>x.year-y.year)??null;
 if(years!==null&&new Set(years.map(y=>y.year)).size!==years.length)deny('invalid_input');
 // Only explicitly changed ranks participate in this profile transaction.
 const changes=b.rankChanges===undefined?null:normalizePersonalRankChanges(b.rankChanges);
 const a=await actor(db,sub,true),t='app_entry_profile_operations',m=b.memberId,h=await hash(auditHmacKey,['entry.profile.v1',a.member_id,m,b.expectedVersion,g,b.birthDate,years,...(changes===null?[]:[['rankChanges',changes]])]);
 const today=dateJst(now),at=now.toISOString();
 const [,ops,profiles,oldYears,live]=await batch(db,[auth(db,sub,a,true),receipt(db,t,b.operationId),q(db,'SELECT * FROM app_entry_member_profiles WHERE member_id=?',m),q(db,'SELECT association_year,registration_status FROM app_entry_association_years WHERE member_id=? ORDER BY association_year',m),q(db,'SELECT member_id FROM members WHERE member_id=? AND active=1',m)]);
 const prior=replay(ops,a,h);if(prior)return prior;if(!live.length)deny('forbidden');
 if((profiles[0]?.version??0)!==b.expectedVersion)deny('conflict','ENTRY_STALE');
 const rankWrites=[],rankVersions={};
 if(changes?.length){
  const [, ...rankRows]=await batch(db,[auth(db,sub,a,true),...changes.flatMap(c=>[q(db,rankEventSql('m.member_id=? AND c.rank_kind=? AND m.active=1')+' LIMIT 1',today,m,c.rankKind),q(db,rankManualSql('m.member_id=? AND r.rank_kind=? AND m.active=1'),m,c.rankKind)])]);
  for(const [i,c] of changes.entries()){
   const before=rankView(rankRows[i*2][0],rankRows[i*2+1][0]),k=c.rankKind;
   if(before.basis.manualVersion!==c.basis.manualVersion||JSON.stringify(before.basis.event)!==JSON.stringify(c.basis.event))deny('conflict','ENTRY_STALE');
   if(before.rank===c.rank)deny('conflict','ENTRY_STALE');
   const next=c.basis.manualVersion+1,child='profile-rank-'+await hash(auditHmacKey,['entry.profile.rank.child.v1',b.operationId,h,k]);
   rankVersions[k]=next;
   rankWrites.push(...personalRankWriteStatements(db,m,k,c.basis,today,child,a.member_id,c.rank,'個人情報更新',at,h,before,{operationId:child,memberId:m,rankKind:k,version:next}));
  }
 }
 const response={operationId:b.operationId,memberId:m,version:b.expectedVersion+1,...(changes===null?{}:{rankVersions})};
 const ss=[auth(db,sub,a,true),guard(db,active,m),guard(db,'COALESCE((SELECT version FROM app_entry_member_profiles WHERE member_id=?),0)=?',m,b.expectedVersion),q(db,'INSERT INTO app_entry_member_profiles(member_id,gender,birth_date,version) VALUES(?,?,?,1) ON CONFLICT(member_id) DO UPDATE SET gender=excluded.gender,birth_date=excluded.birth_date,version=version+1',m,g,b.birthDate),...(years===null?[]:[q(db,'DELETE FROM app_entry_association_years WHERE member_id=?',m),q(db,"INSERT INTO app_entry_association_years(member_id,association_year,registration_status) SELECT ?,json_extract(value,'$.year'),json_extract(value,'$.status') FROM json_each(?)",m,JSON.stringify(years))]),...rankWrites,q(db,`INSERT INTO ${t} VALUES(?,?,?,?,?,?,?,?)`,b.operationId,m,a.member_id,h,at,JSON.stringify({profile:profiles[0]??null,years:oldYears}),JSON.stringify({gender:g,birthDate:b.birthDate,...(years===null?{}:{years}),...(changes===null?{}:{rankChanges:changes.map(({rankKind,rank})=>({rankKind,rank}))})}),encodeEntryReceipt(response))];
 return write({db,sub,a,admin:true,table:t,operationId:b.operationId,h,ss,response});
}
// Identify only unambiguous individual disciplines. A team, mixed or trio
// category must never become an individual rank, even with a matching count.
export function automaticEntryRankKind({name,playerCount,genderRule}){
 const n=name.normalize('NFKC').toUpperCase().replace(/\s+/g,'');
 if(/団体|チーム|トリ|混合|ミックス|MIX|TEAM|TRIO|(?:^|[^A-Z])(?:XD|TD)(?:$|[^A-Z])/.test(n))return 'none';
 if(playerCount===1&&['any','male','female'].includes(genderRule)&&/シングルス|SINGLES|(?:^|[^A-Z])(?:MS|WS|LS|S)(?:$|[^A-Z])|[男女]単/.test(n))return 'singles';
 if(playerCount===2&&['male','female'].includes(genderRule)&&/ダブルス|DOUBLES|(?:^|[^A-Z])(?:MD|WD|LD|D)(?:$|[^A-Z])|[男女]複/.test(n))return 'doubles';
 return 'none';
}
const scheduleKeys=['categoryId','rankKey','eventDate','venue','recruitmentDeadline','associationDeadlineAt'];
function normalizeScheduleOverrides(value,categories){
 if(!Array.isArray(value)||value.length>120)deny('invalid_input','ENTRY_SCHEDULE');
 const rows=value.map(row=>{
  exact(row,scheduleKeys);
  const c=categories.find(x=>x.id===row.categoryId);
  if(!c||typeof row.rankKey!=='string'||row.rankKey!==''&&!c.ranks.includes(row.rankKey)||row.eventDate!==null&&!day(row.eventDate)||row.recruitmentDeadline!==null&&!instant(row.recruitmentDeadline)||row.associationDeadlineAt!==null&&!instant(row.associationDeadlineAt))deny('invalid_input','ENTRY_SCHEDULE');
  const venue=row.venue===null?null:txt(row.venue,200,true);
  if([row.eventDate,venue,row.recruitmentDeadline,row.associationDeadlineAt].every(v=>v===null))deny('invalid_input','ENTRY_SCHEDULE');
  return {categoryId:row.categoryId,rankKey:row.rankKey,eventDate:row.eventDate,venue,recruitmentDeadline:row.recruitmentDeadline,associationDeadlineAt:row.associationDeadlineAt};
 }).sort((a,b)=>a.categoryId.localeCompare(b.categoryId)||a.rankKey.localeCompare(b.rankKey));
 if(new Set(rows.map(r=>JSON.stringify([r.categoryId,r.rankKey]))).size!==rows.length)deny('invalid_input','ENTRY_SCHEDULE');return rows;
}
const scheduleView=r=>({categoryId:r.category_id,rankKey:r.rank_key,eventDate:r.event_date,venue:r.venue,recruitmentDeadline:r.recruitment_deadline,associationDeadlineAt:r.association_deadline_at});
const associationEnd=dayValue=>dayValue?new Date(dayValue+'T23:59:00+09:00').toISOString():null;
function effectiveSchedule(t,rows,categoryId,rankKey){
 const d=rows.find(r=>r.categoryId===categoryId&&r.rankKey===''),r=rows.find(r=>r.categoryId===categoryId&&r.rankKey===rankKey);
 return {eventDate:r?.eventDate??d?.eventDate??t.eventDate,venue:r?.venue??d?.venue??t.venue,recruitmentDeadline:r?.recruitmentDeadline??d?.recruitmentDeadline??t.recruitmentDeadline,associationDeadlineAt:r?.associationDeadlineAt??d?.associationDeadlineAt??t.associationDeadlineAt??associationEnd(t.associationDeadline)};
}
const applicationScheduleSql=`SELECT a.application_id,a.version,a.status,a.category_id,COALESCE(a.final_rank,a.approved_rank,a.requested_rank,'') AS rank_key,s.event_date,s.venue FROM app_entry_applications a JOIN app_entry_application_schedule s USING(application_id) WHERE a.tournament_id=? ORDER BY a.application_id LIMIT 1001`;
const sha256=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
export const entryRegistrationLayoutKey=tid=>sha256(new TextEncoder().encode(JSON.stringify(['entry.registration.layout.v1',tid])));
const hash64=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const registrationCell=v=>{const m=typeof v==='string'&&/^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(v);if(!m)return null;let col=0;for(const ch of m[1])col=col*26+ch.charCodeAt(0)-64;const row=Number(m[2]);return col<=16384&&row<=1048576?{letters:m[1],col,row}:null;};
export function normalizeEntryRegistrationLayout(layout,categories){
 if(layout===null)return null;
 const multi=layout?.version===2;optional(layout,['version','templateHash','rows','common',...(multi?['blocks']:[])],['order']);if(Object.hasOwn(layout,'order')&&!['application','rank','manual'].includes(layout.order))deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');if(![1,2].includes(layout.version)||!hash64(layout.templateHash)||!Array.isArray(layout.rows)||layout.rows.length<1||layout.rows.length>300||!Array.isArray(layout.common)||layout.common.length>50)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');
 const used=new Set(),coverage=new Set(),tkaCoverage=new Set(),rules=new Map(),regions=new Map(),blocks=new Map();const reserve=(sheet,ref)=>{const k=JSON.stringify([sheet,ref]);if(used.has(k)||used.size>=10000)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');used.add(k);};
 const validSheet=v=>typeof v==='string'&&v.trim().length>0&&v.length<=100&&!/[\u0000-\u001f]/.test(v);
 if(multi){
  if(!Array.isArray(layout.blocks)||!layout.blocks.length||layout.blocks.length>60)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');
  for(const b of layout.blocks){
   exact(b,['id','categoryId','rankKey','sheet','first','last','step']);const c=categories.find(c=>c.id===b.categoryId),lo=registrationCell(b.first),hi=registrationCell(b.last),height=hi&&lo?hi.row-lo.row+1:0;
   if(!id(b.id)||blocks.has(b.id)||!c||typeof b.rankKey!=='string'||b.rankKey!==''&&!c.ranks.includes(b.rankKey)||!validSheet(b.sheet)||!lo||!hi||hi.col<lo.col||hi.row<lo.row||hi.col-lo.col>199||!Number.isSafeInteger(b.step)||b.step<1||b.step>200||height%b.step||height/b.step>1000)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');
   for(const prev of blocks.values())if(prev.sheet===b.sheet&&lo.col<=prev.hi.col&&hi.col>=prev.lo.col&&lo.row<=prev.hi.row&&hi.row>=prev.lo.row)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');
   blocks.set(b.id,{...b,lo,hi,capacity:height/b.step});
  }
  for(const c of categories){const bs=[...blocks.values()].filter(b=>b.categoryId===c.id);if(!bs.length||bs.some(b=>b.rankKey==='')&&bs.some(b=>b.rankKey!=='')||!bs.some(b=>b.rankKey==='')&&c.ranks.some(r=>!bs.some(b=>b.rankKey===r)))deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');}
 }
 for(const m of layout.rows){
  exact(m,['sheet','cell','categoryId','source','step','capacity','required',...(multi?['blockId']:[])]);const c=categories.find(c=>c.id===m.categoryId),a=registrationCell(m.cell);if(!c||!validSheet(m.sheet)||!a||typeof m.source!=='string'||m.source.length>180||!Number.isSafeInteger(m.step)||m.step<1||m.step>200||!Number.isSafeInteger(m.capacity)||m.capacity<1||m.capacity>1000||typeof m.required!=='boolean'||a.row+(m.capacity-1)*m.step>1048576)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');
  const group=multi?m.blockId:c.id;
  if(multi){const b=blocks.get(group);if(!b||b.categoryId!==c.id||b.sheet!==m.sheet||b.step!==m.step||b.capacity!==m.capacity||a.col<b.lo.col||a.col>b.hi.col||a.row<b.lo.row||a.row>=b.lo.row+b.step)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');}
  else{const region=regions.get(group);if(region){if(region.sheet!==m.sheet||region.step!==m.step||region.capacity!==m.capacity)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');region.first=Math.min(region.first,a.row);region.last=Math.max(region.last,a.row);if(region.last-region.first>=m.step)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');}else regions.set(group,{sheet:m.sheet,step:m.step,capacity:m.capacity,first:a.row,last:a.row});}
  const [scope,slot,field,...extra]=m.source.split('|'),builtin=['name','kana','affiliation','gender','birthDate','age','associationStatus'];let good=false;
  if(scope==='entry')good=field===undefined&&['category','rank','eventDate','venue'].includes(slot);
  if(scope==='team')good=field===undefined&&c.fields.some(f=>f.id===slot&&f.scope==='team');
  const role=['role','role-field'].includes(scope),player=['player','field'].includes(scope),tka=c.fields.some(f=>f.id===TKA_FIELD_ID);
  if(role||player){const slotOk=role?tka&&['T','K','A'].includes(slot):/^[1-9]\d?$/.test(slot)&&Number(slot)<=c.playerCount;good=slotOk&&(scope==='role'||scope==='player'?builtin.includes(field):c.fields.some(f=>f.scope==='player'&&f.id===field));if(good){const key=group+'|'+(role?'role':'slot');if(rules.has(group)&&rules.get(group)!==key)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');rules.set(group,key);if(['role','player'].includes(scope)&&field==='name'){coverage.add(group+'|'+slot);if(role)tkaCoverage.add(group+'|'+slot);}if(scope==='field'&&field===TKA_FIELD_ID)tkaCoverage.add(group+'|'+slot);}}
  if(!good||extra.length)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');for(let i=0;i<m.capacity;i++)reserve(m.sheet,a.letters+(a.row+i*m.step));
 }
 for(const [group,c] of multi?[...blocks.values()].map(b=>[b.id,categories.find(c=>c.id===b.categoryId)]):categories.map(c=>[c.id,c])){const role=rules.get(group)===group+'|role',slots=role?['T','K','A']:Array.from({length:c.playerCount},(_,i)=>String(i+1));if(slots.some(x=>!coverage.has(group+'|'+x))||c.fields.some(f=>f.id===TKA_FIELD_ID)&&slots.some(x=>!tkaCoverage.has(group+'|'+x)))deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');}
 const commonKeys=new Set();for(const m of layout.common){optional(m,['sheet','cell','key'],['value']);if(Object.hasOwn(m,'value')&&(typeof m.value!=='string'||m.value.length>200||/[\u0000-\u001f]/.test(m.value)))deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');if(!validSheet(m.sheet)||!registrationCell(m.cell)||!['clubName','contactName','phone'].includes(m.key)||commonKeys.has(JSON.stringify([m.sheet,m.key])))deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');commonKeys.add(JSON.stringify([m.sheet,m.key]));const a=registrationCell(m.cell);if([...blocks.values()].some(b=>b.sheet===m.sheet&&a.col>=b.lo.col&&a.col<=b.hi.col&&a.row>=b.lo.row&&a.row<=b.hi.row))deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');reserve(m.sheet,m.cell);}
 const normalized={version:layout.version,templateHash:layout.templateHash,rows:layout.rows,common:layout.common,...(Object.hasOwn(layout,'order')?{order:layout.order}:{}),...(multi?{blocks:layout.blocks}:{}),categories:categories.map(c=>({id:c.id,name:c.name,playerCount:c.playerCount,genderRule:c.genderRule,ranks:c.ranks,fields:c.fields}))};if(new TextEncoder().encode(JSON.stringify(normalized)).length>64000)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');return normalized;
}
// A deleted registration is a tombstone in its existing immutable operation log.
// The original, layout and audit remain recoverable; do not reuse its ID.
export const entryNotDeletedSql="NOT EXISTS(SELECT 1 FROM app_entry_tournament_operations WHERE tournament_id=? AND json_extract(after_json,'$.deleted')=1)";
const entryLive=(expr)=>"NOT EXISTS(SELECT 1 FROM app_entry_tournament_operations deleted WHERE deleted.tournament_id="+expr+" AND json_extract(deleted.after_json,'$.deleted')=1)";
const relatedBasisSql=expr=>`json_array((SELECT json_group_array(json_array(application_id,version,status)) FROM (SELECT application_id,version,status FROM app_entry_applications WHERE tournament_id=${expr} ORDER BY application_id)),(SELECT COALESCE(MAX(version),0) FROM app_entry_originals WHERE tournament_id=${expr}),(SELECT COALESCE(MAX(version),0) FROM app_entry_guidance_originals WHERE tournament_id=${expr}),(SELECT COALESCE(MAX(version),0) FROM app_entry_submission_copies WHERE tournament_id=${expr}),(SELECT COALESCE(MAX(revision),0) FROM app_entry_submission_marks WHERE tournament_id=${expr}),(SELECT COALESCE(MAX(version),0) FROM app_entry_shared_layouts WHERE template_hash=?))`;
const relatedDeleteSafe=expr=>`${entryDutyDeleteSafeSql(expr)} AND NOT EXISTS(SELECT 1 FROM app_entry_applications ap JOIN app_entry_application_schedule sch USING(application_id) WHERE ap.tournament_id=${expr} AND ap.status='approved' AND sch.event_date<=?) AND NOT EXISTS(SELECT 1 FROM app_entry_reward_receipts rr WHERE rr.tournament_id=${expr}) AND NOT EXISTS(SELECT 1 FROM app_entry_notice_delivery nd JOIN app_entry_operations eo USING(operation_id) JOIN app_entry_applications ap USING(application_id) WHERE ap.tournament_id=${expr} AND nd.status='processing') AND NOT EXISTS(SELECT 1 FROM app_entry_schedule_notice_delivery nd JOIN app_entry_tournament_operations eo USING(operation_id) WHERE eo.tournament_id=${expr} AND nd.status='processing')`;
async function readRelatedDeletePreview({db,sub,a,b,now}){
 exact(b,['mode','tournamentId']);if(!id(b.tournamentId))deny('invalid_input');const tid=b.tournamentId,key=await entryRegistrationLayoutKey(tid);
 const [,rows]=await batch(db,[auth(db,sub,a,true),q(db,`SELECT t.version,${relatedBasisSql('t.tournament_id')} AS basis,CASE WHEN ${relatedDeleteSafe('t.tournament_id')} THEN 1 ELSE 0 END AS safe,(SELECT COUNT(*) FROM app_entry_applications WHERE tournament_id=t.tournament_id) AS applications,(SELECT COUNT(*) FROM app_entry_submission_copies WHERE tournament_id=t.tournament_id) AS copies FROM app_entry_tournaments t WHERE t.tournament_id=? AND ${entryLive('t.tournament_id')}`,key,dateJst(now),tid)]);
 if(rows.length!==1)deny('not_found');const row=rows[0];if(typeof row.basis!=='string'||row.basis.length>128000)deny('conflict','ENTRY_DELETE_PROTECTED');
 return {actorMemberId:a.member_id,tournamentId:tid,version:row.version,relatedBasis:row.safe===1?row.basis:null,canDelete:row.safe===1,applicationCount:row.applications,copyCount:row.copies};
}
async function deleteEntryTournament({db,verifiedLineSubject:sub,body:b,auditHmacKey,now}){
 const related=Object.hasOwn(b,'relatedBasis');exact(b,['operationId','tournamentId','expectedVersion','action',...(related?['relatedBasis']:[])]);if(b.action!=='delete'||!op(b.operationId)||!id(b.tournamentId)||!version(b.expectedVersion)||b.expectedVersion<1||related&&(typeof b.relatedBasis!=='string'||!b.relatedBasis.length||b.relatedBasis.length>128000))deny('invalid_input');
 const a=await actor(db,sub,true),tid=b.tournamentId,t='app_entry_tournament_operations',h=await hash(auditHmacKey,['entry.tournament.delete.v1',a.member_id,tid,b.expectedVersion,...(related?[['related',b.relatedBasis]]:[])]);
 db=await capacityDb(db);
 const allowed=related?`EXISTS(SELECT 1 FROM app_entry_tournaments t WHERE t.tournament_id=? AND t.version=? AND ${relatedBasisSql('t.tournament_id')}=? AND ${relatedDeleteSafe('t.tournament_id')} AND ${entryLive('t.tournament_id')})`:"EXISTS(SELECT 1 FROM app_entry_tournaments WHERE tournament_id=? AND version=? AND recruitment_open=0) AND NOT EXISTS(SELECT 1 FROM app_entry_applications WHERE tournament_id=?) AND NOT EXISTS(SELECT 1 FROM app_entry_submission_copies WHERE tournament_id=?) AND "+entryNotDeletedSql+" AND "+entryDutyDeleteSafeSql("?");
 const args=related?[tid,b.expectedVersion,await entryRegistrationLayoutKey(tid),b.relatedBasis,dateJst(now)]:[tid,b.expectedVersion,tid,tid,tid,tid];const [,ops,rows,check]=await batch(db,[auth(db,sub,a,true),receipt(db,t,b.operationId),q(db,'SELECT * FROM app_entry_tournaments WHERE tournament_id=?',tid),q(db,'SELECT CASE WHEN '+allowed+' THEN 1 ELSE 0 END AS allowed',...args)]);
 const prior=replay(ops,a,h);if(prior)return prior;if(rows[0]?.version!==b.expectedVersion)deny('conflict','ENTRY_STALE');if(check[0]?.allowed!==1)deny('conflict','ENTRY_DELETE_PROTECTED');
 const response={operationId:b.operationId,tournamentId:tid,version:b.expectedVersion+1,deleted:true};
 const ss=[auth(db,sub,a,true),guard(db,allowed,...args),q(db,'UPDATE app_entry_tournaments SET published=0,recruitment_open=0,version=version+1 WHERE tournament_id=? AND version=?',tid,b.expectedVersion),q(db,`INSERT INTO ${t} VALUES(?,?,?,?,?,?,?,?)`,b.operationId,tid,a.member_id,h,now.toISOString(),JSON.stringify({tournament:rows[0],...(related?{relatedBasis:b.relatedBasis}:{})}),JSON.stringify({deleted:true,reason:'誤登録の削除',...(related?{related:true}:{})}),encodeEntryReceipt(response))];
 return write({db,sub,a,admin:true,table:t,operationId:b.operationId,h,ss,response});
}
// #731 simple registration uses the existing category/answer/schedule storage.
// The code is the category ID within a tournament; old arbitrary IDs are preserved.
const simpleEntryPresets=Object.freeze({
 MD:['男子ダブルス',2,'male'],LD:['女子ダブルス',2,'female'],
 MS:['男子シングルス',1,'male'],LS:['女子シングルス',1,'female'],
 XD:['混合ダブルス',2,'mixed_pair'],'TD-AM':['男子トリダブ',3,'male'],
 'TD-AL':['女子トリダブ',3,'female'],'TD-XM':['男子2女子1トリダブ',3,'trio_2m1f'],
 'TD-XL':['男子1女子2トリダブ',3,'trio_1m2f'],TEAM:['チーム',null,'any']
});
const simpleEntryFields=Object.freeze({
 'entry-age':{label:'年齢',scope:'player',type:'number',required:false,maxLength:3,choices:[]},
 'entry-team-name':{label:'チーム名',scope:'team',type:'text',required:true,maxLength:10,choices:[]},
 'entry-note':{label:'備考',scope:'team',type:'text',required:false,maxLength:200,choices:[]},
 'entry-tka-role':{label:'出場順（TKA）',scope:'player',type:'choice',required:true,maxLength:1,choices:['T','K','A']}
});
export function validateSimpleEntryRegistration(b,categories,schedules){
 const invalid=()=>deny('invalid_input','ENTRY_REGISTRATION_REVIEW');
 if(b.registration.mode!=='simple-v1'||b.registration.reviewed!==true||b.registration.layout!==null||b.registration.skipExcel!==true||(Object.hasOwn(b.registration,'templateBase64')||Object.hasOwn(b.registration,'templateRef'))||b.expectedVersion!==0||b.recruitmentOpen!==false)invalid();
 validateSimpleEntryShape(b,categories,schedules);
}
function validateSimpleEntryShape(b,categories,schedules){
 const invalid=()=>deny('invalid_input','ENTRY_REGISTRATION_REVIEW');
 if(b.multipleCategoriesAllowed!==false||!b.associationDeadlineAt||!b.recruitmentDeadline||categories.length<1||categories.length>3||!Array.isArray(schedules)||schedules.length!==categories.length)invalid();
 for(const c of categories){
  if(!Object.hasOwn(simpleEntryPresets,c.id))invalid();
  const [name,count,rule]=simpleEntryPresets[c.id],trio=c.id.startsWith('TD-');
  if(c.name!==name||c.genderRule!==rule||(count===null?c.playerCount<4||c.playerCount>30:c.playerCount!==count)||c.fee!==null||c.ranks.some((rank,i)=>rank!==(i+1)+'部')||c.fields.some(f=>!Object.hasOwn(simpleEntryFields,f.id)||JSON.stringify(f)!==JSON.stringify({id:f.id,...simpleEntryFields[f.id]}))||c.fields.some(f=>f.id==='entry-tka-role')!==trio)invalid();
  const schedule=schedules.find(x=>x.categoryId===c.id&&x.rankKey==='');
  if(!schedule||!schedule.eventDate||!schedule.venue||schedule.recruitmentDeadline!==null||schedule.associationDeadlineAt!==null)invalid();
 }
 const first=[...schedules].sort((a,b)=>a.eventDate.localeCompare(b.eventDate)||a.categoryId.localeCompare(b.categoryId))[0];
 if(b.eventDate!==first.eventDate||b.venue!==first.venue)invalid();
}

// Only explicitly shared versions are public; the old archive can still store private originals.
const entryAttachmentManifest=tid=>`COALESCE((SELECT COALESCE(json_extract(o.response_json,'$.publicDocuments'),json_extract(o.response_json,'$.originals'),'[]') FROM app_entry_tournament_operations o WHERE o.tournament_id=${tid} AND (json_extract(o.response_json,'$.registrationMode')='simple-v1' OR json_type(o.response_json,'$.publicDocuments')='array') ORDER BY json_extract(o.response_json,'$.version') DESC LIMIT 1),'[]')`;
const entryOriginalTable=kind=>kind==='guidance'?'app_entry_guidance_originals':'app_entry_originals';
const attachmentLimit=6;
const attachmentName=(value,kind)=>{const n=txt(value,120,true);if(/[\\/\x00-\x1f\x7f]/.test(n)||!(kind==='guidance'?/\.pdf$/i:/\.xlsx$/i).test(n))deny('invalid_input','ENTRY_DOCUMENT_LIMIT');return n;};
const documentDisplayName=d=>d.name||(d.kind==='guidance'?'大会要項.pdf':'大会申込書.xlsx');
const documentNameKey=n=>n.normalize('NFKC').toLocaleLowerCase('ja-JP');
const documentExtension=n=>n.slice(n.lastIndexOf('.'));
const documentRenameName=(value,kind)=>{const n=attachmentName(value,kind);if(n!==value||/[<>:"|?*]/.test(n)||!n.slice(0,n.lastIndexOf('.')).trim())deny('invalid_input','ENTRY_DOCUMENT_LIMIT');return n;};
// #1262: initial publication only. No category/document/application mutation
// and never an intermediate recruitment-open state.
async function publishClosedEntryTournament({db,verifiedLineSubject:sub,body:b,auditHmacKey,now,onEntryTournamentCommitted}){
 exact(b,['operationId','tournamentId','expectedVersion','publicationOnly']);
 if(b.publicationOnly!==true||!op(b.operationId)||!id(b.tournamentId)||!version(b.expectedVersion)||b.expectedVersion<1)deny('invalid_input');
 const a=await actor(db,sub,true),tid=b.tournamentId,t='app_entry_tournament_operations',at=now.toISOString(),today=dateJst(now);
 const h=await hash(auditHmacKey,['entry.tournament.publish-only.v1',a.member_id,tid,b.expectedVersion]);
 const optionsSql="SELECT category_id,rank_key,event_date,recruitment_deadline,association_deadline_at FROM app_entry_schedule_options WHERE tournament_id=? ORDER BY category_id,rank_key LIMIT 601";
 const [,ops,events,categories,slots,live]=await batch(db,[auth(db,sub,a,true),receipt(db,t,b.operationId),
  q(db,'SELECT * FROM app_entry_tournaments WHERE tournament_id=?',tid),
  q(db,'SELECT category_id,ranks_json FROM app_entry_categories WHERE tournament_id=? ORDER BY category_id LIMIT 31',tid),
  q(db,optionsSql,tid),q(db,'SELECT CASE WHEN '+entryNotDeletedSql+' THEN 1 ELSE 0 END AS live',tid)]);
 const prior=replay(ops,a,h);if(prior)return prior;
 const old=events[0];
 if(events.length!==1||!old||live[0]?.live!==1)deny('not_found');
 if(old.version!==b.expectedVersion||old.published!==0||old.recruitment_open!==0)deny('conflict','TOURNAMENT_STALE');
 if(!categories.length||categories.length>30||!slots.length||slots.length>600)deny('conflict','ENTRY_SCHEDULE');
 let expected=[];try{for(const c of categories){
  const ranks=JSON.parse(c.ranks_json);if(!Array.isArray(ranks)||ranks.length>30||new Set(ranks).size!==ranks.length||ranks.some(r=>typeof r!=='string'||!r))deny('conflict','ENTRY_SCHEDULE');
  for(const r of ranks.length?ranks:[''])expected.push(JSON.stringify([c.category_id,r]));
 }}catch{deny('conflict','ENTRY_SCHEDULE');}
 const actual=slots.map(s=>JSON.stringify([s.category_id,s.rank_key]));
 if(JSON.stringify(expected.sort())!==JSON.stringify(actual.sort())||slots.some(s=>!day(s.event_date)||s.recruitment_deadline!==null&&!instant(s.recruitment_deadline)||s.association_deadline_at!==null&&!instant(s.association_deadline_at)))deny('conflict','ENTRY_SCHEDULE');
 const future=slots.filter(s=>s.event_date>=today);
 if(!future.length||future.some(s=>(s.recruitment_deadline===null||at<s.recruitment_deadline)&&(s.association_deadline_at===null||at<s.association_deadline_at)))deny('conflict','TOURNAMENT_STALE');
 const raw=JSON.stringify(slots.map(s=>[s.category_id,s.rank_key,s.event_date,s.recruitment_deadline,s.association_deadline_at]));
 const response={tournamentId:tid,version:old.version+1,published:true,recruitmentOpen:false,publicationOnly:true};
 const ss=[auth(db,sub,a,true),guard(db,'EXISTS(SELECT 1 FROM app_entry_tournaments WHERE tournament_id=? AND version=? AND published=0 AND recruitment_open=0) AND '+entryNotDeletedSql,tid,b.expectedVersion,tid),
  guard(db,'(SELECT json_group_array(json_array(category_id,rank_key,event_date,recruitment_deadline,association_deadline_at)) FROM ('+optionsSql+'))=json(?)',tid,raw),
  q(db,'UPDATE app_entry_tournaments SET published=1,recruitment_open=0,version=version+1 WHERE tournament_id=? AND version=? AND published=0 AND recruitment_open=0',tid,b.expectedVersion),
  guard(db,'changes()=1'),
  q(db,`INSERT INTO ${t} VALUES(?,?,?,?,?,?,?,?)`,b.operationId,tid,a.member_id,h,at,JSON.stringify({published:false,recruitmentOpen:false,version:old.version}),JSON.stringify(response),encodeEntryReceipt(response)),guard(db,'changes()=1')];
 return write({db,sub,a,admin:true,table:t,operationId:b.operationId,h,ss,response,onCommitted:onEntryTournamentCommitted?()=>onEntryTournamentCommitted({affectedCount:0}):null});
}
export async function saveEntryTournament({db,verifiedLineSubject:sub,body:b,auditHmacKey,now=new Date(),onEntryTournamentCommitted,requireRegistrationReview=false,requireSimpleRegistration=false}){
 if(Object.hasOwn(b??{},'publicationOnly'))return publishClosedEntryTournament({db,verifiedLineSubject:sub,body:b,auditHmacKey,now,onEntryTournamentCommitted});
 if(b?.action==='delete')return deleteEntryTournament({db,verifiedLineSubject:sub,body:b,auditHmacKey,now});
 optional(b,['operationId','tournamentId','expectedVersion','name','eventDate','venue','recruitmentOpen','recruitmentDeadline','associationDeadline','categories'],['multipleCategoriesAllowed','scheduleOverrides','associationDeadlineAt','scheduleChangeReason','eligibilityNotice','guidanceUrl','originals','registration','attachments','documentRenames','documentRemovals','uploadId']);
 if(Object.hasOwn(b,'associationDeadlineAt')&&b.associationDeadlineAt!==null&&!instant(b.associationDeadlineAt))deny('invalid_input','ENTRY_SCHEDULE');
 const suppliedEligibility=Object.hasOwn(b,'eligibilityNotice')?txt(b.eligibilityNotice,2000):undefined,suppliedGuidance=Object.hasOwn(b,'guidanceUrl')?guidanceUrl(b.guidanceUrl):undefined;
 const guidanceHash=suppliedEligibility!==undefined||suppliedGuidance!==undefined?[['guidance.v1',suppliedEligibility??null,suppliedGuidance??null,suppliedGuidance!==undefined]]:[];
 const scheduleChangeReason=Object.hasOwn(b,'scheduleChangeReason')?txt(b.scheduleChangeReason,300):'';
 if(Object.hasOwn(b,'multipleCategoriesAllowed')&&typeof b.multipleCategoriesAllowed!=='boolean')deny('invalid_input');
 if(!op(b.operationId)||!id(b.tournamentId)||!version(b.expectedVersion)||!day(b.eventDate)||typeof b.recruitmentOpen!=='boolean'||b.recruitmentDeadline!==null&&!instant(b.recruitmentDeadline)||b.associationDeadline!==null&&!day(b.associationDeadline)||!Array.isArray(b.categories)||b.categories.length<1||b.categories.length>30)deny('invalid_input');
 const name=txt(b.name,200,true),venue=txt(b.venue,200,true),requestedCategories=b.categories.map(c=>{optional(c,['id','name','playerCount','genderRule','ranks'],['fields','fee','rankKind']);if(!id(c.id)||!Number.isSafeInteger(c.playerCount)||c.playerCount<1||c.playerCount>30||!['any','male','female','mixed_pair','trio_2m1f','trio_1m2f'].includes(c.genderRule)||c.genderRule==='mixed_pair'&&c.playerCount!==2||['trio_2m1f','trio_1m2f'].includes(c.genderRule)&&c.playerCount!==3||!Array.isArray(c.ranks)||c.ranks.length>30)deny('invalid_input');const ranks=c.ranks.map(r=>txt(r,50,true));if(new Set(ranks).size!==ranks.length)deny('invalid_input');const fields=normalizeFields(c.fields??[]),fee=normalizeFee(c.fee??null,fields),rankKind=c.rankKind??'none';validateTeamDefinition(fields,c.playerCount,c.genderRule);if(!['none','singles','doubles'].includes(rankKind)||rankKind==='singles'&&c.playerCount!==1||rankKind==='doubles'&&(c.playerCount!==2||!['male','female'].includes(c.genderRule)))deny('invalid_input','ENTRY_RANK_KIND');return {id:c.id,name:txt(c.name,100,true),playerCount:c.playerCount,genderRule:c.genderRule,ranks,fields,fee,rankKind};}).sort((x,y)=>x.id.localeCompare(y.id));
 if(new Set(requestedCategories.map(x=>x.id)).size!==requestedCategories.length)deny('invalid_input');
 const suppliedSchedules=Object.hasOwn(b,'scheduleOverrides')?normalizeScheduleOverrides(b.scheduleOverrides,requestedCategories):null;
 const scheduleHash=Object.hasOwn(b,'scheduleOverrides')||Object.hasOwn(b,'associationDeadlineAt')||Object.hasOwn(b,'scheduleChangeReason')?[['schedule.v1',suppliedSchedules,Object.hasOwn(b,'associationDeadlineAt'),b.associationDeadlineAt??null,scheduleChangeReason]]:[];
 const a=await actor(db,sub,true),t='app_entry_tournament_operations',tid=b.tournamentId;db=await capacityDb(db);
 const transferArgs={db,verifiedLineSubject:sub,auditHmacKey,now};
 const transfer=Object.hasOwn(b,'uploadId')?await (b.uploadId===b.operationId?loadUploadManifest(transferArgs,{purpose:'tournament',uploadId:b.uploadId,tournamentId:tid,expectedVersion:b.expectedVersion,allowCommittedForReplay:true}):Promise.reject(Object.assign(Error('invalid_input'),{code:'invalid_input'}))):null;
 const usedFileNos=[];
 let historicalCapacityRaw=!transfer&&db.entryCapacity&&!(await uploadSchemaEnabled(db)),receiptOnlyRaw=false;
 if(!transfer&&db.entryCapacity&&!historicalCapacityRaw&&(Object.hasOwn(b,'originals')||Object.hasOwn(b,'attachments')||Object.hasOwn(b.registration??{},'templateBase64'))){
  // A previously accepted capacity-only operation remains exactly replayable
  // after the new schema, but may never become a new large raw write.
  const [,oldReceipt]=await batch(db,[auth(db,sub,a,true),receipt(db,t,b.operationId)]);
  receiptOnlyRaw=oldReceipt.length===1&&oldReceipt[0].actor_member_id===a.member_id;historicalCapacityRaw=receiptOnlyRaw;
 }
 // Raw compatibility is the original production limit, not the expanded transfer limit.
 const rawDocument=(raw,kind)=>{
  const cap=historicalCapacityRaw?(kind==='guidance'?2097152:1048576):(kind==='guidance'?1048576:524288);
  if(typeof raw!=='string'||raw.length>4*Math.ceil(cap/3))deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
  const bytes=(kind==='guidance'?guidanceBytes:submissionBytes)(raw);
  if(bytes.length>cap)deny('invalid_input','ENTRY_DOCUMENT_LIMIT');return bytes;
 };
 const fileRef=(ref,kind,name=null,replaceVersion=null)=>{
  exact(ref,['uploadId','fileNo','contentHash']);
  const f=transfer?.files[ref.fileNo];
  if(!transfer||ref.uploadId!==transfer.uploadId||!Number.isSafeInteger(ref.fileNo)||!f||f.fileNo!==ref.fileNo||f.kind!==(kind==='template'?'original':kind)||f.contentHash!==ref.contentHash||f.name!==name||f.replaceVersion!==replaceVersion||f.splitCount!==null||usedFileNos.includes(f.fileNo))deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
  usedFileNos.push(f.fileNo);return {fileNo:f.fileNo,contentHash:f.contentHash,sizeBytes:f.sizeBytes};
 };
 const wizard=Object.hasOwn(b,'registration');let registration=null;
 if(wizard){optional(b.registration,['reviewed','layout'],['templateBase64','templateRef','skipExcel','mode']);if(Object.hasOwn(b.registration,'mode'))validateSimpleEntryRegistration(b,requestedCategories,suppliedSchedules);if(b.expectedVersion!==0||b.registration.reviewed!==true||b.recruitmentOpen||!b.associationDeadline||!b.recruitmentDeadline||!withinAssociationDay(b.recruitmentDeadline,b.associationDeadline)||b.associationDeadlineAt!=null&&b.recruitmentDeadline>b.associationDeadlineAt)deny('invalid_input','ENTRY_REGISTRATION_REVIEW');registration=normalizeEntryRegistrationLayout(b.registration.layout,requestedCategories);if(Object.hasOwn(b.registration,'skipExcel')&&(b.registration.skipExcel!==true||registration))deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');if(!registration&&(Object.hasOwn(b.registration,'templateBase64')||Object.hasOwn(b.registration,'templateRef')))deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');}

 // Registration with selected originals is one transaction: no follow-up upload,
 // no partial tournament creation, and no new schema or source fetch.
 const originals=[];
 if(Object.hasOwn(b,'originals')){
  optional(b.originals,[],['guidance','template']);
  if(b.expectedVersion!==0||!Object.keys(b.originals).length)deny('invalid_input');
  for(const kind of ['guidance','template'])if(Object.hasOwn(b.originals,kind)){
   const raw=b.originals[kind],sealed=transfer?fileRef(raw,kind):null,bytes=sealed?null:rawDocument(raw,kind);
   const contentHash=sealed?.contentHash??Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
   // Derived operation identity is deterministic for result reconciliation and
   // cannot collide across tournament IDs or document types in normal use.
   const operationId='entry-original-'+await hash(auditHmacKey,['entry.registration.original.v1',tid,b.operationId,kind]);
   const sizeBytes=sealed?.sizeBytes??bytes.length;assertCapacityBytes(db,kind,sizeBytes);originals.push({kind,raw,bytes,contentHash,sizeBytes,operationId,...(sealed?{fileNo:sealed.fileNo}:{})});
  }
 }
 const attachments=[];
 if(Object.hasOwn(b,'attachments')){
  if(Object.hasOwn(b,'originals')||!Array.isArray(b.attachments)||b.attachments.length<1||b.attachments.length>attachmentLimit)deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
  let total=0;const replacements=new Set();
  for(const [i,d] of b.attachments.entries()){
   exact(d,['kind','name','replaceVersion',transfer?'fileRef':'fileBase64']);if(!['guidance','template'].includes(d.kind)||d.replaceVersion!==null&&(!version(d.replaceVersion)||d.replaceVersion===0||b.expectedVersion===0))deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
   const k=d.kind+':'+d.replaceVersion;if(d.replaceVersion!==null&&replacements.has(k))deny('invalid_input','ENTRY_DOCUMENT_LIMIT');if(d.replaceVersion!==null)replacements.add(k);
   const name=attachmentName(d.name,d.kind),sealed=transfer?fileRef(d.fileRef,d.kind,name,d.replaceVersion):null,bytes=sealed?null:rawDocument(d.fileBase64,d.kind),sizeBytes=sealed?.sizeBytes??bytes.length;assertCapacityBytes(db,d.kind,sizeBytes);total+=sizeBytes;if(total>(transfer||historicalCapacityRaw?entryCapacityTotal:1572864))deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
   const contentHash=sealed?.contentHash??await sha256(bytes),operationId='entry-original-'+await hash(auditHmacKey,['entry.attachment.v1',tid,b.operationId,i]);attachments.push({kind:d.kind,name,replaceVersion:d.replaceVersion,raw:d.fileBase64,bytes,contentHash,sizeBytes,operationId,...(sealed?{fileNo:sealed.fileNo}:{})});
  }
 }
 if(originals.reduce((sum,o)=>sum+o.sizeBytes,0)>(transfer||historicalCapacityRaw?entryCapacityTotal:1572864))deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
 const documentRenames=[];
 if(Object.hasOwn(b,'documentRenames')){
  if(!b.expectedVersion||Object.hasOwn(b,'originals')||!Array.isArray(b.documentRenames)||!b.documentRenames.length||b.documentRenames.length>attachmentLimit)deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
  const seen=new Set();
  for(const d of b.documentRenames){
   exact(d,['kind','version','name']);if(!['guidance','template'].includes(d.kind)||!version(d.version)||!d.version)deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
   const k=d.kind+':'+d.version;if(seen.has(k)||attachments.some(x=>x.kind===d.kind&&x.replaceVersion===d.version))deny('invalid_input','ENTRY_DOCUMENT_LIMIT');seen.add(k);
   documentRenames.push({kind:d.kind,version:d.version,name:documentRenameName(d.name,d.kind)});
  }
 }
 const documentRemovals=[];
 if(Object.hasOwn(b,'documentRemovals')){
  if(!b.expectedVersion||Object.hasOwn(b,'originals')||!Array.isArray(b.documentRemovals)||!b.documentRemovals.length||b.documentRemovals.length>attachmentLimit)deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
  const seen=new Set();
  for(const d of b.documentRemovals){
   exact(d,['kind','version']);if(d.kind!=='guidance'||!version(d.version)||!d.version)deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
   const k=d.kind+':'+d.version;
   if(seen.has(k)||attachments.some(x=>x.kind===d.kind&&x.replaceVersion===d.version)||documentRenames.some(x=>x.kind===d.kind&&x.version===d.version))deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
   seen.add(k);documentRemovals.push({kind:d.kind,version:d.version});
  }
 }
 if(wizard&&!registration&&b.registration.skipExcel!==true&&originals.some(o=>o.kind==='template'))deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');
 let layoutRef=null;
 if(registration){
  const raw=Object.hasOwn(b.registration,'templateBase64'),ref=Object.hasOwn(b.registration,'templateRef'),template=originals.find(o=>o.kind==='template');
  if(template&&(raw||ref)||raw&&transfer||ref&&!transfer)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');
  if(raw)assertCapacityBytes(db,'original',rawDocument(b.registration.templateBase64,'template').length);
  if(ref)layoutRef=fileRef(b.registration.templateRef,'template');
  const supplied=template?.contentHash??layoutRef?.contentHash??(raw?await sha256(rawDocument(b.registration.templateBase64,'template')):null);
  if(supplied!==registration.templateHash)deny('invalid_input','ENTRY_REGISTRATION_LAYOUT');
 }
 if(transfer&&usedFileNos.length!==transfer.files.length)deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
 const h=await hash(auditHmacKey,['entry.tournament.v1',a.member_id,tid,b.expectedVersion,name,b.eventDate,venue,b.recruitmentOpen,b.recruitmentDeadline,b.associationDeadline,requestedCategories,...(Object.hasOwn(b,'multipleCategoriesAllowed')?[b.multipleCategoriesAllowed]:[]),...scheduleHash,...guidanceHash,...(wizard?[['registration.v1',registration],...(b.registration.skipExcel===true?[['skipExcel',true]]:[]),...(Object.hasOwn(b.registration,'mode')?[['registrationMode',b.registration.mode]]:[])]:[]),...(originals.length?[['registration-originals.v1',originals.map(({kind,contentHash,sizeBytes})=>({kind,contentHash,sizeBytes}))]]:[]),...(attachments.length?[['entry-attachments.v1',attachments.map(({kind,name,replaceVersion,contentHash,sizeBytes})=>({kind,name,replaceVersion,contentHash,sizeBytes}))]]:[]),...(documentRenames.length?[['entry-document-renames.v1',documentRenames]]:[]),...(documentRemovals.length?[['entry-document-removals.v1',documentRemovals]]:[]),...(transfer?[['entry.upload.v1',transfer.manifestHash]]:[])]);
 const [,ops,ts,cs,apps,multipleClaims,storedSchedules,live]=await batch(db,[auth(db,sub,a,true),receipt(db,t,b.operationId),q(db,'SELECT * FROM app_entry_tournaments WHERE tournament_id=?',tid),q(db,'SELECT * FROM app_entry_categories WHERE tournament_id=? ORDER BY category_id',tid),q(db,applicationScheduleSql,tid),q(db,'SELECT member_id FROM app_entry_player_claims WHERE tournament_id=? GROUP BY member_id HAVING COUNT(*)>1 LIMIT 1',tid),q(db,'SELECT * FROM app_entry_schedule_overrides WHERE tournament_id=? ORDER BY category_id,rank_key LIMIT 121',tid),q(db,"SELECT CASE WHEN "+entryNotDeletedSql+" THEN 1 ELSE 0 END AS live, EXISTS(SELECT 1 FROM app_entry_tournament_operations o WHERE o.tournament_id=? AND json_extract(o.response_json,'$.registrationMode')='simple-v1') AS simple_registration",tid,tid)]);
 const prior=replay(ops,a,h);if(prior)return prior;if(receiptOnlyRaw||transfer&&transfer.state!=='open')deny('conflict');if(db.entryCapacity&&(originals.length||attachments.length)){const [,storage]=await batch(db,[auth(db,sub,a,true),capacityStorageQuery(db)]);checkCapacityStorage(storage,[...originals,...attachments].reduce((n,o)=>n+o.sizeBytes,0));}if(live[0]?.live!==1)deny('conflict','ENTRY_DELETE_PROTECTED');const old=ts[0];if((old?.version??0)!==b.expectedVersion)deny('conflict','ENTRY_STALE');
 // Public registration is a new closed draft only. Historical completed
 // receipts remain replayable above; callers cannot set this server option.
 if(requireRegistrationReview&&b.expectedVersion===0&&!wizard)deny('invalid_input','ENTRY_REGISTRATION_REVIEW');
 if(requireSimpleRegistration&&b.expectedVersion===0&&(!wizard||b.registration.mode!=='simple-v1'))deny('invalid_input','ENTRY_REGISTRATION_REVIEW');
 // Keep historical idempotent receipts replayable; new public attachments are PDF only.
 if(attachments.some(x=>x.kind!=='guidance')||documentRenames.some(x=>x.kind!=='guidance')||requireSimpleRegistration&&originals.some(x=>x.kind==='template'))deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
 let publishedDocuments=null,attachmentGuards=[],renamedDocuments=[],removedDocuments=[];
 if(attachments.length||documentRenames.length||documentRemovals.length){
  if(old?live[0]?.simple_registration!==1:!wizard||b.registration.mode!=='simple-v1')deny('invalid_input','ENTRY_REGISTRATION_REVIEW');
  const [,manifest,guidance,template]=await batch(db,[auth(db,sub,a,true),q(db,`SELECT ${entryAttachmentManifest('?')} AS documents`,tid),...['guidance','template'].map(kind=>q(db,`SELECT version,content_hash AS contentHash FROM ${entryOriginalTable(kind)} WHERE tournament_id=? ORDER BY version`,tid))]);
  publishedDocuments=JSON.parse(manifest[0].documents);if(!Array.isArray(publishedDocuments)||publishedDocuments.length>attachmentLimit)deny('unavailable');
  // Legacy XLSX originals remain in their immutable archive, but are no longer public.
  publishedDocuments=publishedDocuments.filter(x=>x.kind==='guidance');
  for(const r of documentRemovals){
   const idx=publishedDocuments.findIndex(x=>x.kind===r.kind&&x.version===r.version);
   if(idx<0)deny('conflict','ENTRY_STALE');
   const prev=publishedDocuments[idx];
   if(!guidance.some(x=>x.version===r.version&&x.contentHash===prev.contentHash))deny('conflict','ENTRY_STALE');
   removedDocuments.push({...prev,name:documentDisplayName(prev)});
   publishedDocuments.splice(idx,1);
  }
  // Tournament version fences concurrent public manifest updates. Rename only
  // the already-shared original metadata; never rewrite or republish bytes.
  for(const r of documentRenames){
   const idx=publishedDocuments.findIndex(x=>x.kind===r.kind&&x.version===r.version);
   if(idx<0)deny('conflict','ENTRY_STALE');
   const prev=publishedDocuments[idx],priorName=documentDisplayName(prev),rows=r.kind==='guidance'?guidance:template;
   if(!rows.some(x=>x.version===r.version&&x.contentHash===prev.contentHash))deny('conflict','ENTRY_STALE');
   if(documentExtension(priorName)!==documentExtension(r.name))deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
   if(priorName!==r.name){renamedDocuments.push({kind:r.kind,version:r.version,previousName:priorName,name:r.name});publishedDocuments[idx]={...prev,name:r.name};}
  }
  for(const [kind,rows] of [['guidance',guidance],['template',template]]){
   const next=attachments.filter(d=>d.kind===kind);if(!next.length)continue;const table=entryOriginalTable(kind),last=rows.at(-1)?.version??0;
   if(last+next.length>10)deny('conflict','ENTRY_DOCUMENT_LIMIT');
   attachmentGuards.push(guard(db,`(SELECT COALESCE(MAX(version),0) FROM ${table} WHERE tournament_id=?)=? AND (SELECT COUNT(*) FROM ${table})+?<=100`,tid,last,next.length));
   for(const [i,d] of next.entries()){
    const idx=publishedDocuments.findIndex(x=>x.kind===kind&&x.version===d.replaceVersion);
    if(d.replaceVersion!==null&&idx<0)deny('conflict','ENTRY_STALE');
    if(rows.some(x=>x.contentHash===d.contentHash)||next.slice(0,i).some(x=>x.contentHash===d.contentHash))deny('conflict','ENTRY_ORIGINAL_EXISTS');
    d.version=last+i+1;const item={kind,version:d.version,name:d.name,contentHash:d.contentHash,sizeBytes:d.sizeBytes};if(idx<0)publishedDocuments.push(item);else publishedDocuments[idx]=item;
   }
  }
  if(publishedDocuments.length>attachmentLimit)deny('invalid_input','ENTRY_DOCUMENT_LIMIT');
  const changed=[...documentRenames,...attachments];
  for(const d of changed){const k=documentNameKey(d.name);if(publishedDocuments.some(x=>(x.kind!==d.kind||x.version!==d.version)&&documentNameKey(documentDisplayName(x))===k))deny('conflict','ENTRY_DOCUMENT_LIMIT');}
 }
 if(registration){const t=originals.find(o=>o.kind==='template');if(transfer)await validateRegistrationWorkbookBytes(await readSealedUploadBytes(transferArgs,transfer,t?.fileNo??layoutRef?.fileNo),registration);else await validateRegistrationWorkbook(t?.raw??b.registration.templateBase64,registration);}
 const eligibilityNotice=suppliedEligibility??old?.eligibility_notice??'',guidanceLink=suppliedGuidance!==undefined?suppliedGuidance:old?.guidance_url??null;
 const multipleCategoriesAllowed=b.multipleCategoriesAllowed??(old?.multiple_categories_allowed===1);
 if(!multipleCategoriesAllowed&&multipleClaims.length)deny('conflict','ENTRY_MULTIPLE_CATEGORIES_EXIST');
 // Replaying a previously completed operation must remain possible. Existing
 // invalid legacy deadlines can be left untouched while closing recruitment.
 if(!withinAssociationDay(b.recruitmentDeadline,b.associationDeadline)&&(!old||b.recruitmentOpen||old.recruitment_deadline!==b.recruitmentDeadline||old.association_deadline!==b.associationDeadline))deny('invalid_input','ENTRY_ASSOCIATION_DEADLINE');
 const oldCats=cs.map(categoryView).sort((x,y)=>x.id.localeCompare(y.id));
 // Existing applications reference the saved category classification. Do not
 // change it retroactively (including a legacy history-only classification).
 const categories=requestedCategories.map(c=>{
  const previous=oldCats.find(x=>x.id===c.id);
  const unchanged=previous&&previous.name===c.name&&previous.playerCount===c.playerCount&&previous.genderRule===c.genderRule;
  const needsTka=isTrioCategory(c.name)&&(!unchanged||previous.fields.some(f=>f.id===TKA_FIELD_ID));if(needsTka&&(c.playerCount!==3||!c.fields.some(f=>f.id===TKA_FIELD_ID)))deny('invalid_input','ENTRY_TKA');if(c.fields.some(f=>f.id===TKA_FIELD_ID)&&c.playerCount!==3)deny('invalid_input','ENTRY_TKA');
  return {...c,rankKind:apps.length&&unchanged?previous.rankKind:automaticEntryRankKind(c)};
 });
 // Do not accept new numeric pricing configurations, but retain unchanged
 // legacy values and operation hashes for already saved tournaments/replays.
 for(const c of categories)if(c.fee&&c.fee.mode!=='notice'&&JSON.stringify(c.fee)!==JSON.stringify(oldCats.find(x=>x.id===c.id)?.fee))deny('invalid_input','ENTRY_FEE_NOTICE_ONLY');
 const sameCats=JSON.stringify(oldCats)===JSON.stringify(categories);
 if(apps.length>1000||storedSchedules.length>120)deny('unavailable');
 // Existing category definitions remain immutable once an application exists.
 if(apps.length&&!sameCats)deny('conflict','ENTRY_EXISTING_APPLICATIONS');
 const oldSchedules=normalizeScheduleOverrides(storedSchedules.map(scheduleView),oldCats),nextSchedules=suppliedSchedules??normalizeScheduleOverrides(oldSchedules,categories);
 if(requireSimpleRegistration&&old&&live[0].simple_registration===1)validateSimpleEntryShape({...b,multipleCategoriesAllowed},categories,nextSchedules);
 const exactDeadline=Object.hasOwn(b,'associationDeadlineAt')?b.associationDeadlineAt:old?.association_deadline_at??null;
 if(exactDeadline!==null&&(!b.associationDeadline||dateJst(new Date(exactDeadline))!==b.associationDeadline))deny('invalid_input','ENTRY_ASSOCIATION_DEADLINE');
 const proposed={eventDate:b.eventDate,venue,recruitmentDeadline:b.recruitmentDeadline,associationDeadline:b.associationDeadline,associationDeadlineAt:exactDeadline};
 const scheduleChanged=JSON.stringify(oldSchedules)!==JSON.stringify(nextSchedules)||exactDeadline!==(old?.association_deadline_at??null)||!!old&&(old.event_date!==b.eventDate||old.venue!==venue);
 // Validate each actual option. Existing invalid legacy dates may be left
 // unchanged when closing recruitment, not when re-opening or editing dates.
 if(scheduleChanged||b.recruitmentOpen||!old||old.recruitment_deadline!==b.recruitmentDeadline||old.association_deadline!==b.associationDeadline){
  for(const c of categories)for(const rank of c.ranks.length?c.ranks:['']){
   const slot=effectiveSchedule(proposed,nextSchedules,c.id,rank);
   if(wizard&&(!slot.associationDeadlineAt||!slot.recruitmentDeadline||slot.recruitmentDeadline>slot.associationDeadlineAt)||slot.associationDeadlineAt!==null&&(slot.recruitmentDeadline===null||slot.recruitmentDeadline>slot.associationDeadlineAt))deny('invalid_input','ENTRY_ASSOCIATION_DEADLINE');
  }
 }
 const affected=[];
 if(apps.length&&scheduleChanged){
  const today=dateJst(now);
  for(const a of apps){const slot=effectiveSchedule(proposed,nextSchedules,a.category_id,a.rank_key);if(slot.eventDate!==a.event_date||slot.venue!==a.venue){
   if(a.event_date<today||slot.eventDate<today)deny('conflict','ENTRY_SCHEDULE_ELAPSED');
   if(!scheduleChangeReason)deny('invalid_input','ENTRY_REASON_REQUIRED');
   if(['pending','approved'].includes(a.status))affected.push({applicationId:a.application_id,version:a.version});
  }}
 }

 const response={operationId:b.operationId,tournamentId:tid,version:b.expectedVersion+1,...(wizard&&b.registration.skipExcel===true?{excelNotConfigured:true}:{}),...(wizard&&b.registration.mode==='simple-v1'?{registrationMode:'simple-v1'}:{})};
 const ss=[auth(db,sub,a,true),guard(db,'COALESCE((SELECT version FROM app_entry_tournaments WHERE tournament_id=?),0)=? AND '+entryNotDeletedSql,tid,b.expectedVersion,tid)];
 // A linked actual is counted on the last effective tournament day. Other
 // edits remain allowed, but moving that day must not invalidate the ledger.
 if(old&&(scheduleChanged||!sameCats)){
  const lastDay=categories.flatMap(c=>(c.ranks.length?c.ranks:['']).map(r=>effectiveSchedule(proposed,nextSchedules,c.id,r).eventDate)).sort().at(-1);
  const expr=entryDutyScheduleSafeSql('?','?');
  const [,check]=await batch(db,[auth(db,sub,a,true),q(db,'SELECT CASE WHEN '+expr+' THEN 1 ELSE 0 END AS allowed',lastDay,tid)]);
  if(check[0]?.allowed!==1)deny('conflict','ENTRY_SCHEDULE_ELAPSED');
  ss.push(guard(db,expr,lastDay,tid));
 }
 if(originals.length){response.originals=originals.map(({kind,contentHash,sizeBytes})=>({kind,version:1,contentHash,sizeBytes}));for(const o of originals){const table=o.kind==='guidance'?'app_entry_guidance_originals':'app_entry_originals';ss.push(guard(db,'(SELECT COUNT(*) FROM '+table+')<100'));}}
 if(attachments.length||documentRenames.length||documentRemovals.length){response.publicDocuments=publishedDocuments;ss.push(...attachmentGuards);}
 if(old&&!sameCats)ss.push(guard(db,'NOT EXISTS(SELECT 1 FROM app_entry_applications WHERE tournament_id=?)',tid));
 if(old&&scheduleChanged){
  const raw=JSON.stringify(apps.map(a=>[a.application_id,a.version,a.status,a.category_id,a.rank_key,a.event_date,a.venue]));
  ss.push(guard(db,`(SELECT json_group_array(json_array(application_id,version,status,category_id,rank_key,event_date,venue)) FROM (${applicationScheduleSql}))=json(?)`,tid,raw));
 }
 const replaceSchedules=!sameCats||JSON.stringify(oldSchedules)!==JSON.stringify(nextSchedules);
 if(old&&replaceSchedules)ss.push(q(db,'DELETE FROM app_entry_schedule_overrides WHERE tournament_id=?',tid));
 ss.push(q(db,`INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue,recruitment_open,recruitment_deadline,association_deadline,version,published,multiple_categories_allowed,association_deadline_at,eligibility_notice,guidance_url) VALUES(?,?,?,?,?,?,?,1,?,?,?,?,?) ON CONFLICT(tournament_id) DO UPDATE SET name=excluded.name,event_date=excluded.event_date,venue=excluded.venue,recruitment_open=excluded.recruitment_open,recruitment_deadline=excluded.recruitment_deadline,association_deadline=excluded.association_deadline,published=MAX(published,excluded.published),multiple_categories_allowed=excluded.multiple_categories_allowed,association_deadline_at=excluded.association_deadline_at,eligibility_notice=excluded.eligibility_notice,guidance_url=excluded.guidance_url,version=version+1`,tid,name,b.eventDate,venue,Number(b.recruitmentOpen),b.recruitmentDeadline,b.associationDeadline,Number(b.recruitmentOpen),Number(multipleCategoriesAllowed),exactDeadline,eligibilityNotice,guidanceLink));
 if(!sameCats){ss.push(q(db,'DELETE FROM app_entry_categories WHERE tournament_id=?',tid),...categories.map(c=>q(db,'INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count,ranks_json,gender_rule,fields_json,fee_json,rank_kind) VALUES(?,?,?,?,?,?,?,?,?)',tid,c.id,c.name,c.playerCount,JSON.stringify(c.ranks),c.genderRule,JSON.stringify(c.fields),JSON.stringify(c.fee),c.rankKind)));}
 if(replaceSchedules&&nextSchedules.length)ss.push(q(db,`INSERT INTO app_entry_schedule_overrides(tournament_id,category_id,rank_key,event_date,venue,recruitment_deadline,association_deadline_at) SELECT ?,json_extract(value,'$.categoryId'),json_extract(value,'$.rankKey'),json_extract(value,'$.eventDate'),json_extract(value,'$.venue'),json_extract(value,'$.recruitmentDeadline'),json_extract(value,'$.associationDeadlineAt') FROM json_each(?)`,tid,JSON.stringify(nextSchedules)));
 for(const o of [...originals,...attachments]){
  const v=o.version??1;
  const mode=o.kind==='guidance'?'guidance-original':'original';
  const result={operationId:o.operationId,mode,version:v,tournamentId:tid,contentHash:o.contentHash,sizeBytes:o.sizeBytes};
  ss.push(q(db,'INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)',o.operationId,a.member_id,h,encodeEntryReceipt(result),now.toISOString()),...(transfer?stagedCapacityInserts(db,{manifest:transfer,fileNo:o.fileNo,kind:o.kind==='guidance'?'guidance':'original',tournamentId:tid,version:v,operationId:o.operationId,contentHash:o.contentHash}):capacityInserts(db,{kind:o.kind==='guidance'?'guidance':'original',tournamentId:tid,version:v,operationId:o.operationId,contentHash:o.contentHash,raw:o.raw,bytes:o.bytes})));
 }
 if(registration){const layoutKey=await entryRegistrationLayoutKey(tid),operationId='entry-layout-'+await hash(auditHmacKey,['entry.registration.layout.v1',tid,b.operationId]),layoutResponse={operationId,mode:'registration-layout',tournamentId:tid,version:1,templateHash:registration.templateHash};ss.push(guard(db,'NOT EXISTS(SELECT 1 FROM app_entry_shared_layouts WHERE template_hash=?) AND (SELECT COUNT(*) FROM app_entry_shared_layouts)<500',layoutKey),q(db,'INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)',operationId,a.member_id,h,encodeEntryReceipt(layoutResponse),now.toISOString()),q(db,'INSERT INTO app_entry_shared_layouts VALUES(?,?,?,?)',layoutKey,1,operationId,JSON.stringify(registration)));response.registrationLayout={version:1,templateHash:registration.templateHash};}
 ss.push(q(db,`INSERT INTO ${t} VALUES(?,?,?,?,?,?,?,?)`,b.operationId,tid,a.member_id,h,now.toISOString(),JSON.stringify({tournament:old??null,categories:oldCats,scheduleOverrides:oldSchedules,...(removedDocuments.length?{removedDocuments}:{}),...(renamedDocuments.length?{documentNames:renamedDocuments.map(({kind,version,previousName})=>({kind,version,name:previousName}))}:{})}),JSON.stringify({name,eventDate:b.eventDate,venue,recruitmentOpen:b.recruitmentOpen,recruitmentDeadline:b.recruitmentDeadline,associationDeadline:b.associationDeadline,categories,multipleCategoriesAllowed,associationDeadlineAt:exactDeadline,scheduleOverrides:nextSchedules,scheduleChangeReason,eligibilityNotice,guidanceUrl:guidanceLink,affectedScheduleApplications:affected,...(removedDocuments.length?{documentRemovals:removedDocuments.map(({kind,version,name,contentHash})=>({kind,version,name,contentHash}))}:{}),...(renamedDocuments.length?{documentRenames:renamedDocuments}:{})}),encodeEntryReceipt(response)));
 if(transfer)ss.push(...uploadCommitStatements(db,transfer,usedFileNos));
 return write({db,sub,a,admin:true,table:t,operationId:b.operationId,h,ss,response,onCommitted:!wizard&&typeof onEntryTournamentCommitted==='function'?()=>onEntryTournamentCommitted({kind:'schedule',operationId:b.operationId,tournamentId:tid,version:response.version,at:now.toISOString(),affectedCount:affected.length}):undefined});
}
const categoryView=c=>({id:c.category_id,name:c.name,playerCount:c.player_count,genderRule:c.gender_rule,ranks:JSON.parse(c.ranks_json),fields:JSON.parse(c.fields_json),fee:JSON.parse(c.fee_json),rankKind:c.rank_kind});
const appRow=(db,aid)=>q(db,'SELECT * FROM app_entry_applications WHERE application_id=?',aid);
const playerRows=(db,aid)=>q(db,'SELECT * FROM app_entry_players WHERE application_id=? ORDER BY slot',aid);
const normalizePlayer=p=>{if(p?.memberId!==null){exact(p,['memberId']);if(!id(p.memberId))deny('invalid_input');return {memberId:p.memberId};}optional(p,['memberId','name','affiliation','gender','consent'],['registrationStatus','registrationYear','kana']);if(p.consent!==true)deny('invalid_input','ENTRY_EXTERNAL_CONSENT');const registrationStatus=p.registrationStatus??null,registrationYear=p.registrationYear??null;if((registrationStatus===null)!==(registrationYear===null)||registrationStatus!==null&&(!['registered','not_registered','unset'].includes(registrationStatus)||!Number.isSafeInteger(registrationYear)||registrationYear<1900||registrationYear>9999))deny('invalid_input','ENTRY_FEE');return {memberId:null,name:txt(p.name,100,true),affiliation:txt(p.affiliation,100),gender:gender(p.gender),consent:true,registrationStatus,registrationYear,...(Object.hasOwn(p,'kana')?{kana:txt(p.kana,100).normalize('NFKC').replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96)).replace(/\s/g,'')}:{})};};
export async function changeEntryApplication({db,verifiedLineSubject:sub,body:b,auditHmacKey,now=new Date(),onEntryCommitted}){
 optional(b,['operationId','applicationId','tournamentId','expectedVersion','ownerMemberId','categoryId','action','rank','players','reason','memo','ackExternalDuplicate'],['answers','selfService','message']);
 if(Object.hasOwn(b,'selfService')&&b.selfService!==true)deny('invalid_input');
 if(!op(b.operationId)||![b.applicationId,b.tournamentId,b.ownerMemberId,b.categoryId].every(id)||!version(b.expectedVersion)||!['submit','edit','approve','reject','withdraw','association_edit'].includes(b.action)||!Array.isArray(b.players)||b.players.length>30||typeof b.ackExternalDuplicate!=='boolean')deny('invalid_input');
 const rank=b.rank===null?null:txt(b.rank,50,true),players=b.players.map(normalizePlayer),reason=txt(b.reason,300),memo=txt(b.memo,500);
 const message=Object.hasOwn(b,'message')?txt(b.message,500):'';
 if(Object.hasOwn(b,'message')&&!['submit','approve','reject'].includes(b.action))deny('invalid_input');
 const a=await actor(db,sub),aid=b.applicationId,tid=b.tournamentId,t='app_entry_operations',at=now.toISOString(),isAdmin=a.is_admin===1&&b.selfService!==true;
 const rawAnswers=b.answers??{team:{},players:players.map(()=>({}))};
 const h=await hash(auditHmacKey,['entry.application.v2',a.member_id,aid,tid,b.expectedVersion,b.ownerMemberId,b.categoryId,b.action,rank,players,reason,memo,b.ackExternalDuplicate,rawAnswers,...(b.selfService===true?[['selfService',true]]:[]),...(message?[['message',message]]:[])]);
 const [,ops,apps,oldPlayers,ts,cats,members,claims,external,selectedSlots,previousSlots,live]=await batch(db,[auth(db,sub,a),receipt(db,t,b.operationId),appRow(db,aid),playerRows(db,aid),q(db,'SELECT * FROM app_entry_tournaments WHERE tournament_id=?',tid),q(db,'SELECT * FROM app_entry_categories WHERE tournament_id=? AND category_id=?',tid,b.categoryId),q(db,`SELECT m.member_id,p.gender,COALESCE(p.version,0) AS profile_version FROM members m LEFT JOIN app_entry_member_profiles p ON p.member_id=m.member_id WHERE m.active=1 AND m.member_id IN (SELECT value FROM json_each(?))`,JSON.stringify([...new Set([b.ownerMemberId,...players.filter(p=>p.memberId).map(p=>p.memberId)])])),q(db,'SELECT member_id,category_id FROM app_entry_player_claims WHERE tournament_id=? AND application_id<>?',tid,aid),q(db,`SELECT p.external_name,p.external_affiliation FROM app_entry_players p JOIN app_entry_applications a ON a.application_id=p.application_id WHERE p.tournament_id=? AND p.application_id<>? AND p.member_id IS NULL AND a.status IN ('pending','approved')`,tid,aid),q(db,'SELECT * FROM app_entry_schedule_options WHERE tournament_id=? AND category_id=? AND rank_key=?',tid,b.categoryId,rank??''),q(db,'SELECT * FROM app_entry_application_schedule WHERE application_id=?',aid),q(db,'SELECT CASE WHEN '+entryNotDeletedSql+' THEN 1 ELSE 0 END AS live',tid)]);
 const prior=replay(ops,a,h);if(prior)return prior;
 const old=apps[0],event=ts[0],cat=cats[0];if(!event||!cat||live[0]?.live!==1)deny('not_found');
 if((old?.version??0)!==b.expectedVersion)deny('conflict','ENTRY_STALE');
 if(old&&(old.tournament_id!==tid||old.owner_member_id!==b.ownerMemberId))deny('conflict');
 if(!isAdmin&&b.ownerMemberId!==a.member_id)deny('forbidden');
 if(old&&['rejected','withdrawn'].includes(old.status))deny('conflict','ENTRY_TERMINAL');
 if(!old&&!['submit','approve'].includes(b.action)||old&&b.action==='submit')deny('invalid_input');
 const today=dateJst(now),selectedSlot=selectedSlots[0],previousSlot=previousSlots[0];
 if(!isAdmin&&(!['submit','edit','withdraw'].includes(b.action)||old&&old.status!=='pending'||old&&!slotOpen(event,previousSlot,at,today)||b.action!=='withdraw'&&!slotOpen(event,selectedSlot,at,today)))deny('forbidden');
 if(b.action==='withdraw'&&(!old||old.status!=='pending'||a.member_id!==b.ownerMemberId||!slotOpen(event,previousSlot,at,today)))deny('forbidden');
 if(['approve','reject','association_edit'].includes(b.action)&&!isAdmin)deny('forbidden');
 if(b.action==='reject'&&(!old||!reason))deny('invalid_input','ENTRY_REASON_REQUIRED');
 if(b.action==='association_edit'&&(!old||old.status!=='approved'||!reason))deny('invalid_input','ENTRY_REASON_REQUIRED');
 if(old?.status==='approved'&&b.action==='edit'&&!reason)deny('invalid_input','ENTRY_REASON_REQUIRED');
 if(b.action==='approve'&&old?.status==='approved')deny('conflict');
 const terminal=['reject','withdraw'].includes(b.action),status=b.action==='reject'?'rejected':b.action==='withdraw'?'withdrawn':b.action==='approve'?'approved':old?.status??'pending';
 const internal=players.filter(p=>p.memberId).map(p=>p.memberId),byMember=new Map(members.map(m=>[m.member_id,m]));
 let answers=null;const feeYen=old?.fee_yen??null; // historical snapshot only; never calculate or overwrite
 if(!terminal){
  if(!byMember.has(b.ownerMemberId)||internal.some(x=>!byMember.has(x)))deny('invalid_input','ENTRY_MEMBER_CHANGED');
  if(players.length!==cat.player_count||new Set(internal).size!==internal.length||claims.some(c=>internal.includes(c.member_id)&&(event.multiple_categories_allowed!==1||c.category_id===b.categoryId)))deny('conflict','ENTRY_DUPLICATE_OR_COUNT');
  answers=normalizeAnswers(JSON.parse(cat.fields_json),rawAnswers,players.length);
  // External kana is metadata, not a configurable recruitment field. Keep the
  // old answer shape and receipt hash when the optional value is absent.
  const externalKanas=players.map(p=>p.memberId?null:p.kana??null);
  if(externalKanas.some(Boolean))answers.externalKanas=externalKanas;
  if(JSON.parse(cat.fields_json).some(f=>f.id==='entry-age'))for(const [i,p] of players.entries()){const age=answers.players[i]['entry-age'];if(age!==null&&(p.memberId||!Number.isSafeInteger(age)||age<0||age>130))deny('invalid_input','ENTRY_FIELDS');}
  const registrationYear=externalRegistrationYear(JSON.parse(cat.fee_json));
  if(players.some(p=>!p.memberId&&p.registrationYear!==null&&p.registrationYear!==registrationYear))deny('invalid_input','ENTRY_EXTERNAL_REGISTRATION');
  // Unknown registration is left for administrator review, not a fee gate.
  const ranks=JSON.parse(cat.ranks_json);if(ranks.length?!ranks.includes(rank):rank!==null)deny('invalid_input','ENTRY_RANK');
  // Validate the gender composition only when every player is an internal
  // member with a registered gender. An external or unset player exempts
  // the whole application from gender validation, not any other guard.
  if(players.every(p=>p.memberId&&['male','female'].includes(byMember.get(p.memberId)?.gender))){
   const genders=players.map(p=>byMember.get(p.memberId).gender);
   const composition=teamComposition(JSON.parse(cat.fields_json));const mixedCounts=composition?[composition.male,composition.female]:{mixed_pair:[1,1],trio_2m1f:[2,1],trio_1m2f:[1,2]}[cat.gender_rule];
   if(mixedCounts&&(genders.filter(x=>x==='male').length!==mixedCounts[0]||genders.filter(x=>x==='female').length!==mixedCounts[1])||['male','female'].includes(cat.gender_rule)&&genders.some(x=>x!==cat.gender_rule))deny('invalid_input','ENTRY_GENDER');
  }
  const e=players.filter(p=>!p.memberId),duplicate=e.some((p,i)=>e.slice(0,i).some(x=>x.name===p.name&&x.affiliation===p.affiliation)||external.some(x=>x.external_name===p.name&&x.external_affiliation===p.affiliation));
  if(duplicate&&isAdmin&&status==='approved'&&!b.ackExternalDuplicate)deny('conflict','ENTRY_EXTERNAL_REVIEW');
 }
 const response={operationId:b.operationId,applicationId:aid,version:b.expectedVersion+1,status};
 const ss=[auth(db,sub,a,isAdmin&&b.action!=='withdraw'),guard(db,'EXISTS(SELECT 1 FROM app_entry_tournaments WHERE tournament_id=? AND version=?) AND '+entryNotDeletedSql,tid,event.version,tid),guard(db,'COALESCE((SELECT version FROM app_entry_applications WHERE application_id=?),0)=?',aid,b.expectedVersion)];
 // The transaction already fences tournament version and application version;
 // the selected/previous schedule cannot change without those version changes.
 if(!isAdmin||b.action==='withdraw')ss.push(guard(db,"EXISTS(SELECT 1 FROM app_entry_tournaments WHERE tournament_id=? AND recruitment_open=1)",tid));
 if(!terminal){ss.push(guard(db,active,b.ownerMemberId));for(const mid of internal)ss.push(guard(db,active+" AND COALESCE((SELECT version FROM app_entry_member_profiles WHERE member_id=?),0)=?",mid,mid,byMember.get(mid).profile_version));if(status==='approved'&&!b.ackExternalDuplicate){for(const p of players.filter(p=>!p.memberId))ss.push(guard(db,`NOT EXISTS(SELECT 1 FROM app_entry_players p JOIN app_entry_applications a ON a.application_id=p.application_id WHERE p.tournament_id=? AND p.application_id<>? AND p.member_id IS NULL AND a.status IN ('pending','approved') AND p.external_name=? AND COALESCE(p.external_affiliation,'')=?)`,tid,aid,p.name,p.affiliation));}}
 if(terminal){ss.push(q(db,'UPDATE app_entry_applications SET status=?,version=version+1 WHERE application_id=?',status,aid));}
 else{
  const requested=old&&(old.status==='approved'||b.action==='approve')?old.requested_rank:rank,approved=b.action==='approve'?rank:old?.approved_rank??null,final=old?.status==='approved'?rank:b.action==='approve'?rank:null;
  if(old)ss.push(q(db,'DELETE FROM app_entry_players WHERE application_id=?',aid),q(db,'UPDATE app_entry_applications SET category_id=?,status=?,requested_rank=?,approved_rank=?,final_rank=?,memo=?,answers_json=?,version=version+1 WHERE application_id=?',b.categoryId,status,requested,approved,final,memo,JSON.stringify(answers),aid));
  else ss.push(q(db,'INSERT INTO app_entry_applications(application_id,tournament_id,category_id,owner_member_id,status,requested_rank,approved_rank,final_rank,memo,answers_json,fee_yen) VALUES(?,?,?,?,?,?,?,?,?,?,?)',aid,tid,b.categoryId,b.ownerMemberId,status,requested,approved,final,memo,JSON.stringify(answers),feeYen));
  players.forEach((p,i)=>ss.push(q(db,'INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id,external_name,external_affiliation,external_consent,external_gender,external_registration_status,external_registration_year) VALUES(?,?,?,?,?,?,?,?,?,?)',aid,tid,i+1,p.memberId,p.name??null,p.affiliation??null,Number(p.consent===true),p.gender??null,p.registrationStatus??null,p.registrationYear??null)));
 }
 ss.push(q(db,`INSERT INTO ${t}(operation_id,application_id,actor_member_id,request_hash,at_raw,before_json,after_json,response_json,reason) VALUES(?,?,?,?,?,?,?, ?,?)`,b.operationId,aid,a.member_id,h,at,JSON.stringify({application:old??null,players:oldPlayers}),JSON.stringify({action:b.action,status,categoryId:terminal?old.category_id:b.categoryId,rank:terminal?old.final_rank??old.requested_rank:rank,players:terminal?oldPlayers:players,memo:terminal?old.memo:memo,answers:terminal?JSON.parse(old.answers_json):answers,feeYen:terminal?old.fee_yen:feeYen,...(message?{message}:{})}),encodeEntryReceipt(response),reason||null));
 return write({db,sub,a,admin:isAdmin&&b.action!=='withdraw',table:t,operationId:b.operationId,h,ss,response,onCommitted:typeof onEntryCommitted==='function'?()=>onEntryCommitted({operationId:b.operationId,applicationId:aid,version:response.version,at}):undefined});
}
// #731 public roster: do not expand the legacy list to transport unrelated
// historical applications or private answers. One selected published event only.
const publicEntryAttachments="EXISTS(SELECT 1 FROM app_entry_tournament_operations o WHERE o.tournament_id=? AND json_extract(o.response_json,'$.registrationMode')='simple-v1')";
const publicEntryEvent='EXISTS(SELECT 1 FROM app_entry_tournaments t WHERE t.tournament_id=? AND t.published=1) AND '+entryNotDeletedSql;
// Same exact version/visibility predicates as the existing document readers, but
// each response is bounded. The UI verifies the full raw SHA before displaying.
export async function readEntryTransferDocument({db,verifiedLineSubject:sub,body:b,entryTransferChunk=false}){
 const grouped=entryTransferChunk&&Object.hasOwn(b,'chunkCount');
 exact(b,entryTransferChunk?['mode','tournamentId','version','chunkNo',...(grouped?['chunkCount']:[])]:['mode','tournamentId','version']);
 if(!['public-guidance','guidance','original','copy'].includes(b.mode)||!id(b.tournamentId)||!version(b.version)||b.version===0||entryTransferChunk&&(!Number.isSafeInteger(b.chunkNo)||b.chunkNo<0||b.chunkNo>=25))deny('invalid_input');
 const pub=b.mode==='public-guidance',kind=pub?'guidance':b.mode,a=await actor(db,sub,!pub);
 db=await capacityDb(db);
 const table=kind==='guidance'?'app_entry_guidance_originals':kind==='original'?'app_entry_originals':'app_entry_submission_copies';
 const where=pub?` AND EXISTS(SELECT 1 FROM json_each(${entryAttachmentManifest('?')}) j WHERE json_extract(j.value,'$.kind')='guidance' AND json_extract(j.value,'$.version')=? AND json_extract(j.value,'$.contentHash')=c.content_hash AND json_extract(j.value,'$.sizeBytes')=c.size_bytes) AND ${publicEntryEvent} AND ${publicEntryAttachments}`:" AND NOT EXISTS(SELECT 1 FROM app_entry_tournament_operations d WHERE d.tournament_id=c.tournament_id AND json_extract(d.after_json,'$.deleted')=1 AND json_extract(d.after_json,'$.related')=1)";
 const params=[b.tournamentId,b.version,...(pub?[b.tournamentId,b.version,b.tournamentId,b.tournamentId,b.tournamentId]:[])];
 const chunkBytes=87381,chunkChars=116508,partBytes=262143,n=b.chunkNo??0,g=grouped?b.chunkCount:1;
 // One bounded stored part at most, including legacy inline files. No new
 // data access path or authorization bypass; old clients still get one chunk.
 if(!Number.isSafeInteger(g)||g<1||g>3||n%3+g>3)deny('invalid_input');
 const readChars=chunkChars*g;
 const copy=kind==='copy'?",json_extract(o.response_json,'$.splitCount') AS splitCount":"",copyJoin=kind==='copy'?' JOIN app_entry_document_operations o ON o.operation_id=c.operation_id':'';
 const fields=db.entryCapacity?"c.part_count AS partCount":"0 AS partCount";
 const projection=entryTransferChunk?(db.entryCapacity?`,CASE WHEN c.part_count=0 THEN substr(c.file_base64,?,?) ELSE substr(p.data,?,?) END AS data,length(p.data) AS partChars`:",substr(c.file_base64,?,?) AS data,NULL AS partChars"):"";
 const values=entryTransferChunk?[n*chunkChars+1,readChars,...(db.entryCapacity?[(n%3)*chunkChars+1,readChars,Math.floor(n/3)]:[])]:[];
 const join=db.entryCapacity&&entryTransferChunk?' LEFT JOIN app_entry_capacity_parts p ON c.operation_id=p.operation_id AND p.part_no=?':'';
 const [,rows]=await batch(db,[auth(db,sub,a,!pub),q(db,`SELECT c.content_hash AS contentHash,c.size_bytes AS sizeBytes,${fields},length(c.file_base64) AS legacyChars${copy}${projection} FROM ${table} c${copyJoin}${join} WHERE c.tournament_id=? AND c.version=?${where}`,...values,...params)]);
 if(!rows.length)deny('not_found');if(rows.length!==1)deny('unavailable');const r=rows[0],size=r.sizeBytes,max=kind==='guidance'?2097152:1048576;
 if(!Number.isSafeInteger(size)||size<1||size>max||!/^([0-9a-f]{64})$/.test(r.contentHash)||!Number.isSafeInteger(r.partCount)||r.partCount===0&&r.legacyChars!==Math.ceil(size/3)*4||r.partCount!==0&&(r.legacyChars!==null||r.partCount!==Math.ceil(size/partBytes))||r.splitCount!=null&&(!Number.isSafeInteger(r.splitCount)||r.splitCount<2||r.splitCount>20))deny('unavailable');
 const count=Math.ceil(size/chunkBytes);
 if(!entryTransferChunk)return {version:b.version,contentHash:r.contentHash,sizeBytes:size,chunkBytes,chunkCount:count,readGroupChunks:3,...(r.splitCount!=null?{splitCount:r.splitCount}:{})};
 if(n>=count||n+g>count)deny('invalid_input');
 const expected=Math.min(chunkBytes*g,size-n*chunkBytes),expectedChars=Math.ceil(expected/3)*4;
 if(typeof r.data!=='string'||r.data.length!==expectedChars||r.partCount&&r.partChars!==Math.ceil(Math.min(partBytes,size-Math.floor(n/3)*partBytes)/3)*4)deny('unavailable');
 return {version:b.version,chunkNo:n,...(grouped?{chunkCount:g}:{}),contentHash:r.contentHash,sizeBytes:expected,data:r.data};
}
async function readPublicEntry({db,sub,a,b,now}){
 const today=dateJst(now),at=now.toISOString();
 if(b.mode==='past-index'){
  optional(b,['mode'],['before']);if(b.before!==undefined){exact(b.before,['date','id']);if(!day(b.before.date)||!id(b.before.id))deny('invalid_input');}
  const cursor=b.before??{date:'9999-12-31',id:'~'};
  const [,rows]=await batch(db,[auth(db,sub,a),q(db,`SELECT t.tournament_id AS tournamentId,t.name,MAX(s.event_date) AS lastDate FROM app_entry_tournaments t JOIN app_entry_schedule_options s USING(tournament_id) WHERE t.published=1 AND NOT EXISTS(SELECT 1 FROM app_entry_tournament_operations o WHERE o.tournament_id=t.tournament_id AND json_extract(o.after_json,'$.deleted')=1) GROUP BY t.tournament_id HAVING MAX(s.event_date)<? AND (MAX(s.event_date)<? OR (MAX(s.event_date)=? AND t.tournament_id<?)) ORDER BY lastDate DESC,tournamentId DESC LIMIT 51`,today,cursor.date,cursor.date,cursor.id)]);
  const events=rows.slice(0,50),last=events.at(-1);return {events,next:rows.length>50?{date:last.lastDate,id:last.tournamentId}:null};
 }
 if(b.mode==='public-document'){
  exact(b,['mode','tournamentId','kind','version']);if(!id(b.tournamentId)||!['guidance','template'].includes(b.kind)||!version(b.version)||b.version===0)deny('invalid_input');
  if(b.kind!=='guidance'){await batch(db,[auth(db,sub,a)]);deny('not_found');}
  const table='app_entry_guidance_originals';
  const [,rows]=await batch(db,[auth(db,sub,a),q(db,`SELECT c.file_base64 AS fileBase64,c.content_hash AS contentHash,c.size_bytes AS sizeBytes${capacityFileColumns(db)} FROM ${table} c${capacityFileJoin(db)} WHERE c.tournament_id=? AND c.version=? AND EXISTS(SELECT 1 FROM json_each(${entryAttachmentManifest('?')}) j WHERE json_extract(j.value,'$.kind')=? AND json_extract(j.value,'$.version')=? AND json_extract(j.value,'$.contentHash')=c.content_hash AND json_extract(j.value,'$.sizeBytes')=c.size_bytes) AND ${publicEntryEvent} AND ${publicEntryAttachments}${capacityFileOrder(db)}`,b.tournamentId,b.version,b.tournamentId,b.kind,b.version,b.tournamentId,b.tournamentId,b.tournamentId)]);
  return capacityFile(rows,'guidance');
 }
 exact(b,['mode','tournamentId']);if(b.mode!=='public-roster'||!id(b.tournamentId))deny('invalid_input');const tid=b.tournamentId;
 const [,ts,cs,options,counts,roster,docs,shared]=await batch(db,[auth(db,sub,a),q(db,`SELECT t.* FROM app_entry_tournaments t WHERE t.tournament_id=? AND ${publicEntryEvent}`,tid,tid,tid),q(db,'SELECT * FROM app_entry_categories WHERE tournament_id=? ORDER BY rowid LIMIT 21',tid),q(db,'SELECT * FROM app_entry_schedule_options WHERE tournament_id=? ORDER BY category_id,rank_key LIMIT 601',tid),q(db,"SELECT category_id AS categoryId,COUNT(*) AS count FROM app_entry_applications WHERE tournament_id=? AND status='pending' GROUP BY category_id",tid),q(db,`SELECT a.application_id,a.category_id,a.final_rank,a.approved_rank,p.slot,p.member_id,p.external_name,m.display_name,m.name_kana,json_extract(a.answers_json,'$.externalKanas['||(p.slot-1)||']') AS external_kana,json_extract(a.answers_json,'$.players['||(p.slot-1)||']."entry-tka-role"') AS tka,CASE WHEN json_type(a.answers_json,'$.team."entry-team-name"')='text' AND EXISTS(SELECT 1 FROM app_entry_categories c JOIN json_each(c.fields_json) f WHERE c.tournament_id=a.tournament_id AND c.category_id=a.category_id AND json_extract(f.value,'$.id')='entry-team-name' AND json_extract(f.value,'$.scope')='team' AND json_extract(f.value,'$.type')='text') THEN json_extract(a.answers_json,'$.team."entry-team-name"') END AS team_name FROM app_entry_applications a JOIN app_entry_players p USING(application_id,tournament_id) LEFT JOIN members m ON m.member_id=p.member_id AND m.active=1 WHERE a.tournament_id=? AND a.status='approved' ORDER BY a.rowid,p.slot LIMIT 3001`,tid),q(db,`SELECT json_extract(value,'$.kind') AS kind,json_extract(value,'$.version') AS version,json_extract(value,'$.sizeBytes') AS sizeBytes,json_extract(value,'$.name') AS name FROM json_each(${entryAttachmentManifest('?')})`,tid),q(db,'SELECT CASE WHEN '+publicEntryAttachments+' THEN 1 ELSE 0 END AS allowed',tid)]);
 if(ts.length!==1)deny('not_found');if(cs.length>20||options.length>600||roster.length>3000)deny('unavailable');const t=ts[0],groups=new Map();for(const p of roster){if(!groups.has(p.application_id))groups.set(p.application_id,{categoryId:p.category_id,rank:p.final_rank??p.approved_rank,...(typeof p.team_name==='string'&&p.team_name?{teamName:p.team_name}:{}),players:[]});groups.get(p.application_id).players.push({name:p.member_id?p.display_name??'退会済み':p.external_name,kana:p.member_id?(p.display_name?p.name_kana??'':''):p.external_kana??'',...(['T','K','A'].includes(p.tka)?{role:p.tka}:{})});}
 const categories=cs.map(c=>({id:c.category_id,name:c.name,options:options.filter(o=>o.category_id===c.category_id).map(o=>({rankKey:o.rank_key,eventDate:o.event_date,venue:o.venue,accepting:slotOpen(t,o,at,today)}))}));
 return {tournamentId:tid,name:t.name,recruitmentDeadline:t.recruitment_deadline,associationDeadlineAt:t.association_deadline_at,eligibilityNotice:shared[0]?.allowed===1?t.eligibility_notice:'',guidanceUrl:t.guidance_url,past:options.length>0&&options.every(o=>o.event_date<today),categories,approved:[...groups.values()],pendingCounts:Object.fromEntries(counts.map(c=>[c.categoryId,c.count])),documents:shared[0]?.allowed===1?docs.filter(d=>d.kind==='guidance'):[]};
}

export async function readEntryTournaments({db,verifiedLineSubject:sub,body:b,now=new Date(),entryDutyEnabled=false}){
 if(b?.mode==='delete-preview'){const a=await actor(db,sub,true);db=await capacityDb(db);return readRelatedDeletePreview({db,sub,a,b,now});}
 if(b&&Object.hasOwn(b,'mode')){const a=await actor(db,sub);if(b.mode==='public-document')db=await capacityDb(db);return {...await readPublicEntry({db,sub,a,b,now}),actorMemberId:a.member_id};}
 exact(b,[]);const a=await actor(db,sub),admin=a.is_admin===1,at=now.toISOString(),today=dateJst(now);const capacity=await capacityDb(db),documentUploadV1=await uploadSchemaEnabled(capacity);if(admin)db=capacity;
 // Keep all projections in the original authorization-fenced batch. For a
 // member, drive child lookups from visible tournaments and relevant apps,
 // rather than fetching private, unrelated historical rows and discarding them.
 const own=`SELECT application_id FROM app_entry_applications WHERE owner_member_id=(SELECT member FROM params) UNION SELECT p.application_id FROM app_entry_players p JOIN app_entry_applications a USING(application_id) WHERE p.member_id=(SELECT member FROM params) AND a.status='approved'`;
 // A future option can only inherit a future common date or a future
 // override. Use indexed candidates, then check the exact effective option.
 // This avoids re-walking every elapsed tournament on every list query.
 const visible=`WITH params(today,member) AS (VALUES(?,?)),upcoming AS MATERIALIZED (SELECT tournament_id FROM app_entry_tournaments WHERE published=1 AND event_date>=(SELECT today FROM params) UNION SELECT o.tournament_id FROM app_entry_schedule_overrides o CROSS JOIN app_entry_tournaments t USING(tournament_id) WHERE o.event_date>=(SELECT today FROM params) AND t.published=1),visible AS MATERIALIZED (SELECT u.tournament_id FROM upcoming u WHERE EXISTS(SELECT 1 FROM app_entry_schedule_options o WHERE o.tournament_id=u.tournament_id AND o.event_date>=(SELECT today FROM params)) UNION SELECT tournament_id FROM app_entry_applications WHERE owner_member_id=(SELECT member FROM params) UNION SELECT tournament_id FROM app_entry_players WHERE member_id=(SELECT member FROM params))`;
 const selected=visible+`,selected AS MATERIALIZED (SELECT a.application_id FROM visible v CROSS JOIN app_entry_applications a ON a.tournament_id=v.tournament_id JOIN app_entry_application_schedule s USING(application_id) WHERE a.status IN ('pending','approved') AND s.event_date>=(SELECT today FROM params) UNION ${own})`;
 const visibleRows=`(${visible} SELECT v.tournament_id FROM visible v WHERE ${entryLive('v.tournament_id')})`,selectedRows=`(${selected} SELECT v.application_id FROM selected v JOIN app_entry_applications x USING(application_id) WHERE ${entryLive('x.tournament_id')})`,relevantRows=`(WITH params(today,member) AS (VALUES(?,?)),relevant AS MATERIALIZED (${own}) SELECT v.application_id FROM relevant v JOIN app_entry_applications x USING(application_id) WHERE ${entryLive('x.tournament_id')})`;
 const scope=(all,member)=>admin?q(db,all):q(db,member,today,a.member_id);
 const appColumns='a.*,s.event_date AS slot_event_date,s.venue AS slot_venue,s.recruitment_deadline AS slot_recruitment_deadline,s.association_deadline_at AS slot_association_deadline_at';
 const playerColumns='p.*,m.display_name,m.name_kana';
 const reasonColumns="o.operation_id,o.application_id,o.at_raw,o.reason,json_extract(o.after_json,'$.action') AS action,json_extract(o.after_json,'$.status') AS status";
 const [,ts,cs,apps,players,reasons,visibleMembers,schedules,dutyRows]=await batch(db,[auth(db,sub,a,admin),
  scope("SELECT t.*,NOT EXISTS(SELECT 1 FROM app_entry_submission_copies c WHERE c.tournament_id=t.tournament_id) AS no_copies,EXISTS(SELECT 1 FROM app_entry_tournament_operations o WHERE o.tournament_id=t.tournament_id AND json_extract(o.response_json,'$.registrationMode')='simple-v1') AS simple_registration,CASE WHEN "+entryDutyDeleteSafeSql('t.tournament_id')+" THEN 1 ELSE 0 END AS duty_deletable,"+entryAttachmentManifest('t.tournament_id')+" AS public_documents FROM app_entry_tournaments t WHERE t.published=1 OR t.tournament_id NOT IN (SELECT tournament_id FROM app_entry_tournament_operations WHERE json_extract(after_json,'$.deleted')=1) ORDER BY event_date,tournament_id LIMIT 1001",`SELECT t.* FROM ${visibleRows} v CROSS JOIN app_entry_tournaments t USING(tournament_id) ORDER BY t.event_date,t.tournament_id LIMIT 1001`),
  scope("SELECT * FROM app_entry_categories WHERE tournament_id NOT IN (SELECT tournament_id FROM app_entry_tournament_operations WHERE json_extract(after_json,'$.deleted')=1) ORDER BY rowid LIMIT 10001",`SELECT c.* FROM ${visibleRows} v CROSS JOIN app_entry_categories c USING(tournament_id) ORDER BY c.rowid LIMIT 10001`),
  scope(`SELECT ${appColumns} FROM app_entry_applications a JOIN app_entry_application_schedule s USING(application_id) WHERE ${entryLive('a.tournament_id')} ORDER BY a.rowid LIMIT 10001`,`SELECT ${appColumns} FROM ${selectedRows} v CROSS JOIN app_entry_applications a USING(application_id) JOIN app_entry_application_schedule s USING(application_id) ORDER BY a.rowid LIMIT 10001`),
  scope(`SELECT ${playerColumns},mp.birth_date AS review_birth_date FROM app_entry_players p LEFT JOIN members m ON m.member_id=p.member_id AND m.active=1 LEFT JOIN app_entry_member_profiles mp ON mp.member_id=m.member_id WHERE ${entryLive('p.tournament_id')} ORDER BY p.rowid LIMIT 30001`,`SELECT ${playerColumns} FROM ${selectedRows} v CROSS JOIN app_entry_players p USING(application_id) LEFT JOIN members m ON m.member_id=p.member_id AND m.active=1 ORDER BY p.rowid LIMIT 30001`),
  scope(`SELECT ${reasonColumns} FROM app_entry_operations o JOIN app_entry_applications a USING(application_id) WHERE o.reason IS NOT NULL AND ${entryLive('a.tournament_id')} ORDER BY o.at_raw,o.operation_id LIMIT 30001`,`SELECT ${reasonColumns} FROM ${relevantRows} v CROSS JOIN app_entry_operations o USING(application_id) WHERE o.reason IS NOT NULL ORDER BY o.at_raw,o.operation_id LIMIT 30001`),
  q(db,`SELECT m.member_id,m.display_name,m.name_kana,CASE WHEN p.gender='female' THEN 0 ELSE 1 END AS male_eligible,CASE WHEN p.gender='male' THEN 0 ELSE 1 END AS female_eligible,CASE WHEN m.member_id=? THEN p.gender ELSE NULL END AS actor_gender FROM members m LEFT JOIN app_entry_member_profiles p ON p.member_id=m.member_id WHERE m.active=1 ORDER BY m.name_kana,m.member_id LIMIT 1001`,a.member_id),
  scope("SELECT * FROM app_entry_schedule_overrides WHERE tournament_id NOT IN (SELECT tournament_id FROM app_entry_tournament_operations WHERE json_extract(after_json,'$.deleted')=1) ORDER BY rowid LIMIT 10001",`SELECT s.* FROM ${visibleRows} v CROSS JOIN app_entry_schedule_overrides s USING(tournament_id) ORDER BY s.rowid LIMIT 10001`),...(admin&&entryDutyEnabled?[entryDutyListStatement(db)]:[])]);
 if(ts.length>1000||cs.length>10000||apps.length>10000||players.length>30000||reasons.length>30000||visibleMembers.length>1000||schedules.length>10000)deny('unavailable');
 const dutyMap=admin&&entryDutyEnabled?projectEntryDuties(dutyRows):null;
 const byApp=new Map(),byTournament=new Map(),byReason=new Map(),byCat=new Map();for(const p of players){if(!byApp.has(p.application_id))byApp.set(p.application_id,[]);byApp.get(p.application_id).push(p);}for(const app of apps){if(!byTournament.has(app.tournament_id))byTournament.set(app.tournament_id,[]);byTournament.get(app.tournament_id).push(app);}for(const r of reasons){if(!byReason.has(r.application_id))byReason.set(r.application_id,[]);byReason.get(r.application_id).push({at:r.at_raw,reason:r.reason,action:r.action,status:r.status});}for(const c of cs){if(!byCat.has(c.tournament_id))byCat.set(c.tournament_id,[]);byCat.get(c.tournament_id).push(categoryView(c));}
 const name=p=>p.member_id?p.display_name??'退会済み':p.external_name;const actorGender=visibleMembers.find(m=>m.member_id===a.member_id)?.actor_gender;
 const scheduleMap=new Map();for(const s of schedules){if(!scheduleMap.has(s.tournament_id))scheduleMap.set(s.tournament_id,[]);scheduleMap.get(s.tournament_id).push(scheduleView(s));}
 return {isAdmin:admin,actorMemberId:a.member_id,today,...(documentUploadV1?{documentUploadV1:true}:{}),...(admin?{entryDutyAvailable:entryDutyEnabled,...(db.entryCapacity?{documentCapacityV2:true}:{})}:{}),availableMembers:visibleMembers.map(m=>({memberId:m.member_id,name:m.display_name,kana:m.name_kana??'',maleEligible:m.male_eligible===1,femaleEligible:m.female_eligible===1})),tournaments:ts.map(t=>{
  const list=byTournament.get(t.tournament_id)??[],overrides=scheduleMap.get(t.tournament_id)??[],base={eventDate:t.event_date,venue:t.venue,recruitmentDeadline:t.recruitment_deadline,associationDeadline:t.association_deadline,associationDeadlineAt:t.association_deadline_at};
  const categories=(byCat.get(t.tournament_id)??[]).map(c=>({...c,options:(c.ranks.length?c.ranks:['']).map(rankKey=>{
   const o=effectiveSchedule(base,overrides,c.id,rankKey);return {...o,rankKey,accepting:slotOpen(t,{event_date:o.eventDate,recruitment_deadline:o.recruitmentDeadline,association_deadline_at:o.associationDeadlineAt},at,today)};
  })}));
  const activeByDay=new Map();for(const x of list)if(['pending','approved'].includes(x.status)&&(admin||x.status==='approved'||x.owner_member_id===a.member_id))for(const p of byApp.get(x.application_id)??[])if(p.member_id){const k=JSON.stringify([p.member_id,x.slot_event_date]);if(!activeByDay.has(k))activeByDay.set(k,new Set());activeByDay.get(k).add(x.category_id);}
  const future=list.filter(x=>x.slot_event_date>=today),accepting=categories.some(c=>c.options.some(o=>o.accepting));
  return {tournamentId:t.tournament_id,name:t.name,published:t.published===1,...base,...(admin?{eligibilityNotice:t.eligibility_notice,...(dutyMap?{duty:dutyMap.get(t.tournament_id)??{phase:null,revision:0,memberIds:[],memo:'',actualDate:null}}:{})}:{}),guidanceUrl:t.guidance_url,version:t.version,recruitmentOpen:t.recruitment_open===1,multipleCategoriesAllowed:t.multiple_categories_allowed===1,accepting,categories:admin?categories:categories.map(c=>({...c,fee:externalRegistrationYear(c.fee)===null?null:{mode:'notice',text:'',externalRegistrationYear:externalRegistrationYear(c.fee)}})),...(admin?{simpleRegistration:t.simple_registration===1,...(db.entryCapacity?{documentCapacityV2:true}:{}),documents:t.simple_registration===1?JSON.parse(t.public_documents).filter(d=>d.kind==='guidance'):[],scheduleOverrides:overrides,canDelete:t.duty_deletable===1&&t.recruitment_open===0&&list.length===0&&t.no_copies===1,canDeleteRelated:t.duty_deletable===1&&!list.some(x=>x.status==='approved'&&x.slot_event_date<=today)}:{}),eligibleCategoryIds:categories.filter(c=>admin||allowedCategory(c,actorGender)).map(c=>c.id),pendingCount:future.filter(x=>x.status==='pending').length,approved:future.filter(x=>x.status==='approved').map(x=>({categoryId:x.category_id,rank:x.final_rank??x.approved_rank,eventDate:x.slot_event_date,venue:x.slot_venue,names:(byApp.get(x.application_id)??[]).map(name)})),applications:list.filter(x=>admin||x.owner_member_id===a.member_id||x.status==='approved'&&(byApp.get(x.application_id)??[]).some(p=>p.member_id===a.member_id)).map(x=>{
   const full=admin||x.owner_member_id===a.member_id;
   const ageRequested=admin&&categories.find(c=>c.id===x.category_id)?.fields.some(f=>f.id==='entry-age'),answers=full?JSON.parse(x.answers_json):null;
   const reviewAge=p=>ageRequested?{age:p.member_id?ageOn(p.review_birth_date,x.slot_event_date):answers.players?.[p.slot-1]?.['entry-age']??null}:{};
   return {applicationId:x.application_id,categoryId:x.category_id,status:x.status,version:x.version,requestedRank:x.requested_rank,approvedRank:x.approved_rank,finalRank:x.final_rank,eventDate:x.slot_event_date,venue:x.slot_venue,accepting:slotOpen(t,{event_date:x.slot_event_date,recruitment_deadline:x.slot_recruitment_deadline,association_deadline_at:x.slot_association_deadline_at},at,today),overlappingCategories:['pending','approved'].includes(x.status)&&(byApp.get(x.application_id)??[]).some(p=>p.member_id&&(admin||p.member_id===a.member_id)&&activeByDay.get(JSON.stringify([p.member_id,x.slot_event_date]))?.size>1),...(full?{ownerMemberId:x.owner_member_id,memo:x.memo,answers:JSON.parse(x.answers_json),feeYen:x.fee_yen,reasons:(byReason.get(x.application_id)??[]).map(({at,reason})=>({at,reason})),players:(byApp.get(x.application_id)??[]).map(p=>p.member_id?{memberId:p.member_id,name:name(p),kana:p.display_name?p.name_kana??'':'',...reviewAge(p)}:{memberId:null,name:p.external_name,kana:answers.externalKanas?.[p.slot-1]??'',affiliation:p.external_affiliation,gender:p.external_gender,consent:p.external_consent===1,registrationStatus:p.external_registration_status,registrationYear:p.external_registration_year,...reviewAge(p)})}:{reasons:(byReason.get(x.application_id)??[]).filter(r=>r.status==='approved'&&['association_edit','edit'].includes(r.action)).map(({at,reason})=>({at,reason})),players:(byApp.get(x.application_id)??[]).map(p=>({name:name(p)}))})};
  })};
 })};
}
export async function lookupEntryOperation({db,verifiedLineSubject:sub,body:b,entryDutyEnabled=false}){
 if(b?.kind==='duty')return lookupEntryDuty({db,verifiedLineSubject:sub,body:b,entryDutyEnabled});
 exact(b,['operationId','kind']);if(!op(b.operationId)||!['profile','tournament','application','rank','notice','document'].includes(b.kind))deny('invalid_input');const a=await actor(db,sub,b.kind!=='application');const table={profile:'app_entry_profile_operations',tournament:'app_entry_tournament_operations',application:'app_entry_operations',rank:'app_entry_rank_operations',notice:'app_entry_notice_operations',document:'app_entry_document_operations'}[b.kind];const [,rows]=await batch(db,[auth(db,sub,a,b.kind!=='application'),receipt(db,table,b.operationId)]);if(!rows.length)return {found:false};if(rows[0].actor_member_id!==a.member_id)deny('forbidden');const result=decodeEntryReceipt(rows[0].response_json);if(b.kind==='tournament'&&result.kind==='duty')deny('conflict');return {found:true,result};
}

// A rank is a projection of approved, elapsed tournaments and an append-only
// manual adjustment history. Corrections to old events never acquire a new
// event date. A manual adjustment on the same JST date takes precedence.
const rankKinds=['singles','doubles'];
const rankJoin=` FROM app_entry_players p JOIN members m ON m.member_id=p.member_id JOIN app_entry_applications a ON a.application_id=p.application_id JOIN app_entry_tournaments t ON t.tournament_id=a.tournament_id JOIN app_entry_categories c ON c.tournament_id=a.tournament_id AND c.category_id=a.category_id JOIN app_entry_application_schedule sched ON sched.application_id=a.application_id`;
const rankWhere=`a.status='approved' AND ${entryLive('a.tournament_id')} AND sched.event_date<? AND COALESCE(a.final_rank,a.approved_rank) IS NOT NULL AND c.rank_kind IN ('singles','doubles')`;
const rankOrder='sched.event_date DESC,t.tournament_id DESC,a.application_id DESC';
const rankEventSql=where=>`SELECT p.member_id,c.rank_kind,a.application_id,a.version AS app_version,t.version AS tournament_version,t.tournament_id,t.name AS tournament_name,sched.event_date,COALESCE(a.final_rank,a.approved_rank) AS rank,a.approved_rank,
 (SELECT o.reason FROM app_entry_operations o WHERE o.application_id=a.application_id AND json_extract(o.after_json,'$.status')='approved' AND json_extract(o.before_json,'$.application.status')='approved' AND json_extract(o.before_json,'$.application.final_rank') IS NOT json_extract(o.after_json,'$.rank') ORDER BY o.at_raw DESC,o.rowid DESC LIMIT 1) AS reason,
 (SELECT o.at_raw FROM app_entry_operations o WHERE o.application_id=a.application_id AND json_extract(o.after_json,'$.status')='approved' AND json_extract(o.before_json,'$.application.status')='approved' AND json_extract(o.before_json,'$.application.final_rank') IS NOT json_extract(o.after_json,'$.rank') ORDER BY o.at_raw DESC,o.rowid DESC LIMIT 1) AS corrected_at,
 (SELECT o.actor_member_id FROM app_entry_operations o WHERE o.application_id=a.application_id AND json_extract(o.after_json,'$.status')='approved' AND json_extract(o.before_json,'$.application.status')='approved' AND json_extract(o.before_json,'$.application.final_rank') IS NOT json_extract(o.after_json,'$.rank') ORDER BY o.at_raw DESC,o.rowid DESC LIMIT 1) AS corrected_by`+rankJoin+` WHERE ${rankWhere} AND ${where} ORDER BY ${rankOrder}`;
const rankManualSql=where=>`SELECT r.* FROM app_entry_rank_operations r JOIN members m ON m.member_id=r.member_id WHERE ${where} AND r.version=(SELECT MAX(x.version) FROM app_entry_rank_operations x WHERE x.member_id=r.member_id AND x.rank_kind=r.rank_kind)`;
const rankView=(ev,manual)=>{
 const basis={manualVersion:manual?.version??0,event:ev?[ev.application_id,ev.app_version,ev.tournament_version]:null};
 if(manual&&(!ev||manual.manual_day>=ev.event_date))return {rank:manual.rank,source:'manual',reason:manual.reason,at:manual.at_raw,actorMemberId:manual.actor_member_id,basis};
 if(ev)return {rank:ev.rank,source:'tournament',tournamentId:ev.tournament_id,tournamentName:ev.tournament_name,eventDate:ev.event_date,corrected:ev.corrected_at!==null,reason:ev.reason,at:ev.corrected_at,actorMemberId:ev.corrected_by,basis};
 return {rank:null,source:'unset',basis};
};
function rankMap(events,manuals){const e=new Map(),m=new Map();for(const r of events){const k=r.member_id+'|'+r.rank_kind;if(!e.has(k))e.set(k,r);}for(const r of manuals)m.set(r.member_id+'|'+r.rank_kind,r);return new Map([...new Set([...e.keys(),...m.keys()])].map(k=>[k,rankView(e.get(k),m.get(k))]));}
const validPersonalRank=rank=>rank===null||typeof rank==='string'&&/^[1-5]部$/.test(rank);
function normalizePersonalRankChanges(value){
 if(!Array.isArray(value)||value.length<1||value.length>2)deny('invalid_input');
 const changes=value.map(c=>{
  exact(c,['rankKind','rank','basis']);exact(c.basis,['manualVersion','event']);
  if(!rankKinds.includes(c.rankKind)||!validPersonalRank(c.rank)||!version(c.basis.manualVersion)||c.basis.event!==null&&(!Array.isArray(c.basis.event)||c.basis.event.length!==3||!id(c.basis.event[0])||!version(c.basis.event[1])||!version(c.basis.event[2])))deny('invalid_input');
  return {rankKind:c.rankKind,rank:c.rank,basis:{manualVersion:c.basis.manualVersion,event:c.basis.event}};
 }).sort((a,b)=>a.rankKind.localeCompare(b.rankKind));
 if(new Set(changes.map(c=>c.rankKind)).size!==changes.length)deny('invalid_input');
 return changes;
}
function personalRankWriteStatements(db,m,k,basis,today,operationId,actorId,rank,reason,at,h,before,response){
 return [guard(db,'COALESCE((SELECT MAX(version) FROM app_entry_rank_operations WHERE member_id=? AND rank_kind=?),0)=?',m,k,basis.manualVersion),guard(db,`COALESCE((SELECT json_array(a.application_id,a.version,t.version)${rankJoin} WHERE ${rankWhere} AND m.member_id=? AND c.rank_kind=? AND m.active=1 ORDER BY ${rankOrder} LIMIT 1),'null')=?`,today,m,k,JSON.stringify(basis.event)),q(db,'INSERT INTO app_entry_rank_operations(operation_id,member_id,rank_kind,version,rank,reason,manual_day,at_raw,actor_member_id,request_hash,before_json,response_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',operationId,m,k,response.version,rank,reason,today,at,actorId,h,JSON.stringify(before),encodeEntryReceipt(response))];
}
export async function saveEntryRank({db,verifiedLineSubject:sub,body:b,auditHmacKey,now=new Date()}={}){
 exact(b,['operationId','memberId','rankKind','rank','reason','basis']);exact(b.basis,['manualVersion','event']);
 if(!op(b.operationId)||!id(b.memberId)||!rankKinds.includes(b.rankKind)||!version(b.basis.manualVersion)||b.basis.event!==null&&(!Array.isArray(b.basis.event)||b.basis.event.length!==3||!id(b.basis.event[0])||!version(b.basis.event[1])||!version(b.basis.event[2])))deny('invalid_input');
 const rank=b.rank===null?null:txt(b.rank,50,true),reason=txt(b.reason,300,true),today=dateJst(now),a=await actor(db,sub,true),m=b.memberId,k=b.rankKind,t='app_entry_rank_operations';
 const h=await hash(auditHmacKey,['entry.rank.v1',a.member_id,m,k,rank,reason,b.basis.manualVersion,b.basis.event]);
 const [,ops,events,manuals,live]=await batch(db,[auth(db,sub,a,true),receipt(db,t,b.operationId),q(db,rankEventSql('m.member_id=? AND c.rank_kind=? AND m.active=1')+' LIMIT 1',today,m,k),q(db,rankManualSql('m.member_id=? AND r.rank_kind=? AND m.active=1'),m,k),q(db,'SELECT member_id FROM members WHERE member_id=? AND active=1',m)]);
 const prior=replay(ops,a,h);if(prior)return prior;if(!live.length)deny('forbidden');if(!validPersonalRank(rank))deny('invalid_input');const before=rankView(events[0],manuals[0]);
 if(before.basis.manualVersion!==b.basis.manualVersion||JSON.stringify(before.basis.event)!==JSON.stringify(b.basis.event))deny('conflict','ENTRY_STALE');
 const next=b.basis.manualVersion+1,response={operationId:b.operationId,memberId:m,rankKind:k,version:next};
 const ss=[auth(db,sub,a,true),guard(db,active,m),...personalRankWriteStatements(db,m,k,b.basis,today,b.operationId,a.member_id,rank,reason,now.toISOString(),h,before,response)];
 return write({db,sub,a,admin:true,table:t,operationId:b.operationId,h,ss,response});
}

// Independent global/default ON and admin/default OFF preferences.
export async function saveEntryNotice({db,verifiedLineSubject:sub,body:b,auditHmacKey,now=new Date()}={}){
 exact(b,['operationId','memberId','expectedVersion','enabled']);
 if(!op(b.operationId)||!(b.memberId===null||id(b.memberId))||!version(b.expectedVersion)||typeof b.enabled!=='boolean')deny('invalid_input');
 const a=await actor(db,sub,true),target=b.memberId===null?'global':'admin:'+b.memberId,t='app_entry_notice_operations';
 const h=await hash(auditHmacKey,['entry.notice.v1',a.member_id,target,b.expectedVersion,b.enabled]);
 const [,ops,rows,eligible]=await batch(db,[auth(db,sub,a,true),receipt(db,t,b.operationId),q(db,'SELECT enabled,version FROM app_entry_notice_settings WHERE target=?',target),q(db,'SELECT 1 AS valid WHERE ? IS NULL OR EXISTS(SELECT 1 FROM members WHERE member_id=? AND active=1 AND is_admin=1)',b.memberId,b.memberId)]);
 const prior=replay(ops,a,h);if(prior)return prior;if(!eligible.length)deny('forbidden');
 const before=rows[0]??{enabled:Number(b.memberId===null),version:0};if(before.version!==b.expectedVersion)deny('conflict','ENTRY_STALE');
 const response={operationId:b.operationId,memberId:b.memberId,enabled:b.enabled,version:b.expectedVersion+1};
 const ss=[auth(db,sub,a,true),guard(db,'? IS NULL OR EXISTS(SELECT 1 FROM members WHERE member_id=? AND active=1 AND is_admin=1)',b.memberId,b.memberId),guard(db,'COALESCE((SELECT version FROM app_entry_notice_settings WHERE target=?),0)=?',target,b.expectedVersion),q(db,'INSERT INTO app_entry_notice_settings VALUES(?,?,1) ON CONFLICT(target) DO UPDATE SET enabled=excluded.enabled,version=version+1',target,Number(b.enabled)),q(db,`INSERT INTO ${t} VALUES(?,?,?,?,?,?,?)`,b.operationId,a.member_id,h,now.toISOString(),target,JSON.stringify(before),encodeEntryReceipt(response))];
 return write({db,sub,a,admin:true,table:t,operationId:b.operationId,h,ss,response});
}

// History is an approved/elapsed approximation, not a result or attendance record.
// Search is admin-only; detail reads are independently scoped and session fenced.
const historyJoin=` FROM app_entry_applications a JOIN app_entry_tournaments t ON t.tournament_id=a.tournament_id JOIN app_entry_categories c ON c.tournament_id=a.tournament_id AND c.category_id=a.category_id JOIN app_entry_application_schedule sched ON sched.application_id=a.application_id`;
const historyParticipant=`EXISTS(SELECT 1 FROM app_entry_players p WHERE p.application_id=a.application_id AND p.member_id=person.member_id)`;
const historyWhere=`a.status='approved' AND ${entryLive('a.tournament_id')} AND sched.event_date<(SELECT today FROM params)`;
const peopleCte=`people AS (SELECT member_id,display_name AS name,name_kana,active,CASE WHEN active=1 THEN 'active' ELSE 'inactive' END AS member_status FROM members UNION ALL SELECT missing.member_id,'退会済み','',0,'withdrawn' FROM (SELECT member_id FROM app_entry_players WHERE member_id IS NOT NULL UNION SELECT owner_member_id FROM app_entry_applications) missing WHERE NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=missing.member_id))`;
const historyRankExpr=kind=>`(SELECT rank FROM (SELECT COALESCE(a.final_rank,a.approved_rank) AS rank,sched.event_date AS d,0 AS priority,t.tournament_id AS tie,a.application_id AS app_tie,0 AS v${historyJoin} WHERE ${historyWhere} AND ${historyParticipant} AND c.rank_kind='${kind}' AND COALESCE(a.final_rank,a.approved_rank) IS NOT NULL UNION ALL SELECT rank,manual_day,1,'','',version FROM app_entry_rank_operations r WHERE r.member_id=person.member_id AND r.rank_kind='${kind}' AND r.version=(SELECT MAX(x.version) FROM app_entry_rank_operations x WHERE x.member_id=r.member_id AND x.rank_kind=r.rank_kind) AND r.manual_day<=(SELECT today FROM params)) ORDER BY d DESC,priority DESC,tie DESC,app_tie DESC,v DESC LIMIT 1)`;
const historyStatusExpr=`COALESCE((SELECT a.status FROM app_entry_player_claims pc JOIN app_entry_applications a ON a.application_id=pc.application_id WHERE pc.tournament_id=(SELECT target FROM params) AND pc.member_id=person.member_id ORDER BY CASE a.status WHEN 'approved' THEN 0 ELSE 1 END,a.application_id LIMIT 1),'not_applied')`;
const historyAge=`CASE WHEN p.birth_date IS NOT NULL AND p.birth_date<=(SELECT age_on FROM params) THEN CAST(substr((SELECT age_on FROM params),1,4) AS INTEGER)-CAST(substr(p.birth_date,1,4) AS INTEGER)-(substr((SELECT age_on FROM params),6,5)<substr(p.birth_date,6,5)) END`;
export async function readEntryHistory({db,verifiedLineSubject:sub,body:b,now=new Date()}={}){
 if(!b||typeof b!=='object'||!['mine','search','detail'].includes(b.mode))deny('invalid_input');
 const a=await actor(db,sub,b.mode!=='mine'),admin=a.is_admin===1,today=dateJst(now);
 if(b.mode==='search'){
  optional(b,['mode'],['query','gender','minAge','maxAge','ageOn','associationYear','associationStatus','singlesRank','doublesRank','pastSinglesRank','pastDoublesRank','from','to','tournamentId','discipline','partnerMemberId','targetTournamentId','targetStatus','memberStatus','afterMemberId']);
  const f=b,ageOnDay=f.ageOn??today,year=f.associationYear??Number(today.slice(0,4)),target=f.targetTournamentId??null;
  if(!day(ageOnDay)||!Number.isInteger(year)||year<1900||year>9999||['minAge','maxAge'].some(k=>f[k]!==undefined&&(!Number.isInteger(f[k])||f[k]<0||f[k]>150))||f.minAge!==undefined&&f.maxAge!==undefined&&f.minAge>f.maxAge||f.gender!==undefined&&!['male','female','unset'].includes(f.gender)||f.associationStatus!==undefined&&!['registered','not_registered','unset'].includes(f.associationStatus)||f.targetStatus!==undefined&&(!target||!['pending','approved','not_applied'].includes(f.targetStatus))||f.memberStatus!==undefined&&!['active','inactive','withdrawn','all'].includes(f.memberStatus)||['from','to'].some(k=>f[k]!==undefined&&!day(f[k]))||f.from&&f.to&&f.from>f.to||['tournamentId','partnerMemberId','targetTournamentId','afterMemberId'].some(k=>f[k]!==undefined&&!id(f[k])))deny('invalid_input');
  const params=[today,ageOnDay,year,target],where=[],values=[];
  const filter=(sql,...v)=>{where.push(sql);values.push(...v)};
  if((f.memberStatus??'active')!=='all')filter('person.member_status=?',f.memberStatus??'active');
  if(f.afterMemberId)filter('person.member_id>?',f.afterMemberId);
  if(f.query!==undefined){const s=txt(f.query,100);if(s)filter('(instr(person.name,?)>0 OR instr(person.name_kana,?)>0)',s,s);}
  if(f.gender!==undefined)filter("COALESCE(p.gender,'unset')=?",f.gender);
  if(f.minAge!==undefined)filter(`${historyAge}>=?`,f.minAge);
  if(f.maxAge!==undefined)filter(`${historyAge}<=?`,f.maxAge);
  if(f.associationStatus!==undefined)filter("COALESCE(y.registration_status,'unset')=?",f.associationStatus);
  for(const [k,kind] of [['singlesRank','singles'],['doublesRank','doubles']])if(f[k]!==undefined)filter(`${historyRankExpr(kind)}=?`,txt(f[k],50,true));
  for(const [k,kind] of [['pastSinglesRank','singles'],['pastDoublesRank','doubles']])if(f[k]!==undefined)filter(`EXISTS(SELECT 1${historyJoin} WHERE ${historyWhere} AND ${historyParticipant} AND c.rank_kind='${kind}' AND COALESCE(a.final_rank,a.approved_rank)=?)`,txt(f[k],50,true));
  if(f.targetStatus!==undefined)filter(`${historyStatusExpr}=?`,f.targetStatus);
  const conditions=[],eventValues=[];
  for(const [k,sql] of [['from','sched.event_date>=?'],['to','sched.event_date<=?'],['tournamentId','t.tournament_id=?'],['discipline','instr(c.name,?)>0']])if(f[k]!==undefined){conditions.push(sql);eventValues.push(k==='discipline'?txt(f[k],100,true):f[k]);}
  if(f.partnerMemberId){conditions.push('EXISTS(SELECT 1 FROM app_entry_players pp WHERE pp.application_id=a.application_id AND pp.member_id=? AND pp.member_id<>person.member_id)');eventValues.push(f.partnerMemberId);}
  if(conditions.length)filter(`EXISTS(SELECT 1${historyJoin} WHERE ${historyWhere} AND ${historyParticipant} AND ${conditions.join(' AND ')})`,...eventValues);
  // Only active members' current private profile values are used; withdrawn people
  // are anonymous historical candidates, never reidentified by an old name.
  const sql=`WITH params(today,age_on,association_year,target) AS (VALUES(?,?,?,?)),${peopleCte} SELECT person.member_id,person.name,person.name_kana,person.member_status,p.gender,${historyAge} AS age,COALESCE(y.registration_status,'unset') AS association_status,${historyRankExpr('singles')} AS singles_rank,${historyRankExpr('doubles')} AS doubles_rank,${historyStatusExpr} AS target_status,(SELECT COUNT(DISTINCT t.tournament_id)${historyJoin} WHERE ${historyWhere} AND ${historyParticipant}) AS past_count FROM people person LEFT JOIN app_entry_member_profiles p ON p.member_id=person.member_id AND person.active=1 LEFT JOIN app_entry_association_years y ON y.member_id=person.member_id AND person.active=1 AND y.association_year=(SELECT association_year FROM params) ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY person.member_id LIMIT 26`;
  const [,rows,targets]=await batch(db,[auth(db,sub,a,true),q(db,sql,...params,...values),q(db,'SELECT tournament_id FROM app_entry_tournaments WHERE tournament_id=? AND '+entryNotDeletedSql,target,target)]);
  if(target&&!targets.length)deny('not_found');
  return {mode:'search',members:rows.slice(0,25).map(r=>({memberId:r.member_id,name:r.name,nameKana:r.name_kana,memberStatus:r.member_status,gender:r.gender,age:r.age,associationStatus:r.association_status,singlesRank:r.singles_rank,doublesRank:r.doubles_rank,targetStatus:target?r.target_status:null,pastCount:r.past_count})),next:rows.length>25?rows[24].member_id:null,ageOn:ageOnDay,associationYear:year};
 }
 optional(b,['mode',...(b.mode==='detail'?['memberId']:[])],['before']);
 const mid=b.mode==='mine'?a.member_id:b.memberId;if(!id(mid))deny('invalid_input');
 if(b.before!==undefined&&(!Array.isArray(b.before)||b.before.length!==2||!day(b.before[0])||!id(b.before[1])))deny('invalid_input');
 const cursor=b.before??[today,''];
 const scope=`(a.owner_member_id=? OR EXISTS(SELECT 1 FROM app_entry_players own WHERE own.application_id=a.application_id AND own.member_id=?))`;
 const sql=`SELECT a.application_id,t.tournament_id,t.name,sched.event_date,sched.venue,c.name AS category,COALESCE(a.final_rank,a.approved_rank) AS rank,a.requested_rank,a.approved_rank,a.final_rank,EXISTS(SELECT 1 FROM app_entry_players own WHERE own.application_id=a.application_id AND own.member_id=?) AS participant,CASE WHEN ?=1 OR a.owner_member_id=? THEN a.memo ELSE NULL END AS memo,
 (SELECT json_group_array(json_object('name',x.name,'self',x.self)) FROM (SELECT CASE WHEN p.member_id IS NULL AND p.external_consent=1 THEN p.external_name WHEN p.member_id IS NOT NULL AND m.active=1 THEN m.display_name ELSE '退会済み' END AS name,COALESCE(p.member_id=?,0) AS self FROM app_entry_players p LEFT JOIN members m ON m.member_id=p.member_id WHERE p.application_id=a.application_id ORDER BY p.slot) x) AS players_json,
 (SELECT json_group_array(json_object('at',r.at_raw,'reason',r.reason)) FROM (SELECT o.at_raw,o.reason FROM app_entry_operations o WHERE o.application_id=a.application_id AND o.reason IS NOT NULL AND json_extract(o.after_json,'$.status')='approved' AND json_extract(o.after_json,'$.action') IN ('edit','association_edit') ORDER BY o.at_raw DESC,o.operation_id DESC LIMIT 50) r) AS reasons_json${historyJoin} WHERE a.status='approved' AND ${entryLive('a.tournament_id')} AND sched.event_date<? AND ${scope} AND (sched.event_date<? OR (sched.event_date=? AND a.application_id<?)) ORDER BY sched.event_date DESC,a.application_id DESC LIMIT 51`;
 const [,rows]=await batch(db,[auth(db,sub,a,b.mode==='detail'),q(db,sql,mid,Number(admin),a.member_id,mid,today,mid,mid,cursor[0],cursor[0],cursor[1])]);
 return {mode:b.mode,records:rows.slice(0,50).map(r=>({applicationId:r.application_id,tournamentId:r.tournament_id,name:r.name,eventDate:r.event_date,venue:r.venue,category:r.category,rank:r.rank,requestedRank:r.requested_rank,approvedRank:r.approved_rank,finalRank:r.final_rank,participant:r.participant===1,memo:r.memo,players:JSON.parse(r.players_json),reasons:JSON.parse(r.reasons_json)})),next:rows.length>50?[rows[49].event_date,rows[49].application_id]:null};
}

