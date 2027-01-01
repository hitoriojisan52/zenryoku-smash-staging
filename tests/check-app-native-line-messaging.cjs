'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),{createHmac}=require('node:crypto');
(async()=>{
 const {handleLineWebhook,readLineParticipants,LINE_WEBHOOK_PATH,sendVisitorNotification}=await import('../d1-staging/app-native/line-messaging.mjs');
 const {handleBusinessStage,handleBusinessStageScheduled}=await import('../d1-staging/app-native/business-stage-worker.mjs');
 const sql=new DatabaseSync(':memory:');
 sql.exec("CREATE TABLE members(member_id TEXT,line_user_id TEXT,active INT,display_name TEXT,name_kana TEXT); CREATE TABLE practices(practice_id TEXT,practice_date TEXT,place TEXT,start_time TEXT,end_time TEXT,hours INT,enabled INT,remark TEXT,version INT); CREATE TABLE attendances(practice_id TEXT,participant_id TEXT,display_name TEXT,name_kana TEXT,category TEXT,attending INT,remark TEXT);");
 const sub='U'+'a'.repeat(32),unknown='U'+'b'.repeat(32),bot='U'+'c'.repeat(32),now=new Date('2026-11-24T15:30:00Z');
 sql.prepare("INSERT INTO members VALUES(?,?,1,'架空本人','カクウ')").run('M1',sub);
 sql.exec("INSERT INTO practices VALUES('PR-past','2026-11-24','過去体育館','09:00','12:00',3,1,'過去備考',1),('PR-open','2026-11-25','公開体育館','09:00','12:00',3,1,'部内戦開催日',1),('PR-pending','2026-12-01','未確定体育館','09:00','12:00',3,0,'',1),('PR-empty','2026-12-31','空体育館','09:00','12:00',3,1,'',1); INSERT INTO attendances VALUES('PR-open','M1','旧氏名','カクウ','member',1,''),('PR-open','V1','架空花子','ハナコ','visitor',1,'備考'||char(10)||'続き'),('PR-open','V2','架空欠席','ケッセキ','student',0,''),('PR-pending','V3','架空受付前','ウケツケ','visitor',1,''),('PR-past','V4','架空過去','カコ','visitor',1,'');");
 let reads=0;
 const db={prepare(q){assert.match(q,/^SELECT /);return {bind(...v){return {async first(){reads++;return sql.prepare(q).get(...v)||null},async all(){reads++;return {success:true,results:sql.prepare(q).all(...v)}}}}}}};
 const env={ZS_APP_STAGE_MESSAGING_ENABLED:'true',APP_NATIVE_MESSAGING_BOT_ID:bot,APP_NATIVE_MESSAGING_SECRET:'1'.repeat(32),APP_NATIVE_MESSAGING_CHANNEL_ID:'9999999999',LINE_LOGIN_CHANNEL_ID:'8888888888',APP_NATIVE_LINE_CHANNEL_SECRET:'2'.repeat(32),APP_NATIVE_BFF_DB:db};
 const sent=[],token='T'.repeat(60);let tokenCalls=0;
 const fetchImpl=async(u,o)=>{assert.equal(o.redirect,'manual');if(u==='https://api.line.me/oauth2/v3/token'){tokenCalls++;assert.deepEqual(Object.fromEntries(new URLSearchParams(o.body)),{grant_type:'client_credentials',client_id:env.APP_NATIVE_MESSAGING_CHANNEL_ID,client_secret:env.APP_NATIVE_MESSAGING_SECRET});return Response.json({access_token:token,token_type:'Bearer',expires_in:900});}assert.equal(u,'https://api.line.me/v2/bot/message/reply');assert.equal(o.headers.authorization,'Bearer '+token);sent.push(JSON.parse(o.body));return Response.json({});};
 const options={clock:()=>now,fetchImpl};
 const event=(text='日程確認',over={})=>({type:'message',mode:'active',source:{type:'user',userId:sub},message:{type:'text',text},timestamp:now.getTime(),replyToken:'r'.repeat(32),deliveryContext:{isRedelivery:false},...over});
 const signed=(events,{dest=bot,signature,body,extra={}}={})=>{body=body??JSON.stringify({destination:dest,events});return new Request('https://example.invalid'+LINE_WEBHOOK_PATH,{method:'POST',headers:{'x-line-signature':signature??createHmac('sha256',env.APP_NATIVE_MESSAGING_SECRET).update(body).digest('base64'),...extra},body});};
 const run=(events,opts)=>handleLineWebhook(signed(events,opts),env,options);
 assert.equal((await run([])).status,200);assert.equal(reads,0);assert.equal(sent.length,0);assert.equal(tokenCalls,0);
 assert.equal((await run([event()],{signature:'wrong'})).status,401);assert.equal((await run([event()],{dest:unknown})).status,403);
 assert.equal((await run([event()],{extra:{cookie:'browser'}})).status,404);
 assert.equal((await handleLineWebhook(signed([event()]),{...env,ZS_APP_STAGE_MESSAGING_ENABLED:'false'},options)).status,404);
 assert.equal((await handleLineWebhook(signed([event()]),{...env,APP_NATIVE_MESSAGING_SECRET:env.APP_NATIVE_LINE_CHANNEL_SECRET},options)).status,404);
 assert.equal(reads,0);assert.equal(sent.length,0);
 assert.equal((await run([event(),event('参加者一覧',{source:{type:'group',userId:sub}}),event('参加者一覧',{replyToken:'z'.repeat(32),deliveryContext:{isRedelivery:true}}),event('参加者一覧',{replyToken:'k'.repeat(32),timestamp:now.getTime()-300000}),event('参加者一覧',{replyToken:'q'.repeat(32),mode:'standby'}),event()])).status,200);
 assert.equal(sent.length,1);let msg=sent[0].messages[0].text;assert.match(msg,/【練習日程一覧】\n■2026年11月\n\n📅 2026\/11\/25\(水\) 【受付中】\n🕒 9:00～12:00\n📍 公開体育館\n📝 部内戦開催日/);assert.match(msg,/📅 2026\/12\/01\(火\)\n🕒 9:00～12:00\n📍 未確定体育館/);assert.doesNotMatch(msg,/過去体育館|過去備考|PR-open|【受付前】/);
 assert.equal((await run([event('参加者一覧')])).status,200);msg=sent.at(-1).messages[0].text;
 assert.match(msg,/【現在の参加予定一覧】/);assert.match(msg,/■ 2026\/11\/25\(水\)9:00～12:00@公開体育館\(計2名\)/);assert.match(msg,/\n1\. 架空本人\n/);assert.match(msg,/\n2\. 架空花子 \[ビ\] ※備考 続き/);assert.match(msg,/■ 2026\/12\/31\(木\)9:00～12:00@空体育館\(計0名\)\n  まだ参加登録はありません/);assert.doesNotMatch(msg,/旧氏名|架空欠席|架空受付前|架空過去|M1|V1/);
 for(const command of ['日程確認','参加者一覧']){assert.equal((await run([event(command,{source:{type:'user',userId:unknown}})])).status,200);assert.match(sent.at(-1).messages[0].text,/利用登録済み/);}
 sql.exec('UPDATE members SET active=0');await assert.rejects(()=>readLineParticipants(db,sub,now),/forbidden/);
 assert.equal((await run([event('参加者一覧')])).status,200);assert.match(sent.at(-1).messages[0].text,/利用登録済み/);
 let attempt=0;assert.equal((await handleLineWebhook(signed([event()]),env,{clock:()=>now,fetchImpl:async(u,o)=>{if(u.endsWith('/oauth2/v3/token'))return fetchImpl(u,o);attempt++;throw Error('unknown');}})).status,200);assert.equal(attempt,1);
 // Actual recipient selection is read-only and based on current roles.
 sql.exec('ALTER TABLE members ADD COLUMN is_admin INT DEFAULT 0; UPDATE members SET active=1;');
 const admin1='U'+'d'.repeat(32),admin2='U'+'e'.repeat(32),inactive='U'+'f'.repeat(32);
 sql.prepare('INSERT INTO members VALUES(?,?,1,?,?,1)').run('M2',admin1,'架空管理一','カクウ');
 sql.prepare('INSERT INTO members VALUES(?,?,1,?,?,1)').run('M3',admin2,'架空管理二','カクウ');
 sql.prepare('INSERT INTO members VALUES(?,?,0,?,?,1)').run('M4',inactive,'架空退会','カクウ');
 // Hidden keyword: exact 1:1 only, scope and live member check, no reply if disabled.
 sql.exec("CREATE TABLE app_smash_publication(singleton_key TEXT PRIMARY KEY,scope TEXT,version INT); INSERT INTO app_smash_publication VALUES('smash','developer',1); CREATE TABLE app_smash_publication_members(member_id TEXT PRIMARY KEY); CREATE TABLE app_developer_accounts(member_id TEXT,elevated INT,phrase_hash TEXT); INSERT INTO app_developer_accounts VALUES('M2',1,'fictional')");
 const myEnv={...env,APP_NATIVE_MY_SMASH_ENABLED:'true',APP_NATIVE_LIFF_ID:'2012771887-50YzlwL5'};
 const myRun=e=>handleLineWebhook(signed([e]),myEnv,options);
 let beforeSmash=sent.length;
 await run([event('ガチャ')]);await myRun(event('マイ☆スマッシュ'));await myRun(event('ガチャ',{source:{type:'group',userId:admin1}}));await myRun(event('ガチャを開く',{source:{type:'user',userId:admin1}}));assert.equal(sent.length,beforeSmash);
 for(const word of ['マイ☆スマッシュ','マイ★スマッシュ','マイスマッシュ','まいすまっしゅ','ガチャ']){await myRun(event(' '+word+' ',{source:{type:'user',userId:admin1}}));assert.match(sent.at(-1).messages[0].text,/entry=mySmash$/);}
 assert.equal(sent.length,beforeSmash+5);
 sql.exec("UPDATE app_smash_publication SET scope='limited'; INSERT INTO app_smash_publication_members VALUES('M1')");
 await myRun(event('ガチャ'));assert.match(sent.at(-1).messages[0].text,/entry=mySmash$/);
 beforeSmash=sent.length;await myRun(event('ガチャ',{source:{type:'user',userId:inactive}}));assert.equal(sent.length,beforeSmash);
 console.log('My Smash keyword: five exact commands, signed 1:1, scope, inactive exclusion, default off PASS');
 const pushes=[];const noticeFetch=async(u,o)=>{if(u.endsWith('/oauth2/v3/token'))return fetchImpl(u,o);assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');assert.match(o.headers['X-Line-Retry-Key'],/^[a-f0-9-]{36}$/i);pushes.push({url:u,body:JSON.parse(o.body)});return Response.json({});};
 const notice={kind:'request',ownerMemberId:'M1',date:'2026-11-25',place:'架空体育館',name:'架空ビジター',kana:'',memo:'経験あり',status:'pending',contactNote:'初参加です。\nよろしくお願いします。'};
 assert.equal(await sendVisitorNotification(env,notice,{fetchImpl:noticeFetch}),'accepted');
 assert.match(pushes[0].url,/multicast$/);assert.deepEqual(pushes[0].body.to,[admin1,admin2]);assert.doesNotMatch(pushes[0].body.messages[0].text,/M1|氏名カナ/);assert.match(pushes[0].body.messages[0].text,/連絡事項：初参加です。\nよろしくお願いします。/);
 assert.equal(await sendVisitorNotification(env,{...notice,kind:'decision',status:'approved',contactNote:'当日は受付へ'},{fetchImpl:noticeFetch}),'accepted');
 assert.match(pushes[1].url,/push$/);assert.equal(pushes[1].body.to,sub);assert.match(pushes[1].body.messages[0].text,/連絡事項：当日は受付へ/);
 assert.equal(await sendVisitorNotification({...env,ZS_APP_STAGE_MESSAGING_ENABLED:'false'},notice,{fetchImpl:noticeFetch}),'unconfirmed');assert.equal(pushes.length,2);
 sql.exec("UPDATE members SET is_admin=0 WHERE active=1");assert.equal(await sendVisitorNotification(env,notice,{fetchImpl:noticeFetch}),'no_admin');assert.equal(pushes.length,2);
 sql.exec("UPDATE members SET active=0 WHERE member_id='M1'");assert.equal(await sendVisitorNotification(env,notice,{fetchImpl:noticeFetch}),'unconfirmed');assert.equal(pushes.length,2);
 console.log('Visitor notification current admin/owner only, inactive exclusion and bounded LINE acceptance PASS');
 const origin='https://zenryoku-smash-app-native-business-stage.example.workers.dev';
 const stage={...env,APP_NATIVE_BFF_ORIGIN:origin,APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',ZS_APP_STAGE_AUTH_ONLY:'true',APP_NATIVE_BFF_DB:{prepare(){return {bind(){return {first:async()=>({marker:'ZS_APP_NATIVE_BUSINESS_STAGE_20261124'})}}}}}};
 assert.equal((await handleBusinessStage(new Request(origin+LINE_WEBHOOK_PATH,{method:'POST',body:'{}'}),stage,options)).status,404);
 const deployment=require('../scripts/app-native-messaging-deploy.cjs'),stageDeploy=require('../scripts/app-native-business-stage.cjs');
 const dEnv={ZS_APP_STAGE_MESSAGING_CHANNEL_ID:env.APP_NATIVE_MESSAGING_CHANNEL_ID,ZS_APP_STAGE_MESSAGING_SECRET:env.APP_NATIVE_MESSAGING_SECRET};
 const c={origin,channel:env.LINE_LOGIN_CHANNEL_ID,messaging:deployment.config(dEnv,env.LINE_LOGIN_CHANNEL_ID,env.APP_NATIVE_LINE_CHANNEL_SECRET)};
 assert.equal(deployment.config({},c.channel,env.APP_NATIVE_LINE_CHANNEL_SECRET),null);
 assert.throws(()=>deployment.config({...dEnv,ZS_APP_STAGE_MESSAGING_CHANNEL_ID:''},c.channel,env.APP_NATIVE_LINE_CHANNEL_SECRET),/CONFIG_CHANNEL_MISSING/);
 assert.throws(()=>deployment.config({...dEnv,ZS_APP_STAGE_MESSAGING_SECRET:''},c.channel,env.APP_NATIVE_LINE_CHANNEL_SECRET),/CONFIG_SECRET_MISSING/);
 assert.throws(()=>deployment.config({...dEnv,ZS_APP_STAGE_MESSAGING_CHANNEL_ID:'not-a-channel'},c.channel,env.APP_NATIVE_LINE_CHANNEL_SECRET),/CONFIG_CHANNEL_INVALID/);
 assert.throws(()=>deployment.config({...dEnv,ZS_APP_STAGE_MESSAGING_SECRET:'invalid'},c.channel,env.APP_NATIVE_LINE_CHANNEL_SECRET),/CONFIG_SECRET_INVALID/);
 assert.throws(()=>deployment.config({...dEnv,ZS_APP_STAGE_MESSAGING_CHANNEL_ID:c.channel},c.channel,env.APP_NATIVE_LINE_CHANNEL_SECRET),/CONFIG_CHANNEL_FORBIDDEN/);
 assert.throws(()=>deployment.config({...dEnv,ZS_APP_STAGE_MESSAGING_SECRET:env.APP_NATIVE_LINE_CHANNEL_SECRET},c.channel,env.APP_NATIVE_LINE_CHANNEL_SECRET),/CONFIG_SECRET_FORBIDDEN/);
 assert.equal(deployment.fromSurface(c,{settings:{bindings:[]}}),null);
 const bindings=deployment.bindings(c,bot);assert.equal(deployment.fromSurface(c,{settings:{bindings}}),bot);
 assert.throws(()=>deployment.fromSurface(c,{settings:{bindings:bindings.slice(0,3)}}),/SURFACE/);
 const push={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push'};
 stageDeploy.manual({...push,ZS_APP_STAGE_MESSAGING_ACTIVATION:'20261125-messaging-test-approved'},'enable-messaging');
 stageDeploy.manual({...push,ZS_APP_STAGE_RICH_MENU_ACTIVATION:'20261125-rich-menu-approved'},'enable-rich-menu');
 assert.throws(()=>stageDeploy.manual(push,'enable-rich-menu'),/MANUAL_MAIN_ONLY/);
 assert.throws(()=>stageDeploy.manual({...push,GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_RICH_MENU_ACTIVATION:'20261125-rich-menu-approved'},'enable-rich-menu'),/MANUAL_MAIN_ONLY/);
 assert.throws(()=>stageDeploy.manual(push,'enable-messaging'),/MANUAL_MAIN_ONLY/);
 assert.throws(()=>stageDeploy.manual({...push,GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_MESSAGING_ACTIVATION:'20261125-messaging-test-approved'},'enable-messaging'),/MANUAL_MAIN_ONLY/);
 let endpoint=null,puts=0,tests=0,botName=deployment.BOT_NAME,validTest=true,unknownWrite=false;
 const endpointUrl=origin+LINE_WEBHOOK_PATH;
 const fake=async(u,o)=>{
  if(u.endsWith('/oauth2/v3/token'))return fetchImpl(u,o);
  assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+token);assert.equal(o.headers['content-type'],'application/json');
  if(u.endsWith('/v2/bot/info'))return Response.json({displayName:botName,userId:bot,basicId:'@test123',chatMode:'bot'});
  if(u.endsWith('/webhook/test')){tests++;assert.deepEqual(JSON.parse(o.body),{endpoint:endpointUrl});return Response.json({success:validTest,statusCode:validTest?200:401});}
  if(u.endsWith('/webhook/endpoint')&&o.method==='GET')return endpoint===null?Response.json({}, {status:404}):Response.json({endpoint,active:false});
  if(u.endsWith('/webhook/endpoint')&&o.method==='PUT'){puts++;assert.deepEqual(JSON.parse(o.body),{endpoint:endpointUrl});endpoint=endpointUrl;if(unknownWrite)throw Error('unknown');return Response.json({});}
  throw Error('Unexpected provider call');
 };
 botName='other';await assert.rejects(()=>deployment.preflight(c,null,fake),/BOT_IDENTITY/);botName=deployment.BOT_NAME;
 endpoint='https://old.invalid/webhook';await assert.rejects(()=>deployment.preflight(c,null,fake),/OTHER_ENDPOINT/);assert.equal(puts,0);
 endpoint=null;const proof=await deployment.preflight(c,null,fake);assert.equal(proof.bot,bot);assert.equal(proof.basicId,'@test123');assert.equal(proof.chatMode,'bot');validTest=false;
 await assert.rejects(()=>deployment.configure(c,proof,fake,{wait:async()=>{}}),/SIGNED_TEST_FAILED/);assert.equal(puts,0);
 validTest=true;assert.deepEqual(await deployment.configure(c,proof,fake,{wait:async()=>{}}),{active:false});assert.equal(puts,1);
 assert.deepEqual(await deployment.configure(c,await deployment.preflight(c,bot,fake),fake,{wait:async()=>{}}),{active:false});assert.equal(puts,1);
 endpoint=null;unknownWrite=true;await assert.rejects(()=>deployment.configure(c,proof,fake,{wait:async()=>{}}),/API_UNKNOWN/);assert.equal(puts,2);assert.equal(endpoint,endpointUrl);
 assert.ok(await deployment.inspectGate(c,false,async()=>new Response(null,{status:404})));
 assert.ok(await deployment.inspectGate(c,true,async()=>new Response(null,{status:401})));
 assert.equal(await deployment.inspectGate(c,true,async()=>new Response(null,{status:200})),false);
 await stageDeploy.upload(c,'export default {}',async(u,o)=>{const meta=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(meta.bindings,bindings);assert.deepEqual(meta.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);return Response.json({success:true});},{preserve:true,pdfAssets:{jwt:'fictional',config:{}},messagingBot:bot});
 // Notification-only fictional SQLite fixture; the injected provider never
 // reaches a network. Reuse the existing fake credential/token fixture.
 const {runNotifications,thirdDay,NOTIFICATION_CRON,notificationFollowSendEnabled,notificationSendEnabled,applicationNotificationSendEnabled,notificationFollowReadinessSql,readNotificationFollowPlan}=await import('../d1-staging/app-native/notifications.mjs');
 const nd=new DatabaseSync(':memory:');
 nd.exec("CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INT,display_name TEXT); CREATE TABLE practices(practice_id TEXT PRIMARY KEY,practice_date TEXT,place TEXT,start_time TEXT,end_time TEXT,enabled INT,confirm_operation_id TEXT); CREATE TABLE ledger_rows(row_id TEXT,practice_id TEXT,kind TEXT,status TEXT,ledger_date TEXT,publish_operation_id TEXT); CREATE TABLE attendances(practice_id TEXT,participant_id TEXT,attending INT); CREATE TABLE match_delete_archive_chunks(practice_id TEXT,status TEXT); CREATE TABLE withdrawal_history(member_id TEXT); CREATE TABLE participant_action_archive(participant_id TEXT,status TEXT); CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INT); INSERT INTO app_setup_state VALUES('app','ready',2);");
 nd.exec(require('node:fs').readFileSync(require('node:path').join(__dirname,'../d1-staging/app-native/notification-candidate.sql'),'utf8'));
 const ndb={prepare(s){
  return {bind(...v){
   return {
    async first(){return nd.prepare(s).get(...v)||null;},
    async all(){return {success:true,results:nd.prepare(s).all(...v)};},
    async run(){return {success:true,meta:{changes:Number(nd.prepare(s).run(...v).changes)}};}
   };
  }};
 }};
 const people=[sub,admin1,admin2,inactive,unknown,bot];
 people.forEach((u,i)=>nd.prepare('INSERT INTO members VALUES(?,?,?,?)').run('M-N'+i,u,i===3?0:1,'架空会員'+i));
 nd.exec("INSERT INTO app_notification_preferences VALUES('M-N4',0,1); INSERT INTO withdrawal_history VALUES('M-N5'); UPDATE app_notification_settings SET group_enabled=1;");
 function practice(pid,date,enabled=1,ledger='open'){nd.prepare('INSERT INTO practices VALUES(?,?,?,?,?,?,?)').run(pid,date,'架空会場','09:00','13:00',enabled,'PUB-'+pid);nd.prepare('INSERT INTO ledger_rows VALUES(?,?,?,?,?,?)').run('P-'+pid,pid,'practice',ledger,date,'PUB-'+pid);}
 practice('PR-FOLLOW1','2026-11-28');practice('PR-CLOSED1','2026-11-28',1,'confirmed');practice('PR-FUTURE1','2026-12-05');practice('PR-HIDDEN1','2026-12-06',0);practice('PR-PAST000','2026-11-24');
 nd.exec("INSERT INTO attendances VALUES('PR-FOLLOW1','M-N1',1),('PR-FOLLOW1','M-N2',0);");
 const group=bot.replace(/^U/,'C'),ne={...env,APP_NATIVE_BFF_DB:ndb,APP_NATIVE_NOTIFICATION_ENABLED:'true',APP_NATIVE_NOTIFICATION_SEND_ENABLED:'true',APP_NATIVE_NOTIFICATION_GROUP_ID:group,APP_NATIVE_LIFF_ID:'1234567890-fixtureid'};
 let ntime=new Date('2026-11-25T03:00:20Z'),used=100,failSend=false;const notifications=[];
 const nfetch=async(u,o)=>{
  if(u.endsWith('/oauth2/v3/token'))return fetchImpl(u,o);
  assert.equal(o.redirect,'manual');
  if(u.endsWith('/quota'))return Response.json({type:'limited',value:200});
  if(u.endsWith('/quota/consumption'))return Response.json({totalUsage:used});
  if(u.endsWith('/summary'))return Response.json({groupId:group,groupName:'架空グループ'});
  if(u.endsWith('/members/count'))return Response.json({count:30});
  assert.match(u,/\/message\/(push|multicast)$/);assert.equal(o.method,'POST');assert.ok(o.headers['X-Line-Retry-Key']);
  notifications.push({url:u,body:JSON.parse(o.body)});if(failSend)throw Error('lost response');return Response.json({});
 };
 const runN=()=>runNotifications({cron:NOTIFICATION_CRON,scheduledTime:ntime.getTime()},ne,{clock:()=>ntime,fetchImpl:nfetch});
 const result=await runN();assert.equal(result.entries,2);assert.equal(notifications.length,2);
 assert.equal(notifications[0].body.to,group);assert.deepEqual(notifications[0].body.messages[0].substitution,{all:{type:'mention',mentionee:{type:'all'}}});
 const gm=notifications[0].body.messages;
 assert.equal(gm.length,2);assert.equal(gm[0].type,'textV2');assert.equal(gm[0].text,'{all}\n練習参加受付開始のお知らせ');
 assert.equal(gm[1].type,'flex');assert.equal(gm[1].contents.type,'bubble');
 const groupCard=JSON.stringify(gm[1].contents);
 assert.match(groupCard,/11\/28\(土\)/);assert.match(groupCard,/12\/5\(土\)/);assert.doesNotMatch(groupCard,/12\/6|11\/24/);
 assert.match(groupCard,/2026年11月/);assert.match(groupCard,/2026年12月/);assert.match(groupCard,/9:00～13:00/);assert.match(groupCard,/架空会場/);
 assert.equal(gm[1].contents.header.backgroundColor,'#102B49');
 assert.equal(gm[1].contents.footer.contents[0].action.label,'参加予定を回答する');
 assert.equal(gm[1].contents.footer.contents[0].action.uri,'https://liff.line.me/1234567890-fixtureid?entry=attendance');
 assert.equal(notifications[1].body.messages[1].type,'template');
 const {groupMessages}=await import('../d1-staging/app-native/notifications.mjs');
 const fixtureRows=Array.from({length:120},(_,i)=>({practice_id:'PR-FLEX-'+String(i).padStart(3,'0'),practice_date:new Date(Date.UTC(2027,0,1+i)).toISOString().slice(0,10),place:'会場',start_time:'09:00',end_time:'13:00'}));
 const many=groupMessages(fixtureRows,ne);assert.equal(many.length,5);assert.equal(many.filter(m=>m.type==='flex').length,4);
 assert.equal(many.slice(1).reduce((n,m)=>n+m.contents.body.contents.filter(c=>c.type==='box'&&c.contents.some(t=>t.text==='📍 会場')).length,0),120);
 for(const m of many.slice(1)){assert.ok(Buffer.byteLength(JSON.stringify(m.contents),'utf8')<=30000);assert.equal(m.contents.footer.contents[0].action.uri,gm[1].contents.footer.contents[0].action.uri);}
 assert.equal(groupMessages(fixtureRows.slice(0,30),ne).length,2);assert.equal(groupMessages(fixtureRows.slice(0,31),ne).length,3);
 assert.throws(()=>groupMessages([],ne));assert.throws(()=>groupMessages([...fixtureRows,fixtureRows[0]],ne));
 assert.throws(()=>groupMessages([{...fixtureRows[0],place:''}],ne));assert.throws(()=>groupMessages(fixtureRows.slice(0,1),{...ne,APP_NATIVE_LIFF_ID:'invalid'}));
 const braceCard=groupMessages([{...fixtureRows[0],place:'{会場}'}],ne);assert.ok(JSON.stringify(braceCard[1]).includes('📍 {会場}'));
 assert.equal(notifications[1].body.to,sub);assert.match(notifications[1].body.messages[0].text,/架空会員0さん/);assert.equal((await runN()).skipped,true);assert.equal(notifications.length,2);
 const record=day=>JSON.parse(nd.prepare('SELECT entries_json FROM app_notification_runs WHERE run_date=?').get(day).entries_json);
 assert.deepEqual(record('2026-11-25').map(x=>[x.kind,x.status,x.estimated]),[['group','accepted',30],['follow','accepted',1]]);
 assert.equal(JSON.stringify(record('2026-11-25')).includes(sub),false);
 ntime=new Date('2026-12-02T03:00:20Z');used=170;await runN();assert.equal(record('2026-12-02')[0].reason,'無料枠不足');assert.equal(notifications.length,2);
 practice('PR-UNKNOWN1','2026-12-06');ntime=new Date('2026-12-03T03:00:20Z');used=0;failSend=true;await runN();assert.ok(record('2026-12-03').every(x=>x.status==='unknown'));assert.equal(notifications.length,5);assert.deepEqual(notifications.slice(2).map(x=>x.body.to),[sub,admin1,admin2]);assert.deepEqual(notifications.slice(2).map(x=>x.body.messages[0].text.match(/架空会員\dさん/)?.[0]),['架空会員0さん','架空会員1さん','架空会員2さん']);await runN();assert.equal(notifications.length,5);
 assert.equal(nd.prepare('SELECT COUNT(*) n FROM attendances').get().n,2);
 // 76 eligible targets: two or more slots, late duplicate and revalidation.
 practice('PR-BATCH001','2026-12-10');ntime=new Date('2026-12-07T03:00:20Z');used=0;failSend=false;
 for(let i=0;i<73;i++)nd.prepare('INSERT INTO members VALUES(?,?,?,?)').run('M-B'+String(i).padStart(3,'0'),'U'+String(i+100).padStart(32,'0'),1,'架空追加'+i);
 const beforeBatch=notifications.length;await runN();
 assert.equal(notifications.length-beforeBatch,35);assert.equal(record('2026-12-07').filter(x=>x.status==='queued').length,41);
 assert.equal((await runN()).skipped,true);assert.equal(notifications.length-beforeBatch,35);
 const excluded=record('2026-12-07').find(x=>x.status==='queued').memberId;
 nd.prepare("INSERT INTO attendances VALUES('PR-BATCH001',?,1)").run(excluded);
 ntime=new Date('2026-12-07T03:01:20Z');await Promise.all([runN(),runN()]);
 assert.equal(notifications.length-beforeBatch,69);
 ntime=new Date('2026-12-07T03:02:20Z');await runN();
 assert.equal(notifications.length-beforeBatch,75);
 assert.equal(new Set(notifications.slice(beforeBatch).map(x=>x.body.to)).size,75);
 const batchHistory=record('2026-12-07');assert.equal(batchHistory.filter(x=>x.status==='accepted').length,75);assert.equal(batchHistory.filter(x=>x.reason==='回答済み・通知対象外').length,1);
 assert.ok(batchHistory.every(x=>!Object.hasOwn(x,'memberId')&&!Object.hasOwn(x,'practiceIds')));
 assert.deepEqual([0,1,2].map(slot=>batchHistory.filter(x=>x.slot===slot).length),[35,35,6]);
 assert.ok(batchHistory.every(x=>x.at===new Date(Date.UTC(2026,11,7,3,x.slot,20)).toISOString()));
 assert.equal(nd.prepare("SELECT state FROM app_notification_runs WHERE run_date='2026-12-07'").get().state,'done');
 console.log('Scheduled addressed follow-up: 76 targets, 3 bounded slots, concurrent duplicate, changed answer and no retained IDs PASS');
 // Committed event notifications, entirely fictional and no real LINE calls.
 const {sendMemberApplicationNotification,sendCommittedBusinessNotice}=await import('../d1-staging/app-native/notifications.mjs');
 nd.exec("ALTER TABLE members ADD COLUMN is_admin INT DEFAULT 0; UPDATE members SET is_admin=1 WHERE member_id IN ('M-N1','M-N2','M-N3'); CREATE TABLE operation_audit(operation_id TEXT PRIMARY KEY,operation TEXT,actor_member_id TEXT,timestamp_raw TEXT,target_id TEXT,result_json TEXT); CREATE TABLE registration_requests(request_id TEXT PRIMARY KEY,status TEXT,display_name TEXT,name_kana TEXT); CREATE TABLE visitor_requests(request_id TEXT PRIMARY KEY,status TEXT,version INT,requested_by_member_id TEXT);");
 const eventAudit=(op,operation,target,response)=>nd.prepare('INSERT INTO operation_audit VALUES(?,?,NULL,?,?,?)').run(op,operation,ntime.toISOString(),target,JSON.stringify({response}));
 const applicant={operationId:'OP-APPLY-12345678',requestId:'REQ-12345678',name:'架空申請',kana:'カクウシンセイ',at:ntime.toISOString()};
 nd.prepare("INSERT INTO registration_requests VALUES(?,'pending',?,?)").run(applicant.requestId,applicant.name,applicant.kana);
 eventAudit(applicant.operationId,'member.apply',applicant.requestId,{requestId:applicant.requestId,status:'pending'});
 const preference=(member,kind,prefix,enabled)=>nd.prepare("INSERT INTO operation_audit VALUES(?, 'notification.setting','M-N1',?,?,?)").run('OP-PREF-'+kind+'-'+member,ntime.toISOString(),prefix+member,JSON.stringify({response:{kind,memberId:member,version:1,enabled}}));
 preference('M-N2','adminApplication','notifications:admin:application:',false);
 preference('M-N1','adminVisitor','notifications:admin:visitor:',false);
 // Legacy opt-out is still honored unless an explicit per-kind override exists.
 preference('M-N2','admin','notifications:admin:',false);
 preference('M-N2','adminVisitor','notifications:admin:visitor:',true);
 failSend=false;used=0;const beforeApply=notifications.length,opts={clock:()=>ntime,fetchImpl:nfetch};
 assert.equal(await sendMemberApplicationNotification(ne,applicant,opts),'accepted');
 assert.equal(notifications.at(-1).body.to,admin1);
 assert.match(notifications.at(-1).body.messages[0].text,/氏名：架空申請/);
 assert.match(notifications.at(-1).body.messages[1].template.actions[0].uri,/entry=access$/);
 await sendMemberApplicationNotification(ne,applicant,opts);assert.equal(notifications.length,beforeApply+1);
 const v={kind:'visitor',operationId:'OP-VISITOR-123456',requestId:'VR-12345678',ownerMemberId:'M-N0',name:'架空ビジター',date:'2026-12-06',place:'架空会場',status:'pending'};
 nd.prepare("INSERT INTO visitor_requests VALUES(?,'pending',0,?)").run(v.requestId,v.ownerMemberId);
 eventAudit(v.operationId,'visitor.request',v.requestId,{requestId:v.requestId,version:0,status:'pending'});
 assert.equal(await sendCommittedBusinessNotice(ne,v,{messages:[{type:'text',text:'架空申請通知'}]},opts),'accepted');assert.equal(notifications.at(-1).body.to,admin2);
 const vOff={...v,operationId:'OP-VISITOR-OFF-4567'};eventAudit(vOff.operationId,'visitor.request',vOff.requestId,{requestId:vOff.requestId,version:0,status:'pending'});
 nd.prepare("INSERT INTO operation_audit VALUES(?, 'notification.setting','M-N1',?,'notifications:visitor',?)").run('OP-VISITOR-OFF-123',ntime.toISOString(),JSON.stringify({response:{kind:'visitor',memberId:null,version:1,enabled:false}}));
 assert.equal(await sendCommittedBusinessNotice(ne,vOff,{messages:[{type:'text',text:'架空申請通知'}]},opts),'disabled');
 assert.equal(notifications.length,beforeApply+2);
 const skip=JSON.parse(nd.prepare("SELECT result_json FROM operation_audit WHERE operation_id=?") .get('NCLAIM-'+vOff.operationId).result_json).entry;assert.equal(skip.reason,'設定OFF');
 nd.exec("UPDATE visitor_requests SET status='approved',version=1");
 const decision={...v,kind:'decision',operationId:'OP-DECISION-123456',status:'approved'};
 eventAudit(decision.operationId,'visitor.decide',v.requestId,{requestId:v.requestId,version:1,status:'approved'});
 assert.equal(await sendCommittedBusinessNotice(ne,decision,{messages:[{type:'text',text:'架空審査結果'}]},opts),'accepted');
 assert.equal(notifications.at(-1).body.to,sub);assert.equal(notifications.length,beforeApply+3);
 assert.equal(nd.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation='notification.business.claim'").get().n,4);
 assert.equal(nd.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation='notification.business.result'").get().n,3);
 for(const row of nd.prepare("SELECT result_json FROM operation_audit WHERE operation LIKE 'notification.business.%'").all())assert.doesNotMatch(row.result_json,/U[a-f0-9]{32}/);
 // The isolated validation mode never enables application or group sends,
 // refuses a second active member and runs on only the authorized day.
 nd.exec("UPDATE members SET active=CASE WHEN member_id='M-N0' THEN 1 ELSE 0 END,is_admin=CASE WHEN member_id='M-N0' THEN 1 ELSE 0 END; UPDATE app_notification_settings SET group_enabled=0; CREATE TABLE app_developer_accounts(member_id TEXT PRIMARY KEY,phrase_hash TEXT,elevated INT); INSERT INTO app_developer_accounts VALUES('M-N0',printf('%064d',1),1)");
 practice('PR-SYN-notify-20261128-v1','2026-12-01');nd.exec("UPDATE practices SET place='【架空検証】LINE個別フォロー',start_time='13:00',end_time='16:00' WHERE practice_id='PR-SYN-notify-20261128-v1'");practice('PR-PRIVATE2','2026-12-01');
 nd.prepare("INSERT INTO operation_audit VALUES(?,'stage.fixture.notification.v1',NULL,?,?,?)").run('SYN-NOTIFY-20261128-V1','2026-11-27T00:00:00Z','PR-SYN-notify-20261128-v1',JSON.stringify({response:{memberId:'M-N0',practiceId:'PR-SYN-notify-20261128-v1',date:'2026-12-01'}}));
 const {APP_NATIVE_NOTIFICATION_GROUP_ID:ignoredGroup,...baseValidation}=ne;
 const privateEnv={...baseValidation,LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629',APP_NATIVE_LIFF_ID:'2012771887-50YzlwL5',APP_NATIVE_NOTIFICATION_VALIDATION_DAY:'2026-11-28'};
 const privateFetch=async(u,o)=>{if(u.endsWith('/oauth2/v3/token')){assert.deepEqual(Object.fromEntries(new URLSearchParams(o.body)),{grant_type:'client_credentials',client_id:privateEnv.APP_NATIVE_MESSAGING_CHANNEL_ID,client_secret:privateEnv.APP_NATIVE_MESSAGING_SECRET});return Response.json({access_token:token,token_type:'Bearer',expires_in:900});}return nfetch(u,o);};
 const beforePrivate=notifications.length,privateRun=(e=privateEnv)=>runNotifications({cron:NOTIFICATION_CRON,scheduledTime:ntime.getTime()},e,{clock:()=>ntime,fetchImpl:privateFetch});
 ntime=new Date('2026-11-27T03:00:00Z');assert.equal((await privateRun()).skipped,true);
 ntime=new Date('2026-11-28T03:00:00Z');assert.equal((await privateRun({...privateEnv,APP_NATIVE_NOTIFICATION_GROUP_ID:group})).skipped,true);assert.equal((await privateRun({...privateEnv,APP_NATIVE_MESSAGING_CHANNEL_ID:'1234567891'})).skipped,true);
 nd.exec("UPDATE members SET active=1 WHERE member_id='M-N1'");assert.equal((await privateRun()).skipped,true);nd.exec("UPDATE members SET active=0 WHERE member_id='M-N1'");
 nd.exec("UPDATE app_developer_accounts SET elevated=0");assert.equal((await privateRun()).skipped,true);nd.exec("UPDATE app_developer_accounts SET elevated=1");
 assert.equal(notifications.length,beforePrivate);assert.equal(nd.prepare("SELECT COUNT(*) n FROM app_notification_runs WHERE run_date='2026-11-28'").get().n,0);
 const privateApplicant={...applicant,operationId:'OP-PRIVATE-APPLY1'};eventAudit(privateApplicant.operationId,'member.apply',privateApplicant.requestId,{requestId:privateApplicant.requestId,status:'pending'});assert.equal(await sendMemberApplicationNotification(privateEnv,privateApplicant,{clock:()=>ntime,fetchImpl:nfetch}),'unconfirmed');assert.equal(notifications.length,beforePrivate);
 const privateResult=await privateRun();assert.equal(privateResult.entries,1);assert.equal(notifications.length,beforePrivate+1);assert.equal(notifications.at(-1).body.to,sub);assert.match(notifications.at(-1).body.messages[0].text,/【架空検証】LINE個別フォロー/);assert.doesNotMatch(notifications.at(-1).body.messages[0].text,/架空会場/);
 assert.deepEqual(record('2026-11-28').map(x=>[x.kind,x.status,x.estimated]),[['follow','accepted',1]]);
 assert.equal((await privateRun()).skipped,true);ntime=new Date('2026-11-29T03:00:00Z');assert.equal((await privateRun()).skipped,true);assert.equal(notifications.length,beforePrivate+1);
 // Follow-only candidate must preserve the already enabled application gate,
 // never dispatch a group call even on the 25th, and fail closed on conflicting flags.
 const {APP_NATIVE_NOTIFICATION_SEND_ENABLED:ignoredSend,APP_NATIVE_NOTIFICATION_VALIDATION_DAY:ignoredDay,...followBase}=privateEnv;
 const followEnv={...followBase,APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED:'true',APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED:'true',ZS_APP_STAGE_MEMBER_ENABLED:'true',ZS_APP_STAGE_CRON_ENABLED:'true',ZS_APP_STAGE_SETUP_ONLY:'true',ZS_APP_STAGE_AUTH_ONLY:'true',APP_NATIVE_BUSINESS_ENABLED:'false'};
 const followUi={...followEnv,ZS_APP_STAGE_AUTH_ONLY:'false',APP_NATIVE_BUSINESS_ENABLED:'true',ZS_APP_STAGE_AUTOMATED_PROVISION:'true',ZS_APP_STAGE_SCHEDULE_UI:'true'};
 assert.equal(notificationFollowSendEnabled(followEnv),true);assert.equal(notificationFollowSendEnabled(followUi),true);
 assert.equal(notificationSendEnabled(followEnv),false);assert.equal(applicationNotificationSendEnabled(followUi),true);
 assert.equal(notificationFollowSendEnabled({...followEnv,APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED:undefined}),false);
 practice('PR-FOLLOW-INDEPENDENT','2026-12-28');ntime=new Date('2026-12-25T03:00:20Z');used=0;failSend=false;
 nd.exec("UPDATE app_notification_settings SET group_enabled=1; UPDATE members SET active=1 WHERE member_id='M-N1'; INSERT INTO attendances VALUES('PR-FOLLOW-INDEPENDENT','M-N1',1)");
 const readinessQuery=notificationFollowReadinessSql('2026-12-25');assert.ok(readinessQuery.startsWith('SELECT ')&&!readinessQuery.includes(';'));const readiness=nd.prepare(readinessQuery).all();assert.deepEqual(readiness.map(x=>[x.practiceDate,x.sendDate,x.practices,x.recipients,x.eligibleRecipients]),[['2026-12-28','2026-12-25',1,1,2]]);assert.throws(()=>notificationFollowReadinessSql('2026-02-30'),/invalid_input/);
 // Actual SQLite recipient preview, with identical scheduler predicates and a
 // transaction snapshot. Includes same-day multiple sessions and zero targets.
 const planDb={...ndb,async batch(stmts){return Promise.all(stmts.map(s=>s.all()));}};
 const planArgs={db:planDb,verifiedLineSubject:sub,body:{},env:{...followUi,APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED:undefined},now:ntime};
 const auditBeforePlan=nd.prepare('SELECT COUNT(*) n FROM operation_audit').get().n,runBeforePlan=nd.prepare('SELECT COUNT(*) n FROM app_notification_runs').get().n;
 const planned=(await readNotificationFollowPlan(planArgs)).data;
 assert.equal(planned.sendEnabled,false);assert.equal(planned.limited,false);
 assert.deepEqual(planned.days.map(d=>[d.sendDate,d.practiceDate,d.recipients]),[['2026-12-25','2026-12-28',[{name:'架空会員0',missing:[0]}]]]);
 assert.doesNotMatch(JSON.stringify(planned),/U[a-f0-9]{32}|M-N0|line_user_id/);
 await assert.rejects(()=>readNotificationFollowPlan({...planArgs,verifiedLineSubject:admin1}),/forbidden/);
 await assert.rejects(()=>readNotificationFollowPlan({...planArgs,body:{send:true}}),/invalid_input/);
 nd.exec('SAVEPOINT plan_extra');practice('PR-PLAN-SECOND','2026-12-28');practice('PR-PLAN-ZERO','2026-12-29');practice('PR-PLAN-HIDDEN','2026-12-30',0);practice('PR-PLAN-LOCKED','2026-12-31',1,'confirmed');
 nd.exec("INSERT INTO attendances VALUES('PR-PLAN-SECOND','M-N0',0),('PR-PLAN-ZERO','M-N0',0),('PR-PLAN-ZERO','M-N1',1)");
 const extra=(await readNotificationFollowPlan(planArgs)).data;
 assert.deepEqual(extra.days.map(d=>[d.sendDate,d.recipients]),[['2026-12-25',[{name:'架空会員0',missing:[0]},{name:'架空会員1',missing:[1]}]],['2026-12-26',[]]]);
 nd.exec("UPDATE app_notification_preferences SET follow_enabled=0 WHERE member_id='M-N4'; UPDATE members SET active=1 WHERE member_id IN ('M-N4','M-N5'); INSERT INTO participant_action_archive VALUES('M-N1','pending')");
 const exclusions=(await readNotificationFollowPlan(planArgs)).data;
 assert.deepEqual(exclusions.days[0].recipients,[{name:'架空会員0',missing:[0]}]);
 nd.exec('SAVEPOINT recipient_shape');
 // Completed history and NULL keys in the deliberately permissive fixture must not affect valid recipients.
 nd.exec("INSERT INTO participant_action_archive VALUES('M-N0','completed'),('M-N0','completed'),('M-N0',NULL),(NULL,'pending'),('M-N1','unknown'),('m-n0','pending'),(X'4d2d4e30','pending'),(0,'pending')");
 const shapeReadiness=notificationFollowReadinessSql('2026-12-25');
 const beforeShape=shapeReadiness.replace("(m.member_id IS NULL OR m.member_id NOT IN (SELECT x.participant_id FROM participant_action_archive x WHERE x.status<>'completed' AND x.participant_id IS NOT NULL))","NOT EXISTS(SELECT 1 FROM participant_action_archive x WHERE x.participant_id=m.member_id AND x.status<>'completed')");
 assert.notEqual(shapeReadiness,beforeShape);assert.deepEqual(nd.prepare(shapeReadiness).all(),nd.prepare(beforeShape).all());
 assert.deepEqual((await readNotificationFollowPlan(planArgs)).data.days, exclusions.days);
 nd.exec("INSERT INTO participant_action_archive VALUES('M-N0','unknown'),('M-N0','Completed')");
 assert.deepEqual(nd.prepare(shapeReadiness).all(),nd.prepare(beforeShape).all());
 assert.deepEqual((await readNotificationFollowPlan(planArgs)).data.days[0].recipients,[]);
 nd.exec("INSERT INTO members(member_id,line_user_id,active,display_name) VALUES(NULL,'U00000000000000000000000000000000',1,'invalid')");
 assert.deepEqual(nd.prepare(shapeReadiness).all(),nd.prepare(beforeShape).all());
 await assert.rejects(()=>readNotificationFollowPlan(planArgs),/unavailable/);
 nd.exec('ROLLBACK TO recipient_shape; RELEASE recipient_shape');

 // All upcoming published dates, beyond seven days, with the same eligibility rules.
 for(let i=1;i<=8;i++)practice('PR-PLAN-FUTURE'+i,'2027-01-'+String(i+10).padStart(2,'0'));
 const planAt=async t=>(await readNotificationFollowPlan({...planArgs,now:new Date(t)})).data.days;
 const beforeDeadline=await planAt('2026-12-25T03:09:59.999Z');
 assert.equal(beforeDeadline.length,10);assert.equal(beforeDeadline[0].sendDate,'2026-12-25');assert.equal(beforeDeadline.at(-1).practiceDate,'2027-01-18');assert.equal(beforeDeadline.at(-1).sendDate,'2027-01-15');
 assert.deepEqual(await planAt('2026-12-25T03:10:00.000Z'),beforeDeadline);
 const afterDeadline=await planAt('2026-12-25T03:10:00.001Z');assert.deepEqual(afterDeadline,beforeDeadline.slice(1));
 assert.deepEqual(await planAt('2026-12-25T15:00:00Z'),afterDeadline);
 assert.deepEqual(await planAt('2026-12-26T03:10:00.001Z'),afterDeadline.slice(1));
 assert.equal((await planAt('2027-01-16T03:10:00.001Z')).length,0);
 nd.exec('ROLLBACK TO plan_extra; RELEASE plan_extra');
 assert.equal(nd.prepare('SELECT COUNT(*) n FROM operation_audit').get().n,auditBeforePlan);assert.equal(nd.prepare('SELECT COUNT(*) n FROM app_notification_runs').get().n,runBeforePlan);
 const beforeFollow=notifications.length,followRun=e=>privateRun(e);
 for(const e of [{...followEnv,APP_NATIVE_NOTIFICATION_GROUP_ID:group},{...followEnv,APP_NATIVE_NOTIFICATION_SEND_ENABLED:'true'},{...followEnv,APP_NATIVE_NOTIFICATION_VALIDATION_DAY:'2026-11-28'},{...followEnv,LINE_LOGIN_CHANNEL_ID:'1234567891'},{...followEnv,ZS_APP_STAGE_CRON_ENABLED:'false'}]){
  assert.equal(notificationFollowSendEnabled(e),false);assert.equal((await followRun(e)).skipped,true);
 }
 assert.equal(notifications.length,beforeFollow);assert.equal(nd.prepare("SELECT COUNT(*) n FROM app_notification_runs WHERE run_date='2026-12-25'").get().n,0);
 nd.exec("CREATE TABLE zs_app_business_stage_guard(marker TEXT,auth_only INT); INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1)");
 const stageFollowDb={...ndb,prepare(s){const p=ndb.prepare(s);return {...p,...p.bind()};}};
 const stageFollowEnv={...followEnv,APP_NATIVE_BFF_DB:stageFollowDb,APP_NATIVE_BFF_ORIGIN:'https://zenryoku-smash-app-native-business-stage.fixture.workers.dev',APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_SETUP_ENABLED:'true',PHASE39_BOOTSTRAP_KEY:'b'.repeat(32),PHASE39_BOOTSTRAP_SUB_SHA256:'a'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'c'.repeat(32)};
 const stageFollowRun=()=>handleBusinessStageScheduled({cron:NOTIFICATION_CRON,scheduledTime:ntime.getTime()},stageFollowEnv,{clock:()=>ntime,fetchImpl:privateFetch});
 const resultFollow=await stageFollowRun();assert.equal(resultFollow.entries,1);
 assert.deepEqual(notifications.slice(beforeFollow).map(x=>x.body.to),[sub]);
 assert.deepEqual(record('2026-12-25').map(x=>[x.kind,x.status,x.estimated]),[['follow','accepted',1]]);
 assert.equal(nd.prepare(stageDeploy.notificationFollowRunSql()).get().bad,1); // historical mock group entry must be rejected by follow-only witness
 nd.exec("SAVEPOINT follow_only_history; DELETE FROM app_notification_runs WHERE run_date<>'2026-12-25'");assert.equal(nd.prepare(stageDeploy.notificationFollowRunSql()).get().bad,0);nd.exec('ROLLBACK TO follow_only_history; RELEASE follow_only_history');
 assert.equal((await stageFollowRun()).skipped,true);assert.equal(notifications.length,beforeFollow+1);
 console.log('Independent private follow: no group on 25th, application gate preserved, answered member excluded, conflicting flags refused, no replay PASS (mock LINE)');
 // Signed administrator-only registration of the explicitly approved group.
 // The registration command must never send a message. It is atomic and one-time.
 const {registeredGroup,readGroupConfig,changeGroupConfig,GROUP_REGISTER_COMMAND}=await import('../d1-staging/app-native/notification-group-binding.mjs');
 const gdb={...ndb,async batch(stmts){nd.exec('SAVEPOINT group_atomic');try{const v=[];for(const s of stmts)v.push(await s.all());nd.exec('RELEASE group_atomic');return v;}catch(e){nd.exec('ROLLBACK TO group_atomic; RELEASE group_atomic');throw e;}}};
 nd.exec("DELETE FROM app_notification_runs; UPDATE app_notification_settings SET group_enabled=0,version=0");
 const ge={...followEnv,APP_NATIVE_BFF_DB:gdb,APP_NATIVE_AUDIT_HMAC_KEY:'g'.repeat(64)};
 const APPROVED_GROUP_NAME='架空検証グループ',configuredName='架空新配信先';
 assert.deepEqual(await readGroupConfig(gdb,ge),{name:'',version:0,registered:false,enabled:false});
 const configure=(name,expectedVersion,operationId='OP-GROUP-NAME-0001')=>changeGroupConfig({db:gdb,env:ge,subject:sub,actor:'M-N0',body:{name,expectedVersion,operationId},now:ntime});
 const initial=await configure(APPROVED_GROUP_NAME,0);assert.deepEqual(initial,{name:APPROVED_GROUP_NAME,version:1,registered:false,enabled:false});assert.deepEqual(await configure(APPROVED_GROUP_NAME,0),initial);
 let groupName='別グループ',groupGets=0;
 const gf=async(u,o)=>{if(u.endsWith('/summary')){groupGets++;assert.equal(o.method,'GET');return Response.json({groupId:group,groupName});}if(u.endsWith('/members/count')){groupGets++;return Response.json({count:3});}return privateFetch(u,o);};
 const command=(over={})=>event(GROUP_REGISTER_COMMAND,{source:{type:'group',groupId:group,userId:sub},timestamp:ntime.getTime(),...over});
 const groupWebhook=(e,opts={},env=ge)=>handleLineWebhook(signed([e],opts),env,{clock:()=>ntime,fetchImpl:gf});
 const beforeGroup=notifications.length;
 assert.equal((await groupWebhook(command(),{signature:'wrong'})).status,401);
 await groupWebhook(command({source:{type:'group',groupId:group,userId:admin1}}));assert.equal(groupGets,0);
 await groupWebhook(command({deliveryContext:{isRedelivery:true}}));assert.equal(groupGets,0);
 await groupWebhook(command({timestamp:ntime.getTime()-180000}));assert.equal(groupGets,0);
 await groupWebhook(command(),{}, {...ge,APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED:undefined});assert.equal(groupGets,0);
 await groupWebhook(command());assert.equal(await registeredGroup(gdb,ge),null);assert.equal(groupGets,1);
 groupName=APPROVED_GROUP_NAME;await groupWebhook(command());assert.equal(await registeredGroup(gdb,ge),group);assert.equal(groupGets,3);
 assert.equal(nd.prepare("SELECT group_enabled FROM app_notification_settings").get().group_enabled,1);
 assert.equal(nd.prepare("SELECT COUNT(*) n FROM operation_audit WHERE json_type(result_json,'$.groupBinding')='object'").get().n,1);
 await groupWebhook(command());assert.equal(groupGets,3);assert.equal(notifications.length,beforeGroup);
 // Group and private follow share the daily claim and quota; never resend.
 const resultGroup=await runNotifications({cron:NOTIFICATION_CRON,scheduledTime:ntime.getTime()},ge,{clock:()=>ntime,fetchImpl:gf});
 assert.equal(resultGroup.entries,2);assert.deepEqual(notifications.slice(beforeGroup).map(x=>x.body.to),[group,sub]);
 assert.deepEqual(record('2026-12-25').map(x=>[x.kind,x.status]),[['group','accepted'],['follow','accepted']]);
 assert.equal(nd.prepare(stageDeploy.notificationFollowRunSql()).get().bad,0);
 assert.equal((await runNotifications({cron:NOTIFICATION_CRON,scheduledTime:ntime.getTime()},ge,{clock:()=>ntime,fetchImpl:gf})).skipped,true);
 assert.equal(notifications.length,beforeGroup+2);
 nd.exec("UPDATE app_notification_settings SET group_enabled=0; DELETE FROM app_notification_runs");
 await groupWebhook(command());assert.equal(nd.prepare("SELECT group_enabled FROM app_notification_settings").get().group_enabled,0);
 // Renamed group must not receive even if the setting remains enabled.
 nd.exec("UPDATE app_notification_settings SET group_enabled=1");groupName='変更された名称';
 const renameBefore=notifications.length;await runNotifications({cron:NOTIFICATION_CRON,scheduledTime:ntime.getTime()},ge,{clock:()=>ntime,fetchImpl:gf});
 assert.deepEqual(notifications.slice(renameBefore).map(x=>x.body.to),[sub]);assert.equal(record('2026-12-25')[0].status,'skipped');
 const next=await configure(configuredName,2,'OP-GROUP-NAME-0002');
 assert.deepEqual(next,{name:configuredName,version:3,registered:false,enabled:false});assert.equal(await registeredGroup(gdb,ge),null);
 groupName=APPROVED_GROUP_NAME;await groupWebhook(command());assert.equal(await registeredGroup(gdb,ge),null);
 groupName=configuredName;await groupWebhook(command());assert.equal(await registeredGroup(gdb,ge),group);assert.equal((await readGroupConfig(gdb,ge)).version,4);
 assert.equal(nd.prepare(stageDeploy.notificationFollowRunSql()).get().bad,0);
 console.log('Developer-configured group: versioned name, former destination disabled, exact signed binding, no manual send or replay, rename refusal and follow preserved PASS');
 nd.close();console.log('Committed application, visitor OFF, decision independent and duplicate prevention PASS (mock LINE)');
 console.log('Private follow-up validation: exact dedicated channels/day, one elevated active developer, group/application disabled, one push and no replay PASS (mock LINE)');
 console.log('Scheduled LINE notices: all mention, 3-day missing-only targets, excluded/locked members, quota reserve, duplicate and unknown no replay PASS');
 console.log('Native LINE B/C: signed destination, direct active member only, read-only projection, JST and reply no retry PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
