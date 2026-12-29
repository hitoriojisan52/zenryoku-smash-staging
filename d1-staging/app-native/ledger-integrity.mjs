/** Q29 S01: candidate opt-in ledger integrity. No runtime activation here.
 * ledger_rows remains the sole monetary record. Each write invalidates the
 * previous certificate; only an admitted and proven transaction may certify its new epoch.
 */
import {ScheduleWriteError} from './schedule-add.mjs';
export const ledgerColumns='row_id ledger_date label income_yen expense_yen balance_yen confirmed_by kind practice_id status version adjustment_yen item payee receipt_file_id created_by_member_id publish_operation_id'.split(' ');
export const ledgerRank="CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1 WHEN 'reimbursement' THEN 2 WHEN 'other' THEN 3 ELSE 5 END";
export const ledgerOrder='ledger_date, '+ledgerRank+', row_id';
export const ledgerReverse='ledger_date DESC, '+ledgerRank+' DESC, row_id DESC';
const table='app_native_ledger_integrity',max=Number.MAX_SAFE_INTEGER;
export const ledgerIntegrityDefinitions=[
 [table,"CREATE TABLE "+table+"(singleton INTEGER PRIMARY KEY CHECK(singleton=1),revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 0 AND 9007199254740991),certified_revision INTEGER NOT NULL CHECK(typeof(certified_revision)='integer' AND certified_revision BETWEEN -1 AND revision),write_open INTEGER NOT NULL CHECK(typeof(write_open)='integer' AND write_open IN(0,1)))"],
 ...['INSERT','UPDATE','DELETE'].map(v=>['tr_native_ledger_epoch_'+v.toLowerCase(),"CREATE TRIGGER tr_native_ledger_epoch_"+v.toLowerCase()+" AFTER "+v+" ON ledger_rows BEGIN UPDATE "+table+" SET revision=revision+1 WHERE singleton=1 AND revision<9007199254740991 AND write_open=1; SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'LEDGER_EPOCH') END; END"]),
 ['ix_native_ledger_first_open',"CREATE INDEX ix_native_ledger_first_open ON ledger_rows("+ledgerOrder+") WHERE status='open' AND kind<>'opening'"],
 ['ix_native_ledger_last_confirmed',"CREATE INDEX ix_native_ledger_last_confirmed ON ledger_rows("+ledgerOrder+") WHERE status='confirmed' AND kind<>'opening'"],
 ['ix_native_ledger_audit_lookup',"CREATE INDEX ix_native_ledger_audit_lookup ON operation_audit(operation,target_id,actor_member_id)"]
];
export const ledgerIntegrityCandidateSql=ledgerIntegrityDefinitions.map(x=>x[1]+';').join('\n')+'\nINSERT INTO '+table+' VALUES(1,0,-1,0);\n';
const schemaCondition=ledgerIntegrityDefinitions.map(()=>"(name=? AND sql=?)").join(' OR ');
const schemaProof="(SELECT COUNT(*) FROM sqlite_master WHERE "+schemaCondition+")="+ledgerIntegrityDefinitions.length;
const schemaArgs=ledgerIntegrityDefinitions.flat();
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const fail=()=>{const e=new ScheduleWriteError('conflict');e.detail='LEDGER_STATE';throw e;};
export const ledgerV2Enabled=db=>db.ledgerIntegrityV1===true;
export const ledgerGuard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('LEDGER_GUARD_FAILED','$.ok') END AS authorized",...v);
const statePredicate="EXISTS(SELECT 1 FROM "+table+" WHERE singleton=1 AND revision=? AND certified_revision=? AND write_open=0)";
const openPredicate=statePredicate.replace("write_open=0","write_open=1");
export async function ledgerEpoch(db){
 if(!ledgerV2Enabled(db))return null;
 let r;try{r=await q(db,"SELECT revision,certified_revision,write_open,("+schemaProof+") AS schema_ok FROM "+table+" WHERE singleton=1",...schemaArgs).first();}catch{fail();}
 if(!r||r.schema_ok!==1||!Number.isSafeInteger(r.revision)||r.revision<0||r.revision!==r.certified_revision||r.write_open!==0)fail();
 return r.revision;
}
export function epochFence(db,epoch){
 if(epoch===null)return [];
 if(!Number.isSafeInteger(epoch)||epoch<0)fail();
 return [ledgerGuard(db,schemaProof+" AND "+statePredicate,...schemaArgs,epoch,epoch)];
}
export async function ledgerReadFence(db){return epochFence(db,await ledgerEpoch(db));}
// Admission exists only inside the same atomic batch as the mutation and certificate.
export function beginLedgerMutation(db,epoch){
 if(epoch===null)return [];
 return [...epochFence(db,epoch),
  q(db,"UPDATE "+table+" SET write_open=1 WHERE singleton=1 AND revision=? AND certified_revision=? AND write_open=0",epoch,epoch),
  ledgerGuard(db,"changes()=1 AND "+openPredicate,epoch,epoch)];
}
export function certifyLedger(db,epoch,writes){
 if(epoch===null)return [];
 if(!Number.isSafeInteger(writes)||writes<0||!Number.isSafeInteger(epoch+writes)||epoch+writes>max)fail();
 return [ledgerGuard(db,schemaProof+" AND "+openPredicate,...schemaArgs,epoch+writes,epoch),
  q(db,"UPDATE "+table+" SET certified_revision=revision,write_open=0 WHERE singleton=1 AND revision=? AND certified_revision=? AND write_open=1",epoch+writes,epoch),
  ledgerGuard(db,"changes()=1 AND "+statePredicate,epoch+writes,epoch+writes)];
}
const dateOk=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const ranks={opening:0,practice:1,reimbursement:2,other:3};
export const compareLedger=(a,b)=>a.ledger_date<b.ledger_date?-1:a.ledger_date>b.ledger_date?1:ranks[a.kind]-ranks[b.kind]||(a.row_id<b.row_id?-1:a.row_id>b.row_id?1:0);
function validateRow(x){
 if(!x||typeof x.row_id!=='string'||!/^[A-Za-z0-9_-]{3,110}$/.test(x.row_id)||!dateOk(x.ledger_date)||!Object.hasOwn(ranks,x.kind)||!['open','confirmed'].includes(x.status)||![x.income_yen,x.expense_yen,x.balance_yen,x.adjustment_yen,x.version].every(Number.isSafeInteger)||(x.kind!=='practice'&&x.income_yen<0)||x.expense_yen<0||x.version<0||x.version>=max)fail();
 if(x.kind==='opening'&&(x.status!=='confirmed'||x.income_yen!==0||x.expense_yen!==0||x.balance_yen<0||x.adjustment_yen!==0))fail();
}
export function validateLedgerSegment(rows,predecessor=null,{requireOpening=false}={}){
 if(!Array.isArray(rows)||requireOpening&&!rows.length)fail();
 if(predecessor)validateRow(predecessor);
 let previous=predecessor,balance=predecessor?BigInt(predecessor.balance_yen):null;
 for(const x of rows){validateRow(x);if(previous&&compareLedger(previous,x)>=0)fail();
  if(x.kind==='opening'){if(balance!==null||previous)fail();balance=BigInt(x.balance_yen);}
  else{if(balance===null)fail();balance+=BigInt(x.income_yen)-BigInt(x.expense_yen);if(balance!==BigInt(x.balance_yen))fail();}
  previous=x;
 }
 return balance;
}
const rowSelect='SELECT '+ledgerColumns.join(',')+' FROM ledger_rows';
export const ledgerByIdSql=rowSelect+' WHERE row_id=?';
export const ledgerPrevSql=rowSelect+' WHERE ledger_date<? ORDER BY '+ledgerReverse+' LIMIT 1';
const ledgerNextSql=rowSelect+' WHERE ledger_date>=? ORDER BY '+ledgerOrder+' LIMIT 1';
export function dayAfter(date){if(!dateOk(date))fail();const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+1);const next=d.toISOString().slice(0,10);return dateOk(next)?next:null;}
export const ledgerFirstOpenSql=rowSelect+" WHERE status='open' AND kind<>'opening' ORDER BY "+ledgerOrder+' LIMIT 1';
export const ledgerLastConfirmedSql=rowSelect+" WHERE status='confirmed' AND kind<>'opening' ORDER BY "+ledgerReverse+' LIMIT 1';
export const ledgerMonthsSql="WITH RECURSIVE months(m) AS (SELECT substr((SELECT min(ledger_date) FROM ledger_rows WHERE kind<>'opening'),1,7) UNION ALL SELECT substr((SELECT min(ledger_date) FROM ledger_rows WHERE ledger_date>=date(months.m||'-01','+1 month') AND kind<>'opening'),1,7) FROM months WHERE m IS NOT NULL) SELECT m FROM months WHERE m IS NOT NULL";
const key=(r)=>[r.ledger_date,ranks[r.kind],r.row_id];
const fieldSql='(ledger_date, '+ledgerRank+', row_id)';
export async function fencedLedgerRead(db,epoch,statements){
 let a;const fence=epochFence(db,epoch);
 try{a=await db.batch([...fence,...statements]);}catch{fail();}
 if(!Array.isArray(a)||a.length!==fence.length+statements.length||a.some(x=>x?.success!==true||!Array.isArray(x.results))||fence.length&&a[0].results?.[0]?.authorized!==1)fail();
 return a.slice(fence.length).map(x=>x.results);
}
export async function ledgerRange(db,epoch,start,end=null){
 if(epoch===null||!dateOk(start)||end!==null&&!dateOk(end))fail();
 const base="ledger_date>=?"+(end?" AND ledger_date<?":""),args=[start,...(end?[end]:[])];
 const [p,count,n]=await fencedLedgerRead(db,epoch,[q(db,ledgerPrevSql,start),q(db,"SELECT COUNT(*) AS n FROM ledger_rows WHERE "+base,...args),...(end?[q(db,ledgerNextSql,end)]:[])]);
 if(p.length>1||n?.length>1||count.length!==1||!Number.isSafeInteger(count[0].n)||count[0].n<0)fail();
 const predecessor=p[0]??null,rows=[];let cursor=null;
 while(rows.length<count[0].n){
  const [page]=await fencedLedgerRead(db,epoch,[q(db,rowSelect+' WHERE '+base+(cursor?' AND '+fieldSql+'>(?,?,?)':'')+' ORDER BY '+ledgerOrder+' LIMIT 128',...args,...(cursor?key(cursor):[]))]);
  if(!page.length||page.length>128||rows.length+page.length>count[0].n)fail();
  validateLedgerSegment(page,cursor??predecessor);rows.push(...page);cursor=page.at(-1);
 }
 const successor=n?.[0]??null;if(successor)validateLedgerSegment([successor],rows.at(-1)??predecessor);
 return {start,end,predecessor,successor,rows,epoch};
}
const bytes=x=>new TextEncoder().encode(x).length;
export function ledgerChunks(rows){
 const out=[];let chunk=[],size=2;
 // Serialize each JSON array element once; account for the two brackets and
 // one comma between elements. This is exact even for multibyte/escaped text.
 for(const r of rows){const n=bytes(JSON.stringify(r)??'null');if(n+2>120000)fail();
  if(chunk.length&&(chunk.length>=100||size+1+n>120000)){out.push(chunk);chunk=[];size=2;}
  size+=n+(chunk.length?1:0);chunk.push(r);}
 if(chunk.length)out.push(chunk);
 return out;
}
const exactRowMatch=ledgerColumns.map(k=>"l."+k+" IS json_extract(e.value,'$."+k+"')").join(' AND ');
export function ledgerRowsProof(db,rows){
 return ledgerChunks(rows).map(chunk=>ledgerGuard(db,"NOT EXISTS(SELECT 1 FROM json_each(?) e WHERE NOT EXISTS(SELECT 1 FROM ledger_rows l WHERE "+exactRowMatch+"))",JSON.stringify(chunk)));
}
export function ledgerRangeProof(db,range,rows){
 validateLedgerSegment(rows,range.predecessor);
 if(range.successor)validateLedgerSegment([range.successor],rows.at(-1)??range.predecessor);
 const args=[range.start,...(range.end?[range.end]:[])];
 return [...ledgerRowsProof(db,rows),
  ledgerGuard(db,"(SELECT COUNT(*) FROM ledger_rows WHERE ledger_date>=?"+(range.end?" AND ledger_date<?":"")+")=?",...args,rows.length),
  ...(range.predecessor?ledgerRowsProof(db,[range.predecessor]):[]),
  ...(range.successor?ledgerRowsProof(db,[range.successor]):[]),
  ...(range.end?[ledgerGuard(db,range.successor?"(SELECT row_id FROM ledger_rows WHERE ledger_date>=? ORDER BY "+ledgerOrder+" LIMIT 1)=?":"NOT EXISTS(SELECT 1 FROM ledger_rows WHERE ledger_date>=?)",range.end,...(range.successor?[range.successor.row_id]:[]))]:[]),
  ledgerGuard(db,range.predecessor?"(SELECT row_id FROM ledger_rows WHERE ledger_date<? ORDER BY "+ledgerReverse+" LIMIT 1)=?":"NOT EXISTS(SELECT 1 FROM ledger_rows WHERE ledger_date<?)",range.start,...(range.predecessor?[range.predecessor.row_id]:[]))];
}
// Nonmonetary writes still invalidate the epoch; exact old/new row is checked.
export async function ledgerMetadataPlan(db,rowId,changes){
 const epoch=await ledgerEpoch(db);if(epoch===null)return {before:[],after:[]};
 if(!changes||!Object.keys(changes).length||Object.keys(changes).some(k=>!['label','receipt_file_id'].includes(k)||typeof changes[k]!=='string'))fail();
 const [r]=await fencedLedgerRead(db,epoch,[q(db,ledgerByIdSql,rowId)]);
 if(r.length!==1)fail();const old=r[0];validateRow(old);
 if(old.status!=='open'||old.version>=max-1)fail();
 const after={...old,...changes,version:old.version+1};validateRow(after);
 return {before:[...beginLedgerMutation(db,epoch),...ledgerRowsProof(db,[old])],after:[...ledgerRowsProof(db,[after]),...certifyLedger(db,epoch,1)],old};
}

