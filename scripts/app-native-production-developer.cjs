'use strict';
// Offline generation only. No deployment or publication function.
const {prepareNormalSources}=require('./app-native-production-normal.cjs');
const {initialDeveloperPlan}=require('./app-native-production-target.cjs');
const {createHash}=require('node:crypto');
function replace(s,a,b){if(s.split(a).length!==2)throw Error('DEVELOPER_ENROLLMENT_SOURCE_DRIFT');return s.replace(a,b)}
function prepareDeveloperSources(input,read){
 const g=prepareNormalSources(input,read),target={origin:g.target.origin,revision:g.target.revision,loginChannelId:g.target.loginChannelId,fullLiffId:g.target.fullLiffId,marker:g.target.marker,markerTable:g.target.markerTable};
 const sub='U'+'a'.repeat(32),ownerHash=createHash('sha256').update(sub).digest('hex');
 const plan=initialDeveloperPlan({subject:sub,ownerHash,memberId:'M-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',sessionHash:'a'.repeat(64),browserHash:'b'.repeat(64),now:1000});
 const helper=read('d1-staging/app-native/production-developer-bootstrap.mjs');
 if(!helper.includes('export const reservationSql='+JSON.stringify(plan[0].sql)+';'))throw Error('DEVELOPER_RESERVATION_PLAN_DRIFT');
 let auth=g.auth;
 // Generated isolated auth module uses independent, short session cookies.
 auth=replace(auth,"const B='__Host-zs_app_browser', S='__Host-zs_app_session';","const B='__Host-zs_dev_enroll_browser', S='__Host-zs_dev_enroll_session';");
 // Existing exchange performs official verification before touching challenge;
 // the limited copy additionally binds the verified subject to the owner.
 const claimStart=' const claim=await run(c,"UPDATE app_liff_challenges';
 const proof=' const proof=await verifyLiffIdentity({idToken:b.idToken,accessToken:b.accessToken,channelId:c.clientId,fetchImpl,clock});';
 auth=replace(auth,claimStart,proof+"\n await assertEnrollmentOwner(proof.subject,c.limitedOwnerHash);\n await c.assertEnrollmentTarget();\n if(await enrollmentState({db:c.db,subject:proof.subject,ownerHash:c.limitedOwnerHash,now:time(clock)})==='enrolled')deny(409,'already_enrolled');\n c.assertEnrollmentWindow();\n"+claimStart);
 // Remove the original, later verification, leaving the relocated proof.
 const first=auth.indexOf(proof),second=auth.indexOf(proof,first+proof.length);
 if(first<0||second<0||auth.indexOf(proof,second+proof.length)!==-1)throw Error('DEVELOPER_PROOF_SOURCE_DRIFT');
 auth=auth.slice(0,second)+auth.slice(second+proof.length);
 auth=replace(auth,' const core=[\n  stmt(c,guard,ch,bh,at,at,accessHash,bh),',' c.assertEnrollmentWindow();\n const core=[\n  stmt(c,guard,ch,bh,at,at,accessHash,bh),');
 auth=replace(auth,' await queueMemberFriendship(env,c,proof.subject,b.accessToken,fetchImpl,clock,waitUntil);',' // Limited enrollment never observes friendship or sends notifications.');
 auth=replace(auth,'const run=async(c,q,...v)=>stmt(c,q,...v).run();','const run=async(c,q,...v)=>(await c.db.batch([stmt(c,q,...v)]))[0];');
 const prefix="import {scopeEnrollment,rateEnrollment,verifyEnrollmentOwner,assertEnrollmentOwner,enrollmentState,reserveEnrollment,assertEnrollmentTarget,enrollmentDb} from './production-developer-bootstrap.mjs';\n";
 const handler=read('scripts/app-native-production-developer-handler.txt');
 if(!handler.includes('const LIMITED_TARGET=__LIMITED_TARGET__;'))throw Error('DEVELOPER_HANDLER_SOURCE_DRIFT');
 auth=prefix+auth+'\n'+replace(handler,'__LIMITED_TARGET__',JSON.stringify(target));
 const worker="import {handleProductionDeveloperEnrollment} from './production-developer-auth.generated.mjs';\nexport {handleProductionDeveloperEnrollment};\nexport default {fetch:(req,env)=>handleProductionDeveloperEnrollment(req,env),scheduled:()=>{throw Error('PRODUCTION_NOT_APPROVED')}};\n";
 return Object.freeze({auth,worker,target,tabs:g.tabs,menus:g.menus,messaging:g.messaging,lastAccess:g.lastAccess,runtimeIdentity:g.runtimeIdentity,releaseAllowed:false,deploymentAllowed:false,missingActivationScope:['isolated-package','read-only-preflight','single-use-deployment-permit','live-closure-and-reversion']});
}
module.exports={prepareDeveloperSources};
