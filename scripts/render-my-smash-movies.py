import os, math, json, hashlib, base64, subprocess, sys
import numpy as np
from PIL import Image
from numba import njit
from pathlib import Path
W,H=480,720; VW,VH=360,540; FPS=30
ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.environ.get('SMASH_RENDER_OUT',str(ROOT/'tmp-smash-render')));OUT.mkdir(parents=True,exist_ok=True)
V=lambda x,y,z: np.array([x,y,z],float)
def norm(x):return x/max(1e-9,np.linalg.norm(x))
def ease(x):x=np.clip(x,0,1);return x*x*(3-2*x)
def mix(a,b,t):return a+(b-a)*t
def rgb(h):return np.array([int(h[i:i+2],16)/255 for i in (0,2,4)])
# Triangle rasterizer, perspective-correct interpolation and depth testing.
@njit(cache=True)
def raster(screen, invz, col, uv, tris, textured, tex, image, depth):
 for k in range(len(tris)):
  a,b,c=tris[k];x0,y0=screen[a];x1,y1=screen[b];x2,y2=screen[c]
  den=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
  if abs(den)<1e-7:continue
  minx=max(0,int(math.floor(min(x0,x1,x2))));maxx=min(image.shape[1]-1,int(math.ceil(max(x0,x1,x2))))
  miny=max(0,int(math.floor(min(y0,y1,y2))));maxy=min(image.shape[0]-1,int(math.ceil(max(y0,y1,y2))))
  for y in range(miny,maxy+1):
   for x in range(minx,maxx+1):
    u=((y1-y2)*(x+.5-x2)+(x2-x1)*(y+.5-y2))/den;v=((y2-y0)*(x+.5-x2)+(x0-x2)*(y+.5-y2))/den;w=1-u-v
    if min(u,v,w)<-0.0001:continue
    d=u*invz[a]+v*invz[b]+w*invz[c]
    if d<=depth[y,x]:continue
    u=u*invz[a]/d;v=v*invz[b]/d;w=w*invz[c]/d
    if textured[k]:
     tx=min(tex.shape[1]-1,max(0,int((u*uv[a,0]+v*uv[b,0]+w*uv[c,0])*(tex.shape[1]-1))))
     ty=min(tex.shape[0]-1,max(0,int((u*uv[a,1]+v*uv[b,1]+w*uv[c,1])*(tex.shape[0]-1))))
     alpha=tex[ty,tx,3]/255.
     if alpha<.12:continue
     for j in range(3):image[y,x,j]=image[y,x,j]*(1-alpha)+tex[ty,tx,j]*alpha
    else:
     for j in range(3):image[y,x,j]=min(255,max(0,(u*col[a,j]+v*col[b,j]+w*col[c,j])*255))
    depth[y,x]=d

def sphere_geo(n=12,m=20):
 pts=[];tr=[]
 for i in range(n+1):
  a=math.pi*i/n
  for j in range(m):
   b=math.tau*j/m;pts.append([math.sin(a)*math.cos(b),math.cos(a),math.sin(a)*math.sin(b)])
 for i in range(n):
  for j in range(m):
   a=i*m+j;b=i*m+(j+1)%m;c=(i+1)*m+j;d=(i+1)*m+(j+1)%m;tr.extend([[a,c,b],[b,c,d]])
 return np.array(pts),np.array(tr)
SP,ST=sphere_geo();SP2,ST2=sphere_geo(6,10)
# Flat box faces with outward normals.
BP=[];BN=[];BT=[]
for ax in range(3):
 for sign in [-1,1]:
  off=len(BP);n=np.zeros(3);n[ax]=sign
  for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]:
   p=n.copy();p[(ax+1)%3]=a;p[(ax+2)%3]=b;BP.append(p);BN.append(n.copy())
  BT.extend([[off,off+1,off+2],[off,off+2,off+3]])
