/* Lesson IV.2 (m04-l02): Connections and pooling.
 * Widgets: connection cost (cc), memory of N connections (im), throughput by busy connections (tc),
 * what survives transaction pooling (pm), pool sizing calculator (ps), where the slow call sits (hc).
 * Recorded on PostgreSQL 18.7 (docker postgres:18), PgBouncer 1.26.2 (docker edoburu/pgbouncer) and MySQL 8.4.13
 * (docker mysql:8.4) on 2026-12-20, 4 vCPU VM; database pinned to cores 0-1, clients and PgBouncer to cores 2-3.
 * cc: Python (psycopg 3.3.10, PyMySQL 2.2) on the host, 1,000 tries per row, two runs; PostgreSQL login steps from
 *     log_connections = 'setup_durations', median of 3,700 connections made by pgbench -C over the Docker network.
 * im: growth of the container's anonymous memory (cgroup memory.stat rss) with 500 and 1,000 idle connections.
 * tc: pgbench -i -s 50; 12 s per point; read-only three runs, read-write two runs; max_connections = 1100;
 *     PgBouncer transaction mode, default_pool_size = 8.
 * pm: psql through PgBouncer 1.26.2 with default_pool_size = 2; transcripts trimmed.
 * ps: arithmetic only (Little's law, Erlang C).
 * hc: pgbench, 100 clients, 15 s, \sleep 50 ms inside or outside the transaction; two runs. */
