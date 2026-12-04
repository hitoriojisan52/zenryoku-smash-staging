// User decision 2026-12-01: initial release excludes unfinished tournament entry.
 // Keep the approved core binding and schema unchanged; this is a source-level
 // publication fence, not a configuration migration. Only the test fixture
 // may exercise the existing enabled path via server-internal options.
const ENTRY_RELEASE_PAUSED=true;
const entryReleasePaused=(env,options={})=>env?.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'&&(options.entryReleasePaused??ENTRY_RELEASE_PAUSED)===true;
// The caller explicitly permits only friendship observation on the already enabled staging core.
// Production generation uses the default false and retains the entire publication fence.
const entryReleaseEnvironment=(env,observeFriendship=false)=>({...env,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'false',APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true',APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED:observeFriendship===true&&env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'?'true':'false'});
const ENTRY_PAUSED_HTML='<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>大会エントリー｜全力☆スマッシュ</title><main><h1>大会エントリー</h1><p role="status">大会エントリー機能は準備中です。</p><p>LINEの閉じる操作で元の画面へお戻りください。</p><button type="button" disabled>大会登録</button> <button type="button" disabled>大会募集・申請状況</button> <button type="button" disabled>大会参加履歴</button></main></html>';
module.exports={ENTRY_RELEASE_PAUSED,entryReleasePaused,entryReleaseEnvironment,ENTRY_PAUSED_HTML};
