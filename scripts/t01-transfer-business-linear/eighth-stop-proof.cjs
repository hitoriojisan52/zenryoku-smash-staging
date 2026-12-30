'use strict';
// Retained eighth isolated version and its independently reconciled four seed rows.
const crypto=require('node:crypto'),seven=require('../t01-transfer-business-diagnostic/seventh-stop-proof.cjs'),p=require('../t01-transfer-business-diagnostic/t01-transfer-cold-provider.cjs'),seed=require('../t01-transfer-business-diagnostic/seed-session.cjs'),d=require('../t01-transfer-seed-diagnose/proof.cjs'),first=require('../t01-transfer-retained/old-stop-proof.cjs'),h=require('../t01-provider-execution.cjs'),second=require('../t01-transfer-history/second-stop-proof.cjs');
const EIGHT=Object.freeze({...d.F,bundle:p.PINNED_BUNDLE,workflow:d.F.workflowId}),READ=Object.freeze({main:'5e7acc8028eacbe0256e500e99d4538addce2c98',run:52859864171,offline:163638329709,job:163638477037,permit:8237647390,workflow:474991291});
const prior=Object.freeze([...seven.prior,{version:EIGHT.version,deployment:EIGHT.deployment}]),window=d.window,fail=x=>{throw Error('T01_EIGHT_PROOF_'+x)},sha=x=>crypto.createHash('sha256').update(x).digest('hex'),hex=x=>/^[a-f0-9]{64}$/.test(x??'');
function readLog(log){
 const es=log.split(/\r?\n/).map(x=>/^(\S+) T01_SEED_DIAG (.*)$/.exec(x)).filter(Boolean).map(x=>({t:Date.parse(x[1]),v:JSON.parse(x[2])}));
 if(es.length!==2||es[0].t!==Date.parse('2026-12-30T23:13:39.709Z')||es[1].t!==Date.parse('2026-12-30T23:13:46.114Z')||JSON.stringify(es[0].v)!==JSON.stringify({phase:'SEED_STOP_PROVEN',run:EIGHT.run,previousRequestResend:false}))fail('READ_LOG');
 const r=es[1].v;if(JSON.stringify(r)!==JSON.stringify({phase:'SEED_READ_RESULT',canaryCount:1,appRequests:0,version:EIGHT.version,outcome:'EXACT_FOUR_COMMITTED',newLogicalRows:4,oldAuthRows:5,oldUploadRows:2,oldWitnessMatch:true,seedWitnessMatch:true,oldAuthUploadPreserved:true,fixedBusinessCountsMatch:true,noReplay:true,releaseGatePassed:false,rowsRead:923,rowsWritten:0,versionWrites:0,retryAllowed:false}))fail('READ_RESULT');return true;
}
const rowsPlan=Object.freeze([...seven.rowsPlan,...d.sql.slice(-4)]),counts=Object.freeze(Object.fromEntries(Object.entries(seven.counts).map(([k,v])=>[k,v+(seed.keys.includes(k)?1:0)])));
function seedWitness(rows,actual){
 if(!Array.isArray(rows)||rows.length!==4||rows.some(r=>r?.length!==1))fail('SEED_ROWS');
 const r=Object.fromEntries(seed.keys.map((t,i)=>[t,Object.fromEntries(seed.cols[t].map(k=>[k,rows[i][0][k]]))])),[b,c,s,w]=seed.keys.map(t=>r[t]);
 if(seed.keys.some((t,i)=>Object.keys(rows[i][0]).sort().join()!==seed.cols[t].slice().sort().join())||![b.browser_hash,c.challenge_hash,s.session_hash,s.access_hash,s.csrf_hash,w.subject_fingerprint].every(hex)||c.browser_hash!==b.browser_hash||s.browser_hash!==b.browser_hash||s.challenge_hash!==c.challenge_hash||w.browser_hash!==b.browser_hash||w.session_hash!==s.session_hash||b.revoked_at!==null||s.revoked_at!==null||w.source!=='liff'||s.member_binding!=='T01-ADMIN'||typeof s.subject_ciphertext!=='string'||s.subject_ciphertext.length<16||s.subject_ciphertext.length>1024||!Number.isSafeInteger(w.started_at)||w.started_at<Math.floor(EIGHT.intent/1000)-8||w.started_at>Math.ceil(EIGHT.intent/1000)+2||!Number.isSafeInteger(c.expires_at)||c.expires_at<w.started_at+290||c.expires_at>w.started_at+302||!Number.isSafeInteger(c.claimed_at)||c.claimed_at>c.completed_at||c.completed_at!==w.started_at||!Number.isSafeInteger(w.last_used_at)||w.last_used_at<w.started_at||w.last_used_at>Math.ceil(EIGHT.intent/1000)+2||b.expires_at!==w.started_at+3196800||!Number.isSafeInteger(s.expires_at)||s.expires_at<w.started_at+497||s.expires_at>w.started_at+502)fail('SEED_SHAPE');
 const digest=sha(JSON.stringify(r));if(actual&&digest!==EIGHT.newWitness)fail('SEED_WITNESS');return digest;
}
function verifyBaseline(result,actual=true){
 const c=result[0];if(result.length!==16||c?.length!==1||Object.keys(c[0]).length!==first.businessTables.length||first.businessTables.some((t,i)=>c[0]['n'+i]!==counts[t]))fail('BASELINE');
 const former=seven.verifyBaseline([[Object.fromEntries(first.businessTables.map((t,i)=>['n'+i,seven.counts[t]]))],...result.slice(1,12)],actual);
 if(actual&&sha(JSON.stringify(former))!==EIGHT.oldWitness)fail('OLD_WITNESS');
 return {...former,eighthSeedSha256:seedWitness(result.slice(12),actual)};
}
function verifyPreserved(rows,base,state){if(rows.length!==18||!base)fail('PRESERVED');const {eighthSeedSha256,...former}=base;seven.verifyPreserved([...rows.slice(0,11),...rows.slice(15)],former,state);if(seedWitness(rows.slice(11,15),false)!==eighthSeedSha256)fail('SEED_CHANGED');return true;}
function verifyHistory(x,newVersion){const hist=prior.slice().reverse();if(newVersion){if(prior.some(v=>v.version===newVersion))fail('NEW_VERSION');const id=h.verifyDeployment({deployments:[x?.deployments?.[0]]},newVersion);hist.unshift({version:newVersion,deployment:id});}return h.verifyFixedDeploymentHistory(x,hist);}
function verifyInventory(x,newVersion){return second.verifyVersionInventory(x,[...prior.map(v=>v.version),...(newVersion?[newVersion]:[])]);}
module.exports={EIGHT,READ,prior,window,verifyLog:d.stopped,readLog,verifyTelemetry:d.telemetry,verifyVersion:d.version,verifyHistory,verifyInventory,counts,countsPlan:seven.countsPlan,rowsPlan,emptyPlan:seven.emptyPlan,verifyBaseline,verifyPreserved};
