"""生成两款器物的本地演示占位资产（preview.glb / export.stl / pre_sliced.gcode）。

对应后台 Tripo 建模提示词（存于 backend/model_config.json 的 tripo_prompt）：
    chuanyu_bracelet  川渝熊猫手环：外圈川渝传统悬浮纹路 + 熊猫主体吉祥物 + 火焰元素，
                      内圈密集川渝特色纹路，结合传统与现代，炫酷时尚。
    jingchu_pendant   荆楚神龙项链：水系元素为主，外圈荆楚水系神龙图样，
                      内圈传统波浪花纹，优雅厚重。

用途：
    - 在本机未安装 Blender / 未接入 Tripo API 前，保证子系统点开即可看见两款白色 3D 模型并完整演示。
    - 输出均为格式合法的真实文件；GLB 材质固定白色，配色由前端实时着色，不写入文件。
    - Tripo 正式资产到位后，执行 tripo_blender_pipeline.py 转换并覆盖同名文件即可。

运行：
    python assets/models/generate_demo_assets.py

// TODO: 接力扩展点 - 后续增加更多器物时，追加 build_<id>_mesh() 并在 MODELS 注册
"""

from __future__ import annotations

import json
import math
import struct
from pathlib import Path
from typing import Iterable, Sequence

ASSETS_DIR = Path(__file__).resolve().parent

Vertex = tuple[float, float, float]
Triangle = tuple[int, int, int]
WHITE_MATERIAL = [1.0, 1.0, 1.0, 1.0]


class Mesh:
    """简单三角网格容器，负责顶点/索引管理与法线计算。"""

    def __init__(self) -> None:
        self.vertices: list[Vertex] = []
        self.triangles: list[Triangle] = []
        self.normals: list[Vertex] = []

    def add_vertex(self, v: Vertex) -> int:
        """追加顶点并返回索引。"""
        self.vertices.append((float(v[0]), float(v[1]), float(v[2])))
        return len(self.vertices) - 1

    def add_quad(self, a: int, b: int, c: int, d: int) -> None:
        """把一个四边形拆成两个三角形（逆时针为正面）。"""
        self.triangles.append((a, b, c))
        self.triangles.append((a, c, d))

    def compute_normals(self) -> None:
        """按面法线面积加权累计并归一化，得到逐顶点法线。"""
        acc = [[0.0, 0.0, 0.0] for _ in self.vertices]
        for i0, i1, i2 in self.triangles:
            p0, p1, p2 = self.vertices[i0], self.vertices[i1], self.vertices[i2]
            e1 = (p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
            e2 = (p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2])
            nx = e1[1] * e2[2] - e1[2] * e2[1]
            ny = e1[2] * e2[0] - e1[0] * e2[2]
            nz = e1[0] * e2[1] - e1[1] * e2[0]
            for idx in (i0, i1, i2):
                acc[idx][0] += nx
                acc[idx][1] += ny
                acc[idx][2] += nz
        self.normals = []
        for nx, ny, nz in acc:
            length = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            self.normals.append((nx / length, ny / length, nz / length))


def _normalize(v: Vertex) -> Vertex:
    length = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) or 1.0
    return (v[0] / length, v[1] / length, v[2] / length)


def _cross(a: Vertex, b: Vertex) -> Vertex:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def add_torus(
    mesh: Mesh,
    major_r: float,
    minor_r: float,
    center: Vertex = (0.0, 0.0, 0.0),
    major_seg: int = 64,
    minor_seg: int = 14,
    wave_amp: float = 0.0,
    wave_freq: int = 8,
    axis: str = "z",
) -> None:
    """添加圆环（axis='z' 位于 XY 平面；axis='y' 位于 XZ 平面）。"""
    add_torus_arc(
        mesh, major_r, minor_r, center, 0.0, 2.0 * math.pi,
        major_seg, minor_seg, wave_amp, wave_freq, axis,
    )


