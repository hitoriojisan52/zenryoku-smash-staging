import assert from 'node:assert/strict';
import {v4Catalog} from '../d1-staging/app-native/rich-menu-v4.mjs';
import {inspectV4,selectV4,reconcileV4,planV4Registration} from '../d1-staging/app-native/rich-menu-v4-publication.mjs';
const id=n=>'richmenu-'+n.toString(16).padStart(32,'0');
let count=0;
for(const [environment,full] of [['stage','2012771887-50YzlwL5'],['production','2012934945-MPGHJQwN']]){
 let n=10;const menus=[],aliases=[],index={};
 for(const [profilePublic,gachaPublic] of [[false,false],[true,false],[true,true]])for(const tournament of [false,true]){
  const catalog=v4Catalog({environment,full,tournament,profilePublic,gachaPublic});
  const k=Number(profilePublic)+''+Number(gachaPublic)+':'+tournament;
  index[k]={};
  for(const [key,d] of Object.entries(catalog.definitions)){
   const richMenuId=id(++n);menus.push({...d,richMenuId});aliases.push({richMenuAliasId:catalog.aliases[key],richMenuId});index[k][key]=richMenuId;
  }
 }
 for(const [profilePublic,gachaPublic] of [[false,false],[true,false],[true,true]]){
  const options={environment,full,profilePublic,gachaPublic,menus,aliases},result=inspectV4(options);
  assert.ok(result.pairReady);
  for(const tournament of [false,true])for(const role of ['member','manager','admin'])for(const hidden of [false,true]){
   const opts={enabled:true,tournament,role,hidden,current:index['11:true']['admin-h-admin'],priorIds:[id(1)]};
   const pick=selectV4(result,opts);
   assert.equal(pick.action,'candidate');assert.ok(pick.key.startsWith(role+'-'+(hidden?'h':'n')+'-'));
   assert.equal(pick.wanted,index[Number(profilePublic)+''+Number(gachaPublic)+':'+tournament][pick.key]);
   assert.equal(selectV4(result,{...opts,enabled:false}).action,'existing_verified_catalog');
   assert.equal(selectV4(result,{...opts,current:id(2)}).action,'preserve');
   assert.equal(selectV4(result,{...opts,current:null}).action,'preserve');
   assert.equal(selectV4(result,{...opts,role:'registration'}).action,'existing_registration');count++;
  }
  const state={role:'member',hidden:false,tournament:false,profilePublic,gachaPublic};
  let current=id(1),writes=0;
  const args={enabled:true,environment,full,priorIds:[id(1)],inspect:async()=>({menus,aliases}),readState:async()=>state,readLink:async()=>current,verifyImage:async()=>true,assertLease:async()=>true,link:async wanted=>{writes++;current=wanted;return true;}};
  assert.equal((await reconcileV4({...args,enabled:false})).action,'existing_verified_catalog');assert.equal(writes,0);
  assert.equal((await reconcileV4(args)).action,'linked');assert.equal(writes,1);
  assert.equal((await reconcileV4(args)).action,'unchanged');assert.equal(writes,1);
  current=id(1);await assert.rejects(()=>reconcileV4({...args,verifyImage:()=>false}));assert.equal(writes,1);
  let reads=0;assert.equal((await reconcileV4({...args,readState:()=>++reads===1?state:{...state,role:'admin'}})).action,'changed_during_sync');assert.equal(writes,1);
  await assert.rejects(()=>reconcileV4({...args,link:async()=>{writes++;throw Error('ambiguous');}}));assert.equal(writes,2);
  const plan=planV4Registration({...options,tournament:false,defaultId:id(1)});assert.equal(plan.mode,'verify_existing');assert.equal(plan.entries.length,24);
  const target=index[Number(profilePublic)+''+Number(gachaPublic)+':true']['member-n-member-0'];
  const partial=inspectV4({...options,aliases:aliases.filter(a=>a.richMenuId!==target)});
  assert.equal(partial.pairReady,false);
  assert.equal(selectV4(partial,{enabled:true,tournament:false,role:'member',hidden:false,current:id(1),priorIds:[id(1)]}).action,'existing_verified_catalog');
  assert.throws(()=>inspectV4({...options,menus:[...menus,menus[0]]}));
  assert.throws(()=>inspectV4({...options,menus:[{...menus[0],chatBarText:'bad'},...menus.slice(1)]}));
  assert.throws(()=>inspectV4({...options,aliases:[...aliases,aliases[0]]}));
 }
}
console.log('PASS: '+count+' role/state/variant combinations; exact discovery; incomplete pair and disabled mode keep existing route; unknown/unlinked/registration not assigned; duplicate/tampered records rejected.');
