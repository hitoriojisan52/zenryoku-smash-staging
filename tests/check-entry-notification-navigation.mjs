import assert from 'node:assert/strict';
import {entryLaunchTarget as launch,entryPageSelection as page,entryRegistrationSelection as registration} from '../d1-staging/app-native/tournament-entry-navigation.mjs';
import {entryNoticeLink} from '../d1-staging/app-native/tournament-entry-notice.mjs';
const id='cup_1',liff='1234567890-Abcd1234',target='/d1-app/liff/tournament-entry.html';let cases=0;
for(const kind of ['application','decision','schedule']){
 const link=new URL(entryNoticeLink(liff,id,kind)),v=kind==='application'?'manage':'events',q=link.search;
 assert.equal(link.origin,'https://liff.line.me');assert.equal(launch(q,true),target+'?tournamentId='+id+'&view='+v);assert.equal(launch('?liff.state='+encodeURIComponent('/'+q),true),target+'?tournamentId='+id+'&view='+v);assert.equal(launch(q,false),null);const p=page('?tournamentId='+id+'&view='+v);assert.deepEqual(registration(p.registration.split('?')[1]),p);cases+=5;
}
for(const q of ['?entry=tournamentEntry&view=events','?entry=tournamentEntry&tournamentId=cup&view=profiles','?entry=tournamentEntry&tournamentId=cup&view=history','?entry=tournamentEntry&tournamentId=cup&view=manage&view=events','?entry=tournamentEntry&tournamentId=%2F%2Fevil&view=manage','?entry=tournamentEntry&tournamentId=cup&view=https%3A%2F%2Fevil','?liff.state='+encodeURIComponent('/?entry=tournamentEntry&tournamentId=cup&view=manage&redirect=evil')]){assert.equal(launch(q,true),null,q);cases++}
for(const [l,t,k] of [['evil',id,'application'],[liff,'../evil','application'],[liff,id,'invalid']]){assert.throws(()=>entryNoticeLink(l,t,k),/ENTRY_NOTICE_LINK/);cases++}
assert.equal(launch('?entry=tournamentEntry&tournamentId=cup',true),target+'?tournamentId=cup');assert.equal(launch('?entry=tournamentEntry&view=history&returnTo=smash',true),target+'?view=history&returnTo=smash');cases+=2;
assert.equal(launch('?entry=tournamentEntry&view=manage',true),target+'?view=manage');assert.equal(launch('?liff.state='+encodeURIComponent('/?entry=tournamentEntry&view=manage'),true),target+'?view=manage');cases+=2;
console.log('PASS notification navigation: '+cases+' assertions (valid, invalid, closed, nested LIFF, registration, old links)');
