"""
One 3D object per room, each a model you can turn on the page, put on a desk in AR and float in front of you in VR.
Every model rests on y = 0 and is centred on x and z, in metres, about 20 to 30 cm across:

    threat_z10, threat_z20    Room 00: Mosca's inequality as two towers, x + y years against z years to Q-Day
    shor_15, shor_21, shor_35 Room 01: a^x mod N wound around a cylinder of the N possible values; the period r shows
                              as the amber beads (value 1) stacking up in one straight line
    grover_r0 ... grover_r4   Interlude: 32 items as a 4 x 8 city of bars, height = chance of reading each item,
                              after 0 to 4 rounds of Grover's algorithm
    lattice_long, lattice_short Room 02: the same lattice with two bases, the long skewed one and the short one LLL finds
    attack_cliff              Room 03: real runs of the primal attack, n = 16 to 88, five seeds each; cyan bars
                              recovered the secret, red ones did not; height = LLL time
    kyber_module              Room 04: real ML-KEM-768 key generation, t = A s + e, every polynomial a ring of 256 bars
    proof_wall                Room 05: one cube per NIST ACVP test vector, 240 in all, for ML-KEM-512, -768, -1024

The real inputs are in tools/data: the ML-KEM-768 key generation trace for NIST's first ML-KEM-768 keyGen vector
(made with packages/kyber), the attack runs (packages/attack, seed = 1000 n + trial) and the ACVP results
(packages/proof). Next to each model goes <name>.labels.json, the page's labels and where they sit.

    pip install numpy trimesh usd-core
    python tools/make_room_models.py
"""

import json
from pathlib import Path

import numpy as np
import trimesh

from make_models import AMBER, CYAN, GREY, LILAC, OUT, VIOLET, WHITE, arrow, ring, rod, write_glb, write_usdz

DATA = Path(__file__).resolve().parent / "data"
RED = (1.0, 0.42, 0.48)
GREEN = (0.33, 0.87, 0.63)
INK = (0.09, 0.1, 0.14)


def box(size, at):
    return trimesh.creation.box(extents=size).apply_translation(at)


def bead(at, radius, detail=1):
    return trimesh.creation.icosphere(subdivisions=detail, radius=radius).apply_translation(at)


def thin_ring(radius, tube):
    """A light flat ring: fewer sections than make_models.ring, for the many guide rings of the Kyber module."""
    return trimesh.creation.torus(major_radius=radius, minor_radius=tube, major_sections=64, minor_sections=4)


def join(meshes):
    meshes = [m for m in meshes if m is not None]
    return trimesh.util.concatenate(meshes) if meshes else None


def finish(parts, labels):
    """Rest the model on y = 0 and centre it on x and z, moving the labels with it."""
    meshes = [p[1] for p in parts if p[1] is not None]
    lo = np.min([m.bounds[0] for m in meshes], axis=0)
    hi = np.max([m.bounds[1] for m in meshes], axis=0)
    shift = np.array([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])
    for p in parts:
        if p[1] is not None:
            p[1].apply_translation(shift)
    moved = [{"text": t, "at": [round(float(v), 4) for v in np.asarray(at) + shift]} for t, at in labels]
    return [p for p in parts if p[1] is not None], moved


# ---------- Room 00: Mosca's inequality ----------

