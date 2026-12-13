'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),{createHmac}=require('node:crypto');
(async()=>{
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),{provisionRegistrationSky,provision,prepareV2,linkV2,prepareV3,linkV3,prepareV4,linkV4,prepareV5,linkV5,prepareV6,linkV6,prepareV7,linkV7,prepareV8,linkV8,prepareV9,linkV9}=require('../scripts/app-native-rich-menu-deploy.cjs');
 const {handleLineWebhook}=await import('../d1-staging/app-native/line-messaging.mjs');
 const sub='U'+'a'.repeat(32),other='U'+'b'.repeat(32),bot='U'+'c'.repeat(32),token='T'.repeat(60);
 const dbsql=new DatabaseSync(':memory:');
 dbsql.exec('CREATE TABLE members(member_id TEXT,line_user_id TEXT,active INT,is_admin INT); CREATE TABLE duty_teams(team_id TEXT,active INT); CREATE TABLE team_memberships(team_id TEXT,member_id TEXT,active INT);');
 dbsql.prepare('INSERT INTO members VALUES(?,?,1,1)').run('M1',sub);
 const db={prepare(q){return {bind(...args){return {first:async()=>dbsql.prepare(q).get(...args)||null}}}}};
 const env={ZS_APP_STAGE_MESSAGING_ENABLED:'true',APP_NATIVE_MESSAGING_CHANNEL_ID:m.STAGE_CHANNEL,APP_NATIVE_LIFF_ID:m.STAGE_LIFF,ZS_APP_STAGE_MEMBER_ENABLED:'true',APP_NATIVE_MESSAGING_BOT_ID:bot,APP_NATIVE_MESSAGING_SECRET:'1'.repeat(32),APP_NATIVE_LINE_CHANNEL_SECRET:'2'.repeat(32),LINE_LOGIN_CHANNEL_ID:m.STAGE_LIFF.split('-')[0],APP_NATIVE_BFF_DB:db};
 assert.equal(m.menuReady(env),true);assert.equal(m.menuReady({...env,APP_NATIVE_MESSAGING_CHANNEL_ID:'2012602642'}),false);
 const defs=m.menuDefinitions();for(const [role,def] of Object.entries(defs)){
  const tiles=m.menuTiles[role];assert.equal(def.areas.length,role==='registration'?1:role==='member'?5:6);
  assert.equal(def.areas.reduce((sum,a)=>sum+a.bounds.width*a.bounds.height,0),1200*810);
  for(const a of def.areas){assert.ok(a.bounds.x>=0&&a.bounds.y>=0&&a.bounds.x+a.bounds.width<=1200&&a.bounds.y+a.bounds.height<=810);if(a.action.type==='uri')assert.ok(a.action.uri.startsWith('https://liff.line.me/'+m.STAGE_LIFF+'?entry='));else assert.ok(['日程確認','参加者一覧'].includes(a.action.text));}
  for(let i=0;i<tiles.length;i++)for(let j=0;j<i;j++){const a=tiles[i].bounds,b=tiles[j].bounds;assert.ok(a.x>=b.x+b.width||b.x>=a.x+a.width||a.y>=b.y+b.height||b.y>=a.y+a.height);}
 }
 const expected=(h)=>[[0,0,800,h],[800,0,400,h],[0,h,400,h],[400,h,400,h],[800,h,400,h]];
 for(const role of ['member','manager']){
  const h=role==='member'?405:270;
  assert.deepEqual(m.menuTiles[role].map(t=>Object.values(t.bounds)),[...expected(h),...(role==='manager'?[[0,540,1200,270]]:[])]);
  assert.deepEqual(m.menuTiles[role].map(t=>t.label),['参加連絡','ビジター申請','参加者一覧','日程確認','対戦表',...(role==='manager'?['運用管理ツール']:[])]);
  assert.equal(m.menuTiles[role][1].action.uri,'https://liff.line.me/'+m.STAGE_LIFF+'?entry=visitor');
 }
 const records=[],aliases=[],images=new Map(),links=new Map(),mutations=[];let unknown=false,defaultMenu=null;
 const png=Buffer.alloc(200);Buffer.from('89504e470d0a1a0a','hex').copy(png);png.writeUInt32BE(1200,16);png.writeUInt32BE(810,20);
 const fake=async(url,o)=>{
  if(url.endsWith('/oauth2/v3/token'))return Response.json({access_token:token,token_type:'Bearer',expires_in:900});
  assert.equal(o.headers.authorization,'Bearer '+token);assert.equal(o.redirect,'manual');
  const p=new URL(url).pathname.replace('/v2/bot','');
  if(p==='/richmenu/alias/list')return Response.json({aliases});
  if(p==='/richmenu/alias'&&o.method==='POST'){aliases.push(JSON.parse(o.body));mutations.push('alias');return Response.json({});}
  if(p==='/richmenu/list')return Response.json({richmenus:records});
  if(p==='/user/all/richmenu')return defaultMenu?Response.json({richMenuId:defaultMenu}):new Response(null,{status:404});
  if(p==='/richmenu'&&o.method==='POST'){const id='richmenu-'+String(records.length+1).padStart(32,'0');records.push({richMenuId:id,...JSON.parse(o.body)});mutations.push('create');return Response.json({richMenuId:id});}
  if(/^\/richmenu\/richmenu-[0-9a-f]+\/content$/.test(p)){const id=p.split('/')[2];if(o.method==='POST'){images.set(id,Buffer.from(o.body));mutations.push('image');return Response.json({});}return new Response(images.get(id));}
  const a=/^\/user\/(U[0-9a-f]{32})\/richmenu(?:\/(richmenu-[0-9a-f]{32}))?$/.exec(p);
  if(a&&o.method==='GET')return links.has(a[1])?Response.json({richMenuId:links.get(a[1])}):new Response(null,{status:404});
  if(a&&o.method==='POST'){mutations.push('link');links.set(a[1],a[2]);if(unknown)throw Error('unknown');return Response.json({});}
  throw Error('unexpected provider call');
 };
 const c={origin:'https://stage.example.invalid',messaging:{channel:m.STAGE_CHANNEL}},proof={token,prior:{active:true,endpoint:c.origin+'/d1-app/v1/line/webhook'}};
 const render=()=>png;
 await assert.rejects(()=>provision({...c,messaging:{channel:'2012602642'}},proof,m.STAGE_LIFF,sub,fake,render));assert.equal(mutations.length,0);
 defaultMenu='richmenu-'+'9'.repeat(32);await assert.rejects(()=>provision(c,proof,m.STAGE_LIFF,sub,fake,render));assert.equal(mutations.length,0);defaultMenu=null;
 assert.deepEqual(await provision(c,proof,m.STAGE_LIFF,sub,fake,render),{created:3,images:3,initialLinked:1,defaultSet:false});
 const ids=await m.discoverMenus(token,fake);assert.equal(links.get(sub),ids.manager);assert.equal(mutations.length,7);
 await assert.rejects(()=>provision(c,proof,m.STAGE_LIFF,sub,fake,render));assert.equal(mutations.length,7);
 assert.equal(await m.syncMenu(token,db,sub,fake),'unchanged');
 dbsql.exec('UPDATE members SET is_admin=0');assert.equal(await m.syncMenu(token,db,sub,fake),'linked');assert.equal(links.get(sub),ids.member);
 dbsql.exec("INSERT INTO duty_teams VALUES('T',1); INSERT INTO team_memberships VALUES('T','M1',1);");assert.equal(await m.syncMenu(token,db,sub,fake),'linked');assert.equal(links.get(sub),ids.manager);
 dbsql.exec('DELETE FROM members');assert.equal(await m.syncMenu(token,db,sub,fake),'linked');assert.equal(links.get(sub),ids.registration);
 links.set(other,'richmenu-'+'f'.repeat(32));let n=mutations.length;await assert.rejects(()=>m.syncMenu(token,db,other,fake));assert.equal(mutations.length,n);links.delete(other);
 unknown=true;await assert.rejects(()=>m.syncMenu(token,db,other,fake));assert.equal(mutations.length,n+1);unknown=false;assert.equal(await m.syncMenu(token,db,other,fake),'unchanged');
 // Real signed follow event, no reply or business write; group/bad signature rejected.
 const now=new Date(),tasks=[];links.delete(other);
 const signed=(type='user',bad=false)=>{const body=JSON.stringify({destination:bot,events:[{type:'follow',mode:'active',source:{type,userId:other},timestamp:now.getTime()}]});return new Request('https://example.invalid/d1-app/v1/line/webhook',{method:'POST',headers:{'x-line-signature':bad?'wrong':createHmac('sha256',env.APP_NATIVE_MESSAGING_SECRET).update(body).digest('base64')},body});};
 const options={fetchImpl:fake,clock:()=>now,waitUntil:p=>tasks.push(p)};
 assert.equal((await handleLineWebhook(signed('group'),env,options)).status,200);assert.equal(tasks.length,0);
 assert.equal((await handleLineWebhook(signed('user',true),env,options)).status,401);assert.equal(tasks.length,0);
 assert.equal((await handleLineWebhook(signed(),env,options)).status,200);assert.equal(tasks.length,1);await Promise.all(tasks);assert.equal(links.get(other),ids.registration);
 assert.equal(dbsql.prepare('SELECT COUNT(*) AS n FROM members').get().n,0);
 dbsql.prepare('INSERT INTO members VALUES(?,?,1,1)').run('M1',sub);
 dbsql.prepare('INSERT INTO members VALUES(?,?,1,0)').run('M2',other);
 const rows=[{sub,role:'manager'},{sub:other,role:'member'}];
 links.set(sub,ids.manager);links.set(other,ids.member);
 const before=mutations.length;
 await assert.rejects(()=>prepareV2({...c,messaging:{channel:'wrong'}},proof,m.STAGE_LIFF,rows,fake,render));assert.equal(mutations.length,before);
 const prepared=await prepareV2(c,proof,m.STAGE_LIFF,rows,fake,render);
 assert.equal(mutations.length,before+4);assert.equal(records.length,5);assert.deepEqual(prepared.legacy,ids);assert.equal(links.get(sub),ids.manager);
 await assert.rejects(()=>prepareV2(c,proof,m.STAGE_LIFF,rows,fake,render));assert.equal(mutations.length,before+4);
 assert.deepEqual(await linkV2(proof,prepared,()=>rows,fake),{created:2,images:2,linked:2,unchanged:0,legacyRetained:true,defaultSet:false});
 assert.equal(links.get(sub),prepared.current.manager);assert.equal(links.get(other),prepared.current.member);
 links.set(other,ids.member);assert.equal(await m.syncMenu(token,db,other,fake),'linked');assert.equal(links.get(other),prepared.current.member);
 assert.equal(records.length,5);assert.equal(defaultMenu,null);
 // V3 adds exactly eight non-overlapping tiles while retaining every v1/v2 definition.
 const admin=m.adminDefinition();
 assert.deepEqual(admin.areas.map(a=>Object.values(a.bounds)),[[0,0,800,202],[800,0,400,202],[0,202,400,203],[400,202,400,203],[800,202,400,203],[0,405,1200,202],[0,607,800,203],[800,607,400,203]]);
 assert.equal(admin.areas.reduce((n,a)=>n+a.bounds.width*a.bounds.height,0),1200*810);
 assert.equal(admin.areas[6].action.uri,'https://liff.line.me/'+m.STAGE_LIFF+'?entry=scheduleMaster');
 assert.equal(admin.areas[7].action.uri,'https://liff.line.me/'+m.STAGE_LIFF+'?entry=visitorAdmin');
 const v3Rows=[{sub,role:'admin'},{sub:other,role:'member'}],v3Before=mutations.length;
 await assert.rejects(()=>prepareV3(c,proof,m.STAGE_LIFF,rows,fake,render));assert.equal(mutations.length,v3Before);
 const v3=await prepareV3(c,proof,m.STAGE_LIFF,v3Rows,fake,render);
 assert.equal(mutations.length,v3Before+2);assert.equal(records.length,6);
 assert.equal(links.get(sub),prepared.current.manager);assert.equal(links.get(other),prepared.current.member);
 await assert.rejects(()=>prepareV3(c,proof,m.STAGE_LIFF,v3Rows,fake,render));assert.equal(mutations.length,v3Before+2);
 assert.deepEqual(await linkV3(proof,v3,()=>v3Rows,fake),{created:1,images:1,linked:1,unchanged:0,nonAdminUnchanged:1,legacyRetained:true,defaultSet:false});
 assert.equal(links.get(sub),v3.catalog.admin);assert.equal(links.get(other),prepared.current.member);
 assert.equal(await m.syncMenu(token,db,sub,fake),'unchanged');
 dbsql.exec('UPDATE members SET is_admin=0 WHERE member_id=\'M1\'');assert.equal(await m.syncMenu(token,db,sub,fake),'linked');assert.equal(links.get(sub),prepared.current.manager);
 dbsql.exec('UPDATE members SET is_admin=1 WHERE member_id=\'M1\'');assert.equal(await m.syncMenu(token,db,sub,fake),'linked');assert.equal(links.get(sub),v3.catalog.admin);
 images.delete(v3.catalog.admin);links.set(sub,prepared.current.manager);const noImage=mutations.length;
 await assert.rejects(()=>m.syncMenu(token,db,sub,fake));assert.equal(mutations.length,noImage);
 assert.equal(records.length,6);assert.equal(defaultMenu,null);
 images.set(v3.catalog.admin,images.get(prepared.current.manager));
 const v4Before=mutations.length,v4=await prepareV4(c,proof,m.STAGE_LIFF,v3Rows,fake);
 assert.equal(records.length,9);assert.equal(mutations.length,v4Before+6);
 for(const [role,def] of Object.entries(m.directDefinitions())){
  const prior=role==='admin'?m.adminDefinition():m.menuDefinitions()[role];
  assert.deepEqual(def.areas.map(a=>a.bounds),prior.areas.map(a=>a.bounds));
  assert.equal(def.areas.filter(a=>a.action.uri==='https://liff.line.me/'+m.STAGE_LIFF+'?entry=participants').length,1);
  assert.equal(def.areas.filter(a=>a.action.text==='参加者一覧').length,0);
 }
 assert.deepEqual(await linkV4(proof,v4,()=>v3Rows,fake),{created:3,images:3,linked:2,unchanged:0,legacyRetained:true,defaultSet:false});
 assert.equal(links.get(sub),v4.catalog.direct.admin);assert.equal(links.get(other),v4.catalog.direct.member);
 assert.equal(await m.syncMenu(token,db,sub,fake),'unchanged');
 assert.equal(records.length,9);assert.equal(defaultMenu,null);
 await assert.rejects(()=>prepareV4(c,proof,m.STAGE_LIFF,v3Rows,fake)); 
 const tallId=m.STAGE_LIFF.split('-')[0]+'-TallTest123';
 const v5=await prepareV5(c,proof,m.STAGE_LIFF,tallId,v3Rows,fake);assert.equal(records.length,12);
 for(const [role,def] of Object.entries(m.tallDefinitions(tallId))){const v4def=m.directDefinitions()[role];assert.deepEqual(def.areas.map(a=>a.bounds),v4def.areas.map(a=>a.bounds));assert.deepEqual(def.areas.map(a=>a.action),v4def.areas.map(a=>a.action.uri==='https://liff.line.me/'+m.STAGE_LIFF+'?entry=participants'?{type:'uri',uri:'https://liff.line.me/'+tallId}:a.action));}
 assert.deepEqual(await linkV5(proof,v5,()=>v3Rows,fake),{created:3,images:3,linked:2,unchanged:0,legacyRetained:true,defaultSet:false});
 assert.equal(links.get(sub),v5.catalog.tall.admin);assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId),'unchanged');assert.equal(defaultMenu,null);
 await assert.rejects(()=>prepareV5(c,proof,m.STAGE_LIFF,tallId,v3Rows,fake));
 const v6=await prepareV6(c,proof,m.STAGE_LIFF,tallId,v3Rows,fake,render);assert.equal(records.length,15);
 for(const [role,tiles] of Object.entries(m.expandedTiles(tallId))){
  assert.equal(tiles.reduce((sum,t)=>sum+t.bounds.width*t.bounds.height,0),1200*810);
  assert.ok(!tiles.some(t=>t.label==='日程確認'));assert.equal(tiles.find(t=>t.label==='参加者一覧').bounds.width,800);
  assert.equal(tiles.find(t=>t.label==='参加者一覧').action.uri,'https://liff.line.me/'+tallId);
  for(let i=0;i<tiles.length;i++)for(let j=0;j<i;j++){const a=tiles[i].bounds,b=tiles[j].bounds;assert.ok(a.x>=b.x+b.width||b.x>=a.x+a.width||a.y>=b.y+b.height||b.y>=a.y+a.height);}
  const manage=tiles.find(t=>t.label==='対戦表操作');if(role==='member')assert.equal(manage,undefined);else{assert.equal(manage.bounds.x,800);assert.equal(manage.action.uri,'https://liff.line.me/'+m.STAGE_LIFF+'?entry=matchManage');assert.equal(tiles.find(t=>t.label==='運用管理ツール').bounds.width,800);}
 }
 assert.deepEqual(await linkV6(proof,v6,()=>v3Rows,fake),{created:3,images:3,linked:2,unchanged:0,legacyRetained:true,defaultSet:false});
 assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId),'unchanged');assert.equal(links.get(sub),v6.catalog.expanded.admin);assert.equal(defaultMenu,null);
 await assert.rejects(()=>prepareV6(c,proof,m.STAGE_LIFF,tallId,v3Rows,fake,render));
 const tabs=m.tabbedDefinitions(m.STAGE_LIFF,tallId),tiles=m.tabbedTiles(m.STAGE_LIFF,tallId);assert.equal(Object.keys(tabs).length,24);
 for(const [key,d] of Object.entries(tabs)){const [role,h,tab]=key.split('-');assert.equal(d.areas.reduce((sum,a)=>sum+a.bounds.width*a.bounds.height,0),1200*810);assert.equal(tiles[key].filter(t=>t.tab).length,role==='member'?1:role==='manager'?2:3);for(let i=0;i<d.areas.length;i++)for(let j=0;j<i;j++){const a=d.areas[i].bounds,b=d.areas[j].bounds;assert.ok(a.x>=b.x+b.width||b.x>=a.x+a.width||a.y>=b.y+b.height||b.y>=a.y+a.height);}
 for(const a of d.areas){if(a.action.type==='richmenuswitch'){assert.ok(tabs[a.action.richMenuAliasId.slice(6)]);assert.ok(a.action.richMenuAliasId.startsWith('zs-v7-'+role+'-'+h+'-'));}if(a.action.uri?.endsWith('entry=mySmash'))assert.equal(key,m.tabKey(role,true,'member',4));}
 if(h==='h'&&tab==='member'){const first=tiles[m.tabKey(role,true,'member',0)].map(({bounds,label,tab,selected})=>({bounds,label,tab,selected}));assert.deepEqual(tiles[key].map(({bounds,label,tab,selected})=>({bounds,label,tab,selected})),first);}}
 const v7rows=v3Rows.map(x=>({...x,hidden:x.role==='admin'})),v7=await prepareV7(c,proof,m.STAGE_LIFF,tallId,v7rows,fake,render);assert.equal(records.length,39);assert.equal(aliases.length,24);assert.equal(links.get(sub),v6.catalog.expanded.admin);
 assert.equal((await linkV7(proof,v7,()=>v7rows,fake)).linked,2);assert.equal(links.get(sub),v7.catalog.tabbed[m.tabKey('admin',true)]);assert.equal(links.get(other),v7.catalog.tabbed[m.tabKey('member',false)]);
 for(const role of ['member','manager','admin'])for(let step=0;step<4;step++)assert.equal(tabs[m.tabKey(role,true,'member',step)].areas[0].action.richMenuAliasId,m.tabAlias(m.tabKey(role,true,'member',step+1)));
 dbsql.exec("CREATE TABLE app_smash_publication(singleton_key TEXT,scope TEXT);CREATE TABLE app_smash_publication_members(member_id TEXT);CREATE TABLE app_developer_accounts(member_id TEXT,elevated INT,phrase_hash TEXT);INSERT INTO app_smash_publication VALUES('smash','developer');INSERT INTO app_developer_accounts VALUES('M1',1,'fictional');");
 links.set(sub,v7.catalog.tabbed[m.tabKey('admin',true,'manager')]);assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true,preserveTab:true}),'unchanged');
 assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true}),'linked');assert.equal(links.get(sub),v7.catalog.tabbed[m.tabKey('admin',true)]);
 dbsql.exec("UPDATE app_developer_accounts SET elevated=0");assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true,preserveTab:true}),'linked');assert.equal(links.get(sub),v7.catalog.tabbed[m.tabKey('admin',false)]);
 links.set(sub,v7.catalog.tabbed[m.tabKey('admin',false,'admin')]);dbsql.exec("UPDATE members SET is_admin=0 WHERE member_id='M1'; DELETE FROM team_memberships WHERE member_id='M1'");assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true,preserveTab:true}),'linked');assert.equal(links.get(sub),v7.catalog.tabbed[m.tabKey('member',false)]);
 // Alias corruption prevents selecting an incomplete V7 catalog; no unknown menu assignment.
 const oldAlias=aliases.pop();assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true,preserveTab:true}),'linked');assert.equal(links.get(sub),v6.catalog.expanded.member);aliases.push(oldAlias);
 const signedTab=(sourceType='user',bad=false)=>{const body=JSON.stringify({destination:bot,events:[{type:'postback',mode:'active',source:{type:sourceType,userId:sub},timestamp:now.getTime(),postback:{data:'zs-v7:member-n-member-0'}}]});return new Request('https://example.invalid/d1-app/v1/line/webhook',{method:'POST',headers:{'x-line-signature':bad?'wrong':createHmac('sha256',env.APP_NATIVE_MESSAGING_SECRET).update(body).digest('base64')},body});};
 const tabTasks=[],tabOptions={...options,waitUntil:p=>tabTasks.push(p)};const tabEnv={...env,APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_PARTICIPANT_TALL_LIFF_ID:tallId,APP_NATIVE_MY_SMASH_ENABLED:'true'};
 assert.equal((await handleLineWebhook(signedTab('group'),tabEnv,tabOptions)).status,200);assert.equal(tabTasks.length,0);assert.equal((await handleLineWebhook(signedTab('user',true),tabEnv,tabOptions)).status,401);assert.equal(tabTasks.length,0);assert.equal((await handleLineWebhook(signedTab(),tabEnv,tabOptions)).status,200);await Promise.all(tabTasks);assert.equal(links.get(sub),v7.catalog.tabbed[m.tabKey('member',false)]);
 const defs8=m.tabbedDefinitions(m.STAGE_LIFF,tallId,8),tiles8=m.tabbedTiles(m.STAGE_LIFF,tallId,8);
 const expected8={member:[[0,150,800,330,'参加連絡','attendance'],[800,150,400,330,'ビジター申請','visitor'],[0,480,800,330,'参加者一覧','participants'],[800,480,400,330,'対戦表閲覧','match']],manager:[[0,150,600,330,'集金管理','management'],[600,150,600,330,'全体収支管理表','ledger'],[0,480,400,330,'参加者管理','participantManage'],[400,480,400,330,'対戦表操作','matchManage'],[800,480,400,330,'その他管理機能','dutyManagement']],admin:[[0,150,600,330,'練習日程マスタ','scheduleMaster'],[600,150,600,330,'ビジター管理','visitorAdmin'],[0,480,600,330,'権限・通知設定','access'],[600,480,600,330,'その他管理機能','adminManagement']]};
 assert.equal(Object.keys(defs8).length,24);for(const [key,d] of Object.entries(defs8)){const [role,h,tab]=key.split('-');assert.equal(d.areas.reduce((sum,a)=>sum+a.bounds.width*a.bounds.height,0),1200*810);assert.deepEqual(tiles8[key].filter(t=>!t.tab).map(t=>[...Object.values(t.bounds),t.label,new URL(t.action.uri).searchParams.get('entry')]),expected8[tab]);for(const a of d.areas){if(a.action.type==='richmenuswitch')assert.ok(defs8[a.action.richMenuAliasId.slice(6)]&&a.action.richMenuAliasId.startsWith('zs-v8-'+role+'-'+h+'-'));if(a.action.uri?.endsWith('entry=mySmash'))assert.equal(key,m.tabKey(role,true,'member',4));}if(tab==='member'&&h==='h'){assert.deepEqual(tiles8[key].map(({bounds,label,tab,selected})=>({bounds,label,tab,selected})),tiles8[m.tabKey(role,true,'member',0)].map(({bounds,label,tab,selected})=>({bounds,label,tab,selected})));}}
 const rows8=[{sub,role:'member',hidden:false},{sub:other,role:'member',hidden:false}],v8=await prepareV8(c,proof,m.STAGE_LIFF,tallId,rows8,fake,render);assert.equal(records.length,63);assert.equal(aliases.length,48);assert.deepEqual(v8.catalog.tabbed,v7.catalog.tabbed);
 assert.equal((await linkV8(proof,v8,()=>rows8,fake)).linked,2);assert.equal(links.get(sub),v8.catalog.tabbedV8[m.tabKey('member',false)]);
 dbsql.exec("UPDATE members SET is_admin=1 WHERE member_id='M1';UPDATE app_developer_accounts SET elevated=1 WHERE member_id='M1'");assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true,preserveTab:true}),'linked');assert.equal(links.get(sub),v8.catalog.tabbedV8[m.tabKey('admin',true)]);
 links.set(sub,v8.catalog.tabbedV8[m.tabKey('admin',true,'member',4)]);assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true}),'linked');assert.equal(links.get(sub),v8.catalog.tabbedV8[m.tabKey('admin',true)]);
 const bad8=aliases.pop();assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true}),'linked');assert.equal(links.get(sub),v7.catalog.tabbed[m.tabKey('admin',true)]);aliases.push(bad8);
 dbsql.exec("UPDATE app_developer_accounts SET elevated=0 WHERE member_id='M1'");assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true}),'linked');assert.equal(links.get(sub),v8.catalog.tabbedV8[m.tabKey('admin',false)]);
 await assert.rejects(()=>prepareV8(c,proof,m.STAGE_LIFF,tallId,rows8,fake,render));assert.equal(records.length,63);assert.equal(defaultMenu,null);
 const tiles9=m.tabbedTiles(m.STAGE_LIFF,tallId,9),defs9=m.tabbedDefinitions(m.STAGE_LIFF,tallId,9);assert.deepEqual(JSON.parse(JSON.stringify(tiles9).replaceAll('zs-v9','zs-v8')),tiles8);assert.deepEqual(JSON.parse(JSON.stringify(defs9).replaceAll('zs-v9','zs-v8').replaceAll('STAGE-v9','STAGE-v8')),defs8);
 const rows9=[{sub,role:'admin',hidden:false}],previous9=records.length,oldAliases=JSON.stringify(aliases),oldLink=links.get(other);let renders9=0;const skyFake=t=>{renders9++;const b=Buffer.from(png);b[100]=renders9;return b;};
 await assert.rejects(()=>prepareV9(c,proof,m.STAGE_LIFF,tallId,rows8,fake,skyFake));assert.equal(records.length,previous9);assert.equal(renders9,0);
 const v9=await prepareV9(c,proof,m.STAGE_LIFF,tallId,rows9,fake,skyFake);assert.equal(records.length,87);assert.equal(aliases.length,72);assert.equal(renders9,6);assert.equal(JSON.stringify(aliases.slice(0,48)),oldAliases);assert.deepEqual(v9.catalog.tabbedV8,v8.catalog.tabbedV8);assert.equal(links.get(sub),v8.catalog.tabbedV8[m.tabKey('admin',false)]);
 await assert.rejects(()=>linkV9(proof,v9,()=>[{...rows9[0],hidden:true}],fake));assert.equal(links.get(sub),v8.catalog.tabbedV8[m.tabKey('admin',false)]);
 assert.equal((await linkV9(proof,v9,()=>rows9,fake)).linked,1);assert.equal(links.get(sub),v9.catalog.tabbedV9[m.tabKey('admin',false)]);assert.equal(links.get(other),oldLink);
 const bad9=aliases.pop();assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true}),'linked');assert.equal(links.get(sub),v8.catalog.tabbedV8[m.tabKey('admin',false)]);aliases.push(bad9);
 assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true}),'linked');assert.equal(links.get(sub),v9.catalog.tabbedV9[m.tabKey('admin',false)]);
 await assert.rejects(()=>prepareV9(c,proof,m.STAGE_LIFF,tallId,rows9,fake,skyFake));assert.equal(records.length,87);assert.equal(defaultMenu,null);
 const regHtml=require('../scripts/sky-premium-art.cjs').skyMenuHtml(m.legacyTiles.registration);assert.match(regHtml,/class="tile registration"/);assert.match(regHtml,/class="label">新規登録/);assert.match(regHtml,/class="brand">全力☆スマッシュ/);assert.match(regHtml,/background-position:33\.333333333333336% 100%/);
 assert.deepEqual({...m.registrationSkyDefinition(),name:defs.registration.name},defs.registration);
 const beforeReg=mutations.length,regLinks=JSON.stringify([...links]),regOldImage=Buffer.from(images.get(ids.registration));
 const regRender=()=>{const b=Buffer.from(png);b[101]=91;return b;};
 await assert.rejects(()=>provisionRegistrationSky({...c,messaging:{channel:'wrong'}},proof,m.STAGE_LIFF,tallId,fake,regRender));assert.equal(mutations.length,beforeReg);
 const reg=await provisionRegistrationSky(c,proof,m.STAGE_LIFF,tallId,fake,regRender);assert.equal(reg.created,1);assert.equal(reg.linked,0);assert.equal(records.length,88);assert.equal(aliases.length,73);assert.equal(JSON.stringify([...links]),regLinks);assert.deepEqual(images.get(ids.registration),regOldImage);assert.deepEqual(mutations.slice(beforeReg),['create','image','alias']);
 const catalogReg=await m.discoverCatalog(token,fake,{tallId});const regId=catalogReg.registrationSky;assert.ok(regId);assert.equal(links.get(sub),v9.catalog.tabbedV9[m.tabKey('admin',false)]);
 // Unregistered and withdrawn users use the same registration entry; incomplete activation falls back.
 const third='U'+'d'.repeat(32);const regAlias=aliases.pop();assert.equal(regAlias.richMenuId,regId);
 assert.equal(await m.syncMenu(token,db,third,fake,null,false,tallId),'linked');assert.equal(links.get(third),ids.registration);aliases.push(regAlias);
 const validImage=images.get(regId);images.delete(regId);assert.equal(await m.syncMenu(token,db,third,fake,null,false,tallId),'unchanged');images.set(regId,validImage);
 assert.equal(await m.syncMenu(token,db,third,fake,null,false,tallId),'linked');assert.equal(links.get(third),regId);
 dbsql.exec("UPDATE members SET active=0 WHERE member_id='M2'");assert.equal(await m.syncMenu(token,db,other,fake,null,false,tallId),'linked');assert.equal(links.get(other),regId);
 dbsql.exec("UPDATE members SET active=1 WHERE member_id='M2'");assert.equal(await m.syncMenu(token,db,other,fake,null,false,tallId),'linked');assert.equal(links.get(other),v9.catalog.tabbedV9[m.tabKey('member',false)]);
 await assert.rejects(()=>provisionRegistrationSky(c,proof,m.STAGE_LIFF,tallId,fake,regRender));assert.equal(records.length,88);assert.equal(aliases.length,73);assert.equal(defaultMenu,null);
 // Tournament entry: explicit preparation gate, complete closed/open catalogs,
 // role-specific actions, preserved hidden tabs, no provider change on stale state.
 const {prepareEntryMenus,renameRequest}=require('../scripts/app-native-rich-menu-deploy.cjs');
 const renameEnv={ZS_APP_STAGE_RICH_MENU_RENAME:'20261130-menu-rename-approved',GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:'a'.repeat(40),GITHUB_RUN_ID:'123',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved'};
 assert.equal(renameRequest({},'update-schedule'),false);assert.equal(renameRequest(renameEnv,'update-schedule'),true);
 for(const x of [{GITHUB_REPOSITORY:'other/repo'},{GITHUB_REF:'refs/heads/other'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_EVENT_NAME:'pull_request'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_SHA:'bad'},{GITHUB_RUN_ID:'bad'},{ZS_APP_STAGE_RICH_MENU_RENAME:'wrong'},{ZS_APP_STAGE_ENTRY_UPGRADE:'approved'},{ZS_APP_STAGE_NOTIFICATION_FOLLOW:'approved'},{ZS_APP_STAGE_RICH_MENU_V9:'approved'},{ZS_APP_STAGE_SETUP_ACTIVATION:'wrong'}])assert.throws(()=>renameRequest({...renameEnv,...x},'update-schedule'));
 assert.throws(()=>renameRequest(renameEnv,'deploy'));
 const t10=m.tabbedTiles(m.STAGE_LIFF,tallId,10),t11=m.tabbedTiles(m.STAGE_LIFF,tallId,11);
 assert.equal(Object.keys(t10).length,24);assert.equal(Object.keys(t11).length,24);
 for(const [key,tiles] of Object.entries(t11)){
  assert.equal(tiles.reduce((sum,t)=>sum+t.bounds.width*t.bounds.height,0),1200*810);
  for(let i=0;i<tiles.length;i++)for(let j=0;j<i;j++){const a=tiles[i].bounds,b=tiles[j].bounds;assert.ok(a.x>=b.x+b.width||b.x>=a.x+a.width||a.y>=b.y+b.height||b.y>=a.y+a.height);}
  assert.equal(tiles.filter(t=>t.label==='大会エントリー').length,key.includes('-member-')?1:0);
  assert.equal(t10[key].filter(t=>t.label==='大会エントリー').length,0);
  assert.deepEqual(tiles.filter(t=>t.label!=='大会エントリー').map(t=>t.label),t10[key].map(t=>t.label));
  if(key.endsWith('-admin'))assert.ok(tiles.some(t=>t.label==='利用者情報'&&t.action.uri.endsWith('?entry=access')));
  if(key.endsWith('-member-4'))assert.ok(tiles.some(t=>t.action.uri?.endsWith('?entry=mySmash')));
 }
 const sky=require('../scripts/sky-premium-art.cjs');assert.match(sky.skyMenuHtml(t11['member-n-member-0']),/大会エントリー/);assert.match(sky.skyMenuHtml(t10['admin-n-admin']),/利用者情報/);
 const priorEntryLinks=JSON.stringify([...links]),priorEntryWrites=mutations.length;
 await assert.rejects(()=>prepareEntryMenus(c,proof,m.STAGE_LIFF,tallId,{fetcher:fake,renderMenu:skyFake}));assert.equal(mutations.length,priorEntryWrites);
 const prep=await prepareEntryMenus(c,proof,m.STAGE_LIFF,tallId,{approved:true,fetcher:fake,renderMenu:skyFake});assert.deepEqual(prep,{created:48,images:12,linked:0,defaultSet:false});assert.equal(JSON.stringify([...links]),priorEntryLinks);
 const catEntry=await m.discoverCatalog(token,fake,{tallId});let openEntry=false;
 const entryOptions={entryMenuState:async()=>openEntry,smashEnabled:true,preserveTab:true};
 links.set(sub,catEntry.tabbedV9['admin-n-admin']);
 assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{smashEnabled:true,preserveTab:true}),'linked');assert.equal(links.get(sub),catEntry.tabbedV10['admin-n-admin']);
 links.set(sub,catEntry.tabbedV9[m.tabKey('admin',false)]);
 assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions),'linked');assert.equal(links.get(sub),catEntry.tabbedV10[m.tabKey('admin',false)]);
 openEntry=true;assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions),'linked');assert.equal(links.get(sub),catEntry.tabbedV11[m.tabKey('admin',false)]);
 links.set(sub,catEntry.tabbedV11['admin-n-admin']);openEntry=false;assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions),'linked');assert.equal(links.get(sub),catEntry.tabbedV10['admin-n-admin']);
 const missingAlias=aliases.pop();openEntry=true;await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions);assert.ok(Object.values(catEntry.tabbedV9).includes(links.get(sub)));aliases.push(missingAlias);
 let checks=0;const writesBeforeRace=mutations.length;assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,{...entryOptions,entryMenuState:async()=>++checks===1}),'changed_during_sync');assert.equal(mutations.length,writesBeforeRace);
 await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions);await m.syncMenu(token,db,sub,fake,null,false,tallId);assert.ok(Object.values(catEntry.tabbedV10).includes(links.get(sub)));
 assert.equal(await m.syncMenu(token,db,third,fake,null,false,tallId,entryOptions),'unchanged');assert.equal(links.get(third),regId);
 const unlinked='U'+'e'.repeat(32);assert.equal(await m.syncMenu(token,db,unlinked,fake,null,false,tallId,{...entryOptions,linkedOnly:true}),'unlinked');assert.equal(links.has(unlinked),false);
 await assert.rejects(()=>prepareEntryMenus(c,proof,m.STAGE_LIFF,tallId,{approved:true,fetcher:fake,renderMenu:skyFake}));
 const {inspectRenameCatalog,inspectRenameMain}=require('../scripts/app-native-rich-menu-deploy.cjs');
 const readOnly=async(url,o)=>{assert.equal(o.method,'GET');return fake(url,o);};
 const diagBefore=mutations.length,diag=await inspectRenameCatalog(token,readOnly);
 assert.equal(diag.totalMenus,136);assert.equal(diag.totalAliases,121);assert.equal(diag.defaultPresent,false);
 for(const v of [9,10,11]){assert.equal(diag.versions[v].exact,24);assert.equal(diag.versions[v].matchedAliases,24);assert.equal(diag.versions[v].mismatchedKeys.length,0);}
 assert.equal(diag.versions[10].images,24);assert.equal(diag.versions[11].images,24);assert.equal(diag.imageReadStopped,false);
 const removed=aliases.pop();const partial=await inspectRenameCatalog(token,readOnly);assert.equal(partial.versions[11].matchedAliases,23);aliases.push(removed);
 const broken=await inspectRenameCatalog(token,async(url,o)=>url.includes('/content')?new Response(null,{status:429}):readOnly(url,o));assert.equal(broken.imageReadStopped,true);assert.equal(mutations.length,diagBefore);
 await assert.rejects(()=>inspectRenameMain({},()=>{throw Error('must not contact LINE');}));
 const {recoverRenameAliases}=require('../scripts/app-native-rich-menu-deploy.cjs');
 const added=aliases.splice(73),beforeRecovery=mutations.length,progress=[];
 assert.equal(added.length,48);
 await assert.rejects(()=>recoverRenameAliases(token,fake));assert.equal(mutations.length,beforeRecovery);
 // A changed inventory cannot be used as permission to write.
 aliases.push(added[0]);await assert.rejects(()=>recoverRenameAliases(token,fake,{approved:true}));assert.equal(mutations.length,beforeRecovery);aliases.pop();
 const interrupted=async(url,o)=>{if(url.endsWith('/richmenu/alias')&&o.method==='POST'){await fake(url,o);throw Error('unknown');}return fake(url,o);};
 await assert.rejects(()=>recoverRenameAliases(token,interrupted,{approved:true}));assert.equal(mutations.length,beforeRecovery+1);
 await assert.rejects(()=>recoverRenameAliases(token,fake,{approved:true}));assert.equal(mutations.length,beforeRecovery+1);
 aliases.pop(); // reset the synthetic fixture only
 // LINE can return list/alias arrays in a different order between reads.
 const reads={aliases:0,richmenus:0};
 const shuffled=async(url,o)=>{const res=await fake(url,o);if(url.endsWith('/richmenu/list')||url.endsWith('/alias/list')){const json=await res.json(),key=url.endsWith('/alias/list')?'aliases':'richmenus';if(++reads[key]%2===0)json[key].reverse();return Response.json(json);}return res;};
 assert.deepEqual(await recoverRenameAliases(token,shuffled,{approved:true,report:p=>progress.push(p)}),{createdAliases:48,menusReused:48,imagesReused:48,oldAliasesRetained:73,defaultSet:false,linked:0});
 assert.equal(progress.at(-1).accepted,48);assert.equal(records.length,136);assert.equal(aliases.length,121);assert.deepEqual(aliases.slice(73),added);assert.equal(mutations.slice(beforeRecovery).every(x=>x==='alias'),true);
 const finalRecoveryWrites=mutations.length;await assert.rejects(()=>recoverRenameAliases(token,fake,{approved:true}));assert.equal(mutations.length,finalRecoveryWrites);
 // #898 V12: same closed layout, current image labels, old catalogs retained.
 const {prepareAttendanceMenus,attendanceRenameRequest,ATTENDANCE_MENU_MARKER,verifiedAttendanceStop,verifyAttendanceResume}=require('../scripts/app-native-rich-menu-deploy.cjs');
 const recoveryRepo='hitoriojisan52/zenryoku-smash-staging',recoveryWorkflow='.github/workflows/app-native-business-stage.yml',recoverySource=47234140621,recoveryJob=144709616569,recoveryHead='8fce01d4fea40ed317c374c29d6c077c29a8a87d';
 const permitEnv={...renameEnv,GITHUB_WORKFLOW_REF:recoveryRepo+'/'+recoveryWorkflow+'@refs/heads/main',ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_RICH_MENU_RENAME:'',ZS_APP_STAGE_ATTENDANCE_MENU_V12:ATTENDANCE_MENU_MARKER};
 const permitText='tree '+ 'b'.repeat(40)+'\nparent '+recoveryHead+'\n\n'+ATTENDANCE_MENU_MARKER+': #898 V12 pre-action recovery\n';
 const permitDate=new Date('2026-12-04T00:25:00Z');
 const sourceRun={id:recoverySource,head_sha:recoveryHead,workflow_id:428600337,path:recoveryWorkflow,repository:{full_name:recoveryRepo},head_branch:'main',event:'push',run_attempt:1,status:'completed',conclusion:'failure'};
 const sourceJobs={total_count:5,jobs:Object.entries({'offline-safety':'success','quota-preflight':'skipped','receipt-discovery-key':'skipped','receipt-discovery':'skipped','manual-new-business-stage-only':'failure'}).map(([name,conclusion])=>({id:name==='manual-new-business-stage-only'?recoveryJob:1,name,conclusion,status:'completed',run_id:recoverySource,steps:name==='manual-new-business-stage-only'?[{name:'Verify current main before any remote action',number:4,status:'completed',conclusion:'success'},{name:'Verify current D1 daily reserve before ordinary stage update',number:12,status:'completed',conclusion:'failure'},{name:'Dedicated approved stage action',number:13,status:'completed',conclusion:'skipped'}]:[]}))};
 assert.equal(verifiedAttendanceStop(sourceRun,sourceJobs),true);
 assert.throws(()=>verifiedAttendanceStop({...sourceRun,run_attempt:2},sourceJobs));
 const unsafeJobs=structuredClone(sourceJobs);unsafeJobs.jobs.at(-1).steps.at(-1).conclusion='failure';assert.throws(()=>verifiedAttendanceStop(sourceRun,unsafeJobs));
 const currentRun={...sourceRun,id:Number(permitEnv.GITHUB_RUN_ID),head_sha:permitEnv.GITHUB_SHA,status:'in_progress',conclusion:null};
 const recoveryFetch=async(url,o)=>{assert.equal(o.method,'GET');if(url.includes('?branch=main&head_sha='))return Response.json({total_count:1,workflow_runs:[currentRun]});if(url.endsWith('/'+recoverySource))return Response.json(sourceRun);if(url.endsWith('/'+recoverySource+'/jobs?filter=latest&per_page=100'))return Response.json(sourceJobs);throw Error('unexpected recovery GET');};
 const resumeProof=await verifyAttendanceResume(permitEnv,{fetcher:recoveryFetch,token:'synthetic-token-1234567890'});
 assert.equal(resumeProof,permitEnv.GITHUB_SHA+':'+permitEnv.GITHUB_RUN_ID+':'+recoverySource);
 assert.equal(attendanceRenameRequest({},'update-schedule'),false);
 assert.throws(()=>attendanceRenameRequest(permitEnv,'update-schedule',permitText,permitDate));
 const provedEnv={...permitEnv,ZS_APP_STAGE_ATTENDANCE_RESUME_PROOF:resumeProof};
 assert.equal(attendanceRenameRequest(provedEnv,'update-schedule',permitText,permitDate),true);
 for(const x of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/other'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{ZS_APP_STAGE_RICH_MENU_RENAME:'20261130-menu-rename-approved'},{ZS_APP_STAGE_ENTRY_HEADROOM:'old'},{ZS_APP_STAGE_OPTIONAL_RECEIPT:'old'},{ZS_APP_STAGE_ATTENDANCE_MENU_V12:'approved-attendance-menu-image-20261204'},{ZS_APP_STAGE_ATTENDANCE_RESUME_PROOF:'stale'}])assert.throws(()=>attendanceRenameRequest({...provedEnv,...x},'update-schedule',permitText,permitDate));
 assert.throws(()=>attendanceRenameRequest(provedEnv,'update-schedule',permitText.replace('parent 8','parent 9'),permitDate));assert.throws(()=>attendanceRenameRequest(provedEnv,'update-schedule',permitText,new Date('2026-12-03T23:59:59Z')));
 const t12=m.tabbedTiles(m.STAGE_LIFF,tallId,12),d12=m.tabbedDefinitions(m.STAGE_LIFF,tallId,12);
 assert.deepEqual(JSON.parse(JSON.stringify(t12).replaceAll('zs-v12','zs-v10')),t10);
 assert.equal(Object.keys(d12).length,24);
 for(const [key,tiles] of Object.entries(t12)){
  assert.equal(tiles.some(t=>t.label==='大会エントリー'),false);
  if(key.includes('-member-')){const html=sky.skyMenuHtml(tiles);assert.match(html,/class="label">参加連絡</);assert.doesNotMatch(html,/参加連絡・予定修正/);}
 }
 const before12=mutations.length,links12=JSON.stringify([...links]),aliases12=JSON.stringify(aliases),images12=new Map(images);
 // The fixture uses the exact validation origin; no real LINE access.
 const c12={...c,origin:'https://zenryoku-smash-app-native-business-stage.example.workers.dev'};
 const proof12={...proof,prior:{...proof.prior,endpoint:c12.origin+'/d1-app/v1/line/webhook'}};
 await assert.rejects(()=>prepareAttendanceMenus(c12,proof12,m.STAGE_LIFF,tallId,{fetcher:fake,renderMenu:skyFake}));
 assert.equal(mutations.length,before12);
 const ready12=await prepareAttendanceMenus(c12,proof12,m.STAGE_LIFF,tallId,{approved:true,fetcher:fake,renderMenu:skyFake,assertMain:()=>{}});
 assert.deepEqual(ready12,{created:24,images:6,aliases:24,linked:0,defaultSet:false});
 assert.equal(records.length,160);assert.equal(aliases.length,145);assert.equal(JSON.stringify(aliases.slice(0,121)),aliases12);assert.equal(JSON.stringify([...links]),links12);
 for(const [id,bytes] of images12)assert.deepEqual(images.get(id),bytes);
 const cat12=await m.discoverCatalog(token,fake,{tallId});openEntry=false;
 links.set(sub,cat12.tabbedV10['admin-n-admin']);
 assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions),'linked');assert.equal(links.get(sub),cat12.tabbedV12['admin-n-admin']);
 const bad12=aliases.pop();await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions);assert.equal(links.get(sub),cat12.tabbedV10['admin-n-admin']);aliases.push(bad12);
 openEntry=true;await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions);assert.equal(links.get(sub),cat12.tabbedV11['admin-n-admin']);openEntry=false;
 await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions);assert.equal(links.get(sub),cat12.tabbedV12['admin-n-admin']);
 const end12=mutations.length;await assert.rejects(()=>prepareAttendanceMenus(c12,proof12,m.STAGE_LIFF,tallId,{approved:true,fetcher:fake,renderMenu:skyFake,assertMain:()=>{}}));assert.equal(mutations.length,end12);
 const {prepareEntryRev4Menus,entryRev4MenuRequest,ENTRY_REV4_MENU_MARKER}=require('../scripts/app-native-rich-menu-deploy.cjs');
 const rev4Env={...renameEnv,ZS_APP_STAGE_RICH_MENU_RENAME:'',ZS_APP_STAGE_ENTRY_REV4_MENU:ENTRY_REV4_MENU_MARKER,GITHUB_WORKFLOW_REF:recoveryRepo+'/'+recoveryWorkflow+'@refs/heads/main'};
 const rev4Commit='tree '+ 'b'.repeat(40)+'\nparent 396708542c23ec2cf5b4c7a3ab82b9163ed767b5\n\n'+ENTRY_REV4_MENU_MARKER+': #731 V14/V15 preparation only\n';
 const rev4Date=new Date('2026-12-13T04:00:00Z');
 assert.equal(entryRev4MenuRequest({},'update-schedule'),false);
 assert.equal(entryRev4MenuRequest(rev4Env,'update-schedule',rev4Commit,rev4Date),true);
 for(const x of [{GITHUB_REPOSITORY:'other/repo'},{GITHUB_WORKFLOW_REF:'other'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_EVENT_NAME:'pull_request'},{GITHUB_REF:'refs/heads/other'},{GITHUB_SHA:'396708542c23ec2cf5b4c7a3ab82b9163ed767b5'},{ZS_APP_STAGE_ENTRY_REV4_MENU:'old'},{ZS_APP_STAGE_RICH_MENU_RENAME:'old'},{ZS_APP_STAGE_NOTIFICATION_FOLLOW:'old'},{ZS_APP_STAGE_ENTRY_HEADROOM:'old'},{ZS_APP_STAGE_OPTIONAL_RECEIPT:'old'},{ZS_RECEIPT_RECOVERY_DIAGNOSE:'old'}])assert.throws(()=>entryRev4MenuRequest({...rev4Env,...x},'update-schedule',rev4Commit,rev4Date));
 assert.throws(()=>entryRev4MenuRequest(rev4Env,'deploy',rev4Commit,rev4Date));
 assert.throws(()=>entryRev4MenuRequest(rev4Env,'update-schedule',rev4Commit.replace('396708542c23ec2cf5b4c7a3ab82b9163ed767b5','c'.repeat(40)),rev4Date));
 assert.throws(()=>entryRev4MenuRequest(rev4Env,'update-schedule',rev4Commit.replace('preparation only','activation'),rev4Date));
 assert.throws(()=>entryRev4MenuRequest(rev4Env,'update-schedule',rev4Commit,new Date('2026-12-14T00:00:00Z')));
 assert.throws(()=>entryRev4MenuRequest(rev4Env,'update-schedule',rev4Commit.replace('\n\n','\nparent '+ 'd'.repeat(40)+'\n\n'),rev4Date));
 // Identical tiles must render identical bytes on preparation and readback.
 const rev4Render=tiles=>{const b=Buffer.from(png);require('node:crypto').createHash('sha256').update(JSON.stringify(tiles)).digest().copy(b,100);return b;};
 const before14=mutations.length,links14=JSON.stringify([...links]),aliases14=structuredClone(aliases),images14=new Map(images);
 await assert.rejects(()=>prepareEntryRev4Menus(c12,proof12,m.STAGE_LIFF,tallId,{fetcher:fake,renderMenu:rev4Render}));
 await assert.rejects(()=>prepareEntryRev4Menus(c12,proof12,m.STAGE_LIFF,tallId,{approved:true,fetcher:fake,renderMenu:rev4Render}));
 await assert.rejects(()=>prepareEntryRev4Menus(c12,proof12,'bad',tallId,{approved:true,fetcher:fake,renderMenu:rev4Render,assertMain:()=>{}}));assert.equal(mutations.length,before14);
 const missing12=aliases.pop();await assert.rejects(()=>prepareEntryRev4Menus(c12,proof12,m.STAGE_LIFF,tallId,{approved:true,fetcher:fake,renderMenu:rev4Render,assertMain:()=>{}}));assert.equal(mutations.length,before14);aliases.push(missing12);
 let mainChecks=0;const ready14=await prepareEntryRev4Menus(c12,proof12,m.STAGE_LIFF,tallId,{approved:true,fetcher:fake,renderMenu:rev4Render,assertMain:()=>{mainChecks++}});
 assert.deepEqual(ready14,{created:48,images:12,linked:0,defaultSet:false});assert.equal(mainChecks,3);assert.equal(records.length,208);assert.equal(aliases.length,193);assert.deepEqual(aliases.slice(0,145),aliases14);assert.equal(JSON.stringify([...links]),links14);for(const [id,bytes] of images14)assert.deepEqual(images.get(id),bytes);
 const {entryRev4SyncRequest,ENTRY_REV4_SYNC_MARKER,verifyRev4PreparationOutcome,verifyRev4PreparationRun,verifyEntryRev4Prepared}=require('../scripts/app-native-rich-menu-deploy.cjs');
 const syncEnv={...rev4Env,ZS_APP_STAGE_ENTRY_REV4_MENU:'',ZS_APP_STAGE_ENTRY_REV4_SYNC:ENTRY_REV4_SYNC_MARKER};
 const syncText='tree '+ 'b'.repeat(40)+'\nparent b38b46b865c49ac55e6150aa1bc5e27ed9fcbb1d\n\n'+ENTRY_REV4_SYNC_MARKER+': #731 stage menu synchronization only\n';
 assert.equal(entryRev4SyncRequest({},'update-schedule'),false);
 assert.equal(entryRev4SyncRequest(syncEnv,'update-schedule',syncText,rev4Date),true);
 for(const extra of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_REF:'refs/heads/other'},{GITHUB_RUN_ID:'49069106516'},{ZS_APP_STAGE_ENTRY_REV4_MENU:ENTRY_REV4_MENU_MARKER},{ZS_APP_STAGE_NOTIFICATION_FOLLOW:'old'}])assert.throws(()=>entryRev4SyncRequest({...syncEnv,...extra},'update-schedule',syncText,rev4Date));
 assert.throws(()=>entryRev4SyncRequest(syncEnv,'update-schedule',syncText.replace('b38b46b865c49ac55e6150aa1bc5e27ed9fcbb1d','c'.repeat(40)),rev4Date));
 const prepRun={id:49069106516,head_sha:'1f0f85694f4ccee23a0cfab34cea86ddb6b9d9f1',repository:{full_name:recoveryRepo},path:recoveryWorkflow,event:'push',head_branch:'main',run_attempt:1,status:'completed',conclusion:'success'};
 const prepJobs={total_count:6,jobs:Object.entries({'offline-safety':'success','shared-role-current-inspection':'skipped','quota-preflight':'skipped','receipt-discovery':'skipped','receipt-discovery-key':'skipped','manual-new-business-stage-only':'success'}).map(([name,conclusion],i)=>({id:name==='manual-new-business-stage-only'?150938744042:i+1,name,run_id:prepRun.id,status:'completed',conclusion,steps:name==='manual-new-business-stage-only'?['Verify current main before any remote action','Verify current D1 daily reserve before ordinary stage update','Dedicated approved stage action'].map(name=>({name,status:'completed',conclusion:'success'})):[]}))};
 assert.equal(verifyRev4PreparationOutcome(prepRun,prepJobs),true);
 assert.throws(()=>verifyRev4PreparationOutcome({...prepRun,head_sha:'b38b46b865c49ac55e6150aa1bc5e27ed9fcbb1d'},prepJobs));
 assert.throws(()=>entryRev4SyncRequest(syncEnv,'update-schedule',syncText.replace('b38b46b865c49ac55e6150aa1bc5e27ed9fcbb1d','1f0f85694f4ccee23a0cfab34cea86ddb6b9d9f1'),rev4Date));
 assert.throws(()=>verifyRev4PreparationOutcome({...prepRun,conclusion:'failure'},prepJobs));
 assert.throws(()=>verifyRev4PreparationOutcome({...prepRun,status:'in_progress'},prepJobs));
 const damagedJobs=structuredClone(prepJobs);damagedJobs.jobs.at(-1).steps.at(-1).conclusion='skipped';assert.throws(()=>verifyRev4PreparationOutcome(prepRun,damagedJobs));
 let proofReads=0;assert.equal(await verifyRev4PreparationRun('synthetic-token-1234567890',async(url,o)=>{assert.equal(o.method,'GET');proofReads++;return Response.json(url.endsWith('/jobs?filter=latest&per_page=100')?prepJobs:prepRun)}),true);assert.equal(proofReads,2);
 const beforeProof=mutations.length,proofOpts={fetcher:readOnly,renderMenu:rev4Render,assertMain:()=>{}};
 assert.deepEqual(await verifyEntryRev4Prepared(c12,proof12,m.STAGE_LIFF,tallId,proofOpts),{definitions:48,images:48,imageKinds:12,aliases:48,defaultSet:false,linked:0});
 const lostAlias=aliases.pop();await assert.rejects(()=>verifyEntryRev4Prepared(c12,proof12,m.STAGE_LIFF,tallId,proofOpts));aliases.push(lostAlias);assert.equal(mutations.length,beforeProof);
 console.log('REV4 activation prerequisites: fixed completed preparation, exact catalogs and all 48 image bytes read-only, no mutations PASS');
 const cat14=await m.discoverCatalog(token,fake,{tallId});openEntry=false;links.set(sub,cat12.tabbedV12['admin-n-admin']);
 assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions),'linked');assert.equal(links.get(sub),cat14.tabbedV14['admin-n-admin']);
 openEntry=true;assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions),'linked');assert.equal(links.get(sub),cat14.tabbedV15['admin-n-admin']);
 openEntry=false;assert.equal(await m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions),'linked');assert.equal(links.get(sub),cat14.tabbedV14['admin-n-admin']);
 const bad14=aliases.pop(),stop14=mutations.length;await assert.rejects(()=>m.syncMenu(token,db,sub,fake,null,false,tallId,entryOptions));assert.equal(mutations.length,stop14);aliases.push(bad14);
 await assert.rejects(()=>prepareEntryRev4Menus(c12,proof12,m.STAGE_LIFF,tallId,{approved:true,fetcher:fake,renderMenu:rev4Render,assertMain:()=>{}}));assert.equal(mutations.length,stop14);
 console.log('REV4 V14/V15: 48 prepared definitions, 12 verified images, no default/link changes, role and recruitment switch, stale/partial/duplicate refusal PASS');
 console.log('V12: six refreshed Sky images, 24 closed menus and aliases, old catalog and role/tab preservation, partial fallback, open V11 unchanged PASS');
 console.log('Entry menu: 48 isolated definitions, old images/aliases preserved, open/close, stale state, incomplete fallback, no relink on prepare PASS');
 console.log('Sky registration: one full-size entry, image verified before alias, incomplete fallback, role switching, no default or bulk PASS');
 console.log('Sky V9: identical V8 interactions, six new images, old aliases retained, single validation user, incomplete fallback PASS');
 console.log('V8: six columns exact layout, Full roster, old V7 retained, five-tap gate and fallback PASS');
 console.log('V7 tabs: 24 definitions, aliases, identical stages, 5th URI, scope, role downgrade, reset PASS');
 console.log('Native rich menu: three exact menus, no default, live role selection, signed follow, unknown assignment no retry PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
