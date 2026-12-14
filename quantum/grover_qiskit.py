"""Grover's search in Qiskit: the check on the website's engine, the circuit drawing, and the run under IBM noise.

1. For 3, 4 and 5 qubits (8, 16 and 32 keys), every secret key, and from 0 up to two steps past the best number of
   Grover steps, Qiskit's exact statevector gives the probability of every key. The circuits use Qiskit's own
   grover_operator. packages/quantum/test/grover-qiskit.test.ts checks the website's engine against these numbers.
2. Qiskit draws the 3-qubit circuit for secret key 101 with 2 steps, the best number for 8 keys, built from an oracle
   box and a diffuser box (checked against grover_operator).
3. That circuit with 1, 2 and 3 steps runs 4,096 times each under the noise model of IBM Kingston, the same
   calibration snapshot as shor15_noise.py. Pure guessing would find the key 1 time in 8.

Writes:
    packages/quantum/test/fixtures/qiskit-grover.json
    apps/web/src/assets/qiskit-grover.svg
    apps/web/src/data/qiskit-grover.json

Run from the repository root:
    .venv\\Scripts\\python.exe quantum\\grover_qiskit.py
"""

import json
import math
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
matplotlib.rcParams["svg.hashsalt"] = "q-day-lab"
import matplotlib.pyplot as plt
import numpy as np
import qiskit
import qiskit_aer
from qiskit import ClassicalRegister, QuantumCircuit, QuantumRegister, transpile
from qiskit.circuit.library import grover_operator
from qiskit.quantum_info import Statevector
from qiskit_aer import AerSimulator
from qiskit_ibm_runtime.fake_provider import FakeKingston

from shor15_circuit import STYLE
from shor15_noise import SEED_SIMULATOR, SEED_TRANSPILER, SHOTS, no_error_chance

ROOT = Path(__file__).resolve().parent.parent
FIXTURE = ROOT / "packages" / "quantum" / "test" / "fixtures" / "qiskit-grover.json"
SVG = ROOT / "apps" / "web" / "src" / "assets" / "qiskit-grover.svg"
DATA = ROOT / "apps" / "web" / "src" / "data" / "qiskit-grover.json"
SIZES = (3, 4, 5)
HARDWARE_N = 3
HARDWARE_KEY = 0b101
HARDWARE_STEPS = (1, 2, 3)


def best_steps(n: int) -> int:
    return math.floor(math.pi / (4 * math.asin(1 / math.sqrt(2**n))))


def flip_sign(n: int, key: int) -> QuantumCircuit:
    """Phase oracle: |key> picks up a minus sign, every other basis state is unchanged. Qubit q holds bit q of the key."""
    circuit = QuantumCircuit(n, name="oracle")
    zeros = [q for q in range(n) if not (key >> q) & 1]
    if zeros:
        circuit.x(zeros)
    circuit.h(n - 1)
    circuit.mcx(list(range(n - 1)), n - 1)
    circuit.h(n - 1)
    if zeros:
        circuit.x(zeros)
    return circuit


def diffuser(n: int) -> QuantumCircuit:
    """Reflection about the uniform superposition (up to a global sign, which no measurement can see)."""
    circuit = QuantumCircuit(n, name="diffuser")
    circuit.h(range(n))
    circuit.x(range(n))
    circuit.h(n - 1)
    circuit.mcx(list(range(n - 1)), n - 1)
    circuit.h(n - 1)
    circuit.x(range(n))
    circuit.h(range(n))
    return circuit


def library_circuit(n: int, key: int, steps: int) -> QuantumCircuit:
    """Hadamards, then Qiskit's grover_operator for this oracle, repeated."""
    circuit = QuantumCircuit(n)
    circuit.h(range(n))
    step = grover_operator(flip_sign(n, key))
    for _ in range(steps):
        circuit.compose(step, inplace=True)
    return circuit


def boxed_circuit(n: int, key: int, steps: int, measure: bool = True) -> QuantumCircuit:
    """The same algorithm drawn as boxes: Hadamards, then an oracle box and a diffuser box per step."""
    keys = QuantumRegister(n, "key")
    registers = [keys] + ([ClassicalRegister(n, "out")] if measure else [])
    circuit = QuantumCircuit(*registers, name=f"grover_{key:0{n}b}_{steps}")
    circuit.h(keys)
    oracle = flip_sign(n, key).to_gate(label=f"oracle {key:0{n}b}")
    diffuse = diffuser(n).to_gate(label="diffuser")
    for _ in range(steps):
        circuit.append(oracle, keys)
        circuit.append(diffuse, keys)
    if measure:
        circuit.measure(keys, circuit.clbits)
    return circuit


