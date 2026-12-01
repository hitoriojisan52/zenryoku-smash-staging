"""Wizard configuration and sample export against the supplied immutable original."""
import os, sys, base64, hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
original=Path(sys.argv[1]).read_bytes()
source=(root/'d1-staging/app-native/d1-tournament-entry-export.js').read_text()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844});page.route('**/*',lambda r:r.abort());page.set_content('<main id="editor"></main>')
    result=page.evaluate('''async ({source,raw})=>{
      const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'})),m=await import(url);URL.revokeObjectURL(url);
      const t=await m.openTemplate(Uint8Array.from(atob(raw),c=>c.charCodeAt(0))),field=(id,label,scope)=>({id,label,scope,type:'text',required:false,maxLength:80,choices:[]}),note=field('note','備考','player'),team=field('trio','トリオ名','team');
      const cs=[{id:'ld',name:'女子ダブルス',playerCount:2,ranks:['3部'],fields:[note]},{id:'td',name:'男子トリダブ',playerCount:3,ranks:[],fields:[team,note,{id:'entry-tka-role',label:'出場順（TKA）',scope:'player',type:'choice',required:true,maxLength:1,choices:['T','K','A']}]},{id:'ms',name:'男子シングルス',playerCount:1,ranks:['3部'],fields:[note]}];
      const candidate=m.registrationMappingCandidates(t,cs),rows=candidate.rows,common=candidate.layout.common.map(c=>({key:c.key,sheet:c.sheet,cell:c.preferred}));
      const assert=(b,msg)=>{if(!b)throw Error(msg)};
      assert(rows.length===21&&rows.every(r=>r.source),'incomplete candidates: '+JSON.stringify(rows.filter(r=>!r.source)));
      assert(!m.validateRegistrationMappings(t,cs,rows,common).length,m.validateRegistrationMappings(t,cs,rows,common).join(' / '));
      const editor=m.mountRegistrationMappingEditor(document.querySelector('#editor'),t,cs);window.editor=editor;
      assert(!editor.read().confirmed,'confirmation default');document.querySelector('input[type=checkbox]').click();assert(editor.read().confirmed,'confirmation failed');
      const tables=[...document.querySelectorAll('#editor .wizard-card .wizard-sheet table')];assert(tables.length>=3,'per-category previews absent');const grid=tables[0];assert(grid.querySelector('tr:nth-child(2) th').textContent==='22','unrelated instruction rows visible');assert(grid.textContent.includes('26')&&grid.textContent.includes('28'),'repeat rows missing');const cell=()=>document.querySelector('#editor .wizard-sheet button[aria-label$=\" B24\"]');assert(cell(),'direct mapping tap missing');cell().click();assert(document.querySelector('#editor [data-active=true]'),'active highlight missing');assert(document.querySelector('#editor [data-selectable=true]'),'target cells missing');cell().click();assert(!editor.read().confirmed,'correction confirmation not invalidated');
      document.querySelector('input[type=checkbox]').click();assert(editor.read().confirmed,'reconfirm failed');
      const bad=rows.map(r=>({...r}));bad[0].cell='B24';assert(m.validateRegistrationMappings(t,cs,bad,common).length,'overlap accepted');
      const wrong=rows.map(r=>({...r}));wrong[0].cell='A23';assert(m.validateRegistrationMappings(t,cs,wrong,common).length,'fixed cell accepted');
      const scenarios=[{ld:0,td:0,ms:0},{ld:1,td:1,ms:1},{ld:2,td:2,ms:2},{ld:6,td:4,ms:12},{ld:7,td:5,ms:13}];
      const results=[];for(const counts of scenarios){const r=await m.previewRegistrationExport(t,cs,rows,common,counts);results.push([r.count,r.writes.length,r.expanded]);if(r.count){assert(r.bytes.length>0,'missing sample');assert(r.writes.some(w=>w.ref==='E3'&&w.value==='架空クラブ'),'common missing');assert(r.writes.some(w=>w.ref==='I24'&&w.value==='架空選手1-2'),'TKA role order');const preview=document.createElement('div');await m.mountRegistrationResultPreview(preview,r.bytes,cs,t,editor.read());assert(preview.querySelector('table')&&preview.textContent.includes('架空選手'),'generated result preview missing');}}
      return results;
    }''',{'source':source,'raw':base64.b64encode(original).decode()})
    browser.close()
assert hashlib.sha256(Path(sys.argv[1]).read_bytes()).digest()==hashlib.sha256(original).digest()
print('PASS wizard mapping/preview:',result)
