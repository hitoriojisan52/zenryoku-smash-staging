#!/usr/bin/env python3
"""Pack Mannequiny by GDQuest, Luciano Munoz and contributors, CC BY 4.0.
https://creativecommons.org/licenses/by/4.0/
https://github.com/gdquest-demos/godot-3d-mannequin/tree/d48a4fdb49a3930f38cdbeb854cf5be3ae4b6b2a
Changes: quantized vertices, retained weights and 45 bind joints, coordinate
rotation, custom materials and motion. Club logo is separate.
"""
import base64, hashlib, json, math, pathlib, re, struct, sys, gzip
source=pathlib.Path(sys.argv[1]).read_bytes()
assert hashlib.sha1(b'blob '+str(len(source)).encode()+b'\0'+source).hexdigest()=='09030cadd8bdc8db42eb78aa9bd95017cef3a986'
size,typ=struct.unpack_from('<II',source,12);assert typ==0x4e4f534a
g=json.loads(source[20:20+size]);base=28+size
def accessor(i):
    a=g['accessors'][i];v=g['bufferViews'][a['bufferView']]
    code={5126:'f',5123:'H'}[a['componentType']]
    n={'SCALAR':1,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
    st=struct.Struct('<'+code*n);stride=v.get('byteStride',st.size)
    offset=base+v.get('byteOffset',0)+a.get('byteOffset',0)
    return [st.unpack_from(source,offset+k*stride) for k in range(a['count'])]
def inv_origin(m):
    a,b,c=m[0],m[4],m[8];d,e,f=m[1],m[5],m[9];h,i,j=m[2],m[6],m[10]
    det=a*(e*j-f*i)-b*(d*j-f*h)+c*(d*i-e*h)
    inv=((e*j-f*i,c*i-b*j,b*f-c*e),(f*h-d*j,a*j-c*h,c*d-a*f),(d*i-e*h,b*h-a*i,a*e-b*d))
    return [-sum(row[k]*m[12+k] for k in range(3))/det for row in inv]
def canon(v):return (-v[0],v[1],-v[2])
skin=g['skins'][0]
bones=[[g['nodes'][node]['name'],[round(v,6) for v in canon(inv_origin(m))]] for node,m in zip(skin['joints'],accessor(skin['inverseBindMatrices']))]
assert len(bones)==45 and len({b[0] for b in bones})==45
enc=lambda b:base64.b64encode(b).decode()
meshes=[]
for prim in g['meshes'][0]['primitives']:
    a=prim['attributes'];rows=zip(*(accessor(a[k]) for k in ('POSITION','NORMAL','JOINTS_0','WEIGHTS_0')))
    data=bytearray()
    for pos,norm,joints,weights in rows:
        assert all(0<=x<45 for x in joints)
        q=[round(x*16384) for x in canon(pos)]
        n=[max(-127,min(127,round(x*127))) for x in canon(norm)]
        total=sum(weights);assert total>0
        vals=[x*255/total for x in weights];w=[math.floor(x) for x in vals]
        for k in sorted(range(4),key=lambda k:vals[k]-w[k],reverse=True)[:255-sum(w)]:w[k]+=1
        assert sum(w)==255
        data.extend(struct.pack('<3h3bx4B4B2x',*q,*n,*joints,*w))
    idx=[x[0] for x in accessor(prim['indices'])]
    assert max(idx)<len(data)//20 and len(idx)%3==0
    meshes.append({'vertices':enc(data),'indices':enc(struct.pack('<'+'H'*len(idx),*idx)),'count':len(idx),'material':prim['material']})
root=pathlib.Path(__file__).resolve().parents[1]
court=root/'d1-staging/app-native/d1-my-smash-court.js'
src=court.read_text()
packed='/* A_RIG_DATA_BEGIN */ const RIG_DATA='+json.dumps({'bones':bones,'meshes':meshes},separators=(',',':'))+'; /* A_RIG_DATA_END */'
new,n=re.subn(r'/\* A_RIG_DATA_BEGIN \*/.*?/\* A_RIG_DATA_END \*/',lambda _:packed,src,flags=re.S);assert n==1
logo=(court.parent/'d1-my-smash-uniform-logo.js').read_text()
size=len(gzip.compress(new.encode(),mtime=0))+len(gzip.compress(logo.encode(),mtime=0));assert size<500*1024,size
court.write_text(new)
preview=root/'previews/my-smash-a-preview.html'
html=preview.read_text();start=html.index('<script>',html.index('</script>')+len('</script>'))+len('<script>');end=html.index('</script>',start)
html=html[:start]+new+html[end:]
if 'Mannequiny / CC BY 4.0' not in html:
    html=html.replace('</main>','<p><small>Model: Mannequiny / CC BY 4.0 — GDQuest, Luciano Munoz and contributors. Quantized and retargeted for this comparison. Original: gdquest-demos/godot-3d-mannequin. Club logo separately supplied.</small></p></main>')
html=html.replace("court.mode():'描画不可'","court.mode()+' / '+court.model():'描画不可'")
preview.write_text(html)
print('A rig packed:',len(bones),'bones,',sum(m['count']//3 for m in meshes),'triangles, gzip',size)
