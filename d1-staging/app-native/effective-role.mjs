// Effective application duty privilege. The old membership predicate remains
// the default for ordinary members and environments without the new schema.
export function effectiveDutySql(enabled=false){
 const team="EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=m.member_id AND tm.active=1 AND t.active=1)";
 return enabled?"COALESCE((SELECT p.duty_override FROM app_developer_pin_state p WHERE p.member_id=m.member_id),"+team+")=1":team;
}
