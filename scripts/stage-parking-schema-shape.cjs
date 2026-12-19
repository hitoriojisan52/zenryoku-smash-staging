'use strict';
// #1172 exact additive schema recognition. Does not execute DDL or weaken
// the ordinary worker-bound database/authorization and quota gates.
const fs=require('node:fs'),path=require('node:path');
const migration=fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/schedule-parking-migration-candidate.sql'),'utf8');
const withoutComments=migration.replace(/^\s*--[^\n]*$/gm,'');
const knownColumns=[...withoutComments.matchAll(/^ALTER TABLE practices ADD COLUMN (parking_[a-z]+) ([^;]+);/gm)];
const knownTable=withoutComments.match(/^CREATE TABLE (practice_parking_requests)\s*\([\s\S]*?^\);/m);
const knownTriggers=[...withoutComments.matchAll(/^CREATE TRIGGER (practice_parking_[a-z_]+)\b[\s\S]*?^END;/gm)];
if(knownColumns.length!==4||!knownTable||knownTriggers.length!==8)throw Error('STAGE_PARKING_SCHEMA_MANIFEST_MISMATCH');
const norm=sql=>sql.trim().replace(/;$/,'').split(/('(?:''|[^'])*')/g).map((x,i)=>i%2?x:x.replace(/\s+/g,'')).join('');
const namespaceSql="SELECT type,name,sql AS definition FROM sqlite_schema WHERE name='practices' OR name GLOB 'practice_parking_*' UNION ALL SELECT 'column',name,type||'|'||\"notnull\"||'|'||COALESCE(dflt_value,'NULL') FROM pragma_table_info('practices') WHERE name GLOB 'parking_*'";
const manifest=[
 ...knownColumns.map(m=>({type:'column',name:m[1],definition:'INTEGER|1|0'})),
 {type:'table',name:knownTable[1],definition:knownTable[0]},
 ...knownTriggers.map(m=>({type:'trigger',name:m[1],definition:m[0]}))
];
function inspectParkingSchema(rows){
 if(!Array.isArray(rows)||rows.some(x=>typeof x?.type!=='string'||typeof x?.name!=='string'||typeof x?.definition!=='string'))throw Error('STAGE_PARKING_SCHEMA_WITNESS_INVALID');
 const practices=rows.filter(x=>x.type==='table'&&x.name==='practices');
 if(practices.length!==1)throw Error('STAGE_PARKING_SCHEMA_WITNESS_INVALID');
 const found=rows.filter(x=>x.name!=='practices');
 if(found.length===0)return {present:false,tables:[],triggers:[]};
 if(found.length!==manifest.length||manifest.some(expected=>found.filter(x=>x.type===expected.type&&x.name===expected.name&&norm(x.definition)===norm(expected.definition)).length!==1))
  throw Error('STAGE_PARKING_SCHEMA_MISMATCH');
 const p=norm(practices[0].definition);
 if(knownColumns.some(m=>!p.includes(','+norm(m[1]+' '+m[2]))))throw Error('STAGE_PARKING_SCHEMA_COLUMN_CHECK_MISMATCH');
 return {present:true,tables:[knownTable[1]],triggers:knownTriggers.map(m=>m[1])};
}
const ddl=[...knownColumns.map(x=>x[0]),knownTable[0],...knownTriggers.map(x=>x[0])];
module.exports={namespaceSql,inspectParkingSchema,ddl};
