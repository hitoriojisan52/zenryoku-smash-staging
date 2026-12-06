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

// Server-only candidate runtime checks shared by the outer and LINE paths.
// The actual deployment/retirement/quota gate is separate; no flags set here.
export function sharedRuntimeBindingValid(env){
 return env?.APP_NATIVE_SHARED_ROLE_ENABLED==='true'&&env.APP_NATIVE_LIFF_ENABLED==='true'&&/^\d{5,20}$/.test(env.LINE_LOGIN_CHANNEL_ID||'')&&/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(env.APP_NATIVE_LIFF_ID||'')&&env.APP_NATIVE_LIFF_ID.startsWith(env.LINE_LOGIN_CHANNEL_ID+'-')&&['APP_NATIVE_DEVELOPER_ENABLED','APP_NATIVE_DEVELOPER_PIN_ENABLED','APP_NATIVE_DEVELOPER_MASTER_ENABLED'].every(k=>env[k]===undefined)&&/^[a-f0-9]{64}$/i.test(env.APP_NATIVE_AUTH_KEY_HEX||'')&&/^[a-f0-9]{64}$/.test(env.SHARED_ROLE_SERVICE_KEY||'')&&env.SHARED_ROLE_SERVICE_KEY!==env.APP_NATIVE_AUTH_KEY_HEX.toLowerCase()&&/^[a-z0-9][a-z0-9-]{2,63}$/.test(env.SHARED_CREDENTIAL_SCOPE||'')&&typeof env.SHARED_CREDENTIAL_OBJECT?.idFromName==='function'&&typeof env.SHARED_CREDENTIAL_OBJECT?.get==='function'&&typeof env.APP_NATIVE_BFF_DB?.prepare==='function'&&typeof env.APP_NATIVE_BFF_DB?.batch==='function';
}
export function sharedRuntimeDb(env){
 const raw=env.APP_NATIVE_BFF_DB;
 return env.APP_NATIVE_SHARED_ROLE_ENABLED==='true'?{sharedAuthorityEnabled:true,prepare:sql=>raw.prepare(sql),batch:ss=>raw.batch(ss)}:raw;
}
export async function sharedRuntimeReady(env){
 return sharedRuntimeBindingValid(env)&&(await env.APP_NATIVE_BFF_DB.prepare('SELECT '+sharedAuthorityReadySql+' AS ok').first())?.ok===1;
}
