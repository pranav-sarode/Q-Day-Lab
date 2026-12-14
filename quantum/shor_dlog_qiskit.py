"""Shor's algorithm for a discrete logarithm, at toy size, in Qiskit: the attack on Diffie-Hellman and elliptic-curve
keys, on a group small enough to simulate exactly.

The puzzle: find x with 3^x = 7 (mod 17). 3 generates all 16 non-zero numbers mod 17, so exactly one x in 0..15
works. The circuit is not told it; the script finds it by brute force only to check the answer.

The circuit, 13 qubits:
  a, b  4 qubits each, put into an even superposition of all 256 pairs (a, b) by Hadamards;
  w     5 qubits holding a number mod 17, starting at 1;
  w becomes 3^a * 7^b mod 17, by 8 controlled multiplications: by 3, 9, 13, 16 (the powers 3^(2^j)) controlled by the
        bits of a, and by 7, 15, 4, 16 controlled by the bits of b;
  an inverse quantum Fourier transform on a and on b; then a and b are measured, giving c and d.

Because 7 = 3^x, w = 3^(a + x*b), and interference keeps only the pairs with d = c*x (mod 16): every outcome is a
linear equation for x. When c is odd it has exactly one solution, x = d * c^-1 (mod 16). That is half of all shots.

Toy in two ways, both visible in the drawing: the group has 16 elements, where X25519's has about 2^252, and each
multiplication is given to Qiskit as a 32 x 32 permutation box instead of being built from adders. The Fourier
transforms, the phase kickback and the classical finish are the real algorithm.

Writes:
    apps/web/src/data/qiskit-dlog.json    exact chances of every outcome, 4,096 shots on Qiskit Aer (no noise), and
                                          the size of the circuit compiled for IBM Kingston
    apps/web/src/assets/qiskit-dlog.svg   Qiskit's drawing of the circuit

Run from the repository root:
    .venv\\Scripts\\python.exe quantum\\shor_dlog_qiskit.py
"""

import json
import time
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
matplotlib.rcParams["svg.hashsalt"] = "q-day-lab"
import matplotlib.pyplot as plt
import numpy as np
import qiskit
import qiskit_aer
import qiskit_ibm_runtime
from qiskit import ClassicalRegister, QuantumCircuit, QuantumRegister, transpile
from qiskit.circuit.library import QFTGate, UnitaryGate
from qiskit.quantum_info import Statevector
from qiskit_aer import AerSimulator
from qiskit_ibm_runtime.fake_provider import FakeKingston

from shor15_circuit import STYLE
from shor15_noise import SEED_SIMULATOR, SEED_TRANSPILER, SHOTS, no_error_chance

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "apps" / "web" / "src" / "data" / "qiskit-dlog.json"
SVG = ROOT / "apps" / "web" / "src" / "assets" / "qiskit-dlog.svg"
P, G, H = 17, 3, 7
BITS = 4  # the group has 16 = 2^4 elements, so 4 qubits per exponent and exact Fourier peaks
ORDER = 2**BITS
WORK = 5  # enough to hold 0..31


def times(m: int) -> UnitaryGate:
    """|y> -> |m*y mod 17> for y = 1..16. The other basis states (0 and 17..31) are left alone, so it is a permutation."""
    dim = 2**WORK
    matrix = np.zeros((dim, dim))
    for y in range(dim):
        matrix[(m * y) % P if 1 <= y < P else y, y] = 1
    return UnitaryGate(matrix, label=f"\u00d7{m} mod 17")


def build(measure: bool = True) -> QuantumCircuit:
    a, b, w = QuantumRegister(BITS, "a"), QuantumRegister(BITS, "b"), QuantumRegister(WORK, "w")
    registers = [a, b, w] + ([ClassicalRegister(BITS, "c"), ClassicalRegister(BITS, "d")] if measure else [])
    circuit = QuantumCircuit(*registers, name="shor_dlog_17")
    circuit.h(a)
    circuit.h(b)
    circuit.x(w[0])  # w = 1
    for j in range(BITS):
        circuit.append(times(pow(G, 2**j, P)).control(1), [a[j], *w])
    for j in range(BITS):
        circuit.append(times(pow(H, 2**j, P)).control(1), [b[j], *w])
    inverse_qft = QFTGate(BITS).inverse()
    inverse_qft.label = "QFT\u2020"
    circuit.append(inverse_qft, a)
    circuit.append(inverse_qft, b)
    if measure:
        circuit.measure(a, circuit.cregs[0])
        circuit.measure(b, circuit.cregs[1])
    return circuit


