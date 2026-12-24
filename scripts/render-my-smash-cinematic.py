"""Offline cinematic asset producer. Blender 4.x; no runtime dependencies.

Uses Mannequiny (GDQuest, Luciano Munoz and contributors, CC BY 4.0).
Original manually authored badminton keyframes from the existing motion source
are a starting point, not measured mocap. Inspect the proof before adoption.
"""
import argparse, ast, base64, json, math, os, re, sys
from pathlib import Path
import bpy
from mathutils import Vector, Matrix, Quaternion

# Only the vector/scalar subset used by the existing motion reference.
# Blender's bundled mathutils is sufficient; avoid external Python packages.
class NumpySubset:
    class linalg:
        norm=staticmethod(lambda x: Vector(x).length)
    array=staticmethod(lambda x,dtype=None: Vector(x))
    clip=staticmethod(lambda x,lo,hi: max(lo,min(hi,x)))
    dot=staticmethod(lambda x,y: Vector(x).dot(Vector(y)))
    linspace=staticmethod(lambda a,b,n: [a+(b-a)*i/(n-1) for i in range(n)])
np=NumpySubset()

ROOT=Path(__file__).resolve().parents[1]
P=argparse.ArgumentParser()
P.add_argument('--model',type=Path,required=True)
P.add_argument('--out',type=Path,required=True)
P.add_argument('--full',action='store_true')
P.add_argument('--clip',choices=['COMMON','N','R','SR','UR','LR'])
P.add_argument('--samples',type=int,default=16)
P.add_argument('--width',type=int,default=480)
args=P.parse_args(sys.argv[sys.argv.index('--')+1:])
args.out.mkdir(parents=True,exist_ok=True)

# Share the existing trajectory and pose definitions without importing the old
# rasterizer, its dependencies or its output side effects.
old=ast.parse((ROOT/'scripts/render-my-smash-movies.py').read_text())
wanted={'V','norm','ease','mix','ik','pose','common','branch','COMMON_END','READY_YAW','READY_HAND','READY_DIR','READY_EYE','READY_FOCUS','LENS0','RARE','FRAMES','FPS'}
nodes=[]
for n in old.body:
    if isinstance(n,ast.FunctionDef) and n.name in wanted: nodes.append(n)
    elif isinstance(n,ast.Assign) and all(isinstance(t,ast.Name) and t.id in wanted for t in n.targets): nodes.append(n)
# W,H,VW,VH,FPS are assigned on a single source line; use explicit constants.
ns={'np':np,'math':math,'FPS':30}
exec(compile(ast.Module(body=nodes,type_ignores=[]),'motion-reference','exec'),ns)
for n in ('common','branch','FRAMES','RARE'): assert n in ns,n
V=ns['V']; norm=ns['norm']; ease=ns['ease']; frames=ns['FRAMES']
def cv(v): return Vector((float(v[0]),-float(v[2]),float(v[1])))
def rgb(h):
    def lin(x): return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
    return tuple(lin(int(h[i:i+2],16)/255) for i in (0,2,4))+(1,)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.device='CPU';sc.cycles.samples=args.samples;sc.cycles.use_denoising=False # distro build has no OpenImageDenoiser
sc.cycles.use_adaptive_sampling=True;sc.cycles.adaptive_threshold=.08
sc.cycles.max_bounces=5;sc.cycles.diffuse_bounces=2;sc.cycles.glossy_bounces=3
sc.render.resolution_x=args.width;sc.render.resolution_y=int(args.width*1.5);sc.render.resolution_percentage=100;sc.render.fps=30
sc.render.image_settings.file_format='PNG'
sc.render.film_transparent=False
sc.world=bpy.data.worlds.new('Arena environment');sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=rgb('172b4c')
sc.world.node_tree.nodes['Background'].inputs[1].default_value=.15
try: sc.view_settings.view_transform='AgX'
except TypeError: pass
# Optical highlight bloom in the offline renderer, never a full-screen strobe.
sc.use_nodes=True
comp=sc.node_tree;comp.nodes.clear()
render_layers=comp.nodes.new('CompositorNodeRLayers')
glow=comp.nodes.new('CompositorNodeGlare');glow.glare_type='FOG_GLOW';glow.quality='HIGH';glow.threshold=1.35;glow.size=8
output=comp.nodes.new('CompositorNodeComposite')
comp.links.new(render_layers.outputs['Image'],glow.inputs['Image']);comp.links.new(glow.outputs['Image'],output.inputs['Image'])