def threat(z):
    x, y, year = 10, 5, 0.012
    side, gap = 0.03, 0.0014
    def block(column, k):
        return box([side, year - gap, side], [column, (k + 0.5) * year, 0])
    left, right = -0.032, 0.032
    shelf = [block(left, k) for k in range(x) if k < z]
    move = [block(left, k) for k in range(x, x + y) if k < z]
    exposed = [block(left, k) for k in range(x + y) if k >= z]
    quantum = [block(right, k) for k in range(z)]
    line = box([0.13, 0.0012, 0.06], [0, z * year, 0])
    base = box([0.15, 0.005, 0.075], [0, -0.0035, 0])
    parts = [
        ("base", base, INK, INK, 1.0),
        ("shelf_life_x", join(shelf), VIOLET, VIOLET, 1.0),
        ("migration_y", join(move), CYAN, CYAN, 1.0),
        ("exposed", join(exposed), RED, RED, 1.0),
        ("time_to_qday_z", join(quantum), WHITE, GREY, 1.0),
        ("qday_line", line, RED, RED, 0.35),
    ]
    labels = [
        ("x + y", [left, (x + y) * year + 0.012, 0]),
        ("z", [right, z * year + 0.012, 0]),
        (f"Q-Day: {z} years", [0.08, z * year, 0]),
    ]
    if x + y > z:
        labels.append((f"{x + y - z} years exposed", [left - 0.075, (z + (x + y - z) / 2) * year, 0]))
    return finish(parts, labels)


# ---------- Room 01: Shor's hidden rhythm ----------

def shor(n, a):
    steps, radius, rise = 24, 0.07, 0.0085
    values = [pow(a, x, n) for x in range(steps + 1)]
    r = next(k for k in range(1, n) if pow(a, k, n) == 1)
    angle = lambda v: 2 * np.pi * v / n
    where = lambda x: np.array([radius * np.cos(angle(values[x])), x * rise, radius * np.sin(angle(values[x]))])
    ticks = [bead([radius * np.cos(angle(v)), 0, radius * np.sin(angle(v))], 0.0018) for v in range(n) if v != 1]
    one = np.array([radius * np.cos(angle(1)), 0, radius * np.sin(angle(1))])
    parts = [
        ("residues", join([ring(radius, 0.0006, [0, 1, 0])] + ticks), GREY, GREY, 0.8),
        ("axis", rod([0, 0, 0], [0, steps * rise, 0], 0.0007, 8), GREY, GREY, 0.45),
        ("path", join([rod(where(x), where(x + 1), 0.0011, 8) for x in range(steps)]), LILAC, VIOLET, 0.85),
        ("values", join([bead(where(x), 0.0042) for x in range(steps + 1) if values[x] != 1]), CYAN, CYAN, 1.0),
        ("value_one", join([bead(where(x), 0.0052) for x in range(steps + 1) if values[x] == 1]), AMBER, AMBER, 1.0),
        ("rhythm", rod(one, one + [0, steps * rise, 0], 0.0009, 8), AMBER, AMBER, 0.5),
    ]
    labels = [
        (f"1 again every r = {r} steps", one + [0.0, steps * rise + 0.014, 0.0]),
        ("x = 0", where(0) + [0.012, 0, 0]),
        (f"x = {steps}", where(steps) + [0.012, 0, 0]),
    ]
    return finish(parts, labels), r


# ---------- Interlude: Grover's amplitude city ----------

def grover(rounds):
    n, marked, pitch, side = 32, 21, 0.022, 0.016
    theta = np.arcsin(1 / np.sqrt(n))
    p_marked = np.sin((2 * rounds + 1) * theta) ** 2
    p_other = (1 - p_marked) / (n - 1)
    height = lambda p: 0.003 + 0.18 * p
    others, star = [], None
    for i in range(n):
        row, col = divmod(i, 8)
        px, pz = (col - 3.5) * pitch, (row - 1.5) * pitch
        h = height(p_marked if i == marked else p_other)
        bar = box([side, h, side], [px, h / 2, pz])
        if i == marked:
            star = bar
            top = [px + 0.03, max(h * 0.62, 0.02), pz]
        else:
            others.append(bar)
    base = box([8 * pitch + 0.012, 0.005, 4 * pitch + 0.012], [0, -0.0035, 0])
    parts = [
        ("base", base, INK, INK, 1.0),
        ("other_items", join(others), LILAC, VIOLET, 1.0),
        ("marked_item", star, AMBER, AMBER, 1.0),
    ]
    pct = lambda p: f"{100 * p:.1f}%" if p >= 0.001 else f"{100 * p:.3f}%"
    labels = [(f"marked item: {pct(p_marked)}", top), (f"each other item: {pct(p_other)}", [-4 * pitch, 0.02, -2.4 * pitch])]
    return finish(parts, labels), p_marked


