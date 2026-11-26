/** Atomic notification revocation when an administrator loses authority.
 * The caller includes these statements in the same guarded role-change batch.
 * No schema dependency beyond the existing operation audit. Each OFF advances
 * its own version, invalidating stale ON requests even after re-promotion.
 */
export function revokeAdminNotices(db,{actor,memberId,at,roleOperationId,requestHash}){
 return [['adminApplication','application'],['adminVisitor','visitor']].map(([kind,scope])=>{
  const target='notifications:admin:'+scope+':'+memberId,operationId='NROLE-'+crypto.randomUUID();
  return db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) SELECT ?,'notification.setting',?,?,?,json_object('requestHash',?,'roleOperationId',?,'response',json_object('operationId',?,'kind',?,'memberId',?,'enabled',json('false'),'version',COUNT(*)+1)) FROM operation_audit WHERE operation='notification.setting' AND target_id=?").bind(operationId,actor,at,target,requestHash,roleOperationId,operationId,kind,memberId,target);
 });
}