def material(name,color,metal=0,rough=.38,em=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=rgb(color)
    bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough
    bs.inputs['Emission Color'].default_value=rgb(color);bs.inputs['Emission Strength'].default_value=em
    return m
navy=material('Uniform navy textile','112745',0,.48)
silver=material('Brushed satin silver','aeb8c9',.88,.23)
black=material('Dark graphite','17212e',.55,.38)
shoe=material('Court shoes','cddbe8',0,.48)
white=material('Court line / feather','e8f4fa',0,.36)
floor=material('Court vinyl','184941',.06,.37)
# Subtle surface texture through roughness, not noisy image maps.
nt=floor.node_tree;noise=nt.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=140;noise.inputs['Detail'].default_value=2
remap=nt.nodes.new('ShaderNodeMapRange');remap.inputs['To Min'].default_value=.29;remap.inputs['To Max'].default_value=.43
nt.links.new(noise.outputs['Fac'],remap.inputs['Value']);nt.links.new(remap.outputs['Result'],nt.nodes.get('Principled BSDF').inputs['Roughness'])
wall=material('Arena panels','101b31',.35,.32)
rail=material('Arena rails','3a5270',.65,.29)
lamp=material('Cool LED','a7d9ff',0,.25,3.5)
accent=material('Arena blue accent','2372c8',.1,.25,1.4)
colors={k:material(k+' energy',v,0,.25,3.4) for k,v in {'N':'d9f3ff','R':'49c9ff','SR':'b276ff','UR':'ffd16c','LR':'f3baff'}.items()}
rain=[material('Prism '+v,v,0,.23,4) for v in ['ff81ac','ffe083','a0ffdf','5cbaff','ac91ff']]
logo_path=args.out/'uniform-logo.png'
logo_source=(ROOT/'d1-staging/app-native/d1-my-smash-uniform-logo.js').read_text()
logo_path.write_bytes(base64.b64decode(re.search(r'data:image/png;base64,([A-Za-z0-9+/=]+)',logo_source).group(1)))
logo=bpy.data.images.load(str(logo_path));logo.pack()
shirt=navy.copy();shirt.name='Navy shirt with supplied back logo'
nt=shirt.node_tree;bs=nt.nodes.get('Principled BSDF');uv=nt.nodes.new('ShaderNodeUVMap');uv.uv_map='UniformBack'
tex=nt.nodes.new('ShaderNodeTexImage');tex.image=logo;tex.extension='CLIP'
mix=nt.nodes.new('ShaderNodeMixRGB');mix.inputs[1].default_value=rgb('112745')
nt.links.new(uv.outputs['UV'],tex.inputs['Vector']);nt.links.new(tex.outputs['Alpha'],mix.inputs[0]);nt.links.new(tex.outputs['Color'],mix.inputs[2]);nt.links.new(mix.outputs[0],bs.inputs['Base Color'])

def cube(name,c,s,m):
    bpy.ops.mesh.primitive_cube_add(size=1,location=c);o=bpy.context.object;o.name=name;o.dimensions=s
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(m);return o
def tube(name,a,b,r,m,vertices=12):
    a,b=Vector(a),Vector(b);d=b-a
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r,depth=max(d.length,.001),location=(a+b)/2)
    o=bpy.context.object;o.name=name;o.rotation_mode='QUATERNION';o.rotation_quaternion=d.to_track_quat('Z','Y');o.data.materials.append(m)
    for p in o.data.polygons:p.use_smooth=True
    return o
def curve(name,pts,r,m):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=2
    p=c.splines.new('POLY');p.points.add(len(pts)-1)
    for x,y in zip(p.points,pts):x.co=(*y,1)
    o=bpy.data.objects.new(name,c);sc.collection.objects.link(o);c.materials.append(m);return o
