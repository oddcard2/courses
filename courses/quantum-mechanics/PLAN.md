# Quantum Mechanics for Linear Algebra Graduates: plan

## Goal
The core of quantum mechanics as applied linear algebra, for linear algebra graduates. Rules and lesson structure: `AGENTS.md`. The original plan doc is the Claude doc "Quantum Mechanics for Linear Algebra Graduates — Course Plan": https://claude.ai/artifact/1FyAJjD43ctA3JYxxHxpEB

## Status
Statuses: `planned` → `draft` → `review` → `done`; `rework` = published but must be rewritten.

**Totals:** 8 lessons plus the reference page. 8 published (`review`: not yet marked approved).

The course goes from qubits (2 dimensions) to wavefunctions (infinite dimensions) to systems of several particles; each lesson builds on the one before.

| # | Lesson | Quantum idea | Linear algebra refresher | Main lab | Status |
|---|---|---|---|---|---|
| 1 | Why quantum needs vectors | Superposition, interference | Complex numbers, vector spaces over ℂ | Double slit one particle at a time; Stern–Gerlach chain builder | review |
| 2 | States as vectors | Kets, bras, normalization, Bloch sphere | Complex inner product, conjugate transpose, orthonormal bases | Draggable Bloch sphere; amplitude editor | review |
| 3 | Measurement | Born rule, collapse, measuring in different bases | Projections, change of basis | Measurement shot simulator | review |
| 4 | Observables | Hermitian operators, expectation values, uncertainty | Eigendecomposition, spectral theorem, commutators | Hermitian matrix explorer | review |
| 5 | Time evolution | Schrödinger equation, Hamiltonians, precession | Unitary matrices, matrix exponential via diagonalization | Spin precession and Rabi oscillations | review |
| 6 | Infinite dimensions | Wavefunctions, particle in a box, harmonic oscillator | Function spaces, inner product as an integral, discretization | Wave packet in a box plus a discretized eigen-solver | review |
| 7 | Two particles | Tensor products, entanglement, Bell states | Kronecker product, SVD and rank | Entanglement detector; Bell-pair correlation game | review |
| 8 | Capstone: quantum circuits | Gates, circuits, teleportation | Matrix products of unitaries | Drag-and-drop circuit simulator (up to 3 qubits) | review |
| — | Reference: cheat sheet and notation | | Every refresher from every lesson | | review |

### Lessons 5–6 implementation and plans for lessons 7–8

**Lesson 5: Time evolution.** Hook: a spin in a magnetic field spins like a top. Theory: the Schrödinger equation, the Hamiltonian as the energy observable, U(t) = exp(−iHt/ħ), stationary states, Larmor precession, Rabi oscillations. Refreshers: unitary matrices (U†U = I), the matrix exponential, computing it by diagonalizing. Images: precession cone on the Bloch sphere, Rabi curve. Labs: precession animator with field direction and strength sliders; Rabi plot of P(|1⟩) over time with a drive-strength slider. Exercises: compute exp(−iθZ) by diagonalizing; show unitary evolution preserves the norm.

**Lesson 6: Infinite dimensions.** Hook: what is the "vector" of an electron's position? Theory: wavefunctions as vectors in a function space, inner product as an integral, position and momentum operators, particle in a box, quantized energy levels, the harmonic oscillator. Refreshers: function spaces, orthogonal functions (sines), approximating functions with a basis, why a discretized derivative is a matrix. Images: energy ladder with the first 4 wavefunctions; grid discretization diagram. Labs: particle-in-a-box superposition with a weight slider per eigenstate, animated in time; a discretized solver that builds the N×N Hamiltonian for a chosen grid and potential and plots its eigenvectors next to the exact solutions. Exercises: normalize a box wavefunction; show two box eigenstates are orthogonal.

**Lesson 7: Two particles.** Hook: two particles give perfectly correlated results however far apart they are. Theory: combining systems with the tensor product, product versus entangled states, Bell states, measurement correlations. Refreshers: Kronecker product of vectors and matrices, dimension of a tensor product, reshaping a 4-vector to a 2×2 matrix, rank and SVD (rank 1 = product state). Images: tensor product grid; two-lab entanglement diagram. Labs: entanglement detector (enter 4 amplitudes, see the 2×2 matrix, its singular values and "product" or "entangled"); Bell-pair correlation game measuring both particles at chosen angles. Exercises: compute |0⟩⊗|+⟩; prove a Bell state cannot be written as a product.

**Lesson 8: Capstone: quantum circuits.** Hook: a quantum computer is a sequence of matrix multiplications. Theory: single-qubit gates (X, Z, H, phase), CNOT, circuits as products of unitaries, building a Bell state, teleportation step by step. Refreshers: matrix multiplication order, the Kronecker product of gates, a product of unitaries is unitary. Images: Bell circuit and teleportation circuit. Lab: drag-and-drop circuit simulator for up to 3 qubits, showing the state vector after each gate plus amplitude bar charts. Exercises: compute H⊗I then CNOT on |00⟩ by hand; follow teleportation for a given input state.

**Final pass after lesson 8:** check every formula and simulation against a hand calculation, test on phone and desktop, complete the cheat sheet and glossary.

## Decisions

- 8 lessons confirmed; lesson 8 stays as the quantum circuits capstone.
- Built one lesson at a time, in order, each shared widget built when a lesson first needs it.
- Each lesson built by a separate agent and reviewed by another (see `AGENTS.md`).
- 2026-11-29: course moved from its Claude page into this repo, unchanged.
- 2026-11-29: **the course stays on its own engine for good.** Reason: half the course exists and only 4 short lessons remain, so converting would cost about as much as writing them, with no gain for the reader. Its best parts (the linear algebra refresher box and the notation decoder) may be offered to `shared/` for other courses instead (T-004).

- 2026-11-29: built lesson 5 on the existing engine. The precession lab uses the Hamiltonian-axis convention and the Rabi lab uses a constant effective rotating-frame Hamiltonian including detuning. Owner will review all lessons later.

- 2026-11-29: lesson 6 implemented on the existing engine (T-006). Wave evolution uses four normalized real weights and dimensionless time; numerical comparison uses symmetric Jacobi diagonalization on 16, 32 or 64 interior points with fixed Dirichlet endpoints. Browser verification is still outstanding (T-007).

- 2026-11-29: lesson 7 implemented (T-008). Detector accepts complex amplitudes and computes singular values using the Gram-matrix spectral gap and normalized determinant; rank tolerance 1e-10. Bell lab uses Φ+ with spin axes in the x–z plane, samples joint outcomes and includes CHSH. Browser verification remains T-009.

- 2026-11-30: lesson 8 implemented on the existing engine (T-010). q0 is most significant; the circuit uses pairwise complex amplitude updates, selected measurement branches and classical feed-forward. Drag insertion has a button-based equivalent for touch and keyboard. The capstone and reference are in review, not owner-approved. Browser verification and course-wide final pass remain T-011 and T-012.

- 2026-11-30: T-012 static/numerical audit of all eight lessons, hub and reference; corrected the distinction between normalized pure-state vectors and their ambient vector space, filled diffraction glossary gaps and aligned MathJax documentation. See `AUDIT.md`. All lessons remain `review`; browser checks and exhaustive formula/solution review remain outstanding.
