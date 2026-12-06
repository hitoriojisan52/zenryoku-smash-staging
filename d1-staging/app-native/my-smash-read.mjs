/** Hidden My Smash read API. Only the BFF supplies the verified LIFF session.
 * Publication is checked before, in the same batch as, and after every data read.
 * No activity/peer data is returned if the gate or session changes.
 */
import {readMyActivity} from './my-smash-activity.mjs';
import {readMyMatches} from './my-smash-matches.mjs';
import {ScheduleWriteError} from './schedule-add.mjs';
import {sharedDeveloperSql} from './effective-role.mjs';
const fail=code=>{throw new ScheduleWriteError(code);};
export const mySmashPublicationScopeSql="(p.scope='all' OR (p.scope IN ('developer','limited') AND m.is_admin=1 AND EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id AND d.elevated=1 AND d.phrase_hash IS NOT NULL)) OR (p.scope='limited' AND EXISTS(SELECT 1 FROM app_smash_publication_members x WHERE x.member_id=m.member_id)))";
// New member policy is deployment-controlled; the frozen legacy row is a fail-closed witness.
export const mySmashMemberScopeSql="(p.scope='developer' AND p.version=1 AND NOT EXISTS(SELECT 1 FROM app_smash_publication_members))";
export function mySmashMemberPublicEnabled(env){
 return env?.APP_NATIVE_LIFF_ID==='2012771887-50YzlwL5'&&env?.APP_NATIVE_MESSAGING_CHANNEL_ID==='2012782629'&&['APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED','APP_NATIVE_MY_SMASH_ENABLED','APP_NATIVE_MY_SMASH_STORE_ENABLED','APP_NATIVE_MY_SMASH_IMAGE_ENABLED','APP_NATIVE_MY_SMASH_MANAGED_ENABLED','APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED','APP_NATIVE_MY_SMASH_VALIDATION_ONLY'].every(k=>env[k]==='true');
}
const access=(memberPublic,db)=>"EXISTS(SELECT 1 FROM members m JOIN app_smash_publication p ON p.singleton_key='smash' WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND "+(memberPublic?mySmashMemberScopeSql:sharedDeveloperSql(db)?mySmashPublicationScopeSql.replace("m.is_admin=1 AND EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id AND d.elevated=1 AND d.phrase_hash IS NOT NULL)",sharedDeveloperSql(db)):mySmashPublicationScopeSql)+")";
function checkIdentity(s){
 if(s?.source!=='liff'||typeof s.memberBinding!=='string'||!s.memberBinding||typeof s.sub!=='string'||!/^U[0-9a-f]{32}$/i.test(s.sub))fail('forbidden');
}
function gate(db,s,strict=false){
 const rule=access(s.mySmashMemberPublic===true,db),expr=strict?"CASE WHEN "+rule+" THEN 1 ELSE json_extract('MY_SMASH_SCOPE_CHANGED','$.ok') END":rule;
 return db.prepare('SELECT '+expr+' AS authorized').bind(s.memberBinding,s.sub);
}
function resultOk(r){return r?.success===true&&Array.isArray(r.results)&&r.results.length===1&&r.results[0].authorized===1;}
export async function assertMySmashAccess(db,s){
 checkIdentity(s);
 let r;try{r=await db.batch([gate(db,s)]);}catch{fail('unavailable');}
 if(!Array.isArray(r)||r.length!==1||r[0]?.success!==true||!Array.isArray(r[0].results))fail('unavailable');
 if(!resultOk(r[0]))fail('forbidden');
}
// Only called after the LINE webhook signature/destination/user checks. This
// returns a discovery permission, never a session or personal data.
export async function mayDiscoverMySmash(db,sub,memberPublic=false){
 if(typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub))return false;
 try{
  const m=await db.prepare('SELECT member_id FROM members WHERE line_user_id=? AND active=1').bind(sub).first();
  return !!m?.member_id&&(await gate(db,{memberBinding:m.member_id,sub,mySmashMemberPublic:memberPublic===true}).first())?.authorized===1;
 }catch{return false;}
}
export function scopedMySmashDb(db,s){
 return {sharedAuthorityEnabled:db.sharedAuthorityEnabled===true,pinAuthorityEnabled:db.pinAuthorityEnabled===true,prepare:sql=>db.prepare(sql),async batch(statements){
  const r=await db.batch([gate(db,s,true),...statements]);
  if(!Array.isArray(r)||r.length!==statements.length+1||!resultOk(r[0]))fail('unavailable');
  return r.slice(1);
 }};
}
async function projectPeers(data,s,key,previous){
 if(typeof key!=='string'||key.length<32)fail('unavailable');
 const enc=new TextEncoder(),k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const peers=await Promise.all(data.peers.map(async p=>{
  const bytes=await crypto.subtle.sign('HMAC',k,enc.encode(JSON.stringify(['my-smash-peer-v1',s.memberBinding,p.memberId])));
  const peerKey=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
  return {peerKey,name:p.name,pairs:p.pairs,opponents:p.opponents};
 }));
 const revision=await crypto.subtle.sign('HMAC',k,enc.encode(JSON.stringify(['my-smash-peer-revision-v1',s.memberBinding,data.activeDigest]))),peerRevision=Array.from(new Uint8Array(revision),x=>x.toString(16).padStart(2,'0')).join('');
 if(previous!==null&&previous!==peerRevision)fail('conflict');
 const {activeDigest,...publicData}=data;return {...publicData,peerRevision,peers};
}
export function mySmashRead(kind){
 if(!['activity','matches'].includes(kind))throw Error('invalid My Smash read kind');
 return async ({db,session:s,body,now,auditHmacKey})=>{
  await assertMySmashAccess(db,s);
  let previous=null;
  if(kind==='matches'){if(!body||typeof body!=='object'||Array.isArray(body))fail('invalid_input');if(body.before!==null){if(!/^[a-f0-9]{64}$/.test(body.peerRevision||'')||Object.keys(body).length!==3)fail('invalid_input');previous=body.peerRevision;body={year:body.year,before:body.before};}else if(Object.hasOwn(body,'peerRevision'))fail('invalid_input');}
  const args={db:scopedMySmashDb(db,s),verifiedLineSubject:s.sub,body,now};
  let data=await (kind==='activity'?readMyActivity(args):readMyMatches(args));
  if(kind==='matches')data=await projectPeers(data,s,auditHmacKey,previous);
  await assertMySmashAccess(db,s);
  return {ok:true,data};
 };
}