def sphere(name,c,r,m,scale=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=r,location=c);o=bpy.context.object;o.name=name;o.scale=scale;o.data.materials.append(m)
    for p in o.data.polygons:p.use_smooth=True
    return o
def light(name,c,target,energy,size,color):
    d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.shape='DISK';d.size=size;d.color=rgb(color)[:3]
    o=bpy.data.objects.new(name,d);sc.collection.objects.link(o);o.location=c;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def stage():
    cube('Arena foundation',(0,0,-.10),(14,20,.19),wall)
    cube('Court playing surface',(0,0,-.02),(6.1,13.4,.04),floor)
    for x in [-3.05,-2.59,0,2.59,3.05]:
        # Centre line only in the service area.
        if x==0:
            for y in [-4.35,4.35]:cube('Service divider',(0,y,.005),(.036,4.74,.008),white)
        else:cube('Sideline',(x,0,.005),(.036,13.4,.008),white)
    for y in [-6.7,-5.94,-1.98,1.98,5.94,6.7]:cube('Court marking',(0,y,.006),(6.1,.036,.008),white)
    for x in [-3.12,3.12]:tube('Net post',(x,0,0),(x,0,1.55),.041,rail)
    # Real net geometry rather than a flat image.
    for x in np.linspace(-3.1,3.1,55):curve('Net vertical',[(x,0,.79),(x,0,1.55)],.0025,rail)
    for z in np.linspace(.79,1.55,10):curve('Net horizontal',[(-3.1,0,z),(3.1,0,z)],.0025,rail)
    cube('Net tape',(0,0,1.55),(6.24,.028,.042),white)
    for s in [-1,1]:
        cube('Arena wall',(s*5.6,0,2.9),(.18,19,5.8),wall)
        for y in [-8,-4,0,4,8]:
            cube('Wall mullion',(s*5.48,y,2.8),(.15,.15,5.6),rail)
            cube('LED rail',(s*5.34,y,5.35),(.12,1.6,.09),lamp)
        for i in range(4):
            cube('Tier',(s*(4.1+i*.35),0,.18+i*.18),(.32,17,.32),wall)
            cube('Tier accent',(s*(4.1+i*.35),0,.34+i*.18),(.025,16.8,.021),accent)
    for y in [-9,9]:
        cube('End wall',(0,y,3),(11.3,.18,6),wall)
        cube('Arena luminous ribbon',(0,y*.984,3.7),(10,.04,.12),lamp)
        for x in [-4,-2,0,2,4]:cube('Architectural rib',(x,y*.985,2),(.12,.12,4),rail)
    for y in [-5,0,5]:
        light('Arena key',(-3.5,y,6.3),(0,y,1),730,2.2,'fff3e2')
        light('Blue rim',(4,y,5.7),(0,y,1),1100,1.8,'83b8ff')
    light('Hero back rim',(0,-5.7,3.8),(0,-3,1.4),1050,1.6,'b2d5ff')
    light('Hero side key',(-2.8,-1.6,3.9),(0,-3,1.5),380,1.3,'fff4dd')
stage()

# Source mesh has a real 45-bone rig; fail closed if asset or names change.
required=['pelvis','spine_1','spine_2','neck_1','head','clavicler','upperarmr','lowerarmr','handr','claviclel','upperarml','lowerarml','handl','thighr','calfr','footr','ballr','thighl','calfl','footl','balll']
def bone_key(name):
    key=name.lower().replace('.','')
    if key in ('neck_01','spine_01','spine_02'):key=key.replace('_0','_')
    return key
