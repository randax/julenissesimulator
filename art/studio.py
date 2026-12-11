"""Offline sculpting and surface tools. Coordinates are in sleigh rig space."""
from math import *
from collections import defaultdict
meshes=defaultdict(list)
def part(name):
    global active
    active=meshes[name]
def sub(a,b):return tuple(i-j for i,j in zip(a,b))
def add(a,b):return tuple(i+j for i,j in zip(a,b))
def mul(a,k):return tuple(i*k for i in a)
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def unit(v):
    l=hypot(*v)
    return mul(v,1/l) if l>1e-12 else (0,0,0)
def vertex(p,n,color,mat):
    c=color(*p) if callable(color) else color
    return (*p,*n,int(c),mat)
def tri(a,b,c,color,mat=0):
    n=unit(cross(sub(b,a),sub(c,a)))
    if any(n):active.append(tuple(vertex(p,n,color,mat) for p in (a,b,c)))
def quad(a,b,c,d,color,mat=0):
    tri(a,b,c,color,mat);tri(a,c,d,color,mat)
def grid(rows,color,mat=0,wrap=False,flip=False):
    rows=list(rows)
    k=len(rows[0]);pts=[tuple(p) for row in rows for p in row]
    normals=[(0,0,0)]*len(pts);faces=[]
    for j in range(len(rows)-1):
        for i in range(k if wrap else k-1):
            a=j*k+i;b=j*k+(i+1)%k
            for face in ((a,b,b+k),(a,b+k,a+k)):
                if flip:face=face[::-1]
                x,y,z=[pts[h] for h in face]
                normal=cross(sub(y,x),sub(z,x))
                if hypot(*normal)<1e-13:continue
                faces.append(face)
                for h in face:normals[h]=add(normals[h],normal)
    vs=[vertex(p,unit(n),color,mat) for p,n in zip(pts,normals)]
    active.extend(tuple(vs[i] for i in f) for f in faces)
def rotate(p,rot):
    x,y,z=p;a,b,c=rot
    y,z=y*cos(a)-z*sin(a),y*sin(a)+z*cos(a)
    x,z=x*cos(b)+z*sin(b),-x*sin(b)+z*cos(b)
    return (x*cos(c)-y*sin(c),x*sin(c)+y*cos(c),z)
def ell(center,radii,color,n=12,m=8,rot=(0,0,0),mat=0):
    rows=[]
    for j in range(m+1):
        t=pi*(j/m-.5)
        rows.append([add(center,rotate((radii[0]*cos(t)*cos(i*tau/n),radii[1]*sin(t),-radii[2]*cos(t)*sin(i*tau/n)),rot)) for i in range(n)])
    grid(rows,color,mat,True)
def box(center,size,color,rot=(0,0,0),mat=0):
    pts=[add(center,rotate(tuple(size[j]*(.5 if i&(1<<j) else -.5) for j in range(3)),rot)) for i in range(8)]
    for face in [(0,2,3,1),(4,5,7,6),(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3)]:
        quad(*(pts[i] for i in face),color,mat)
def caps(rows,color,mat):
    for ring in (rows[0][::-1],rows[-1]):
        center=tuple(sum(t)/len(t) for t in zip(*ring))
        for i,p in enumerate(ring):tri(center,p,ring[(i+1)%len(ring)],color,mat)
def loft(rings,color,n=16,axis='y',mat=0):
    rows=[]
    for x,y,z,r1,r2 in rings:
        row=[]
        for i in range(n):
            u,v=r1*cos(i*tau/n),r2*sin(i*tau/n)
            row.append(add((x,y,z),{'x':(0,u,v),'y':(u,0,-v),'z':(u,v,0)}[axis]))
        rows.append(row)
    grid(rows,color,mat,True);caps(rows,color,mat)
def tube(points,radius,color,n=7,mat=0):
    pts=list(points);rows=[];u=None
    for i,p in enumerate(pts):
        axis=unit(sub(pts[min(i+1,len(pts)-1)],pts[max(0,i-1)]))
        if not any(axis):continue
        if u is None or hypot(*cross(axis,u))<.01:u=(1,0,0) if abs(axis[0])<.85 else (0,1,0)
        v=unit(cross(axis,u));u=cross(v,axis)
        r=radius[i] if isinstance(radius,(tuple,list)) else radius
        rows.append([add(p,add(mul(u,r*cos(j*tau/n)),mul(v,r*sin(j*tau/n)))) for j in range(n)])
    if len(rows)>1:grid(rows,color,mat,True);caps(rows,color,mat)
