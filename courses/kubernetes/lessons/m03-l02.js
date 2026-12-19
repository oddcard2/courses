/* Lesson 3.2: Deployments, rollouts and rollbacks (T-003).
   Library widget (explain) is started by K8s.start() (assets/k8s-widgets.js).
   This lesson's own widgets, styled in assets/kubernetes.css under "lesson 3.2" (classes k32-…):
     Roll   the rollout simulator: replicas, strategy, maxSurge, maxUnavailable, minReadySeconds, a good or bad
            new version, played second by second.
     Revs   the revision explorer: set image, scale, restart and undo, and watch ReplicaSets and revision numbers.
   Rules in Roll and Revs come from the Kubernetes 1.36 source (release-1.36 branch, checked 2026-12-19):
     - pkg/controller/deployment/rolling.go: rolloutRolling scales the new ReplicaSet up first; only when it did
       not, reconcileOldReplicaSets scales old ones down: maxScaledDown = allPods − minAvailable − newRS unavailable,
       must be > 0; then unhealthy old pods go first; then old ReplicaSets lose (available pods − minAvailable),
       oldest first. allPods and every count here are ReplicaSet replicas: terminating pods are not counted.
     - pkg/controller/deployment/util/deployment_util.go: NewRSNewReplicas (maxTotal = replicas + maxSurge, scale up
       by min(maxTotal − current, replicas − newRS)); ResolveFenceposts (surge rounds up, unavailable rounds down,
       both 0 after rounding → unavailable 1; explicit 0/0 is rejected by validation); MaxUnavailable is 0 for
       Recreate; DeploymentComplete; DeploymentProgressing (more updated, fewer old, more ready or available);
       DeploymentTimedOut (deadline counted from the Progressing condition's last update); revisions: the new RS
       gets max+1, a reused RS's old number goes to deployment.kubernetes.io/revision-history.
     - pkg/controller/deployment/recreate.go and the docs: Recreate scales old to 0 and waits until no old pod is
       left before creating new ones.
     - staging/src/k8s.io/kubectl/pkg/polymorphichelpers/rollout_status.go: the four rollout status messages.
     - …/polymorphichelpers/rollback.go: undo without --to-revision picks the second-highest revision; messages
       "rolled back", "skipped rollback (current template already matches revision N)", "unable to find specified
       revision N in history", "no rollout history found for deployment"; the patch copies the target
       ReplicaSet's annotations (change-cause included) to the Deployment; a paused Deployment can't be undone.
     - kubernetes.io/docs/concepts/workloads/controllers/deployment/: defaults (25%/25%, revisionHistoryLimit 10,
       progressDeadlineSeconds 600, minReadySeconds 0), scaling makes no revision, change-cause, terminating pods
       not counted (status.terminatingReplicas beta since 1.35).
   Pod timings in Roll (3 s to Ready, 2 s to terminate) are illustrative; the widget says so.
   Pod-template hashes use the alphabet Kubernetes uses for them (bcdfghjklmnpqrstvwxz2456789) but are made up. */