def actor(name):
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(args.model))
    imported=list(set(bpy.data.objects)-before)
    rigs=[o for o in imported if o.type=='ARMATURE']
    if len(rigs)!=1:raise RuntimeError(f'{name}: expected one skinned rig, found {len(rigs)}')
    rig=rigs[0];rig.name=name
    bones=rig.pose.bones
    names={bone_key(b.name):b.name for b in bones}
    print('RIG_BONES',sorted(names),flush=True)
    if any(k not in names for k in required):raise RuntimeError('ASSET_RIG_NAMES '+str(sorted(set(required)-set(names))))
    rig.animation_data_clear()
    for b in bones:b.matrix_basis=Matrix.Identity(4)
    bpy.context.view_layer.update()
    meshes=[o for o in imported if o.type=='MESH' and any(m.type=='ARMATURE' for m in o.modifiers)]
    if not meshes:raise RuntimeError('ASSET_NO_SKINNED_MESH')
    # Rest basis determined from skeleton, so we do not assume glTF axis convention.
    world=rig.matrix_world.copy()
    h=lambda k:world@bones[names[k]].bone.head_local
    right=(h('upperarmr')-h('upperarml')).normalized()
    up=(h('head')-h('pelvis')).normalized()
    right=(right-up*right.dot(up)).normalized()
    forward=h('ballr')-h('footr');forward=forward-up*forward.dot(up)-right*forward.dot(right)
    if forward.length<.01:forward=right.cross(up)
    forward.normalize();back=-forward
    # align right +X, forward +Y, up +Z (right-handed basis).
    target=Matrix((right,forward,up))
    if abs(abs(target.determinant())-1)>.05:raise RuntimeError('ASSET_BASIS')
    if target.determinant()<0:target=Matrix((right,-forward,up));forward=-forward;back=-forward
    coords=[o.matrix_world@v.co for o in meshes for v in o.data.vertices]
    low=min(v.dot(up) for v in coords);high=max(v.dot(up) for v in coords);scale=1.78/(high-low)
    origin=h('pelvis');origin=origin+up*(low-origin.dot(up))
    # Assign a shirt/shorts material by bone weights, retain sculpted face/limbs.
    upper={'pelvis','spine_1','spine_2','clavicler','claviclel'}
    for o in meshes:
        if len(o.data.materials)==0:o.data.materials.append(silver)
        uv=o.data.uv_layers.get('UniformBack') or o.data.uv_layers.new(name='UniformBack')
        slots={}
        for key,m in [('silver',silver),('navy',navy),('logo',shirt),('black',black),('shoe',shoe)]:
            slots[key]=len(o.data.materials);o.data.materials.append(m)
        center=h('spine_2');centerz=center.dot(up)
        for f in o.data.polygons:
            weights={}
            for i in f.vertices:
                for g in o.data.vertices[i].groups:
                    key=bone_key(o.vertex_groups[g.group].name);weights[key]=weights.get(key,0)+g.weight
            main=max(weights,key=weights.get) if weights else ''
            point=o.matrix_world@f.center
            n=(o.matrix_world.to_3x3().inverted().transposed()@f.normal).normalized()
            material_key='silver'
            if main in upper or main.startswith('thigh'):material_key='navy'
            if main.startswith(('foot','ball')):material_key='shoe'
            if main in {'spine_1','spine_2','clavicler','claviclel'} and n.dot(back)>.32:
                material_key='logo'
            f.material_index=slots[material_key];f.use_smooth=True
            for i in f.loop_indices:
                point=o.matrix_world@o.data.vertices[o.data.loops[i].vertex_index].co
                uv.data[i].uv=((point-center).dot(right)*scale/.42+.5,(point.dot(up)-centerz)*scale/.14+.50)
    # Apply normalization to imported top-level roots, retaining skin bind.
    xform=(Matrix.Translation(Vector((0,0,0))) @ Matrix.Scale(scale,4) @ target.to_4x4() @ Matrix.Translation(-origin))
    roots=[o for o in imported if o.parent not in imported]
    for o in roots:o.matrix_world=xform@o.matrix_world
    bpy.context.view_layer.update()
    return rig,names,roots,[o.matrix_world.copy() for o in roots]

player=actor('Player mannequin')
opponent=actor('Opponent mannequin')
# Racket built as a physical shaft, elliptical rim and crossed strings.
def racket(name):
    root=bpy.data.objects.new(name,None);sc.collection.objects.link(root)
    parts=[tube(name+' grip',(0,0,0),(0,0,.15),.019,black),tube(name+' shaft',(0,0,.15),(0,0,.49),.008,silver)]
    center=.64;pts=[(.108*math.cos(i*math.tau/64),0,center+.151*math.sin(i*math.tau/64)) for i in range(65)]
    parts.append(curve(name+' rim',pts,.009,rail))
    for k in range(-5,6):
        x=k/6;h=math.sqrt(1-x*x)
        parts.append(curve('String vertical',[(x*.108,0,center-h*.151),(x*.108,0,center+h*.151)],.0012,white))
        parts.append(curve('String horizontal',[(-h*.108,0,center+x*.151),(h*.108,0,center+x*.151)],.0012,white))
    for o in parts:o.parent=root
    return root
