---
name: blender-animation
description: Plan, animate or critique a Blender shot. Use for character acting, walk and run cycles, planted feet, hand grips, prop contacts, camera movement, cuts, timing and loop seams.
license: MIT
metadata:
  source: "https://github.com/remi-kailli/blender-procedural-animation-skill/tree/0b13fe9cdc30b79fc08aee9e1c29b2e395c67ede/skills"
---

# Blender animation

Use `3d-design` for art direction and `blender` for the build script and render checks. Keep the current rig, frame rate, camera and approved poses when revising an existing shot unless the request changes them. Work on a copy. For a critique, leave the source alone.

## Block the action

- Identify what the viewer should understand at each beat. Set the frame range from the delivery rate, `scene.render.fps / scene.render.fps_base`. Mark the moments of anticipation, contact, weight transfer and release that matter to this action.
- Pose those frames first. Check the silhouette through the shot camera and the support points from the side. Use stepped interpolation to judge pose duration, then add breakdowns to control arcs and acceleration. Stagger the torso, hands and loose parts according to what drives them.
- Call `scene.frame_set(frame)` before changing controls. Key each bone in its actual rotation mode. In Blender 5.x inspect the action slot for the animated object via `bpy_extras.anim_utils.action_get_channelbag_for_slot(action, slot)`. Check constraints and NLA strips if the evaluated pose differs from the keys.
- Use `blender-character-rigging` for unreachable targets, joint collapse or skin weights. Use `blender-facial-shapekeys` for expressions and speech shapes.

## Plant feet and close loops

Block contact, loading, passing and push-off on each side. A walk normally has double support. A run has a flight phase. Shift weight onto the supporting leg before freeing the other foot. Check knee direction and leave enough bend to avoid an IK snap.

For a traveling root, keep the planted sole fixed in world space. On a moving platform, hold it in platform space. For an in-place cycle, move the foot backward during stance by the distance the character would have traveled. Match speed to stride length times full strides per second. Roll off the toe and land on the intended contact point. Inspect the evaluated sole at every stance frame for drift, scraping or penetration.

For an N-frame cycle, place the repeated pose at N+1 when starting on frame 1. Play frames 1 through N. Account for intended root travel before comparing endpoints. Check location, rotation, scale and animated shape values. Keep quaternion signs continuous. Compare the motion into and out of the seam, including translation speed, and play several repeats. A matching pose can still pause or change direction at the join.

## Check hands and props

Choose the palm direction, thumb opposition and closing order. Pose the approach and release as carefully as the hold. Check the grip from the camera and a second view. If the handle is out of reach, adjust the stance or the prop within the brief before changing limb length.

During the hold, derive the expected contact from a local point on the moving prop. Measure the actual point independently on the evaluated hand mesh. Compare them in world meters. Check the thumb, fingers and palm separately. Measure clearance across the relevant area if penetration matters.

Use the [contact audit](references/contact-audit.md) for measured tracks. Export one JSON file per point from the project's rig. Set tolerances for its scale before measuring. The script reads samples, not a .blend file. A pass covers only the supplied points, normals and optional clearances.

```bash
python3 ~/.pi/agent/skills/blender-animation/scripts/contacts/audit_contacts.py grip.json
```

## Stage the shot and review playback

1. Decide which detail must be visible and when it may first appear. Compare a moving camera with a locked view. Choose the lens and path for the composition, then time the move to the action. Check screen direction, eyelines and subject position on both sides of each cut.
2. Use `blender-camera-framing` with an explicit frame range for each camera. Inspect the tightest frames through the delivery camera for occlusion, motion blur and text margins. The `blender` frame sheet uses a separate inspection camera.
3. Watch a low-cost preview at delivery speed with adjacent shots. Check what reads too late, what floats and where the eye loses the action. Slow down around impacts and inspect consecutive frames through loading, hold and release. If playback is unavailable, report which frames you checked and leave rhythm unverified.
4. Record the worst visible defect with its shot and frame range. Fix the pose, timing or contact that caused it, then replay the surrounding action. Recheck contacts after changes to parents, constraints or timing. Use `blender-interchange-qa` to verify an animated export against the source in a bent or expressive pose.

Adapted from Rémi Carbonne / Kailli's body animation, hands and contacts, mise-en-scène and quality review skills. The contact tools come from the same [MIT-licensed source](LICENSE).
