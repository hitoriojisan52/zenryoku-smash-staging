/** Dedicated D1 validation bot, per-user navigation only. No business writes.
 * The fixed menu definitions are shared by provisioning and runtime. */
export const STAGE_CHANNEL='2012782629',STAGE_LIFF='2012771887-50YzlwL5';
const subject=x=>typeof x==='string'&&/^U[0-9a-f]{32}$/i.test(x);
const menuId=x=>typeof x==='string'&&/^richmenu-[0-9a-f]{32}$/i.test(x);
const fail=()=>{throw Error('RICH_MENU_NO_GO');};
const size={width:1200,height:810};
const uri=entry=>({type:'uri',uri:'https://liff.line.me/'+STAGE_LIFF+'?entry='+entry});
const message=text=>({type:'message',text});
const entry=(x,y,width,height,label,action)=>({bounds:{x,y,width,height},label,action});
const common=(h)=>[
 entry(0,0,600,h,'参加連絡・予定修正',uri('attendance')),
 entry(600,0,600,h,'日程確認',message('日程確認')),
 entry(0,h,600,h,'参加者一覧',message('参加者一覧')),
 entry(600,h,600,h,'対戦表',uri('match'))];
export const menuTiles={
 registration:[entry(0,0,1200,810,'新規登録',uri('registration'))],
 member:common(405),
 manager:[...common(270),entry(0,540,1200,270,'運用管理ツール',uri('management'))]
};
export const menuDefinitions=()=>Object.fromEntries(Object.entries(menuTiles).map(([role,tiles])=>[role,{
 size:{...size},selected:true,name:'ZS-D1-STAGE-v1-'+role,chatBarText:'メニュー',
 areas:tiles.map(({bounds,action})=>({bounds:{...bounds},action:{...action}}))
}]));
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
export const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export function menuReady(env){
 return env?.ZS_APP_STAGE_MESSAGING_ENABLED==='true'&&env.APP_NATIVE_MESSAGING_CHANNEL_ID===STAGE_CHANNEL&&env.APP_NATIVE_LIFF_ID===STAGE_LIFF&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&subject(env.APP_NATIVE_MESSAGING_BOT_ID)&&/^[a-f0-9]{32}$/i.test(env.APP_NATIVE_MESSAGING_SECRET||'')&&env.APP_NATIVE_MESSAGING_SECRET!==env.APP_NATIVE_LINE_CHANNEL_SECRET&&env.LINE_LOGIN_CHANNEL_ID===STAGE_LIFF.split('-')[0];
}
export async function menuApi(token,path,{method='GET',body,bytes,fetcher=fetch,missing=false}={}){
 const image=path.endsWith('/content');
 const url=(image?'https://api-data.line.me':'https://api.line.me')+'/v2/bot'+path;
 let res;try{res=await fetcher(url,{method,redirect:'manual',headers:{authorization:'Bearer '+token,...(bytes?{'content-type':'image/png'}:body?{'content-type':'application/json'}:{})},...(bytes?{body:bytes}:body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(8000)});}catch{fail();}
 if(res.redirected)fail();
 if(missing&&method==='GET'&&res.status===404)return null;
 if(!res.ok)fail();
 if(image&&method==='GET'){const b=new Uint8Array(await res.arrayBuffer());if(b.length>1000000)fail();return b;}
 if(method!=='GET'&&!(method==='POST'&&path==='/richmenu'))return true;
 try{return await res.json();}catch{fail();}
}
export async function discoverMenus(token,fetcher=fetch,{exclusive=false,allowPartial=false}={}){
 const v=await menuApi(token,'/richmenu/list',{fetcher});
 if(!Array.isArray(v?.richmenus)||v.richmenus.length>1000)fail();
 const defs=menuDefinitions(),out={};
 for(const m of v.richmenus){
  const role=Object.keys(defs).find(k=>defs[k].name===m?.name);
  if(!role){if(exclusive)fail();continue;}
  if(Object.hasOwn(out,role)||!menuId(m.richMenuId))fail();
  const {richMenuId,...rest}=m;
  if(!same(rest,defs[role]))fail();
  out[role]=richMenuId;
 }
 if(!allowPartial&&Object.keys(out).length!==3)fail();
 return out;
}
export async function desiredMenu(db,sub){
 if(!subject(sub))fail();
 const row=await db.prepare("SELECT CASE WHEN m.active<>1 THEN 'registration' WHEN m.is_admin=1 OR EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=m.member_id AND tm.active=1 AND t.active=1) THEN 'manager' ELSE 'member' END AS role FROM members m WHERE m.line_user_id=?").bind(sub).first();
 const role=row?.role||'registration';
 if(!Object.hasOwn(menuTiles,role))fail();
 return role;
}
export async function linkedMenu(token,sub,fetcher=fetch){
 if(!subject(sub))fail();
 const v=await menuApi(token,'/user/'+sub+'/richmenu',{fetcher,missing:true});
 if(v===null)return null;
 if(!menuId(v.richMenuId))fail();
 return v.richMenuId;
}
// No delete, default, bulk, broadcast, or unrelated menu replacement.
// Read current role immediately before writing, then verify observed result.
// An ambiguous write is never retried in the same invocation.
export async function syncMenu(token,db,sub,fetcher=fetch,known=null){
 const ids=known||await discoverMenus(token,fetcher);
 if(Object.keys(ids).length!==3||Object.values(ids).some(x=>!menuId(x)))fail();
 const current=await linkedMenu(token,sub,fetcher);
 if(current!==null&&!Object.values(ids).includes(current))fail();
 const wanted=ids[await desiredMenu(db,sub)];
 if(current===wanted)return 'unchanged';
 await menuApi(token,'/user/'+sub+'/richmenu/'+wanted,{method:'POST',fetcher});
 if(await linkedMenu(token,sub,fetcher)!==wanted)fail();
 if(ids[await desiredMenu(db,sub)]!==wanted)return 'changed_during_sync';
 return 'linked';
}