export const ledgerInitialRelationships="EXISTS(SELECT 1 FROM app_setup_state s JOIN ledger_rows l ON l.row_id=s.opening_row_id WHERE s.singleton_key='app' AND s.state='ready' AND s.generation>=2 AND l.kind='opening') AND NOT EXISTS(SELECT 1 FROM ledger_rows l LEFT JOIN practices p ON p.practice_id=l.practice_id WHERE l.kind='practice' AND (p.practice_id IS NULL OR p.enabled<>1 OR l.row_id<>'P-'||p.practice_id OR l.ledger_date<>p.practice_date OR l.publish_operation_id IS NULL OR l.publish_operation_id IS NOT p.confirm_operation_id)) AND NOT EXISTS(SELECT 1 FROM practices p WHERE p.enabled=1 AND NOT EXISTS(SELECT 1 FROM ledger_rows l WHERE l.kind='practice' AND l.practice_id=p.practice_id AND l.row_id='P-'||p.practice_id AND l.publish_operation_id=p.confirm_operation_id AND l.ledger_date=p.practice_date))";
// Preparation only; no HTTP or cron route and no automatic certification.
// The caller must additionally pass the existing environment/owner/free-tier,
// schedule/receipt/deletion/reward/backup witnesses before executing this
// returned plan in the separately approved migration batch.
export async function prepareInitialLedgerCertification(db){
 const proof=()=>ledgerGuard(db,schemaProof+" AND "+statePredicate,...schemaArgs,0,-1);
 const read=async ss=>{
  let a;try{a=await db.batch([proof(),...ss]);}catch{fail();}
  if(!Array.isArray(a)||a.length!==ss.length+1||a[0]?.results?.[0]?.authorized!==1||a.some(x=>x?.success!==true||!Array.isArray(x.results)))fail();
  return a.slice(1).map(x=>x.results);
 };
 const relationships=ledgerInitialRelationships;
 const [count]=await read([q(db,'SELECT COUNT(*) AS n FROM ledger_rows'),ledgerGuard(db,relationships)]);
 if(count.length!==1||!Number.isSafeInteger(count[0].n)||count[0].n<1)fail();
 let cursor=null,n=0;const statements=[proof(),ledgerGuard(db,relationships)];
 while(n<count[0].n){
  const [page]=await read([q(db,rowSelect+(cursor?' WHERE '+fieldSql+'>(?,?,?)':'')+' ORDER BY '+ledgerOrder+' LIMIT 128',...(cursor?key(cursor):[]))]);
  if(!page.length||page.length>128||n+page.length>count[0].n||!cursor&&page[0].kind!=='opening')fail();
  validateLedgerSegment(page,cursor,{requireOpening:!cursor});
  statements.push(...ledgerRowsProof(db,page));n+=page.length;cursor=page.at(-1);
 }
 statements.push(ledgerGuard(db,'(SELECT COUNT(*) FROM ledger_rows)=?',n),proof(),
  q(db,'UPDATE '+table+' SET certified_revision=0 WHERE singleton=1 AND revision=0 AND certified_revision=-1'),
  ledgerGuard(db,'changes()=1 AND '+statePredicate,0,0));
 return {rows:n,statements};
}
