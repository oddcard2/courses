/* Lesson V.11 (m05-l11): Tunable consistency.
 * Widgets: read/write overlap calculator (rwc, computed), stale reads with one slow replica (sr), latency by level and distance (lt),
 * reading in the other datacenter (fr), levels with nodes down (av), how a replica catches up (cu), clock skew (sk), lightweight transactions (lw).
 * Recorded on 2026-12-22 with Apache Cassandra 5.0.9 (docker cassandra:5.0.9, MAX_HEAP_SIZE=512M), six nodes in two datacenters on one
 * 4 vCPU VM with 16 GB, delay between datacenters added by a TCP proxy per node; clients Python 3.13 with cassandra-driver 3.30.1. */
(function () {
  const { $, escapeHTML } = Course.util;
  /* like Course.util.segInit, but passes the button's data-v as a string (the engine converts it to a number) */
  function segInit(id, initial, onChange) {
    const seg = document.getElementById(id), btns = Array.from(seg.querySelectorAll("button"));
    const set = (v) => btns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(v))));
    btns.forEach(b => b.addEventListener("click", () => { set(b.dataset.v); onChange(b.dataset.v); }));
    set(initial); return set;
  }
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  const f1 = (n) => (Math.round(n * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const ms = (v) => v >= 100 ? nf(v) : f1(v);
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function row(name, sub, p, num, cls, numSub) {
    return '<div class="ap-row' + (cls ? " " + cls : "") + '"><span class="ap-name"><b>' + name + "</b>" + (sub ? '<span class="ap-sub">' + sub + "</span>" : "") +
      '</span><span class="ap-bar"><i style="width:' + Math.max(0.8, Math.min(100, p)).toFixed(1) + '%"></i></span><span class="ap-num">' + num + (numSub ? '<span class="ap-sub">' + numSub + "</span>" : "") + "</span></div>";
  }
  const rng = (a, b, fmt) => { const lo = Math.min(a, b), hi = Math.max(a, b); return fmt(lo) === fmt(hi) ? fmt(lo) : fmt(lo) + "&ndash;" + fmt(hi); };
  function btns(id, list, cur) { $("#" + id).innerHTML = list.map(x => '<button type="button" data-v="' + esc(x[0]) + '">' + x[1] + "</button>").join(""); }

  /* ---------- read/write overlap calculator (rwc) ---------- */
  let rwN = 3, rwW = "Q", rwR = "Q";
  const lvls = (n) => { const q = Math.floor(n / 2) + 1, out = [["1", "ONE"]]; if (n >= 2 && q !== 1) out.push(["Q", "QUORUM (" + q + ")"]); if (n >= 2 && n !== q) out.push(["A", "ALL (" + n + ")"]); return out; };
  const cnt = (n, v) => v === "1" ? 1 : v === "A" ? n : Math.floor(n / 2) + 1;
  function rwSetup() {
    const L = lvls(rwN);
    if (!L.some(x => x[0] === rwW)) rwW = L[L.length > 1 ? 1 : 0][0];
    if (!L.some(x => x[0] === rwR)) rwR = L[L.length > 1 ? 1 : 0][0];
    btns("rwW", L); btns("rwR", L);
    segInit("rwW", rwW, v => { rwW = v; renderRw(); }); segInit("rwR", rwR, v => { rwR = v; renderRw(); });
    renderRw();
  }
  function renderRw() {
    const n = rwN, w = cnt(n, rwW), r = cnt(n, rwR), ok = r + w > n;
    /* worst case: write set = first w replicas, read set = last r replicas */
    let h = "";
    for (let i = 0; i < n; i++) {
      const inW = i < w, inR = i >= n - r;
      const cls = inW && inR ? "tc-both" : inW ? "tc-w" : inR ? "tc-r" : "";
      h += '<div class="tc-rep ' + cls + '"><b>R' + (i + 1) + "</b><span>" + (inW && inR ? "acked the write, read" : inW ? "acked the write" : inR ? "read, may be behind" : "neither") + "</span></div>";
    }
    $("#rwReps").innerHTML = h;
    $("#rwKpi").innerHTML = kpi("R + W", r + " + " + w + " = " + (r + w), ok ? "more than N = " + n : "not more than N = " + n, ok ? "tc-ok" : "tc-bad") +
      kpi("Writes survive", (n - w) + " down", "replicas that may be down") + kpi("Reads survive", (n - r) + " down", "replicas that may be down");
    $("#rwOut").innerHTML = ok ? "<b>Overlap guaranteed.</b> Any " + r + " of " + n + " replicas include at least " + (r + w - n) + " that acknowledged the write, so a read started after the acknowledgement sees it."
      : "<b>No guaranteed overlap.</b> In the worst case drawn here the read asks only replicas that weren't required to have the write" + (r + w === n ? " (they share no replica)" : "") + ". Usually they have it within milliseconds; under load or with a slow node they don't.";
  }

  /* ---------- stale reads, one slow replica (sr) ---------- */
  const ST = {"a":[[["ONE","ONE",396,400],["ONE","QUORUM",1,400],["QUORUM","ONE",400,400],["QUORUM","QUORUM",0,400],["ALL","ONE",0,400],["ONE","ALL",0,400]],[["ONE","ONE",400,400],["ONE","QUORUM",1,400],["QUORUM","ONE",400,400],["QUORUM","QUORUM",0,400],["ALL","ONE",0,400],["ONE","ALL",0,400]]],"b":[[["LOCAL_ONE",0,150,150],["LOCAL_ONE",20,150,150],["LOCAL_ONE",40,1,150],["LOCAL_ONE",60,0,150],["LOCAL_QUORUM",0,150,150],["LOCAL_QUORUM",20,150,150],["LOCAL_QUORUM",40,0,150],["LOCAL_QUORUM",60,0,150],["QUORUM",0,0,60],["QUORUM",20,0,60],["QUORUM",40,0,60],["QUORUM",60,0,60],["EACH_QUORUM",0,0,60],["EACH_QUORUM",20,0,60],["EACH_QUORUM",40,0,60],["EACH_QUORUM",60,0,60]],[["LOCAL_ONE",0,150,150],["LOCAL_ONE",20,150,150],["LOCAL_ONE",40,2,150],["LOCAL_ONE",60,0,150],["LOCAL_QUORUM",0,150,150],["LOCAL_QUORUM",20,150,150],["LOCAL_QUORUM",40,0,150],["LOCAL_QUORUM",60,0,150],["QUORUM",0,0,60],["QUORUM",20,0,60],["QUORUM",40,0,60],["QUORUM",60,0,60],["EACH_QUORUM",0,0,60],["EACH_QUORUM",20,0,60],["EACH_QUORUM",40,0,60],["EACH_QUORUM",60,0,60]]]};
  let srRun = "0";
  function renderSr() {
    const a = ST.a[+srRun];
    $("#srRows").innerHTML = a.map(x => {
      const n = { ONE: 1, QUORUM: 2, ALL: 3 }, ok = n[x[0]] + n[x[1]] > 3;
      return row("W " + x[0] + " · R " + x[1], (n[x[0]] + n[x[1]]) + (ok ? " &gt; 3: overlap" : " &le; 3: no overlap"), x[2] / x[3] * 100, nf(x[2]) + " stale", ok ? "tc-good" : "tc-badrow", "of " + x[3]);
    }).join("");
  }

  /* ---------- latency by level and distance (lt) ---------- */
  const LAT = [[1,0,"ONE",8.75,22.14,4.77,10.99],[1,0,"LOCAL_ONE",7.07,21.42,4.39,12.4],[1,0,"LOCAL_QUORUM",8.16,18.85,5.44,16.84],[1,0,"QUORUM",4.91,11.9,6.89,16.92],[1,0,"EACH_QUORUM",5.85,14.55,6.2,15.39],[1,0,"ALL",5.94,16.96,6.5,14.27],[1,0,"LOCAL_SERIAL",16.2,30.42,7.11,15.64],[1,0,"SERIAL",23.62,40.61,15.2,26.76],[1,10,"ONE",2.4,8.71,2.01,5.55],[1,10,"LOCAL_ONE",2.92,10.64,1.91,7.96],[1,10,"LOCAL_QUORUM",3.99,10.87,2.83,7.57],[1,10,"QUORUM",25.35,30.4,24.84,28.7],[1,10,"EACH_QUORUM",25.74,30.34,25.35,29.22],[1,10,"ALL",25.57,31.96,25.95,32.14],[1,10,"LOCAL_SERIAL",14.52,24.1,6.39,14.27],[1,10,"SERIAL",74.26,80.99,70.15,73.96],[1,40,"ONE",1.79,6.4,1.31,3.21],[1,40,"LOCAL_ONE",2.05,8.9,1.35,3.78],[1,40,"LOCAL_QUORUM",2.4,5.13,2.85,6.99],[1,40,"QUORUM",85.08,88.44,85.55,89.27],[1,40,"EACH_QUORUM",85.28,87.95,85.42,89.07],[1,40,"ALL",85.1,88.63,85.46,87.87],[1,40,"LOCAL_SERIAL",8.73,18.1,3.93,8.31],[1,40,"SERIAL",253.88,256.73,251.04,254.61],[2,0,"ONE",1.54,6.83,1.54,3.81],[2,0,"LOCAL_ONE",1.91,4.65,1.55,4.69],[2,0,"LOCAL_QUORUM",2.01,5.0,1.77,4.17],[2,0,"QUORUM",2.88,5.72,3.12,8.96],[2,0,"EACH_QUORUM",3.19,7.55,3.51,7.92],[2,0,"ALL",2.54,5.06,3.16,6.75],[2,0,"LOCAL_SERIAL",5.94,12.6,3.68,6.93],[2,0,"SERIAL",8.82,19.16,8.12,21.14],[2,10,"ONE",1.18,3.97,1.42,3.19],[2,10,"LOCAL_ONE",1.12,6.0,1.07,3.69],[2,10,"LOCAL_QUORUM",1.83,3.75,2.04,3.58],[2,10,"QUORUM",23.97,26.19,24.14,25.98],[2,10,"EACH_QUORUM",24.19,26.31,24.2,26.7],[2,10,"ALL",24.28,26.2,24.38,26.88],[2,10,"LOCAL_SERIAL",5.09,9.21,3.56,5.11],[2,10,"SERIAL",71.47,76.87,68.48,71.2],[2,40,"ONE",1.24,5.08,1.1,2.78],[2,40,"LOCAL_ONE",1.55,3.63,1.74,3.13],[2,40,"LOCAL_QUORUM",2.14,4.57,2.59,4.83],[2,40,"QUORUM",84.37,86.63,84.65,86.47],[2,40,"EACH_QUORUM",84.52,86.8,85.06,87.54],[2,40,"ALL",85.05,88.37,85.3,89.09],[2,40,"LOCAL_SERIAL",6.69,10.88,2.83,6.07],[2,40,"SERIAL",253.62,257.96,250.17,254.27],[3,0,"ONE",1.21,3.59,1.02,4.1],[3,0,"LOCAL_ONE",1.16,2.2,1.05,4.45],[3,0,"LOCAL_QUORUM",1.78,4.57,1.86,3.84],[3,0,"QUORUM",2.26,4.23,3.2,7.13],[3,0,"EACH_QUORUM",2.33,3.77,2.82,7.63],[3,0,"ALL",2.64,6.48,3.04,9.43],[3,0,"LOCAL_SERIAL",5.99,9.45,3.15,8.51],[3,0,"SERIAL",7.0,16.83,5.51,10.08],[3,10,"ONE",1.36,3.92,1.31,2.78],[3,10,"LOCAL_ONE",1.62,4.35,0.96,5.5],[3,10,"LOCAL_QUORUM",2.05,4.21,2.24,3.95],[3,10,"QUORUM",24.96,26.52,23.79,25.37],[3,10,"EACH_QUORUM",23.97,27.02,24.09,27.63],[3,10,"ALL",23.72,25.14,24.21,27.85],[3,10,"LOCAL_SERIAL",8.41,16.41,3.83,5.11],[3,10,"SERIAL",68.94,72.39,67.34,69.31],[3,40,"ONE",1.34,5.29,1.25,2.41],[3,40,"LOCAL_ONE",1.54,4.57,1.31,3.34],[3,40,"LOCAL_QUORUM",1.88,6.08,1.8,3.96],[3,40,"QUORUM",84.15,86.51,84.23,87.81],[3,40,"EACH_QUORUM",84.26,86.64,84.35,86.94],[3,40,"ALL",84.29,86.71,84.62,87.39],[3,40,"LOCAL_SERIAL",5.15,9.71,3.89,9.36],[3,40,"SERIAL",252.15,257.88,250.0,254.39]];
  const LT_CL = [["ONE", ""], ["LOCAL_ONE", ""], ["LOCAL_QUORUM", "2 in dc1"], ["QUORUM", "4 of 6"], ["EACH_QUORUM", "2 + 2"], ["ALL", "6 of 6"], ["LOCAL_SERIAL", "LWT, Paxos in dc1"], ["SERIAL", "LWT, Paxos across both"]];
  let ltD = "40", ltO = "w", ltP = "50";
  function renderLt() {
    const idx = ltO === "w" ? (ltP === "50" ? 3 : 4) : (ltP === "50" ? 5 : 6);
    const pts = LT_CL.map(c => { const v = LAT.filter(x => x[0] > 1 && x[1] === +ltD && x[2] === c[0]).map(x => x[idx]); return [c, v]; });
    const max = Math.max(...pts.map(p => Math.max(...p[1])));
    $("#ltRows").innerHTML = pts.map(([c, v]) => row(c[0], c[1], Math.max(...v) / max * 100, rng(v[0], v[1], ms) + " ms", /SERIAL/.test(c[0]) ? "tc-lwtrow" : /LOCAL|^ONE/.test(c[0]) ? "tc-good" : "tc-badrow")).join("");
    const get = (cl) => LAT.filter(x => x[0] > 1 && x[1] === +ltD && x[2] === cl).map(x => x[idx]);
    const lq = get("LOCAL_QUORUM"), q = get("QUORUM");
    $("#ltOut").innerHTML = "Round trip " + (+ltD * 2) + " ms: LOCAL_QUORUM <b>" + rng(lq[0], lq[1], ms) + " ms</b>, QUORUM <b>" + rng(q[0], q[1], ms) + " ms</b> (" + (ltO === "w" ? "writes" : "reads") + ", " + (ltP === "50" ? "median" : "p99") + ").";
  }

  /* ---------- reading in the other datacenter (fr) ---------- */
  let frL = "LOCAL_QUORUM";
  function renderFr() {
    const r1 = ST.b[0].filter(x => x[0] === frL), r2 = ST.b[1].filter(x => x[0] === frL);
    $("#frRows").innerHTML = r1.map((x, i) => {
      const y = r2[i], p = Math.max(x[2] / x[3], y[2] / y[3]) * 100;
      return row(x[1] + " ms after the ack", "", p, rng(x[2], y[2], nf) + " stale", p > 50 ? "tc-badrow" : "tc-good", "of " + x[3] + " per run");
    }).join("");
    $("#frOut").innerHTML = /LOCAL/.test(frL) ? "<b>" + frL + "</b> reads only dc2's replicas, which get the write about 40 ms after dc1 acknowledged it." : "<b>" + frL + "</b> waits for replicas in dc1 too, so it sees the write, and costs a WAN round trip (about 85 ms).";
  }

  /* ---------- levels with nodes down (av) ---------- */
  const AV = [["all up","ONE",[1,37.2],[1,36.7]],["all up","LOCAL_ONE",[1,4.0],[1,15.1]],["all up","LOCAL_QUORUM",[1,17.2],[1,18.9]],["all up","QUORUM",[1,12.1],[1,22.9]],["all up","EACH_QUORUM",[1,11.9],[1,12.9]],["all up","ALL",[1,11.1],[1,13.9]],["all up","LOCAL_SERIAL",[1,51.9],[1,18.1]],["all up","SERIAL",[1,52.7],[1,44.3]],["c3 down","ONE",[1,7.0],[1,7.7]],["c3 down","LOCAL_ONE",[1,2.3],[1,6.7]],["c3 down","LOCAL_QUORUM",[1,5.2],[1,4.5]],["c3 down","QUORUM",[1,6.8],[1,11.3]],["c3 down","EACH_QUORUM",[1,8.3],[1,6.3]],["c3 down","ALL",[0,5.7,"Unavailable","Cannot achieve consistency level ALL","{'consistency': 'ALL', 'required_replicas': 6, 'alive_replicas': 5}"],[0,5.2,"Unavailable","Cannot achieve consistency level ALL","{'consistency': 'ALL', 'required_replicas': 6, 'alive_replicas': 5}"]],["c3 down","LOCAL_SERIAL",[1,9.0],[1,7.4]],["c3 down","SERIAL",[1,14.6],[1,17.1]],["c2 and c3 down","ONE",[1,5.0],[1,6.1]],["c2 and c3 down","LOCAL_ONE",[1,3.2],[1,5.0]],["c2 and c3 down","LOCAL_QUORUM",[0,2.0,"Unavailable","Cannot achieve consistency level LOCAL_QUORUM","{'consistency': 'LOCAL_QUORUM', 'required_replicas': 2, 'alive_replicas': 1}"],[0,2.1,"Unavailable","Cannot achieve consistency level LOCAL_QUORUM","{'consistency': 'LOCAL_QUORUM', 'required_replicas': 2, 'alive_replicas': 1}"]],["c2 and c3 down","QUORUM",[1,9.4],[1,8.2]],["c2 and c3 down","EACH_QUORUM",[0,2.5,"Unavailable","Cannot achieve consistency level EACH_QUORUM in DC dc1","{'consistency': 'EACH_QUORUM', 'required_replicas': 2, 'alive_replicas': 0}"],[0,1.5,"Unavailable","Cannot achieve consistency level EACH_QUORUM in DC dc1","{'consistency': 'EACH_QUORUM', 'required_replicas': 2, 'alive_replicas': 0}"]],["c2 and c3 down","ALL",[0,3.4,"Unavailable","Cannot achieve consistency level ALL","{'consistency': 'ALL', 'required_replicas': 6, 'alive_replicas': 4}"],[0,4.4,"Unavailable","Cannot achieve consistency level ALL","{'consistency': 'ALL', 'required_replicas': 6, 'alive_replicas': 4}"]],["c2 and c3 down","LOCAL_SERIAL",[0,1.9,"Unavailable","Cannot achieve consistency level LOCAL_SERIAL","{'consistency': 'LOCAL_SERIAL', 'required_replicas': 2, 'alive_replicas': 1}"],[0,2.5,"Unavailable","Cannot achieve consistency level LOCAL_SERIAL","{'consistency': 'LOCAL_SERIAL', 'required_replicas': 2, 'alive_replicas': 1}"]],["c2 and c3 down","SERIAL",[1,28.9],[1,33.9]],["dc2 cut, not yet marked down","ONE",[1,5.0],[1,4.7]],["dc2 cut, not yet marked down","LOCAL_ONE",[1,3.0],[1,4.5]],["dc2 cut, not yet marked down","LOCAL_QUORUM",[1,6.4],[1,11.5]],["dc2 cut, not yet marked down","QUORUM",[0,2002.7,"WriteTimeout","Operation timed out - received only 3 responses.","{'consistency': 'QUORUM', 'required_responses': 4, 'received_responses': 3, 'write_type': 'SIMPLE'}"],[0,5003.1,"ReadTimeout","Operation timed out - received only 2 responses.","{'consistency': 'QUORUM', 'required_responses': 4, 'received_responses': 2}"]],["dc2 cut, not yet marked down","EACH_QUORUM",[0,2002.1,"WriteTimeout","Operation timed out - received only 3 responses.","{'consistency': 'EACH_QUORUM', 'required_responses': 4, 'received_responses': 3, 'write_type': 'SIMPLE'}"],[0,5002.7,"ReadTimeout","Operation timed out - received only 2 responses.","{'consistency': 'EACH_QUORUM', 'required_responses': 4, 'received_responses': 2}"]],["dc2 cut, not yet marked down","ALL",[0,2002.5,"WriteTimeout","Operation timed out - received only 3 responses.","{'consistency': 'ALL', 'required_responses': 6, 'received_responses': 3, 'write_type': 'SIMPLE'}"],[0,5003.2,"ReadTimeout","Operation timed out - received only 3 responses.","{'consistency': 'ALL', 'required_responses': 6, 'received_responses': 3}"]],["dc2 cut, not yet marked down","LOCAL_SERIAL",[1,48.3],[1,23.7]],["dc2 cut, not yet marked down","SERIAL",[0,2003.2,"WriteTimeout","CAS operation timed out: received 3 of 4 required responses after 0 contention retries","{'consistency': 'SERIAL', 'required_responses': 4, 'received_responses': 3, 'write_type': 'CAS'}"],[0,3.1,"Unavailable","Cannot achieve consistency level SERIAL","{'consistency': 'SERIAL', 'required_replicas': 4, 'alive_replicas': 3}"]],["dc2 cut, marked down","ONE",[1,3.1],[1,4.4]],["dc2 cut, marked down","LOCAL_ONE",[1,2.4],[1,3.6]],["dc2 cut, marked down","LOCAL_QUORUM",[1,4.4],[1,6.2]],["dc2 cut, marked down","QUORUM",[0,2.5,"Unavailable","Cannot achieve consistency level QUORUM","{'consistency': 'QUORUM', 'required_replicas': 4, 'alive_replicas': 3}"],[0,1.1,"Unavailable","Cannot achieve consistency level QUORUM","{'consistency': 'QUORUM', 'required_replicas': 4, 'alive_replicas': 3}"]],["dc2 cut, marked down","EACH_QUORUM",[0,1.3,"Unavailable","Cannot achieve consistency level EACH_QUORUM in DC dc2","{'consistency': 'EACH_QUORUM', 'required_replicas': 2, 'alive_replicas': 0}"],[0,1.2,"Unavailable","Cannot achieve consistency level EACH_QUORUM in DC dc2","{'consistency': 'EACH_QUORUM', 'required_replicas': 2, 'alive_replicas': 0}"]],["dc2 cut, marked down","ALL",[0,1.0,"Unavailable","Cannot achieve consistency level ALL","{'consistency': 'ALL', 'required_replicas': 6, 'alive_replicas': 3}"],[0,0.9,"Unavailable","Cannot achieve consistency level ALL","{'consistency': 'ALL', 'required_replicas': 6, 'alive_replicas': 3}"]],["dc2 cut, marked down","LOCAL_SERIAL",[1,11.7],[1,11.7]],["dc2 cut, marked down","SERIAL",[0,1.9,"Unavailable","Cannot achieve consistency level SERIAL","{'consistency': 'SERIAL', 'required_replicas': 4, 'alive_replicas': 3}"],[0,1.3,"Unavailable","Cannot achieve consistency level SERIAL","{'consistency': 'SERIAL', 'required_replicas': 4, 'alive_replicas': 3}"]]];
  const AV_CASES = [["all up", "All up"], ["c3 down", "c3 down"], ["c2 and c3 down", "c2 and c3 down"], ["dc2 cut, not yet marked down", "Link cut, first seconds"], ["dc2 cut, marked down", "Link cut, dc2 marked down"]];
  let avC = "c2 and c3 down", avSel = null;
  function cell(x, key) {
    if (x[0]) return '<td class="tc-yes">OK <span class="muted small">' + f1(x[1]) + " ms</span></td>";
    return '<td class="tc-no"><button type="button" class="tc-errbtn" data-k="' + esc(key) + '">' + (x[2] === "Unavailable" ? "Unavailable" : x[2]) + ' <span class="small">' + (x[1] >= 1000 ? f1(x[1] / 1000) + " s" : f1(x[1]) + " ms") + "</span></button></td>";
  }
  function renderAv() {
    const rows = AV.filter(r => r[0] === avC);
    $("#avRows").innerHTML = rows.map(r => "<tr><th><code>" + r[1] + "</code></th>" + cell(r[2], r[1] + "|w") + cell(r[3], r[1] + "|r") + "</tr>").join("");
    $("#avRows").querySelectorAll(".tc-errbtn").forEach(b => b.addEventListener("click", () => { avSel = b.dataset.k; showAvErr(); }));
    const first = rows.find(r => !r[2][0] || !r[3][0]);
    avSel = first ? first[1] + (first[2][0] ? "|r" : "|w") : null; showAvErr();
  }
  function showAvErr() {
    if (!avSel) { $("#avOut").innerHTML = "Every level succeeded."; return; }
    const [cl, wr] = avSel.split("|"), r = AV.find(x => x[0] === avC && x[1] === cl), x = wr === "w" ? r[2] : r[3];
    $("#avOut").innerHTML = "<b>" + cl + " " + (wr === "w" ? "write" : "read") + ":</b> " + esc(x[2]) + ': "' + esc(x[3]) + '" ' + esc(x[4] || "");
  }

  /* ---------- how a replica catches up (cu) ---------- */
  const HR = {"hints":{"write_s":23.6,"hints_kb":{"c1":"7168","c2":"7168"},"replay_s_after_up":52.5},"nohints":{"c3_partitions_before_repair":["0"],"repair_s":4.4,"c3_partitions_after_repair":["96278"]}};
  const CU_TX = {"hints":"-- terminal B (cqlsh on c1), c2 and c3 stopped\nCONSISTENCY ONE;\nConsistency level set to ONE.\n\nINSERT INTO lab.carts (id, item) VALUES (2, 'lamp');\n\n-- terminal A\nsleep 12; docker exec c1 ls -l /var/lib/cassandra/hints\ntotal 8\n-rw-r--r-- 1 cassandra cassandra 183 Dec 22 13:00 546c9314-3296-423e-b4ef-947948a7f7e7-1797944425478-2.hints\n-rw-r--r-- 1 cassandra cassandra 113 Dec 22 13:00 717931ab-655f-4bfa-88c9-c04e12d892cd-1797944435477-2.hints\n\ndocker start c2 c3; wait_up 3\nc2\nc3\n3 nodes up\n\nsleep 15; docker exec c1 grep 'Finished hinted handoff' /var/log/cassandra/system.log | cut -c1-140\nINFO  [HintsDispatcher:1] 2026-12-22T13:01:05,828 HintsDispatchExecutor.java:300 - Finished hinted handoff of file 717931ab-655f-4bfa-88c9-c\nINFO  [HintsDispatcher:2] 2026-12-22T13:01:05,832 HintsDispatchExecutor.java:300 - Finished hinted handoff of file 546c9314-3296-423e-b4ef-9\n\ndump c3\n\"key\" : [ \"1\" ]\n\"key\" : [ \"2\" ]","rr":"-- terminal A: hints off on c1 and c2, c3 stopped, row 3 written at QUORUM, c3 started again\ndocker start c3; wait_up 3\nc3\n3 nodes up\n\ndump c3\n\"key\" : [ \"1\" ]\n\"key\" : [ \"2\" ]\n\n-- terminal B: CONSISTENCY ALL; TRACING ON; SELECT * FROM lab.carts WHERE id = 3;  (trace trimmed; µs counted from when the request reached that node)\nc1     3858 µs  reading digest from c2\nc1     4148 µs  reading digest from c3\nc3    28447 µs  Read 0 live rows and 0 tombstone cells\nc1    62052 µs  Digest mismatch: Mismatch for key DecoratedKey(9010454139840013625, 00000003)\nc1    66049 µs  Enqueuing full data read to Full(c2, …)\nc1    69033 µs  Enqueuing full data read to Full(c3, …)\nc3     1035 µs  Read 0 live rows and 0 tombstone cells\nc1   109319 µs  Sending read-repair-mutation to Full(c3, …)\nc3       16 µs  READ_REPAIR_REQ message received from c1\nc3      696 µs  Adding to carts memtable\nc1   121462 µs  Request complete\n\n-- terminal A\ndump c3\n\"key\" : [ \"1\" ]\n\"key\" : [ \"2\" ]\n\"key\" : [ \"3\" ]","repair":"-- terminal A: c3 stopped, rows 10 to 14 written at QUORUM, c3 started (hints still off)\ndocker stop c3; until docker exec c1 nodetool status | grep -q '^DN'; do sleep 1; done; echo c3 is down\nc3\nc3 is down\n\nfor i in 10 11 12 13 14; do docker exec c1 cqlsh -e \"CONSISTENCY QUORUM; INSERT INTO lab.carts (id, item) VALUES ($i, 'item$i');\"; done\nConsistency level set to QUORUM.   (five times)\n\ndocker start c3; wait_up 3\nc3\n3 nodes up\n\ndump c3\n\"key\" : [ \"1\" ]\n\"key\" : [ \"2\" ]\n\"key\" : [ \"3\" ]\n\ndocker exec c3 nodetool repair --full lab | tail -3\n[2026-12-22 13:02:14,716] Repair command #1 finished in 0 seconds\n[2026-12-22 13:02:14,728] condition satisfied queried for parent session status and discovered repair completed.\n[2026-12-22 13:02:14,728] Repair completed successfully\n\ndump c3\n\"key\" : [ \"1\" ]\n\"key\" : [ \"10\" ]\n\"key\" : [ \"11\" ]\n\"key\" : [ \"12\" ]\n\"key\" : [ \"13\" ]\n\"key\" : [ \"14\" ]\n\"key\" : [ \"2\" ]\n\"key\" : [ \"3\" ]"};
  let cuV = "hints";
  function renderCu() {
    const h = HR.hints, n = HR.nohints;
    if (cuV === "hints") $("#cuKpi").innerHTML = kpi("Writes c3 missed", "100,000", "at QUORUM, " + f1(h.write_s) + " s") + kpi("Hints on c1 / c2", f1(+h.hints_kb.c1 / 1024) + " / " + f1(+h.hints_kb.c2 / 1024) + " MiB", "one file per target node") + kpi("All replayed", f1(h.replay_s_after_up) + " s", "after c3 was up again");
    if (cuV === "rr") $("#cuKpi").innerHTML = kpi("Rows c3 missed", "1", "hints switched off") + kpi("Read at ALL", "1 partition", "repaired before the answer") + kpi("Other rows", "untouched", "until read or repaired");
    if (cuV === "repair") $("#cuKpi").innerHTML = kpi("c3 partitions before", nf(+n.c3_partitions_before_repair[0]), "hints off, 100,000 missed") + kpi("nodetool repair --full", f1(n.repair_s) + " s", "on c3, for that table") + kpi("c3 partitions after", "about " + nf(+n.c3_partitions_after_repair[0]), "estimate from tablestats");
    $("#cuOut").textContent = CU_TX[cuV];
    $("#cuWhy").innerHTML = { hints: "c1 kept the missed writes as hints and replayed them when gossip marked the node up. Nothing to run, but only for outages shorter than <code>max_hint_window</code>, and only if the coordinator that holds the hints survives.",
      rr: "The read at ALL found c3's digest different, read the full data, and sent c3 a read-repair mutation before answering. Only the partition that was read is fixed.",
      repair: "Repair compared Merkle trees of every range on the three replicas and streamed only what differed. It fixes everything a node missed, including deletes, which is why it has to run within <code>gc_grace_seconds</code>." }[cuV];
  }

  /* ---------- clock skew (sk) ---------- */
  const SK = {"gaps":[{"gap_s":0.5,"keys":20,"later_write_kept":0,"example_wt":1797942960655241,"example_item":"from B (clock right)"},{"gap_s":1.0,"keys":20,"later_write_kept":0,"example_wt":1797942961328503,"example_item":"from B (clock right)"},{"gap_s":1.9,"keys":20,"later_write_kept":0,"example_wt":1797942962466952,"example_item":"from B (clock right)"},{"gap_s":2.1,"keys":20,"later_write_kept":20,"example_wt":1797942964668735,"example_item":"from A (clock 2 s behind)"},{"gap_s":3.0,"keys":20,"later_write_kept":20,"example_wt":1797942967800442,"example_item":"from A (clock 2 s behind)"}],"delete":{"after_delete":"book","wt":1797942969904138},"tie":"zebra"};
  let skG = "1";
  function renderSk() {
    const g = SK.gaps[+skG];
    $("#skKpi").innerHTML = kpi("A writes after B by", f1(g.gap_s) + " s", "A's clock is 2 s behind") + kpi("A's later write kept", g.later_write_kept + " of " + g.keys, g.later_write_kept ? "A's timestamp is now larger" : "silently discarded", g.later_write_kept ? "tc-ok" : "tc-bad") +
      kpi("Value read back", esc(g.example_item), "writetime " + g.example_wt);
    $("#skOut").innerHTML = "Delete from A one second after B's insert: the row still reads <b>" + esc(SK.delete.after_delete) + "</b>. Three inserts with the same timestamp (apple, zebra, banana): the row reads <b>" + esc(SK.tie) + "</b>.";
  }

  /* ---------- lightweight transactions (lw) ---------- */
  const LW = {"v1":{"tag":"v1","latency":[{"delay":0,"serial":"LOCAL_SERIAL","w50":13.11,"w99":30.92,"r50":6.07,"r99":16.3},{"delay":0,"serial":"SERIAL","w50":15.38,"w99":29.47,"r50":12.21,"r99":22.15},{"delay":10,"serial":"LOCAL_SERIAL","w50":10.38,"w99":19.2,"r50":6.46,"r99":11.95},{"delay":10,"serial":"SERIAL","w50":73.32,"w99":80.78,"r50":69.88,"r99":75.3},{"delay":40,"serial":"LOCAL_SERIAL","w50":8.36,"w99":14.96,"r50":5.57,"r99":10.6},{"delay":40,"serial":"SERIAL","w50":253.47,"w99":257.38,"r50":251.08,"r99":255.59}],"tput":{"plain":1061,"lwt":322},"race":{"plain":{"names":300,"clients":8,"told_success":2400,"names_with_several_winners":300,"errors":0},"lwt":{"names":300,"clients":8,"told_success":300,"names_with_several_winners":0,"errors":4}},"counter":{"plain":{"ok":7663,"rejected":0,"timeout":0,"other":0,"final":1338},"cas":{"ok":831,"rejected":982,"timeout":0,"other":32,"final":834}}},"v2":{"tag":"v2","latency":[{"delay":0,"serial":"LOCAL_SERIAL","w50":10.15,"w99":25.73,"r50":3.12,"r99":13.37},{"delay":0,"serial":"SERIAL","w50":14.21,"w99":28.37,"r50":11.79,"r99":31.37},{"delay":10,"serial":"LOCAL_SERIAL","w50":7.34,"w99":13.49,"r50":2.95,"r99":6.44},{"delay":10,"serial":"SERIAL","w50":48.58,"w99":59.33,"r50":25.32,"r99":28.41},{"delay":40,"serial":"LOCAL_SERIAL","w50":7.85,"w99":14.21,"r50":3.36,"r99":9.84},{"delay":40,"serial":"SERIAL","w50":169.16,"w99":172.43,"r50":85.94,"r99":89.12}],"tput":{"plain":1094,"lwt":416},"race":{"plain":{"names":300,"clients":8,"told_success":2400,"names_with_several_winners":300,"errors":0},"lwt":{"names":300,"clients":8,"told_success":300,"names_with_several_winners":0,"errors":0}},"counter":{"plain":{"ok":9210,"rejected":0,"timeout":0,"other":0,"final":1507},"cas":{"ok":940,"rejected":3782,"timeout":0,"other":0,"final":940}}}};
  let lwP = "v1", lwV = "race";
  function renderLw() {
    const d = LW[lwP]; let k = "", r = "", o = "";
    if (lwV === "race") {
      const p = d.race.plain, l = d.race.lwt;
      k = kpi("Plain INSERT", nf(p.told_success), "clients told \"done\" for " + p.names + " names", "tc-bad") + kpi("INSERT … IF NOT EXISTS", nf(l.told_success), "exactly one per name", "tc-ok") + kpi("Errors", nf(l.errors), l.errors ? "LWT attempts that ended without an answer" : "none");
      o = "Plain inserts are blind upserts (lesson V.10): every client is told it succeeded, and the last timestamp silently owns the name. " + p.names_with_several_winners + " of " + p.names + " names had several \"winners\".";
    } else if (lwV === "ctr") {
      const p = d.counter.plain, c = d.counter.cas;
      k = kpi("Read, then write v + 1", nf(p.ok) + " claimed", "final value " + nf(p.final) + ": " + nf(p.ok - p.final) + " lost", "tc-bad") +
        kpi("Serial read, then IF v = old", nf(c.ok) + " applied", "final value " + nf(c.final), "tc-ok") + kpi("Rejected / unknown", nf(c.rejected) + " / " + nf(c.other), "condition failed / result unknown");
      o = c.other ? "On this cluster " + c.other + " attempts ended with \"CAS operation result is unknown - proposal accepted by 1 but not a quorum\". The final value is " + (c.final - c.ok) + " higher than the confirmed count: some unknowns had applied." : "No attempt ended with an unknown result on this run; every increment the final value shows was confirmed.";
    } else if (lwV === "lat") {
      const max = Math.max(...d.latency.map(x => x.w50));
      r = d.latency.map(x => row(x.serial + " · " + (x.delay * 2) + " ms RTT", "insert IF NOT EXISTS; serial read " + ms(x.r50) + " ms", x.w50 / max * 100, ms(x.w50) + " ms", x.serial === "SERIAL" ? "tc-badrow" : "tc-good", "p99 " + ms(x.w99))).join("");
      const s40 = d.latency.find(x => x.delay === 40 && x.serial === "SERIAL");
      o = "At an 80 ms round trip a SERIAL insert took " + ms(s40.w50) + " ms (" + f1(s40.w50 / 80) + " round trips) and a SERIAL read " + ms(s40.r50) + " ms.";
    } else {
      k = kpi("Plain INSERT", nf(d.tput.plain) + "/s", "LOCAL_QUORUM, 16 in flight") + kpi("INSERT … IF NOT EXISTS", nf(d.tput.lwt) + "/s", "LOCAL_SERIAL, 16 in flight") + kpi("Ratio", f1(d.tput.plain / d.tput.lwt) + "×", "fewer writes per second with LWT");
      o = "One Python client on the same 4 vCPU VM as six nodes, so both numbers are low in absolute terms; the ratio is the point.";
    }
    $("#lwKpi").innerHTML = k; $("#lwRows").innerHTML = r; $("#lwOut").innerHTML = o;
  }

  const CARDS = [
    ["Replication factor vs consistency level", "RF (per keyspace and datacenter): how many replicas hold each partition. CL (per request): how many of them must answer before the coordinator replies."],
    ["Does a write at ONE reach only one replica?", "No. Every write is sent to every live replica in every datacenter; ONE only means the coordinator replies after the first acknowledgement."],
    ["How does a QUORUM read use its replicas?", "One replica returns the data, the others a digest. If a digest differs, the coordinator reads full data, merges by timestamp, repairs the stale replicas (blocking read repair) and then answers."],
    ["QUORUM with RF 3 + 3 in two datacenters", "&lfloor;6/2&rfloor; + 1 = 4 replicas, so at least one from the remote DC: every request pays a WAN round trip (about 85 ms at an 80 ms RTT in our runs)."],
    ["R + W &gt; N", "If the replicas a read asks plus those a write waited for exceed the replication factor, they overlap, so a read started after the acknowledgement sees the write. RF 3: QUORUM + QUORUM, ONE + ALL, ALL + ONE."],
    ["What R + W &gt; N doesn't give you", "Linearizability: failed writes aren't rolled back, concurrent writes resolve by timestamp, and check-then-act races remain. Only LWT serializes per partition."],
    ["LOCAL_QUORUM writes, reader in the other DC", "Not covered. The remote DC gets the write about one one-way delay later; our LOCAL reads in dc2 were all stale up to 20 ms after the ack and nearly all fresh from 40 ms (80 ms RTT)."],
    ["Guaranteed fresh reads in any DC", "EACH_QUORUM writes with LOCAL_QUORUM reads (2 + 2 in each DC), or LOCAL_QUORUM writes with EACH_QUORUM reads. LOCAL_QUORUM + QUORUM is 2 + 4 = 6, not more than 6."],
    ["Unavailable vs WriteTimeout", "Unavailable: the coordinator knew too few replicas were up and wrote nothing. Timeout: replicas were asked; the write may be stored on some. Retry a timeout only if the write is idempotent."],
    ["What a cut link between DCs did to QUORUM", "First a 2 s WriteTimeout (\"received only 3 responses\", so the write sits in dc1), then after about 25 s, when dc2 was marked down, an instant Unavailable. LOCAL_QUORUM kept working."],
    ["Hinted handoff", "The coordinator stores the mutation for a down replica and replays it when gossip sees the node up. Limits: max_hint_window (3 h), hints expire with the smallest gc_grace_seconds, and they live only on that coordinator."],
    ["Read repair since Cassandra 4.0", "Only on reads that compare several replicas; blocking by default (read_repair = 'BLOCKING'), which gives monotonic quorum reads. read_repair_chance (background repair) was removed."],
    ["Anti-entropy repair", "nodetool repair: replicas build Merkle trees per range, compare them and stream only differing ranges. Must cover every table within gc_grace_seconds (10 days by default)."],
    ["Who sets a cell's timestamp?", "Normally the client driver, from the application server's clock (protocol v3+); otherwise the coordinator. The largest timestamp wins on every replica."],
    ["Equal timestamps", "The larger value wins, compared byte by byte, so every replica chooses the same: zebra beat apple and banana in our run, whatever the order."],
    ["A client clock 2 s behind", "Its writes that land within 2 s of another client's newer-clock write are silently discarded, and its deletes may delete nothing. In our run 0 of 20 overwrites survived at gaps up to 1.9 s; all 20 at 2.1 s."],
    ["Lightweight transaction", "INSERT … IF NOT EXISTS, UPDATE … IF …: Paxos among the partition's replicas, so check and write are one step. Single partition only; returns [applied] and, on false, the current row."],
    ["SERIAL vs LOCAL_SERIAL", "The Paxos quorum: all replicas (crosses DCs) or the local datacenter's. The statement's normal consistency level is used for the commit."],
    ["Paxos v1 vs v2", "v1 (5.0 default): 4 round trips for a write, 3 for a read. v2 (4.1+, paxos_variant: v2): 2 and 1–2. At 80 ms RTT: SERIAL insert about 250 ms (v1) vs 170 ms (v2)."],
    ["\"CAS operation result is unknown\"", "The proposal was accepted by some replicas but not a quorum; a later round may complete it. Read at SERIAL to learn the outcome; don't blindly retry a non-idempotent change."]
  ];
  const QS = [
    { id: "tc-q1", type: "single", diff: 1, stem: "<p>A table has RF 3 in one datacenter. A client writes at <code>ONE</code> and the write is acknowledged. How many replicas receive it?</p>",
      options: [["One: the level decides how many replicas the write is sent to", "The level decides how many acknowledgements the coordinator waits for, not where the write goes."],
                ["Two, because one replica is kept as a spare", "There are no spare replicas; all three hold the partition."],
                ["All three that are up; the coordinator replied after the first acknowledgement", "Correct. Writes go to every live replica. ONE only shortens the wait, and a replica that is down gets a hint."],
                ["Only the coordinator, until repair runs", "The coordinator may not even be a replica; it forwards the write to all of them at once."]], correct: [2],
      explain: "Writes are sent to all replicas regardless of level; reads ask only as many as the level needs." },
    { id: "tc-q2", type: "single", diff: 1, stem: "<p>RF 3. Which pair of write and read levels guarantees that a read started after a write's acknowledgement sees it?</p>",
      options: [["ONE write, QUORUM read", "1 + 2 = 3, not more than 3. Our run saw one stale read in 400 with a slow replica."],
                ["QUORUM write, ONE read", "2 + 1 = 3. With one replica 20 ms behind, this pair was stale 400 times out of 400."],
                ["ONE write, ONE read", "1 + 1 = 2: no overlap at all."],
                ["QUORUM write, QUORUM read", "Correct. 2 + 2 = 4 &gt; 3, so the read set always contains a replica that acknowledged the write. Zero stale reads in 800 tries."]], correct: [3],
      explain: "R + W &gt; N is the rule. ALL + ONE and ONE + ALL also satisfy it, at the cost of availability." },
    { id: "tc-q3", type: "single", diff: 2, stem: "<p>RF 3 in dc1 and 3 in dc2, client in dc1, 80 ms round trip between the datacenters. Roughly what median write latency did <code>QUORUM</code> show in our runs, against <code>LOCAL_QUORUM</code>?</p>",
      options: [["About 85 ms against about 2 ms", "Correct. QUORUM needs 4 of 6, so one answer must come from dc2: one WAN round trip. LOCAL_QUORUM waits for two local replicas."],
                ["About the same, because both wait for two replicas", "QUORUM counts all six replicas, so it needs four."],
                ["About 170 ms, because the write crosses the WAN twice", "One round trip: the write goes over and the acknowledgement comes back."],
                ["About 40 ms, half the round trip", "The coordinator must hear back from dc2, a full round trip."]], correct: [0],
      explain: "EACH_QUORUM and ALL cost the same round trip: they all wait for the first dc2 answers, which arrive together." },
    { id: "tc-q4", type: "single", diff: 2, stem: "<p>Writes go to dc1 at <code>LOCAL_QUORUM</code>. A service in dc2 reads at <code>LOCAL_QUORUM</code> 20 ms after the acknowledgement (80 ms round trip). What did our runs show?</p>",
      options: [["Always fresh, because LOCAL_QUORUM + LOCAL_QUORUM overlap", "They overlap only within one datacenter; dc2's replicas are a different set."],
                ["Always stale: the write hadn't reached dc2 yet", "Correct. 150 of 150 stale at 0 and 20 ms in both runs; from 40 ms, almost all fresh."],
                ["Stale about half the time", "The arrival time is set by the 40 ms one-way delay, so below it the reads were stale every time."],
                ["An error, because LOCAL_QUORUM can't read data written in another DC", "It reads whatever dc2's replicas hold; they just didn't have the write yet."]], correct: [1],
      explain: "To guarantee fresh reads in the other DC, write at EACH_QUORUM or read at EACH_QUORUM, and pay the WAN on that side." },
    { id: "tc-q5", type: "single", diff: 2, stem: "<p>Two of dc1's three nodes are down (RF 3 + 3, coordinator c1 in dc1). Which level still succeeded in our test?</p>",
      options: [["LOCAL_QUORUM", "Needs 2 of dc1's 3; only c1 was up: Unavailable."],
                ["EACH_QUORUM", "Needs 2 in each DC: \"Cannot achieve consistency level EACH_QUORUM in DC dc1\"."],
                ["LOCAL_SERIAL", "Paxos in dc1 needs 2 of 3: Unavailable."],
                ["QUORUM", "Correct. 4 of 6: c1 plus dc2's three. SERIAL succeeded for the same reason."]], correct: [3],
      explain: "QUORUM counts replicas across datacenters, so it can survive losing most of one DC, at the cost of WAN latency on every request." },
    { id: "tc-q6", type: "single", diff: 2, stem: "<p>A <code>QUORUM</code> write fails with <code>WriteTimeout ... received only 3 responses ... required_responses: 4</code>. What should the application assume?</p>",
      options: [["The write is stored on the three replicas that answered and will spread; the outcome is not a rollback", "Correct. Timeouts aren't rollbacks. Three replicas have it and hints or repair will deliver it to the rest. Retry only if the write is idempotent."],
                ["Nothing was written, so retrying any write is safe", "That is true of Unavailable, not of a timeout."],
                ["Cassandra rolled the write back on the three replicas", "Cassandra has no rollback for plain writes."],
                ["The data is lost and must be rewritten at ALL", "It is stored; ALL would just fail more often."]], correct: [0],
      explain: "Unavailable means nothing was attempted; a timeout means \"unknown, probably stored somewhere\"." },
    { id: "tc-q7", type: "single", diff: 2, stem: "<p>A node was down for five hours (default settings). It comes back. What brings it up to date?</p>",
      options: [["Hints replay everything it missed", "Coordinators stop storing hints for a node after max_hint_window, 3 hours by default."],
                ["Read repair fixes the whole table on its first read", "Read repair fixes only the partitions that are read at a level that compares replicas."],
                ["Hints for the first three hours, then a full repair of that node for the rest (and for safety)", "Correct. After the hint window, only anti-entropy repair can bring back everything, and it must happen within gc_grace_seconds to avoid resurrecting deletes."],
                ["Nothing is needed: QUORUM reads hide the difference forever", "They hide it while two good replicas are up; lose one and the stale node may answer."]], correct: [2],
      explain: "Hints cover short outages, read repair covers what is read, repair covers everything." },
    { id: "tc-q8", type: "single", diff: 2, stem: "<p>Client B writes <code>status='paid'</code>. One second later client A, whose clock is 2 s behind, writes <code>status='refunded'</code>. Both succeed at QUORUM. What do reads return?</p>",
      options: [["'refunded', because it was written last", "Arrival order doesn't matter; the timestamp does."],
                ["'paid', because B's timestamp is larger", "Correct. A's write carries a timestamp 1 s older than B's and is silently discarded on every replica. In our run 0 of 20 such overwrites survived."],
                ["Either, depending on which replica answers", "All replicas apply the same rule, so they converge on the same value."],
                ["An error, because the writes conflict", "Cassandra never reports a conflict; last write (by timestamp) wins."]], correct: [1],
      explain: "Fixes: NTP with alerts, immutable rows instead of overwrites, or an LWT when the database must order competing writes." },
    { id: "tc-q9", type: "single", diff: 2, stem: "<p>Eight clients race to register the same user name. Which approach made exactly one of them succeed in our test?</p>",
      options: [["A QUORUM read to check, then a QUORUM insert", "Another client can insert between the check and the insert; QUORUM doesn't serialize."],
                ["Plain INSERT at ALL", "Inserts are blind upserts at any level: all 8 were told \"done\" (2,400 for 300 names)."],
                ["INSERT … IF NOT EXISTS", "Correct. Paxos made the check and the write one step: exactly 300 successes for 300 names."],
                ["A batch of the check and the insert", "A batch has no read; only a conditional batch runs Paxos."]], correct: [2],
      explain: "Uniqueness needs a conditional write. The cost: several round trips and about a third of the throughput in our runs." },
    { id: "tc-q10", type: "single", diff: 3, stem: "<p>An <code>UPDATE … IF v = 5</code> returns \"CAS operation result is unknown - proposal accepted by 1 but not a quorum\". What is the right next step?</p>",
      options: [["Read the row at SERIAL to find out whether the update applied", "Correct. A later Paxos round may complete the accepted proposal. On our v1 counter, 3 of 32 unknowns had in fact applied."],
                ["Retry the same update at once", "If it applied, the retry's condition fails or, for a non-conditional change, applies twice; find out first."],
                ["Assume it failed: Paxos rolls back incomplete proposals", "An accepted proposal can be completed by the next round; it isn't rolled back."],
                ["Read at ONE, which is fastest", "A read at ONE can miss an in-progress Paxos value; SERIAL finishes or observes it."]], correct: [0],
      explain: "Treat unknown like a timeout on a non-idempotent write: learn the state with a serial read before acting again." }
  ];
  const OES = [
    { id: "tc-oe1", code: "W", label: "Mechanism", diff: 1, prompt: "How do you get strong consistency in Cassandra?",
      model: "<p><b>Middle:</b> Pick consistency levels so the replicas a read asks overlap the replicas a write waited for: R + W &gt; RF. With RF 3, QUORUM writes and QUORUM reads (2 + 2 &gt; 3) mean a read started after a write is acknowledged sees it, and each still tolerates one node down. For multi-DC, LOCAL_QUORUM both ways gives that inside one datacenter.</p><p><b>Senior:</b> That is read-your-writes for acknowledged writes, not linearizability. Failed writes aren't rolled back (a timeout may be stored on some replicas), concurrent writes are resolved by the largest timestamp, so clock skew can drop a later write, and check-then-act races remain. Blocking read repair (the 4.0 default) keeps quorum reads monotonic. For a single winner per partition (uniqueness, compare-and-set) use a lightweight transaction: Paxos, SERIAL or LOCAL_SERIAL, several round trips; in our runs about a third of the throughput and three WAN round trips on v1 across 80 ms. Across datacenters, decide whether other DCs must read fresh: then EACH_QUORUM writes with LOCAL_QUORUM reads.</p>",
      must: ["R + W &gt; RF, QUORUM + QUORUM with RF 3", "LOCAL_QUORUM for one DC"], nice: ["Tolerates one node down", "Writes go to all replicas"], senior: ["Not linearizable: no rollback, LWW, races", "LWT for single-winner operations and its cost", "Blocking read repair"], flags: ["\"Use ALL\"", "\"Cassandra is AP so you can't\""], follow: ["What does a write timeout leave behind?", "Why isn't QUORUM enough for user name registration?"] },
    { id: "tc-oe2", code: "D", label: "Design", diff: 2, prompt: "Choose consistency levels for a system running in two datacenters.",
      model: "<p><b>Middle:</b> NetworkTopologyStrategy with RF 3 in each DC, datacenter-aware driver with a fixed local DC, LOCAL_QUORUM for reads and writes. Each DC is strongly consistent for its own clients, no request waits on the WAN, and a whole DC can fail.</p><p><b>Senior:</b> Avoid QUORUM: with 3 + 3 it needs 4 replicas, so every request pays a WAN round trip (85 ms against 2 ms at an 80 ms RTT in our runs) and fails when the link does. Ask which data must be visible in the other DC immediately: for that, write at EACH_QUORUM (one WAN round trip, unavailable if either DC loses quorum) and read LOCAL_QUORUM; everything else accepts that the other DC sees writes about one one-way delay later (our dc2 reads were all stale up to 20 ms after the ack, nearly all fresh from 40 ms). Logs and metrics can go LOCAL_ONE. Uniqueness uses LWT with LOCAL_SERIAL if one DC owns that data, SERIAL if not (250 ms on Paxos v1, 170 ms on v2 at 80 ms RTT). Hints and repair keep the DCs converging; schedule repair within gc_grace_seconds.</p>",
      must: ["RF 3 per DC, LOCAL_QUORUM", "Local DC fixed in the driver"], nice: ["Why not QUORUM", "Survives a DC loss"], senior: ["Which data needs EACH_QUORUM", "Stale window in the other DC", "LWT scope: LOCAL_SERIAL vs SERIAL and cost", "Repair schedule"], flags: ["\"QUORUM everywhere\"", "\"ALL for safety\""], follow: ["What happens to your writes if the link between DCs fails?", "A user is failed over to the other DC: what can they see?"] },
    { id: "tc-oe3", code: "W", label: "Mechanism", diff: 2, prompt: "What happens to a write when a replica is down, and how does that replica catch up?",
      model: "<p><b>Middle:</b> The write still succeeds if enough replicas are up for its level. The coordinator stores a hint for the down replica and replays it when the node comes back. Reads at QUORUM repair stale replicas they notice, and nodetool repair fixes everything.</p><p><b>Senior:</b> If too few replicas are marked up, the coordinator returns Unavailable and writes nothing; if they look up but don't answer in time, it is a timeout and the write may be on some replicas. Hints are kept only for max_hint_window (3 h), expire with the smallest gc_grace_seconds, live only on the coordinator, and are throttled; in our run 100,000 missed writes were about 7 MB of hints per coordinator, all delivered about 50 s after the node returned. Read repair works only for the partitions read at levels that compare replicas, blocking since 4.0, no background chance any more. Repair (Merkle trees, stream only differing ranges) must cover every table within gc_grace_seconds or deletes come back. A node down beyond the hint window needs a full repair.</p>",
      must: ["Hints for the down replica", "Read repair and nodetool repair"], nice: ["Unavailable vs timeout"], senior: ["Hint window, TTL, throttle, coordinator-only", "Blocking read repair, no background chance", "Repair within gc_grace_seconds"], flags: ["\"The write fails if any replica is down\"", "\"Hints make repair unnecessary\""], follow: ["The node was down for a day. What do you do?", "Why can't read repair replace repair?"] },
    { id: "tc-oe4", code: "C", label: "Comparison", diff: 2, prompt: "Two clients update the same row at the same time. Which write wins, and what can go wrong?",
      model: "<p><b>Middle:</b> The one with the larger write timestamp, per cell. Replicas, reads and compaction all apply the same rule, so they converge on the same value. Equal timestamps: the larger value wins.</p><p><b>Senior:</b> The timestamp comes from the client's clock by default, so skew decides, not arrival order: in our run a client 2 s behind lost every overwrite it made within 2 s of another client's write, and its delete deleted nothing. Nothing reports a conflict. Defences: NTP with alerts and timestamp guardrails, data models that avoid overwriting shared cells (immutable rows keyed by time UUIDs, counters, collections), idempotent updates, and LWT where the database must pick a single winner. Mixing LWT and plain writes on the same cells breaks the LWT's guarantees.</p>",
      must: ["Largest timestamp per cell wins", "Client clocks set it"], nice: ["Tie: larger value"], senior: ["Skew loses writes and deletes silently", "Model around it, NTP, guardrails, LWT", "Don't mix LWT and plain writes"], flags: ["\"The last to arrive wins\"", "\"Cassandra detects the conflict\""], follow: ["How would you notice this in production?", "How would you design a counter that many clients update?"] },
    { id: "tc-oe5", code: "W", label: "Mechanism", diff: 3, prompt: "When do you need a lightweight transaction, and what does it cost?",
      model: "<p><b>Middle:</b> When a write depends on the current value: insert only if absent (unique user names), update only if unchanged (compare-and-set). INSERT … IF NOT EXISTS runs Paxos on the partition's replicas so the check and write are one step; in our race 8 clients claiming 300 names got exactly 300 successes, against 2,400 with plain inserts.</p><p><b>Senior:</b> Cost: several round trips (Paxos v1: 4 for a write, 3 for a read; v2: 2 and 1–2), about a third of plain-write throughput in our runs, 250 ms (v1) or 170 ms (v2) for SERIAL across an 80 ms link, so prefer LOCAL_SERIAL when one DC owns the data. Contention on one partition gives rejections, retries and timeouts. An attempt can end \"result unknown\" (accepted by fewer than a quorum); a later round may complete it, so read at SERIAL before retrying (3 of 32 unknowns had applied in our run). Single partition only; don't mix with plain writes on the same data. Alternatives when the volume is high: design so the key itself is unique (time UUIDs), or move the coordination elsewhere.</p>",
      must: ["Writes conditioned on current state", "Paxos makes check-and-write atomic per partition"], nice: ["Uniqueness example", "SERIAL vs LOCAL_SERIAL"], senior: ["Round trips v1/v2 and numbers", "Contention and unknown results", "Single partition, no mixing"], flags: ["\"Use it for every write to be safe\"", "\"It is a multi-row transaction\""], follow: ["How would you book seats for a concert with Cassandra?", "What do you do when the result is unknown?"] }
  ];
  const WRONG = [
    ["Cassandra is AP, so it can't be strongly consistent.", "Consistency is chosen per request. QUORUM + QUORUM gives read-your-writes, and LWT gives a linearizable single winner per partition; the side of a partition without a quorum refuses those requests."],
    ["A write at ONE goes to one replica.", "Every write goes to every live replica; ONE only decides when the coordinator replies."],
    ["QUORUM is the safe default in two datacenters.", "With RF 3 + 3 it needs 4 replicas, so every request waits on the WAN (85 ms against 2 ms at 80 ms RTT in our runs) and fails when the link does. LOCAL_QUORUM is the usual default."],
    ["QUORUM reads and writes make Cassandra linearizable.", "They give read-your-writes for acknowledged writes. Failed writes aren't rolled back, concurrent writes resolve by timestamp, and read-then-write races remain."],
    ["A write timeout means the write failed.", "It means the outcome is unknown: our timed-out QUORUM write had reached all three dc1 replicas. Only Unavailable guarantees nothing was written."],
    ["LOCAL_QUORUM everywhere means every datacenter reads the latest data.", "Only within the writer's datacenter. Our dc2 readers saw nothing for the first 20 ms after a dc1 acknowledgement."],
    ["Hints mean we never need repair.", "Hints stop after max_hint_window (3 h), expire with gc_grace_seconds and die with their coordinator. Only anti-entropy repair covers everything."],
    ["Read repair keeps all replicas in sync.", "It fixes only partitions that are read at levels comparing several replicas; background read repair was removed in 4.0."],
    ["The write that arrives last wins.", "The write with the largest timestamp wins, and clients set timestamps from their own clocks: a client 2 s behind lost every overwrite within 2 s in our run."],
    ["Check with a QUORUM read, then insert, to keep names unique.", "Two clients can both pass the check. Only INSERT … IF NOT EXISTS serializes them."],
    ["Use LWT for every write to be safe.", "It costs several round trips and cut throughput to about a third in our runs, and hot partitions start rejecting and timing out. Use it only where a single winner is required."],
    ["If an LWT returns an error, just retry it.", "\"Result unknown\" means it may already have applied; 3 of our 32 had. Read at SERIAL first."]
  ];


  Course.lesson({
    id: "m05-l11",
    setup() {
      segInit("rwN", String(rwN), v => { rwN = +v; rwSetup(); }); rwSetup();
      segInit("srRun", srRun, v => { srRun = v; renderSr(); }); renderSr();
      segInit("ltD", ltD, v => { ltD = v; renderLt(); }); segInit("ltO", ltO, v => { ltO = v; renderLt(); }); segInit("ltP", ltP, v => { ltP = v; renderLt(); }); renderLt();
      segInit("frL", frL, v => { frL = v; renderFr(); }); renderFr();
      btns("avC", AV_CASES); segInit("avC", avC, v => { avC = v; renderAv(); }); renderAv();
      segInit("cuV", cuV, v => { cuV = v; renderCu(); }); renderCu();
      btns("skG", SK.gaps.map((g, i) => [String(i), f1(g.gap_s) + " s"])); segInit("skG", skG, v => { skG = v; renderSk(); }); renderSk();
      segInit("lwP", lwP, v => { lwP = v; renderLw(); }); segInit("lwV", lwV, v => { lwV = v; renderLw(); }); renderLw();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
