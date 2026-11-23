/**
 * Phase114 SYNTHETIC ONLY: prepare/bind-compatible D1 batch SQL plan.
 * NO env.DB, HTTP, Wrangler, real D1 or actual credentials.
 * Inputs represent preauthenticated, SERVER-validated fictional fixture data.
 * receipt/seal MACs are PRECOMPUTED; this is NOT a signer.
 * The changes() CHECK is only a hypothesis pending new D1 native approval.
 */
const HASH=/^[0-9a-f]{64}$/;
const ID=/^[A-Za-z0-9_-]{12,80}$/;
const KEYS=[
 'operation','operationId','expectedGeneration','subjectHash','actorKey',
 'sessionHash','browserHash','csrfHash','now','roleEpoch','nextRoleEpoch',
 'receiptMac','sealMac','intentKeyId','auditKeyId','openingDate','amountYen',
 'previousAdminOperationId','previousAdminReceiptMac','previousAdminSealMac',
 'previousAdminIntentKeyId','previousAdminAuditKeyId'
];

function validDate(s) {
  const [y,m,d]=s.split('-').map(Number);
  if(y<1||y>9999||m<1||m>12||d<1)return false;
  const leap=(y%4===0&&y%100!==0)||y%400===0;
  return d<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
}

export function planSyntheticBatch(input) {
  if(!input || typeof input!=='object' || Array.isArray(input) ||
     Object.keys(input).some(k=>!KEYS.includes(k)))throw Error('SYN_P114_INPUT_NO_GO');
  const stage=input.operation==='setup.admin'?0:input.operation==='setup.opening'?1:-1;
  if(stage<0 || input.expectedGeneration!==stage ||
     !ID.test(input.operationId)||!ID.test(input.actorKey)||
     !ID.test(input.roleEpoch)||!ID.test(input.intentKeyId)||
     !ID.test(input.auditKeyId)||
     ![input.subjectHash,input.sessionHash,input.browserHash,input.csrfHash,
       input.receiptMac,input.sealMac].every(x=>HASH.test(x)) ||
     !Number.isSafeInteger(input.now)||input.now<=0)
    throw Error('SYN_P114_INPUT_NO_GO');
  if(stage===0) {
    if(!ID.test(input.nextRoleEpoch)||input.nextRoleEpoch===input.roleEpoch ||
       ['openingDate','amountYen','previousAdminOperationId',
        'previousAdminReceiptMac','previousAdminSealMac',
        'previousAdminIntentKeyId','previousAdminAuditKeyId'].some(k=>k in input))
      throw Error('SYN_P114_ADMIN_NO_GO');
  } else {
    if('nextRoleEpoch' in input || !ID.test(input.previousAdminOperationId)||
       input.previousAdminOperationId===input.operationId||
       !HASH.test(input.previousAdminReceiptMac)||
       !HASH.test(input.previousAdminSealMac)||
       !ID.test(input.previousAdminIntentKeyId)||
       !ID.test(input.previousAdminAuditKeyId)||
       typeof input.openingDate!=='string'||
       !/^\d{4}-\d{2}-\d{2}$/.test(input.openingDate)||
       !Number.isSafeInteger(input.amountYen)||input.amountYen<0||
       !validDate(input.openingDate))throw Error('SYN_P114_OPENING_NO_GO');
  }
  const role=stage===0?'bootstrap':'admin';
  const currentState=stage===0?'uninitialized':'admin_ready';
  const nextState=stage===0?'admin_ready':'ready';
  const plan=[];
  const add=(tag,sql,...params)=>plan.push({tag,sql,params});
  // Only the PREV receipt/seal exact values can be checked INSIDE SQL.
  // Authenticating those HMACs remains an external trusted-preflight GAP.
  const adminEvidence=[
    'AND EXISTS ( SELECT 1 FROM p108_setup_operations o',
    'JOIN p109_write_receipts r ON r.operation_id=o.operation_id',
    'JOIN p112_receipt_seals seal ON seal.operation_id=r.operation_id',
    'JOIN p109_admin_witness a ON a.operation_id=o.operation_id',
    "WHERE o.operation_id=? AND o.operation='setup.admin'",
    "AND o.result='committed' AND o.expected_generation=0",
    'AND o.owner_subject_hash=? AND o.owner_actor_key=?',
    'AND r.intent_hmac=? AND r.resulting_generation=1',
    'AND seal.seal_hmac=? AND seal.intent_key_id=? AND seal.audit_key_id=?',
    'AND a.singleton=1 AND a.owner_subject_hash=? AND a.owner_actor_key=? )'
  ].join(' ');
  const stateSql=[
    'UPDATE p108_setup SET state=?,generation=?,revision=revision+1',
    'WHERE singleton=1 AND state=? AND generation=? AND revision=?',
    'AND EXISTS ( SELECT 1 FROM p108_sessions s',
    'JOIN p108_grants g ON g.subject_hash=s.subject_hash AND g.actor_key=s.actor_key',
    'JOIN p108_registry_witness w ON w.owner_subject_hash=g.subject_hash',
    'AND w.owner_actor_key=g.actor_key',
    'WHERE s.session_hash=? AND s.browser_hash=? AND s.csrf_hash=?',
    'AND s.expires_at>? AND s.revoked_at IS NULL',
    'AND g.subject_hash=? AND g.actor_key=? AND g.active=1',
    'AND g.role=? AND g.role_epoch=? AND w.history_complete=1',
    'AND w.setup_revision=? AND w.authority_epoch=g.role_epoch )',
    stage===1?adminEvidence:''
  ].join(' ');
  const params=[nextState,stage+1,currentState,stage,stage+1,
    input.sessionHash,input.browserHash,input.csrfHash,input.now,
    input.subjectHash,input.actorKey,role,input.roleEpoch,stage+1];
  if(stage===1)params.push(
    input.previousAdminOperationId,input.subjectHash,input.actorKey,
    input.previousAdminReceiptMac,input.previousAdminSealMac,
    input.previousAdminIntentKeyId,input.previousAdminAuditKeyId,
    input.subjectHash,input.actorKey
  );
  add('state',stateSql,...params);
  add('barrier_state',
      "INSERT INTO p114_cas_barriers VALUES(?,'state',changes())",input.operationId);
  add('operation',
      "INSERT INTO p108_setup_operations VALUES(?,?,?,?,?,'committed')",
      input.operationId,input.subjectHash,input.actorKey,input.operation,stage);
  add('receipt',
      'INSERT INTO p109_write_receipts VALUES(?,?,?,?,?,?,?)',
      input.operationId,input.subjectHash,input.actorKey,input.operation,
      input.receiptMac,stage,stage+1);
  if(stage===0){
    add('admin_witness',
        'INSERT INTO p109_admin_witness VALUES(1,?,?,?)',
        input.subjectHash,input.actorKey,input.operationId);
    add('grant',
        "UPDATE p108_grants SET role='admin',role_epoch=? WHERE subject_hash=? AND actor_key=? AND active=1 AND role='bootstrap' AND role_epoch=?",
        input.nextRoleEpoch,input.subjectHash,input.actorKey,input.roleEpoch);
    add('barrier_grant',
        "INSERT INTO p114_cas_barriers VALUES(?,'grant',changes())",input.operationId);
    add('session',
        'UPDATE p108_sessions SET revoked_at=? WHERE session_hash=? AND subject_hash=? AND actor_key=? AND revoked_at IS NULL AND expires_at>?',
        input.now,input.sessionHash,input.subjectHash,input.actorKey,input.now);
    add('barrier_session',
        "INSERT INTO p114_cas_barriers VALUES(?,'session',changes())",input.operationId);
  } else {
    add('opening_witness',
        'INSERT INTO p109_opening_witness VALUES(1,?,?,?)',
        input.openingDate,input.amountYen,input.operationId);
  }
  add('registry',
      'UPDATE p108_registry_witness SET setup_revision=?,authority_epoch=?,history_complete=1 WHERE owner_subject_hash=? AND owner_actor_key=? AND setup_revision=? AND authority_epoch=? AND history_complete=1',
      stage+2,stage===0?input.nextRoleEpoch:input.roleEpoch,
      input.subjectHash,input.actorKey,stage+1,input.roleEpoch);
  add('barrier_registry',
      "INSERT INTO p114_cas_barriers VALUES(?,'registry',changes())",
      input.operationId);
  add('seal',
      'INSERT INTO p112_receipt_seals VALUES(?,?,?,?)',
      input.operationId,input.intentKeyId,input.auditKeyId,input.sealMac);
  return plan;
}
if(process.argv[1] && process.argv[1].endsWith('d1-batch-contract-offline.mjs')){
  const {readFileSync}=await import('node:fs');
  try{
    process.stdout.write(JSON.stringify({
      plan:planSyntheticBatch(JSON.parse(readFileSync(0,'utf8')))
    })+'\n');
  }catch{
    process.stderr.write('SYN_P114_PLAN_REJECTED\n');
    process.exitCode=2;
  }
}
