import math
import sys
import unittest
from pathlib import Path

import bpy

skills = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(skills / "blender-character-rigging/scripts"))
sys.path.insert(0, str(skills / "blender-facial-shapekeys/scripts"))

import shapekeys
import stress_poses


class DeformationTests(unittest.TestCase):
    def test_arm_raise_survives_playback(self):
        for mode in ("AXIS_ANGLE", "QUATERNION", "XYZ"):
            with self.subTest(mode=mode):
                bpy.ops.object.armature_add()
                arm = bpy.context.object
                bone = arm.pose.bones[0]
                bone.name = "upper_arm.L"
                bone.rotation_mode = mode
                stress_poses.run(armature=arm.name)

                scene = bpy.context.scene
                scene.frame_set(1)
                rest = bone.matrix.to_quaternion()
                scene.frame_set(10)
                turn = rest.rotation_difference(bone.matrix.to_quaternion())
                self.assertAlmostEqual(math.degrees(turn.angle), 70, places=3)

    def test_corrective_uses_its_reference_shape(self):
        bpy.ops.mesh.primitive_cube_add()
        face = bpy.context.object
        face.shape_key_add(name="Basis")
        jaw = face.shape_key_add(name="JawOpen", from_mix=False)
        jaw.data[0].co.z += 0.3
        correction = face.shape_key_add(name="Correction", from_mix=False)
        correction.relative_key = jaw
        correction.data[0].co = jaw.data[0].co

        report = shapekeys.run(mesh=face.name, report=True)
        self.assertEqual(report["unsculpted"], ["Correction"])
        self.assertAlmostEqual(report["max_offset"]["JawOpen"], 0.3)

        face.data.shape_keys.use_relative = False
        report = shapekeys.run(mesh=face.name, report=True)
        self.assertAlmostEqual(report["max_offset"]["Correction"], 0.3)


if __name__ == "__main__":
    unittest.main(argv=[__file__])
