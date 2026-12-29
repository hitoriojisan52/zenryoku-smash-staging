/** Shared native participation/collection ledger delta. Immutable confirmed
 * balances and exact preimage checked within the caller's D1 batch. */
import {ScheduleWriteError} from './schedule-add.mjs';
import {ledgerColumns,ledgerOrder,ledgerEpoch,epochFence,beginLedgerMutation,certifyLedger,ledgerRange,ledgerRangeProof,ledgerChunks,dayAfter,ledgerByIdSql,fencedLedgerRead} from './ledger-integrity.mjs';
export {ledgerColumns,ledgerOrder};
const fail=()=>{throw new ScheduleWriteError('conflict');};
export const ledgerSnapshotSql="SELECT json_group_array(json_object("+ledgerColumns.map(c=>"'"+c+"',"+c).join(',')+")) AS payload FROM (SELECT "+ledgerColumns.join(',')+" FROM ledger_rows ORDER BY "+ledgerOrder+")";
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('LEDGER_CHANGED','$.ok') END AS authorized",...v);
const fees={member:800,student:400,visitor:1000,duty:400,shuttle:400};
export function nativeFee(category,hours){
 if(!Object.hasOwn(fees,category)||![2,3,4].includes(hours))fail();
 return Math.ceil(fees[category]*({2:6,3:7,4:8}[hours])/800)*100;
}
// Same canonical fee table as collection. Aggregate only the unpaid attendance,
// excluding absent/undecided and including visitors. No identities are exposed.
export function unpaidPracticeSql(practiceIdSql,hoursSql){
 const fee='CASE '+hoursSql+' '+[2,3,4].map(h=>"WHEN "+h+" THEN CASE a.category "+Object.keys(fees).map(c=>"WHEN '"+c+"' THEN "+nativeFee(c,h)).join(' ')+" END").join(' ')+' END';
 return "SELECT COUNT(*) AS count,COALESCE(SUM("+fee+"),0) AS amount,COUNT(*)-COUNT("+fee+") AS invalid FROM attendances a LEFT JOIN payments y ON y.practice_id=a.practice_id AND y.participant_id=a.participant_id WHERE a.practice_id="+practiceIdSql+" AND a.attending=1 AND COALESCE(y.completed,0)=0";
}
export async function planLedgerDelta(db,p,delta,options={}){
 if(!Number.isSafeInteger(delta))fail();
 const epoch=await ledgerEpoch(db);
 if(delta===0&&!options.force)return {before:null,changes:[],statements:epochFence(db,epoch)};
 let snapshot,list,range=null;
 if(epoch===null){
  snapshot=(await q(db,ledgerSnapshotSql).first())?.payload;
  if(typeof snapshot!=='string'||new TextEncoder().encode(snapshot).length>512000)fail();
  try{list=JSON.parse(snapshot);}catch{fail();}
  if(!Array.isArray(list)||list.length>5000||list.filter(x=>x.kind==='opening').length!==1)fail();
 }else{
  const [target]=await fencedLedgerRead(db,epoch,[q(db,ledgerByIdSql,'P-'+p.practice_id)]);
  if(target.length!==1)fail();
  const netUnchanged=BigInt(delta)===BigInt(options.expense??target[0].expense_yen)-BigInt(target[0].expense_yen);
  range=await ledgerRange(db,epoch,p.practice_date,netUnchanged?dayAfter(p.practice_date):null);list=range.rows;
 }
 const target=list.filter(x=>x.row_id==='P-'+p.practice_id&&x.practice_id===p.practice_id&&x.kind==='practice'&&x.status==='open'&&x.ledger_date===p.practice_date&&x.publish_operation_id===p.confirm_operation_id);
 if(target.length!==1)fail();
 const before=target[0],changes=[];if(options.expectedVersion!==undefined&&before.version!==options.expectedVersion)fail();let balance=range?.predecessor?BigInt(range.predecessor.balance_yen):null,old=balance;
 for(const l of list){
  if(typeof l.row_id!=='string'||!/^\d{4}-\d\d-\d\d$/.test(l.ledger_date)||!['opening','practice','reimbursement','other'].includes(l.kind)||!['open','confirmed'].includes(l.status)||![l.income_yen,l.expense_yen,l.balance_yen,l.version].every(Number.isSafeInteger)||(l.kind!=='practice'&&l.income_yen<0)||l.expense_yen<0||l.version<0)fail();
  if(l.kind==='opening'){if(old!==null||l.status!=='confirmed'||l.income_yen!==0||l.expense_yen!==0)fail();balance=old=BigInt(l.balance_yen);continue;}
  if(old===null)fail();
  old+=BigInt(l.income_yen)-BigInt(l.expense_yen);
  if(old!==BigInt(l.balance_yen))fail();
  const selected=l.row_id===before.row_id,income=l.income_yen+(selected?delta:0),expense=selected&&options.expense!==undefined?options.expense:l.expense_yen,adjustment=selected&&options.adjustment!==undefined?options.adjustment:l.adjustment_yen;
  if(![income,expense,adjustment].every(Number.isSafeInteger)||(l.kind!=='practice'&&income<0)||expense<0)fail();
  balance+=BigInt(income)-BigInt(expense);
  const next=Number(balance);
  if(!Number.isSafeInteger(next)||BigInt(next)!==balance)fail();
  if(next!==l.balance_yen||income!==l.income_yen||selected&&options.force){
   if(l.status!=='open'||l.version===Number.MAX_SAFE_INTEGER)fail();
   changes.push({rowId:l.row_id,version:l.version,income,expense,adjustment,balance:next,beforeIncome:l.income_yen,beforeBalance:l.balance_yen});
  }
 }
 if(!changes.length)fail();
 const lookup=(key)=>"(SELECT json_extract(value,'$."+key+"') FROM json_each(?) WHERE json_extract(value,'$.rowId')=ledger_rows.row_id)";
 const statements=epoch===null?[guard(db,"("+ledgerSnapshotSql.replace(" AS payload","")+")=?",snapshot)]:beginLedgerMutation(db,epoch);
 for(const part of epoch===null?[changes]:ledgerChunks(changes)){const plan=JSON.stringify(part);
  const update=epoch===null?q(db,"UPDATE ledger_rows SET income_yen="+lookup('income')+",expense_yen="+lookup('expense')+",adjustment_yen="+lookup('adjustment')+",balance_yen="+lookup('balance')+",version=version+1 WHERE status='open' AND EXISTS(SELECT 1 FROM json_each(?) WHERE json_extract(value,'$.rowId')=ledger_rows.row_id AND json_extract(value,'$.version')=ledger_rows.version)",plan,plan,plan,plan,plan):
   q(db,"WITH changeset AS MATERIALIZED (SELECT "+['rowId','version','income','expense','adjustment','balance'].map(k=>"json_extract(value,'$."+k+"') AS "+k).join(',')+" FROM json_each(?)) UPDATE ledger_rows SET income_yen=c.income,expense_yen=c.expense,adjustment_yen=c.adjustment,balance_yen=c.balance,version=ledger_rows.version+1 FROM changeset c WHERE ledger_rows.status='open' AND ledger_rows.row_id=c.rowId AND ledger_rows.version=c.version",plan);
  statements.push(update,guard(db,'changes()=?',part.length));
 }
 if(range){const byId=new Map(changes.map(x=>[x.rowId,x]));const after=list.map(r=>{const x=byId.get(r.row_id);return x?{...r,income_yen:x.income,expense_yen:x.expense,adjustment_yen:x.adjustment,balance_yen:x.balance,version:x.version+1}:r;});statements.push(...ledgerRangeProof(db,range,after),...certifyLedger(db,epoch,changes.length));}
 return {before,changes,statements};
}

// One canonical order for all live collection/participant views. Do not use for
// a created match: its roster/number snapshot has a different lifetime.
const participantRank={member:0,student:1,visitor:2,duty:3,shuttle:4};
const participantCollator=new Intl.Collator('ja',{sensitivity:'base',numeric:true});
export function compareNativeParticipant(a,b){
 return participantRank[a.category]-participantRank[b.category]||
   participantCollator.compare(a.nameKana||a.name,b.nameKana||b.name)||
   a.participantId.localeCompare(b.participantId);
}
export function numberNativeParticipants(rows){
 return rows.filter(a=>a.attending===true).sort(compareNativeParticipant)
   .map((a,i)=>({...a,number:i+1}));
}

const attendanceRank={attend:0,absent:1,undecided:2};
export function compareNativeRoster(a,b){return attendanceRank[a.attendanceStatus]-attendanceRank[b.attendanceStatus]||compareNativeParticipant(a,b);}
