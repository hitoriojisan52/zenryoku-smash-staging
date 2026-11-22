// Dedicated Phase45 validation Worker disabled baseline. No D1 binding, API route, auth or secrets.
// Kept as a single pre-created Worker so CI needs only per-Worker Editor permission.
// NEVER point LIFF, LINE Login, production APIs or any business routes at this script.
const MARKER='ZS_PHASE45_PRECREATED_DISABLED_20261122';
export default {
  async fetch() {
    return new Response('fixture_disabled', {
      status: 503,
      headers: {
        'cache-control':'no-store',
        'content-type':'text/plain; charset=utf-8',
        'x-zs-p45-disabled': MARKER
      }
    });
  }
};