BP,BN,BT=np.array(BP),np.array(BN),np.array(BT)
class Scene:
 def __init__(self,eye,focus,zoom=1):
  self.eye=eye;self.f=norm(focus-eye);self.r=norm(np.cross(self.f,V(0,1,0)));self.u=np.cross(self.r,self.f);self.zoom=zoom;self.P=[];self.C=[];self.T=[];self.U=[];self.M=[];self.count=0
 def mesh(self,p,n,tri,color,metal=0,em=0,uv=None):
  n=n/np.maximum(1e-8,np.linalg.norm(n,axis=1))[:,None];view=self.eye-p;view=view/np.maximum(1e-8,np.linalg.norm(view,axis=1))[:,None]
  l=norm(V(-.6,1,.75));l2=norm(V(.9,.35,-.6));diff=np.maximum(0,n@l);rim=np.maximum(0,n@l2);half=l+view;half/=np.maximum(1e-8,np.linalg.norm(half,axis=1))[:,None];spec=np.maximum(0,np.sum(n*half,axis=1))**(18 if metal else 32);edge=(1-np.maximum(0,np.sum(n*view,axis=1)))**3
  base=rgb(color) if isinstance(color,str) else color
  col=base[None,:]*(.36+.62*diff[:,None]+.26*rim[:,None])+spec[:,None]*(.18+.50*metal)+edge[:,None]*np.array([.14,.22,.33])*(.35+.65*metal)
  col=np.clip(col*(1-em)+base[None,:]*em,0,1)
  self.P.append(p);self.C.append(col);self.T.append(tri+self.count);self.U.append(np.zeros((len(p),2)) if uv is None else uv);self.M.append(np.full(len(tri),uv is not None,np.bool_));self.count+=len(p)
 def ell(self,c,scale,color,metal=0,em=0,axes=None,small=False):
  p,t=(SP2,ST2) if small else (SP,ST);scale=np.array(scale);A=np.eye(3) if axes is None else axes
  self.mesh((p*scale)@A.T+c,(p/scale)@A.T,t,color,metal,em)
 def box(self,c,scale,color,em=0,axes=None):
  A=np.eye(3) if axes is None else axes;self.mesh((BP*np.array(scale))@A.T+c,BN@A.T,BT,color,0,em)
 def rod(self,a,b,r1,r2,color,metal=0,em=0,small=False):
  d=b-a;L=np.linalg.norm(d)
  if L<1e-5:return
  up=d/L;right=norm(np.cross(up,V(0,0,1) if abs(up[2])<.9 else V(1,0,0)));z=np.cross(right,up);self.ell((a+b)/2,[r1,L/2+r1*.42,r2],color,metal,em,np.stack([right,up,z],1),small)
 def line(self,a,b,r,color,em=.8):
  d=b-a;L=np.linalg.norm(d)
  if L<1e-5:return
  up=d/L;right=norm(np.cross(up,V(0,0,1) if abs(up[2])<.9 else V(1,0,0)));z=np.cross(right,up);self.box((a+b)/2,[r,L/2,r],color,em,np.stack([right,up,z],1))
 def logo(self,c,side,up,back):
  # Curved chest/back decal follows the uniform, never the camera.
  cols=12;pts=[];uv=[];tri=[]
  for i in range(2):
   for j in range(cols+1):
    x=(j/cols-.5)*.40;curve=.177-.047*(2*x/.40)**2;pts.append(c+side*x+up*(.068 if i==0 else -.068)+back*curve);uv.append([j/cols,i])
  for j in range(cols):a=j;b=j+1;c1=cols+1+j;d=c1+1;tri.extend([[a,b,c1],[b,d,c1]])
  self.mesh(np.array(pts),np.tile(back,(len(pts),1)),np.array(tri),'ffffff',em=1,uv=np.array(uv))
 def project(self,p):
  d=p-self.eye;z=d@self.f;scale=H*.95*self.zoom/np.maximum(.10,z);return np.stack([W/2+(d@self.r)*scale,H/2-(d@self.u)*scale],-1),z
 def render(self):
  p=np.concatenate(self.P);color=np.concatenate(self.C);tri=np.concatenate(self.T);uv=np.concatenate(self.U);mask=np.concatenate(self.M);screen,z=self.project(p);good=np.min(z[tri],axis=1)>.12
  # Cool atmospheric gradient, vignette applied later.
  image=BG.copy();depth=np.zeros((H,W),np.float32);raster(screen,1/np.maximum(z,.12),color,uv,tri[good],mask[good],LOGO,image,depth);return image
