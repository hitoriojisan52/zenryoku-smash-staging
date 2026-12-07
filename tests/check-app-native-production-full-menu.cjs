'use strict';
const assert=require('node:assert/strict'),{createHmac}=require('node:crypto');
async function verifyFullMenu(x,t,m,msg,stage,version=10){
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},ok=a=>{assert.ok(a);n++},reject=async f=>{await assert.rejects(f);n++};
 const defs=m.productionMenuDefinitions(),oldTall=x.loginChannelId+'-OldFixture123';
 const historical=stage.tabbedDefinitions(x.fullLiffId,oldTall,version);
 eq(Object.keys(defs.tabs).length,24);
 eq(JSON.parse(JSON.stringify(defs.tabs).replaceAll('ZS-D1-PRD-v','ZS-D1-STAGE-v').replaceAll('zs-prd-v','zs-v')),historical);
 for(const d of [defs.registration,...Object.values(defs.tabs)])for(const a of d.areas)if(a.action.type==='uri')ok(a.action.uri.startsWith('https://liff.line.me/'+x.fullLiffId+'?entry='));
 for(const args of [[x.fullLiffId,oldTall,version],[x.fullLiffId,null,7],[x.fullLiffId,null,version===10?12:10],['2012771887-50YzlwL5',null,version]]){assert.throws(()=>t.tabbedDefinitions(...args));n++;}
 eq(m.participantTallId({APP_NATIVE_PARTICIPANT_TALL_LIFF_ID:oldTall}),null);
 const bot='U'+'b'.repeat(32),sub='U'+'a'.repeat(32),token='t'.repeat(60);
 const env={ZS_APP_PRODUCTION_MESSAGING_ENABLED:'true',ZS_APP_PRODUCTION_MENU_ENABLED:'true',ZS_APP_PRODUCTION_REVISION:x.revision,APP_NATIVE_BFF_ORIGIN:x.origin,LINE_LOGIN_CHANNEL_ID:x.loginChannelId,APP_NATIVE_LIFF_ID:x.fullLiffId,APP_NATIVE_MESSAGING_CHANNEL_ID:x.messagingChannelId,APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_MESSAGING_BOT_ID:bot,APP_NATIVE_MESSAGING_SECRET:'1'.repeat(32),APP_NATIVE_LINE_CHANNEL_SECRET:'2'.repeat(32)};
 ok(m.menuReady(env));ok(msg.messagingReady(env));
 for(const bad of [{ZS_APP_PRODUCTION_MESSAGING_ENABLED:undefined},{ZS_APP_PRODUCTION_REVISION:'c'.repeat(40)},{APP_NATIVE_LIFF_ID:'2012771887-50YzlwL5'},{APP_NATIVE_PARTICIPANT_TALL_LIFF_ID:oldTall},{APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629'},{LINE_LOGIN_CHANNEL_ID:'2012771887'},{APP_NATIVE_BFF_ORIGIN:'https://wrong.invalid'},{APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true'},{APP_NATIVE_MESSAGING_SECRET:env.APP_NATIVE_LINE_CHANNEL_SECRET}]){eq(m.menuReady({...env,...bad}),false);eq(msg.messagingReady({...env,...bad}),false);}
 eq(m.menuReady({...env,ZS_APP_PRODUCTION_MENU_ENABLED:undefined}),false);
 const entries=[['registration',defs.registration],...Object.entries(defs.tabs)];
 const records=entries.map(([key,d],i)=>({...d,richMenuId:'richmenu-'+(i+1).toString(16).padStart(32,'0')}));
 const aliases=entries.map(([key],i)=>({richMenuAliasId:key==='registration'?m.registrationAlias:t.tabAlias(key),richMenuId:records[i].richMenuId}));
 const oldId='richmenu-'+'f'.repeat(32);
 records.push({name:'old-production-protected',richMenuId:oldId});
 const png=Buffer.alloc(128);png.set([137,80,78,71,13,10,26,10]);png.writeUInt32BE(1200,16);png.writeUInt32BE(810,20);
 let role='member',hidden=false,linked=null,mutations=0,imageGood=true,ambiguous=false,changeBeforeLink=false;
 const db={prepare(q){return {bind(){return {async first(){if(q.includes(' AS role'))return {role};if(q.includes(' AS authorized'))return {authorized:hidden?1:0};if(q.startsWith('SELECT member_id'))return {member_id:'fixture-member'};if(q.startsWith('SELECT active'))return {active:1};throw Error('unexpected query');}}}}}};
 const replies=[];
 const fake=async(u,o={})=>{const p=new URL(u).pathname;
  if(p==='/oauth2/v3/token')return Response.json({access_token:token,token_type:'Bearer',expires_in:600});
  if(p==='/v2/bot/message/reply'){replies.push(JSON.parse(o.body));return Response.json({});}
  if(p==='/v2/bot/richmenu/list')return Response.json({richmenus:records});
  if(p==='/v2/bot/richmenu/alias/list')return Response.json({aliases});
  if(p.endsWith('/content')){if(changeBeforeLink)role='member';return imageGood?new Response(png):new Response(null,{status:404});}
  if(p==='/v2/bot/user/'+sub+'/richmenu')return linked?Response.json({richMenuId:linked}):new Response(null,{status:404});
  if(p.startsWith('/v2/bot/user/'+sub+'/richmenu/')&&o.method==='POST'){mutations++;linked=p.split('/').pop();if(ambiguous)throw Error('unknown outcome');return Response.json({});}
  throw Error('unexpected provider call '+p);
 };
 const cat=await m.discoverProductionCatalog(token,fake);eq(cat.ids.length,25);ok(!cat.ids.includes(oldId));
 const sync=options=>m.syncMenu(token,db,sub,fake,null,false,null,options);
 eq(await sync(),'linked');eq(linked,cat.tabs[t.tabKey('member',false)]);
 role='manager';eq(await sync(),'linked');eq(linked,cat.tabs[t.tabKey('manager',false)]);
 role='admin';hidden=true;eq(await sync({smashEnabled:true}),'linked');eq(linked,cat.tabs[t.tabKey('admin',true)]);
 linked=cat.tabs[t.tabKey('admin',true,'manager')];eq(await sync({smashEnabled:true,preserveTab:true}),'unchanged');
 hidden=false;eq(await sync({smashEnabled:true,preserveTab:true}),'linked');eq(linked,cat.tabs[t.tabKey('admin',false)]);
 role='registration';eq(await sync(),'linked');eq(linked,cat.registration);
 linked=oldId;let before=mutations;await reject(()=>sync());eq(await sync({linkedOnly:true}),'preserved_unknown');eq(mutations,before);
 linked=null;const last=aliases.pop();await reject(()=>sync());eq(mutations,before);aliases.push(last);
 const saved=records[1].areas[0].action;records[1].areas[0].action={type:'uri',uri:'https://wrong.invalid'};await reject(()=>sync());eq(mutations,before);records[1].areas[0].action=saved;
 imageGood=false;await reject(()=>sync());eq(mutations,before);imageGood=true;
 role='admin';changeBeforeLink=true;eq(await sync(),'changed_during_sync');eq(mutations,before);changeBeforeLink=false;
 ambiguous=true;await reject(()=>sync());eq(mutations,before+1);ambiguous=false;
 eq(await sync(),'unchanged');eq(mutations,before+1);
 const now=new Date('2026-12-02T00:00:00Z'),body=JSON.stringify({destination:bot,events:[{type:'message',mode:'active',source:{type:'user',userId:sub},timestamp:now.getTime(),replyToken:'r'.repeat(32),message:{type:'text',text:'参加者一覧'}}]});
 const req=signature=>new Request(x.origin+'/d1-app/v1/line/webhook',{method:'POST',headers:{'x-line-signature':signature},body});
 const signature=createHmac('sha256',env.APP_NATIVE_MESSAGING_SECRET).update(body).digest('base64');
 eq((await msg.handleLineWebhook(req('bad'),{...env,APP_NATIVE_BFF_DB:db},{fetchImpl:fake,clock:()=>now})).status,401);eq(replies.length,0);
 eq((await msg.handleLineWebhook(req(signature),{...env,APP_NATIVE_BFF_DB:db},{fetchImpl:fake,clock:()=>now})).status,200);eq(replies.length,1);
 eq(replies[0].messages[0].text,'👥 参加者一覧はこちら\nhttps://liff.line.me/'+x.fullLiffId+'?entry=participants');
 console.log('Production Full-only menu: V'+version+' layout parity, 25 definitions, same Full links, role/hidden switches, unknown/partial/image/changed/ambiguous fail closed, signed keyword reply: '+n+' checks PASS');
 return n;
}
module.exports={verifyFullMenu};
