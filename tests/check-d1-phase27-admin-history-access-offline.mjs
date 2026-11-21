import assert from 'node:assert/strict';
import {
  PHASE27_HISTORY_POLICY as p,
  planAdminHistoryRead as plan,
} from '../d1-staging/analysis/phase27-admin-history-access-offline.mjs';

assert.deepEqual(p.approvedReaders,['admin']);
assert.equal(p.blockDutyAndMember,true);
assert.equal(p.recheckOnEveryRead,true);
for(const k of ['realGoogleCopyAllowed','realD1WriteAllowed',
  'historyApiPublicationAllowed','productionDeploymentAllowed',
  'retentionAndErasurePolicyApproved']) assert.equal(p[k],false);

const request={operation:'preview-history-read',snapshotId:'SYNTHETIC-SAMPLE_01',page:1};
const verifiedCaller={providerTokenVerified:true,serverResolved:true,
  memberId:'MEMBER-FICTIONAL-A01'};
const admin={memberId:'MEMBER-FICTIONAL-A01',active:true,isAdmin:true,
  serverSource:'live-member-master'};
const current=[admin];
const allow=plan({request,verifiedCaller,freshMembers:current});
assert.equal(allow.granted,true);
assert.equal(allow.data,null);
assert.equal(allow.liveApiEnabled,false);
assert.equal(allow.mustWritePrivateAuditBeforeReturningData,true);
assert.equal(allow.auditEvent.action,'history.read');
assert.equal(allow.auditEvent.actorMemberId,'MEMBER-FICTIONAL-A01');
assert.equal(allow.auditEvent.result,'allowed');
assert.deepEqual(Object.keys(allow.auditEvent).sort(),
  ['action','actorMemberId','reasonCode','result','snapshotId']);
assert(!/example.invalid|mail|memo|ip|token|lineUserId/.test(JSON.stringify(allow.auditEvent)));
assert(Object.isFrozen(allow.auditEvent));

function denied(description, options){
  const result=plan(options);
  assert.equal(result.granted,false,description);
  assert.equal(result.responseCode,'HISTORY_READ_FORBIDDEN',description);
  assert.equal(result.data,null,description);
  assert.equal(result.auditEvent.result,'denied',description);
  assert.equal(result.auditEvent.reasonCode,'NOT_AUTHORIZED',description);
}
denied('no credentials',{request,verifiedCaller:null,freshMembers:current});
denied('invalid token',{request,verifiedCaller:{...verifiedCaller,providerTokenVerified:false},freshMembers:current});
denied('caller not from server',{request,verifiedCaller:{...verifiedCaller,serverResolved:false},freshMembers:current});
denied('empty current master',{request,verifiedCaller,freshMembers:[]});
denied('member deactivated',{request,verifiedCaller,freshMembers:[{...admin,active:false}]});
denied('admin role revoked',{request,verifiedCaller,freshMembers:[{...admin,isAdmin:false}]});
denied('duplicate master entry',{request,verifiedCaller,freshMembers:[admin,admin]});
denied('untrusted master',{request,verifiedCaller,freshMembers:[{...admin,serverSource:'browser-cache'}]});
denied('different member',{request,verifiedCaller,freshMembers:[{...admin,memberId:'MEMBER-FICTIONAL-B02'}]});
denied('malicious query role',{request:{...request,role:'admin'},verifiedCaller,freshMembers:current});
denied('malicious query memberId',{request:{...request,memberId:'MEMBER-FICTIONAL-A01'},verifiedCaller,freshMembers:current});
denied('unknown operation',{request:{...request,operation:'delete'},verifiedCaller,freshMembers:current});
denied('real snapshot id',{request:{...request,snapshotId:'REAL-ID'},verifiedCaller,freshMembers:current});
denied('unsupported page',{request:{...request,page:999999},verifiedCaller,freshMembers:current});
denied('bad page',{request:{...request,page:'1'},verifiedCaller,freshMembers:current});
denied('missing snapshot',{request:{operation:'preview-history-read',page:1},verifiedCaller,freshMembers:current});

// Each next page must check an independently refreshed member record.
// No reusable access token or prior admin result is accepted.
const secondPage={...request,page:2};
assert.equal(plan({request:secondPage,verifiedCaller,freshMembers:current}).granted,true);
denied('demotion immediately stops following pages',
  {request:secondPage,verifiedCaller,freshMembers:[{...admin,isAdmin:false}]});
denied('withdrawal immediately stops following pages',
  {request:secondPage,verifiedCaller,freshMembers:[{...admin,active:false}]});
console.log('PHASE27_ADMIN_ONLY_PASS: current verified admin only; role downgrade, withdrawal, duplicate master and spoofed queries fail closed; audit metadata has no form PII');