(function () {
"use strict";
const { $, svgEl, segInit, escapeHTML } = Course.util;

/* SIM START (pure functions, tested in Node; no DOM below this line until SIM END) */
const START_S = 3, TERM_S = 2, MAX_T = 200;
const OLD_HASH = "7c5ddbdf54", NEW_HASH = "5d8f9c6b47";
const SUFFIX = ["x2kqp", "m7hzt", "b4wdn", "r9cfl", "q5jvs", "h8gtk", "w2pmz", "d6nxb", "t4sfh", "k9vlc",
  "p7bqd", "z5hrw", "c2tmn", "g8wks", "v4dzq", "n6rjb", "s9xcl", "f2kwp", "l7mtd", "j5qbz"];

function resolve(v, n, up) {
  if (typeof v === "string") { const x = n * parseFloat(v) / 100; return up ? Math.ceil(x) : Math.floor(x); }
  return v;
}

/* p: { n, strat: "roll"|"recreate", surge, unav (number or "25%"), broken, minReady, deadline } */
function simulateRollout(p) {
  const n = p.n, roll = p.strat === "roll";
  let surge = roll ? resolve(p.surge, n, true) : 0;
  let unav = roll ? resolve(p.unav, n, false) : 0;
  if (roll && surge === 0 && unav === 0) {
    if (p.surge === 0 && p.unav === 0) return { invalid: true };
    unav = 1; // ResolveFenceposts: both rounded to 0
  }
  unav = Math.min(unav, n);
  const pods = [];
  let sfx = 0;
  const mk = (rs, t) => {
    const readyAt = rs === "old" ? -100 : (p.broken ? Infinity : t + START_S);
    pods.push({ name: `web-${rs === "old" ? OLD_HASH : NEW_HASH}-${SUFFIX[sfx++ % SUFFIX.length]}`, rs, born: t,
      readyAt, availAt: readyAt + (rs === "old" ? 0 : p.minReady), termAt: null });
  };
  for (let i = 0; i < n; i++) mk("old", -100);
  let spec = { old: n, new: 0 };
  const events = [], frames = [];
  const ev = (t, msg) => events.push({ t, msg });
  const live = rs => pods.filter(q => q.rs === rs && q.termAt === null);
  const avail = (rs, t) => live(rs).filter(q => t >= q.availAt).length;
  const ready = (rs, t) => live(rs).filter(q => t >= q.readyAt).length;
  const scaleNew = (t, to) => { ev(t, `Scaled up replica set web-${NEW_HASH} from ${spec.new} to ${to}`); for (let i = spec.new; i < to; i++) mk("new", t); spec.new = to; };
  const scaleOld = (t, to) => {
    ev(t, `Scaled down replica set web-${OLD_HASH} from ${spec.old} to ${to}`);
    const l = live("old");
    // unready first, then newest first (the ReplicaSet's deletion ranking); old pods here are all alike
    l.sort((a, b) => (t >= a.readyAt) - (t >= b.readyAt) || b.born - a.born);
    for (let i = 0; i < spec.old - to; i++) l[l.length - 1 - i].termAt = t;
    spec.old = to;
  };

  function reconcile(t) {
    for (let guard = 0; guard < 50; guard++) {
      if (!roll) {
        if (spec.old > 0) { scaleOld(t, 0); continue; }
        const oldLeft = pods.some(q => q.rs === "old");
        if (!oldLeft && spec.new < n) { scaleNew(t, n); continue; }
        return;
      }
      if (spec.new < n) {
        const maxTotal = n + surge, cur = spec.old + spec.new;
        const up = Math.min(maxTotal - cur, n - spec.new);
        if (up > 0) { scaleNew(t, spec.new + up); continue; }
      }
      if (spec.old > 0) {
        const allPods = spec.old + spec.new, minAvail = n - unav;
        const newUnavail = spec.new - avail("new", t);
        const maxScaledDown = allPods - minAvail - newUnavail;
        if (maxScaledDown > 0) {
          // cleanupUnhealthyReplicas: old pods that are not available (none in this simulation)
          const unhealthy = spec.old - avail("old", t);
          if (unhealthy > 0) { scaleOld(t, spec.old - Math.min(maxScaledDown, unhealthy)); continue; }
          const total = avail("old", t) + avail("new", t) - minAvail;
          if (total > 0) { scaleOld(t, spec.old - Math.min(spec.old, total)); continue; }
        }
      }
      return;
    }
  }

  let prev = null, lastProgress = 0, doneAt = null, timedOutAt = null;
  for (let t = 0; t <= MAX_T; t++) {
    for (let i = pods.length - 1; i >= 0; i--) if (pods[i].termAt !== null && t >= pods[i].termAt + TERM_S) pods.splice(i, 1);
    reconcile(t);
    const st = {
      replicas: live("old").length + live("new").length,
      updated: live("new").length,
      ready: ready("old", t) + ready("new", t),
      available: avail("old", t) + avail("new", t)
    };
    if (prev && (st.updated > prev.updated || st.replicas - st.updated < prev.replicas - prev.updated ||
        st.ready > prev.ready || st.available > prev.available)) lastProgress = t;
    prev = st;
    const complete = st.updated === n && st.replicas === n && st.available === n;
    if (complete && doneAt === null) doneAt = t;
    if (!complete && timedOutAt === null && t - lastProgress > p.deadline) {
      timedOutAt = t;
      ev(t, `Deployment "web" has timed out progressing (ReplicaSet "web-${NEW_HASH}")`);
    }
    const timedOut = timedOutAt !== null && !complete;
    let msg;
    if (timedOut) msg = `error: deployment "web" exceeded its progress deadline`;
    else if (st.updated < n) msg = `Waiting for deployment "web" rollout to finish: ${st.updated} out of ${n} new replicas have been updated...`;
    else if (st.replicas > st.updated) msg = `Waiting for deployment "web" rollout to finish: ${st.replicas - st.updated} old replicas are pending termination...`;
    else if (st.available < st.updated) msg = `Waiting for deployment "web" rollout to finish: ${st.available} of ${st.updated} updated replicas are available...`;
    else msg = `deployment "web" successfully rolled out`;
    const minOk = st.available >= n - unav;
    frames.push({
      t, st, msg, spec: Object.assign({}, spec),
      pods: pods.map(q => ({ name: q.name, rs: q.rs,
        s: q.termAt !== null ? "term" : t >= q.availAt ? "avail" : t >= q.readyAt ? "ready" : (p.broken && q.rs === "new" && t >= q.born + 1) ? "broken" : "starting" })),
      serving: pods.filter(q => q.termAt === null && t >= q.readyAt).length,
      total: pods.length,
      conds: {
        Available: minOk ? ["True", "MinimumReplicasAvailable"] : ["False", "MinimumReplicasUnavailable"],
        Progressing: timedOut ? ["False", "ProgressDeadlineExceeded"] : complete ? ["True", "NewReplicaSetAvailable"] : ["True", "ReplicaSetUpdated"]
      },
      nEvents: events.length
    });
    if (doneAt !== null && t >= doneAt + 6 && t >= 20) break;
    if (timedOutAt !== null && t >= timedOutAt + 6) break;
  }
  return { frames, events, surge, unav, n, roll, doneAt, timedOutAt, lastProgress, maxT: frames.length - 1,
    minServing: Math.min(...frames.map(f => f.serving)), maxTotal: Math.max(...frames.map(f => f.total)) };
}

/* Revision explorer model */
const HASH_ABC = "bcdfghjklmnpqrstvwxz2456789";
function tplHash(key) {
  let out = "";
  for (let i = 0; i < 10; i++) {
    let h = 2166136261 ^ (i * 374761393);
    for (const c of key + "#" + i) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    h = (h ^ (h >>> 13)) >>> 0; h = Math.imul(h, 2246822507) >>> 0; h = (h ^ (h >>> 16)) >>> 0;
    out += HASH_ABC[h % HASH_ABC.length];
  }
  return out;
}
function revInit() {
  const tpl = "nginx:1.27";
  return { replicas: 4, tpl, image: "nginx:1.27", restarts: 0, cause: "nginx 1.27", annotate: true, limit: 10,
    rss: [{ hash: tplHash(tpl), tpl, image: "nginx:1.27", restarted: 0, rev: 1, spec: 4, cause: "nginx 1.27", hist: [] }],
    out: "deployment.apps/web created" };
}
const maxRev = s => Math.max(...s.rss.map(r => r.rev));
/* the controller's sync after the Deployment's template or replicas changed */
function revSync(s) {
  let cur = s.rss.find(r => r.tpl === s.tpl);
  const top = maxRev(s);
  if (!cur) {
    cur = { hash: tplHash(s.tpl), tpl: s.tpl, image: s.image, restarted: s.restarts, rev: top + 1, spec: 0, cause: null, hist: [] };
    s.rss.push(cur);
  } else if (cur.rev < top) { cur.hist.push(cur.rev); cur.rev = top + 1; }
  s.rss.forEach(r => { r.spec = r === cur ? s.replicas : 0; });
  cur.cause = s.cause; // annotations are copied from the Deployment to the new ReplicaSet on every sync
  const old = s.rss.filter(r => r !== cur).sort((a, b) => a.rev - b.rev);
  while (old.length > s.limit) { const gone = old.shift(); s.rss.splice(s.rss.indexOf(gone), 1); }
}
function revAct(s, a) {
  const setTpl = (image, restarts) => { s.image = image; s.restarts = restarts; s.tpl = image + (restarts ? " @restart" + restarts : ""); };
  if (a.k === "image") {
    if (a.v === s.image) { s.out = `# no change: the template already uses ${a.v}, so nothing rolls out`; return; }
    setTpl(a.v, s.restarts);
    if (s.annotate) s.cause = a.v.replace(":", " ");
    s.out = `deployment.apps/web image updated` + (s.annotate ? `\ndeployment.apps/web annotated` : "");
  } else if (a.k === "restart") {
    setTpl(s.image, s.restarts + 1);
    if (s.annotate) s.cause = "rollout restart";
    s.out = `deployment.apps/web restarted` + (s.annotate ? `\ndeployment.apps/web annotated` : "");
  } else if (a.k === "scale") {
    s.replicas = s.replicas === 4 ? 6 : 4;
    s.out = `deployment.apps/web scaled`;
  } else if (a.k === "undo") {
    let target;
    const sorted = s.rss.slice().sort((x, y) => y.rev - x.rev);
    if (a.to) {
      target = s.rss.find(r => r.rev === a.to);
      if (!target) { s.out = `error: unable to find specified revision ${a.to} in history`; return; }
    } else {
      target = sorted[1];
      if (!target) { s.out = `error: no rollout history found for deployment "web"`; return; }
    }
    if (target.tpl === s.tpl) { s.out = `deployment.apps/web skipped rollback (current template already matches revision ${target.rev})`; return; }
    s.image = target.image; s.restarts = target.restarted; s.tpl = target.tpl;
    s.cause = target.cause; // kubectl copies the ReplicaSet's annotations to the Deployment
    s.out = `deployment.apps/web rolled back`;
  } else if (a.k === "limit") {
    s.limit = a.v; s.out = `deployment.apps/web patched`;
  }
  revSync(s);
}
/* SIM END */

/* ================= Roll: the rollout simulator (DOM) ================= */
const N_OPT = [4, 10], LIM_OPT = [0, 1, "25%", "50%"], MIN_OPT = [0, 5];
const Roll = {
  p: { n: 4, strat: "roll", surge: 1, unav: 0, broken: false, minReady: 5, deadline: 60 },
  t: 0, timer: null, sim: null,
  init() {
    segInit("rlN", 0, v => { this.p.n = N_OPT[v]; this.rebuild(); });
    segInit("rlStrat", 0, v => { this.p.strat = v ? "recreate" : "roll"; this.rebuild(); });
    segInit("rlSurge", 1, v => { this.p.surge = LIM_OPT[v]; this.rebuild(); });
    segInit("rlUnav", 0, v => { this.p.unav = LIM_OPT[v]; this.rebuild(); });
    segInit("rlMin", 1, v => { this.p.minReady = MIN_OPT[v]; this.rebuild(); });
    segInit("rlVer", 0, v => { this.p.broken = !!v; this.rebuild(); });
    this.range = $("#rlT");
    this.range.addEventListener("input", () => { this.stop(); this.t = Number(this.range.value); this.render(); });
    $("#rlNext").addEventListener("click", () => { this.stop(); this.jump(1); });
    $("#rlPrev").addEventListener("click", () => { this.stop(); this.jump(-1); });
    $("#rlPlay").addEventListener("click", () => this.timer ? this.stop() : this.play());
    Course.onCleanup(() => this.stop());
    Course.onTheme(() => this.render());
    this.rebuild();
  },
  rebuild() {
    this.stop();
    const roll = this.p.strat === "roll";
    ["rlSurge", "rlUnav"].forEach(id => { const el = $("#" + id); el.classList.toggle("k32-off", !roll); el.querySelectorAll("button").forEach(b => { b.disabled = !roll; }); });
    this.sim = simulateRollout(this.p);
    const box = $("#rlBox");
    if (this.sim.invalid) {
      box.hidden = true;
      $("#rlBounds").innerHTML = `<b class="k32-bad">The API server rejects this Deployment:</b> <code>spec.strategy.rollingUpdate.maxUnavailable: Invalid value: 0: may not be 0 when maxSurge is 0</code>. With neither a spare pod nor a missing one allowed, no rollout could ever start.`;
      return;
    }
    box.hidden = false;
    this.range.max = this.sim.maxT;
    this.t = 0;
    const s = this.sim, n = s.n;
    const pct = (v, up) => typeof v === "string" ? ` (${v} of ${n}, rounded ${up ? "up" : "down"})` : "";
    $("#rlBounds").innerHTML = s.roll
      ? `maxSurge <b>${s.surge}</b>${pct(this.p.surge, true)}, maxUnavailable <b>${s.unav}</b>${pct(this.p.unav, false)}: at least <b>${n - s.unav}</b> available pods, at most <b>${n + s.surge}</b> pods in the ReplicaSets.`
      : `Recreate: every old pod is stopped, and no new pod is created until the last old one is gone.`;
    this.render();
  },
  times() {
    const ts = new Set();
    let prevKey = "";
    this.sim.frames.forEach(f => { const k = f.pods.map(q => q.s).join() + f.msg + f.conds.Progressing[1]; if (k !== prevKey) ts.add(f.t); prevKey = k; });
    return [...ts].sort((a, b) => a - b);
  },
  jump(dir) {
    const ts = this.times();
    const nx = dir > 0 ? ts.find(x => x > this.t) : ts.filter(x => x < this.t).pop();
    this.t = nx === undefined ? (dir > 0 ? this.sim.maxT : 0) : nx;
    this.render();
  },
  play() {
    if (this.t >= this.sim.maxT) this.t = 0;
    $("#rlPlay").textContent = "Pause"; $("#rlPlay").setAttribute("aria-pressed", "true");
    this.timer = setInterval(() => {
      this.t = Math.min(this.sim.maxT, this.t + 1); this.render();
      if (this.t >= this.sim.maxT) this.stop();
    }, 350);
  },
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const b = $("#rlPlay"); if (b) { b.textContent = "Play"; b.setAttribute("aria-pressed", "false"); }
  },
  render() {
    if (!this.sim || this.sim.invalid) return;
    const s = this.sim, f = s.frames[this.t], n = s.n;
    this.range.value = this.t;
    $("#rlTo").textContent = "t = " + this.t + " s";
    const word = { starting: "starting", ready: "Ready, not yet available", avail: "available", broken: "ImagePullBackOff", term: "terminating" };
    const row = (rs, img, rev) => {
      const ps = f.pods.filter(q => q.rs === rs);
      const boxes = ps.length ? ps.map(q => `<span class="k32-pod ${q.s}" title="${q.name}: ${word[q.s]}"><span class="k32-sfx">${q.name.slice(-5)}</span><span class="k32-ps">${word[q.s]}</span></span>`).join("") : `<span class="muted small">no pods</span>`;
      return `<div class="k32-rs"><p class="k32-rsh"><code>web-${rs === "old" ? OLD_HASH : NEW_HASH}</code> <span class="muted">${img} · revision ${rev}</span> <span class="k32-spec">replicas: ${f.spec[rs]}</span></p><div class="k32-pods">${boxes}</div></div>`;
    };
    $("#rlRows").innerHTML = row("new", this.p.broken ? "nginx:1.28-no-such-tag" : "nginx:1.28", 2) + row("old", "nginx:1.27", 1);
    const st = f.st;
    $("#rlGet").innerHTML =
      `<span class="k32-dim">$ kubectl get deploy web</span>\n<span class="k32-dim">NAME   READY   UP-TO-DATE   AVAILABLE</span>\n` +
      `web    ${(st.ready + "/" + n).padEnd(8)}${String(st.updated).padEnd(13)}${st.available}\n` +
      `<span class="k32-dim">$ kubectl rollout status deploy/web</span>\n<span class="${/^error/.test(f.msg) ? "k32-bad" : /success/.test(f.msg) ? "k32-ok" : ""}">${escapeHTML(f.msg)}</span>`;
    $("#rlConds").innerHTML = Object.entries(f.conds).map(([k, [v, r]]) => `<li class="${v === "True" ? "y" : "n"}"><code>${k}</code> <b>${v}</b> <span class="muted">${r}</span></li>`).join("");
    const evs = s.events.slice(0, f.nEvents).slice(-4).reverse();
    $("#rlEvents").innerHTML = evs.length ? evs.map(e => `<li><span class="k32-age">${this.t - e.t} s ago</span> ${escapeHTML(e.msg)}</li>`).join("") : `<li class="muted">No events yet.</li>`;
    let say;
    if (this.t === 0) say = "The image in the template has just changed. Step or play to watch the controller react.";
    else if (s.timedOutAt !== null && this.t >= s.timedOutAt) say = `No progress for ${this.p.deadline} s, so the Deployment reports <b>ProgressDeadlineExceeded</b>. Nothing is rolled back: ${f.serving} old pods keep serving until you act.`;
    else if (s.doneAt !== null && this.t >= s.doneAt) say = `Rollout complete at ${s.doneAt} s. Fewest pods serving at any moment: <b>${s.minServing}</b>; most pods on the nodes at once, terminating ones included: <b>${s.maxTotal}</b>.`;
    else say = `${f.serving} pod${f.serving === 1 ? "" : "s"} serving traffic, ${f.total} on the nodes.`;
    $("#rlSay").innerHTML = say;
    this.chart();
  },
  chart() {
    const s = this.sim, svg = $("#rlChart"); svg.innerHTML = "";
    const W = 680, H = 170, L = 34, R = 10, T = 12, B = 30, n = s.n;
    const yMax = Math.max(n + s.surge, s.maxTotal) + 1;
    const x = v => L + (W - L - R) * v / s.maxT, y = v => T + (H - T - B) * (1 - v / yMax);
    for (let v = 0; v <= yMax; v += n > 6 ? 2 : 1) {
      svgEl("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: "k32-gl" }, svg);
      const tx = svgEl("text", { x: L - 6, y: y(v) + 4, "text-anchor": "end", class: "k32-tick" }, svg); tx.textContent = v;
    }
    if (s.roll) {
      [[n + s.surge, "max " + (n + s.surge)], [n - s.unav, "min " + (n - s.unav)]].forEach(([v, lab]) => {
        svgEl("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: "k32-bound" }, svg);
        const tx = svgEl("text", { x: W - R - 4, y: y(v) - 4, "text-anchor": "end", class: "k32-blabel" }, svg); tx.textContent = lab;
      });
    }
    const line = (key, cls) => {
      let d = "";
      s.frames.forEach((f, i) => { const v = f[key]; d += (i ? `L${x(f.t)} ${y(s.frames[i - 1][key])} ` : `M${x(f.t)} ${y(v)} `) + `L${x(f.t)} ${y(v)} `; });
      svgEl("path", { d, class: cls }, svg);
    };
    line("total", "k32-ltotal"); line("serving", "k32-lserve");
    const step = s.maxT <= 40 ? 5 : s.maxT <= 100 ? 10 : 20;
    for (let v = 0; v <= s.maxT; v += step) {
      const tx = svgEl("text", { x: x(v), y: H - 10, "text-anchor": v === 0 ? "start" : "middle", class: "k32-tick" }, svg); tx.textContent = v + " s";
    }
    svgEl("line", { x1: x(this.t), x2: x(this.t), y1: T, y2: H - B, class: "k32-cursor" }, svg);
    svg.setAttribute("aria-label", `Pods over ${s.maxT} seconds. Serving traffic: lowest ${s.minServing}. On the nodes: highest ${s.maxTotal}. Cursor at ${this.t} seconds: ${s.frames[this.t].serving} serving, ${s.frames[this.t].total} on the nodes.`);
  }
};

/* ================= Revs: the revision explorer (DOM) ================= */
const Revs = {
  s: null,
  init() {
    this.s = revInit();
    $("#rvActs").addEventListener("click", e => {
      const b = e.target.closest("button[data-a]"); if (!b) return;
      const [k, v] = b.dataset.a.split("=");
      if (k === "reset") this.s = revInit();
      else revAct(this.s, { k, v: k === "image" ? v : k === "limit" ? Number(v) : undefined, to: k === "undo" && v ? Number(v) : 0 });
      this.render(b.textContent.trim());
    });
    $("#rvAnn").addEventListener("change", e => { this.s.annotate = e.target.checked; });
    this.render("kubectl apply -f web.yaml");
  },
  render(cmd) {
    const s = this.s;
    $("#rvAnn").checked = s.annotate;
    $("#rvOut").innerHTML = `<span class="k32-dim">$ ${escapeHTML(cmd)}</span>\n<span class="${/^error/.test(s.out) ? "k32-bad" : ""}">${escapeHTML(s.out)}</span>`;
    const byRev = s.rss.slice().sort((a, b) => a.rev - b.rev);
    $("#rvHist").innerHTML = `<span class="k32-dim">$ kubectl rollout history deploy/web</span>\n<span class="k32-dim">REVISION  CHANGE-CAUSE</span>\n` +
      byRev.map(r => `${String(r.rev).padEnd(10)}${escapeHTML(r.cause || "<none>")}`).join("\n");
    const cur = s.rss.find(r => r.tpl === s.tpl);
    $("#rvRs").innerHTML = `<span class="k32-dim">$ kubectl get rs -l app=web -o custom-columns=…</span>\n<span class="k32-dim">${"NAME".padEnd(18)}${"REVISION".padEnd(10)}${"DESIRED".padEnd(9)}${"IMAGE".padEnd(14)}EARLIER</span>\n` +
      byRev.map(r => `<span class="${r === cur ? "k32-cur" : ""}">${("web-" + r.hash).padEnd(18)}${String(r.rev).padEnd(10)}${String(r.spec).padEnd(9)}${(r.image + (r.restarted ? "*" : "")).padEnd(14)}${r.hist.join(",") || "—"}</span>`).join("\n");
    const restarted = s.rss.some(r => r.restarted);
    $("#rvFoot").textContent = (restarted ? "* the template also carries a kubectl.kubernetes.io/restartedAt annotation. " : "") +
      `EARLIER is the ReplicaSet's deployment.kubernetes.io/revision-history annotation: the numbers it had before. revisionHistoryLimit: ${s.limit}.`;
    markLimit(s.limit);
  }
};
function markLimit(v) { document.querySelectorAll("#rvActs button[data-a^='limit=']").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.a === "limit=" + v))); }

