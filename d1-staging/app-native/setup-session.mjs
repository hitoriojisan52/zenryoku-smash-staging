/** Initial setup candidate. Not mounted by the deployed auth-only business-stage Worker. */
import {allowBootstrap,setupAdmin,setupOpening} from '../phase39/initialization-api.mjs';
const deny=(status,code)=>{throw Object.assign(Error(code),{status,code});};
const opOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const subjectOk=x=>typeof x==='string'&&/^U[0-9a-f]{32}$/i.test(x);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function setupEnabled(env){
 return env.APP_NATIVE_SETUP_ENABLED==='true'&&
  typeof env.PHASE39_BOOTSTRAP_KEY==='string'&&env.PHASE39_BOOTSTRAP_KEY.length>=32&&env.PHASE39_BOOTSTRAP_KEY.length<=256&&
  /^[a-f0-9]{64}$/.test(env.PHASE39_BOOTSTRAP_SUB_SHA256||'')&&
  typeof env.APP_NATIVE_AUDIT_HMAC_KEY==='string'&&env.APP_NATIVE_AUDIT_HMAC_KEY.length>=32;
}
const one=(db,q,...v)=>db.prepare(q).bind(...v).first();
async function authority(db,env,req,subject){
 if(!setupEnabled(env)||!subjectOk(subject))deny(403,'forbidden');
 const row=await one(db,"SELECT state,generation,bootstrap_admin_member_id,opening_row_id FROM app_setup_state WHERE singleton_key='app'");
 if(!row){
  try{await allowBootstrap(req,env,subject);}catch{deny(403,'forbidden');}
  const n=await one(db,'SELECT COUNT(*) AS n FROM members');
  if(n?.n!==0)deny(409,'conflict');
  return {state:'uninitialized',generation:0,memberId:null};
 }
 if(!((row.state==='admin_ready'&&row.generation===1&&!row.opening_row_id)||
      (row.state==='ready'&&row.generation===2&&row.opening_row_id)))deny(503,'unavailable');
 const m=await one(db,'SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1',subject);
 if(!m?.member_id)deny(403,'forbidden');
 return {state:row.state,generation:row.generation,memberId:m.member_id};
}
export async function readSetupStatus({db,env,request,subject}){
 const a=await authority(db,env,request,subject);
 return {state:a.state,generation:a.generation};
}
export async function lookupSetup({db,env,request,subject,body}){
 if(!exact(body,['operation','operationId'])||!opOk(body.operationId)||!['setup.admin','setup.opening'].includes(body.operation))
  deny(400,'invalid_input');
 const a=await authority(db,env,request,subject);
 if(!a.memberId)return {status:'unknown',operationId:body.operationId};
 const row=await one(db,'SELECT operation,actor_member_id,target_id,result_json FROM operation_audit WHERE operation_id=? AND actor_member_id=? AND operation=?',
  body.operationId,a.memberId,body.operation);
 if(!row)return {status:'unknown',operationId:body.operationId};
 let v;try{v=JSON.parse(row.result_json);}catch{deny(503,'unavailable');}
 const receipt=v?.response;
 if(!/^[a-f0-9]{64}$/.test(v?.requestHash||'')||receipt?.operationId!==body.operationId)
  deny(503,'unavailable');
 if(body.operation==='setup.admin'){
  if(row.target_id!=='app'||receipt.state!=='admin_ready'||receipt.generation!==1||receipt.memberId!==a.memberId)
   deny(503,'unavailable');
 }else{
  const l=await one(db,"SELECT ledger_date,balance_yen FROM ledger_rows WHERE row_id=? AND kind='opening' AND status='confirmed' AND created_by_member_id=?",row.target_id,a.memberId);
  if(a.state!=='ready'||receipt.state!=='ready'||receipt.generation!==2||receipt.openingRowId!==row.target_id||
     !l||l.ledger_date!==receipt.openingDate||l.balance_yen!==receipt.amountYen)deny(503,'unavailable');
 }
 return {status:'committed',operationId:body.operationId,response:receipt};
}
export async function writeSetup({db,env,request,subject,body,action}){
 if(!setupEnabled(env)||!subjectOk(subject))deny(403,'forbidden');
 if(action==='admin'){
  if(!exact(body,['operationId','expectedGeneration','displayName','nameKana'])||
     typeof body.nameKana!=='string'||body.nameKana.length>80||!/^[ァ-ヶー・]{1,80}$/.test(body.nameKana.normalize('NFKC').replace(/[\s\u3000]+/g,'')))
   deny(400,'invalid_input');
 }else if(action==='opening'){
  if(!exact(body,['operationId','expectedGeneration','openingDate','amountYen'])||body.expectedGeneration!==1)
   deny(400,'invalid_input');
 }else deny(404,'not_found');
 // The existing SQL guard/atomic audit remains authoritative. No new storage.
 // db is the session-fenced binding from the BFF, never a client-supplied binding.
 const checked={prepare:q=>db.prepare(q),async batch(items){
  let out;try{out=await db.batch(items);}catch{deny(503,'result_unknown');}
  if(!Array.isArray(out)||out.length!==items.length||out.some(x=>x?.success!==true||x.meta?.changes!==1))
   deny(503,'result_unknown');
  return out;
 }};
 const keys={PHASE39_BOOTSTRAP_KEY:env.PHASE39_BOOTSTRAP_KEY,PHASE39_BOOTSTRAP_SUB_SHA256:env.PHASE39_BOOTSTRAP_SUB_SHA256,PHASE39_AUDIT_HMAC_KEY:env.APP_NATIVE_AUDIT_HMAC_KEY};
 let result;
 try{
  result=action==='admin'?await setupAdmin(checked,keys,request,body,subject):await setupOpening(checked,keys,body,subject);
 }catch(e){
  if(e?.code==='result_unknown')throw e;
  if(e?.status===400)deny(400,'invalid_input');
  if(e?.status===403)deny(403,'forbidden');
  if(e?.status===409)deny(409,'conflict');
  deny(503,'result_unknown');
 }
 return {status:result.status,body:await result.json()};
}
