/* =====================================================================
   quantum-widgets.js: reusable qubit widgets for "Quantum Mechanics for
   Linear Algebra Graduates" (first used in Lesson 2; Lessons 3, 4, 5, 7, 8
   reuse them). Plain ES2017, no dependencies besides assets/course.js.
   Load AFTER course.js:  <script defer src="assets/course.js"></script>
                          <script defer src="assets/quantum-widgets.js"></script>
   Lesson glue should run on DOMContentLoaded and check window.Quantum.

   Conventions (the course standard)
     |psi> = alpha|0> + beta|1>,   alpha, beta complex (Course.C {re, im}).
     Bloch angles: theta in [0, pi] measured from +z, phi in [0, 2pi) from +x.
     |psi> = cos(theta/2)|0> + e^{i phi} sin(theta/2)|1>   (global phase removed,
     so alpha is real and >= 0).  Bloch vector n = (sin t cos p, sin t sin p, cos t)
     = (2 Re(a* b), 2 Im(a* b), |a|^2 - |b|^2).
     |0> = +z, |1> = -z, |+> = +x, |-> = -x, |+i> = +y, |-i> = -y.
     |<chi|psi>|^2 = (1 + n_chi . n_psi) / 2 = cos^2(Omega/2).
     Angles in the JS API are RADIANS; the UI shows degrees.

   ---------------------------------------------------------------------
   Quantum.math  (pure functions)
     fromAngles(theta, phi)        -> {alpha, beta}
     toAngles(alpha, beta[, phiFallback]) -> {theta, phi} (null for the zero vector;
                                     at the poles phi = phiFallback || 0)
     toBloch(alpha, beta)          -> {x, y, z} (normalizes first; null for zero)
     blochFromAngles(theta, phi)   -> {x, y, z}
     anglesFromBloch(v[, phiFallback]) -> {theta, phi}
     norm(alpha, beta), normalize(alpha, beta) -> {alpha, beta, norm} | null
     canonical(alpha, beta)        -> normalized, global phase removed (alpha >= 0),
                                     plus gamma = the phase that was removed
     inner(u, v)                   -> <u|v> = sum conj(u_i) v_i, u and v arrays of complex
     overlap(u, v)                 -> |<u|v>|^2 / (<u|u><v|v>)
     angleBetween(n, m)            -> angle between two Bloch vectors (radians)
     antipode(theta, phi)          -> {theta, phi} of the orthogonal state
     CARDINAL                      -> {'0','1','+','-','+i','-i'}: {theta, phi, label}
     wrap2pi(a), DEG
   Added in Lesson 3 (kets are arrays of complex, matrices arrays of rows; any size n):
     outer(u, v)                   -> |u><v|, entry (i, j) = u_i conj(v_j)
     projector(b)                  -> |b><b| / <b|b>
     matVec(A, v), matMul(A, B), matAdd(A, B), matScale(A, k), dagger(A),
     identity(n), matEqual(A, B[, tol]), vnorm(v), vnormalize(v)
     basisState(n)                 -> {plus: |+n>, minus: |-n>, dir} for a Bloch
                                     direction n = 'z'|'x'|'y' | {x,y,z} | {theta,phi}
     BASES                         -> {z, x, y}: {name, kets: [|+>, |->], labels, dir}
     basisKets(basis), basisMatrix(basis) -> U with rows <b_k| (U psi = new coordinates)
     bornProbs(basis, psi)         -> [p_k] = |<b_k|psi>|^2 / <psi|psi>; basis = array
                                     of orthonormal kets, a name, or a Bloch direction
     collapse(psi, b | P)          -> P psi / ||P psi|| (null if that outcome is impossible)
     postMeasure(basis, k, psi)    -> state after outcome k
     probAlong(n, r)               -> (1 + n.r)/2, the probability of +n for Bloch vector r
     fidelity(u, v) (= overlap), dot3(a, b), toDir(d)
     rng([seed]) (seeded PRNG, Course.rng), randomSeed(), sample(probs, rng) -> index,
     sampleCounts(probs, N, rng) -> counts, stdErr(p, N) -> sqrt(p(1-p)/N) | null,
     randomState(rng)              -> {theta, phi} uniform on the sphere
   Added in Lesson 4 (observables; 2x2 unless stated):
     PAULI                         -> {I, X, Y, Z} as complex matrices
     fromPauli(a0, a)              -> a0 I + ax X + ay Y + az Z = [[a0+az, ax-i ay], [ax+i ay, a0-az]];
                                     a = {x,y,z} or [ax, ay, az]
     toPauli(A)                    -> {a0, a: {x,y,z}} (real; for non-Hermitian A, those of (A+A†)/2)
     isHermitian(A[, tol]), trace(A) (any n, complex), det2(A), matSub(A, B)
     spinOp(n)                     -> n.sigma for the unit vector of n (spin along n in units of hbar/2)
     eigHermitian(A)               -> {values: [a0+|a|, a0-|a|], vectors: [|+n>, |-n>] (normalized, first nonzero
                                     entry real and positive, so Z gives |1> and not -|1>), projectors: [P+, P-],
                                     dir: n = a/|a|, degenerate: false, a0, a, length: |a|}.
                                     A = a0 I (|a| ~ 0): degenerate: true, values [a0, a0], vectors [|0>, |1>],
                                     projectors [I], dir null (every state is an eigenvector).
     spectral(values, vectors)     -> sum_k lambda_k |v_k><v_k| (any n)
     expectation(A, psi)           -> <psi|A|psi>/<psi|psi>, real part (any n); expectationC(A, psi) -> complex
     variance(A, psi)              -> <A^2> - <A>^2 (>= 0);  stdev(A, psi) -> Delta A
     commutator(A, B), anticommutator(A, B)   (any n)
     robertson(A, B, psi)          -> {dA, dB, product, commutator: <[A,B]> (complex), bound: |<[A,B]>|/2}
   Formatting helpers (Lesson 4): Quantum.fmtEntry(z) "1 − i", Quantum.fmtPauli(a0, a) "X + Y + Z",
     Quantum.fmtShort(x) "0.5" (trailing zeros dropped).

   ---------------------------------------------------------------------
   Quantum.BlochSphere(target, options) -> sphere
     target: a <canvas>, or an element to append a canvas to. The canvas gets
     class "bloch-canvas" (touch-action: none, so dragging never scrolls the page).
     options:
       states:    [{ id, theta, phi, color: 'amp'|'basis'|'prob'|'accent'|'ink',
                     label: 'ψ', draggable: true, visible: true, guides: false,
                     labelSide: 1 | -1 (which side of the radial line the label sits; added in Lesson 3) }]
                  guides draws the theta and phi construction for that state.
       arc:       [idA, idB] draws the great-circle arc between two states, labelled Ω.
       labels:    true (six cardinal kets) | 'poles' | false
       axes:      true
       rotatable: true  (drag empty space to turn the view)
       view:      { az: 30, el: 20 } in degrees (camera azimuth from +x, elevation)
       small:     false (adds class "bloch-small": narrower canvas, smaller text)
       ariaLabel: optional function(sphere) -> text for the canvas's aria-label
     methods:
       set(id, s[, {animate, silent, source}])  s = {theta, phi} | {x, y, z} | {alpha, beta}
       get(id)        -> {id, theta, phi, x, y, z, alpha, beta, visible}
       setVisible(id, bool), configure(id, {guides, label, color, draggable}),
       setView({az, el}) (degrees), resetView(), redraw()
       on(type, fn)   types: 'change' (detail = get(id) + source), 'dragstart',
                      'dragend', 'view'.  source is 'drag', 'api' or 'animate'.
       canvas, states (array of ids)
     The canvas also fires DOM CustomEvent 'bloch:change' with the same detail,
     and canvas.blochSphere points back to the instance.
     Pointer input: a press within reach of a draggable state point grabs it
     (front points win ties); elsewhere it turns the view. Pointer capture keeps
     the drag alive outside the canvas. A grabbed point stays on the hemisphere
     (front or back) it started on and slides along the rim at the edge.
     Points behind the sphere are drawn hollow and faded.

   Measurement axis and collapse (added in Lesson 3)
     option measureAxis: null | {dir, plus, minus, plusNote, minusNote}
       dir is 'z' | 'x' | 'y' | {x, y, z} | {theta, phi}. Draws a thick line
       through the sphere with diamond end caps and labels at both ends
       (plus at +n, minus at -n); the optional notes are a second, smaller
       line under each label in the probability color (e.g. 'p = 0.854').
       Cardinal labels that coincide with an axis end are left out.
     setMeasureAxis(dir | null[, {plus, minus, plusNote, minusNote}])
     getMeasureAxis()  -> {x, y, z, theta, phi, plus, minus} | null
     setAxisNotes(plusNote, minusNote)   update only the notes
     collapse(id, outcome[, {ghost: true, ghostLabel, duration, to}])
       outcome 0 | '+' sends state id to the +n end of the measurement axis
       (or of the direction 'to'), 1 | '-' to the -n end. Animates (an
       accelerating slide, then a ring pulse at the end; instant with reduced
       motion) and fires 'collapse' with {id, outcome, x, y, z} when done.
       With ghost (default) the pre-measurement position stays as a dashed
       hollow marker until clearGhost() or the next collapse.
     clearGhost()
     Event sources now also include 'control' (angleControls) and 'collapse'.
   Extra axes (added in Lesson 4): option extraAxes: [{dir, plus, minus, plusNote, minusNote,
     color: 'basis' | 'accent' | 'prob' | 'amp' | 'ink'}] draws more labelled axes in the
     measurement-axis style (e.g. two observables at once). setExtraAxes(list | null),
     getExtraAxes(). measureAxis and setMeasureAxis also accept color (default 'basis').

   Markup shortcut (static or simple displays):
     <canvas data-bloch data-theta="90" data-phi="45" data-label="ψ" [data-fixed]></canvas>
     (degrees; data-fixed makes the point not draggable). Initialised on load.

   ---------------------------------------------------------------------
   Quantum.angleControls(container, sphere, id[, {prefix, name}]) -> {update(), prefix}
     Builds theta and phi sliders plus number inputs (degrees) for one state of
     a sphere and keeps both in sync. This is the keyboard/screen-reader path.
     Generated ids: <prefix>-theta, <prefix>-phi (ranges), <prefix>-theta-num,
     <prefix>-phi-num (number inputs). Default prefix 'ang1', 'ang2', ...
     Do not give your own elements these ids.

   ---------------------------------------------------------------------
   Quantum.AmplitudeEditor(container, options) -> editor
     Builds: magnitude and phase sliders for alpha and beta, the raw norm, a
     Normalize button, a "Keep normalized" toggle, an optional global-phase
     slider ("multiply by e^{iγ}"), and squared-overlap bars for the chosen bases.
     options:
       alpha, beta:   complex start values (default |0>)
       bases:         ['z', 'x'] (any of 'z', 'x', 'y')
       globalPhase:   true   show the e^{iγ} slider
       autoNormalize: false  initial state of the "Keep normalized" toggle
       bloch, blochId: a BlochSphere and state id to keep in sync (two-way:
                      dragging that point rewrites alpha and beta, keeping the
                      norm and the phase of alpha)
       idPrefix:      prefix for element ids (default 'ae'). Generated ids:
                      <p>-ra, -rb, -pa, -pb (ranges), -ra-out, -rb-out, -pa-out, -pb-out,
                      -a-val, -b-val, -norm, -normalize, -auto (checkbox), -gamma,
                      -gamma-out, -rel, -canon, -<basis><0|1> and -<basis><0|1>-v
                      (bars, e.g. -z0, -x1-v), -<basis>-sum, -note.
     methods:
       get()  -> {alpha, beta, norm, normalized: {alpha, beta} | null,
                  theta, phi, bloch: {x, y, z} | null, probs: {z: [p0, p1], ...}}
       set(alpha, beta[, {silent}]), setAngles(theta, phi), normalize(),
       multiplyPhase(gammaRadians), on('change', fn)
     The container also fires DOM CustomEvent 'amp:change' with get() as detail.
     editor.prefix is the id prefix actually used.

   ---------------------------------------------------------------------
   Quantum.HermitianEditor(container, options) -> editor        (added in Lesson 4)
     Edits a 2x2 Hermitian matrix A = a0 I + ax X + ay Y + az Z in two synced views
     (a segmented toggle switches which one is shown): "Matrix entries" (real A11 and
     A22, Re and Im of A12; A21 = conj(A12) is filled in) or "Pauli coefficients"
     (a0, ax, ay, az). Each control is a range slider plus a number input for exact
     values. Always shows the matrix and its Pauli form. Every coefficient is kept
     within [-range, range]; a diagonal slider stops where a0 or az would leave it.
     options:
       a0, a ({x,y,z}) or matrix:  start value (default Z)
       presets:   [{label, a0, a} | {label, matrix}, optional ariaLabel] -> preset buttons
                  (aria-pressed marks the active one until the user edits)
       preset:    index of the preset to start from
       range: 2   limit for each Pauli coefficient;   step: 0.01
       mode:      'matrix' (default) | 'pauli'   view shown first
       symbol:    'A' (Lesson 5: 'H')
       idPrefix:  'he'. Generated ids: <p>-a0, -ax, -ay, -az, -d1, -d2, -re, -im (ranges),
                  the same with -num (number inputs), and <p>-note.
     methods:
       get() -> {a0, a, matrix, length: |a|, eig: Quantum.math.eigHermitian(matrix),
                 preset (object or null), presetIndex}
       set({a0, a} | {matrix}[, {silent, source, keepPreset}]), setPauli(a0, a), setMatrix(A),
       setMode('matrix' | 'pauli'), getMode(), selectPreset(i), on('change', fn), root, prefix
     'change' detail = get() plus source: 'slider' | 'input' | 'preset' | 'init', or for set():
     'api' or whatever {source} the caller passed (Lesson 4 uses 'n' for its axis sliders).
     The container also fires DOM CustomEvent 'herm:change' with the same detail.

   ---------------------------------------------------------------------
   Quantum.ShotHistogram(container, options) -> hist          (added in Lesson 3)
     Bars of observed frequencies for N outcomes (any N; Lesson 7 uses 4),
     a tick at each predicted probability, optional ±1σ binomial error bars,
     a shot-count readout, a table and a "Clear shots" button. Creates NO
     element ids, so it can appear any number of times on a page.
     options:
       outcomes:    ['+', '−'] or [{label, color: 'prob'|'amp'|'basis'|'accent'|css}]
       predicted:   [p0, p1, ...] or null (no ticks: e.g. a hidden state)
       errorBars:   'observed' (default): whisker at f ± sqrt(f(1-f)/N), the error
                    you would quote from data; 'predicted': band at p ± sqrt(p(1-p)/N),
                    where f should land about 68% of the time; false: none
       title, compact (smaller plot), table: true, legend: true,
       countLabel: ['shot', 'shots'] (singular, plural for the counter; Lesson 4 uses copies),
       resetButton: true, resetLabel: 'Clear shots'
     methods:
       add([n0, n1, ...]) | add(k[, n]), run(n[, rng]) (samples n shots from
       predicted with Quantum.math.sampleCounts, returns the counts), reset(),
       setPredicted(p | null), setOutcomes(list[, predicted]) (clears counts),
       setTitle(t), get() -> {counts, N, freqs, sigmas, predicted},
       on('change' | 'reset', fn), root
     Frequencies are count / total, so use one histogram per measurement setting.

   Duplicate ids: the builders (angleControls, AmplitudeEditor, HermitianEditor) check the page first. If an id they would
   create already exists, they warn in the console and switch to a free
   prefix (<prefix>-2, <prefix>-3, ...), so a widget can be used many times
   on one page. Read the returned .prefix if your glue looks elements up by id.
   ===================================================================== */
