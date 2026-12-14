# Contact point audit: input contract and limits

## What the tool does
`scripts/contacts/audit_contacts.py` computes, over the active samples supplied for ONE track: point–anchor distance, angle between the normal and the expected orientation, and signed clearance violation if that data is supplied. It outputs the metrics, localized findings and the actual coverage. Points must come from an evaluated scene; the tool does not export that scene and does not compute its geometry.

## Input data
Strict JSON, no duplicate keys. **Synthetic example for the software contract**, not recommended artistic settings:

```json
{
  "schema_version": 1,
  "units": "m",
  "fps": 24,
  "position_tolerance": 0.002,
  "angle_tolerance_degrees": 10,
  "penetration_tolerance": 0.001,
  "require_clearance": true,
  "samples": [
    {
      "frame": 1,
      "active": true,
      "contact_id": "contact_a",
      "point": [0, 0, 0],
      "anchor": [0, 0, 0],
      "normal": [0, 0, -1],
      "expected_normal": [0, 0, -1],
      "min_clearance": 0
    },
    {"frame": 2, "active": false}
  ]
}
```

- `schema_version`: integer 1; `units`: m, no implicit conversion.
- `fps` positive: used to describe the interval between the first and last samples, not the exact duration of an encoded film.
- Explicit, non-negative tolerances; angle between 0 and 180 degrees. Choosing them is a matter of the brief and the scale.
- `frame`: finite number, integer or subframe; strictly increasing order within a track. Several points on the same frame require separate files/tracks.
- `active`: boolean; false may omit the geometry.
- `contact_id`: non-empty phase/area identifier on active samples. A change of identifier or an inactive sample splits segments.
- `point`: evaluated contact point on the hand/extremity side, world space in meters.
- `anchor`: expected world position, **computed independently on the target side** from a local anchor held on the surface. Carry position AND orientation if the target moves. For intentional sliding, export the expected relative trajectory.
- `normal`: effective direction on the hand/extremity side; normalized by the tool, must be non-zero.
- `expected_normal`: expected direction for THIS hand-side axis. It is not necessarily the surface normal: for two opposing faces it may be its opposite. The exporter decides and documents the convention.
- `min_clearance`: signed distance evaluated by another tool for an explicitly documented area; negative means penetration. Mandatory if `require_clearance` is true. A point measurement does not prove the absence of penetration across the whole mesh.

## Exporting from a project
The project's exporter must document: scene and rig versions, Blender units→meters, the evaluation chain used, surface and local anchor, points and normals, the clearance definition, range, sampling rate and any subsamples. Do not copy `point` into `anchor`: that tautology would hide sliding. No exporter is provided for an unknown rig.

To export a normal under non-uniform scale, use the normal transform appropriate to the geometry (inverse-transpose of the linear part), then normalize; a control axis and a surface normal are not interchangeable. Check the convention in the scene.

## Run the audit

```bash
C=~/.pi/agent/skills/blender-animation/scripts/contacts
python3 "$C/audit_contacts.py" track.json --report new-report.json
```

The report path must be new. Omit `--report` for stdout only. Exit 0 means the measured samples passed, 1 means a defect, 2 means invalid input or an access error, and 3 means no active samples.

## Test the tools

Run the unit tests and a separate Blender process with a clean scene. The exercise replaces the scene in that process. It creates a moving plate and a block and measures each block vertex against the plane of the plate.

```bash
C=~/.pi/agent/skills/blender-animation/scripts/contacts
python3 "$C/test_audit_contacts.py"
work=$(mktemp -d)
blender -b --factory-startup --disable-autoexec --python-exit-code 2 -P "$C/blender_contact_exercise.py" -- --output-dir "$work/cases"
python3 "$C/audit_contacts.py" "$work/cases/baseline.json"
```

Expect baseline to pass. Check the other three tracks in the same directory. Each should exit 1. Look for `anchor_distance` in sliding.json, `normal_angle` in reversed.json and `penetration` in penetrating.json. Other findings can occur together.

The exercise tests a plane and a block. Review the actual grip in motion. Unmeasured fingers, gaps between samples and collisions away from the sampled area remain unchecked.