# ---------- Room 02: one lattice, two bases ----------

SKEWED = np.array([[5, 1, 5], [7, 3, 7], [13, 3, 14]], float)
SHORT = np.array([[1, 1, -1], [0, 2, 1], [2, 0, 1]], float)


def lattice(which):
    unit, reach = 0.01, 8.0
    up = lambda v: np.array([v[0], v[2], v[1]]) * unit
    assert abs(round(np.linalg.det(SKEWED))) == abs(round(np.linalg.det(SHORT))) == 8
    # Same lattice: each skewed vector is a whole-number mix of the short ones.
    mix = SKEWED @ np.linalg.inv(SHORT)
    assert np.allclose(mix, np.round(mix))
    points = []
    span = range(-12, 13)
    for a in span:
        for b in span:
            for c in span:
                p = a * SHORT[0] + b * SHORT[1] + c * SHORT[2]
                if 0 < np.linalg.norm(p) <= reach:
                    points.append(up(p))
    basis = SKEWED if which == "long" else SHORT
    color = AMBER if which == "long" else CYAN
    corners = [sum(basis[j] for j in range(3) if i & (1 << j)) if i else np.zeros(3) for i in range(8)]
    edges = [rod(up(corners[i]), up(corners[i | (1 << j)]), 0.0006, 8) for i in range(8) for j in range(3) if not i & (1 << j)]
    parts = [
        ("points", join([bead(p, 0.002) for p in points]), LILAC, VIOLET, 1.0),
        ("origin", bead([0, 0, 0], 0.0042, 2), WHITE, WHITE, 1.0),
        ("basis", join([arrow(up(v), 0.0018) for v in basis]), color, color, 1.0),
        ("cell", join(edges), color, color, 0.45),
    ]
    lengths = [np.linalg.norm(v) for v in basis]
    labels = [(f"|b{i + 1}| = {lengths[i]:.1f}", up(basis[i]) * 1.06) for i in range(3)]
    return finish(parts, labels)


# ---------- Room 03: where the attack stops ----------

def attack():
    runs = json.loads((DATA / "attack-cliff.json").read_text())
    ns = sorted({r["n"] for r in runs})
    longest = max(r["ms"] for r in runs)
    pitch_x, pitch_z, side = 0.021, 0.02, 0.014
    won, lost, ticks = [], [], []
    for r in runs:
        col = ns.index(r["n"])
        px, pz = (col - (len(ns) - 1) / 2) * pitch_x, (r["trial"] - 2) * pitch_z
        h = 0.004 + 0.16 * r["ms"] / longest
        (won if r["recovered"] else lost).append(box([side, h, side], [px, h / 2, pz]))
    for col in range(len(ns)):
        ticks.append(bead([(col - (len(ns) - 1) / 2) * pitch_x, 0.002, 3.2 * pitch_z], 0.0018))
    # The wall between the last n that mostly works and the first that mostly fails.
    rate = {n: sum(r["recovered"] for r in runs if r["n"] == n) / sum(1 for r in runs if r["n"] == n) for n in ns}
    edge = next(i for i, n in enumerate(ns) if rate[n] < 0.5)
    wall_x = (edge - 0.5 - (len(ns) - 1) / 2) * pitch_x
    base = box([len(ns) * pitch_x + 0.012, 0.005, 5 * pitch_z + 0.03], [0, -0.0035, 0.004])
    parts = [
        ("base", base, INK, INK, 1.0),
        ("recovered", join(won), CYAN, CYAN, 1.0),
        ("failed", join(lost), RED, RED, 1.0),
        ("n_ticks", join(ticks), WHITE, WHITE, 1.0),
        ("where_it_stops", box([0.0012, 0.17, 5 * pitch_z + 0.01], [wall_x, 0.085, 0]), RED, RED, 0.2),
    ]
    labels = [(f"n = {n}", [(i - (len(ns) - 1) / 2) * pitch_x, 0.0, 3.9 * pitch_z]) for i, n in enumerate(ns) if i % 2 == 0 or i == len(ns) - 1]
    labels.append(("where it stops", [wall_x, 0.185, 0]))
    return finish(parts, labels), rate


