---
name: blender-core
description: Run the installed headless Blender tools, inspect a saved scene, discover script arguments and diagnose bpy context or API errors in Blender 5.2 LTS or 5.3.
license: MIT
metadata:
  author: EL4CTEO
  source: "https://github.com/EL4CTEO/blender-skills/tree/ab56338e2c785a959d99fbaf31424e3dbae301fd/skills/blender-core"
  version: "2.0.0"
---

# Blender for agents

Supports Blender 5.2 LTS and 5.3. Prefer 5.3.1 for work in the 5.3 series. [Patch guidance](references/api-changes-5x.md#blender-531) covers differences from 5.3.0. Choose one execution path and load only the specialist relevant to the next decision.

## Establish the target

A background process sees only the saved file. If the open scene has unsaved edits, use a live bridge only when available and authorized. Otherwise work from a saved copy and say which edits it omits. Never reset the live session.

Use [run_in_blender.py](scripts/run_in_blender.py) with Python 3.9 or newer. It starts Blender with factory preferences. Set `BLENDER_EXE` to select another binary and use `--which` to confirm the path.

```bash
python3 ~/.pi/agent/skills/blender-core/scripts/run_in_blender.py --list
python3 ~/.pi/agent/skills/blender-core/scripts/run_in_blender.py --blend input.blend --tool env_report -- --limit 20
python3 ~/.pi/agent/skills/blender-core/scripts/run_in_blender.py --tool camera_frame -- --help
```

`--list` reports installed headless tools. For a partial install, use a sibling tool if present or run the equivalent bpy operation directly. `-- --help` returns JSON options from the real parser, including `choices`, `nargs`, Python keyword `dest` and the value a switch `sets`. `env_report` includes the build, scene, camera, full-frame render size after scaling, pixel aspect, effective fps and units. Filter large inventories with `--match "Hero*" --limit 10`.

## Run a check

```bash
python3 ~/.pi/agent/skills/blender-core/scripts/run_in_blender.py --blend shot.blend --tool camera_frame --require-pass -- --objects Hero --frames 1-48
```

1. Runner arguments precede `--`. Script arguments follow it. The original positional script path still works in place of `--tool NAME`. For a new asset use `--empty` to omit the factory cube, camera and light. For an existing file use `--blend`. Use exact targets. Many tools fall back to selected objects, then visible objects. Check shared data, linked libraries, rigs and existing animation before applying transforms or editing a shared material.
2. Each process exits after one job. Where supported, `--save` writes a working copy. Feed its returned `saved` path to the next invocation. File-producing tools usually use `--out`. A path beginning with `//` resolves beside the **input** blend. Use an absolute output path for an unsaved scene.
3. Read the exit status and JSON. `ok` reports execution. `pass` reports a check. `--require-pass` exits 3 unless the last result has `pass=true`. Read warnings, skipped work and domain fields such as `failed_count` or `missing_roles`. For a failure, resolve the reported name, context or option before retrying.
4. Run the mesh report and visual checks in `blender`. Use `blender-interchange-qa` to check the exported file in a fresh process. Keep `check_export` out of live sessions because it resets the scene.

## Custom scripts

Prefer data APIs. In Edit Mode use `bmesh.from_edit_mesh` and `bmesh.update_edit_mesh`. For operators check `poll()`, context and `{'FINISHED'}`. After evaluation or ID removal, reacquire references. Use node types and enabled sockets instead of localized display names. Check scene unit scale before assuming meters.

For WSL and Git Bash, the runner translates known path flags. Nested JSON values and raw expressions still need Blender-visible paths. Use `--user-prefs` only when user preferences or additional add-ons are part of the task.

- [Working bpy examples](references/bpy-patterns.md) cover context overrides, evaluated meshes, arrays, actions, links and handlers.
- [API migration](references/api-changes-5x.md) covers version-sensitive properties and replacements.

After updating the rigging or facial tools, check rotation modes and corrective shape offsets with `blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P ~/.pi/agent/skills/blender-core/tests/deformation.py`.
