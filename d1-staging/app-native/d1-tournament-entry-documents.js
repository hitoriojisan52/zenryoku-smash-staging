// Local, deterministic extraction. Suggestions are evidence, never authority.
const norm=s=>s.normalize('NFKC').replace(/[\u3000\t]+/g,' ').replace(/\r/g,'').replace(/\u000c/g,'\n');
const labels={大会名称:'name',大会名:'name',日程:'date',日時:'date',開催日:'date',日時会場:'date',会場:'venue',種目ランク:'categories',種目:'categories',参加資格:'eligibility',参加費:'fees',申込方法:'application',申込期間:'deadline',申込締切:'deadline',申込締切日:'deadline'};
const sectionNames=new Map(Object.entries(labels));
const allDates=s=>[...s.matchAll(/(?:(令和|平成)\s*(元|\d{1,2})|(\d{4}))\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g)].map(m=>iso(m[1]?(m[1]==='令和'?2018:1988)+(m[2]==='元'?1:Number(m[2])):Number(m[3]),Number(m[4]),Number(m[5]))).filter(Boolean);
function iso(y,m,d){const v=`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;return y>=1900&&y<=9999&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v?v:null;}
const unique=a=>[...new Set(a)];
export function extractEntryGuidance(raw){
 if(typeof raw!=='string'||raw.length>150000)throw Error('要項の文字数が上限を超えています。');
 const text=norm(raw),parts={},warnings=[];let current=null;
 for(const line of text.split('\n')){
  const bracket=/^\s*【\s*([^】]+)】\s*(.*)$/.exec(line),numbered=/^\s*\d+\s*[.．]\s*([^:：]+)[:：]\s*(.*)$/.exec(line);
  const heading=bracket||numbered;
  if(heading){current=sectionNames.get(heading[1].replace(/\s/g,''))??null;if(current)(parts[current]??=[]).push(heading[2]);}
  else if(current)(parts[current]??=[]).push(line.trim());
 }
 const section=k=>(parts[k]??[]).join('\n').trim(),fields={};
 function propose(key,value,evidence){if(value&&value.length<=200)fields[key]={value,evidence:evidence.slice(0,450)};}
 const title=section('name')||text.split('\n').map(s=>s.trim()).find(s=>/^第\s*\d+回.{1,80}(?:大会|カーニバル).*(?:ご案内|要項)$/.test(s))?.replace(/(?:のご案内|要項)$/,'');
 if(title)propose('name',title.replace(/\s+/g,' ').trim(),title);else warnings.push('大会名称を特定できません。');
 const date=section('date'),ds=unique(allDates(date));
 if(ds.length===1)propose('eventDate',ds[0],date);else warnings.push(ds.length>1?'複数の開催日が記載されています。登録単位を確認してください。':'開催日を特定できません。');
 const venues=unique([...date.matchAll(/<([^<>\n]{1,100})>/g)].map(m=>m[1].trim()));const venue=section('venue')||(venues.length===1?venues[0]:'');if(venue&&venue.length<=200)propose('venue',venue.replace(/\s+/g,' '),venue);else warnings.push('会場を確認してください。');
 const deadline=section('deadline')||section('application'), eventYear=fields.eventDate?.value.slice(0,4);
 // Only explicit, valid years are eligible. Cross-year deadlines require review,
 // even when a previous calendar year might be legitimate.
 const years=unique([...deadline.matchAll(/(\d{4})\s*年/g)].map(m=>m[1]));
 if(eventYear&&years.some(y=>y!==eventYear))warnings.push('開催年と申込期間の年が一致しません。協会締切は自動入力しません。');
 else if(deadline){
  const ranges=[...deadline.matchAll(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日[^\n~～]*[~～]\s*(?:(\d{4})\s*年\s*)?(?:(\d{1,2})\s*月\s*)?(\d{1,2})\s*日/g)];
  if(ranges.length===1){const m=ranges[0],end=iso(Number(m[4]||m[1]),Number(m[5]||m[2]),Number(m[6]));if(end&&(!fields.eventDate||end<=fields.eventDate.value))propose('associationDeadline',end,m[0]);else warnings.push('申込締切が開催日より後、または日付が不正です。');}
  else if(section('deadline')&&/(?:締切|まで)/.test(deadline)&&unique(allDates(deadline)).length===1){const end=allDates(deadline)[0];if(!fields.eventDate||end<=fields.eventDate.value)propose('associationDeadline',end,deadline);else warnings.push('申込締切が開催日より後です。');}
  else warnings.push('協会締切の年月日を確定できません。原文を確認してください。');
 }else warnings.push('申込期間を確認してください。');
 const categories=section('categories'),fees=section('fees');
 const prices=unique([...fees.matchAll(/([\d,]+)\s*円/g)].map(m=>m[1].replace(/,/g,''))).map(Number).filter(Number.isSafeInteger);
 if(prices.length>1)warnings.push('複数の参加費があります。対象者・料金単位・適用条件を確認してください。');
 else if(prices.length===1&&!/(?:1\s*(?:人|組|チーム)|一人|一組|一チーム)/.test(fees))warnings.push('参加費の単位を確認してください。');
 if(categories)warnings.push('種目・人数・ランク・資格条件は原文を確認して設定してください。');
 if(!text.trim()||!Object.keys(fields).length)warnings.push('文字を抽出できない、または未対応の様式です。原本を確認し手入力してください。');
 return {fields,sections:Object.fromEntries(Object.keys(labels).map(k=>labels[k]).filter((k,i,a)=>a.indexOf(k)===i&&section(k)).map(k=>[k,section(k).slice(0,12000)])),prices,warnings};
}
// Reuse the same-origin PDF.js assets already used by receipt preview. No network
// upload of the selected PDF. A scan or failed reader falls back to manual text.
export async function readEntryPdf(file,{loadLibrary=()=>import('/d1-app/receipt-pdf-6.5.438/build/pdf.mjs')}={}){
 if(!file||file.size<5||file.size>8*1024*1024)throw Error('PDFは8MB以下を選択してください。');
 const data=new Uint8Array(await file.arrayBuffer());if(new TextDecoder().decode(data.slice(0,5))!=='%PDF-')throw Error('PDF形式を確認してください。');
 const base='/d1-app/receipt-pdf-6.5.438/',pdf=await loadLibrary();pdf.GlobalWorkerOptions.workerSrc=base+'build/pdf.worker.mjs';
 const task=pdf.getDocument({data,cMapUrl:base+'web/cmaps/',cMapPacked:true,standardFontDataUrl:base+'web/standard_fonts/',wasmUrl:base+'web/wasm/',iccUrl:base+'web/iccs/',enableXfa:false,isEvalSupported:false,stopAtErrors:true,disableFontFace:true});let timer;
 try{const run=async()=>{const doc=await task.promise;if(doc.numPages>30)throw Error('30ページ以下の要項を選択してください。');let text='';for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i),content=await page.getTextContent();for(const item of content.items){if(typeof item.str==='string')text+=item.str+(item.hasEOL?'\n':' ');if(text.length>150000)throw Error('要項の文字数が上限を超えています。');}text+='\n';}return text;};return await Promise.race([run(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('PDFの読込がタイムアウトしました。')),15000)})]);}finally{clearTimeout(timer);try{await task.destroy()}catch{}}
}
export function mountEntryGuidance(parent,controls){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const btn=(label,fn)=>{const b=el('button',label);b.type='button';b.className='btn-blue';b.onclick=fn;return b;};
 const wrap=el('details'),summary=el('summary','大会要項から入力候補を抽出'),file=el('input'),input=el('textarea'),out=el('div'),status=el('p');file.type='file';file.accept='.pdf,application/pdf';input.rows=5;input.placeholder='文字を抽出できないPDFは、要項の文字を貼り付けてください。';status.setAttribute('role','status');status.setAttribute('aria-live','polite');let epoch=0;
 const render=()=>{out.replaceChildren();try{const r=extractEntryGuidance(input.value);for(const warning of r.warnings)out.append(el('p','⚠️ '+warning));for(const [key,value] of Object.entries(r.fields)){if(!controls[key])continue;const row=el('div');row.append(el('p',({name:'大会名',eventDate:'開催日',venue:'会場',associationDeadline:'協会締切'})[key]+'：'+value.value),el('p','原文：'+value.evidence),btn('この候補を入力',()=>{controls[key].value=value.value;controls[key].dispatchEvent(new Event('input',{bubbles:true}));status.textContent='候補を入力しました。保存前に確認してください。';}));out.append(row);}for(const key of ['categories','eligibility','fees','application','deadline'])if(r.sections[key]){const d=el('details');d.append(el('summary',({categories:'種目・ランク',eligibility:'参加資格',fees:'参加費',application:'申込方法',deadline:'申込期間'})[key]),el('p',r.sections[key]));out.append(d);}status.textContent='原本と照合し、必要な候補だけ入力してください。';}catch(e){status.textContent=e.message;}};
 input.oninput=()=>{epoch++;out.replaceChildren();status.textContent='文字が変更されました。再解析してください。';};file.onchange=()=>{epoch++;out.replaceChildren();input.value='';status.textContent='PDFを読み込んでください。';};
 const read=btn('PDFを読み込む',async()=>{const n=++epoch;out.replaceChildren();read.disabled=true;status.textContent='PDFを読み込んでいます…';try{const text=await readEntryPdf(file.files?.[0]);if(n!==epoch||!wrap.isConnected)return;input.value=text;render();}catch{if(n===epoch)status.textContent='PDFの文字を取得できませんでした。原本を確認し、文字の貼り付けまたは手入力を行ってください。';}finally{read.disabled=false;}});
 const label=el('label','要項PDF');label.append(file);const textLabel=el('label','抽出した文字・手入力');textLabel.append(input);wrap.append(summary,el('p','候補のみを抽出します。募集開始・サークル締切・保存は自動で行いません。'),label,read,textLabel,btn('文字から候補を抽出',render),status,out);parent.prepend(wrap);return wrap;
}
