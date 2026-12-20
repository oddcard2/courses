/* Lesson IV.1 (m04-l01): Replication.
 * Widgets: binlog formats (bf), commit latency by synchronous_commit (cw), stale reads (sr), read-your-writes
 * stepper (ry), standby query conflicts (cf), failover model (fo). Recorded on PostgreSQL 18.7 (docker postgres:18)
 * and MySQL 8.4.13 (docker mysql:8.4) on 2026-12-20, 4 vCPU VM, default settings, unless a note says otherwise.
 * bf: UPDATE of 100,000 rows; binlog growth from SHOW BINARY LOG STATUS.
 * cw: pgbench -N, scale 10, -T 8, one synchronous standby behind a delaying TCP proxy; two runs.
 * sr: Python, 1,000 trials of UPDATE on the primary then an immediate SELECT on an async standby; three runs.
 * ry: one connection per server; replica 2 with recovery_min_apply_delay = 2s, MySQL replica with SOURCE_DELAY = 2.
 * cf: 60 s Repeatable Read query on the standby, pgbench -N -R 500 on the primary, VACUUM at 5 s; replay_lag each second.
 * fo: a model of documented behaviour; the asynchronous, unfenced path matches lab Part C. */
(function () {
  const { $, segInit, escapeHTML, svgEl } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  const f1 = (n) => n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : nf(n);
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function row(name, sub, pct, num, numSub, cls) {
    return '<div class="ap-row' + (cls ? " " + cls : "") + '"><div class="ap-name"><b>' + name + "</b>" + (sub ? '<span class="ap-sub">' + sub + "</span>" : "") +
      '</div><div class="ap-bar"><i style="width:' + Math.max(0.6, Math.min(100, pct)).toFixed(1) + '%"></i></div><div class="ap-num"><span>' + num + "</span>" + (numSub ? '<span class="ap-sub">' + numSub + "</span>" : "") + "</div></div>";
  }

  /* ---------------------------------------------------------------- binlog formats (bf), recorded */
  const BF = [
    { name: "ROW, full image", bytes: 2410866, rows: "binlog_format = ROW, binlog_row_image = FULL (the defaults)",
      inside: "one Table_map event, then Update_rows events holding every changed row twice: all columns before and all columns after",
      replica: "finds each row by its primary key and writes the after image; it never evaluates v + 1",
      why: "The default. The replica gets the result, so functions, LIMIT and triggers can't make it diverge. The cost is size: 100,000 rows of about 110 bytes, twice." },
    { name: "ROW, minimal image", bytes: 1004674, rows: "binlog_format = ROW, binlog_row_image = MINIMAL",
      inside: "the same events, but the before image holds only the primary key and the after image only the changed column v",
      replica: "same as full: look up by key, write the new value",
      why: "Less than half the size for the same safety, as long as every table has a primary key. The trade: a CDC consumer or an auditor no longer sees the unchanged columns or the old values of the row." },
    { name: "STATEMENT", bytes: 303, rows: "binlog_format = STATEMENT",
      inside: "one Query event with the text UPDATE app.t SET v = v + 1",
      replica: "parses and runs the UPDATE again, scanning all 100,000 rows itself",
      why: "Tiny on the wire, but the replica repeats the work, and anything that can give a different answer there (UPDATE ... LIMIT, UUID(), SYSDATE(), a non-deterministic function) silently makes the copies differ. MySQL writes note 1592 for such statements and logs them anyway." }];
  let bfF = 0;
  function renderBf() {
    const max = BF[0].bytes;
    $("#bfRows").innerHTML = BF.map((b, i) => row(esc(b.name), "", b.bytes / max * 100, b.bytes > 9999 ? (b.bytes / 1e6).toFixed(2) + " MB" : nf(b.bytes) + " bytes", "", i === bfF ? "rp-sel" : "")).join("");
    const b = BF[bfF];
    $("#bfKp").innerHTML = kpi("binlog bytes for one UPDATE", b.bytes > 9999 ? (b.bytes / 1e6).toFixed(2) + " MB" : nf(b.bytes) + " B", (b.bytes / 100000).toFixed(b.bytes > 9999 ? 1 : 3) + " bytes per changed row", bfF === 2 ? "rp-warn" : "") +
      kpi("inside the event", "", esc(b.inside)) + kpi("what the replica does", "", esc(b.replica));
    $("#bfWhy").innerHTML = "<b>" + esc(b.rows) + ".</b> " + esc(b.why);
  }

  /* ---------------------------------------------------------------- commit latency (cw), recorded */
  const CW = [ // [round trip][level: off, local, remote_write, on, remote_apply][clients 1, 16] = [tps run 1, latency ms run 1, tps run 2, latency ms run 2]
    [[[3938, 0.254, 3654, 0.274], [21331, 0.75, 20079, 0.797]],
     [[2404, 0.416, 2734, 0.366], [11497, 1.392, 9623, 1.663]],
     [[1442, 0.694, 1194, 0.837], [8393, 1.906, 9807, 1.631]],
     [[1270, 0.788, 1309, 0.764], [8163, 1.96, 7659, 2.089]],
     [[1197, 0.835, 1165, 0.859], [7167, 2.233, 7609, 2.103]]],
    [[[4116, 0.243, 3880, 0.258], [20501, 0.78, 22007, 0.727]],
     [[2076, 0.482, 2427, 0.412], [9212, 1.737, 11416, 1.402]],
     [[295, 3.392, 300, 3.332], [3871, 4.134, 3895, 4.108]],
     [[291, 3.436, 293, 3.418], [3655, 4.378, 3756, 4.26]],
     [[277, 3.616, 307, 3.252], [3603, 4.441, 3589, 4.458]]],
    [[[4360, 0.229, 4042, 0.247], [22961, 0.697, 22369, 0.715]],
     [[2217, 0.451, 2278, 0.439], [9456, 1.692, 10756, 1.488]],
     [[81, 12.342, 84, 11.96], [1279, 12.507, 1237, 12.938]],
     [[83, 12.04, 83, 11.987], [1244, 12.862, 1272, 12.576]],
     [[83, 12.066, 86, 11.688], [1261, 12.693, 1227, 13.041]]],
    [[[3680, 0.272, 3805, 0.263], [23308, 0.686, 20811, 0.769]],
     [[2011, 0.497, 2015, 0.496], [9385, 1.705, 9070, 1.764]],
     [[19, 52.747, 19, 53.435], [300, 53.332, 296, 54.131]],
     [[19, 53.087, 19, 53.264], [297, 53.855, 295, 54.314]],
     [[19, 52.91, 19, 52.959], [294, 54.347, 294, 54.357]]]];
  const CF_SERIES = { // replay_lag in seconds, sampled every second (0 = caught up)
    default: [0.89, 1.88, 2.88, 3.88, 4.88, 6.0, 6.88, 7.88, 8.88, 9.88, 10.88, 11.88, 12.81, 13.88, 14.88, 15.88, 16.88, 17.88, 18.88, 19.88, 20.88, 21.88, 22.88, 23.88, 24.88, 25.88, 26.88, 27.88, 28.88, 29.88, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    feedback: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    wait: [0.68, 1.68, 2.68, 3.68, 4.68, 5.78, 6.68, 7.68, 8.68, 9.68, 10.68, 11.68, 12.68, 13.67, 14.68, 15.68, 16.68, 17.68, 18.68, 19.68, 20.68, 21.68, 22.68, 23.68, 24.68, 25.68, 26.68, 27.68, 28.68, 29.68, 30.68, 31.67, 32.68, 33.67, 34.68, 35.68, 36.68, 37.68, 38.68, 39.68, 40.68, 41.67, 42.68, 43.67, 44.68, 45.68, 46.68, 47.68, 48.68, 49.68, 50.68, 51.68, 52.68, 53.68, 54.68, 55.68, 56.68, 57.68, 58.68, 59.68, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
  };
  const CW_RTT = ["0 ms", "2 ms", "10 ms", "50 ms"];
  const CW_LV = [
    ["off", "returns before even the local flush", "the last ~0.6 s of commits can vanish in a crash", "rp-badrow"],
    ["local", "local flush only: asynchronous replication", "a failover can lose what the standby hadn't received", "rp-warnrow"],
    ["remote_write", "standby received it and handed it to its OS", "safe unless the standby's OS crashes too", ""],
    ["on", "standby flushed it to disk (the default once a standby is synchronous)", "no acknowledged commit is lost on failover", "rp-goodrow"],
    ["remote_apply", "standby replayed it: visible to its queries", "also fresh reads on that standby", "rp-goodrow"]];
  let cwR = 1, cwC = 0;
  const rng = (a, b, d) => { const lo = Math.min(a, b), hi = Math.max(a, b); return Math.abs(a - b) / a > 0.1 ? d(lo) + "&#8211;" + d(hi) : d(a); };
  function renderCw() {
    const d = CW[cwR];
    const maxT = Math.max(...d.map(l => l[cwC][0]));
    $("#cwRows").innerHTML = d.map((l, i) => {
      const v = l[cwC], L = CW_LV[i];
      return row("<code>" + L[0] + "</code>", esc(L[1]), v[0] / maxT * 100, rng(v[1], v[3], x => x.toFixed(x < 10 ? 2 : 1)) + " ms", rng(v[0], v[2], nf) + " commits/s", L[3]);
    }).join("");
    const loc = d[1][cwC], on = d[3][cwC], ra = d[4][cwC];
    $("#cwKp").innerHTML = kpi("on vs local: latency", (on[1] / loc[1]).toFixed(1) + "&#215;", on[1].toFixed(2) + " ms against " + loc[1].toFixed(2) + " ms", cwR ? "rp-warn" : "") +
      kpi("on: commits per second", nf(on[0]), (cwC ? "16 clients" : "1 client") + ", round trip " + CW_RTT[cwR]) +
      kpi("remote_apply vs on", "+" + Math.max(0, ra[1] - on[1]).toFixed(2) + " ms", "replay was fast on this standby");
    $("#cwWhy").innerHTML = "<b>Round trip " + CW_RTT[cwR] + ", " + (cwC ? "16 clients" : "1 client") + ".</b> " + [
      "No network delay, so the remote levels pay only for the extra hop through the standby's walreceiver and its feedback message: about twice local's latency with one client, while 16 clients hide part of it by committing in groups.",
      "A 2 ms round trip, typical inside one availability zone, already makes a synchronous commit about seven times slower than a local one for a single client: 3.4 ms instead of 0.45 ms. Sixteen clients still get 3,700 commits a second, because they wait in parallel.",
      "A 10 ms round trip, like a neighbouring zone or data centre, puts every synchronous commit at about 12 ms. One client: 83 commits a second.",
      "A 50 ms round trip, another region: 53 ms per commit, 19 commits a second for one client and under 300 for sixteen. This is why cross-region replicas are almost always asynchronous, and synchronous replication stays inside one region."][cwR];
  }

  /* ---------------------------------------------------------------- stale reads (sr), recorded */
  const SR = [ // stale of 1000, median and max ms until visible
    { name: "Idle primary", stale: 855, med: 0.30, max: 4.41 },
    { name: "Primary under load (8 pgbench clients, -N)", stale: 878, med: 0.33, max: 20.02 },
    { name: "Idle primary, second run", stale: 909, med: 0.28, max: 2.73 }];
  let srL = 0;
  function renderSr() {
    const s = SR[srL], pct = s.stale / 10;
    $("#srKp").innerHTML = kpi("reads that saw the old name", pct.toFixed(1) + "%", nf(s.stale) + " of 1,000", "rp-bad") +
      kpi("median time until visible", s.med.toFixed(2) + " ms", "polling the standby after a stale read") +
      kpi("worst time until visible", s.max.toFixed(1) + " ms", srL === 1 ? "load stretches the tail" : "", srL === 1 ? "rp-warn" : "");
    const n = Math.round(pct);
    let h = "";
    for (let i = 0; i < 100; i++) h += '<i class="' + (i < n ? "rp-d-bad" : "rp-d-ok") + '"></i>';
    $("#srDots").innerHTML = h;
    $("#srDots").setAttribute("aria-label", s.name + ": " + n + " of every 100 reads right after the write saw the old name");
  }

  /* ---------------------------------------------------------------- read your own write (ry), recorded */
  const UPD = "UPDATE profiles SET display_name = 'Ann Lee' WHERE user_id = 42;";
  const SEL = "SELECT display_name FROM profiles WHERE user_id = 42;";
  const NODE = { P: "Primary", R: "Replica (2 s apply delay)", R1: "Replica 1 (no delay)", R2: "Replica 2 (2 s apply delay)", S: "MySQL source", M: "MySQL replica (SOURCE_DELAY 2)" };
  const RY = [
    { name: "Write on the primary, read from a lagging replica",
      steps: [
        ["P", UPD, "UPDATE 1 (1.4 ms)", "ok"],
        ["R", SEL, "'Ann' (3.2 ms): the old name", "bad"],
        ["R", "SELECT pg_last_wal_receive_lsn(), pg_last_wal_replay_lsn();", "0/3B517BB8 | 0/3B517B90: received, not yet replayed", "wait"],
        ["P", "SELECT pg_current_wal_lsn();", "0/3B517BB8: the replica has every byte of it", "ok"],
        ["R", "(2.1 s later) " + SEL, "'Ann Lee'", "good"]],
      why: "The replica already had the WAL for the update (its receive LSN equals the primary's position), but nothing is visible until the startup process replays it. A read in between is stale no matter how fast the network is." },
    { name: "Read your write with an LSN token",
      steps: [
        ["P", UPD, "UPDATE 1 (1.0 ms)", "ok"],
        ["P", "SELECT pg_current_wal_lsn();", "0/3B517CE8: the session stores this token", "ok"],
        ["R", "SELECT pg_last_wal_replay_lsn() >= '0/3B517CE8';", "false: the replica hasn't replayed the write yet", "wait"],
        ["R", "(the same check every 50 ms)", "true after 40 checks, 2,029 ms", "wait"],
        ["R", SEL, "'Ann Lee' (0.3 ms)", "good"]],
      why: "The token says exactly how far a replica must be. The data layer can wait, as here, pick another replica that is already past it, or fall back to the primary after a time limit. Other users' reads are not affected at all." },
    { name: "Make the replica synchronous (synchronous_commit = on)",
      steps: [
        ["P", "SELECT application_name, sync_state FROM pg_stat_replication;", "standby1 | async\nstandby2 | sync  (replica 2 is now synchronous)", "ok"],
        ["P", UPD, "UPDATE 1 (1.8 ms): the standby confirmed it flushed the WAL", "ok"],
        ["R", SEL, "'Ann': still the old name", "bad"]],
      why: "Synchronous replication waits until the standby has the WAL safely on disk. That protects the commit from a failover; it says nothing about replay. A synchronous standby can serve stale reads, and here it did." },
    { name: "Commit with synchronous_commit = remote_apply",
      steps: [
        ["P", "SET synchronous_commit = remote_apply;\n" + UPD, "UPDATE 1 after 2,003 ms: the commit waited for the replay", "wait"],
        ["R", SEL, "'Ann Lee' (0.5 ms)", "good"]],
      why: "remote_apply moves the commit's answer to the moment the synchronous standby has replayed it, so any read there afterwards is fresh. The cost lands on the writer: every such commit waits for replay, including this replica's 2-second delay." },
    { name: "Two replicas at different lag",
      steps: [
        ["P", UPD, "UPDATE 1 (1.6 ms)", "ok"],
        ["R1", "(200 ms later, the user's first page load) " + SEL, "'Ann Lee' (1.7 ms)", "good"],
        ["R2", "(the next page load, routed to the other replica) " + SEL, "'Ann' (0.5 ms): time went backwards", "bad"]],
      why: "Each read on its own is a valid snapshot of the past, but together they show the user a change and then take it away. Pinning a user to one replica gives monotonic reads; it doesn't give read-your-writes, which still needs one of the other fixes." },
    { name: "MySQL 8.4: wait for the GTID",
      steps: [
        ["S", "UPDATE profiles SET display_name = 'Ann Lee' WHERE user_id = 42;", "1 row affected (1.2 ms)", "ok"],
        ["S", "SELECT @@global.gtid_executed;", "5e7ffb87-...:1-19: the token", "ok"],
        ["M", SEL, "'Ann': stale", "bad"],
        ["M", "SELECT WAIT_FOR_EXECUTED_GTID_SET('5e7ffb87-...:1-19', 5);", "0 after 3,000 ms: the set arrived before the 5 s timeout (1 would mean timeout)", "wait"],
        ["M", SEL, "'Ann Lee' (0.3 ms)", "good"]],
      why: "The same pattern with GTIDs, and MySQL has the wait built in. SOURCE_DELAY is counted in whole seconds from the source's commit timestamp, which is why a 2-second delay took 3 seconds to clear here. In production you would read the session's own GTID (session_track_gtids) rather than the global set." }];
  let ryC = 0, ryP = 1;
  function renderRy() {
    const c = RY[ryC], n = c.steps.length;
    if (ryP > n) ryP = n; if (ryP < 1) ryP = 1;
    $("#ryTx").innerHTML = c.steps.map((s, i) => {
      const shown = i < ryP, now = i === ryP - 1;
      const cls = "rp-st" + (!shown ? " rp-future" : "") + (now ? " rp-now" : "") + (shown ? " rp-" + s[3] : "");
      return '<div class="' + cls + '"><span class="rp-node rp-n-' + s[0].charAt(0) + '">' + esc(NODE[s[0]]) + '</span><div class="rp-sql">' + esc(s[1]).replace(/\n/g, "<br>") +
        (shown ? '<span class="rp-r">&#8594; ' + esc(s[2]).replace(/\n/g, "<br>") + "</span>" : "") + "</div></div>";
    }).join("");
    $("#ryPos").textContent = "Step " + ryP + " of " + n;
    $("#ryWhy").innerHTML = "<b>" + esc(c.name) + ".</b> " + (ryP === n ? esc(c.why) : "Press Next step.");
    $("#ryBack").disabled = ryP <= 1; $("#ryNext").disabled = ryP >= n;
  }

  /* ---------------------------------------------------------------- standby query conflicts (cf), recorded */
  const CF = [
    { key: "default", end: 30.1, endText: "cancelled at 30.1 s", query: "canceling statement due to conflict with recovery (40001)", dead: "27 (31 in the other run)", peak: "29.9 s (29.6 s)",
      why: "Replay stopped almost at once: pgbench's updates let the primary prune old row versions, and the standby's 60-second snapshot still needed them. PostgreSQL waited max_standby_streaming_delay, 30 s, then cancelled the query, replayed the backlog in under a second, and lag dropped to 0. Everyone reading this replica during those 30 seconds read 30-second-old data." },
    { key: "feedback", end: 60.1, endText: "finished at 60.1 s", query: "finished normally", dead: "2,979 (3,080 in the other run)", peak: "0 s",
      why: "The standby reports the oldest transaction it still needs, and the primary's VACUUM keeps those row versions for it. No conflict, no lag, the query finishes. The bill is on the primary: about 3,000 dead rows that VACUUM could not remove, and that grow for as long as the standby query runs. A forgotten transaction on a replica now bloats the primary (lesson III.3)." },
    { key: "wait", end: 60.0, endText: "finished at 60.0 s", query: "finished normally", dead: "29 (179 in the other run)", peak: "59.7 s (59.6 s)",
      why: "With -1 the standby never cancels: it waits as long as the query runs. The query finished, and the replica was a full minute behind by then. For a reporting replica that nobody reads for fresh data, that can be the right choice. For an HA standby it means a failover during the report would first have to replay a minute of WAL." }];
  let cfM = 0;
  function renderCf() {
    const svg = $("#cfSvg"); svg.innerHTML = "";
    const W = 680, H = 260, x0 = 54, x1 = 664, y0 = 216, y1 = 22, T = 72, Y = 65;
    const X = t => x0 + (x1 - x0) * t / T, Yp = v => y0 - (y0 - y1) * v / Y;
    const add = (tag, at, txt) => { const e = svgEl(tag, at); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; };
    for (let v = 0; v <= 60; v += 20) { add("line", { x1: x0, x2: x1, y1: Yp(v), y2: Yp(v), class: "rp-grid" }); add("text", { x: x0 - 8, y: Yp(v) + 4, "text-anchor": "end", class: "sv-small" }, v + " s"); }
    for (let t = 0; t <= 70; t += 10) add("text", { x: X(t), y: y0 + 18, "text-anchor": "middle", class: "sv-small" }, t + " s");
    add("text", { x: x1, y: y0 + 36, "text-anchor": "end", class: "sv-small" }, "time since the standby query started");
    add("text", { x: x0, y: 14, class: "sv-small" }, "replay lag");
    add("line", { x1: X(5), x2: X(5), y1: y1, y2: y0, class: "rp-mark" });
    add("text", { x: X(5) + 4, y: y1 + 10, class: "sv-tiny" }, "VACUUM on the primary");
    const c = CF[cfM], s = CF_SERIES[c.key];
    add("line", { x1: X(c.end), x2: X(c.end), y1: y1, y2: y0, class: cfM === 0 ? "rp-mark-bad" : "rp-mark" });
    add("text", { x: c.end > 50 ? X(c.end) - 4 : X(c.end) + 4, y: y1 + 24, "text-anchor": c.end > 50 ? "end" : "start", class: "sv-tiny" }, "query " + c.endText);
    add("polyline", { points: s.map((v, i) => X(i).toFixed(1) + "," + Yp(v).toFixed(1)).join(" "), class: "rp-line" + (cfM === 1 ? " rp-line-ok" : "") });
    svg.setAttribute("aria-label", "Replay lag over 72 seconds, " + ["default settings: it climbs one second per second to 29.9 s, then drops to zero when the query is cancelled at 30 s", "hot_standby_feedback on: it stays at zero", "max_standby_streaming_delay -1: it climbs to 59.7 s and drops to zero when the query finishes at 60 s"][cfM]);
    $("#cfKp").innerHTML = kpi("standby query", c.endText, esc(c.query), cfM === 0 ? "rp-bad" : "rp-ok") +
      kpi("peak replay lag", c.peak.split(" (")[0], "other run: " + (c.peak.split(" (")[1] || "0 s").replace(")", ""), cfM === 2 ? "rp-bad" : cfM === 0 ? "rp-warn" : "rp-ok") +
      kpi("dead rows left by VACUUM on the primary", c.dead.split(" (")[0], c.dead.split(" (")[1].replace(")", ""), cfM === 1 ? "rp-warn" : "");
    $("#cfWhy").innerHTML = "<b>" + ["Defaults: hot_standby_feedback = off, max_standby_streaming_delay = 30s.", "hot_standby_feedback = on.", "max_standby_streaming_delay = -1."][cfM] + "</b> " + esc(c.why);
  }

  /* ---------------------------------------------------------------- failover model (fo) */
  // State per step: nodes { A, B, C } each { role, n (orders), note }, plus acked, waiting, lost, primaries.
  function foSteps(mode, fenced) {
    const q = mode === 2, sync = mode === 1;
    const st = [];
    const base = (A, B, C) => q ? { A, B, C } : { A, B };
    st.push({ t: "Orders 1 to 100 are on every server. A is the primary" + (q ? "; B and C are standbys, and a commit waits for either one (ANY 1)." : sync ? "; B is its only synchronous standby." : "; B is an asynchronous standby."),
      nodes: base({ r: "primary", n: 100 }, { r: "standby", n: 100 }, { r: "standby", n: 100 }), acked: 100, waiting: 0, lost: 0, prim: 1 });
    if (mode === 0) st.push({ t: "B loses its network link. Clients send orders 101 to 120; A commits each one locally and answers at once. Nothing tells the clients that B is behind.",
      nodes: base({ r: "primary", n: 120 }, { r: "cut off", n: 100, x: 1 }), acked: 120, waiting: 0, lost: 0, prim: 1 });
    if (sync) st.push({ t: "B loses its network link. Clients send orders 101 to 120; A flushes each to its own WAL and then waits for B, which never answers. 20 clients are stuck in COMMIT; writes have stopped.",
      nodes: base({ r: "primary", n: 120, w: 20 }, { r: "cut off", n: 100, x: 1 }), acked: 100, waiting: 20, lost: 0, prim: 1 });
    if (q) st.push({ t: "B loses its network link. Clients send orders 101 to 120; C confirms each one, which satisfies ANY 1, so every commit returns. B is behind; C is complete.",
      nodes: base({ r: "primary", n: 120 }, { r: "cut off", n: 100, x: 1 }, { r: "standby", n: 120 }), acked: 120, waiting: 0, lost: 0, prim: 1 });
    const s2 = JSON.parse(JSON.stringify(st[1]));
    s2.t = "A crashes." + (sync ? " The 20 waiting clients get a connection error: they don't know whether their order exists (the ambiguous commit from lesson III.1)." : "");
    s2.nodes.A.r = "down"; s2.nodes.A.x = 1; s2.prim = 0; if (sync) { s2.nodes.A.w = 0; s2.waiting = 0; s2.unknown = 20; }
    st.push(s2);
    const s3 = JSON.parse(JSON.stringify(s2));
    if (q) {
      s3.t = "The failover manager promotes C, the standby with the highest received LSN. It has all 120 orders. B reconnects and follows C.";
      s3.nodes.C.r = "primary"; s3.nodes.B.r = "standby"; s3.nodes.B.x = 0; s3.nodes.B.n = 120; s3.lost = 0;
    } else {
      s3.nodes.B.r = "primary"; s3.nodes.B.x = 0;
      s3.t = mode === 0 ? "B is promoted. It has 100 orders; 20 orders whose clients were told \"committed\" exist only on the dead A." : "B is promoted. It has 100 orders, and every acknowledged order is among them. The 20 that hung were never acknowledged; their clients retry, and an idempotency key decides whether each one is new.";
      s3.lost = mode === 0 ? 20 : 0;
    }
    s3.prim = 1; st.push(s3);
    const s4 = JSON.parse(JSON.stringify(s3));
    if (!fenced) {
      s4.nodes.A.r = "primary"; s4.nodes.A.x = 0; s4.nodes.A.n = 121; s4.prim = 2;
      s4.t = "A restarts. Nothing tells it that it was replaced, so it comes up as a primary with its 120 orders" + (sync ? " (the 20 that hung were flushed locally, so after crash recovery they are committed on A)" : "") + ". Clients still pointing at A write order 121 there, while the new primary takes a different order 101. Split brain.";
    } else {
      const np = q ? "C" : "B";
      s4.nodes.A.r = "standby"; s4.nodes.A.x = 0; s4.nodes.A.n = s4.nodes[np].n; s4.prim = 1;
      s4.t = "A was fenced: its lease had expired, so it stopped acting as primary before " + np + " was promoted, and the manager keeps it from starting as one. It is rewound with pg_rewind (discarding " + (q ? "nothing that matters, since C had everything" : "its 20-order tail") + ") and rejoins as a standby of " + np + ".";
    }
    st.push(s4);
    return st;
  }
  let foM = 0, foF = 0, foP = 1;
  function renderFo() {
    const steps = foSteps(foM, foF === 1), n = steps.length;
    if (foP > n) foP = n; if (foP < 1) foP = 1;
    const s = steps[foP - 1];
    const svg = $("#foSvg"); svg.innerHTML = "";
    const add = (tag, at, txt) => { const e = svgEl(tag, at); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; };
    const keys = Object.keys(s.nodes), pos = keys.length === 3 ? [110, 340, 570] : [170, 510];
    const roleCls = { primary: "acc-box", standby: "ok-box", "cut off": "warn-box", down: "bad-box" };
    keys.forEach((k, i) => {
      const nd = s.nodes[k], cx = pos[i];
      const cls = (nd.r === "primary" && s.prim === 2) ? "bad-box" : roleCls[nd.r];
      add("rect", { x: cx - 92, y: 50, width: 184, height: 108, rx: 10, class: cls });
      add("text", { x: cx, y: 80, "text-anchor": "middle", class: "sv-head", style: "fill:currentColor" }, k);
      add("text", { x: cx, y: 102, "text-anchor": "middle", class: "sv-text" }, nd.r);
      add("text", { x: cx, y: 126, "text-anchor": "middle", class: "sv-text" }, nd.r === "down" ? "orders 1-" + nd.n + " on disk" : "orders 1-" + nd.n);
      if (nd.w) add("text", { x: cx, y: 146, "text-anchor": "middle", class: "sv-small" }, nd.w + " commits waiting");
    });
    const prims = keys.filter(k => s.nodes[k].r === "primary" && s.nodes[k].x !== 1), prim = prims[prims.length - 1];
    keys.forEach((k, i) => {
      if (k === prim || s.nodes[k].r === "down" || s.nodes[k].r === "primary") return;
      const pi = keys.indexOf(prim); if (pi < 0) return;
      const a = pos[pi], b = pos[i], dir = b > a ? 1 : -1;
      const xA = a + dir * 92, xB = b - dir * 92;
      const cls = s.nodes[k].x ? "rp-link-cut" : "rp-link";
      if (Math.abs(i - pi) > 1) {
        add("path", { d: "M" + a + " 158 C" + a + " 200 " + b + " 200 " + b + " 158", class: cls, fill: "none" });
        if (s.nodes[k].x) add("text", { x: (a + b) / 2, y: 206, "text-anchor": "middle", class: "sv-small" }, "link down");
      } else {
        add("line", { x1: xA, x2: xB, y1: 104, y2: 104, class: cls });
        if (s.nodes[k].x) add("text", { x: (xA + xB) / 2, y: 178, "text-anchor": "middle", class: "sv-small" }, "link down");
      }
    });
    svg.setAttribute("aria-label", "Step " + foP + ": " + keys.map(k => k + " " + s.nodes[k].r + " with orders 1 to " + s.nodes[k].n).join(", "));
    $("#foKp").innerHTML = kpi("acknowledged orders lost", s.lost, s.lost ? "the clients were told they committed" : foP < n ? "none so far" : "none", s.lost ? "rp-bad" : "rp-ok") +
      kpi("orders with no answer", s.waiting ? s.waiting + " waiting" : (s.unknown || 0), s.waiting ? "stuck in COMMIT" : s.unknown ? "outcome unknown to the client" : "", s.waiting || s.unknown ? "rp-warn" : "") +
      kpi("servers accepting writes", s.prim, s.prim === 2 ? "split brain" : s.prim === 0 ? "outage" : "", s.prim === 1 ? "rp-ok" : "rp-bad");
    $("#foWhy").innerHTML = esc(s.t);
    $("#foPos").textContent = "Step " + foP + " of " + n;
    $("#foBack").disabled = foP <= 1; $("#foNext").disabled = foP >= n;
  }

  /* ---------------------------------------------------------------- cards, quiz, interview answers */
  const CARDS = [
    ["What does a PostgreSQL physical standby receive?", "The primary's WAL, byte for byte, over a replication connection (walsender to walreceiver), and it replays it into an exact copy of the whole cluster."],
    ["Physical vs logical replication in one line each", "Physical: WAL bytes, whole cluster, same major version, read-only copy. Logical: decoded row changes, chosen tables, any version, a writable database; no DDL, no sequences."],
    ["The four standby positions in pg_stat_replication", "sent_lsn, write_lsn (in the standby's OS), flush_lsn (on its disk), replay_lsn (visible to its queries)."],
    ["What does synchronous_commit = on wait for with a synchronous standby?", "The local WAL flush and the standby's flush. Not replay: a read on that standby right after can still be stale."],
    ["Which synchronous_commit level gives fresh reads on the standby?", "remote_apply: the commit returns after the synchronous standby has replayed it. Every such commit pays for the replay."],
    ["What does an asynchronous failover lose?", "Every transaction the old primary acknowledged but hadn't sent: in the lab, 20 of 120 orders."],
    ["What happens to writes when the only synchronous standby disappears?", "PostgreSQL: commits wait forever. MySQL semi-sync: they wait rpl_semi_sync_source_timeout (10 s), then the source silently goes asynchronous."],
    ["FIRST 1 (s1, s2) vs ANY 1 (s1, s2)", "FIRST waits for the highest-priority connected standby (s1, or s2 if s1 is gone). ANY is quorum commit: whichever of them answers first."],
    ["Statement vs row binlog", "Statement logs SQL text: small, but non-deterministic statements (LIMIT, UUID()) can diverge. Row logs the changed rows: safe, bigger (2.41 MB vs 303 bytes for one 100,000-row UPDATE). ROW is the default."],
    ["Read-your-writes: three fixes", "Read from the primary for a while after a write; carry the write's LSN/GTID and read only from a replica past it; remote_apply for those writes."],
    ["Monotonic reads", "A user never sees time go backwards. Breaks when consecutive reads hit replicas at different lag; fix by pinning the user to one replica."],
    ["Why is now() - pg_last_xact_replay_timestamp() a bad lag metric?", "It measures time since the last replayed commit, so it grows on an idle primary while the standby is current. Use a heartbeat table or byte lag."],
    ["What does a replication slot protect against, and what can it break?", "The primary keeps WAL until the consumer confirms it, so a lagging standby can always catch up. An abandoned slot keeps WAL until the primary's disk fills; cap it with max_slot_wal_keep_size."],
    ["Standby query conflict: what are the three settings?", "Default: replay waits max_standby_streaming_delay (30 s), then cancels the query. hot_standby_feedback: no cancel, bloat on the primary. -1: never cancel, unbounded lag."],
    ["What is split brain?", "Two servers both act as primary and accept writes, so the data diverges (two different orders with id 101 in the lab)."],
    ["Fencing: name three mechanisms", "A lease the primary must keep renewing (Patroni and etcd), STONITH (power the old node off), and fencing tokens that storage checks."],
    ["How does the old primary rejoin after failover?", "pg_rewind copies back the blocks changed since the timelines forked, then it starts as a standby of the new primary. Its extra transactions are discarded."]
  ];
  const QS = [
    { id: "rp-q1", type: "single", diff: 1, stem: "<p>The primary runs with <code>synchronous_standby_names = 'standby1'</code> and the default <code>synchronous_commit = on</code>. A user's <code>UPDATE</code> commits, and the next request reads the row from standby1. What can it see?</p>",
      options: [["Always the new row: the commit waited for the standby", "The commit waited for the standby's flush, not its replay."],
        ["Always the new row, but only after a short wait inside the SELECT", "A standby SELECT never waits for replay; it reads what has been replayed."],
        ["The old row, if standby1 hasn't replayed the WAL yet", "Correct. on waits until the standby has the WAL on disk. Replay happens after that; in the recording the standby still answered 'Ann' after a 1.8 ms commit."],
        ["An error, because a synchronous standby can't serve reads", "A synchronous standby is a hot standby like any other and serves reads."]], correct: [2],
      explain: "<p>Only <code>remote_apply</code> makes the commit wait for replay.</p>" },
    { id: "rp-q2", type: "single", diff: 2, stem: "<p>With a synchronous standby 10 ms away (round trip), one client commits in a loop. Roughly how many commits per second does it get with <code>synchronous_commit = on</code>?</p>",
      options: [["About 80", "Correct. Each commit takes the round trip plus the local work: about 12 ms in the recording, so 83 a second."],
        ["About 1,200", "That is sixteen clients at this distance; one client waits for each commit in turn."],
        ["About 2,000, the same as without a standby", "That is local; the synchronous wait adds a round trip to every commit."],
        ["About 8", "That would be about 120 ms per commit, ten times the round trip."]], correct: [0],
      explain: "<p>Synchronous commit latency is roughly the round trip plus 1.5 to 3 ms, so throughput for one client is about 1000 / (RTT + 2).</p>" },
    { id: "rp-q3", type: "single", diff: 2, stem: "<p>MySQL semi-sync is on. The only replica's receiver thread stops. What do clients notice?</p>",
      options: [["Every commit fails with an error until the replica is back", "Semi-sync never turns into errors; it waits, then gives up waiting."],
        ["Every commit waits until the replica is back", "That is PostgreSQL's behaviour with a lone synchronous standby."],
        ["Nothing at all; semi-sync only matters during failover", "The source does wait for an acknowledgement on every commit while semi-sync is on."],
        ["One commit takes about 10 seconds, then commits are fast again and asynchronous", "Correct. After rpl_semi_sync_source_timeout (10,000 ms) the source switches semi-sync off: 10.09 s, then 0.08 s, and Rpl_semi_sync_source_status = OFF."]], correct: [3],
      explain: "<p>That silent fallback is why you alert on <code>Rpl_semi_sync_source_status</code>.</p>" },
    { id: "rp-q4", type: "single", diff: 1, stem: "<p>You need to upgrade PostgreSQL 14 to 18 with a few seconds of downtime. Which replication do you use?</p>",
      options: [["Physical streaming to an 18 standby, then promote", "A physical standby must run the same major version as the primary."],
        ["Logical replication from 14 to an 18 server, then switch the application", "Correct. Logical replication works across major versions. Plan for DDL freeze during the move and copy sequence values at cutover."],
        ["pg_basebackup the 14 cluster into an 18 data directory", "pg_basebackup copies files, which an 18 server can't use; pg_upgrade or logical replication can."],
        ["Synchronous replication, so nothing is lost at the switch", "Synchronous is about durability, not versions; a physical standby still needs the same version."]], correct: [1],
      explain: "<p>Physical replication copies bytes, which only the same major version can read.</p>" },
    { id: "rp-q5", type: "multi", diff: 2, stem: "<p>Which of these are true of PostgreSQL logical replication? Pick all that apply.</p>",
      options: [["<code>ALTER TABLE ... ADD COLUMN</code> on the publisher is replicated to subscribers", "DDL is not replicated; a new column used by an insert stops the apply worker until you add it on the subscriber."],
        ["Sequence values are not replicated", "Correct. In the lab the subscriber's sequence stayed at 1 while the publisher's was at 4, so its first insert hit a duplicate key."],
        ["The subscriber is a writable database, and conflicting local writes stop the stream", "Correct. PostgreSQL 18 logs them as conflict=insert_exists and counts them in pg_stat_subscription_stats."],
        ["The publisher needs wal_level = logical", "Correct. The default is replica, and changing it needs a restart."]], correct: [1, 2, 3],
      explain: "<p>Logical replication is flexible, and that is why it has more ways to stop.</p>" },
    { id: "rp-q6", type: "single", diff: 2, stem: "<p>A standby used for nightly reports shows replay lag climbing to 30 s and dropping to 0, and the reports sometimes fail with <code>canceling statement due to conflict with recovery</code>. The primary must not bloat. What do you change?</p>",
      options: [["Turn on hot_standby_feedback", "That stops the cancels but makes the primary keep dead rows for the report: the bloat you were told to avoid."],
        ["Set max_standby_streaming_delay = -1 on the reporting replica, and keep HA traffic off it", "Correct. The reports finish, the primary keeps vacuuming, and the cost is lag on a replica that nobody needs fresh. Don't do this on the failover standby."],
        ["Raise wal_sender_timeout", "That controls when the primary gives up on a silent standby; it has nothing to do with replay conflicts."],
        ["Switch the replica to synchronous", "That makes the primary's commits wait; it doesn't change conflicts on the standby."]], correct: [1],
      explain: "<p>One replica can't be both a fresh hot spare and a place for long queries.</p>" },
    { id: "rp-q7", type: "single", diff: 3, stem: "<p>Asynchronous replication. The network link to the standby breaks, the primary keeps committing for 20 seconds, then the primary's host dies. The standby is promoted. What happened to those 20 seconds of commits?</p>",
      options: [["They are on the new primary: the walreceiver fetches them on promotion", "The old primary is dead; there is nobody to fetch them from."],
        ["They are lost from the new primary, although the clients were told they committed", "Correct. In the lab: 120 orders acknowledged, 100 on the promoted standby. They still exist in the dead primary's WAL, if its disk survives."],
        ["The primary couldn't commit them, because it noticed the standby was gone", "Asynchronous commit doesn't depend on the standby; and pg_stat_replication still said streaming for up to wal_sender_timeout (60 s)."],
        ["They are replayed automatically when the old primary comes back", "If it comes back unfenced you get split brain; if it is rewound, its extra transactions are discarded."]], correct: [1],
      explain: "<p>That gap is the definition of the recovery point objective (RPO) of asynchronous replication.</p>" },
    { id: "rp-q8", type: "single", diff: 2, stem: "<p>Which method of measuring replica lag in seconds stays correct on a quiet primary and when the replica's receiver is disconnected?</p>",
      options: [["<code>now() - pg_last_xact_replay_timestamp()</code> on the standby", "On a quiet primary there are no new commits, so this grows while the standby is current."],
        ["<code>Seconds_Behind_Source</code> in MySQL", "It only covers events already received; with the receiver disconnected it can read 0."],
        ["A heartbeat row updated with the current time every second on the primary, read on the replica", "Correct. now() - heartbeat.ts on the replica is how old the replica's view is, whatever the cause."],
        ["<code>replay_lag</code> in <code>pg_stat_replication</code>", "Useful, but it is computed from the standby's feedback, goes NULL when idle, and disappears when the standby is disconnected."]], correct: [2],
      explain: "<p>pt-heartbeat for MySQL implements exactly this; for PostgreSQL a small cron job or the failover manager does it.</p>" },
    { id: "rp-q9", type: "order", diff: 2, stem: "<p>Put the steps of a safe manual failover in order.</p>",
      items: ["Make sure the old primary can't accept writes (stop it, cut it off, or let its lease expire)", "Pick the standby with the highest received LSN", "Promote it (<code>pg_promote()</code>)", "Point clients at the new primary", "Rewind the old primary with <code>pg_rewind</code> and start it as a standby"],
      start: [3, 0, 4, 2, 1],
      explain: "<p>Fence first, so there is never a moment with two primaries; rewind last, after you have saved anything from the old primary's tail you might need.</p>" },
    { id: "rp-q10", type: "single", diff: 2, stem: "<p>Users sometimes see a new comment, then on the next page it's gone, then it's back. Reads go round-robin to three replicas. What is this, and the simplest fix?</p>",
      options: [["A read-your-writes violation; read from the primary after writing", "The users seeing it aren't the authors; this is about consecutive reads, not one's own writes."],
        ["Write skew; use Serializable", "Nothing is being written concurrently here; it is a read routing problem."],
        ["A monotonic-reads violation; pin each user to one replica", "Correct. Different replicas are at different lag, so consecutive reads move back and forth in time. Pinning by user or session id keeps one user on one timeline."],
        ["Replication lost the comment; rebuild the replicas", "The comment shows up again, so nothing was lost; the reads came from replicas at different points."]], correct: [2],
      explain: "<p>Monotonic reads and read-your-writes are different guarantees with different fixes.</p>" }
  ];
  const OES = [
    { id: "rp-oe1", code: "C", label: "Comparison", diff: 2, prompt: "Async vs sync replication: what are the trade-offs, and what do you lose on failover with each?",
      model: "<p><b>Middle:</b> with async the primary commits locally and ships the WAL afterwards, so commits are fast and don't depend on the replica, but a failover can lose the transactions that hadn't been sent yet. With sync the primary waits until a standby confirms, so an acknowledged commit survives failover, but every commit pays a network round trip, and if the standby disappears, writes stop.</p><p><b>Senior:</b> be precise about what sync waits for: in PostgreSQL <code>on</code> is the standby's flush, <code>remote_write</code> its OS, <code>remote_apply</code> its replay; only <code>remote_apply</code> makes reads there fresh. The latency is the round trip plus a little: I measured 3.4 ms at a 2 ms round trip and 53 ms at 50 ms, so one client went from about 2,000 to 19 commits a second, which is why cross-region replicas are async. To avoid the availability trap, use quorum commit, <code>ANY 1 (s1, s2)</code>, over nearby standbys. MySQL semi-sync is similar but falls back to async after a 10 s timeout, silently, so you alert on its status. You can also choose per transaction: <code>SET LOCAL synchronous_commit</code> to <code>local</code> for analytics events, synchronous for payments.</p>",
      must: ["async: fast, can lose acknowledged commits on failover", "sync: no loss of acknowledged commits, a round trip per commit, writes block if the standby is gone"],
      nice: ["the levels: remote_write, on, remote_apply, and that on doesn't mean fresh reads"],
      senior: ["quorum commit, per-transaction settings, MySQL semi-sync's timeout fallback"],
      flags: ["\"sync means the replicas are always up to date\"", "no mention of availability when the standby fails"],
      follow: ["What does the client see if the primary dies while waiting for the standby?", "How would you replicate across regions?"] },
    { id: "rp-oe2", code: "D", label: "Design / debugging", diff: 2, prompt: "A user updates their profile and sees the old one after the page reloads. Why, and how do you fix it without sending every read to the primary?",
      model: "<p><b>Middle:</b> the write went to the primary and the read to a replica that hadn't applied it yet: replication lag, a read-your-writes violation. Fix by reading the user's own data from the primary after they change it, for example for a few seconds after a write, tracked in the session.</p><p><b>Senior:</b> the window exists even on a healthy replica: on an idle LAN with a replica a third of a millisecond behind, about 86 to 91% of reads sent right after the write were stale, so this isn't a slow-replica problem. Options, cheapest first: return the new state from the write itself (<code>RETURNING</code>) so the page needs no read; route the user's reads to the primary for N seconds after a write; the precise version is a token: after the write, read <code>pg_current_wal_lsn()</code> (MySQL: the session GTID), keep it in the session, and serve the read from a replica whose <code>pg_last_wal_replay_lsn()</code> has passed it, waiting briefly or falling back to the primary (<code>WAIT_FOR_EXECUTED_GTID_SET</code> in MySQL). <code>remote_apply</code> works too but makes every such commit wait for replay. Making replication synchronous with <code>on</code> does not fix it. If the user also sees comments jump back and forth, that's monotonic reads, fixed by pinning the user to one replica.</p>",
      must: ["names replication lag / read-your-writes", "at least one working fix (primary after write, token)"],
      nice: ["returning the new state from the write"],
      senior: ["LSN/GTID token with wait or fallback; sync on isn't enough; monotonic reads"],
      flags: ["\"add a sleep before the read\"", "\"make replication synchronous\" as the whole answer"],
      follow: ["How would you make this work across the user's phone and laptop?", "What does the token cost on a replica that's 10 s behind?"] },
    { id: "rp-oe3", code: "C", label: "Comparison", diff: 2, prompt: "Physical vs logical replication: how do they work, and when would you use each?",
      model: "<p><b>Middle:</b> physical replication ships the WAL and the standby replays it, producing an exact read-only copy of the whole cluster; it's what you use for HA and read replicas. Logical replication decodes the WAL into row changes and applies them to tables on another server, which can have a different version and its own tables; you use it for upgrades, moving some tables, or feeding other systems.</p><p><b>Senior:</b> physical needs the same major version and copies everything, bloat included, but replicates DDL and is simple to operate. Logical needs <code>wal_level = logical</code>, replicates chosen tables to any version, and the target is writable. Its gaps: no DDL (a new column stopped the subscriber in my test until I added it there), no sequences (the subscriber's first insert after cutover hit a duplicate key), updates need a replica identity, local writes can conflict and stall the stream while the publisher's slot holds WAL. PostgreSQL 17 added <code>pg_createsubscriber</code> and failover slots. MySQL's binlog is logical by nature; row format is the default, and statement format is small but unsafe for non-deterministic statements.</p>",
      must: ["physical = WAL bytes, whole cluster, same version", "logical = rows, chosen tables, cross-version"],
      nice: ["use cases: HA vs upgrades / CDC"],
      senior: ["DDL and sequences not replicated, replica identity, conflicts and slots"],
      flags: ["\"logical replication is just slower physical replication\""],
      follow: ["How would you do the cutover in a 14 to 18 upgrade?", "What happens to the publisher if the subscriber is down for a day?"] },
    { id: "rp-oe4", code: "W", label: "Why / mechanism", diff: 3, prompt: "The primary dies. Walk me through failover. What is split brain and how do you prevent it?",
      model: "<p><b>Middle:</b> detect that the primary is down, promote a replica (<code>pg_promote()</code>), point the application at it, and later rebuild the old primary as a replica. Split brain is when the old primary comes back or was never really down and both accept writes, so the data diverges. You prevent it by making sure the old one can't write before promoting the new one.</p><p><b>Senior:</b> detection is the hard part because slow and partitioned look like dead; tools like Patroni use a lease in a consensus store (etcd): the primary must renew a leader key, a node that can't renew it demotes itself, and a replica is promoted only after the key expires. Other fencing: STONITH, fencing tokens. Choose the replica with the highest received LSN. With async, count the loss: in my test 20 acknowledged orders were missing after promotion, and <code>pg_stat_replication</code> still showed the cut-off standby as streaming. Starting the old primary unfenced gave two different orders with id 101. To rejoin, <code>pg_rewind</code> it (needs checksums or <code>wal_log_hints</code>) and start it as a standby; its divergent tail is discarded, so extract it first if needed. Clients: multi-host connection strings with <code>target_session_attrs=read-write</code> or a proxy, plus retries with idempotency keys, since in-flight commits are ambiguous.</p>",
      must: ["promote a replica, repoint clients", "split brain = two primaries accepting writes; fence the old one first"],
      nice: ["choose the most advanced replica; async loses data"],
      senior: ["lease / consensus store, timelines and pg_rewind, client retries and ambiguous commits"],
      flags: ["\"just promote the replica and restart the old primary\""],
      follow: ["How do you know how many transactions were lost?", "Why does Patroni need etcd instead of just pinging the primary?"] },
    { id: "rp-oe5", code: "D", label: "Design / debugging", diff: 3, prompt: "The primary's disk is filling up with WAL, but traffic is normal. What do you check?",
      model: "<p><b>Middle:</b> something is preventing WAL from being recycled. First check <code>pg_replication_slots</code> for slots that are not active: a replica or a logical subscriber that's gone away keeps its slot, and the primary keeps all WAL since that slot's <code>restart_lsn</code>.</p><p><b>Senior:</b> compute how much each slot holds: <code>pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)</code>. In my test a stopped standby made the primary hold 54 MB after one 100,000-row table; production holds gigabytes an hour. Fix by bringing the consumer back or dropping the slot (the consumer will then need a rebuild), and prevent it with <code>max_slot_wal_keep_size</code> and, in 18, <code>idle_replication_slot_timeout</code>. Other causes: a failing <code>archive_command</code> (WAL is kept until archived; check <code>pg_stat_archiver</code>), a huge <code>wal_keep_size</code>, or a logical subscriber stuck on a conflict or missing column, which is active but not advancing. Alert on inactive slots and on retained WAL size.</p>",
      must: ["inactive replication slot holding WAL", "check pg_replication_slots and how much each retains"],
      nice: ["drop or reconnect; the replica then needs a rebuild"],
      senior: ["max_slot_wal_keep_size, idle_replication_slot_timeout, archiver failures, stuck logical subscriber"],
      flags: ["deleting files from pg_wal by hand"],
      follow: ["What happens to the standby once its slot is dropped or invalidated?", "How would you alert on this?"] }
  ];
  const WRONG = [
    ["We use synchronous replication, so reads from the replicas are always up to date.", "Synchronous with on waits for the standby's flush, not its replay. The recorded standby still returned the old name after a 1.8 ms commit. Only remote_apply waits for replay."],
    ["Our replica lag is zero, so read-your-writes isn't a problem.", "A replica a third of a millisecond behind served the old row to 86 to 91% of reads sent right after the write. Any replica the commit didn't wait for can be stale."],
    ["Async replication can only lose data if the replica is far behind.", "It loses whatever wasn't sent when the primary dies. A standby cut off for a few seconds lost 20 acknowledged orders, and the primary still showed it as streaming."],
    ["Replicas are our backup.", "A DROP TABLE or a bad UPDATE reaches every replica in milliseconds. Backups and point-in-time recovery are separate; a delayed replica only buys time."],
    ["Semi-sync means MySQL never loses a committed transaction.", "After rpl_semi_sync_source_timeout (10 s) without an answer, the source continues asynchronously and says nothing to the client. AFTER_COMMIT also lets other sessions read rows a failover then loses."],
    ["Statement-based replication is fine because it's smaller.", "It is 303 bytes against 2.41 MB, but the replica re-runs the SQL, and LIMIT, UUID() or SYSDATE() can produce different rows there."],
    ["Logical replication copies everything, like physical.", "It doesn't replicate DDL or sequences. A new column stopped the subscriber, and after a cutover the first insert hit a duplicate key."],
    ["After a failover we just restart the old primary.", "Unfenced, it comes up as a second primary and takes writes: split brain. It must be fenced, then rewound with pg_rewind and started as a standby."],
    ["Turn on hot_standby_feedback and the standby conflicts are solved.", "The cancels stop, but the primary can't vacuum the rows the standby needs: about 3,000 dead rows instead of 30 in a one-minute test, growing with every long standby query."]
  ];

  Course.lesson({
    id: "m04-l01", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
      segInit("bfF", bfF, v => { bfF = v; renderBf(); });
      renderBf();
      segInit("cwR", cwR, v => { cwR = v; renderCw(); });
      segInit("cwC", cwC, v => { cwC = v; renderCw(); });
      renderCw();
      segInit("srL", srL, v => { srL = v; renderSr(); });
      renderSr();
      segInit("ryC", ryC, v => { ryC = v; ryP = 1; renderRy(); });
      $("#ryNext").addEventListener("click", () => { ryP++; renderRy(); });
      $("#ryBack").addEventListener("click", () => { ryP--; renderRy(); });
      $("#ryAll").addEventListener("click", () => { ryP = RY[ryC].steps.length; renderRy(); });
      renderRy();
      segInit("cfM", cfM, v => { cfM = v; renderCf(); });
      renderCf();
      segInit("foM", foM, v => { foM = v; foP = 1; renderFo(); });
      segInit("foF", foF, v => { foF = v; renderFo(); });
      $("#foNext").addEventListener("click", () => { foP++; renderFo(); });
      $("#foBack").addEventListener("click", () => { foP--; renderFo(); });
      $("#foAll").addEventListener("click", () => { foP = 99; renderFo(); });
      renderFo();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    }
  });
})();
