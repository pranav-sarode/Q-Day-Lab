"""
The two AR models of the spatial lab, as glTF (.glb, for Android's Scene Viewer and the web) and USDZ (.usdz, for
iPhone and iPad AR Quick Look):

    lattice   the 3D lattice of /spatial: points within about 13 cm of the centre, the short basis LLL finds (cyan
              arrows) and the cell it spans
    bloch     a Bloch sphere, about 20 cm across: equator, meridians, axes, a white bead at |0> and a violet one at |1>,
              and a state arrow

Writes apps/web/public/models/{lattice,bloch}.{glb,usdz}. Needs numpy, trimesh and usd-core:
    pip install numpy trimesh usd-core
    python tools/make_models.py
"""

import os
import tempfile
from pathlib import Path

import numpy as np
import trimesh
from trimesh.visual.material import PBRMaterial
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, UsdUtils

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "apps" / "web" / "public" / "models"

CYAN = (0.37, 0.91, 0.95)
VIOLET = (0.55, 0.49, 1.0)
LILAC = (0.78, 0.75, 1.0)
AMBER = (0.96, 0.76, 0.42)
WHITE = (0.93, 0.94, 0.97)
GREY = (0.49, 0.52, 0.66)


def rod(a, b, radius, sections=16):
    """A cylinder from point a to point b."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    return trimesh.creation.cylinder(radius=radius, segment=np.array([a, b]), sections=sections)


def arrow(tip, radius):
    """A shaft and a cone from the origin to tip."""
    tip = np.asarray(tip, float)
    length = np.linalg.norm(tip)
    head = min(length * 0.3, radius * 7)
    base = tip * (1 - head / length)
    shaft = rod([0, 0, 0], base, radius)
    cone = trimesh.creation.cone(radius=radius * 2.6, height=head, sections=24)
    # The cone points along +z from z=0: turn it onto the arrow and move it to the base.
    cone.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], tip / length))
    cone.apply_translation(base)
    return trimesh.util.concatenate([shaft, cone])


def ring(radius, tube, normal):
    torus = trimesh.creation.torus(major_radius=radius, minor_radius=tube, major_sections=128, minor_sections=10)
    torus.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], normal))
    return torus


# Each model is a list of (name, mesh, colour, glow, opacity).
def lattice_parts():
    unit = 0.03  # 3 cm per lattice unit
    basis = np.array([[1, 1, -1], [0, 2, 1], [2, 0, 1]], float)  # what LLL finds for the page's skewed basis
    to_up = lambda v: np.array([v[0], v[2], v[1]]) * unit  # maths z is up, as on the page
    points = []
    for a in range(-6, 7):
        for b in range(-6, 7):
            for c in range(-6, 7):
                p = a * basis[0] + b * basis[1] + c * basis[2]
                if 0 < np.linalg.norm(p) <= 4.4:
                    points.append(to_up(p))
    beads = trimesh.util.concatenate([trimesh.creation.icosphere(subdivisions=2, radius=0.006).apply_translation(p) for p in points])
    origin = trimesh.creation.icosphere(subdivisions=3, radius=0.009)
    arrows = trimesh.util.concatenate([arrow(to_up(v), 0.0022) for v in basis])
    corners = [sum(basis[j] for j in range(3) if i & (1 << j)) if i else np.zeros(3) for i in range(8)]
    edges = [rod(to_up(corners[i]), to_up(corners[i | (1 << j)]), 0.0008, 8) for i in range(8) for j in range(3) if not i & (1 << j)]
    return [
        ("points", beads, LILAC, VIOLET, 1.0),
        ("origin", origin, WHITE, WHITE, 1.0),
        ("short_basis", arrows, CYAN, CYAN, 1.0),
        ("cell", trimesh.util.concatenate(edges), CYAN, CYAN, 0.6),
    ]


def bloch_parts():
    r = 0.1  # 10 cm radius
    shell = trimesh.creation.icosphere(subdivisions=4, radius=r)
    theta, phi = np.radians(55), np.radians(35)
    state = np.array([np.sin(theta) * np.cos(phi), np.sin(theta) * np.sin(phi), np.cos(theta)])
    to_up = lambda v: np.array([v[1], v[2], v[0]])  # Bloch x toward you, y right, z up, as on the page
    axes = trimesh.util.concatenate([rod(-1.12 * r * to_up(e), 1.12 * r * to_up(e), 0.0007, 8) for e in np.eye(3)])
    return [
        ("shell", shell, VIOLET, VIOLET, 0.16),
        ("equator", ring(r, 0.0012, [0, 1, 0]), CYAN, CYAN, 0.9),
        ("meridians", trimesh.util.concatenate([ring(r, 0.0007, [1, 0, 0]), ring(r, 0.0007, [0, 0, 1])]), VIOLET, VIOLET, 0.7),
        ("axes", axes, GREY, GREY, 0.8),
        ("zero", trimesh.creation.icosphere(subdivisions=2, radius=0.006).apply_translation([0, r, 0]), WHITE, WHITE, 1.0),
        ("one", trimesh.creation.icosphere(subdivisions=2, radius=0.006).apply_translation([0, -r, 0]), VIOLET, VIOLET, 1.0),
        ("state", arrow(to_up(state) * r, 0.002), CYAN, CYAN, 1.0),
        ("state_tip", trimesh.creation.icosphere(subdivisions=2, radius=0.0055).apply_translation(to_up(state) * r), AMBER, AMBER, 1.0),
    ]


def write_glb(parts, path):
    scene = trimesh.Scene()
    for name, mesh, color, glow, opacity in parts:
        material = PBRMaterial(
            name=name,
            baseColorFactor=[*color, opacity],
            emissiveFactor=[g * 0.6 for g in glow],
            metallicFactor=0.05,
            roughnessFactor=0.45,
            alphaMode="BLEND" if opacity < 1 else "OPAQUE",
            doubleSided=opacity < 1,
        )
        mesh = mesh.copy()
        mesh.visual = trimesh.visual.TextureVisuals(material=material)
        scene.add_geometry(mesh, node_name=name, geom_name=name)
    path.write_bytes(scene.export(file_type="glb"))


def write_usdz(parts, path):
    with tempfile.TemporaryDirectory() as tmp:
        usdc = os.path.join(tmp, path.stem + ".usdc")
        stage = Usd.Stage.CreateNew(usdc)
        UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
        UsdGeom.SetStageMetersPerUnit(stage, 1.0)
        root = UsdGeom.Xform.Define(stage, "/Model")
        stage.SetDefaultPrim(root.GetPrim())
        for name, mesh, color, glow, opacity in parts:
            prim = UsdGeom.Mesh.Define(stage, f"/Model/{name}")
            prim.CreatePointsAttr([Gf.Vec3f(*map(float, v)) for v in mesh.vertices])
            prim.CreateFaceVertexCountsAttr([3] * len(mesh.faces))
            prim.CreateFaceVertexIndicesAttr([int(i) for i in mesh.faces.flatten()])
            normals = prim.CreateNormalsAttr([Gf.Vec3f(*map(float, n)) for n in mesh.vertex_normals])
            prim.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
            prim.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
            prim.CreateDoubleSidedAttr(opacity < 1)
            material = UsdShade.Material.Define(stage, f"/Model/{name}_material")
            shader = UsdShade.Shader.Define(stage, f"/Model/{name}_material/surface")
            shader.CreateIdAttr("UsdPreviewSurface")
            shader.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*color))
            shader.CreateInput("emissiveColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*[g * 0.6 for g in glow]))
            shader.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(0.45)
            shader.CreateInput("metallic", Sdf.ValueTypeNames.Float).Set(0.05)
            shader.CreateInput("opacity", Sdf.ValueTypeNames.Float).Set(float(opacity))
            material.CreateSurfaceOutput().ConnectToSource(shader.ConnectableAPI(), "surface")
            UsdShade.MaterialBindingAPI.Apply(prim.GetPrim()).Bind(material)
        stage.GetRootLayer().Save()
        UsdUtils.CreateNewARKitUsdzPackage(Sdf.AssetPath(usdc), str(path))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, parts in (("lattice", lattice_parts()), ("bloch", bloch_parts())):
        write_glb(parts, OUT / f"{name}.glb")
        write_usdz(parts, OUT / f"{name}.usdz")
        sizes = ", ".join(f"{(OUT / f'{name}.{ext}').stat().st_size / 1000:.0f} kB {ext}" for ext in ("glb", "usdz"))
        print(f"{name}: {sum(len(p[1].faces) for p in parts)} triangles, {sizes}")


if __name__ == "__main__":
    main()