# ---------- Room 04: ML-KEM-768's module lattice ----------

Q = 3329


def negacyclic(f, g):
    """f * g in Z_q[X] / (X^256 + 1)."""
    out = np.zeros(256, dtype=np.int64)
    f, g = np.asarray(f, np.int64), np.asarray(g, np.int64)
    for i in range(256):
        if f[i] == 0:
            continue
        rolled = np.roll(g, i)
        rolled[:i] *= -1
        out += f[i] * rolled
    return np.mod(out, Q)


def kyber():
    d = json.loads((DATA / "kyber768-keygen.json").read_text())
    A, s, e, t = d["A"], d["s"], d["e"], d["t"]
    centre = lambda v: ((np.asarray(v) + Q // 2) % Q) - Q // 2
    for i in range(3):
        acc = np.mod(np.asarray(e[i], np.int64), Q)
        for j in range(3):
            acc = np.mod(acc + negacyclic(np.mod(A[i][j], Q), np.mod(s[j], Q)), Q)
        assert np.array_equal(centre(acc), centre(t[i])), "t is not A s + e"
    radius, tall, small = 0.016, 0.022, 0.0016
    columns = [0.0, 0.041, 0.082, 0.135, 0.177, 0.231]
    rows = [-0.043, 0.0, 0.043]
    ups, downs, guides = [], [], []
    beads_by_value = {v: [] for v in range(-2, 3)}
    def crown(poly, cx, cz):
        for k, c in enumerate(poly):
            ang = 2 * np.pi * k / 256
            px, pz = cx + radius * np.cos(ang), cz + radius * np.sin(ang)
            h = max(abs(c) / (Q // 2) * tall, 0.0004)
            (ups if c >= 0 else downs).append(box([0.0009, h, 0.0013], [px, h / 2 if c >= 0 else -h / 2, pz]))
    def small_ring(poly, cx, cz):
        for k, c in enumerate(poly):
            ang = 2 * np.pi * k / 256
            beads_by_value[int(c)].append(bead([cx + radius * np.cos(ang), c * small, cz + radius * np.sin(ang)], 0.0009, 0))
    for i, cz in enumerate(rows):
        for j in range(3):
            crown(A[i][j], columns[j], cz)
        small_ring(s[i], columns[3], cz)
        small_ring(e[i], columns[4], cz)
        crown(t[i], columns[5], cz)
        for cx in columns:
            guides.append(thin_ring(radius, 0.00035).apply_translation([cx, 0, cz]))
    mid = rows[1]
    dot = bead([(columns[2] + columns[3]) / 2, 0, mid], 0.0022, 2)
    plus = join([rod([(columns[3] + columns[4]) / 2 - 0.004, 0, mid], [(columns[3] + columns[4]) / 2 + 0.004, 0, mid], 0.0008, 8),
                 rod([(columns[3] + columns[4]) / 2, 0, mid - 0.004], [(columns[3] + columns[4]) / 2, 0, mid + 0.004], 0.0008, 8)])
    eq = join([rod([(columns[4] + columns[5]) / 2 - 0.004, 0, mid + dz], [(columns[4] + columns[5]) / 2 + 0.004, 0, mid + dz], 0.0008, 8) for dz in (-0.0018, 0.0018)])
    colors = {-2: VIOLET, -1: LILAC, 0: GREY, 1: CYAN, 2: AMBER}
    parts = [
        ("rings", join(guides), GREY, GREY, 0.55),
        ("coefficients_up", join(ups), CYAN, CYAN, 1.0),
        ("coefficients_down", join(downs), VIOLET, VIOLET, 1.0),
        ("signs", join([dot, plus, eq]), WHITE, WHITE, 1.0),
    ] + [(f"small_{'m' if v < 0 else ''}{abs(v)}", join(beads_by_value[v]), colors[v], colors[v], 1.0) for v in range(-2, 3)]
    labels = [
        ("A, 3 x 3", [columns[1], 0.034, rows[0] - 0.028]),
        ("s", [columns[3], 0.02, rows[0] - 0.028]),
        ("e", [columns[4], 0.02, rows[0] - 0.028]),
        ("t = A s + e", [columns[5], 0.034, rows[0] - 0.028]),
    ]
    # Lift the whole module so the lower half of each crown sits above the desk.
    parts = [(n, m.apply_translation([0, tall, 0]) if m is not None else None, c, g, o) for n, m, c, g, o in parts]
    labels = [(text, np.asarray(at) + [0, tall, 0]) for text, at in labels]
    return finish(parts, labels)


# ---------- Room 05: the proof wall ----------

KINDS = ["keyGen", "encapsulation", "decapsulation", "encapsulationKeyCheck", "decapsulationKeyCheck"]
SETS = ["ML-KEM-512", "ML-KEM-768", "ML-KEM-1024"]


def proof():
    rows = json.loads((DATA / "acvp-results.json").read_text())
    assert len(rows) == 240 and all(r[3] for r in rows), "every vector must pass"
    pitch, side, band_gap, wall_gap = 0.012, 0.0095, 0.004, 0.02
    cubes, ledges = [], []
    width = 5 * pitch
    for w, name in enumerate(SETS):
        x0 = (w - 1) * (width + wall_gap)
        y = 0.0
        # Stacked from the bottom, so key generation ends up on top.
        for kind in reversed(KINDS):
            count = sum(1 for r in rows if r[0] == kind and r[1] == name)
            lines = -(-count // 5)
            for k in range(count):
                row, col = divmod(k, 5)
                cubes.append(box([side, side, side], [x0 + (col - 2) * pitch, y + (lines - 1 - row + 0.5) * pitch, 0]))
            y += lines * pitch + band_gap
    top = y
    plinth = box([3 * width + 2 * wall_gap + 0.02, 0.008, 0.035], [0, -0.006, 0])
    parts = [("plinth", plinth, INK, INK, 1.0), ("passed", join(cubes), GREEN, GREEN, 1.0)]
    labels = [(name, [(w - 1) * (width + wall_gap), top + 0.008, 0]) for w, name in enumerate(SETS)]
    labels.append(("240 of 240 passed", [0, -0.02, 0.02]))
    return finish(parts, labels)


def save(name, built):
    parts, labels = built
    write_glb(parts, OUT / f"{name}.glb")
    write_usdz(parts, OUT / f"{name}.usdz")
    (OUT / f"{name}.labels.json").write_text(json.dumps(labels))
    tris = sum(len(p[1].faces) for p in parts)
    print(f"{name}: {tris} triangles, {(OUT / f'{name}.glb').stat().st_size / 1000:.0f} kB glb, {(OUT / f'{name}.usdz').stat().st_size / 1000:.0f} kB usdz")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for z in (10, 20):
        save(f"threat_z{z}", threat(z))
    for n, a in ((15, 7), (21, 2), (35, 2)):
        built, r = shor(n, a)
        save(f"shor_{n}", built)
    for k in range(5):
        built, p = grover(k)
        save(f"grover_r{k}", built)
    save("lattice_long", lattice("long"))
    save("lattice_short", lattice("short"))
    built, rate = attack()
    save("attack_cliff", built)
    save("kyber_module", kyber())
    save("proof_wall", proof())


if __name__ == "__main__":
    main()