def solve(c: int, d: int) -> list:
    """Every x in 0..15 with c*x = d (mod 16): one value when c is odd, several when c is even, all 16 when c = d = 0."""
    return [x for x in range(ORDER) if (c * x - d) % ORDER == 0]


def main() -> None:
    x_true = next(x for x in range(ORDER) if pow(G, x, P) == H)

    # 1. Exact chances of every (c, d), from Qiskit's statevector, the work register left unmeasured.
    circuit = build(measure=False)
    probabilities = Statevector(circuit).probabilities(qargs=list(range(2 * BITS)))  # index = c + 16 d
    exact = [[i % ORDER, i // ORDER, round(float(p), 12)] for i, p in enumerate(probabilities) if p > 1e-12]
    assert all((c * x_true - d) % ORDER == 0 for c, d, _ in exact), "an outcome breaks d = c*x (mod 16)"
    print(f"exact: {len(exact)} possible outcomes, all with d = c*x (mod 16), each with chance {exact[0][2]:.4f}")

    # 2. 4,096 shots on Qiskit Aer's simulator, without noise.
    simulator = AerSimulator()
    compiled = transpile(build(), simulator, seed_transpiler=SEED_TRANSPILER)
    result = simulator.run(compiled, shots=SHOTS, seed_simulator=SEED_SIMULATOR).result()
    counts = {}
    for key, n in result.get_counts().items():
        d_bits, c_bits = key.split()  # Qiskit prints the last classical register first
        c, d = int(c_bits, 2), int(d_bits, 2)
        counts[(c, d)] = counts.get((c, d), 0) + n
    named = sum(n for (c, d), n in counts.items() if c % 2 == 1)
    recovered = sorted({solve(c, d)[0] for (c, d) in counts if c % 2 == 1})
    print(f"Aer: {SHOTS} shots, {named / SHOTS:.1%} with odd c, and those give x = {recovered}; brute force says x = {x_true}")

    # 3. The same circuit compiled for IBM Kingston: how big it gets on a real chip.
    started = time.time()
    backend = FakeKingston()
    chip = transpile(build(), backend, optimization_level=1, seed_transpiler=SEED_TRANSPILER)
    two_qubit = int(chip.count_ops().get("cz", 0))
    chance = no_error_chance(chip, backend)
    print(f"IBM Kingston: {two_qubit} two-qubit gates, depth {chip.depth()}, no-error chance {chance:.3g} ({time.time() - started:.0f} s)")

    data = {
        "generator": "quantum/shor_dlog_qiskit.py",
        "qiskit": qiskit.__version__,
        "aer": qiskit_aer.__version__,
        "runtime": qiskit_ibm_runtime.__version__,
        "p": P,
        "g": G,
        "h": H,
        "order": ORDER,
        "qubits": circuit.num_qubits,
        "multipliers": {"a": [pow(G, 2**j, P) for j in range(BITS)], "b": [pow(H, 2**j, P) for j in range(BITS)]},
        "exact": exact,
        "shots": SHOTS,
        "counts": [[c, d, n] for (c, d), n in sorted(counts.items())],
        "check": {"bruteForce": x_true},
        "kingston": {
            "calibrated": backend.properties().last_update_date.date().isoformat(),
            "twoQubitGates": two_qubit,
            "depth": chip.depth(),
            "noErrorChance": float(f"{chance:.3g}"),
        },
    }
    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {DATA.relative_to(ROOT)}")

    figure = build().draw("mpl", style=STYLE, fold=-1)
    SVG.parent.mkdir(parents=True, exist_ok=True)
    figure.savefig(SVG, format="svg", bbox_inches="tight", facecolor=STYLE["backgroundcolor"], metadata={"Date": None})
    plt.close(figure)
    print(f"wrote {SVG.relative_to(ROOT)}")


if __name__ == "__main__":
    main()