def add_torus_arc(
    mesh: Mesh,
    major_r: float,
    minor_r: float,
    center: Vertex,
    start_angle: float,
    end_angle: float,
    major_seg: int = 12,
    minor_seg: int = 8,
    wave_amp: float = 0.0,
    wave_freq: int = 8,
    axis: str = "z",
) -> None:
    """添加一段圆弧管（用于外圈悬浮纹路、项链链节）。"""
    grid: list[list[int]] = []
    for i in range(major_seg + 1):
        u = start_angle + (end_angle - start_angle) * i / major_seg
        r_eff = minor_r * (1.0 + wave_amp * math.cos(wave_freq * u))
        row: list[int] = []
        for j in range(minor_seg + 1):
            v = 2.0 * math.pi * j / minor_seg
            rad = major_r + r_eff * math.cos(v)
            h = r_eff * math.sin(v)
            if axis == "z":
                p = (rad * math.cos(u), rad * math.sin(u), h)
            else:
                p = (rad * math.cos(u), h, rad * math.sin(u))
            row.append(
                mesh.add_vertex((p[0] + center[0], p[1] + center[1], p[2] + center[2]))
            )
        grid.append(row)
    for i in range(major_seg):
        for j in range(minor_seg):
            mesh.add_quad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])


def add_sphere(
    mesh: Mesh, center: Vertex, radius: float, lat_seg: int = 8, lon_seg: int = 12
) -> None:
    """添加低多边形球体，用于装饰凸点与水珠。"""
    add_ellipsoid(mesh, center, (radius, radius, radius), lat_seg, lon_seg)


def add_ellipsoid(
    mesh: Mesh,
    center: Vertex,
    radii: Vertex,
    lat_seg: int = 8,
    lon_seg: int = 12,
) -> None:
    """添加椭球（熊猫头部/眼斑、龙头浮雕等）。"""
    grid: list[list[int]] = []
    for i in range(lat_seg + 1):
        theta = math.pi * i / lat_seg
        row: list[int] = []
        for j in range(lon_seg + 1):
            phi = 2.0 * math.pi * j / lon_seg
            x = radii[0] * math.sin(theta) * math.cos(phi)
            y = radii[1] * math.sin(theta) * math.sin(phi)
            z = radii[2] * math.cos(theta)
            row.append(
                mesh.add_vertex((center[0] + x, center[1] + y, center[2] + z))
            )
        grid.append(row)
    for i in range(lat_seg):
        for j in range(lon_seg):
            mesh.add_quad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])


def add_cylinder_z(
    mesh: Mesh, center: Vertex, radius: float, height: float, seg: int = 48
) -> None:
    """添加沿 Z 轴的圆柱（挂坠主体圆牌）。"""
    z0, z1 = center[2] - height / 2.0, center[2] + height / 2.0
    top_center = mesh.add_vertex((center[0], center[1], z1))
    bottom_center = mesh.add_vertex((center[0], center[1], z0))
    top_ring: list[int] = []
    bottom_ring: list[int] = []
    for i in range(seg + 1):
        a = 2.0 * math.pi * i / seg
        x = center[0] + radius * math.cos(a)
        y = center[1] + radius * math.sin(a)
        top_ring.append(mesh.add_vertex((x, y, z1)))
        bottom_ring.append(mesh.add_vertex((x, y, z0)))
    for i in range(seg):
        mesh.triangles.append((top_center, top_ring[i], top_ring[i + 1]))
        mesh.triangles.append((bottom_center, bottom_ring[i + 1], bottom_ring[i]))
        mesh.add_quad(bottom_ring[i], bottom_ring[i + 1], top_ring[i + 1], top_ring[i])


