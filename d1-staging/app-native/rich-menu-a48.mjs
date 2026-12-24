// #1249 immutable A48 candidate. Existing V16/V17 definitions are untouched.
import {v4Catalog,v4Selection,v4AliasesMatch} from './rich-menu-v4.mjs';
export function a48Catalog(input){
 const previous=v4Catalog(input),version=previous.version+2,tiles={},definitions={},aliases={};
 const rewrite=s=>s.replace(/^(zs-(?:prd-)?v)(16|17)(?=[-:])/,'$1'+version);
 const valid=key=>!/-member-[1-4]$/.test(key);
 for(const [key,old] of Object.entries(previous.tiles)){
  if(!valid(key))continue;
  const ownMember=key.startsWith('member-'),event=input.tournament,oldY=event?370:260,oldH1=event?175:230;
  const bottom=old.some(t=>['extra','profile','gacha'].includes(t.kind))?96:0;
  const start=128+(ownMember?0:96)+(event?96:0),avail=810-start-bottom;
  const oldH2=bottom?(event?155:200):810-oldY-oldH1;
  const h1=oldH1+Math.floor((avail-oldH1-oldH2)/2),h2=avail-h1;
  const alias=previous.aliases[key];aliases[key]=rewrite(alias);
  const list=old.filter(t=>!(ownMember&&t.tab)).map(t=>{
   const b=t.bounds,action={...t.action};let bounds={...b},ordinaryArt,ordinaryLabel;
   if(t.kind==='brand')bounds.height=128;
   else if(t.tab){bounds.y=128;bounds.height=96;
    if(t.selected){action.type='postback';delete action.richMenuAliasId;delete action.uri;action.data=(input.environment==='production'?'zs-prd-v':'zs-v')+version+':idle';}
   }else if(t.kind==='event'){bounds.y=start-96;bounds.height=96;}
   else if(t.kind){bounds.y=start+h1+h2;bounds.height=96;}
   else{
    bounds.y=b.y===oldY?start:start+h1;bounds.height=b.y===oldY?h1:h2;
    ordinaryArt=b.width>=600?104:86;ordinaryLabel=b.width>=600?39:34;
    if(b.height===230)ordinaryArt=148;if(b.y===490)ordinaryArt=116;if(b.y===545){ordinaryArt=76;ordinaryLabel=36;}
    if(ownMember)ordinaryArt+=32;
   }
   if(action.richMenuAliasId)action.richMenuAliasId=rewrite(action.richMenuAliasId);
   if(action.data)action.data=rewrite(action.data);
   return {...t,bounds,action,...(ordinaryArt?{ordinaryArt,ordinaryLabel}:{})};
  });
  tiles[key]=list;definitions[key]={...previous.definitions[key],name:previous.definitions[key].name.replace(/-v(16|17)-/,'-v'+version+'-'),areas:list.map(({bounds,action})=>({bounds,action}))};
 }
 return {version,tiles,definitions,aliases};
}
export const a48Selection=v4Selection;
export const a48AliasesMatch=v4AliasesMatch;
