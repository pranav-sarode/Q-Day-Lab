"""Shor for N = 15 under the noise of a real IBM chip, simulated with Qiskit Aer, and the trap it hides.

Uses the calibration snapshot of IBM Kingston (a 156-qubit Heron r2 processor) that ships with Qiskit's fake_provider:
  1. the 7-qubit Shor circuit from shor15_circuit.py, compiled for the chip and run 4,096 times under its noise model;
  2. a decoy: the same circuit with the multiplications taken out and two CNOT copies put in their place, run the same
     way. For N = 15 the order of every a is 1, 2 or 4, so the decoy has exactly the same ideal output (checked below).
     Peaks on hardware therefore do not show that anything was factored (see Smolin, Smith and Vargo, Nature 499,
     163-165, 2013);
  3. the textbook circuits Shor Lab simulates, N = 15 (12 qubits) and N = 21 (15 qubits), compiled for the same chip,
     with the chance that one run has no gate or readout error at all, from the error rates in the same snapshot.
     That figure ignores decoherence while qubits wait, so it is if anything optimistic.

Fixed seeds, so reruns on the same machine give the same numbers. Writes apps/web/src/data/qiskit-hardware.json.

Run from the repository root:
    .venv\\Scripts\\python.exe quantum\\shor15_noise.py
"""

import json
import time
from pathlib import Path

import numpy as np
import qiskit
import qiskit_aer
import qiskit_ibm_runtime
from qiskit import ClassicalRegister, QuantumCircuit, QuantumRegister, transpile
from qiskit.circuit.library import QFTGate
from qiskit.quantum_info import Statevector
from qiskit_aer import AerSimulator
from qiskit_ibm_runtime.fake_provider import FakeKingston

from shor15_circuit import COUNTING, WORK, build
from shor_qiskit import shor_circuit

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "apps" / "web" / "src" / "data" / "qiskit-hardware.json"
SHOTS = 4096
SEED_TRANSPILER = 7
SEED_SIMULATOR = 2026
PEAKS = (0, 2, 4, 6)


def decoy(measure: bool = True) -> QuantumCircuit:
    """The Shor circuit with no multiplication at all: count_0 and count_1 are only copied into the work register."""
    count = QuantumRegister(COUNTING, "count")
    work = QuantumRegister(WORK, "work")
    registers = [count, work] + ([ClassicalRegister(COUNTING, "y")] if measure else [])
    circuit = QuantumCircuit(*registers, name="decoy")
    circuit.x(work[0])
    circuit.h(count)
    circuit.barrier()
    circuit.cx(count[0], work[1])
    circuit.cx(count[1], work[2])
    circuit.barrier()
    inverse_qft = QFTGate(COUNTING).inverse()
    inverse_qft.label = "inverse QFT"
    circuit.append(inverse_qft, count)
    if measure:
        circuit.measure(count, circuit.clbits)
    return circuit


def no_error_chance(compiled: QuantumCircuit, backend) -> float:
    """Product of (1 - error) over every gate and measurement, with the error rates the backend reports."""
    target = backend.target
    chance = 1.0
    for instruction in compiled.data:
        name = instruction.operation.name
        if name not in target.operation_names:
            continue
        qargs = tuple(compiled.find_bit(q).index for q in instruction.qubits)
        props = target[name].get(qargs)
        if props is not None and props.error is not None:
            chance *= 1.0 - props.error
    return chance


def ideal(circuit: QuantumCircuit) -> np.ndarray:
    return Statevector(circuit).probabilities(qargs=list(range(COUNTING)))


def main() -> None:
    backend = FakeKingston()
    calibrated = backend.properties().last_update_date.date().isoformat()
    simulator = AerSimulator.from_backend(backend)

    shor_ideal, decoy_ideal = ideal(build(measure=False)), ideal(decoy(measure=False))
    gap = float(np.max(np.abs(shor_ideal - decoy_ideal)))
    assert gap < 1e-12, f"the decoy should match Shor exactly, but differs by {gap}"
    print(f"ideal: Shor and the decoy agree to {gap:.1e}")

    circuits = []
    for key, label, circuit, exact in (
        ("shor", "Shor, N = 15, a = 7", build(), shor_ideal),
        ("decoy", "Decoy: no multiplication", decoy(), decoy_ideal),
    ):
        compiled = transpile(circuit, backend, optimization_level=3, seed_transpiler=SEED_TRANSPILER)
        result = simulator.run(compiled, shots=SHOTS, seed_simulator=SEED_SIMULATOR).result()
        counts = [0] * 2**COUNTING
        for bits, n in result.get_counts().items():
            counts[int(bits, 2)] += n
        in_peaks = sum(counts[y] for y in PEAKS) / SHOTS
        entry = {
            "id": key,
            "label": label,
            "qubits": circuit.num_qubits,
            "twoQubitGates": int(compiled.count_ops().get("cz", 0)),
            "depth": compiled.depth(),
            "noErrorChance": round(no_error_chance(compiled, backend), 4),
            "ideal": [round(float(p), 12) for p in exact],
            "counts": counts,
            "inPeaks": round(in_peaks, 4),
        }
        circuits.append(entry)
        print(f"{label}: {entry['twoQubitGates']} two-qubit gates, no-error chance {entry['noErrorChance']:.1%}, {in_peaks:.1%} of {SHOTS} shots on 0/2/4/6")

    textbook = []
    for N, a in ((15, 7), (21, 2)):
        started = time.time()
        circuit, n, t = shor_circuit(N, a)
        circuit.measure_all()
        compiled = transpile(circuit, backend, optimization_level=3, seed_transpiler=SEED_TRANSPILER)
        chance = no_error_chance(compiled, backend)
        entry = {
            "N": N,
            "a": a,
            "qubits": circuit.num_qubits,
            "twoQubitGates": int(compiled.count_ops().get("cz", 0)),
            "depth": compiled.depth(),
            "noErrorChance": float(f"{chance:.3g}"),
        }
        textbook.append(entry)
        print(f"textbook N = {N}: {entry['qubits']} qubits, {entry['twoQubitGates']} two-qubit gates, no-error chance {chance:.3g} ({time.time() - started:.1f} s)")

    data = {
        "generator": "quantum/shor15_noise.py",
        "qiskit": qiskit.__version__,
        "aer": qiskit_aer.__version__,
        "runtime": qiskit_ibm_runtime.__version__,
        "backend": {"name": backend.name, "chip": backend.name.replace("fake_", "ibm_"), "qubits": backend.num_qubits, "calibrated": calibrated},
        "shots": SHOTS,
        "seeds": {"transpiler": SEED_TRANSPILER, "simulator": SEED_SIMULATOR},
        "peaks": list(PEAKS),
        "circuits": circuits,
        "textbook": textbook,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)} (calibration snapshot {calibrated})")


if __name__ == "__main__":
    main()