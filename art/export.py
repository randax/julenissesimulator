"""Bake the named, articulated meshes to one indexed glTF 2.0 binary."""
from pathlib import Path
import json,struct,math
import studio as s
import portraits,tailoring,reindeer,sleigh

for module in (portraits,tailoring,reindeer,sleigh):module.build()
data=bytearray()
doc=dict(asset=dict(version="2.0",generator="Snøfall workshop"),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],accessors=[],bufferViews=[],materials=[{"name":"Painted winter materials","doubleSided":True,"pbrMetallicRoughness":{"metallicFactor":0,"roughnessFactor":.65}}])
def section(blob,target):
    data.extend(bytes(-len(data)%4))
    doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(blob),target=target))
    data.extend(blob)
    return len(doc["bufferViews"])-1
def accessor(values,fmt,typ,kind,target=34962,**extra):
    pack=struct.Struct('<'+fmt).pack
    view=section(b''.join(pack(*v) for v in values),target)
    doc["accessors"].append(dict(bufferView=view,count=len(values),componentType=typ,type=kind,**extra))
    return len(doc["accessors"])-1
def pose(name):
    who,_,bone=name.partition('.')
    if who=='sleigh':return None,(0,0,0)
    if who=='deer':
        if bone=='body':return None,(0,.4,-17)
        if bone=='head':return 'deer.body',(0,4.55,-1.72)
        if bone=='tail':return 'deer.body',(0,2.99,1.715)
        if bone.startswith('ear'):return 'deer.head',(-.3 if bone=='earL' else .3,.27,.05)
        i=int(bone[-1])
        if bone.startswith('hip'):return 'deer.body',(-.55 if i<2 else .55,2.2,1.05 if i%2 else -1.05)
        if bone.startswith('knee'):return 'deer.hip'+str(i),(0,-.95,0)
        return 'deer.knee'+str(i),(0,-.85,-.052)
    julius=who=='julius'
    if bone=='torso':return 'sleigh',(-1.05 if julius else 1.05,2,-.4)
    if bone=='head':return who+'.torso',(0,2.13,0)
    if bone.endswith('Arm'):return who+'.torso',((-.56 if julius else -.52)*(1 if bone=='leftArm' else -1),1.49,-.005)
    if bone=='scarf':return who+'.torso',(0,1.78,0)
    if bone.startswith('scarf'):
        i=int(bone[-1])
        return ('helper.scarf'+str(i-1),(0,-.067,.152)) if i else ('helper.scarf',(.287,-.06,.31))
    return who+'.head',dict(eyes=(0,.103,-.478),lids=(0,.11,0),brows=(0,.29,-.397),smile=(0,-.318,-.585 if julius else -.447),curls=(0,-.36,-.542) if julius else (0,-.06,.388))[bone]

names=list(s.meshes)
for name,faces in s.meshes.items():
    unique={};indices=[]
    for face in faces:
        for v in face:
            x,y,z,nx,ny,nz,c,m=v
            assert all(map(math.isfinite,v))
            n=tuple(round(i*127) for i in (nx,ny,nz))
            key=(x,y,z,*n,c,m)
            indices.append((unique.setdefault(key,len(unique)),))
    pos=[v[:3] for v in unique]
    attrs=dict(POSITION=accessor(pos,'fff',5126,'VEC3',min=list(map(min,zip(*pos))),max=list(map(max,zip(*pos)))),
       NORMAL=accessor([tuple(x/127 for x in v[3:6]) for v in unique],'fff',5126,'VEC3'),
       COLOR_0=accessor([tuple(round((((v[6]>>shift)&255)/255)**2.2*65535) for shift in (16,8,0))+(65535,) for v in unique],'HHHH',5123,'VEC4',normalized=True),
       _FINISH=accessor([(v[7],) for v in unique],'f',5126,'SCALAR'))
    ix=accessor(indices,'I' if len(unique)>65535 else 'H',5125 if len(unique)>65535 else 5123,'SCALAR',34963)
    parent,translation=pose(name)
    node=dict(name=name,mesh=len(doc["meshes"]),translation=translation)
    children=[i for i,n in enumerate(names) if pose(n)[0]==name]
    if children:node['children']=children
    if not parent:doc['scenes'][0]['nodes'].append(len(doc['nodes']))
    doc['nodes'].append(node)
    doc['meshes'].append(dict(name=name,primitives=[dict(attributes=attrs,indices=ix,material=0)]))
    print(name,len(faces))
data.extend(bytes(-len(data)%4));doc["buffers"]=[dict(byteLength=len(data))]
header=json.dumps(doc,separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
out=Path(__file__).resolve().parents[1]/'public/models/juleferd.glb'
out.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(data),len(header),b'JSON')+header+struct.pack('<I4s',len(data),b'BIN\0')+data)
print(out,out.stat().st_size)
