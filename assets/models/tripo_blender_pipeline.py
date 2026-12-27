"""Blender 后台资产管线：把 Tripo 导出的 GLB 转成子系统三件标准资产。

用法（在项目根目录执行，需本机安装 Blender 3.6+ / 4.x）：
    blender -b -P assets/models/tripo_blender_pipeline.py -- chuanyu_bracelet path/to/tripo_panda.glb
    blender -b -P assets/models/tripo_blender_pipeline.py -- jingchu_pendant path/to/tripo_dragon.glb

可选环境变量：TRIPO_MODEL_ID、TRIPO_INPUT_GLB（命令行参数优先）。

输出（覆盖 assets/models/<model_id>/ 下同名文件，业务代码零改动）：
    preview.glb      固定白色 PBR 材质，供前端 Three.js 预览与 DIY 配色
    export.stl       二进制 STL，供用户一键导出到文件夹 / U 盘
    pre_sliced.gcode 预置占位 G-code；正式打印请用切片软件由 export.stl 重新切片

后台职责说明：Tripo 负责生成模型，Blender 负责清洗/归一化/白色材质化/导出；
前端与用户只看到白色模型、9 色配色与一键导出，不接触建模工具。

// TODO: 接力扩展点 - 后续接入 TRIPO_API_KEY 自动调用 Tripo 并串联本脚本
"""

from __future__ import annotations

import math
import os
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ASSETS_DIR = Path(__file__).resolve().parent
TARGET_SIZE = 2.0  # 归一化后最大边长（场景单位），保证两款器物预览尺度一致


def parse_args() -> tuple[str, Path]:
    """解析 Blender 命令行参数（-- 之后），回退到环境变量。

    Returns:
        tuple[str, Path]: (model_id, Tripo 输入 GLB 路径)

    Raises:
        SystemExit: 参数或文件缺失
    """
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    model_id = (argv[0] if len(argv) > 0 else os.getenv("TRIPO_MODEL_ID", "")).strip()
    raw_input = (
        argv[1] if len(argv) > 1 else os.getenv("TRIPO_INPUT_GLB", "")
    ).strip()
    if not model_id or not raw_input:
        raise SystemExit(
            "用法: blender -b -P assets/models/tripo_blender_pipeline.py -- <model_id> <tripo_input.glb>"
        )
    input_path = Path(raw_input).resolve()
    if not input_path.is_file():
        raise SystemExit(f"Tripo 输入文件不存在: {input_path}")
    return model_id, input_path


def clear_scene() -> None:
    """清空默认场景中的对象与孤立数据块。"""
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def import_tripo_glb(input_path: Path) -> None:
    """导入 Tripo 生成的 GLB 文件。"""
    bpy.ops.import_scene.gltf(filepath=str(input_path))


def _extents(obj: bpy.types.Object) -> Vector:
    """按实际顶点返回对象世界坐标包围盒三轴长度（不依赖可能缓存的 bound_box）。"""
    points = [obj.matrix_world @ v.co for v in obj.data.vertices]
    return Vector(
        (
            max(p.x for p in points) - min(p.x for p in points),
            max(p.y for p in points) - min(p.y for p in points),
            max(p.z for p in points) - min(p.z for p in points),
        )
    )


def orient_for_preview(obj: bpy.types.Object) -> None:
    """自动校正朝向，使器物正面朝向浏览器相机。

    Blender 为 Z-up，导出 glTF 时会转换为 Y-up（Blender Y -> Three.js Z 深度，
    Blender Z -> Three.js Y 高度）。因此目标是在 Blender 空间让：
      - 最薄轴落在 Y（导出后即 Three.js 深度 Z，正对相机）
      - 剩余两轴中较长轴落在 Z（导出后即 Three.js 竖直 Y）
    Tripo 输出朝向不固定，按包围盒自动旋转可保证两款器物均以正面展示。
    """
    ext = _extents(obj)
    print(f"[craft3d] 原始包围盒: {tuple(round(v, 4) for v in ext)}")
    thinnest = min(range(3), key=lambda i: ext[i])
    if thinnest == 0:  # X 最薄：绕 Z +90° 把 X 转到 Y
        obj.data.transform(Matrix.Rotation(math.pi / 2.0, 4, "Z"))
    elif thinnest == 2:  # Z 最薄：绕 X -90° 把 Z 转到 Y
        obj.data.transform(Matrix.Rotation(-math.pi / 2.0, 4, "X"))
    obj.data.update()
    ext = _extents(obj)
    if ext[0] > ext[2]:  # 让较长的一轴竖直（Blender Z）
        obj.data.transform(Matrix.Rotation(math.pi / 2.0, 4, "Y"))
        obj.data.update()
        ext = _extents(obj)
    print(f"[craft3d] 朝向校正后(Blender): {tuple(round(v, 4) for v in ext)}")


def normalize_and_join() -> bpy.types.Object:
    """合并所有网格、应用变换、朝向校正、居中并归一化尺寸。

    Returns:
        bpy.types.Object: 合并、校正并归一化后的单一网格对象
    """
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not meshes:
        raise RuntimeError("Tripo GLB 中未找到网格对象")

    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = "CraftArtifact"
    orient_for_preview(obj)

    # 几何中心归零
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    corners = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    center = sum(corners, Vector((0.0, 0.0, 0.0))) / len(corners)
    obj.location -= center
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    # 归一化最大边长
    corners = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    extents = Vector(
        (
            max(v.x for v in corners) - min(v.x for v in corners),
            max(v.y for v in corners) - min(v.y for v in corners),
            max(v.z for v in corners) - min(v.z for v in corners),
        )
    )
    max_dim = max(extents) or 1.0
    factor = TARGET_SIZE / max_dim
    obj.scale = (factor, factor, factor)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