(function () {
  'use strict';
  var Course = window.Course;
  if (!Course || !Course.C || !Course.fitCanvas) {
    if (window.console) console.error('quantum-widgets.js needs assets/course.js loaded first.');
    return;
  }
  var C = Course.C;
  var Q = window.Quantum = window.Quantum || {};
  var PI = Math.PI, DEG = PI / 180, EPS = 1e-12;

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function wrap2pi(a) {
    a = a % (2 * PI);
    if (a < 0) a += 2 * PI;
    if (a > 2 * PI - 1e-9) a = 0;
    return a;
  }
  function wrapDeg180(d) { d = ((d + 180) % 360 + 360) % 360 - 180; return d <= -180 + 1e-9 ? 180 : d; }
  function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function scale(a, k) { return { x: a.x * k, y: a.y * k, z: a.z * k }; }
  function add(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; }
  function unit(a) { var l = len(a) || 1; return scale(a, 1 / l); }
  function anyPerp(n) {
    var w = Math.abs(n.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
    return unit(cross(n, w));
  }
  /* point at fraction t along the great-circle arc from unit vector a to unit vector b */
  function slerpFn(a, b) {
    var om = Math.acos(clamp(dot(a, b), -1, 1));
    var k = cross(a, b);
    k = len(k) > 1e-7 ? unit(k) : anyPerp(a);
    var t2 = cross(k, a);                      /* in the arc plane, 90° from a toward b */
    return { omega: om, at: function (t) { var s = t * om; return add(scale(a, Math.cos(s)), scale(t2, Math.sin(s))); } };
  }

  /* ================= math ================= */
  var M = Q.math = {
    DEG: DEG,
    wrap2pi: wrap2pi,
    norm: function (a, b) { return Math.sqrt(C.abs2(a) + C.abs2(b)); },
    normalize: function (a, b) {
      var n = M.norm(a, b);
      if (n < EPS) return null;
      return { alpha: C.scale(a, 1 / n), beta: C.scale(b, 1 / n), norm: n };
    },
    canonical: function (a, b) {
      var s = M.normalize(a, b);
      if (!s) return null;
      var ra = C.abs(s.alpha);
      if (ra < 1e-9) return { alpha: C.of(0, 0), beta: C.of(C.abs(s.beta), 0), norm: s.norm, gamma: C.arg(s.beta) };
      var g = C.arg(s.alpha);
      return { alpha: C.of(ra, 0), beta: C.mul(s.beta, C.polar(1, -g)), norm: s.norm, gamma: g };
    },
    fromAngles: function (theta, phi) {
      return { alpha: C.of(Math.cos(theta / 2), 0), beta: C.polar(Math.sin(theta / 2), phi) };
    },
    toAngles: function (a, b, phiFallback) {
      var ra = C.abs(a), rb = C.abs(b);
      if (ra + rb < EPS) return null;
      var theta = 2 * Math.atan2(rb, ra);
      var phi = (ra > 1e-9 && rb > 1e-9) ? wrap2pi(C.arg(b) - C.arg(a)) : (phiFallback || 0);
      return { theta: theta, phi: phi };
    },
    blochFromAngles: function (theta, phi) {
      return { x: Math.sin(theta) * Math.cos(phi), y: Math.sin(theta) * Math.sin(phi), z: Math.cos(theta) };
    },
    anglesFromBloch: function (v, phiFallback) {
      var r = len(v) || 1;
      var theta = Math.acos(clamp(v.z / r, -1, 1));
      var rho = Math.hypot(v.x, v.y) / r;
      var phi = rho < 1e-9 ? (phiFallback || 0) : wrap2pi(Math.atan2(v.y, v.x));
      return { theta: theta, phi: phi };
    },
    toBloch: function (a, b) {
      var s = M.normalize(a, b);
      if (!s) return null;
      var ab = C.mul(C.conj(s.alpha), s.beta);
      return { x: 2 * ab.re, y: 2 * ab.im, z: C.abs2(s.alpha) - C.abs2(s.beta) };
    },
    inner: function (u, v) {
      var s = C.of(0, 0);
      for (var i = 0; i < u.length; i++) s = C.add(s, C.mul(C.conj(u[i]), v[i]));
      return s;
    },
    overlap: function (u, v) {
      var nu = 0, nv = 0;
      for (var i = 0; i < u.length; i++) { nu += C.abs2(u[i]); nv += C.abs2(v[i]); }
      if (nu < EPS || nv < EPS) return 0;
      return C.abs2(M.inner(u, v)) / (nu * nv);
    },
    angleBetween: function (n, m) { return Math.acos(clamp(dot(unit(n), unit(m)), -1, 1)); },
    antipode: function (theta, phi) { return { theta: PI - theta, phi: wrap2pi(phi + PI) }; },
    CARDINAL: {
      '0':  { theta: 0,      phi: 0,          label: '|0⟩' },
      '1':  { theta: PI,     phi: 0,          label: '|1⟩' },
      '+':  { theta: PI / 2, phi: 0,          label: '|+⟩' },
      '-':  { theta: PI / 2, phi: PI,         label: '|−⟩' },
      '+i': { theta: PI / 2, phi: PI / 2,     label: '|+i⟩' },
      '-i': { theta: PI / 2, phi: 3 * PI / 2, label: '|−i⟩' }
    }
  };

  /* ---------- Lesson 3: vectors, 2x2 (any n x n) matrices, measurement, sampling ----------
     A ket is an array of complex numbers [c0, c1, ...]; a matrix is an array of rows. */
  function toDir(d) {
    if (!d) return null;
    if (typeof d === 'string') {
      var k = { z: [0, 0, 1], x: [1, 0, 0], y: [0, 1, 0] }[d.toLowerCase()];
      return k ? { x: k[0], y: k[1], z: k[2] } : null;
    }
    if (d.x != null) { var l = len(d); return l < EPS ? null : scale(d, 1 / l); }
    if (d.theta != null) return M.blochFromAngles(d.theta, d.phi || 0);
    return null;
  }
  M.toDir = toDir;
  M.vnorm = function (v) { var s = 0; for (var i = 0; i < v.length; i++) s += C.abs2(v[i]); return Math.sqrt(s); };
  M.vnormalize = function (v) {
    var n = M.vnorm(v);
    return n < EPS ? null : v.map(function (c) { return C.scale(c, 1 / n); });
  };
  M.identity = function (n) {
    var A = [];
    for (var i = 0; i < n; i++) { A.push([]); for (var j = 0; j < n; j++) A[i].push(C.of(i === j ? 1 : 0, 0)); }
    return A;
  };
  /* |u><v| : entry (i, j) = u_i conj(v_j) */
  M.outer = function (u, v) {
    return u.map(function (ui) { return v.map(function (vj) { return C.mul(ui, C.conj(vj)); }); });
  };
  /* projector |b><b| / <b|b>  (normalizes b, so any nonzero b works) */
  M.projector = function (b) {
    var n2 = 0;
    for (var i = 0; i < b.length; i++) n2 += C.abs2(b[i]);
    if (n2 < EPS) return null;
    return M.outer(b, b).map(function (row) { return row.map(function (c) { return C.scale(c, 1 / n2); }); });
  };
  M.matVec = function (A, v) {
    return A.map(function (row) {
      var s = C.of(0, 0);
      for (var j = 0; j < v.length; j++) s = C.add(s, C.mul(row[j], v[j]));
      return s;
    });
  };
  M.matMul = function (A, B) {
    return A.map(function (row) {
      return B[0].map(function (_, j) {
        var s = C.of(0, 0);
        for (var k = 0; k < B.length; k++) s = C.add(s, C.mul(row[k], B[k][j]));
        return s;
      });
    });
  };
  M.matAdd = function (A, B) { return A.map(function (row, i) { return row.map(function (c, j) { return C.add(c, B[i][j]); }); }); };
  M.matScale = function (A, k) {
    var z = typeof k === 'number' ? C.of(k, 0) : k;
    return A.map(function (row) { return row.map(function (c) { return C.mul(c, z); }); });
  };
  M.dagger = function (A) { return A[0].map(function (_, j) { return A.map(function (row) { return C.conj(row[j]); }); }); };
  M.matEqual = function (A, B, tol) {
    tol = tol == null ? 1e-9 : tol;
    return A.every(function (row, i) { return row.every(function (c, j) { return C.abs(C.sub(c, B[i][j])) <= tol; }); });
  };
  /* |+n> and |-n> for a Bloch direction n ({x,y,z}, {theta,phi} or 'z'|'x'|'y').
     |+n> = cos(t/2)|0> + e^{i p} sin(t/2)|1>,  |-n> = sin(t/2)|0> - e^{i p} cos(t/2)|1>
     (the antipode, written with alpha >= 0 as in Lesson 2). */
  M.basisState = function (n) {
    var d = toDir(n);
    if (!d) return null;
    var a = M.anglesFromBloch(d, 0), c = Math.cos(a.theta / 2), s = Math.sin(a.theta / 2);
    return {
      plus:  [C.of(c, 0), C.polar(s, a.phi)],
      minus: [C.of(s, 0), C.polar(-c, a.phi)],
      dir: d
    };
  };
  /* Named bases: kets in the order (+, -), ket labels, and the Bloch axis. */
  var R2 = Math.SQRT1_2;
  M.BASES = {
    z: { name: 'Z', kets: [[C.of(1), C.of(0)], [C.of(0), C.of(1)]], labels: ['|0⟩', '|1⟩'], dir: { x: 0, y: 0, z: 1 } },
    x: { name: 'X', kets: [[C.of(R2), C.of(R2)], [C.of(R2), C.of(-R2)]], labels: ['|+⟩', '|−⟩'], dir: { x: 1, y: 0, z: 0 } },
    y: { name: 'Y', kets: [[C.of(R2), C.of(0, R2)], [C.of(R2), C.of(0, -R2)]], labels: ['|+i⟩', '|−i⟩'], dir: { x: 0, y: 1, z: 0 } }
  };
  function kets(basis) {
    if (typeof basis === 'string') return M.BASES[basis.toLowerCase()].kets;
    if (basis && basis.kets) return basis.kets;
    if (basis && !Array.isArray(basis)) { var b = M.basisState(basis); return b ? [b.plus, b.minus] : null; }
    return basis;
  }
  M.basisKets = kets;
  /* change-of-basis matrix: row k is <b_k|, so (U psi)_k = <b_k|psi> */
  M.basisMatrix = function (basis) { return kets(basis).map(function (b) { return b.map(C.conj); }); };
  /* Born rule: p_k = |<b_k|psi>|^2 / <psi|psi>. basis: array of orthonormal kets,
     a name 'z'|'x'|'y', or a Bloch direction (gives [p(+n), p(-n)]). */
  M.bornProbs = function (basis, psi) {
    var B = kets(basis), n2 = 0;
    for (var i = 0; i < psi.length; i++) n2 += C.abs2(psi[i]);
    if (!B || n2 < EPS) return null;
    return B.map(function (b) { return C.abs2(M.inner(b, psi)) / n2; });
  };
  /* collapse: P psi / ||P psi||. bOrP is a ket b (projector |b><b|) or a projector
     matrix. Returns null when P psi = 0 (that outcome has probability 0). */
  M.collapse = function (psi, bOrP) {
    var P = Array.isArray(bOrP[0]) ? bOrP : M.projector(bOrP);
    return P ? M.vnormalize(M.matVec(P, psi)) : null;
  };
  M.postMeasure = function (basis, k, psi) { return M.collapse(psi, kets(basis)[k]); };
  /* p(+n) = (1 + n.r)/2 for unit Bloch vectors n (axis) and r (state) */
  M.probAlong = function (n, r) { var a = toDir(n), b = toDir(r); return (1 + dot(a, b)) / 2; };
  M.fidelity = M.overlap;
  M.dot3 = dot;
  /* sampling: rng() returns floats in [0, 1) (Course.rng(seed) or Math.random) */
  M.rng = function (seed) { return Course.rng(seed == null ? M.randomSeed() : seed); };
  M.randomSeed = function () { return (Math.floor(Math.random() * 4294967296) >>> 0) || 1; };
  M.sample = function (probs, rng) {
    rng = rng || Math.random;
    var tot = 0, i;
    for (i = 0; i < probs.length; i++) tot += Math.max(0, probs[i]);
    var u = rng() * tot, acc = 0;
    for (i = 0; i < probs.length; i++) { acc += Math.max(0, probs[i]); if (u < acc) return i; }
    for (i = probs.length - 1; i >= 0; i--) if (probs[i] > 0) return i;   /* rounding guard */
    return 0;
  };
  M.sampleCounts = function (probs, N, rng) {
    var counts = probs.map(function () { return 0; });
    for (var s = 0; s < N; s++) counts[M.sample(probs, rng)]++;
    return counts;
  };
  /* binomial standard error of a frequency: sqrt(p(1-p)/N); null for N = 0 */
  M.stdErr = function (p, N) { return N > 0 ? Math.sqrt(Math.max(0, p * (1 - p)) / N) : null; };
  /* a state drawn uniformly from the sphere: {theta, phi} */
  M.randomState = function (rng) {
    rng = rng || Math.random;
    var z = 2 * rng() - 1, phi = 2 * PI * rng();
    return { theta: Math.acos(clamp(z, -1, 1)), phi: wrap2pi(phi) };
  };

  /* ---------- Lesson 4: observables (Hermitian matrices, Pauli form, statistics) ---------- */
  function c(re, im) { return C.of(re, im || 0); }
  M.PAULI = {
    I: [[c(1), c(0)], [c(0), c(1)]],
    X: [[c(0), c(1)], [c(1), c(0)]],
    Y: [[c(0), c(0, -1)], [c(0, 1), c(0)]],
    Z: [[c(1), c(0)], [c(0), c(-1)]]
  };
  function vec3(a) {
    if (!a) return { x: 0, y: 0, z: 0 };
    if (Array.isArray(a)) return { x: +a[0] || 0, y: +a[1] || 0, z: +a[2] || 0 };
    return { x: +a.x || 0, y: +a.y || 0, z: +a.z || 0 };
  }
  M.matSub = function (A, B) { return A.map(function (row, i) { return row.map(function (z, j) { return C.sub(z, B[i][j]); }); }); };
  M.trace = function (A) { var s = c(0); for (var i = 0; i < A.length; i++) s = C.add(s, A[i][i]); return s; };
  M.det2 = function (A) { return C.sub(C.mul(A[0][0], A[1][1]), C.mul(A[0][1], A[1][0])); };
  M.isHermitian = function (A, tol) { return A.length === A[0].length && M.matEqual(A, M.dagger(A), tol == null ? 1e-9 : tol); };
  /* a0 I + ax X + ay Y + az Z = [[a0 + az, ax - i ay], [ax + i ay, a0 - az]] */
  M.fromPauli = function (a0, a) {
    var v = vec3(a);
    a0 = +a0 || 0;
    return [[c(a0 + v.z), c(v.x, -v.y)], [c(v.x, v.y), c(a0 - v.z)]];
  };
  /* real a0, a with A = a0 I + a.sigma (for a non-Hermitian A: the coefficients of (A + A†)/2) */
  M.toPauli = function (A) {
    return {
      a0: (A[0][0].re + A[1][1].re) / 2,
      a: { x: (A[0][1].re + A[1][0].re) / 2, y: (A[1][0].im - A[0][1].im) / 2, z: (A[0][0].re - A[1][1].re) / 2 }
    };
  };
  /* spin along n in units of hbar/2: n.sigma for the unit vector of n */
  M.spinOp = function (n) { var d = toDir(n); return d ? M.fromPauli(0, d) : null; };
  /* Eigen-decomposition of a 2x2 Hermitian matrix A = a0 I + a.sigma.
     values [a0 + |a|, a0 - |a|]; vectors [|+n>, |-n>] (Lesson 3's basisState) with n = a/|a|;
     projectors [P+, P-] = (I ± n.sigma)/2.  When |a| ~ 0 (A = a0 I): degenerate, one
     eigenvalue a0 (listed twice), every vector is an eigenvector; vectors = [|0>, |1>],
     dir = null, projectors = [I] (a measurement of A always gives a0 and changes nothing). */
  /* global phase chosen so that the first nonzero entry is real and positive (|1>, not -|1>) */
  function phaseFix(v) {
    for (var i = 0; i < v.length; i++) {
      if (C.abs(v[i]) > 1e-12) { var ph = C.polar(1, -C.arg(v[i])); return v.map(function (z) { return C.mul(z, ph); }); }
    }
    return v;
  }
  M.eigHermitian = function (A) {
    var p = M.toPauli(A), r = len(p.a), tol = 1e-9 * Math.max(1, Math.abs(p.a0));
    if (r <= tol) {
      return { values: [p.a0, p.a0], vectors: [[c(1), c(0)], [c(0), c(1)]], projectors: [M.identity(2)],
               dir: null, degenerate: true, a0: p.a0, a: p.a, length: 0 };
    }
    var n = scale(p.a, 1 / r), b = M.basisState(n), vp = phaseFix(b.plus), vm = phaseFix(b.minus);
    return { values: [p.a0 + r, p.a0 - r], vectors: [vp, vm], projectors: [M.projector(vp), M.projector(vm)],
             dir: n, degenerate: false, a0: p.a0, a: p.a, length: r };
  };
  /* sum_k lambda_k |v_k><v_k| (vectors normalized first): rebuilds A from its spectral decomposition */
  M.spectral = function (values, vectors) {
    var n = vectors[0].length, S = M.matScale(M.identity(n), 0);
    values.forEach(function (l, k) { S = M.matAdd(S, M.matScale(M.projector(vectors[k]), l)); });
    return S;
  };
  /* <psi|A|psi> / <psi|psi> as a complex number (any square A; real for Hermitian A) */
  M.expectationC = function (A, psi) {
    var n2 = 0;
    for (var i = 0; i < psi.length; i++) n2 += C.abs2(psi[i]);
    if (n2 < EPS) return null;
    return C.scale(M.inner(psi, M.matVec(A, psi)), 1 / n2);
  };
  /* <A> for Hermitian A: the real number <psi|A|psi> / <psi|psi> */
  M.expectation = function (A, psi) { var z = M.expectationC(A, psi); return z ? z.re : null; };
  /* (Delta A)^2 = <A^2> - <A>^2 (never below 0), and Delta A */
  M.variance = function (A, psi) {
    var m = M.expectation(A, psi);
    if (m == null) return null;
    return Math.max(0, M.expectation(M.matMul(A, A), psi) - m * m);
  };
  M.stdev = function (A, psi) { var v = M.variance(A, psi); return v == null ? null : Math.sqrt(v); };
  M.commutator = function (A, B) { return M.matSub(M.matMul(A, B), M.matMul(B, A)); };
  M.anticommutator = function (A, B) { return M.matAdd(M.matMul(A, B), M.matMul(B, A)); };
  /* Robertson: Delta A Delta B >= |<[A,B]>| / 2. Returns both sides and their parts. */
  M.robertson = function (A, B, psi) {
    var dA = M.stdev(A, psi), dB = M.stdev(B, psi), cm = M.expectationC(M.commutator(A, B), psi);
    if (dA == null || cm == null) return null;
    return { dA: dA, dB: dB, product: dA * dB, commutator: cm, bound: C.abs(cm) / 2 };
  };

  /* ================= colors ================= */
  function hexToRgb(h) {
    h = (h || '').trim();
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(h);
    if (!m) return null;
    var s = m[1];
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }
  function rgba(hex, a) {
    var c = hexToRgb(hex);
    return c ? 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')' : hex;
  }
  function palette() {
    return {
      ink: Course.color('ink'), paper: Course.color('paper'), accent: Course.color('accent'),
      amp: Course.color('amp'), basis: Course.color('basis'), prob: Course.color('prob')
    };
  }

  /* ================= Bloch sphere ================= */
  var FONT_MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';
  var FONT_MATH = '"Source Serif 4", Georgia, "Times New Roman", serif';

  Q.BlochSphere = function (target, options) {
    var opts = options || {};
    var canvas = target && target.tagName === 'CANVAS' ? target : (target || document.body).appendChild(document.createElement('canvas'));
    canvas.classList.add('bloch-canvas');
    if (opts.small) canvas.classList.add('bloch-small');
    if (!canvas.hasAttribute('role')) canvas.setAttribute('role', 'img');
    var defView = { az: (opts.view && opts.view.az != null ? opts.view.az : 30) * DEG,
                    el: (opts.view && opts.view.el != null ? opts.view.el : 20) * DEG };
    var view = { az: defView.az, el: defView.el };
    var rotatable = opts.rotatable !== false;
    var labels = opts.labels == null ? true : opts.labels;
    var axes = opts.axes !== false;
    var listeners = {};
    var states = [], byId = {};
    (opts.states || [{ id: 'psi', theta: 0, phi: 0, label: 'ψ' }]).forEach(function (s, i) {
      var st = {
        id: s.id || ('s' + i), theta: clamp(s.theta || 0, 0, PI), phi: wrap2pi(s.phi || 0),
        color: s.color || 'amp', label: s.label == null ? '' : s.label,
        draggable: s.draggable !== false, visible: s.visible !== false, guides: !!s.guides,
        labelSide: s.labelSide === -1 ? -1 : 1
      };
      states.push(st); byId[st.id] = st;
    });
    var drag = null, hoverId = null, anim = {}, geom = null, frame = 0, lastDragged = null;
    var mAxis = null, ghost = null, pulse = null;
    function makeAxis(dir, o) {
      var v = toDir(dir);
      if (!v) return null;
      o = o || {};
      return { v: v, plus: o.plus != null ? o.plus : '+', minus: o.minus != null ? o.minus : '−',
               plusNote: o.plusNote || '', minusNote: o.minusNote || '', color: o.color || 'basis' };
    }
    if (opts.measureAxis) mAxis = makeAxis(opts.measureAxis.dir, opts.measureAxis);
    var extra = [];   /* Lesson 4: further labelled axes, drawn like the measurement axis */
    function makeExtra(list) {
      return (list || []).map(function (a) { return a && makeAxis(a.dir, a); }).filter(Boolean);
    }
    extra = makeExtra(opts.extraAxes);
    function allAxes() { return (mAxis ? [mAxis] : []).concat(extra); }
    var api = { canvas: canvas, states: states.map(function (s) { return s.id; }) };

    function emit(type, detail) {
      (listeners[type] || []).forEach(function (fn) { try { fn(detail); } catch (e) { console.error(e); } });
      if (type === 'change') {
        try { canvas.dispatchEvent(new CustomEvent('bloch:change', { detail: detail })); } catch (e) { /* old browser */ }
      }
    }
    function info(st) {
      var ab = M.fromAngles(st.theta, st.phi), v = M.blochFromAngles(st.theta, st.phi);
      return { id: st.id, theta: st.theta, phi: st.phi, x: v.x, y: v.y, z: v.z, alpha: ab.alpha, beta: ab.beta, visible: st.visible };
    }
    function basisVectors() {
      var ca = Math.cos(view.az), sa = Math.sin(view.az), ce = Math.cos(view.el), se = Math.sin(view.el);
      return {
        c: { x: ce * ca, y: ce * sa, z: se },        /* toward the viewer */
        r: { x: -sa, y: ca, z: 0 },                  /* screen right */
        u: { x: -se * ca, y: -se * sa, z: ce }       /* screen up */
      };
    }

    var fit = Course.fitCanvas(canvas, {
      height: function (w) { return w; },
      draw: draw
    });
    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(function () { frame = 0; fit.redraw(); });
    }

    function draw(fs) {
      var ctx = fs.ctx, W = fs.width, H = fs.height;
      var small = opts.small || W < 260;
      var col = palette();
      var fontPx = small ? 11 : clamp(Math.round(W * 0.036), 12, 15);
      var withLabels = labels || opts.measureAxis !== undefined || mAxis || extra.length;
      var pad = withLabels ? (small ? 34 : clamp(W * 0.13, 38, 52)) : 12;   /* room for labels outside the rim */
      var R = Math.max(20, Math.min(W, H) / 2 - pad), cx = W / 2, cy = H / 2;
      var B = basisVectors();
      geom = { R: R, cx: cx, cy: cy, B: B };
      function P(v) { return { x: cx + R * dot(v, B.r), y: cy - R * dot(v, B.u), d: dot(v, B.c) }; }
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';

      /* body: soft shading so it reads as a ball */
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * PI);
      var g = ctx.createRadialGradient(cx - 0.35 * R, cy - 0.4 * R, R * 0.05, cx, cy, R);
      g.addColorStop(0, rgba(col.paper, 1));
      g.addColorStop(1, rgba(col.ink, 0.06));
      ctx.fillStyle = col.paper; ctx.fill();
      ctx.fillStyle = g; ctx.fill();

      /* great circles: split into front (solid) and back (dashed) runs */
      function circle(pt, front, alpha, width) {
        var N = 120, prev = P(pt(0)), open = false;
        ctx.beginPath();
        for (var i = 1; i <= N; i++) {
          var p = P(pt(2 * PI * i / N));
          if (((prev.d + p.d) / 2 >= 0) === front) {
            if (!open) { ctx.moveTo(prev.x, prev.y); open = true; }
            ctx.lineTo(p.x, p.y);
          } else open = false;
          prev = p;
        }
        ctx.setLineDash(front ? [] : [3, 4]);
        ctx.globalAlpha = front ? alpha : alpha * 0.6;
        ctx.strokeStyle = col.ink; ctx.lineWidth = width; ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
      var equator = function (t) { return { x: Math.cos(t), y: Math.sin(t), z: 0 }; };
      var merXZ = function (t) { return { x: Math.cos(t), y: 0, z: Math.sin(t) }; };
      var merYZ = function (t) { return { x: 0, y: Math.cos(t), z: Math.sin(t) }; };
      [[equator, 0.5, 1.2], [merXZ, 0.22, 1], [merYZ, 0.22, 1]].forEach(function (c) { circle(c[0], false, c[1], c[2]); });

      /* axes (basis color: measurement axes) */
      var AX = [
        { v: { x: 0, y: 0, z: 1 }, k: '0' }, { v: { x: 0, y: 0, z: -1 }, k: '1' },
        { v: { x: 1, y: 0, z: 0 }, k: '+' }, { v: { x: -1, y: 0, z: 0 }, k: '-' },
        { v: { x: 0, y: 1, z: 0 }, k: '+i' }, { v: { x: 0, y: -1, z: 0 }, k: '-i' }
      ];
      var O = P({ x: 0, y: 0, z: 0 });
      function drawAxes(front) {
        if (!axes) return;
        AX.forEach(function (a) {
          var p = P(a.v);
          if ((p.d >= -1e-9) !== front) return;
          ctx.beginPath(); ctx.moveTo(O.x, O.y); ctx.lineTo(p.x, p.y);
          ctx.strokeStyle = col.basis; ctx.lineWidth = 1.3;
          ctx.globalAlpha = front ? 0.75 : 0.4;
          ctx.setLineDash(front ? [] : [3, 3]);
          ctx.stroke(); ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(p.x, p.y, small ? 2.6 : 3.2, 0, 2 * PI);
          ctx.fillStyle = col.basis; ctx.fill();
          ctx.globalAlpha = 1;
        });
      }
      function drawAxisLabels() {
        if (!labels) return;
        ctx.font = '500 ' + fontPx + 'px ' + FONT_MONO;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        AX.forEach(function (a) {
          if (labels === 'poles' && a.k !== '0' && a.k !== '1') return;
          if (allAxes().some(function (m) { return Math.abs(dot(a.v, m.v)) > 0.985; })) return;   /* a measurement axis labels this end */
          var p = P(a.v), txt = M.CARDINAL[a.k].label;
          var dx = p.x - O.x, dy = p.y - O.y, l = Math.hypot(dx, dy);
          var ux = l < 4 ? 0.8 : dx / l, uy = l < 4 ? -0.6 : dy / l;   /* axis pointing at the viewer: go up-right */
          /* push the label's box clear of the tip: half its width sideways, half its height vertically */
          var hw = ctx.measureText(txt).width / 2, hh = fontPx * 0.55, gap = 6;
          /* tips near the rim get their label outside the outline */
          var base = l > 0.72 * R ? Math.max(l, R) : l;
          var reach = base + gap + hw * Math.abs(ux) + hh * Math.abs(uy);
          var lx = O.x + ux * reach, ly = O.y + uy * reach;
          if (l < 4) { lx = p.x + ux * (gap + hw); ly = p.y + uy * (gap + hh); }
          ctx.globalAlpha = p.d >= -1e-9 ? 1 : 0.85;   /* behind: slightly faded but >= 3:1 contrast */
          ctx.fillStyle = col.basis;
          ctx.fillText(txt, lx, ly);
        });
        ctx.globalAlpha = 1;
      }

      /* measurement axis: thick basis-colored line through the sphere, diamond caps */
      function drawMeasureAxis(front) {
        allAxes().forEach(function (ax) { drawOneAxis(ax, front); });
      }
      function drawOneAxis(ax, front) {
        var ac = col[ax.color] || col.basis;
        [ax.v, scale(ax.v, -1)].forEach(function (e) {
          var p = P(e), q = P(scale(e, 1.1));
          if ((p.d >= -1e-9) !== front) return;
          ctx.strokeStyle = ac; ctx.lineWidth = small ? 2.6 : 3.4;
          ctx.globalAlpha = front ? 1 : 0.55;
          ctx.setLineDash(front ? [] : [6, 4]);
          ctx.beginPath(); ctx.moveTo(O.x, O.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          ctx.setLineDash([]);
          var s = small ? 5 : 6.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x + s, p.y); ctx.lineTo(p.x, p.y + s); ctx.lineTo(p.x - s, p.y); ctx.closePath();
          ctx.fillStyle = front ? ac : col.paper; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = ac; ctx.stroke();
          ctx.globalAlpha = 1;
        });
      }
      function drawMeasureLabels() {
        allAxes().forEach(drawOneLabelSet);
      }
      function drawOneLabelSet(mAxis) {
        var fs1 = fontPx + 1, fs2 = Math.max(11, fontPx - 1), ac = col[mAxis.color] || col.basis;
        [[mAxis.v, mAxis.plus, mAxis.plusNote, 1], [scale(mAxis.v, -1), mAxis.minus, mAxis.minusNote, -1]].forEach(function (a) {
          if (!a[1] && !a[2]) return;
          var p = P(a[0]), dx = p.x - O.x, dy = p.y - O.y, l = Math.hypot(dx, dy);
          /* axis pointing at the viewer: + goes up-right, - down-left */
          var ux = l < 4 ? 0.8 * a[3] : dx / l, uy = l < 4 ? -0.6 * a[3] : dy / l;
          ctx.font = '600 ' + fs1 + 'px ' + FONT_MONO;
          var w1 = a[1] ? ctx.measureText(a[1]).width : 0;
          ctx.font = '500 ' + fs2 + 'px ' + FONT_MONO;
          var w2 = a[2] ? ctx.measureText(a[2]).width : 0;
          var hw = Math.max(w1, w2) / 2, lines = (a[1] ? 1 : 0) + (a[2] ? 1 : 0);
          var hh = lines * fs1 * 0.62, gap = 9;
          var base = l > 0.72 * R ? Math.max(l * 1.1, R) : l;
          var reach = base + gap + hw * Math.abs(ux) + hh * Math.abs(uy);
          var cxl = O.x + ux * reach, cyl = O.y + uy * reach;
          if (l < 4) { cxl = p.x + ux * (gap + hw + 6); cyl = p.y + uy * (gap + hh + 6); }
          cxl = clamp(cxl, hw + 2, W - hw - 2); cyl = clamp(cyl, hh + 2, H - hh - 2);
          var y = cyl - (lines - 1) * fs1 * 0.55;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 4; ctx.strokeStyle = col.paper; ctx.lineJoin = 'round';
          if (a[1]) {
            ctx.font = '600 ' + fs1 + 'px ' + FONT_MONO;
            ctx.strokeText(a[1], cxl, y); ctx.fillStyle = ac; ctx.fillText(a[1], cxl, y);
            y += fs1 * 1.1;
          }
          if (a[2]) {
            ctx.font = '500 ' + fs2 + 'px ' + FONT_MONO;
            ctx.strokeText(a[2], cxl, y); ctx.fillStyle = col.prob; ctx.fillText(a[2], cxl, y);
          }
        });
      }

      drawAxes(false);
      drawMeasureAxis(false);

      /* great-circle arc between two states */
      var arcPts = null;
      if (opts.arc) {
        var sa = byId[opts.arc[0]], sb = byId[opts.arc[1]];
        if (sa && sb && sa.visible && sb.visible) {
          var sl = slerpFn(M.blochFromAngles(sa.theta, sa.phi), M.blochFromAngles(sb.theta, sb.phi));
          if (sl.omega > 1e-3) {
            arcPts = [];
            var n = Math.max(8, Math.ceil(sl.omega / PI * 64));
            for (var i = 0; i <= n; i++) arcPts.push(P(sl.at(i / n)));
            arcPts.mid = sl.at(0.5);
          }
        }
      }
      function drawArc(front) {
        if (!arcPts) return;
        ctx.strokeStyle = col.ink; ctx.lineWidth = 2;
        for (var i = 1; i < arcPts.length; i++) {
          var a = arcPts[i - 1], b = arcPts[i];
          if (((a.d + b.d) / 2 >= 0) !== front) continue;
          ctx.globalAlpha = front ? 0.85 : 0.4;
          ctx.setLineDash(front ? [] : [3, 4]);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
      drawArc(false);

      /* outline */
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * PI);
      ctx.strokeStyle = col.ink; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.3; ctx.stroke(); ctx.globalAlpha = 1;

      [[equator, 0.55, 1.3], [merXZ, 0.25, 1], [merYZ, 0.25, 1]].forEach(function (c) { circle(c[0], true, c[1], c[2]); });
      drawAxes(true);
      drawMeasureAxis(true);
      drawArc(true);
      if (arcPts) {
        var mp = P(arcPts.mid), dxm = mp.x - O.x, dym = mp.y - O.y, lm = Math.hypot(dxm, dym) || 1;
        ctx.font = 'italic 600 ' + (fontPx + 3) + 'px ' + FONT_MATH;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = col.ink; ctx.globalAlpha = mp.d >= 0 ? 1 : 0.6;
        ctx.fillText('Ω', mp.x + dxm / lm * 14, mp.y + dym / lm * 14);
        ctx.globalAlpha = 1;
      }
      drawAxisLabels();
      drawMeasureLabels();

      /* ghost: where a collapsed state was before the measurement */
      if (ghost) {
        var gp = P(ghost.v), gc = col[ghost.color] || col.amp, grad = small ? 5 : 7;
        ctx.save();
        ctx.globalAlpha = gp.d < -1e-6 ? 0.6 : 0.9;
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(O.x, O.y); ctx.lineTo(gp.x, gp.y);
        ctx.strokeStyle = gc; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.beginPath(); ctx.arc(gp.x, gp.y, grad, 0, 2 * PI);
        ctx.fillStyle = col.paper; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
        ctx.setLineDash([]);
        if (ghost.label) {
          var gdx = gp.x - O.x, gdy = gp.y - O.y, gl = Math.hypot(gdx, gdy);
          var gux = gl > 3 ? gdx / gl : -0.7, guy = gl > 3 ? gdy / gl : -0.7;
          ctx.font = 'italic 600 ' + (fontPx + 1) + 'px ' + FONT_MATH;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          var gx = gp.x + (gux * 0.8 + guy * 0.6) * (grad + fontPx), gy = gp.y + (guy * 0.8 - gux * 0.6) * (grad + fontPx);
          ctx.globalAlpha = 1; ctx.lineWidth = 3; ctx.strokeStyle = col.paper; ctx.strokeText(ghost.label, gx, gy);
          ctx.fillStyle = gc; ctx.globalAlpha = 0.9; ctx.fillText(ghost.label, gx, gy);
        }
        ctx.restore();
      }

      /* states, back to front */
      var vis = states.filter(function (s) { return s.visible; }).map(function (s) {
        var v = M.blochFromAngles(s.theta, s.phi);
        return { s: s, v: v, p: P(v) };
      }).sort(function (a, b) { return a.p.d - b.p.d; });
      vis.forEach(function (o) {
        var s = o.s, p = o.p, c = col[s.color] || col.amp, back = p.d < -1e-6;
        if (s.guides) drawGuides(ctx, o, c, P, O, fontPx);
        /* state vector */
        ctx.beginPath(); ctx.moveTo(O.x, O.y); ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = c; ctx.lineWidth = small ? 2.2 : 2.8;
        ctx.globalAlpha = back ? 0.45 : 1;
        if (back) ctx.setLineDash([5, 4]);
        ctx.stroke(); ctx.setLineDash([]);
        /* halo while dragging or hovering */
        if ((drag && drag.mode === 'state' && drag.id === s.id) || hoverId === s.id) {
          ctx.beginPath(); ctx.arc(p.x, p.y, small ? 12 : 16, 0, 2 * PI);
          ctx.fillStyle = c; ctx.globalAlpha = 0.16; ctx.fill();
        }
        /* point: filled in front, hollow behind */
        var rad = small ? 5 : 7;
        ctx.globalAlpha = back ? 0.75 : 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, 2 * PI);
        ctx.fillStyle = back ? col.paper : c; ctx.fill();
        ctx.lineWidth = back ? 2 : 1.8; ctx.strokeStyle = back ? c : col.paper; ctx.stroke();
        if (!back) { ctx.beginPath(); ctx.arc(p.x, p.y, rad + 1.2, 0, 2 * PI); ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.stroke(); }
        /* label */
        if (s.label) {
          var dx = p.x - O.x, dy = p.y - O.y, l = Math.hypot(dx, dy);
          var ux = l > 3 ? dx / l : 0.7, uy = l > 3 ? dy / l : -0.7;
          /* rotate the label a little off the radial line so it clears the axis labels */
          var sd = s.labelSide;
          var lx = p.x + (ux * 0.8 - sd * uy * 0.6) * (rad + fontPx), ly = p.y + (uy * 0.8 + sd * ux * 0.6) * (rad + fontPx);
          ctx.font = 'italic 600 ' + (fontPx + 3) + 'px ' + FONT_MATH;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = col.paper; ctx.globalAlpha = back ? 0.7 : 1;
          ctx.strokeText(s.label, lx, ly);
          ctx.fillStyle = c; ctx.fillText(s.label, lx, ly);
        }
        ctx.globalAlpha = 1;
      });
      /* ring pulse where a collapse landed */
      if (pulse) {
        var now = (window.performance && performance.now) ? performance.now() : Date.now();
        var age = (now - pulse.t0) / 650;
        if (age >= 1) pulse = null;
        else {
          var pp = P(pulse.v), ee = 1 - Math.pow(1 - age, 2);
          ctx.beginPath(); ctx.arc(pp.x, pp.y, (small ? 6 : 8) + (small ? 16 : 24) * ee, 0, 2 * PI);
          ctx.strokeStyle = col[pulse.color] || col.prob; ctx.lineWidth = 2.5;
          ctx.globalAlpha = 0.85 * (1 - age); ctx.stroke(); ctx.globalAlpha = 1;
          schedule();
        }
      }
      updateAria();
    }

    /* theta and phi construction: drop line to the equator, phi arc, theta arc */
    function drawGuides(ctx, o, c, P, O, fontPx) {
      var s = o.s, v = o.v, st = Math.sin(s.theta);
      ctx.save();
      ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.75;
      ctx.setLineDash([4, 4]);
      var foot = { x: v.x, y: v.y, z: 0 }, pf = P(foot);
      if (st > 0.03) {
        ctx.beginPath(); ctx.moveTo(o.p.x, o.p.y); ctx.lineTo(pf.x, pf.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(O.x, O.y); ctx.lineTo(pf.x, pf.y); ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.font = 'italic ' + (fontPx + 1) + 'px ' + FONT_MATH;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      /* phi arc in the equator plane, radius 0.3, from +x */
      if (st > 0.03 && s.phi > 0.02) {
        var r1 = 0.3, n1 = Math.max(6, Math.ceil(s.phi / (2 * PI) * 48));
        ctx.beginPath();
        for (var i = 0; i <= n1; i++) {
          var t = s.phi * i / n1, q = P({ x: r1 * Math.cos(t), y: r1 * Math.sin(t), z: 0 });
          if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y);
        }
        ctx.stroke();
        var qm = P({ x: 0.42 * Math.cos(s.phi / 2), y: 0.42 * Math.sin(s.phi / 2), z: 0 });
        ctx.fillText('φ', qm.x, qm.y);
      }
      /* theta arc from +z toward the state, radius 0.24 */
      if (s.theta > 0.03) {
        var r2 = 0.24, n2 = Math.max(6, Math.ceil(s.theta / PI * 32));
        var dir = st > 1e-6 ? { x: Math.cos(s.phi), y: Math.sin(s.phi) } : { x: 1, y: 0 };
        ctx.beginPath();
        for (var j = 0; j <= n2; j++) {
          var tt = s.theta * j / n2, w = P({ x: r2 * Math.sin(tt) * dir.x, y: r2 * Math.sin(tt) * dir.y, z: r2 * Math.cos(tt) });
          if (j) ctx.lineTo(w.x, w.y); else ctx.moveTo(w.x, w.y);
        }
        ctx.stroke();
        var hm = s.theta / 2, wm = P({ x: 0.36 * Math.sin(hm) * dir.x, y: 0.36 * Math.sin(hm) * dir.y, z: 0.36 * Math.cos(hm) });
        ctx.fillText('θ', wm.x, wm.y);
      }
      ctx.restore();
    }

    function updateAria() {
      var txt;
      if (typeof opts.ariaLabel === 'function') txt = opts.ariaLabel(api);
      else {
        txt = 'Bloch sphere. ' + states.filter(function (s) { return s.visible; }).map(function (s) {
          var v = M.blochFromAngles(s.theta, s.phi);
          return (s.label || s.id) + ': theta ' + Math.round(s.theta / DEG) + ' degrees, phi ' + Math.round(s.phi / DEG) +
            ' degrees, Bloch vector (' + [v.x, v.y, v.z].map(function (k) { return Course.num(k, 2); }).join(', ') + ').';
        }).join(' ');
        if (mAxis) {
          txt += ' Measurement axis along (' + [mAxis.v.x, mAxis.v.y, mAxis.v.z].map(function (k) { return Course.num(k, 2); }).join(', ') +
            '), plus end ' + mAxis.plus + (mAxis.plusNote ? ' ' + mAxis.plusNote : '') + ', minus end ' + mAxis.minus + (mAxis.minusNote ? ' ' + mAxis.minusNote : '') + '.';
        }
        extra.forEach(function (ax) {
          txt += ' Axis along (' + [ax.v.x, ax.v.y, ax.v.z].map(function (k) { return Course.num(k, 2); }).join(', ') + '), ends ' + ax.plus + ' and ' + ax.minus + '.';
        });
      }
      if (canvas.getAttribute('aria-label') !== txt) canvas.setAttribute('aria-label', txt);
    }

    /* ---------- pointer input ---------- */
    function local(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    function screenPos(st) {
      if (!geom) return null;
      var v = M.blochFromAngles(st.theta, st.phi), B = geom.B;
      return { x: geom.cx + geom.R * dot(v, B.r), y: geom.cy - geom.R * dot(v, B.u), d: dot(v, B.c) };
    }
    function pick(pt, pointerType) {
      var reach = pointerType === 'touch' || pointerType === 'pen' ? 30 : 18;
      var best = null, bestScore = Infinity;
      states.forEach(function (st) {
        if (!st.visible || !st.draggable) return;
        var p = screenPos(st);
        if (!p) return;
        var d = Math.hypot(pt.x - p.x, pt.y - p.y);
        if (d > reach) return;
        var score = d + (p.d < -0.05 ? 10 : 0) - (st.id === lastDragged ? 1 : 0);
        if (score <= bestScore) { bestScore = score; best = { id: st.id, d: p.d }; }
      });
      return best;
    }
    function vectorAt(pt, side) {
      var a = (pt.x - geom.cx) / geom.R, b = (geom.cy - pt.y) / geom.R, B = geom.B;
      var rr = a * a + b * b, d;
      if (rr >= 1) { var k = 1 / Math.sqrt(rr); a *= k; b *= k; d = 0; }
      else d = side * Math.sqrt(1 - rr);
      return add(add(scale(B.r, a), scale(B.u, b)), scale(B.c, d));
    }
    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (drag && !e.isPrimary) return;                 /* ignore a second finger */
      drag = null;                                      /* a new primary pointer ends any stale drag */
      if (!geom) return;
      var pt = local(e), hit = pick(pt, e.pointerType);
      if (hit) {
        stopAnim(hit.id);
        drag = { mode: 'state', id: hit.id, side: hit.d >= -0.02 ? 1 : -1, pid: e.pointerId };
        lastDragged = hit.id;
        emit('dragstart', { id: hit.id });
      } else if (rotatable) {
        drag = { mode: 'view', x: pt.x, y: pt.y, az: view.az, el: view.el, pid: e.pointerId };
      } else return;
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      canvas.classList.add('is-dragging');
      if (drag.mode === 'state') moveState(pt);
      schedule();
    });
    function moveState(pt) {
      var st = byId[drag.id];
      var v = vectorAt(pt, drag.side);
      var ang = M.anglesFromBloch(v, st.phi);
      st.theta = ang.theta; st.phi = ang.phi;
      emit('change', Object.assign(info(st), { source: 'drag' }));
    }
    canvas.addEventListener('pointermove', function (e) {
      var pt = local(e);
      if (!drag) {
        if (e.pointerType === 'mouse') {
          var h = pick(pt, 'mouse');
          var id = h ? h.id : null;
          if (id !== hoverId) { hoverId = id; schedule(); }
          canvas.style.cursor = h ? 'grab' : (rotatable ? 'move' : 'default');
        }
        return;
      }
      if (e.pointerId !== drag.pid) return;
      e.preventDefault();
      if (drag.mode === 'state') moveState(pt);
      else {
        view.az = drag.az - (pt.x - drag.x) / geom.R;
        view.el = clamp(drag.el + (pt.y - drag.y) / geom.R, -85 * DEG, 85 * DEG);
        emit('view', { az: view.az / DEG, el: view.el / DEG });
      }
      schedule();
    });
    function endDrag(e) {
      if (!drag || (e && e.pointerId != null && e.pointerId !== drag.pid)) return;
      var was = drag;
      drag = null;
      canvas.classList.remove('is-dragging');
      if (was.mode === 'state') emit('dragend', { id: was.id });
      schedule();
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('lostpointercapture', endDrag);
    canvas.addEventListener('pointerleave', function () { if (hoverId) { hoverId = null; schedule(); } });
    /* belt and braces for old iOS: a touch on the sphere never scrolls */
    canvas.addEventListener('touchmove', function (e) { if (drag) e.preventDefault(); }, { passive: false });

    /* ---------- animation ---------- */
    function stopAnim(id) { if (anim[id]) { anim[id].stop = true; delete anim[id]; } }
    /* ao (optional): {dur, ease: 'in' | 'inout', source (of the final change event), onDone} */
    function animateTo(st, target, ao) {
      ao = ao || {};
      stopAnim(st.id);
      var a = M.blochFromAngles(st.theta, st.phi), b = M.blochFromAngles(target.theta, target.phi);
      var sl = slerpFn(a, b);
      if (Course.reducedMotion() || sl.omega < 1e-3) { st.theta = target.theta; st.phi = target.phi; return false; }
      var job = { stop: false }, t0 = null, dur = ao.dur || (260 + 220 * sl.omega / PI);
      anim[st.id] = job;
      function step(ts) {
        if (job.stop) return;
        if (t0 == null) t0 = ts;
        var t = Math.min(1, (ts - t0) / dur);
        var e = ao.ease === 'in' ? t * t * t : (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
        if (t >= 1) {
          st.theta = target.theta; st.phi = target.phi; delete anim[st.id];
          emit('change', Object.assign(info(st), { source: ao.source || 'api' })); fit.redraw();
          if (ao.onDone) ao.onDone();
          return;
        }
        var ang = M.anglesFromBloch(sl.at(e), st.phi);
        st.theta = ang.theta; st.phi = ang.phi;
        emit('change', Object.assign(info(st), { source: 'animate' }));
        fit.redraw();
        requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
      return true;
    }

    /* ---------- public API ---------- */
    api.on = function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); return api; };
    api.get = function (id) { var st = byId[id || states[0].id]; return st ? info(st) : null; };
    api.set = function (id, s, o) {
      o = o || {};
      var st = byId[id];
      if (!st || !s) return api;
      var target;
      if (s.alpha && s.beta) {
        target = M.toAngles(s.alpha, s.beta, st.phi);
        if (!target) return api;
      } else if (s.x != null) target = M.anglesFromBloch(s, st.phi);
      else target = { theta: s.theta != null ? s.theta : st.theta, phi: s.phi != null ? s.phi : st.phi };
      target.theta = clamp(target.theta, 0, PI);
      target.phi = wrap2pi(target.phi);
      if (o.animate && animateTo(st, target)) return api;
      stopAnim(id);
      st.theta = target.theta; st.phi = target.phi;
      if (!o.silent) emit('change', Object.assign(info(st), { source: o.source || 'api' }));
      schedule();
      return api;
    };
    api.configure = function (id, props) {
      var st = byId[id];
      if (!st || !props) return api;
      ['guides', 'label', 'color', 'draggable'].forEach(function (k) { if (props[k] !== undefined) st[k] = props[k]; });
      schedule();
      return api;
    };
    api.setVisible = function (id, v) { var st = byId[id]; if (st && st.visible !== !!v) { st.visible = !!v; schedule(); } return api; };
    api.setView = function (v) {
      if (v.az != null) view.az = v.az * DEG;
      if (v.el != null) view.el = clamp(v.el, -85, 85) * DEG;
      schedule(); emit('view', { az: view.az / DEG, el: view.el / DEG });
      return api;
    };
    api.resetView = function () { return api.setView({ az: defView.az / DEG, el: defView.el / DEG }); };
    api.redraw = function () { fit.redraw(); return api; };

    /* ---------- measurement axis and collapse (Lesson 3) ---------- */
    api.setMeasureAxis = function (dir, o) {
      mAxis = dir ? makeAxis(dir, o) : null;
      schedule();
      return api;
    };
    /* Lesson 4: extra labelled axes, e.g. two observables at once.
       list: [{dir, plus, minus, plusNote, minusNote, color: 'basis'|'accent'|'prob'|'amp'|'ink'}] or null */
    api.setExtraAxes = function (list) { extra = makeExtra(list); schedule(); return api; };
    api.getExtraAxes = function () { return extra.map(function (a) { return { x: a.v.x, y: a.v.y, z: a.v.z, plus: a.plus, minus: a.minus, color: a.color }; }); };
    api.setAxisNotes = function (plusNote, minusNote) {
      if (mAxis) { mAxis.plusNote = plusNote || ''; mAxis.minusNote = minusNote || ''; schedule(); }
      return api;
    };
    api.getMeasureAxis = function () {
      if (!mAxis) return null;
      var a = M.anglesFromBloch(mAxis.v, 0);
      return { x: mAxis.v.x, y: mAxis.v.y, z: mAxis.v.z, theta: a.theta, phi: a.phi, plus: mAxis.plus, minus: mAxis.minus };
    };
    api.clearGhost = function () { if (ghost) { ghost = null; schedule(); } return api; };
    api.collapse = function (id, outcome, o) {
      o = o || {};
      var st = byId[id];
      var dir = o.to ? toDir(o.to) : (mAxis ? mAxis.v : null);
      if (!st || !dir) return api;
      var k = (outcome === 1 || outcome === '-' || outcome === '−') ? 1 : 0;
      var v = k ? scale(dir, -1) : dir;
      ghost = o.ghost === false ? null : { v: M.blochFromAngles(st.theta, st.phi), color: st.color, label: o.ghostLabel || '' };
      var target = M.anglesFromBloch(v, st.phi);
      function done() {
        pulse = Course.reducedMotion() ? null : { v: v, color: o.pulseColor || 'prob', t0: (window.performance && performance.now) ? performance.now() : Date.now() };
        emit('collapse', { id: id, outcome: k, x: v.x, y: v.y, z: v.z });
        schedule();
      }
      if (animateTo(st, target, { dur: o.duration || 480, ease: 'in', source: 'collapse', onDone: done })) { schedule(); return api; }
      st.theta = target.theta; st.phi = target.phi;
      emit('change', Object.assign(info(st), { source: 'collapse' }));
      done();
      return api;
    };
    canvas.blochSphere = api;
    return api;
  };

  /* ================= unique id prefixes ================= */
  function uniquePrefix(pre, suffixes, who) {
    function clash(p) { return suffixes.some(function (sfx) { return document.getElementById(p + '-' + sfx); }); }
    if (!clash(pre)) return pre;
    var k = 2;
    while (clash(pre + '-' + k)) k++;
    if (window.console) console.warn(who + ': ids with prefix "' + pre + '" already exist on the page; using "' + pre + '-' + k + '" instead.');
    return pre + '-' + k;
  }

  /* ================= angle controls (sliders + number inputs) ================= */
  var ctlCount = 0;
  Q.angleControls = function (container, sphere, id, o) {
    o = o || {};
    var pre = uniquePrefix(o.prefix || ('ang' + (++ctlCount)), ['theta', 'phi', 'theta-num', 'phi-num'], 'Quantum.angleControls');
    var name = o.name || '';
    var wrap = document.createElement('div');
    wrap.className = 'controls angle-controls';
    function row(key, sym, desc, max, step) {
      var d = document.createElement('div');
      d.className = 'control angle-ctrl';
      d.innerHTML =
        '<div class="angle-ctrl-head"><label for="' + pre + '-' + key + '">' + sym + (name ? ' of ' + name : '') + ' <span class="angle-desc">' + desc + '</span></label>' +
        '<span class="num-wrap"><input type="number" class="num-input" id="' + pre + '-' + key + '-num" min="0" max="' + max + '" step="0.1" inputmode="decimal" aria-label="' + sym + (name ? ' of ' + name : '') + ' in degrees"><span aria-hidden="true">°</span></span></div>' +
        '<input type="range" id="' + pre + '-' + key + '" min="0" max="' + max + '" step="' + step + '">';
      wrap.appendChild(d);
      return { range: d.querySelector('input[type=range]'), num: d.querySelector('input[type=number]') };
    }
    var th = row('theta', 'θ', 'from +z', 180, 1);
    var ph = row('phi', 'φ', 'from +x', 360, 1);
    container.appendChild(wrap);
    var busy = null;
    function update(src) {
      var s = sphere.get(id);
      if (!s) return;
      var tDeg = s.theta / DEG, pDeg = s.phi / DEG;
      if (src !== th.range) th.range.value = Math.round(tDeg);
      if (src !== ph.range) ph.range.value = Math.round(pDeg);
      if (document.activeElement !== th.num) th.num.value = (Math.round(tDeg * 10) / 10).toFixed(1);
      if (document.activeElement !== ph.num) ph.num.value = (Math.round(pDeg * 10) / 10).toFixed(1);
      th.range.setAttribute('aria-valuetext', Math.round(tDeg) + ' degrees');
      ph.range.setAttribute('aria-valuetext', Math.round(pDeg) + ' degrees');
    }
    function setFrom(src, key, deg) {
      if (!isFinite(deg)) return;
      var s = {};
      if (key === 'theta') s.theta = clamp(deg, 0, 180) * DEG;
      else s.phi = wrap2pi(deg * DEG);
      busy = src;
      sphere.set(id, s, { source: 'control' });
      busy = null;
      update(src);
    }
    th.range.addEventListener('input', function () { setFrom(th.range, 'theta', +th.range.value); });
    ph.range.addEventListener('input', function () { setFrom(ph.range, 'phi', +ph.range.value); });
    /* The box shows one decimal. A change event that only repeats the displayed (rounded) value,
       e.g. on blur after Enter, must not overwrite a more precise value typed a moment ago. */
    function shown(key) { return (Math.round(sphere.get(id)[key] / DEG * 10) / 10).toFixed(1); }
    th.num.addEventListener('change', function () {
      if (th.num.value !== shown('theta')) setFrom(th.num, 'theta', parseFloat(th.num.value));
      th.num.value = shown('theta');
    });
    ph.num.addEventListener('change', function () {
      if (ph.num.value !== shown('phi')) setFrom(ph.num, 'phi', parseFloat(ph.num.value));
      ph.num.value = shown('phi');
    });
    [th.num, ph.num].forEach(function (n) {
      n.addEventListener('keydown', function (e) { if (e.key === 'Enter') n.dispatchEvent(new Event('change')); });
    });
    sphere.on('change', function (d) { if (d.id === id) update(busy); });
    update(null);
    return { update: function () { update(null); }, theta: th, phi: ph, prefix: pre };
  };

  /* ================= amplitude editor ================= */
  var BASES = {
    z: { title: 'Z basis', kets: ['|0⟩', '|1⟩'], amps: function (a, b) { return [a, b]; } },
    x: { title: 'X basis', kets: ['|+⟩', '|−⟩'], amps: function (a, b) { var s = Math.SQRT1_2; return [C.scale(C.add(a, b), s), C.scale(C.sub(a, b), s)]; } },
    /* <+i| = (1, -i)/√2 and <-i| = (1, i)/√2 */
    y: { title: 'Y basis', kets: ['|+i⟩', '|−i⟩'], amps: function (a, b) { var s = Math.SQRT1_2, ib = C.mul(C.of(0, 1), b); return [C.scale(C.sub(a, ib), s), C.scale(C.add(a, ib), s)]; } }
  };
  Q.AmplitudeEditor = function (container, options) {
    var o = options || {};
    var bases = o.bases || ['z', 'x'];
    var pre = uniquePrefix(o.idPrefix || 'ae', ['ra', 'rb', 'pa', 'pb', 'norm', 'normalize', 'auto', 'gamma', 'rel', 'canon', 'note', 'a-val', 'b-val']
      .concat(bases.map(function (k) { return k + '0'; })), 'Quantum.AmplitudeEditor');
    var a0 = o.alpha || C.of(1, 0), b0 = o.beta || C.of(0, 0);
    /* internal state in polar form so a phase survives a zero magnitude */
    var st = { ra: C.abs(a0), pa: C.abs(a0) > EPS ? C.arg(a0) / DEG : 0, rb: C.abs(b0), pb: C.abs(b0) > EPS ? C.arg(b0) / DEG : 0, gamma: 0 };
    var listeners = [];
    var root = document.createElement('div');
    root.className = 'amp-editor';
    function coefBlock(k, sym, ket) {
      return '<fieldset class="amp-coef"><legend><span class="c-amp">' + sym + '</span>: amplitude of <span class="c-basis">' + ket + '</span></legend>' +
        '<div class="control"><label for="' + pre + '-r' + k + '"><span>|' + sym + '| length</span><output id="' + pre + '-r' + k + '-out"></output></label>' +
        '<input type="range" id="' + pre + '-r' + k + '" min="0" max="1" step="0.01"></div>' +
        '<div class="control"><label for="' + pre + '-p' + k + '"><span>arg ' + sym + ' phase</span><output id="' + pre + '-p' + k + '-out"></output></label>' +
        '<input type="range" id="' + pre + '-p' + k + '" min="-180" max="180" step="1"></div>' +
        '<p class="amp-value"><span class="c-amp">' + sym + '</span> = <span id="' + pre + '-' + k + '-val"></span></p></fieldset>';
    }
    var html = '<div class="amp-coefs">' + coefBlock('a', 'α', '|0⟩') + coefBlock('b', 'β', '|1⟩') + '</div>' +
      '<div class="amp-norm-row"><span class="amp-norm" id="' + pre + '-norm"></span>' +
      '<button type="button" class="btn btn-small" id="' + pre + '-normalize">Normalize</button>' +
      '<label class="check"><input type="checkbox" id="' + pre + '-auto"> Keep normalized</label></div>';
    if (o.globalPhase !== false) {
      html += '<div class="control amp-gamma"><label for="' + pre + '-gamma"><span>Multiply both by e<sup>iγ</sup>: γ</span><output id="' + pre + '-gamma-out"></output></label>' +
        '<input type="range" id="' + pre + '-gamma" min="-180" max="180" step="1" value="0"></div>';
    }
    html += '<div class="readout amp-readout"><div><span>relative phase arg β − arg α</span><span id="' + pre + '-rel"></span></div>' +
      '<div><span>same state, global phase removed</span><span id="' + pre + '-canon"></span></div></div>';
    html += '<div class="amp-bars">' + bases.map(function (k) {
      var B = BASES[k];
      return '<div class="amp-basis"><p class="amp-basis-title">' + B.title + '</p><div class="bars">' +
        B.kets.map(function (ket, j) {
          return '<div class="bar-row"><span>|⟨' + ket.slice(1, -1) + '|ψ⟩|²</span><span class="bar-track"><span class="fill" id="' + pre + '-' + k + j + '"></span></span><span class="bar-val" id="' + pre + '-' + k + j + '-v"></span></div>';
        }).join('') +
        '<div class="bar-sum"><span>sum</span><span id="' + pre + '-' + k + '-sum"></span></div></div></div>';
    }).join('') + '</div><p class="lab-note amp-note" id="' + pre + '-note" aria-live="polite"></p>';
    root.innerHTML = html;
    container.appendChild(root);
    function $(s) { return document.getElementById(pre + '-' + s); }
    var autoBox = $('auto');
    autoBox.checked = !!o.autoNormalize;

    function amps() { return { a: C.polar(st.ra, st.pa * DEG), b: C.polar(st.rb, st.pb * DEG) }; }
    function snapshot() {
      var z = amps(), n = M.norm(z.a, z.b), nn = M.normalize(z.a, z.b);
      var ang = nn ? M.toAngles(nn.alpha, nn.beta, wrap2pi((st.pb - st.pa) * DEG)) : null;
      var probs = {};
      bases.forEach(function (k) { probs[k] = BASES[k].amps(z.a, z.b).map(C.abs2); });
      return {
        alpha: z.a, beta: z.b, norm: n,
        normalized: nn ? { alpha: nn.alpha, beta: nn.beta } : null,
        theta: ang ? ang.theta : null, phi: ang ? ang.phi : null,
        bloch: nn ? M.toBloch(nn.alpha, nn.beta) : null,
        probs: probs, gamma: st.gamma * DEG
      };
    }
    var syncing = false;
    function render(source) {
      var s = snapshot();
      $('ra').value = st.ra; $('rb').value = st.rb;
      $('pa').value = Math.round(st.pa); $('pb').value = Math.round(st.pb);
      $('ra-out').textContent = st.ra.toFixed(3); $('rb-out').textContent = st.rb.toFixed(3);
      $('pa-out').textContent = Course.num(st.pa, 0) + '°'; $('pb-out').textContent = Course.num(st.pb, 0) + '°';
      $('a-val').textContent = C.fmt(s.alpha);
      $('b-val').textContent = C.fmt(s.beta);
      var normOK = Math.abs(s.norm - 1) < 5e-4;
      $('norm').innerHTML = '‖ψ‖ = √(|α|² + |β|²) = <b>' + s.norm.toFixed(3) + '</b>' + (normOK ? ' <span class="amp-ok">normalized</span>' : ' <span class="amp-bad">not normalized</span>');
      $('normalize').disabled = normOK || s.norm < EPS;
      if ($('gamma')) {
        $('gamma').value = Math.round(st.gamma);
        $('gamma-out').textContent = Course.num(st.gamma, 0) + '°';
      }
      $('rel').textContent = (st.ra > 1e-9 && st.rb > 1e-9) ? Course.num(wrapDeg180(st.pb - st.pa), 0) + '°' :
        (st.ra <= 1e-9 && st.rb <= 1e-9) ? 'undefined (zero vector)' : 'undefined (one amplitude is 0)';
      var can = M.canonical(s.alpha, s.beta);
      $('canon').textContent = can ? '(' + Course.num(can.alpha.re, 3) + ', ' + C.fmt(can.beta) + ')' : 'none: zero vector';
      bases.forEach(function (k) {
        var p = s.probs[k], sum = p[0] + p[1];
        p.forEach(function (v, j) {
          var f = $(k + j);
          f.style.left = '0'; f.style.width = (Math.min(v, 1) * 100) + '%';
          f.classList.toggle('is-over', v > 1 + 1e-9);
          $(k + j + '-v').textContent = v.toFixed(3);
        });
        $(k + '-sum').textContent = sum.toFixed(3);
      });
      var note = '';
      if (s.norm < EPS) note = 'The zero vector is not a state: it cannot be normalized, and it has no point on the Bloch sphere.';
      else if (!normOK) note = 'Not normalized: each pair of numbers sums to ‖ψ‖² = ' + (s.norm * s.norm).toFixed(3) + ', not 1, so they are not probabilities yet. Press Normalize.';
      $('note').textContent = note;
      if (o.bloch && o.blochId) {
        if (s.normalized) {
          o.bloch.setVisible(o.blochId, true);
          if (source !== 'bloch') { syncing = true; o.bloch.set(o.blochId, { theta: s.theta, phi: s.phi }, { silent: true }); syncing = false; }
        } else o.bloch.setVisible(o.blochId, false);
      }
      var detail = s;
      detail.source = source || 'api';
      listeners.forEach(function (fn) { try { fn(detail); } catch (e) { console.error(e); } });
      try { container.dispatchEvent(new CustomEvent('amp:change', { detail: detail })); } catch (e) { /* ignore */ }
    }
    function keepNormalized(changed) {
      if (!autoBox.checked) return;
      if (changed === 'a') st.rb = Math.sqrt(Math.max(0, 1 - st.ra * st.ra));
      else if (changed === 'b') st.ra = Math.sqrt(Math.max(0, 1 - st.rb * st.rb));
      else normalize();
    }
    function normalize() {
      var n = Math.hypot(st.ra, st.rb);
      if (n < EPS) return;
      st.ra /= n; st.rb /= n;
    }
    $('ra').addEventListener('input', function () { st.ra = +this.value; keepNormalized('a'); render('slider'); });
    $('rb').addEventListener('input', function () { st.rb = +this.value; keepNormalized('b'); render('slider'); });
    $('pa').addEventListener('input', function () { st.pa = +this.value; render('slider'); });
    $('pb').addEventListener('input', function () { st.pb = +this.value; render('slider'); });
    $('normalize').addEventListener('click', function () { normalize(); render('normalize'); });
    autoBox.addEventListener('change', function () {
      if (autoBox.checked && Math.hypot(st.ra, st.rb) < EPS) { st.ra = 1; st.rb = 0; }   /* zero vector: start from |0> */
      keepNormalized(null); render('normalize');
    });
    if ($('gamma')) {
      $('gamma').addEventListener('input', function () {
        var g = +this.value, d = g - st.gamma;
        st.gamma = g;
        st.pa = wrapDeg180(st.pa + d); st.pb = wrapDeg180(st.pb + d);
        render('gamma');
      });
    }
    if (o.bloch && o.blochId) {
      o.bloch.on('change', function (d) {
        if (syncing || d.id !== o.blochId) return;   /* syncing: the change came from this editor */
        setAngles(d.theta, d.phi, 'bloch');
      });
    }
    function setAngles(theta, phi, source) {
      var n = Math.hypot(st.ra, st.rb);
      if (n < EPS || autoBox.checked) n = 1;
      st.ra = n * Math.cos(theta / 2);
      st.rb = n * Math.sin(theta / 2);
      if (st.rb > 1e-9) st.pb = wrapDeg180(st.pa + phi / DEG);
      render(source || 'api');
    }
    keepNormalized(null);
    var ed = {
      root: root, prefix: pre,
      on: function (type, fn) { if (type === 'change') listeners.push(fn); return ed; },
      get: snapshot,
      set: function (a, b, so) {
        st.ra = C.abs(a); st.rb = C.abs(b);
        if (st.ra > EPS) st.pa = C.arg(a) / DEG;
        if (st.rb > EPS) st.pb = C.arg(b) / DEG;
        st.gamma = 0;
        keepNormalized(null);
        render(so && so.source || 'api');
        return ed;
      },
      setAngles: function (t, p) { setAngles(t, p, 'api'); return ed; },
      normalize: function () { normalize(); render('normalize'); return ed; },
      multiplyPhase: function (g) {
        st.pa = wrapDeg180(st.pa + g / DEG); st.pb = wrapDeg180(st.pb + g / DEG);
        render('gamma'); return ed;
      }
    };
    render('init');
    return ed;
  };

  /* ================= Hermitian matrix editor (Lesson 4; Lesson 5 reuses it for Hamiltonians) ================= */
  /* compact number: "1", "−0.5", "0.707" (trailing zeros dropped) */
  function fmtShort(x, d) {
    var s = Course.num(x, d == null ? 3 : d);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s === '−0' ? '0' : s;
  }
  /* complex entry: "1 − i", "0.5i", "−2", "0" */
  function fmtEntry(z, d) {
    var tol = 0.5 * Math.pow(10, -(d == null ? 3 : d));
    var re = Math.abs(z.re) < tol ? 0 : z.re, im = Math.abs(z.im) < tol ? 0 : z.im;
    if (!im) return fmtShort(re, d);
    var ki = Math.abs(im), is = (Math.abs(ki - 1) < tol ? '' : fmtShort(ki, d)) + 'i';
    if (!re) return (im < 0 ? '−' : '') + is;
    return fmtShort(re, d) + (im < 0 ? ' − ' : ' + ') + is;
  }
  /* "X + Y + Z", "0.707 X + 0.707 Z", "2 I", "0" */
  function fmtPauli(a0, a, d) {
    var terms = [], tol = 0.5 * Math.pow(10, -(d == null ? 3 : d));
    [[a0, 'I'], [a.x, 'X'], [a.y, 'Y'], [a.z, 'Z']].forEach(function (t) {
      if (Math.abs(t[0]) < tol) return;
      var k = Math.abs(t[0]), ks = Math.abs(k - 1) < tol ? '' : fmtShort(k, d) + ' ';
      terms.push({ neg: t[0] < 0, s: ks + t[1] });
    });
    if (!terms.length) return '0';
    return terms.map(function (t, i) { return (i ? (t.neg ? ' − ' : ' + ') : (t.neg ? '−' : '')) + t.s; }).join('');
  }
  Q.fmtEntry = fmtEntry;
  Q.fmtPauli = fmtPauli;
  Q.fmtShort = fmtShort;

  Q.HermitianEditor = function (container, options) {
    var o = options || {};
    var R = o.range > 0 ? o.range : 2, step = o.step || 0.01, sym = o.symbol || 'A';
    var KEYS = ['a0', 'ax', 'ay', 'az', 'd1', 'd2', 're', 'im'];
    var pre = uniquePrefix(o.idPrefix || 'he', KEYS.concat(KEYS.map(function (k) { return k + '-num'; }), ['note']), 'Quantum.HermitianEditor');
    var st = { a0: 0, x: 0, y: 0, z: 1 };
    var listeners = {}, activePreset = -1, mode = o.mode === 'pauli' ? 'pauli' : 'matrix';
    var presets = o.presets || [];
    var FIELDS = {
      a0: { lab: 'a₀', desc: 'times I', min: -R, max: R },
      ax: { lab: 'a<sub>x</sub>', desc: 'times X', min: -R, max: R },
      ay: { lab: 'a<sub>y</sub>', desc: 'times Y', min: -R, max: R },
      az: { lab: 'a<sub>z</sub>', desc: 'times Z', min: -R, max: R },
      d1: { lab: sym + '₁₁', desc: 'real', min: -2 * R, max: 2 * R },
      d2: { lab: sym + '₂₂', desc: 'real', min: -2 * R, max: 2 * R },
      re: { lab: 'Re ' + sym + '₁₂', desc: '', min: -R, max: R },
      im: { lab: 'Im ' + sym + '₁₂', desc: '', min: -R, max: R }
    };
    function ctl(k) {
      var f = FIELDS[k], id = pre + '-' + k;
      return '<div class="control herm-ctl"><div class="herm-ctl-head"><label for="' + id + '">' + f.lab +
        (f.desc ? ' <span class="angle-desc">' + f.desc + '</span>' : '') + '</label>' +
        '<input type="number" class="num-input" id="' + id + '-num" min="' + f.min + '" max="' + f.max + '" step="' + step + '" inputmode="decimal" aria-label="' +
        f.lab.replace(/<[^>]+>/g, '') + (f.desc ? ' (' + f.desc + ')' : '') + ', exact value"></div>' +
        '<input type="range" id="' + id + '" min="' + f.min + '" max="' + f.max + '" step="' + step + '"></div>';
    }
    var root = document.createElement('div');
    root.className = 'herm-editor';
    root.innerHTML =
      '<div class="herm-show">' +
        '<div class="herm-mat-wrap"><span class="herm-sym">' + esc(sym) + ' =</span><div class="herm-mat" role="img"><span></span><span></span><span></span><span></span></div></div>' +
        '<p class="herm-pauli"><span class="herm-sym">' + esc(sym) + '</span> = <span class="herm-pauli-v"></span></p>' +
      '</div>' +
      '<div class="herm-mode"><span class="herm-mode-label">Edit as</span><div class="seg" role="group" aria-label="Edit the matrix as">' +
        '<button type="button" data-herm-mode="matrix">Matrix entries</button><button type="button" data-herm-mode="pauli">Pauli coefficients</button></div></div>' +
      '<div class="herm-pane" data-herm-pane="matrix"><div class="controls herm-controls">' + ['d1', 'd2', 're', 'im'].map(ctl).join('') + '</div>' +
        '<p class="herm-hint">' + esc(sym) + '₂₁ = ' + esc(sym) + '₁₂* is filled in for you, so the matrix stays Hermitian.</p></div>' +
      '<div class="herm-pane" data-herm-pane="pauli"><div class="controls herm-controls">' + ['a0', 'ax', 'ay', 'az'].map(ctl).join('') + '</div>' +
        '<p class="herm-hint">' + esc(sym) + ' = a₀I + a<sub>x</sub>X + a<sub>y</sub>Y + a<sub>z</sub>Z. Each coefficient runs from −' + R + ' to ' + R + '.</p></div>' +
      (presets.length ? '<div class="btn-row herm-presets" role="group" aria-label="Preset matrices"><span class="herm-mode-label">Presets</span>' + presets.map(function (p, i) {
        return '<button type="button" class="btn btn-small" data-herm-preset="' + i + '" aria-pressed="false"' + (p.ariaLabel ? ' aria-label="' + esc(p.ariaLabel) + '"' : '') + '>' + esc(p.label) + '</button>';
      }).join('') + '</div>' : '') +
      '<p class="lab-note herm-note" id="' + pre + '-note"></p>';
    container.appendChild(root);
    var q = function (s) { return root.querySelector(s); };
    var inputs = {};
    KEYS.forEach(function (k) { inputs[k] = { range: document.getElementById(pre + '-' + k), num: document.getElementById(pre + '-' + k + '-num') }; });
    var matCells = root.querySelectorAll('.herm-mat span'), matEl = q('.herm-mat'), pauliEl = q('.herm-pauli-v'), noteEl = q('.herm-note');

    function matrix() { return M.fromPauli(st.a0, { x: st.x, y: st.y, z: st.z }); }
    function vals() { return { a0: st.a0, ax: st.x, ay: st.y, az: st.z, d1: st.a0 + st.z, d2: st.a0 - st.z, re: st.x, im: -st.y }; }
    function snapshot() {
      var A = matrix(), a = { x: st.x, y: st.y, z: st.z };
      return { a0: st.a0, a: a, matrix: A, length: len(a), eig: M.eigHermitian(A), preset: activePreset >= 0 ? presets[activePreset] : null, presetIndex: activePreset };
    }
    function emit(type, d) { (listeners[type] || []).forEach(function (fn) { try { fn(d); } catch (e) { console.error(e); } }); }
    function render(source, skip) {
      var v = vals();
      KEYS.forEach(function (k) {
        var x = v[k], f = FIELDS[k];
        if (inputs[k].range !== skip) inputs[k].range.value = clamp(x, f.min, f.max);
        inputs[k].range.setAttribute('aria-valuetext', fmtShort(x));
        if (inputs[k].num !== skip && document.activeElement !== inputs[k].num) inputs[k].num.value = (Math.round(x * 1000) / 1000).toString();
      });
      var A = matrix();
      matCells[0].textContent = fmtEntry(A[0][0]); matCells[1].textContent = fmtEntry(A[0][1]);
      matCells[2].textContent = fmtEntry(A[1][0]); matCells[3].textContent = fmtEntry(A[1][1]);
      matEl.setAttribute('aria-label', sym + ' = matrix with rows (' + fmtEntry(A[0][0]) + ', ' + fmtEntry(A[0][1]) + ') and (' + fmtEntry(A[1][0]) + ', ' + fmtEntry(A[1][1]) + ')');
      pauliEl.textContent = fmtPauli(st.a0, { x: st.x, y: st.y, z: st.z });
      root.querySelectorAll('[data-herm-preset]').forEach(function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-herm-preset') === activePreset ? 'true' : 'false'); });
      var d = snapshot();
      d.source = source || 'api';
      emit('change', d);
      try { container.dispatchEvent(new CustomEvent('herm:change', { detail: d })); } catch (e) { /* ignore */ }
    }
    function setMode(m) {
      mode = m === 'pauli' ? 'pauli' : 'matrix';
      root.querySelectorAll('[data-herm-mode]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-herm-mode') === mode ? 'true' : 'false'); });
      root.querySelectorAll('[data-herm-pane]').forEach(function (p) { p.hidden = p.getAttribute('data-herm-pane') !== mode; });
    }
    /* one field changed: update the Pauli state, keeping every coefficient within ±R */
    function setField(k, x) {
      if (!isFinite(x)) return false;
      var clamped = false, lo, hi;
      function cl(v, a, b) { var w = clamp(v, a, b); if (Math.abs(w - v) > 1e-12) clamped = true; return w; }
      if (k === 'a0') st.a0 = cl(x, -R, R);
      else if (k === 'ax' || k === 're') st.x = cl(x, -R, R);
      else if (k === 'ay') st.y = cl(x, -R, R);
      else if (k === 'im') st.y = -cl(x, -R, R);
      else if (k === 'az') st.z = cl(x, -R, R);
      else {
        var other = k === 'd1' ? st.a0 - st.z : st.a0 + st.z;   /* the diagonal entry that stays fixed */
        lo = Math.max(-2 * R - other, other - 2 * R); hi = Math.min(2 * R - other, other + 2 * R);
        var dnew = cl(x, lo, hi);
        st.a0 = (dnew + other) / 2;
        st.z = k === 'd1' ? (dnew - other) / 2 : (other - dnew) / 2;
      }
      noteEl.textContent = clamped ? 'Stopped at the edge of the range: each Pauli coefficient stays between −' + R + ' and ' + R + '.' : '';
      return true;
    }
    KEYS.forEach(function (k) {
      inputs[k].range.addEventListener('input', function () {
        if (!setField(k, +this.value)) return;
        activePreset = -1;
        render('slider', null);   /* rewrite this slider too: a clamped diagonal must not run ahead of the state */
      });
      /* A change that only repeats the shown value (Enter, then blur) or an invalid entry
         restores the box and emits nothing. */
      inputs[k].num.addEventListener('change', function () {
        var shown = (Math.round(vals()[k] * 1000) / 1000).toString();
        var x = parseFloat(String(this.value).replace('−', '-'));
        if (this.value === shown || !isFinite(x)) { this.value = shown; return; }
        if (!setField(k, x)) { this.value = shown; return; }
        activePreset = -1;
        render('input', null);
        this.value = (Math.round(vals()[k] * 1000) / 1000).toString();
      });
      inputs[k].num.addEventListener('keydown', function (e) { if (e.key === 'Enter') inputs[k].num.dispatchEvent(new Event('change')); });
    });
    root.querySelectorAll('[data-herm-mode]').forEach(function (b) { b.addEventListener('click', function () { setMode(b.getAttribute('data-herm-mode')); }); });
    function applyValue(v) {
      var p;
      if (v.matrix) p = M.toPauli(v.matrix);
      else p = { a0: v.a0 || 0, a: vec3(v.a) };
      st.a0 = clamp(p.a0, -R, R); st.x = clamp(p.a.x, -R, R); st.y = clamp(p.a.y, -R, R); st.z = clamp(p.a.z, -R, R);
      noteEl.textContent = '';
    }
    root.querySelectorAll('[data-herm-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = +b.getAttribute('data-herm-preset');
        applyValue(presets[i]);
        activePreset = i;
        render('preset');
      });
    });
    var ed = {
      root: root, prefix: pre,
      on: function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); return ed; },
      get: snapshot,
      /* set({a0, a} | {matrix}[, {silent, source, keepPreset}]) */
      set: function (v, so) {
        so = so || {};
        applyValue(v || {});
        if (!so.keepPreset) activePreset = -1;
        if (so.silent) {
          var keep = listeners.change; listeners.change = [];
          render(so.source || 'api'); listeners.change = keep;
        } else render(so.source || 'api');
        return ed;
      },
      setPauli: function (a0, a, so) { return ed.set({ a0: a0, a: a }, so); },
      setMatrix: function (A, so) { return ed.set({ matrix: A }, so); },
      setMode: function (m) { setMode(m); return ed; },
      getMode: function () { return mode; },
      selectPreset: function (i) { var b = q('[data-herm-preset="' + i + '"]'); if (b) b.click(); return ed; }
    };
    setMode(mode);
    var init = o.matrix ? { matrix: o.matrix } : (o.a0 != null || o.a) ? { a0: o.a0, a: o.a } : (o.preset != null && presets[o.preset]) ? presets[o.preset] : { a0: 0, a: { z: 1 } };
    applyValue(init);
    if (o.preset != null && !o.matrix && !o.a) activePreset = o.preset;
    render('init');
    return ed;
  };

  /* ================= shot histogram (Lesson 3; Lesson 7 reuses it with 4 outcomes) ================= */
  var COLOR_VAR = { prob: 'var(--prob)', amp: 'var(--amp)', basis: 'var(--basis)', accent: 'var(--accent)', ink: 'var(--ink)' };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmtInt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  Q.fmtInt = fmtInt;
  Q.ShotHistogram = function (container, options) {
    var o = options || {};
    var errMode = o.errorBars === undefined ? 'observed' : o.errorBars;
    var unit = o.countLabel || ['shot', 'shots'];
    var outs = [], counts = [], pred = null, listeners = {}, cols = [], rows = [];
    var root = document.createElement('div');
    root.className = 'shot-hist' + (o.compact ? ' shot-hist-compact' : '');
    root.innerHTML =
      '<div class="sh-head"><span class="sh-title"></span><span class="sh-n"></span></div>' +
      '<div class="sh-plot" role="img"><div class="sh-axis" aria-hidden="true">' +
        [1, 0.75, 0.5, 0.25, 0].map(function (t) {
          return '<span style="bottom:' + (t * 100) + '%">' + (t === 1 ? '1' : t === 0 ? '0' : String(t).replace(/^0/, '')) + '</span>';
        }).join('') + '</div><div class="sh-cols"></div></div>' +
      (o.legend === false ? '' : '<p class="sh-legend" aria-hidden="true"><span class="sh-key-bar"></span>observed frequency' +
        (errMode ? ' <span class="sh-key-err"></span>±1σ' + (errMode === 'predicted' ? ' around the prediction' : '') : '') +
        ' <span class="sh-key-pred"></span>predicted p</p>') +
      (o.table === false ? '' : '<div class="sh-table-wrap"><table class="sh-table"><thead><tr><th scope="col">Outcome</th><th scope="col">Count</th>' +
        '<th scope="col">Frequency ± 1σ</th><th scope="col">Predicted</th></tr></thead><tbody></tbody></table></div>') +
      (o.resetButton === false ? '' : '<div class="btn-row sh-actions"><button type="button" class="btn btn-small sh-reset">' + esc(o.resetLabel || 'Clear shots') + '</button></div>');
    container.appendChild(root);
    var q = function (s) { return root.querySelector(s); };
    var titleEl = q('.sh-title'), nEl = q('.sh-n'), plot = q('.sh-plot'), colsEl = q('.sh-cols');
    var tbody = q('.sh-table tbody'), resetBtn = q('.sh-reset');
    function emit(type, d) { (listeners[type] || []).forEach(function (fn) { try { fn(d); } catch (e) { console.error(e); } }); }
    function build() {
      colsEl.innerHTML = ''; cols = []; rows = [];
      if (tbody) tbody.innerHTML = '';
      colsEl.style.setProperty('--sh-n', outs.length);
      outs.forEach(function (out) {
        var c = document.createElement('div');
        c.className = 'sh-col';
        c.innerHTML = '<div class="sh-area"><span class="sh-pband"></span><span class="sh-bar"></span><span class="sh-err"></span><span class="sh-pred"></span></div>' +
          '<div class="sh-lab"><span class="sh-name">' + esc(out.label) + '</span><span class="sh-val"></span></div>';
        c.querySelector('.sh-bar').style.background = COLOR_VAR[out.color] || out.color || 'var(--prob)';
        colsEl.appendChild(c);
        cols.push({ bar: c.querySelector('.sh-bar'), err: c.querySelector('.sh-err'), pred: c.querySelector('.sh-pred'),
                    band: c.querySelector('.sh-pband'), val: c.querySelector('.sh-val') });
        if (tbody) {
          var tr = document.createElement('tr');
          tr.innerHTML = '<th scope="row">' + esc(out.label) + '</th><td></td><td></td><td></td>';
          tbody.appendChild(tr);
          rows.push(tr.querySelectorAll('td'));
        }
      });
    }
    function stats() {
      var N = counts.reduce(function (a, b) { return a + b; }, 0);
      var freqs = counts.map(function (c) { return N ? c / N : null; });
      var sig = freqs.map(function (f, k) {
        if (!N) return null;
        return M.stdErr(errMode === 'predicted' && pred ? pred[k] : f, N);
      });
      return { counts: counts.slice(), N: N, freqs: freqs, sigmas: sig, predicted: pred ? pred.slice() : null };
    }
    function pct(x) { return (clamp(x, 0, 1) * 100).toFixed(3) + '%'; }
    function render() {
      var s = stats();
      nEl.textContent = s.N === 1 ? '1 ' + unit[0] : fmtInt(s.N) + ' ' + unit[1];
      var aria = [];
      cols.forEach(function (c, k) {
        var f = s.freqs[k], p = pred ? pred[k] : null, sg = s.sigmas[k];
        c.bar.style.height = f == null ? '0' : pct(f);
        c.val.textContent = f == null ? '–' : f.toFixed(3);
        c.pred.hidden = p == null;
        if (p != null) c.pred.style.bottom = pct(p);
        var showErr = errMode && sg != null && f != null;
        var centre = errMode === 'predicted' ? p : f;
        c.err.hidden = !(showErr && errMode === 'observed');
        c.band.hidden = !(showErr && errMode === 'predicted' && p != null);
        if (showErr && centre != null) {
          var lo = clamp(centre - sg, 0, 1), hi = clamp(centre + sg, 0, 1);
          var el = errMode === 'predicted' ? c.band : c.err;
          el.style.bottom = pct(lo); el.style.height = ((hi - lo) * 100).toFixed(3) + '%';
        }
        if (rows[k]) {
          rows[k][0].textContent = fmtInt(counts[k]);
          rows[k][1].textContent = f == null ? '–' : f.toFixed(3) + (sg != null ? ' ± ' + sg.toFixed(3) : '');
          rows[k][2].textContent = p == null ? '?' : p.toFixed(3);
        }
        aria.push(outs[k].label + ': ' + counts[k] + (f != null ? ', frequency ' + f.toFixed(3) : '') + (p != null ? ', predicted ' + p.toFixed(3) : ''));
      });
      plot.setAttribute('aria-label', (o.title ? o.title + '. ' : 'Histogram. ') + s.N + ' ' + unit[s.N === 1 ? 0 : 1] + '. ' + aria.join('; ') + '.');
      if (resetBtn) resetBtn.disabled = s.N === 0;
      emit('change', s);
    }
    var h = {
      root: root,
      on: function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); return h; },
      get: stats,
      setTitle: function (t) { o.title = t; titleEl.textContent = t || ''; render(); return h; },
      setOutcomes: function (list, p) {
        outs = list.map(function (x) { return typeof x === 'string' ? { label: x } : x; });
        counts = outs.map(function () { return 0; });
        pred = p ? p.slice() : null;
        build(); render(); return h;
      },
      setPredicted: function (p) { pred = p ? p.slice() : null; render(); return h; },
      /* add([n0, n1, ...]) adds counts; add(k[, n]) adds n shots (default 1) to outcome k */
      add: function (a, n) {
        if (Array.isArray(a)) a.forEach(function (v, k) { if (k < counts.length) counts[k] += v; });
        else if (a >= 0 && a < counts.length) counts[a] += (n == null ? 1 : n);
        render(); return h;
      },
      /* run(n[, rng]) samples n fresh shots from the predicted probabilities */
      run: function (n, rng) {
        if (!pred) return null;
        var c = M.sampleCounts(pred, n, rng);
        h.add(c);
        return c;
      },
      reset: function () { counts = outs.map(function () { return 0; }); render(); emit('reset', stats()); return h; }
    };
    if (resetBtn) resetBtn.addEventListener('click', function () { h.reset(); });
    titleEl.textContent = o.title || '';
    h.setOutcomes(o.outcomes || ['+', '−'], o.predicted || null);
    return h;
  };

  /* ================= markup shortcut ================= */
  function autoInit() {
    document.querySelectorAll('canvas[data-bloch]').forEach(function (cv) {
      if (cv.blochSphere) return;
      Q.BlochSphere(cv, {
        states: [{ id: 'psi', theta: (+cv.getAttribute('data-theta') || 0) * DEG, phi: (+cv.getAttribute('data-phi') || 0) * DEG,
                   label: cv.getAttribute('data-label') || 'ψ', draggable: !cv.hasAttribute('data-fixed') }],
        small: cv.hasAttribute('data-small')
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoInit);
  else autoInit();
})();
