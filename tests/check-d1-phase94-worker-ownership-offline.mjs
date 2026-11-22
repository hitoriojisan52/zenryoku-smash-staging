import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {planOfflineWorkerLifecycle,checkOfflineCleanupClaim} from
 '../d1-staging/phase94/worker-ownership-offline.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const originals=[
 {name:'zenryoku-smash-staging-d1',id:'11111111-1111-4111-8111-111111111111'},
 {name:'zenryoku-smash-d1-atomic-fixture-stage',id:'22222222-2222-4222-8222-222222222222'}
];
const safeSurface={bindings:[],routes:[],customDomains:[],secrets:[],schedules:[]};
const fixed='zenryoku-smash-p94-native-cron-fixture-stage';
const base={
 repository:'hitoriojisan52/zenryoku-smash-staging',
 eventName:'push',ref:'refs/heads/main',environment:'d1-staging',
 runId:'45083044722',mode:'PRECREATED_INDIVIDUAL_ADMIN',
 workersBefore:['zenryoku-smash-staging-api',fixed,'zenryoku-smash-p45-native-fixture-stage'],
 originalD1Before:originals,candidateWorkerSurface:safeSurface
};
const preview=planOfflineWorkerLifecycle(base);
assert.equal(preview.status,'OFFLINE_PREVIEW_ONLY_NOT_AUTHORIZED_TO_DEPLOY');
assert.equal(preview.workerName,fixed);
assert.equal(preview.requiresSeparateSecretApproval,true);
assert.equal(preview.realWorkerCronNativeTested,false);
assert(Object.isFrozen(preview));
assert.deepEqual(preview.expectedPostWorkers,
 ['zenryoku-smash-p45-native-fixture-stage','zenryoku-smash-staging-api']);
const cleanup={
 workersAfter:['zenryoku-smash-staging-api','zenryoku-smash-p45-native-fixture-stage'],
 d1After:[...originals],remainingCronTargets:[],remainingBindings:[],
 remainingSecrets:[],deletedWorkerName:fixed,
 deletedD1Names:[...preview.disposableD1Names],
 originalReadOnlySnapshotUnchanged:true
};
const shape=checkOfflineCleanupClaim(preview,cleanup);
assert.equal(shape.status,'SYNTHETIC_CLEANUP_CLAIM_VALID_SHAPE_ONLY');
assert.equal(shape.realCloudflareVerified,false);
function denied(fn,re){assert.throws(fn,re);}
function invalid(delta,re){denied(()=>planOfflineWorkerLifecycle({...base,...delta}),re);}
invalid({repository:'another/repository'},/TRUSTED_GITHUB_CONTEXT_REQUIRED/);
invalid({eventName:'pull_request'},/TRUSTED_GITHUB_CONTEXT_REQUIRED/);
invalid({ref:'refs/heads/staging'},/TRUSTED_GITHUB_CONTEXT_REQUIRED/);
invalid({environment:'production'},/TRUSTED_GITHUB_CONTEXT_REQUIRED/);
invalid({runId:'../../../victim'},/RUN_ID_REQUIRED/);
invalid({runId:'0000000000'},/RUN_ID_REQUIRED/);
invalid({mode:'OTHER'},/MODE_NOT_ALLOWED/);
invalid({workersBefore:['zenryoku-smash-staging-api']},/PRECREATED_WORKER_MISSING/);
invalid({workersBefore:[fixed,fixed]},/BEFORE_WORKERS_DUPLICATE/);
invalid({candidateWorkerSurface:{...safeSurface,secrets:['TOKEN']}},
 /WORKER_SECRETS_NOT_EMPTY/);
invalid({candidateWorkerSurface:{...safeSurface,routes:['example.org/*']}},
 /WORKER_ROUTES_NOT_EMPTY/);
invalid({candidateWorkerSurface:{...safeSurface,schedules:['* * * * *']}},
 /WORKER_SCHEDULES_NOT_EMPTY/);
invalid({candidateWorkerSurface:{...safeSurface,bindings:['OLD_D1']}},
 /WORKER_BINDINGS_NOT_EMPTY/);
invalid({originalD1Before:[originals[0],originals[0]]},
 /BEFORE_D1_ORIGINAL_NAME_MISMATCH/);
