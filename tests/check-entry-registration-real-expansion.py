"""Real-original expansion with fake applications; no write to the original or live API."""
import base64, io, os, sys, zipfile, xml.etree.ElementTree as ET
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
source=(root/'d1-staging/app-native/d1-tournament-entry-export.js').read_text()
original=Path(sys.argv[1]).read_bytes()
scenarios=[{'LD':0,'TD-AM':0,'MS':0},{'LD':1,'TD-AM':1,'MS':1},{'LD':3,'TD-AM':3,'MS':3},{'LD':6,'TD-AM':4,'MS':12},{'LD':7,'TD-AM':4,'MS':12},{'LD':6,'TD-AM':6,'MS':12},{'LD':8,'TD-AM':5,'MS':13},{'LD':6,'TD-AM':4,'MS':15}]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox']);page=browser.new_page();page.route('**/*',lambda r:r.abort())
    outputs=page.evaluate('''async ({source,raw,scenarios})=>{
      const u=URL.createObjectURL(new Blob([source],{type:'text/javascript'})),m=await import(u);URL.revokeObjectURL(u);
      const t=await m.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0))),categories=[{id:'LD',name:'女子ダブルス',playerCount:2},{id:'TD-AM',name:'男子トリダブ',playerCount:3},{id:'MS',name:'男子シングルス',playerCount:1}];
      const identity=m.templateIdentity(t),old=m.inspectEntryRegistrationLayout(t,categories),outputs=[];
      for(const counts of scenarios){
        const result=await m.expandEntryRegistrationTemplate(t,categories,counts),apps=categories.flatMap(c=>Array.from({length:counts[c.id]},(_,i)=>({applicationId:c.id+i,categoryId:c.id,category:c.name,rank:'3部',teamFields:{trio:'架空'+(i+1)},players:Array.from({length:c.playerCount},(_,j)=>({slot:j+1,name:'架空'+c.id+i+j,age:30+j,fields:{note:'架空備考',...(c.playerCount===3?{'entry-tka-role':['A','T','K'][j]}:{})}}))}))),snapshot={applications:apps};
        const mappings=result.layout.regions.filter(r=>counts[r.categoryId]).flatMap(r=>r.fields.flatMap(f=>f.positions.map(p=>({sheet:r.sheet,cell:p.cell,categoryId:r.categoryId,source:f.key==='rank'?'entry|rank':f.key==='teamName'?'team|trio':f.key==='note'?(p.role?'role-field|'+p.role:'field|'+(p.offset+1))+'|note':(p.role?'role|'+p.role:'player|'+(p.offset+1))+'|'+f.key,step:r.step,capacity:result.capacities[r.categoryId],required:true}))));
        if(!apps.length){if(result.expanded||result.template!==t)throw Error('zero modified');outputs.push({counts,expanded:false,writes:[]});continue;}
        const plan=m.planExport(result.template,snapshot,mappings);if(plan.errors.length)throw Error(plan.errors.join(' / '));
        if(plan.writes.length!==counts.LD*7+counts['TD-AM']*10+counts.MS*4)throw Error('write count');
        const bytes=await m.createSubmission(result.template,snapshot,mappings);outputs.push({counts,expanded:result.expanded,capacities:result.capacities,writes:plan.writes,base64:btoa(String.fromCharCode(...bytes))});
      }
      if(identity!==m.templateIdentity(t)||JSON.stringify(old)!==JSON.stringify(m.inspectEntryRegistrationLayout(t,categories)))throw Error('original mutated');
      // Mutated in-memory structures are not substitutes for original bytes.
      // Formula in any worksheet must refuse an expansion rather than shifting references.
      const sheet=[...t.sheets.values()][0],c=sheet.doc.createElementNS('http://schemas.openxmlformats.org/spreadsheetml/2006/main','f');sheet.doc.documentElement.append(c);
      try{await m.expandEntryRegistrationTemplate(t,categories,scenarios[4]);throw Error('unsafe expansion accepted');}catch(e){if(!e.message.includes('数式'))throw e;}finally{c.remove();}
      return outputs;
    }''',{'source':source,'raw':base64.b64encode(original).decode(),'scenarios':scenarios})
    browser.close()
ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
# Every unchanged ZIP entry and each original cell/style/merge/footer mapping.
regions={'LD':(1,6,2,6),'TD-AM':(7,13,3,4),'MS':(14,17,1,12)}
def addr(ref):
    col=0
    for c in ref:
        if c.isdigit():break
        col=col*26+ord(c)-64
    return col,int(''.join(c for c in ref if c.isdigit()))
def shift(ref,delta):return ''.join(c for c in ref if c.isalpha())+str(addr(ref)[1]+delta)
def cells(doc):return {c.get('r'):c for c in doc.findall('.//s:c',ns)}
with zipfile.ZipFile(io.BytesIO(original)) as a:
    old=ET.fromstring(a.read('xl/worksheets/sheet2.xml'));before=cells(old)
    oldmerges={m.get('ref') for m in old.findall('.//s:mergeCell',ns)}
    for o in outputs:
        if not o['writes']:continue
        growth={k:max(0,o['counts'][k]-v[3])*v[2] for k,v in regions.items()};extra=max(growth.values())
        assert o['expanded']==bool(extra)
        with zipfile.ZipFile(io.BytesIO(base64.b64decode(o['base64']))) as b:
            assert b.testzip() is None and a.namelist()==b.namelist()
            assert [n for n in a.namelist() if a.read(n)!=b.read(n)]==['xl/worksheets/sheet2.xml']
            new=ET.fromstring(b.read('xl/worksheets/sheet2.xml'));after=cells(new);writes={w['ref']:w['value'] for w in o['writes']}
            def offset(col,row):
                if row<24:return 0
                if row>35:return extra
                for k,(lo,hi,step,cap) in regions.items():
                    if lo<=col<=hi:return growth[k] if row>=36-step else 0
                raise AssertionError('unknown region')
            expected={shift(ref,offset(*addr(ref))):c for ref,c in before.items()}
            for k,(lo,hi,step,cap) in regions.items():
                for d in range(growth[k]):
                    src=36-2*step+d%step;dest=36-step+d
                    for ref,c in before.items():
                        col,row=addr(ref)
                        if lo<=col<=hi and row==src:expected[shift(ref,dest-src)]=c
            assert expected.keys()==after.keys()
            for ref,c in expected.items():
                target=after[ref];assert target.get('s')==c.get('s'),ref
                if ref in writes:
                    v=target.find('s:v',ns) if isinstance(writes[ref],int) else target.find('s:is/s:t',ns)
                    assert v.text==str(writes[ref]),ref
                else:
                    normalized=ET.fromstring(ET.tostring(target));normalized.set('r',c.get('r'));assert ET.tostring(normalized)==ET.tostring(c),ref
            expectedmerges=set()
            for m in oldmerges:
                x,y=m.split(':');col,row=addr(x);_,end=addr(y);off=offset(col,row);expectedmerges.add(shift(x,off)+':'+shift(y,off))
                if 24<=row<=35:
                    for k,(lo,hi,step,cap) in regions.items():
                        if lo<=col<=hi and row>=36-2*step and end<36-step:
                            for d in range(0,growth[k],step):expectedmerges.add(shift(x,step+d)+':'+shift(y,step+d))
            assert expectedmerges=={m.get('ref') for m in new.findall('.//s:mergeCell',ns)}
            for tag in ['cols','pageMargins','pageSetup','headerFooter','sheetFormatPr','sheetViews']:
                assert ET.tostring(old.find('s:'+tag,ns))==ET.tostring(new.find('s:'+tag,ns)),tag
            oldrows={int(r.get('r')):r.attrib for r in old.findall('.//s:row',ns)};newrows={int(r.get('r')):r.attrib for r in new.findall('.//s:row',ns)}
            for row,attrs in oldrows.items():
                to=row+extra if row>35 else row;assert newrows[to]=={**attrs,'r':str(to)}
            assert new.find('s:dimension',ns).get('ref')=='A1:Q'+str(36+extra)
        print('PASS',o['counts'],'writes',len(o['writes']),'growth',growth,'footer row',36+extra)
print('PASS zero/one/multiple/exact/independent/simultaneous expansion, formula refusal, original/last-border/merge/row/print/ZIP preservation')
