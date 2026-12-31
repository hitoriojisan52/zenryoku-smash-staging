'use strict';
// Transform the existing generated *complete* production entry, not its
// underlying BFF. Registration-only is a candidate for an initial class
// migration through the existing staged upload/deploy path (no binding yet).
function wrapProductionTransfer(source,mode){
 if(!['register','active'].includes(mode))throw Error('ENTRY_COMPUTE_MODE');
 const needle='export default {async fetch(req,env,ctx){if(!initialReleaseReady(env)||';
 if(typeof source!=='string'||source.split(needle).length!==2||
    !source.includes('productionLedgerFetch(req,env,')||
    !source.includes('productionLedgerScheduled(controller,env,')||
    !source.includes('const originalEntry={async fetch')||
    !source.includes('const target='))throw Error('ENTRY_COMPUTE_SOURCE_DRIFT');
 if(mode==='register')return "import {DurableObject} from 'cloudflare:workers';\n"+
  source+"\nexport class EntryTransferCompute extends DurableObject {fetch(){return new Response(null,{status:503});}}\n";
 return "import {DurableObject} from 'cloudflare:workers';\n"+
  "import {createProductionTransfer} from './d1-staging/app-native/production-entry-transfer-compute.mjs';\n"+
  source.replace(needle,'const currentEntry={async fetch(req,env,ctx){if(!initialReleaseReady(env)||')+
  "\nconst transfer=createProductionTransfer({target,initialReleaseReady,normal:(r,e,c)=>currentEntry.fetch(r,e,c)});\n"+
  "export class EntryTransferCompute extends DurableObject {fetch(req){return transfer.compute(req,this.env,this.ctx);}}\n"+
  "export default {fetch:(req,env,ctx)=>transfer.dispatch(req,env,ctx),scheduled:(controller,env)=>currentEntry.scheduled(controller,env)};\n";
}
module.exports={wrapProductionTransfer};
