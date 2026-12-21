/* Lesson V.4 (m05-l04): Atomicity and coordination patterns.
 * Widgets: torn reads by method (pi), batch round trips (bt), errors in MULTI / Lua / PostgreSQL (er), WATCH contention (wt),
 * long scripts (ls), lock timeline simulator (lk, exact), lock configurations recorded (lr), rate limiter simulator (rs, exact),
 * rate limiter races recorded (rr), Pub/Sub vs Streams (ps).
 * Recorded on 2026-12-20 with Redis 8.12.2 (docker redis:8.12.2) and PostgreSQL 18.7 (docker postgres:18.7), default settings,
 * one 4 vCPU VM with 16 GB; clients on the same VM as separate processes (Python 3.13, redis-py 6.4, psycopg 3).
 * pi: writer INCR a, INCR b (with 0/10/100/1000 SETs of 1 KB between) for 5 s; reader MGET a b; [torn, reads, batches] x 2 runs.
 * bt: 100 INCRs per batch, p50/p99 in ms; local round trip 0.055 ms, proxy round trip 3.0 ms (asyncio delay proxy). 2 runs.
 * wt: N processes, 5 s, [ok/s, aborts/s] x 2 runs; watch-own = one key per client.
 * ls: probe PING every 1 ms; [max wait ms, BUSY replies, script seconds(, SCRIPT KILL reply)] x 2 runs.
 * lr: 4 workers x 50 sections, lock TTL 500 ms, 10% pause 800 ms; [overlapping pairs, ok writes, final, freed another's lock, rejected].
 * rr: 50 processes, limit 100 per 1 s window; [[admitted per window x4], most in any 1 s] x 2 runs.
 * ps: away = [sent, pubsub got, PUBLISH returned 0, stream got, stream duplicates]; slow = [s until disconnected, published]. */
