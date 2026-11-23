'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {handleAppNativeScheduleReadHttp:handle}=
    await import('../d1-staging/app-native/schedule-http.mjs');
  const SUBJECT='U'+'c'.repeat(32);
  const clock=new Date('2026-11-23T15:30:00Z'); // 2026/11/24 JST
  const claims={iss:'https://access.line.me',aud:'1234567890',
    sub:SUBJECT,exp:Math.floor(clock.getTime()/1000)+3600};
  const events=[];
  const fetchImpl=async(url,opts)=>{
    events.push({url,opts});
    assert.equal(url,'https://api.line.me/oauth2/v2.1/verify');
    assert.equal(opts.method,'POST');
    assert.equal(opts.redirect,'manual');
    assert.equal(opts.cache,'no-store');
    assert.match(opts.body,/client_id=1234567890/);
    return new Response(JSON.stringify(claims),{
      status:200,headers:{'content-type':'application/json'}});
  };
  const rows=[{practice_id:'PR-test12345',practice_date:'2026-11-24',
    place:'架空体育館',start_time:'09:00',end_time:'12:00',hours:3,
    enabled:0,remark:'',version:1}];
  const sqlCalls=[];
  const db={prepare(sql){return {bind(...args){
    sqlCalls.push({sql,args});
    return {
      async first(){return {member_id:'M-SYN'};},
      async all(){return {success:true,results:rows};}
    };
  }};}};
  const env={APP_NATIVE_READ_ENABLED:'true',
    APP_NATIVE_ALLOWED_ORIGIN:'https://fixture.example',
    LINE_LOGIN_CHANNEL_ID:'1234567890',APP_NATIVE_DB:db};
  const req=(body='{}',init={})=>new Request('https://worker.fixture/d1-app/v1/schedule/list',{
    method:init.method||'POST',headers:{
      origin:init.origin===undefined?'https://fixture.example':init.origin,
      'content-type':init.contentType||'application/json',
      ...(init.token===false?{}:{authorization:'Bearer '+(init.token||'x'.repeat(50))})
    },...(init.method==='GET'||init.method==='OPTIONS'?{}:{body})});
  const run=async(request=req(),e=env,fetcher=fetchImpl)=>{
    const res=await handle(request,e,{fetchImpl:fetcher,now:clock});
    return {status:res.status,headers:res.headers,json:res.status===204?null:await res.json()};
  };
  const yes=await run();
  assert.equal(yes.status,200);
  assert.equal(yes.headers.get('access-control-allow-origin'),'https://fixture.example');
  assert.equal(yes.headers.get('cache-control'),'no-store');
  assert.equal(yes.json.data.schedules[0].enabled,false,
    'confirmed/unconfirmed disclosure differs from attendance eligibility');
  assert.deepEqual(sqlCalls.map(x=>x.args),[[SUBJECT],['2026-11-24',SUBJECT]]);
  assert.match(sqlCalls[1].sql,/EXISTS \(SELECT 1 FROM members WHERE line_user_id = \? AND active = 1\)/);
  assert.equal(events.length,1);

  for(const request of [
    req('{"role":"admin"}'),req('{"today":"2040-01-01"}'),
    req('{"lineUserId":"Uspoof"}'),req('not-json'),req(''),
  ])assert.equal((await run(request)).status,400);
  assert.equal((await run(req('{}',{method:'GET'}))).status,405);
  assert.equal((await run(req('{}',{token:false}))).status,401);
  assert.equal((await run(req('{}',{origin:'https://evil.example'}))).status,403);
  assert.equal((await run(req('{}',{origin:''}))).status,403);
  assert.equal((await run(req(),{...env,APP_NATIVE_READ_ENABLED:'false'})).status,503);
  assert.equal((await run(req(),{...env,APP_NATIVE_ALLOWED_ORIGIN:'https://*.example'})).status,403);
  assert.equal((await run(req(),{...env,APP_NATIVE_DB:null})).status,503);
  assert.equal((await run(req(),{...env,LINE_LOGIN_CHANNEL_ID:'wrong'})).status,401);
  assert.equal((await run(req(),env,async()=>new Response(null,{status:302}))).status,401);
  assert.equal((await run(req(),env,async()=>{throw Error('token secret');})).status,401);
  for(const patch of [
    {aud:'not-our-channel'}, {iss:'https://evil.example'},
    {exp:Math.floor(clock.getTime()/1000)-1},{sub:'Uinvalid'}
  ]){
    const localClaims={...claims,...patch};
    assert.equal((await run(req(),env,
      async()=>new Response(JSON.stringify(localClaims),{status:200}))).status,401);
  }
  const inactive={prepare(sql){return {bind(){return {
    async first(){return null;}, async all(){throw Error('forbidden continuation');}
  };}}}};
  assert.equal((await run(req(),{...env,APP_NATIVE_DB:inactive})).status,403);
  const broken={prepare(sql){return {bind(){return {
    async first(){throw Error('SQL error with secrets');}
  };}}}};
  const failed=await run(req(),{...env,APP_NATIVE_DB:broken});
  assert.equal(failed.status,503);
  assert.ok(!JSON.stringify(failed.json).includes('secrets'));
  const preflight=await run(req('{}',{method:'OPTIONS'}));
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get('access-control-allow-methods'),'POST,OPTIONS');
  const main=require('node:fs').readFileSync(require('node:path').join(
    __dirname,'../cloudflare-worker/worker.js'),'utf8');
  assert.doesNotMatch(main,/schedule-http|app-native\/schedule-add|APP_NATIVE_READ_ENABLED/);
  console.log('APP_NATIVE schedule real LINE verify boundary + D1 read tests PASS (offline mock; not deployed)');
})().catch(error=>{console.error(error);process.exitCode=1;});