rackets=[racket('Racket player'),racket('Racket opponent')]
def set_pose(actor,p,rack):
    rig,names,roots,rest=actor
    # Model root: real weight transfer and jumping are driven by reference pelvis.
    origin=cv(p['root']);yaw=math.atan2(-float(p['side'][2]),float(p['side'][0]))
    trans=Matrix.Translation(origin)@Matrix.Rotation(yaw,4,'Z')
    for o,m in zip(roots,rest):o.matrix_world=trans@m
    for b in rig.pose.bones:b.matrix_basis=Matrix.Identity(4)
    bpy.context.view_layer.update()
    B=lambda k:rig.pose.bones[names[k]]
    # Move pelvis to the actual motion reference before retargeting the limbs.
    delta=cv(p['hip'])-(rig.matrix_world@B('pelvis').head)
    for o in roots:o.matrix_world=Matrix.Translation(delta)@o.matrix_world
    bpy.context.view_layer.update()
    direction=lambda a,b:cv(p[b]-p[a])
    def aim(k,child,target):
        b=B(k);c=B(child);inv=rig.matrix_world.to_3x3().inverted()
        cur=c.head-b.head;goal=inv@target
        if cur.length<1e-5 or goal.length<1e-5:return
        q=cur.normalized().rotation_difference(goal.normalized())
        mat=(q.to_matrix().to_4x4()@b.matrix.to_3x3().to_4x4())
        mat.translation=b.head;b.matrix=mat
        bpy.context.view_layer.update()
    def point(k):return rig.matrix_world@B(k).head
    def two_bone(a,b,c,goal,hint):
        root=point(a);middle=point(b);end=point(c)
        l1=(middle-root).length;l2=(end-middle).length
        axis=goal-root
        if axis.length<.0001:return
        dist=max(abs(l1-l2)+.001,min(l1+l2-.001,axis.length));axis.normalize()
        along=(l1*l1-l2*l2+dist*dist)/(2*dist)
        bend=hint-root;perp=bend-axis*bend.dot(axis)
        if perp.length<.0001:perp=middle-root-axis*(middle-root).dot(axis)
        if perp.length<.0001:perp=axis.cross(Vector((0,0,1)))
        if perp.length<.0001:perp=axis.cross(Vector((1,0,0)))
        joint=root+axis*along+perp.normalized()*math.sqrt(max(0,l1*l1-along*along))
        end_goal=root+axis*dist
        aim(a,b,joint-root);aim(b,c,end_goal-point(b))
    # Retarget joint directions on the skin, not disconnected primitives.
    aim('spine_1','spine_2',direction('hip','chest'))
    aim('spine_2','neck_1',direction('chest','neck'))
    aim('neck_1','head',direction('neck','head'))
    for side,k in [('r',1),('l',0)]:
        shoulder='rs' if side=='r' else 'ls';elbow='re' if side=='r' else 'le';hand='rh' if side=='r' else 'lh'
        aim('clavicle'+side,'upperarm'+side,direction('chest',shoulder))
        two_bone('upperarm'+side,'lowerarm'+side,'hand'+side,cv(p[hand]),cv(p[elbow]))
        two_bone('thigh'+side,'calf'+side,'foot'+side,cv(p['feet'][k]),cv(p['knees'][k]))
        # Stable forward-facing shoe, not a floating toe point.
        aim('foot'+side,'ball'+side,cv(-p['back']))
    # Hand follows the racket; align palm rather than leaving the shaft outside
    # the wrist. Curl finger chains using the asset's local hinge orientation.
    shaft=cv(p['dir']).normalized()
    aim('handr','middle_01r',shaft)
    palm=point('handr').lerp(point('middle_01r'),.68)
    rack.location=palm-shaft*.07
    rack.rotation_mode='QUATERNION';rack.rotation_quaternion=shaft.to_track_quat('Z','Y')
    return rack.location+rack.rotation_quaternion@Vector((0,0,.64))

