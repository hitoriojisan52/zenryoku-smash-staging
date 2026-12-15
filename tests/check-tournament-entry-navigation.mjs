import assert from 'node:assert/strict';
import fs from 'node:fs';
import {entryLaunchTarget as launch,entryPageSelection as page,entryRegistrationSelection as registration,entryPageHtml,entryRegistrationHtml,entryManagementHtml,entrySmashHtml} from '../d1-staging/app-native/tournament-entry-navigation.mjs';
const target='/d1-app/liff/tournament-entry.html',id='entry-abc_01',q='?entry=tournamentEntry&tournamentId='+id;
assert.equal(launch(q,true),target+'?tournamentId='+id);
assert.equal(launch(q,false),null);
assert.equal(launch('?liff.state='+encodeURIComponent('/'+q),true),target+'?tournamentId='+id);
assert.equal(launch('?liff.state='+encodeURIComponent(q),true),target+'?tournamentId='+id);
assert.equal(launch(q+'&liffClientId=example',true),target+'?tournamentId='+id);
assert.equal(launch('?entry=tournamentEntry&view=profiles',true),target+'?view=profiles');
assert.equal(launch('?entry=tournamentEntry&view=manage',true),target+'?view=manage');assert.equal(page('?view=manage').management,true);assert.equal(page('?view=manage&returnTo=management').path,target+'?view=manage&returnTo=management');assert.deepEqual(registration(page('?view=manage&returnTo=management').registration.split('?')[1]),page('?view=manage&returnTo=management'));for(const bad of ['?returnTo=management','?view=history&returnTo=management','?view=manage&tournamentId=abc&returnTo=management','?view=manage&returnTo=management&returnTo=smash'])assert.equal(page(bad),null,bad);
for(const bad of ['?entry=visitorAdmin','?entry=tournamentEntry&entry=visitorAdmin',q+'&tournamentId=second',q+'&view=profiles','?entry=tournamentEntry&tournamentId=','?entry=tournamentEntry&tournamentId=%2F%2Fevil.example','?entry=tournamentEntry&view=admin','?entry=tournamentEntry&view=profiles&view=profiles',q+'&liff.state='+encodeURIComponent(q),'?liff.state='+encodeURIComponent(q+'&redirect=https://evil.example'),' ?liff.state=https://evil.example/?entry=tournamentEntry'])assert.equal(launch(bad,true),null,bad);
const sel=page('?tournamentId='+id);assert.equal(sel.path,target+'?tournamentId='+id);assert.equal(sel.launch,'/d1-app/liff/'+q);assert.deepEqual(registration(sel.registration.split('?')[1]),sel);assert.equal(page('').path,target);
assert.equal(page('?view=profiles').profiles,true);assert.equal(page('?view=history').path,target+'?view=history');assert.equal(launch('?entry=tournamentEntry&view=history',true),target+'?view=history');assert.equal(page('?view=profiles&redirect=evil'),null);assert.equal(registration(q+'&redirect=evil'),null);assert.equal(registration('?entry=registration'),null);
const serialized=new Function('return ('+launch.toString()+')')();assert.equal(serialized(q,true),sel.path);
const actual=fs.readFileSync(new URL('../d1-staging/app-native/tournament-entry-candidate.html',import.meta.url),'utf8');const nonce='abcdefghijklmnopqrstuvwx',liff='1234567890-Abcd1234';const html=entryPageHtml(actual,nonce,liff);assert.ok(html.includes('<style nonce="'+nonce+'">'));assert.ok(html.includes('<script type="module" nonce="'+nonce+'">'));assert.ok(html.includes('data-liff-id="'+liff+'"'));assert.throws(()=>entryPageHtml(actual,'<script>',liff));assert.throws(()=>entryPageHtml(actual,nonce,'evil'));assert.throws(()=>entryPageHtml('<style>bad</style>',nonce,liff));
// Match the existing BFF config LIFF syntax, including its real HTTP fixture.
for(const id of ['1234567890-TestApp123','12345-Abcd12','1'.repeat(20)+'-'+'A'.repeat(40)])assert.ok(entryPageHtml(actual,nonce,id).includes('data-liff-id="'+id+'"'));
for(const id of ['1234-Abcd12','1234567890-Abcd1','1234567890-'+ 'A'.repeat(41),'1234567890-Abcd12\"'])assert.throws(()=>entryPageHtml(actual,nonce,id));
const reg=entryRegistrationHtml('<main>登録</main>',sel);assert.ok(reg.includes('/d1-app/liff/?entry=tournamentEntry&amp;tournamentId='+id));assert.ok(reg.includes('登録'));
const management=entryManagementHtml('<div id="memberAccessMembers"></div><section>権限・通知設定</section>');assert.ok(!management.includes('view=profiles'));assert.ok(management.includes('利用者情報'));assert.throws(()=>entryManagementHtml('missing'));
const sourceSmash=fs.readFileSync(new URL('../d1-staging/app-native/my-smash.html',import.meta.url),'utf8');
const smash=entrySmashHtml(sourceSmash);assert.ok(smash.includes('<div id="smashEntryNavigation"><a class="smash-menu-link" href="/d1-app/liff/tournament-entry.html?returnTo=smash">'));assert.ok(smash.includes('練習参加履歴'));assert.ok(!smash.includes('?view=history'));assert.ok(smash.indexOf('次回参加予定')<smash.indexOf('id="smashEntryNavigation"'));assert.ok(smash.indexOf('id="smashEntryNavigation"')<smash.indexOf('id="smashMenu"'));assert.throws(()=>entrySmashHtml('<div id="smashContent" hidden></div>'),/ENTRY_ASSET_CONTRACT/);
console.log('PASS fixed entry launch, duplicate/invalid IDs, LIFF state, registration roundtrip, no arbitrary redirects, nonce, management and REV4 scope link assets');

assert.equal(launch('?entry=tournamentEntry&returnTo=smash',true),target+'?returnTo=smash');assert.equal(page('?view=history&returnTo=smash').path,target+'?view=history&returnTo=smash');for(const v of ['evil','https://evil.example','smash&returnTo=smash'])assert.equal(page('?returnTo='+v),null);assert(smash.includes('?returnTo=smash'));
assert(actual.includes("location.replace('/d1-app/liff/live.html?screen=adminManagement')"));

assert.match(html,/<button type="button" class="btn-outline" id="entryClose">/);assert.ok(html.includes('https://static.line-scdn.net/liff/edge/2/sdk.js'));assert(!actual.includes("querySelector('#entryClose').href="));

// Release pause keeps the original navigation test and renders inert placeholders.
const paused=entrySmashHtml(sourceSmash,false);
assert.match(paused,/<button type="button" class="smash-menu-link" disabled>大会募集・申請状況<\/button>/);
assert.ok(!paused.includes("大会参加履歴"));
assert(!paused.includes('href="/d1-app/liff/tournament-entry.html?returnTo=smash"'));assert(paused.includes('練習参加履歴'));assert(paused.includes('data-smash-entry-paused="true"'));
