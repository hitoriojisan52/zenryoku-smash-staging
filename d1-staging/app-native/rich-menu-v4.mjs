// #1221 V4 immutable candidate. Pure definitions only: no remote LINE writes,
// no changes to the installed V14/V15 catalogs, aliases or synchronization.
import {tabKey,tabRoles} from './rich-menu-tabs.mjs';
const targets=Object.freeze({
 stage:{full:'2012771887-50YzlwL5',menu:'https://miniapp.line.me/2013279510-9W7sLmMY',prefix:'zs-v',name:'ZS-D1-STAGE-v'},
 production:{full:'2012934945-MPGHJQwN',menu:'https://miniapp.line.me/2013279512-kzr4aCR2',prefix:'zs-prd-v',name:'ZS-D1-PRD-v'}
});
const labels={member:'メンバー',manager:'当番担当',admin:'管理者'};
const roles=Object.keys(labels);
const fail=()=>{throw Error('RICH_MENU_V4_NO_GO')};
export function v4Catalog({environment,full,tournament,profilePublic,gachaPublic}={}){
 const target=Object.hasOwn(targets,environment)?targets[environment]:null;
 if(!target||target.full!==full||![tournament,profilePublic,gachaPublic].every(x=>typeof x==='boolean')||gachaPublic&&!profilePublic)fail();
 const version=tournament?17:16;
 const variant=Number(profilePublic)+''+Number(gachaPublic);
 const alias=key=>target.prefix+version+'-'+variant+'-'+key;
 const uri=entry=>({type:'uri',uri:'https://liff.line.me/'+full+'?entry='+entry});
 const idle=label=>({type:'postback',label,data:target.prefix+version+':idle'});
 const sw=(key,label)=>({type:'richmenuswitch',label,richMenuAliasId:alias(key),data:target.prefix+version+':'+key});
 const tile=(x,y,width,height,label,action,extra={})=>({bounds:{x,y,width,height},label,action,...extra});
 const y=tournament?370:260,h1=tournament?175:230,h2=tournament?155:200,h3=810-y-h1-h2;
 const tiles={},definitions={},aliases={};
 for(const role of roles)for(const hidden of [false,true])for(const tab of tabRoles(role))for(let step=0;step<(tab==='member'&&hidden?5:1);step++){
  const key=tabKey(role,hidden,tab,step),available=tabRoles(role),w=1200/available.length;
  const header=available.map((t,i)=>{
   let action=t===tab?idle(labels[t]):sw(tabKey(role,hidden,t),labels[t]);
   if(t==='member'&&tab==='member'&&hidden)action=step===4?uri('mySmash'):sw(tabKey(role,true,'member',step+1),labels[t]);
   return tile(w*i,160,w,100,labels[t],action,{tab:true,selected:t===tab});
  });
  const u=(x,y,w,h,label,entry,extra)=>tile(x,y,w,h,label,uri(entry),extra);
  const profile=hidden&&profilePublic,gacha=hidden&&gachaPublic;
  let body;
  if(tab==='member'){
   const extra=profile||gacha;
   body=[u(0,y,800,h1,'参加連絡','attendance'),u(800,y,400,h1,'ビジター申請','visitor'),u(0,y+h1,800,h2+(extra?0:h3),'参加者一覧','participants'),u(800,y+h1,400,h2+(extra?0:h3),'対戦表閲覧','match')];
   if(profile)body.push(u(0,y+h1+h2,gacha?600:1200,h3,'マイ☆スマッシュ','mySmash',{kind:'profile'}));
   if(gacha)body.push(u(profile?600:0,y+h1+h2,profile?600:1200,h3,'全力ガチャ','mySmashGacha',{kind:'gacha'}));
  }else if(tab==='manager')body=[u(0,y,800,h1,'集金管理','management'),u(800,y,400,h1,'全体収支管理表','ledger'),u(0,y+h1,400,h2,'立替精算','reimbursement'),u(400,y+h1,400,h2,'参加者管理','participantManage'),u(800,y+h1,400,h2,'対戦表操作','matchManage'),u(0,y+h1+h2,1200,h3,'その他管理機能','dutyManagement',{kind:'extra'})];
  else body=[u(0,y,600,h1,'練習日程マスタ','scheduleMaster'),u(600,y,600,h1,'ビジター管理','visitorAdmin'),u(0,y+h1,600,h2,'利用者情報','access'),u(600,y+h1,600,h2,'大会管理','tournamentEntry&view=manage'),u(0,y+h1+h2,1200,h3,'その他管理機能','adminManagement',{kind:'extra'})];
  const all=[tile(0,0,1200,160,'総合メニュー',{type:'uri',uri:target.menu},{kind:'brand'}),...header,...(tournament?[u(0,260,1200,110,'大会エントリー','tournamentEntry',{kind:'event'})]:[]),...body];
  tiles[key]=all;
  definitions[key]={size:{width:1200,height:810},selected:true,name:target.name+version+'-'+variant+'-'+key,chatBarText:'メニュー',areas:all.map(({bounds,action})=>({bounds:{...bounds},action:{...action}}))};
  aliases[key]=alias(key);
 }
 return {version,tiles,definitions,aliases};
}
// A future cutover must re-check the existing server-derived role and discovery
// flag before selecting from the pre-provisioned catalog. Never trust a key
// supplied by an old action/alias, and keep the old catalogs until rollback.
export function v4Selection(catalog,{role,hidden,previous}={}){
 if(!roles.includes(role)||typeof hidden!=='boolean'||!catalog?.definitions)fail();
 const fallback=tabKey(role,hidden);
 const key=typeof previous==='string'&&previous.startsWith(role+'-'+(hidden?'h':'n')+'-')&&Object.hasOwn(catalog.definitions,previous)?previous:fallback;
 if(!Object.hasOwn(catalog.definitions,key))fail();
 return key;
}
export function v4AliasesMatch(catalog,ids,list){
 if(!catalog?.aliases||!ids||!Array.isArray(list)||Object.keys(ids).length!==Object.keys(catalog.aliases).length)return false;
 const seen=new Set(),map=new Map();
 for(const a of list){if(typeof a?.richMenuAliasId!=='string'||seen.has(a.richMenuAliasId))return false;seen.add(a.richMenuAliasId);map.set(a.richMenuAliasId,a.richMenuId);}
 return Object.entries(catalog.aliases).every(([key,alias])=>/^richmenu-[0-9a-f]{32}$/i.test(ids[key]??'')&&map.get(alias)===ids[key])&&new Set(Object.values(ids)).size===Object.keys(ids).length;
}