sh=sphere('Shuttle cork',(0,0,0),.035,white)
feathers=[]
for i in range(16):
    a=i*math.tau/16
    feathers.append(tube('Shuttle feather',(.008*math.cos(a),.008*math.sin(a),.013),(.072*math.cos(a),.072*math.sin(a),.16),.008,white,8))
for o in feathers:o.parent=sh
trail=curve('Shuttle trail',[(0,0,0),(0,0,.01)],.018,colors['N'])
rings=[curve('Landing energy',[(math.cos(i*math.tau/64),math.sin(i*math.tau/64),0) for i in range(65)],.012,colors['N']) for j in range(3)]
particles=[sphere('Impact particle',(0,0,0),.012,colors['N']) for i in range(48)]
# Light emitted by the strike illuminates the actual court and player.
fxlight_data=bpy.data.lights.new('Impact spill','POINT');fxlight_data.energy=0;fxlight_data.shadow_soft_size=.28
fxlight=bpy.data.objects.new('Impact spill',fxlight_data);sc.collection.objects.link(fxlight)
sparks=[curve('Energy streak',[(0,0,0),(0,0,.1)],.004,colors['N']) for i in range(24)]
for o in [trail,*rings,*particles]:o.hide_render=True
cam_data=bpy.data.cameras.new('Broadcast lens');cam=bpy.data.objects.new('Broadcast camera',cam_data);sc.collection.objects.link(cam);sc.camera=cam
cam_data.lens=42;cam_data.clip_start=.03;cam_data.clip_end=100
cam_data.dof.use_dof=True;cam_data.dof.aperture_fstop=5.6
def pose_at(key,index):
    if key=='COMMON':return ns['common'](index/frames[key][0])
    return ns['branch'](key,index/30)