invalid({originalD1Before:[originals[0],{...originals[1],id:originals[0].id}]},
 /BEFORE_D1_ID_INVALID/);
invalid({originalD1Before:[originals[0],{name:'real-business',id:originals[1].id}]},
 /BEFORE_D1_ORIGINAL_NAME_MISMATCH/);
denied(()=>planOfflineWorkerLifecycle({...base,apiToken:'secret'}),
 /INPUT_KEYS_INVALID/);
const product={...base,mode:'RUN_ID_PRODUCT_ADMIN',
 candidateWorkerSurface:null,
 workersBefore:['zenryoku-smash-staging-api','zenryoku-smash-p45-native-fixture-stage']};
const productPreview=planOfflineWorkerLifecycle(product);
assert.equal(productPreview.workerName,'zenryoku-smash-p94-45083044722-cron');
assert.equal(productPreview.requiresSeparateSecretApproval,true);
invalid({mode:'RUN_ID_PRODUCT_ADMIN',candidateWorkerSurface:null,
 workersBefore:[...base.workersBefore,'zenryoku-smash-p94-45083044722-cron']},
 /NEW_WORKER_COLLISION/);
invalid({mode:'RUN_ID_PRODUCT_ADMIN',candidateWorkerSurface:safeSurface},
 /NONEXISTENT_WORKER_SURFACE_MUST_BE_NULL/);
function badEvidence(delta,re){
 denied(()=>checkOfflineCleanupClaim(preview,{...cleanup,...delta}),re);
}
badEvidence({workersAfter:[...cleanup.workersAfter,fixed]},
 /WORKER_RESIDUE_OR_BASELINE_CHANGED/);
badEvidence({workersAfter:['zenryoku-smash-staging-api']},
 /WORKER_RESIDUE_OR_BASELINE_CHANGED/);
badEvidence({d1After:[originals[0],{...originals[1],id:'33333333-3333-4333-8333-333333333333'}]},
 /D1_RESIDUE_OR_ORIGINAL_CHANGED/);
badEvidence({d1After:[originals[0]]},/AFTER_D1_TWO_DATABASES_REQUIRED/);
badEvidence({remainingCronTargets:[fixed]},/RESOURCE_REFERENCES_REMAIN/);
badEvidence({remainingBindings:['P93_EPHEMERAL_DB']},/RESOURCE_REFERENCES_REMAIN/);
badEvidence({remainingSecrets:['count=1']},/RESOURCE_REFERENCES_REMAIN/);
badEvidence({deletedWorkerName:'zenryoku-smash-staging-api'},
 /DELETED_WORKER_OWNERSHIP_MISMATCH/);
badEvidence({deletedD1Names:[preview.disposableD1Names[0]]},
 /DELETED_D1_OWNERSHIP_MISMATCH/);
badEvidence({originalReadOnlySnapshotUnchanged:false},
 /ORIGINAL_SNAPSHOT_NOT_PROVEN/);
denied(()=>checkOfflineCleanupClaim(preview,{...cleanup,token:'secret'}),
 /EVIDENCE_KEYS_INVALID/);
// Explicitly no network/action implementation; real Cron cannot be claimed from mock data.
const source=fs.readFileSync(path.join(root,
 'd1-staging/phase94/worker-ownership-offline.mjs'),'utf8');
for(const forbidden of ['process.env','GAS_WEB_APP_URL','LINE_LOGIN_CHANNEL_ID',
 'wrangler deploy','api.cloudflare.com','/workers/scripts/','D1_PHASE45_SCOPED_WORKER_TOKEN'])
 assert(!source.includes(forbidden),'unexpected remote/business connection '+forbidden);
const map=JSON.parse(fs.readFileSync(path.join(root,
 'd1-staging/phase38/api-domain-map.json'),'utf8'));
assert.equal(map.routes.length,47);
assert(map.routes.every(x=>x.routing==='GAS_ONLY'&&x.cutoverApproved===false));
console.log('PHASE94_OFFLINE_NEW_WORKER_OWNERSHIP_MODES_PASS');
console.log('PHASE94_ORIGINAL_D1_AND_WORKER_IMMUTABLE_INVENTORY_CLAIM_SHAPE_PASS');
console.log('PHASE94_NO_TOKEN_NO_REAL_WORKER_NO_CRON_NO_DEPLOY_PASS');
