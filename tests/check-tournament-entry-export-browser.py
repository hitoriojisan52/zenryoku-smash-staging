"""Browser regression for ZIP/XML input-cell preservation. Optional original
workbook paths are read only; no workbook or personal information is committed.
"""
import base64, io, json, sys, zipfile, xml.etree.ElementTree as ET
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
SOURCE=(ROOT/'d1-staging/app-native/d1-tournament-entry-export.js').read_text()
COMMON=(ROOT/'d1-staging/app-native/d1-ui-interaction.js').read_text()
NS={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
S=NS['s']
def synthetic():
    files={
        '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
        'xl/workbook.xml':f'<workbook xmlns="{S}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="入力" sheetId="1" r:id="rId1"/><sheet name="別種目" sheetId="2" r:id="rId2"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
        'xl/worksheets/sheet1.xml':f'<worksheet xmlns="{S}"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>氏名</t></is></c><c r="B1" s="1"/><c r="C1"><f>1+2</f><v>3</v></c><c r="D1" s="1"/><c r="E1" s="1"/></row><row r="2"><c r="B2" s="1"/></row><row r="3"><c r="B3" s="1"/></row></sheetData><mergeCells count="1"><mergeCell ref="D1:E1"/></mergeCells><pageMargins left="0.5" right="0.5" top="1" bottom="1" header="0" footer="0"/><pageSetup paperSize="9" orientation="portrait"/></worksheet>',
        'xl/worksheets/sheet2.xml':f'<worksheet xmlns="{S}"><sheetData><row r="1"><c r="A1" s="1"/></row></sheetData></worksheet>',
        'xl/styles.xml':f'<styleSheet xmlns="{S}"><cellXfs count="2"><xf/><xf numFmtId="0"/></cellXfs></styleSheet>'}
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED) as z:
        for k,v in files.items():z.writestr(k,v)
    return out.getvalue()
def app(a,cat,n):
    return {'applicationId':a,'categoryId':cat,'category':cat,'rank':'A','feeYen':1500*n,'teamFields':{},'players':[{'slot':i+1,'name':('=架空式' if i==0 else f'架空選手{i+1}'),'fields':{}} for i in range(n)]}
def m(sheet,cell,cat,slot,step=1,capacity=1):
    return {'sheet':sheet,'cell':cell,'categoryId':cat,'source':f'player|{slot}|name','step':step,'capacity':capacity,'required':True}