def render(key,index):
    p,other,ball,d,eye,focus,zoom,path,hit,landed=pose_at(key,index)
    racket_tip=set_pose(player,p,rackets[0]);other_tip=set_pose(opponent,other,rackets[1])
    sh.location=cv(ball)
    if key=='COMMON' and index<5:sh.location=sh.location.lerp(other_tip,float(1-ease(index/5)))
    if key!='COMMON':
        wind=ns['RARE'][key][1];delta=index/30-wind
        # Anchor the visual shuttle to the actual rig's racket at contact, with
        # continuous taper back to the planned flight, rather than through the hand.
        if abs(delta)<.14:
            influence=1-ease(abs(delta)/.14)
            sh.location=sh.location.lerp(racket_tip,float(influence))
    sh.rotation_mode='QUATERNION'
    sh.rotation_quaternion=(-cv(d)).to_track_quat('Z','Y') if np.linalg.norm(d)>1e-6 else Quaternion()
    cam.location=cv(eye);target=cv(focus)
    if key!='COMMON':
        wind=ns['RARE'][key][1];impact=frames[key][0]/30;t=index/30
        # Smooth optical zoom to the shuttle after impact, then ground-level landing.
        f=max(0,min(1,(t-wind)/max(.01,impact-wind)))
        chase=float(ease(f/.55)*(1-ease((f-.82)/.18)))
        target=target.lerp(sh.location,.55*chase)
        zoom*=1+.36*chase
    # Broadcast-style insert: shuttle close-up only during flight, then return
    # to the exact shared ready camera. Cuts never alter the TAP boundary.
    if key=='COMMON' and 20<=index<=32:
        cam.location=sh.location+Vector((.85,-1.30,.35));target=sh.location;zoom=1.4
    elif key!='COMMON':
        rank=['N','R','SR','UR','LR'].index(key);wind=ns['RARE'][key][1];impact=frames[key][0]/30;t=index/30
        f=(t-wind)/max(.01,impact-wind)
        if .18<=f<=.58 and rank>=2:
            flight_dir=cv(d).normalized() if np.linalg.norm(d)>1e-6 else Vector((0,1,0))
            cam.location=sh.location-flight_dir*1.35+Vector((.65,0,.32));target=sh.location;zoom=1.52
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    cam_data.lens=42*float(zoom);cam_data.dof.focus_distance=(target-cam.location).length
    for o in [trail,*rings,*particles,*sparks]:o.hide_render=True
    fxlight_data.energy=0
    if key!='COMMON':
        rank=['N','R','SR','UR','LR'].index(key);t=index/30;impact=frames[key][0]/30
        if len(path)>1:
            trail.hide_render=False;trail.data.splines.clear();s=trail.data.splines.new('POLY');s.points.add(len(path)-1)
            for point,val in zip(s.points,path):point.co=(*cv(val),1)
            trail.data.bevel_depth=.008+rank*.004;trail.data.materials[0]=colors[key]
        if landed:
            center=cv(ns['RARE'][key][4]);age=max(0,t-impact)
            for j,o in enumerate(rings[:1+(rank>=2)+(rank>=3)]):
                o.hide_render=False;o.location=center+Vector((0,0,.03+j*.018));rad=.22+rank*.08+age*(3.3+rank*.75)+j*.17;o.scale=(rad,rad,rad)
                o.data.materials[0]=rain[j] if key=='LR' else colors[key]
        if hit or landed:
            center=cv(ns['RARE'][key][4]) if landed else sh.location;age=max(0,t-(impact if landed else ns['RARE'][key][1]))
            for i,o in enumerate(particles[:6+rank*10]):
                a=i*2.399963;rad=.08+age*(1.1+i%7*.25);o.hide_render=False;o.location=center+Vector((rad*math.cos(a),rad*math.sin(a),.05+age*(.8+i%4*.18)))
                o.data.materials[0]=rain[i%5] if key=='LR' else colors[key]
        # Emission and continuous decay, with distinct high-rarity intensity.
        strength=float(max(hit,landed))
        if strength>0 and rank>=2:
            center=cv(ns['RARE'][key][4]) if landed else sh.location
            fxlight.location=center+Vector((0,0,.16));fxlight_data.color=colors[key].node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value[:3]
            fxlight_data.energy=(80+rank*90)*strength
            age=max(0,t-(impact if landed else ns['RARE'][key][1]))
            for i,o in enumerate(sparks[:8+rank*4]):
                a=i*2.399963;direction=Vector((math.cos(a),math.sin(a),.10+.11*(i%5))).normalized()
                inner=.12+age*(2+rank*.6);outer=inner+(.12+.08*rank)*strength
                o.hide_render=False;o.data.splines.clear();sp=o.data.splines.new('POLY');sp.points.add(1)
                for pt,pos in zip(sp.points,[center+direction*inner,center+direction*outer]):pt.co=(*pos,1)
                o.data.bevel_depth=.003+.002*rank;o.data.materials[0]=rain[i%5] if key=='LR' else colors[key]
    bpy.context.view_layer.update()
    sc.render.filepath=str(args.out/f'{key}-{index:03}.png')
    bpy.ops.render.render(write_still=True)
    print('RENDER_FRAME',key,index,flush=True)
if args.full:
    tasks=[(k,i) for k,(impact,n) in frames.items() if args.clip is None or k==args.clip for i in range(n)]
else:
    # Limited real rendered proof of the six shot types. Quality approval first,
    # rather than generating hundreds of frames that may need to be discarded.
    tasks=[('COMMON',26),('COMMON',frames['COMMON'][0]),('N',frames['N'][0]//2),('R',frames['R'][0]//2),('SR',frames['SR'][0]//2),('UR',frames['UR'][0]//2),('LR',0),('LR',frames['LR'][0]//2),('LR',frames['LR'][0])]
for key,i in tasks:render(key,i)
(args.out/'render-manifest.json').write_text(json.dumps({'frames':tasks,'fps':30,'width':args.width,'height':int(args.width*1.5),'full':args.full,'motion':'manual-keyframe-retarget; mocap not yet integrated','model':'Mannequiny, GDQuest/Luciano Munoz/contributors CC BY 4.0'},indent=2))
print('CINEMATIC_RENDER_COMPLETE',len(tasks),flush=True)