def probabilities(circuit: QuantumCircuit) -> np.ndarray:
    return Statevector(circuit).probabilities()


def main() -> None:
    # 1. Exact probabilities from Qiskit's grover_operator, for every case the website offers.
    cases = []
    for n in SIZES:
        for key in range(2**n):
            for steps in range(best_steps(n) + 3):
                p = probabilities(library_circuit(n, key, steps))
                cases.append({"n": n, "key": key, "steps": steps, "probabilities": [round(float(v), 13) for v in p]})
    FIXTURE.parent.mkdir(parents=True, exist_ok=True)
    FIXTURE.write_text(
        json.dumps(
            {
                "generator": "quantum/grover_qiskit.py",
                "qiskit": qiskit.__version__,
                "rounding": "probabilities rounded to 13 decimal places",
                "cases": cases,
            },
            separators=(",", ":"),
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"wrote {FIXTURE.relative_to(ROOT)}: {len(cases)} cases for {', '.join(str(2**n) for n in SIZES)} keys")

    # 2. The boxed circuit gives the same numbers as grover_operator, then Qiskit draws it.
    for steps in range(best_steps(HARDWARE_N) + 3):
        gap = np.max(np.abs(probabilities(boxed_circuit(HARDWARE_N, HARDWARE_KEY, steps, measure=False)) - probabilities(library_circuit(HARDWARE_N, HARDWARE_KEY, steps))))
        assert gap < 1e-12, f"boxed circuit differs from grover_operator by {gap} at {steps} steps"
    style = {**STYLE, "displaycolor": {**STYLE["displaycolor"], "oracle": ["#F5C26B", "#07080D"], "diffuser": ["#8B7CFF", "#07080D"]}}
    figure = boxed_circuit(HARDWARE_N, HARDWARE_KEY, best_steps(HARDWARE_N)).draw("mpl", style=style, fold=-1)
    SVG.parent.mkdir(parents=True, exist_ok=True)
    figure.savefig(SVG, format="svg", bbox_inches="tight", facecolor=STYLE["backgroundcolor"], metadata={"Date": None})
    plt.close(figure)
    print(f"wrote {SVG.relative_to(ROOT)}")

    # 3. Under IBM Kingston's noise.
    backend = FakeKingston()
    simulator = AerSimulator.from_backend(backend)
    runs = []
    for steps in HARDWARE_STEPS:
        circuit = boxed_circuit(HARDWARE_N, HARDWARE_KEY, steps)
        compiled = transpile(circuit, backend, optimization_level=3, seed_transpiler=SEED_TRANSPILER)
        result = simulator.run(compiled, shots=SHOTS, seed_simulator=SEED_SIMULATOR).result()
        counts = [0] * 2**HARDWARE_N
        for bits, k in result.get_counts().items():
            counts[int(bits, 2)] += k
        ideal = probabilities(boxed_circuit(HARDWARE_N, HARDWARE_KEY, steps, measure=False))
        run = {
            "steps": steps,
            "ideal": [round(float(v), 12) for v in ideal],
            "counts": counts,
            "onKey": round(counts[HARDWARE_KEY] / SHOTS, 4),
            "twoQubitGates": int(compiled.count_ops().get("cz", 0)),
            "noErrorChance": round(no_error_chance(compiled, backend), 4),
        }
        runs.append(run)
        print(f"{steps} step{'' if steps == 1 else 's'}: ideal {ideal[HARDWARE_KEY]:.1%}, noise model {run['onKey']:.1%} of {SHOTS} shots on 101, {run['twoQubitGates']} two-qubit gates")

    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(
        json.dumps(
            {
                "generator": "quantum/grover_qiskit.py",
                "qiskit": qiskit.__version__,
                "aer": qiskit_aer.__version__,
                "backend": {
                    "name": backend.name,
                    "chip": backend.name.replace("fake_", "ibm_"),
                    "qubits": backend.num_qubits,
                    "calibrated": backend.properties().last_update_date.date().isoformat(),
                },
                "qubits": HARDWARE_N,
                "key": HARDWARE_KEY,
                "shots": SHOTS,
                "seeds": {"transpiler": SEED_TRANSPILER, "simulator": SEED_SIMULATOR},
                "runs": runs,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"wrote {DATA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()