/* ================= Practice ================= */
const CARDS = [
  ["Deployment, ReplicaSet, pod: who does what", "The <b>Deployment</b> holds the template and the rollout rules. Each version of the template gets its own <b>ReplicaSet</b>, which keeps its count of <b>pods</b> running. You edit only the Deployment."],
  ["pod-template-hash", "A label the Deployment controller adds to each ReplicaSet and its pods: a hash of the pod template. It keeps the ReplicaSets of two versions from claiming each other’s pods, and it is the suffix of their names."],
  ["What starts a rollout", "Any change to <code>spec.template</code>: image, env, resources, labels, <code>kubectl rollout restart</code>. Not <code>replicas</code>, not the strategy, not the Deployment’s own labels or annotations."],
  ["maxSurge and maxUnavailable", "Default 25% each. Surge rounds up, unavailable rounds down. During a rolling update: at least <code>replicas − maxUnavailable</code> available pods, at most <code>replicas + maxSurge</code> pods. They can’t both be 0."],
  ["Ready versus available", "<b>Ready</b>: the pod passes its readiness check and gets Service traffic. <b>Available</b>: Ready for at least <code>minReadySeconds</code>. The rollout waits for available pods before removing old ones."],
  ["A stalled rollout", "After <code>progressDeadlineSeconds</code> (600) without progress: condition <code>Progressing=False</code>, reason <code>ProgressDeadlineExceeded</code>, and <code>kubectl rollout status</code> exits 1. Nothing is rolled back automatically."],
  ["Rolling back", "<code>kubectl rollout undo deploy/web</code> (previous revision) or <code>--to-revision=N</code>. It copies that ReplicaSet’s template back; the ReplicaSet gets a new, highest revision number. Old ReplicaSets kept: <code>revisionHistoryLimit</code> (10)."],
  ["CHANGE-CAUSE", "Copied from the <code>kubernetes.io/change-cause</code> annotation on the Deployment. Set it right after each change (<code>kubectl annotate … --overwrite</code>), or the next revision inherits the old text. <code>--record</code> is deprecated."],
  ["Recreate", "Stops every old pod and waits until all are gone, then starts the new ones. Downtime by design; use it only when two versions must never run at once."]
];