def add_cone(
    mesh: Mesh,
    base_center: Vertex,
    direction: Vertex,
    radius: float,
    height: float,
    seg: int = 8,
) -> None:
    """添加沿任意方向的锥形（火焰元素、龙角、背鳍）。"""
    d = _normalize(direction)
    ref = (0.0, 0.0, 1.0) if abs(d[2]) < 0.9 else (1.0, 0.0, 0.0)
    u = _normalize(_cross(ref, d))
    v = _cross(d, u)
    tip = mesh.add_vertex(
        (base_center[0] + d[0] * height, base_center[1] + d[1] * height, base_center[2] + d[2] * height)
    )
    base_ring: list[int] = []
    for i in range(seg):
        a = 2.0 * math.pi * i / seg
        ca, sa = math.cos(a) * radius, math.sin(a) * radius
        base_ring.append(
            mesh.add_vertex(
                (
                    base_center[0] + u[0] * ca + v[0] * sa,
                    base_center[1] + u[1] * ca + v[1] * sa,
                    base_center[2] + u[2] * ca + v[2] * sa,
                )
            )
        )
    for i in range(seg):
        mesh.triangles.append((base_ring[i], base_ring[(i + 1) % seg], tip))


def add_tube(
    mesh: Mesh,
    points: Sequence[Vertex],
    radii: Sequence[float],
    radial_seg: int = 8,
) -> None:
    """沿 3D 折线生成变半径管体（盘绕神龙身躯）。"""
    rings: list[list[int]] = []
    for i, p in enumerate(points):
        prev = points[max(0, i - 1)]
        nxt = points[min(len(points) - 1, i + 1)]
        tangent = _normalize((nxt[0] - prev[0], nxt[1] - prev[1], nxt[2] - prev[2]))
        ref = (0.0, 0.0, 1.0) if abs(tangent[2]) < 0.9 else (1.0, 0.0, 0.0)
        u = _normalize(_cross(ref, tangent))
        v = _cross(tangent, u)
        ring: list[int] = []
        for j in range(radial_seg):
            a = 2.0 * math.pi * j / radial_seg
            ca, sa = math.cos(a) * radii[i], math.sin(a) * radii[i]
            ring.append(
                mesh.add_vertex(
                    (
                        p[0] + u[0] * ca + v[0] * sa,
                        p[1] + u[1] * ca + v[1] * sa,
                        p[2] + u[2] * ca + v[2] * sa,
                    )
                )
            )
        rings.append(ring)
    for i in range(len(rings) - 1):
        for j in range(radial_seg):
            j2 = (j + 1) % radial_seg
            mesh.add_quad(rings[i][j], rings[i + 1][j], rings[i + 1][j2], rings[i][j2])


def build_bracelet_mesh() -> Mesh:
    """川渝熊猫手环：外圈悬浮纹路 + 熊猫吉祥物 + 火焰，内圈密集川渝纹路。"""
    mesh = Mesh()
    # 主体宽环（略带起伏，兼具传统与现代感）
    add_torus(mesh, major_r=0.92, minor_r=0.145, major_seg=72, minor_seg=16,
              wave_amp=0.06, wave_freq=8)
    # 外圈川渝传统悬浮纹路：与主体分离的 8 组弧段
    for k in range(8):
        a0 = 2.0 * math.pi * k / 8.0 + 0.07
        a1 = 2.0 * math.pi * (k + 1) / 8.0 - 0.07
        add_torus_arc(mesh, 1.12, 0.026, (0.0, 0.0, 0.135), a0, a1, major_seg=10)
        add_torus_arc(mesh, 1.12, 0.026, (0.0, 0.0, -0.135), a0, a1, major_seg=10)
        # 现代切面装饰点
        amid = (a0 + a1) / 2.0
        add_sphere(mesh, (1.08 * math.cos(amid), 1.08 * math.sin(amid), 0.0),
                   0.042, lat_seg=5, lon_seg=8)
    # 内圈密集川渝特色纹路：双排细密凸点 + 内细环
    add_torus(mesh, major_r=0.785, minor_r=0.022, major_seg=72, minor_seg=8)
    for k in range(36):
        a = 2.0 * math.pi * k / 36.0
        for z in (-0.055, 0.055):
            add_sphere(mesh, (0.79 * math.cos(a), 0.79 * math.sin(a), z),
                       0.026, lat_seg=4, lon_seg=6)
    # 外圈熊猫主体吉祥物（顶部正面浮雕）
    add_ellipsoid(mesh, (0.0, 1.02, 0.13), (0.23, 0.20, 0.10), 10, 14)   # 头部
    add_ellipsoid(mesh, (-0.17, 1.19, 0.09), (0.072, 0.072, 0.055), 7, 10)  # 左耳
    add_ellipsoid(mesh, (0.17, 1.19, 0.09), (0.072, 0.072, 0.055), 7, 10)   # 右耳
    add_ellipsoid(mesh, (-0.082, 1.05, 0.215), (0.052, 0.066, 0.022), 7, 10) # 左眼斑
    add_ellipsoid(mesh, (0.082, 1.05, 0.215), (0.052, 0.066, 0.022), 7, 10)  # 右眼斑
    add_sphere(mesh, (-0.082, 1.05, 0.235), 0.017, 4, 6)
    add_sphere(mesh, (0.082, 1.05, 0.235), 0.017, 4, 6)
    add_ellipsoid(mesh, (0.0, 0.985, 0.225), (0.032, 0.022, 0.018), 6, 8)   # 鼻
    # 火焰元素：熊猫两侧与上方跃动火苗
    for x, y, h in (
        (-0.34, 1.08, 0.24), (-0.26, 1.24, 0.18),
        (0.34, 1.08, 0.24), (0.26, 1.24, 0.18),
        (0.0, 1.34, 0.22),
    ):
        add_cone(mesh, (x, y, 0.07), (0.18 * x, 1.0, 0.25), 0.055, h, seg=8)
    mesh.compute_normals()
    return mesh


