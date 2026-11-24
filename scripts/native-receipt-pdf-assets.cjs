'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const VERSION='6.5.438',PREFIX='receipt-pdf-'+VERSION+'/';
function loadPdfAssets(root=process.env.ZS_RECEIPT_PDF_DIST){
 if(!root||!fs.statSync(root).isDirectory())throw Error('PDF_DIST_MISSING');
 const entries={};
 function add(rel){
  const p=path.join(root,rel);if(!fs.statSync(p).isFile())throw Error('PDF_ASSET_MISSING');
  const bytes=fs.readFileSync(p),ext=path.extname(rel);
  if(ext==='.mjs'||ext==='.js'||/LICENSE/.test(rel))entries[PREFIX+rel]=bytes.toString('utf8');
  else{const type=ext==='.wasm'?'application/wasm':ext==='.ttf'?'font/ttf':ext==='.otf'?'font/otf':'application/octet-stream';entries[PREFIX+rel]={type,base64:bytes.toString('base64')};}
 }
 for(const f of ['build/pdf.mjs','build/pdf.worker.mjs','LICENSE'])add(f);
 if(!entries[PREFIX+'build/pdf.mjs'].includes(VERSION)||!entries[PREFIX+'build/pdf.worker.mjs'].includes(VERSION))throw Error('PDF_RELEASE_VERSION');
 for(const dir of ['cmaps','standard_fonts','wasm','iccs']){
  const dirPath='web/'+dir,names=fs.readdirSync(path.join(root,dirPath));
  for(const name of names)if(/^[A-Za-z0-9_.-]+$/.test(name)&&(/\.(bcmap|pfb|ttf|otf|wasm|icc|icm|mjs|js)$/.test(name)||name.startsWith('LICENSE')))add(dirPath+'/'+name);
 }
 if(Object.keys(entries).length<100)throw Error('PDF_SUPPORT_ASSETS_MISSING');
 const size=zlib.gzipSync(JSON.stringify(entries)).length;
 if(size>2700000)throw Error('PDF_ASSET_BUDGET');
 return entries;
}
module.exports={loadPdfAssets,VERSION,PREFIX};
