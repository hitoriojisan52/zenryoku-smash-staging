'use strict';
// Pure local creation of a fresh fictional session by the exact approved BFF.
// No network, file, secret persistence, or remote database transport.
const {DatabaseSync}=require('node:sqlite'),{createHash,createHmac,createDecipheriv,randomBytes}=require('node:crypto');
const fail=x=>{throw Error('T01_DIAGNOSTIC_SEED_'+x)},sha=x=>createHash('sha256').update(x).digest('hex'),hex=x=>/^[a-f0-9]{64}$/.test(x??'');
const cols=Object.freeze({
 app_auth_browsers:Object.freeze(['browser_hash','expires_at','revoked_at']),
 app_liff_challenges:Object.freeze(['challenge_hash','browser_hash','expires_at','claimed_at','completed_at']),
 app_liff_sessions:Object.freeze(['session_hash','challenge_hash','browser_hash','access_hash','subject_ciphertext','csrf_hash','expires_at','revoked_at','member_binding']),
 app_session_windows:Object.freeze(['browser_hash','session_hash','source','subject_fingerprint','started_at','last_used_at'])
});
const keys=Object.keys(cols);
async function createSeed({worker,cfg,fixtureId,fixtureRevision,secrets,expires,clock=Date.now}){
 if(typeof worker?.isolatedFetch!=='function'||typeof worker.credentials!=='function'||worker.ORIGIN!=='https://t01-capacity-isolated.invalid'||worker.NAME!==cfg.TARGET||!/^t01-fiction-[a-z0-9]{12}$/.test(fixtureId??'')||!/^[a-f0-9]{40}$/.test(fixtureRevision??'')||Object.keys(secrets??{}).sort().join()!=='T01_AUDIT,T01_AUTH,T01_GATE'||!Object.values(secrets).every(hex)||new Set(Object.values(secrets)).size!==3||clock()+360000>=expires)fail('SCOPE');
 const s=new DatabaseSync(':memory:');s.exec('PRAGMA foreign_keys=ON');s.exec(cfg.fixtureSql(fixtureId,fixtureRevision));
 const db={prepare(q){const bind=(...v)=>({async first(){return s.prepare(q).get(...v)??null;},async all(){return {success:true,results:s.prepare(q).all(...v)};},async run(){return {success:true,results:[],meta:{changes:Number(s.prepare(q).run(...v).changes)}};},read:s.prepare(q).columns().length>0});return {...bind(),bind};},async batch(ss){s.exec('BEGIN IMMEDIATE');try{const out=[];for(const x of ss)out.push(x.read?await x.all():await x.run());s.exec('COMMIT');return out;}catch(e){s.exec('ROLLBACK');throw e;}}};
 const origin=worker.ORIGIN,h={origin,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json',authorization:'Bearer '+secrets.T01_GATE};
 const env={...secrets,T01_DB:db,T01_FIXTURE:fixtureId,T01_REVISION:fixtureRevision,T01_EXPIRES:String(expires)};
 const req=(route,body,headers={})=>worker.isolatedFetch(new Request(origin+'/d1-app/v1/'+route,{method:body===undefined?'GET':'POST',headers:{...h,'x-zs-t01-trace':randomBytes(8).toString('hex'),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{clock:()=>new Date(clock())});
 const cookie=(r,n)=>{const a=r.headers.getSetCookie().filter(x=>x.startsWith(n+'='));if(a.length!==1)fail('COOKIE');const c=a[0].split(';')[0];if(!new RegExp('^'+n+'=[A-Za-z0-9_-]{43}$').test(c))fail('COOKIE');return c;};
 try{
 const started=clock(),q=await req('auth/liff/challenge',{});if(q.status!==200)fail('CHALLENGE');const b=cookie(q,'__Host-zs_app_browser'),x=await q.json();
 const e=await req('auth/liff/exchange',{challenge:x.data?.challenge,...worker.credentials('admin')},{cookie:b});if(e.status!==200)fail('EXCHANGE');const c=cookie(e,'__Host-zs_app_session'),body=await e.json();
 if(Object.keys(body).join()!=='ok'||body.ok!==true)fail('EXCHANGE_ACK');
 const session=await req('auth/session',undefined,{cookie:b+'; '+c});if(session.status!==200)fail('SESSION');const {data}=await session.json();if(data?.active!==true||data.admin!==true||data.role!=='admin'||data.tournamentEntryAvailable!==true||!/^[-_A-Za-z0-9]{43}$/.test(data.csrfToken??''))fail('ROLE');
 const rows=Object.fromEntries(keys.map(t=>[t,s.prepare('SELECT '+cols[t].join(',')+' FROM '+t).all()]));
 if(keys.some(t=>rows[t].length!==1)||s.prepare('PRAGMA foreign_key_check').all().length)fail('ROWS');
 const result={rows,headers:{cookie:b+'; '+c,'x-csrf-token':data.csrfToken},started,finished:clock()};
 verifySeed(result,{started,finished:result.finished});verifySeedCrypto(result,secrets);return result;
 }finally{s.close();}
}
function verifySeed(seed,{started,finished}){
 if(!Number.isSafeInteger(started)||!Number.isSafeInteger(finished)||finished<started||finished-started>30000||!seed||Object.keys(seed.rows??{}).sort().join()!==keys.slice().sort().join()||keys.some(t=>seed.rows[t]?.length!==1||Object.keys(seed.rows[t][0]).sort().join()!==cols[t].slice().sort().join()))fail('SEED_SHAPE');
 const [b,c,s,w]=keys.map(t=>seed.rows[t][0]),bh=sha(seed.headers?.cookie?.split('; ')[0]?.split('=')[1]??''),sh=sha(seed.headers?.cookie?.split('; ')[1]?.split('=')[1]??'');
 if(!/^__Host-zs_app_browser=[A-Za-z0-9_-]{43}; __Host-zs_app_session=[A-Za-z0-9_-]{43}$/.test(seed.headers?.cookie??'')||!/^[-_A-Za-z0-9]{43}$/.test(seed.headers?.['x-csrf-token']??'')||b.browser_hash!==bh||c.browser_hash!==bh||s.browser_hash!==bh||w.browser_hash!==bh||s.session_hash!==sh||w.session_hash!==sh||c.challenge_hash!==s.challenge_hash||![c.challenge_hash,s.access_hash,s.csrf_hash,w.subject_fingerprint].every(hex)||s.csrf_hash!==sha(seed.headers['x-csrf-token'])||b.revoked_at!==null||s.revoked_at!==null||s.member_binding!=='T01-ADMIN'||w.source!=='liff'||typeof s.subject_ciphertext!=='string'||s.subject_ciphertext.length<16||s.subject_ciphertext.length>1024)fail('SEED_RELATION');
 const low=Math.floor(started/1000),high=Math.ceil(finished/1000);
 if(![b.expires_at,c.expires_at,c.claimed_at,c.completed_at,s.expires_at,w.started_at,w.last_used_at].every(Number.isSafeInteger)||c.claimed_at<low||c.completed_at<c.claimed_at||c.completed_at>high||c.expires_at<low+300||c.expires_at>high+300||s.expires_at<low+499||s.expires_at>high+500||w.started_at!==c.completed_at||w.last_used_at<w.started_at||w.last_used_at>high||b.expires_at!==w.started_at+3196800)fail('SEED_TIME');
 return true;
}
function verifySeedCrypto(seed,secrets){
 verifySeed(seed,{started:seed.started,finished:seed.finished});
 if(!secrets||!Object.values(secrets).every(hex)||Object.keys(secrets).sort().join()!=='T01_AUDIT,T01_AUTH,T01_GATE'||new Set(Object.values(secrets)).size!==3)fail('KEY_SCOPE');
 const s=seed.rows.app_liff_sessions[0],w=seed.rows.app_session_windows[0],raw=seed.headers.cookie.split('; ')[1].split('=')[1],subject='U'+'a'.repeat(32);
 const csrf=createHash('sha256').update('zs-app-csrf-v1:'+raw).digest('base64url'),h=(x)=>createHmac('sha256',secrets.T01_AUDIT).update(x).digest('hex');
 if(seed.headers['x-csrf-token']!==csrf||s.access_hash!==h('zs-liff-access-v1:fictional-t01-admin-access-only')||w.subject_fingerprint!==h('zs-app-session-window-v1:'+subject))fail('CRYPTO_PROOF');
 try{const [iv,field,...more]=s.subject_ciphertext.split('.'),buf=Buffer.from(field,'base64url');if(more.length||buf.length<16||Buffer.from(iv,'base64url').length!==12)fail('CIPHER');const d=createDecipheriv('aes-256-gcm',Buffer.from(secrets.T01_AUTH,'hex'),Buffer.from(iv,'base64url'));d.setAAD(Buffer.from('session:'+s.session_hash+':'+s.browser_hash));d.setAuthTag(buf.subarray(-16));if(Buffer.concat([d.update(buf.subarray(0,-16)),d.final()]).toString('utf8')!==subject)fail('SUBJECT');}catch{fail('CIPHER_PROOF');}
 return true;
}
function verifyAfter(seed,rows,now){
 if(!Array.isArray(rows)||rows.length!==keys.length)fail('POST_SEED_ROWS');
 for(let i=0;i<keys.length;i++){const t=keys[i],old=seed.rows[t][0],r=rows[i]?.[0];if(rows[i]?.length!==1||Object.keys(r).sort().join()!==Object.keys(old).sort().join())fail('POST_SEED_SHAPE');
 if(t==='app_session_windows'){if(!Number.isSafeInteger(r.last_used_at)||r.last_used_at<old.last_used_at||r.last_used_at>Math.floor(now/1000))fail('POST_SEED_TOUCH');if(cols[t].some(k=>k!=='last_used_at'&&r[k]!==old[k]))fail('POST_SEED_MUTATION');}
 else if(cols[t].some(k=>r[k]!==old[k]))fail('POST_SEED_MUTATION');}
 return true;
}
module.exports={cols,keys,createSeed,verifySeed,verifySeedCrypto,verifyAfter};
