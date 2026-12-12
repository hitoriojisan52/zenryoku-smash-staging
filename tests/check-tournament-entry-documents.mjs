import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const path=new URL('../d1-staging/app-native/d1-tournament-entry-documents.js',import.meta.url);
const {extractEntryGuidance,readEntryPdf,resolveEntryCommonVenue,resolveEntrySpeciesVenue}=await import('data:text/javascript;base64,'+fs.readFileSync(path).toString('base64'));
const sample=`【大会名称】 架空大会\n【日 時】 ２０２６年１２月２０日\n【会 場】 架空体育館\n【種目ランク】 男子ダブルス\n【参加費】 １人１０００円、学生５００円\n【申込期間】 2026年12月1日(火)～12月10日(木)`;
let r=extractEntryGuidance(sample);assert.equal(r.fields.name.value,'架空大会');assert.equal(r.fields.eventDate.value,'2026-12-20');assert.equal(r.fields.associationDeadline.value,'2026-12-10');assert(!('prices' in r));assert(!('fees' in r.sections));assert(!r.warnings.some(x=>x.includes('参加費')));assert(!('recruitmentDeadline' in r.fields));
r=extractEntryGuidance(sample.replace('2026年12月1日','2023年12月1日'));assert(!r.fields.associationDeadline);assert(r.warnings.some(x=>x.includes('年が一致しません')));
r=extractEntryGuidance(sample.replace('2026年12月1日','12月1日'));assert(!r.fields.associationDeadline);
r=extractEntryGuidance(sample.replace('２０日','３２日'));assert(!r.fields.eventDate);
r=extractEntryGuidance(sample.replace('２０日','２０日、2026年12月21日'));assert(!r.fields.eventDate);
r=extractEntryGuidance('');assert(!Object.keys(r.fields).length&&r.warnings.some(x=>x.includes('文字を抽出')));
// Reader integration uses the actual bounded page loop, with a synthetic PDF.js adapter.
let destroyed=0;const file=new Blob(['%PDF-1.7\n架空データ']);const fake={GlobalWorkerOptions:{},getDocument(o){assert.equal(o.isEvalSupported,false);assert.equal(o.enableXfa,false);return {promise:Promise.resolve({numPages:1,getPage:async()=>({getTextContent:async()=>({items:sample.split('\n').map(str=>({str,hasEOL:true}))})})}),destroy:async()=>{destroyed++}}}};
assert.equal(extractEntryGuidance(await readEntryPdf(file,{loadLibrary:async()=>fake})).fields.eventDate.value,'2026-12-20');assert.equal(destroyed,1);await assert.rejects(readEntryPdf(new Blob(['bad content']),{loadLibrary:async()=>fake}),/PDF形式/);
console.log('PASS guidance candidates, invalid/multiple dates, missing or inconsistent years, fee excluded, PDF adapter lifecycle');
if(process.argv[2]){r=extractEntryGuidance(execFileSync('pdftotext',['-layout',process.argv[2],'-'],{encoding:'utf8'}));assert.equal(r.fields.eventDate.value,'2025-09-06');assert.equal(r.fields.venue.value,'市川市塩浜市民体育館');assert(!('prices' in r));assert(!('fees' in r.sections));assert(!r.fields.associationDeadline);console.log('PASS real trio guidance text: date/venue, fees excluded, no inferred year');}
if(process.argv[3]){r=extractEntryGuidance(execFileSync('pdftotext',['-layout',process.argv[3],'-'],{encoding:'utf8'}));assert.equal(r.fields.eventDate.value,'2026-03-20');assert(!r.fields.associationDeadline);assert(r.warnings.some(x=>x.includes('年が一致しません')));assert(!('prices' in r));assert(!('fees' in r.sections));console.log('PASS real carnival guidance text: year discrepancy prevents deadline suggestion');}

