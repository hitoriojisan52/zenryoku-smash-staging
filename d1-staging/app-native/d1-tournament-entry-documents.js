// Local, deterministic extraction. Suggestions are evidence, never authority.
const norm=s=>s.normalize('NFKC').replace(/[\u3000\t]+/g,' ').replace(/\r/g,'').replace(/\u000c/g,'\n');
const labels={大会名称:'name',大会名:'name',日程:'date',日時:'date',開催日:'date',日時会場:'date',会場:'venue',種目ランク:'categories',種目:'categories',参加資格:'eligibility',参加費:'fees',申込方法:'application',申込期間:'deadline',申込締切:'deadline',申込締切日:'deadline'};
const sectionNames=new Map(Object.entries(labels));
const allDates=s=>[...s.matchAll(/(?:(令和|平成)\s*(元|\d{1,2})|(\d{4}))\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g)].map(m=>iso(m[1]?(m[1]==='令和'?2018:1988)+(m[2]==='元'?1:Number(m[2])):Number(m[3]),Number(m[4]),Number(m[5]))).filter(Boolean);
function iso(y,m,d){const v=`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;return y>=1900&&y<=9999&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v?v:null;}
const unique=a=>[...new Set(a)];
// Do not interpret a time belonging to the opening of a date range as its end.
// Only an explicit clock immediately following the selected end date is accepted.
function deadlineClock(tail){
 const t=tail.trim().replace(/^\([^()\n]{1,12}\)\s*/, '');
 const m=/^(?:(午前|午後)\s*)?(\d{1,2})\s*(?::\s*(\d{2})|時(?:\s*(\d{1,2})\s*分)?)/.exec(t);
 if(!m||/^\s*[\d:]/.test(t.slice(m[0].length))||/\d\s*(?:[:時]|分)/.test(t.slice(m[0].length))||/^\s*(?:[~～〜]|[-−–—]|から)/.test(t.slice(m[0].length)))return null;
 let h=Number(m[2]),min=Number(m[3]??m[4]??0);if(m[1]){if(h<1||h>12)return null;h=h%12+(m[1]==='午後'?12:0)}
 return h<=23&&min<=59?`${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')}`:null;
}
const datePattern=()=>/(?:(令和|平成)\s*(元|\d{1,2})|(\d{4}))\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g;
function matchDate(m){return iso(m[1]?(m[1]==='令和'?2018:1988)+(m[2]==='元'?1:Number(m[2])):Number(m[3]),Number(m[4]),Number(m[5]));}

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
 // Cross-year or contradictory years require explicit review. Never infer a year
 // from the current date, or from a different document.
 const dated=[...deadline.matchAll(datePattern())],years=unique(dated.map(matchDate).filter(Boolean).map(v=>v.slice(0,4)));
 const eventYears=unique(ds.map(v=>v.slice(0,4)));let cutoff=null,tail='',evidence='';
 if(years.length>1||eventYears.length&&years.some(y=>!eventYears.includes(y)))warnings.push('開催年と申込期間の年が一致しません。協会締切は自動入力しません。');
 else if(deadline){
  const ranges=[...deadline.matchAll(/(?:(令和|平成)\s*(元|\d{1,2})|(\d{4}))\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日[^\n~～〜]*[~～〜]\s*(?:(?:(令和|平成)\s*(元|\d{1,2})|(\d{4}))\s*年\s*)?(?:(\d{1,2})\s*月\s*)?(\d{1,2})\s*日/g)];
  if(ranges.length===1){const m=ranges[0],start=matchDate(m),y=m[6]?(m[6]==='令和'?2018:1988)+(m[7]==='元'?1:Number(m[7])):Number(m[8]||start?.slice(0,4)),end=iso(y,Number(m[9]||m[4]),Number(m[10]));if(start&&end&&end>=start&&dated.length<=2&&(!dated[1]||matchDate(dated[1])===end)){cutoff=end;tail=deadline.slice(m.index+m[0].length).split('\n')[0];evidence=m[0]+tail;}}
  else if(!ranges.length&&section('deadline')&&dated.length===1&&/(?:締切|まで|必着)/.test(deadline)&&!/[~～〜]/.test(deadline)&&!/(?:から|以降|開始)/.test(deadline)){const m=dated[0];cutoff=matchDate(m);tail=deadline.slice(m.index+m[0].length).split('\n')[0];evidence=deadline;}
  if(cutoff&&(!ds.length||ds.every(d=>cutoff<=d))){propose('associationDeadline',cutoff,evidence);const clock=deadlineClock(tail);if(clock)fields.associationDeadline.time=clock;else if(/\d\s*(?::|時)/.test(deadline))warnings.push('協会締切時刻を一意に特定できません。原文を確認してください。');}
  else warnings.push('協会締切の年月日を確定できません。原文を確認してください。');
 }else warnings.push('申込期間を確認してください。');
 // Date/venue lines are evidence only; a human explicitly chooses the target
 // category and rank. Never assume ordering means category/level assignment.
 const scheduleCandidates=[];
 for(const line of date.split('\n')){if(scheduleCandidates.length>=60){warnings.push('個別日程候補が60件を超えています。原文を確認してください。');break;}const dates=unique(allDates(line)),vs=unique([...line.matchAll(/<([^<>\n]{1,100})>/g)].map(m=>m[1].trim()));if(dates.length===1&&/(?:シングルス|ダブルス|トリダブ|団体|\d+部|[A-D]級)/.test(line)&&line.length<=450)scheduleCandidates.push({eventDate:dates[0],venue:vs.length===1?vs[0]:null,evidence:line});}
 const categories=section('categories'),fees=section('fees');
 const prices=unique([...fees.matchAll(/([\d,]+)\s*円/g)].map(m=>m[1].replace(/,/g,''))).map(Number).filter(Number.isSafeInteger);
 if(prices.length>1)warnings.push('複数の参加費があります。対象者・料金単位・適用条件を確認してください。');
 else if(prices.length===1&&!/(?:1\s*(?:人|組|チーム)|一人|一組|一チーム)/.test(fees))warnings.push('参加費の単位を確認してください。');
 if(categories)warnings.push('種目・人数・ランク・資格条件は原文を確認して設定してください。');
 if(!text.trim()||!Object.keys(fields).length)warnings.push('文字を抽出できない、または未対応の様式です。原本を確認し手入力してください。');
 return {fields,sections:Object.fromEntries(Object.keys(labels).map(k=>labels[k]).filter((k,i,a)=>a.indexOf(k)===i&&section(k)).map(k=>[k,section(k).slice(0,12000)])),prices,warnings,scheduleCandidates,eventDates:ds};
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
export function mountEntryGuidance(parent,controls,{readPdf=readEntryPdf,onScheduleCandidate=null,onDates=()=>{},onOriginal=()=>{}}={}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const btn=(label,fn)=>{const b=el('button',label);b.type='button';b.className='btn-blue';b.onclick=fn;return b;};
 const wrap=el('section'),summary=el('h3','大会要項から入力候補を抽出'),manual=el('details'),file=el('input'),input=el('textarea'),out=el('div'),status=el('p');file.type='file';file.accept='.pdf,application/pdf';input.rows=5;input.placeholder='文字を抽出できないPDFは、要項の文字を貼り付けてください。';status.setAttribute('role','status');status.setAttribute('aria-live','polite');let epoch=0;
 const render=()=>{out.replaceChildren();try{const r=extractEntryGuidance(input.value);onDates(r.eventDates);for(const warning of r.warnings)out.append(el('p','⚠️ '+warning));for(const [key,value] of Object.entries(r.fields)){if(!controls[key])continue;const row=el('div');row.append(el('p',({name:'大会名',eventDate:'開催日',venue:'会場',associationDeadline:'協会締切'})[key]+'：'+value.value+(value.time?' '+value.time:'')),el('p','原文：'+value.evidence),btn('この候補を入力',()=>{if(key==='associationDeadline'&&controls.associationDeadlineTime){controls.associationDeadlineTime.value=value.time??'';}controls[key].value=value.value;controls[key].dispatchEvent(new Event('input',{bubbles:true}));if(key==='associationDeadline'&&controls.associationDeadlineTime)controls.associationDeadlineTime.dispatchEvent(new Event('input',{bubbles:true}));status.textContent='候補を入力しました。保存前に確認してください。';}));out.append(row);}for(const c of r.scheduleCandidates??[]){const row=el('div');row.append(el('p','個別日程候補：'+c.evidence));if(onScheduleCandidate)row.append(btn('種目・ランクに割り当て',()=>onScheduleCandidate(c,row)));out.append(row);}for(const key of ['categories','eligibility','fees','application','deadline'])if(r.sections[key]){const d=el('details');d.append(el('summary',({categories:'種目・ランク',eligibility:'参加資格',fees:'参加費',application:'申込方法',deadline:'申込期間'})[key]),el('p',r.sections[key]));if(key==='eligibility'&&controls.eligibilityNotice)d.append(btn('参加資格の候補を入力',()=>{if(r.sections[key].length>2000){status.textContent='参加資格が2000文字を超えています。原文を確認し、必要な内容を手入力してください。';return;}controls.eligibilityNotice.value=r.sections[key];status.textContent='参加資格の候補を入力しました。原文と照合してください。';}));out.append(d);}status.textContent='原本と照合し、必要な候補だけ入力してください。';}catch(e){status.textContent=e.message;}};
 const say=(text,kind='info')=>{status.className='stage-system-message stage-system-message--'+kind;status.textContent=text;};
 input.oninput=()=>{epoch++;out.replaceChildren();say('文字が変更されました。再解析してください。');};
 async function analyzeFile(chosen){const n=++epoch;out.replaceChildren();if(!chosen)return;input.value='';say('PDFを読み込んでいます…','processing');try{const text=await readPdf(chosen);if(n!==epoch||!wrap.isConnected)return;input.value=text;render();if(!text.trim()){manual.open=true;say('PDFから文字を取得できませんでした。原本を確認し、文字の貼り付けまたは手入力を行ってください。','warning');}}catch{if(n===epoch&&wrap.isConnected){manual.open=true;file.value='';say('PDFの文字を取得できませんでした。原本を確認し、文字の貼り付けまたは手入力を行ってください。','error');}}}
 file.onchange=()=>{onOriginal('guidance',file.files?.[0]??null);return analyzeFile(file.files?.[0]);};
 const manualRead=btn('文字から候補を抽出',render);const label=el('label','要項PDFを選択（自動解析）');label.append(file);const textLabel=el('label','抽出した文字・手入力');textLabel.append(input);manual.append(el('summary','原文確認・文字の貼り付け'),textLabel,manualRead);wrap.append(summary,label,status,out,manual);parent.prepend(wrap);return {element:wrap,analyzeFile,reset(){epoch++;onOriginal('guidance',null);file.value=input.value='';out.replaceChildren();say('');},setBusy(v){file.disabled=input.disabled=manualRead.disabled=v;}};
}

// Public association documents are read-only evidence. Candidate selection,
// manual upload and form fields remain independent of business writes.
const dateLabel=v=>new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short'}).format(new Date(v+'T00:00:00+09:00'));
async function checkedFile(doc){
 if(!doc||!['guidance','template'].includes(doc.kind)||typeof doc.base64!=='string'||doc.base64.length>5600000||!/^[a-f0-9]{64}$/.test(doc.sha256??''))throw Error('資料を確認できません。');
 const data=Uint8Array.from(atob(doc.base64),c=>c.charCodeAt(0)),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('');if(hash!==doc.sha256)throw Error('資料が破損しています。');return new Blob([data],{type:doc.kind==='guidance'?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
export function mountAssociationPicker(parent,controls,{call,guide,loadExcel=()=>import('./d1-tournament-entry-export.js'),onMultipleDates=()=>{},onSingleDate=()=>{},onOriginal=()=>{},onLoading=()=>{},now=new Date()}={}){
 const E=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const B=(label,fn)=>{const b=E('button',label);b.type='button';b.className='btn-blue';b.onclick=fn;return b;};
 const root=E('section'),status=E('p'),select=E('select'),file=E('input'),excelOut=E('div'),detail=E('div');let events=[],epoch=0,excelEpoch=0,previous='',loading=false;
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');select.setAttribute('aria-label','協会掲載大会');select.disabled=true;file.type='file';file.accept='.xlsx,.xls';
 function say(text,kind='info'){status.className='stage-system-message stage-system-message--'+kind;status.textContent=text;}
 function option(value,text){const o=E('option',text);o.value=value;return o;}
 const list=B('🔄 協会HPから大会一覧を取得',async()=>{if(loading)return;const n=++epoch;list.disabled=true;select.disabled=true;loading=true;onLoading(true);say('大会一覧を読み込んでいます…','processing');try{const r=await call('association-list',{});if(n!==epoch||!root.isConnected)return;if(!Array.isArray(r.events))throw Error();events=r.events.filter(x=>Array.isArray(x.dates)&&x.dates.some(d=>d>=today)&&!x.excluded&&typeof x.token==='string');select.replaceChildren(option('','大会を選択してください'),...events.map((x,i)=>option(String(i),x.dates.map(dateLabel).join('・')+' '+x.title)));previous='';onOriginal('guidance',null);onOriginal('template',null);guide.reset();excelEpoch++;file.value='';excelOut.replaceChildren();detail.replaceChildren(...(r.warnings??[]).map(w=>E('p','⚠️ '+w)));say(events.length?'大会を選択してください。夏季・冬季団体戦は除外しています。':'候補がありません。下の項目を手入力できます。',events.length?'info':'warning');}catch(err){if(n===epoch&&root.isConnected){const causes={ENTRY_ASSOCIATION_NETWORK:'協会HPへの通信に失敗しました。',ENTRY_ASSOCIATION_TIMEOUT:'協会HPの取得が時間内に完了しませんでした。',ENTRY_ASSOCIATION_REFUSED:'協会HPからアクセスを拒否または制限されました。',ENTRY_ASSOCIATION_HTTP:'協会HPが正常に応答しませんでした。',ENTRY_ASSOCIATION_NOT_FOUND:'協会HPの大会一覧ページが見つかりません。',ENTRY_ASSOCIATION_REDIRECT:'協会HPの移動先が許可範囲外です。',ENTRY_ASSOCIATION_SIZE:'協会HPのページ容量が上限を超えました。',ENTRY_ASSOCIATION_DECODE:'協会HPの文字コードを読み取れませんでした。',ENTRY_ASSOCIATION_LAYOUT:'協会HPの大会一覧の形式を解析できませんでした。'};const reason=Object.hasOwn(causes,err?.detail)?causes[err.detail]:['TimeoutError','AbortError'].includes(err?.name)?'取得が時間内に完了しませんでした。':err?.code==='forbidden'||err?.code==='unauthorized'?'ログイン状態または管理者権限を確認してください。':'協会HPを取得できませんでした。';say(reason+' PDF・Excelの手動選択、または下の項目への手入力が可能です。','error');}}finally{if(n===epoch){loading=false;onLoading(false);list.disabled=false;select.disabled=!events.length;}}});
 async function analyzeExcel(blob,expected=++excelEpoch){onOriginal('template',null);excelOut.replaceChildren(E('p','申込用紙を解析しています…'));try{const m=await loadExcel(),t=await m.openTemplate(await blob.arrayBuffer());if(expected!==excelEpoch||!root.isConnected)return;onOriginal('template',blob);const sheets=m.templateSummary(t),candidates=m.nameCellCandidates(t),review=E('details');review.append(E('summary','申込用紙の項目・入力位置候補'));for(const s of sheets){review.append(E('h4',s.name+(s.hidden?'（非表示）':s.protected?'（保護）':'')));for(const c of s.cells)review.append(E('p',c.ref+'：'+c.text));}for(const c of candidates)review.append(E('p',c.sheet+' '+c.header+' '+c.label+' → '+c.cell));excelOut.replaceChildren(E('p','✅ 申込用紙の構造を取得しました。必要項目・入力位置を確認してください。'),review,E('p','現段階では入力位置候補の確認のみです。提出用Excel作成時の手動補正を利用できます。'));}catch(e){if(expected===excelEpoch&&root.isConnected)excelOut.replaceChildren(E('p','⚠️ '+(e.message||'申込用紙を解析できませんでした。')+' 原本を確認し、必要項目を手動で設定してください。'));}}
 file.onchange=()=>{onOriginal('template',null);if(file.files?.[0])void analyzeExcel(file.files[0]);else excelEpoch++;};
 select.onchange=async()=>{if(loading)return;if(select.value===''){guide.reset();onOriginal('template',null);excelEpoch++;file.value='';excelOut.replaceChildren();detail.replaceChildren();previous='';return;}const chosen=events[Number(select.value)];if(!chosen)return;if(previous&&previous!==select.value&&Object.values(controls).some(c=>c.value)&&!confirm('入力済みの内容は維持します。別の大会の資料を読み込みますか？')){select.value=previous;return;}previous=select.value;const n=++epoch;loading=true;onLoading(true);list.disabled=select.disabled=file.disabled=true;guide.reset();onOriginal('template',null);guide.setBusy(true);excelEpoch++;file.value='';excelOut.replaceChildren();detail.replaceChildren();say('選択した大会の要項・申込用紙を読み込んでいます…','processing');try{const r=await call('association-detail',{token:chosen.token});if(n!==epoch||!root.isConnected)return;const event=r.event;const propose=(k,v)=>{if(!v||!controls[k])return;const c=controls[k];if(!c.value){c.value=v;c.dispatchEvent(new Event('input',{bubbles:true}));}else if(c.value!==v){const row=E('div');row.append(E('p','⚠️ '+({name:'大会名',eventDate:'開催日',venue:'会場'})[k]+'候補：'+v),B('この候補を入力',()=>{c.value=v;c.dispatchEvent(new Event('input',{bubbles:true}));}));detail.append(row);}};propose('name',event.title);propose('venue',event.venue);if(event.dates.length===1){onSingleDate();if(!event.requiresReview)propose('eventDate',event.dates[0]);else detail.append(E('p','⚠️ 開催日：'+event.dates.map(dateLabel).join('・')+'。原文と照合して手入力してください。'));}else if(event.dates.length>1){onMultipleDates(event.dates);detail.append(E('p','⚠️ 複数開催日：'+event.dates.map(dateLabel).join('・')+'。種目・ランク別の開催日設定が必要です。'));}else throw Error('日付を確認できません。');for(const w of r.warnings??[])detail.append(E('p','⚠️ '+w));for(const doc of r.files??[]){try{const blob=await checkedFile(doc);if(n!==epoch||!root.isConnected)return;if(doc.kind==='guidance'){if(controls.guidanceUrl&&typeof doc.url==='string'){const row=E('div');row.append(E('p','大会要項リンク候補：'+doc.url),B('要項リンクの候補を入力',()=>{controls.guidanceUrl.value=doc.url;}));detail.append(row);}onOriginal('guidance',blob);await guide.analyzeFile(blob);}else await analyzeExcel(blob);}catch{if(n===epoch)detail.append(E('p','⚠️ 取得した資料を確認できません。手動でファイルを選択してください。'));}}if(n===epoch&&root.isConnected)say('取得した候補を原本と照合し、必要に応じて修正してください。','info');}catch{if(n===epoch&&root.isConnected)say('大会詳細を取得できません。大会一覧を再取得するか手動で登録してください。','error');}finally{if(n===epoch){loading=false;onLoading(false);list.disabled=false;select.disabled=false;file.disabled=false;guide.setBusy(false);}}};
 const label=E('label','協会掲載大会');label.append(select);const xl=E('label','申込用紙Excelを手動選択（自動解析）');xl.append(file);root.append(E('h3','協会HPから取得'),list,label,status,detail,xl,excelOut);parent.prepend(root);return root;
}

// Administrator-only archive, opened explicitly; no extra read on event lists.
export function openEntryGuidanceArchive({parent,tournament,call,save,canWrite=()=>true}){
 const E=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
 const B=(label,fn)=>{const b=E('button',label);b.type='button';b.className='btn-blue';b.onclick=fn;return b;};
 const root=E('section'),header=E('div'),file=E('input'),status=E('p'),list=E('div');root.className='form';header.className='entry-heading';file.type='file';file.accept='.pdf,application/pdf';status.setAttribute('role','status');status.setAttribute('aria-live','polite');let closed=false,working=false;
 const say=(text,kind='info')=>{if(closed)return;status.className='stage-system-message stage-system-message--'+kind;status.textContent=text;};
 const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 const encode=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
 const close=B('✕ 閉じる',()=>{closed=true;root.remove();});close.className='btn-outline';
 const current=()=>!closed&&root.isConnected;
 const setWorking=v=>{working=v;refresh.disabled=store.disabled=file.disabled=v;};
 async function load(){const r=await call('document-read',{mode:'guidance-original-list',tournamentId:tournament.tournamentId});if(!current())return null;list.replaceChildren();if(!r.originals.length)list.append(E('p','保存済みの要項PDFはありません。'));for(const c of r.originals){const row=E('div'),download=B('PDF第'+c.version+'版をダウンロード',async()=>{if(working||!current())return;setWorking(true);download.disabled=true;try{const r=await call('document-read',{mode:'guidance-original',tournamentId:tournament.tournamentId,version:c.version});const bytes=Uint8Array.from(atob(r.fileBase64),v=>v.charCodeAt(0));if(bytes.length!==r.sizeBytes||r.contentHash!==c.contentHash||await hash(bytes)!==r.contentHash)throw Error('保存したPDFを照合できませんでした。');if(!current())return;const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=E('a');a.href=url;a.download='大会要項-'+tournament.eventDate+'-v'+c.version+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch{say('保存したPDFを取得できませんでした。','error')}finally{download.disabled=false;setWorking(false);}});row.append(E('p','第'+c.version+'版 ／ '+c.createdAt),download);list.append(row);}return r;}
 const refresh=B('🔄 更新',async()=>{if(working||!current())return;setWorking(true);say('PDF原本の一覧を読み込んでいます…','processing');try{await load();say('PDF原本の一覧を読み込みました。','success')}catch{say('PDF原本の一覧を取得できませんでした。','error')}finally{setWorking(false);}});
 const store=B('要項PDFを保存',async()=>{if(working||!current()||!canWrite())return;const selected=file.files?.[0];if(!selected||selected.size<14||selected.size>1048576){say('1MB以下の要項PDFを選択してください。','error');return;}setWorking(true);try{const bytes=new Uint8Array(await selected.arrayBuffer()),h=await hash(bytes),r=await load();if(!r||!current()||!canWrite())return;const latest=r.originals[0];if(latest?.contentHash===h){say('同じ要項PDFは保存済みです。');return;}if(!confirm(tournament.name+'の要項PDFを第'+((latest?.version??0)+1)+'版として保存しますか？'))return;await save({mode:'guidance-original',expectedVersion:latest?.version??0,tournamentId:tournament.tournamentId,fileBase64:encode(bytes)},async()=>{if(!current())return;file.value='';await load();say('要項PDFを保存しました。','success');});}catch{say('要項PDFを保存できませんでした。ファイルまたは更新状態を確認してください。','error')}finally{setWorking(false);}});
 const label=E('label','要項PDF（1MB以下）');label.append(file);header.append(E('h2','要項PDF原本'),refresh,close);root.append(header,E('p','大会ごとに原本を版管理します。内容の確認・保存は管理者のみです。'),label,store,status,list);parent.querySelectorAll(':scope > .form').forEach(n=>n.remove());parent.append(root);root.scrollIntoView({block:'start'});void refresh.onclick();return root;
}
