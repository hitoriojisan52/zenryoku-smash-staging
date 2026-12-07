// Environment identity is fixed by the build, never selected by a request or binding.
// The existing stage gate is retained for stage and the separate initialization artifact.
const NORMAL_TARGET=null;
export const PRODUCTION_NORMAL_RUNTIME=NORMAL_TARGET!==null;
export function runtimeIdentityMatches(clientId,origin){
 return PRODUCTION_NORMAL_RUNTIME?
  clientId===NORMAL_TARGET.loginChannelId&&origin===NORMAL_TARGET.origin:
  clientId==='2012771887'&&/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9-]+\.workers\.dev$/.test(origin||'');
}
export function runtimeRevisionMatches(revision){
 return !PRODUCTION_NORMAL_RUNTIME||revision===NORMAL_TARGET.revision;
}