import io,re
logo_source=(ROOT/'d1-staging/app-native/d1-my-smash-uniform-logo.js').read_text()
logo_bytes=base64.b64decode(re.search(r'data:image/png;base64,([A-Za-z0-9+/=]+)',logo_source).group(1))
LOGO=np.array(Image.open(io.BytesIO(logo_bytes)).convert('RGBA'))
y,x=np.mgrid[0:H,0:W];BG=np.clip(np.stack([8+13*(1-y/H),15+23*(1-y/H),30+38*(1-y/H)],-1),0,255).astype(np.uint8)
SILVER='acbac7';JOINT='586575';NAVY='14243b';WHITE='dbe9f4';COLORS={'N':'d9f3ff','R':'49c9ff','SR':'bd78ff','UR':'ffcf63','LR':'e3b5ff'};RAIN=['ff8aaa','ffc66a','aaff99','55e3ff','a38bff'];
def court(s):
 
 for xx in np.linspace(-4.4,4.4,5):
  for zz in np.linspace(-7.2,7.2,9):s.box(V(xx,-.12,zz),[1.11,.10,.901],'1c3446')
 for xx in [-2.2875,-.7625,.7625,2.2875]:
  for zz in np.linspace(-5.8625,5.8625,8):s.box(V(xx,.002,zz),[.763,.012,.839],'287d73')
 for x in [-3.05,-2.59,0,2.59,3.05]:s.box(V(x,.018,0),[.016,.003,6.7],WHITE,.6)
 for z in [-6.7,-5.94,-1.98,1.98,5.94,6.7]:s.box(V(0,.019,z),[3.05,.003,.016],WHITE,.6)
 for side in [-1,1]:
  s.box(V(side*3.13,.78,0),[.045,.78,.045],'91a5b9');s.box(V(side*5.25,1.0,0),[.22,1,8.6],'182841')
  for z in [-8,-4,0,4,8]:
   s.box(V(side*5.5,3.1,z),[.12,3.1,.16],'344258');s.box(V(side*5.4,5.7,z),[.45,.08,.70],'c2dcff',1);s.box(V(side*5.0,1.28,z),[.03,.025,1.35],'5093e7',.9)
  for row in range(3):s.box(V(side*(5.45+row*.39),.35+row*.31,0),[.25,.10,8.7],'263850')
 for z in [-8.4,8.4]:
  s.box(V(0,2.6,z),[5.5,2.6,.18],'101d33');s.box(V(0,4.3,z*.99),[3.7,.08,.03],'5996d7',.8)
  for xx in [-4,-2,0,2,4]:s.box(V(xx,4.7,z*.985),[.44,.11,.07],'b7d8ff',1)
  for yy in [1.1,1.8,2.5,3.2]:s.box(V(0,yy,z*.98),[5.3,.025,.025],'384a60',.35)
 for x in np.linspace(-3.08,3.08,37):s.line(V(x,.78,0),V(x,1.55,0),.004,'70839a',.4)
 for y in np.linspace(.78,1.55,8):s.line(V(-3.1,y,0),V(3.1,y,0),.004,'70839a',.4)
 s.box(V(0,1.55,0),[3.12,.018,.014],WHITE,.8)

