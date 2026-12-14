"""Shor's algorithm in Qiskit, for every circuit Shor Lab (Room 01) offers.

That is N = 15, 21 and 35, with every a in [2, N - 1] that shares no factor with N: 41 circuits. Each uses the same
registers as the lab: n = ceil(log2 N) work qubits starting in |1>, t = 2n counting qubits put in superposition, a
controlled multiplication by a^(2^j) mod N for every counting qubit j, then the inverse QFT on the counting register.

Each controlled multiplication is one permutation gate on the control qubit and the work register (y -> a*y mod N
for y < N, every other y unchanged), and Qiskit's statevector simulator applies the whole circuit exactly. The
script writes the exact probability of every counting outcome to packages/quantum/test/fixtures/qiskit-shor.json;
packages/quantum/test/qiskit.test.ts then checks that the lab's own simulator gives the same numbers.

Run from the repository root:
    .venv\\Scripts\\python.exe quantum\\shor_qiskit.py
"""

import json
import math
import time
from pathlib import Path

import numpy as np
import qiskit
from qiskit import QuantumCircuit
from qiskit.circuit.library import QFTGate, UnitaryGate
from qiskit.quantum_info import Statevector

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "packages" / "quantum" / "test" / "fixtures" / "qiskit-shor.json"
NS = (15, 21, 35)


def controlled_multiply(factor: int, N: int, n: int) -> UnitaryGate:
    """On (control, work): if the control is 1, |y> -> |factor * y mod N> for y < N; every other state unchanged.

    The gate acts on qubits [control, work_0, ..., work_(n-1)], so in Qiskit's little-endian order the basis index is
    control + 2 * y. It permutes basis states, so it is unitary.
    """
    dim = 2 ** (n + 1)
    matrix = np.zeros((dim, dim))
    for y in range(2**n):
        matrix[2 * y, 2 * y] = 1  # control 0: nothing happens
        target = (factor * y) % N if y < N else y
        matrix[1 + 2 * target, 1 + 2 * y] = 1  # control 1: multiply
    return UnitaryGate(matrix, label=f"c-x{factor} mod {N}")


def shor_circuit(N: int, a: int) -> tuple[QuantumCircuit, int, int]:
    n = math.ceil(math.log2(N))
    t = 2 * n
    circuit = QuantumCircuit(t + n, name=f"shor_N{N}_a{a}")
    circuit.x(t)  # the work register starts in |1>
    circuit.h(range(t))
    work = list(range(t, t + n))
    for j in range(t):
        circuit.append(controlled_multiply(pow(a, 2**j, N), N, n), [j, *work])
    circuit.append(QFTGate(t).inverse(), range(t))
    return circuit, n, t


def main() -> None:
    start = time.perf_counter()
    circuits = []
    for N in NS:
        for a in range(2, N):
            if math.gcd(a, N) != 1:
                continue
            circuit, n, t = shor_circuit(N, a)
            # Counting qubit 0 is the least significant bit, so index y is the integer the register reads.
            probabilities = Statevector(circuit).probabilities(qargs=list(range(t)))
            circuits.append(
                {
                    "N": N,
                    "a": a,
                    "n": n,
                    "t": t,
                    "qubits": circuit.num_qubits,
                    "probabilities": [round(float(p), 13) for p in probabilities],
                }
            )
            print(f"N = {N:2d}, a = {a:2d}: {circuit.num_qubits} qubits, total probability {probabilities.sum():.12f}")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    data = {
        "generator": "quantum/shor_qiskit.py",
        "qiskit": qiskit.__version__,
        "numpy": np.__version__,
        "rounding": "probabilities rounded to 13 decimal places",
        "circuits": circuits,
    }
    OUT.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(circuits)} circuits, Qiskit {qiskit.__version__}, {time.perf_counter() - start:.1f} s")


if __name__ == "__main__":
    main()