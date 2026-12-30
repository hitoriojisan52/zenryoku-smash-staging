'use strict';
const assert=require('node:assert/strict'),p=require('../scripts/t01-transfer-plan.cjs'),f=require('../scripts/t01-stage-load-evidence.cjs').fixture(),id='t01-fiction-abcdefghijkl',year=2027;
const scope={fixtureId:id,year};
const q=p.fixedPlan(scope,f);
assert.equal(q.requiresActualSplitProof,true);assert.equal(q.split,null);assert.equal(q.calls,414);assert.ok(q.maxBody<=120000);assert.equal(q.transferBytes,9438208);
const all=[...q.seeds,...q.actions,...q.race];assert.equal(q.actions.filter(x=>x.negative).length,3);
for(const x of all){
 if(x.negative){assert.equal(x.negative.route,'upload-begin');assert.equal(x.negative.expected,400);assert.equal(x.prepare.length,0);assert.equal(x.final,null);}
 if(x.prepare?.length){assert.equal(x.prepare[0].route,'upload-begin');assert.equal(x.final.body.uploadId,x.final.body.operationId);assert.ok(!JSON.stringify(x.final.body).includes('fileBase64'));
  const chunk=x.prepare.filter(s=>s.route==='upload-chunk'),verify=x.prepare.filter(s=>s.route==='upload-verify');assert.equal(chunk.length,verify.length);
  for(const v of verify){const c=chunk.find(c=>c.body.fileNo===v.body.fileNo&&c.body.chunkNo===v.body.chunkNo);assert.equal(v.digest,c.digest);}
 }
 if(x.read){assert.equal(x.read[0].route,'document-manifest');assert.equal(x.read.length,x.read[0].chunkCount+1);}
}
const solved=p.fixedPlan({...scope,splitProof:{tournamentId:id+'-split',fictional:true,splitCount:2,originalVersion:1,registrationVersion:1,originalHash:f.manifest.xl,snapshotHash:'f'.repeat(64)}},f);assert.equal(solved.requiresActualSplitProof,false);assert.equal(solved.split.length,3);assert.equal(solved.split[2].negative.expected,400);
assert.throws(()=>p.fixedPlan({...scope,splitProof:{tournamentId:'wrong',fictional:true}},f));
console.log('PASS fixed isolated plan: 414 calls bound including exact auth, full transfer, positive/negative/role/race, no execution without actual split witness');
