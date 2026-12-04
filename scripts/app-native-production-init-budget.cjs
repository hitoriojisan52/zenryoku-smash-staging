'use strict';
// Initial-only normal-operation allocations; neither actual account-day
// usage nor a global hard cap. Individual approvals and no replay remain.
const ceilings=Object.freeze({reads:50000,writes:2000,workerRequests:1000});
const perRequest=Object.freeze({reads:256,writes:64,statements:32});
const routePlan=Object.freeze({
 'auth/callback':Object.freeze({calls:8,mayWrite:true}),
 'auth/session':Object.freeze({calls:40,mayWrite:false}),
 'setup/status':Object.freeze({calls:24,mayWrite:false}),
 'setup/lookup':Object.freeze({calls:16,mayWrite:false}),
 'setup/admin':Object.freeze({calls:1,mayWrite:true}),
 'setup/opening':Object.freeze({calls:1,mayWrite:true}),
 'auth/logout':Object.freeze({calls:8,mayWrite:true})
});
const inspection=Object.freeze({calls:7,reads:2048,writes:0}); // GEN57: two additional separately metered inspections; ceilings unchanged
const nonDbRequests=128;
function plannedInitialBudget(){
 const calls=Object.values(routePlan),requests=calls.reduce((n,r)=>n+r.calls,0);
 const writes=calls.filter(r=>r.mayWrite).reduce((n,r)=>n+r.calls*perRequest.writes,0);
 const reads=inspection.calls*inspection.reads+requests*perRequest.reads;
 const workerRequests=requests+nonDbRequests;
 if(reads>=ceilings.reads||writes>=ceilings.writes||workerRequests>=ceilings.workerRequests)throw Error('PRODUCTION_INIT_BUDGET_NO_GO_PLAN');
 return Object.freeze({reads,writes,workerRequests,readMargin:ceilings.reads-reads,writeMargin:ceilings.writes-writes,workerMargin:ceilings.workerRequests-workerRequests,accountQuotaVerified:false,globalCapVerified:false,deploymentAllowed:false});
}
// Normal-client read-attempt ledger. Not a security boundary. No sensitive
// data, reserve before fetch, persist across reloads and unknown results.
const readJournalSource="\n const productionReadCaps=Object.freeze(PRODUCTION_READ_CAPS);\n const productionBudgetKey='zs-prod-init-read-budget-v1:'+document.body.dataset.budgetDay;\n async function reserveProductionRead(path){\n  if(!Object.hasOwn(productionReadCaps,path))return;\n  if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(document.body.dataset.budgetDay||'')||!navigator.locks||typeof navigator.locks.request!=='function')throw Error('production_budget');\n  try{\n   await navigator.locks.request(productionBudgetKey,{mode:'exclusive'},()=>{\n    let v;const raw=localStorage.getItem(productionBudgetKey);\n    if(raw===null)v={};else v=JSON.parse(raw);\n    if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!Object.hasOwn(productionReadCaps,k)||!Number.isSafeInteger(v[k])||v[k]<1||v[k]>productionReadCaps[k]))throw Error('production_budget');\n    const n=v[path]||0;if(n>=productionReadCaps[path])throw Error('production_budget');\n    v[path]=n+1;const serialized=JSON.stringify(v);\n    localStorage.setItem(productionBudgetKey,serialized);\n    if(localStorage.getItem(productionBudgetKey)!==serialized)throw Error('production_budget');\n   });\n  }catch{throw Error('production_budget')}\n }\n";
function browserReadJournalSource(){
 return readJournalSource.replace('PRODUCTION_READ_CAPS',JSON.stringify(Object.fromEntries(Object.entries(routePlan).filter(([,r])=>!r.mayWrite).map(([p,r])=>[p,r.calls]))));
}
module.exports={ceilings,perRequest,routePlan,inspection,plannedInitialBudget,browserReadJournalSource};
