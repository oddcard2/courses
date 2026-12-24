/* Lesson VII.4 (m07-l04): Production stories.
 * Widgets: story clinic (sc); requests per second during the migration rehearsal (mg, recorded); one node's capacity against
 * a forecast peak (cp, recorded, the peaks are the reader's); story builder (sb, text checks in the browser, saved in this browser);
 * follow-up drill (fd, saved in this browser). The example is a read-only preview, and clearing a draft or the tally asks first. New recordings are from runs on 2026-12-24 (postgres:18.7), two runs each;
 * earlier lessons' numbers are named by lesson. The worked stories' situations are invented; their numbers are measured. */
(function () {
  const { $, escapeHTML, makeStore } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const store = makeStore("m07-l04");
  const fmt = (n, d) => { d = d || 0; if (!isFinite(n)) return "&mdash;"; return Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 }); };
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; return e; };
  let timers = [];

  /* ---------- story clinic ---------- */
  const VERDICTS = ["Fine as it is", "Vague: no system, scale or symptom", "Hides your part", "No mechanism or number", "Blame", "Detail that changes nothing"];
  const SC = [
    { t: "We had some performance issues with the database last year.", best: 1,
      why: "The interviewer can't picture it: which system, how big, what did users see?",
      fix: "Our orders database, about 5 million orders and 1,000 requests a second, slowed down after we launched an order-history page: the p99 of every endpoint went from under a millisecond to 6.8 ms." },
    { t: "The team looked into it and we found a bad query.", best: 2,
      why: "Who looked, and how? &ldquo;We found&rdquo; leaves the interviewer guessing whether you did anything.",
      fix: "I sorted pg_stat_statements by total time: one query was 0.3% of the calls and 98% of the database's time." },
    { t: "I added an index and it got much faster.", best: 3,
      why: "Which index, why that one, and how much faster, measured how? This is the sentence the follow-ups will take apart.",
      fix: "I added an index on (customer_id, created_at DESC), which matches the filter and the sort, so the scan stops after 20 rows; I built it concurrently so writes continued." },
    { t: "Basically the DBA had never set up indexes properly.", best: 4,
      why: "Blaming someone tells the interviewer how you'll talk about them. It also says nothing about what you did.",
      fix: "The query shipped with the feature without an EXPLAIN on production-sized data, so nobody saw the scan before launch." },
    { t: "I ran EXPLAIN (ANALYZE, BUFFERS): a parallel sequential scan read 36,841 pages to return 20 rows.", best: 0,
      why: "This is evidence: a named tool, the plan node and a number that makes the problem obvious.",
      fix: "Keep it." },
    { t: "We were on PostgreSQL on AWS with Kubernetes, Terraform, Kafka and a microservices architecture.", best: 5,
      why: "Ten seconds of stack the interviewer can't grade. Mention a technology only if it matters to the problem.",
      fix: "Drop it, or say only what matters: &ldquo;one PostgreSQL primary on two cores&rdquo;." },
    { t: "Afterwards the query's mean time in pg_stat_statements went from 443 ms to 0.17 ms under the same traffic.", best: 0,
      why: "A before and an after, with units, measured the same way. That's a result.",
      fix: "Keep it, and add what the users saw: the page's p99 from 1.6 s to 3 ms." },
    { t: "It was a great learning experience for everyone.", best: 3,
      why: "An empty ending. What did you learn, and what did you change so it can't happen again?",
      fix: "Now pg_stat_statements by total time is on a dashboard with an alert when one query passes half of it, and new queries on big tables get an EXPLAIN on production-sized data in review." }
  ];
  let scState = SC.map(() => null);
  function renderSc() {
    const box = $("#scBox"); if (!box) return;
    box.innerHTML = SC.map((w, i) => {
      const s = scState[i];
      let h = '<div class="wl-item"><p class="wl-t"><b>' + (i + 1) + ".</b> &ldquo;" + esc(w.t) + '&rdquo;</p><div class="wl-opts" role="group" aria-label="Verdict for sentence ' + (i + 1) + '">';
      h += VERDICTS.map((p, j) => {
        let cls = "btn sm wl-opt";
        if (s !== null) cls += j === w.best ? " wl-best" : j === s ? " wl-bad" : "";
        return '<button type="button" class="' + cls + '" data-i="' + i + '" data-j="' + j + '" aria-pressed="' + (s === j) + '">' + esc(p) + "</button>";
      }).join("") + "</div>";
      if (s !== null) {
        const g = s === w.best ? "Right." : "Mostly: " + VERDICTS[w.best].toLowerCase() + ".";
        h += '<p class="wl-why"><b>' + esc(g) + "</b> " + w.why + "</p>";
        h += '<p class="wl-why st-fix"><b>Stronger:</b> ' + w.fix + "</p>";
      }
      return h + "</div>";
    }).join("");
    const done = scState.filter(x => x !== null).length, right = scState.filter((x, i) => x === SC[i].best).length;
    $("#scScore").textContent = done ? right + " of " + done + " matched" : "";
    box.querySelectorAll(".wl-opt").forEach(b => b.addEventListener("click", () => {
      scState[Number(b.dataset.i)] = Number(b.dataset.j); renderSc();
      const nb = box.querySelector('.wl-opt[data-i="' + b.dataset.i + '"][data-j="' + b.dataset.j + '"]'); if (nb) nb.focus();
    }));
  }

  /* ---------- migration rehearsal: requests per second (recorded 2026-12-24, two runs) ---------- */
  const MG = [
    { plain: [899,972,1030,1014,1027,997,981,1015,0,0,0,0,0,0,0,0,0,0,0,0,13081,997,1046,970,1004,1021,993,907,982,979,1002,1015,1007,1000,1017,935,999,1033,995,949],
      careful: [925,983,1001,1013,949,1050,997,1043,4,1950,973,176,1856,1028,370,1609,1001,575,1452,1018,995,994,1051,992,1016,1038,983,1008,978,950,1016,1060,1022,1010,937,1025,1018,976,959,1005],
      k: { pOver: 11422, pMax: 12020, cOver: 12, cMax: 1005, cOver100: 3689, pOver100: 12320, attempts: 5 } },
    { plain: [896,1054,975,1012,991,970,1082,994,2,0,0,0,0,0,0,0,0,0,0,0,12987,1059,1035,913,987,988,955,1031,1051,988,1045,992,1051,974,1029,991,1040,994,1011],
      careful: [925,1012,964,1000,967,1026,1023,968,2,2027,1005,176,1774,997,371,1644,1034,512,1567,988,1094,1061,1044,968,976,987,999,1025,1031,954,1000,1016,993,962,1034,1029,979,967,997],
      k: { pOver: 11298, pMax: 12016, cOver: 9, cMax: 1001, cOver100: 3914, pOver100: 12238, attempts: 5 } }
  ];
  let mgRun = 0;
  function renderMg() {
    const svg = $("#mgSvg"); if (!svg) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const R = MG[mgRun], X0 = 60, X1 = 660, Y0 = 220, Y1 = 40, YMAX = 2500, N = 40;
    const x = (i) => X0 + (X1 - X0) * i / (N - 1), y = (v) => Y0 - (Y0 - Y1) * Math.min(v, YMAX) / YMAX;
    svg.appendChild(el("text", { x: 20, y: 22, class: "sv-head" }, "Requests per second, " + (mgRun ? "run 2" : "run 1")));
    for (const v of [0, 500, 1000, 1500, 2000, 2500]) {
      svg.appendChild(el("line", { x1: X0, x2: X1, y1: y(v), y2: y(v), class: "ch-grid" }));
      svg.appendChild(el("text", { x: X0 - 8, y: y(v) + 4, class: "sv-tiny", "text-anchor": "end" }, fmt(v)));
    }
    for (const s of [0, 5, 8, 10, 15, 20, 25, 30, 35, 40]) svg.appendChild(el("text", { x: x(Math.min(s, 39)), y: Y0 + 16, class: "sv-tiny", "text-anchor": "middle" }, s + " s"));
    svg.appendChild(el("rect", { x: x(5), y: Y1, width: x(20) - x(5), height: Y0 - Y1, class: "st-hold" }));
    svg.appendChild(el("text", { x: x(5) + 4, y: Y1 + 12, class: "sv-tiny" }, "transaction open 5 s to 20 s"));
    svg.appendChild(el("line", { x1: x(8), x2: x(8), y1: Y1, y2: Y0, class: "sv-muted-line" }));
    svg.appendChild(el("text", { x: x(8) + 4, y: Y1 + 26, class: "sv-tiny" }, "ALTER starts at 8 s"));
    const line = (arr, cls) => svg.appendChild(el("polyline", { points: arr.map((v, i) => x(i) + "," + y(v)).join(" "), class: "tc-line " + cls }));
    line(R.careful, "tc-c1"); line(R.plain, "tc-c2");
    const spike = R.plain.indexOf(Math.max.apply(null, R.plain));
    svg.appendChild(el("text", { x: x(spike) + 6, y: Y1 + 44, class: "sv-tiny" }, fmt(R.plain[spike]) + " (queue drains, off the scale)"));
    svg.appendChild(el("line", { x1: 440, x2: 460, y1: 256, y2: 256, class: "tc-line tc-c2" })); svg.appendChild(el("text", { x: 466, y: 260, class: "sv-small" }, "plain ALTER"));
    svg.appendChild(el("line", { x1: 550, x2: 570, y1: 256, y2: 256, class: "tc-line tc-c1" })); svg.appendChild(el("text", { x: 576, y: 260, class: "sv-small" }, "lock_timeout 1 s"));
    const k = R.k;
    $("#mgKpi").innerHTML =
      '<div class="kpi tc-bad"><div class="k">Plain: requests over 1 s</div><div class="v">' + fmt(k.pOver) + '</div><div class="s">slowest ' + (k.pMax / 1000).toFixed(1) + " s</div></div>" +
      '<div class="kpi tc-ok"><div class="k">Careful: requests over 1 s</div><div class="v">' + fmt(k.cOver) + '</div><div class="s">slowest ' + (k.cMax / 1000).toFixed(1) + " s, done on attempt " + k.attempts + "</div></div>" +
      '<div class="kpi"><div class="k">Over 100 ms</div><div class="v">' + fmt(k.pOver100) + " &rarr; " + fmt(k.cOver100) + '</div><div class="s">each attempt still queues for up to 1 s</div></div>';
  }

  /* ---------- one node's capacity (recorded 2026-12-24, slower of two runs) ---------- */
  const CAP = [ { l: "Inserts, 16 connections", v: 20670, w: true }, { l: "History reads, indexed", v: 20140, w: false }, { l: "Lookups by id", v: 42921, w: false } ];
  function renderCp() {
    const svg = $("#cpSvg"); if (!svg) return;
    const W = Number($("#cpW").value), Rd = Number($("#cpR").value);
    $("#cpWo").textContent = fmt(W); $("#cpRo").textContent = fmt(Rd);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const X0 = 190, X1 = 640, MAX = 50000, x = (v) => X0 + (X1 - X0) * Math.min(v, MAX) / MAX;
    svg.appendChild(el("text", { x: 20, y: 22, class: "sv-head" }, "Per second, one node on 2 cores (bar) against your peak (line)"));
    CAP.forEach((c, i) => {
      const yy = 44 + i * 56, peak = c.w ? W : Rd;
      svg.appendChild(el("text", { x: 20, y: yy + 17, class: "sv-small" }, c.l));
      svg.appendChild(el("rect", { x: X0, y: yy, width: x(c.v) - X0, height: 24, rx: 4, class: peak * 2 > c.v ? "warn-box" : "ok-box" }));
      svg.appendChild(el("text", { x: x(c.v) + 6, y: yy + 17, class: "sv-text" }, fmt(c.v)));
      svg.appendChild(el("line", { x1: x(peak), x2: x(peak), y1: yy - 6, y2: yy + 30, class: "st-peak" }));
      svg.appendChild(el("text", { x: x(peak), y: yy + 44, class: "sv-tiny", "text-anchor": "middle" }, (c.w ? "write" : "read") + " peak " + fmt(peak)));
    });
    for (const v of [0, 10000, 20000, 30000, 40000, 50000]) svg.appendChild(el("text", { x: x(v), y: 222, class: "sv-tiny", "text-anchor": "middle" }, fmt(v / 1000) + "k"));
    const hw = CAP[0].v / W, hr = Math.min(CAP[1].v, CAP[2].v) / Rd, h = Math.min(hw, hr);
    let cls, txt;
    if (h >= 4) { cls = "dr-v-ok"; txt = "<b>Headroom " + fmt(h, 1) + "&times;.</b> One node takes the peak several times over, on a server smaller than production. Stay, write the trigger down (for example, revisit at half of the measured capacity) and spend the effort on indexes and partitioning."; }
    else if (h >= 2) { cls = "dr-v-mid"; txt = "<b>Headroom " + fmt(h, 1) + "&times;.</b> Enough for now, close enough that the story needs a growth estimate: when does the peak reach half of capacity? Rerun the measurement on production-like hardware and data before you rely on it."; }
    else { cls = "dr-v-bad"; txt = "<b>Headroom " + fmt(h, 1) + "&times;.</b> One node on this hardware won't hold the peak with a margin. The story changes: bigger hardware, read replicas for reads, partitioning, or a store built for the write rate (VI.5, VII.3)."; }
    $("#cpVerdict").className = "dr-verdict " + cls;
    $("#cpVerdict").innerHTML = "<p>" + txt + "</p>";
  }

  /* ---------- story builder ---------- */
  const TYPES = ["Slow query", "Migration", "Incident", "Choice"];
  const PARTS = [
    { k: "S", l: "Situation", tip: ["The system, its scale and the symptom, with one number.", "The table, its traffic and the change you needed.", "What broke, how you found out, who was affected.", "The project, the proposal on the table and the forecast numbers."] },
    { k: "T", l: "Task", tip: ["Your role, and what done meant.", "Your role, and the constraint (no downtime, a deadline).", "Your role: on call, incident lead, the fix's owner.", "Your role in the decision."] },
    { k: "A", l: "Action", tip: ["How you found it (the evidence in order), the fix and why it works, how you made it safe.", "The risk you saw, how you rehearsed it, what you changed, the mechanism.", "The signals you checked in order, the mitigation, the cause, the fix.", "What you measured, the options and their costs, what you proposed and how you got agreement."] },
    { k: "R", l: "Result", tip: ["Before and after, measured the same way, with units.", "What the rehearsal or production showed, with numbers.", "Time to mitigate and to fix, the blast radius, what was lost.", "The decision, the margin, and how it turned out."] },
    { k: "L", l: "Learned or changed", tip: ["What you changed so it can't recur, or what you'd do differently.", "The default, check or runbook you changed.", "The alert, setting or practice that changed afterwards.", "The trigger you wrote down, or what you'd do differently."] }
  ];
  const EX = [
    { S: "Our orders service runs on one PostgreSQL primary with about 5 million orders, serving around 1,000 requests a second, nearly all lookups by order id. After we launched an order-history page, the p99 of every endpoint on that database went up, including lookups that hadn't changed: from under a millisecond to 6.8 ms.",
      T: "I owned the service that week, so the job was to find the cause and fix it without downtime or a rollback of the feature.",
      A: "I started with pg_stat_statements sorted by total time, because the question was where the database's time was going. The history query was 0.3% of the calls and 98% of the execution time, at a mean of 443 ms. EXPLAIN with ANALYZE and BUFFERS showed a parallel sequential scan over all 5 million rows, 36,841 pages, then a sort, to return 20 orders for one customer. With one or two running at any moment on a two-core server, the lookups were waiting for CPU. I added an index on (customer_id, created_at DESC): equality column first, then the sort column, so the index returns one customer's orders already newest first and the LIMIT stops after 20 rows. I built it with CREATE INDEX CONCURRENTLY so writes continued, 7.3 seconds, and checked the new plan: an index scan, 23 pages.",
      R: "Under the same traffic the history query's mean went from 443 ms to 0.17 ms, its p99 from 1.6 s to 3 ms, and the p99 of the id lookups from 6.8 ms to 0.65 ms. The index costs 150 MB.",
      L: "A rare query can still own the CPU, so we now have a dashboard of pg_stat_statements by total time with an alert when one query passes half of it, and new queries on big tables get an EXPLAIN on production-sized data in review." },
    { S: "We needed a new nullable column on our orders table, the busiest table we had: around 1,000 requests a second, one in ten a write. Adding a nullable column only touches the catalog, so the plan was to run it in a normal deploy.",
      T: "I was reviewing the migration and was responsible for the release that day.",
      A: "The ALTER takes a millisecond, but it needs an ACCESS EXCLUSIVE lock and waits for it behind any transaction that touched the table, and every new query queues behind the waiting ALTER. Our reports held transactions open for seconds, so I rehearsed on a production-sized copy: the same traffic, a transaction open for 15 seconds, the ALTER three seconds later. The ALTER waited 12 seconds and the table served nothing: over 11,000 requests took longer than a second. The log, with log_lock_waits on, showed the ALTER at the head of the wait queue and 16 connections behind it. I changed the migration to set lock_timeout to one second and retry every two seconds. It gave up four times and succeeded on the fifth attempt, and the worst request took one second.",
      R: "In the rehearsal, requests over a second went from about 11,400 to about 10, and the worst from 12 s to 1 s. We shipped the change with the timeout.",
      L: "I made lock_timeout and the retry the default in our migration runner, so nobody has to remember it, and indexes on big tables go through CREATE INDEX CONCURRENTLY." },
    { S: "We served most reads from a PostgreSQL streaming standby. One afternoon the replica-lag alert fired and support got tickets that new orders weren't showing up.",
      T: "I was on call, so I owned the mitigation and the follow-up.",
      A: "I checked pg_stat_replication first, because its lag columns split the pipeline. write_lag and flush_lag were under a millisecond; replay_lag was 1 minute 58 seconds and growing about a second per second, with 129 MB received but not applied. So delivery was fine and the standby was nearly idle: replay was blocked, not slow. On the standby the startup process was waiting on a recovery conflict, and a report had been running for two minutes with max_standby_streaming_delay set to -1, which makes replay wait forever. I cancelled the report and within five seconds the standby applied the 129 MB.",
      R: "Lag went from 1 min 58 s to zero within 5 s of the cancel; stale reads lasted about 3 minutes and nothing was lost.",
      L: "We set the limit back to 30 seconds, moved reports to a separate standby, and the alert now pages on replay_lag when flush_lag is low. I tested hot_standby_feedback, but it kept 47,980 dead row versions on the primary, so not on the serving replica." },
    { S: "We were planning order history for a big sale. A colleague proposed moving orders from PostgreSQL to Cassandra because it scales writes. The forecast peak was 3,000 order writes and 4,000 history reads a second.",
      T: "I owned the data design for the project, so the decision and its write-up were mine.",
      A: "I measured one PostgreSQL node on our real query shapes on a small server, two cores and 4 GB: about 21,000 inserts a second at 16 connections, 20,000 history reads with the right index and 43,000 lookups by id. That's seven times the write peak and five times the read peak. I listed what Cassandra would cost: a table per query, so a second copy of each order, no transactions across partitions, which our order and payment rows relied on, and a new cluster to run. I proposed staying on PostgreSQL with monthly partitioning ready, and a written trigger to revisit when the peak passed half of what one node does.",
      R: "We stayed on PostgreSQL with about 7 times headroom on writes and 5 times on reads, on a server smaller than production. The team agreed after seeing the numbers, and my colleague's growth concern went into the trigger.",
      L: "Next time I'd measure before the debate instead of after a week of it, and include a failover test, because capacity says nothing about the failure case." }
  ];
  const MECH = [
    /\b(index|indexes|plan|scan|buffers?|sort|join|statistics|analyze|cast|selectiv|limit|cardinality|explain)\b/i,
    /\b(lock|locks|lock_timeout|timeout|concurrently|backfill|batch|not valid|validate|rewrite|expand|contract|trigger|queue)\b/i,
    /\b(lag|replay|lock|connections?|vacuum|conflict|pool|failover|memory|evict|timeout|deadlock|wal|checkpoint|bloat)\b/i,
    /\b(throughput|latency|partition|transactions?|consistency|capacity|replica|shard|join|index|per second|headroom)\b/i
  ];
  const EVID = /\b(explain|pg_stat\w*|metrics?|dashboard|measured|measure|rehears\w*|log|logs|p99|p95|benchmark|pgbench|checked|verified|plan|traced?|profil\w*)\b/i;
  const NUMU = /\d[\d,.]*\s?(ms|s|sec|secs|seconds?|minutes?|min|hours?|%|x|×|times|gb|mb|kb|tb|rows|requests?|queries|qps|tps|k)\b/gi;
  const words = (t) => (t.trim().match(/\S+/g) || []).length;
  let sbType = 0, sbData = store.get("sb", null) || [{}, {}, {}, {}];
  function sbSave() { store.set("sb", sbData); }
  function renderSbForm() {
    const f = $("#sbForm"); if (!f) return;
    const d = sbData[sbType];
    f.innerHTML = PARTS.map(p =>
      '<label class="st-field"><span class="st-lab"><b>' + p.k + "</b> " + p.l + ' <span class="muted small">' + esc(p.tip[sbType]) + '</span></span>' +
      '<textarea rows="' + (p.k === "A" ? 6 : 3) + '" data-k="' + p.k + '" aria-label="' + esc(p.l) + '">' + esc(d[p.k] || "") + "</textarea></label>").join("");
    f.querySelectorAll("textarea").forEach(t => t.addEventListener("input", () => { sbData[sbType][t.dataset.k] = t.value; sbSave(); renderSbChecks(); }));
    renderSbChecks();
  }
  function renderSbChecks() { $("#sbChecks").innerHTML = checksHTML(sbData[sbType], sbType, "Start writing, or open the example, to see the checks", "Your draft: "); }
  function checksHTML(d, type, emptyMsg, prefix) {
    const g = (k) => d[k] || "";
    const w = { S: words(g("S")), T: words(g("T")), A: words(g("A")), R: words(g("R")), L: words(g("L")) };
    const total = w.S + w.T + w.A + w.R + w.L, secs = Math.round(total / 150 * 60);
    const iCount = (g("A").match(/\bI\b|\bI'(m|ve|d)\b|\bmy\b/g) || []).length, weCount = (g("A").match(/\b(we|We|our|Our|us)\b/g) || []).length;
    const nums = (g("R").match(NUMU) || []).length;
    const blame = /\b(fault|incompetent|stupid|blame|their mistake|never set up|didn't know what)\b/i.test(g("S") + g("A") + g("R") + g("L"));
    const C = [
      [total === 0 ? null : secs >= 75 && secs <= 165, "Length: about " + secs + " s to say (" + total + " words at 150 a minute)", "Aim for 90 to 150 s. Shorter usually means no evidence; longer means the situation is doing the action's job."],
      [total === 0 ? null : w.A >= w.S + w.T && w.A >= 0.35 * total, "Action is the longest part (" + w.A + " of " + total + " words)", "The action should be about half: how you found it, what you chose and why, how you made it safe."],
      [w.A === 0 ? null : iCount >= 2 && iCount >= weCount, "Your part is visible: " + iCount + " &ldquo;I&rdquo; or &ldquo;my&rdquo; and " + weCount + " &ldquo;we&rdquo; or &ldquo;our&rdquo; in the action", "Say what you did, decided or risked in the first person; keep &ldquo;we&rdquo; for the context."],
      [w.R === 0 ? null : nums >= 2, "The result has numbers with units (" + nums + " found)", "Give a before and an after in the same unit, and say how you measured: ms, %, requests, rows, minutes."],
      [w.A === 0 ? null : MECH[type].test(g("A") + " " + g("R")), "A mechanism is named", "Say why the fix worked in database terms: the plan, the lock, the replay, the capacity. That's what rung 3 will probe."],
      [w.A === 0 ? null : EVID.test(g("A")), "You say how you knew or verified", "Name the evidence: the view, the plan, the log line, the dashboard, the rehearsal."],
      [w.L === 0 ? null : w.L >= 12, "You close the loop (" + w.L + " words)", "What did you change so it can't recur, or what would you do differently? Be specific."],
      [total === 0 ? null : !blame, "No blame", "Describe what the system allowed, not who was careless."]
    ];
    const ok = C.filter(c => c[0] === true).length, seen = C.filter(c => c[0] !== null).length;
    return '<p class="st-sum"><b>' + (seen ? (prefix || "") + ok + " of " + C.length + " checks pass" : emptyMsg) + "</b></p><ul>" +
      C.map(c => '<li class="' + (c[0] === null ? "st-na" : c[0] ? "st-ok" : "st-no") + '"><span class="st-mark" aria-hidden="true">' + (c[0] === null ? "&middot;" : c[0] ? "&#10003;" : "&#10007;") + "</span><span><b>" + c[1] + "</b>" + (c[0] === false ? '<span class="st-hint"> ' + c[2] + "</span>" : "") + "</span></li>").join("") + "</ul>";
  }
  const hasText = (d) => PARTS.some(p => (d[p.k] || "").trim() !== "");
  let sbShowEx = false;
  function renderSbPreview() {
    const box = $("#sbPreview"), btn = $("#sbEx"); if (!box) return;
    box.hidden = !sbShowEx; btn.setAttribute("aria-expanded", String(sbShowEx)); btn.textContent = sbShowEx ? "Hide the example" : "Show the example";
    if (!sbShowEx) { box.innerHTML = ""; return; }
    const e = EX[sbType];
    box.innerHTML = '<p class="st-sum"><b>Example: ' + esc(TYPES[sbType].toLowerCase()) + ' story.</b> <span class="muted small">Read-only. Your draft above is unchanged.</span></p>' +
      PARTS.map(p => '<div class="st-prev-part"><span class="st-lab"><b>' + p.k + "</b> " + p.l + "</span><p>" + esc(e[p.k]) + "</p></div>").join("") +
      '<div class="st-checks">' + checksHTML(e, sbType, "", "The example: ") + "</div>";
  }
  /* Inline confirmation instead of window.confirm: the draft changes only after "Clear it"; "Keep" or any other action leaves it alone. */
  function askConfirm(boxSel, text, yesLabel, keepLabel, onYes) {
    const box = $(boxSel); if (!box) return;
    box.innerHTML = "<p>" + text + '</p><div class="st-actions"><button class="btn sm st-danger" type="button" data-act="clear">' + yesLabel + '</button><button class="btn sm" type="button" data-act="keep">' + keepLabel + "</button></div>";
    box.hidden = false;
    const close = () => { box.hidden = true; box.innerHTML = ""; };
    box.querySelector('[data-act="clear"]').addEventListener("click", () => { close(); onYes(); });
    box.querySelector('[data-act="keep"]').addEventListener("click", () => { close(); });
    box.querySelector('[data-act="keep"]').focus();
  }
  const closeConfirm = (boxSel) => { const box = $(boxSel); if (box) { box.hidden = true; box.innerHTML = ""; } };
  function sbText() {
    const d = sbData[sbType];
    return TYPES[sbType] + " story\n\n" + PARTS.map(p => p.l + ": " + (d[p.k] || "").trim()).join("\n\n") + "\n";
  }

  /* ---------- follow-up drill ---------- */
  /* rung: 1 facts, 2 evidence, 3 mechanism, 4 trade-off, 5 failure and lesson */
  const FU = [
    [ // slow query
      ["How did you know it was that query, and not the server being too small?", 2, "Whether you used evidence (share of total time, wait events) or a hunch.", "The view you looked at and what it showed: one query's share of total time, the CPU or I/O picture, and why the other queries slowed too."],
      ["Why did the planner choose that bad plan in the first place?", 3, "Whether you understand the planner, not just the fix.", "No suitable index, a type mismatch or a function on the column, stale or skewed statistics, or a generic plan; say which, and how you saw it (EXPLAIN, pg_stats)."],
      ["Why that column order in the index?", 3, "Index mechanics: equality, then range or sort.", "Equality columns first, then the sort or range column, so the index returns rows in order and the LIMIT stops early; what would change with a range filter."],
      ["What did the fix cost?", 4, "That you know every fix has a price.", "Index size, write overhead on inserts and updates of those columns, build time and locks; that you checked it on the write path."],
      ["What else did you consider?", 4, "Whether you compared options or took the first one.", "Two alternatives (a cache, a rewrite, a replica, a materialized view) and the specific reason each was worse here."],
      ["How did you make sure the change was safe to ship?", 2, "Operational care: concurrent builds, rehearsal, rollback.", "Built concurrently, checked for an invalid index, verified the new plan on production-sized data, knew how to drop it."],
      ["What would break it at ten times the data?", 5, "Whether you can follow the design to its limit.", "Which part grows: deep pagination, a customer with huge history, index size versus memory; and the next step (keyset paging, partitioning)."],
      ["How would you catch the next one before users do?", 5, "Prevention, not heroics.", "A dashboard or alert on total time per query, plan logging such as auto_explain, EXPLAIN in review on realistic data."]
    ],
    [ // migration
      ["What exactly could have gone wrong?", 2, "Whether you understood the risk or followed a checklist.", "The lock it takes, what it waits for and what queues behind it; or the rewrite and its duration; with a number from a rehearsal or a calculation."],
      ["Why would a one-millisecond ALTER block reads?", 3, "Lock modes and the lock queue.", "ACCESS EXCLUSIVE conflicts with every lock, it waits behind a long transaction, and new requests queue behind it in order."],
      ["How did you rehearse it?", 2, "Evidence before production.", "A production-sized copy, realistic traffic, the long transaction you expected, what you measured, and what the rehearsal changed."],
      ["Why not run it at night?", 4, "Trade-offs between scheduling and engineering safety.", "Long transactions and batch jobs run at night too; a timeout makes it safe at any hour; the cost is a migration that can fail and must be retried."],
      ["How would you go back if it went wrong halfway?", 4, "Reversibility.", "Which steps are reversible, the order of deploys and migrations (expand, migrate, contract), and the point of no return."],
      ["How did you backfill without hurting production?", 3, "Batching, locking and vacuum.", "Batches by primary-key range, each committed, throttled on latency and replica lag, idempotent and restartable; why one big UPDATE is worse."],
      ["What if two code versions run during the deploy?", 5, "Rolling deploys and compatibility.", "Every step must work with old and new code: add before use, stop using before drop, no renames in one step."],
      ["What did you change afterwards?", 5, "Whether one good migration became a practice.", "A default in the migration tool (lock_timeout, retries, CONCURRENTLY), a lint or review check, a runbook."]
    ],
    [ // incident
      ["How did you notice, and how long before you knew the cause?", 1, "The timeline, and whether alerting worked.", "Alert or user report, the time to the first useful signal, to mitigation and to the fix, with rough minutes."],
      ["What was the first thing you looked at, and why?", 2, "Diagnostic order: cheap and wide first.", "The check that splits the problem in half (lag columns, wait events, error rate by endpoint), and what it ruled out."],
      ["What ruled out the obvious explanations?", 2, "Whether you tested hypotheses or jumped.", "The signals that excluded the network, the disk, the deploy or load; one sentence each."],
      ["Why did that cause produce exactly those symptoms?", 3, "Mechanism, end to end.", "The causal chain from the trigger to what users saw, in database terms."],
      ["Why mitigate that way and not another?", 4, "Mitigation versus fix, and their costs.", "What the mitigation cost (a cancelled job, a failover, stale data), why it was the fastest safe option, what the real fix was."],
      ["What was the blast radius?", 1, "That you measured impact, not just duration.", "Requests or users affected, data lost or stale, minutes; how you know."],
      ["Was any of it your fault?", 5, "Ownership without blame.", "A plain yes or no, then the systemic cause and what you changed; no hiding, no self-flagellation."],
      ["What changed so it can't happen again, and how do you know it worked?", 5, "Closing the loop with evidence.", "The alert, setting, limit or practice; and a test, drill or later event that showed it working."]
    ],
    [ // choice
      ["What were the requirements that decided it?", 1, "Whether the choice came from requirements.", "Peak reads and writes, data size and growth, consistency and transaction needs, latency targets, team skills; with numbers."],
      ["How did you measure the option you kept?", 2, "Evidence over opinion.", "The benchmark or test, on whose query shapes and data, the result, and how much to trust it."],
      ["Why couldn't the existing database do it?", 3, "That you didn't add a store by reflex.", "The specific limit (write rate, data model, availability across regions) and why tuning, indexes or partitioning wouldn't reach it."],
      ["What did your choice cost?", 4, "Honest trade-offs.", "What you gave up: features, operational load, a migration, a second copy of the data and its sync pipeline."],
      ["What would make you change your mind?", 4, "A falsifiable decision.", "A written trigger with a number, and who watches it."],
      ["How did you handle the people who disagreed?", 5, "Influence and judgement.", "What you agreed with in their concern, the data you brought, how the disagreement became part of the plan."],
      ["Were you right, in hindsight?", 5, "Reflection.", "What happened later, measured; what you'd still do the same and what you'd change."],
      ["What would the other database have done better?", 4, "Fairness to the alternative.", "Where the rejected option genuinely wins, and why that didn't apply here."]
    ],
    [ // any story
      ["What was your part, specifically, versus the team's?", 1, "Ownership.", "The decisions and actions that were yours, in the first person, and what others did."],
      ["What would you do differently?", 5, "Reflection; a specific answer, not &ldquo;nothing&rdquo;.", "One or two concrete changes: measure earlier, rehearse with the failure case, a different alert."],
      ["What was the hardest part?", 4, "Where the real difficulty was.", "A technical or judgement difficulty, not &ldquo;time pressure&rdquo; alone."],
      ["What did you get wrong along the way?", 5, "Honesty under pressure.", "A real wrong turn and how you noticed it."],
      ["How do you know the result was caused by your change?", 2, "Measurement discipline.", "The same metric before and after under comparable load, and what else changed at the same time."],
      ["Explain the problem to me as if I'd never used that database.", 3, "Whether you understand it or memorized it.", "The mechanism in plain words with one concrete number."],
      ["What would happen at ten times the scale?", 5, "Thinking past the story.", "Which part breaks first and what you'd do."],
      ["If you'd had a week instead of a day, what would you have done?", 4, "Separating the quick fix from the right fix.", "The mitigation you shipped versus the proper change, and why the quick one was acceptable."]
    ]
  ];
  let fdType = 0, fdTime = 60, fdCur = null, fdPhase = "q", fdLeft = 0, fdTick = null;
  let fdTallyData = store.get("fd", null) || {};
  const fdKey = (t, i) => t + ":" + i;
  function fdDraw() {
    const list = FU[fdType], wts = list.map((q, i) => { const r = fdTallyData[fdKey(fdType, i)]; return !r ? 2 : r.last === "ok" ? 1 : 3; });
    let tot = wts.reduce((a, b) => a + b, 0), r = Math.random() * tot, idx = 0;
    for (; idx < wts.length - 1; idx++) { r -= wts[idx]; if (r < 0) break; }
    if (fdCur && fdCur.t === fdType && fdCur.i === idx && list.length > 1) idx = (idx + 1) % list.length;
    fdCur = { t: fdType, i: idx }; fdPhase = "q"; fdStop(); fdLeft = fdTime; renderFd();
  }
  function fdStop() { if (fdTick) { clearInterval(fdTick); fdTick = null; } }
  function fdStart() {
    fdStop(); fdLeft = fdTime; renderFdTimer();
    fdTick = setInterval(() => { fdLeft--; renderFdTimer(); if (fdLeft <= 0) { fdStop(); fdPhase = "reveal"; renderFd(); } }, 1000);
  }
  function renderFdTimer() { const t = $("#fdClock"); if (t) t.textContent = fdTick ? fdLeft + " s left" : fdLeft === 0 ? "Time" : fdTime + " s"; }
  const RUNG = ["", "Rung 1 &middot; what happened", "Rung 2 &middot; how did you know", "Rung 3 &middot; why it worked", "Rung 4 &middot; what else, at what cost", "Rung 5 &middot; what would break it, what you'd change"];
  function renderFd() {
    const box = $("#fdCard"); if (!box) return;
    if (!fdCur) {
      box.innerHTML = '<p class="muted">Pick a story type and draw a follow-up. Answer out loud about your own story.</p><div class="st-actions"><button class="btn sm primary" type="button" id="fdDraw">Draw a follow-up</button></div>';
    } else {
      const q = FU[fdCur.t][fdCur.i];
      let h = '<p class="rf-tag">' + RUNG[q[1]] + " &middot; " + ["Slow query", "Migration", "Incident", "Choice", "Any story"][fdCur.t] + '</p><p class="st-q">&ldquo;' + q[0] + "&rdquo;</p>";
      h += '<div class="st-actions"><button class="btn sm" type="button" id="fdTimer">' + (fdTick ? "Stop the timer" : "Start the timer") + '</button><span class="readout" id="fdClock" aria-live="off"></span>';
      h += '<button class="btn sm" type="button" id="fdReveal"' + (fdPhase === "reveal" ? " disabled" : "") + '>Show what it tests</button><button class="btn sm" type="button" id="fdDraw">Draw another</button></div>';
      if (fdPhase === "reveal") {
        h += '<div class="rf-ans rf-mid"><p><b>What it tests.</b> ' + q[2] + '</p></div><div class="rf-ans rf-sen"><p><b>A strong answer contains.</b> ' + q[3] + "</p></div>";
        h += '<div class="st-actions" role="group" aria-label="Grade your answer"><span class="muted small">How did it go?</span><button class="btn sm" type="button" data-g="ok">Nailed it</button><button class="btn sm" type="button" data-g="shaky">Shaky</button><button class="btn sm" type="button" data-g="blank">Blanked</button></div>';
      }
      box.innerHTML = h;
      $("#fdTimer").addEventListener("click", () => { if (fdTick) { fdStop(); renderFd(); } else { fdStart(); $("#fdTimer").textContent = "Stop the timer"; } });
      $("#fdReveal").addEventListener("click", () => { fdStop(); fdPhase = "reveal"; renderFd(); const b = box.querySelector("[data-g]"); if (b) b.focus(); });
      box.querySelectorAll("[data-g]").forEach(b => b.addEventListener("click", () => {
        const k = fdKey(fdCur.t, fdCur.i), r = fdTallyData[k] || { n: 0, ok: 0, shaky: 0, blank: 0 };
        r.n++; r[b.dataset.g]++; r.last = b.dataset.g; fdTallyData[k] = r; store.set("fd", fdTallyData); renderFdTally(); fdDraw();
        const d = $("#fdTimer"); if (d) d.focus();
      }));
      renderFdTimer();
    }
    const d = $("#fdDraw"); if (d) d.addEventListener("click", () => { fdDraw(); const t = $("#fdTimer"); if (t) t.focus(); });
  }
  function renderFdTally() {
    const all = Object.keys(fdTallyData).map(k => fdTallyData[k]);
    const n = all.reduce((a, r) => a + r.n, 0), ok = all.filter(r => r.last === "ok").length, shaky = all.filter(r => r.last === "shaky").length, blank = all.filter(r => r.last === "blank").length;
    const weak = Object.keys(fdTallyData).filter(k => fdTallyData[k].last !== "ok").slice(0, 4).map(k => { const p = k.split(":"); return FU[Number(p[0])][Number(p[1])][0]; });
    $("#fdTally").innerHTML =
      '<div class="kpi"><div class="k">Answered</div><div class="v">' + n + '</div><div class="s">' + Object.keys(fdTallyData).length + " of 40 questions seen</div></div>" +
      '<div class="kpi tc-ok"><div class="k">Last answer nailed</div><div class="v">' + ok + "</div></div>" +
      '<div class="kpi tc-warn"><div class="k">Shaky or blank</div><div class="v">' + (shaky + blank) + '</div><div class="s">' + (weak.length ? "Rehearse: " + weak.map(w => "&ldquo;" + w + "&rdquo;").join(" ") : "these come back more often") + "</div></div>" +
      '<div class="kpi"><div class="k">Reset</div><div class="v"><button class="btn sm" type="button" id="fdReset">Clear the tally</button></div></div>';
    $("#fdReset").addEventListener("click", () => {
      if (!Object.keys(fdTallyData).length) return;
      askConfirm("#fdConfirm", "Clear the tally of " + n + " graded answers? It's saved only in this browser, so it can't be brought back.", "Clear it", "Keep the tally",
        () => { fdTallyData = {}; store.set("fd", fdTallyData); renderFdTally(); const r = $("#fdReset"); if (r) r.focus(); });
    });
  }

  /* ---------- practice data ---------- */
  const CARDS = [
    ["STAR", "Situation, task, action, result: the standard shape of a behavioral answer. Add L, what you learned or changed, for engineering stories."],
    ["How long should the opening be?", "About two minutes: 15 s situation, 10 s task, 60 s action, 20 s result, 15 s lesson. The follow-ups take the rest."],
    ["The depth ladder", "What happened, how did you know, why did it work, what else and at what cost, what would break it. Prepare each story to the fifth rung."],
    ["&ldquo;I&rdquo; versus &ldquo;we&rdquo;", "I for what you did, decided or risked; we for the team context. A story told only in we reads as one you watched."],
    ["A gradeable result", "A before and an after in the same unit, measured the same way, plus what users saw. &ldquo;Much faster&rdquo; isn't one."],
    ["Name the mechanism", "Why the fix worked in database terms: the plan stops after 20 rows, the lock queue is capped at 1 s, replay was blocked by a snapshot."],
    ["Where the database's time goes", "pg_stat_statements sorted by total_exec_time. In the recording the history query was 0.3% of calls and 98 to 99% of the time."],
    ["EXPLAIN alone vs under load", "The history query took 132 to 148 ms alone and 443 to 594 ms mean under traffic on two cores. Quote the production number."],
    ["The index that fixed story 1", "(customer_id, created_at DESC): 36,841 pages read became 23; mean 443 ms became 0.17 ms; built concurrently in 7.3 to 7.7 s; 150 MB."],
    ["Why a rare query raised everyone's p99", "It used the CPU: the id lookups' own execution stayed around 0.03 ms, but they waited behind the scans (p99 6.8 ms, 321 ms in the other run)."],
    ["The 1 ms ALTER outage", "ADD COLUMN waited 12 s behind a 15 s transaction; every request queued behind it: zero throughput, over 11,000 requests above 1 s."],
    ["lock_timeout with retries", "Each attempt gives up after 1 s, the queue drains, traffic recovers. Recorded: slowest request 1.0 s instead of 12 s, done on the fifth attempt."],
    ["log_lock_waits", "Logs a lock wait after deadlock_timeout (1 s), with the holder and the wait queue. Off by default in PostgreSQL 18: the incident timeline you won't have unless it's on."],
    ["Replica lag, split", "write_lag and flush_lag low, replay_lag growing: delivery is fine and replay is blocked. In VII.2: 1 min 58 s, 129 MB, gone 5 s after cancelling the report."],
    ["Mitigation vs fix", "A mitigation stops the impact now and has a cost (a cancelled report); a fix removes the cause (a 30 s limit, a separate report standby)."],
    ["Defending a choice", "Measure the option you keep on your query shapes, state the margin over the peak and write a trigger that would change your mind."],
    ["One node, measured", "PostgreSQL on 2 cores: about 21,000 inserts, 20,000 indexed history reads and 43,000 to 48,000 id lookups a second at 16 connections."],
    ["Blast radius", "Requests failed or slow, users or tenants affected, data lost or stale, minutes. The most common missing part of an incident story."],
    ["Blameless framing", "Describe what the system allowed, then what you changed: &ldquo;the migration tool had no timeout; I added one as the default.&rdquo;"],
    ["When you don't have the story", "Tell a smaller real one, a side project or a lab you reproduced, and say so. Never invent: follow-ups find the edge in two questions."]
  ];

  const QS = [
    { id: "longest", type: "single", diff: 1, stem: "<p>In a two-minute STAR answer to &ldquo;tell me about a time you fixed a slow query&rdquo;, which part should take the most time?</p>",
      options: [["The situation, so the interviewer understands the company and stack", "The situation needs one number that makes the problem real; a minute of stack can't be graded."],
        ["The task, so your responsibility is clear", "Ten seconds is enough to say your role and what done meant."],
        ["The action: how you found the cause, what you chose and why, how you made it safe", "Correct. The action is about half the story, and it's where your evidence, mechanism and judgement show."],
        ["The result, with every metric you have", "Two or three numbers with a baseline are enough; the rest can come out in the follow-ups."]], correct: [2],
      explain: "<p>A useful budget is 15 s situation, 10 s task, 60 s action, 20 s result and 15 s for what you changed. Weak stories invert it.</p>" },
    { id: "result", type: "multi", diff: 1, stem: "<p>Which of these make a result an interviewer can grade? Pick all that apply.</p>",
      options: [["&ldquo;Mean time in pg_stat_statements went from 443 ms to 0.17 ms under the same traffic.&rdquo;", "Correct. A before and an after, with units, measured the same way."],
        ["&ldquo;The page got a lot faster and users were happy.&rdquo;", "No number, no baseline, no measurement."],
        ["&ldquo;p99 of the id lookups came back from 6.8 ms to 0.65 ms.&rdquo;", "Correct. What users saw, before and after."],
        ["&ldquo;It was a great learning experience.&rdquo;", "That's an ending, not a result, and an empty one."]], correct: [0, 2],
      explain: "<p>Say how you measured, so the two numbers are comparable, and include at least one number that reflects what users or the business saw.</p>" },
    { id: "ladder", type: "order", diff: 2, stem: "<p>Put the rungs of the follow-up ladder in the order interviewers usually dig, from the facts to the edge of your understanding.</p>",
      items: ["What happened?", "How did you know?", "Why did that work?", "What else did you consider, and what did your choice cost?", "What would break it, and what would you change?"],
      start: [3, 0, 4, 2, 1],
      explain: "<p>Facts, evidence, mechanism, trade-off, failure and lesson. Rungs 2 and 3 show the story is yours; 4 and 5 show the level.</p>" },
    { id: "total", type: "single", diff: 2, stem: "<p>The p99 of every endpoint on a database rose after a release. You open pg_stat_statements. Which ordering finds what to fix first?</p>",
      options: [["By calls, because the most frequent query matters most", "The most frequent query was the id lookup at 0.03 ms; it was a victim, not the cause."],
        ["By mean_exec_time, because the slowest query is the problem", "That finds rare slow queries, which may not matter, and misses a moderately slow one that runs often."],
        ["By total_exec_time, because it shows where the database's time goes", "Correct. In the recording the history query was 0.3% of calls and 98 to 99% of total time."],
        ["By rows returned, because big results cost the most", "The expensive query returned 20 rows; the cost was in what it read."]], correct: [2],
      explain: "<p>Total time is frequency times cost. It finds the query that's actually consuming the server, which is what slowed the others.</p>" },
    { id: "share", type: "numeric", diff: 2, stem: "<p>In run 2 the history query ran 103 times out of 29,901 calls in 30 s, and took 98.4% of the database's execution time. What percentage of the calls was it? Give one decimal place or more.</p>",
      answer: 0.34, tol: 0.03, unit: "%", mistakes: { "98.4": "That's its share of time, not of calls.", "3.4": "103 / 29,901 is 0.0034, which is 0.34%, not 3.4%.", "0.0034": "That's the fraction; as a percentage it's 0.34." },
      explain: "<p>103 / 29,901 &times; 100 &asymp; 0.34%. A third of a percent of the calls used almost all of the time, which is the sentence that makes story 1.</p>" },
    { id: "queue", type: "single", diff: 2, stem: "<p>An <code>ALTER TABLE orders ADD COLUMN note text</code> takes about a millisecond once it has its lock. In the rehearsal it stopped all traffic on the table for 12 seconds. Why?</p>",
      options: [["Adding a column rewrites the table, and the rewrite took 12 s", "A nullable column without a default only touches the catalog; nothing was rewritten."],
        ["It waited 12 s for a transaction holding a lock on the table, and every new request queued behind the waiting ALTER", "Correct. ACCESS EXCLUSIVE conflicts with every lock, and later requests can't jump the queue."],
        ["pgbench paused while the migration ran", "pgbench kept sending at its fixed rate; its requests were stuck waiting for locks, as the server log's wait queue showed."],
        ["The ALTER used all the CPU", "It used almost none; it was waiting."]], correct: [1],
      explain: "<p>The fix is <code>lock_timeout</code> with retries: each attempt can hold the queue for at most a second. In the recording the slowest request went from 12.0 s to 1.0 s.</p>" },
    { id: "log", type: "code", diff: 3, stem: "<p>During the rehearsal the server logged this. What is process 484?</p><pre><code>LOG:  process 493 still waiting for AccessExclusiveLock on relation 16429 after 1000.174 ms\nDETAIL:  Process holding the lock: 484. Wait queue: 493, 465, 468, 471, ...</code></pre>",
      options: [["The ALTER TABLE", "That's 493, the first in the wait queue, waiting for AccessExclusiveLock."],
        ["The first application query that got stuck", "That's 465, second in the queue."],
        ["The long transaction that read a row and stayed open, holding ACCESS SHARE", "Correct. It holds the lock everyone else is queued behind, directly or through the ALTER."],
        ["The autovacuum worker", "Autovacuum takes a lock that conflicts with ALTER, but here the holder was the open transaction."]], correct: [2],
      explain: "<p>These lines appear only with <code>log_lock_waits = on</code> (off by default in PostgreSQL 18), after <code>deadlock_timeout</code>. With timestamps, they're the incident's timeline: who held what, who waited, from when.</p>" },
    { id: "lag", type: "single", diff: 2, stem: "<p>In an incident story you say: write_lag and flush_lag were under a millisecond, replay_lag was 1 min 58 s and growing. The interviewer asks what that told you. Best answer?</p>",
      options: [["The network between primary and standby was saturated", "Then write_lag would be high too."],
        ["The standby's disk was too slow to keep up", "Then flush_lag would grow."],
        ["The standby was too small and needed more CPU", "It used about 8% of a core in the recording; it wasn't slow, it was waiting."],
        ["WAL was arriving and being flushed fine, so replay itself was blocked, most likely by a query on the standby", "Correct. That's the signal that pointed at the recovery conflict."]], correct: [3],
      explain: "<p>The three columns split the pipeline into delivery, durability and apply. Naming what each one ruled out is exactly the rung-2 answer an interviewer wants.</p>" },
    { id: "fault", type: "single", diff: 2, stem: "<p>The interviewer asks, &ldquo;Was the incident your fault?&rdquo; It was: you ran the migration that caused it. Best response?</p>",
      options: [["Explain that the real problem was the reporting team's long transactions", "Blame is a red flag, and it dodges the question."],
        ["Say yes in one sentence, then explain what the system allowed and what you changed so nobody can repeat it", "Correct. Ownership plus a systemic fix is what they're listening for."],
        ["Say it wasn't really anyone's fault, it was just bad luck", "Avoids ownership and suggests you didn't find the cause."],
        ["Apologize at length and say you've been much more careful since", "Care is not a fix; what changed in the system?"]], correct: [1],
      explain: "<p>A blameless frame describes the gap (&ldquo;our migration tool ran ALTERs with no timeout&rdquo;), owns your part and ends with the change (&ldquo;I made a 1 s lock_timeout and retries the default&rdquo;).</p>" },
    { id: "nostory", type: "multi", diff: 1, stem: "<p>You've never run a risky migration on a big production table. Which are good ways to handle the question? Pick all that apply.</p>",
      options: [["Tell a smaller real migration you ran, and say what you'd do differently at a larger scale", "Correct. Real and specific beats big and vague."],
        ["Borrow a colleague's story and tell it as yours", "Follow-ups find the edge in two questions, and it's dishonest."],
        ["Describe a migration you rehearsed in a lab, saying that it was a lab, with what you measured", "Correct. It shows the habit of verifying, and it's honest."],
        ["Say you've never done one and stop there", "Honest, but you can still show the reasoning: how you'd approach it and what you'd check."]], correct: [0, 2],
      explain: "<p>Interviewers grade the thinking. A small real story taken to rung 5, or a clearly labelled rehearsal, shows more than an inflated one that collapses at rung 2.</p>" }
  ];

  const OES = [
    { id: "hardest", code: "W", label: "Opening question", diff: 1, prompt: "What's the hardest database problem you've worked on?",
      model: "<p>Pick one of your four stories, the one with the deepest mechanism, and tell it in two minutes. For example: &ldquo;An order-history page took our whole orders database down to a crawl, and the hard part was that the query looked harmless: it was 0.3% of calls. pg_stat_statements by total time showed it was 98% of the database's time; EXPLAIN showed a parallel scan of 36,841 pages to return 20 rows, starving the CPU for every other query. An index on (customer_id, created_at DESC), built concurrently, took it from 443 ms to 0.17 ms and the other queries' p99 from 6.8 to 0.65 ms. What made it hard was the indirect symptom, so now we alert on any query passing half of the total time.&rdquo;</p>",
      must: ["One specific problem, not a project", "Your actions in the first person", "A measured result with a baseline"], nice: ["Why it was hard, in one sentence"], senior: ["What you changed so it can't recur"],
      flags: ["A tour of the stack", "No numbers", "&ldquo;We&rdquo; throughout"], follow: ["How did you know it was that query?", "What did the fix cost?", "What would you do differently?"] },
    { id: "slow", code: "D", label: "Slow query fixed", diff: 2, prompt: "Tell me about a time you made a slow query or endpoint fast. How did you find it?",
      model: "<p><b>S/T:</b> the system, its scale, the symptom with a number, your role. <b>A:</b> the evidence in order: the view that found the query (pg_stat_statements by total time), the plan that explained it (EXPLAIN ANALYZE BUFFERS: a scan reading every page), the fix and its mechanism (an index matching filter and sort, so the LIMIT stops early), how you made it safe (CONCURRENTLY, checking the new plan). <b>R:</b> before and after measured the same way: 443 to 0.17 ms mean, p99 of the page 1.6 s to 3 ms, other queries' p99 6.8 to 0.65 ms; the index's cost (150 MB). <b>L:</b> the alert or review practice that catches the next one.</p>",
      must: ["How the query was found, with the tool", "The plan problem, with a number", "The mechanism of the fix", "Before and after, same measurement"], nice: ["The fix's cost"], senior: ["Why other queries slowed too; what breaks it at 10&times;"],
      flags: ["&ldquo;I added an index&rdquo; with no why", "Only EXPLAIN timings, no production numbers", "No mention of locking or build time"], follow: ["Why that column order?", "What if the build had failed?", "Why not cache it?"] },
    { id: "migration", code: "D", label: "Risky migration", diff: 2, prompt: "Describe a risky database migration you ran. What could have gone wrong, and what did you do about it?",
      model: "<p>Name the risk precisely: the lock the statement takes, what it waits behind and what queues behind it (or the rewrite and its duration). Then the rehearsal: production-sized data, realistic traffic, the long transaction you expected. Quote what it showed: a 1 ms ALTER that waited 12 s behind a 15 s transaction and stopped all traffic, over 11,000 requests above a second. Then the change: lock_timeout of 1 s with retries every 2 s, so each attempt holds the queue for at most a second; the rehearsal again: the slowest request 1 s, done on the fifth attempt. For rewrites or constraints, expand and contract, NOT VALID then VALIDATE, batched backfills. End with the default you changed in the migration tool.</p>",
      must: ["The specific lock or rewrite risk", "A rehearsal with numbers", "The mitigation and why it works"], nice: ["How you'd go back"], senior: ["Compatibility with two code versions during deploy; making it the default"],
      flags: ["&ldquo;We ran it at night so it was fine&rdquo;", "No idea what lock an ALTER takes", "No rehearsal or rollback plan"], follow: ["Why not run it at night?", "How would you backfill a new NOT NULL column?", "What if the table is never free for a second?"] },
    { id: "incident", code: "D", label: "Incident", diff: 2, prompt: "Walk me through a production incident that involved a database. What was your part?",
      model: "<p>Give the timeline (noticed, diagnosed, mitigated, fixed) and the blast radius first. Then the diagnosis in order: the first check that split the problem (for replica lag, write, flush and replay lag), what it ruled out (network, disk, load), the signal that named the cause (a recovery conflict, a two-minute report, max_standby_streaming_delay = -1). The mitigation and its cost (cancel the report: lag zero within 5 s, one report lost), the fix (30 s limit, a separate standby for reports), the option rejected and why (hot_standby_feedback: 47,980 dead rows kept on the primary). End with what changed: an alert on replay lag when flush lag is low, a configuration check.</p>",
      must: ["Timeline and blast radius", "Diagnosis in order, with what each check ruled out", "Mitigation versus fix"], nice: ["The rejected option and its cost"], senior: ["The systemic cause and the prevention, with evidence it works"],
      flags: ["Blaming another team", "&ldquo;We restarted it and it went away&rdquo;", "No numbers for impact"], follow: ["Why not hot_standby_feedback?", "Was any of it your fault?", "How would you detect it sooner?"] },
    { id: "choice", code: "C", label: "Database choice", diff: 3, prompt: "Tell me about a time you chose a database, or argued against one. How did you decide?",
      model: "<p>Start from the requirements with numbers (peak reads and writes, data size, transactions and consistency needs). Show the evidence for the option you kept, measured on your query shapes (one PostgreSQL node on 2 cores: about 21,000 inserts and 20,000 indexed history reads a second against a peak of 3,000 and 4,000), the margin, and how much you trust it. Price the rejected option honestly (a table per query in Cassandra, no transactions across partitions, a new cluster and a sync pipeline) and say where it would win (append-only data by key, multi-region writes, write rates past one primary). End with the trigger that would change your mind, and how you brought the people who disagreed along.</p>",
      must: ["Requirements with numbers", "Evidence for the kept option", "The cost of each option"], nice: ["Where the rejected option wins"], senior: ["A written trigger; handling disagreement with data"],
      flags: ["&ldquo;X scales&rdquo; with no numbers", "Choosing by familiarity alone", "No acknowledgement of the alternative's strengths"], follow: ["What would make you switch?", "Why trust a benchmark on two cores?", "Were you right in hindsight?"] }
  ];

  const WRONG = [
    ["Spending the first minute on the company and the stack.", "The interviewer can't grade it, and it eats the time the action needed. One sentence of situation with one number is enough."],
    ["Telling the whole story in &ldquo;we&rdquo;.", "It hides your part. Use &ldquo;I&rdquo; for what you did, decided or risked, and &ldquo;we&rdquo; for the context."],
    ["&ldquo;It got much faster.&rdquo;", "Not a result. Give a before and an after in the same unit, measured the same way, and say how."],
    ["&ldquo;I added an index.&rdquo;", "Which, why that one, and what it cost? Without the mechanism the next follow-up ends the story."],
    ["Quoting the EXPLAIN time as the production result.", "One EXPLAIN on an idle server took 132 to 148 ms; under traffic the same query averaged 443 to 594 ms. Measure the way users experience it."],
    ["&ldquo;The ALTER was instant, so there was no risk.&rdquo;", "The ALTER is instant; the lock queue isn't. In the rehearsal a 1 ms ALTER stopped traffic for 12 s behind one open transaction."],
    ["&ldquo;We ran it at night, so it was safe.&rdquo;", "Long transactions run at night too. A lock timeout with retries makes it safe at any hour."],
    ["&ldquo;We restarted the replica and it was fine.&rdquo;", "That clears the symptom and hides the cause. Say what the lag columns showed and what you changed."],
    ["Blaming the DBA, another team or the previous owner.", "It tells the interviewer how you'll talk about them, and it's not a fix. Describe what the system allowed and what you changed."],
    ["&ldquo;We chose Cassandra because it scales.&rdquo;", "A choice without requirements and a measured margin is a preference. Give the peak, the capacity of the option you kept and the trigger that would change your mind."],
    ["&ldquo;Nothing, it went well.&rdquo;", "The answer to &ldquo;what would you do differently?&rdquo; that ends the conversation. Have a specific change for every story."],
    ["Inventing precise numbers you don't remember.", "The next question will be about them. Give the order of magnitude, say it's from memory, and say how you'd measure it."],
    ["Telling a colleague's story as yours.", "Follow-ups at rungs 2 and 3 find the edge within minutes. Tell a smaller real one, or a lab you reproduced, labelled as such."],
    ["Five stories prepared to rung 1, none to rung 5.", "Depth beats breadth. Four stories, each rehearsed through the follow-up ladder, cover nearly every database behavioral question."]
  ];

  Course.lesson({
    id: "m07-l04",
    setup() {
      renderSc();
      const segs = (id, cb, init) => { const btns = Array.from($(id).querySelectorAll("button")); const set = (v) => btns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(v)))); btns.forEach(b => b.addEventListener("click", () => { set(b.dataset.v); cb(Number(b.dataset.v)); })); set(init); };
      segs("#mgRun", (v) => { mgRun = v; renderMg(); }, 0); renderMg();
      $("#cpW").addEventListener("input", renderCp); $("#cpR").addEventListener("input", renderCp); renderCp();
      segs("#sbType", (v) => { sbType = v; closeConfirm("#sbConfirm"); renderSbForm(); renderSbPreview(); }, 0); renderSbForm(); renderSbPreview();
      $("#sbEx").addEventListener("click", () => { sbShowEx = !sbShowEx; renderSbPreview(); $("#sbLive").textContent = sbShowEx ? "Example shown below, read-only." : "Example hidden."; });
      $("#sbClear").addEventListener("click", () => {
        if (!hasText(sbData[sbType])) { $("#sbLive").textContent = "Nothing to clear."; return; }
        askConfirm("#sbConfirm", "Clear your " + esc(TYPES[sbType].toLowerCase()) + " draft? It's saved only in this browser, so it can't be brought back.", "Clear it", "Keep my draft",
          () => { sbData[sbType] = {}; sbSave(); renderSbForm(); $("#sbLive").textContent = "Story cleared."; const c = $("#sbClear"); if (c) c.focus(); });
      });
      $("#sbCopy").addEventListener("click", () => {
        const t = sbText(), done = () => { $("#sbLive").textContent = "Copied."; $("#sbCopy").textContent = "Copied"; setTimeout(() => { const b = $("#sbCopy"); if (b) b.textContent = "Copy as text"; }, 1500); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => { $("#sbLive").textContent = "Copy isn't allowed here; select the boxes and copy them."; });
        else $("#sbLive").textContent = "Copy isn't allowed here; select the boxes and copy them.";
      });
      segs("#fdType", (v) => { fdType = v; fdCur = null; fdStop(); renderFd(); }, 0);
      segs("#fdTime", (v) => { fdTime = v; if (!fdTick) { fdLeft = fdTime; renderFdTimer(); } }, 60);
      renderFd(); renderFdTally();
      Course.onTheme(() => { renderMg(); renderCp(); });
      Course.onCleanup(() => { fdStop(); timers.forEach(clearTimeout); });
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + w[0] + '</div><div class="wrong-reason">' + w[1] + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
