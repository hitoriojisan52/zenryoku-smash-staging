import {initialSha256State,advanceSha256State,finishSha256State} from '../d1-staging/app-native/tournament-entry-sha256-state.mjs';
import {createHash,randomBytes} from 'node:crypto';import assert from 'node:assert/strict';import {performance} from 'node:perf_hooks';
for(const n of [0,1,2,3,55,56,57,63,64,65,127,128,129,512,87380,87381,87382,262143,524288,1048576,2097152,...Array.from({length:256},(_,i)=>i*831+17)]){
 const b=randomBytes(n);let s=initialSha256State();
 for(let i=0;i<n;i+=87381){s=advanceSha256State(JSON.parse(JSON.stringify(s)),b.subarray(i,i+87381));}
 assert.equal(finishSha256State(s),createHash('sha256').update(b).digest('hex'),String(n));
}
assert.throws(()=>advanceSha256State({...initialSha256State(),n:1},new Uint8Array([1])));assert.throws(()=>advanceSha256State(initialSha256State(),new Uint8Array(87382)));
const b=randomBytes(87381),t=performance.now();for(let i=0;i<100;i++)finishSha256State(advanceSha256State(initialSha256State(),b));console.log('PASS 277 SHA-256 native cross-check vectors; warm per-chunk Node ms',(performance.now()-t)/100);
