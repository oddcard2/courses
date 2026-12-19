/* Lesson 3.1: Pods and their lifecycle (T-003).
   Library widgets (explain, env, lab) are started by K8s.start() (assets/k8s-widgets.js).
   This lesson's own widgets, styled in assets/kubernetes.css under "lesson 3.1" (classes k31-…):
     Life   the lifecycle simulator: a scenario and a restartPolicy, played second by second.
     Order  init container, sidecar and app on a timeline: start-up and shutdown order.
   Timing rules in Life come from the Kubernetes 1.36 source (checked 2026-12-19):
     - crash restarts (pkg/kubelet/kubelet.go, kuberuntime_manager.go doBackOff, client-go flowcontrol):
       the first restart is not delayed; later ones wait 10 s, doubling, capped at 300 s; the delay resets
       when a container finishes more than 600 s after the last restart.
     - image pulls (pkg/kubelet/images/image_manager.go): 10 s after a failed pull, doubling, capped at 300 s.
     - phase (pkg/kubelet/kubelet_pods.go getPhase): a crash-looping container under Always or OnFailure
       keeps the pod Running; a failing init container keeps it Pending, or Failed under Never.
     - STATUS column (pkg/printers/internalversion/printers.go printPod): Init:0/1, Init:Error,
       Init:CrashLoopBackOff, ErrImagePull, ImagePullBackOff, CrashLoopBackOff, Completed, Error.
   Real clusters add a second or two of kubelet sync time here and there; the widget says so. */