def build_pendant_mesh() -> Mesh:
    """荆楚神龙项链：水系神龙外圈 + 内圈波浪花纹 + 链节，优雅厚重。"""
    mesh = Mesh()
    # 厚重圆牌主体
    add_cylinder_z(mesh, (0.0, -0.05, 0.0), radius=0.54, height=0.13, seg=56)
    # 内圈传统波浪花纹：两道波状同心环 + 中心水珠
    add_torus(mesh, 0.42, 0.022, (0.0, -0.05, 0.075), major_seg=64, minor_seg=8,
              wave_amp=0.25, wave_freq=12)
    add_torus(mesh, 0.28, 0.020, (0.0, -0.05, 0.080), major_seg=56, minor_seg=8,
              wave_amp=0.30, wave_freq=10)
    add_sphere(mesh, (0.0, -0.05, 0.10), 0.065, lat_seg=8, lon_seg=12)
    # 外圈荆楚水系神龙图样：盘绕渐细龙身
    points: list[Vertex] = []
    radii: list[float] = []
    for i in range(49):
        t = i / 48.0
        a = -0.75 * math.pi + t * 1.55 * math.pi
        r = 0.56 + 0.03 * math.sin(3.0 * a)
        z = 0.055 + 0.025 * math.sin(5.0 * a)
        points.append((r * math.cos(a), -0.05 + r * math.sin(a), z))
        radii.append(0.045 * (1.0 - 0.55 * t) + 0.012)
    add_tube(mesh, points, radii, radial_seg=8)
    # 龙背鳍 / 水花
    for i in range(3, 46, 4):
        p = points[i]
        add_cone(mesh, p, (p[0] * 0.5, p[1] * 0.5, 1.0), radii[i] * 0.55, 0.06, seg=6)
    # 龙头（顶部）：吻部 + 双角
    head = (points[-1][0], points[-1][1], points[-1][2] + 0.02)
    add_ellipsoid(mesh, head, (0.085, 0.105, 0.062), 8, 12)
    add_ellipsoid(mesh, (head[0] + 0.02, head[1] + 0.10, head[2] + 0.01),
                  (0.052, 0.068, 0.042), 7, 10)
    add_cone(mesh, (head[0] - 0.05, head[1] + 0.06, head[2] + 0.03),
             (-0.4, 0.8, 0.4), 0.020, 0.13, seg=6)
    add_cone(mesh, (head[0] + 0.05, head[1] + 0.06, head[2] + 0.03),
             (0.4, 0.8, 0.4), 0.020, 0.13, seg=6)
    # 水系水滴点缀
    for k in range(6):
        a = 2.0 * math.pi * k / 6.0
        add_sphere(mesh, (0.63 * math.cos(a), -0.05 + 0.63 * math.sin(a), 0.02),
                   0.030, lat_seg=5, lon_seg=8)
    # 项链挂环与链节
    add_sphere(mesh, (0.0, 0.55, 0.0), 0.045)
    add_torus(mesh, 0.12, 0.032, (0.0, 0.68, 0.0), major_seg=28, minor_seg=8, axis="y")
    for i in range(4):
        add_torus(mesh, 0.055, 0.014, (0.0, 0.84 + i * 0.10, 0.0),
                  major_seg=16, minor_seg=6, axis="y" if i % 2 == 0 else "z")
    mesh.compute_normals()
    return mesh


