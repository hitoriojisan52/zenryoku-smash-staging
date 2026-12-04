'use strict';
// #906: user approved the independent validation-only lookup and supplied
// the LINE Login console screenshot linking the exact validation basic ID.
const {ordinaryUpdateScopeAllowed}=require('./ordinary-stage-recovery.cjs');
const binding='APP_NATIVE_LINE_FRIENDSHIP_BOT_ID';
const basicId='@657ovvkn',login='2012771887',messaging='2012782629';
const title='approved-member-friendship-20261204: #906 linked validation bot only';
const parent='1e4bc7f2391968cb51cce25026c225d52418c4e4';
const fail=code=>{throw Error('ZS_APP_STAGE_NO_GO_MEMBER_FRIENDSHIP_'+code);};
const subject=x=>typeof x==='string'&&/^U[0-9a-f]{32}$/i.test(x);
function bindings(c,bot){
 if(c?.channel!==login||c?.messaging?.channel!==messaging||!subject(bot))fail('SCOPE');
 return [{name:binding,type:'plain_text',text:bot}];
}
function fromSurface(c,surface,bot){
 const list=surface?.settings?.bindings;
 if(!Array.isArray(list))fail('SURFACE');
 const f=list.filter(x=>x.name===binding);
 if(!f.length)return false;
 const e=bindings(c,bot)[0];
 if(f.length!==1||f[0].type!==e.type||f[0].text!==e.text)fail('SURFACE');
 return true;
}
function activationRequested(env,mode,raw,now=Date.now()){
 if(typeof raw!=='string')fail('COMMIT');
 const split=raw.indexOf('\n\n');
 if(split<0)fail('COMMIT');
 const subjectLine=raw.slice(split+2).split('\n')[0];
 if(!subjectLine.startsWith('approved-member-friendship-20261204:'))return false;
 const parents=raw.slice(0,split).split('\n').filter(s=>s.startsWith('parent '));
 if(subjectLine!==title||parents.length!==1||parents[0]!=='parent '+parent||
    !ordinaryUpdateScopeAllowed(env,mode)||env.GITHUB_EVENT_NAME!=='push'||env.ZS_RECEIPT_RECOVERY_DIAGNOSE||
    !Number.isFinite(now)||now<Date.parse('2026-12-04T00:00:00Z')||now>=Date.parse('2026-12-05T00:00:00Z'))fail('APPROVAL');
 return true;
}
function verifyProof(c,bot,proof){
 bindings(c,bot);
 if(proof?.bot!==bot||proof?.basicId!==basicId||proof?.prior?.active!==true||proof.endpoint!==c.origin+'/d1-app/v1/line/webhook')fail('LINK_PROOF');
 return bot;
}
module.exports={binding,basicId,title,parent,bindings,fromSurface,activationRequested,verifyProof};
