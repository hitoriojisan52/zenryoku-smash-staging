/**
 * Opt-in cron-only entry for a NEW isolated Worker with its own new D1.
 * No HTTP business API, no current Worker import, no actual cron registration.
 * When eventually deployed, Cloudflare scheduled() is the ONLY write caller.
 */
import {runAppNativeScheduleAuto} from './schedule-auto.mjs';
export default {
  async fetch() {
    return new Response(null,{status:404,headers:{
      'cache-control':'no-store','x-content-type-options':'nosniff'
    }});
  },
  async scheduled(_controller,env) {
    // Disabled by default; both guards must be explicitly configured for an
    // approved fresh, isolated Worker/D1. No role/identity is spoofed.
    if(env?.APP_NATIVE_NEW_ISOLATED_WORKER!=='true' ||
       env?.APP_NATIVE_CRON_ENABLED!=='true') return;
    await runAppNativeScheduleAuto({
      db:env.APP_NATIVE_DB,auditHmacKey:env.APP_NATIVE_AUDIT_HMAC_KEY
    });
    // Intentionally no raw row/amount/identity logging.
  }
};
