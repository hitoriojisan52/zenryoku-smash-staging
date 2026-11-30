// Category-specific input definitions and fee guidance (#731).
// Legacy fee formats remain readable for existing category data and receipts.
const invalid=(detail='ENTRY_FIELDS')=>{throw Object.assign(new Error('invalid_input'),{code:'invalid_input',detail});};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(o,keys)=>{if(!object(o)||Object.keys(o).length!==keys.length||keys.some(k=>!Object.hasOwn(o,k)))invalid();};
const str=(x,n)=>{if(typeof x!=='string'||!x.trim()||x.trim().length>n)invalid();return x.trim();};
const ident=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x);
const yen=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
export const TKA_FIELD_ID='entry-tka-role';
// Reserved category-definition metadata; never an applicant's answer. This
// preserves the existing JSON array schema and existing category version guard.
export const TEAM_COMPOSITION_ID='entry-team-composition';
export const TEAM_RANK_IDS=['entry-team-singles-rank','entry-team-doubles-rank'];
export function teamComposition(fields){
 const f=fields.find(x=>x.id===TEAM_COMPOSITION_ID);if(!f)return null;
 const m=/^男子([1-9]|[12]\d)人・女子([1-9]|[12]\d)人$/.exec(f.choices?.[0]??'');
 if(!m||f.scope!=='team'||f.type!=='choice'||f.required!==false||f.maxLength!==80||f.label!=='男女構成'||f.choices.length!==1)invalid('ENTRY_TEAM_COMPOSITION');
 const male=Number(m[1]),female=Number(m[2]);if(male+female<4||male+female>30)invalid('ENTRY_TEAM_COMPOSITION');return {male,female};
}
export function validateTeamDefinition(fields,playerCount,genderRule){
 const composition=teamComposition(fields);if(composition&&(genderRule!=='any'||composition.male+composition.female!==playerCount))invalid('ENTRY_TEAM_COMPOSITION');
 if(fields.some(f=>TEAM_RANK_IDS.includes(f.id))&&playerCount<4)invalid('ENTRY_TEAM_COMPOSITION');return composition;
}
export const isTrioCategory=name=>/トリダブ|トリプルダブルス|トリオ(?:'S|’S)?ダブルス|(?:^|[^A-Z])TD-(?:AM|AL|XM|XL|AF)(?:$|[^A-Z])/.test(String(name??'').normalize('NFKC').toUpperCase());
export function normalizeFields(input){
 if(!Array.isArray(input)||input.length>20)invalid();const out=input.map(f=>{
  exact(f,['id','label','scope','type','required','maxLength','choices']);
  if(!ident(f.id)||!['player','team'].includes(f.scope)||!['text','number','date','choice'].includes(f.type)||typeof f.required!=='boolean'||!Number.isSafeInteger(f.maxLength)||f.maxLength<1||f.maxLength>200||!Array.isArray(f.choices)||f.choices.length>30)invalid();
  const choices=f.choices.map(x=>str(x,80));if(f.id===TKA_FIELD_ID&&(f.scope!=='player'||f.type!=='choice'||!f.required||f.maxLength!==1||JSON.stringify(choices)!==JSON.stringify(['T','K','A'])))invalid('ENTRY_TKA');if(TEAM_RANK_IDS.includes(f.id)&&(f.scope!=='player'||f.type!=='choice'||!f.required||f.maxLength!==50||f.label!==(f.id===TEAM_RANK_IDS[0]?'個人戦シングルスランク':'個人戦ダブルスランク')||choices.some(x=>x.length>50)))invalid('ENTRY_TEAM_COMPOSITION');if(new Set(choices).size!==choices.length||((f.type==='choice')!==(choices.length>0)))invalid();
  return {id:f.id,label:str(f.label,80),scope:f.scope,type:f.type,required:f.required,maxLength:f.maxLength,choices};
 });if(new Set(out.map(f=>f.id)).size!==out.length)invalid();teamComposition(out);return out;
}
export function normalizeFee(fee,fields){
 if(fee===null)return null;
 if(fee?.mode==='notice'){
  exact(fee,['mode','text','externalRegistrationYear']);
  if(typeof fee.text!=='string'||fee.text.trim().length>1000||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(fee.text)||fee.externalRegistrationYear!==null&&(!Number.isSafeInteger(fee.externalRegistrationYear)||fee.externalRegistrationYear<1900||fee.externalRegistrationYear>9999))invalid('ENTRY_FEE');
  return {mode:'notice',text:fee.text.trim(),externalRegistrationYear:fee.externalRegistrationYear};
 }
 if(!object(fee)||!['team','person'].includes(fee.unit))invalid('ENTRY_FEE');
 if(fee.mode==='fixed'){
  exact(fee,['unit','mode','amount']);if(!yen(fee.amount))invalid('ENTRY_FEE');return {unit:fee.unit,mode:'fixed',amount:fee.amount};
 }
 if(fee.mode==='choice'){
  exact(fee,['unit','mode','fieldId','rates']);const f=fields.find(x=>x.id===fee.fieldId);
  if(!f||f.type!=='choice'||f.scope!==(fee.unit==='team'?'team':'player')||!object(fee.rates)||Object.keys(fee.rates).length!==f.choices.length||f.choices.some(x=>!Object.hasOwn(fee.rates,x)||!yen(fee.rates[x])))invalid('ENTRY_FEE');
  return {unit:fee.unit,mode:'choice',fieldId:f.id,rates:Object.fromEntries(f.choices.map(x=>[x,fee.rates[x]]))};
 }
 if(fee.mode==='association'){
  exact(fee,['unit','mode','year','registered','notRegistered']);if(fee.unit!=='person'||!Number.isSafeInteger(fee.year)||fee.year<1900||fee.year>9999||!yen(fee.registered)||!yen(fee.notRegistered))invalid('ENTRY_FEE');
  return {unit:'person',mode:'association',year:fee.year,registered:fee.registered,notRegistered:fee.notRegistered};
 }
 invalid('ENTRY_FEE');
}
function values(defs,input){
 if(!object(input)||Object.keys(input).some(k=>!defs.some(f=>f.id===k)))invalid();const out=[];
 for(const f of defs){let v=Object.hasOwn(input,f.id)?input[f.id]:null;if(v===null||v===''){if(f.required)invalid();out.push([f.id,null]);continue;}
  if(f.type==='number'){if(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>1e9)invalid();}
  else if(f.type==='date'){if(!day(v))invalid();}
  else if(f.type==='choice'){if(!f.choices.includes(v))invalid();}
  else{if(typeof v!=='string'||v.trim().length>f.maxLength||!v.trim())invalid();v=v.trim();}
  out.push([f.id,v]);
 }return Object.fromEntries(out);
}
export function normalizeAnswers(fields,answers,playerCount){
 exact(answers,['team','players']);if(!Array.isArray(answers.players)||answers.players.length!==playerCount)invalid();
 if(fields.some(f=>f.id===TKA_FIELD_ID)&&(playerCount!==3||answers.players.some(p=>!object(p)||!['T','K','A'].includes(p[TKA_FIELD_ID]))||new Set(answers.players.map(p=>p[TKA_FIELD_ID])).size!==3))invalid('ENTRY_TKA');return {team:values(fields.filter(f=>f.scope==='team'&&f.id!==TEAM_COMPOSITION_ID),answers.team),players:answers.players.map(p=>values(fields.filter(f=>f.scope==='player'),p))};
}
// External registration evidence is independent of fee calculation. Legacy
// association-priced categories retain their original external-year requirement.
export const externalRegistrationYear=fee=>fee?.mode==='association'?fee.year:fee?.mode==='notice'?fee.externalRegistrationYear:null;