def write_stl(mesh: Mesh, path: Path, header_text: str) -> None:
    """写出二进制 STL（80 字节头 + 三角形数 + 每三角形 50 字节）。"""
    header = header_text.encode("ascii", errors="ignore")[:80].ljust(80, b" ")
    with path.open("wb") as fh:
        fh.write(header)
        fh.write(struct.pack("<I", len(mesh.triangles)))
        for i0, i1, i2 in mesh.triangles:
            p0, p1, p2 = mesh.vertices[i0], mesh.vertices[i1], mesh.vertices[i2]
            e1 = (p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
            e2 = (p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2])
            nx = e1[1] * e2[2] - e1[2] * e2[1]
            ny = e1[2] * e2[0] - e1[0] * e2[2]
            nz = e1[0] * e2[1] - e1[1] * e2[0]
            length = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            fh.write(
                struct.pack(
                    "<12fH",
                    nx / length, ny / length, nz / length,
                    *p0, *p1, *p2,
                    0,
                )
            )


def write_glb(mesh: Mesh, path: Path, name: str, base_color: Iterable[float]) -> None:
    """写出 glTF 2.0 二进制 GLB（单网格、白色 PBR 材质、POSITION/NORMAL/indices）。"""
    positions = b"".join(struct.pack("<3f", *v) for v in mesh.vertices)
    normals = b"".join(struct.pack("<3f", *v) for v in mesh.normals)
    use_u32 = len(mesh.vertices) > 65535
    index_format = "<I" if use_u32 else "<H"
    indices = b"".join(struct.pack(index_format, idx) for tri in mesh.triangles for idx in tri)

    def pad4(data: bytes, pad_byte: bytes) -> bytes:
        rem = len(data) % 4
        return data + pad_byte * ((4 - rem) % 4)

    pos_bytes, norm_bytes, idx_bytes = (
        pad4(positions, b"\x00"),
        pad4(normals, b"\x00"),
        pad4(indices, b"\x00"),
    )
    bin_chunk = pos_bytes + norm_bytes + idx_bytes
    xs = [v[0] for v in mesh.vertices]
    ys = [v[1] for v in mesh.vertices]
    zs = [v[2] for v in mesh.vertices]

    gltf = {
        "asset": {"version": "2.0", "generator": "craft3d-demo-asset-generator"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": name, "mesh": 0}],
        "meshes": [
            {
                "name": name,
                "primitives": [
                    {
                        "attributes": {"POSITION": 0, "NORMAL": 1},
                        "indices": 2,
                        "material": 0,
                    }
                ],
            }
        ],
        "materials": [
            {
                "name": "PresetWhiteMaterial",
                "pbrMetallicRoughness": {
                    "baseColorFactor": list(base_color),
                    "metallicFactor": 0.15,
                    "roughnessFactor": 0.62,
                },
                "doubleSided": False,
            }
        ],
        "buffers": [{"byteLength": len(bin_chunk)}],
        "bufferViews": [
            {"buffer": 0, "byteOffset": 0, "byteLength": len(pos_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": len(pos_bytes), "byteLength": len(norm_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": len(pos_bytes) + len(norm_bytes), "byteLength": len(idx_bytes), "target": 34963},
        ],
        "accessors": [
            {
                "bufferView": 0,
                "componentType": 5126,
                "count": len(mesh.vertices),
                "type": "VEC3",
                "min": [min(xs), min(ys), min(zs)],
                "max": [max(xs), max(ys), max(zs)],
            },
            {
                "bufferView": 1,
                "componentType": 5126,
                "count": len(mesh.normals),
                "type": "VEC3",
            },
            {
                "bufferView": 2,
                "componentType": 5125 if use_u32 else 5123,
                "count": len(mesh.triangles) * 3,
                "type": "SCALAR",
            },
        ],
    }
    json_bytes = pad4(json.dumps(gltf, separators=(",", ":")).encode("utf-8"), b" ")
    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_chunk)
    with path.open("wb") as fh:
        fh.write(struct.pack("<4sII", b"glTF", 2, total_length))
        fh.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
        fh.write(json_bytes)
        fh.write(struct.pack("<I4s", len(bin_chunk), b"BIN\x00"))
        fh.write(bin_chunk)


def write_gcode(path: Path, model_id: str, layers: int, base_radius: float) -> None:
    """写出结构合法、带进度注释的预置演示 G-code（Marlin 风格）。"""
    lines = [
        "; ============================================================",
        f"; PRESET SLICED GCODE FOR: {model_id}",
        "; 仅用于演示：正式打印请由 export.stl 经切片软件生成 G-code",
        "; MATERIAL: PLA | LAYER_HEIGHT: 0.20mm | NOZZLE: 205C | BED: 60C",
        "; ============================================================",
        "G21 ; unit mm",
        "G90 ; absolute positioning",
        "M82 ; absolute extrusion",
        "G28 ; home all axes",
        "M140 S60 ; set bed temp",
        "M104 S205 ; set nozzle temp",
        "M190 S60 ; wait bed temp",
        "M109 S205 ; wait nozzle temp",
        "G92 E0 ; reset extruder",
        "G1 Z0.20 F1200",
    ]
    sides = 24
    for layer in range(layers):
        z = 0.2 + layer * 0.2
        radius = base_radius * (1.0 - 0.15 * abs(math.sin(layer / max(1, layers) * math.pi)))
        lines.append(f"; layer {layer + 1}/{layers}")
        if layer % max(1, layers // 10) == 0:
            lines.append(f"; progress: {round(layer / layers * 100)}%")
        lines.append(f"G1 Z{z:.2f} F1200")
        for step in range(sides + 1):
            a = 2.0 * math.pi * step / sides
            x = radius * math.cos(a)
            y = radius * math.sin(a)
            e = (2.0 * math.pi * radius / sides) * 0.035
            lines.append(f"G1 X{x:.3f} Y{y:.3f} E{e:.4f} F1800")
    lines.extend(
        [
            "; progress: 100%",
            "G1 Z5.00 F600 ; lift nozzle",
            "M104 S0 ; nozzle off",
            "M140 S0 ; bed off",
            "G28 X0 Y0 ; home XY",
            "M84 ; disable motors",
            "; END OF PRESET GCODE",
        ]
    )
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


MODELS = {
    "chuanyu_bracelet": {
        "builder": build_bracelet_mesh,
        "layers": 60,
        "radius": 10.0,
        "stl_header": "CHUANYU PANDA BRACELET - PRESET DEMO STL",
    },
    "jingchu_pendant": {
        "builder": build_pendant_mesh,
        "layers": 55,
        "radius": 7.5,
        "stl_header": "JINGCHU DRAGON NECKLACE - PRESET DEMO STL",
    },
}


def main() -> None:
    """为所有器物生成三件配套白色资产。"""
    for model_id, spec in MODELS.items():
        target_dir = ASSETS_DIR / model_id
        target_dir.mkdir(parents=True, exist_ok=True)
        mesh = spec["builder"]()
        write_glb(mesh, target_dir / "preview.glb", model_id, WHITE_MATERIAL)
        write_stl(mesh, target_dir / "export.stl", spec["stl_header"])
        write_gcode(target_dir / "pre_sliced.gcode", model_id, spec["layers"], spec["radius"])
        print(
            f"{model_id}: {len(mesh.vertices)} verts, {len(mesh.triangles)} tris -> "
            f"preview.glb / export.stl / pre_sliced.gcode"
        )


if __name__ == "__main__":
    main()
