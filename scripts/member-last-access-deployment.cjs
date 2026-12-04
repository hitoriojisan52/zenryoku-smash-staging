'use strict';
// One additive, stage-only activation. No autonomous dispatch/retry. The
// existing serialized stage runner supplies target, exact schema and witnesses.
const fs=require('node:fs'),path=require('node:path');
const {ordinaryUpdateScopeAllowed}=require('./ordinary-stage-recovery.cjs');
const flag='APP_NATIVE_LAST_ACCESS_ENABLED',table='app_member_last_access';
const title='approved-member-last-access-20261204: #914 validation access only';
const parent='38952a00d3458570f707027a58b4543f55c96065';
const fail=reason=>{throw Error('ZS_APP_STAGE_NO_GO_LAST_ACCESS_'+reason);};
const binding={name:flag,type:'plain_text',text:'true'};
const definition=fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/member-last-access-candidate.sql'),'utf8').match(/^CREATE TABLE app_member_last_access \([\s\S]*?\);$/m)?.[0];
if(!definition)fail('SOURCE');
const norm=s=>s.trim().replace(/\s+/g,' ').replace(/;$/,'');
const namespaceSql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE lower(name)='app_member_last_access' OR (lower(tbl_name)='app_member_last_access' AND type<>'index')";
function schemaState(rows){
 if(!Array.isArray(rows))fail('SCHEMA');
 if(rows.length===0)return false;
 if(rows.length!==1||rows[0].type!=='table'||rows[0].name!==table||rows[0].tbl_name!==table||typeof rows[0].sql!=='string'||norm(rows[0].sql)!==norm(definition))fail('SCHEMA');
 return true;
}
function fromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))fail('SURFACE');
 const v=b.filter(x=>x.name===flag);if(!v.length)return false;
 if(v.length!==1||v[0].type!==binding.type||v[0].text!==binding.text)fail('SURFACE');
 return true;
}
function activationRequested(env,mode,raw,now=Date.now()){
 if(typeof raw!=='string'||!raw.includes('\n\n'))fail('COMMIT');
 const split=raw.indexOf('\n\n'),subject=raw.slice(split+2).split('\n')[0];
 if(!subject.startsWith('approved-member-last-access-20261204:'))return false;
 const parents=raw.slice(0,split).split('\n').filter(s=>s.startsWith('parent '));
 if(subject!==title||parents.length!==1||parents[0]!=='parent '+parent||!ordinaryUpdateScopeAllowed(env,mode)||env.GITHUB_EVENT_NAME!=='push'||env.ZS_RECEIPT_RECOVERY_DIAGNOSE||!Number.isFinite(now)||now<Date.parse('2026-12-04T00:00:00Z')||now>=Date.parse('2026-12-05T00:00:00Z'))fail('APPROVAL');
 return true;
}
function assertTarget(c){
 if(c?.channel!=='2012771887'||c?.messaging?.channel!=='2012782629'||!/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9-]+\.workers\.dev$/.test(c?.origin||''))fail('TARGET');
}
function activationPlan(rows){
 if(schemaState(rows))fail('ALREADY_INSTALLED_NO_RETRY');
 const guard=(s,...params)=>({sql:"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('LAST_ACCESS_SCHEMA_GUARD','$.ok') END AS authorized",params});
 return [guard("NOT EXISTS(SELECT 1 FROM sqlite_master WHERE lower(name)='app_member_last_access')"),{sql:definition,params:[]},guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name=? AND sql=?) AND (SELECT COUNT(*) FROM app_member_last_access)=0",table,definition.replace(/;$/,''))];
}
async function requireQuota(c,token,fetcher=fetch){
 assertTarget(c);
 const q=await require('./d1-quota-preflight.cjs').checkQuota({account:c.account,token,fetcher});
 if(q.withinReserve!==true)fail('QUOTA');
 console.log('ZS_APP_STAGE_LAST_ACCESS_QUOTA: '+JSON.stringify(q));return true;
}
module.exports={flag,table,title,parent,binding,namespaceSql,schemaState,fromSurface,activationRequested,assertTarget,activationPlan,requireQuota};
