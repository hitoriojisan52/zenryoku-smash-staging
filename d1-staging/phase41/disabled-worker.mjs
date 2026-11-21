/**
 * Dedicated Phase41 stage Worker: inert standby between independent fixture runs.
 * Marker is used for ownership checks. No D1 binding, setup routes, LINE calls,
 * CORS, secrets or imports; not part of current 47-route business API.
 */
export const OWNER_MARKER='ZENRYOKU_P41_EPHEMERAL_NATIVE_20261122';
export default {
  async fetch(){
    return new Response(JSON.stringify({error:'fixture_disabled'}),{
      status:503,headers:{'content-type':'application/json',
        'cache-control':'no-store','x-content-type-options':'nosniff',
        'x-p41-owner-marker':OWNER_MARKER}
    });
  }
};
