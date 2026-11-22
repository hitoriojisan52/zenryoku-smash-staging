'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const w=require('../d1-staging/phase91/schedule-window-and-visibility.cjs');

function p(id,date,enabled=false) {
 return {practiceId:'SYN-'+id,date,place:'架空体育館',
   startTime:'18:00',endTime:'21:00',hours:3,enabled,remark:'',version:1};
}
const s=[
 p('PAST','2026-11-22',true),
 p('NOV','2026-11-30'),
 p('DEC','2026-12-04'),
 p('DEC-END','2026-12-31'),
 p('JAN','2027-01-01'),
 p('MANUAL','2027-02-07',true)
];
assert.equal(w.windowEnd('2026-11-24'),'2026-11-30');
assert.equal(w.windowEnd('2026-11-25'),'2026-12-31');
assert.equal(w.windowEnd('2026-12-24'),'2026-12-31');
assert.equal(w.windowEnd('2026-12-25'),'2027-01-31');
assert.equal(w.windowEnd('2027-01-24'),'2027-01-31');
assert.equal(w.windowEnd('2027-01-25'),'2027-02-28');
assert.equal(w.windowEnd('2028-01-25'),'2028-02-29');
assert.equal(w.tokyoDate(Date.parse('2026-11-24T14:59:59Z')),'2026-11-24');
assert.equal(w.tokyoDate(Date.parse('2026-11-24T15:00:00Z')),'2026-11-25');
assert.deepEqual(w.autoCandidates(s,'2026-11-24'),['SYN-NOV']);
assert.deepEqual(w.autoCandidates(s,'2026-11-25'),
 ['SYN-NOV','SYN-DEC','SYN-DEC-END']);
assert.deepEqual(w.autoCandidates(s,'2026-12-25'),['SYN-DEC','SYN-DEC-END','SYN-JAN']);
assert.deepEqual(w.autoCandidates(s,'2027-01-25'),[]);
const inquiry=w.lineUnheld(s,'2026-11-24');
assert.deepEqual(inquiry.map(x=>x.practiceId),
 ['SYN-NOV','SYN-DEC','SYN-DEC-END','SYN-JAN','SYN-MANUAL']);
assert.equal(inquiry[0].reception,'before_open');
assert.equal(inquiry[4].reception,'open');
assert.deepEqual(w.menuSchedule(s,'2026-11-24').map(x=>x.practiceId),
 inquiry.map(x=>x.practiceId));
for(const domain of ['attendance','visitors']){
 assert.deepEqual(w.selectable(s,{domain,todayISO:'2026-11-24'}),
  ['SYN-MANUAL'],domain);
}
for(const domain of ['participants','visitorAdmin','collection','financePractice','cash','matches']){
 assert.deepEqual(w.selectable(s,{domain,todayISO:'2026-11-24'}),
  ['SYN-PAST','SYN-MANUAL'],domain);
}
// Auto-due is only a PLAN: before atomic publication, all businesses still
// reject pending dates, including on the 25th and after a scheduler outage.
assert.deepEqual(w.selectable(s,{domain:'attendance',todayISO:'2026-11-25'}),
 ['SYN-MANUAL']);
const published=s.map(x=>({...x,enabled:x.enabled||x.practiceId==='SYN-DEC'}));
for(const domain of ['attendance','participants','visitors','visitorAdmin',
                     'collection','financePractice','cash','matches']){
 assert(w.selectable(published,{domain,todayISO:'2026-11-25'})
   .includes('SYN-DEC'),domain);
}
const finances=[
 {rowId:'SYN-OPEN',kind:'opening',practiceId:null},
 {rowId:'SYN-OTHER',kind:'other',practiceId:null},
 {rowId:'SYN-NOV-LEDGER',kind:'practice',practiceId:'SYN-NOV'},
 {rowId:'SYN-DEC-LEDGER',kind:'practice',practiceId:'SYN-DEC'}
];
assert.deepEqual(w.visibleLedger(finances,s).map(x=>x.rowId),
 ['SYN-OPEN','SYN-OTHER']);
assert.deepEqual(w.visibleLedger(finances,published).map(x=>x.rowId),
 ['SYN-OPEN','SYN-OTHER','SYN-DEC-LEDGER']);
assert.deepEqual(w.lineUnheld(published,'2026-11-25').map(x=>x.practiceId),
 inquiry.map(x=>x.practiceId));
for(const invalid of ['2026-02-30','2026-11-31','2026-11-24T00:00Z','11/25/2026'])
 assert.throws(()=>w.windowEnd(invalid),/INVALID_BUSINESS_DATE/);
assert.throws(()=>w.autoCandidates([p('A','2026-11-30'),p('B','2026-11-30')],'2026-11-25'),/DUPLICATE/);
assert.throws(()=>w.selectable(s,{domain:'unknown',todayISO:'2026-11-25'}),/UNKNOWN/);
assert.throws(()=>w.tokyoDate(NaN),/INVALID_INSTANT/);
const gas=fs.readFileSync(path.join(__dirname,'../gas-staging/コード.gs'),'utf8');
for(const contract of [
  'function scheduleList_(ss,member,payload)',
  'scheduleRows_(ss).filter(function(r){return r.date>=today_();})',
  'function practices_(ss)',
  '.filter(function(p){return p.practiceId&&p.enabled;});',
  "if(action==='confirm'){",
  'writeLedger_(ss,prospective);',
  'balanceRecalc_(prospective,beforeLedger);',
  "if(entries_(ss).some(function(finance){",
])assert(gas.includes(contract),'GAS source drift: '+contract);
const routes=JSON.parse(fs.readFileSync(path.join(__dirname,
  '../d1-staging/phase38/api-domain-map.json'),'utf8'));
assert.equal(routes.routes.length,47);
assert(routes.routes.every(x=>x.routing==='GAS_ONLY'&&!x.cutoverApproved));
const candidate=fs.readFileSync(path.join(__dirname,
 '../d1-staging/phase91/schedule-window-and-visibility.cjs'),'utf8');
for(const bad of ['fetch(', 'D1Database', 'GoogleApp', 'DriveApp',
  'wrangler', 'new Response(']) assert(!candidate.includes(bad));
console.log('PHASE91_25TH_TOKYO_MONTH_END_LEAP_YEAR_WINDOW_PASS');
console.log('PHASE91_ALL_FUTURE_LINE_INQUIRY_UNCONFIRMED_VISIBILITY_PASS');
console.log('PHASE91_BUSINESS_ONLY_PUBLISHED_NO_EARLY_UI_LEAK_PASS');
console.log('PHASE91_LEDGER_NONPRACTICE_RETAINED_47_GAS_ONLY_PASS');
