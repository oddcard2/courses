/* Lesson I.2 (m01-l02): B-tree vs LSM-tree storage engines.
 * Widgets: tree height calculator (th), B+tree split simulator (sp), LSM simulator (ls), amplification explorer (amp).
 * All widget numbers are computed from the models described next to each widget; the recorded numbers in the
 * lesson body come from PostgreSQL 16.16, MySQL 8.4.13 and Cassandra 5.0.9 runs on 2026-12-19 (see the lab). */
(function () {
  const { $, css, fmt, svgEl, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(t).replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  /* Small deterministic random generator, so "random" runs are repeatable. */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function bytes(n) {
    if (n >= 1024 * 1024 * 1024) return (n / 1024 / 1024 / 1024).toFixed(1) + " GB";
    if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(n >= 100 * 1024 * 1024 ? 0 : 1) + " MB";
    if (n >= 1024) return Math.round(n / 1024) + " KB";
    return n + " B";
  }
  function kpi(k, v, s) {
    return '<div class="kpi"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }

  /* ---------------------------------------------------------------- tree height (th) */
  const TH = { rowsExp: 9, row: 200, key: 8, page: 16384 };
  function treeModel(N, key, row, page) {
    const usable = Math.floor(page * 0.9);
    const fan = Math.floor(usable / (key + 8));
    const leafCap = Math.max(1, Math.floor(usable / (row + 8)));
    const bp = [Math.ceil(N / leafCap)];
    while (bp[bp.length - 1] > 1) bp.push(Math.ceil(bp[bp.length - 1] / fan));
    bp.reverse(); // root first
    const bCap = Math.max(1, Math.floor(usable / (row + 16)));
    const b = [];
    let above = 0, width = 1;
    while (true) {
      const remaining = N - above * bCap;
      if (width * bCap >= remaining) { b.push(Math.max(1, Math.ceil(remaining / bCap))); break; }
      b.push(width); above += width; width *= (bCap + 1);
    }
    const bpCache = bp.slice(0, -1).reduce((a, x) => a + x, 0) * page;
    const bCache = b.slice(0, -1).reduce((a, x) => a + x, 0) * page;
    return { fan, leafCap, bp, bCap, b, bpCache, bCache };
  }
  function renderTH() {
    const N = Math.round(Math.pow(10, TH.rowsExp));
    $("#thRowsO").textContent = N >= 1e9 ? (N / 1e9).toFixed(N % 1e9 ? 1 : 0) + " billion" : N >= 1e6 ? (N / 1e6).toFixed(N % 1e6 ? 1 : 0) + " million" : fmt(N);
    $("#thRowO").textContent = TH.row + " B";
    const m = treeModel(N, TH.key, TH.row, TH.page);
    const svg = $("#thSvg");
    svg.replaceChildren();
    const H = 2 * 34 + (m.bp.length + m.b.length) * 24 + 8;
    svg.setAttribute("viewBox", "0 0 420 " + H);
    const ink = css("--ink"), muted = css("--muted"), line = css("--line");
    const acc = css("--accent"), accSoft = css("--accent-soft"), hot = css("--hot"), hotSoft = css("--hot-soft");
    const maxLog = Math.log10(Math.max(...m.bp, ...m.b) + 1);
    function col(top, title, levels, fill, stroke) {
      const x = 4;
      svgEl("text", { x, y: top + 16, style: "fill:" + ink + ";font-size:13px;font-weight:700;font-family:var(--font-body)" }, svg).textContent = title + ": " + levels.length + " levels";
      levels.forEach((p, i) => {
        const y = top + 26 + i * 24;
        const w = 24 + 150 * Math.log10(p + 1) / maxLog;
        svgEl("rect", { x, y, width: w, height: 18, rx: 4, fill, stroke }, svg);
        const t = svgEl("text", { x: x + w + 8, y: y + 13, style: "fill:" + muted + ";font-size:11px" }, svg);
        t.textContent = (i === 0 ? "root" : i === levels.length - 1 ? "bottom" : "level " + i) + ": " + fmt(p) + (p === 1 ? " page" : " pages");
      });
    }
    col(0, "B+tree", m.bp, accSoft, acc);
    const top2 = 34 + m.bp.length * 24;
    svgEl("line", { x1: 4, y1: top2 + 2, x2: 416, y2: top2 + 2, stroke: line }, svg);
    col(top2 + 4, "B-tree", m.b, hotSoft, hot);
    $("#thOut").innerHTML =
      kpi("B+tree height", m.bp.length, "fanout " + fmt(m.fan) + " · " + fmt(m.leafCap) + " rows per leaf") +
      kpi("B-tree height", m.b.length, fmt(m.bCap) + " rows per node, rows and keys together") +
      kpi("Cache to keep lookups at one read", bytes(m.bpCache) + " vs " + bytes(m.bCache), "B+tree vs B-tree: every level above the bottom one") +
      kpi("Pages per point lookup, nothing cached", m.bp.length + " vs up to " + m.b.length, "a B-tree may stop early, a B+tree always reaches a leaf");
  }

  /* ---------------------------------------------------------------- split simulator (sp) */
  const SP = { order: 0, policy: 0, cap: 4, total: 40 };
  function spReset() {
    const keys = Array.from({ length: SP.total }, (_, i) => i + 1);
    if (SP.order === 1) {
      const r = rng(7);
      for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
    }
    SP.queue = keys; SP.pos = 0; SP.root = { leaf: true, keys: [], kids: [] };
    SP.splits = { leaf: 0, internal: 0 }; SP.flash = new Set(); SP.last = null; SP.lastMsg = "Empty tree: one leaf, which is also the root.";
    renderSP();
  }
  function spInsert(key) {
    const path = [];
    let n = SP.root;
    while (!n.leaf) {
      let i = 0; while (i < n.keys.length && key >= n.keys[i]) i++;
      path.push([n, i]); n = n.kids[i];
    }
    let pos = 0; while (pos < n.keys.length && n.keys[pos] < key) pos++;
    n.keys.splice(pos, 0, key);
    SP.flash = new Set([n]); SP.last = key;
    const atEdge = (node, p) => p === node.keys.length - 1 && path.every(([pn, pi]) => pi === pn.kids.length - 1);
    let msg = [];
    let node = n, insertedAt = pos;
    while (node.keys.length > SP.cap) {
      const edge = SP.policy === 1 && atEdge(node, insertedAt);
      let right, sep;
      if (node.leaf) {
        const cut = edge ? SP.cap : Math.floor(node.keys.length / 2);
        right = { leaf: true, keys: node.keys.slice(cut), kids: [] };
        node.keys = node.keys.slice(0, cut);
        sep = right.keys[0];
        SP.splits.leaf++; msg.push(edge ? "leaf split at the right edge (left page kept full)" : "leaf split 50/50");
      } else {
        const mid = edge ? SP.cap : Math.floor(node.keys.length / 2);
        sep = node.keys[mid];
        right = { leaf: false, keys: node.keys.slice(mid + 1), kids: node.kids.slice(mid + 1) };
        node.keys = node.keys.slice(0, mid); node.kids = node.kids.slice(0, mid + 1);
        SP.splits.internal++; msg.push("internal page split");
      }
      SP.flash.add(node); SP.flash.add(right);
      if (!path.length) {
        SP.root = { leaf: false, keys: [sep], kids: [node, right] };
        SP.flash.add(SP.root); msg.push("root split: the tree grew a level");
        break;
      }
      const [parent, idx] = path.pop();
      parent.keys.splice(idx, 0, sep); parent.kids.splice(idx + 1, 0, right);
      node = parent; insertedAt = idx;
    }
    SP.lastMsg = "Inserted " + key + (msg.length ? ": " + msg.join(", ") + "." : " into a leaf with room.");
  }
  function spStep(n) {
    for (let i = 0; i < n && SP.pos < SP.queue.length; i++) spInsert(SP.queue[SP.pos++]);
    if (SP.pos >= SP.queue.length && n > 1) SP.lastMsg += " All " + SP.total + " keys inserted.";
    renderSP();
  }
  function renderSP() {
    const levels = [];
    (function walk(n, d) { (levels[d] = levels[d] || []).push(n); if (!n.leaf) n.kids.forEach(k => walk(k, d + 1)); })(SP.root, 0);
    const leaves = levels[levels.length - 1];
    const svg = $("#spSvg");
    svg.replaceChildren();
    const W = 760, leafH = 70, gapY = 26, nodeH = 24;
    const H = (levels.length - 1) * (nodeH + gapY) + leafH + 20;
    svg.setAttribute("viewBox", "0 0 " + W + " " + Math.max(H, 120));
    const ink = css("--ink"), muted = css("--muted"), line = css("--line"), surface = css("--sunk");
    const acc = css("--accent"), accSoft = css("--accent-soft"), hot = css("--hot"), hotSoft = css("--hot-soft");
    const slot = Math.min(56, (W - 20) / Math.max(1, leaves.length));
    const lw = Math.max(22, slot - 6);
    const pos = new Map();
    leaves.forEach((n, i) => pos.set(n, { x: 10 + i * slot + (slot - lw) / 2, w: lw }));
    for (let d = levels.length - 2; d >= 0; d--) {
      levels[d].forEach(n => {
        const a = pos.get(n.kids[0]), b = pos.get(n.kids[n.kids.length - 1]);
        const cx = (a.x + b.x + b.w) / 2, w = Math.max(30, 14 + n.keys.length * 22);
        pos.set(n, { x: cx - w / 2, w });
      });
    }
    const yOf = (d) => 10 + d * (nodeH + gapY);
    levels.forEach((lv, d) => lv.forEach(n => {
      if (n.leaf) return;
      const p = pos.get(n);
      n.kids.forEach(k => {
        const c = pos.get(k);
        svgEl("line", { x1: p.x + p.w / 2, y1: yOf(d) + nodeH, x2: c.x + c.w / 2, y2: yOf(d + 1), stroke: line, "stroke-width": 1.2 }, svg);
      });
    }));
    levels.forEach((lv, d) => lv.forEach(n => {
      const p = pos.get(n), y = yOf(d), hot1 = SP.flash.has(n);
      if (n.leaf) {
        svgEl("rect", { x: p.x, y, width: p.w, height: leafH, rx: 4, fill: hot1 ? hotSoft : accSoft, stroke: hot1 ? hot : acc }, svg);
        const fh = (leafH - 4) * n.keys.length / SP.cap;
        svgEl("rect", { x: p.x + 2, y: y + leafH - 2 - fh, width: 4, height: fh, fill: hot1 ? hot : acc }, svg);
        n.keys.forEach((k, i) => {
          const t = svgEl("text", { x: p.x + p.w / 2 + 3, y: y + 15 + i * 15, "text-anchor": "middle", style: "font-size:11px;fill:" + (k === SP.last ? hot : ink) + ";font-weight:" + (k === SP.last ? 700 : 400) }, svg);
          t.textContent = k;
        });
      } else {
        svgEl("rect", { x: p.x, y, width: p.w, height: nodeH, rx: 4, fill: hot1 ? hotSoft : surface, stroke: hot1 ? hot : line }, svg);
        const t = svgEl("text", { x: p.x + p.w / 2, y: y + 16, "text-anchor": "middle", style: "font-size:11px;fill:" + ink }, svg);
        t.textContent = n.keys.length ? n.keys.join(" ") : "\u2192";
      }
    }));
    const keys = leaves.reduce((a, n) => a + n.keys.length, 0);
    const fill = keys ? Math.round(100 * keys / (leaves.length * SP.cap)) : 0;
    $("#spOut").innerHTML = "keys <b>" + keys + "</b> · leaves <b>" + leaves.length + "</b> · average leaf fill <b>" + fill + "%</b> · splits <b>" +
      (SP.splits.leaf + SP.splits.internal) + "</b> (leaf " + SP.splits.leaf + ", internal " + SP.splits.internal + ") · height <b>" + levels.length + "</b><br>" + esc(SP.lastMsg);
    $("#spOut").style.whiteSpace = "normal";
    svgEl("title", {}, svg).textContent = "B+tree with " + keys + " keys in " + leaves.length + " leaves, " + levels.length + " levels";
  }

  /* ---------------------------------------------------------------- LSM simulator (ls) */
  const LS = { cap: 4, keys: 12 };
  function lsReset() {
    LS.mem = new Map(); LS.runs = []; LS.ts = 0; LS.nextId = 1; LS.user = 0; LS.disk = 0; LS.trace = null; LS.read = null;
    LS.msg = "Empty: nothing in memory, nothing on disk."; LS.rand = rng(11);
    renderLS();
  }
  function lsWrite(k, del) {
    LS.ts++; LS.user++;
    LS.mem.set(k, { k, v: del ? null : "v" + LS.ts, del, ts: LS.ts });
    LS.msg = (del ? "Delete k" + k + ": a tombstone" : "Put k" + k + " = v" + LS.ts) + " went to the commit log and the memtable. Nothing on disk was read or changed.";
    LS.trace = null;
    if (LS.mem.size >= LS.cap) { lsFlush(true); }
  }
  function lsFlush(auto) {
    if (!LS.mem.size) { LS.msg = "The memtable is empty: nothing to flush."; return; }
    const entries = Array.from(LS.mem.values()).sort((a, b) => a.k - b.k);
    const run = { id: LS.nextId++, entries, maxTs: Math.max(...entries.map(e => e.ts)) };
    LS.runs.push(run); LS.disk += entries.length; LS.mem = new Map();
    LS.msg = (auto ? LS.msg + " The memtable was full, so it " : "The memtable ") + "flushed as SSTable " + run.id + " (" + entries.length + " entries, written once, never changed).";
  }
  function lsCompact(which) {
    let inputs;
    if (which === "all") inputs = LS.runs.slice();
    else inputs = LS.runs.slice().sort((a, b) => a.entries.length - b.entries.length || a.id - b.id).slice(0, 4);
    if (inputs.length < 2) { LS.msg = "Compaction needs at least two SSTables."; LS.trace = null; return; }
    const others = LS.runs.filter(r => !inputs.includes(r));
    const best = new Map();
    inputs.forEach(r => r.entries.forEach(e => { const b = best.get(e.k); if (!b || e.ts > b.ts) best.set(e.k, e); }));
    let dropped = 0, kept = 0;
    const out = [];
    Array.from(best.values()).sort((a, b) => a.k - b.k).forEach(e => {
      if (e.del) {
        const olderElsewhere = others.some(r => r.entries.some(x => x.k === e.k));
        if ($("#lsGrace").checked && !olderElsewhere) { dropped++; return; }
        kept++;
      }
      out.push(e);
    });
    const shadowed = inputs.reduce((a, r) => a + r.entries.length, 0) - best.size;
    LS.runs = others;
    if (out.length) { const run = { id: LS.nextId++, entries: out, maxTs: Math.max(...inputs.map(r => r.maxTs)) }; LS.runs.push(run); LS.disk += out.length; }
    LS.msg = "Merged SSTables " + inputs.map(r => r.id).join(", ") + " into " + (out.length ? "SSTable " + (LS.nextId - 1) : "nothing") + ": " +
      out.length + " entries written, " + shadowed + " older versions discarded" +
      (dropped ? ", " + dropped + " tombstone" + (dropped > 1 ? "s" : "") + " dropped" : "") +
      (kept ? ", " + kept + " tombstone" + (kept > 1 ? "s" : "") + " kept (" + ($("#lsGrace").checked ? "older data may still exist in another SSTable" : "gc_grace has not passed") + ")" : "") + ".";
    LS.trace = null;
  }
  function lsGet(k) {
    const steps = [];
    let found = null;
    const m = LS.mem.get(k);
    if (m) { found = m; steps.push({ cls: "hit", t: "memtable: found " + (m.del ? "a tombstone" : m.v) }); }
    else steps.push({ cls: "", t: "memtable: not here" });
    let readRuns = 0, skippedBloom = 0;
    const order = LS.runs.slice().sort((a, b) => b.maxTs - a.maxTs);
    for (const r of order) {
      if (found && found.ts > r.maxTs) { steps.push({ cls: "skip", t: "SSTable " + r.id + ": skipped, everything in it is older than the version found" }); continue; }
      const e = r.entries.find(x => x.k === k);
      if (!e) { skippedBloom++; steps.push({ cls: "skip", t: "SSTable " + r.id + ": bloom filter says no, skipped" }); continue; }
      readRuns++;
      if (!found || e.ts > found.ts) { found = e; steps.push({ cls: "hit", t: "SSTable " + r.id + ": read, found " + (e.del ? "a tombstone" : e.v) }); }
      else steps.push({ cls: "", t: "SSTable " + r.id + ": read, older version " + (e.del ? "(tombstone)" : e.v) + " ignored" });
    }
    const result = !found ? "k" + k + " does not exist." : found.del ? "k" + k + " is deleted (newest entry is a tombstone)." : "k" + k + " = " + found.v + ".";
    LS.trace = { k, steps, result };
    LS.read = { readRuns, skippedBloom };
    LS.msg = "Get k" + k + ": " + readRuns + " SSTable" + (readRuns === 1 ? "" : "s") + " read, " + skippedBloom + " skipped by bloom filters.";
  }
  function lsLive() {
    /* live keys as stored on disk: the newest SSTable version of each key is not a tombstone */
    const best = new Map();
    LS.runs.forEach(r => r.entries.forEach(e => { const b = best.get(e.k); if (!b || e.ts > b.ts) best.set(e.k, e); }));
    return Array.from(best.values()).filter(e => !e.del).length;
  }
  function renderLS() {
    const sel = $("#lsKey");
    const order = LS.runs.slice().sort((a, b) => b.maxTs - a.maxTs);
    const entryHTML = (e) => '<span class="ent' + (e.del ? " del" : "") + (LS.trace && LS.trace.k === e.k ? " sel" : "") + '">k' + e.k + (e.del ? " &#x2717;" : "=" + e.v) + "</span>";
    let html = '<div class="lsm-mem"><span class="eyebrow">Memory · memtable (' + LS.mem.size + "/" + LS.cap + ")</span><div class=\"ents\">" +
      (LS.mem.size ? Array.from(LS.mem.values()).sort((a, b) => a.k - b.k).map(entryHTML).join("") : '<span class="muted small">empty</span>') + "</div></div>";
    html += '<div class="lsm-disk"><span class="eyebrow">Disk · SSTables, newest first</span><div class="runs">' +
      (order.length ? order.map(r => '<div class="run"><b>SSTable ' + r.id + "</b><span class=\"muted small\">" + r.entries.length + (r.entries.length === 1 ? " entry" : " entries") + "</span><div class=\"ents\">" + r.entries.map(entryHTML).join("") + "</div></div>").join("") : '<span class="muted small">none yet</span>') +
      "</div></div>";
    $("#lsState").innerHTML = html;
    $("#lsTrace").innerHTML = '<p class="small">' + esc(LS.msg) + "</p>" + (LS.trace ? '<ol class="tr">' + LS.trace.steps.map(s => '<li class="' + s.cls + '">' + esc(s.t) + "</li>").join("") + '</ol><p class="small"><b>Result:</b> ' + esc(LS.trace.result) + "</p>" : "");
    const onDisk = LS.runs.reduce((a, r) => a + r.entries.length, 0);
    const live = lsLive();
    $("#lsOut").innerHTML =
      kpi("Writes by the user", LS.user, "puts and deletes") +
      kpi("Entries written to SSTables", LS.disk, "flushes plus compaction output") +
      kpi("Write amplification", LS.user ? (LS.disk / LS.user).toFixed(2) : "–", "SSTable entries per user write (log not counted); below 1 when the memtable absorbed overwrites") +
      kpi("Last read", LS.read ? LS.read.readRuns + " read · " + LS.read.skippedBloom + " skipped" : "–", "SSTables read and skipped by bloom filters") +
      kpi("Space amplification", live ? (onDisk / live).toFixed(2) : "–", onDisk + " SSTable entries for " + live + " live keys on disk");
    if (!sel.options.length) for (let k = 1; k <= LS.keys; k++) sel.add(new Option("k" + k, k));
  }

  /* ---------------------------------------------------------------- amplification explorer (amp) */
  const AMP = { eng: 1, data: 2.5, row: 200, ord: 1, T: 10 };
  function ampModel() {
    const dataGB = Math.pow(10, AMP.data);
    const page = 16384;
    if (AMP.eng === 0) {
      const fill = AMP.ord === 0 ? 0.9 : 0.69;
      const perLeaf = Math.max(1, Math.floor(page * fill / (AMP.row + 8)));
      return { dataGB, wa: (page + AMP.row) / AMP.row, point: 1, range: Math.ceil(1000 / perLeaf), rangeUnit: "leaf pages", space: (1 / fill).toFixed(2), extra: perLeaf + " rows per leaf" };
    }
    const T = AMP.T;
    const L = Math.max(1, Math.ceil(Math.log(dataGB * 1024 / 64) / Math.log(T)));
    if (AMP.eng === 1) {
      const runs = 4 + L;
      return { dataGB, L, wa: 1 + 2 + T * (L - 1), point: 1 + 0.01 * (runs - 1), range: runs, rangeUnit: "sorted runs (4 in L0 + " + L + " levels)", space: (1 / (1 - 1 / T)).toFixed(2), extra: L + " levels below L0" };
    }
    const runs = (T - 1) * L;
    return { dataGB, L, wa: 1 + 1 + L, point: 1 + 0.01 * (runs - 1), range: runs, rangeUnit: "sorted runs (up to " + (T - 1) + " per tier × " + L + " tiers)", space: "1–2+", extra: L + " tiers" };
  }
  function renderAMP() {
    const m = ampModel();
    $("#ampDataO").textContent = m.dataGB >= 1000 ? (m.dataGB / 1000).toFixed(m.dataGB >= 10000 ? 0 : 1) + " TB" : Math.round(m.dataGB) + " GB";
    $("#ampRowO").textContent = AMP.row + " B";
    $("#ampTO").textContent = AMP.T;
    $("#ampRowC").hidden = AMP.eng !== 0; $("#ampOrdC").hidden = AMP.eng !== 0; $("#ampTC").hidden = AMP.eng === 0;
    const wa = m.wa >= 10 ? Math.round(m.wa) : m.wa.toFixed(1);
    $("#ampOut").innerHTML =
      kpi("Write amplification", wa + "×", AMP.eng === 0 ? "worst case: one page write per changed row" : "bytes written to disk per byte written") +
      kpi("Point read", m.point.toFixed(2) + " reads", AMP.eng === 0 ? "the leaf; upper levels cached" : "1 data block + 1% bloom false positives") +
      kpi("Range scan, 1,000 rows", fmt(m.range), m.rangeUnit) +
      kpi("Space amplification", m.space + (AMP.eng === 2 ? "" : "×"), AMP.eng === 2 ? "insert-only; overwrites add a copy per version" : m.extra);
    $("#ampWhy").textContent = [
      "B+tree: reads are cheap and predictable; writes pay for whole pages, and random keys leave pages about 69% full.",
      "Leveled LSM: each level is T times the last and non-overlapping, so reads touch few runs; every byte is rewritten about T times per level it moves down.",
      "Size-tiered LSM: each byte is rewritten about once per tier, so writes are cheap; but up to T-1 runs per tier can hold the same key range."][AMP.eng];
    $("#ampWhy").style.whiteSpace = "normal";
  }

  /* ---------------------------------------------------------------- practice */
  const CARDS = [
    ["What is the difference between a B-tree and a B+tree?", "A B+tree keeps all data in the leaves and only separator keys plus child pointers in internal pages; leaves are linked for range scans. A B-tree stores data in every node."],
    ["Why does a B+tree have higher fanout than a B-tree?", "Internal pages carry no row data, so the number of entries per page depends only on key size. Higher fanout means fewer levels and a smaller set of pages to cache."],
    ["How deep was the primary-key B+tree of a 1,000,000-row PostgreSQL table?", "3 levels (tree_level 2): 1 root with 10 entries, 10 internal pages with up to 286, 2,733 leaves with 367. A point lookup read 4 buffers: root, internal, leaf, heap."],
    ["What is a page split?", "When a page is full, the engine moves part of its entries to a new page and adds a separator for it to the parent. A root split adds a level to the tree."],
    ["Why do ascending keys fill B+tree pages better than random keys?", "Engines detect inserts at the right edge and keep the left page full (PostgreSQL to 90%, InnoDB about 15/16). Random inserts split pages near the middle, so pages average about 69% full."],
    ["What are the parts of an LSM write?", "Append to the commit log, insert into the sorted memtable, acknowledge. Later: flush the memtable as an immutable SSTable, and compact SSTables in the background."],
    ["What is an SSTable?", "A sorted, immutable file of keys and values, written once by a flush or compaction, with an index, a bloom filter and metadata. Cassandra writes about eight files per SSTable."],
    ["What does a bloom filter answer?", "\"Definitely not in this SSTable\" or \"maybe here\". It lets point reads skip SSTables without reading them. Cassandra's default false-positive chance is 1%. It does not help range scans."],
    ["What is a tombstone?", "A timestamped delete marker written like any other value. It hides older versions and is kept for at least gc_grace_seconds (10 days by default) so replicas cannot resurrect deleted data."],
    ["Define write, read and space amplification.", "Write: bytes written to storage per byte written by the user. Read: disk reads per query. Space: bytes on disk per byte of live data."],
    ["Size-tiered vs leveled compaction in one line each.", "Size-tiered: merge similar-sized SSTables; low write amplification, more SSTables per read and more space. Leveled: non-overlapping levels about 10× apart; few SSTables per read, high write amplification."],
    ["When is time-window compaction the right choice?", "Append-only time series with a TTL: SSTables are grouped by time window, and an expired window is dropped as whole files without rewriting anything."],
    ["What is the RUM conjecture?", "An access method cannot minimize read overhead, update overhead and memory/space overhead all at once; improving two makes the third worse."],
    ["What did four overwrites of 200,000 Cassandra rows cost before compaction?", "20 SSTables and 194.7 MB instead of 49.5 MB (space amplification 3.9), and 4 SSTables read per point lookup instead of 1."]
  ];

  const QS = [
    { id: "bt-1", type: "single", diff: 2,
      stem: "<p>An interviewer asks why InnoDB uses a B+tree rather than a plain B-tree. Which answer gives the main reason?</p>",
      options: [
        ["Internal pages hold only keys and child pointers, so fanout is much higher and the tree is shallower; linked leaves make range scans sequential", "Correct. Both halves matter: fanout (fewer levels, a far smaller cache for the upper levels) and the linked leaves for range scans."],
        ["B+trees never need page splits", "B+trees split pages exactly like B-trees. The difference is where the data lives."],
        ["B+trees store rows in every node, so lookups can stop early", "That describes a plain B-tree. A B+tree always descends to a leaf."],
        ["B+trees are append-only, which makes writes sequential", "That is the LSM idea. A B+tree changes pages in place."]
      ], correct: [0],
      explain: "<p>With the calculator's defaults (a billion 200-byte rows on 16 KB pages) the B+tree is 4 levels deep and its upper levels take about 243 MB; the B-tree is 5 levels deep and its upper levels take about 5.1 GB.</p>" },
    { id: "bt-2", type: "numeric", diff: 2,
      stem: "<p>In the lab, <code>pgstatindex('seq_keys_pkey')</code> reports <code>tree_level = 2</code> for a million-row table. In a warm session, how many buffers does <code>SELECT * FROM seq_keys WHERE id = 500001</code> touch?</p>",
      answer: 4, tol: 0, unit: "buffers",
      mistakes: { "3": "That is only the index: root, internal page and leaf. SELECT * also needs the heap page that holds the row.", "2": "tree_level counts levels above the leaves, so the tree has 3 levels, and the heap adds one more page.", "7": "That is the first query in a new session, which also reads the index metapage and catalog data. The second query shows the steady-state cost." },
      explain: "<p>Root, internal page, leaf, then one heap page: <code>Buffers: shared hit=4</code>. <code>tree_level</code> 2 means two levels above the leaves.</p>" },
    { id: "bt-3", type: "single", diff: 2,
      stem: "<p>Loading the same million bigint keys in random order gave 3,698&ndash;3,724 leaf pages at about 66% density instead of 2,733 at 90%. Why?</p>",
      options: [
        ["Random inserts split full pages near the middle, and pages that are not at the right edge rarely fill up again", "Correct. Ascending inserts trigger right-edge splits that keep the left page at the fillfactor; random inserts leave a trail of partly empty pages, about 69% full on average in theory."],
        ["Random keys are larger, so fewer fit per page", "The keys were the same bigint values; only their insertion order changed."],
        ["PostgreSQL stores random keys in a separate overflow area", "There is no such area. Both indexes are ordinary B+trees with the same height."],
        ["The random table had dead tuples that VACUUM had not removed yet", "VACUUM ANALYZE ran before the measurement, and there were no updates or deletes."]
      ], correct: [0],
      explain: "<p>The same effect showed in InnoDB: 2,543 leaf pages for 300,000 rows inserted in order, 3,587 in random order.</p>" },
    { id: "bt-4", type: "multi", diff: 2,
      stem: "<p>Which of these explain why LSM engines such as Cassandra accept writes cheaply? Select all that apply.</p>",
      options: [
        ["A write does not read existing data from disk first", "Correct. Writes are blind: the mutation goes to the commit log and memtable regardless of what is on disk."],
        ["All disk writes are sequential: log appends and whole SSTables", "Correct. No random in-place page updates."],
        ["Many writes are flushed together as one SSTable", "Correct. Batching spreads per-file costs over thousands of writes."],
        ["LSM engines skip the durability log", "They do write a commit log; in Cassandra it is fsynced every 10 seconds by default, and replicas cover the gap."],
        ["SSTables are unsorted, so no sorting work is needed", "SSTables are sorted; the memtable keeps keys in order so a flush can write them sorted."]
      ], correct: [0, 1, 2],
      explain: "<p>The cost moves to reads (several SSTables may hold a key) and to background compaction.</p>" },
    { id: "bt-5", type: "single", diff: 2,
      stem: "<p>A Cassandra table has 12 SSTables. Which read benefits <b>least</b> from bloom filters?</p>",
      options: [
        ["A range scan over many partitions", "Correct. A bloom filter answers \"is this exact key here?\". A range scan must open every SSTable whose key range overlaps and merge them."],
        ["A point read of a key that exists in only one SSTable", "Bloom filters let the read skip the other 11 SSTables, so this read benefits most."],
        ["A point read of a key that does not exist anywhere", "Bloom filters rule out almost every SSTable (about 1% false positives), so the read is nearly free."],
        ["A point read of a key written once and never updated", "Same as a key in one SSTable: the filters skip the rest."]
      ], correct: [0],
      explain: "<p>In the lab, reading <code>k = 3</code> touched only SSTable 1; SSTable 2's filter ruled it out.</p>" },
    { id: "bt-6", type: "single", diff: 3,
      stem: "<p>In the lab, after <code>nodetool compact</code> merged both SSTables, <code>sstabledump</code> still showed the tombstone for <code>k = 2</code>. Why?</p>",
      options: [
        ["Tombstones are kept for at least gc_grace_seconds (10 days by default) so a replica that missed the delete cannot bring the row back", "Correct. Dropping it earlier risks zombie data on a multi-replica cluster."],
        ["Major compaction never removes tombstones", "Any compaction may drop a tombstone once gc_grace has passed and no older data for it remains outside the compaction."],
        ["The delete was not flushed", "It was flushed into SSTable 2; that is where the first dump found it."],
        ["Cassandra keeps tombstones forever for auditing", "Tombstones expire. They are kept only long enough to make deletes reliable."]
      ], correct: [0],
      explain: "<p>That is also why delete-heavy designs (queues) hurt in Cassandra: reads must step over tombstones until they expire.</p>" },
    { id: "bt-7", type: "numeric", diff: 2,
      stem: "<p>After four overwrite passes, the stress table used 194.7 MB in 20 SSTables. After a major compaction it used 49.5 MB. What was the space amplification before compaction? (One decimal.)</p>",
      answer: 3.9, tol: 0.05, unit: "×",
      mistakes: { "20": "That is the SSTable count, not a size ratio.", "4": "Close: four copies were written, but space amplification is the measured ratio, 194.7 / 49.5.", "0.3": "Invert the ratio: bytes on disk divided by bytes of live data." },
      explain: "<p>194.7 / 49.5 = 3.93. Every row existed in four versions; compaction kept the newest.</p>" },
    { id: "bt-8", type: "single", diff: 2,
      stem: "<p>You store sensor readings in Cassandra with a 30-day TTL. Rows are never updated, and queries read recent time ranges. Which compaction strategy fits best?</p>",
      options: [
        ["Time-window compaction (TWCS)", "Correct. SSTables are grouped by time window; an expired window is dropped as whole files without rewriting anything."],
        ["Leveled compaction (LCS)", "LCS would rewrite this data many times for read benefits you do not need on append-only data."],
        ["Size-tiered compaction (STCS)", "Workable, but it mixes old and new data in big SSTables, so expired rows linger and are rewritten during merges."],
        ["No compaction at all", "Without compaction, SSTables accumulate and expired data is never removed from disk."]
      ], correct: [0],
      explain: "<p>UCS can also be configured for this pattern in Cassandra 5.0, but TWCS is the classic interview answer.</p>" },
    { id: "bt-9", type: "single", diff: 3,
      stem: "<p>Leveled and size-tiered compaction on the same 300 GB of data with a size ratio of 10. Which statement is right?</p>",
      options: [
        ["Leveled has much higher write amplification, but fewer sorted runs per read and lower space amplification", "Correct. In the explorer's model: about 33× vs 6× write amplification, 8 vs 36 sorted runs for a range scan, and about 1.11× space for leveled."],
        ["Size-tiered has higher write amplification because it merges more often", "Size-tiered merges rewrite each byte about once per tier; leveled rewrites the overlapping part of the next level, about T times per level."],
        ["Both have the same read amplification thanks to bloom filters", "Bloom filters equalize most point reads, but not range scans or keys present in many runs."],
        ["Leveled needs twice the disk space during compaction", "Temporary space spikes are the size-tiered problem: a large merge needs room for inputs and output at once."]
      ], correct: [0],
      explain: "<p>The RUM trade-off in miniature: leveled spends writes to save reads and space.</p>" },
    { id: "bt-10", type: "order", diff: 1,
      stem: "<p>Put the life of one Cassandra write in order.</p>",
      items: ["Append the mutation to the commit log", "Insert it into the memtable", "Acknowledge the client", "Flush the memtable as a new SSTable", "Merge that SSTable with others during compaction"],
      start: [3, 0, 4, 2, 1],
      explain: "<p>Everything after the acknowledgement happens in the background. Durability before the flush comes from the commit log (and from replicas, given the 10-second periodic fsync).</p>" }
  ];

  /* The engine shows options in the order given, so spread the correct answers over the positions (T-014).
   * Each entry lists the original option indexes in their new order. The id gets "-r" because saved answers
   * are option indexes: the engine drops answers to unknown ids, so an answer given under the old order is
   * cleared instead of being shown against a different option. */
  const REORDER = { "bt-1": [1, 2, 0, 3], "bt-3": [1, 0, 2, 3], "bt-4": [3, 0, 1, 4, 2], "bt-5": [1, 2, 3, 0], "bt-8": [1, 2, 3, 0], "bt-9": [1, 0, 2, 3] };
  QS.forEach(q => {
    const ord = REORDER[q.id]; if (!ord) return;
    q.options = ord.map(i => q.options[i]);
    q.correct = q.correct.map(c => ord.indexOf(c)).sort((a, b) => a - b);
    q.id += "-r";
  });

  const OES = [
    { id: "bt-oe-1", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "Why is Cassandra fast at writes but slower at reads?",
      model: "<h4>Middle answer</h4><p>Cassandra is an LSM-tree engine. A write is appended to the commit log and put into an in-memory sorted memtable, and that is it: no existing data is read and nothing on disk is changed. Memtables are flushed as immutable sorted files called SSTables. Because a key can be updated many times, its versions can sit in several SSTables, so a read has to check the memtable and possibly several SSTables and merge the versions. Compaction merges SSTables in the background to keep that number low.</p>",
      must: ["Writes go to a commit log and memtable only; no read before write, only sequential disk writes.", "Reads may need to check several SSTables and merge versions; compaction keeps the count down."],
      nice: ["Bloom filters let point reads skip SSTables that cannot contain the key."],
      senior: [
        "Numbers: in our run, four overwrite passes left each key in 4 SSTables; median SSTables per read was 4, and a major compaction brought it to 1 and lifted read throughput from 5,596 to 9,162 per second on the same machine.",
        "Bloom filters (1% false positives by default) make reads of keys in one SSTable cheap; they do not help range scans or frequently updated keys, and tombstones add read work until gc_grace expires.",
        "Compaction strategy decides the balance: size-tiered keeps write amplification low but allows many SSTables per read; leveled bounds reads at the cost of rewriting data about 10× per level.",
        "Durability nuance: the commit log is fsynced every 10 s by default (periodic), so single-node power loss can drop acknowledged writes; replication factor and consistency level cover that."
      ],
      flags: ["Says reads are slow because data is unsorted.", "Says writes are fast because there is no durability log."],
      follow: ["How would you see SSTables per read on a live cluster?", "What changes if you switch the table to leveled compaction?"] },
    { id: "bt-oe-2", code: "C", label: "Comparison", diff: 2,
      prompt: "Why does InnoDB use a B+tree rather than a plain B-tree?",
      model: "<h4>Middle answer</h4><p>In a B+tree, internal pages hold only keys and child pointers and all rows live in the leaves, which are linked. Without rows inside, an internal page holds many more entries, so the tree is shallower and every lookup reads fewer pages. Range scans descend once and then walk the linked leaves in key order. In InnoDB the leaves of the clustered index are the rows themselves, so mixing rows into internal pages would ruin the fanout.</p>",
      must: ["Internal pages store only keys and pointers, so fanout is higher and the tree is shallower.", "Leaves are linked, so range scans are one descent plus a sequential walk."],
      nice: ["Every lookup costs the same number of page reads because all data is at the leaf level."],
      senior: [
        "Quantify: for a billion 200-byte rows on 16 KB pages the B+tree is 4 levels and its upper levels fit in about 243 MB of buffer pool; the B-tree is 5 levels and its upper levels take about 5.1 GB. Caching the upper levels makes a lookup cost about one disk read.",
        "Internal entries are routing only, so they can be shortened (suffix truncation in PostgreSQL) and need not match live rows; deletes and splits are simpler.",
        "Engine nuance: InnoDB's secondary indexes hold the primary key, so a non-covering lookup descends two B+trees; PostgreSQL's indexes point into a heap. Both use B+trees with linked leaves.",
        "Production link: primary-key order decides page fill. Sequential keys fill pages about 15/16; random keys leave them 1/2 to 15/16 full (we measured 2,543 vs 3,587 leaf pages for 300,000 rows)."
      ],
      flags: ["Says B+trees avoid page splits.", "Cannot explain what is stored in internal pages."],
      follow: ["Why can random UUID primary keys slow InnoDB inserts?", "How many page reads does a lookup cost if the upper levels are cached?"] },
    { id: "bt-oe-3", code: "D", label: "Design / debugging", diff: 3,
      prompt: "A service ingests 50,000 sensor readings per second and mostly reads the last hour. Would you pick a B-tree or an LSM engine, and what does each choice cost?",
      model: "<h4>Middle answer</h4><p>This is write-heavy, append-only and time-ordered, which suits an LSM engine such as Cassandra: writes are sequential and cheap, and with time-window compaction old data expires by dropping whole files. A B-tree engine like PostgreSQL can do it too if keys are time-ordered so inserts land at the right edge of the index, typically with time-based partitions so old data is dropped as partitions instead of deleted. The LSM choice costs more complex reads and operations; the B-tree choice costs page writes and index maintenance at high ingest.</p>",
      must: ["Pick based on the write rate, append-only pattern and read window, not reputation.", "Name the cost of each side: LSM compaction and read paths; B-tree page writes and index maintenance."],
      nice: ["Expire old data by dropping files or partitions, not by row deletes."],
      senior: [
        "LSM: model partitions as (sensor, time bucket) so a partition stays bounded; TWCS with windows matched to the TTL; no deletes, so no tombstone scans; watch pending compactions and SSTables per read.",
        "B-tree: identity or UUIDv7 keys keep inserts at the right edge (90% fill in PostgreSQL vs about 66% for random order in our run); range-partition by time and drop old partitions; keep few secondary indexes, since each one adds a random page write per insert.",
        "Numbers to sanity-check: 50,000 rows/s of 200 bytes is about 10 MB/s of raw data; with leveled compaction's ~30× write amplification that would be ~300 MB/s of disk writes, while size-tiered or time-window stays in the tens of MB/s.",
        "Mention alternatives in one sentence if asked (a time-series database), but justify the choice with the write path and retention, and say how you would verify it with a load test."
      ],
      flags: ["Chooses by brand without discussing writes, reads or retention.", "Plans to delete old rows one by one in Cassandra."],
      follow: ["How do you expire 30-day-old data in each design?", "What metric tells you compaction is falling behind?"] },
    { id: "bt-oe-4", code: "W", label: "Why / mechanism", diff: 2,
      prompt: "Explain write, read and space amplification, and where B+trees and LSM-trees sit on each.",
      model: "<h4>Middle answer</h4><p>Write amplification is how many bytes the engine writes to storage per byte you write; read amplification is how many disk reads a query needs; space amplification is disk usage divided by the size of the live data. A B+tree reads cheaply (about one disk read per lookup when the upper levels are cached), but rewriting a whole page to change a small row gives high write amplification, and partly empty pages cost some space. An LSM-tree writes cheaply at first but rewrites data during compaction, may read several files per query, and keeps old versions until compaction.</p>",
      must: ["Correct definitions of the three amplifications.", "B+tree: low read amplification, high write amplification for scattered small updates; LSM: cheap writes, reads and space depend on compaction."],
      nice: ["You cannot minimize all three at once (the RUM conjecture)."],
      senior: [
        "Leveled LSM: write amplification about T per level (RocksDB's guide estimates about 33 for a typical setup), few runs per read, space about 1.1×. Size-tiered: lower write amplification, more runs per read, temporary space spikes.",
        "B+tree: worst-case write amplification is page size over row size plus the WAL (and full-page images after checkpoints in PostgreSQL); random keys leave pages about 69% full, our measurement was 66% vs 90% for ascending keys.",
        "Measured LSM costs: four overwrites gave space amplification 3.9 and 4 SSTables per read until compaction.",
        "How to measure: compare bytes written at the device (iostat, cloud disk metrics) with application write volume; SSTables per read from nodetool tablehistograms; pgstatindex for page fill."
      ],
      flags: ["Defines amplification without saying what is being multiplied.", "Claims LSMs have no write amplification."],
      follow: ["Why does write amplification matter more on SSDs?", "Which compaction strategy would you choose to minimize space?"] },
    { id: "bt-oe-5", code: "D", label: "Design / debugging", diff: 3,
      prompt: "Writes to a Cassandra table are as fast as ever, but its read latency has crept up over several weeks. What do you check, and how would you fix it?",
      model: "<h4>Middle answer</h4><p>I would suspect compaction. If compaction falls behind or the strategy fits the workload badly, SSTables pile up and every read has to look in more of them. I would check the SSTable count and pending compactions, and look for tombstone warnings in the logs. Fixes are giving compaction more throughput, changing the compaction strategy, or changing the data model so reads do not scan deleted data.</p>",
      must: ["Check SSTables per read (tablehistograms), SSTable count and pending compactions.", "Check tombstones: log warnings and reads that scan deleted data."],
      nice: ["Look at partition size too: huge partitions slow reads regardless of compaction."],
      senior: [
        "Evidence first: nodetool tablehistograms (SSTables column: a median well above 1 or 2 for point reads), nodetool compactionstats (pending tasks growing), tablestats (SSTable count, space used vs expected), and disk free space, since a near-full disk stops large compactions.",
        "Match strategy to workload: update-heavy and read-heavy tables suffer under size-tiered; leveled or UCS bounds SSTables per read at the cost of more compaction I/O. Changing strategy triggers recompaction, so do it in a quiet window and watch disk.",
        "Tombstones: queue-like deletes or wide partitions with many deleted rows make reads scan tombstones until gc_grace passes; redesign with time buckets and TTLs instead of deletes.",
        "Verify the fix with the same metrics: SSTables per read back near 1, read p99 back to baseline, pending compactions near zero."
      ],
      flags: ["Immediately adds nodes without measuring.", "Runs major compactions on a schedule as the fix, without addressing the cause."],
      follow: ["What does a major compaction cost on a size-tiered table?", "Why might lowering gc_grace_seconds be dangerous?"] }
  ];

  const WRONG = [
    ["LSM-trees are faster than B-trees.", "Faster at what? LSMs make writes cheap and move the cost to reads, compaction I/O and space. B+trees give cheaper, more predictable reads."],
    ["A B+tree lookup costs log2(N) disk reads.", "Fanout is in the hundreds, not 2: a million keys fit in 3 levels, a billion in 4 or 5, and the upper levels are cached, so a lookup is usually about one disk read."],
    ["Cassandra writes are fast because it doesn't write to disk.", "Every write is appended to the commit log on disk. The speed comes from sequential appends and from never reading or rewriting old data."],
    ["Deleting data in Cassandra frees space immediately.", "A delete writes a tombstone. Space is freed only when compaction runs after gc_grace_seconds (10 days by default) and no older copy remains elsewhere."],
    ["Bloom filters make every LSM read cost one file.", "They skip SSTables that do not contain the key. Range scans and keys updated in many SSTables still read several files."],
    ["Random UUID keys cause more page splits per page.", "In our InnoDB run splits rose by about one per new leaf in both cases. Random keys hurt because pages end up emptier (more pages, more I/O, bigger cache footprint) and inserts land all over the tree."],
    ["B+tree and B-tree are the same thing.", "In a B+tree only leaves hold data and leaves are linked; that is what gives databases their fanout and cheap range scans. Say it once, then use the interviewer's word."],
    ["Leveled compaction is always better because reads are faster.", "It rewrites data roughly 10× per level. On write-heavy or append-only data it can fall behind and waste disk bandwidth; size-tiered or time-window may fit better."]
  ];

  Course.lesson({
    id: "m01-l02", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      /* tree height */
      $("#thRows").addEventListener("input", e => { TH.rowsExp = Number(e.target.value); renderTH(); });
      $("#thRow").addEventListener("input", e => { TH.row = Number(e.target.value); renderTH(); });
      segInit("thKey", TH.key, v => { TH.key = v; renderTH(); });
      segInit("thPage", TH.page, v => { TH.page = v; renderTH(); });
      renderTH();
      /* splits */
      segInit("spOrder", SP.order, v => { SP.order = v; spReset(); });
      segInit("spPolicy", SP.policy, v => { SP.policy = v; spReset(); });
      $("#spOne").addEventListener("click", () => spStep(1));
      $("#spTen").addEventListener("click", () => spStep(10));
      $("#spAll").addEventListener("click", () => spStep(SP.total));
      $("#spReset").addEventListener("click", spReset);
      spReset();
      /* LSM */
      const key = () => Number($("#lsKey").value);
      $("#lsPut").addEventListener("click", () => { lsWrite(key(), false); renderLS(); });
      $("#lsDel").addEventListener("click", () => { lsWrite(key(), true); renderLS(); });
      $("#lsRand").addEventListener("click", () => {
        for (let i = 0; i < 8; i++) lsWrite(1 + Math.floor(LS.rand() * LS.keys), false);
        LS.msg = "8 random puts. Every 4 distinct keys the memtable filled and flushed a new SSTable.";
        renderLS();
      });
      $("#lsGet").addEventListener("click", () => { lsGet(key()); renderLS(); });
      $("#lsFlush").addEventListener("click", () => { LS.trace = null; lsFlush(false); renderLS(); });
      $("#lsTier").addEventListener("click", () => { lsCompact("tier"); renderLS(); });
      $("#lsMajor").addEventListener("click", () => { lsCompact("all"); renderLS(); });
      $("#lsReset").addEventListener("click", lsReset);
      lsReset();
      /* amplification */
      segInit("ampEng", AMP.eng, v => { AMP.eng = v; renderAMP(); });
      segInit("ampOrd", AMP.ord, v => { AMP.ord = v; renderAMP(); });
      $("#ampData").addEventListener("input", e => { AMP.data = Number(e.target.value); renderAMP(); });
      $("#ampRow").addEventListener("input", e => { AMP.row = Number(e.target.value); renderAMP(); });
      $("#ampT").addEventListener("input", e => { AMP.T = Number(e.target.value); renderAMP(); });
      renderAMP();
      Course.onTheme(() => { renderTH(); renderSP(); });
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
