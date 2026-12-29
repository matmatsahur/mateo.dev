"""Exports hollow.glb (monster) and objects.glb (hands, gems, gate, rock); saves the .blend"""
import bpy, os
s = bpy.data.scenes["HiddenGem"]; w = bpy.context.window_manager.windows[0]; w.scene = s; vl = w.view_layer
DR = dict(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=11, export_draco_color_quantization=8)
def export(objs, path, **k):
    for o in s.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    vl.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_materials='EXPORT', export_image_format='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, **DR, **k)
rig = bpy.data.objects["Hollow"]; me = bpy.data.objects["HollowMesh"]
for o in [me] + list(bpy.data.collections["Game Objects"].objects):
    ca = o.data.color_attributes
    if len(ca): ca.active_color_index = 0; ca.render_color_index = 0
for t in rig.animation_data.nla_tracks: t.mute = False
export([rig, me], ROOT + "/game/assets/hollow.glb", export_animations=True, export_animation_mode='NLA_TRACKS', export_def_bones=True, export_force_sampling=True, export_skins=True, export_optimize_animation_size=True)
for t in rig.animation_data.nla_tracks: t.mute = True
export(list(bpy.data.collections["Game Objects"].objects), ROOT + "/game/assets/objects.glb", export_animations=False)
for c in ("Cave", "Dressing"): bpy.data.collections[c].hide_render = False
bpy.data.collections["Export Mine"].hide_render = True
bpy.ops.wm.save_as_mainfile(filepath=ROOT + "/blender/hidden_gem.blend", copy=True, compress=True)
result = {f: os.path.getsize(ROOT + "/game/assets/" + f) for f in ("mine.glb", "hollow.glb", "objects.glb")}
