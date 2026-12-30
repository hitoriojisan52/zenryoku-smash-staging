'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),path=require('node:path');
const b=require('../scripts/t01-retained-auth-baseline.cjs'),p=require('../scripts/t01-provider-execution.cjs'),cfg=require('../candidate/scripts/t01-isolated-fixture.cjs');
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');db.exec(cfg.fixtureSql(p.fixtureId,p.CANDIDATE));
const query=plan=>plan.map(q=>db.prepare(q.sql).all(...q.params));
const browser='a'.repeat(64),challenge='b'.repeat(64),bad='c'.repeat(64),ts=b.startSecond;
const ins=(bh,ch,t)=>{db.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(bh,t+3600);db.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) VALUES(?,?,?)').run(ch,bh,t+300);};
const reject=f=>assert.throws(f,/T01_RETAINED_/);
reject(()=>b.verifyBaseline(query(b.plan)));ins(browser,challenge,ts);const before=b.verifyBaseline(query(b.plan));assert.match(before,/^[0-9a-f]{64}$/);assert.equal(b.verifyPreserved(query(b.rowsPlan),before),true);
// A fresh later generation does not replace or mutate the earlier pair.
ins(bad,'d'.repeat(64),ts+1000);assert.equal(b.verifyPreserved(query(b.rowsPlan),before),true);reject(()=>b.verifyBaseline(query(b.plan)));
db.prepare('DELETE FROM app_liff_challenges WHERE challenge_hash=?').run('d'.repeat(64));db.prepare('DELETE FROM app_auth_browsers WHERE browser_hash=?').run(bad);
db.prepare('UPDATE app_liff_challenges SET claimed_at=? WHERE challenge_hash=?').run(ts+1,challenge);reject(()=>b.verifyPreserved(query(b.rowsPlan),before));reject(()=>b.verifyBaseline(query(b.plan)));db.prepare('UPDATE app_liff_challenges SET claimed_at=NULL WHERE challenge_hash=?').run(challenge);
db.prepare('UPDATE app_auth_browsers SET revoked_at=? WHERE browser_hash=?').run(ts+1,browser);reject(()=>b.verifyPreserved(query(b.rowsPlan),before));db.prepare('UPDATE app_auth_browsers SET revoked_at=NULL WHERE browser_hash=?').run(browser);
db.prepare('UPDATE app_liff_challenges SET expires_at=expires_at+1 WHERE challenge_hash=?').run(challenge);reject(()=>b.verifyPreserved(query(b.rowsPlan),before));db.prepare('UPDATE app_liff_challenges SET expires_at=expires_at-1 WHERE challenge_hash=?').run(challenge);
const event=(url,method,status,trace,cpu,wall)=>({dataset:'cloudflare-workers',$metadata:{service:p.NAME,type:'cf-worker-event'},$workers:{scriptName:p.NAME,scriptVersion:{id:b.V},eventType:'fetch',outcome:'ok',cpuTimeMs:cpu,wallTimeMs:wall,event:{request:{url:p.ORIGIN+url,method,headers:{origin:p.ORIGIN,authorization:'redacted','x-zs-t01-trace':trace}},response:{status}}}});
const t={run:{accountId:p.ACCOUNT,dry:true,status:'COMPLETED'},events:{count:2,events:[event('/d1-app/v1/__t01_version_canary','GET',403,'f'.repeat(16),1,2),event('/d1-app/v1/auth/liff/challenge','POST',200,'ce1b12196012d14a',14,233)]}};assert.equal(b.verifiedTelemetry(t),true);
for(const mutate of [x=>x.events.count=1,x=>x.events.events[1].$workers.scriptVersion.id=b.history[1].version,x=>x.events.events[1].$workers.cpuTimeMs=7,x=>x.events.events[1].$workers.event.response.status=403,x=>x.events.events[0].$workers.event.request.url=p.ORIGIN+'/unexpected',x=>x.events.events[0].$workers.event.request.headers.origin='https://unexpected.invalid']){const z=structuredClone(t);mutate(z);reject(()=>b.verifiedTelemetry(z));}
console.log('T01 retained auth history: genuine challenge and ten negative/boundary paths PASS; no external calls');