def ik(root,goal,hint,l1,l2):
 d=goal-root;dist=np.linalg.norm(d);axis=norm(d);D=np.clip(dist,abs(l1-l2)+.002,l1+l2-.002);a=(l1*l1-l2*l2+D*D)/(2*D);bend=hint-root;perp=norm(bend-axis*np.dot(bend,axis));return root+axis*a+perp*math.sqrt(max(0,l1*l1-a*a)),root+axis*D

def pose(z=3.1,x=0,yaw=0,load=0,jump=0,step=0,hand=None,dir=None,far=False,follow=0):
 # Coordinate frame: chest faces opponent (-Z); back is +Z.
 side=V(math.cos(yaw),0,-math.sin(yaw));back=V(math.sin(yaw),0,math.cos(yaw));up=V(0,1,0);root=V(x,jump,z);p=lambda a,b,c:root+side*a+up*b+back*c
 hip=p(0,.96-.15*load,0);chest=p(.045*follow,1.48-.12*load,-.08*follow);neck=chest+up*.16;head=neck+up*.17;rs=chest+side*.25;ls=chest-side*.25
 if hand is None:hand=p(.42,1.79,.10)
 if dir is None:dir=norm(p(.54,2.45,.16)-hand)
 re,rh=ik(rs,hand,p(.58,1.42,.32),.34,.33);le,lh=ik(ls,p(-.47,1.42,-.18-.22*follow),p(-.45,1.20,.2),.34,.31)
 feet=[];knees=[];hips=[]
 for sign in [-1,1]:
  h=hip+side*.14*sign;f=p(sign*.28,.09,sign*.17+step*sign*.13);f[1]=jump+.09+abs(step)*(.10 if sign==1 else .03);k,f=ik(h,f,p(sign*.20,.45,-.24),.47,.47);hips.append(h);knees.append(k);feet.append(f)
 return dict(root=root,hip=hip,chest=chest,neck=neck,head=head,rs=rs,ls=ls,re=re,rh=rh,le=le,lh=lh,hips=hips,knees=knees,feet=feet,side=side,back=back,dir=norm(dir),racket=rh+norm(dir)*.64)

def athlete(s,p,far=False):
 side=p['side'];back=p['back'];up=norm(p['chest']-p['hip']);axes=np.stack([side,up,back],1);c=mix(p['hip'],p['chest'],.53)
 s.ell(c,[.275,.36,.162],NAVY,0,axes=axes);s.ell(p['hip'],[.23,.16,.145],'101c30',0,axes=axes);s.ell(p['neck'],[.085,.11,.078],SILVER,.8);s.ell(p['head'],[.136,.173,.132],SILVER,.85)
 for a,b,h in [('rs','re','rh'),('ls','le','lh')]:
  s.ell(p[a],[.116,.11,.106],NAVY);s.rod(p[a],mix(p[a],p[b],.43),.103,.09,NAVY);s.rod(mix(p[a],p[b],.34),p[b],.083,.072,SILVER,.8);s.ell(p[b],[.071,.071,.071],JOINT,.7);s.rod(p[b],p[h],.068,.057,SILVER,.8);s.ell(p[h],[.062,.078,.055],SILVER,.7)
 for h,k,f in zip(p['hips'],p['knees'],p['feet']):
  s.rod(h,mix(h,k,.55),.128,.114,NAVY);s.rod(mix(h,k,.48),k,.101,.09,SILVER,.8);s.ell(k,[.089,.089,.089],JOINT,.7);s.rod(k,f,.082,.075,SILVER,.8);s.ell(f-back*.06,[.102,.071,.176],'d0deea',.15,axes=axes)
 if np.dot(back,s.eye-c)>0:s.logo(c+up*.09,side,up,back)
 d=p['dir'];r=norm(np.cross(d,back));r=r if np.linalg.norm(r)>.01 else side;center=p['racket'];s.line(p['rh'],center-d*.14,.012,WHITE,.65)
 pts=[center+d*.145*math.sin(i*math.tau/20)+r*.105*math.cos(i*math.tau/20) for i in range(21)]
 for a,b in zip(pts,pts[1:]):s.line(a,b,.009,'9ad9ff',.65)
 for j in range(-3,4):
  k=j/4;h=math.sqrt(1-k*k);s.line(center+r*.105*k-d*.145*h,center+r*.105*k+d*.145*h,.002,WHITE,.6);s.line(center+d*.145*k-r*.105*h,center+d*.145*k+r*.105*h,.002,WHITE,.6)

