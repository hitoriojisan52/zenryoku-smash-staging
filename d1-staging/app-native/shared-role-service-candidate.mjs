// Offline service candidate. No HTTP route, binding selection, live deployment,
// or client-controlled session. The future BFF must provide the verified
// fresh LIFF session, sessionBoundDb, origin/CSRF fence and private RPC stub.
import {revokeAdminNotices} from './admin-notice-role.mjs';
import {sharedCredentialScheme} from './shared-role-credential-candidate.mjs';
import {sharedLegacyReadySql,sharedNoWitnessSql} from './effective-role.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v),one=(db,s,...v)=>q(db,s,...v).first();
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('SHARED_ROLE_GUARD','$.ok') END AS authorized",...v);
const changed=db=>guard(db,'changes()=1');
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
const roleOk=v=>['member','duty','admin','developer'].includes(v);
const pinOk=v=>typeof v==='string'&&/^[0-9]{8}$/.test(v);
const masterOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{12,128}$/.test(v);
const scopeOk=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{2,63}$/.test(v);
const int=v=>Number.isSafeInteger(v)&&v>=0;
const deny=(status,code)=>{throw Object.assign(Error(code),{status,code})};
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)";
const legacyReady=sharedLegacyReadySql+' AND '+sharedNoWitnessSql;
const proofFrom=" FROM app_liff_sessions s JOIN app_liff_challenges h ON h.challenge_hash=s.challenge_hash AND h.browser_hash=s.browser_hash JOIN app_auth_browsers b ON b.browser_hash=s.browser_hash WHERE s.session_hash=? AND s.browser_hash=? AND s.member_binding=? AND s.revoked_at IS NULL AND s.expires_at>? AND b.revoked_at IS NULL AND b.expires_at>? AND h.completed_at BETWEEN ? AND ?";
const recent="EXISTS(SELECT 1"+proofFrom+")";
const proofDeadline="(SELECT MIN(h.completed_at+301,s.expires_at,b.expires_at)"+proofFrom+")";
const operationIdOk=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const team="EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=m.member_id AND tm.active=1 AND t.active=1)";
const roleSql="CASE WHEN m.is_admin=1 AND r.elevated=1 THEN 'developer' WHEN m.is_admin=1 THEN 'admin' WHEN COALESCE(r.duty_override,"+team+")=1 THEN 'duty' ELSE 'member' END";
const memberSql="SELECT m.member_id,m.is_admin,COALESCE(r.role_version,0) AS version,COALESCE(r.formal_admin,m.is_admin) AS formal_admin,CASE WHEN r.member_id IS NULL THEN 0 ELSE 1 END AS state_exists,EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id) AS legacy_protected,"+roleSql+" AS role FROM members m LEFT JOIN app_shared_role_state r ON r.member_id=m.member_id WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND NOT EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id=m.member_id)";
const enc=new TextEncoder();
const toHex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>toHex(crypto.getRandomValues(new Uint8Array(32)));
const cfgSql="SELECT pin_version,pin_record,master_record,pin_iv,pin_ciphertext,created_at FROM app_shared_role_config WHERE singleton_key='shared-role'";
const authArgs=(s,at)=>[s.sh,s.bh,s.memberBinding,at,at,at-300,at];
const boundArgs=(s)=>[s.memberBinding,s.sub];
function recordValid(r,kind,scope,version){
 return exact(r,['scheme','kind','scope','version','salt','verifier'])&&r.scheme===sharedCredentialScheme&&r.kind===kind&&r.scope===scope&&r.version===version&&hex(r.salt,64)&&hex(r.verifier,64);
}
function parsed(c,scope){
 if(!c)return null;
 let pin,master;try{pin=JSON.parse(c.pin_record);master=JSON.parse(c.master_record)}catch{deny(503,'unavailable')}
 if(!int(c.pin_version)||c.pin_version<1||!recordValid(pin,'pin',scope,c.pin_version)||!recordValid(master,'master',scope,1)||typeof c.pin_iv!=='string'||!/^[A-Za-z0-9_-]{16}$/.test(c.pin_iv)||typeof c.pin_ciphertext!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(c.pin_ciphertext))deny(503,'unavailable');
 return {...c,pin,master};
}
const configFence=(db,c)=>guard(db,"EXISTS(SELECT 1 FROM app_shared_role_config WHERE singleton_key='shared-role' AND pin_version=? AND pin_record=? AND master_record=? AND pin_iv=? AND pin_ciphertext=?)",c.pin_version,c.pin_record,c.master_record,c.pin_iv,c.pin_ciphertext);
const baseFence=(db,s,at)=>guard(db,ready+' AND '+legacyReady+' AND '+recent,...authArgs(s,at));
const memberFence=(db,s,a)=>guard(db,"EXISTS(SELECT 1 FROM ("+memberSql+") WHERE version=? AND state_exists=? AND role=? AND is_admin=? AND formal_admin=? AND legacy_protected=?)",...boundArgs(s),a.version,a.state_exists,a.role,a.is_admin,a.formal_admin,a.legacy_protected);
const bootstrapFence=(db,s)=>guard(db,"EXISTS(SELECT 1 FROM app_setup_state z JOIN members m ON m.member_id=z.bootstrap_admin_member_id WHERE z.singleton_key='app' AND m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1)",...boundArgs(s));
const audit=(db,op,kind,s,at,response)=>q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)",op,kind,s.memberBinding,new Date(at*1000).toISOString(),s.memberBinding,JSON.stringify({response}));
const auditAbsent=(db,op)=>guard(db,'NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)',op);
async function batch(db,statements){
 try{const r=await db.batch(statements);if(!Array.isArray(r)||r.length!==statements.length||r.some(x=>x?.success!==true||x.results?.some(y=>Object.hasOwn(y,'authorized')&&y.authorized!==1)))deny(503,'result_unknown')}
 catch{deny(503,'result_unknown')}
}
async function hash(key,domain,value){
 if(!hex(key,64))deny(503,'unavailable');
 const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return toHex(await crypto.subtle.sign('HMAC',k,enc.encode(JSON.stringify(['zs-shared-role-service-v1',domain,value]))));
}
async function verifyTag(key,p,tag){
 if(!hex(tag,64)||!hex(key,64))return false;
 const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 return crypto.subtle.verify('HMAC',k,Uint8Array.from(tag.match(/../g),x=>parseInt(x,16)),enc.encode(JSON.stringify(['zs-shared-role-service-v1','request',p])));
}
const sealedOk=v=>exact(v,['iv','ciphertext'])&&/^[A-Za-z0-9_-]{16}$/.test(v.iv)&&/^[A-Za-z0-9_-]{32}$/.test(v.ciphertext);
export function createSharedRoleServiceCandidate({db,session:s,clock=Date.now,key,scope,verifier,seal,unseal,notificationEnabled=false}={}){
 if(!db||typeof db.prepare!=='function'||typeof db.batch!=='function'||!scopeOk(scope)||!hex(key,64)||typeof verifier?.derive!=='function'||typeof verifier?.verify!=='function'||typeof seal!=='function'||typeof unseal!=='function')deny(503,'unavailable');
 const time=()=>{const n=clock();if(!int(n)||n<300000)deny(503,'unavailable');return n};
 const context=async()=>{
  if(s?.source!=='liff'||!hex(s.sh,64)||!hex(s.bh,64)||typeof s.memberBinding!=='string'||!s.memberBinding||!/^U[0-9a-f]{32}$/i.test(s.sub||''))deny(403,'forbidden');
  const at=Math.floor(time()/1000);
  const proof=await one(db,'SELECT '+ready+' AND '+legacyReady+' AS ok,'+proofDeadline+' AS proofExpiresAt',...authArgs(s,at));
  if(proof?.ok!==1)deny(403,'forbidden');
  const a=await one(db,memberSql,...boundArgs(s));
  if(!a||!int(a.version)||!roleOk(a.role)||![0,1].includes(a.is_admin)||![0,1].includes(a.formal_admin)||![0,1].includes(a.state_exists)||![0,1].includes(a.legacy_protected)||a.legacy_protected===1&&a.state_exists!==1)deny(403,'forbidden');
  if(!int(proof.proofExpiresAt)||proof.proofExpiresAt<=at)deny(403,'shared_role_reauth_required');
  const c=parsed(await one(db,cfgSql),scope);
  if(!c&&a.state_exists===1&&a.legacy_protected!==1)deny(403,'forbidden');
  return {at,a,c,proofExpiresAt:proof.proofExpiresAt};
 };
 const actor=()=>hash(key,'actor',[scope,s.memberBinding]);
 const rpc=async(method,{kind,secret,version,record,nonce=random(),expiresAt=time()+180000})=>{
  let r;try{r=await verifier[method]({actor:await actor(),nonce,expiresAt,kind,secret,version,...(method==='verify'?{record}:{})})}catch{deny(503,'result_unknown')}
  if(r?.state==='person_locked'||r?.state==='global_limited')deny(429,'pin_locked');
  // Only a reserved, definite verifier rejection may produce a denial receipt.
  // Invalid, duplicate, limited, unavailable and transport failures never do.
  if(method==='verify'&&exact(r,['state'])&&r.state==='rejected')return false;
  if(r?.state==='rejected'||r?.state==='invalid')deny(403,'forbidden');
  if(r?.state==='duplicate'||r?.state==='expired')deny(409,'conflict');
  if(method==='verify'&&exact(r,['state','version'])&&r.state==='verified'&&r.version===version)return true;
  if(method==='derive'&&exact(r,['state','record'])&&r.state==='derived'&&recordValid(r.record,kind,scope,version))return r.record;
  deny(503,'result_unknown');
 };
 async function rejected(a,c,nonce,action,to,reason){
  // Called only after a definitive budgeted verification outcome. A fixed
  // HMAC receipt ID prevents exposing the challenge nonce or double logging.
  const at=Math.floor(time()/1000),op='DS-DENY-'+await hash(key,'denial',[scope,s.memberBinding,nonce]);
  const response={action,from:a.role,...(to?{to}:{}),version:a.version,reason};
  try{await batch(db,[baseFence(db,s,at),memberFence(db,s,a),configFence(db,c),auditAbsent(db,op),audit(db,op,'developer.shared_denied',s,at,response),changed(db)])}
  catch{deny(503,'unavailable')}
  deny(403,reason==='last_admin'?'last_admin':'credential_mismatch');
 }
 const pinOp=operationId=>hash(key,'pin-operation',[scope,s.memberBinding,operationId]).then(x=>'ZS-SRP-T-'+x);
 const prepId=op=>'ZS-SRP-P-'+op.slice(9),claimId=op=>'ZS-SRP-C-'+op.slice(9);
 const validOp=op=>typeof op==='string'&&/^ZS-SRP-T-[a-f0-9]{64}$/.test(op);
 const recoveryId=op=>hash(key,'pin-recovery',[scope,s.memberBinding,op]).then(x=>'SR-REC-'+x);
 const latestSql="SELECT operation_id,result_json FROM operation_audit WHERE actor_member_id=? AND operation='developer.shared_pin_prepare' ORDER BY rowid DESC LIMIT 1";
 const latestFence=(p)=>guard(db,p?"COALESCE(("+latestSql.replace('operation_id,result_json','operation_id')+"),'')=?":"NOT EXISTS("+latestSql+")",...p?[s.memberBinding,p.prep]:[s.memberBinding]);
 const readLatest=async(c)=>{
  const p=await one(db,latestSql,s.memberBinding);if(!p)return null;
  let r;try{r=JSON.parse(p.result_json).response}catch{deny(503,'unavailable')}
  if(!exact(r,['operation','version'])||!validOp(r.operation)||p.operation_id!==prepId(r.operation)||!int(r.version)||r.version<1||!c||r.version>c.pin_version)deny(503,'unavailable');
  const t=await one(db,"SELECT operation,result_json FROM operation_audit WHERE operation_id=? AND actor_member_id=? AND target_id=?",r.operation,s.memberBinding,s.memberBinding);
  let state='pending',version=r.version;
  if(t){
   let v;try{v=JSON.parse(t.result_json).response}catch{deny(503,'unavailable')}
   if(t.operation==='developer.shared_pin_change'&&exact(v,['changed','version'])&&v.changed===true&&v.version===r.version+1&&v.version<=c.pin_version){state='committed';version=v.version}
   else if(t.operation==='developer.shared_pin_cancel'&&exact(v,['changed','version'])&&v.changed===false&&v.version===r.version){state='cancelled'}
   else deny(503,'unavailable');
  }
  return {prep:p.operation_id,op:r.operation,state,version,baseVersion:r.version};
 };
 const pendingView=async(p,canRecover=false)=>p?{pinChangeState:p.state,...(p.state==='pending'&&canRecover?{pinRecoveryId:await recoveryId(p.op)}:{}),...(p.state==='committed'?{pinChangeVersion:p.version}:{})}:{pinChangeState:'idle'};
 async function status(body={}){
  if(!exact(body,[]))deny(400,'invalid_input');
  const {a,c,proofExpiresAt}=await context();
  const b=await one(db,"SELECT EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND bootstrap_admin_member_id=?) AS ok",s.memberBinding);
  return {configured:!!c,role:a.role,setupAvailable:!c&&['admin','developer'].includes(a.role)&&b?.ok===1,proofExpiresAt,...await pendingView(await readLatest(c),a.role==='developer')};
 }
 async function preparePin(){
  const {a,c}=await context();if(!c||a.role!=='developer')deny(403,'forbidden');
  const p=await readLatest(c);if(p?.state==='pending')deny(409,'conflict');
  const operationId=crypto.randomUUID(),op=await pinOp(operationId),at=Math.floor(time()/1000);
  await batch(db,[baseFence(db,s,at),memberFence(db,s,a),configFence(db,c),latestFence(p),...(p?[guard(db,'EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)',p.op)]:[]),auditAbsent(db,prepId(op)),auditAbsent(db,op),audit(db,prepId(op),'developer.shared_pin_prepare',s,at,{operation:op,version:c.pin_version}),changed(db)]);
  return {prepared:true,operationId};
 }
 async function cancelPin(recovery){
  if(typeof recovery!=='string'||!/^SR-REC-[a-f0-9]{64}$/.test(recovery))deny(400,'invalid_input');
  const {a,c}=await context();if(!c||a.role!=='developer')deny(403,'forbidden');
  const p=await readLatest(c);if(!p||await recoveryId(p.op)!==recovery)deny(409,'conflict');
  const op=p.op;
  if(p.state!=='pending')return pendingView(p,true);
  const at=Math.floor(time()/1000);
  // A commit and a cancellation use the same terminal primary key and
  // both are fenced inside the atomic D1 batch. A delayed commit cannot
  // apply after the cancellation wins. A missing audit alone is never success.
  await batch(db,[baseFence(db,s,at),memberFence(db,s,a),latestFence(p),auditAbsent(db,op),audit(db,op,'developer.shared_pin_cancel',s,at,{changed:false,version:p.baseVersion}),changed(db)]);
  return {pinChangeState:'cancelled'};
 }
 async function setup(body){
  if(!exact(body,['pin','confirm','master'])||!pinOk(body.pin)||body.pin!==body.confirm||!masterOk(body.master))deny(400,'invalid_input');
  const {a,c}=await context();
  if(c||!['admin','developer'].includes(a.role)||!(await one(db,"SELECT EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND bootstrap_admin_member_id=?) AS ok",s.memberBinding))?.ok)deny(403,'forbidden');
  const pin=await rpc('derive',{kind:'pin',secret:body.pin,version:1});
  const master=await rpc('derive',{kind:'master',secret:body.master,version:1});
  const encrypted=await seal(body.pin,'shared-role:'+scope+':1');if(!sealedOk(encrypted))deny(503,'unavailable');
  const at=Math.floor(time()/1000),op='DS-SETUP-'+crypto.randomUUID();
  await batch(db,[baseFence(db,s,at),memberFence(db,s,a),bootstrapFence(db,s),guard(db,'NOT EXISTS(SELECT 1 FROM app_shared_role_config) AND NOT EXISTS(SELECT 1 FROM app_shared_role_state r WHERE NOT EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=r.member_id))'),auditAbsent(db,op),
   q(db,"INSERT INTO app_shared_role_config(singleton_key,pin_version,pin_record,master_record,pin_iv,pin_ciphertext,created_at) VALUES('shared-role',1,?,?,?,?,?)",JSON.stringify(pin),JSON.stringify(master),encrypted.iv,encrypted.ciphertext,at),changed(db),audit(db,op,'developer.shared_setup',s,at,{configured:true,version:1}),changed(db)]);
  return {configured:true};
 }
 async function begin(body){
  if(!exact(body,['to'])||!roleOk(body.to))deny(400,'invalid_input');
  const {a,c}=await context();if(!c)deny(403,'forbidden');
  if(body.to===a.role)return {unchanged:true,role:a.role};
  // Stateless challenge signed to this session, role and credential version.
  // No database write or authority is created by beginning a request.
  const p={nonce:random(),from:a.role,to:body.to,version:a.version,exists:a.state_exists,pinVersion:c.pin_version,expiresAt:time()+180000,actor:await actor(),session:await hash(key,'session',[s.sh,s.bh])};
  return {request:p,tag:await hash(key,'request',p)};
 }
 async function confirm(body){
  if(!exact(body,['request','tag','secret'])||typeof body.secret!=='string'||body.secret.length>128)deny(400,'invalid_input');
  const p=body.request,keys=['nonce','from','to','version','exists','pinVersion','expiresAt','actor','session'];
  if(!exact(p,keys)||!hex(p.nonce,64)||!roleOk(p.from)||!roleOk(p.to)||p.from===p.to||!int(p.version)||![0,1].includes(p.exists)||!int(p.pinVersion)||!int(p.expiresAt)||p.expiresAt<=time()||p.expiresAt>time()+180000||!hex(p.actor,64)||!hex(p.session,64)||!await verifyTag(key,p,body.tag))deny(409,'conflict');
  const {a,c}=await context();
  if(!c||p.actor!==await actor()||p.session!==await hash(key,'session',[s.sh,s.bh])||a.role!==p.from||a.version!==p.version||a.state_exists!==p.exists||c.pin_version!==p.pinVersion)deny(409,'conflict');
  const admin=['admin','developer'].includes(p.to)?1:0,dev=p.to==='developer'?1:0,duty=admin?null:p.to==='duty'?1:0;
  const kind=pinOk(body.secret)?'pin':'master';
  const demotion=a.is_admin===1&&!admin;
  const op='DS-ROLE-'+p.nonce;
  if(await one(db,'SELECT operation_id FROM operation_audit WHERE operation_id=?',op))deny(409,'conflict');
  const verified=await rpc('verify',{kind,secret:body.secret,version:kind==='pin'?c.pin_version:1,record:kind==='pin'?c.pin:c.master,nonce:p.nonce,expiresAt:p.expiresAt});
  const ms=time(),at=Math.floor(ms/1000);if(ms>=p.expiresAt)deny(409,'conflict');
  if(!verified)await rejected(a,c,p.nonce,'role',p.to,'credential');
  if(demotion&&kind!=='master'&&!(await one(db,"SELECT EXISTS(SELECT 1 FROM members WHERE active=1 AND is_admin=1 AND member_id<>?) AS ok",s.memberBinding))?.ok)await rejected(a,c,p.nonce,'role',p.to,'last_admin');
  const st=[baseFence(db,s,at),memberFence(db,s,a),configFence(db,c),auditAbsent(db,op)];
  st.push(guard(db,'NOT EXISTS(SELECT 1 FROM app_shared_role_demotion_witness)'));
  if(demotion&&kind!=='master')st.push(guard(db,"EXISTS(SELECT 1 FROM members WHERE active=1 AND is_admin=1 AND member_id<>?)",s.memberBinding));
  const changeState=a.state_exists?q(db,'UPDATE app_shared_role_state SET role_version=role_version+1,elevated=?,duty_override=? WHERE member_id=? AND role_version=?',dev,duty,s.memberBinding,a.version):q(db,'INSERT INTO app_shared_role_state(member_id,role_version,elevated,duty_override,formal_admin) VALUES(?,1,?,?,?)',s.memberBinding,dev,duty,a.formal_admin);
  const changeAdmin=q(db,'UPDATE members SET is_admin=? WHERE member_id=? AND active=1 AND is_admin=?',admin,s.memberBinding,a.is_admin);
  // Clear a current elevated row before demotion; promote member before
  // recording an elevated row. Both changes and audit use the same batch.
  if(a.legacy_protected===1)st.push(q(db,"INSERT INTO app_shared_role_legacy_witness(member_id,role_version,pin_version,nonce,session_hash,browser_hash,expires_at,target_role,proof_kind) VALUES(?,?,?,?,?,?,?,?,?)",s.memberBinding,a.version+1,c.pin_version,p.nonce,s.sh,s.bh,Math.floor(p.expiresAt/1000),p.to,kind),changed(db));
  if(admin)st.push(changeAdmin,changed(db),changeState,changed(db));else {
   st.push(changeState,changed(db));
   if(demotion&&kind==='master')st.push(q(db,"INSERT INTO app_shared_role_demotion_witness(member_id,role_version,pin_version,nonce,session_hash,browser_hash,expires_at,target_role,proof_kind) VALUES(?,?,?,?,?,?,?,?,'master')",s.memberBinding,a.version+1,c.pin_version,p.nonce,s.sh,s.bh,Math.floor(p.expiresAt/1000),p.to),changed(db));
   st.push(changeAdmin,changed(db));
  }
  st.push(guard(db,sharedNoWitnessSql));
  st.push(memberFence(db,s,{version:a.version+1,state_exists:1,role:p.to,is_admin:admin,formal_admin:a.formal_admin,legacy_protected:a.legacy_protected}),audit(db,op,'developer.shared_role',s,at,{from:a.role,to:p.to,version:a.version+1}),changed(db));
  if(notificationEnabled&&a.is_admin===1&&!admin)st.push(...revokeAdminNotices(db,{actor:s.memberBinding,memberId:s.memberBinding,at:new Date(at*1000).toISOString(),roleOperationId:op,requestHash:await hash(key,'audit',op)}));
  await batch(db,st);return {changed:true,role:p.to};
 }
 async function readPin(){
  const {a,c}=await context();if(!c||a.role!=='developer')deny(403,'forbidden');
  const value=await unseal(c.pin_iv,c.pin_ciphertext,'shared-role:'+scope+':'+c.pin_version);
  if(!pinOk(value))deny(503,'unavailable');
  const after=await context();
  if(after.a.role!=='developer'||after.a.version!==a.version||after.c?.pin_record!==c.pin_record||after.c?.pin_ciphertext!==c.pin_ciphertext)deny(409,'conflict');
  return {current:value,version:c.pin_version};
 }
 // GEN145 approved: current developer and master reauthentication required.
 async function rotatePin(body){
  if(exact(body,['prepare'])&&body.prepare===true)return preparePin();
  if(exact(body,['reconcile']))return cancelPin(body.reconcile);
  if(!exact(body,['next','confirm','master','operationId'])||!pinOk(body.next)||body.next!==body.confirm||!masterOk(body.master)||!operationIdOk(body.operationId))deny(400,'invalid_input');
  const {a,c}=await context();if(!c||a.role!=='developer')deny(403,'forbidden');
  const op=await pinOp(body.operationId),p=await readLatest(c);
  if(!p||p.op!==op||p.state!=='pending'||p.baseVersion!==c.pin_version)deny(409,'conflict');
  // Reserve exactly one execution before any verifier call. The claim
  // is durable and remains even when the response is lost.
  const claim=claimId(op),claimAt=Math.floor(time()/1000);
  await batch(db,[baseFence(db,s,claimAt),memberFence(db,s,a),configFence(db,c),latestFence(p),auditAbsent(db,op),auditAbsent(db,claim),audit(db,claim,'developer.shared_pin_claim',s,claimAt,{version:c.pin_version}),changed(db)]);
  let finalAttempt=false;
  try{
   const nonce=random();
   if(!await rpc('verify',{kind:'master',secret:body.master,version:1,record:c.master,nonce}))await rejected(a,c,nonce,'pin_change',null,'credential');
   const v=c.pin_version+1,pin=await rpc('derive',{kind:'pin',secret:body.next,version:v});
   const encrypted=await seal(body.next,'shared-role:'+scope+':'+v);if(!sealedOk(encrypted))deny(503,'unavailable');
   const at=Math.floor(time()/1000);finalAttempt=true;
   await batch(db,[baseFence(db,s,at),memberFence(db,s,a),configFence(db,c),latestFence(p),guard(db,"EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? AND actor_member_id=? AND operation='developer.shared_pin_claim')",claim,s.memberBinding),auditAbsent(db,op),q(db,"UPDATE app_shared_role_config SET pin_version=?,pin_record=?,pin_iv=?,pin_ciphertext=? WHERE singleton_key='shared-role' AND pin_version=?",v,JSON.stringify(pin),encrypted.iv,encrypted.ciphertext,c.pin_version),changed(db),audit(db,op,'developer.shared_pin_change',s,at,{changed:true,version:v}),changed(db)]);
   return {changed:true,version:v};
  }catch(e){
   // A definite pre-commit rejection may close the reservation. An
   // uncertain final batch is never retried or declared not applied.
   if(!finalAttempt&&['credential_mismatch','pin_locked','forbidden','conflict'].includes(e?.code)){
    try{const r=await cancelPin(await recoveryId(op));if(r.pinChangeState!=='cancelled')deny(503,'result_unknown')}catch{deny(503,'result_unknown')}
    throw e;
   }
   deny(503,'result_unknown');
  }
 }
 return Object.freeze({status,setup,begin,confirm,readPin,rotatePin});
}
