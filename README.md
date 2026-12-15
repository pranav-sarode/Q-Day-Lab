# Q-Day Lab

**Team Q-Day (Pranav, Priyanka and Abhi), Quantum Learn-a-thon 2026, VIT Chennai, 14 December 2026: Track 4, Post-Quantum Cryptography**

Q-Day Lab is an interactive website that shows, step by step and with every number computed live in your browser,
why a large quantum computer would break today's public-key encryption, and how ML-KEM (FIPS 203), the
post-quantum replacement browsers already use, keeps data safe.
Link for the video demo: https://youtu.be/HDkQKyxLgKo

## What's inside

| Room | What you do there |
| --- | --- |
| 00 - The Threat | Harvest now, decrypt later: why Diffie-Hellman is hard today, and the hybrid lock browsers use now. |
| 01 - Shor Lab | Watch period finding factor 15 and 21 on a simulated quantum computer, then break a toy Diffie-Hellman. |
| G - Grover (interlude) | Why AES-256 survives: Grover's algorithm only gives a square-root speed-up. |
| 02 - Lattice Lab | Drag a 2D lattice basis and watch Gauss reduction find the shortest vector. |
| 03 - Attack Lab | Run LLL against toy LWE and see exactly where the attack stops working. |
| 04 - Kyber Glass Box | Step through ML-KEM-768 key generation, encapsulation and decapsulation. |
| 05 - Proof Room | Run all 240 of NIST's ACVP test vectors against our ML-KEM, live in your browser. |

Also:

- **Understand it:** every room has a beginner-friendly section at three levels (Simple, Standard, Expert), with
  predictions, quizzes and sources.
- **Films:** a short narrated film for every chapter, with subtitles.
- **Playground:** build circuits on up to 4 qubits and see the state, the Bloch spheres and the measurement counts.
- **Spatial lab (3D, AR, VR):** a 3D lattice whose basis LLL shortens, a qubit you turn on its Bloch sphere, and one
  3D object for every room, each of which opens in a large 3D view. "View in AR" uses iPhone Quick Look or Android
  Scene Viewer; "Enter VR" works in WebXR headsets.
- **Shor vs noise:** the Track 4 question, side by side. On one side, a single measurement after the quantum
  Fourier transform usually gives away the period of a^x mod N, and with it the factors of N = 15, 21 or 35. On the other,
  the same kind of equations with LWE's small noise: without the noise, Gaussian elimination recovers the secret
  (about 2^30 steps for 768 unknowns); with ML-KEM's noise, elimination multiplies the tiny errors into numbers
  that look random. The costs close the page: Shor's algorithm runs in polynomial time, while the best known
  attacks on ML-KEM-768 are estimated at about 2^182 operations, or about 2^165 with a quantum computer.
- **Game layer:** XP and ranks, a badge and up to three stars for each room, streaks for right predictions, a
  constellation map of your progress and a hidden qubit to find in every room. Progress stays in your browser.
- **Ask Q:** a guide that explains the step you are on and answers questions about the lab.
- **Notebook, glossary and a guided tour.**

## What the claims rest on

| Claim | Evidence |
| --- | --- |
| Our ML-KEM passes all 240 of NIST's ACVP test vectors. | `packages/proof` and the Proof Room run them in your browser; the vector files are pinned by SHA-256. Change one expected answer and exactly that test fails. |
| It agrees with independent open-source code. | Byte-for-byte cross-check against `@noble/post-quantum`, for ML-KEM-512, 768 and 1024. |
| It interoperates with the browser's own ML-KEM-768. | Where the browser exposes ML-KEM-768 in WebCrypto, the Proof Room opens ciphertexts in both directions (ML-KEM-768 only). |
| The NTT needs about 53x fewer multiplications. | The Glass Box counts every coefficient multiplication as it runs and compares with the schoolbook method. This is a count of multiplications, not a speed claim. |
| A lattice attack breaks the toy keys, then stops. | `packages/attack` and the Attack Lab: in the lab's sweep, LLL recovers the secret in 3 of 3 runs at 64 unknowns, 2 of 3 at 72, 1 of 3 at 80 and none at 88 or 96. These are toy parameters; real ML-KEM-768 has 768. |
| The best known attack on ML-KEM-768 costs about 2^182 operations. | An estimate from the published core-SVP analysis (about 2^165 with a quantum computer), quoted, not measured. |
| The quantum circuits behave as the lab says. | `quantum/*.py`, simulated with Qiskit Aer, and for the 7-qubit Shor circuit under IBM Kingston's noise model (Qiskit's fake provider). Nothing here ran on quantum hardware. The playground's results are checked against Qiskit on 305 circuits. |

What this does **not** show: that the code is constant-time (resists timing attacks), or any official
certification. Passing the test vectors is not a NIST validation.

## Run it

Needs Node 22 or later, and pnpm.

```powershell
pnpm install
pnpm --filter '@qday/web' run dev          # http://localhost:5173
pnpm run typecheck
pnpm exec vitest run
pnpm --filter '@qday/web' exec vite build  # the static site, in apps/web/dist
```

The Qiskit scripts (Python, with `pip install qiskit qiskit-aer qiskit-ibm-runtime`) each say at the top what
they compute and which file they write:

```powershell
python quantum/shor_qiskit.py
python quantum/shor15_noise.py
```

## Layout

| Path | What it is |
| --- | --- |
| `apps/web` | The site: React 19, Vite, Tailwind CSS v4, three.js for the 3D, AR and VR. |
| `packages/kyber` | ML-KEM (FIPS 203) in TypeScript, written for reading: NTT, sampling, K-PKE and the KEM, plus the hybrid key exchange and the messenger demo (ML-KEM key, AES-256-GCM message). |
| `packages/proof` | The ACVP vector runner, the noble cross-check and the WebCrypto check. |
| `packages/lattice` | Gauss reduction and LLL. |
| `packages/attack` | Toy LWE instances and the primal lattice attack; the toy discrete-log solver. |
| `packages/quantum` | The state-vector simulator behind the Shor, Grover and playground circuits. |
| `quantum/` | The Qiskit scripts that cross-check the simulator and estimate real hardware costs. |
| `tools/` | How the films (`export_films.py`), their voiceover (`make_voice.py`) and the 3D models (`make_models.py`, `make_room_models.py`) are made. |

## Made with

- **Open-source code:** React, Vite, Tailwind CSS, three.js, lucide icons, `@noble/post-quantum` and `@noble/hashes` (as an independent check), Qiskit and Qiskit Aer.
- **Voice:** the films' narration is spoken by Kokoro, an open-weight text-to-speech model (Apache-2.0), run offline.
- **Test vectors:** NIST's ML-KEM vectors (ACVP vector set 42), copied unchanged from its ACVP-Server repository.
- **AI assistance:** we used an AI assistant (Claude) while building; every number in the lab is computed by the code or cited.
