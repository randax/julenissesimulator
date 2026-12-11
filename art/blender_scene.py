"""Run blender -b --factory-startup -P art/blender_scene.py from the project."""
import bpy
from pathlib import Path
root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/"public/models/juleferd.glb"))
assert len(bpy.data.meshes)==44
# The game instances the same articulated buck three times. Keep linked data
# for the additional two animals, with independent pose transforms.
buck=bpy.data.objects["deer.body"]
for suffix,xyz in (("right",(4.5,17,.4)),("lead",(0,23,.6))):
    originals=[buck,*buck.children_recursive]
    clones={obj:obj.copy() for obj in originals}
    for obj,clone in clones.items():
        clone.name=obj.name+"."+suffix
        bpy.context.scene.collection.objects.link(clone)
        if obj.parent:clone.parent=clones[obj.parent]
    clones[buck].location=xyz
buck.location=(-4.5,17,.4)
assert len([o for o in bpy.context.scene.objects if o.type=="MESH"])==78
(root/"artifacts").mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(root/"artifacts/Juleferd.blend"),compress=True)
