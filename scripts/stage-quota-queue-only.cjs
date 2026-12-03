'use strict';
// Exact one-time transformation only; cannot authorize any external operation.
const allowed=[".github/workflows/app-native-business-stage.yml",".github/workflows/ai-approved-actions.yml",".github/workflows/development-continuity-check.yml","docs/ACTIVE_TASK.md","docs/DEPLOYMENT_AND_USER_ACTIONS.md","scripts/shared-quota-continuity.cjs","scripts/shared-quota-evidence.cjs","scripts/shared-quota-request.cjs","tests/check-shared-quota-request.cjs","scripts/stage-quota-queue-only.cjs","scripts/shared-quota-reservations.cjs"];
function transformWorkflow(s){
 const edits=[
  ["  cancel-in-progress: false\njobs:\n","  cancel-in-progress: false\n  queue: max\njobs:\n"],
  ["  offline-safety:\n","  offline-safety:\n    outputs:\n      quota_queue_only: ${{ steps.quota_queue_only.outputs.queue_only }}\n"],
  ["      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: '22'\n      - name: Prepare pinned build-only artwork encoder\n","      - uses: actions/checkout@v4\n        with:\n          fetch-depth: 2\n      - uses: actions/setup-node@v4\n        with:\n          node-version: '22'\n      - name: Prove exact quota queue configuration-only change\n        id: quota_queue_only\n        if: github.event_name == 'push'\n        run: node scripts/stage-quota-queue-only.cjs\n      - name: Prepare pinned build-only artwork encoder\n"],
  ["&& needs.offline-safety.result == 'success' && ((startsWith","&& needs.offline-safety.result == 'success' && (github.event_name != 'push' || needs.offline-safety.outputs.quota_queue_only == 'false') && ((startsWith"]
 ];
 for(const [from,to] of edits){if(s.split(from).length!==2)throw Error("STAGE_QUEUE_TRANSFORM_CHANGED");s=s.replace(from,to)}
 return s;
}
function provesQueueOnly({paths,oldWorkflow,newWorkflow}={}){
 if(!Array.isArray(paths)||!paths.includes(".github/workflows/app-native-business-stage.yml")||new Set(paths).size!==paths.length||paths.some(p=>!allowed.includes(p))||typeof oldWorkflow!=="string"||typeof newWorkflow!=="string")return false;
 try{return transformWorkflow(oldWorkflow)===newWorkflow}catch{return false}
}
function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env;
 const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
 if(env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||!sha(env.GITHUB_SHA)||!env.GITHUB_EVENT_PATH||!env.GITHUB_OUTPUT)throw Error('QUEUE_ONLY_EVENT');
 const e=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 if(e.ref!==env.GITHUB_REF||e.after!==env.GITHUB_SHA||e.deleted===true||!sha(e.before)||e.forced===true)throw Error('QUEUE_ONLY_EVENT');
 const git=args=>execFileSync('git',args,{encoding:'utf8',timeout:10000,maxBuffer:2*1024*1024});
 if(git(['rev-parse','HEAD']).trim()!==e.after)throw Error('QUEUE_ONLY_HEAD');
 // If this was not a single first-parent update, it cannot prove a config-only delta.
 // Preserve ordinary deployment behavior; do not rely on a partial diff.
 const parent=git(['rev-parse','HEAD^1']).trim();
 let only=false;
 if(parent===e.before){
  const paths=git(['diff','--name-only','--no-renames','-z',e.before,e.after]).split('\0').filter(Boolean);
  if(paths.includes('.github/workflows/app-native-business-stage.yml')&&paths.every(p=>allowed.includes(p))){
   const file='.github/workflows/app-native-business-stage.yml';
   only=provesQueueOnly({paths,oldWorkflow:git(['show',e.before+':'+file]),newWorkflow:git(['show',e.after+':'+file])});
  }
 }
 fs.appendFileSync(env.GITHUB_OUTPUT,'queue_only='+String(only)+'\n');
 console.log('ZS_STAGE_QUOTA_QUEUE_CONFIG_ONLY '+String(only));
}
function selfTest(){
 const assert=require('node:assert/strict');
 const old="  cancel-in-progress: false\njobs:\n  offline-safety:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: '22'\n      - name: Prepare pinned build-only artwork encoder\n&& needs.offline-safety.result == 'success' && ((startsWith";
 const next=transformWorkflow(old),base={paths:['.github/workflows/app-native-business-stage.yml','scripts/shared-quota-request.cjs'],oldWorkflow:old,newWorkflow:next};
 let n=0;const ck=(v)=>{assert.ok(v);n++;};
 ck(provesQueueOnly(base));
 for(const change of [{paths:[]},{paths:[...base.paths,'d1-staging/app-native/worker.mjs']},{paths:[...base.paths,'scripts/d1-quota-preflight.cjs']},{paths:[...base.paths,base.paths[0]]},{newWorkflow:next.replace('queue: max','queue: single')},{newWorkflow:next+'\n# different'},{oldWorkflow:old.replace('cancel-in-progress: false','cancel-in-progress: true')},{oldWorkflow:next}])ck(!provesQueueOnly({...base,...change}));
 ck(next.includes("needs.offline-safety.outputs.quota_queue_only == 'false'"));
 console.log('PASS exact stage queue config-only proof: '+n+' cases');
}
function verifyPr(){
 const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
 const git=args=>execFileSync('git',args,{encoding:'utf8',timeout:10000,maxBuffer:2*1024*1024});
 const base=git(['merge-base','origin/main','HEAD']).trim(),file='.github/workflows/app-native-business-stage.yml';
 const paths=git(['diff','--name-only','--no-renames','-z',base,'HEAD']).split('\0').filter(Boolean);
 if(!paths.includes(file)||!paths.includes('scripts/stage-quota-queue-only.cjs'))return;
 assert.ok(provesQueueOnly({paths,oldWorkflow:git(['show',base+':'+file]),newWorkflow:git(['show','HEAD:'+file])}),'exact current PR delta must prove configuration-only');
 const gateway=git(['show','HEAD:.github/workflows/ai-approved-actions.yml']);
 assert.ok(gateway.includes('group: app-native-business-stage\n      cancel-in-progress: false\n      queue: max\n'));
 console.log('PASS exact actual PR delta and shared queue alignment');
}
module.exports={provesQueueOnly,transformWorkflow};
if(require.main===module){if(process.argv[2]==='--self-test')selfTest();else if(process.argv[2]==='--verify-pr')verifyPr();else main();}
