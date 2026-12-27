/** #1267: durable, additive transition. Deploying code alone never changes
 * the formula. Each migration receipt and its bonus are atomic. The final
 * receipt switches all remaining accounts only after residual verification.
 * These immutable receipts must be recognized by every recovery candidate. */
export const bonusV3GlobalId='SMASH-PRACTICE-BONUS-V3';
export const bonusV3MemberPrefix='SMASH-PRACTICE-BONUS-V3:';
export const bonusV3GlobalSql="EXISTS(SELECT 1 FROM app_smash_admin_operations r WHERE r.operation_id='SMASH-PRACTICE-BONUS-V3' AND r.kind='practiceBonusV3' AND json_extract(r.response_json,'$.action')='practiceBonusV3' AND json_extract(r.response_json,'$.bonusEvery')=3 AND json_type(r.after_json,'$.detail.excludedResiduals')='array')";
export const bonusV3MemberSql=member=>"EXISTS(SELECT 1 FROM app_smash_admin_operations r WHERE r.operation_id='SMASH-PRACTICE-BONUS-V3:'||"+member+" AND r.kind='practiceBonusV3Member' AND json_extract(r.after_json,'$.detail.memberId')="+member+" AND json_extract(r.response_json,'$.action')='practiceBonusV3Member' AND json_extract(r.response_json,'$.bonusEvery')=3 AND EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.operation_id=r.operation_id AND j.member_id="+member+" AND j.kind='practice_bonus_adjust' AND j.source_id='SMASH-PRACTICE-BONUS' AND j.delta=json_extract(r.after_json,'$.detail.amount') AND j.delta>0 AND j.at_raw=r.at_raw))";
export const practiceBonusEverySql=member=>"(CASE WHEN EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE operation_id='SMASH-PRACTICE-BONUS-V3') AND NOT "+bonusV3GlobalSql+" OR EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE operation_id='SMASH-PRACTICE-BONUS-V3:'||"+member+") AND NOT "+bonusV3MemberSql(member)+" THEN json_extract('SMASH_BONUS_RULE_INVALID','$.ok') WHEN "+bonusV3GlobalSql+" OR "+bonusV3MemberSql(member)+" THEN 3 ELSE 5 END)";
export function practiceBonusDifference(netPractice,netBonus){
 if(!Number.isSafeInteger(netPractice)||netPractice<0||netPractice%3||!Number.isSafeInteger(netBonus)||netBonus<0||netBonus%3)throw Error('BONUS_HISTORY_INVALID');
 const target=3*Math.floor(netPractice/9);
 if(netBonus>target)throw Error('BONUS_HISTORY_EXCEEDS_TARGET');
 return target-netBonus;
}
