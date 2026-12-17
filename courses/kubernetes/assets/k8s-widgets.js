/* Kubernetes on Two VMs: widget library (k8s-widgets.js)
 * The course's own interactive pieces, for lessons on the shared engine. Styles: assets/kubernetes.css.
 * Load it in the course's index.html after shared/engine/course.js and lab.js. A working example of every
 * widget: widget-test/ (open http://localhost:8000/courses/kubernetes/widget-test/#m00-l01).
 *
 * Markup in a lesson body
 * -----------------------
 *   <div data-widget="cgroup"></div>                                     a widget with no settings
 *   <div data-widget="layers"><script type="application/json" class="cfg">{ … }</script></div>
 *   Settings are JSON in a child <script class="cfg">. Some widgets also need markup inside the element
 *   (explain: .anatomy with pre.yaml and button.key[data-f]; diagram: .diagram-wrap with the SVG).
 *   Put a widget inside a shared bench, with the "What to notice" note after it:
 *     <div class="bench"><header><h3>…</h3></header><div class="bench-body"><div data-widget="…">…</div></div>
 *       <div class="note"><b>What to notice.</b> …</div></div>
 *
 * Lesson script
 * -------------
 *   Course.lesson({ id: "m02-l03", setup() { K8s.start(); }, cards, questions });
 *   K8s.start(root) starts every [data-widget] inside root (default #lesson). Timers stop by themselves when
 *   the reader leaves the lesson (Course.onCleanup). All colours come from CSS variables, so the widgets
 *   follow light/dark mode without a Course.onTheme redraw; a future widget that draws on a canvas must
 *   read colours with Course.util.css() and redraw in Course.onTheme.
 *
 * Widget types
 * ------------
 *   explain    click a key in annotated code, read what it does     cfg: fields, start?, labels?
 *   diagram    step-by-step journey through an SVG of components    cfg: steps, comps
 *   reconcile  desired-state simulator: scale, kill pods, power off nodes (no cfg)
 *   nsviews    what a process sees from inside and outside its namespaces  cfg: views, procs, rows, notes
 *   cgroup     memory and CPU limits: OOMKilled versus throttled (no cfg)
 *   layers     Dockerfile order and the build cache                 cfg: orders, changes, start
 *   sizes      stacked bars of image sizes                          cfg: max, kinds, rows
 *   tags       a tag moves, a digest does not (no cfg)
 *   sigterm    exec/shell form and SIGTERM handling on a timeline (no cfg)
 *   env        the learner's IPs and domain; cfg { full: true } adds DNS, /etc/hosts, firewall and checks
 *   skew       Kubernetes version-skew rules (no cfg)
 *   taint      the control-plane taint and CPU requests (no cfg)
 *   lab        hands-on steps                                       cfg: steps [{ t, where?, c, l? }], id?
 *   The old engine's "quiz" widget is gone: lessons use the shared quiz (QS data in the lesson script).
 *
 * Lab values and the shared lab component
 * ---------------------------------------
 *   The env widget saves the values once for the whole course: Course.util.makeStore("env") → "values",
 *   { DOMAIN, MY_IP, K1_PUB, K1_PRIV, K2_PUB, K2_PRIV }. API is derived: "api.k8s." + DOMAIN.
 *   This file hands them to the shared lab component (Lab.setValues), so {{K1_PRIV}} in any .lab-steps
 *   command or "look" text is filled in, and unset values show as a highlighted <K1_PRIV>.
 *   The lab widget turns its JSON steps into shared lab markup (shared/COMPONENTS.md → "Lab"):
 *   t → h3.lab-t, where → p.lab-where (placeholders filled here too), c → pre.lab-cmd (copied exactly),
 *   l → p.lab-look.lab-note (the old texts are written as notes, so no "You should see:" prefix).
 *   The list gets id cfg.id or "lab-steps" (then "lab-steps-2", …) and data-ticks, so done ticks are saved
 *   in the lesson's store as lab → { "lab-steps": [done step indexes] }.
 */