(function () {
  const { $, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  const f1 = (n) => (Math.round(n * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const f2 = (n) => (Math.round(n * 100) / 100).toFixed(2);
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function row(name, sub, pct, num, cls, numSub) {
    return '<div class="ap-row' + (cls ? " " + cls : "") + '"><span class="ap-name"><b>' + name + "</b>" + (sub ? '<span class="ap-sub">' + sub + "</span>" : "") +
      '</span><span class="ap-bar"><i style="width:' + Math.max(0.8, Math.min(100, pct)).toFixed(1) + '%"></i></span><span class="ap-num">' + num + (numSub ? '<span class="ap-sub">' + numSub + "</span>" : "") + "</span></div>";
  }
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const rng = (a, f) => { const lo = Math.min(...a), hi = Math.max(...a); return f(lo) === f(hi) ? f(lo) : f(lo) + " to " + f(hi); };

  const PI = {"separate":[[33877,67966,40207],[32293,64123,39082]],"pipeline":[[0,62159,65736],[0,63823,66852]],"multi":[[0,59865,57524],[0,60512,57049]],"lua":[[0,62464,71720],[0,63026,72095]],"pipeline|10":[[1690,51629,26321],[1143,52549,28603]],"multi|10":[[0,58128,29168],[0,60377,29827]],"pipeline|100":[[9083,55379,6635],[9788,56241,7024]],"multi|100":[[0,58640,6438],[0,58630,6218]],"pipeline|1000":[[11662,58885,857],[12436,59243,839]],"multi|1000":[[0,54888,722],[0,52586,729]]};
  const BT = {"local":[{"separate":[6.124,8.787],"pipeline":[0.591,0.928],"multi":[0.652,1.18],"lua":[0.116,0.308]},{"separate":[6.182,8.938],"pipeline":[0.593,1.082],"multi":[0.524,0.871],"lua":[0.081,0.174]}],"1ms":[{"separate":[306.424,323.318],"pipeline":[3.619,5.982],"multi":[3.794,5.104],"lua":[3.139,4.235]},{"separate":[304.264,324.241],"pipeline":[3.504,5.032],"multi":[3.652,4.593],"lua":[3.091,8.446]}]};
  const WT = {"watch|1":[[4489,0],[4720,0]],"watch|4":[[4720,10538],[5084,10853]],"watch|16":[[2873,20401],[2548,17635]],"watch|50":[[1334,17574],[1218,18459]],"watch-own|1":[[4857,0],[4949,0]],"watch-own|4":[[15251,0],[14563,0]],"watch-own|16":[[21084,0],[21442,0]],"watch-own|50":[[19151,0],[18895,0]],"lua|1":[[12701,0],[13359,0]],"lua|4":[[43004,0],[45904,0]],"lua|16":[[68321,0],[68342,0]],"lua|50":[[62769,0],[56342,0]],"incr|1":[[13948,0],[14336,0]],"incr|4":[[45508,0],[46305,0]],"incr|16":[[65657,0],[68879,0]],"incr|50":[[59064,0],[52174,0]]};
  const LS = {"short":[[230.1,0,0.24],[227.0,0,0.23]],"ro":[[4999.8,972,6.5,"OK"],[5000.5,1010,6.5,"OK"]],"write":[[5002.6,1275,6.9,"UNKILLABLE"],[5000.2,1476,7.27,"UNKILLABLE"]]};
  const LR = {"nolock":[[453,200,50,0,0],[542,200,50,0,0]],"del":[[364,200,64,49,0],[297,200,72,36,0]],"safe":[[156,200,147,0,0],[143,200,142,0,0]],"fence-write":[[143,182,182,0,18],[150,183,182,0,17]],"fence-claim":[[140,181,181,0,19],[161,179,179,0,21]]};
  const RR = {"get-then-incr":[[[116,113,117,111],221],[[124,120,110,119],229]],"incr-multi":[[[100,100,100,100],200],[[100,100,100,100],200]],"fixed":[[[101,101,100,103],200],[[101,100,100,100],200]],"slog":[[[100,100,100,100],103],[[100,100,100,100],103]],"scnt":[[[100,100,100,100],125],[[100,100,100,100],125]],"tb":[[[100,100,100,100],199],[[100,100,100,100],199]]};
  const RM = { fixed: 43, slog: 2830, scnt: 84, tb: 81 };
  const PS = {"away":[[9000,5998,3002,9000,0],[9000,5992,3008,9000,0]],"slow":[[1.14,35376],[1.15,35376]]};

  /* ---------------------------------------------------------------- pi: torn reads */
  const PI_P = [0, 10, 100, 1000];
  let piP = 0;
  function renderPi() {
    const p = PI_P[piP];
    const list = [["separate", "Two separate commands", "INCR a, then INCR b, one round trip each", p === 0],
      ["pipeline", "Pipeline", p ? "INCR a, " + nf(p) + " SETs, INCR b, sent together" : "INCR a and INCR b sent together", true],
      ["multi", "MULTI / EXEC, pipelined", p ? "the same commands inside MULTI ... EXEC" : "MULTI, INCR a, INCR b, EXEC", true],
      ["lua", "Lua script", "EVAL that runs INCR a and INCR b", p === 0]];
    let rows = "";
    list.forEach(([k, n, sub, show]) => {
      if (!show) { rows += row(esc(n), "no padding variant recorded", 0, "&mdash;", "at-off", ""); return; }
      const runs = PI[p && k !== "separate" && k !== "lua" ? k + "|" + p : k];
      const pct = runs.map(r => r[0] / r[1] * 100);
      rows += row(esc(n), esc(sub), mean(pct) * 2, f1(mean(pct)) + "%", mean(pct) > 0 ? "at-badrow" : "at-goodrow",
        runs.map(r => nf(r[0]) + " of " + nf(r[1])).join(" / "));
    });
    $("#piRows").innerHTML = rows;
    $("#piWhy").innerHTML = p === 0
      ? "With nothing between them, the two pipelined commands left the client in one write and reached Redis in one read, so the server ran them back to back. Separate commands leave a gap of a whole round trip between them, and the reader landed in it about half the time."
      : "With " + nf(p) + " KB of commands between the increments, the batch no longer arrives in one read: redis-py sends a large pipeline in chunks of about 6 KB and Redis reads at most 16 KB from a client at a time, so the server executes what has arrived, serves other clients, and comes back for the rest. A transaction is queued and only runs at <code>EXEC</code>, so its size doesn't matter.";
  }

  /* ---------------------------------------------------------------- bt: batch timing */
  let btN = 0;
  function renderBt() {
    const runs = BT[btN ? "1ms" : "local"];
    const names = [["separate", "100 separate commands"], ["pipeline", "One pipeline"], ["multi", "One pipelined MULTI / EXEC"], ["lua", "One Lua script (loop of 100)"]];
    const top = Math.max(...names.map(([k]) => mean(runs.map(r => r[k][0]))));
    $("#btRows").innerHTML = names.map(([k, n]) => {
      const p50 = runs.map(r => r[k][0]), p99 = runs.map(r => r[k][1]);
      return row(esc(n), "p99 " + rng(p99, f2) + " ms", mean(p50) / top * 100, rng(p50, v => v >= 100 ? nf(v) : f2(v)) + " ms", k === "separate" ? "at-badrow" : "", "median, two runs");
    }).join("");
    $("#btWhy").innerHTML = btN
      ? "Every round trip costs about 3 ms here, so 100 of them cost about 305 ms. The other three methods send the batch in one go and wait once: about 3.1 to 3.8 ms, almost all of it network."
      : "On one machine a round trip is about 0.06 ms, so 100 of them cost about 6 ms. The script is fastest because the loop runs inside Redis and only one short reply comes back; the pipelines also carry 100 replies.";
  }

  /* ---------------------------------------------------------------- er: error semantics */
  const ER = [
    { s: '&gt; SET balance 100\nOK\n&gt; MULTI\nOK\n&gt; DECRBY balance 30\nQUEUED\n&gt; INCRBY\n(error) ERR wrong number of arguments for \'incrby\' command\n&gt; SET audit x\nQUEUED\n&gt; EXEC\n(error) EXECABORT Transaction discarded because of previous errors.\n&gt; GET balance\n"100"\n&gt; GET audit\n(nil)',
      bal: "100", audit: "no", rb: "nothing ran", ok: true,
      why: "The broken command was rejected while queuing, so Redis marked the transaction and refused it at <code>EXEC</code>. Nothing ran: the closest Redis gets to a rollback is never starting." },
    { s: '&gt; MULTI\nOK\n&gt; DECRBY balance 30\nQUEUED\n&gt; INCR name\nQUEUED\n&gt; SET audit x\nQUEUED\n&gt; EXEC\n1) (integer) 70\n2) (error) ERR value is not an integer or out of range\n3) OK\n&gt; GET balance\n"70"\n&gt; GET audit\n"x"',
      bal: "70", audit: "yes", rb: "no rollback", ok: false,
      why: "<code>INCR name</code> was valid when queued and failed only when it ran. The commands before and after it still ran: the debit and the audit record stay. The <code>EXEC</code> reply tells you which command failed; the application has to repair the state itself." },
    { s: '&gt; EVAL "redis.call(\'DECRBY\', KEYS[1], 30);\n        redis.call(\'INCR\', KEYS[2]);\n        redis.call(\'SET\', KEYS[3], \'x\'); return \'ok\'" 3 balance name audit\n(error) ERR value is not an integer or out of range script: dac34f29&hellip;, on @user_script:1.\n&gt; GET balance\n"70"\n&gt; GET audit\n(nil)',
      bal: "70", audit: "no", rb: "no rollback", ok: false,
      why: "<code>redis.call</code> raised the error and the script stopped at that line: the debit before it stays, the audit write after it never ran. Atomic here means no other client ran in the middle, not that the script's effects are all-or-nothing." },
    { s: '&gt; EVAL "redis.call(\'DECRBY\', KEYS[1], 30);\n        local r = redis.pcall(\'INCR\', KEYS[2]);\n        if type(r) == \'table\' and r.err then\n          return redis.error_reply(\'stopped: \' .. r.err) end;\n        return \'ok\'" 2 balance name\n(error) stopped: ERR value is not an integer or out of range\n&gt; GET balance\n"70"',
      bal: "70", audit: "no", rb: "no rollback", ok: false,
      why: "<code>redis.pcall</code> returns the error as a table instead of raising it, so the script can decide what to do and reply with a clear message. It doesn't undo the debit that already ran." },
    { s: '&gt; EVAL "local n = redis.call(\'GET\', KEYS[2]);\n        if not tonumber(n) then\n          return redis.error_reply(\'name is not a number\') end;\n        redis.call(\'DECRBY\', KEYS[1], 30);\n        redis.call(\'INCR\', KEYS[2]);\n        redis.call(\'SET\', KEYS[3], \'x\'); return \'ok\'" 3 balance name audit\n(error) name is not a number\n&gt; GET balance\n"100"\n&gt; GET audit\n(nil)',
      bal: "100", audit: "no", rb: "nothing ran", ok: true,
      why: "The script read and checked everything it needed before its first write, so a bad input stopped it with nothing changed. This is the Redis way to all-or-nothing: validate first, write last, and keep the writes to commands that can't fail for a reason you didn't check." },
    { s: 'postgres=# BEGIN;\nBEGIN\npostgres=*# UPDATE account SET balance = balance - 30 WHERE id = 1;\nUPDATE 1\npostgres=*# UPDATE account SET name = (name::int + 1)::text WHERE id = 1;\nERROR:  invalid input syntax for type integer: "ann"\npostgres=!# INSERT INTO audit VALUES (\'debit-30\');\nERROR:  current transaction is aborted, commands ignored until end of transaction block\npostgres=!# COMMIT;\nROLLBACK\npostgres=# SELECT balance FROM account WHERE id = 1;\n 100',
      bal: "100", audit: "no", rb: "rolled back", ok: true,
      why: "PostgreSQL marks the transaction as failed at the first error, refuses every later statement, and turns <code>COMMIT</code> into <code>ROLLBACK</code>. The debit that had already run was undone. This is atomicity in the ACID sense (lesson <a href=\"#m03-l01\">III.1</a>)." }
  ];
  let erC = 1;
  function renderEr() {
    const c = ER[erC];
    $("#erIn").innerHTML = c.s;
    $("#erK").innerHTML = kpi("BALANCE AFTER", c.bal, "started at 100", c.bal === "100" ? "at-ok" : "at-bad") +
      kpi("AUDIT WRITTEN", c.audit, "", c.audit === "yes" ? "at-warn" : "") + kpi("OUTCOME", c.rb, "", c.ok ? "at-ok" : "at-bad");
    $("#erWhy").innerHTML = c.why;
  }

  /* ---------------------------------------------------------------- wt: WATCH contention */
  const WT_N = [1, 4, 16, 50];
  let wtN = 3;
  function renderWt() {
    const n = WT_N[wtN];
    const list = [["watch", "WATCH + MULTI/EXEC, one hot key"], ["watch-own", "WATCH + MULTI/EXEC, one key per client"], ["lua", "Lua script (GET, then SET + 1)"], ["incr", "INCR"]];
    const top = Math.max(...WT_N.map(m => Math.max(...list.map(([k]) => mean(WT[k + "|" + m].map(r => r[0]))))));
    let rows = "";
    list.forEach(([k, name]) => {
      const runs = WT[k + "|" + n], ok = runs.map(r => r[0]), ab = runs.map(r => r[1]);
      const sub = mean(ab) > 0 ? rng(ab, nf) + " aborted EXECs a second" : "no aborts";
      rows += row(esc(name), sub, mean(ok) / top * 100, nf(mean(ok)) + " /s", k === "watch" && n > 1 ? "at-badrow" : "", ok.map(nf).join(" and "));
    });
    $("#wtRows").innerHTML = rows;
    const w = WT["watch|" + n];
    $("#wtWhy").innerHTML = n === 1
      ? "One client never conflicts with itself, so <code>WATCH</code> never aborts; it is slower only because each increment takes three round trips instead of one."
      : "With " + n + " clients on one key, every successful <code>EXEC</code> invalidates the watches of all the others, who then read again and retry: " + f1(mean(w.map(r => r[1] / Math.max(1, r[0])))) + " aborted transactions for each one that succeeded. The aborts aren't free: each one cost Redis a <code>WATCH</code>, a <code>GET</code> and a <code>MULTI</code>/<code>EXEC</code>.";
  }

  /* ---------------------------------------------------------------- ls: long scripts */
  const LS_K = ["short", "ro", "write"];
  let lsC = 1;
  function renderLs() {
    const k = LS_K[lsC], runs = LS[k], d = runs[0];
    const T = k === "short" ? 1 : 8, x0 = 20, x1 = 660, X = t => x0 + (x1 - x0) * Math.min(T, Math.max(0, t)) / T;
    let s = '<line x1="' + x0 + '" y1="140" x2="' + x1 + '" y2="140" class="ch-axis"/>';
    const step = k === "short" ? 0.2 : 1;
    for (let t = 0; t <= T + 1e-9; t += step) s += '<line x1="' + X(t) + '" y1="140" x2="' + X(t) + '" y2="145" class="ch-axis"/><text x="' + X(t) + '" y="158" text-anchor="middle" class="ch-lab">' + (k === "short" ? f1(t) : Math.round(t)) + " s</text>";
    const end = d[2];
    s += '<text x="' + x0 + '" y="22" class="ch-lab">the script' + (k === "write" ? " (wrote a key first)" : "") + '</text><rect x="' + X(0) + '" y="28" width="' + (X(end) - X(0)) + '" height="24" class="at-scriptbar"/>';
    s += '<text x="' + (X(end) - 4) + '" y="45" text-anchor="end" class="ch-lab">' + (k === "ro" ? "killed at " + f1(end) + " s" : "ends at " + f2(end) + " s") + "</text>";
    s += '<text x="' + x0 + '" y="78" class="ch-lab">the probe client (PING every 1 ms)</text>';
    if (k === "short") {
      s += '<rect x="' + X(0) + '" y="84" width="' + (X(d[0] / 1000) - X(0)) + '" height="24" class="at-waitbar"/><rect x="' + X(d[0] / 1000) + '" y="84" width="' + (X(T) - X(d[0] / 1000)) + '" height="24" class="at-okbar"/>';
      s += '<text x="' + (X(d[0] / 1000) + 6) + '" y="101" class="ch-lab">normal replies again</text>';
    } else {
      s += '<rect x="' + X(0) + '" y="84" width="' + (X(5) - X(0)) + '" height="24" class="at-waitbar"/><text x="' + X(2.5) + '" y="101" text-anchor="middle" class="ch-lab">no reply at all</text>';
      s += '<rect x="' + X(5) + '" y="84" width="' + (X(end) - X(5)) + '" height="24" class="at-busybar"/><text x="' + X((5 + end) / 2) + '" y="101" text-anchor="middle" class="ch-lab">BUSY</text>';
      s += '<rect x="' + X(end) + '" y="84" width="' + (X(T) - X(end)) + '" height="24" class="at-okbar"/>';
      s += '<line x1="' + X(6.5) + '" y1="22" x2="' + X(6.5) + '" y2="120" class="ch-mark"/><text x="' + X(6.5) + '" y="132" text-anchor="middle" class="ch-lab">SCRIPT KILL &rarr; ' + d[3] + "</text>";
    }
    $("#lsSvg").innerHTML = s;
    $("#lsK").innerHTML = kpi("LONGEST WAIT FOR A REPLY", runs.map(r => r[0] >= 1000 ? f1(r[0] / 1000) + " s" : nf(r[0]) + " ms").join(" / "), "run 1 / run 2", d[0] > 1000 ? "at-bad" : "at-warn") +
      kpi("BUSY ERRORS", runs.map(r => nf(r[1])).join(" / "), k === "short" ? "below the 5 s threshold" : "after busy-reply-threshold (5,000 ms)", d[1] ? "at-warn" : "") +
      kpi("SCRIPT RAN", runs.map(r => f2(r[2]) + " s").join(" / "), k === "ro" ? "until SCRIPT KILL" : (k === "write" ? "to the end: it couldn't be killed" : "a loop of 40 million"));
  }

  /* ---------------------------------------------------------------- lk: lock timeline simulator (exact, 10 ms ticks) */
  let lkT = 3, lkP = 5, lkR = 1, lkF = 0;
  function simLock(T, P, R, F) {
    const TT = Math.round(T * 100), PP = Math.round(P * 100);
    const plan = { 1: { claim: 5, read: 10, pause: 30, write: 40 + PP, rel: 45 + PP }, 2: { claim: 5, read: 10, write: 200, rel: 205 }, 3: { claim: 5, read: 10, write: 100, rel: 105 } };
    const cl = { 1: { want: 0 }, 2: { want: 30 }, 3: { want: null } };
    let lock = null, fence = 0, dbV = 0, dbF = 0, freed = 0;
    const segs = [], ev = [], writes = [];
    const endSeg = (t, how) => { if (lock) { segs.push({ o: lock.o, a: lock.a, b: t, how }); lock = null; } };
    for (let t = 0; t <= 4000; t++) {
      if (lock && t >= lock.exp) endSeg(lock.exp, "expired");
      [1, 2, 3].forEach(id => {
        const c = cl[id];
        if (c.acq != null && !c.done) {
          const r = t - c.acq, p = plan[id];
          if (r === p.claim && F === 2) { c.claimOk = c.tok > dbF; if (c.claimOk) dbF = c.tok; ev.push({ id, t, k: "claim", ok: c.claimOk }); }
          if (r === p.read) { c.rv = dbV; ev.push({ id, t, k: "read", v: dbV }); }
          if (r === p.write) {
            let ok = true;
            if (F === 1) { ok = c.tok > dbF; if (ok) dbF = c.tok; } else if (F === 2) ok = dbF === c.tok;
            if (ok) dbV = c.rv + 1;
            writes.push({ id, t, ok, v: c.rv + 1, tok: c.tok }); ev.push({ id, t, k: "write", ok });
          }
          if (r === p.rel) {
            if (lock) {
              if (R === 0) { if (lock.o !== id) freed++; endSeg(t, lock.o === id ? "released" : "deleted by client " + id); }
              else if (lock.o === id) endSeg(t, "released");
            }
            c.rel = t; c.done = true;
          }
        }
        if (c.want != null && c.acq == null && t >= c.want && (t - c.want) % 10 === 0 && !lock) {
          fence++; lock = { o: id, a: t, exp: t + TT }; c.acq = t; c.tok = fence;
          if (id === 2) cl[3].want = t + 5;
        }
      });
      if (cl[1].done && cl[2].done && cl[3].done) break;
    }
    if (lock) endSeg(lock.exp, "expired");
    const spans = [1, 2, 3].filter(id => cl[id].acq != null).map(id => [cl[id].acq, cl[id].rel]);
    let two = 0; const tmax = Math.max(...spans.map(s => s[1]));
    for (let t = 0; t < tmax; t++) if (spans.filter(s => t >= s[0] && t < s[1]).length > 1) two++;
    const okw = writes.filter(w => w.ok).length;
    return { cl, segs, ev, writes, freed, two, okw, final: dbV, lost: okw - dbV, tmax, plan };
  }
  function renderLk() {
    $("#lkTo").textContent = f1(lkT) + " s"; $("#lkPo").textContent = f1(lkP) + " s";
    const r = simLock(lkT, lkP, lkR, lkF);
    const T = Math.max(6, Math.ceil(r.tmax / 100 + 0.5)), x0 = 20, x1 = 668, X = t => x0 + (x1 - x0) * (t / 100) / T;
    let s = '<line x1="' + x0 + '" y1="218" x2="' + x1 + '" y2="218" class="ch-axis"/>';
    const st = T > 12 ? 2 : 1;
    for (let t = 0; t <= T; t += st) s += '<line x1="' + X(t * 100) + '" y1="218" x2="' + X(t * 100) + '" y2="223" class="ch-axis"/><text x="' + X(t * 100) + '" y="236" text-anchor="middle" class="ch-lab">' + t + " s</text>";
    s += '<text x="' + x0 + '" y="14" class="ch-lab">lock holder</text>';
    r.segs.forEach(g => {
      s += '<rect x="' + X(g.a) + '" y="22" width="' + Math.max(2, X(g.b) - X(g.a)) + '" height="22" class="at-c' + g.o + '"/>';
      if (X(g.b) - X(g.a) > 26) s += '<text x="' + (X(g.a) + 4) + '" y="37" class="ch-lab">c' + g.o + "</text>";
      if (g.how !== "released") s += '<text x="' + X(g.b) + '" y="58" text-anchor="middle" class="ch-lab at-hot">' + (g.how === "expired" ? "expired" : "DEL by c" + g.how.slice(-1)) + "</text>";
    });
    [1, 2, 3].forEach((id, i) => {
      const y = 92 + i * 44, c = r.cl[id], p = r.plan[id];
      s += '<text x="' + x0 + '" y="' + (y - 12) + '" class="ch-lab">client ' + id + (c.tok ? " (token " + c.tok + ")" : "") + "</text>";
      if (c.acq == null) return;
      s += '<line x1="' + X(c.acq) + '" y1="' + y + '" x2="' + X(c.rel) + '" y2="' + y + '" class="at-holdline"/>';
      if (id === 1 && lkP > 0) s += '<rect x="' + X(c.acq + p.pause) + '" y="' + (y - 9) + '" width="' + Math.max(2, X(c.acq + p.pause + lkP * 100) - X(c.acq + p.pause)) + '" height="18" class="at-pausebar"/><text x="' + (X(c.acq + p.pause) + 4) + '" y="' + (y + 4) + '" class="ch-lab">paused</text>';
      s += '<circle cx="' + X(c.acq + p.read) + '" cy="' + y + '" r="4" class="at-readdot"/>';
      const w = r.writes.find(q => q.id === id);
      if (w) s += '<rect x="' + (X(w.t) - 5) + '" y="' + (y - 7) + '" width="10" height="14" class="' + (w.ok ? "at-wok" : "at-wbad") + '"/><text x="' + (X(w.t) + 8) + '" y="' + (y - 10) + '" class="ch-lab">' + (w.ok ? "wrote " + w.v : "rejected") + "</text>";
    });
    $("#lkSvg").innerHTML = s;
    $("#lkK").innerHTML = kpi("SUCCESSFUL WRITES", r.okw, "each expects +1") + kpi("FINAL VALUE", r.final, r.lost ? r.lost + " increment" + (r.lost > 1 ? "s" : "") + " lost" : "nothing lost", r.lost ? "at-bad" : "at-ok") +
      kpi("TIME WITH TWO HOLDERS", f1(r.two / 100) + " s", "clients that believed they held it", r.two ? "at-warn" : "at-ok") + kpi("RELEASED ANOTHER'S LOCK", r.freed, lkR ? "compare-and-delete" : "plain DEL", r.freed ? "at-bad" : "");
    const w1 = r.writes.find(q => q.id === 1), c2 = r.cl[2];
    let why;
    if (lkP + 0.4 < lkT) why = "Client 1's pause plus its work fits inside the " + f1(lkT) + " s lease, so it releases before anyone else gets the lock. A longer pause or a shorter lease is all it takes to break this.";
    else if (lkF === 0) why = "The lease ran out while client 1 was paused, client 2 took the lock, and client 1 woke up still believing it held it. Both read the same value and wrote value + 1: " + (r.lost ? r.lost + " increment lost." : "here their writes didn't overlap, but nothing prevented it.") + (r.freed ? " Client 1's plain <code>DEL</code> also deleted client 2's lock, which let client 3 in." : "");
    else if (lkF === 1) why = w1 && w1.ok && r.lost ? "Client 1 woke up after client 2 had read the row but before client 2 wrote, so the database had not seen token 2 yet and accepted token 1. Client 2's write then replaced it with the value it had read earlier: one increment lost. Checking the token only on write leaves this window." : "The database had already seen a newer token when client 1's write arrived, so <code>fence &lt; 1</code> failed and the write was rejected (<code>UPDATE 0</code>).";
    else why = "Each client wrote its token into the row the moment it started (the claim), so the database knew about token 2 as soon as client 2 began. Client 1's write required <code>fence = 1</code> and was rejected, whenever it arrived.";
    $("#lkWhy").innerHTML = why;
  }

  /* ---------------------------------------------------------------- lr: lock configurations recorded */
  function renderLr() {
    const list = [["nolock", "No lock", "four workers read and write freely"], ["del", "Lock, release with DEL", "SET NX PX 500, plain DEL"], ["safe", "Lock, compare-and-delete", "DELEX key IFEQ token"],
      ["fence-write", "+ fencing token checked on write", "UPDATE ... WHERE fence &lt; token"], ["fence-claim", "+ token claimed first, checked on write", "claim: UPDATE fence; write: WHERE fence = token"]];
    $("#lrRows").innerHTML = list.map(([k, n, sub]) => {
      const runs = LR[k], lost = runs.map(r => r[1] - r[2]);
      const extra = "overlaps " + rng(runs.map(r => r[0]), nf) + (k === "del" ? ", freed another's lock " + rng(runs.map(r => r[3]), nf) : "") + (k.startsWith("fence") ? ", stale writes rejected " + rng(runs.map(r => r[4]), nf) : "");
      return row(esc(n), sub + "; " + extra, mean(lost) / 150 * 100, rng(lost, nf) + " lost", Math.max(...lost) > 1 ? "at-badrow" : "at-goodrow", "of " + rng(runs.map(r => r[1]), nf) + " successful writes");
    }).join("");
    $("#lrWhy").innerHTML = "Without a lock, four workers reading at the same time all wrote the same value + 1, so 150 of 200 increments vanished. Every lost update in the locked configurations comes from a section whose 800 ms pause outlived its 500 ms lease. The fencing rows show fewer successful writes because the stale holders were told no: those 17 to 21 sections are the ones that would otherwise have corrupted the counter.";
  }

  /* ---------------------------------------------------------------- rs: rate limiter simulator (exact) */
  function traffic(k) {
    const t = [];
    if (k === 0) { for (let i = 0; i < 10; i++) t.push(0.81 + i * 0.02); for (let i = 0; i < 10; i++) t.push(1.01 + i * 0.02); for (let i = 0; i < 10; i++) t.push(1.6 + i * 0.25); }
    else if (k === 1) { for (let i = 0; i < 60; i++) t.push(i / 15); }
    else { t.push(0.2, 0.6); for (let i = 0; i < 30; i++) t.push(2.0 + i * 0.01); }
    return t.map(x => Math.round(x * 1000) / 1000);
  }
  function limit(alg, ts) {
    const L = 10, out = []; let acc = [], win = {}, tok = 10, last = 0;
    ts.forEach(t => {
      let ok;
      if (alg === 0) { const w = Math.floor(t + 1e-9); win[w] = win[w] || 0; ok = win[w] < L; if (ok) win[w]++; }
      else if (alg === 1) { acc = acc.filter(a => a > t - 1 + 1e-9); ok = acc.length < L; if (ok) acc.push(t); }
      else if (alg === 2) { const w = Math.floor(t + 1e-9), prev = win[w - 1] || 0, cur = win[w] || 0, frac = t - w; ok = prev * (1 - frac) + cur < L - 1e-9; if (ok) win[w] = cur + 1; }
      else { tok = Math.min(10, tok + (t - last) * 10); last = t; ok = tok >= 1 - 1e-9; if (ok) tok -= 1; }
      out.push([t, ok]);
    });
    return out;
  }
  let rsA = 0, rsT = 0;
  function renderRs() {
    const res = limit(rsA, traffic(rsT)), acc = res.filter(r => r[1]).map(r => r[0]);
    let mx = 0, at = 0, j = 0;
    for (let i = 0; i < acc.length; i++) { while (acc[i] - acc[j] >= 1 - 1e-9) j++; if (i - j + 1 > mx) { mx = i - j + 1; at = acc[j]; } }
    const x0 = 20, x1 = 660, X = t => x0 + (x1 - x0) * t / 4;
    let s = '<line x1="' + x0 + '" y1="160" x2="' + x1 + '" y2="160" class="ch-axis"/>';
    for (let t = 0; t <= 4; t++) s += '<line x1="' + X(t) + '" y1="30" x2="' + X(t) + '" y2="165" class="' + (rsA === 0 || rsA === 2 ? "ch-mark" : "ch-grid") + '"/><text x="' + X(t) + '" y="180" text-anchor="middle" class="ch-lab">' + t + " s</text>";
    s += '<rect x="' + X(at) + '" y="30" width="' + (X(Math.min(4, at + 1)) - X(at)) + '" height="120" class="at-winbox"/><text x="' + (X(at) + 4) + '" y="26" class="ch-lab">busiest second: ' + mx + " accepted</text>";
    s += '<text x="' + x0 + '" y="50" class="ch-lab">accepted</text><text x="' + x0 + '" y="122" class="ch-lab">rejected</text>';
    res.forEach(([t, ok]) => { s += '<line x1="' + X(t) + '" y1="' + (ok ? 58 : 128) + '" x2="' + X(t) + '" y2="' + (ok ? 88 : 150) + '" class="' + (ok ? "at-tickok" : "at-tickbad") + '"/>'; });
    $("#rsSvg").innerHTML = s;
    const names = ["fixed", "slog", "scnt", "tb"];
    $("#rsK").innerHTML = kpi("ACCEPTED", acc.length + " of " + res.length, "") + kpi("MOST IN ANY 1 S", mx, "limit 10", mx > 10 ? "at-bad" : "at-ok") +
      kpi("MEMORY PER USER", nf(RM[names[rsA]]) + " B", "recorded at 100 requests in a 60 s window");
    const W = ["The fixed window counts per calendar second. The 10 requests just before 1 s and the 10 just after land in different windows, so all 20 pass within 0.2 s.",
      "The log keeps a timestamp for every accepted request and counts those in the last second, so no second ever holds more than 10. The price is one sorted-set entry per accepted request.",
      "The sliding counter weights the previous window by how much of it still overlaps the last second. It assumes the previous window's requests were spread evenly; when they were bunched at its end, as here, it lets a few extra through.",
      "The bucket starts full with 10 tokens and gets one back every 0.1 s, so a burst gets 10 at once and then one every 0.1 s. Over any second it can accept up to 10 plus the refill, by design."];
    $("#rsWhy").innerHTML = W[rsA];
  }

  /* ---------------------------------------------------------------- rr: rate limiter races recorded */
  let rrM = 0;
  function renderRr() {
    const list = [["get-then-incr", "GET, compare, then INCR", "three separate commands"], ["incr-multi", "INCR, then check the result", "INCR + PEXPIRE 2 s in MULTI"], ["fixed", "Fixed window script, TTL = window", "Lua: INCR, PEXPIRE 1 s on first use"],
      ["slog", "Sliding log script", "Lua: ZREMRANGEBYSCORE, ZCARD, ZADD"], ["scnt", "Sliding counter script", "Lua: two windows, weighted"], ["tb", "Token bucket script", "Lua: hash with tokens and time, capacity 100"]];
    const top = rrM ? 230 : 125;
    $("#rrRows").innerHTML = list.map(([k, n, sub]) => {
      const runs = RR[k], v = rrM ? runs.map(r => r[1]) : runs.map(r => Math.max(...r[0]));
      const over = rrM ? (k === "tb" || k === "incr-multi" || k === "fixed" ? false : Math.max(...v) > 100) : Math.max(...v) > 100;
      return row(esc(n), sub, Math.max(...v) / top * 100, rng(v, nf), over ? "at-badrow" : "at-goodrow", rrM ? "most in any 1 s" : runs.map(r => r[0].join(", ")).join(" / "));
    }).join("");
    $("#rrWhy").innerHTML = rrM
      ? "Across a boundary, every window-based limiter can pass up to twice its limit in one second: the exact <code>INCR</code> limiter passed 100 at the end of one window and 100 at the start of the next. The token bucket's 199 is its design: 100 saved tokens plus 99 earned during that second. Only the sliding log held close to 100."
      : "Read-then-increment let 10 to 24% extra through: between one client's <code>GET</code> and its <code>INCR</code>, dozens of others read the same count. <code>INCR</code> is atomic and returns the new count, so checking its result is exact. The script with TTL equal to the window passed 101 to 103 in some windows: its key expired a few milliseconds before the window ended, a request still named that window, and the counter started again at 1.";
  }

  /* ---------------------------------------------------------------- ps: Pub/Sub vs Streams */
  let psC = 0;
  function renderPs() {
    if (psC === 0) {
      const a = PS.away;
      $("#psRows").innerHTML = row("Pub/Sub subscriber", "disconnected from 3 s to 6 s, then subscribed again", mean(a.map(r => r[1] / r[0])) * 100, rng(a.map(r => r[1]), nf) + " of 9,000", "at-badrow", "missed " + rng(a.map(r => r[0] - r[1]), nf)) +
        row("Stream consumer group", "same gap; XREADGROUP with &gt; afterwards", mean(a.map(r => r[3] / r[0])) * 100, rng(a.map(r => r[3]), nf) + " of 9,000", "at-goodrow", "duplicates " + rng(a.map(r => r[4]), nf) + ", lag 0");
      $("#psK").innerHTML = kpi("PUBLISH RETURNED 0", rng(a.map(r => r[2]), nf) + " times", "the publisher was told nobody received them", "at-warn") + kpi("STREAM PENDING AT THE END", "0", "every entry acknowledged");
      $("#psWhy").innerHTML = "Pub/Sub has no memory: a message published while nobody is subscribed is dropped, and the only trace is <code>PUBLISH</code>'s return value. The stream kept every entry, and the group's last-delivered ID told the returning consumer where to resume.";
    } else {
      const s = PS.slow;
      $("#psRows").innerHTML = "";
      $("#psK").innerHTML = kpi("DISCONNECTED AFTER", s.map(r => f2(r[0]) + " s").join(" / "), "run 1 / run 2", "at-bad") + kpi("MESSAGES PUBLISHED BY THEN", s.map(r => nf(r[1])).join(" / "), "1 KB each") +
        kpi("OUTPUT BUFFER AT THE CUT", "33,565,048 B", "omem in the log line; hard limit 32 MB") + kpi("client_output_buffer_limit_disconnections", "1", "INFO stats");
      $("#psWhy").innerHTML = "Redis can't push faster than the subscriber reads, so it queues the replies in the client's output buffer. When that buffer passed 32 MB, Redis logged <code>scheduled to be closed ASAP for overcoming of output buffer limits</code> and dropped the client, and with it every message still queued. The soft limit (8 MB sustained for 60 s) catches subscribers that are only somewhat too slow.";
    }
  }

  /* ---------------------------------------------------------------- practice */
  const CARDS = [
    ["Is a pipeline atomic?", "No. It only saves round trips. Recorded: with 10 to 1,000 commands between two increments, 2 to 21% of another client's reads saw one increment without the other. A small pipeline that arrives in one read happens to run back to back."],
    ["What does MULTI/EXEC guarantee?", "No other client's command runs between the queued commands at EXEC (isolation). It doesn't roll back a command that fails at run time, and it can't read a value and decide inside the transaction."],
    ["MULTI: error while queuing vs error while running?", "Queuing error (wrong arity, unknown command): EXECABORT, nothing runs. Runtime error (INCR on a string): that command fails, every other command in the queue still takes effect."],
    ["What aborts a WATCH transaction?", "Any write to a watched key between WATCH and EXEC, even one that writes the same value; the key expiring; FLUSHALL. Reads and writes to other keys don't. EXEC then returns nil and the client retries."],
    ["Cost of WATCH under contention?", "Recorded with 50 clients on one key: 1,200 to 1,300 successful increments a second against about 18,000 aborted transactions a second. A Lua script did about 60,000 with no aborts."],
    ["What happens to writes made before an error in a Lua script?", "They stay. redis.call raises and stops the script; redis.pcall returns the error so the script can decide. Neither undoes earlier writes. Validate first, write last."],
    ["What does a long script do to other clients?", "Nothing else runs. Recorded: a 0.23 s script delayed every client by 0.23 s; a long one gave no reply for 5 s (busy-reply-threshold), then BUSY errors."],
    ["When can't SCRIPT KILL stop a script?", "Once the script has written. Redis replies UNKILLABLE, because stopping it would leave half its writes. The choices are to wait or SHUTDOWN NOSAVE."],
    ["EVAL scripts vs functions?", "EVAL scripts live in a cache: lost on restart or failover (NOSCRIPT), and since 7.4 capped at 500 with eviction. Functions (FUNCTION LOAD, FCALL) are saved in RDB/AOF and replicated."],
    ["The correct single-instance Redis lock?", "Acquire: SET key random-token NX PX ttl. Release: delete only if the value is still your token (a Lua compare-and-delete, or DELEX key IFEQ token since Redis 8.4)."],
    ["Why not release a lock with DEL?", "If your lease expired, the key now holds someone else's lock and DEL deletes it. Recorded: 36 to 49 such deletions in 200 critical sections."],
    ["Why can two clients hold a lease-based lock at once?", "The holder can pause (GC, VM, slow call) past the TTL; the lock expires, another client takes it, and the first wakes up still working. Recorded: 53 to 58 of 200 updates lost with a correct lock and release."],
    ["What is a fencing token?", "A number that grows with every acquisition (INCR in the acquire script), sent with each write; the protected resource rejects tokens older than the newest it has seen. Recorded: lost updates fell to 0 and 1."],
    ["Why check the token at the start, not only on write?", "A stale holder can write before the new holder's first write, when the resource hasn't seen the newer token yet. Claiming the token in the resource when work starts closes that gap (0 lost in both runs)."],
    ["Redlock in one sentence, and the critique?", "Acquire the same lock on a majority of 5 independent Redis primaries within a fraction of the TTL. Critique (Kleppmann): it relies on bounded pauses, delays and clock drift, and gives no fencing token."],
    ["Fixed window vs sliding log vs sliding counter vs token bucket?", "Fixed: one counter, allows 2x at the boundary. Sliding log: exact, one entry per request. Sliding counter: two counters, close to exact. Token bucket: bursts up to capacity, then the rate."],
    ["The race in a naive rate limiter?", "GET, compare, then INCR: many clients read the same count. Recorded: 110 to 124 let through per window for a limit of 100. INCR first and check the returned value."],
    ["Pub/Sub vs Streams in one line each?", "Pub/Sub: delivered to whoever is connected now, nothing stored, slow subscribers disconnected at 32 MB. Streams: an append-only log with consumer groups, acks, pending entries and redelivery."],
    ["What happens to stream entries a consumer read but didn't XACK?", "They stay in the group's pending entries list under that consumer. Another consumer takes them with XAUTOCLAIM after a minimum idle time; the delivery count goes up, so handlers must be idempotent."],
    ["Redis transaction vs PostgreSQL transaction?", "Redis: nothing else runs during EXEC, no rollback, no read-then-decide, must be short. PostgreSQL: concurrent snapshot isolation, all-or-nothing with rollback, interactive."]
  ];
  const QS = [
    { id: "at-q1", type: "single", diff: 1, stem: "<p>A client sends <code>INCR a</code>, then 100 <code>SET</code> commands, then <code>INCR b</code> in one pipeline, while another client reads both counters with <code>MGET a b</code>. What can the reader see?</p>",
      options: [["Always a = b: Redis is single-threaded", "Wrong: single-threaded means one command at a time, not one client's batch at a time."],
        ["Always a = b: a pipeline runs as a unit", "Wrong: a pipeline only saves round trips."],
        ["Sometimes a = b + 1: another client's command can run in the middle of a pipeline", "Correct. Recorded: 16 to 17% of reads saw a ahead of b with 100 commands in between, and none with MULTI/EXEC."],
        ["An error: MGET can't run while a pipeline is executing", "Wrong: Redis interleaves clients freely between commands."]], correct: [2],
      explain: "<p>Redis runs commands from each client as they are read from that client's socket. A large pipeline arrives over several reads, and other clients are served in between. Use <code>MULTI</code>/<code>EXEC</code> or a script when others must see all or none of the writes.</p>" },
    { id: "at-q2", type: "single", diff: 1, stem: "<p><code>balance</code> is 100 and <code>name</code> is the string <code>ann</code>. A client runs <code>MULTI</code>, <code>DECRBY balance 30</code>, <code>INCR name</code>, <code>SET audit x</code>, <code>EXEC</code>. What is the state afterwards?</p>",
      options: [["balance 70 and audit x: only INCR name failed", "Correct. A runtime error in a transaction fails that command alone; there is no rollback."],
        ["balance 100, no audit: the transaction rolled back", "Wrong: Redis transactions don't roll back. That would be PostgreSQL."],
        ["balance 100, no audit: EXEC returned EXECABORT", "Wrong: EXECABORT comes from errors detected while queuing, such as a wrong number of arguments. INCR name is a valid command until it runs."],
        ["balance 70, no audit: the transaction stopped at the error", "Wrong: the remaining queued commands still run. That stop-at-the-error behaviour is a Lua script's."]], correct: [0],
      explain: "<p>Recorded on 8.12: <code>EXEC</code> replied <code>1) (integer) 70 2) (error) ERR value is not an integer or out of range 3) OK</code>.</p>" },
    { id: "at-q3", type: "single", diff: 2, stem: "<p>Client A runs <code>WATCH balance</code>, reads it (70), sends <code>MULTI</code> and <code>DECRBY balance 10</code>. Before A sends <code>EXEC</code>, client B runs <code>SET balance 70</code>. What does A's <code>EXEC</code> return?</p>",
      options: [["60: the value didn't change, so the transaction runs", "Wrong: WATCH tracks writes to the key, not changes of value."],
        ["An error: WATCH conflict", "Wrong: EXEC doesn't return an error for a conflict."],
        ["60, and B's SET is undone", "Wrong: nothing of B's is undone."],
        ["A null reply: the transaction is discarded and nothing runs", "Correct. Any write to a watched key aborts the transaction, even one that writes the same value (recorded on 8.12)."]], correct: [3],
      explain: "<p>A then reads the balance again and retries. Reads by B, or writes to other keys, wouldn't have aborted it.</p>" },
    { id: "at-q4", type: "single", diff: 2, stem: "<p>Fifty services increment one hot counter using <code>WATCH</code>/<code>MULTI</code>/<code>EXEC</code> with retries. Throughput is poor and Redis CPU is high. What do you change?</p>",
      options: [["Add more Redis replicas to share the load", "Wrong: replicas don't accept writes, and the contention is on one key."],
        ["Use INCR (or a Lua script for more complex logic)", "Correct. Recorded with 50 clients: WATCH managed 1,200 to 1,300 increments a second with about 18,000 aborted transactions a second; INCR and a script did about 60,000."],
        ["Increase the retry delay so transactions collide less", "Partly: backoff reduces wasted work but keeps the retries and the extra round trips; a single atomic command removes both."],
        ["Wrap the WATCH loop in a pipeline", "Wrong: WATCH needs the GET reply before deciding, so the read can't be pipelined with the write."]], correct: [1],
      explain: "<p>Optimistic locking pays off when conflicts are rare. On one hot key, every success invalidates everyone else's attempt.</p>" },
    { id: "at-q5", type: "single", diff: 2, stem: "<p>A Lua script wrote a key and then entered a loop that runs for minutes. Other clients get <code>BUSY</code>. What happens when you run <code>SCRIPT KILL</code>?</p>",
      options: [["The script stops and its write is rolled back", "Wrong: Redis has no rollback for scripts."],
        ["The script stops and its write stays", "Wrong: that is exactly the half-done state Redis refuses to create."],
        ["Redis refuses with UNKILLABLE; you can wait or use SHUTDOWN NOSAVE", "Correct. Recorded: UNKILLABLE Sorry the script already executed write commands against the dataset."],
        ["Redis restarts the script from the beginning", "Wrong: nothing restarts scripts."]], correct: [2],
      explain: "<p>A read-only script can be killed (recorded: <code>OK</code>, and the client got <code>Script killed by user with SCRIPT KILL</code>). <code>SHUTDOWN NOSAVE</code> loses everything since the last save.</p>" },
    { id: "at-q6", type: "single", diff: 2, stem: "<p>A worker takes a Redis lock with <code>SET lock token NX PX 30000</code>, then pauses for 40 s in a garbage collection, then writes to the database and releases with a compare-and-delete. What can go wrong?</p>",
      options: [["Nothing: the compare-and-delete makes the lock safe", "Wrong: safe release only stops the worker deleting another's lock."],
        ["Another worker can take the lock after 30 s, and both write to the database", "Correct. The lease expired during the pause. Recorded: 53 to 58 of 200 updates lost with this exact setup (pauses longer than the lease)."],
        ["The release deletes the next worker's lock", "Wrong: that happens with a plain DEL. The compare-and-delete sees a different token and does nothing."],
        ["Redis extends the lease automatically while the client is connected", "Wrong: Redis knows nothing about the client's progress. Some client libraries run a watchdog that extends leases, but a paused process can't run it either."]], correct: [1],
      explain: "<p>The fix is a fencing token checked by the database, so the paused worker's write is rejected.</p>" },
    { id: "at-q7", type: "multi", diff: 3, stem: "<p>Which of these make a lease-based lock safe for correctness (two holders must never both change the data)? Select all that apply.</p>",
      options: [["The protected resource records the newest fencing token when work starts and rejects writes with an older one", "Correct: this rejected every stale write in our runs."],
        ["A longer TTL", "Wrong: a pause can always be longer than the TTL. It only makes the problem rarer."],
        ["Checking that you still hold the lock right before writing", "Wrong: the pause can happen between the check and the write."],
        ["Making the write itself conditional, so the resource rejects a stale holder (compare-and-set on a version or token)", "Correct: it is the same idea as a fencing token. The resource decides, not the lock."]], correct: [0, 3],
      explain: "<p>Locks are for deciding who should work. Correctness has to be enforced where the data lives.</p>" },
    { id: "at-q8", type: "single", diff: 1, stem: "<p>An API allows 100 requests a minute per user with a fixed window counter. What is the most a client can send within any 60 seconds?</p>",
      options: [["100", "Wrong: that would need a sliding window."],
        ["101", "Wrong: there is no off-by-one here; the boundary is the issue."],
        ["150", "Wrong: nothing limits it to one and a half windows."],
        ["About 200: 100 at the end of one window and 100 at the start of the next", "Correct. Recorded with a 1 s window: the exact fixed window passed 200 in one sliding second."]], correct: [3],
      explain: "<p>A sliding log or sliding counter removes most of the boundary burst; a token bucket allows a burst on purpose and bounds it by its capacity.</p>" },
    { id: "at-q9", type: "single", diff: 2, stem: "<p>A rate limiter runs <code>GET count</code>; if the count is below the limit, it runs <code>INCR count</code> and allows the request. Under load from many clients, what happens?</p>",
      options: [["It is exact, because INCR is atomic", "Wrong: INCR is atomic, but the GET and the decision before it are not part of it."],
        ["It lets more requests through than the limit", "Correct. Recorded: 110 to 124 per window for a limit of 100 with 50 clients. Increment first and check the value INCR returns."],
        ["It lets fewer requests through than the limit", "Wrong: the race only ever over-counts the permitted requests."],
        ["It deadlocks", "Wrong: Redis has no locks to deadlock on."]], correct: [1],
      explain: "<p>Many clients read 99 at the same moment and all decide to allow. One atomic step (INCR and compare, or a script) fixes it.</p>" },
    { id: "at-q10", type: "single", diff: 2, stem: "<p>A worker reads a job from a Redis stream with <code>XREADGROUP</code>, processes it, and crashes before <code>XACK</code>. What happens to the job?</p>",
      options: [["It's lost: XREADGROUP removed it from the stream", "Wrong: reading never removes entries; only trimming or XDEL does."],
        ["Every consumer in the group receives it again with their next XREADGROUP ... &gt;", "Wrong: &gt; only returns entries never delivered to the group. Recorded: another consumer got (nil)."],
        ["It stays pending under the crashed consumer until another consumer claims it (XAUTOCLAIM), and may be processed twice", "Correct. Recorded: after XAUTOCLAIM the delivery count was 2."],
        ["Redis redelivers it automatically after a timeout", "Wrong: nothing happens without a consumer calling XAUTOCLAIM, XCLAIM, or (8.4+) XREADGROUP ... CLAIM."]], correct: [2],
      explain: "<p>That is at-least-once delivery: the job ran once before the crash and runs again after the claim, so the handler must be idempotent.</p>" }
  ];
  const OES = [
    { id: "at-oe1", code: "D", label: "Design", diff: 3, prompt: "Implement a distributed lock correctly.",
      model: "<p><b>Middle:</b> Acquire with <code>SET lock:resource &lt;random token&gt; NX PX &lt;ttl&gt;</code>: NX so only one client succeeds, PX so a crashed holder doesn't block everyone forever, a random token per acquisition so you can recognise your own lock. Release only if the key still holds your token: a Lua compare-and-delete, or <code>DELEX key IFEQ token</code> on Redis 8.4+. Never a plain DEL, never SETNX followed by EXPIRE.</p><p><b>Senior:</b> Then say what the lock doesn't give you. A lease can expire while the holder is paused (GC, VM pause, slow call), so two clients can believe they hold it; no TTL fixes that, and checking before writing doesn't either. In our recording, four workers with a correct lock and release still lost 53 to 58 of 200 updates when one section in ten paused past the lease. So for correctness, issue a fencing token with the lock (INCR in the acquire script) and have the protected resource reject older tokens: <code>UPDATE ... WHERE fence &lt; :token</code>, or better, claim the token in the resource when work starts and require it on write; that lost nothing. A failover adds another way to lose the lock, because replication is asynchronous. Redlock (majority of 5 independent primaries) raises availability but relies on timing assumptions and gives no fencing token; for correctness locks across services I'd use etcd or ZooKeeper, whose revisions serve as tokens, or keep the work inside one database with SELECT FOR UPDATE or an advisory lock.</p>",
      must: ["SET NX PX with a random token", "Release only if the token matches"], nice: ["Explains the lease expiring during a pause"], senior: ["Fencing tokens checked by the resource"], flags: ["SETNX then EXPIRE", "Release with plain DEL", "Believes a long TTL makes it safe"], follow: ["What if the Redis primary fails over?", "How would you extend a lease safely?", "What is Kleppmann's critique of Redlock?"] },
    { id: "at-oe2", code: "C", label: "Comparison", diff: 2, prompt: "Redis transaction vs PostgreSQL transaction: what's the difference?",
      model: "<p><b>Middle:</b> A Redis transaction (MULTI/EXEC) queues commands and runs them together without any other client's command in between. There is no rollback: if a command fails at run time, the others still apply; only errors caught while queuing abort the whole thing (EXECABORT). A PostgreSQL transaction is all-or-nothing: any error aborts it and rolls everything back.</p><p><b>Senior:</b> Isolation in Redis comes from the single thread, so it's total but the transaction must be short, because it blocks everyone. You can't read a value and decide inside MULTI, because commands only run at EXEC; you use WATCH for optimistic check-and-set (expensive under contention: 50 clients on one key got about 1,300 successes against 18,000 aborts a second) or a Lua script. PostgreSQL runs transactions concurrently with MVCC snapshots, lets the application read and decide between statements, locks rows, and offers Serializable with retries. Durability differs too: Redis depends on appendfsync and asynchronous replication; a PostgreSQL commit is in the WAL on disk by default. Use Redis transactions to group writes that others must see together, and scripts for read-modify-write.</p>",
      must: ["Redis: no other command runs during EXEC", "Redis: no rollback on runtime errors"], nice: ["Mentions WATCH or Lua for read-then-write"], senior: ["Contrasts isolation by single thread with MVCC, and durability"], flags: ["Says MULTI is like BEGIN/COMMIT", "Thinks Redis rolls back"], follow: ["How do you do read-modify-write in Redis?", "What does a long script do to the server?"] },
    { id: "at-oe3", code: "D", label: "Design", diff: 3, prompt: "Design a rate limiter for a public API.",
      model: "<p><b>Middle:</b> Limit per API key in a shared Redis so every gateway instance sees the same count. Fixed window: INCR a key per key-and-window with a TTL, reject above the limit; return 429 with Retry-After. Better accuracy: a sliding window (a sorted-set log, or two counters weighted) or a token bucket that allows short bursts.</p><p><b>Senior:</b> Make each decision one atomic step: INCR and check the returned value, or one Lua script for the sliding window or token bucket. Read-then-increment over-admits: 50 clients got 110 to 124 per window through a limit of 100 in our test. Set the TTL in the same step and longer than the window: a TTL equal to the window let a few extra requests through when the key expired early, and a separate EXPIRE that never runs locks a user out forever. Pick the algorithm by what the limit protects: a fixed window allows 2x across a boundary; a sliding counter is the usual default (two small keys per user); a token bucket when bursts are fine; a sliding log only for small exact limits, because it stores an entry per request (2.8 KB for 100 entries vs 43 B for a counter). Use the script's server time to avoid client clock skew, hash-tag a user's keys in a cluster, send remaining-quota headers, and decide fail-open vs fail-closed when Redis is unreachable. For very high volume, a local in-process limiter in front with a looser global limit in Redis cuts round trips.</p>",
      must: ["Shared counter in Redis, atomic decision", "Names at least two algorithms with their trade-off"], nice: ["Boundary burst of the fixed window"], senior: ["Read-then-increment race, TTL pitfalls, fail-open vs fail-closed"], flags: ["GET then INCR", "INCR and EXPIRE as separate calls without a fallback"], follow: ["How would you limit across regions?", "What do you return to the client?"] },
    { id: "at-oe4", code: "W", label: "Mechanism", diff: 2, prompt: "MULTI/EXEC, Lua or pipelining: when do you use which?",
      model: "<p><b>Middle:</b> Pipelining to save round trips when the commands are independent. MULTI/EXEC when several writes must be applied together without other clients in between. Lua when you need to read, decide and write atomically.</p><p><b>Senior:</b> A pipeline isn't atomic: in our recording, with 10 to 1,000 commands between two increments, 2 to 21% of another client's reads saw only the first; a tiny pipeline happened to arrive in one read. Pipelined MULTI/EXEC costs one round trip like a pipeline (100 increments took about 0.5 to 0.65 ms locally, 3.7 ms at a 3 ms round trip) and was never torn. Neither MULTI nor Lua rolls back runtime errors, so validate before writing. WATCH adds read-then-write to MULTI but collapses under contention. Scripts block the server while they run (a 0.23 s script delayed everyone by 0.23 s; after 5 s other clients get BUSY, and a script that wrote can't be killed), so keep them bounded. Prefer functions for shared logic (persisted and replicated), declare all keys for Cluster, and use hash tags so they share a slot.</p>",
      must: ["Pipeline is not atomic", "MULTI isolates, Lua can read and decide"], nice: ["No rollback in either"], senior: ["Script blocking, BUSY, UNKILLABLE; functions vs EVAL"], flags: ["Calls a pipeline a transaction"], follow: ["What happens to a Lua script's writes on error?", "How do scripts behave in Redis Cluster?"] },
    { id: "at-oe5", code: "C", label: "Comparison", diff: 2, prompt: "Pub/Sub or Streams for a job queue?",
      model: "<p><b>Middle:</b> Streams. Pub/Sub delivers only to subscribers connected at that moment and stores nothing, so a worker that restarts loses jobs. A stream stores entries; consumer groups share them among workers, track what each worker has received, and require an XACK.</p><p><b>Senior:</b> Recorded: with a consumer away for 3 s at 1,000 events a second, Pub/Sub lost about 3,000 of 9,000 (PUBLISH returned 0 for each), the stream consumer got all 9,000. A Pub/Sub subscriber that stopped reading was disconnected after 1.1 s at the 32 MB output buffer limit. With a group, an unacknowledged entry stays in the pending entries list; another worker claims it with XAUTOCLAIM after an idle time and the delivery count rises, so delivery is at least once and handlers must be idempotent; move entries to a dead-letter stream after N deliveries. Trim with MAXLEN or MINID, watch lag and pending in XINFO GROUPS. Newer commands help: XREADGROUP ... CLAIM (8.4), XACKDEL (8.2), idempotent XADD with IDMP (8.6). Limits: a stream is one key on one node, in memory, with Redis's asynchronous durability, so for high volume or long retention use Kafka or an outbox in the database.</p>",
      must: ["Pub/Sub stores nothing", "Streams with consumer groups and XACK"], nice: ["Pending entries and XAUTOCLAIM"], senior: ["At-least-once, idempotency, trimming, durability limits"], flags: ["Uses Pub/Sub for jobs that must not be lost"], follow: ["How do you handle a poison message?", "When would you choose Kafka instead?"] }
  ];
  const WRONG = [
    ["Redis is single-threaded, so my pipeline is atomic.", "Each command is atomic, not a batch. Recorded: up to 21% of another client's reads were torn by a large pipeline; MULTI/EXEC and scripts never were."],
    ["MULTI/EXEC works like BEGIN/COMMIT.", "There is no rollback: a command that fails at run time leaves the others applied (recorded: balance 70 and the audit record written)."],
    ["If something fails in a Lua script, Redis undoes it.", "Writes before the error stay. Atomic means no other client runs in the middle, not all-or-nothing."],
    ["WATCH is the way to do read-modify-write.", "Only when conflicts are rare. On one hot key with 50 clients it wasted about 14 transactions for each success."],
    ["A Lua script is a free way to make anything atomic.", "It blocks every other client while it runs; after 5 s clients get BUSY, and a script that has written can't be killed."],
    ["SETNX, then EXPIRE.", "A client that dies between the two leaves a lock that never expires. Use SET key token NX PX ttl."],
    ["Release the lock with DEL.", "If the lease expired, you delete someone else's lock (recorded: 36 to 49 times in 200 sections). Compare the token first."],
    ["With a long enough TTL the lock is safe.", "A pause can always outlast the TTL. With a correct lock and release, 53 to 58 of 200 updates were still lost; fencing tokens fixed it."],
    ["Redlock solves distributed locking.", "It relies on timing assumptions that pauses and clock jumps break, and gives no fencing token. Correctness needs the resource to reject stale holders."],
    ["A fixed window limit of 100 a minute means at most 100 in any minute.", "Up to 200 across a boundary. The exact fixed window passed 200 in one sliding second in our run."],
    ["Pub/Sub is a lightweight queue.", "Nothing is stored: a subscriber away for 3 s missed about 3,000 messages, and a slow one was disconnected at 32 MB."]
  ];

  Course.lesson({
    id: "m05-l04",
    setup() {
      segInit("piP", piP, v => { piP = v; renderPi(); }); renderPi();
      segInit("btN", btN, v => { btN = v; renderBt(); }); renderBt();
      segInit("erC", erC, v => { erC = v; renderEr(); }); renderEr();
      segInit("wtN", wtN, v => { wtN = v; renderWt(); }); renderWt();
      segInit("lsC", lsC, v => { lsC = v; renderLs(); }); renderLs();
      const t = $("#lkT"), p = $("#lkP");
      t.value = lkT; p.value = lkP;
      t.addEventListener("input", () => { lkT = +t.value; renderLk(); });
      p.addEventListener("input", () => { lkP = +p.value; renderLk(); });
      segInit("lkR", lkR, v => { lkR = v; renderLk(); });
      segInit("lkF", lkF, v => { lkF = v; renderLk(); }); renderLk();
      renderLr();
      segInit("rsA", rsA, v => { rsA = v; renderRs(); });
      segInit("rsT", rsT, v => { rsT = v; renderRs(); }); renderRs();
      segInit("rrM", rrM, v => { rrM = v; renderRr(); }); renderRr();
      segInit("psC", psC, v => { psC = v; renderPs(); }); renderPs();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
