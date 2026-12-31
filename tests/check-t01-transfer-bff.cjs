'use strict';
require('node:child_process').execFileSync(process.execPath,[require('node:path').join(__dirname,'check-q29-auth-cpu.cjs')],{stdio:'inherit'});
require('node:child_process').execFileSync(process.execPath,[require('node:path').join(__dirname,'check-q29-t01-fused-namespace.cjs')],{stdio:'inherit'});
// Actual private transfer wrapper, auth BFF, route guards and SQLite. No provider telemetry,
// network or real user data. Optional explicitly supplied local bundle is for diagnosis only.
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto'),{pathToFileURL}=require('node:url'),path=require('node:path');
const load=require('../scripts/t01-stage-load-evidence.cjs'),cfg=require('../scripts/t01-transfer-isolated-fixture.cjs'),{fixedPlan}=require('../scripts/t01-transfer-plan.cjs');
(async()=>{
 const worker=await import(process.argv[2]?pathToFileURL(path.resolve(process.argv[2])).href:'../scripts/t01-transfer-isolated-worker.mjs'),{isolatedFetch,credentials,ORIGIN,NAME}=worker;
 const id='t01-fiction-abcdefghijkl',revision='a'.repeat(40),sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');sql.exec(cfg.fixtureSql(id,revision));
 let beforeIssueBatch=null,beforeEntryWrite=null,beforePostRole=null,beforePdfBatch=null,beforePdfPost=null,sawEntryWrite=false,inBatch=false;const events=[];const db={prepare(q){events.push(['prepare',q]);const bound=(...v)=>({async first(){if(!inBatch)events.push(['request']);if(beforePdfPost&&q.includes('w.last_used_at=? AND w.subject_fingerprint=?')){const f=beforePdfPost;beforePdfPost=null;f();}if(sawEntryWrite&&beforePostRole&&q.includes('w.last_used_at=? AND w.subject_fingerprint=?')){const f=beforePostRole;beforePostRole=null;f();}return sql.prepare(q).get(...v)??null;},async all(){return {success:true,results:sql.prepare(q).all(...v)};},async run(){if(!inBatch)events.push(['request']);return {success:true,results:[],meta:{changes:Number(sql.prepare(q).run(...v).changes)}};},sql:q,read:sql.prepare(q).columns().length>0});return {...bound(),bind:bound};},async batch(ss){events.push(['request']);events.push(['batch',ss.length]);
 const isEntryWrite=ss.some(x=>x.sql?.startsWith('INSERT INTO app_entry_upload_sets'));
 if(beforePdfBatch&&ss.some(x=>x.sql?.includes('c.version AS version,c.file_base64 AS fileBase64'))){const f=beforePdfBatch;beforePdfBatch=null;f();}
 if(isEntryWrite&&beforeEntryWrite){const f=beforeEntryWrite;beforeEntryWrite=null;f();}
 if(isEntryWrite)sawEntryWrite=true;
 if(sawEntryWrite&&!isEntryWrite&&beforePostRole&&ss.some(x=>x.sql?.startsWith('UPDATE app_session_windows SET last_used_at='))){const f=beforePostRole;beforePostRole=null;f();}
 if(beforeIssueBatch&&ss.length===8){const f=beforeIssueBatch;beforeIssueBatch=null;f();}sql.exec('BEGIN IMMEDIATE');inBatch=true;try{const out=[];for(const s of ss)out.push(s.read?await s.all():await s.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}finally{inBatch=false;}}};
 const now=new Date('2026-12-31T03:00:00Z'),env={T01_DB:db,T01_GATE:'b'.repeat(64),T01_AUTH:'c'.repeat(64),T01_AUDIT:'d'.repeat(64),T01_FIXTURE:id,T01_EXPIRES:String(+now+600000),T01_REVISION:revision};
 assert.equal(NAME,cfg.TARGET);assert.equal(ORIGIN,load.ORIGIN);
 let seq=0;const call=(route,body,headers={},e=env)=>isolatedFetch(new Request(ORIGIN+'/d1-app/v1/'+route,{method:body===undefined?'GET':'POST',headers:{origin:ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json',authorization:'Bearer '+env.T01_GATE,'x-zs-t01-trace':(++seq).toString(16).padStart(16,'0'),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),e,{clock:()=>now});
 const data=async(r,status=200)=>{const j=await r.json();assert.equal(r.status,status,JSON.stringify({error:j.error??null,status:r.status}));return j.data;};
 const authCount=()=>sql.prepare('SELECT COUNT(*) n FROM app_liff_challenges').get().n;
 const markerCount=()=>events.filter(([t,q])=>t==='prepare'&&q.includes('main.t01_isolated_fixture')&&q.includes('pragma_table_list')).length;
 const noWrite=async fn=>{const n=authCount(),b=events.filter(x=>x[0]==='batch').length;const r=await fn();assert.notEqual(r.status,200);assert.equal(authCount(),n);assert.equal(events.filter(x=>x[0]==='batch').length,b);};
 await noWrite(()=>call('auth/liff/challenge',{}, {},{...env,T01_REVISION:'e'.repeat(40)}));
 await noWrite(()=>call('auth/liff/challenge',{}, {},{...env,T01_FIXTURE:'t01-fiction-zzzzzzzzzzzz'}));
 sql.exec("CREATE TABLE zs_app_native_integration_guard(dummy INTEGER)");await noWrite(()=>call('auth/liff/challenge',{}));sql.exec('DROP TABLE zs_app_native_integration_guard');
 const markerDdl=sql.prepare("SELECT sql FROM sqlite_master WHERE name='t01_isolated_fixture'").get().sql;sql.exec('DROP TABLE t01_isolated_fixture');await noWrite(()=>call('auth/liff/challenge',{}));sql.exec(markerDdl);sql.prepare('INSERT INTO t01_isolated_fixture VALUES(1,?,?)').run(id,revision);
 const n=markerCount();await noWrite(()=>call('auth/liff/challenge',{unexpected:true}));await noWrite(()=>call('tournament-entry/upload-begin',{tournamentId:'forbidden',uploadId:'real'}));assert.equal(markerCount(),n+2);
 const reads=events.length;await noWrite(()=>call('auth/liff/challenge',{}, {authorization:'Bearer '+'0'.repeat(64)}));assert.equal(events.length,reads);
 // The isolated option must never be a generic preverified bypass.
 const {handleAppNativeBff}=await import(process.argv[2]?pathToFileURL(path.resolve(process.argv[2])).href:'../d1-staging/app-native/auth-bff.mjs');const ordinary='https://ordinary.example.invalid',req=new Request(ordinary+'/d1-app/v1/auth/liff/challenge',{method:'POST',headers:{origin:ordinary,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'},body:'{}'});let touched=0;
 const ordinaryEnv={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BFF_DB:{prepare(){touched++;throw Error('no DB');},batch(){touched++;throw Error('no DB');}},APP_NATIVE_BFF_ORIGIN:ordinary,LINE_LOGIN_CHANNEL_ID:'1234567890',APP_NATIVE_LINE_CHANNEL_SECRET:'T01-fictional-not-a-secret',APP_NATIVE_AUTH_KEY_HEX:env.T01_AUTH,APP_NATIVE_AUDIT_HMAC_KEY:env.T01_AUDIT};
 assert.equal((await handleAppNativeBff(req,ordinaryEnv,{clock:()=>now,isolatedFixture:{id,revision},isolatedBodyScope:()=>true})).status,403);assert.equal(touched,0);
 // Ordinary route with no isolated option retains the exact old guard.
 const guardReads=[];const forbiddenDb={prepare(q){guardReads.push(q);return {bind(){return {first:async()=>({name:'zs_app_native_integration_guard'})}}};},batch(){throw Error('must not write');}};
 const ordinary2=new Request(ordinary+'/d1-app/v1/auth/liff/challenge',{method:'POST',headers:{origin:ordinary,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'},body:'{}'});
 assert.equal((await handleAppNativeBff(ordinary2,{...ordinaryEnv,APP_NATIVE_BFF_DB:forbiddenDb},{clock:()=>now})).status,503);assert.equal(guardReads.length,1);assert.match(guardReads[0],/pragma_table_list/);assert.doesNotMatch(guardReads[0],/t01_isolated_fixture/);
 // Legacy isolatedBodyScope-only path still uses the old guard and succeeds
 // without relying on the new marker option.
 const legacyEnv={...ordinaryEnv,APP_NATIVE_BFF_DB:db,APP_NATIVE_BFF_ORIGIN:ORIGIN,APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:'1234567890-T01FakeOnly',ZS_APP_STAGE_SCHEDULE_UI:'true',APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_PARTICIPATION_ENABLED:'true',APP_NATIVE_LONG_SESSION_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'};
 const legacyRequest=()=>new Request(ORIGIN+'/d1-app/v1/auth/liff/challenge',{method:'POST',headers:{origin:ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'},body:'{}'});
 sql.exec('CREATE TABLE zs_app_native_integration_guard(x INTEGER)');const priorLegacy=authCount();assert.equal((await handleAppNativeBff(legacyRequest(),legacyEnv,{clock:()=>now,isolatedBodyScope:()=>true})).status,503);assert.equal(authCount(),priorLegacy);sql.exec('DROP TABLE zs_app_native_integration_guard');
 const legacyStart=events.length;assert.equal((await handleAppNativeBff(legacyRequest(),legacyEnv,{clock:()=>now,isolatedBodyScope:()=>true})).status,200);assert.equal(authCount(),priorLegacy+1);assert.equal(events.slice(legacyStart).filter(x=>x[0]==='prepare'&&x[1].includes('pragma_table_list')).length,1);assert.ok(!events.slice(legacyStart).some(x=>x[0]==='prepare'&&x[1].includes('t01_isolated_fixture')));
 const cookie=(r,k)=>r.headers.getSetCookie().find(x=>x.startsWith(k+'='))?.split(';')[0];
 const before=events.length,ch=await call('auth/liff/challenge',{}),browser=cookie(ch,'__Host-zs_app_browser'),challenge=(await data(ch)).challenge;
 const prepared=events.slice(before).filter(x=>x[0]==='prepare').map(x=>x[1]);assert.equal(prepared.filter(q=>q.includes('pragma_table_list')).length,1);assert.equal(prepared.filter(q=>q.includes('t01_isolated_fixture')).length,1);assert.ok(prepared[0].includes('main.t01_isolated_fixture'));assert.equal(prepared.length,3);
 const ex=await call('auth/liff/exchange',{challenge,...credentials('admin')},{cookie:browser}),session=cookie(ex,'__Host-zs_app_session');assert.equal(ex.status,200);assert.deepEqual(await ex.json(),{ok:true});
 const h={cookie:browser+'; '+session},s=await data(await call('auth/session',undefined,h));assert.equal(s.active,true);assert.equal(s.admin,true);h['x-csrf-token']=s.csrfToken;await noWrite(()=>call('auth/session',undefined,h,{...env,T01_REVISION:'e'.repeat(40)}));
 const fixtures=load.fixture(),p=fixedPlan({fixtureId:id,year:2027},fixtures),actions=[...p.actions[0].prepare,p.actions[0].final,...p.actions[1].read];assert.equal(actions.length,79);
 assert.equal((await call('tournament-entry/'+actions[0].route,actions[0].body,{...h,'x-csrf-token':'bad'})).status,403);
 const raw=[];for(const [i,a] of actions.entries()){const q=events.filter(x=>x[0]==='request').length,r=await data(await call('tournament-entry/'+a.route,a.body,h));if(i===0)assert.equal(events.filter(x=>x[0]==='request').length-q,4,'upload-begin D1 round trips');if(a.route==='document-chunk')raw.push(Buffer.from(r.data,'base64'));}
 const bytes=Buffer.concat(raw);assert.equal(bytes.length,2097152);assert.equal(createHash('sha256').update(bytes).digest('hex'),fixtures.manifest.pdfMax);assert.equal(sql.prepare('SELECT COUNT(*) n FROM app_entry_tournament_operations').get().n,1);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM app_entry_upload_sets WHERE state=\'committed\'').get().n,1);
 // Cold-path route extraction must retain ordinary-origin auth, cookie
 // reuse and session/role guards. Use actual BFF and the existing fictional LINE
 // provider; no deployment, new test identity, or external network.
 const ordEnv={...legacyEnv,APP_NATIVE_BFF_ORIGIN:ordinary};
 const ordinaryCall=(route,body,headers={},method=body===undefined?'GET':'POST')=>handleAppNativeBff(new Request(ordinary+'/d1-app/v1/'+route,{method,headers:{origin:ordinary,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),ordEnv,{clock:()=>now,fetchImpl:worker.provider(()=>now),receiptFetchImpl:async()=>{throw Error('no external receipt');}});
 // One full authenticated response after the existing immutable manifest.
 // Compare with the old chunk path, without changing a server route or DB.
 // The early bounded PDF discriminator must not alter auth/CSRF error priority.
 for(const route of ['list','document-read']){
  const malformed=(headers={})=>handleAppNativeBff(new Request(ordinary+'/d1-app/v1/tournament-entry/'+route,{method:'POST',headers:{origin:ordinary,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json',...headers},body:'{'}),ordEnv,{clock:()=>now});
  assert.equal((await malformed()).status,401);assert.equal((await malformed({...h,'x-csrf-token':'bad'})).status,403);assert.equal((await malformed(h)).status,400);
 }
 const readKey=actions.find(a=>a.route==='document-manifest').body;
 const start=events.filter(x=>x[0]==='request').length,at=performance.now();
 const manifest=await data(await ordinaryCall('tournament-entry/document-manifest',readKey,h));
 require('../d1-staging/app-native/d1-tournament-entry-transfer.js');
 const T=globalThis.SMD1TournamentEntryTransfer,acceptPdf={accept:T.PDF_MEDIA};
 const directStart=events.filter(x=>x[0]==='request').length,directAt=performance.now();
 const doc=await data(await ordinaryCall('tournament-entry/document-read',{mode:'guidance-original',tournamentId:readKey.tournamentId,version:readKey.version},h));
 assert.equal(doc.version,readKey.version);assert.equal(doc.sizeBytes,2097152);assert.equal(doc.sizeBytes,manifest.sizeBytes);assert.equal(doc.contentHash,manifest.contentHash);
 assert.equal(createHash('sha256').update(Buffer.from(doc.fileBase64,'base64')).digest('hex'),fixtures.manifest.pdfMax);
 const requests=events.filter(x=>x[0]==='request').length-start;assert(requests<=13);const directRequests=events.filter(x=>x[0]==='request').length-directStart;assert.equal(directRequests,5,'exact admin PDF D1 round trips');const directMs=Math.round(performance.now()-directAt);
 assert.equal((await ordinaryCall('tournament-entry/document-read',{mode:'guidance-original',tournamentId:readKey.tournamentId,version:readKey.version},{...h,'x-csrf-token':'bad'})).status,403);
 console.log('Direct authenticated BFF read comparison',JSON.stringify({calls:2,d1Requests:requests,localMs:Math.round(performance.now()-at),bytes:doc.fileBase64.length,singleCallD1Requests:directRequests,singleCallLocalMs:directMs}));
 // Combined entry-only role observation must not bypass the write fence
 // or the post-write role recheck when privileges change mid-request.
 const raceBody={...actions[0].body,uploadId:id+'-role-before-write'},postBody={...actions[0].body,uploadId:id+'-role-after-write'};
 const binaryAdminBody={mode:'guidance-original',tournamentId:readKey.tournamentId,version:readKey.version};
 const binaryStart=events.filter(x=>x[0]==='request').length,binaryAt=performance.now();
 const binaryResponse=await ordinaryCall('tournament-entry/document-read',binaryAdminBody,{...h,...acceptPdf});
 assert.equal(binaryResponse.status,200);assert.equal(binaryResponse.headers.get('content-type'),T.PDF_MEDIA);
 assert.equal(binaryResponse.headers.get('cache-control'),'no-store');assert.equal(binaryResponse.headers.get('x-content-type-options'),'nosniff');assert.equal(binaryResponse.headers.get('cross-origin-resource-policy'),'same-origin');
 const binaryWireSize=(await binaryResponse.clone().arrayBuffer()).byteLength,decoded=await T.readPdfEnvelope(binaryResponse);
 assert.equal(events.filter(x=>x[0]==='request').length-binaryStart,5);assert.equal(decoded.version,readKey.version);assert.equal(decoded.sizeBytes,doc.sizeBytes);assert.equal(decoded.contentHash,doc.contentHash);assert.equal(createHash('sha256').update(decoded.fileBytes).digest('hex'),doc.contentHash);assert.equal(Object.hasOwn(decoded,'actorMemberId'),false);
 const originalWireSize=Buffer.byteLength(JSON.stringify({ok:true,data:doc}));assert.ok(binaryWireSize<originalWireSize*0.76);
 console.log('Private PDF binary comparison',JSON.stringify({jsonWireBytes:originalWireSize,binaryWireBytes:binaryWireSize,binaryD1Requests:5,localMs:Math.round(performance.now()-binaryAt)}));
 const noCsrf=await ordinaryCall('tournament-entry/document-read',binaryAdminBody,{...h,...acceptPdf,'x-csrf-token':'bad'});
 assert.equal(noCsrf.status,403);assert.match(noCsrf.headers.get('content-type'),/^application\/json/);assert.ok(!(await noCsrf.text()).includes('fileBytes'));
 const wrongVersion=await ordinaryCall('tournament-entry/document-read',{...binaryAdminBody,version:999},{...h,...acceptPdf});assert.notEqual(wrongVersion.status,200);assert.match(wrongVersion.headers.get('content-type'),/^application\/json/);
 // Accept cannot change the format of non-PDF routes.
 const manifestResponse=await ordinaryCall('tournament-entry/document-manifest',readKey,{...h,...acceptPdf});assert.equal(manifestResponse.status,200);assert.match(manifestResponse.headers.get('content-type'),/^application\/json/);

 const role=on=>sql.prepare("UPDATE members SET is_admin=? WHERE member_id='T01-ADMIN'").run(on);
 const existingUpload=key=>sql.prepare('SELECT COUNT(*) n FROM app_entry_upload_sets WHERE upload_id=?').get(key).n;
 const pdfBody={mode:'guidance-original',tournamentId:readKey.tournamentId,version:readKey.version},pdfRead=()=>ordinaryCall('tournament-entry/document-read',pdfBody,h);
 // Role loss in the file batch and after reading must never disclose PDF data.
 beforePdfBatch=()=>role(0);let denial=await pdfRead();assert.notEqual(denial.status,200);assert.equal(beforePdfBatch,null);assert.ok(!(await denial.text()).includes('fileBase64'));role(1);
 beforePdfPost=()=>role(0);denial=await ordinaryCall('tournament-entry/document-read',pdfBody,{...h,...acceptPdf});assert.match(denial.headers.get('content-type'),/^application\/json/);assert.notEqual(denial.status,200);assert.equal(beforePdfPost,null);assert.ok(!(await denial.text()).includes('fileBase64'));role(1);
 const liveSh=createHash('sha256').update(session.split('=')[1]).digest('hex');
 beforePdfBatch=()=>sql.prepare('UPDATE app_liff_sessions SET revoked_at=? WHERE session_hash=?').run(Math.floor(+now/1000),liveSh);
 denial=await pdfRead();assert.notEqual(denial.status,200);assert.equal(beforePdfBatch,null);assert.ok(!(await denial.text()).includes('fileBase64'));
 sql.prepare('UPDATE app_liff_sessions SET revoked_at=NULL WHERE session_hash=?').run(liveSh);
 beforePdfBatch=()=>now.setTime(+now+1000);const crossStart=events.filter(x=>x[0]==='request').length;
 assert.equal((await data(await pdfRead())).contentHash,manifest.contentHash);assert.equal(beforePdfBatch,null);assert.equal(events.filter(x=>x[0]==='request').length-crossStart,5);

 sawEntryWrite=false;beforeEntryWrite=()=>role(0);
 const rejected=await ordinaryCall('tournament-entry/upload-begin',raceBody,h);assert.equal(rejected.status,503);assert.equal(beforeEntryWrite,null);assert.equal(existingUpload(raceBody.uploadId),0);role(1);
 sawEntryWrite=false;beforePostRole=()=>role(0);
 const unknown=await ordinaryCall('tournament-entry/upload-begin',postBody,h);assert.equal(unknown.status,503);assert.equal(beforePostRole,null);assert.equal(existingUpload(postBody.uploadId),1);role(1);
 const idempotent=await ordinaryCall('tournament-entry/upload-begin',postBody,h);assert.equal(idempotent.status,200);assert.equal(existingUpload(postBody.uploadId),1);
 // Use existing admin identity to confirm unpublished denial then publish.
 const publicPdf={mode:'public-document',kind:'guidance',tournamentId:readKey.tournamentId,version:readKey.version};
 await assert.rejects(async()=>data(await ordinaryCall('tournament-entry/list',publicPdf,h)),/not_found/);
 const pub=p.actions.find(x=>x.name==='pdf-publish').final;
 await data(await ordinaryCall('tournament-entry/'+pub.route,pub.body,h));
 // A revoked cookie never becomes valid through request-local hash reuse.
 const oldSh=createHash('sha256').update(session.split('=')[1]).digest('hex');
 sql.prepare('UPDATE app_liff_sessions SET revoked_at=? WHERE session_hash=?').run(Math.floor(now.getTime()/1000),oldSh);
 assert.equal((await ordinaryCall('tournament-entry/upload-begin',{...raceBody,uploadId:id+'-revoked-entry'},h)).status,401);
 assert.equal(existingUpload(id+'-revoked-entry'),0);
 const browsers=()=>sql.prepare('SELECT COUNT(*) n FROM app_auth_browsers').get().n;
 const rejectNoWrite=async(fn,expected)=>{const before=[authCount(),browsers()];assert.equal((await fn()).status,expected);assert.deepEqual([authCount(),browsers()],before);};
 await rejectNoWrite(()=>ordinaryCall('auth/liff/challenge',{}, {origin:'https://wrong.example.invalid'}),403);
 await rejectNoWrite(()=>ordinaryCall('auth/liff/challenge',{unexpected:true}),400);
 await rejectNoWrite(()=>ordinaryCall('auth/liff/challenge',undefined,{},'GET'),405);
 await rejectNoWrite(()=>ordinaryCall('auth/session',undefined),401);
 const initial=[authCount(),browsers()],ordinaryChallenge=await ordinaryCall('auth/liff/challenge',{}),ordinaryBrowser=cookie(ordinaryChallenge,'__Host-zs_app_browser');await data(ordinaryChallenge);
 assert.deepEqual([authCount(),browsers()],[initial[0]+1,initial[1]+1]);
 const reused=await ordinaryCall('auth/liff/challenge',{}, {cookie:ordinaryBrowser});assert.equal(cookie(reused,'__Host-zs_app_browser'),ordinaryBrowser);const reusedData=await data(reused);assert.deepEqual([authCount(),browsers()],[initial[0]+2,initial[1]+1]);
 const memberExchange=await ordinaryCall('auth/liff/exchange',{challenge:reusedData.challenge,...credentials('member')},{cookie:ordinaryBrowser});
 assert.equal(memberExchange.status,200);assert.deepEqual(await memberExchange.json(),{ok:true});
 const memberHeaders={cookie:ordinaryBrowser+'; '+cookie(memberExchange,'__Host-zs_app_session')},memberSession=await data(await ordinaryCall('auth/session',undefined,memberHeaders));
 assert.equal(memberSession.active,true);assert.equal(memberSession.admin,false);assert.equal(memberSession.role,'member');assert.equal(memberSession.tournamentEntryAvailable,true);
 const mh={...memberHeaders,'x-csrf-token':memberSession.csrfToken};
 assert.equal((await ordinaryCall('tournament-entry/document-read',pdfBody,mh)).status,403);
 const memberStart=events.filter(x=>x[0]==='request').length,mp=await data(await ordinaryCall('tournament-entry/list',publicPdf,mh));
 assert.equal(events.filter(x=>x[0]==='request').length-memberStart,5,'exact public PDF D1 round trips');
 assert.equal(mp.actorMemberId,memberSession.memberId);assert.equal(mp.version,readKey.version);assert.equal(mp.contentHash,manifest.contentHash);assert.equal(createHash('sha256').update(Buffer.from(mp.fileBase64,'base64')).digest('hex'),manifest.contentHash);
 const mBinaryStart=events.filter(x=>x[0]==='request').length,mBinaryResponse=await ordinaryCall('tournament-entry/list',publicPdf,{...mh,...acceptPdf}),mBinary=await T.readPdfEnvelope(mBinaryResponse);
 assert.equal(events.filter(x=>x[0]==='request').length-mBinaryStart,5);assert.equal(mBinary.actorMemberId,memberSession.memberId);assert.equal(mBinary.version,readKey.version);assert.equal(createHash('sha256').update(mBinary.fileBytes).digest('hex'),manifest.contentHash);assert.ok(![...mBinaryResponse.headers.values()].includes(memberSession.memberId));
 const privateBinary=await ordinaryCall('tournament-entry/document-read',pdfBody,{...mh,...acceptPdf});assert.equal(privateBinary.status,403);assert.match(privateBinary.headers.get('content-type'),/^application\/json/);

 const memberSh=createHash('sha256').update(cookie(memberExchange,'__Host-zs_app_session').split('=')[1]).digest('hex');
 beforePdfPost=()=>sql.prepare("UPDATE app_liff_sessions SET revoked_at=? WHERE session_hash=?").run(Math.floor(+now/1000),memberSh);
 denial=await ordinaryCall('tournament-entry/list',publicPdf,{...mh,...acceptPdf});assert.notEqual(denial.status,200);assert.match(denial.headers.get('content-type'),/^application\/json/);assert.equal(beforePdfPost,null);assert.ok(!(await denial.text()).includes('fileBase64'));sql.prepare('UPDATE app_liff_sessions SET revoked_at=NULL WHERE session_hash=?').run(memberSh);
 const uploadCount=sql.prepare('SELECT COUNT(*) n FROM app_entry_upload_sets').get().n;
 assert.equal((await ordinaryCall('tournament-entry/upload-begin',{}, {...memberHeaders,'x-csrf-token':'bad'})).status,403);
 assert.equal((await ordinaryCall('tournament-entry/upload-begin',{}, {...memberHeaders,'x-csrf-token':memberSession.csrfToken})).status,403);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM app_entry_upload_sets').get().n,uploadCount);
 // Joined LIFF pre-read is an optimization, not a new authorization proof.
 const bHash=createHash('sha256').update(ordinaryBrowser.split('=')[1]).digest('hex');
 const previousWindow=sql.prepare('SELECT * FROM app_session_windows WHERE browser_hash=?').get(bHash);
 now.setTime(now.getTime()+2000);
 const refresh=await ordinaryCall('auth/liff/challenge',{}, {cookie:ordinaryBrowser}),freshChallenge=(await data(refresh)).challenge;
 const preRefresh=events.length,rotated=await ordinaryCall('auth/liff/exchange',{challenge:freshChallenge,...credentials('member')},{cookie:ordinaryBrowser});
 assert.equal(rotated.status,200);assert.deepEqual(await rotated.json(),{ok:true});
 const exchangeSql=events.slice(preRefresh).filter(x=>x[0]==='prepare').map(x=>x[1]);
 assert.equal(exchangeSql.filter(q=>q.includes('LEFT JOIN app_session_windows w ON w.browser_hash=b.browser_hash')).length,1);
 assert.equal(exchangeSql.filter(q=>q.startsWith('SELECT session_hash,source,subject_fingerprint,started_at,last_used_at FROM app_session_windows')).length,0);
 assert.ok(exchangeSql.some(q=>q.includes('APP_SESSION_WINDOW_CHANGED')&&q.includes('session_hash=? AND source=? AND subject_fingerprint=? AND started_at=? AND last_used_at=?')));
 const rotatedWindow=sql.prepare('SELECT * FROM app_session_windows WHERE browser_hash=?').get(bHash);
 assert.equal(rotatedWindow.started_at,previousWindow.started_at);assert.equal(rotatedWindow.subject_fingerprint,previousWindow.subject_fingerprint);assert.notEqual(rotatedWindow.session_hash,previousWindow.session_hash);
 assert.equal((await ordinaryCall('auth/session',undefined,memberHeaders)).status,401);
 const rotatedHeaders={cookie:ordinaryBrowser+'; '+cookie(rotated,'__Host-zs_app_session')};assert.equal((await data(await ordinaryCall('auth/session',undefined,rotatedHeaders))).active,true);
 // A concurrent legitimate idle touch after the joined read must still
 // invalidate the exact prior-window CAS; no new session is minted.
 now.setTime(now.getTime()+2000);
 const raced=await ordinaryCall('auth/liff/challenge',{}, {cookie:ordinaryBrowser}),raceChallenge=(await data(raced)).challenge;
 const current=sql.prepare('SELECT * FROM app_session_windows WHERE browser_hash=?').get(bHash);
 beforeIssueBatch=()=>sql.prepare('UPDATE app_session_windows SET last_used_at=? WHERE browser_hash=? AND session_hash=?').run(current.last_used_at+1,bHash,current.session_hash);
 const denied=await ordinaryCall('auth/liff/exchange',{challenge:raceChallenge,...credentials('member')},{cookie:ordinaryBrowser});assert.equal(denied.status,401);
 assert.equal(beforeIssueBatch,null);assert.equal(sql.prepare('SELECT session_hash FROM app_session_windows WHERE browser_hash=?').get(bHash).session_hash,current.session_hash);
 assert.equal((await data(await ordinaryCall('auth/session',undefined,rotatedHeaders))).active,true);
 sql.close();console.log('PASS actual transfer BFF, combined fixture/integration proof, ordinary-origin rejection, auth/CSRF, fixed 82-call PDF transfer full SHA, no live evidence');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