(function () {
"use strict";
if (window.K8s) return;

const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let uidN = 0; const uid = () => 'k8w' + (++uidN);

/* ================= Lab values (shared across lessons) ================= */
const ENV_FIELDS = [
  {k:'DOMAIN', label:'Your domain', ph:'example.com', kind:'domain'},
  {k:'MY_IP', label:'Your own public IP', ph:'203.0.113.7', kind:'ip'},
  {k:'K1_PUB', label:'VM1 public IP', ph:'198.51.100.11', kind:'ip'},
  {k:'K1_PRIV', label:'VM1 private IP', ph:'10.0.0.2', kind:'ip'},
  {k:'K2_PUB', label:'VM2 public IP', ph:'198.51.100.12', kind:'ip'},
  {k:'K2_PRIV', label:'VM2 private IP', ph:'10.0.0.3', kind:'ip'}
];
const KNOWN = new Set(ENV_FIELDS.map(f => f.k).concat('API'));
let envStore = null, ENV = {};
function loadEnv(){
  envStore = Course.util.makeStore('env');
  const v = envStore.get('values', {});
  ENV = v && typeof v === 'object' ? v : {};
}
function saveEnv(){ if (envStore) envStore.set('values', ENV); }
const envGet = k => {
  if (k === 'API') { const d = envGet('DOMAIN'); return d ? 'api.k8s.' + d : null; }
  const v = String(ENV[k] || '').trim(); return v || null;
};
// For the shared lab component: a value, null (known but not set yet) or undefined (not one of ours).
const labValue = k => KNOWN.has(k) ? envGet(k) : undefined;
// Placeholders in plain text, as HTML (for lab-where).
const TOK = /\{\{([A-Z][A-Z0-9_]*)\}\}/g;
const fillHTML = t => {
  let out = '', last = 0; const str = String(t);
  str.replace(TOK, (m, k, at) => {
    out += esc(str.slice(last, at)); last = at + m.length;
    const v = labValue(k);
    out += v === undefined ? esc(m) : v ? esc(v) : `<mark class="lab-ph" title="Fill in your lab values">&lt;${k}&gt;</mark>`;
    return m;
  });
  return out + esc(str.slice(last));
};
loadEnv();

// Widgets in the open lesson that redraw when the values change (cleared when the lesson closes).
let envHooks = [];
function envChanged(){
  envHooks.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  if (window.Lab) window.Lab.refresh();
}

/* IP and domain checks for the env widget */
  const ipNum = ip => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip || ''); if (!m) return null; const o = m.slice(1).map(Number); if (o.some(x => x > 255)) return null; return ((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3]; };
  const inCidr = (ip, base, bits) => { const a = ipNum(ip), b = ipNum(base); if (a === null) return false; const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0; return ((a & mask) >>> 0) === ((b & mask) >>> 0); };
  const isPrivate = ip => inCidr(ip, '10.0.0.0', 8) || inCidr(ip, '172.16.0.0', 12) || inCidr(ip, '192.168.0.0', 16);
  const validField = (f, v) => !v ? null : f.kind === 'ip' ? (ipNum(v) !== null) : /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v);


  /* ================= Widgets ================= */
  const W = {};

  W.explain = (el, cfg) => {
    const wrap = el.querySelector('.anatomy');
    const aside = document.createElement('aside'); aside.className = 'explain'; aside.setAttribute('aria-live', 'polite');
    aside.innerHTML = '<span class="who"></span><h3><code></code></h3><p class="ex-body"></p><pre class="ex-code" hidden></pre><p class="note ex-try" hidden></p>';
    wrap.appendChild(aside);
    const labels = Object.assign({you:'You write this', k8s:'Kubernetes writes this'}, cfg.labels || {});
    const keys = wrap.querySelectorAll('button.key');
    const show = f => {
      const d = cfg.fields[f]; if (!d) return;
      const who = d.who || 'you';
      keys.forEach(k => k.setAttribute('aria-pressed', String(k.dataset.f === f)));
      const w = aside.querySelector('.who'); w.className = 'who ' + who; w.textContent = labels[who];
      aside.querySelector('h3 code').textContent = d.title;
      aside.querySelector('.ex-body').textContent = d.body;
      const code = aside.querySelector('.ex-code'); code.hidden = !d.code; code.textContent = d.code || '';
      const tr = aside.querySelector('.ex-try'); tr.hidden = !d.try; tr.textContent = d.try ? 'Try: ' + d.try : '';
    };
    keys.forEach(k => { k.type = 'button'; k.addEventListener('click', () => show(k.dataset.f)); });
    show(cfg.start || keys[0].dataset.f);
  };

  W.diagram = (el, cfg) => {
    const steps = cfg.steps, comps = cfg.comps;
    const tb = document.createElement('div'); tb.className = 'toolbar';
    tb.innerHTML = '<button type="button" class="btn jp">← Back</button><button type="button" class="btn primary jn">Next step →</button><div class="dots" aria-label="Steps"></div>';
    const panel = document.createElement('div'); panel.className = 'j-panel'; panel.setAttribute('aria-live', 'polite');
    panel.innerHTML = '<span class="stepno"></span><h3></h3><p></p><pre hidden></pre>';
    el.append(tb, panel);
    const svg = el.querySelector('svg');
    const mOff = svg.querySelector('marker.mk-off').id, mOn = svg.querySelector('marker.mk-on').id;
    const cmps = svg.querySelectorAll('.cmp'), arrs = svg.querySelectorAll('.arr');
    const dots = tb.querySelector('.dots'), prev = tb.querySelector('.jp'), next = tb.querySelector('.jn');
    const no = panel.querySelector('.stepno'), h = panel.querySelector('h3'), p = panel.querySelector('p'), pre = panel.querySelector('pre');
    let j = 0;
    steps.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = i + 1; b.setAttribute('aria-label', `Step ${i + 1}: ${s.t}`); b.onclick = () => { j = i; show(); }; dots.appendChild(b); });
    const clearSel = () => cmps.forEach(e => e.classList.remove('sel'));
    function show(){
      const s = steps[j]; clearSel();
      cmps.forEach(e => e.classList.toggle('on', s.on.includes(e.dataset.c)));
      arrs.forEach(e => { const on = s.a.includes(e.dataset.a); e.classList.toggle('on', on); e.setAttribute('marker-end', `url(#${on ? mOn : mOff})`); });
      no.textContent = `Step ${j + 1} of ${steps.length}`; h.textContent = s.t; p.textContent = s.b;
      pre.hidden = !s.cmd; pre.textContent = s.cmd || '';
      [...dots.children].forEach((d, i) => { if (i === j) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current'); d.classList.toggle('done', i < j); });
      prev.disabled = j === 0; next.textContent = j === steps.length - 1 ? 'Start over' : 'Next step →';
    }
    next.onclick = () => { j = j === steps.length - 1 ? 0 : j + 1; show(); };
    prev.onclick = () => { if (j > 0) { j--; show(); } };
    const showComp = e => { const [name, text] = comps[e.dataset.c]; clearSel(); e.classList.add('sel'); no.textContent = 'Component'; h.textContent = name; p.textContent = text; pre.hidden = true; };
    cmps.forEach(e => {
      e.addEventListener('click', () => showComp(e));
      e.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); showComp(e); } });
    });
    show();
  };

  W.reconcile = (el) => {
    el.insertAdjacentHTML('beforeend', `
      <div class="sim-top">
        <div class="spec-card"><span class="label">You write · spec</span>
          <pre><span class="k">kind:</span> Deployment
<span class="k">metadata.name:</span> web
<span class="k">spec.replicas:</span> <span class="v r-spec">3</span></pre>
          <div class="toolbar"><div class="stepper" role="group" aria-label="Desired replicas"><button type="button" class="r-down" aria-label="One fewer replica">−</button><output class="r-out" aria-live="polite">3</output><button type="button" class="r-up" aria-label="One more replica">+</button></div><span class="note">kubectl scale … --replicas</span></div>
        </div>
        <div class="spec-card"><span class="label">Kubernetes writes · status</span>
          <pre><span class="k">status.replicas:</span> <span class="vd r-st">3</span>
<span class="k">status.readyReplicas:</span> <span class="vd r-ready">3</span></pre>
          <span class="state-pill ok r-pill" aria-live="polite">Converged</span>
        </div>
      </div>
      <div class="toolbar">
        <button type="button" class="btn warn r-kill">Delete a random pod</button>
        <button type="button" class="btn r-pw" data-n="k8s-1" aria-pressed="false">Power off VM1</button>
        <button type="button" class="btn r-pw" data-n="k8s-2" aria-pressed="false">Power off VM2</button>
        <span class="sep" aria-hidden="true"></span>
        <button type="button" class="btn r-pause" aria-pressed="false">Pause loop</button>
        <button type="button" class="btn r-step" disabled>Run one pass</button>
        <button type="button" class="btn r-reset">Reset</button>
      </div>
      <div class="tray"><span class="label">Waiting for the scheduler</span><span class="note r-empty">no unscheduled pods</span></div>
      <div class="nodes">
        <div class="node" data-n="k8s-1"><header><h3>VM1 · k8s-1</h3><span class="ns">Ready</span></header><span class="role">Control plane + workloads</span><div class="podgrid"></div></div>
        <div class="node" data-n="k8s-2"><header><h3>VM2 · k8s-2</h3><span class="ns">Ready</span></header><span class="role">Worker</span><div class="podgrid"></div></div>
      </div>
      <div class="log" role="log" aria-label="Controller log"></div>
      <p class="note">Sped up for the lesson. A real cluster waits about 5 minutes before it gives up on pods from a dead node, so a short network hiccup doesn’t cause a stampede of replacements.</p>`);
    const q = s => el.querySelector(s);
    const NODES = ['k8s-1', 'k8s-2'];
    const sim = { desired:3, pods:[], up:{}, paused:false, t:0 };
    const rnd = () => Math.random().toString(36).slice(2, 7);
    const mk = (node, phase) => ({ id:'web-7c9f4-' + rnd(), node, phase });
    const logEl = q('.log');
    const log = (who, msg, cls) => {
      const d = document.createElement('div');
      d.innerHTML = `<span class="t">t=${String(sim.t).padStart(3, '0')}</span> <span class="${cls || 'who'}">[${esc(who)}]</span> ${esc(msg)}`;
      logEl.prepend(d); while (logEl.children.length > 40) logEl.lastChild.remove();
    };
    const cpUp = () => sim.up['k8s-1'];
    const active = () => sim.pods.filter(p => p.phase !== 'Terminating' && p.phase !== 'Unknown');
    function reset(){
      sim.desired = 3; sim.up = {'k8s-1':true, 'k8s-2':true}; sim.t = 0;
      sim.pods = [mk('k8s-1', 'Running'), mk('k8s-2', 'Running'), mk('k8s-2', 'Running')];
      logEl.innerHTML = '';
      log('you', 'kubectl apply -f deploy.yaml  (replicas: 3)');
      log('replicaset-controller', 'desired 3, actual 3: nothing to do');
      render();
    }
    function pass(){
      sim.t++;
      const gone = sim.pods.filter(p => p.phase === 'Terminating');
      if (gone.length) { sim.pods = sim.pods.filter(p => p.phase !== 'Terminating'); gone.forEach(p => log('kubelet ' + p.node, `stopped ${p.id}`)); }
      for (const n of NODES) {
        if (sim.up[n]) continue;
        const lost = sim.pods.filter(p => p.node === n && p.phase !== 'Unknown');
        if (lost.length) { lost.forEach(p => p.phase = 'Unknown'); log('node-controller', `${n} NotReady: ${lost.length} pod(s) now Unknown`, 'warn'); }
        else if (cpUp()) {
          const unk = sim.pods.filter(p => p.node === n && p.phase === 'Unknown');
          if (unk.length) { sim.pods = sim.pods.filter(p => !(p.node === n && p.phase === 'Unknown')); log('node-controller', `evicted ${unk.length} pod(s) from ${n}`, 'warn'); }
        }
      }
      for (const p of sim.pods) {
        if (!p.node || !sim.up[p.node]) continue;
        if (p.phase === 'ContainerCreating') { p.phase = 'Running'; log('kubelet ' + p.node, `${p.id} Running, readiness probe passed`); }
        else if (p.phase === 'Pending') { p.phase = 'ContainerCreating'; log('kubelet ' + p.node, `pulling image, starting ${p.id}`); }
      }
      if (!cpUp()) { log('control plane', 'unreachable: no scheduling, no reconciling. Running pods keep serving.', 'warn'); render(); return; }
      for (const p of sim.pods.filter(p => !p.node)) {
        const ready = NODES.filter(n => sim.up[n]);
        if (!ready.length) { log('scheduler', `0/2 nodes available for ${p.id}`, 'warn'); continue; }
        const load = n => sim.pods.filter(x => x.node === n && x.phase !== 'Unknown').length;
        const pick = ready.sort((a, b) => load(a) - load(b))[0];
        p.node = pick; log('scheduler', `bound ${p.id} → ${pick}`);
      }
      const act = active();
      if (act.length < sim.desired) {
        for (let i = 0; i < sim.desired - act.length; i++) { const p = mk(null, 'Pending'); sim.pods.push(p); log('replicaset-controller', `desired ${sim.desired}, actual ${act.length + i}: created ${p.id}`); }
      } else if (act.length > sim.desired) {
        act.slice(sim.desired - act.length).forEach(p => { p.phase = 'Terminating'; log('replicaset-controller', `desired ${sim.desired}, actual ${act.length}: deleting ${p.id}`); });
      }
      render();
    }
    const chip = p => `<div class="pod ${p.phase}"><b>${p.id.slice(-11)}</b><span class="ph">${p.phase}</span></div>`;
    function render(){
      q('.r-out').textContent = sim.desired; q('.r-spec').textContent = sim.desired;
      const running = sim.pods.filter(p => p.phase === 'Running').length;
      q('.r-st').textContent = active().length; q('.r-ready').textContent = running;
      const pill = q('.r-pill');
      if (!cpUp()) { pill.className = 'state-pill stuck r-pill'; pill.textContent = 'Control plane down: frozen'; }
      else if (running === sim.desired && active().length === sim.desired) { pill.className = 'state-pill ok r-pill'; pill.textContent = 'Converged'; }
      else { pill.className = 'state-pill drift r-pill'; pill.textContent = `Drift: ${running} ready of ${sim.desired}`; }
      const un = sim.pods.filter(p => !p.node), tray = q('.tray');
      tray.querySelectorAll('.pod').forEach(e => e.remove());
      q('.r-empty').hidden = un.length > 0;
      tray.insertAdjacentHTML('beforeend', un.map(chip).join(''));
      el.querySelectorAll('.node').forEach(nd => {
        const n = nd.dataset.n;
        nd.querySelector('.podgrid').innerHTML = sim.pods.filter(p => p.node === n).map(chip).join('') || '<span class="note">no pods</span>';
        nd.classList.toggle('down', !sim.up[n]);
        nd.querySelector('.ns').textContent = sim.up[n] ? 'Ready' : 'Powered off';
      });
      el.querySelectorAll('.r-pw').forEach(b => { const n = b.dataset.n, vm = n === 'k8s-1' ? 'VM1' : 'VM2'; b.textContent = sim.up[n] ? `Power off ${vm}` : `Power on ${vm}`; b.setAttribute('aria-pressed', String(!sim.up[n])); });
    }
    q('.r-up').onclick = () => { if (sim.desired < 8) { sim.desired++; log('you', `kubectl scale deploy web --replicas=${sim.desired}`); render(); } };
    q('.r-down').onclick = () => { if (sim.desired > 0) { sim.desired--; log('you', `kubectl scale deploy web --replicas=${sim.desired}`); render(); } };
    q('.r-kill').onclick = () => {
      const c = sim.pods.filter(p => p.phase === 'Running' && sim.up[p.node]);
      if (!c.length) { log('you', 'no running pod to delete', 'warn'); return; }
      const p = c[Math.floor(Math.random() * c.length)];
      sim.pods = sim.pods.filter(x => x !== p); log('you', `kubectl delete pod ${p.id}`); render();
    };
    el.querySelectorAll('.r-pw').forEach(b => b.onclick = () => {
      const n = b.dataset.n; sim.up[n] = !sim.up[n];
      if (sim.up[n]) { sim.pods.filter(p => p.node === n && p.phase === 'Unknown').forEach(p => p.phase = 'Running'); log('you', `powered on ${n}`); }
      else log('you', `powered off ${n}`, 'warn');
      render();
    });
    q('.r-pause').onclick = () => {
      sim.paused = !sim.paused; const b = q('.r-pause');
      b.setAttribute('aria-pressed', String(sim.paused)); b.textContent = sim.paused ? 'Resume loop' : 'Pause loop';
      q('.r-step').disabled = !sim.paused;
    };
    q('.r-step').onclick = pass;
    q('.r-reset').onclick = reset;
    const timer = setInterval(() => { if (!sim.paused && !document.hidden) pass(); }, 1200);
    reset();
    return () => clearInterval(timer);
  };

  W.nsviews = (el, cfg) => {
    let v = 0;
    el.insertAdjacentHTML('beforeend', `
      <div class="toolbar"><div class="seg" role="group" aria-label="Point of view">${cfg.views.map((t, i) => `<button type="button" data-v="${i}">${esc(t)}</button>`).join('')}</div></div>
      <div class="ns-grid">
        <div class="proc" aria-label="Process list"></div>
        <div class="tablewrap"><table class="ns"><thead><tr><th>Namespace</th><th>Isolates</th><th>What you see</th></tr></thead><tbody></tbody></table></div>
      </div>
      <p class="note ns-note"></p>`);
    const proc = el.querySelector('.proc'), tb = el.querySelector('tbody'), note = el.querySelector('.ns-note');
    function render(){
      el.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === v)));
      proc.innerHTML = '<div class="row hd"><span>PID</span><span>COMMAND</span></div>' + cfg.procs[v].map(r => `<div class="row${r[2] ? ' app' : ''}"><span>${esc(r[0])}</span><span>${esc(r[1])}</span></div>`).join('');
      tb.innerHTML = cfg.rows.map(r => `<tr><td>${esc(r.ns)}</td><td>${esc(r.iso)}</td><td class="${r.shared ? 'shared' : ''}">${esc(r.v[r.shared ? 0 : v])}</td></tr>`).join('');
      note.textContent = cfg.notes[v];
    }
    el.querySelectorAll('.seg button').forEach(b => b.onclick = () => { v = Number(b.dataset.v); render(); });
    render();
  };

  W.cgroup = (el) => {
    const id = uid();
    el.insertAdjacentHTML('beforeend', `
      <div class="sim-top">
        <div class="spec-card"><span class="label">Memory · not compressible</span>
          <label class="sl" for="${id}ml"><span>Limit <b class="ml-v"></b></span></label><input type="range" id="${id}ml" class="ml" min="32" max="512" step="32" value="128">
          <label class="sl" for="${id}mn"><span>The app needs <b class="mn-v"></b></span></label><input type="range" id="${id}mn" class="mn" min="16" max="512" step="16" value="96">
          <div class="meter" aria-hidden="true"><div class="fill mf"></div><div class="lim mlim"></div></div>
          <div class="meter-scale" aria-hidden="true"><span>0</span><span>288 MiB</span><span>576 MiB</span></div>
          <span class="state-pill mp" aria-live="polite"></span><p class="note mtx"></p>
          <pre class="mfl"></pre>
        </div>
        <div class="spec-card"><span class="label">CPU · compressible</span>
          <label class="sl" for="${id}cl"><span>Limit <b class="cl-v"></b></span></label><input type="range" id="${id}cl" class="cl" min="0.25" max="2" step="0.25" value="0.5">
          <label class="sl" for="${id}cn"><span>The app wants <b class="cn-v"></b></span></label><input type="range" id="${id}cn" class="cn" min="0.25" max="2" step="0.25" value="1">
          <div class="meter" aria-hidden="true"><div class="ghost cg"></div><div class="fill cf"></div><div class="lim clim"></div></div>
          <div class="meter-scale" aria-hidden="true"><span>0</span><span>1.125 cores</span><span>2.25</span></div>
          <span class="state-pill cp" aria-live="polite"></span><p class="note ctx"></p>
          <pre class="cfl"></pre>
        </div>
      </div>`);
    const q = s => el.querySelector(s);
    const MS = 576, CS = 2.25;
    const cores = c => (c === 1 ? '1 core' : `${c} cores`);
    const mcpu = c => `${Math.round(c * 1000)}m`;
    function render(){
      const ml = +q('.ml').value, mn = +q('.mn').value, cl = +q('.cl').value, cn = +q('.cn').value;
      q('.ml-v').textContent = `${ml} MiB`; q('.mn-v').textContent = `${mn} MiB`;
      q('.cl-v').textContent = cores(cl); q('.cn-v').textContent = cores(cn);
      const killed = mn > ml, mf = q('.mf');
      mf.style.width = `${mn / MS * 100}%`; mf.classList.toggle('bad', killed); q('.mlim').style.left = `${ml / MS * 100}%`;
      const mp = q('.mp'); mp.className = 'state-pill mp ' + (killed ? 'stuck' : 'ok'); mp.textContent = killed ? 'OOMKilled · exit code 137' : 'Running';
      q('.mtx').textContent = killed
        ? `It needs ${mn} MiB but may use ${ml} MiB. The kernel can’t take memory back, so the OOM killer ends the process (exit code 137 = 128 + signal 9). It restarts and dies again; Kubernetes shows this as OOMKilled, then CrashLoopBackOff.`
        : `Uses ${mn} of ${ml} MiB. Fine, as long as the app never needs more than the limit, not even for a moment.`;
      q('.mfl').textContent = `docker run --memory ${ml}m …\nresources.limits.memory: ${ml}Mi`;
      const throttled = cn > cl, gets = Math.min(cn, cl);
      q('.cf').style.width = `${gets / CS * 100}%`; q('.cg').style.width = `${cn / CS * 100}%`; q('.cg').hidden = !throttled; q('.clim').style.left = `${cl / CS * 100}%`;
      const cp = q('.cp'); cp.className = 'state-pill cp ' + (throttled ? 'drift' : 'ok');
      cp.textContent = throttled ? `Running · throttled ${Math.round((1 - cl / cn) * 100)}%` : 'Running';
      q('.ctx').textContent = throttled
        ? `It wants ${cores(cn)} but gets ${cores(cl)}. Nothing crashes: the kernel hands out fewer time slices, so work takes about ${(cn / cl).toFixed(1).replace('.0', '')}× longer. Slow responses, not restarts.`
        : `Gets the ${cores(cn)} it wants. The rest of the limit is unused headroom.`;
      q('.cfl').textContent = `docker run --cpus ${cl} …\nresources.limits.cpu: ${mcpu(cl)}`;
    }
    el.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('input', render));
    render();
  };

  W.layers = (el, cfg) => {
    let order = cfg.start, last = null;
    el.insertAdjacentHTML('beforeend', `
      <div class="toolbar"><span class="label">Dockerfile order</span><div class="seg" role="group" aria-label="Dockerfile order">${Object.entries(cfg.orders).map(([k, o]) => `<button type="button" data-o="${k}">${esc(o.label)}</button>`).join('')}</div></div>
      <div class="toolbar"><span class="label">Change, then rebuild</span>${cfg.changes.map(c => `<button type="button" class="btn" data-c="${c.id}" aria-pressed="false">${esc(c.label)}</button>`).join('')}</div>
      <div class="layers" aria-live="polite"></div>
      <div class="total"></div>`);
    const list = el.querySelector('.layers'), total = el.querySelector('.total');
    const cost = (o, ch) => { const L = cfg.orders[o].layers, f = ch ? L.findIndex(x => x.dep && x.dep.includes(ch)) : -1; return f < 0 ? 0 : L.slice(f).reduce((s, x) => s + x.t, 0); };
    const fmt = s => `${s.toFixed(1)} s`;
    function render(){
      el.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.o === order)));
      el.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === last)));
      const L = cfg.orders[order].layers;
      const from = last ? L.findIndex(x => x.dep && x.dep.includes(last)) : -1;
      list.innerHTML = L.map((x, i) => {
        const st = from < 0 || i < from ? 'cached' : i === from ? 'cause' : 'rebuilt';
        const label = x.meta ? 'METADATA' : st === 'cached' ? 'CACHED' : st === 'cause' ? 'CHANGED' : 'REBUILT';
        const t = st === 'cached' || x.meta ? '—' : fmt(x.t);
        return `<div class="layer ${x.meta ? 'cached' : st}"><span class="cmd">${esc(x.cmd)}</span><span class="st">${label}</span><span class="tm">${t}</span></div>`;
      }).join('');
      if (!last) { total.innerHTML = `<span class="note">Nothing changed yet, so every layer comes from the cache. Pick a change above.</span>`; return; }
      const other = Object.keys(cfg.orders).find(k => k !== order);
      const chg = cfg.changes.find(c => c.id === last).label.toLowerCase();
      total.innerHTML = `<span>Rebuild time <b>${fmt(cost(order, last))}</b></span><span class="note">Same change with “${esc(cfg.orders[other].label)}”: ${fmt(cost(other, last))}. Change made: ${esc(chg)}.</span>`;
    }
    el.querySelectorAll('.seg button').forEach(b => b.onclick = () => { order = b.dataset.o; render(); });
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { last = b.dataset.c; render(); });
    render();
  };

  W.sizes = (el, cfg) => {
    const kinds = cfg.kinds;
    el.insertAdjacentHTML('beforeend', `<div class="sizes">${cfg.rows.map(r => {
      const tot = r.parts.reduce((s, p) => s + p.mb, 0);
      return `<div class="sizerow"><div class="top">${esc(r.label)}<span>≈ ${tot.toLocaleString('en-US')} MB</span></div><div class="bar" role="img" aria-label="${esc(r.label)}: ${r.parts.map(p => `${p.name} ${p.mb} MB`).join(', ')}">${r.parts.map(p => `<i class="k-${p.kind}" style="width:${p.mb / cfg.max * 100}%" title="${esc(p.name)}: ${p.mb} MB"></i>`).join('')}</div><span class="note">${r.parts.map(p => `${esc(p.name)} ${p.mb} MB`).join(' · ')}</span></div>`;
    }).join('')}</div><div class="legend">${Object.entries(kinds).map(([k, t]) => `<span><i class="k-${k}"></i>${esc(t)}</span>`).join('')}</div>`);
  };

  W.tags = (el) => {
    const s = { pushed:false, digest:false, k2:false };
    const A = 'sha256:3f9a…c21', B = 'sha256:b71e…09d';
    el.insertAdjacentHTML('beforeend', `
      <div class="toolbar">
        <button type="button" class="btn t-push">Push a rebuild as 1.4</button>
        <button type="button" class="btn t-k2">Start a pod on k8s-2</button>
        <button type="button" class="btn t-pin" aria-pressed="false">Reference by digest</button>
        <button type="button" class="btn t-reset">Reset</button>
      </div>
      <div class="sim-top">
        <div class="spec-card"><span class="label">Registry · ghcr.io/you/api</span><div class="t-reg" style="display:grid;gap:0.4rem"></div></div>
        <div class="spec-card"><span class="label">Deployment · image field</span><pre class="t-spec"></pre><span class="state-pill t-pill" aria-live="polite"></span></div>
      </div>
      <div class="nodes">
        <div class="spec-card"><span class="label">k8s-1 · pulled yesterday</span><pre class="t-n1"></pre></div>
        <div class="spec-card"><span class="label">k8s-2 · new pod today</span><pre class="t-n2"></pre></div>
      </div>
      <p class="note t-note"></p>`);
    const q = x => el.querySelector(x);
    const cls = d => d === A ? 'dg-a' : 'dg-b';
    function render(){
      const tagged = s.pushed ? B : A;
      q('.t-reg').innerHTML = [A].concat(s.pushed ? [B] : []).map(d => `<div class="reg-row"><span class="${cls(d)}">${d}</span>${d === tagged ? '<span class="tagchip">1.4</span>' : '<span class="note">no tag</span>'}</div>`).join('');
      q('.t-spec').textContent = s.digest ? `image: ghcr.io/you/api@${A}` : 'image: ghcr.io/you/api:1.4';
      q('.t-n1').innerHTML = `running <span class="dg-a">${A}</span>\n(cached, never re-pulled)`;
      const n2 = s.digest ? A : tagged;
      q('.t-n2').innerHTML = s.k2 ? `running <span class="${cls(n2)}">${n2}</span>\n(pulled ${s.digest ? 'by digest' : '“1.4” just now'})` : 'no pod yet';
      const split = s.k2 && n2 !== A;
      const pill = q('.t-pill'); pill.className = 'state-pill t-pill ' + (split ? 'stuck' : 'ok');
      pill.textContent = split ? 'Same tag, different code on two nodes' : 'Every node runs the same image';
      q('.t-note').textContent = split
        ? 'Nothing in Kubernetes looks wrong, yet the two pods run different builds. Bugs that appear “only sometimes” often start here. Turn on “Reference by digest” and start the pod again.'
        : s.digest ? 'A digest is the hash of the image content. It can never point at anything else, so every node runs exactly this build.' : 'A tag is a movable label. Push a rebuild, then start a pod on k8s-2.';
      q('.t-pin').setAttribute('aria-pressed', String(s.digest));
      q('.t-push').disabled = s.pushed;
    }
    q('.t-push').onclick = () => { s.pushed = true; render(); };
    q('.t-k2').onclick = () => { s.k2 = true; render(); };
    q('.t-pin').onclick = () => { s.digest = !s.digest; render(); };
    q('.t-reset').onclick = () => { s.pushed = false; s.digest = false; s.k2 = false; render(); };
    render();
  };

  W.sigterm = (el) => {
    const s = { form:'exec', handler:true };
    el.insertAdjacentHTML('beforeend', `
      <div class="toolbar"><span class="label">Dockerfile</span><div class="seg" role="group" aria-label="CMD form"><button type="button" data-f="exec">Exec form</button><button type="button" data-f="shell">Shell form</button></div></div>
      <div class="toolbar"><span class="label">App code</span><div class="seg" role="group" aria-label="SIGTERM handler"><button type="button" data-h="1">Handles SIGTERM</button><button type="button" data-h="0">No handler</button></div></div>
      <div class="sim-top">
        <div class="spec-card"><span class="label">Dockerfile</span><pre class="s-df"></pre></div>
        <div class="spec-card"><span class="label">server.js</span><pre class="s-js"></pre></div>
      </div>
      <div class="trackwrap"><div class="track" aria-hidden="true"><div class="base"></div><div class="span s-span"></div><div class="mk s-mk0" style="left:0%"></div><div class="mk s-mk1"></div>${[0, 5, 10, 15, 20, 25, 30].map(t => `<span class="tick" style="left:${t / 30 * 100}%">${t} s</span>`).join('')}</div></div>
      <ol class="events" aria-live="polite"></ol>
      <span class="state-pill s-pill"></span>`);
    const q = x => el.querySelector(x);
    function render(){
      el.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === s.form)));
      el.querySelectorAll('[data-h]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.h === '1') === s.handler)));
      q('.s-df').textContent = s.form === 'exec' ? 'CMD ["node", "server.js"]\n# node is PID 1' : 'CMD node server.js\n# /bin/sh -c "node server.js"\n# sh is PID 1, node is its child';
      q('.s-js').textContent = s.handler ? "process.on('SIGTERM', () => {\n  server.close(() => process.exit(0));\n});" : '// no SIGTERM handler\napp.listen(8080);';
      const good = s.form === 'exec' && s.handler;
      const end = good ? 2 : 30;
      q('.s-span').style.width = `${end / 30 * 100}%`; q('.s-span').classList.toggle('wait', !good);
      const mk = q('.s-mk1'); mk.style.left = `${end / 30 * 100}%`; mk.className = 'mk s-mk1 ' + (good ? 'ok' : 'kill');
      const ev = [['0.0 s', 'Pod marked Terminating. It is removed from the Service, so new requests stop arriving.', '']];
      if (s.form === 'shell') ev.push(['0.0 s', 'SIGTERM goes to /bin/sh, which is PID 1. The shell usually doesn’t pass it on, so your app never hears it.', 'bad']);
      else if (!s.handler) ev.push(['0.0 s', 'SIGTERM reaches node as PID 1. With no handler it is ignored: the kernel gives PID 1 no default “exit on SIGTERM”.', 'bad']);
      else ev.push(['0.0 s', 'SIGTERM reaches node. The handler stops accepting connections and lets in-flight requests finish.', '']);
      if (good) ev.push(['2.0 s', 'Last request answered. The process exits with code 0. The pod is gone and the rollout moves on.', 'good']);
      else ev.push(['30.0 s', 'Grace period over (terminationGracePeriodSeconds, default 30). SIGKILL ends everything. Exit code 137; any request still running is cut off.', 'bad']);
      q('.events').innerHTML = ev.map(e => `<li class="${e[2]}"><span class="t">${e[0]}</span><span>${esc(e[1])}</span></li>`).join('');
      const pill = q('.s-pill'); pill.className = 'state-pill s-pill ' + (good ? 'ok' : 'stuck');
      pill.textContent = good ? 'Clean shutdown in 2 s' : 'Killed after 30 s: every rolling update waits 30 s per pod';
    }
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { s.form = b.dataset.f; render(); });
    el.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { s.handler = b.dataset.h === '1'; render(); });
    render();
  };

  W.skew = (el) => {
    const VERS = [33, 34, 35, 36, 37];
    const COMPS = [['api', 'API server'], ['kubeadm', 'kubeadm'], ['kubelet', 'kubelet on k8s-2'], ['kubectl', 'kubectl on your laptop']];
    const SCEN = [
      {t:'Course setup', v:{api:36, kubeadm:36, kubelet:36, kubectl:36}},
      {t:'apt upgrade from the v1.37 repo', v:{api:36, kubeadm:37, kubelet:37, kubectl:37}},
      {t:'Halfway through an upgrade', v:{api:37, kubeadm:37, kubelet:36, kubectl:37}},
      {t:'Old kubectl on the laptop', v:{api:36, kubeadm:36, kubelet:36, kubectl:34}}
    ];
    const s = Object.assign({}, SCEN[0].v), id = uid();
    el.insertAdjacentHTML('beforeend', `
      <div class="toolbar"><span class="label">Scenario</span>${SCEN.map((x, i) => `<button type="button" class="btn" data-s="${i}">${esc(x.t)}</button>`).join('')}</div>
      <div class="envgrid">${COMPS.map(([k, t]) => `<label class="envf" for="${id}${k}"><span>${esc(t)}</span><select id="${id}${k}" data-k="${k}">${VERS.map(v => `<option value="${v}">1.${v}</option>`).join('')}</select></label>`).join('')}</div>
      <div class="tablewrap"><table class="ns"><thead><tr><th>Component</th><th>Rule</th><th>Verdict</th></tr></thead><tbody class="sk-body"></tbody></table></div>
      <span class="state-pill sk-pill" aria-live="polite"></span>`);
    const v = k => '1.' + s[k];
    function render(){
      el.querySelectorAll('select').forEach(x => x.value = s[x.dataset.k]);
      const rows = [];
      const kl = s.kubelet <= s.api && s.kubelet >= s.api - 3;
      rows.push(['kubelet', 'Same as the API server or up to 3 minor versions older, never newer', kl, kl ? `${v('kubelet')} with API server ${v('api')}: fine` : s.kubelet > s.api ? `${v('kubelet')} is newer than the API server ${v('api')}. The node may use APIs the server doesn’t have.` : `${v('kubelet')} is more than 3 versions behind ${v('api')}.`]);
      const kc = Math.abs(s.kubectl - s.api) <= 1;
      rows.push(['kubectl', 'Within one minor version of the API server, older or newer', kc, kc ? `${v('kubectl')} with ${v('api')}: fine` : `${v('kubectl')} is ${Math.abs(s.kubectl - s.api)} versions away from ${v('api')}. Some commands will misbehave; update kubectl on your laptop.`]);
      const ka = s.api === s.kubeadm || s.api === s.kubeadm - 1;
      rows.push(['kubeadm', 'Manages a control plane of its own version or one older', ka, ka ? (s.kubeadm > s.api ? `${v('kubeadm')} can upgrade ${v('api')} to ${v('kubeadm')}: this is how upgrades start.` : `${v('kubeadm')} matches ${v('api')}: fine`) : `${v('kubeadm')} can’t manage a ${v('api')} control plane.`]);
      el.querySelector('.sk-body').innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${esc(r[1])}</td><td class="${r[2] ? 'shared' : 'badc'}">${esc(r[3])}</td></tr>`).join('');
      const ok = rows.every(r => r[2]), pill = el.querySelector('.sk-pill');
      pill.className = 'state-pill sk-pill ' + (ok ? 'ok' : 'stuck'); pill.textContent = ok ? 'Supported combination' : 'Unsupported combination';
    }
    el.querySelectorAll('select').forEach(x => x.addEventListener('change', () => { s[x.dataset.k] = Number(x.value); render(); }));
    el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { Object.assign(s, SCEN[Number(b.dataset.s)].v); render(); });
    render();
  };

  W.taint = (el) => {
    const ALLOC = 2000, POD = 250, SYS = {'k8s-1':850, 'k8s-2':100}, NODES = ['k8s-1', 'k8s-2'];
    let tainted = true, n = 4;
    el.insertAdjacentHTML('beforeend', `
      <div class="toolbar">
        <button type="button" class="btn tt-taint" aria-pressed="true"></button>
        <span class="sep" aria-hidden="true"></span>
        <span class="label">Replicas</span>
        <div class="stepper" role="group" aria-label="Replicas"><button type="button" class="tt-down" aria-label="One fewer replica">−</button><output class="tt-out" aria-live="polite"></output><button type="button" class="tt-up" aria-label="One more replica">+</button></div>
        <span class="note">each pod requests 250m CPU</span>
      </div>
      <div class="tray"><span class="label">Pending</span><span class="note tt-none">no pending pods</span></div>
      <div class="nodes">${NODES.map(nd => `<div class="node" data-n="${nd}"><header><h3>${nd === 'k8s-1' ? 'VM1 · k8s-1' : 'VM2 · k8s-2'}</h3><span class="ns tt-tag"></span></header>
        <div class="meter" aria-hidden="true"><div class="fill sysf"></div><div class="fill appf"></div></div>
        <span class="note tt-num"></span><div class="podgrid"></div></div>`).join('')}</div>
      <div class="legend"><span><i class="k-base"></i>Requested by system pods (approximate)</span><span><i class="k-deps"></i>Requested by your app</span></div>`);
    const q = x => el.querySelector(x);
    function render(){
      const used = Object.assign({}, SYS), place = {'k8s-1':0, 'k8s-2':0}; let pending = 0;
      for (let i = 0; i < n; i++) {
        const c = NODES.filter(nd => !(tainted && nd === 'k8s-1') && used[nd] + POD <= ALLOC).sort((a, b) => used[a] - used[b]);
        if (!c.length) { pending++; continue; }
        used[c[0]] += POD; place[c[0]]++;
      }
      q('.tt-out').textContent = n;
      const tb = q('.tt-taint'); tb.setAttribute('aria-pressed', String(tainted)); tb.textContent = tainted ? 'Remove the control-plane taint' : 'Put the taint back';
      el.querySelectorAll('.node').forEach(nd => {
        const k = nd.dataset.n, app = place[k] * POD;
        nd.querySelector('.sysf').style.cssText = `width:${SYS[k] / ALLOC * 100}%; background:var(--k8-dim)`;
        nd.querySelector('.appf').style.cssText = `left:${SYS[k] / ALLOC * 100}%; width:${app / ALLOC * 100}%; background:var(--accent)`;
        nd.querySelector('.tt-num').textContent = `${SYS[k] + app}m of ${ALLOC}m CPU requested`;
        const tag = nd.querySelector('.tt-tag'); const t = k === 'k8s-1' && tainted; tag.textContent = t ? 'NoSchedule taint' : 'accepts app pods'; tag.style.cssText = t ? 'background:var(--hot-soft);color:var(--hot)' : '';
        nd.querySelector('.podgrid').innerHTML = Array.from({length:place[k]}, (_, i) => `<div class="pod Running"><b>hello-${k.slice(-1)}${i + 1}</b><span class="ph">250m</span></div>`).join('') || '<span class="note">no app pods</span>';
      });
      const tray = q('.tray'); tray.querySelectorAll('.pod').forEach(e => e.remove());
      q('.tt-none').hidden = pending > 0;
      tray.insertAdjacentHTML('beforeend', Array.from({length:pending}, (_, i) => `<div class="pod Pending"><b>hello-p${i + 1}</b><span class="ph">Insufficient cpu</span></div>`).join(''));
    }
    q('.tt-taint').onclick = () => { tainted = !tainted; render(); };
    q('.tt-up').onclick = () => { if (n < 12) { n++; render(); } };
    q('.tt-down').onclick = () => { if (n > 1) { n--; render(); } };
    render();
  };

  W.env = (el, cfg) => {
    const id = uid(), full = !!cfg.full;
    const form = `<div class="envgrid">${ENV_FIELDS.map(f => `<label class="envf" for="${id}${f.k}"><span>${esc(f.label)}</span><input id="${id}${f.k}" data-k="${f.k}" type="text" autocomplete="off" spellcheck="false" placeholder="${esc(f.ph)}"><small class="envmsg"></small></label>`).join('')}</div>`;
    if (full) el.insertAdjacentHTML('beforeend', form + '<div class="envout" aria-live="polite"></div>');
    else el.insertAdjacentHTML('beforeend', `<details class="envbox"><summary><span class="label">Your lab values</span><span class="envcount note"></span></summary>${form}<p class="note">Saved in this browser and filled into every command below. Lesson 2.1 explains each one.</p></details>`);
    const inputs = [...el.querySelectorAll('input[data-k]')];
    const filled = () => ENV_FIELDS.filter(f => validField(f, envGet(f.k))).length;
    function mark(){
      inputs.forEach(inp => {
        const f = ENV_FIELDS.find(x => x.k === inp.dataset.k), v = inp.value.trim(), ok = validField(f, v);
        inp.classList.toggle('bad', ok === false);
        inp.setAttribute('aria-invalid', String(ok === false));
        inp.parentElement.querySelector('.envmsg').textContent = ok === false ? (f.kind === 'ip' ? 'Use an IPv4 address like ' + f.ph : 'Use a domain like example.com') : '';
      });
      const c = el.querySelector('.envcount');
      if (c) c.textContent = filled() === ENV_FIELDS.length ? 'all 6 filled' : `${filled()} of 6 filled · placeholders stay highlighted until you fill them`;
      if (full) renderOut();
    }
    function renderOut(){
      const show = k => { const v = envGet(k); return v ? esc(v) : `<mark class="lab-ph">&lt;${k}&gt;</mark>`; };
      const D = show('DOMAIN');
      const pr = [envGet('K1_PRIV'), envGet('K2_PRIV')], pub = [envGet('K1_PUB'), envGet('K2_PUB')];
      const checks = [];
      const allValid = filled() === ENV_FIELDS.length;
      checks.push([allValid ? 'ok' : 'todo', allValid ? 'All six values look valid.' : 'Fill in all six values.']);
      if (pr.every(Boolean)) {
        checks.push([pr.every(isPrivate) ? 'ok' : 'bad', pr.every(isPrivate) ? 'Private IPs are in a private range.' : 'A “private” IP isn’t in 10.0.0.0/8, 172.16.0.0/12 or 192.168.0.0/16. Check the provider’s private network page.']);
        const podClash = pr.some(ip => inCidr(ip, '10.244.0.0', 16)), svcClash = pr.some(ip => inCidr(ip, '10.96.0.0', 12));
        checks.push([podClash || svcClash ? 'bad' : 'ok', podClash ? 'Your private network overlaps the pod range 10.244.0.0/16. Pick another podSubnet in Lesson 2.3.' : svcClash ? 'Your private network overlaps the service range 10.96.0.0/12. Pick another serviceSubnet in Lesson 2.3.' : 'No overlap with the pod range 10.244.0.0/16 or the service range 10.96.0.0/12.']);
        checks.push([pr[0] !== pr[1] ? 'ok' : 'bad', pr[0] !== pr[1] ? 'VM1 and VM2 have different private IPs.' : 'VM1 and VM2 have the same private IP.']);
      }
      if (pub.every(Boolean)) checks.push([pub.some(isPrivate) ? 'bad' : 'ok', pub.some(isPrivate) ? 'A public IP is in a private range. Use the address shown as public in your provider’s panel.' : 'Public IPs are public.']);
      el.querySelector('.envout').innerHTML = `
        <h3>DNS records to create</h3>
        <div class="tablewrap"><table class="ns"><thead><tr><th>Name</th><th>Type</th><th>Value</th><th>Used for</th></tr></thead><tbody>
          <tr><td>k8s-1.${D}</td><td>A</td><td>${show('K1_PUB')}</td><td>SSH to VM1</td></tr>
          <tr><td>k8s-2.${D}</td><td>A</td><td>${show('K2_PUB')}</td><td>SSH to VM2</td></tr>
          <tr><td>api.k8s.${D}</td><td>A</td><td>${show('K1_PUB')}</td><td>kubectl from your laptop</td></tr>
        </tbody></table></div>
        <p class="note">App names such as app.${D} come in Module 5.</p>
        <h3>/etc/hosts on both VMs</h3>
        <pre class="hostsblk">${show('K1_PRIV')}  k8s-1 k8s-1.${D} api.k8s.${D}
${show('K2_PRIV')}  k8s-2 k8s-2.${D}</pre>
        <h3>Cloud firewall, public interfaces</h3>
        <div class="tablewrap"><table class="ns"><thead><tr><th>Port</th><th>From</th><th>Why</th></tr></thead><tbody>
          <tr><td>22/tcp</td><td>${show('MY_IP')}</td><td>SSH</td></tr>
          <tr><td>6443/tcp</td><td>${show('MY_IP')}</td><td>Kubernetes API (kubectl)</td></tr>
          <tr><td>80, 443/tcp</td><td>anyone</td><td>Web traffic, from Module 5</td></tr>
          <tr><td>everything else</td><td>blocked</td><td>Private network stays fully open between the VMs</td></tr>
        </tbody></table></div>
        <h3>Checks</h3>
        <ul class="checks">${checks.map(c => `<li class="${c[0]}">${esc(c[1])}</li>`).join('')}</ul>`;
    }
    // Another env widget in the same lesson changed the values: show them here too.
    const sync = () => { inputs.forEach(inp => { if (document.activeElement !== inp) inp.value = ENV[inp.dataset.k] || ''; }); mark(); };
    inputs.forEach(inp => {
      inp.value = ENV[inp.dataset.k] || '';
      inp.addEventListener('input', () => { ENV[inp.dataset.k] = inp.value.trim(); saveEnv(); envChanged(); });
    });
    envHooks.push(sync);
    mark();
  };

  // Old JSON steps → shared lab markup; the engine then sets it up with Lab.init (copy buttons, ticks, values).
  W.lab = (el, cfg, ctx) => {
    let id = cfg.id || 'lab-steps', n = 1;
    while (ctx.root.querySelector('#' + CSS.escape(id))) id = (cfg.id || 'lab-steps') + '-' + (++n);
    const ol = document.createElement('ol');
    ol.className = 'lab-steps'; ol.id = id; ol.setAttribute('data-ticks', '');
    const wheres = [];
    (cfg.steps || []).forEach(s => {
      const li = document.createElement('li'); li.className = 'lab-step';
      const h = document.createElement('h3'); h.className = 'lab-t'; h.textContent = s.t; li.appendChild(h);
      if (s.where) { const w = document.createElement('p'); w.className = 'lab-where'; li.appendChild(w); wheres.push([w, s.where]); }
      const pre = document.createElement('pre'); pre.className = 'lab-cmd';
      const code = document.createElement('code'); code.textContent = s.c; pre.appendChild(code); li.appendChild(pre);
      if (s.l) { const p = document.createElement('p'); p.className = 'lab-look lab-note'; p.innerHTML = s.l; li.appendChild(p); }
      ol.appendChild(li);
    });
    el.appendChild(ol);
    const renderWhere = () => wheres.forEach(([w, src]) => { w.innerHTML = fillHTML(src); });
    renderWhere(); envHooks.push(renderWhere);
  };

  /* ================= Start ================= */
  function start(root){
    root = root || document.getElementById('lesson') || document;
    if (!envStore) loadEnv(); else ENV = envStore.get('values', {}) || {}; // another tab may have changed them
    envHooks = [];
    Course.onCleanup(() => { envHooks = []; });
    root.querySelectorAll('[data-widget]').forEach(el => {
      if (el.dataset.k8wReady) return;
      const type = el.dataset.widget, fn = W[type];
      el.dataset.k8wReady = '1';
      el.classList.add('k8w', 'k8w-' + type);
      try {
        if (!fn) throw new Error('unknown widget type "' + type + '"' + (type === 'quiz' ? ' (use the shared quiz)' : ''));
        const c = el.querySelector(':scope > script.cfg');
        const res = fn(el, c ? JSON.parse(c.textContent) : {}, { root });
        if (typeof res === 'function') Course.onCleanup(res);
      } catch (e) {
        console.error('widget', type, e);
        el.insertAdjacentHTML('beforeend', '<p class="k8w-fail">This interactive part failed to start. Reload the page to try again.</p>');
      }
    });
  }

  if (window.Lab) window.Lab.setValues(labValue);
  window.K8s = { start, fields: ENV_FIELDS, get: envGet, version: '1' };
})();