r=extractEntryGuidance('【大会名称】架空冬季大会\n【日時会場】 令和９年１月９日（土）＜架空体育館＞\n【参加費】 １８００円 ２４００円\n【申込締切】12月25日（金）23:59');assert.equal(r.fields.eventDate.value,'2027-01-09');assert.equal(r.fields.venue.value,'架空体育館');assert(!r.fields.associationDeadline);
if(process.argv[4]){r=extractEntryGuidance(execFileSync('pdftotext',['-layout',process.argv[4],'-'],{encoding:'utf8'}));assert.equal(r.fields.eventDate.value,'2027-01-09');assert.equal(r.fields.venue.value,'塩浜市民体育館');assert(!('prices' in r));assert(!('fees' in r.sections));assert(!r.fields.associationDeadline);console.log('PASS supplied winter guidance: era and date/venue, fees excluded, yearless deadline review');}
const guidance=(deadline,date='2026年12月20日')=>extractEntryGuidance('【大会名称】架空大会\n【日程】'+date+'\n【申込期間】'+deadline);
assert.equal(guidance('2026年12月1日 09:00～12月10日(木) 17:00必着').fields.associationDeadline.time,'17:00');
assert.equal(guidance('令和8年12月1日～12月10日(木) 午後5時30分まで').fields.associationDeadline.time,'17:30');
assert.equal(guidance('2026年12月1日 09:00～12月10日').fields.associationDeadline.time,undefined);
assert.equal(guidance('2026年12月1日～12月10日 25:00').fields.associationDeadline.time,undefined);
assert(!guidance('2026年12月10日～12月1日').fields.associationDeadline);
assert(!guidance('令和7年12月1日～12月10日').fields.associationDeadline);
assert(!guidance('2026年12月1日～2027年1月10日').fields.associationDeadline);
const schedules=guidance('2026年12月1日～12月10日','2026年12月20日 男子ダブルス1部 <架空体育館>\n2026年12月21日 女子ダブルス2部 <別体育館>');assert.equal(schedules.scheduleCandidates.length,2);assert.equal(schedules.scheduleCandidates[1].venue,'別体育館');assert(!schedules.fields.eventDate);
console.log('PASS explicit end clock, Japanese era, invalid/reversed/cross-year ranges and individual schedule evidence');

// Synthetic extraction fixture modeled on the user's January screenshot.
const winterCategories='○ 男子 シングルス 1～5部 ○ 女子 ダブルス 1～5部\n○ 男子特別種目 TD-AM(トリダブオールメンズ)\n先着約25組 ランク分けは本部一任とし、希望をつけずに申し込んで下さい。\n参加資格年齢35歳以上';
const parsed=extractEntryGuidance('【種目ランク】'+winterCategories);
assert.deepEqual(parsed.categoryCandidates.map(({name,playerCount,genderRule,ranks})=>({name,playerCount,genderRule,ranks})),[{name:'男子シングルス',playerCount:1,genderRule:'male',ranks:['1部','2部','3部','4部','5部']},{name:'女子ダブルス',playerCount:2,genderRule:'female',ranks:['1部','2部','3部','4部','5部']},{name:'男子トリダブ',playerCount:3,genderRule:'male',ranks:[]}]);
assert(!('condition' in parsed.categoryCandidates[2]));
for(const sample of ['○ 男子シングルス 5～1部','○ 男子シングルス 1部、3部','○ 男子シングルス 1～5部 ○ 男女団体','○ 男子シングルス 1～5部 ○ 男子シングルス 1～3部','○ 男子トリダブ'])assert.deepEqual(extractEntryGuidance('【種目】'+sample).categoryCandidates,[]);
console.log('PASS explicit winter categories, rank expansion, no-rank trio and ambiguous candidate refusal');

const yearless=extractEntryGuidance('令和8年11月23日\n【大会名称】架空冬季大会\n【日時会場】令和9年1月9日 <架空体育館>\n【申込締切】12月25日(金) 17:00必着\n【参加資格】架空条件\n【参加費】800円');assert.equal(yearless.fields.associationDeadline.value,'2026-12-25');assert.equal(yearless.fields.associationDeadline.time,'17:00');assert(!('eligibility' in yearless.sections));assert(!('fees' in yearless.sections));assert(yearless.warnings.some(x=>x.includes('発行日と開催日')));assert(!extractEntryGuidance('令和8年11月23日\n【日時会場】令和9年1月9日 <架空体育館>\n【申込締切】12月25日(土) 17:00必着').fields.associationDeadline);console.log('PASS yearless deadline bounded by explicit issue/event day and weekday; fee and qualification excluded');

assert.equal(resolveEntryCommonVenue('塩浜体育館','市川市 塩浜市民体育館'),'市川市 塩浜市民体育館');assert.equal(resolveEntryCommonVenue('', '架空体育館'),'架空体育館');assert.equal(resolveEntryCommonVenue('架空体育館','別体育館'),'');assert.equal(resolveEntryCommonVenue('', '',[{venue:'架空体育館'},{venue:'架空体育館'}]),'架空体育館');assert.equal(resolveEntryCommonVenue('架空体育館','',[{venue:'別体育館'}]),'');console.log('PASS common venue spelling and ambiguity protection');

assert.equal(resolveEntryCommonVenue('架空体育館','架空市民体育館'),'');assert.equal(resolveEntrySpeciesVenue('MD','男子ダブルス',schedules.scheduleCandidates,''),'架空体育館');assert.equal(resolveEntrySpeciesVenue('LD','女子ダブルス',schedules.scheduleCandidates,''),'別体育館');assert.equal(resolveEntrySpeciesVenue('MS','男子シングルス',[],'共通体育館'),'共通体育館');assert.equal(resolveEntrySpeciesVenue('MD','男子ダブルス',[{venue:'A体育館',evidence:'男子ダブルス 1部'},{venue:'B体育館',evidence:'男子ダブルス 2部'}],''),'');console.log('PASS explicit category venue, common fallback and ambiguity');
