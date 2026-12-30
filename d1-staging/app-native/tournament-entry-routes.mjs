// Entry routes are separate from the existing tournament-duty feature.
// The caller must supply the existing verified, session-fenced D1 adapter.
import {readEntryTransferDocument,readEntryHistory,readEntryTournaments,readEntryProfiles,saveEntryProfile,saveEntryRank,saveEntryNotice,saveEntryTournament,changeEntryApplication,lookupEntryOperation} from './tournament-entry-native.mjs';
import {readEntryExport} from './tournament-entry-export.mjs';
import {saveEntryDuty} from './tournament-native.mjs';
import {uploadBegin,uploadChunk,uploadVerify,uploadSeal,uploadStatus,uploadCancel} from './tournament-entry-upload.mjs';
import {readEntryDocument,saveEntryDocument} from './tournament-entry-archive.mjs';
import {readAssociationList,readAssociationDetail,associationErrorDetails} from './tournament-entry-association.mjs';
// Fixed diagnostic enums only, on the read-only administrator list route.
export function entryAssociationErrorDetail(route,code,detail){return route?.name==='association-list'&&code==='unavailable'&&associationErrorDetails.includes(detail)?detail:null;}
const handlers=Object.freeze({'association-list':readAssociationList,'association-detail':readAssociationDetail,'document-manifest':readEntryTransferDocument,'document-chunk':args=>readEntryTransferDocument({...args,entryTransferChunk:true}),'upload-begin':uploadBegin,'upload-chunk':uploadChunk,'upload-verify':uploadVerify,'upload-seal':uploadSeal,'upload-status':uploadStatus,'upload-cancel':uploadCancel,'document-read':readEntryDocument,'document-save':saveEntryDocument,history:readEntryHistory,duty:saveEntryDuty,export:readEntryExport,list:readEntryTournaments,profiles:readEntryProfiles,profile:saveEntryProfile,rank:saveEntryRank,notice:saveEntryNotice,tournament:args=>saveEntryTournament({...args,requireRegistrationReview:true,requireSimpleRegistration:true}),application:changeEntryApplication,lookup:lookupEntryOperation});
const writes=new Set(['upload-begin','upload-chunk','upload-verify','upload-seal','upload-cancel','document-save','profile','rank','notice','tournament','application','duty']);
const developerProfiles=new Set(['profiles','profile','rank']);
const admins=new Set(['upload-begin','upload-chunk','upload-verify','upload-seal','upload-status','upload-cancel','association-list','association-detail','document-read','document-save','export','profiles','profile','rank','notice','tournament','duty']);
export const entryErrorDetails=Object.freeze(['TOURNAMENT_DUPLICATE','TOURNAMENT_STALE','TOURNAMENT_MEMBER_CHANGED','ENTRY_DELETE_PROTECTED','ENTRY_REGISTRATION_REVIEW','ENTRY_REGISTRATION_LAYOUT','ENTRY_GUIDANCE_URL','ENTRY_ASSOCIATION_DEADLINE','ENTRY_SCHEDULE','ENTRY_SCHEDULE_ELAPSED','ENTRY_DOCUMENT_LIMIT','ENTRY_DOCUMENT_STORAGE_LIMIT','ENTRY_ORIGINAL_EXISTS','ENTRY_DUPLICATE_OR_COUNT','ENTRY_MULTIPLE_CATEGORIES_EXIST','ENTRY_EXISTING_APPLICATIONS','ENTRY_EXTERNAL_CONSENT','ENTRY_EXTERNAL_REVIEW','ENTRY_FEE','ENTRY_FEE_UNRESOLVED','ENTRY_FIELDS','ENTRY_GENDER','ENTRY_MEMBER_CHANGED','ENTRY_RANK','ENTRY_RANK_KIND','ENTRY_REASON_REQUIRED','ENTRY_STALE','ENTRY_TERMINAL']);
export const entryEnabled=(env,c)=>env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'&&c.membersEnabled===true&&c.participationEnabled===true;
const fail=code=>{throw Object.assign(new Error(code),{code});};
export function entryRoutes(prefix){return new Map(Object.entries(handlers).map(([name,handler])=>[prefix+'tournament-entry/'+name,Object.freeze({name,write:writes.has(name),admin:admins.has(name),developer:developerProfiles.has(name),bodyLimit:name==='upload-chunk'?120000:name==='upload-begin'?16384:name==='association-detail'?10000:name==='document-save'?2900000:name==='tournament'?4600000:name==='application'?65536:name==='duty'?15000:name==='profile'?8192:4096,async run(args){if((developerProfiles.has(name)||name==='lookup'&&['profile','rank'].includes(args.body?.kind))&&args.entryPersonalAuthorized!==true)fail('forbidden');return {ok:true,data:await handler(args)}}})]));}
const roleSql='SELECT is_admin FROM members WHERE member_id=? AND line_user_id=? AND active=1';
// Recheck a role snapshot inside each transaction as well as at the response
// boundary. The underlying adapter still inserts its existing session fence.
export function prepareEntryRole(db,s){
 if(typeof s?.memberBinding!=='string'||!s.memberBinding||typeof s.sub!=='string'||!/^U[a-f0-9]{32}$/i.test(s.sub))fail('forbidden');
 return db.prepare(roleSql).bind(s.memberBinding,s.sub);
}
function requireEntryRoleRow(row,route){
 if(!row||![0,1].includes(row.is_admin)||route.admin&&row.is_admin!==1)fail('forbidden');return row.is_admin;
}
export async function entryRole(db,s,route,observed){
 const statement=prepareEntryRole(db,s);
 return requireEntryRoleRow(observed===undefined?await statement.first():observed,route);
}
export function entryRoleBoundDb(db,s,role){
 if(![0,1].includes(role))fail('forbidden');
 return {prepare:sql=>db.prepare(sql),async batch(statements){
  const fence=db.prepare("SELECT CASE WHEN EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=?) THEN 1 ELSE json_extract('ENTRY_ROLE_CHANGED','$.ok') END AS authorized").bind(s.memberBinding,s.sub,role);
  const res=await db.batch([fence,...statements]);
  if(!Array.isArray(res)||res.length!==statements.length+1||res[0]?.success!==true||res[0]?.results?.[0]?.authorized!==1)fail('result_unknown');
  return res.slice(1);
 }};
}
export async function entryRecheck(db,before,after,route,role){
 if(!after||before.sh!==after.sh||before.bh!==after.bh||before.sub!==after.sub||before.memberBinding!==after.memberBinding||before.source!==after.source||await entryRole(db,after,route,after.entryRoleObservation)!==role)fail('forbidden');
}

