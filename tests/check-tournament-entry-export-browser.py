"""Browser regression for ZIP/XML input-cell preservation. Optional original
workbook paths are read only; no workbook or personal information is committed.
"""
import base64, io, json, sys, zipfile, xml.etree.ElementTree as ET
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
SOURCE=(ROOT/'d1-staging/app-native/d1-tournament-entry-export.js').read_text()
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
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=browser.new_page(viewport={'width':390,'height':844});page.set_content('<main></main>')
    page.evaluate('''async source=>{const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));window.xlsx=await import(url);URL.revokeObjectURL(url)}''',SOURCE)
    def run(raw,snapshot,maps,extra=False):
        return page.evaluate('''async ({raw,snapshot,maps,extra})=>{const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));const t=await xlsx.openTemplate(bytes);const plan=xlsx.planExport(t,snapshot,maps);if(plan.errors.length)throw Error(plan.errors.join(' / '));if(extra){for(const cell of ['A1','C1','E1','Z1'])if(!xlsx.planExport(t,snapshot,[{...maps[0],cell}]).errors.length)throw Error('protected cell accepted '+cell);if(!xlsx.planExport(t,snapshot,[...maps,maps[0]]).errors.length)throw Error('duplicate accepted');if(!xlsx.planExport(t,snapshot,[]).errors.length)throw Error('omission accepted');}const data=await xlsx.createSubmission(t,snapshot,maps);const again=await xlsx.createSubmission(t,snapshot,maps);if(data.length!==again.length||data.some((v,i)=>v!==again[i]))throw Error('nondeterministic');return {base64:btoa(String.fromCharCode(...data)),summary:xlsx.templateSummary(t).map(s=>[s.name,s.blankCount]),writes:plan.writes}}''',{'raw':base64.b64encode(raw).decode(),'snapshot':snapshot,'maps':maps,'extra':extra})
    raw=synthetic();snap={'applications':[app('a','単',1),app('b','別',1)]};maps=[m('入力','B1','単',1),m('別種目','A1','別',1)]
    result=run(raw,snap,maps,True);verify(raw,base64.b64decode(result['base64']),[('xl/worksheets/sheet1.xml','B1','=架空式'),('xl/worksheets/sheet2.xml','A1','=架空式')]);print('PASS synthetic: formula injection is literal, protection/collision/coverage, XML and ZIP preservation')
    # Optional authentic templates with fictional values only.
    if len(sys.argv)>1:
        raw=Path(sys.argv[1]).read_bytes();snap={'applications':[app('a','トリダブ',3),app('b','トリダブ',3)]};maps=[m('トリダブ大会2026',f'F{17+i}','トリダブ',i+1,3,6) for i in range(3)]
        result=run(raw,snap,maps);verify(raw,base64.b64decode(result['base64']),[('xl/worksheets/sheet1.xml',w['ref'],w['value']) for w in result['writes']]);print('PASS authentic 3-row/entry template: 6 fictional names, all non-target XML and parts retained')
    if len(sys.argv)>2:
        raw=Path(sys.argv[2]).read_bytes();snap={'applications':[app('a','ダブルス',2),app('b','トリダブ',3),app('c','学生',1)]};maps=[m('申込用紙MSLD・TD-AM一般',f'B{24+i}','ダブルス',i+1,2) for i in range(2)]+[m('申込用紙MSLD・TD-AM一般',f'I{24+i}','トリダブ',i+1,3) for i in range(3)]+[m('申込用紙MSLD・TD-AM小中髙','B27','学生',1)]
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
    browser.close()
