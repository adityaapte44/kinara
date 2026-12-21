"""
services/export_service.py — Convert keyframe data to various export formats.

to_json(data)            → pretty-printed JSON string
to_csv(data)             → CSV string with one row per keyframe
to_blender_script(data)  → complete Blender Python (.py) script string
"""
import csv
import io
import json
from typing import Any

from services.keyframe_schema import normalize_animation


def to_json(data: Any) -> str:
    """Return pretty-printed JSON of the full keyframe data object."""
    return json.dumps(data, indent=2)


def _csv_text(value: str) -> str:
    """Stop spreadsheets from running text cells as formulas."""
    return f"'{value}" if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


def to_csv(data: dict) -> str:
    """
    CSV with header row:
    object_name,frame,x,y,z,rotation_x,rotation_y,rotation_z,scale,opacity,easing
    One row per keyframe across all objects.
    """
    output = io.StringIO()
    fieldnames = [
        "object_name", "frame", "x", "y", "z",
        "rotation_x", "rotation_y", "rotation_z",
        "scale", "opacity", "easing",
    ]
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()

    for obj in data.get("objects", []):
        name = obj.get("name", "object")
        for kf in obj.get("keyframes", []):
            writer.writerow({
                "object_name": _csv_text(name),
                "frame": kf.get("frame", 0),
                "x": kf.get("x", 0.0),
                "y": kf.get("y", 0.0),
                "z": kf.get("z", 0.0),
                "rotation_x": kf.get("rotation_x", 0.0),
                "rotation_y": kf.get("rotation_y", 0.0),
                "rotation_z": kf.get("rotation_z", 0.0),
                "scale": kf.get("scale", 1.0),
                "opacity": kf.get("opacity", 1.0),
                "easing": kf.get("easing", "linear"),
            })

    return output.getvalue()


def to_blender_script(data: dict) -> str:
    """
    Returns a complete Blender Python (.py) script that:
    1. Sets scene frame range
    2. Creates or reuses objects by name
    3. Inserts keyframes for location, rotation_euler, and scale
       (converted from Kinara's Y-up axes to Blender's Z-up axes)
    4. Sets interpolation and easing based on the easing value

    The user runs this script, so nothing from `data` may reach it as code:
    normalize_animation() guarantees numbers are numbers, and names are only
    ever written as JSON string literals (which are valid Python literals).
    """
    data = normalize_animation(data)

    # Kinara easing -> (Keyframe.interpolation, Keyframe.easing).
    # Handle types are always AUTO_CLAMPED; Blender only accepts
    # FREE, ALIGNED, VECTOR, AUTO and AUTO_CLAMPED there. The frontend
    # preview (frontend/src/lib/interpolate.js) uses the same curves.
    easing_map = {
        "linear":      ("LINEAR",  "AUTO"),
        "ease_in":     ("SINE",    "EASE_IN"),
        "ease_out":    ("SINE",    "EASE_OUT"),
        "ease_in_out": ("SINE",    "EASE_IN_OUT"),
        "spring":      ("ELASTIC", "EASE_OUT"),
        "bounce":      ("BOUNCE",  "EASE_OUT"),
    }

    # Compute max frame across all objects
    max_frame = 0
    for obj in data.get("objects", []):
        for kf in obj.get("keyframes", []):
            f = kf.get("frame", 0)
            if f > max_frame:
                max_frame = f

    lines = [
        '"""',
        "Kinara Export — Blender Python Script",
        "Run in Blender's Scripting workspace (Text Editor → Run Script).",
        "Requires Blender 3.0+ (tested with 4.2 LTS, 4.5 LTS and 5.0, which",
        "use layered actions). Creates or updates objects named after each",
        "animated object in your scene.",
        '"""',
        "import bpy",
        "from math import radians",
        "",
        "",
        "def kinara_fcurves(obj):",
        '    """F-curves of obj\'s action (layered actions in 4.4+, legacy before)."""',
        "    anim = obj.animation_data",
        "    if not anim or not anim.action:",
        "        return []",
        "    action = anim.action",
        '    if hasattr(action, "layers"):',
        '        slot = getattr(anim, "action_slot", None)',
        "        curves = []",
        "        for layer in action.layers:",
        "            for strip in layer.strips:",
        "                bag = strip.channelbag(slot) if slot else None",
        "                if bag:",
        "                    curves.extend(bag.fcurves)",
        '        if curves or not hasattr(action, "fcurves"):',
        "            return curves",
        "    return list(action.fcurves)",
        "",
        "",
        "def kinara_set_easing(obj, frame, interpolation, easing):",
        "    for fcurve in kinara_fcurves(obj):",
        "        for kfp in fcurve.keyframe_points:",
        "            if kfp.co[0] == frame:",
        "                kfp.interpolation = interpolation",
        "                kfp.easing = easing",
        '                kfp.handle_left_type = "AUTO_CLAMPED"',
        '                kfp.handle_right_type = "AUTO_CLAMPED"',
        "",
        "",
        f"bpy.context.scene.frame_start = 0",
        f"bpy.context.scene.frame_end = {max_frame}",
        "",
    ]

    used_names = set()
    for obj in data.get("objects", []):
        # Two objects with one name would overwrite each other in Blender
        base = name = obj.get("name", "object")
        suffix = 2
        while name in used_names:
            name = f"{base}_{suffix}"
            suffix += 1
        used_names.add(name)
        name_literal = json.dumps(name)
        keyframes = obj.get("keyframes", [])

        lines += [
            f"# --- Object: {name_literal} ---",
            f"obj_name = {name_literal}",
            "if obj_name in bpy.data.objects:",
            "    obj = bpy.data.objects[obj_name]",
            "else:",
            "    bpy.ops.object.empty_add()",
            "    obj = bpy.context.active_object",
            "    obj.name = obj_name",
            "",
            "# Deselect all, then select and activate this object",
            "bpy.ops.object.select_all(action='DESELECT')",
            "obj.select_set(True)",
            "bpy.context.view_layer.objects.active = obj",
            "",
        ]

        for kf in keyframes:
            frame = kf.get("frame", 0)
            x = kf.get("x", 0.0)
            y = kf.get("y", 0.0)
            z = kf.get("z", 0.0)
            rx = kf.get("rotation_x", 0.0)
            ry = kf.get("rotation_y", 0.0)
            rz = kf.get("rotation_z", 0.0)
            scale = kf.get("scale", 1.0)
            easing = kf.get("easing", "linear")
            interp, blender_easing = easing_map.get(easing, ("LINEAR", "AUTO"))

            # Kinara is Y-up (y = vertical, z = depth toward the camera);
            # Blender is Z-up, so (x, y, z) -> (x, -z, y), same for rotations.
            neg_z = -z if z else z  # avoid printing -0.0
            neg_rz = -rz if rz else rz

            lines += [
                f"bpy.context.scene.frame_set({frame})",
                f"obj.location = ({x}, {neg_z}, {y})",
                f"obj.rotation_euler = (radians({rx}), radians({neg_rz}), radians({ry}))",
                f"obj.scale = ({scale}, {scale}, {scale})",
                f'obj.keyframe_insert("location", frame={frame})',
                f'obj.keyframe_insert("rotation_euler", frame={frame})',
                f'obj.keyframe_insert("scale", frame={frame})',
                f'kinara_set_easing(obj, {frame}, "{interp}", "{blender_easing}")',
                "",
            ]

        lines.append("")

    lines.append('print("Kinara: import complete.")')
    return "\n".join(lines)
