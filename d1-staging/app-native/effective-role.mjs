// Effective application duty privilege. The old membership predicate remains
// the default for ordinary members and environments without the new schema.
export function effectiveDutySql(enabled=false){
 const team="EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=m.member_id AND tm.active=1 AND t.active=1)";
 if(enabled==='shared')return "COALESCE((SELECT r.duty_override FROM app_shared_role_state r WHERE r.member_id=m.member_id AND "+sharedAuthorityReadySql+"),"+team+")=1";
 return enabled===true?"COALESCE((SELECT p.duty_override FROM app_developer_pin_state p WHERE p.member_id=m.member_id),"+team+")=1":team;
}

// Trusted server-side adapter capability, never a request option. Shared mode
// remains unbound in the deployed runtime until every consumer is migrated.
export const sharedAuthorityReadySql="EXISTS(SELECT 1 FROM app_shared_role_config WHERE singleton_key='shared-role') AND NOT EXISTS(SELECT 1 FROM app_developer_accounts) AND NOT EXISTS(SELECT 1 FROM app_shared_role_demotion_witness)";
export const effectiveDutySqlForDb=db=>effectiveDutySql(db?.sharedAuthorityEnabled===true?'shared':db?.pinAuthorityEnabled===true);
export function sharedDeveloperSql(db){
 return db?.sharedAuthorityEnabled===true?"(m.active=1 AND m.is_admin=1 AND "+sharedAuthorityReadySql+" AND EXISTS(SELECT 1 FROM app_shared_role_state r WHERE r.member_id=m.member_id AND r.elevated=1))":null;
}
