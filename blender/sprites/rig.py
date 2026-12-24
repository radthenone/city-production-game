"""Postacie ze szkieletem: gotowy chód z pliku GLB i pozy dorobione przez ustawienie kości."""
import math

import bpy
import models
from kit import mat
from mathutils import Matrix, Vector


class Rig:
    """Wczytany model; bake() daje zamrożoną siatkę w bieżącej pozie. Przód patrzy na -Y."""

    def __init__(self, name):
        before = set(bpy.data.objects)
        old = set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=models.model_path(name))
        self.new = [o for o in bpy.data.objects if o not in before]
        self.rig = next(o for o in self.new if o.type == "ARMATURE")
        self.parts = [o for o in self.new if o.type == "MESH" and any(m.type == "ARMATURE" for m in o.modifiers)]
        self.actions = [a for a in bpy.data.actions if a not in old]
        self.act = {a.name.split(".")[0]: a for a in self.actions}
        for t in self.rig.animation_data.nla_tracks if self.rig.animation_data else ():
            t.mute = True

    def use(self, action, part=0.0):
        """Ustawia klatkę ruchu; part 0..1 to miejsce w cyklu."""
        a, rig = self.act[action], self.rig
        rig.animation_data.action = a
        if hasattr(rig.animation_data, "action_slot") and a.slots:
            rig.animation_data.action_slot = a.slots[0]
        f = a.frame_range[1] * part
        bpy.context.scene.frame_set(int(f), subframe=f % 1)
        bpy.context.view_layer.update()
        # dalej kości można ruszać bez animacji
        basis = {b.name: b.matrix_basis.copy() for b in rig.pose.bones}
        rig.animation_data.action = None
        for b in rig.pose.bones:
            b.matrix_basis = basis[b.name]
        bpy.context.view_layer.update()

    def head(self, bone, tail=False):
        b = self.rig.pose.bones[bone]
        return self.rig.matrix_world @ (b.tail if tail else b.head)

    def turn(self, bone, deg, axis="X"):
        """Obrót kości i wszystkiego, co na niej wisi, wokół osi świata."""
        b, w = self.rig.pose.bones[bone], self.rig.matrix_world
        m = w @ b.matrix
        p = Matrix.Translation(m.translation)
        b.matrix = w.inverted() @ p @ Matrix.Rotation(math.radians(deg), 4, axis) @ p.inverted() @ m
        bpy.context.view_layer.update()

    def aim(self, bone, to, child):
        """Kieruje kość tak, żeby jej koniec (początek kości child) leżał w stronę wektora."""
        b, w = self.rig.pose.bones[bone], self.rig.matrix_world
        m = w @ b.matrix
        now = self.head(child) - self.head(bone)
        q = now.rotation_difference(Vector(to)).to_matrix().to_4x4()
        p = Matrix.Translation(m.translation)
        b.matrix = w.inverted() @ p @ q @ p.inverted() @ m
        bpy.context.view_layer.update()

    def arms(self, upper, lower, side="both"):
        """Obie ręce symetrycznie; wektory dla lewej ręki, x > 0 na zewnątrz."""
        for s, k in (("Left", 1), ("Right", -1)):
            if side not in ("both", s):
                continue
            x = 1 if self.head("LeftArm").x > self.head("RightArm").x else -1
            self.aim(s + "Arm", (upper[0] * k * x, upper[1], upper[2]), s + "ForeArm")
            self.aim(s + "ForeArm", (lower[0] * k * x, lower[1], lower[2]), s + "Hand")

    def hands(self):
        return (self.head("LeftHand") + self.head("RightHand")) / 2

    def bake(self, cloth=None, key=None):
        dg = bpy.context.evaluated_depsgraph_get()
        out = []
        for o in self.parts:
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            me.transform(o.matrix_world)
            if cloth and f"attach-{cloth}" in o.name:
                me.materials.clear()
                me.materials.append(mat("flat", key, 0.8))
            out.append(me)
        return out

    def drop(self):
        for o in self.new:
            bpy.data.objects.remove(o, do_unlink=True)
        for a in self.actions:
            bpy.data.actions.remove(a)
