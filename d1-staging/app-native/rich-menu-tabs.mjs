// Role-specific LINE rich-menu tabs. Navigation is not authorization.
const roles=['member','manager','admin'];
export const tabKey=(role,hidden,tab='member',step=0)=>role+'-'+(hidden?'h':'n')+'-'+tab+(tab==='member'?'-'+step:'');
export const tabAlias=(key,version=7)=>'zs-v'+version+'-'+key;
export const tabRoles=role=>roles.slice(0,roles.indexOf(role)+1);
export const directMenuScreens=Object.freeze({cash:'cashCounter',ledger:'openLedger',participantManage:'managePeople',reimbursement:'reimbursementBtn',tournament:'d1TournamentOpen',adminManagement:'manageBtn',dutyManagement:'manageBtn'});
const uri=(full,entry)=>({type:'uri',uri:'https://liff.line.me/'+full+'?entry='+entry});
const sw=(key,label,version)=>({type:'richmenuswitch',label,richMenuAliasId:tabAlias(key,version),data:'zs-v'+version+':'+key});
const labels={member:'メンバー',manager:'当番担当',admin:'管理者'};
function tile(x,y,width,height,label,action,tab=false,selected=false){return {bounds:{x,y,width,height},label,action,tab,selected};}
export function tabbedTiles(full,tall,version=7){
 if(![7,8,9,10,11,12,13,14,15].includes(version))throw Error('RICH_MENU_NO_GO');
 const idle={type:'postback',label:'メンバー',data:'zs-v'+version+':idle'};
 if(!/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(full)||!(/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(tall))||full===tall||full.split('-')[0]!==tall.split('-')[0])throw Error('RICH_MENU_NO_GO');
 const out={};
 for(const role of roles)for(const hidden of [false,true])for(const tab of tabRoles(role))for(let step=0;step<(tab==='member'&&hidden?5:1);step++){
  const key=tabKey(role,hidden,tab,step),available=tabRoles(role),w=1200/available.length;
  const header=available.map((t,i)=>{
   const target=tabKey(role,hidden,t);
   let action=t===tab?{type:'postback',label:labels[t],data:'zs-v'+version+':idle'}:sw(target,labels[t],version);
   if(t==='member'&&tab==='member')action=!hidden?idle:step===4?uri(full,'mySmash'):sw(tabKey(role,true,'member',step+1),labels[t],version);
   return tile(w*i,0,w,150,labels[t],action,true,t===tab);
  });
  const u=(x,y,w,h,label,entry)=>tile(x,y,w,h,label,uri(full,entry));
  let body;
  if(tab==='member')body=[u(0,150,800,330,'参加連絡','attendance'),u(800,150,400,330,'ビジター申請','visitor'),tile(0,480,800,330,'参加者一覧',{type:'uri',uri:'https://liff.line.me/'+tall}),u(800,480,400,330,'対戦表閲覧','match')];
  else if(tab==='manager')body=[u(0,150,400,330,'集金管理','management'),u(400,150,400,330,'現金確認','cash'),u(800,150,400,330,'参加者管理','participantManage'),u(0,480,400,330,'立替精算','reimbursement'),u(400,480,400,330,'全体収支管理表','ledger'),u(800,480,400,330,'対戦表操作','matchManage')];
  else body=[u(0,150,400,330,'練習日程マスタ','scheduleMaster'),u(400,150,400,330,'ビジター管理','visitorAdmin'),u(800,150,400,330,'権限・通知設定','access'),u(0,480,600,330,'大会当番実績','tournament'),u(600,480,600,330,'その他管理機能','adminManagement')];
  if(version>=8){ // V9 is the V8 interaction contract with a new image catalog.
   if(tab==='member')body[2]=u(0,480,800,330,'参加者一覧','participants');
   else if(tab==='manager')body=[u(0,150,600,330,'集金管理','management'),u(600,150,600,330,'全体収支管理表','ledger'),u(0,480,400,330,'参加者管理','participantManage'),u(400,480,400,330,'対戦表操作','matchManage'),u(800,480,400,330,'その他管理機能','dutyManagement')];
   else body=[u(0,150,600,330,'練習日程マスタ','scheduleMaster'),u(600,150,600,330,'ビジター管理','visitorAdmin'),u(0,480,600,330,'権限・通知設定','access'),u(600,480,600,330,'その他管理機能','adminManagement')];
  }
  if(version>=10&&tab==='admin')body=body.map(t=>t.label==='権限・通知設定'?{...t,label:'利用者情報'}:t);
  // Only the open catalog adds a tournament button. Preserve the two upper
  // tiles, all other actions and the five-tap My Smash navigation.
  if(version===11&&tab==='member')body=[body[0],body[1],u(0,480,400,330,'参加者一覧','participants'),u(400,480,400,330,'大会エントリー','tournamentEntry'),body[3]];
  // V13 is the new open catalog candidate. Do not change already provisioned V11/V12 IDs.
  // REV4 uses new immutable catalogs: V14 closed, V15 open. Never modify V12/V13.
  if(version>=14&&tab==='admin')body=[body[0],body[1],u(0,480,400,330,'利用者情報','access'),u(400,480,400,330,'大会管理','tournamentEntry&view=manage'),u(800,480,400,330,'その他管理機能','adminManagement')];
  if(version===13||version===15){body=[u(0,150,1200,120,'大会エントリー','tournamentEntry'),...body.map(t=>({...t,bounds:{...t.bounds,y:t.bounds.y===150?270:540,height:270}}))];}
  out[key]=[...header,...body];
 }
 return out;
}
export const tabbedDefinitions=(full,tall,version=7)=>Object.fromEntries(Object.entries(tabbedTiles(full,tall,version)).map(([key,tiles])=>[key,{size:{width:1200,height:810},selected:true,name:'ZS-D1-STAGE-v'+version+'-'+key,chatBarText:'メニュー',areas:tiles.map(({bounds,action})=>({bounds:{...bounds},action:{...action}}))}]));
export const tabbedImageKey=key=>key.split('-')[0]+'-'+key.split('-')[2];
export const tabbedAllowed=(key,role,hidden)=>typeof key==='string'&&key.startsWith(role+'-'+(hidden?'h':'n')+'-');
export function tabbedAliasMatches(ids,aliases,version=7){
 if(!Array.isArray(aliases))return false;
 const seen=new Set();
 for(const a of aliases){if(typeof a?.richMenuAliasId!=='string'||seen.has(a.richMenuAliasId))return false;seen.add(a.richMenuAliasId);}
 return Object.entries(ids).every(([key,id])=>aliases.some(a=>a.richMenuAliasId===tabAlias(key,version)&&a.richMenuId===id));
}
