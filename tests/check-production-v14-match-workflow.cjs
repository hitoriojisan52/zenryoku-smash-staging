'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {v14MatchOperation,t01Mode}=require('../scripts/app-native-production-normal-execution.cjs');

const dir=path.join(__dirname,'../.github/workflows');
const file='app-native-production-normal-closed.yml';
const workflow=fs.readFileSync(path.join(dir,file),'utf8');
const triggers=workflow.split(/^permissions:/m)[0];
assert.deepEqual([...triggers.matchAll(/^  ([a-z_]+):(?:\s|$)/gm)].map(m=>m[1]),['push','workflow_dispatch']);
assert.match(triggers,/^  push:\n    branches: \[production\]$/m);
assert.match(triggers,/v14_match_operation:\n(?:        [^\n]+\n){3}        default: 'none'\n        options: \['none', 'update', 'rollback', 'v16_update', 'v16_rollback', 'v16_recover', 'v16_ordinary', 'v16_ordinary_resume', 'v16_ordinary_rollback', 't01_upgrade', 't01_inspect', 't01_retain', 't01_index_install', 't01_index_retain'\]/);
assert.match(workflow,/^concurrency:\n  group: app-native-business-production\n  cancel-in-progress: false$/m);

const jobs=Object.fromEntries([...workflow.matchAll(/^  ([a-z_]+):\n([\s\S]*?)(?=^  [a-z_]+:\n|(?![\s\S]))/gm)]
 .filter(([,name,body])=>name!=='offline'&&body.includes('environment: app-native-business-production'))
 .map(([,name,body])=>{
  const guard=/^    if: >-\n((?:      [^\n]+\n)+)/m.exec(body)?.[1];
  assert.ok(guard,name);
  assert.match(body,/^    needs: offline$/m);
  return [name,new vm.Script(guard.trim())];
 }));
assert.deepEqual(Object.keys(jobs),['deploy_closed','prepare_line_menu','deploy_production_candidate','migrate_apac','reserve_initial_developer','publish_initial_surface']);
const flags=[...triggers.matchAll(/^      ([a-z_]+):\n(?:(?:        .*\n)*?)        type: boolean$/gm)].map(m=>m[1]);
assert.equal(flags.length,12);
const sha='a'.repeat(40);
const main={event_name:'workflow_dispatch',repository:'hitoriojisan52/zenryoku-smash-staging',actor_id:'357278270',run_attempt:'1',ref:'refs/heads/main',sha,
 event:{repository:{id:1459765623},sender:{id:357278270},created:false,deleted:false,forced:false,before:'b'.repeat(40),after:sha}};
const defaults={...Object.fromEntries(flags.map(k=>[k,false])),expected_sha:sha,permit_record:'1',entry_menu_recovery:'none',entry_line_catalog:'none',v14_match_operation:'none'};
const select=(github,patch={})=>Object.entries(jobs).filter(([,guard])=>guard.runInNewContext({github,inputs:{...defaults,...patch}},{timeout:500})).map(([name])=>name);
const dispatch=(github,patch)=>({ref:github.ref,inputs:Object.fromEntries(Object.entries({...defaults,...patch}).map(([k,v])=>[k,String(v)]))});
for(const v14_match_operation of ['update','rollback','v16_update','v16_rollback','v16_recover','v16_ordinary','v16_ordinary_resume','v16_ordinary_rollback','t01_upgrade','t01_inspect','t01_retain','t01_index_install','t01_index_retain']){
 const patch={v14_match_operation};
 const t01=v14_match_operation.startsWith('t01_');
 const parse=event=>t01?t01Mode(event):v14MatchOperation(event);
 assert.deepEqual(select(main,patch),['deploy_closed']);
 assert.equal(parse(dispatch(main,patch)),t01?true:v14_match_operation);
 if(t01)assert.throws(()=>v14MatchOperation(dispatch(main,patch)),/ENTRY_V14_MODE/);
 else assert.equal(t01Mode(dispatch(main,patch)),false);
 for(const flag of flags){
  const mixed={...patch,[flag]:true};
  assert.deepEqual(select(main,mixed),[],flag);
  assert.throws(()=>parse(dispatch(main,mixed)),t01?/T01_MODE/:/ENTRY_V14_MODE/);
 }
 for(const conflicted of [{entry_menu_recovery:'inspect'},{entry_menu_recovery:'restore'},{entry_line_catalog:'14'},{entry_line_catalog:'15'}]){
  const mixed={...patch,...conflicted};
  assert.deepEqual(select(main,mixed),[]);
  assert.throws(()=>parse(dispatch(main,mixed)),t01?/T01_MODE/:/ENTRY_V14_MODE/);
 }
 for(const override of [{event_name:'push'},{event_name:'pull_request'},{event_name:'pull_request_target'},{event_name:'workflow_run'},
  {event_name:'workflow_call'},{event_name:'issue_comment'},{event_name:'repository_dispatch'},{event_name:'schedule'},
  {ref:'refs/heads/production',event:{...main.event,after:'0'.repeat(40)}},{ref:'refs/heads/task/v14'},
  {actor_id:'1'},{run_attempt:'2'},{event:{...main.event,sender:{id:1}}},{repository:'other/repo'}]){
  assert.deepEqual(select({...main,...override},patch),[],JSON.stringify(override));
 }
 assert.deepEqual(select(main,{...patch,expected_sha:'0'.repeat(40)}),[]);
}
assert.deepEqual(select(main,{v14_match_operation:'implicit'}),[]);
assert.throws(()=>v14MatchOperation(dispatch(main,{v14_match_operation:'implicit'})),/ENTRY_V14_MODE/);
assert.deepEqual(select(main),['deploy_closed']);
assert.deepEqual(select(main,{entry_recovery:true}),['deploy_closed']);
assert.deepEqual(select(main,{ordinary_public_update:true}),['deploy_closed']);
assert.deepEqual(select(main,{entry_line_catalog:'14'}),['prepare_line_menu']);
assert.deepEqual(select(main,{apac_data_migration:true}),['migrate_apac']);
assert.deepEqual(select(main,{initial_developer_reserve:true}),['reserve_initial_developer']);
assert.deepEqual(select(main,{initial_release_surface:true}),['publish_initial_surface']);
assert.deepEqual(select({...main,event_name:'push',ref:'refs/heads/production'}),['deploy_production_candidate']);
for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.yml')&&n!==file)){
 const other=fs.readFileSync(path.join(dir,name),'utf8');
 assert.doesNotMatch(other,/app-native-production-normal-closed\.yml.*(?:@|dispatch)|(?:gh workflow run|dispatches).*app-native-production-normal-closed/);
}
console.log('PRODUCTION_1091_V14_WORKFLOW: push main, PR, chained events and mixed dispatch denied; existing owner gates and production push path preserved PASS');
