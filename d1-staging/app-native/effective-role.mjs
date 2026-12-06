// Effective application duty privilege. The old membership predicate remains
// the default for ordinary members and environments without the new schema.
export function effectiveDutySql(enabled=false){
 const team="EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=m.member_id AND tm.active=1 AND t.active=1)";
 if(enabled==='shared')return "("+sharedAuthorityReadySql+" AND COALESCE((SELECT r.duty_override FROM app_shared_role_state r WHERE r.member_id=m.member_id),"+team+")=1)";
 return enabled===true?"COALESCE((SELECT p.duty_override FROM app_developer_pin_state p WHERE p.member_id=m.member_id),"+team+")=1":team;
}

// Trusted server-side adapter capability, never a request option. Shared mode
// remains unbound in the deployed runtime until every consumer is migrated.
// The retirement marker is only accepted after the original legacy rows have
// been frozen and each existing account has a newer, retained shared state.
export const sharedLegacyReadySql="((NOT EXISTS(SELECT 1 FROM app_developer_accounts) AND NOT EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)) OR EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement z WHERE z.singleton_key='legacy-retirement' AND z.account_count=(SELECT COUNT(*) FROM app_developer_accounts) AND NOT EXISTS(SELECT 1 FROM app_developer_accounts d LEFT JOIN app_shared_role_state r USING(member_id) WHERE r.member_id IS NULL OR r.role_version<=d.role_version)))";
export const sharedNoWitnessSql="NOT EXISTS(SELECT 1 FROM app_shared_role_demotion_witness) AND NOT EXISTS(SELECT 1 FROM app_shared_role_legacy_witness)";
export const sharedAuthorityReadySql="EXISTS(SELECT 1 FROM app_shared_role_config WHERE singleton_key='shared-role') AND "+sharedLegacyReadySql+" AND "+sharedNoWitnessSql;
export const effectiveDutySqlForDb=db=>effectiveDutySql(db?.sharedAuthorityEnabled===true?'shared':db?.pinAuthorityEnabled===true);
export function sharedDeveloperSql(db){
 return db?.sharedAuthorityEnabled===true?"(m.active=1 AND m.is_admin=1 AND "+sharedAuthorityReadySql+" AND EXISTS(SELECT 1 FROM app_shared_role_state r WHERE r.member_id=m.member_id AND r.elevated=1))":null;
}

// Formal appointment is independent of a temporary self-role switch.
// All predicates use the existing member alias m.
export const legacyFormalAdminSql="(m.is_admin=1 AND NOT EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id) OR EXISTS(SELECT 1 FROM app_smash_formal_developer_admin f JOIN app_developer_accounts d ON d.member_id=f.member_id WHERE f.member_id=m.member_id))";
export const legacyManagedUrOwnerSql="(m.is_admin=1 OR EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id))";
export const formalAdminSqlForDb=db=>db?.sharedAuthorityEnabled===true?"("+sharedAuthorityReadySql+" AND COALESCE((SELECT r.formal_admin FROM app_shared_role_state r WHERE r.member_id=m.member_id),m.is_admin)=1)":legacyFormalAdminSql;
// Keep pre-existing legacy managed-card eligibility separate from formal UR
// pool qualification. Temporary elevation of a newly registered member alone
// still does not qualify that member.
export const managedUrOwnerSqlForDb=db=>db?.sharedAuthorityEnabled===true?"("+sharedAuthorityReadySql+" AND (COALESCE((SELECT r.formal_admin FROM app_shared_role_state r WHERE r.member_id=m.member_id),m.is_admin)=1 OR EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id)))":legacyManagedUrOwnerSql;
export const protectedRoleSqlForDb=db=>db?.sharedAuthorityEnabled===true?"(EXISTS(SELECT 1 FROM app_shared_role_state r WHERE r.member_id=m.member_id AND r.elevated=1) OR EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id))":"EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id)";

// SQL is constructed from a trusted server adapter only. No client mode input.
export function developerSubjectSqlForDb(db,legacy){const p=sharedDeveloperSql(db);return p?"EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.line_user_id=? AND "+p+")":legacy;}
