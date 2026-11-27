/* Original procedural vector art; only fixed allowlisted art keys are accepted.
 * No member-provided markup, URL, photo, or text is embedded in SVG. */
(function(){
 'use strict';
 const colors=[['#146b8c','#b9ecf5'],['#386b45','#c7efbb'],['#a75435','#ffe4ba'],['#6a4a9e','#e6d9ff'],['#b13a64','#ffd6e3'],['#365c9e','#dbeafe'],['#976a19','#fef3c7'],['#385f68','#d1fae5']];
 const shuttle='<path d="M44 65Q38 77 48 83Q57 90 65 77L68 69Z" fill="#f7d9a5" stroke="#26364a" stroke-width="3"/><path d="M45 66L23 31 39 36 44 24 57 35 67 27 74 43 85 39 68 70Z" fill="#fffdf5" stroke="#26364a" stroke-width="3" stroke-linejoin="round"/><path d="M37 39L53 68M48 34L59 69M63 37L64 70" stroke="#a8bccc" stroke-width="2"/>';
 const racket='<ellipse cx="51" cy="37" rx="24" ry="29" fill="#f4f8fa" stroke="#26364a" stroke-width="5"/><path d="M31 22H71M28 32H74M28 43H74M34 53H68M42 10V64M52 8V66M62 13V62" stroke="#9baec1" stroke-width="2"/><path d="M51 66V89" stroke="#26364a" stroke-width="7" stroke-linecap="round"/><path d="M51 85V103" stroke="#54738c" stroke-width="11" stroke-linecap="round"/>';
 const court='<path d="M20 24H100L110 99H10Z" fill="#448b72" stroke="#fff" stroke-width="3"/><path d="M30 24L25 99M90 24L95 99M60 24V99M16 61H104M18 43H102M13 82H107" stroke="#fff" stroke-width="2"/><path d="M17 54H103V67H17Z" fill="#dde7ec" opacity=".7" stroke="#34495e" stroke-width="2"/>';
 const bag='<rect x="29" y="36" width="62" height="57" rx="14" fill="#d6e5f5" stroke="#26364a" stroke-width="4"/><path d="M45 37V26Q60 14 75 26V37M32 58H88M47 62H73V80H47Z" fill="none" stroke="#26364a" stroke-width="4"/>';
 const bottle='<rect x="44" y="13" width="32" height="18" rx="5" fill="#385c88"/><rect x="33" y="30" width="54" height="74" rx="16" fill="#d8f6ff" stroke="#385c88" stroke-width="4"/><path d="M35 66H85M60 49L51 66H61L58 84 70 64H60Z" fill="#38bdf8" stroke="#38bdf8" stroke-width="2"/>';
 const shoe='<path d="M19 68Q31 66 39 43L59 47 70 66 92 71Q105 75 104 88H20Q10 83 19 68Z" fill="#fff" stroke="#26364a" stroke-width="4"/><path d="M42 52L62 58M37 60L68 67M20 88H104" stroke="#54738c" stroke-width="4"/>';
 const burst='<path d="M60 14L68 43 93 24 84 50 110 55 83 66 101 91 72 81 60 108 50 82 22 96 36 69 9 58 38 48 26 23 52 42Z" fill="#fff2ad" stroke="#b7791f" stroke-width="3" stroke-linejoin="round"/>';
 const mascot='<path d="M24 96Q30 76 42 73L78 73Q91 76 96 96" fill="#fcfcf6" stroke="#26364a" stroke-width="3"/><circle cx="60" cy="52" r="29" fill="#fff6df" stroke="#26364a" stroke-width="3"/><path d="M34 46Q40 15 60 22Q82 16 88 47Q73 41 60 33Q48 43 34 46Z" fill="#425776"/><circle cx="50" cy="54" r="3.5" fill="#26364a"/><circle cx="70" cy="54" r="3.5" fill="#26364a"/><path d="M52 66Q60 73 68 66" fill="none" stroke="#26364a" stroke-width="3" stroke-linecap="round"/><path d="M47 82L60 92 73 82" fill="none" stroke="#385c88" stroke-width="4"/>';
 const motifs=[shuttle,racket,shoe,bag,court,bottle,burst,mascot];
 function vectorSource(key){
  const m=/^(N|R|S)-(\d{2})$/.exec(key||''),sample=/^S(\d{2})$/.exec(key||'');let family,index;
  if(key==='LR-ART-INITIAL'){family='LR';index=0;}
  else if(m&&m[1]!=='S'){family=m[1];index=Number(m[2])-1;if(index<0||index>=(family==='N'?24:12))return null;}
  else if(sample){family='S';index=Number(sample[1])-1;if(index<0||index>=24)return null;}else return null;
  const [dark,light]=colors[index%colors.length],bg=family==='LR'?'#56348c':dark,border=family==='R'?'#d7ecff':family==='LR'?'#f3d37a':'#f3f7fa';
  const figure=family==='LR'?mascot+ '<g transform="translate(54 49) scale(.47) rotate(20 51 55)">'+racket+'</g>':family==='S'?mascot:motifs[(index+(family==='R'?6:0))%motifs.length];
  const spark=family==='R'||family==='LR'?'<path d="M15 21L20 29 28 33 20 37 15 45 11 37 3 33 11 29Z M99 8L103 15 110 19 103 23 99 31 95 23 88 19 95 15Z" fill="#fff3a4"/>':'';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="13" fill="'+bg+'"/><rect x="5" y="5" width="110" height="110" rx="10" fill="'+light+'" stroke="'+border+'" stroke-width="3"/><path d="M8 92L111 16M9 112L114 37" stroke="'+bg+'" stroke-width="12" opacity=".13"/><circle cx="60" cy="60" r="47" fill="#fff" opacity=".48"/>'+spark+'<g transform="translate(0 3)">'+figure+'</g><rect x="7" y="101" width="106" height="12" rx="5" fill="'+bg+'"/><text x="60" y="110" font-size="8" font-family="sans-serif" text-anchor="middle" font-weight="bold" fill="#fff">'+(family==='LR'?'ZENRYOKU':family+' '+String(index+1).padStart(2,'0'))+'</text></svg>';
  return 'data:image/svg+xml,'+encodeURIComponent(svg);
 }
 function source(key){if(/^NR2-(?:N-(?:0[1-9]|[1-4][0-9]|50)|R-(?:0[1-9]|[12][0-9]|30))$/.test(key||''))return '/d1-app/liff/smash-nr-v2-'+key.slice(4)+'.webp';if(/^S-[a-f0-9]{16}$/.test(key||''))return '/d1-app/liff/smash-sample-managed-'+key+'.jpg';if(/^S(?:0[1-9]|1[0-9]|2[0-4])$/.test(key||''))return '/d1-app/liff/smash-sample-v1-'+key+'.webp';return vectorSource(key);}
 function image(key){const src=source(key);if(!src)return null;const img=document.createElement('img');img.alt='';img.decoding='async';if(src.startsWith('/d1-app/liff/smash-nr-v2-'))img.loading='lazy';if(src.startsWith('/d1-app/liff/smash-sample-v1-')){img.loading='lazy';img.addEventListener?.('error',()=>{img.src=vectorSource(key);},{once:true});}img.src=src;return img;}
 window.SMD1MySmashArt=Object.freeze({source,image});
})();