const QS = [
  { id: "surge-total", type: "numeric", diff: 1,
    stem: "<p>A Deployment has <code>replicas: 10</code> and the default rolling-update settings (25% and 25%). During a rollout, what is the largest number of pods its ReplicaSets can hold at once?</p>",
    answer: 13, tol: 0, unit: "pods",
    mistakes: { "12": "That rounds 2.5 down. maxSurge rounds up, so 25% of 10 is 3 extra pods.", "12.5": "Pods come in whole numbers: maxSurge rounds 2.5 up to 3.", "10": "That would be maxSurge 0. The default lets the Deployment start new pods before removing old ones.", "15": "That is 50% surge. 25% of 10 is 2.5, rounded up to 3." },
    explain: "<p>maxSurge 25% of 10 = 2.5, rounded up to 3, so at most 10 + 3 = 13 pods. maxUnavailable rounds the same 2.5 down to 2, so at least 8 must stay available. Rounding in these two directions keeps both limits on the safe side. Pods that are already terminating don’t count, so for a moment the nodes can run a few more than 13.</p>" },
  { id: "min-avail", type: "single", diff: 1,
    stem: "<p>Same Deployment: 10 replicas, 25% and 25%. What is the fewest <em>available</em> pods the controller allows during the rollout?</p>",
    options: [
      ["7", "That would be maxUnavailable 3, which is 2.5 rounded up. maxUnavailable rounds down."],
      ["8", "Correct. 25% of 10 is 2.5, rounded down to 2, so 10 − 2 = 8 must stay available."],
      ["10", "That is maxUnavailable 0. Then the controller would only ever remove an old pod after a new one is available."],
      ["13", "13 is the upper limit on pods (10 + maxSurge 3), not the lower limit on available ones."]
    ],
    correct: [1],
    explain: "<p>The controller removes old pods only while available pods (old and new) stay at or above replicas − maxUnavailable. New pods that are still starting don’t count.</p>" },
  { id: "both-zero", type: "single", diff: 2,
    stem: "<p>You set <code>maxSurge: 0</code> and <code>maxUnavailable: 0</code>, hoping for “never more pods, never fewer”. What happens on <code>kubectl apply</code>?</p>",
    options: [
      ["The rollout runs one pod at a time", "To replace a pod the controller must either add one first (surge) or remove one first (unavailable). With both at 0 it could do neither."],
      ["The API server rejects the Deployment", "Correct. Validation refuses <code>maxUnavailable: 0</code> when <code>maxSurge</code> is also 0."],
      ["The rollout starts and then waits forever", "It never gets that far: the object fails validation and isn’t stored."],
      ["Kubernetes silently switches to Recreate", "The strategy is never changed for you."]
    ],
    correct: [1],
    explain: "<p>Only percentages that both <em>round</em> to 0 (say 10% of 4 replicas) are fixed up by the controller, which then uses maxUnavailable 1. Written as 0 and 0, the Deployment is refused. For “never fewer pods” use <code>maxSurge: 1, maxUnavailable: 0</code>, as the lab does.</p>" },
  { id: "bad-image", type: "single", diff: 2,
    stem: "<p>A Deployment has 4 replicas, <code>maxSurge: 1</code>, <code>maxUnavailable: 0</code>. You set an image tag that doesn’t exist. What does the cluster look like a few minutes later?</p>",
    options: [
      ["4 old pods serving, 1 new pod in ImagePullBackOff; once the progress deadline passes, the Deployment reports <code>ProgressDeadlineExceeded</code>", "Correct. The new pod never becomes available, so with maxUnavailable 0 no old pod may be removed. The app keeps running on the old version."],
      ["Kubernetes rolls back to the previous image by itself after the deadline", "Kubernetes only reports the failure (the Progressing condition). Rolling back is your decision, or your pipeline’s."],
      ["All 4 old pods replaced by 4 failing pods", "The controller removes old pods only while enough pods stay available. A new pod that never starts never counts."],
      ["3 old pods and 2 new failing pods", "That is the picture with maxUnavailable 1 (the default for 4 replicas). With 0, all 4 old pods stay."]
    ],
    correct: [0],
    explain: "<p>Try it in the simulator: 4 replicas, maxSurge 1, maxUnavailable 0, “new version never Ready”. Lab step 10 does it on your cluster, with a 60 s deadline so you don’t wait 10 minutes.</p>" },
  { id: "what-revisions", type: "multi", diff: 2,
    stem: "<p>Which of these commands create a new ReplicaSet and a new revision? Pick every one.</p>",
    options: [
      ["<code>kubectl set image deploy/web web=nginx:1.28</code>", "Correct. The image is part of the pod template."],
      ["<code>kubectl scale deploy/web --replicas=6</code>", "No. replicas is outside the template: the current ReplicaSet just gets 6 pods."],
      ["<code>kubectl set env deploy/web GREETING=hello</code>", "Correct. Environment variables are in the template, so every pod must be replaced."],
      ["<code>kubectl rollout restart deploy/web</code>", "Correct. It writes a <code>kubectl.kubernetes.io/restartedAt</code> annotation into the template, which changes its hash."],
      ["Changing <code>maxSurge</code> from 1 to 2", "No. The strategy controls how a rollout runs; it is outside the template and starts nothing."]
    ],
    correct: [0, 2, 3],
    explain: "<p>The rule: a rollout starts when the hash of <code>spec.template</code> changes. Everything else in the Deployment (replicas, strategy, minReadySeconds, its own labels) is applied without replacing pods.</p>" },
  { id: "undo-numbers", type: "single", diff: 3,
    stem: "<p><code>kubectl rollout history</code> lists revisions 1, 2 and 3; revision 3 is running. You run <code>kubectl rollout undo deploy/web</code>, and then the same command again. Which template is running at the end?</p>",
    options: [
      ["Revision 1’s", "Each undo without <code>--to-revision</code> goes to the second-highest revision. It doesn’t walk further back each time."],
      ["Revision 3’s: the second undo undoes the first", "Correct. The first undo brings back revision 2’s template as revision 4 (history: 1, 3, 4). The second picks the second-highest, 3, which becomes revision 5 (history: 1, 4, 5)."],
      ["Revision 2’s: the second undo is skipped because nothing changed", "“Skipped rollback” appears only when the target template already matches the running one. Here the target is revision 3, which differs."],
      ["Neither: the second command fails because revision 2 no longer exists", "Without <code>--to-revision</code>, undo never names a number; it takes whatever is second-highest."]
    ],
    correct: [1],
    explain: "<p>A rollback is just another change of template, so it gets the next revision number, and the ReplicaSet it reuses loses its old number. To go back two steps, use <code>--to-revision</code> with a number from the history. Try it in the revision explorer.</p>" },
  { id: "ready-vs-avail", type: "single", diff: 2,
    stem: "<p>A new pod becomes Ready 3 s after it is created. The Deployment has <code>minReadySeconds: 5</code>. What happens between 3 s and 8 s?</p>",
    options: [
      ["The pod gets no traffic until 8 s", "Services send traffic to every Ready pod. minReadySeconds is a rule for the Deployment controller only."],
      ["The pod gets traffic, but the controller doesn’t count it as available yet, so it doesn’t remove an old pod for it", "Correct. If the new version crashes within those 5 s, the rollout stops before it has removed old pods."],
      ["The kubelet runs the pod’s readiness probe five more times", "minReadySeconds isn’t a probe setting; nothing extra runs. The controller just waits."],
      ["The pod is restarted if it isn’t Ready within 5 s", "Restarts come from the container exiting or a failed liveness probe (lesson 3.3), never from minReadySeconds."]
    ],
    correct: [1],
    explain: "<p>Ready means “send me traffic”; available means “Ready and has stayed Ready for minReadySeconds”. The second is what the rollout counts. With the default 0 they are the same moment.</p>" },
  { id: "recreate-when", type: "single", diff: 2,
    stem: "<p>When is <code>strategy: Recreate</code> the right choice?</p>",
    options: [
      ["Whenever you want a faster rollout", "Recreate is often slower to users: nothing serves between the last old pod stopping and the first new pod being Ready."],
      ["When two versions of the app must never run at the same time, for example both writing to one database with different schemas", "Correct. Recreate guarantees the old pods are gone before any new one starts, at the price of downtime."],
      ["When the cluster has no spare CPU for one extra pod", "<code>maxSurge: 0, maxUnavailable: 1</code> handles that without downtime: remove one, add one."],
      ["For any app with only one replica", "One replica with <code>maxSurge: 1, maxUnavailable: 0</code> still rolls over without downtime: the new pod is started before the old one goes."]
    ],
    correct: [1],
    explain: "<p>A single <code>ReadWriteOnce</code> volume that only one pod at a time may mount is the other common case (Module 6). Lab step 14 shows the gap Recreate leaves: a few seconds of FAIL lines.</p>" },
  { id: "roll-order", type: "order", diff: 2,
    stem: "<p>4 replicas, <code>maxSurge: 1</code>, <code>maxUnavailable: 0</code>, <code>minReadySeconds: 5</code>, a working new image. Put the first steps of the rollout in order.</p>",
    items: [
      "You change the image; the Deployment controller creates a new ReplicaSet with 1 replica",
      "The new pod starts and becomes Ready; Services begin sending it traffic",
      "Five seconds later the new pod counts as available",
      "The controller scales the old ReplicaSet from 4 to 3",
      "The controller scales the new ReplicaSet from 1 to 2"
    ],
    start: [3, 1, 4, 0, 2],
    explain: "<p>With 5 pods allowed and 4 to keep available, the controller can only remove an old pod once a new one is available; that frees a slot under the 5-pod ceiling, which it fills at once. The cycle repeats until the old ReplicaSet is at 0. The simulator shows the same steps.</p>" },
  { id: "no-probe", type: "single", diff: 3,
    stem: "<p>Version 2 of your app starts fine but answers every request with HTTP 500. The pods have no readiness probe. What does a rolling update do?</p>",
    options: [
      ["It stalls after the first pod, like the bad image tag", "It stalls only if the new pods never become Ready. Without a probe they are Ready as soon as their containers start."],
      ["It completes: every old pod is replaced, and every request now fails", "Correct. The controller saw Ready pods and kept going. Readiness probes (lesson 3.3) are what make a rollout notice a broken version."],
      ["The kubelet restarts the pods because of the errors", "The kubelet knows nothing about HTTP answers unless you give it a probe."],
      ["Kubernetes rolls back once the error rate rises", "Kubernetes doesn’t watch error rates. Progressive-delivery tools such as Argo Rollouts do, on top of Deployments."]
    ],
    correct: [1],
    explain: "<p>“Available” only ever means “Ready for minReadySeconds”. What Ready means is up to you, through the readiness probe. That is the next lesson.</p>" }
];

Course.lesson({
  id: "m03-l02",
  setup() { K8s.start(); Roll.init(); Revs.init(); },
  cards: CARDS,
  questions: QS
});
})();
