"""The qubit playground's check: random circuits from the playground's gate set, run through Qiskit.

For 300 random circuits on 1 to 4 qubits, each up to 16 gates from H, X, Y, Z, S, S-dagger, T, T-dagger, CX, CZ and
SWAP, Qiskit gives the exact statevector, and for every qubit its Bloch vector, from the qubit's reduced state
(partial_trace, then the expectation values of X, Y and Z). Five named circuits from the page come first.
packages/quantum/test/circuit-qiskit.test.ts runs the same circuits through the website's engine and checks both
to within 1e-12.

Writes:
    packages/quantum/test/fixtures/qiskit-circuits.json

Run from the repository root:
    .venv\\Scripts\\python.exe quantum\\playground_qiskit.py
"""

import json
from pathlib import Path

import numpy as np
import qiskit
from qiskit import QuantumCircuit
from qiskit.quantum_info import DensityMatrix, Pauli, Statevector, partial_trace

ROOT = Path(__file__).resolve().parent.parent
FIXTURE = ROOT / "packages" / "quantum" / "test" / "fixtures" / "qiskit-circuits.json"
SEED = 2026
RANDOM_CIRCUITS = 300
ONE = ["h", "x", "y", "z", "s", "sdg", "t", "tdg"]
TWO = ["cx", "cz", "swap"]
DIGITS = 13


def one(name: str, target: int) -> dict:
    return {"name": name, "target": target}


def two(name: str, control: int, target: int) -> dict:
    return {"name": name, "control": control, "target": target}


# The playground's presets, so the circuits people click first are checked by name.
NAMED = [
    ("superposition", 1, [one("h", 0)]),
    ("bell", 2, [one("h", 0), two("cx", 0, 1)]),
    ("ghz", 3, [one("h", 0), two("cx", 0, 1), two("cx", 1, 2)]),
    ("interference", 1, [one("h", 0), one("z", 0), one("h", 0)]),
    (
        "grover-2",
        2,
        [one("h", 0), one("h", 1), two("cz", 0, 1), one("h", 0), one("h", 1), one("x", 0), one("x", 1),
         two("cz", 0, 1), one("x", 0), one("x", 1), one("h", 0), one("h", 1)],
    ),
]


def random_gates(rng: np.random.Generator, n: int) -> list:
    gates = []
    for _ in range(int(rng.integers(1, 17))):
        if n >= 2 and rng.random() < 0.35:
            a, b = rng.choice(n, size=2, replace=False)
            gates.append(two(TWO[int(rng.integers(len(TWO)))], int(a), int(b)))
        else:
            gates.append(one(ONE[int(rng.integers(len(ONE)))], int(rng.integers(n))))
    return gates


def build(n: int, gates: list) -> QuantumCircuit:
    circuit = QuantumCircuit(n)
    for g in gates:
        if g["name"] in TWO:
            getattr(circuit, g["name"])(g["control"], g["target"])
        else:
            getattr(circuit, g["name"])(g["target"])
    return circuit


def bloch(state: Statevector, n: int, qubit: int) -> list:
    rho = DensityMatrix(state) if n == 1 else partial_trace(state, [q for q in range(n) if q != qubit])
    return [round(float(np.real(rho.expectation_value(Pauli(p)))), DIGITS) for p in "XYZ"]


def case(name: str, n: int, gates: list) -> dict:
    state = Statevector(build(n, gates))
    amplitudes = np.asarray(state.data)
    return {
        "name": name,
        "n": n,
        "gates": gates,
        "re": [round(float(v), DIGITS) for v in amplitudes.real],
        "im": [round(float(v), DIGITS) for v in amplitudes.imag],
        "bloch": [bloch(state, n, q) for q in range(n)],
    }


def main() -> None:
    rng = np.random.default_rng(SEED)
    cases = [case(name, n, gates) for name, n, gates in NAMED]
    for i in range(RANDOM_CIRCUITS):
        n = int(rng.integers(1, 5))
        cases.append(case(f"random-{i}", n, random_gates(rng, n)))
    FIXTURE.parent.mkdir(parents=True, exist_ok=True)
    FIXTURE.write_text(
        json.dumps({"generator": "quantum/playground_qiskit.py", "qiskit": qiskit.__version__, "seed": SEED, "cases": cases},
                   separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    by_size = ", ".join("%d on %d qubit%s" % (sum(1 for c in cases if c["n"] == n), n, "s" if n > 1 else "") for n in range(1, 5))
    print(f"{len(cases)} circuits ({by_size})")
    print(f"wrote {FIXTURE.relative_to(ROOT)} ({FIXTURE.stat().st_size / 1000:.0f} kB), Qiskit {qiskit.__version__}")


if __name__ == "__main__":
    main()