/** Immutable illustration identities and developer-maintained selection catalog. */
import {sanitizeCardJpeg,cardImageHash} from './my-smash-image.mjs';
import {assertMySmashAccess,scopedMySmashDb} from './my-smash-read.mjs';
export const legacySample=x=>typeof x==='string'&&/^S(?:0[1-9]|1[0-9]|2[0-4])$/.test(x);
export const customSample=x=>typeof x==='string'&&/^S-[a-f0-9]{16}$/.test(x);
export const validSample=(x,enabled=false)=>legacySample(x)||enabled&&customSample(x);
export const currentSample="NOT EXISTS(SELECT 1 FROM app_smash_sample_catalog newer WHERE newer.slot_id=a.slot_id AND newer.version>a.version)";
export const sampleCatalogSql="SELECT a.sample_id,a.slot_id,a.version,a.display_name,a.selectable,CASE WHEN a.sha256 IS NULL THEN 0 ELSE 1 END AS uploaded FROM app_smash_sample_catalog a WHERE "+currentSample+" ORDER BY a.slot_id LIMIT 101";
const fail=code=>{throw Object.assign(Error(code),{code});};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('SMASH_SAMPLE_GUARD','$.ok') END AS authorized",...v);
const changed=db=>guard(db,'changes()=1');
export function projectSamples(rows,all=false){
 if(!Array.isArray(rows)||rows.length<1||rows.length>100||rows.some(x=>!validSample(x.sample_id,true)||!validSample(x.slot_id,true)||!Number.isSafeInteger(x.version)||x.version<1||typeof x.display_name!=='string'||!x.display_name||![0,1].includes(x.selectable)||![0,1].includes(x.uploaded)))fail('unavailable');
 return rows.filter(x=>all||x.selectable===1).map(x=>({sampleId:x.sample_id,slotId:x.slot_id,name:x.display_name,version:x.version,selectable:x.selectable===1,uploaded:x.uploaded===1}));
}
// Check selection inside the SAME write batch. A previously stored sample may
// be retained even after replacement/disable; an uploaded image's fallback is
// not a new sample selection. All custom references must exist.
export function sampleSelectionFence(db,id,prior=null,upload=false){
 return guard(db,"EXISTS(SELECT 1 FROM app_smash_sample_catalog a WHERE a.sample_id=? AND (?=1 OR a.sample_id IS ? OR (a.selectable=1 AND "+currentSample+")))",id,+upload,prior);
}
export function sampleInput(b,enabled){
 if(!enabled||!['add','edit'].includes(b.mode)||typeof b.name!=='string'||!b.name.trim()||b.name.trim().length>40||/[\u0000-\u001f\u007f]/.test(b.name)||typeof b.selectable!=='boolean'||!['keep','upload'].includes(b.imageAction)||b.mode==='add'&&(b.imageAction!=='upload'||b.slotId!==''||b.sampleVersion!==0)||b.mode==='edit'&&(!validSample(b.slotId,true)||!Number.isSafeInteger(b.sampleVersion)||b.sampleVersion<1||b.sampleVersion>=Number.MAX_SAFE_INTEGER))fail('invalid_input');
}
export async function planSampleChange(db,b,op,picture,hash,read){
 const rows=await read(q(db,sampleCatalogSql));const current=projectSamples(rows,true),prior=current.find(x=>x.slotId===b.slotId);
 if(b.mode==='edit'&&(!prior||prior.version!==b.sampleVersion)||b.mode==='add'&&current.length>=100)fail('conflict');
 if(!b.selectable&&current.filter(x=>x.selectable&&x.slotId!==b.slotId).length===0)fail('conflict');
 if(b.mode==='edit'&&b.imageAction==='keep'&&prior.name===b.name&&prior.selectable===b.selectable)fail('invalid_input');
 const sampleId=b.imageAction==='upload'?'S-'+op.replaceAll('-','').slice(0,16):prior.sampleId,slotId=prior?.slotId??sampleId,version=(prior?.version??0)+1;
 const ss=[];
 if(prior)ss.push(guard(db,"EXISTS(SELECT 1 FROM app_smash_sample_catalog a WHERE a.sample_id=? AND a.slot_id=? AND a.version=? AND "+currentSample+")",prior.sampleId,slotId,prior.version));
 else ss.push(guard(db,"(SELECT COUNT(DISTINCT slot_id) FROM app_smash_sample_catalog)<100"));
 if(!b.selectable)ss.push(guard(db,"EXISTS(SELECT 1 FROM app_smash_sample_catalog a WHERE a.slot_id<>? AND a.selectable=1 AND "+currentSample+")",slotId));
 if(picture)ss.push(q(db,"INSERT INTO app_smash_sample_catalog VALUES(?,?,?,?,?,?,?,?,?,?)",sampleId,slotId,version,b.name,+b.selectable,picture.base64,picture.width,picture.height,picture.bytes,hash),changed(db));
 else ss.push(q(db,"UPDATE app_smash_sample_catalog SET display_name=?,selectable=?,version=version+1 WHERE sample_id=? AND version=?",b.name,+b.selectable,sampleId,prior.version),changed(db));
 return {ss,detail:{sampleId,slotId,sampleVersion:version,name:b.name,selectable:b.selectable,imageAction:b.imageAction,imageHash:hash??null,previousSampleId:prior?.sampleId??null,previousVersion:prior?.version??0}};
}
export async function readSampleImage(raw,s,id){
 if(!customSample(id))fail('invalid_input');await assertMySmashAccess(raw,s);const db=scopedMySmashDb(raw,s);
 const r=await db.batch([q(db,"SELECT jpeg_base64,width,height,bytes,sha256 FROM app_smash_sample_catalog WHERE sample_id=?",id)]),row=r[0]?.results?.[0];
 if(!row||r[0]?.success!==true||r[0]?.results?.length!==1||typeof row.jpeg_base64!=='string')fail('not_found');
 const p=sanitizeCardJpeg(row.jpeg_base64);if(p.base64!==row.jpeg_base64||p.width!==row.width||p.height!==row.height||p.bytes!==row.bytes||await cardImageHash(p.base64)!==row.sha256)fail('unavailable');
 await assertMySmashAccess(raw,s);return Uint8Array.from(atob(p.base64),x=>x.charCodeAt(0));
}