PART_SLOTS = ["Part_0_Body", "Part_1_Outer", "Part_2_Core", "Part_3_Accent"]


def _new_white_material(name: str) -> bpy.types.Material:
    """创建固定白色 PBR 材质；缺省 baseColorFactor 即 glTF 规范白色 [1,1,1,1]。"""
    material = bpy.data.materials.new(name=name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)
        bsdf.inputs["Metallic"].default_value = 0.15
        bsdf.inputs["Roughness"].default_value = 0.62
    return material


def assign_part_slots(obj: bpy.types.Object, model_id: str) -> None:
    """按几何区域把面片分到 4 个材质槽，供前端分部位 DIY 配色。

    所有槽位默认均为固定白色，前端可分别给不同部位着色；
    STL / G-code 不含颜色，仍为同一份几何体。
    """
    mesh = obj.data
    pts = [v.co for v in mesh.vertices]
    mx = max(abs(p.x) for p in pts) or 1.0
    my = max(abs(p.y) for p in pts) or 1.0
    mz = max(abs(p.z) for p in pts) or 1.0

    for poly in mesh.polygons:
        c = poly.center
        r = ((c.x / mx) ** 2 + (c.z / mz) ** 2) ** 0.5
        d = abs(c.y) / my
        if model_id == "chuanyu_bracelet":
            # 手环：内圈密集纹路 / 主体环 / 外圈悬浮纹路 / 熊猫与火焰高浮雕
            if d > 0.62 and r > 0.80:
                slot = 3
            elif r < 0.80:
                slot = 1
            elif r >= 0.93:
                slot = 2
            else:
                slot = 0
        else:
            # 吊坠：中心越王勾践剑 / 外圈神龙水纹 / 内圈波浪浮雕 / 水滴主体
            if abs(c.x) / mx < 0.17 and -0.75 < c.z / mz < 0.65 and d > 0.42:
                slot = 2
            elif r > 0.78:
                slot = 1
            elif d > 0.55:
                slot = 3
            else:
                slot = 0
        poly.material_index = slot
    counts = [0] * 4
    for poly in mesh.polygons:
        counts[poly.material_index] += 1
    print(f"[craft3d] 分区面数: {dict(zip(PART_SLOTS, counts))}")


def apply_white_material(obj: bpy.types.Object, model_id: str) -> None:
    """替换为 4 个固定白色 PBR 材质槽，确保前端分部位配色完全由 Three.js 控制。"""
    obj.data.materials.clear()
    for slot in PART_SLOTS:
        obj.data.materials.append(_new_white_material(slot))
    assign_part_slots(obj, model_id)


def export_preview_glb(target_dir: Path) -> None:
    """导出白色 glTF 2.0 二进制 GLB。"""
    bpy.ops.export_scene.gltf(
        filepath=str(target_dir / "preview.glb"),
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_apply=True,
    )


def export_stl(target_dir: Path) -> None:
    """导出二进制 STL（兼容 Blender 4.x 与 3.x API）。"""
    stl_path = str(target_dir / "export.stl")
    if hasattr(bpy.ops.wm, "stl_export"):
        bpy.ops.wm.stl_export(filepath=stl_path, export_selected_objects=True, ascii_format=False)
    else:
        bpy.ops.export_mesh.stl(filepath=stl_path, ascii=False, use_selection=True)


def write_placeholder_gcode(target_dir: Path, model_id: str) -> None:
    """写入预置占位 G-code；正式打印请用切片软件由 export.stl 生成后覆盖。"""
    lines = [
        "; ============================================================",
        f"; PRESET SLICED GCODE FOR: {model_id}",
        "; 由 Blender 后台管线生成占位文件；正式打印请切片 export.stl 后覆盖",
        "; MATERIAL: PLA | LAYER_HEIGHT: 0.20mm | NOZZLE: 205C | BED: 60C",
        "; ============================================================",
        "G21", "G90", "M82", "G28",
        "M140 S60", "M104 S205", "M190 S60", "M109 S205",
        "G92 E0", "G1 Z0.20 F1200",
    ]
    sides = 24
    for layer in range(40):
        z = 0.2 + layer * 0.2
        radius = 9.0 * (1.0 - 0.15 * abs(math.sin(layer / 40.0 * math.pi)))
        if layer % 4 == 0:
            lines.append(f"; progress: {round(layer / 40.0 * 100)}%")
        lines.append(f"G1 Z{z:.2f} F1200")
        for step in range(sides + 1):
            a = 2.0 * math.pi * step / sides
            x, y = radius * math.cos(a), radius * math.sin(a)
            e = (2.0 * math.pi * radius / sides) * 0.035
            lines.append(f"G1 X{x:.3f} Y{y:.3f} E{e:.4f} F1800")
    lines.extend([
        "; progress: 100%", "G1 Z5.00 F600", "M104 S0", "M140 S0",
        "G28 X0 Y0", "M84", "; END OF PRESET GCODE",
    ])
    (target_dir / "pre_sliced.gcode").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    """执行完整转换流程。"""
    model_id, input_path = parse_args()
    target_dir = ASSETS_DIR / model_id
    target_dir.mkdir(parents=True, exist_ok=True)
    clear_scene()
    import_tripo_glb(input_path)
    obj = normalize_and_join()
    apply_white_material(obj, model_id)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    export_preview_glb(target_dir)
    export_stl(target_dir)
    write_placeholder_gcode(target_dir, model_id)
    print(f"[craft3d] 已更新 {model_id}: preview.glb / export.stl / pre_sliced.gcode")


if __name__ == "__main__":
    main()