def shuttle(s,p,d):
 d=norm(d);side=norm(np.cross(d,V(0,1,0) if abs(d[1])<.9 else V(1,0,0)));other=np.cross(d,side);s.ell(p,[.047,.047,.047],'f1f2e9',.1,small=True);tail=p-d*.18
 for i in range(12):
  a=i*math.tau/12;q=tail+side*.075*math.cos(a)+other*.075*math.sin(a);s.rod(p-d*.035,q,.017,.010,'e6edf7',.1,small=True)

def ring(s,c,r,color,width=.014):
 pts=[c+V(r*math.cos(i*math.tau/36),0,r*math.sin(i*math.tau/36)) for i in range(37)]
 for a,b in zip(pts,pts[1:]):s.line(a,b,width,color,1)

# The last common frame and first branch frame use the same exact scene parameters.
COMMON_END=V(.52,3.38,3.18)
READY_YAW=-.25;READY_HAND=V(.48,1.86,3.27);READY_DIR=norm(V(.12,.80,.18));READY_EYE=V(2.15,2.60,6.6);READY_FOCUS=V(.10,1.85,2.22)
LENS0=1.0
RARE={'N':(0,.42,1.02,1.63,V(.50,.045,-1.38),3.5,.48),'R':(0,.44,.95,1.61,V(-2.1,.045,-1.55),2.7,.68),'SR':(0,.44,.42,1.33,V(1.7,.045,-4.1),1.24,1.0),'UR':(.59,.76,.38,1.85,V(-1.7,.045,-4.6),1.08,1.0),'LR':(.92,1.04,.34,2.29,V(.3,.045,-5.45),1.02,1.0)}
FRAMES={'COMMON':(54,55),'N':(49,67),'R':(49,67),'SR':(40,61),'UR':(56,78),'LR':(69,96)}
def common(t):
 t=np.clip(t,0,1);q=ease(t);ready=ease(t*1.65);y=READY_YAW*ready;hand=mix(V(.35,1.28,3.42),READY_HAND,ready);d=norm(mix(V(.55,.65,.32),READY_DIR,ready));p=pose(yaw=y,load=.20*math.sin(math.pi*t),step=.28*math.sin(math.pi*t),hand=hand,dir=d)
 other=pose(z=-4.4,x=-.75,yaw=math.pi+.25*(1-ease(t*3)),hand=V(-1.0,1.80,-4.3+.35*ease(t*4)),dir=norm(V(-.2,.9,.25)),follow=ease(t*4)*.45)
 ball=V(-.70+1.22*t,2.5+(COMMON_END[1]-2.5)*t+2.45*math.sin(math.pi*t),-4.1+7.28*t)
 dball=V(1.22,COMMON_END[1]-2.5+2.45*math.pi*math.cos(math.pi*t),7.28)
 eye=mix(V(3.8,3.15,8.9),READY_EYE,q);focus=mix(V(0,1.65,.6),READY_FOCUS,q)
 return p,other,ball,dball,eye,focus,1.,[],0,0

