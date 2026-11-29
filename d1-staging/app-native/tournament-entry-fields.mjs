// Category-specific input definitions and deterministic fee calculation (#731).
// No payment/ledger operation; null means unresolved, never zero by assumption.
const invalid=(detail='ENTRY_FIELDS')=>{throw Object.assign(new Error('invalid_input'),{code:'invalid_input',detail});};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(o,keys)=>{if(!object(o)||Object.keys(o).length!==keys.length||keys.some(k=>!Object.hasOwn(o,k)))invalid();};
const str=(x,n)=>{if(typeof x!=='string'||!x.trim()||x.trim().length>n)invalid();return x.trim();};
const ident=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x);
const yen=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
export function normalizeFields(input){
 if(!Array.isArray(input)||input.length>20)invalid();const out=input.map(f=>{
  exact(f,['id','label','scope','type','required','maxLength','choices']);
  if(!ident(f.id)||!['player','team'].includes(f.scope)||!['text','number','date','choice'].includes(f.type)||typeof f.required!=='boolean'||!Number.isSafeInteger(f.maxLength)||f.maxLength<1||f.maxLength>200||!Array.isArray(f.choices)||f.choices.length>30)invalid();
  const choices=f.choices.map(x=>str(x,80));if(new Set(choices).size!==choices.length||((f.type==='choice')!==(choices.length>0)))invalid();
  return {id:f.id,label:str(f.label,80),scope:f.scope,type:f.type,required:f.required,maxLength:f.maxLength,choices};
 });if(new Set(out.map(f=>f.id)).size!==out.length)invalid();return out;
}
export function normalizeFee(fee,fields){
 if(fee===null)return null;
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
 return {team:values(fields.filter(f=>f.scope==='team'),answers.team),players:answers.players.map(p=>values(fields.filter(f=>f.scope==='player'),p))};
}
export function calculateEntryFee(fee,answers,associationStatuses){
 if(!fee)return {amountYen:null,unresolved:true};const count=answers.players.length;
 let amounts;
 if(fee.mode==='fixed')amounts=fee.unit==='team'?[fee.amount]:Array(count).fill(fee.amount);
 else if(fee.mode==='choice')amounts=(fee.unit==='team'?[answers.team]:answers.players).map(p=>typeof p[fee.fieldId]==='string'&&Object.hasOwn(fee.rates,p[fee.fieldId])?fee.rates[p[fee.fieldId]]:null);
 else if(fee.mode==='association')amounts=Array.from({length:count},(_,i)=>associationStatuses[i]==='registered'?fee.registered:associationStatuses[i]==='not_registered'?fee.notRegistered:null);
 else invalid('ENTRY_FEE');
 if(amounts.some(x=>!yen(x)))return {amountYen:null,unresolved:true};return {amountYen:amounts.reduce((a,b)=>a+b,0),unresolved:false};
}