(function () {
"use strict";
const { $, $$, svgEl, segInit, escapeHTML } = Course.util;

/* kubectl's age format (k8s.io/apimachinery duration.HumanDuration) */
function age(s) {
  s = Math.max(0, Math.floor(s));
  if (s < 120) return s + "s";
  const m = Math.floor(s / 60), r = s % 60;
  if (m < 10) return r ? m + "m" + r + "s" : m + "m";
  return m + "m";
}

/* ================= Life: the lifecycle simulator ================= */
const SCEN = [
  { key: "web", pod: "web", img: "nginx:1.27", what: "A web server that keeps running." },
  { key: "typo", pod: "typo", img: "nginx:no-such-tag", what: "The image tag has a typo, so the pull fails." },
  { key: "crash", pod: "crash", img: "busybox:1.36", what: "The process prints a line, runs 5 s, then exits with code 1.", dur: 5, code: 1 },
  { key: "batch", pod: "batch", img: "busybox:1.36", what: "A batch task: it does its work in 5 s and exits with code 0.", dur: 5, code: 0 },
  { key: "init", pod: "initfail", img: "busybox:1.36", what: "An init container runs a migration that fails after 3 s (exit code 1). The app container waits behind it.", dur: 3, code: 1, init: true }
];
const POLICY = ["Always", "OnFailure", "Never"];
const COND = ["PodScheduled", "PodReadyToStartContainers", "Initialized", "ContainersReady", "Ready"];

function simulate(sc, pol) {
  const snaps = [], events = [], segs = [];
  let cur = null;
  const push = (t, patch) => {
    cur = Object.assign({}, cur, patch, { t });
    cur.conds = Object.assign({}, (snaps.length ? snaps[snaps.length - 1].conds : {}), patch.conds || {});
    if (snaps.length && snaps[snaps.length - 1].t === t) snaps[snaps.length - 1] = cur; else snaps.push(cur);
  };
  const ev = (t, type, reason, msg) => events.push({ t, type, reason, msg });
  const cname = sc.init ? "migrate" : sc.pod;
  const total = sc.init ? 1 : 1; // READY column counts the one app container
  let maxT = 960;

  push(0, { phase: "Pending", status: "Pending", ready: "0/" + total, restarts: 0, last: null,
    state: "No container yet: the pod is not on a node.", until: null,
    conds: { PodScheduled: null, PodReadyToStartContainers: null, Initialized: null, ContainersReady: null, Ready: null } });
  push(1, { state: "No container yet: the kubelet on k8s-2 is setting up the sandbox.", conds: { PodScheduled: true } });
  ev(1, "Normal", "Scheduled", `Successfully assigned pods/${sc.pod} to k8s-2`);
  push(2, { status: sc.init ? "Init:0/1" : "ContainerCreating",
    state: `<b>${cname}</b>: Waiting, reason <code>${sc.init ? "PodInitializing" : "ContainerCreating"}</code> (pulling the image)`,
    conds: { PodReadyToStartContainers: true, Initialized: !sc.init, ContainersReady: false, Ready: false } });
  ev(2, "Normal", "Pulling", `Pulling image "${sc.img}"`);
  segs.push({ a: 2, b: 4, k: "create" });

  if (sc.key === "typo") {
    let a = 2, bo = 10;
    segs.length = 0;
    while (a < maxT) {
      const f = a + 1;
      if (a > 2) { push(a, { status: "ImagePullBackOff" }); ev(a, "Normal", "Pulling", `Pulling image "${sc.img}"`); }
      segs.push({ a, b: Math.min(f, maxT), k: "create" });
      if (f >= maxT) break;
      push(f, { status: "ErrImagePull", state: `<b>${sc.pod}</b>: Waiting, reason <code>ErrImagePull</code>` });
      ev(f, "Warning", "Failed", `Failed to pull image "${sc.img}": not found`);
      const next = f + bo;
      push(f + 1, { status: "ImagePullBackOff", until: next, state: `<b>${sc.pod}</b>: Waiting, reason <code>ImagePullBackOff</code>` });
      ev(f + 1, "Normal", "BackOff", `Back-off pulling image "${sc.img}"`);
      segs.push({ a: f, b: Math.min(next, maxT), k: "wait" });
      a = next; bo = Math.min(bo * 2, 300);
    }
    return { snaps, events, segs, maxT };
  }

  // the container that runs: the app (web, crash, batch) or the init container (init)
  let t = 4, bo = null, restarts = 0, lastUpdate = null, first = true;
  const runState = () => sc.init
    ? { phase: "Pending", status: "Init:0/1", ready: "0/" + total, state: `<b>migrate</b> (init): Running. <b>initfail</b> (app): Waiting, reason <code>PodInitializing</code>`, until: null }
    : { phase: "Running", status: "Running", ready: "1/" + total, state: `<b>${cname}</b>: Running`, until: null,
        conds: { ContainersReady: true, Ready: true } };
  if (!sc.dur) { // web: starts and keeps running
    push(4, runState()); ev(4, "Normal", "Pulled", `Successfully pulled image "${sc.img}"`);
    ev(4, "Normal", "Created", `Created container: ${cname}`); ev(4, "Normal", "Started", `Started container ${cname}`);
    segs.push({ a: 4, b: 120, k: "run" });
    return { snaps, events, segs, maxT: 120 };
  }
  while (t < maxT) {
    push(t, Object.assign(runState(), { restarts }));
    if (first) ev(t, "Normal", "Pulled", `Successfully pulled image "${sc.img}"`);
    else ev(t, "Normal", "Pulled", `Container image "${sc.img}" already present on machine`);
    ev(t, "Normal", "Created", `Created container: ${cname}`); ev(t, "Normal", "Started", `Started container ${cname}`);
    first = false;
    const fin = t + sc.dur;
    segs.push({ a: t, b: Math.min(fin, maxT), k: "run" });
    if (fin >= maxT) break;
    const reason = sc.code === 0 ? "Completed" : "Error";
    const restart = pol === 0 || (pol === 1 && sc.code !== 0);
    push(fin, { status: (sc.init ? "Init:" : "") + reason, ready: "0/" + total, last: fin,
      state: `<b>${cname}</b>${sc.init ? " (init)" : ""}: Terminated, exit code ${sc.code}, reason <code>${reason}</code>`,
      conds: sc.init ? {} : { ContainersReady: false, Ready: false } });
    if (!restart) {
      const ok = sc.code === 0 && !sc.init;
      push(fin + 1, { phase: ok ? "Succeeded" : "Failed", conds: { PodReadyToStartContainers: false } });
      segs.push({ a: fin, b: 60, k: ok ? "done" : "dead" });
      return { snaps, events, segs, maxT: 60 };
    }
    // crash backoff, as in the kubelet: the first restart is not delayed
    if (bo !== null && lastUpdate !== null && fin - lastUpdate > 600) bo = null;
    let next;
    if (bo === null) { bo = 10; next = fin + 1; }
    else {
      next = fin + bo;
      push(fin + 1, { status: (sc.init ? "Init:" : "") + "CrashLoopBackOff", until: next,
        state: `<b>${cname}</b>${sc.init ? " (init)" : ""}: Waiting, reason <code>CrashLoopBackOff</code>. Last state: Terminated, exit code ${sc.code}`});
      ev(fin + 1, "Warning", "BackOff", `Back-off restarting failed container ${cname} in pod ${sc.pod}_pods`);
      bo = Math.min(bo * 2, 300);
    }
    segs.push({ a: fin, b: Math.min(next, maxT), k: "wait" });
    lastUpdate = next; restarts++; t = next;
  }
  return { snaps, events, segs, maxT };
}

const Life = {
  sc: 2, pol: 0, t: 0, timer: null, sim: null,
  init() {
    this.setSc = segInit("lsScen", this.sc, v => { this.sc = v; this.rebuild(); });
    this.setPol = segInit("lsPol", this.pol, v => { this.pol = v; this.rebuild(); });
    this.range = $("#lsT");
    this.range.addEventListener("input", () => { this.stop(); this.t = Number(this.range.value); this.render(); });
    $("#lsNext").addEventListener("click", () => { this.stop(); this.jump(1); });
    $("#lsPrev").addEventListener("click", () => { this.stop(); this.jump(-1); });
    $("#lsPlay").addEventListener("click", () => this.timer ? this.stop() : this.play());
    Course.onCleanup(() => this.stop());
    this.rebuild();
  },
  rebuild() {
    this.stop();
    this.sim = simulate(SCEN[this.sc], this.pol);
    this.range.max = this.sim.maxT;
    this.t = Math.min(this.sim.maxT, SCEN[this.sc].key === "typo" ? 40 : SCEN[this.sc].dur ? 30 : 10);
    $("#lsWhat").textContent = SCEN[this.sc].what;
    this.render();
  },
  times() { return [...new Set(this.sim.snaps.map(s => s.t).concat(this.sim.events.map(e => e.t)))].sort((a, b) => a - b); },
  jump(dir) {
    const ts = this.times();
    const nx = dir > 0 ? ts.find(x => x > this.t) : ts.filter(x => x < this.t).pop();
    this.t = nx === undefined ? (dir > 0 ? this.sim.maxT : 0) : nx;
    this.render();
  },
  play() {
    if (this.t >= this.sim.maxT) this.t = 0;
    const step = Math.max(1, Math.round(this.sim.maxT / 240));
    $("#lsPlay").textContent = "Pause"; $("#lsPlay").setAttribute("aria-pressed", "true");
    this.timer = setInterval(() => {
      this.t = Math.min(this.sim.maxT, this.t + step); this.render();
      if (this.t >= this.sim.maxT) this.stop();
    }, 120);
  },
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const b = $("#lsPlay"); if (b) { b.textContent = "Play"; b.setAttribute("aria-pressed", "false"); }
  },
  render() {
    const sc = SCEN[this.sc], t = this.t, sim = this.sim;
    let s = sim.snaps[0];
    for (const x of sim.snaps) if (x.t <= t) s = x;
    this.range.value = t;
    $("#lsTo").textContent = "t = " + t + " s";
    const rs = s.restarts && s.last !== null ? `${s.restarts} (${age(t - s.last)} ago)` : String(s.restarts);
    const stCls = /BackOff|Err|Error/.test(s.status) ? "bad" : /Completed/.test(s.status) ? "ok" : /Running/.test(s.status) ? "ok" : "wait";
    $("#lsGet").innerHTML =
      `<span class="k31-prompt">$ kubectl get pod ${sc.pod}</span>\n` +
      `<span class="k31-h">${"NAME".padEnd(10)}${"READY".padEnd(8)}${"STATUS".padEnd(24)}${"RESTARTS".padEnd(15)}AGE</span>\n` +
      `${sc.pod.padEnd(10)}${s.ready.padEnd(8)}<b class="k31-st ${stCls}">${escapeHTML(s.status)}</b>${" ".repeat(Math.max(1, 24 - s.status.length))}${rs.padEnd(15)}${age(t)}`;
    const ph = $("#lsPhase");
    ph.textContent = s.phase;
    ph.className = "k31-phase " + ({ Running: "ok", Succeeded: "ok", Failed: "bad", Pending: "wait" }[s.phase] || "");
    let st = s.state;
    if (s.until !== null && s.until > t) st += `. Next try in ${s.until - t} s`;
    $("#lsState").innerHTML = st;
    $("#lsConds").innerHTML = COND.map(c => {
      const v = s.conds[c];
      return `<li class="${v === true ? "y" : v === false ? "n" : "u"}"><span aria-hidden="true">${v === true ? "✓" : v === false ? "✗" : "·"}</span><code>${c}</code><span class="k31-cv">${v === true ? "True" : v === false ? "False" : "not set yet"}</span></li>`;
    }).join("");
    const evs = sim.events.filter(e => e.t <= t).slice(-5).reverse();
    $("#lsEvents").innerHTML = evs.length ? evs.map(e =>
      `<li><span class="k31-age">${age(t - e.t)} ago</span><span class="k31-ty ${e.type === "Warning" ? "bad" : ""}">${e.type}</span><b>${e.reason}</b> <span>${escapeHTML(e.msg)}</span></li>`).join("")
      : `<li class="muted">No events yet.</li>`;
    this.strip();
  },
  strip() {
    const svg = $("#lsStrip"); svg.innerHTML = "";
    const W = 680, L = 8, R = 8, y = 18, h = 20, max = this.sim.maxT;
    const x = v => L + (W - L - R) * v / max;
    svgEl("rect", { x: L, y, width: W - L - R, height: h, rx: 4, class: "k31-track" }, svg);
    this.sim.segs.forEach(g => {
      if (g.b <= g.a) return;
      svgEl("rect", { x: x(g.a), y, width: Math.max(1.5, x(g.b) - x(g.a)), height: h, class: "k31-seg " + g.k }, svg);
    });
    const tick = max <= 60 ? 10 : max <= 120 ? 20 : 120;
    for (let v = 0; v <= max; v += tick) {
      svgEl("line", { x1: x(v), x2: x(v), y1: y + h + 2, y2: y + h + 6, class: "k31-axis" }, svg);
      const tx = svgEl("text", { x: x(v), y: y + h + 18, "text-anchor": v === 0 ? "start" : v === max ? "end" : "middle", class: "k31-tick" }, svg);
      tx.textContent = v + " s";
    }
    svgEl("line", { x1: x(this.t), x2: x(this.t), y1: 6, y2: y + h + 4, class: "k31-cursor" }, svg);
    const count = this.sim.segs.filter(g => g.k === "run").length;
    svg.setAttribute("aria-label", `Timeline of the container over ${max} seconds: ${count} run${count === 1 ? "" : "s"}, waits shown in between; cursor at ${this.t} seconds`);
  }
};

/* ================= Order: init container, sidecar and app ================= */
// Bars: [row, from, to, kind]. Rows: 0 setup (init), 1 proxy (sidecar), 2 app. Times in seconds.
const ORDER = {
  "native-web": {
    bars: [[0, 1, 5, "init"], [1, 5, 7, "starting"], [1, 7, 42, "run"], [1, 42, 42.5, "stopping"], [2, 7, 40, "run"], [2, 40, 42, "stopping"]],
    marks: [[40, "kubectl delete"], [42.5, "pod gone"]],
    say: "The kubelet starts the proxy right after <b>setup</b> exits and waits for its startup probe before starting the app, so the app’s first request already has a proxy. On delete, only the app gets SIGTERM; the proxy gets it after the app has exited, so the app’s last requests still go out."
  },
  "native-batch": {
    bars: [[0, 1, 5, "init"], [1, 5, 7, "starting"], [1, 7, 30, "run"], [1, 30, 30.5, "stopping"], [2, 7, 30, "run"]],
    marks: [[30, "app exits 0"], [30.5, "Succeeded"]],
    say: "When the app exits with code 0, the kubelet stops the sidecar, and the pod reaches <b>Succeeded</b>. A Job (Module 7) counts it as done."
  },
  "plain-web": {
    bars: [[0, 1, 5, "init"], [1, 5, 7, "starting"], [1, 7, 40, "run"], [1, 40, 40.5, "stopping"], [2, 5, 7, "fail"], [2, 7, 40, "run"], [2, 40, 40.5, "stopping"], [2, 40.5, 42, "fail"]],
    marks: [[40, "kubectl delete"], [42, "pod gone"]],
    say: "Ordinary containers start together, so for its first 2 s the app calls a proxy that isn’t listening yet. On delete, both get SIGTERM at once: the proxy is gone in half a second while the app is still finishing its last requests, which fail."
  },
  "plain-batch": {
    bars: [[0, 1, 5, "init"], [1, 5, 7, "starting"], [1, 7, 60, "run"], [2, 5, 7, "fail"], [2, 7, 30, "run"]],
    marks: [[30, "app exits 0"], [60, "still Running"]],
    say: "The app finished at 30 s, but the proxy never exits, so the pod stays <b>Running</b> with READY 1/2 forever and a Job never completes. This was the classic sidecar problem before Kubernetes 1.29."
  }
};
const Order = {
  mode: 0, app: 0,
  init() {
    segInit("orMode", 0, v => { this.mode = v; this.render(); });
    segInit("orApp", 0, v => { this.app = v; this.render(); });
    Course.onTheme(() => this.render());
    this.render();
  },
  render() {
    const key = (this.mode ? "plain" : "native") + "-" + (this.app ? "batch" : "web");
    const d = ORDER[key];
    const svg = $("#orSvg"); svg.innerHTML = "";
    const W = 680, L = 150, R = 14, top = 28, rowH = 46, max = 60;
    const x = v => L + (W - L - R) * v / max;
    const rows = ["setup", "proxy", "app"];
    const subs = ["init container", this.mode ? "ordinary container" : "init, restartPolicy: Always", "container"];
    rows.forEach((r, i) => {
      const y = top + i * rowH;
      svgEl("rect", { x: L, y: y + 8, width: W - L - R, height: 22, rx: 4, class: "k31-track" }, svg);
      const a = svgEl("text", { x: 8, y: y + 18, class: "k31-rname" }, svg); a.textContent = r;
      const b = svgEl("text", { x: 8, y: y + 33, class: "k31-rsub" }, svg); b.textContent = subs[i];
    });
    d.bars.forEach(([row, a, b, k]) => {
      svgEl("rect", { x: x(a), y: top + row * rowH + 8, width: Math.max(2, x(b) - x(a)), height: 22, class: "k31-seg " + k }, svg);
    });
    if (key === "plain-batch") {
      const y = top + rowH + 19;
      svgEl("path", { d: `M${x(57)} ${y - 7} L${x(60) - 2} ${y} L${x(57)} ${y + 7}`, class: "k31-more" }, svg);
    }
    const yAx = top + 3 * rowH + 4;
    for (let v = 0; v <= max; v += 10) {
      svgEl("line", { x1: x(v), x2: x(v), y1: yAx, y2: yAx + 4, class: "k31-axis" }, svg);
      const tx = svgEl("text", { x: x(v), y: yAx + 17, "text-anchor": v === max ? "end" : "middle", class: "k31-tick" }, svg); tx.textContent = v + " s";
    }
    d.marks.forEach(([v, label], i) => {
      svgEl("line", { x1: x(v), x2: x(v), y1: top - 2, y2: yAx, class: "k31-mark" }, svg);
      const tx = svgEl("text", { x: x(v) + (i ? 4 : -4), y: 14, "text-anchor": i ? "start" : "end", class: "k31-mtext" }, svg);
      tx.textContent = label;
    });
    svg.setAttribute("aria-label", "Timeline from 0 to 60 seconds of the setup, proxy and app containers. " + d.say.replace(/<[^>]+>/g, ""));
    $("#orSay").innerHTML = d.say;
  }
};

/* ================= Practice ================= */
const CARDS = [
  ["What the containers of one pod share", "One network namespace (one IP, <code>localhost</code>, one set of ports), the volumes the pod declares, and the node. Each keeps its own filesystem and its own limits."],
  ["The pause container", "Holds the pod’s network namespace (its sandbox) so app containers can crash and restart without the pod losing its IP. <code>crictl pods</code> lists sandboxes."],
  ["The five phases", "<b>Pending</b> (not all containers started yet), <b>Running</b> (on a node, at least one container running or restarting), <b>Succeeded</b>, <b>Failed</b>, <b>Unknown</b> (node not reporting)."],
  ["STATUS column versus phase", "<code>kubectl get pods</code> shows a reason it picks from the container states (CrashLoopBackOff, Init:0/2…). The phase is <code>.status.phase</code>: a crash-looping pod is <b>Running</b>."],
  ["The three restartPolicy values", "<b>Always</b> (restart on any exit; Deployments require it), <b>OnFailure</b> (only on non-zero exit), <b>Never</b>. Restarts happen in place: same pod, node and IP."],
  ["CrashLoopBackOff timing", "First restart at once, then waits of 10, 20, 40… seconds, capped at 5 minutes. Reset after the container runs 10 minutes without problems."],
  ["Why did it crash?", "<code>kubectl logs POD --previous</code> (the dead container’s output) and <code>kubectl describe pod POD</code> (Last State, exit code, events)."],
  ["Init container versus sidecar", "Init containers run one by one, each must exit 0. A sidecar is an init container with <code>restartPolicy: Always</code>: it starts in order, keeps running, and stops after the app."],
  ["kubectl delete pod, step by step", "Terminating → preStop hook → SIGTERM to PID 1 → up to <code>terminationGracePeriodSeconds</code> (30) → SIGKILL. A PID 1 that ignores SIGTERM makes every delete take the full 30 s."]
];

const QS = [
  { id: "crashloop-phase", type: "single", diff: 1,
    stem: "<p><code>kubectl get pods</code> shows <code>crash   0/1   CrashLoopBackOff   4 (30s ago)</code>. The pod has the default <code>restartPolicy</code>. What does <code>kubectl get pod crash -o jsonpath='{.status.phase}'</code> print?</p>",
    options: [
      ["CrashLoopBackOff", "That is a container’s waiting reason, which kubectl shows in its STATUS column. It is not one of the five phases."],
      ["Failed", "Failed means every container has stopped and none will restart. Under Always the kubelet keeps restarting this one."],
      ["Running", "Correct. The pod is on a node and its container is in the process of restarting, which counts as Running."],
      ["Pending", "Pending is for a container that has never started. This one has run four times."]
    ],
    correct: [2],
    explain: "<p>The phase is a coarse summary. The detail lives in the container’s state: <code>waiting.reason: CrashLoopBackOff</code> with <code>lastState.terminated.exitCode</code>. That is why “Running” in a script tells you little.</p>" },
  { id: "never-exit3", type: "single", diff: 1,
    stem: "<p>A pod with <code>restartPolicy: Never</code> runs one container that exits with code 3. What happens next?</p>",
    options: [
      ["The kubelet restarts it after 10 s", "Only Always and OnFailure restart a container that exits with a non-zero code."],
      ["The pod moves to Failed and nothing restarts", "Correct. kubectl shows STATUS Error and RESTARTS 0; the pod stays until you delete it, so you can read its logs."],
      ["The pod moves to Succeeded because the process ended on its own", "Succeeded needs every container to exit with code 0."],
      ["The scheduler moves the pod to the other node", "A pod is never moved. Its controller can make a new pod, which is a different object; a bare pod has no controller."]
    ],
    correct: [1],
    explain: "<p>Never plus a non-zero exit code is Failed. The lab’s <code>once-bad</code> pod shows exactly this.</p>" },
  { id: "shared", type: "multi", diff: 2,
    stem: "<p>Which of these do two containers in the same pod share? Pick every one that applies.</p>",
    options: [
      ["One IP address, so one can reach the other at <code>localhost</code>", "Correct. They share the pod’s network namespace, held by the pause container."],
      ["The set of ports: both cannot listen on port 80", "Correct. One network namespace means one set of ports. The second bind fails with “address already in use”."],
      ["Their root filesystems", "No. Each container has its own filesystem from its own image. To share files, mount the same volume in both, as <code>duo</code> does with emptyDir."],
      ["An emptyDir volume, when both mount it", "Correct. The pod declares the volume once; each container mounts it where it likes."],
      ["One memory limit", "No. Requests and limits are per container (lesson 3.4). Each container gets its own cgroup."]
    ],
    correct: [0, 1, 3],
    explain: "<p>Network namespace, declared volumes and the node are shared. Filesystem and resource limits stay per container. This is why containers that don’t need to live and die together belong in separate pods.</p>" },
  { id: "backoff-cap", type: "numeric", diff: 2,
    stem: "<p>A container crashes a few seconds after every start. With the default kubelet settings, what is the longest wait, in seconds, between one crash and the next restart?</p>",
    answer: 300, tol: 0, unit: "s",
    mistakes: { "320": "That is 10 × 2⁵ without the cap. The kubelet caps the delay at 300 s.", "600": "600 s is when the backoff resets: a container that runs 10 minutes without problems starts again from 10 s.", "10": "10 s is the first delay, not the longest.", "160": "160 s is one step before the cap; the next doubling would be 320 s, so it becomes 300 s." },
    explain: "<p>Waits are 10, 20, 40, 80, 160, then 300 s for every later restart. In Kubernetes 1.35 and later an admin can lower that cap per node with <code>crashLoopBackOff.maxContainerRestartPeriod</code> in the kubelet configuration.</p>" },
  { id: "startup-order", type: "order", diff: 2,
    stem: "<p>Put the start of the lab’s <code>duo</code> pod in order.</p>",
    items: [
      "The scheduler assigns the pod to a node",
      "The kubelet creates the sandbox: pause container, network namespace, pod IP",
      "<code>setup</code> (init container) runs and exits 0",
      "<code>poller</code> (init container with <code>restartPolicy: Always</code>) starts and keeps running",
      "<code>web</code> (the app container) starts"
    ],
    start: [3, 1, 4, 0, 2],
    explain: "<p>Init containers start one at a time in the order written. A sidecar counts as done once it has started, so <code>web</code> starts while <code>poller</code> keeps running. The <code>PodReadyToStartContainers</code> condition turns True at the sandbox step.</p>" },
  { id: "job-never-done", type: "single", diff: 2,
    stem: "<p>A batch pod has <code>restartPolicy: Never</code>, an app container and a log shipper, both listed under <code>containers</code>. The app exits 0 after a minute, but the pod stays Running with READY 1/2. What is the fix?</p>",
    options: [
      ["Change restartPolicy to OnFailure", "The shipper isn’t failing, it simply never exits. No restart policy stops a container that keeps running."],
      ["Move the shipper to <code>initContainers</code> with <code>restartPolicy: Always</code>", "Correct. As a sidecar it is stopped once the app has exited, and the pod can reach Succeeded."],
      ["Add a liveness probe to the shipper", "A liveness probe restarts a container that hangs (lesson 3.3). It doesn’t stop a healthy one."],
      ["Delete the pod with <code>--grace-period=0 --force</code>", "That throws the pod away, including the information that the work succeeded. The next run has the same problem."]
    ],
    correct: [1],
    explain: "<p>Ordinary containers in one pod have no order and no relationship: the pod is done only when all of them are. Sidecar containers (stable since 1.33) are stopped by the kubelet after the app containers finish.</p>" },
  { id: "slow-delete", type: "single", diff: 1,
    stem: "<p><code>kubectl delete pod sleeper</code> takes about 30 s. The pod runs <code>sleep 3600</code> as its only process. Why so slow?</p>",
    options: [
      ["The API server waits 30 s before telling the kubelet", "The kubelet sees the deletion within a second or two and sends SIGTERM straight away."],
      ["<code>sleep</code> is PID 1 and ignores SIGTERM, so the kubelet waits the 30 s grace period, then sends SIGKILL", "Correct. PID 1 in a container gets no default signal handling (lesson 0.3). Handle SIGTERM in your app, or the grace period is always used up."],
      ["The image must be deleted from the node first", "Images stay on the node after a pod is deleted; the kubelet removes unused images later, on its own schedule."],
      ["The pod’s IP has to be released by Cilium", "Releasing the IP takes milliseconds and happens after the containers stop."]
    ],
    correct: [1],
    explain: "<p>Default <code>terminationGracePeriodSeconds</code> is 30. nginx stops on its signal at once, which is why deleting <code>solo</code> in the lab takes a second or two.</p>" },
  { id: "imagepull-phase", type: "single", diff: 1,
    stem: "<p>A pod shows STATUS <code>ImagePullBackOff</code>. What is its phase, and does its <code>restartPolicy</code> matter?</p>",
    options: [
      ["Pending; restartPolicy doesn’t matter", "Correct. The container has never started, so the pod is Pending. restartPolicy governs containers that exited; failed pulls are retried with their own backoff whatever it says."],
      ["Failed, unless restartPolicy is Always", "Nothing has run, so nothing can have failed. Even with Never the kubelet keeps retrying the pull."],
      ["Running; the pull counts as starting", "Running needs every container created. This one couldn’t be created without its image."],
      ["Unknown; the node can’t reach the registry", "Unknown means the control plane lost contact with the node. Here the node reports fine: the registry said “not found”."]
    ],
    correct: [0],
    explain: "<p>Read the cause in <code>kubectl describe pod</code>: the Failed event names the image and the registry’s answer. Fix the tag in place with <code>kubectl set image pod/typo typo=nginx:1.27</code>: a container’s image is one of the few pod fields you can change after creation, and the kubelet pulls the new one at once.</p>" },
  { id: "init-crash", type: "single", diff: 2,
    stem: "<p>An init container exits with code 1 on every run; the pod has <code>restartPolicy: Always</code>. What do you see?</p>",
    options: [
      ["The app container starts anyway after three failures", "The app container never starts until every init container has exited 0."],
      ["STATUS <code>Init:CrashLoopBackOff</code>, phase Pending, the app container never starts", "Correct. The kubelet retries the init container with the same backoff as any crash, and the pod stays Pending."],
      ["STATUS <code>Init:Error</code> and phase Failed", "That is what happens with restartPolicy Never. Always and OnFailure retry the init container."],
      ["STATUS <code>CrashLoopBackOff</code>, phase Running", "That is a crashing app container. Here the pod never got past initialization, so kubectl adds the Init: prefix."]
    ],
    correct: [1],
    explain: "<p>Read the init container’s output with <code>kubectl logs POD -c NAME --previous</code>; without <code>-c</code> kubectl shows the app container, which has no logs yet.</p>" }
];

Course.lesson({
  id: "m03-l01",
  setup() { K8s.start(); Life.init(); Order.init(); },
  cards: CARDS,
  questions: QS
});
})();
