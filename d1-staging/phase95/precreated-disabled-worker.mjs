// Phase95 approved A - disabled baseline for ONE pre-created dedicated Worker.
// Future use only after READ ONLY ownership, binding, secret and Cron checks.
// NOT DEPLOYED, imported or connected to existing business Worker/GAS/LINE.
// Delete the dedicated Worker after the isolated native Cron proof.
const MARKER='ZS_P95_PRECREATED_DISABLED_20261123';
export default {
  async fetch(){
    return new Response('fixture_disabled',{status: 503,headers:{
      'cache-control':'no-store',
      'content-type':'text/plain; charset=utf-8',
      'x-zs-p95-disabled':MARKER
    }});
  }
};
