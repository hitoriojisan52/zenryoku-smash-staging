// #1170 draft, offline only: the existing production builder does not import this.
// Gates the new menu only; existing LIFF routes retain their current handler.
export const PUBLIC_MENU_ORIGIN='https://zenryoku-smash-app-prd.zensuma.workers.dev';
export const PUBLIC_MENU_CHANNEL='2013279512';
export const PUBLIC_MENU_ROOT='/d1-app/miniapp-menu';
const routes=new Map([
 [PUBLIC_MENU_ROOT,'GET'],
 ...['menu.css','menu.js','logo.webp','reward-profile.svg','reward-gacha.svg'].map(p=>[PUBLIC_MENU_ROOT+'/'+p,'GET']),
 ...['challenge','exchange','launch'].map(p=>['/d1-app/v1/miniapp-menu/'+p,'POST']),
 ...['context','summary'].map(p=>['/d1-app/v1/miniapp-menu/'+p,'GET'])
]);
export function publicMenuEnabled(env,origin,{production,releaseReady}={}){
 return production===true&&releaseReady===true&&origin===PUBLIC_MENU_ORIGIN&&
  env?.APP_NATIVE_BFF_ORIGIN===PUBLIC_MENU_ORIGIN&&env.APP_NATIVE_LIFF_ENABLED==='true'&&
  env.APP_NATIVE_BUSINESS_ENABLED==='true'&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&
  env.ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED==='true';
}
export function publicMenuRequest(req,env,trust){
 let u;try{u=new URL(req.url);}catch{return false;}
 if(!publicMenuEnabled(env,u.origin,trust)||routes.get(u.pathname)!==req.method)return false;
 return u.pathname===PUBLIC_MENU_ROOT||u.search==='';
}
export function publicMenuActiveMember(member,memberBinding){
 return member?.active===1&&typeof memberBinding==='string'&&memberBinding.length>0&&member.member_id===memberBinding;
}
