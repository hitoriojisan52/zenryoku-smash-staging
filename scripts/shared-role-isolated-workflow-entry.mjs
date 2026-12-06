// Only built with the fixed, pre-reviewed fictional Worker bundle.
// Default fetch is closed even if an unexpected route is accidentally bound.
import {WorkflowEntrypoint} from 'cloudflare:workers';
import {NonRetryableError} from 'cloudflare:workflows';
import isolated,{SharedCredentialObjectCandidate} from './isolated-reviewed-bundle.mjs';
import engine from './shared-role-isolated-workflow-engine.cjs';
const keys=['ISOLATED_DB','ISOLATED_REVISION','ISOLATED_GATE_KEY','ISOLATED_AUTH_KEY','ISOLATED_AUDIT_KEY','SHARED_ROLE_SERVICE_KEY','SHARED_CREDENTIAL_SCOPE','SHARED_CREDENTIAL_PEPPER','SHARED_CREDENTIAL_OBJECT'];
export {SharedCredentialObjectCandidate};
export class SharedRoleIsolatedWorkflow extends WorkflowEntrypoint{
 async run(event,step){
  const env=Object.fromEntries(keys.map(k=>[k,this.env[k]]));
  try{return await engine.runWorkflow({event,step,env,invoke:req=>isolated.fetch(req,env),nonRetryable:code=>new NonRetryableError(code)});}
  catch{throw new NonRetryableError('ISOLATED_WORKFLOW_RECONCILE')}
 }
}
export default {fetch(){return new Response(null,{status:404})}};
