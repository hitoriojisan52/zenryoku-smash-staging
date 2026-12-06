'use strict';
// Fixed application error codes only. Do not print arbitrary provider text.
const SAFE=new Set([
 ...['SCOPE','ORDER','D1_RESERVE','WORKER_RESERVE','DO','INVENTORY','METRIC_STATE','REUSE'].map(x=>'ISOLATED_WORKFLOW_FIRST_USE_'+x),
 ...['CONFIG','CLOCK','STALE','EXECUTION'].map(x=>'ISOLATED_WORKFLOW_READINESS_'+x),
 ...['CONFIG','CLOCK','NO_DATA','UNAVAILABLE','ACCESS_DENIED','RATE_LIMIT','HTTP','INVALID_RESPONSE','REST_RESPONSE','TARGET','D1_TRANSPORT','WORKER_TRANSPORT','STALE','EXECUTION'].map(x=>'ISOLATED_RUNTIME_AUDIT_'+x)
]);
function safeInitError(e){
 const s=typeof e?.message==='string'?e.message:'';
 return SAFE.has(s)||/^(ISOLATED_INIT_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z0-9_]+$/.test(s)?s:'ISOLATED_INIT_UNKNOWN_RECONCILE';
}
module.exports={safeInitError};