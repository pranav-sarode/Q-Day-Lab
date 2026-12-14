"""Shor's algorithm for N = 15, a = 7, wired small enough for a real quantum computer.

Seven qubits: 3 counting qubits and a 4-qubit work register that starts in |1>. The controlled multiplications are
built by hand from swaps and NOT gates, using the fact that 16 = 1 (mod 15): multiplying by 2 just rotates the four
bits, so multiplying by 4 rotates them by two places, and multiplying by 7 rotates them by one place to the right and
then flips every bit. That trick only exists for N = 15, so this circuit factors 15 and nothing else. The third
multiplication would be by 7^4 mod 15 = 1, which does nothing, so it needs no gates.

This script checks the hand-built circuit against the general construction in shor_qiskit.py (same probabilities to
within 1e-12), draws it with Qiskit, and writes:
    apps/web/src/assets/qiskit-shor-15-7.svg   the circuit diagram
    apps/web/src/data/qiskit-shor15.json        its size and its exact output

Run from the repository root:
    .venv\\Scripts\\python.exe quantum\\shor15_circuit.py
"""

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
matplotlib.rcParams["svg.hashsalt"] = "q-day-lab"
import matplotlib.pyplot as plt
import numpy as np
import qiskit
from qiskit import ClassicalRegister, QuantumCircuit, QuantumRegister, transpile
from qiskit.circuit.library import QFTGate
from qiskit.quantum_info import Statevector

from shor_qiskit import controlled_multiply

ROOT = Path(__file__).resolve().parent.parent
SVG = ROOT / "apps" / "web" / "src" / "assets" / "qiskit-shor-15-7.svg"
DATA = ROOT / "apps" / "web" / "src" / "data" / "qiskit-shor15.json"
COUNTING = 3
WORK = 4


def build(measure: bool = True) -> QuantumCircuit:
    """Counting qubits 0-2, then work qubits 3-6 (qubit 3 holds the work register's lowest bit)."""
    count = QuantumRegister(COUNTING, "count")
    work = QuantumRegister(WORK, "work")
    registers = [count, work] + ([ClassicalRegister(COUNTING, "y")] if measure else [])
    circuit = QuantumCircuit(*registers, name="shor_15_7")
    c, w = list(count), list(work)
    circuit.x(w[0])  # work register = |1>
    circuit.h(c)
    circuit.barrier()
    # Controlled by count_0: multiply by 7 = rotate right by one place, then flip all four bits.
    circuit.cswap(c[0], w[0], w[1])
    circuit.cswap(c[0], w[1], w[2])
    circuit.cswap(c[0], w[2], w[3])
    for q in w:
        circuit.cx(c[0], q)
    # Controlled by count_1: multiply by 7^2 mod 15 = 4 = rotate by two places.
    circuit.cswap(c[1], w[0], w[2])
    circuit.cswap(c[1], w[1], w[3])
    # count_2 would multiply by 7^4 mod 15 = 1: nothing to do.
    circuit.barrier()
    inverse_qft = QFTGate(COUNTING).inverse()
    inverse_qft.label = "inverse QFT"
    circuit.append(inverse_qft, c)
    if measure:
        circuit.measure(c, circuit.clbits)
    return circuit


def general(N: int = 15, a: int = 7) -> QuantumCircuit:
    """The same algorithm built the general way, with permutation gates, for the check below."""
    circuit = QuantumCircuit(COUNTING + WORK)
    work = list(range(COUNTING, COUNTING + WORK))
    circuit.x(work[0])
    circuit.h(range(COUNTING))
    for j in range(COUNTING):
        circuit.append(controlled_multiply(pow(a, 2**j, N), N, WORK), [j, *work])
    circuit.append(QFTGate(COUNTING).inverse(), range(COUNTING))
    return circuit


STYLE = {
    "backgroundcolor": "#0E1220",
    "textcolor": "#EDEFF7",
    "subtextcolor": "#7C84A8",
    "linecolor": "#A7AECB",
    "creglinecolor": "#7C84A8",
    "gatetextcolor": "#07080D",
    "gatefacecolor": "#A7AECB",
    "barrierfacecolor": "#232A45",
    "displaycolor": {
        "h": ["#5EE7F2", "#07080D"],
        "x": ["#F5C26B", "#07080D"],
        "cx": ["#F5C26B", "#07080D"],
        "swap": ["#8B7CFF", "#07080D"],
        "cswap": ["#8B7CFF", "#07080D"],
        "measure": ["#EDEFF7", "#07080D"],
    },
}


def main() -> None:
    ideal = Statevector(build(measure=False)).probabilities(qargs=list(range(COUNTING)))
    reference = Statevector(general()).probabilities(qargs=list(range(COUNTING)))
    worst = float(np.max(np.abs(ideal - reference)))
    assert worst < 1e-12, f"hand-built circuit disagrees with the general one by {worst}"
    print("ideal outcomes:", {y: round(float(p), 6) for y, p in enumerate(ideal)}, f"(matches the general circuit to {worst:.1e})")

    circuit = build()
    logical = transpile(circuit, basis_gates=["cz", "rz", "sx", "x"], optimization_level=3, seed_transpiler=7)
    ops = {name: int(count) for name, count in circuit.count_ops().items() if name != "barrier"}
    data = {
        "generator": "quantum/shor15_circuit.py",
        "qiskit": qiskit.__version__,
        "N": 15,
        "a": 7,
        "qubits": circuit.num_qubits,
        "counting": COUNTING,
        "work": WORK,
        "gates": ops,
        "twoQubitGates": int(logical.count_ops().get("cz", 0)),
        "depth": logical.depth(),
        "ideal": [round(float(p), 12) for p in ideal],
    }
    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {DATA.relative_to(ROOT)}: {circuit.num_qubits} qubits, {data['twoQubitGates']} two-qubit gates if every qubit were wired to every other")

    figure = circuit.draw("mpl", style=STYLE, fold=-1)
    SVG.parent.mkdir(parents=True, exist_ok=True)
    figure.savefig(SVG, format="svg", bbox_inches="tight", facecolor=STYLE["backgroundcolor"], metadata={"Date": None})
    plt.close(figure)
    print(f"wrote {SVG.relative_to(ROOT)}")


if __name__ == "__main__":
    main()