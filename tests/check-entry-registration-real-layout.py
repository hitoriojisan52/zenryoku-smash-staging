"""Read-only browser analysis of supplied association XLSX and synthetic answers.
The supplied original is never written or committed; use the owner-provided file.
"""
import base64, json, sys, os, io, zipfile, xml.etree.ElementTree as ET
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
source=(root/'d1-staging/app-native/d1-tournament-entry-export.js').read_text()
original=Path(sys.argv[1]).read_bytes()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox']);page=browser.new_page();page.route('**/*',lambda r:r.abort())
    output=page.evaluate('''async ({source,raw})=>{
      const u=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));const m=await import(u);URL.revokeObjectURL(u);
      const t=await m.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0))),categories=[{id:'LD',name:'女子ダブルス',playerCount:2},{id:'TD-AM',name:'男子トリダブ',playerCount:3},{id:'MS',name:'男子シングルス',playerCount:1}];
      const inspect=(template=t)=>m.inspectEntryRegistrationLayout(template,categories),result=inspect();
      const fail=(condition,msg)=>{if(!condition)throw Error(msg)};
      // Refuse an obvious student-only fallback and ambiguous adult layouts.
      const adult=[...t.sheets.values()].find(s=>s.name.endsWith('一般'));
      fail(inspect({sheets:new Map([...t.sheets].filter(([,s])=>s!==adult))}).regions.length===0,'student-only fallback');
      fail(inspect({sheets:new Map([...t.sheets,['duplicate',{...adult,name:'別一般'}]])}).regions.length===0,'ambiguous adult regions');
      // Occupied or formula first input cell cannot be proposed as blank.
      const bad={...adult,cells:new Map(adult.cells)};bad.cells.set('I24',{...bad.cells.get('I24'),kind:'formula',text:'数式'});
      const unsafe=inspect({sheets:new Map([[bad.name,bad]])}).regions.find(r=>r.categoryId==='TD-AM');fail(unsafe.capacity===0&&!unsafe.fields.some(f=>f.key==='name'),'unsafe formula target');
      // No real participant data; verify the existing export planner accepts all
      // suggested positions within original capacity after an explicit mapping.
      const apps=categories.flatMap(c=>Array.from({length:3},(_,i)=>({applicationId:c.id+i,categoryId:c.id,category:c.name,rank:'3部',teamFields:{trio:'架空'+(i+1)},players:Array.from({length:c.playerCount},(_,j)=>({slot:j+1,name:'架空'+c.id+i+j,age:30+j,fields:{note:'架空備考',...(c.playerCount===3?{'entry-tka-role':['A','T','K'][j]}:{})}}))})));
      const maps=result.regions.flatMap(r=>r.fields.flatMap(f=>f.positions.map(p=>({sheet:r.sheet,cell:p.cell,categoryId:r.categoryId,source:f.key==='rank'?'entry|rank':f.key==='teamName'?'team|trio':f.key==='note'?(p.role?'role-field|'+p.role:'field|'+(p.offset+1))+'|note':(p.role?'role|'+p.role:'player|'+(p.offset+1))+'|'+f.key,step:r.step,capacity:r.capacity,required:true}))));
      const snapshot={applications:apps},plan=m.planExport(t,snapshot,maps);fail(!plan.errors.length,plan.errors.join(' / '));fail(plan.writes.length===63,'missing or extra writes');fail(plan.writes.find(x=>x.ref==='I24')?.value==='架空TD-AM01','wrong T role');
      const exported=await m.createSubmission(t,snapshot,maps);const bytes=exported instanceof Uint8Array?exported:new Uint8Array(exported);return {result,writes:plan.writes,base64:btoa(String.fromCharCode(...bytes))};
    }''',{'source':source,'raw':base64.b64encode(original).decode()})
    result=output['result']
    regions={r['categoryId']:r for r in result['regions']}
    assert {k:r['capacity'] for k,r in regions.items()}=={'LD':6,'TD-AM':4,'MS':12}
    assert all(r['sheet'].endswith('一般') and r['requiresConfirmation'] and not r['issues'] for r in regions.values())
    expected={'LD':{'rank':['A24'],'name':['B24','B25'],'age':['E24','E25'],'note':['F24','F25']},'TD-AM':{'teamName':['G24'],'name':['I24','I25','I26'],'age':['L24','L25','L26'],'note':['M24','M25','M26']},'MS':{'rank':['N24'],'name':['O24'],'age':['P24'],'note':['Q24']}}
    for k,r in regions.items():assert {f['key']:[x['cell'] for x in f['positions']] for f in r['fields']}==expected[k]
    assert [x['role'] for f in regions['TD-AM']['fields'] if f['key']=='name' for x in f['positions']]==['T','K','A']
    assert [c['header'] for c in result['common']]==['A3','A5','G5']
    print('common',[(c['key'],c['preferred'],c['reason']) for c in result['common']])
    assert [c['preferred'] for c in result['common']]==['E3','D5','H5']
    assert all(c['preferred'] in c['candidates'] and c['requiresReview'] and '推定' in c['reason'] for c in result['common'])
    browser.close()
# Compare exact original ZIP entries and worksheet structure, allowing only the
# explicitly approved value nodes. No actual output is saved to the filesystem.
ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(io.BytesIO(original)) as a,zipfile.ZipFile(io.BytesIO(base64.b64decode(output['base64']))) as b:
    assert b.testzip() is None and a.namelist()==b.namelist()
    assert [n for n in a.namelist() if a.read(n)!=b.read(n)]==['xl/worksheets/sheet2.xml']
    old=ET.fromstring(a.read('xl/worksheets/sheet2.xml'));new=ET.fromstring(b.read('xl/worksheets/sheet2.xml'))
    before={c.get('r'):c for c in old.findall('.//s:c',ns)};after={c.get('r'):c for c in new.findall('.//s:c',ns)}
    assert before.keys()==after.keys();writes={w['ref']:w['value'] for w in output['writes']}
    for ref,c in before.items():
        d=after[ref]
        if ref not in writes:assert ET.tostring(c)==ET.tostring(d),ref;continue
        assert c.get('s')==d.get('s') and c.find('s:f',ns) is None
        v=d.find('s:v',ns) if isinstance(writes[ref],int) else d.find('s:is/s:t',ns)
        assert v.text==str(writes[ref]);d.clear();d.attrib.update(c.attrib);d.text=c.text;d.tail=c.tail;d.extend(list(c))
    assert ET.tostring(old)==ET.tostring(new)
print('PASS original layout: 21 field positions, 3 common heading candidates, fixed roles and capacity; 63 synthetic writes, original structure and unrelated ZIP entries unchanged; student/ambiguity/formula refusal')