def verify(original,result,writes):
    with zipfile.ZipFile(io.BytesIO(original)) as a,zipfile.ZipFile(io.BytesIO(result)) as b:
        assert b.testzip() is None and a.namelist()==b.namelist()
        changed=[]
        for name in a.namelist():
            if a.read(name)==b.read(name):continue
            assert name.startswith('xl/worksheets/sheet') and name.endswith('.xml'),name
            changed.append(name);old=ET.fromstring(a.read(name));new=ET.fromstring(b.read(name))
            old_cells={c.get('r'):c for c in old.findall('.//s:c',NS)};new_cells={c.get('r'):c for c in new.findall('.//s:c',NS)}
            assert old_cells.keys()==new_cells.keys()
            for ref,c in old_cells.items():
                after=new_cells[ref]
                if ET.tostring(c)==ET.tostring(after):continue
                assert c.find('s:f',NS) is None and c.get('s')==after.get('s'),ref
                assert after.get('t')=='inlineStr'
                value=after.find('s:is/s:t',NS).text
                assert (name,ref,value) in writes,(name,ref,value)
                # Put the original node back, so all remaining XML can be compared.
                after.clear();after.attrib.update(c.attrib);after.text=c.text;after.tail=c.tail
                for child in c:after.append(child)
            assert ET.tostring(old)==ET.tostring(new),name
        assert changed and set(changed)=={n for n,_,_ in writes}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=browser.new_page(viewport={'width':390,'height':844});page.set_default_timeout(7000);page.set_content('<main></main>')
    page.evaluate('''async source=>{const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));window.xlsx=await import(url);URL.revokeObjectURL(url)}''',SOURCE)
    def run(raw,snapshot,maps,extra=False):
        return page.evaluate('''async ({raw,snapshot,maps,extra})=>{const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));const t=await xlsx.openTemplate(bytes);const plan=xlsx.planExport(t,snapshot,maps);if(plan.errors.length)throw Error(plan.errors.join(' / '));if(extra){for(const cell of ['A1','C1','E1','Z1'])if(!xlsx.planExport(t,snapshot,[{...maps[0],cell}]).errors.length)throw Error('protected cell accepted '+cell);if(!xlsx.planExport(t,snapshot,[...maps,maps[0]]).errors.length)throw Error('duplicate accepted');if(!xlsx.planExport(t,snapshot,[]).errors.length)throw Error('omission accepted');}const data=await xlsx.createSubmission(t,snapshot,maps);const again=await xlsx.createSubmission(t,snapshot,maps);if(data.length!==again.length||data.some((v,i)=>v!==again[i]))throw Error('nondeterministic');return {base64:btoa(String.fromCharCode(...data)),summary:xlsx.templateSummary(t).map(s=>[s.name,s.blankCount]),writes:plan.writes}}''',{'raw':base64.b64encode(raw).decode(),'snapshot':snapshot,'maps':maps,'extra':extra})
    raw=synthetic();snap={'applications':[app('a','単',1),app('b','別',1)]};maps=[m('入力','B1','単',1),m('別種目','A1','別',1)]
    result=run(raw,snap,maps,True);verify(raw,base64.b64decode(result['base64']),[('xl/worksheets/sheet1.xml','B1','=架空式'),('xl/worksheets/sheet2.xml','A1','=架空式')]);print('PASS synthetic: formula injection is literal, protection/collision/coverage, XML and ZIP preservation')
    # Proposal is limited to explicit same-name sheet and per-player headings.
    def named_template(duplicate=False):
        src=io.BytesIO()
        with zipfile.ZipFile(io.BytesIO(synthetic())) as z,zipfile.ZipFile(src,'w',compression=zipfile.ZIP_DEFLATED) as out:
            for n in z.namelist():
                v=z.read(n)
                if n=='xl/workbook.xml':v=v.decode().replace('name="入力"','name="男子ダブルス"').encode()
                if n=='xl/worksheets/sheet1.xml':
                    heads='<c r="A1" t="inlineStr"><is><t>選手1氏名</t></is></c><c r="B1" t="inlineStr"><is><t>選手2氏名</t></is></c>'
                    if duplicate:heads+='<c r="C1" t="inlineStr"><is><t>選手1氏名</t></is></c>'
                    v=f'<worksheet xmlns="{S}"><sheetData><row r="1">{heads}</row><row r="2"><c r="A2" s="1"/><c r="B2" s="1"/></row><row r="3"><c r="A3" s="1"/><c r="B3" s="1"/></row></sheetData></worksheet>'.encode()
                out.writestr(n,v)
        return src.getvalue()
    proposed={'applications':[app('a','男子ダブルス',2),app('b','男子ダブルス',2)]}
    def suggest(raw,snap):return page.evaluate("async ({raw,snap})=>xlsx.suggestEntryMappings(await xlsx.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0))),snap)",{'raw':base64.b64encode(raw).decode(),'snap':snap})
    cand=suggest(named_template(),proposed);assert [m['cell'] for m in cand['mappings']]==['A2','B2'];assert all(m['capacity']==2 for m in cand['mappings']);assert not suggest(named_template(True),proposed)['mappings'];assert not suggest(named_template(),{'applications':proposed['applications']+[app('c','男子ダブルス',2)]})['mappings'];assert not suggest(named_template(),{'applications':[app('a','女子ダブルス',2)]})['mappings'];result=run(named_template(),proposed,cand['mappings']);verify(named_template(),base64.b64decode(result['base64']),[('xl/worksheets/sheet1.xml',w['ref'],w['value']) for w in result['writes']]);print('PASS conservative auto-mapping proposals, ambiguity/capacity/other category rejection, workbook preservation')
    # Additional fields only when exact labels, sheet and blank geometry match.
    extra_template=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(named_template())) as src,zipfile.ZipFile(extra_template,'w',compression=zipfile.ZIP_DEFLATED) as out:
        for name in src.namelist():
            data=src.read(name)
            if name=='xl/worksheets/sheet1.xml':
                data=data.decode().replace('</row><row r="2">','<c r="C1" t="inlineStr"><is><t>選手1カナ</t></is></c><c r="D1" t="inlineStr"><is><t>出場ランク</t></is></c></row><row r="2">',1).replace('</row><row r="3">','<c r="C2" s="1"/><c r="D2" s="1"/></row><row r="3">',1).replace('</row></sheetData>','<c r="C3" s="1"/><c r="D3" s="1"/></row></sheetData>',1).encode()
            out.writestr(name,data)
    extra_snap=json.loads(json.dumps(proposed));extra_snap['applications'][0]['players'][0]['kana']='カクウ';extra_snap['applications'][1]['players'][0]['kana']='カクウニ'
    extra=suggest(extra_template.getvalue(),extra_snap);assert [(x['cell'],x['source']) for x in extra['mappings']]==[('A2','player|1|name'),('B2','player|2|name'),('C2','player|1|kana'),('D2','entry|rank')];result=run(extra_template.getvalue(),extra_snap,extra['mappings']);assert any(w['ref']=='C2' and w['value']=='カクウ' for w in result['writes']);print('PASS explicit additional fields and rank auto-mapping')
    # Canonical TKA must be represented in the output; never silently omit a role.
    trio_template=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(named_template())) as src,zipfile.ZipFile(trio_template,'w',compression=zipfile.ZIP_DEFLATED) as out:
        for name in src.namelist():
            data=src.read(name)
            if name=='xl/workbook.xml':data=data.decode().replace('男子ダブルス','男子トリダブ').encode()
            if name=='xl/worksheets/sheet1.xml':
                cols='ABCDEF';heads=''.join(f'<c r="{col}1" t="inlineStr"><is><t>選手{i%3+1}{"氏名" if i<3 else "TKA"}</t></is></c>' for i,col in enumerate(cols));blanks=''.join(f'<c r="{col}2" s="1"/>' for col in cols);data=f'<worksheet xmlns="{S}"><sheetData><row r="1">{heads}</row><row r="2">{blanks}</row></sheetData></worksheet>'.encode()
            out.writestr(name,data)
    triosnap={'applications':[app('trio','男子トリダブ',3)]}
    for player,role in zip(triosnap['applications'][0]['players'],'KAT'):player['fields']['entry-tka-role']=role
    trio_candidate=suggest(trio_template.getvalue(),triosnap);assert len(trio_candidate['mappings'])==6,trio_candidate
    result=run(trio_template.getvalue(),triosnap,trio_candidate['mappings']);assert {w['ref']:w['value'] for w in result['writes'] if w['ref'][0] in 'DEF'}=={'D2':'K','E2':'A','F2':'T'}
    assert page.evaluate('''async ({raw,snap,maps})=>xlsx.planExport(await xlsx.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0))),snap,maps.filter(m=>!m.source.includes('entry-tka-role'))).errors.some(e=>e.includes('TKA'))''',{'raw':base64.b64encode(trio_template.getvalue()).decode(),'snap':triosnap,'maps':trio_candidate['mappings']});print('PASS explicit TKA mapping and omission refusal')
    # Fixed TKA labels in the original rows: actual role, not selection order,
    # determines the name and other mapped fields. Never modify the labels.
    role_template=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(trio_template.getvalue())) as src,zipfile.ZipFile(role_template,'w',compression=zipfile.ZIP_DEFLATED) as out:
        for name in src.namelist():
            data=src.read(name)
            if name=='xl/worksheets/sheet1.xml':
                rows='<row r="1"><c r="A1" t="inlineStr"><is><t>出場順</t></is></c><c r="B1" t="inlineStr"><is><t>氏名</t></is></c></row>'
                for i,role in enumerate('TKATKA',2):rows+=f'<row r="{i}"><c r="A{i}" t="inlineStr"><is><t>{role}</t></is></c><c r="B{i}" s="1"/><c r="C{i}" s="1"/></row>'
                data=f'<worksheet xmlns="{S}"><sheetData>{rows}</sheetData></worksheet>'.encode()
            out.writestr(name,data)
    rolesnap=json.loads(json.dumps(triosnap));second=app('trio2','男子トリダブ',3)
    for p,role in zip(second['players'],'ATK'):p['fields']['entry-tka-role']=role;p['name']='2組'+role
    rolesnap['applications'].append(second)
    fixed=suggest(role_template.getvalue(),rolesnap);assert [(m['cell'],m['source'],m['step'],m['capacity']) for m in fixed['mappings']]==[('B2','role|T|name',3,2),('B3','role|K|name',3,2),('B4','role|A|name',3,2)],fixed
    fixed_result=run(role_template.getvalue(),rolesnap,fixed['mappings']);expected={'B2':'架空選手3','B3':'=架空式','B4':'架空選手2','B5':'2組T','B6':'2組K','B7':'2組A'};assert {w['ref']:w['value'] for w in fixed_result['writes']}==expected;verify(role_template.getvalue(),base64.b64decode(fixed_result['base64']),[('xl/worksheets/sheet1.xml',k,v) for k,v in expected.items()])
    checked=page.evaluate('''async ({raw,snap,maps})=>{const t=await xlsx.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)));const plan=m=>xlsx.planExport(t,snap,m);if(!plan([{...maps[0],cell:'B3'},...maps.slice(1)]).errors.some(e=>e.includes('印刷済みTKA')))throw Error('wrong role accepted');if(!plan([...maps,{...maps[0],cell:'C2',source:'player|1|name'}]).errors.some(e=>e.includes('混在')))throw Error('mixed position and role mapping accepted');if(!plan(maps.slice(0,2)).errors.some(e=>e.includes('TKA')))throw Error('missing role accepted');const saved=xlsx.reusableMappings(t,snap,maps);if(plan(xlsx.restoreMappings(t,snap,saved)).errors.length)throw Error('role layout not reusable');return true}''',{'raw':base64.b64encode(role_template.getvalue()).decode(),'snap':rolesnap,'maps':fixed['mappings']});assert checked;print('PASS fixed TKA role rows: reorder two applications, original roles preserved, mismatch/mixed/missing refusal, layout reuse')
    # A separate blank TKA column must not bypass printed fixed-role rows.
    # These player slots intentionally differ from the printed role order.
    checked=page.evaluate('''async ({raw,snap,maps})=>{const t=await xlsx.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)));const slots=maps.flatMap((m,i)=>[{...m,source:'player|'+(i+1)+'|name'},{...m,cell:'C'+(i+2),source:'field|'+(i+1)+'|entry-tka-role'}]);const plan=xlsx.planExport(t,snap,slots);if(!plan.errors.some(e=>e.includes('固定行')))throw Error('slot mappings bypass printed TKA rows');if(plan.writes.length)throw Error('unsafe slot write planned');let rejected=false;try{await xlsx.createSubmission(t,snap,slots)}catch{rejected=true}if(!rejected)throw Error('unsafe export accepted');return true}''',{'raw':base64.b64encode(role_template.getvalue()).decode(),'snap':rolesnap,'maps':fixed['mappings']});assert checked;print('PASS fixed TKA rows cannot be bypassed by explicit slot role columns')
    # An unrelated lone printed rank A must not be treated as a full TKA layout.
    incidental=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(role_template.getvalue())) as src,zipfile.ZipFile(incidental,'w',compression=zipfile.ZIP_DEFLATED) as out:
        for name in src.namelist():
            data=src.read(name)
            if name=='xl/worksheets/sheet1.xml':data=data.replace(b'>T</t>',b'>X</t>').replace(b'>K</t>',b'>Y</t>')
            out.writestr(name,data)
    slot_maps=[x for i,v in enumerate(fixed['mappings']) for x in [{**v,'source':f'player|{i+1}|name'},{**v,'cell':f'C{i+2}','source':f'field|{i+1}|entry-tka-role'}]]
    incidental_result=run(incidental.getvalue(),rolesnap,slot_maps);assert len(incidental_result['writes'])==12;print('PASS isolated printed A does not block explicit TKA columns')
    # Candidate UI must not write automatically or bypass the normal preview.
    page.evaluate("""s=>xlsx.openEntryExport({parent:document.querySelector('main'),tournament:{tournamentId:'test',eventDate:'2027-01-10'},call:async()=>({...s,associationYear:2027,warnings:[]})})""",proposed)
    page.locator('input[type=file]').set_input_files({'name':'named.xlsx','mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':named_template()});page.get_by_role('button',name='承認済み情報・原本を読み込む').click();page.get_by_text('入力候補を設定しました。',exact=False).wait_for();assert page.locator('fieldset').count()==2;assert not page.get_by_text('詳細設定・原本の変更・入力位置の補正',exact=True).locator('..').evaluate('(d)=>d.open');assert page.get_by_role('button',name='Excelをダウンロード').is_disabled();page.get_by_role('button',name='入力先・不足項目を確認').click();assert page.get_by_role('button',name='Excelをダウンロード').is_enabled();page.get_by_role('button',name='✕ 閉じる',exact=True).click();print('PASS candidate approval UI, explicit preview gate')
    # Fee guidance does not become a new workbook's calculated amount, even for legacy snapshots.
    checked=page.evaluate('''async ({raw,snap,maps})=>{const t=await xlsx.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)));if(xlsx.sourceOptions(snap,'単').some(([key])=>key==='entry|fee'))throw Error('legacy fee still offered');const old={...maps[0],source:'entry|fee',cell:'B2'};const plan=xlsx.planExport(t,snap,[...maps,old]);if(!plan.errors.some(e=>e.includes('旧参加費'))||plan.writes.some(w=>w.ref==='B2'))throw Error('legacy fee still writes');const settings=xlsx.reusableMappings(t,snap,maps);settings.mappings[0].sourceLabel='参加費';let rejected=false;try{xlsx.restoreMappings(t,snap,settings)}catch(e){rejected=e.message.includes('旧参加費')}if(!rejected)throw Error('legacy layout silently reused');const manual=xlsx.planExport(t,snap,[...maps,{source:'manual',sheet:'入力',cell:'B2',value:'800'}]);if(manual.errors.length||!manual.writes.some(w=>w.ref==='B2'&&w.value==='800'))throw Error('manual input broken');return true}''',{'raw':base64.b64encode(raw).decode(),'snap':snap,'maps':maps});assert checked;print('PASS fee notice: legacy price not exported, old layout refusal, manual input retained')
    dated={'applications':[dict(snap['applications'][0],eventDate='2027-02-03',venue='別会場'),snap['applications'][1]]}
    result=run(raw,dated,[*maps,{**maps[0],'source':'entry|eventDate','cell':'B2'}]);verify(raw,base64.b64decode(result['base64']),[('xl/worksheets/sheet1.xml','B1','=架空式'),('xl/worksheets/sheet2.xml','A1','=架空式'),('xl/worksheets/sheet1.xml','B2','2027-02-03')]);print('PASS rank-specific date mapping as literal text')
    # Reuse the mapping against a different tournament's category IDs, without
    # retaining the old players or manually entered values. All cells rechecked.
    check=page.evaluate("""async ({raw,snap,maps})=>{const t=await xlsx.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)));const settings=xlsx.reusableMappings(t,snap,[...maps,{source:'manual',sheet:'入力',cell:'D1',value:'PRIVATE_VALUE'}]);if(JSON.stringify(settings).includes('PRIVATE_VALUE')||JSON.stringify(settings).includes('=架空式'))throw Error('PII persisted');const updated=structuredClone(snap);updated.applications[0].categoryId='new-id';const restored=xlsx.restoreMappings(t,updated,settings);if(restored[0].categoryId!=='new-id'||restored.at(-1).value!=='')throw Error('reuse failed');if(!xlsx.planExport(t,updated,restored).errors.length)throw Error('manual value not required');for(const value of [{...settings,identity:'changed'},{...settings,mappings:[{...settings.mappings[0],cell:'C1'}]}]){let failed=false;try{xlsx.restoreMappings(t,updated,value)}catch{failed=true}if(!failed)throw Error('unsafe restore')}return true}""",{'raw':base64.b64encode(raw).decode(),'snap':snap,'maps':maps});assert check;print('PASS layout-only reuse, category ID remap, manual value excluded, changed/protected template refusal')
    # Optional authentic templates with fictional values only.
    if len(sys.argv)>1:
        raw=Path(sys.argv[1]).read_bytes();candidates=page.evaluate("async raw=>xlsx.nameCellCandidates(await xlsx.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0))))",base64.b64encode(raw).decode());assert any(c['cell']=='F17' and c['header']=='F14' for c in candidates),candidates;print('PASS real trio name cell candidate F17');snap={'applications':[app('a','トリダブ',3),app('b','トリダブ',3)]};maps=[m('トリダブ大会2026',f'F{17+i}','トリダブ',i+1,3,6) for i in range(3)]
        result=run(raw,snap,maps);verify(raw,base64.b64decode(result['base64']),[('xl/worksheets/sheet1.xml',w['ref'],w['value']) for w in result['writes']]);print('PASS authentic 3-row/entry template: 6 fictional names, all non-target XML and parts retained')
    if len(sys.argv)>2:
        raw=Path(sys.argv[2]).read_bytes();candidates=page.evaluate("async raw=>xlsx.nameCellCandidates(await xlsx.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0))))",base64.b64encode(raw).decode());assert any(c['cell']=='I24' and c['header']=='H23' for c in candidates) and any(c['cell']=='B27' for c in candidates),candidates;print('PASS real adjacent/merged name headers and multiple sheets');snap={'applications':[app('a','ダブルス',2),app('b','トリダブ',3),app('c','学生',1)]};maps=[m('申込用紙MSLD・TD-AM一般',f'B{24+i}','ダブルス',i+1,2) for i in range(2)]+[m('申込用紙MSLD・TD-AM一般',f'I{24+i}','トリダブ',i+1,3) for i in range(3)]+[m('申込用紙MSLD・TD-AM小中髙','B27','学生',1)]
        result=run(raw,snap,maps);verify(raw,base64.b64decode(result['base64']),[('xl/worksheets/sheet'+('2' if w['sheet'].endswith('一般') else '1')+'.xml',w['ref'],w['value']) for w in result['writes']]);print('PASS authentic multi-sheet and adjacent disciplines: 6 fictional names, other XML and parts retained')
    if len(sys.argv)>3:
        raw=Path(sys.argv[3]).read_bytes();message=page.evaluate('''async raw=>{try{await xlsx.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)));return 'accepted'}catch(e){return e.message}}''',base64.b64encode(raw).decode());assert '旧形式' in message;print('PASS authentic legacy XLS detected; no unsafe output')
    # Exercise the actual admin mapping UI, including rejection of stale export data.
    snap={'tournamentId':'cup','name':'架空大会','version':1,'eventDate':'2026-12-01','associationYear':2026,'generatedAt':'2026-11-29T01:00:00Z','warnings':[],'applications':[app('a','単',1)]}
    page.evaluate("""s=>{window.fixtureSnapshot=s;xlsx.openEntryExport({parent:document.querySelector('main'),tournament:s,call:async(name,b)=>{if(name!=='export'||b.tournamentId!=='cup')throw Error('invalid route');return structuredClone(window.fixtureSnapshot)}})}""",snap)
    page.locator('input[type=file]').set_input_files({'name':'fixture.xlsx','mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':synthetic()})
    page.get_by_role('button',name='承認済み情報・原本を読み込む').click();page.get_by_role('button',name='＋ 入力項目追加').click();page.locator('fieldset input[type=text]').fill('B1');page.get_by_role('button',name='入力先・不足項目を確認').click();download=page.get_by_role('button',name='Excelをダウンロード');assert download.is_enabled()
    page.evaluate("window.fixtureSnapshot.applications[0].players[0].name='更新済み選手'");download.click();page.get_by_text('申請・利用者情報が更新されました。再読み込みしてください。').wait_for();assert download.is_disabled()
    page.get_by_role('button',name='承認済み情報・原本を読み込む').click();page.get_by_role('button',name='＋ 入力項目追加').click();page.locator('fieldset input[type=text]').fill('B1');page.get_by_role('button',name='入力先・不足項目を確認').click()
    with page.expect_download() as info:download.click()
    data=Path(info.value.path()).read_bytes();verify(synthetic(),data,[('xl/worksheets/sheet1.xml','B1','更新済み選手')]);print('PASS admin mapping UI: file selection, preview, stale snapshot refusal and actual browser download')
    # Explicit browser-local layout persistence. Stub storage only because the
    # offline browser is about:blank, not a deployed HTTPS origin.
    page.evaluate("Object.defineProperty(window,'localStorage',{value:{data:new Map(),getItem(k){return this.data.get(k)??null},setItem(k,v){this.data.set(k,v)}}})")
    page.get_by_role('button',name='入力設定をこの端末に保存').click();page.get_by_text('入力位置だけを保存しました。',exact=False).wait_for();assert page.evaluate("[...localStorage.data.values()].length") == 1
    assert '更新済み選手' not in page.evaluate("[...localStorage.data.values()][0]")
    page.get_by_role('button',name='承認済み情報・原本を読み込む').click();page.get_by_text('保存した入力設定を読み込みました。',exact=False).wait_for();assert page.locator('fieldset input[type=text]').input_value()=='B1';assert download.is_disabled();page.get_by_role('button',name='入力先・不足項目を確認').click();assert download.is_enabled();print('PASS layout save/reload UI, confirmation required again')
    # Actual common confirmation implementation, not browser-native confirm.
    page.set_content('<main><section class="form"><button>操作</button></section><dialog id="oldOwner"></dialog></main>');page.add_script_tag(content=COMMON)
    page.evaluate("window.results=[];window.askInline=()=>SMD1UIConfirm.ask({owner:document.querySelector('.form'),inlineOwner:true,title:'原本の保存',message:'保存しますか？',action:'保存'}).then(v=>results.push(v));void askInline()")
    dialog=page.locator('#d1SharedConfirm');dialog.wait_for();assert dialog.get_attribute('data-popup-kind')=='confirm';assert dialog.locator('button.btn-green').count()==1;dialog.get_by_role('button',name='キャンセル').click();page.wait_for_function('results.length===1');assert page.evaluate('results')==[False]
    page.evaluate('void askInline()');dialog.wait_for();dialog.get_by_role('button',name='保存').click();page.wait_for_function('results.length===2');assert page.evaluate('results')==[False,True]
    page.evaluate("void askInline();document.querySelector('.form').remove()");dialog.wait_for();dialog.get_by_role('button',name='保存').click();page.wait_for_function('results.length===3');assert page.evaluate('results')==[False,True,False]
    page.evaluate("document.querySelector('#oldOwner').showModal();void SMD1UIConfirm.ask({owner:document.querySelector('#oldOwner'),title:'従来確認',message:'確認'}).then(v=>results.push(v))");dialog.wait_for();page.keyboard.press('Escape');page.wait_for_function('results.length===4');assert page.evaluate('results')==[False,True,False,False];print('PASS common confirmation: inline owner, cancel, accept, removed owner and existing dialog Escape')
    # Actual SQLite/D1-style API via stdio and real browser-generated workbook.
    import subprocess
    proc=subprocess.Popen(['node',str(ROOT/'tests/tournament-entry-browser-fixture.cjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    assert proc.stdout.readline().strip()=='fixture ready'
    def call_api(route,body):
        proc.stdin.write(json.dumps({'route':route,'role':'admin','body':body},ensure_ascii=False)+'\n');proc.stdin.flush();return json.loads(proc.stdout.readline())
    try:
        approved=call_api('application',{'operationId':'archive-fixture-approved','applicationId':'archive-app','tournamentId':'cup1','expectedVersion':0,'ownerMemberId':'member','categoryId':'single','action':'approve','rank':None,'players':[{'memberId':'member'}],'reason':'','memo':'','ackExternalDuplicate':False});assert approved['ok'],approved
        # about:blank lacks secure-context Web Crypto; SHA256 is bridged to
        # Python, and independently verified by the real Node service.
        import hashlib
        page.set_content('<body class="entry-page"><main></main></body>');page.expose_function('fixtureDigest',lambda v:list(hashlib.sha256(base64.b64decode(v)).digest()));page.evaluate("Object.defineProperty(crypto,'subtle',{value:{digest:async(alg,bytes)=>{let raw='';const a=new Uint8Array(bytes);for(let i=0;i<a.length;i+=8192)raw+=String.fromCharCode(...a.subarray(i,i+8192));return Uint8Array.from(await fixtureDigest(btoa(raw))).buffer}}});Object.defineProperty(crypto,'randomUUID',{value:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')})")
        page.expose_function('archiveApi',lambda route,body:call_api(route,body));page.add_script_tag(content=COMMON);page.evaluate("""async source=>{const u=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));window.xlsx=await import(u);URL.revokeObjectURL(u);const call=async(route,body)=>{const r=await archiveApi(route,body);if(!r.ok)throw Object.assign(Error(r.code),{code:r.code});return r.data};window.mount=()=>xlsx.openEntryExport({parent:document.querySelector('main'),tournament:{tournamentId:'cup1',eventDate:'2027-01-10'},call,save:async(body,after)=>{await call('document-save',{...body,operationId:'entry-'+crypto.randomUUID()});await after()}});mount()}""",SOURCE)
        original_fixture=synthetic()
        def accept_confirmation():
            dialog=page.locator('#d1SharedConfirm');dialog.wait_for();assert dialog.get_attribute('data-popup-kind')=='confirm';dialog.locator('button.btn-green').click()
        def load_original():
            page.get_by_text('詳細設定・原本の変更・入力位置の補正',exact=True).click()
            page.locator('input[type=file]').set_input_files({'name':'fixture.xlsx','mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':original_fixture});page.get_by_role('button',name='承認済み情報・原本を読み込む').click();page.get_by_text('承認済み 1組。',exact=False).wait_for()
        load_original();page.get_by_role('button',name='選択した原本を保存').click();page.locator('#d1SharedConfirm').get_by_role('button',name='キャンセル').click();assert call_api('document-read',{'mode':'original-list','tournamentId':'cup1'})['data']['originals']==[];page.get_by_role('button',name='選択した原本を保存').click();accept_confirmation();page.get_by_text('Excel原本を保存しました。',exact=True).wait_for();assert base64.b64decode(call_api('document-read',{'mode':'original','tournamentId':'cup1','version':1})['data']['fileBase64'])==original_fixture;page.get_by_role('button',name='＋ 入力項目追加').click();page.locator('fieldset input[type=text]').fill('B1');page.get_by_role('button',name='入力先・不足項目を確認').click();page.get_by_role('button',name='共有設定に保存').click();accept_confirmation();page.get_by_text('共有設定を保存しました。',exact=False).wait_for();page.get_by_role('button',name='提出用ファイルを保存').click();accept_confirmation();page.get_by_text('提出用ファイルを保存しました。',exact=False).wait_for();page.get_by_role('button',name='第1版をダウンロード').wait_for()
        with page.expect_download() as info:page.get_by_role('button',name='第1版をダウンロード').click()
        saved=Path(info.value.path()).read_bytes();verify(original_fixture,saved,[('xl/worksheets/sheet1.xml','B1','架空花子')]);assert saved==base64.b64decode(call_api('document-read',{'mode':'copy','tournamentId':'cup1','version':1})['data']['fileBase64'])
        page.get_by_role('button',name='第1版を提出済みとして記録').click();accept_confirmation();page.get_by_text('最新の提出記録：第1版',exact=True).wait_for();listing=call_api('document-read',{'mode':'list','tournamentId':'cup1'})['data'];assert listing['latestSubmittedVersion']==1 and listing['copies'][0]['originalVersion']==1 and listing['copies'][0]['comparison']=='current'
        page.get_by_text('第1版の提出記録を訂正',exact=True).click();page.get_by_role('button',name='提出記録を訂正',exact=True).click();page.get_by_text('訂正理由を入力してください。',exact=True).wait_for();page.get_by_label('訂正理由').fill('提出版を誤って記録');page.get_by_role('button',name='提出記録を訂正',exact=True).click();accept_confirmation();page.get_by_text('提出記録を訂正しました。',exact=True).wait_for();page.get_by_text('協会への提出記録なし',exact=True).wait_for();listing=call_api('document-read',{'mode':'list','tournamentId':'cup1'})['data'];assert listing['latestSubmittedVersion']==0 and listing['submissionRevision']==2 and listing['copies'][0]['correctionReason']=='提出版を誤って記録';page.get_by_text('提出・訂正履歴',exact=True).click();page.get_by_text('第1版 ／ 訂正：提出版を誤って記録',exact=False).wait_for();assert saved==base64.b64decode(call_api('document-read',{'mode':'copy','tournamentId':'cup1','version':1})['data']['fileBase64']);page.get_by_role('button',name='第1版を提出済みとして記録').click();accept_confirmation();page.get_by_text('最新の提出記録：第1版',exact=True).wait_for();assert call_api('document-read',{'mode':'list','tournamentId':'cup1'})['data']['submissionRevision']==3;print('PASS browser: reason required, correction preserves original copy, audit history and re-record')
        page.get_by_role('button',name='✕ 閉じる',exact=True).click();page.evaluate('mount()');page.get_by_role('button',name='承認済み情報・原本を読み込む').click();page.get_by_text('保存した入力設定を読み込みました。',exact=False).wait_for();assert page.locator('fieldset input[type=text]').input_value()=='B1';assert page.get_by_role('button',name='提出用ファイルを保存').is_disabled();print('PASS real browser + SQLite fixture: saved original reuse, exact archived XLSX retrieval, manual submission record, shared settings roundtrip and fresh preview required')
        # Public guidance archive is deliberately a separate panel and uses the same admin-only API.
        page.get_by_role('button',name='✕ 閉じる',exact=True).click()
        guidance_source=(ROOT/'d1-staging/app-native/d1-tournament-entry-documents.js').read_text()
        page.evaluate("""async source=>{const u=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));const m=await import(u);URL.revokeObjectURL(u);const call=async(route,body)=>{const r=await archiveApi(route,body);if(!r.ok)throw Object.assign(Error(r.code),{code:r.code});return r.data};m.openEntryGuidanceArchive({parent:document.querySelector('main'),tournament:{tournamentId:'cup1',name:'架空大会',eventDate:'2027-01-10'},call,save:async(body,after)=>{await call('document-save',{...body,operationId:'entry-'+crypto.randomUUID()});await after()}})}""",guidance_source)
        page.get_by_text('保存済みの要項PDFはありません。',exact=True).wait_for();pdf=b'%PDF-1.7\n'+b'A'*(1048576-16)+b'\n%%EOF\n';assert len(pdf)==1048576;page.get_by_label('要項PDF（1MB以下）').set_input_files({'name':'over.pdf','mimeType':'application/pdf','buffer':pdf+b' '});page.get_by_role('button',name='要項PDFを保存').click();page.get_by_text('1MB以下の要項PDFを選択してください。',exact=True).wait_for();assert call_api('document-read',{'mode':'guidance-original-list','tournamentId':'cup1'})['data']['originals']==[];page.get_by_label('要項PDF（1MB以下）').set_input_files({'name':'guidance.pdf','mimeType':'application/pdf','buffer':pdf});page.get_by_role('button',name='要項PDFを保存').click();accept_confirmation();page.get_by_text('要項PDFを保存しました。',exact=True).wait_for()
        with page.expect_download() as info:page.get_by_role('button',name='PDF第1版をダウンロード').click()
        assert Path(info.value.path()).read_bytes()==pdf;assert base64.b64decode(call_api('document-read',{'mode':'guidance-original','tournamentId':'cup1','version':1})['data']['fileBase64'])==pdf;print('PASS browser: PDF archive save, list and exact download')
    finally:
        proc.stdin.close();proc.wait(timeout=10)
    # Mount candidate extraction UI separately: no automatic form or DB writes.
    page.set_content('<main><input id="name"><input id="date" type="date"><input id="venue"><input id="deadline" type="date"><input id="local" value="preserve"><div id="guide"></div></main>')
    doc_source=(ROOT/'d1-staging/app-native/d1-tournament-entry-documents.js').read_text()
    page.evaluate("""async source=>{const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));const m=await import(url);URL.revokeObjectURL(url);m.mountEntryGuidance(document.querySelector('#guide'),{name:document.querySelector('#name'),eventDate:document.querySelector('#date'),venue:document.querySelector('#venue'),associationDeadline:document.querySelector('#deadline')})}""",doc_source)
    manual=page.get_by_text('要項PDFの手動選択・原文確認',exact=True);
    if not manual.locator('..').evaluate('(d)=>d.open'):manual.click()
    page.get_by_text('原文確認・文字の貼り付け').click();page.locator('textarea').fill('【大会名称】 架空大会\n【日程】 2026年12月20日\n【会場】 架空体育館\n【申込期間】 2023年12月1日～12月10日');page.get_by_role('button',name='文字から候補を抽出').click();assert page.locator('#date').input_value()=='';assert page.locator('#deadline').input_value()=='';page.get_by_text('開催年と申込期間の年が一致しません。',exact=False).wait_for();page.get_by_role('button',name='この候補を入力').nth(1).click();assert page.locator('#date').input_value()=='2026-12-20';assert page.locator('#local').input_value()=='preserve';print('PASS guidance review UI: explicit candidate apply, no inferred deadline or local recruitment change')
    browser.close()