def branch(r,t):
 jh,wind,flight,_,land,descent,follow=RARE[r];impact=FRAMES[r][0]/FPS;contact=V(.60,2.62+jh,3.12);pre=np.clip(t/wind,0,1);post=max(0,t-wind);f=np.clip(post/(impact-wind),0,1);landing=max(0,t-impact)
 # Swing accelerates toward contact; shoulder and hips lead wrist rotation.
 load=math.sin(math.pi*pre) if t<wind else .65*math.sin(math.pi*ease(min(1,post/.68)))
 jump=jh*math.sin(pre*math.pi/2) if t<wind else jh*max(0,math.cos(math.pi/2*min(1,post/.70)))
 yaw=READY_YAW-.50*math.sin(math.pi*pre)+.64*ease(pre)**3 if t<wind else READY_YAW+.64+.72*follow*ease(post/.42)
 if t<wind:
  q=ease(pre);wrist=mix(READY_HAND,V(.49,1.98+jump,3.20),q)+V(.09*load,-.18*load,.24*load);d=norm(mix(READY_DIR,V(.10,1,-.20),q));target=mix(COMMON_END,contact,ease(pre));
  # At the impact, the racket touches the shuttle without changing arm length.
  p=pose(yaw=yaw,load=load*.60,jump=jump,hand=wrist,dir=d);snap=ease((pre-.38)/.62);d=norm(target-p['rs']);goal=target-d*.64;wrist=mix(wrist,goal,snap);p=pose(yaw=yaw,load=load*.60,jump=jump,hand=wrist,dir=norm(mix(p['dir'],d,snap)))
  ball=target;dball=mix(common(1)[3],V(.08,-1,.04),ease(pre));trail=[]
 else:
  q=ease(post/.32);hpose=pose(yaw=READY_YAW+.64,jump=jh,hand=READY_HAND+V(0,jh,0));aim=norm(contact-hpose['rs']);d=norm(mix(aim,V(-.7,-.28,-.72),q*follow));wrist=mix(contact-aim*.64,V(.02,1.30+jump,2.85),q*follow);p=pose(yaw=yaw,load=load*.50,jump=jump,hand=wrist,dir=d,follow=q*follow)
  def trajectory(u):
   u=np.clip(u,0,1);v=mix(contact,land,u);v[1]=contact[1]+(land[1]-contact[1])*u**descent
   if r=='R':v[0]+=.58*math.sin(math.pi*u)
   return v
  ball=trajectory(f);dball=trajectory(min(1,f+.012))-trajectory(max(0,f-.012));trail=[trajectory(max(0,f-i*.035)) for i in range(13)] if f>0 else []
 other=common(1)[1]
 # Smooth tracking, then an impact camera that never teleports at branch start.
 if t<wind:
  q=ease(pre);a=q*(.30 if r in ['N','R'] else .60 if r=='SR' else .95 if r=='UR' else 1.35)
  eye=mix(READY_EYE,V(3.45*math.cos(a),2.10+jump*.50,3.1+3.0*math.sin(a)+1.3),q);focus=mix(READY_FOCUS,V(.18,1.85+jump*.70,3.05),q);zoom=1+.13*q
 else:
  a=.30 if r in ['N','R'] else .60 if r=='SR' else .95 if r=='UR' else 1.35;hitEye=V(3.45*math.cos(a),2.10+jh*.50,3.1+3.0*math.sin(a)+1.3);hitFocus=V(.18,1.85+jh*.70,3.05)
  q=ease(f/.65);chase=ball+V(2.6,1.50,3.4);end=land+V(2.25,1.85,3.4);eye=mix(hitEye,mix(chase,end,ease(f)),q);focus=mix(hitFocus,mix(ball,land,ease(f)*.72),q);focus[1]+=q*.48;zoom=mix(1.13,1.02,q)
 return p,other,ball,dball,eye,focus,zoom,trail,max(0,1-abs(t-wind)/.20) if t>=wind else 0,max(0,1-landing/.70) if t>=impact else 0

