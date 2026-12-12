"""Render existing Sky art with V13 geometry, no network or real LINE writes."""
from pathlib import Path
import json, subprocess, sys, hashlib, io
from playwright.sync_api import sync_playwright
from PIL import Image
root=Path(__file__).resolve().parents[1]
# Exercise actual renderer and definitions; group all 24 variants by the six visual tabs.
script="""import {tabbedTiles,tabbedImageKey} from './d1-staging/app-native/rich-menu-tabs.mjs';import {createRequire} from 'node:module';const require=createRequire(import.meta.url);const {skyMenuHtml}=require('./scripts/sky-premium-art.cjs');const full='1234567890-Abcd1234',tall='1234567890-Efgh5678',out={};for(const version of [13,14,15])for(const [key,tiles] of Object.entries(tabbedTiles(full,tall,version))){const group=version+'-'+tabbedImageKey(key),html=skyMenuHtml(tiles);if(out[group]&&out[group].html!==html)throw Error('image group mismatch');out[group]={html,tiles};}console.log(JSON.stringify(out));"""
groups=json.loads(subprocess.check_output(['node','--input-type=module','-e',script],cwd=root,text=True));assert len(groups)==18
folder=Path(sys.argv[1]) if len(sys.argv)>1 else None
if folder:folder.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page(viewport={'width':1200,'height':810},device_scale_factor=1);page.route('**/*',lambda route:route.abort())
    for name,g in groups.items():
        page.set_content(g['html']);page.evaluate('document.fonts.ready');assert page.locator('.entry-band').count()==int(not name.startswith('14-'));assert page.get_by_text('大会管理',exact=True).count()==int(name.startswith(('14-','15-')) and name.endswith('-admin'))
        if not name.startswith('14-'):
            band=page.locator('.entry-band');assert band.bounding_box()=={'x':0,'y':150,'width':1200,'height':120}
            assert band.locator('.label').inner_text()=='大会エントリー'
            assert band.locator('.panel').evaluate('(e)=>getComputedStyle(e).flexDirection')=='row'
        # No label or art extends beyond its panel, even with the actual Japanese font.
        failures=page.locator('.tile').evaluate_all('''nodes=>nodes.flatMap(n=>{const p=n.querySelector('.panel').getBoundingClientRect();return [...n.querySelectorAll('.label,.art')].filter(e=>{const r=e.getBoundingClientRect();return r.x<p.x||r.y<p.y||r.right>p.right||r.bottom>p.bottom}).map(e=>({label:n.innerText,rect:e.getBoundingClientRect().toJSON()}))})''');assert not failures,(name,failures)
        data=page.screenshot();im=Image.open(io.BytesIO(data));assert im.size==(1200,810) and len(data)<1000000,(name,len(data))
        if folder:(folder/(name+'.png')).write_bytes(data)
        print(name,len(data),hashlib.sha256(data).hexdigest())
    browser.close()
print('PASS: 18 real Sky V13/V14/V15 images, 72 variants, complete horizontal band and no clipped labels/art, PNG dimensions and limits')