(function () {
  const { $, segInit, escapeHTML, svgEl } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function row(name, sub, pct, num, numSub, cls) {
    return '<div class="ap-row' + (cls ? " " + cls : "") + '"><div class="ap-name"><b>' + name + "</b>" + (sub ? '<span class="ap-sub">' + sub + "</span>" : "") +
      '</div><div class="ap-bar"><i style="width:' + Math.max(0.6, Math.min(100, pct)).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + num + "</span>" + (numSub ? '<span class="ap-sub">' + numSub + "</span>" : "") + "</div></div>";
  }
  const mb = (x) => x >= 1024 ? (x / 1024).toFixed(x >= 10240 ? 0 : 1) + " GB" : (x >= 10 ? nf(x) : x.toFixed(1)) + " MB";

  /* ---------------------------------------------------------------- connection cost (cc), recorded */
  const CC = [
    { name: "Query on an open connection", sub: "PostgreSQL, SELECT 1", lo: 0.088, hi: 0.104 },
    { name: "New connection, then the query", sub: "PostgreSQL direct, SCRAM", lo: 4.317, hi: 4.887, cls: "cp-badrow" },
    { name: "New connection through PgBouncer", sub: "SCRAM to PgBouncer, server connection reused", lo: 3.079, hi: 3.181, cls: "cp-warnrow" },
    { name: "New connection, MySQL, no TLS", sub: "cached caching_sha2_password, cached thread", lo: 0.779, hi: 0.799, cls: "cp-goodrow" },
    { name: "New connection, MySQL with TLS", sub: "TLS negotiated by default, set up in the client", lo: 6.574, hi: 6.733, cls: "cp-badrow" }];
  const CCL = [
    { name: "fork()", sub: "postmaster starts a backend process", v: 0.269 },
    { name: "Authentication", sub: "SCRAM exchange; both sides hash 4,096 times", v: 2.668, cls: "cp-badrow" },
    { name: "The rest of setup", sub: "backend start-up, database and role checks", v: 3.983 - 0.269 - 2.668 }];
  let ccV = 0;
  function renderCc() {
    if (ccV === 0) {
      const max = 6.733;
      $("#ccRows").innerHTML = CC.map(r => row(esc(r.name), esc(r.sub), r.hi / max * 100, r.lo.toFixed(2) + " to " + r.hi.toFixed(2) + " ms", "median, two runs", r.cls)).join("");
      $("#ccWhy").innerHTML = "<b>Reading it.</b> A request that opens its own connection pays 4.3 to 4.9 ms before its 0.1 ms query: about 50 times the work. At one client that capped pgbench at 184 to 192 transactions per second against 10,000 to 12,000 with a reused connection. MySQL's login is cheap once its hash cache and thread cache are warm, but TLS, which you want on any real network, costs more than the login itself.";
    } else {
      const max = 3.983;
      $("#ccRows").innerHTML = CCL.map(r => row(esc(r.name), esc(r.sub), r.v / max * 100, r.v.toFixed(2) + " ms", "", r.cls)).join("") +
        row("Total, server side", "median of 3,700 logins", 100, "3.98 ms", "", "cp-sel");
      $("#ccWhy").innerHTML = "<b>Reading it.</b> The fork is a quarter of a millisecond; the SCRAM exchange is two thirds of the total, by design (it makes a stolen password hash slow to crack). Lowering <code>scram_iterations</code> trades that protection for speed; a pool removes the cost without the trade. TLS, when used, adds its handshake on top.";
    }
  }

  /* ---------------------------------------------------------------- memory of N connections (im) */
  const IMN = [0, 10, 50, 100, 200, 500, 1000, 2000, 3000, 4000, 5000, 7500, 10000];
  const IMSB = [128, 8192, 32768]; // MB
  let imN = 6, imSb = 0, imHp = 0;
  function renderIm() {
    const n = IMN[imN];
    $("#imNo").textContent = nf(n);
    const pgIdle = n * 1.33, myIdle = n * 0.33;
    const pageBytes = imHp ? 2 * 1024 * 1024 : 4096;
    const ptPer = IMSB[imSb] * 1024 * 1024 / pageBytes * 8 / 1048576; // MB per backend
    const pt = n * ptPer, wm = n * 4;
    const tot = pgIdle + pt;
    const measured = n <= 1000;
    $("#imKp").innerHTML =
      kpi("PostgreSQL: idle + page tables", mb(tot), "before any query uses work_mem", tot > 8192 ? "cp-bad" : tot > 2048 ? "cp-warn" : "cp-ok") +
      kpi("if each also runs one 4 MB sort", "+ " + mb(wm), "work_mem is per sort or hash, per query") +
      kpi("MySQL: idle connections", mb(myIdle), measured ? "measured per connection" : "per-connection figure multiplied out") +
      kpi("page tables per busy backend", ptPer < 1 ? nf(ptPer * 1024) + " KB" : mb(ptPer), "shared_buffers " + (IMSB[imSb] >= 1024 ? IMSB[imSb] / 1024 + " GB" : "128 MB") + ", " + (imHp ? "2 MB" : "4 KB") + " pages");
    const max = Math.max(pgIdle, pt, wm, myIdle, 1);
    $("#imRows").innerHTML =
      row("PostgreSQL idle connections", "1.33 MB each, measured", pgIdle / max * 100, mb(pgIdle), measured ? "" : "beyond 1,000: arithmetic", "") +
      row("Page tables, worst case", "every backend touched all of shared_buffers", pt / max * 100, mb(pt), "", imHp ? "cp-goodrow" : "cp-warnrow") +
      row("work_mem, one sort each", "only while queries run", wm / max * 100, mb(wm), "", "cp-badrow") +
      row("MySQL idle connections", "0.33 MB each, measured", myIdle / max * 100, mb(myIdle), "", "cp-goodrow");
  }

  /* ---------------------------------------------------------------- throughput by busy connections (tc), recorded */
  const TCC = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1000];
  const TC = { // [workload][route] = runs: arrays of [tps, latency ms] per client count
    ro: {
      d: [[[9138, 0.109], [28063, 0.071], [36912, 0.108], [39361, 0.203], [34819, 0.46], [28938, 1.106], [23193, 2.759], [25860, 4.95], [21952, 11.662], [17924, 28.564], [15711, 63.65]],
          [[13906, 0.072], [26806, 0.075], [34204, 0.117], [35627, 0.225], [32218, 0.497], [26697, 1.199], [24673, 2.594], [24121, 5.307], [19391, 13.202], [18919, 27.063], [24788, 40.342]],
          [[8069, 0.124], [24019, 0.083], [34090, 0.117], [39599, 0.202], [37894, 0.422], [32027, 0.999], [28949, 2.211], [28831, 4.44], [27693, 9.244], [28122, 18.206], [16988, 58.865]]],
      b: [[[7642, 0.131], [18478, 0.108], [31822, 0.126], [43571, 0.184], [37955, 0.422], [37842, 0.846], [34515, 1.854], [31695, 4.038], [33739, 7.588], [41104, 12.456], [48770, 20.504]],
          [[9152, 0.109], [18902, 0.106], [29760, 0.134], [36839, 0.217], [31265, 0.512], [34166, 0.937], [29945, 2.137], [34063, 3.758], [46172, 5.544], [44620, 11.475], [49087, 20.372]],
          [[8869, 0.113], [17720, 0.113], [28363, 0.141], [35885, 0.223], [38724, 0.413], [36548, 0.876], [37312, 1.715], [36216, 3.534], [50393, 5.08], [54490, 9.396], [49308, 20.281]]] },
    rw: {
      d: [[[2009, 0.498], [3539, 0.565], [4718, 0.848], [4468, 1.79], [4765, 3.358], [4322, 7.404], [4564, 14.022], [3782, 33.843], [3843, 66.613], [2429, 210.788], [2043, 489.547]],
          [[1958, 0.511], [3650, 0.548], [4352, 0.919], [4717, 1.696], [5212, 3.07], [5277, 6.064], [4173, 15.335], [3894, 32.873], [3254, 78.671], [2961, 172.888], [1832, 545.911]]],
      b: [[[1301, 0.768], [2579, 0.776], [3733, 1.071], [4924, 1.625], [4768, 3.356], [4807, 6.656], [5419, 11.81], [5289, 24.201], [4195, 61.022], [4518, 113.324], [4565, 219.04]],
          [[1094, 0.914], [1970, 1.015], [3566, 1.122], [5032, 1.59], [5668, 2.823], [5082, 6.297], [5110, 12.525], [4801, 26.661], [4468, 57.29], [4413, 116.034], [4398, 227.372]]] } };
  let tcW = 0, tcC = 10;
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  function series(w, r) { const runs = TC[w][r]; return TCC.map((_, i) => mean(runs.map(x => x[i][0]))); }
  function renderTc() {
    const w = tcW ? "rw" : "ro", svg = $("#tcSvg");
    $("#tcCo").textContent = nf(TCC[tcC]);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const X0 = 64, X1 = 650, Y0 = 240, Y1 = 26;
    const sd = series(w, "d"), sb = series(w, "b");
    const top = tcW ? 6000 : 60000, step = tcW ? 1000 : 10000;
    const x = (i) => X0 + (X1 - X0) * i / (TCC.length - 1), y = (v) => Y0 - (Y0 - Y1) * v / top;
    for (let v = 0; v <= top; v += step) {
      svg.appendChild(svgEl("line", { x1: X0, x2: X1, y1: y(v), y2: y(v), class: "cp-grid" }));
      const t = svgEl("text", { x: X0 - 8, y: y(v) + 4, "text-anchor": "end", class: "sv-tiny" }); t.textContent = v ? nf(v / 1000) + "k" : "0"; svg.appendChild(t);
    }
    TCC.forEach((c, i) => { const t = svgEl("text", { x: x(i), y: Y0 + 18, "text-anchor": "middle", class: "sv-tiny" }); t.textContent = c; svg.appendChild(t); });
    const xl = svgEl("text", { x: (X0 + X1) / 2, y: Y0 + 38, "text-anchor": "middle", class: "sv-small" }); xl.textContent = "clients (log scale)"; svg.appendChild(xl);
    const yl = svgEl("text", { x: 14, y: 16, class: "sv-small" }); yl.textContent = "transactions per second"; svg.appendChild(yl);
    svg.appendChild(svgEl("line", { x1: x(tcC), x2: x(tcC), y1: Y1, y2: Y0, class: "cp-mark" }));
    [[sd, "cp-line"], [sb, "cp-line cp-line-ok"]].forEach(([s, cls]) => {
      svg.appendChild(svgEl("polyline", { points: s.map((v, i) => x(i).toFixed(1) + "," + y(v).toFixed(1)).join(" "), class: cls }));
      svg.appendChild(svgEl("circle", { cx: x(tcC), cy: y(s[tcC]), r: 5, class: cls.indexOf("ok") > 0 ? "cp-dot-ok" : "cp-dot" }));
    });
    const lg = [["direct connections", "cp-line", 0], ["PgBouncer, 8 server connections", "cp-line cp-line-ok", 1]];
    lg.forEach(([label, cls, k]) => {
      const lx = tcW ? X0 + 16 + k * 210 : X1 - 230, ly = tcW ? Y1 + 8 : Y0 - 40 + k * 18;
      svg.appendChild(svgEl("line", { x1: lx, x2: lx + 22, y1: ly, y2: ly, class: cls }));
      const t = svgEl("text", { x: lx + 28, y: ly + 4, class: "sv-tiny" }); t.textContent = label; svg.appendChild(t);
    });
    const c = TCC[tcC], d = TC[w].d.map(r => r[tcC]), b = TC[w].b.map(r => r[tcC]);
    const rng = (a, k, f) => { const v = a.map(r => r[k]); const lo = Math.min(...v), hi = Math.max(...v); return f(lo) + (hi - lo > 0.005 * hi ? " to " + f(hi) : ""); };
    const f0 = (v) => nf(v), fl = (v) => v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : nf(v);
    const peak = Math.max(...sd), pk = sd.indexOf(peak);
    $("#tcKp").innerHTML =
      kpi("direct: transactions/s", rng(d, 0, f0), "latency " + rng(d, 1, fl) + " ms", sd[tcC] < peak * 0.6 ? "cp-bad" : sd[tcC] < peak * 0.85 ? "cp-warn" : "") +
      kpi("PgBouncer: transactions/s", rng(b, 0, f0), "latency " + rng(b, 1, fl) + " ms", "cp-ok") +
      kpi("PostgreSQL processes running queries", "direct " + nf(c) + " / pooled " + Math.min(c, 8), "the server has 2 cores");
    $("#tcWhy").innerHTML = "<b>At " + nf(c) + (c === 1 ? " client" : " clients") + ".</b> " +
      (c <= 8 ? "Below the pool size, PgBouncer passes every client straight through and adds a network hop, so it is a little slower; the direct line rises until about " + TCC[pk] + " clients." :
        "Direct throughput is " + Math.round(sd[tcC] / peak * 100) + "% of its peak (" + nf(peak) + " at " + TCC[pk] + " clients). Through PgBouncer, " + nf(c - 8) + " clients wait in its queue, which costs them latency but costs the database nothing.");
  }

  /* ---------------------------------------------------------------- what survives transaction pooling (pm), recorded */
  const PM = [
    { f: "SET timeout",
      tx: { v: "Lost for you, applied to others", c: "cp-bad", out:
"SET statement_timeout = '1s';\nSET search_path = audit, public;\n server | timeout |     path\n   9539 | 1s      | audit, public\n-- another client takes server 9539 for 3 s\n server | timeout |     path\n   9540 | 0       | audit, public\n-- the other client, on server 9539:\nERROR:  canceling statement due to statement timeout",
        why: "Client A's statement_timeout stayed on server 9539. A's next query ran on 9540 with no timeout, and the other client's 3-second query on 9539 was cancelled by a setting it never made. Separately, two clients run one after the other: B landed on the same server and read <code>timeout 1s</code>. PgBouncer doesn't reset a server between clients in transaction mode." },
      ses: { v: "Works", c: "cp-ok", out:
"SET statement_timeout = '1s';\n server | timeout |     path\n   2102 | 1s      | audit, public\n-- another client gets server 2103\n server | timeout |     path\n   2102 | 1s      | audit, public\n-- client A disconnects; client B:\nB on server 9541, timeout 0",
        why: "In session mode A keeps server 2102 for its whole session, so its settings stay with it. When A disconnects, PgBouncer runs <code>DISCARD ALL</code>, so B, on the same server, sees the default." } },
    { f: "SET search_path",
      tx: { v: "Works in 1.26 (tracked)", c: "cp-ok", out:
"SET search_path = audit, public;\n server |     path\n   9539 | audit, public\n-- another client takes server 9539\n server |     path\n   9540 | audit, public\n-- next client on server 9539:\nB on server 9539, path \"$user\", public",
        why: "PostgreSQL 18 reports <code>search_path</code> to the client when it changes, and PgBouncer 1.26 tracks every parameter the server reports: it remembers A's value and sets it on whichever server A gets, and gives B its own. Older PgBouncer or PostgreSQL versions don't, so check both versions before relying on it." },
      ses: { v: "Works", c: "cp-ok", out: " server |     path\n   2102 | audit, public\n-- another client gets server 2103\n server |     path\n   2102 | audit, public", why: "One server for the whole session." } },
    { f: "SET LOCAL",
      tx: { v: "Works", c: "cp-ok", out: "BEGIN\nSET LOCAL statement_timeout = '1s';\nSELECT current_setting('statement_timeout');  -- 1s\nCOMMIT\nafter commit on server 9552: 0",
        why: "A <code>SET LOCAL</code> lasts until the end of the transaction, and the transaction keeps its server connection to the end. Nothing is left behind. This is the safe way to set <code>statement_timeout</code> or <code>lock_timeout</code> for one transaction behind a transaction pooler." },
      ses: { v: "Works", c: "cp-ok", out: "BEGIN\nSET LOCAL statement_timeout = '1s';  -- 1s inside\nCOMMIT\nafter commit on server 2102: 0", why: "The same in any mode." } },
    { f: "SQL PREPARE",
      tx: { v: "Broken", c: "cp-bad", out: " server_pid\n       9539\nPREPARE q AS SELECT 42 AS answer;\nEXECUTE q;   -- 42\n-- another client takes server 9539\nEXECUTE q;\nERROR:  prepared statement \"q\" does not exist\n server_pid\n       9540",
        why: "A prepared statement lives in the backend that prepared it. The second <code>EXECUTE</code> ran on server 9540, which never saw the <code>PREPARE</code>. Worse, <code>q</code> still exists on 9539 and a later client there gets \"already exists\" if it prepares the same name." },
      ses: { v: "Works", c: "cp-ok", out: " server_pid\n       9541\nPREPARE q AS SELECT 42 AS answer;\n-- another client gets server 9542\nEXECUTE q;   -- 42\n server_pid\n       9541", why: "The session keeps its server, so the statement is there." } },
    { f: "Driver prepared",
      tx: { v: "Works (max_prepared_statements = 200)", c: "cp-ok", out: "pgbench -M prepared -c 4 -T 5, pool of 2:\n  max_prepared_statements = 200 (default)\n  number of failed transactions: 0 (0.000%)\n  tps = 12781\n  max_prepared_statements = 0\n  ERROR:  prepared statement \"P_0\" already exists\n  client 3 aborted: prepared statement \"P_0\" does not exist",
        why: "Drivers prepare at the protocol level (Parse, Bind, Execute messages). Since 1.21 PgBouncer intercepts those, keeps its own list per client and prepares each statement on whichever server the client gets; since 1.24 it is on by default. Turned off, the same workload fails both ways. SQL <code>PREPARE</code> is still not handled." },
      ses: { v: "Works", c: "cp-ok", out: "pgbench -M prepared -c 2 -T 5, pool of 2:\n  number of failed transactions: 0 (0.000%)\n  tps = 19274", why: "One server per client; nothing to translate." } },
    { f: "Temp table",
      tx: { v: "Broken, and leaks", c: "cp-bad", out: "CREATE TEMP TABLE cart (item text);\nINSERT INTO cart VALUES ('book');   -- on server 9539\n-- another client takes server 9539\nSELECT * FROM cart;\nERROR:  relation \"cart\" does not exist   -- on 9540\n-- separately, client A then client B:\nA on server 2112 creates cart, disconnects\nB on server 2112 reads cart: A's book",
        why: "A temporary table belongs to the backend. Client A lost it on the next server, and client B, landing on A's old server, read A's row: one user's data visible to another. Use <code>ON COMMIT DROP</code> so the table dies with the transaction." },
      ses: { v: "Works", c: "cp-ok", out: " server_pid  2102\nCREATE TEMP TABLE cart ...; INSERT ...\n-- another client gets server 2103\nSELECT * FROM cart;   -- book\n server_pid  2102", why: "Kept for the session; <code>DISCARD ALL</code> drops it when the client leaves." } },
    { f: "Advisory lock",
      tx: { v: "Broken: outlives the client", c: "cp-bad", out: "A on server 9552 takes lock 42, then disconnects\nB on server 9552: pg_try_advisory_lock(42) = t\nC on server 9553 while B is busy: got_lock_42 = false\npg_locks: advisory 42 held by server pid 9552, state idle",
        why: "Session advisory locks belong to the backend. A left, but server 9552 still holds the lock, with no client. B, landing on 9552, \"got\" a lock it doesn't really own (the backend already held it), and C was refused a lock that nobody is using. A job scheduler built on this runs a job twice or never. Use <code>pg_advisory_xact_lock</code>." },
      ses: { v: "Works", c: "cp-ok", out: "A on server 2102 takes lock 42, then disconnects\nadvisory locks held now: 0\nB on server 2102: got_lock_42 = t\nC on server 2103 while B is busy: got_lock_42 = false", why: "<code>DISCARD ALL</code> released A's lock when A left; B then really owned it, and C correctly had to wait." } },
    { f: "LISTEN",
      tx: { v: "Broken: wrong client notified", c: "cp-bad", out: "LISTEN orders;   -- A on server 9552\n-- B gets server 9552 and runs NOTIFY orders, 'order 7 paid'\nAsynchronous notification \"orders\" ... received   <- printed by B\nA on server 9552, waiting for the notification   <- A gets nothing",
        why: "The listener is server 9552, not client A. The notification was delivered to whoever was on 9552 when it arrived: B, the sender. Listeners need a session of their own: a direct connection or a session-mode pool." },
      ses: { v: "Works", c: "cp-ok", out: "LISTEN orders;   -- A on server 9561\n-- B on server 9562 runs NOTIFY orders, 'order 7 paid'\nA: Asynchronous notification \"orders\" with payload \"order 7 paid\" received", why: "A keeps its server, so the notification reaches A." } }];
  let pmF = 0, pmM = 0;
  function renderPm() {
    const p = PM[pmF], m = pmM ? p.ses : p.tx;
    $("#pmKp").innerHTML = kpi(pmM ? "session mode" : "transaction mode", esc(m.v), "", m.c);
    $("#pmOut").textContent = m.out;
    $("#pmWhy").innerHTML = m.why;
  }

  /* ---------------------------------------------------------------- pool sizing (ps), arithmetic */
  const PSR = [100, 500, 1000, 2000, 5000, 7500, 10000, 15000, 20000, 30000, 50000, 75000, 100000];
  const PSMS = [0.5, 1, 2, 3, 5, 10, 20, 50, 100, 200];
  const PSMAX = [100, 200, 500, 1000, 2000, 5000];
  const PSC = [2, 4, 8, 16, 32, 64];
  const ps = { pods: 200, pool: 20, rps: 6, ms: 3, max: 0, cores: 3 };
  function erlangC(c, a) { // probability of waiting, M/M/c, offered load a < c
    let b = 1;
    for (let k = 1; k <= c; k++) b = a * b / (k + a * b);
    return c * b / (c - a * (1 - b));
  }
  function renderPs() {
    const pods = ps.pods, pool = ps.pool, rps = PSR[ps.rps], ms = PSMS[ps.ms], max = PSMAX[ps.max], cores = PSC[ps.cores];
    $("#psPodso").textContent = nf(pods); $("#psPoolo").textContent = pool; $("#psRpso").textContent = nf(rps);
    $("#psMso").textContent = ms + " ms"; $("#psMaxo").textContent = nf(max); $("#psCoreso").textContent = cores;
    const total = pods * pool, busy = rps * ms / 1000, a = busy / pods;
    const allowed = max - 3, refused = Math.max(0, total - allowed);
    let pw, wq, stable = a < pool;
    if (stable) { pw = erlangC(pool, a); const lam = rps / pods, mu = 1000 / ms; wq = pw / (pool * mu - lam) * 1000; }
    let need = Math.max(1, Math.ceil(a)); while (need < 200 && (need <= a || erlangC(need, a) > 0.01)) need++;
    const ratio = busy / cores;
    $("#psKp").innerHTML =
      kpi("connections the pods open", nf(total), refused ? nf(refused) + " refused: too many clients" : "fits under max_connections (" + nf(allowed) + " for the app)", refused ? "cp-bad" : "cp-ok") +
      kpi("busy on average (Little's law)", busy < 10 ? busy.toFixed(1) : nf(busy), nf(rps) + "/s &times; " + ms + " ms", ratio > 4 ? "cp-bad" : ratio > 2 ? "cp-warn" : "cp-ok") +
      kpi("busy per pod", a < 10 ? a.toFixed(2) : nf(a), "of a pool of " + pool, stable ? "" : "cp-bad") +
      kpi("chance a request waits", stable ? (pw < 0.0001 ? "&lt; 0.01%" : (pw * 100).toFixed(pw < 0.1 ? 2 : 1) + "%") : "queue grows", stable ? "average wait " + (wq < 0.01 ? "&lt; 0.01" : wq.toFixed(2)) + " ms" : "more busy than the pool holds", stable ? (pw > 0.2 ? "cp-warn" : "cp-ok") : "cp-bad") +
      kpi("smallest pool per pod, &lt; 1% waiting", need >= 200 ? "200+" : nf(need), "total " + nf(need * pods) + " client connections") +
      kpi("busy connections per core", ratio < 10 ? ratio.toFixed(1) : nf(ratio), cores + " cores", ratio > 4 ? "cp-bad" : ratio > 2 ? "cp-warn" : "cp-ok");
    let msg;
    if (ratio > 4) msg = "The load itself is too much: " + nf(busy) + " connections busy on average against " + cores + " cores. No pool size helps; shorten the time each request holds a connection (" + ms + " ms now), add capacity, or cache.";
    else if (refused) msg = "The pods ask for " + nf(total) + " connections but only " + nf(allowed) + " are allowed, so " + nf(refused) + " fail at startup. They don't need them: pools of " + nf(need) + " per pod would almost never wait. Shrink the pools, and put PgBouncer in transaction mode in front with a server pool of a few times the cores.";
    else if (!stable || pw > 0.2) msg = "Each pod's pool is too small for its share of the load: requests queue inside the application. A pool of " + nf(need) + " per pod keeps waiting under 1%.";
    else if (total > 10 * Math.max(busy, 1) && total > 200) msg = "It works, but " + nf(total) + " connections for " + (busy < 10 ? busy.toFixed(1) : nf(busy)) + " busy ones means hundreds of idle processes (" + mb(total * 1.33) + ") and a burst could make far more than " + cores * 2 + " of them active at once. Smaller pools or a transaction pooler cap that.";
    else msg = "A reasonable fit: few requests wait, and the number of connections stays close to what the database can run.";
    $("#psWhy").innerHTML = "<b>Verdict.</b> " + msg;
  }

  /* ---------------------------------------------------------------- where the slow call sits (hc), recorded */
  const HC = { // [where][route]: runs [tps, latency ms]
    "0-0": [[154.49, 647.3], [153.61, 651.0]], "1-0": [[1928.1, 51.86], [1927.7, 51.88]],
    "0-1": [[1929.3, 51.83], [1942.2, 51.49]], "1-1": [[1927.0, 51.89], [1936.0, 51.65]] };
  let hcW = 0, hcR = 0;
  function renderHc() {
    const r = HC[hcW + "-" + hcR];
    const segs = hcW === 0
      ? [["BEGIN; SELECT", 8, "cp-seg-db"], ["HTTP call, 50 ms (connection held)", 72, "cp-seg-hold"], ["UPDATE; COMMIT", 12, "cp-seg-db"]]
      : [["SELECT", 6, "cp-seg-db"], ["HTTP call, 50 ms (no connection)", 72, "cp-seg-free"], ["BEGIN; UPDATE; COMMIT", 14, "cp-seg-db"]];
    $("#hcTx").innerHTML = '<div class="cp-tx-bar" role="img" aria-label="One request: ' + segs.map(s => s[0]).join(", then ") + '">' +
      segs.map(s => '<span class="' + s[2] + '" style="flex:' + s[1] + '">' + esc(s[0]) + "</span>").join("") + "</div>";
    const tps = r.map(x => nf(x[0])).join(" / "), lat = r.map(x => x[1].toFixed(r[0][1] > 100 ? 0 : 1)).join(" / ");
    const slow = hcW === 0 && hcR === 0;
    $("#hcKp").innerHTML =
      kpi("transactions per second", tps, "two runs", slow ? "cp-bad" : "cp-ok") +
      kpi("average latency", lat + " ms", "of which 50 ms is the call", slow ? "cp-bad" : "") +
      kpi("PostgreSQL sessions in use", hcR ? "100" : "8", hcR ? (hcW ? "mostly idle, between requests" : "idle in transaction during each call") : "the pool's limit", hcR && !hcW ? "cp-warn" : "");
    const why = {
      "0-0": "Eight server connections, each held for 52 ms per request: 8 &divide; 0.052 s = 154 per second, exactly what was measured. The other 92 clients queue in PgBouncer for 600 ms. The database is almost idle.",
      "1-0": "The call no longer holds a connection; each transaction holds one for about a millisecond, so 8 server connections serve all 100 clients, and throughput is set by the clients' own 50 ms wait (100 &divide; 0.052 s).",
      "0-1": "Same throughput as the pooled version with the call outside, but paid for with 100 database sessions, each idle inside an open transaction for 50 ms with its row lock held. Scale the clients to 2,000 and you are back to the max_connections problem.",
      "1-1": "Direct and short: fine at 100 clients, but every client still owns a session. The pooled version does the same work with 8." }[hcW + "-" + hcR];
    $("#hcWhy").innerHTML = "<b>Why.</b> " + why;
  }

  /* ---------------------------------------------------------------- cards, quiz, interview, wrong answers */
  const CARDS = [
    ["What serves a PostgreSQL connection? A MySQL one?", "PostgreSQL: a backend process forked by the postmaster for that connection, which exits when it disconnects. MySQL: a thread inside mysqld, taken from and returned to a thread cache."],
    ["What did opening a PostgreSQL connection cost here, and where did the time go?", "About 4 ms server side (median of 3,700): fork 0.27 ms, SCRAM authentication 2.67 ms, the rest about 1 ms. A query on an open connection took 0.1 ms."],
    ["How much memory does an idle PostgreSQL connection really use?", "About 1.33 MB of private memory (measured with 1,000 idle connections). The 15+ MB RSS that top shows is mostly shared buffers and code counted in every process."],
    ["Three things that make a busy backend's memory grow", "Catalog and plan caches (3.1 to 6.2 MB after one catalog-heavy query), work_mem per sort or hash (hashes up to 2x), and page tables for the shared buffers it touched (8 bytes per 4 KB page; huge pages fix it)."],
    ["Do idle connections slow PostgreSQL down?", "Not since 14, which made snapshots independent of the connection count: 1,000 idle connections didn't lower throughput on 18. They still cost memory, slots and file descriptors."],
    ["Why isn't max_connections a throughput knob?", "Only as many queries run at once as there are cores. More active connections add context switches, contention on shared locks, memory and latency. Here 1,000 direct clients got 40 to 63% of the 8-client peak."],
    ["What does an ordinary role see at the limit? A superuser?", "Role: \"remaining connection slots are reserved for roles with the SUPERUSER attribute\" (3 slots are kept by superuser_reserved_connections). When those are gone too: \"sorry, too many clients already\"."],
    ["PgBouncer session vs transaction vs statement mode", "Session: a server connection per connected client, until it disconnects (DISCARD ALL after). Transaction: only for the length of each transaction. Statement: only per statement; multi-statement transactions are refused."],
    ["What breaks in transaction mode?", "Session state: plain SET (except parameters PgBouncer tracks), SQL PREPARE, session advisory locks, temp tables that outlive a transaction, LISTEN, WITH HOLD cursors, LOAD. It is lost for you and visible to the next client."],
    ["Why do transaction-mode bugs hide in development?", "PgBouncer reuses the most recently used free server connection, so a single client keeps landing on the same one. The state goes missing only when another client takes it in between: under load."],
    ["How does PgBouncer handle driver prepared statements?", "Since 1.21 it intercepts protocol-level Parse/Bind and re-prepares on whichever server a client gets, with max_prepared_statements > 0; the default became 200 in 1.24. SQL PREPARE is still broken."],
    ["Safe replacements for session features behind a transaction pooler", "SET LOCAL or ALTER ROLE ... SET instead of SET; pg_advisory_xact_lock instead of pg_advisory_lock; ON COMMIT DROP temp tables; a separate direct connection for LISTEN."],
    ["Little's law for a pool", "Busy connections = request rate x time each request holds a connection. 10,000/s x 3 ms = 30 busy, whatever the number of pods or threads."],
    ["200 pods x 20 connections: the short answer", "4,000 connections for about 30 busy ones: over max_connections (failures at startup) or, if allowed, 4,000 processes and a throughput collapse under bursts. Shrink per-pod pools to a few, add PgBouncer in transaction mode with a server pool of a few x cores."],
    ["What happens when a handler holds a connection during a 50 ms HTTP call?", "The pool caps throughput at pool size / 0.05 s: 8 connections gave 154/s instead of 1,928/s, and requests waited 650 ms. Direct connections hide it by holding 100 sessions idle in transaction."],
    ["What does a pooler do for a restart or failover?", "Keeps client connections open and reconnects to the server, so idle clients don't notice (9 to 13 of 20 here). Clients with a query running, or asking during the outage, still get errors (7 to 11 of 20), so retries are still needed."],
    ["MySQL connection facts to quote", "Thread per connection, thread cache (9 by default; 4,215 logins created 3 threads), about 0.33 MB per idle connection, max_connections 151 plus one for CONNECTION_ADMIN, wait_timeout 8 h, thread pool only in Enterprise/Percona/MariaDB, ProxySQL pins clients that use session state."]
  ];

  const QS = [
    { id: "cp-q1", type: "single", diff: 1, stem: "<p>Where did most of the 4 ms of a new PostgreSQL connection go in the recorded logins?</p>",
      options: [["The <code>fork()</code> of the backend process", "It took 0.27 ms, about 7% of the total. Fork is cheap on Linux thanks to copy-on-write."],
        ["Loading the table's data into shared buffers", "Logging in reads no table data; shared buffers are filled by queries, not by connections."],
        ["SCRAM authentication: about 2.7 ms", "Correct. The salted hash is computed with 4,096 iterations on purpose, so a stolen hash is slow to crack; every login pays it. A pool pays it once per connection instead of once per request."],
        ["The TCP handshake", "Inside one host the TCP handshake is microseconds; the log's setup total starts after the connection is accepted anyway."]],
      correct: [2], explain: "<p>Median of 3,700 logins on PostgreSQL 18: total 3.98 ms, fork 0.27 ms, authentication 2.67 ms. A query on an open connection took 0.1 ms.</p>" },
    { id: "cp-q2", type: "single", diff: 2, stem: "<p>Monitoring shows each PostgreSQL backend at 15 to 200 MB RSS. There are 400 connections. What does an extra 400 idle connections really cost?</p>",
      options: [["About 530 MB: roughly 1.3 MB of private memory each", "Correct. Most of the RSS is shared memory and program code counted again in every process. The measured growth was 1.33 MB per idle connection, so 400 more cost about 530 MB."],
        ["6 to 80 GB, the RSS times 400", "That counts the same shared buffers and code hundreds of times. The server's private memory grew by only 1.33 MB per idle connection."],
        ["Nothing, idle processes are swapped out", "Idle backends stay resident unless the host is under memory pressure, and their private memory is real."],
        ["4 MB each, the default <code>work_mem</code>", "work_mem is used per sort or hash while a query runs, not reserved at login."]],
      correct: [0], explain: "<p>Measure private memory (cgroup anon memory, or RssAnon), not RSS. It grows with catalog caches and work_mem when the connection works.</p>" },
    { id: "cp-q3", type: "single", diff: 2, stem: "<p>On the 2-core server, read-only throughput peaked at 8 direct clients. What happened at 1,000 direct clients?</p>",
      options: [["Throughput stayed at the peak, only latency grew", "Throughput fell too: contention and context switches cost real work, not just waiting."],
        ["The server refused most of them", "<code>max_connections</code> was raised to 1,100 for the test, so all 1,000 connected."],
        ["Throughput doubled because more queries ran in parallel", "Two cores can't run more than two queries at an instant; the rest wait."],
        ["Throughput fell to 40 to 63% of the peak and latency went from 0.2 ms to 40 to 64 ms", "Correct. 15,700 to 24,800 transactions per second against a 35,600 to 39,600 peak, over three runs. Through PgBouncer with 8 server connections, the same 1,000 clients got about 49,000."]],
      correct: [3], explain: "<p>Throughput is set by cores and contention, not by connections. The pooled run kept 8 backends saturated and queued the rest outside the database.</p>" },
    { id: "cp-q4", type: "single", diff: 2, stem: "<p>Behind PgBouncer in transaction mode, client A runs <code>SET statement_timeout = '1s'</code>. What happened in the recording?</p>",
      options: [["PgBouncer rejected the <code>SET</code>", "It forwarded it; PgBouncer doesn't parse ordinary SQL."],
        ["A's next query ran on another server without the timeout, and another client on A's old server had its query cancelled by A's timeout", "Correct. The setting lives on the server connection, not with A. Use <code>SET LOCAL</code> inside a transaction or a per-role setting."],
        ["The setting applied to A's whole session as with a direct connection", "Only while A happens to land on the same server connection. When another client takes it, A loses the setting and the other client gets it."],
        ["PgBouncer reset the server with <code>DISCARD ALL</code> after the statement", "<code>server_reset_query</code> runs only in session mode, unless <code>server_reset_query_always = 1</code>."]],
      correct: [1], explain: "<p>Parameters the server reports (like <code>search_path</code> on PostgreSQL 18) are tracked by PgBouncer 1.26 per client; <code>statement_timeout</code> isn't one of them.</p>" },
    { id: "cp-q5", type: "multi", diff: 2, stem: "<p>Which of these keep working behind PgBouncer 1.26 in transaction mode? Choose all that apply.</p>",
      options: [["SQL <code>PREPARE</code> and <code>EXECUTE</code>", "Broken: the <code>EXECUTE</code> ran on another server and got \"prepared statement does not exist\"."],
        ["<code>SET LOCAL</code> inside a transaction", "Correct. It ends with the transaction, which keeps one server connection from start to end."],
        ["Driver (protocol-level) prepared statements with the default <code>max_prepared_statements</code>", "Correct. Since 1.21 PgBouncer re-prepares them per server; 200 is the default since 1.24."],
        ["<code>pg_advisory_lock</code> held across transactions", "Broken: the lock stays on the server connection after the client leaves. Use <code>pg_advisory_xact_lock</code>."]],
      correct: [1, 2], explain: "<p>Everything that lives in the session and outlasts a transaction breaks; what is scoped to the transaction, or translated by PgBouncer, works.</p>" },
    { id: "cp-q6", type: "single", diff: 3, stem: "<p>A team adds PgBouncer in transaction mode. Tests pass with one developer clicking around; in production, users occasionally get each other's temporary data. Why did the tests miss it?</p>",
      options: [["Tests use a different PgBouncer version", "Not needed to explain it: any version behaves this way."],
        ["Temporary tables are cleaned up faster in testing", "Nothing cleans them in transaction mode; they live as long as the server connection."],
        ["The test database has <code>max_connections</code> too low", "The number of server connections isn't the trigger; contention for them is."],
        ["PgBouncer reuses the most recently used free server connection, so a lone client always gets the same one", "Correct. State only moves between clients when another client takes the server between two of yours, which happens under concurrent load. The recordings force it with a second client."]],
      correct: [3], explain: "<p>Recorded: client A created <code>cart</code> on server 2112 and disconnected; client B on 2112 read A's row. Use <code>ON COMMIT DROP</code>.</p>" },
    { id: "cp-q7", type: "numeric", diff: 2, stem: "<p>A service handles 6,000 requests per second, and each request holds a database connection for 4 ms. By Little's law, how many connections are busy on average?</p>",
      answer: 24, tol: 0.5, unit: "connections", mistakes: { "1500": "That divides 6,000 by 4: the time must be in seconds, 0.004 s.", "24000": "4 ms is 0.004 s, not 4 s." },
      explain: "<p>L = &lambda; &times; W = 6,000/s &times; 0.004 s = 24. Size the database side for that (plus headroom for bursts), not for pods &times; pool size.</p>" },
    { id: "cp-q8", type: "single", diff: 2, stem: "<p>Through a pool of 8, a handler that keeps a transaction open during a 50 ms HTTP call ran 154 transactions per second. What is the fix?</p>",
      options: [["Make the HTTP call outside the transaction: read, commit, call, then a short write transaction that checks its assumptions", "Correct. With the call outside, the same 8 connections served 1,928 per second, limited by the clients' own wait."],
        ["Raise the pool to 100 connections", "It restores throughput (1,929/s direct) but by holding 100 sessions idle in transaction with row locks; at 2,000 clients you hit max_connections."],
        ["Switch PgBouncer to statement mode", "Statement mode refuses multi-statement transactions; the handler would break."],
        ["Lower <code>work_mem</code>", "Memory isn't the bottleneck; the connections are held while nothing runs on them."]],
      correct: [0], explain: "<p>8 connections &divide; 0.052 s per request = 154/s. The time a request holds a connection is the lever in Little's law.</p>" },
    { id: "cp-q9", type: "single", diff: 3, stem: "<p>PostgreSQL restarts for 0.3 s while 20 clients query through PgBouncer in transaction mode. What did the recording show?</p>",
      options: [["All 20 clients lost their connections", "That was the direct case. Through PgBouncer only part of them did."],
        ["No client noticed anything", "Clients with a query running, or asking for a server during the restart, got errors."],
        ["7 to 11 clients got errors and were disconnected; the others carried on without reconnecting", "Correct. A pooler keeps idle clients' connections and reconnects behind them, but it can't save a query that was running. Clients still need retries and idempotency."],
        ["PgBouncer replayed the interrupted queries on the new server", "PgBouncer never replays queries; it can't know whether they took effect."]],
      correct: [2], explain: "<p>Errors seen: \"terminating connection due to administrator command\" and \"server login has been failing, cached error: the database system is shutting down\".</p>" },
    { id: "cp-q10", type: "single", diff: 2, stem: "<p>Which statement about MySQL connections is true, from this lesson's recordings?</p>",
      options: [["Each connection is a forked process, like PostgreSQL", "MySQL serves each connection with a thread in one mysqld process."],
        ["Its thread pool is part of MySQL Community 8.4", "The thread pool is an Enterprise feature (and in Percona Server and MariaDB); Community uses one thread per connection."],
        ["Each idle connection costs about 2 MB because of preallocated sort and join buffers", "Those buffers are allocated when a query needs them; idle connections cost about 0.33 MB."],
        ["After 4,215 logins, only 3 threads had been created, because finished threads wait in the thread cache", "Correct. <code>thread_cache_size</code> defaults to 9 (8 + max_connections/100), and the login itself was 0.8 ms without TLS thanks to caching_sha2_password's cache."]],
      correct: [3], explain: "<p>Cheap idle connections don't make many active ones cheap: InnoDB shares the same cores and has its own contention.</p>" }
  ];

  const OES = [
    { id: "cp-oe1", code: "D", label: "Design / debugging", diff: 2, prompt: "A service has 200 pods with 20 connections each. What goes wrong, and how do you fix it?",
      model: "<p><b>Middle:</b> 4,000 connections. With PostgreSQL's default <code>max_connections = 100</code>, most pods fail at startup with \"too many clients\". Raising the limit isn't the fix, because each connection is a process with its own memory and the server can only run as many queries as it has cores. Use smaller pools per pod and a pooler like PgBouncer in transaction mode.</p><p><b>Senior:</b> I'd start from the load, not the connection count. By Little's law, at, say, 10,000 requests per second and 3 ms per request holding a connection, about 30 connections are busy on average, 0.15 per pod. So pools of 3 to 5 per pod almost never wait. If 4,000 were allowed, the idle cost alone is about 5 GB (1.3 MB each, measured), and under a burst far more than the cores' worth become active: in my test on 2 cores, 1,000 active direct clients got 40 to 63% of the peak throughput at 40 to 64 ms average latency, while PgBouncer with 8 server connections kept about 49,000/s. So: per-pod pools sized from per-pod load, PgBouncer in transaction mode with a server pool of a few times the cores and a total under <code>max_connections</code> minus admin and replication needs, short transactions, and fast-fail timeouts (<code>query_wait_timeout</code>, the pool's connection timeout). Then check the app for session state that transaction mode breaks: plain <code>SET</code>, SQL <code>PREPARE</code>, session advisory locks, temp tables, <code>LISTEN</code>.</p>",
      must: ["4,000 > max_connections; raising it doesn't add throughput", "pooler (PgBouncer transaction mode) and smaller per-pod pools"],
      nice: ["Little's law to find the busy count"],
      senior: ["throughput collapse past cores, memory per process, what transaction mode breaks, timeouts"],
      flags: ["\"set max_connections to 5,000\"", "\"add read replicas\" as the fix"],
      follow: ["How do you size PgBouncer's server pool?", "What do you check in the code before enabling transaction mode?"] },
    { id: "cp-oe2", code: "W", label: "Why / mechanism", diff: 2, prompt: "Why not just raise max_connections to 5,000?",
      model: "<p><b>Middle:</b> every PostgreSQL connection is a process with its own memory, and only as many queries run at once as there are cores. Thousands of connections waste memory and, when many are active, make the server slower, not faster.</p><p><b>Senior:</b> idle connections cost about 1.3 MB each (5,000 is 6.5 GB) plus slots and file descriptors; since PostgreSQL 14 they no longer slow down snapshots, and in my test 1,000 idle connections didn't change throughput. Active ones are the problem: context switches, contention on buffer mapping, WAL insertion and lock manager locks, and work_mem multiplied by every concurrent sort, so a high limit forces a low work_mem. With large shared buffers and no huge pages each busy backend can carry 64 MB of page tables at 32 GB. And the setting needs a restart because it sizes shared memory. The fix is to cap concurrency where it's cheap: a pooler queues clients and keeps a few dozen server connections busy.</p>",
      must: ["process per connection: memory", "only cores' worth run at once; more active = contention, lower throughput"],
      nice: ["idle vs active distinction (PG14 snapshot work)"],
      senior: ["work_mem multiplication, page tables / huge pages, restart required"],
      flags: ["\"connections are just sockets, they're free\""],
      follow: ["What is different about MySQL here?", "How would you prove the server is past its peak concurrency?"] },
    { id: "cp-oe3", code: "W", label: "Why / mechanism", diff: 3, prompt: "PgBouncer in transaction mode: what stops working, and why?",
      model: "<p><b>Middle:</b> in transaction mode a client gets a server connection only for one transaction, so anything stored in the session between transactions breaks: session <code>SET</code>, SQL prepared statements, session advisory locks, temp tables, <code>LISTEN</code>. Use transaction-scoped versions instead.</p><p><b>Senior:</b> the state stays on the server connection, so it fails both ways: the client loses it and the next client on that server inherits it. In my recording a <code>SET statement_timeout</code> was missing for the client on its next transaction and cancelled another client's query; a temp table created by one client was readable by the next. Replacements: <code>SET LOCAL</code> or <code>ALTER ROLE ... SET</code>, <code>pg_advisory_xact_lock</code>, <code>ON COMMIT DROP</code>, a direct connection for listeners. Protocol-level prepared statements work since 1.21 with <code>max_prepared_statements</code> (on by default since 1.24), and 1.26 tracks parameters the server reports, such as <code>search_path</code> on PostgreSQL 18. These bugs hide in testing because PgBouncer reuses the most recently used server, so they appear only under concurrency; and <code>server_reset_query</code> doesn't run in transaction mode.</p>",
      must: ["server connection per transaction, not per session", "SET, PREPARE, advisory locks, temp tables, LISTEN"],
      nice: ["replacements: SET LOCAL, xact locks, ON COMMIT DROP"],
      senior: ["state leaks to other clients; protocol prepared statements in 1.21+; hidden under low concurrency"],
      flags: ["\"transaction mode is just faster session mode\""],
      follow: ["How would you find these patterns in a large codebase?", "Why does session mode not need any of these changes, and what does it cost?"] },
    { id: "cp-oe4", code: "D", label: "Design / debugging", diff: 2, prompt: "How big should an application's connection pool be?",
      model: "<p><b>Middle:</b> smaller than people think. Start from the database's cores (a common starting point is about cores &times; 2 for active connections) and divide that budget across application instances; more connections than the database can run at once only queue inside it.</p><p><b>Senior:</b> per instance, Little's law: peak requests per second &times; time each request holds a connection = busy connections; add headroom for bursts, which a queueing model (Erlang C) can quantify, and check that the total over all instances fits the database's budget. Then reduce the hold time: no external calls inside transactions (in my test a 50 ms call inside a transaction cut a pool of 8 from 1,928 to 154 transactions per second). With many instances, put PgBouncer in transaction mode in front and size its server pool from the database's cores. Set a short wait timeout so exhaustion fails fast, a max lifetime below any idle timeout in between, and <code>idle_in_transaction_session_timeout</code> on the server.</p>",
      must: ["based on database cores and busy connections, not threads", "total across instances must fit the database"],
      nice: ["Little's law"],
      senior: ["hold time is the lever; queueing headroom; timeouts and lifetimes"],
      flags: ["\"one connection per thread\"", "\"as big as possible to avoid waiting\""],
      follow: ["What metrics tell you the pool is too small vs the database too slow?", "How does this change with PgBouncer in front?"] },
    { id: "cp-oe5", code: "C", label: "Comparison", diff: 2, prompt: "How do PostgreSQL and MySQL differ in how they handle connections?",
      model: "<p><b>Middle:</b> PostgreSQL forks a process per connection; MySQL uses a thread per connection in one process. So MySQL connections are cheaper to open and to keep, and PostgreSQL deployments almost always use an external pooler.</p><p><b>Senior:</b> in my tests a new PostgreSQL connection cost 4.3 to 4.9 ms (SCRAM 2.7 ms) and 1.33 MB idle; MySQL 8.4 0.8 ms without TLS (caching_sha2_password caches the hash after the first login, and the thread cache reused threads: 3 created for 4,215 logins) and 0.33 MB idle. Both suffer the same way when too many connections are active, because the cores are shared; MySQL's answer inside the server is the thread pool (Enterprise, Percona, MariaDB), PostgreSQL's is outside (PgBouncer). Limits: 100 vs 151 by default, \"too many clients already\" vs error 1040, PostgreSQL needs a restart to change it. Poolers: PgBouncer multiplexes and leaves session state to you; ProxySQL detects session state (user variables, temp tables, GET_LOCK, open transactions) and pins the client. MySQL closes idle connections after <code>wait_timeout</code> (8 h), so pools must retire connections earlier.</p>",
      must: ["process vs thread per connection", "PostgreSQL relies on an external pooler"],
      nice: ["thread cache, cheaper idle connections in MySQL"],
      senior: ["numbers; thread pool editions; ProxySQL pinning vs PgBouncer; wait_timeout"],
      flags: ["\"MySQL can handle unlimited connections\""],
      follow: ["When would you still put ProxySQL in front of MySQL?", "What does MySQL's admin connection solve?"] }
  ];

  const WRONG = [
    ["We'll raise max_connections to 5,000 so every pod can connect.", "Connections aren't throughput. Past a few per core, active connections lower it: 1,000 direct clients on 2 cores got 40 to 63% of the peak, at 40 to 64 ms."],
    ["Each PostgreSQL connection uses 15 MB, look at top.", "That RSS is mostly shared buffers and code counted in every process. The measured private cost was 1.33 MB idle, growing with caches and work_mem."],
    ["Idle connections slow down every query.", "Not since PostgreSQL 14: 1,000 idle connections left throughput unchanged on 18. They cost memory and slots; idle in transaction is the dangerous kind."],
    ["Opening a connection per request is fine, it's just a socket.", "It's a fork and a SCRAM exchange: 4 ms against a 0.1 ms query. One client went from 10,000+ to under 200 transactions per second."],
    ["PgBouncer in transaction mode is a drop-in change.", "It breaks session state: a SET leaked to another client and cancelled its query, a temp table was read by the next user, an advisory lock outlived its client."],
    ["Prepared statements never work behind PgBouncer.", "Driver (protocol-level) prepared statements work since 1.21 with max_prepared_statements, on by default since 1.24. SQL PREPARE is what breaks."],
    ["A bigger pool means fewer timeouts.", "Only if the database has idle cores. With a 50 ms call inside the transaction, the fix was moving the call out (154 to 1,928/s), not more connections."],
    ["The pooler makes failover invisible to the app.", "It hides it from idle clients only: 7 to 11 of 20 clients still got errors during a 0.3 s restart. Retries and idempotency are still needed."],
    ["MySQL uses threads, so connection count doesn't matter there.", "Idle MySQL connections are cheap (0.33 MB), but active ones compete for the same cores; that's why Enterprise, Percona and MariaDB ship a thread pool."]
  ];

  Course.lesson({
    id: "m04-l02", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      segInit("ccV", ccV, v => { ccV = v; renderCc(); });
      renderCc();
      segInit("imSb", imSb, v => { imSb = v; renderIm(); });
      segInit("imHp", imHp, v => { imHp = v; renderIm(); });
      $("#imN").addEventListener("input", e => { imN = +e.target.value; renderIm(); });
      renderIm();
      segInit("tcW", tcW, v => { tcW = v; renderTc(); });
      $("#tcC").addEventListener("input", e => { tcC = +e.target.value; renderTc(); });
      renderTc();
      Course.onTheme(() => renderTc());
      $("#pmF").innerHTML = PM.map((p, i) => '<button type="button" data-v="' + i + '">' + esc(p.f) + "</button>").join("");
      segInit("pmF", pmF, v => { pmF = v; renderPm(); });
      segInit("pmM", pmM, v => { pmM = v; renderPm(); });
      renderPm();
      ["Pods", "Pool", "Rps", "Ms", "Max", "Cores"].forEach(k => {
        const el = $("#ps" + k), key = k.toLowerCase();
        el.value = ps[key];
        el.addEventListener("input", e => { ps[key] = +e.target.value; renderPs(); });
      });
      renderPs();
      segInit("hcW", hcW, v => { hcW = v; renderHc(); });
      segInit("hcR", hcR, v => { hcR = v; renderHc(); });
      renderHc();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