def frame(key,index):
 t=index/FPS;iscommon=key=='COMMON';p,other,b,d,eye,focus,zoom,trail,hit,landed=common(index/FRAMES['COMMON'][0]) if iscommon else branch(key,t)
 s=Scene(eye,focus,zoom);court(s);athlete(s,other,True);athlete(s,p);shuttle(s,b,d if np.linalg.norm(d)>1e-6 else V(0,-1,0))
 if not iscommon:
  col=COLORS[key];rank=['N','R','SR','UR','LR'].index(key);impact=FRAMES[key][0]/FPS;wind=RARE[key][1];land=RARE[key][4]
  for i in range(len(trail)-1):s.line(trail[i],trail[i+1],(.015+.008*rank)*(1-i/len(trail)*.7),RAIN[i%5] if key=='LR' else col,1)
  if landed:
   age=t-impact
   for k in range(1+(rank>=2)+(rank>=3)):ring(s,land+V(0,.025+k*.015,0),.13+(age*5.3+.20*k)*(1+rank*.23),RAIN[k%5] if key=='LR' else col,.012+.005*rank)
  power=max(hit,landed)
  if power>0:
   center=land if landed else b;age=t-impact if landed else t-wind
   for i in range(8+rank*11):
    a=i*2.39996;vel=.6+(i%7)*.22;rad=.08+age*vel*(1+rank*.32);pos=center+V(math.cos(a)*rad,(.1+age*(.7+i%4*.25)),math.sin(a)*rad);s.ell(pos,[.014+.004*rank]*3,RAIN[i%5] if key=='LR' else col,0,1,small=True)
 im=s.render()
 # Soft highlight bloom without flashing or hard full-screen strobe.
 import cv2
 bright=np.maximum(im.astype(np.float32)-155,0);blur=cv2.GaussianBlur(bright,(0,0),3.2);im=np.clip(im.astype(np.float32)+blur*.42,0,255)
 if not iscommon and (hit or landed):
  pos=RARE[key][4] if landed else b;xy,z=s.project(np.array([pos]));gx,gy=xy[0];radius=25+rank*12;glow=np.exp(-((x-gx)**2+(y-gy)**2)/(2*radius**2))*max(hit,landed)*(.12+.07*rank);im=np.clip(im+glow[:,:,None]*rgb(COLORS[key])*255,0,255)
 vign=np.clip(1-.21*((x-W/2)/(W/2))**2-.19*((y-H/2)/(H/2))**2,.60,1);im=(im*vign[:,:,None]).astype(np.uint8)
 return cv2.resize(im,(VW,VH),interpolation=cv2.INTER_AREA)

def render(key):
 impact,count=FRAMES[key];path=OUT/(key+'.mp4');cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{VW}x{VH}','-r',str(FPS),'-i','-','-an','-c:v','libx264','-preset','fast','-crf','24','-maxrate','220k','-bufsize','140k','-pix_fmt','yuv420p','-movflags','+faststart',str(path)];proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
 for i in range(count):
  im=frame(key,i);proc.stdin.write(im.tobytes())
  if i in [0,impact//2,impact,count-1]:Image.fromarray(im).save(OUT/f'{key}-{i:03}.jpg',quality=90)
 proc.stdin.close();assert proc.wait()==0;print(key, path.stat().st_size,flush=True)
if __name__=='__main__':
 if len(sys.argv)>1 and sys.argv[1]=='preview':
  for k,i in [('COMMON',54),('LR',0),('LR',32),('LR',69)]:Image.fromarray(frame(k,i)).save(OUT/f'preview-{k}-{i}.png')
 else:
  from concurrent.futures import ProcessPoolExecutor
  with ProcessPoolExecutor(max_workers=3) as ex:list(ex.map(render,FRAMES))
  meta={k:{'impact':a,'count':n,'bytes':(OUT/(k+'.mp4')).stat().st_size,'sha256':hashlib.sha256((OUT/(k+'.mp4')).read_bytes()).hexdigest()} for k,(a,n) in FRAMES.items()};(OUT/'meta.json').write_text(json.dumps(meta));print(meta,flush=True)
