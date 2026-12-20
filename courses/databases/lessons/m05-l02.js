/* Lesson V.2 (m05-l02): Caching patterns.
 * Widgets: what the hit ratio does to the database (hr), one million keys expire at once (ex), hit ratio by eviction policy (ev),
 * five stampede defences (st), same TTL vs jittered TTL (av), requests for missing ids (pn), step through the race (rc),
 * stale keys under load (sr).
 * Recorded on 2026-12-20 with Redis 8.12.2 (docker redis:8.12.2), Valkey 9.2.2 (docker valkey/valkey:9.2.2) and PostgreSQL 18.7
 * (docker postgres:18.7), default settings unless named, one 4 vCPU VM with 16 GB of memory; clients on the same VM
 * (Python 3.13, redis-py 6.4, psycopg 3.3). PostgreSQL held 1,000,000 products and 5,000,000 reviews.
 * hr: medians of 20,000 sequential requests (two rounds): GET 0.12-0.13 ms, SET 0.13-0.14 ms, PK lookup 0.15-0.16 ms,
 *     product page 0.29-0.34 ms; category top-10 query 142-158 ms (60 runs). The rest is arithmetic.
 * ex: INFO keyspace every 0.5 s after 1,000,000 keys got the same PXAT; probe = slowest GET round trip per second (1 ms loop).
 * ev: cache-aside over 1,000,000 keys (200 B), Zipf s=0.99, maxmemory sized for 2/10/30% of keys; one run per bar;
 *     "exact LRU" = Python OrderedDict simulation of the same size on the same sequence.
 * st: 4 processes x 50 async clients, 50 ms think time, one key with a 5 s TTL holding a 70-160 ms query; 40 DB connections.
 * av: 8,000 keys warmed at once, Poisson arrivals at 1,500/s, TTL 20 s fixed or 15-25 s; per half second.
 * pn: 50,000 sequential requests for missing ids; Bloom filter of 1,000,000 ids at 1% (1.38 MB, 0.50% measured false positives).
 * rc: scripted interleavings, two psycopg sessions + redis-py. sr: 4 writers, 16 readers, 100 rows, 20 s, three runs. */
(function () {
  const { $, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  const f1 = (n) => (Math.round(n * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function fillSelect(sel, items, label, cur, on) {
    sel.innerHTML = items.map((r, i) => '<option value="' + i + '">' + esc(label(r)) + "</option>").join("");
    sel.value = String(cur);
    sel.addEventListener("change", () => on(+sel.value));
  }
  function row(name, sub, pct, num, cls, numSub) {
    return '<div class="ap-row' + (cls ? " " + cls : "") + '"><span class="ap-name"><b>' + name + "</b>" + (sub ? '<span class="ap-sub">' + sub + "</span>" : "") +
      '</span><span class="ap-bar"><i style="width:' + Math.max(0.8, Math.min(100, pct)).toFixed(1) + '%"></i></span><span class="ap-num">' + num + (numSub ? '<span class="ap-sub">' + numSub + "</span>" : "") + "</span></div>";
  }
  function bytes(b) {
    if (b >= 1048576) return (b / 1048576).toFixed(1) + " MB";
    if (b >= 1024) return Math.round(b / 1024) + " KB";
    return nf(b) + " B";
  }
  function ms(v) { return v >= 1000 ? (v / 1000).toFixed(2) + " s" : (v >= 10 ? nf(v) : f1(v)) + " ms"; }
  /* tiny chart helpers: x in seconds, y linear or log; classes styled in databases.css (.cs-lesson .ch-*) */
  function axis(x0, x1, y0, y1, xmax, ticks, xlabel) {
    let s = '<line x1="' + x0 + '" y1="' + y1 + '" x2="' + x1 + '" y2="' + y1 + '" class="ch-axis"/>';
    ticks.forEach(t => { const x = x0 + (x1 - x0) * t / xmax; s += '<line x1="' + x + '" y1="' + y1 + '" x2="' + x + '" y2="' + (y1 + 4) + '" class="ch-axis"/><text x="' + x + '" y="' + (y1 + 16) + '" text-anchor="middle" class="ch-lab">' + t + "</text>"; });
    if (xlabel) s += '<text x="' + x1 + '" y="' + (y1 + 30) + '" text-anchor="end" class="ch-lab">' + xlabel + "</text>";
    return s;
  }

  /* ---------------------------------------------------------------- hr: what the hit ratio does to the database */
  const HR_Q = [
    { n: "Primary-key lookup (0.15 ms)", db: 0.155 },
    { n: "Product page: product + 5 reviews (0.31 ms)", db: 0.315 },
    { n: "Top 10 in a category this month (150 ms)", db: 150 } ];
  const HR_R = [100, 1000, 10000, 50000, 100000];
  const GET = 0.125, SET = 0.13;
  let hrQ = 2, hrH = 950, hrR = 1;
  function renderHr() {
    const q = HR_Q[hrQ], h = hrH / 1000, R = HR_R[hrR], miss = 1 - h;
    $("#hrHo").textContent = (h * 100).toFixed(1) + "%";
    $("#hrRo").textContent = nf(R);
    const dbq = miss * R, lat = GET + miss * (q.db + SET), dbt = dbq * q.db / 1000, none = R * q.db / 1000;
    $("#hrK").innerHTML = kpi("DB QUERIES A SECOND", nf(dbq), "without a cache: " + nf(R)) +
      kpi("MEAN LATENCY", lat >= 10 ? nf(lat) + " ms" : lat.toFixed(3) + " ms", "database alone: " + (q.db >= 10 ? nf(q.db) : q.db.toFixed(3)) + " ms") +
      kpi("DB TIME PER SECOND", dbt >= 10 ? nf(dbt) + " s" : dbt.toFixed(dbt >= 1 ? 1 : 3) + " s", "without a cache: " + (none >= 10 ? nf(none) : none.toFixed(none >= 1 ? 1 : 3)) + " s", dbt > 4 ? "cs-bad" : (dbt > 2 ? "cs-warn" : "cs-ok"));
    let w;
    if (q.db < 1) w = "A hit costs " + GET + " ms and a miss " + (GET + q.db + SET).toFixed(3) + " ms, so the cache changes latency by a fraction of a millisecond whatever the hit ratio. What it changes is load: at this hit ratio the database answers " + nf(dbq) + " of " + nf(R) + " queries a second.";
    else w = "Every miss costs " + nf(q.db) + " ms of database time. At " + (h * 100).toFixed(1) + "% hits and " + nf(R) + " requests a second the database must do " + (dbt >= 10 ? nf(dbt) : dbt.toFixed(1)) + " seconds of query work every second" + (dbt > 4 ? ", more than a 4-core server can do even before queries start slowing each other down." : dbt > 1 ? ": it needs more than one core busy all the time." : ".") + " Halving the miss rate halves that number.";
    $("#hrWhy").textContent = w;
  }

  /* ---------------------------------------------------------------- ex: one million keys expire at once */
const EX = {"ra":{"rows":[[6.31,1000000],[6.81,1000000],[7.31,1000000],[7.82,1000000],[8.32,1000000],[8.82,1000000],[9.32,1000000],[9.82,1000000],[10.32,1000000],[10.82,1000000],[11.32,1000000],[11.82,1000000],[12.33,1000000],[12.83,1000000],[13.33,1000000],[13.83,1000000],[14.33,1000000],[14.84,1000000],[15.34,832377],[15.84,562672],[16.35,297040],[16.85,42215],[17.35,11795],[17.85,0],[18.36,0],[18.86,0],[19.36,0],[19.86,0],[20.36,0],[20.86,0],[21.36,0],[21.86,0],[22.37,0],[22.87,0],[23.37,0],[23.87,0],[24.37,0],[24.87,0],[25.37,0],[25.87,0],[26.38,0],[26.88,0],[27.38,0],[27.88,0],[28.38,0],[28.88,0],[29.38,0],[29.89,0]],"probe":[[6,2.1],[7,1.9],[8,1.7],[9,1.7],[10,1.2],[11,2.8],[12,4.0],[13,1.2],[14,2.4],[15,26.9],[16,28.1],[17,10.5],[18,1.0],[19,4.9],[20,3.2],[21,0.7],[22,0.7],[23,0.8],[24,2.2],[25,2.7],[26,1.2],[27,1.2],[28,0.7],[29,0.7],[30,4.5]],"mem0":109748344},"rb":{"rows":[[7.91,2000000],[8.41,2000000],[8.91,2000000],[9.41,2000000],[9.91,2000000],[10.42,2000000],[10.92,2000000],[11.42,2000000],[11.92,2000000],[12.42,2000000],[12.92,2000000],[13.42,2000000],[13.93,2000000],[14.43,2000000],[14.93,2000000],[15.43,1800357],[15.93,1599387],[16.43,1395540],[16.93,1158317],[17.44,1000000],[17.94,1000000],[18.44,1000000],[18.94,1000000],[19.44,1000000],[19.94,1000000],[20.44,1000000],[20.94,1000000],[21.45,1000000],[21.95,1000000],[22.45,1000000],[22.95,1000000],[23.45,1000000],[23.95,1000000],[24.45,1000000],[24.96,1000000],[25.46,1000000],[25.96,1000000],[26.46,1000000],[26.96,1000000],[27.46,1000000],[27.96,1000000],[28.46,1000000],[28.97,1000000],[29.47,1000000],[29.97,1000000]],"probe":[[7,1.6],[8,2.7],[9,2.2],[10,3.0],[11,1.7],[12,1.5],[13,2.9],[14,2.9],[15,27.0],[16,26.7],[17,26.9],[18,2.1],[19,3.5],[20,1.2],[21,1.8],[22,2.7],[23,5.3],[24,2.3],[25,1.5],[26,2.2],[27,3.6],[28,2.8],[29,2.2],[30,3.0]],"mem0":217897696},"va":{"rows":[[7.38,1000000],[7.88,1000000],[8.39,1000000],[8.89,1000000],[9.39,1000000],[9.89,1000000],[10.39,1000000],[10.89,1000000],[11.4,1000000],[11.9,1000000],[12.4,1000000],[12.9,1000000],[13.4,1000000],[13.9,1000000],[14.4,1000000],[14.9,1000000],[15.41,663507],[15.91,219897],[16.41,3268],[16.91,0],[17.42,0],[17.92,0],[18.42,0],[18.92,0],[19.42,0],[19.92,0],[20.42,0],[20.92,0],[21.43,0],[21.93,0],[22.43,0],[22.93,0],[23.43,0],[23.93,0],[24.43,0],[24.93,0],[25.44,0],[25.94,0],[26.44,0],[26.94,0],[27.44,0],[27.94,0],[28.44,0],[28.94,0],[29.45,0],[29.95,0]],"probe":[[7,4.0],[8,2.6],[9,2.1],[10,1.8],[11,2.3],[12,3.4],[13,2.1],[14,2.4],[15,27.9],[16,26.8],[17,2.8],[18,8.0],[19,0.9],[20,1.4],[21,0.8],[22,4.7],[23,0.7],[24,0.7],[25,0.8],[26,1.1],[27,1.2],[28,5.2],[29,1.0],[30,1.0]],"mem0":108740112},"vb":{"rows":[[7.27,2000000],[7.77,2000000],[8.27,2000000],[8.78,2000000],[9.28,2000000],[9.78,2000000],[10.28,2000000],[10.78,2000000],[11.28,2000000],[11.78,2000000],[12.29,2000000],[12.79,2000000],[13.29,2000000],[13.79,2000000],[14.29,2000000],[14.79,2000000],[15.31,1913267],[15.81,1677235],[16.31,1361085],[16.82,1255505],[17.32,1024131],[17.82,1000000],[18.32,1000000],[18.82,1000000],[19.32,1000000],[19.82,1000000],[20.32,1000000],[20.82,1000000],[21.33,1000000],[21.83,1000000],[22.33,1000000],[22.83,1000000],[23.33,1000000],[23.83,1000000],[24.33,1000000],[24.83,1000000],[25.34,1000000],[25.84,1000000],[26.34,1000000],[26.84,1000000],[27.34,1000000],[27.84,1000000],[28.34,1000000],[28.84,1000000],[29.35,1000000],[29.85,1000000]],"probe":[[7,3.1],[8,2.5],[9,1.5],[10,1.7],[11,2.1],[12,2.3],[13,1.6],[14,1.5],[15,27.4],[16,27.0],[17,26.6],[18,2.8],[19,1.8],[20,1.9],[21,2.0],[22,2.3],[23,2.8],[24,2.2],[25,2.1],[26,1.7],[27,1.9],[28,2.5],[29,1.5],[30,2.7]],"mem0":217010448}};
  let exC = 0;
  function renderEx() {
    const c = exC === 0 ? "a" : "b", R = EX["r" + c], V = EX["v" + c];
    const base = c === "a" ? 0 : 1000000, top = c === "a" ? 1000000 : 2000000;
    const x0 = 56, x1 = 660, y0 = 18, y1 = 200, T0 = 10, T1 = 30;
    const X = t => x0 + (x1 - x0) * (t - T0) / (T1 - T0), Y = k => y1 - (y1 - y0) * k / top;
    let s = axis(x0, x1, y0, y1, T1 - T0, [], "seconds after loading began");
    [10, 15, 20, 25, 30].forEach(t => { s += '<line x1="' + X(t) + '" y1="' + y1 + '" x2="' + X(t) + '" y2="' + (y1 + 4) + '" class="ch-axis"/><text x="' + X(t) + '" y="' + (y1 + 16) + '" text-anchor="middle" class="ch-lab">' + t + "</text>"; });
    [0, top / 2, top].forEach(k => { s += '<line x1="' + x0 + '" y1="' + Y(k) + '" x2="' + x1 + '" y2="' + Y(k) + '" class="ch-grid"/><text x="' + (x0 - 6) + '" y="' + (Y(k) + 4) + '" text-anchor="end" class="ch-lab">' + (k / 1e6) + "M</text>"; });
    s += '<line x1="' + X(15) + '" y1="' + y0 + '" x2="' + X(15) + '" y2="' + y1 + '" class="ch-mark"/><text x="' + (X(15) + 4) + '" y="' + (y0 + 10) + '" class="ch-lab">expiry time</text>';
    const path = (rows) => rows.filter(r => r[0] >= T0).map((r, i) => (i ? "L" : "M") + X(r[0]).toFixed(1) + " " + Y(r[1]).toFixed(1)).join(" ");
    s += '<path d="' + path(R.rows) + '" class="ch-l1"/><path d="' + path(V.rows) + '" class="ch-l2"/>';
    s += '<text x="' + (x1 - 4) + '" y="' + (y0 + 26) + '" text-anchor="end" class="ch-lab ch-t1">Redis 8.12</text><text x="' + (x1 - 4) + '" y="' + (y0 + 42) + '" text-anchor="end" class="ch-lab ch-t2">Valkey 9.2</text>';
    $("#exSvg").innerHTML = s;
    const clear = rows => { const r = rows.find(x => x[0] >= 15 && x[1] <= base); return r ? r[0] - 15 : null; };
    const pmax = (p, a, b) => Math.max(...p.filter(x => x[0] >= a && x[0] <= b).map(x => x[1]));
    $("#exK").innerHTML = kpi("REDIS: ALL EXPIRED KEYS GONE", "&le; " + clear(R.rows).toFixed(1) + " s", "after the expiry time, sampled every 0.5 s") +
      kpi("VALKEY: ALL EXPIRED KEYS GONE", "&le; " + clear(V.rows).toFixed(1) + " s", "after the expiry time, sampled every 0.5 s") +
      kpi("SLOWEST GET WHILE EXPIRING", f1(pmax(R.probe, 15, 16)) + " / " + f1(pmax(V.probe, 15, 16)) + " ms", "Redis / Valkey; before expiry: " + f1(pmax(R.probe, 10, 13)) + " / " + f1(pmax(V.probe, 10, 13)) + " ms", "cs-warn");
  }

  /* ---------------------------------------------------------------- ev: hit ratio by eviction policy */
  const EV = {
    r: {
      steady: {
        "0.02": { "allkeys-lfu": 0.681, "allkeys-lru": 0.602, "allkeys-random": 0.585, "allkeys-lrm": 0.586, "volatile-lru": [0.418, 1683674], "exact": 0.625 },
        "0.1": { "allkeys-lfu": 0.797, "allkeys-lru": 0.765, "allkeys-random": 0.733, "allkeys-lrm": 0.735, "volatile-lru": [0.491, 1084127], "noeviction": [0.768, 615503], "exact": 0.767 },
        "0.3": { "allkeys-lfu": 0.877, "allkeys-lru": 0.872, "allkeys-random": 0.852, "allkeys-lrm": 0.845, "volatile-lru": [0.86, null] } },
      scan: { "allkeys-lfu": [0.795, 0.789, 0.796], "allkeys-lru": [0.764, 0.662, 0.76], "allkeys-random": [0.733, 0.648, 0.72], "allkeys-lrm": [0.736, 0.657, 0.735], "exact": [0.768, 0.665, 0.765] },
      shift: { "allkeys-lfu": [0.796, 0.685, 0.742], "allkeys-lru": [0.765, 0.727, 0.765], "allkeys-random": [0.733, 0.693, 0.73] } },
    v: {
      steady: { "0.1": { "allkeys-lfu": 0.795, "allkeys-lru": 0.763, "allkeys-random": 0.734 } },
      scan: { "allkeys-lfu": [0.794, 0.788, 0.79], "allkeys-lru": [0.764, 0.663, 0.76], "allkeys-random": [0.735, 0.647, 0.724] } } };
  const EV_SZ = ["0.02", "0.1", "0.3"], EV_SZN = ["2%", "10%", "30%"];
  let evW = 0, evS = 1, evE = 0;
  const pc = v => (v * 100).toFixed(1) + "%";
  function renderEv() {
    $("#evSz").hidden = evW !== 0;
    const eng = evE ? "v" : "r", D = EV[eng];
    let rows = "", why = "";
    const name = k => k === "exact" ? "exact LRU" : k;
    const sub = k => k === "exact" ? "Python simulation, same size and requests" : "";
    if (evW === 0) {
      const d = D.steady[EV_SZ[evS]];
      if (!d) { $("#evRows").innerHTML = '<p class="ap-sub">Valkey ran the steady workload only at 10%.</p>'; $("#evWhy").textContent = ""; return; }
      Object.keys(d).forEach(k => {
        const v = Array.isArray(d[k]) ? d[k][0] : d[k], e = Array.isArray(d[k]) ? d[k][1] : undefined;
        const s = e ? nf(e) + " writes failed with OOM" : (e === null ? "only keys with a TTL can be evicted" : sub(k));
        rows += row(esc(name(k)), s, v * 100, pc(v), k === "exact" ? "cs-small" : (e ? "cs-badrow" : (k === "allkeys-lfu" ? "cs-goodrow" : "")), "hit ratio");
      });
      why = {
        "0.02": "With room for 2% of the keys, LFU keeps the keys that are popular over time and reaches 68.1%; LRU (60.2%) also keeps keys that were read once recently. Sampled LRU is 2.3 points below an exact LRU. volatile-lru only evicts keys with a TTL: the other half filled memory and 1.7 million writes failed.",
        "0.1": "At 10%: LFU 79.7%, LRU 76.5%, exact LRU 76.7%: the 5-key sample is nearly as good as a real LRU. Random and LRM are 3 points behind LRU. noeviction looks good (76.8%) only because the popular keys happened to arrive first and popularity never changed; 615,503 writes failed.",
        "0.3": "With room for 30% the policies converge (84.5% to 87.7%): when most of the working set fits, what you evict matters less. volatile-lru almost catches up because few keys need evicting." }[EV_SZ[evS]];
      if (evE) why = "Valkey 9.2 at 10% gives the same order and nearly the same numbers as Redis 8.12: LFU 79.5%, LRU 76.3%, random 73.4%. The eviction algorithms are the same code from before the fork.";
    } else if (evW === 1) {
      Object.keys(D.scan).forEach(k => {
        const [b, a, l] = D.scan[k];
        rows += row(esc(name(k)), "before " + pc(b) + ", next 800,000 " + pc(l), a * 100, pc(a), k === "exact" ? "cs-small" : (k === "allkeys-lfu" ? "cs-goodrow" : "cs-badrow"), "right after the scan");
      });
      why = "A batch job read 300,000 cold keys once each through the cache. To LRU those keys are the most recently used, so they pushed out popular keys: hit ratio fell from 76% to 66% for the next 200,000 requests (an exact LRU fell the same way). LFU gives a key read once a counter of about 5, below the popular keys, and stayed at 79%. Recovery took about 200,000 requests.";
    } else {
      if (evE) { $("#evRows").innerHTML = '<p class="ap-sub">The popularity shift ran on Redis only.</p>'; $("#evWhy").textContent = ""; return; }
      Object.keys(D.shift).forEach(k => {
        const [b, a, l] = D.shift[k];
        rows += row(esc(k), "before " + pc(b) + ", next 1,500,000 " + pc(l), a * 100, pc(a), k === "allkeys-lfu" ? "cs-badrow" : "cs-goodrow", "first 500,000 after");
      });
      why = "Halfway through, a completely different set of keys became popular. LRU adapted at once (76.5% to 72.7%, back to 76.5%). LFU fell from 79.6% to 68.5% and was still at 74.2% 1.5 million requests later: the old favourites kept counters near 255 and decay only takes a point off per minute (lfu-decay-time 1), longer than this run. Trending content and new releases look like this.";
    }
    $("#evRows").innerHTML = rows; $("#evWhy").textContent = why;
  }

  /* ---------------------------------------------------------------- st: five stampede defences */
const ST = {"naive":[{"req":49549,"q":400,"p50":0.69,"p99":6.7,"max":2889.4,"dbs":[[5.0,200],[12.5,200]],"ser":[[1.0,4.5],[1.5,9.7],[2.0,4.1],[2.5,2.5],[3.0,4.0],[3.5,3.0],[4.0,2.9],[4.5,3.0],[5.0,2889.4],[5.5,3.2],[6.0,5.7],[6.5,4.2],[7.0,6.2],[7.5,6.7],[8.0,3.8],[8.5,2.5],[9.0,2.4],[9.5,4.3],[10.0,3.6],[10.5,3.0],[11.0,6.3],[11.5,5.5],[12.0,3.1],[12.5,2791.2],[13.0,2.9],[13.5,4.4],[14.0,4.7],[14.5,5.8],[15.0,5.7],[15.5,4.9],[16.0,3.6],[16.5,7.2]],"dbmin":411,"dbmax":2884},{"req":49807,"q":400,"p50":0.56,"p99":6.1,"max":2747.1,"dbs":[[5.0,200],[12.5,200]],"ser":[[1.0,2.5],[1.5,2.2],[2.0,8.3],[2.5,2.8],[3.0,2.6],[3.5,5.7],[4.0,2.5],[4.5,4.0],[5.0,2472.4],[5.5,5.5],[6.0,4.3],[6.5,6.6],[7.0,5.5],[7.5,4.7],[8.0,6.6],[8.5,3.0],[9.0,4.2],[9.5,3.0],[10.0,3.2],[10.5,4.1],[11.0,2.4],[11.5,3.5],[12.0,3.1],[12.5,2747.1],[13.0,3.8],[13.5,8.8],[14.0,7.6],[14.5,5.8],[15.0,9.0],[15.5,8.5],[16.0,2.0],[16.5,2.1]],"dbmin":398,"dbmax":2745}],"lockwait":[{"req":59509,"q":3,"p50":0.82,"p99":104.7,"max":189.3,"dbs":[[5.0,1],[10.0,1],[15.0,1]],"ser":[[1.0,2.5],[1.5,7.6],[2.0,7.7],[2.5,2.8],[3.0,5.0],[3.5,2.9],[4.0,2.9],[4.5,3.6],[5.0,171.0],[5.5,4.9],[6.0,4.8],[6.5,3.8],[7.0,4.7],[7.5,13.6],[8.0,3.5],[8.5,2.8],[9.0,5.2],[9.5,7.1],[10.0,163.6],[10.5,3.6],[11.0,15.1],[11.5,7.5],[12.0,2.8],[12.5,3.7],[13.0,4.1],[13.5,7.2],[14.0,7.0],[14.5,4.8],[15.0,189.3],[15.5,5.9],[16.0,6.0],[16.5,2.9]],"dbmin":122,"dbmax":157},{"req":60184,"q":3,"p50":0.67,"p99":7.4,"max":167.2,"dbs":[[5.0,1],[10.0,1],[15.0,1]],"ser":[[1.0,3.3],[1.5,7.5],[2.0,6.8],[2.5,3.7],[3.0,2.7],[3.5,4.0],[4.0,2.4],[4.5,2.6],[5.0,161.0],[5.5,5.0],[6.0,2.0],[6.5,2.6],[7.0,2.7],[7.5,7.0],[8.0,2.8],[8.5,7.0],[9.0,2.4],[9.5,3.0],[10.0,157.0],[10.5,1.7],[11.0,2.6],[11.5,2.3],[12.0,2.4],[12.5,6.0],[13.0,8.8],[13.5,3.7],[14.0,1.6],[14.5,1.8],[15.0,167.2],[15.5,2.3],[16.0,2.3],[16.5,4.9]],"dbmin":110,"dbmax":128}],"singleflight":[{"req":59403,"q":12,"p50":0.85,"p99":120.8,"max":177.3,"dbs":[[5.0,4],[10.0,4],[15.0,4]],"ser":[[1.0,2.7],[1.5,8.4],[2.0,10.0],[2.5,4.7],[3.0,2.8],[3.5,6.8],[4.0,4.7],[4.5,5.0],[5.0,169.7],[5.5,20.0],[6.0,3.2],[6.5,6.4],[7.0,6.8],[7.5,4.5],[8.0,5.1],[8.5,13.5],[9.0,3.5],[9.5,5.2],[10.0,161.0],[10.5,7.6],[11.0,5.4],[11.5,5.1],[12.0,3.0],[12.5,4.8],[13.0,3.5],[13.5,4.3],[14.0,2.5],[14.5,3.1],[15.0,177.3],[15.5,8.5],[16.0,6.4],[16.5,12.5]],"dbmin":141,"dbmax":175},{"req":60168,"q":12,"p50":0.72,"p99":26.7,"max":171.4,"dbs":[[5.0,4],[10.0,4],[15.0,4]],"ser":[[1.0,3.0],[1.5,3.0],[2.0,9.7],[2.5,3.7],[3.0,2.4],[3.5,2.6],[4.0,2.0],[4.5,2.8],[5.0,121.6],[5.5,3.2],[6.0,4.6],[6.5,3.1],[7.0,2.8],[7.5,3.5],[8.0,3.9],[8.5,3.7],[9.0,4.0],[9.5,3.1],[10.0,171.4],[10.5,5.4],[11.0,7.9],[11.5,4.9],[12.0,2.6],[12.5,4.6],[13.0,2.3],[13.5,2.9],[14.0,2.9],[14.5,2.1],[15.0,111.4],[15.5,7.8],[16.0,2.7],[16.5,3.3]],"dbmin":90,"dbmax":169}],"swr":[{"req":61805,"q":3,"p50":0.64,"p99":2.6,"max":10.3,"dbs":[[5.0,1],[10.0,1],[15.0,1]],"ser":[[1.0,4.3],[1.5,10.3],[2.0,10.2],[2.5,9.2],[3.0,4.6],[3.5,3.8],[4.0,2.3],[4.5,2.2],[5.0,4.8],[5.5,2.6],[6.0,3.6],[6.5,7.0],[7.0,3.7],[7.5,4.0],[8.0,2.1],[8.5,3.6],[9.0,2.7],[9.5,2.0],[10.0,6.7],[10.5,4.0],[11.0,2.3],[11.5,2.5],[12.0,2.9],[12.5,3.2],[13.0,2.4],[13.5,4.3],[14.0,3.3],[14.5,2.1],[15.0,3.4],[15.5,2.1],[16.0,2.6],[16.5,2.3]],"dbmin":97,"dbmax":115},{"req":61498,"q":3,"p50":0.73,"p99":4.2,"max":13.1,"dbs":[[5.0,1],[10.0,1],[15.0,1]],"ser":[[1.0,5.3],[1.5,4.3],[2.0,12.0],[2.5,11.0],[3.0,4.1],[3.5,3.5],[4.0,2.8],[4.5,4.0],[5.0,7.3],[5.5,2.3],[6.0,2.6],[6.5,7.8],[7.0,3.6],[7.5,1.9],[8.0,2.3],[8.5,2.2],[9.0,4.6],[9.5,3.4],[10.0,10.3],[10.5,3.1],[11.0,3.3],[11.5,9.6],[12.0,8.8],[12.5,5.8],[13.0,8.8],[13.5,5.2],[14.0,2.7],[14.5,2.9],[15.0,13.1],[15.5,5.3],[16.0,3.3],[16.5,3.0]],"dbmin":106,"dbmax":140}],"xfetch":[{"req":61607,"q":4,"p50":0.71,"p99":3.5,"max":113.0,"dbs":[[4.0,1],[8.5,1],[13.0,2]],"ser":[[1.0,3.7],[1.5,4.8],[2.0,16.9],[2.5,2.9],[3.0,4.4],[3.5,2.8],[4.0,113.0],[4.5,5.1],[5.0,2.8],[5.5,4.5],[6.0,2.9],[6.5,2.6],[7.0,4.1],[7.5,3.4],[8.0,2.4],[8.5,95.2],[9.0,3.4],[9.5,5.8],[10.0,10.4],[10.5,3.9],[11.0,2.7],[11.5,2.8],[12.0,2.7],[12.5,2.6],[13.0,108.2],[13.5,4.6],[14.0,9.2],[14.5,7.8],[15.0,2.9],[15.5,2.4],[16.0,6.7],[16.5,3.6]],"dbmin":94,"dbmax":112},{"req":61508,"q":26,"p50":0.67,"p99":4.2,"max":494.1,"dbs":[[4.5,21],[6.0,2],[9.5,1],[10.0,1],[14.0,1]],"ser":[[1.0,2.5],[1.5,6.2],[2.0,7.0],[2.5,8.2],[3.0,2.3],[3.5,3.4],[4.0,2.7],[4.5,494.1],[5.0,6.1],[5.5,3.9],[6.0,218.1],[6.5,6.9],[7.0,2.1],[7.5,3.3],[8.0,4.2],[8.5,5.5],[9.0,9.7],[9.5,135.7],[10.0,7.3],[10.5,3.1],[11.0,3.3],[11.5,3.1],[12.0,4.1],[12.5,2.7],[13.0,3.3],[13.5,3.2],[14.0,112.2],[14.5,3.0],[15.0,3.0],[15.5,3.2],[16.0,4.7],[16.5,3.1]],"dbmin":111,"dbmax":491},{"req":61492,"q":11,"p50":0.73,"p99":3.7,"max":314.0,"dbs":[[4.0,1],[4.5,1],[8.5,2],[9.0,5],[12.0,1],[16.0,1]],"ser":[[1.0,3.6],[1.5,6.8],[2.0,9.6],[2.5,3.4],[3.0,4.1],[3.5,3.5],[4.0,121.2],[4.5,119.9],[5.0,3.9],[5.5,1.9],[6.0,5.8],[6.5,2.5],[7.0,4.0],[7.5,4.6],[8.0,5.9],[8.5,314.0],[9.0,295.8],[9.5,2.7],[10.0,3.2],[10.5,2.2],[11.0,2.7],[11.5,3.0],[12.0,134.6],[12.5,3.6],[13.0,4.5],[13.5,3.8],[14.0,9.9],[14.5,5.3],[15.0,3.9],[15.5,3.2],[16.0,114.2],[16.5,5.0]],"dbmin":110,"dbmax":310},{"req":25068,"q":1055,"p50":0.62,"p99":2411.9,"max":3016.3,"dbs":[[4.5,170],[5.0,30],[5.5,1],[6.0,13],[6.5,46],[7.0,66],[7.5,60],[8.0,17],[8.5,28],[9.0,52],[9.5,47],[10.0,47],[10.5,31],[11.0,37],[11.5,40],[12.0,49],[12.5,43],[13.0,27],[13.5,34],[14.0,38],[14.5,32],[15.0,43],[15.5,38],[16.0,35],[16.5,31]],"ser":[[1.0,2.7],[1.5,2.3],[2.0,9.7],[2.5,3.8],[3.0,3.1],[3.5,3.1],[4.0,2.2],[4.5,2696.7],[5.0,2706.7],[5.5,2118.0],[6.0,2073.4],[6.5,2008.5],[7.0,2376.3],[7.5,2419.5],[8.0,2517.9],[8.5,2130.9],[9.0,2271.4],[9.5,2465.2],[10.0,2457.4],[10.5,2489.7],[11.0,2431.1],[11.5,2428.2],[12.0,2604.4],[12.5,2695.6],[13.0,2701.4],[13.5,2635.9],[14.0,2743.9],[14.5,2862.8],[15.0,2871.1],[15.5,2997.2],[16.0,3016.3],[16.5,2644.4]],"dbmin":415,"dbmax":2704},{"req":61693,"q":5,"p50":0.69,"p99":3.1,"max":136.3,"dbs":[[4.0,1],[8.0,1],[12.5,1],[16.5,2]],"ser":[[1.0,3.1],[1.5,3.8],[2.0,8.1],[2.5,10.8],[3.0,5.6],[3.5,3.2],[4.0,127.1],[4.5,5.4],[5.0,2.3],[5.5,2.6],[6.0,2.8],[6.5,3.3],[7.0,2.9],[7.5,3.6],[8.0,105.2],[8.5,3.0],[9.0,3.1],[9.5,3.4],[10.0,3.0],[10.5,3.3],[11.0,2.7],[11.5,3.4],[12.0,3.0],[12.5,123.1],[13.0,3.0],[13.5,3.6],[14.0,3.7],[14.5,5.7],[15.0,4.7],[15.5,3.6],[16.0,2.2],[16.5,136.3]],"dbmin":104,"dbmax":135}]};
  const ST_K = ["naive", "lockwait", "singleflight", "swr", "xfetch"];
  const ST_WHY = {
    naive: "Every client that missed ran the query: 200 per expiry. 200 copies of a 150 ms aggregate on 4 cores and 40 connections took 0.4 to 2.9 s each, so the key stayed empty for almost 3 s and clients waited that long. The second expiry came 5 s after the slow refill, so there were only two in 17 s.",
    lockwait: "The first client to miss won SET NX and ran the query once; the other 199 slept 50 ms and read again. The slowest request is one query plus at most one 50 ms sleep. The lock key had a 10 s TTL and was released with DELEX ... IFEQ token.",
    singleflight: "Each of the 4 processes collapsed its own concurrent misses into one query, so every expiry ran 4 queries. No Redis lock and no polling: waiting clients awaited the same in-process future. Cost grows with the number of application processes.",
    swr: "Readers that found a stale value returned it immediately, and one of them refreshed it in the background under the lock. No client ever waited for the database: the slowest request in 16 s was 10 to 13 ms. The price is serving data up to one refresh old.",
    xfetch: "Each reader recomputed early with a probability that grows near expiry. Most runs needed 1 or 2 recomputes per cycle, before expiry, and only the recomputing client waited. Run 2 had 21 at once, and run 4 ran away: concurrent recomputes slowed the database, the measured recompute time (delta) grew to seconds, and a large delta triggers early recomputes almost every time, so it recomputed 1,055 times." };
  let stS = 0, stR = 0;
  function stRuns() {
    const n = ST[ST_K[stS]].length;
    $("#stR").innerHTML = Array.from({ length: n }, (_, i) => '<button type="button" data-v="' + i + '">' + (i + 1) + "</button>").join("");
    if (stR >= n) stR = 0;
    segInit("stR", stR, v => { stR = v; renderSt(); });
  }
  function renderSt() {
    const d = ST[ST_K[stS]][stR];
    const ev = d.dbs.length;
    $("#stK").innerHTML = kpi("DATABASE QUERIES", nf(d.q), ev ? "in " + ev + " half-second" + (ev > 1 ? "s" : "") + " with queries" : "", d.q > 50 ? "cs-bad" : (d.q > 5 ? "cs-warn" : "cs-ok")) +
      kpi("CLIENT P50 / P99", f1(d.p50) + " / " + ms(d.p99), nf(d.req) + " requests") +
      kpi("SLOWEST REQUEST", ms(d.max), "", d.max > 1000 ? "cs-bad" : (d.max > 100 ? "cs-warn" : "cs-ok")) +
      kpi("ONE QUERY TOOK", ms(d.dbmin) + " to " + ms(d.dbmax), "on an idle database: 70 to 160 ms");
    const x0 = 56, x1 = 660, T0 = 1, T1 = 17, X = t => x0 + (x1 - x0) * (t - T0) / (T1 - T0);
    const by = 10, bh = 70, ly0 = 110, ly1 = 196;
    const qmax = Math.max(1, ...d.dbs.map(x => x[1]));
    let s = "";
    s += '<text x="' + (x0 - 6) + '" y="' + (by + 8) + '" text-anchor="end" class="ch-lab">queries</text>';
    s += '<line x1="' + x0 + '" y1="' + (by + bh) + '" x2="' + x1 + '" y2="' + (by + bh) + '" class="ch-axis"/>';
    d.dbs.forEach(([t, n]) => {
      if (t < T0) return;
      const h = Math.max(2, bh * n / qmax), x = X(t);
      s += '<rect x="' + (x - 6) + '" y="' + (by + bh - h) + '" width="12" height="' + h + '" class="ch-bar"/><text x="' + x + '" y="' + (by + bh - h - 3) + '" text-anchor="middle" class="ch-lab">' + n + "</text>";
    });
    const L = v => ly1 - (ly1 - ly0) * Math.log10(Math.max(1, v)) / Math.log10(5000);
    [1, 10, 100, 1000].forEach(v => { s += '<line x1="' + x0 + '" y1="' + L(v) + '" x2="' + x1 + '" y2="' + L(v) + '" class="ch-grid"/><text x="' + (x0 - 6) + '" y="' + (L(v) + 4) + '" text-anchor="end" class="ch-lab">' + (v >= 1000 ? "1 s" : v + " ms") + "</text>"; });
    s += '<path d="' + d.ser.map((r, i) => (i ? "L" : "M") + X(r[0] + 0.25).toFixed(1) + " " + L(r[1]).toFixed(1)).join(" ") + '" class="ch-l2"/>';
    s += axis(x0, x1, ly0, ly1, T1 - T0, [], "");
    [1, 5, 9, 13, 17].forEach(t => { s += '<text x="' + X(t) + '" y="' + (ly1 + 16) + '" text-anchor="middle" class="ch-lab">' + t + " s</text>"; });
    s += '<text x="' + x1 + '" y="' + (ly0 - 4) + '" text-anchor="end" class="ch-lab ch-t2">slowest request per half second (log scale)</text>';
    $("#stSvg").innerHTML = s;
    $("#stWhy").textContent = ST_WHY[ST_K[stS]] + (ST_K[stS] === "xfetch" ? " Runs: " + ST.xfetch.map(r => nf(r.q)).join(", ") + " queries." : "");
  }

  /* ---------------------------------------------------------------- av: same TTL vs jittered TTL */
const AV = {"fixed":[{"s":[[0.0,0,50.0],[0.5,0,2.0],[1.0,0,1.9],[1.5,0,3.5],[2.0,0,2.7],[2.5,0,1.9],[3.0,0,2.1],[3.5,0,1.8],[4.0,0,2.1],[4.5,0,2.2],[5.0,0,2.0],[5.5,0,2.3],[6.0,0,2.0],[6.5,0,1.7],[7.0,0,2.1],[7.5,0,1.8],[8.0,0,2.1],[8.5,0,2.1],[9.0,0,1.9],[9.5,0,2.0],[10.0,0,2.0],[10.5,0,2.0],[11.0,0,1.5],[11.5,0,2.0],[12.0,0,1.9],[12.5,0,2.3],[13.0,0,2.3],[13.5,0,1.9],[14.0,0,2.5],[14.5,0,2.1],[15.0,0,2.6],[15.5,0,2.6],[16.0,0,2.2],[16.5,0,3.3],[17.0,0,2.1],[17.5,0,1.9],[18.0,0,1.9],[18.5,0,1.9],[19.0,0,2.2],[19.5,14,50.5],[20.0,747,437.5],[20.5,632,555.8],[21.0,668,620.3],[21.5,609,715.4],[22.0,581,801.9],[22.5,497,775.2],[23.0,417,696.1],[23.5,410,458.1],[24.0,363,303.1],[24.5,285,62.5],[25.0,286,21.8],[25.5,258,19.9],[26.0,229,14.4],[26.5,217,13.2],[27.0,178,10.4],[27.5,186,9.5],[28.0,157,11.7],[28.5,136,10.4],[29.0,133,9.1],[29.5,118,8.5],[30.0,113,10.3],[30.5,95,5.7],[31.0,87,6.6],[31.5,91,7.1],[32.0,75,7.3],[32.5,66,5.6],[33.0,50,5.4],[33.5,63,6.0],[34.0,42,11.6],[34.5,55,4.5],[35.0,55,5.6],[35.5,37,5.7],[36.0,39,5.1],[36.5,38,4.8],[37.0,25,4.6],[37.5,25,4.7],[38.0,25,5.3],[38.5,26,4.5],[39.0,28,4.7],[39.5,16,5.3],[40.0,33,5.6],[40.5,88,6.2],[41.0,88,6.8],[41.5,144,7.9],[42.0,172,9.1],[42.5,236,20.2],[43.0,238,11.6],[43.5,245,8.9],[44.0,303,10.7],[44.5,313,10.7],[45.0,275,10.6],[45.5,282,12.0]],"p99":630.7,"p50":1.1,"max":857.1,"misses":10589,"req":68774,"peak":747,"pk99":801.9,"dbp":644.2},{"s":[[0.0,0,30.0],[0.5,0,3.0],[1.0,0,2.1],[1.5,0,1.9],[2.0,0,2.4],[2.5,0,2.2],[3.0,0,2.0],[3.5,0,1.7],[4.0,0,2.3],[4.5,0,2.3],[5.0,0,2.2],[5.5,0,2.1],[6.0,0,2.1],[6.5,0,1.9],[7.0,0,2.0],[7.5,0,2.1],[8.0,0,2.9],[8.5,0,1.9],[9.0,0,3.3],[9.5,0,2.0],[10.0,0,2.0],[10.5,0,2.3],[11.0,0,1.7],[11.5,0,2.2],[12.0,0,2.1],[12.5,0,2.5],[13.0,0,2.1],[13.5,0,1.8],[14.0,0,2.3],[14.5,0,2.1],[15.0,0,2.2],[15.5,0,2.3],[16.0,0,2.2],[16.5,0,2.0],[17.0,0,2.2],[17.5,0,2.4],[18.0,0,2.4],[18.5,0,1.8],[19.0,0,2.3],[19.5,26,129.6],[20.0,751,520.3],[20.5,638,675.4],[21.0,678,871.9],[21.5,624,977.0],[22.0,612,1097.7],[22.5,508,1176.1],[23.0,437,1207.3],[23.5,449,1189.6],[24.0,427,1134.6],[24.5,333,985.5],[25.0,322,774.8],[25.5,285,508.6],[26.0,228,183.6],[26.5,219,7.6],[27.0,175,6.6],[27.5,185,7.8],[28.0,158,8.8],[28.5,137,9.4],[29.0,134,9.6],[29.5,115,6.7],[30.0,114,6.6],[30.5,95,7.0],[31.0,87,7.8],[31.5,94,6.2],[32.0,71,6.8],[32.5,71,6.5],[33.0,47,6.7],[33.5,63,7.0],[34.0,43,6.2],[34.5,53,6.8],[35.0,54,6.7],[35.5,38,6.6],[36.0,39,6.4],[36.5,37,5.8],[37.0,24,5.3],[37.5,28,5.1],[38.0,24,5.3],[38.5,25,5.5],[39.0,29,5.0],[39.5,16,4.6],[40.0,33,5.7],[40.5,79,8.1],[41.0,85,6.6],[41.5,127,7.3],[42.0,169,8.7],[42.5,202,12.3],[43.0,221,15.1],[43.5,219,12.0],[44.0,241,11.0],[44.5,274,12.6],[45.0,241,14.0],[45.5,285,20.1]],"p99":1033.6,"p50":1.12,"max":1244.2,"misses":10669,"req":68781,"peak":751,"pk99":1207.3,"dbp":1012.1},{"s":[[0.0,0,48.7],[0.5,0,2.6],[1.0,0,1.8],[1.5,0,2.0],[2.0,0,2.0],[2.5,0,2.1],[3.0,0,2.0],[3.5,0,1.7],[4.0,0,2.4],[4.5,0,2.0],[5.0,0,2.3],[5.5,0,2.6],[6.0,0,2.4],[6.5,0,2.1],[7.0,0,2.7],[7.5,0,3.5],[8.0,0,3.5],[8.5,0,2.2],[9.0,0,3.2],[9.5,0,3.1],[10.0,0,2.5],[10.5,0,4.1],[11.0,0,2.0],[11.5,0,2.2],[12.0,0,2.0],[12.5,0,2.1],[13.0,0,1.7],[13.5,0,2.1],[14.0,0,2.0],[14.5,0,1.8],[15.0,0,1.9],[15.5,0,2.0],[16.0,0,1.7],[16.5,0,1.8],[17.0,0,3.8],[17.5,0,10.0],[18.0,0,1.8],[18.5,0,2.1],[19.0,0,2.1],[19.5,19,58.5],[20.0,732,230.9],[20.5,624,210.1],[21.0,625,181.1],[21.5,562,45.6],[22.0,519,35.5],[22.5,438,32.4],[23.0,374,14.3],[23.5,372,13.3],[24.0,349,17.9],[24.5,288,20.5],[25.0,281,17.4],[25.5,262,14.0],[26.0,226,10.1],[26.5,217,9.6],[27.0,173,6.9],[27.5,191,8.2],[28.0,155,6.7],[28.5,139,6.2],[29.0,131,6.3],[29.5,116,7.5],[30.0,116,7.8],[30.5,93,7.5],[31.0,86,7.4],[31.5,94,6.9],[32.0,71,7.4],[32.5,71,6.7],[33.0,48,6.4],[33.5,63,7.1],[34.0,41,5.9],[34.5,58,5.6],[35.0,52,6.2],[35.5,38,6.2],[36.0,39,6.5],[36.5,37,5.6],[37.0,26,5.4],[37.5,26,5.4],[38.0,25,5.3],[38.5,26,5.8],[39.0,27,5.7],[39.5,16,5.7],[40.0,41,7.1],[40.5,104,8.2],[41.0,129,7.7],[41.5,189,10.8],[42.0,233,9.6],[42.5,257,13.8],[43.0,274,12.8],[43.5,259,12.3],[44.0,309,16.1],[44.5,288,14.2],[45.0,264,12.1],[45.5,264,21.7]],"p99":119.2,"p50":1.1,"max":247.3,"misses":10457,"req":68789,"peak":732,"pk99":230.9,"dbp":114.4}],"jitter":[{"s":[[0.0,0,30.8],[0.5,0,2.4],[1.0,0,2.0],[1.5,0,3.7],[2.0,0,1.9],[2.5,0,2.0],[3.0,0,2.1],[3.5,0,1.7],[4.0,0,2.1],[4.5,0,3.1],[5.0,0,2.5],[5.5,0,2.2],[6.0,0,2.0],[6.5,0,1.9],[7.0,0,2.3],[7.5,0,2.2],[8.0,0,2.4],[8.5,0,2.1],[9.0,0,1.8],[9.5,0,2.2],[10.0,0,2.2],[10.5,0,3.5],[11.0,0,2.3],[11.5,0,4.5],[12.0,0,3.7],[12.5,0,5.1],[13.0,0,2.4],[13.5,0,3.6],[14.0,0,3.6],[14.5,0,2.9],[15.0,17,9.0],[15.5,56,6.5],[16.0,70,6.8],[16.5,112,8.1],[17.0,145,8.6],[17.5,165,10.9],[18.0,191,11.3],[18.5,198,11.6],[19.0,240,11.5],[19.5,226,10.7],[20.0,251,12.3],[20.5,277,13.5],[21.0,286,15.1],[21.5,315,20.0],[22.0,303,18.7],[22.5,304,15.3],[23.0,320,19.2],[23.5,305,21.2],[24.0,360,53.1],[24.5,355,34.1],[25.0,311,19.3],[25.5,284,27.2],[26.0,273,14.0],[26.5,217,10.2],[27.0,202,9.7],[27.5,185,10.6],[28.0,183,9.5],[28.5,163,7.1],[29.0,153,8.2],[29.5,120,7.8],[30.0,110,7.0],[30.5,103,7.0],[31.0,99,7.5],[31.5,109,7.1],[32.0,100,6.7],[32.5,90,6.9],[33.0,68,6.4],[33.5,83,5.9],[34.0,80,6.3],[34.5,55,6.2],[35.0,73,5.8],[35.5,81,7.0],[36.0,82,6.6],[36.5,93,5.9],[37.0,97,6.4],[37.5,90,6.1],[38.0,115,6.4],[38.5,97,6.2],[39.0,104,5.4],[39.5,119,6.0],[40.0,136,8.1],[40.5,169,7.5],[41.0,148,7.7],[41.5,160,7.4],[42.0,169,7.4],[42.5,167,8.3],[43.0,164,6.5],[43.5,190,9.4],[44.0,181,8.4],[44.5,211,8.7],[45.0,223,9.3],[45.5,211,7.7]],"p99":13.9,"p50":1.11,"max":80.7,"misses":10564,"req":68813,"peak":360,"pk99":53.1,"dbp":13.7},{"s":[[0.0,0,57.9],[0.5,0,2.2],[1.0,0,2.5],[1.5,0,2.2],[2.0,0,2.1],[2.5,0,2.2],[3.0,0,1.9],[3.5,0,2.2],[4.0,0,2.3],[4.5,0,2.0],[5.0,0,2.2],[5.5,0,2.1],[6.0,0,2.2],[6.5,0,2.1],[7.0,0,2.1],[7.5,0,1.9],[8.0,0,3.0],[8.5,0,2.2],[9.0,0,1.8],[9.5,0,2.3],[10.0,0,2.0],[10.5,0,2.3],[11.0,0,1.8],[11.5,0,2.0],[12.0,0,2.1],[12.5,0,2.2],[13.0,0,2.1],[13.5,0,2.0],[14.0,0,2.0],[14.5,0,2.2],[15.0,23,9.9],[15.5,61,8.6],[16.0,82,8.9],[16.5,116,8.0],[17.0,127,9.7],[17.5,171,9.3],[18.0,202,10.2],[18.5,207,11.9],[19.0,218,13.1],[19.5,263,16.4],[20.0,234,11.3],[20.5,284,13.3],[21.0,287,15.6],[21.5,294,21.6],[22.0,295,13.4],[22.5,290,16.2],[23.0,300,15.0],[23.5,366,18.9],[24.0,336,23.2],[24.5,328,15.5],[25.0,300,28.1],[25.5,288,17.5],[26.0,273,12.5],[26.5,216,11.3],[27.0,213,8.9],[27.5,214,10.8],[28.0,198,9.4],[28.5,179,9.6],[29.0,148,7.8],[29.5,128,7.3],[30.0,127,7.5],[30.5,104,7.0],[31.0,95,6.7],[31.5,94,7.9],[32.0,89,7.8],[32.5,79,11.4],[33.0,86,7.4],[33.5,68,6.6],[34.0,83,6.3],[34.5,68,8.7],[35.0,68,6.7],[35.5,71,6.9],[36.0,77,7.3],[36.5,75,6.7],[37.0,77,8.8],[37.5,99,7.2],[38.0,110,8.9],[38.5,101,7.7],[39.0,106,7.3],[39.5,93,7.3],[40.0,134,6.6],[40.5,159,7.2],[41.0,160,7.2],[41.5,158,7.9],[42.0,147,8.3],[42.5,158,8.6],[43.0,204,16.1],[43.5,187,10.0],[44.0,197,9.4],[44.5,220,11.4],[45.0,199,7.8],[45.5,205,12.2]],"p99":12.0,"p50":1.13,"max":62.8,"misses":10539,"req":68989,"peak":366,"pk99":57.9,"dbp":7.5},{"s":[[0.0,0,57.2],[0.5,0,3.5],[1.0,0,4.3],[1.5,0,2.1],[2.0,0,2.4],[2.5,0,2.2],[3.0,0,1.9],[3.5,0,2.0],[4.0,0,2.4],[4.5,0,2.3],[5.0,0,1.9],[5.5,0,2.2],[6.0,0,2.1],[6.5,0,1.6],[7.0,0,2.3],[7.5,0,1.8],[8.0,0,2.3],[8.5,0,2.1],[9.0,0,2.3],[9.5,0,2.2],[10.0,0,2.3],[10.5,0,2.3],[11.0,0,2.0],[11.5,0,2.1],[12.0,0,1.7],[12.5,0,1.7],[13.0,0,1.9],[13.5,0,2.5],[14.0,0,1.9],[14.5,0,2.2],[15.0,23,8.1],[15.5,58,8.5],[16.0,75,6.6],[16.5,114,7.5],[17.0,132,7.6],[17.5,156,10.0],[18.0,186,8.5],[18.5,207,6.3],[19.0,213,6.7],[19.5,252,8.0],[20.0,261,11.7],[20.5,280,14.2],[21.0,298,8.9],[21.5,280,9.2],[22.0,277,11.8],[22.5,303,10.4],[23.0,312,10.7],[23.5,343,10.9],[24.0,345,11.7],[24.5,336,12.0],[25.0,308,12.7],[25.5,308,8.8],[26.0,278,8.7],[26.5,211,9.0],[27.0,184,8.5],[27.5,198,6.8],[28.0,174,8.2],[28.5,178,7.6],[29.0,144,6.6],[29.5,142,6.0],[30.0,126,6.2],[30.5,101,5.8],[31.0,112,5.6],[31.5,100,5.9],[32.0,90,6.2],[32.5,88,6.4],[33.0,81,6.0],[33.5,82,6.2],[34.0,71,5.8],[34.5,67,6.0],[35.0,67,6.0],[35.5,89,6.0],[36.0,78,5.7],[36.5,78,5.8],[37.0,75,5.7],[37.5,80,5.9],[38.0,91,7.2],[38.5,86,5.5],[39.0,125,6.7],[39.5,108,5.8],[40.0,145,7.2],[40.5,142,6.3],[41.0,140,5.8],[41.5,194,9.5],[42.0,173,7.0],[42.5,180,7.4],[43.0,188,6.3],[43.5,202,10.3],[44.0,197,7.2],[44.5,215,8.3],[45.0,183,7.3],[45.5,223,8.7]],"p99":8.2,"p50":1.04,"max":65.8,"misses":10553,"req":68723,"peak":345,"pk99":57.2,"dbp":6.1}]};
  let avM = 0, avR = 1, avY = 0;
  function renderAv() {
    const d = AV[avM ? "jitter" : "fixed"][avR];
    const x0 = 60, x1 = 660, y0 = 14, y1 = 196, T1 = 46, X = t => x0 + (x1 - x0) * t / T1;
    let s = axis(x0, x1, y0, y1, T1, [0, 10, 15, 20, 25, 30, 40], "seconds");
    if (avY === 0) {
      const top = 1600, Y = v => y1 - (y1 - y0) * v / top;
      [0, 400, 800, 1200, 1600].forEach(v => { s += '<line x1="' + x0 + '" y1="' + Y(v) + '" x2="' + x1 + '" y2="' + Y(v) + '" class="ch-grid"/><text x="' + (x0 - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" class="ch-lab">' + nf(v) + "</text>"; });
      s += '<path d="M' + X(0) + " " + y1 + " " + d.s.map(r => "L" + X(r[0] + 0.25).toFixed(1) + " " + Y(r[1] * 2).toFixed(1)).join(" ") + " L" + X(T1) + " " + y1 + ' Z" class="ch-area"/>';
      s += '<line x1="' + x0 + '" y1="' + Y(1500) + '" x2="' + x1 + '" y2="' + Y(1500) + '" class="ch-mark"/><text x="' + (x0 + 4) + '" y="' + (Y(1500) - 4) + '" class="ch-lab">all 1,500 requests a second</text>';
      s += '<text x="' + (x1 - 4) + '" y="' + (y0 + 10) + '" text-anchor="end" class="ch-lab ch-t1">database queries a second</text>';
    } else {
      const L = v => y1 - (y1 - y0) * Math.log10(Math.max(1, v)) / Math.log10(3000);
      [1, 10, 100, 1000].forEach(v => { s += '<line x1="' + x0 + '" y1="' + L(v) + '" x2="' + x1 + '" y2="' + L(v) + '" class="ch-grid"/><text x="' + (x0 - 6) + '" y="' + (L(v) + 4) + '" text-anchor="end" class="ch-lab">' + (v >= 1000 ? "1 s" : v + " ms") + "</text>"; });
      s += '<path d="' + d.s.map((r, i) => (i ? "L" : "M") + X(r[0] + 0.25).toFixed(1) + " " + L(r[2]).toFixed(1)).join(" ") + '" class="ch-l2"/>';
      s += '<text x="' + (x1 - 4) + '" y="' + (y0 + 10) + '" text-anchor="end" class="ch-lab ch-t2">request p99 per half second (log scale)</text>';
    }
    $("#avSvg").innerHTML = s;
    $("#avK").innerHTML = kpi("PEAK MISSES A SECOND", nf(d.peak * 2), "busiest half second &times; 2", avM ? "cs-ok" : "cs-bad") +
      kpi("WORST P99 IN A HALF SECOND", ms(d.pk99), "", d.pk99 > 200 ? "cs-bad" : (d.pk99 > 50 ? "cs-warn" : "cs-ok")) +
      kpi("WHOLE RUN P50 / P99", f1(d.p50) + " / " + ms(d.p99), nf(d.req) + " requests, " + nf(d.misses) + " misses") +
      kpi("DB QUERY MEDIAN AT WORST", ms(d.dbp), "about 3 ms when the database is quiet");
  }

  /* ---------------------------------------------------------------- pn: requests for missing ids */
const PN = [{"strategy":"none","requests":50000,"distinct":49986,"db_queries":50000,"mem_added":-1053624,"secs":17.0,"traffic":"unique"},{"strategy":"negative","requests":50000,"distinct":49986,"db_queries":49986,"mem_added":3970744,"secs":28.4,"traffic":"unique"},{"strategy":"bloom","requests":50000,"distinct":49986,"db_queries":246,"mem_added":70840,"secs":7.2,"traffic":"unique"},{"strategy":"none","requests":50000,"distinct":1000,"db_queries":50000,"mem_added":49376,"secs":18.8,"traffic":"repeat1000"},{"strategy":"negative","requests":50000,"distinct":1000,"db_queries":1000,"mem_added":142016,"secs":6.2,"traffic":"repeat1000"},{"strategy":"bloom","requests":50000,"distinct":1000,"db_queries":390,"mem_added":71960,"secs":6.8,"traffic":"repeat1000"}];
  const PN_N = { none: ["no defence", "every request reaches the database"], negative: ["negative caching", "\"not found\" cached for 60 s"], bloom: ["Bloom filter", "BF.EXISTS before the cache"] };
  let pnT = 0;
  function renderPn() {
    const t = pnT ? "repeat1000" : "unique";
    $("#pnRows").innerHTML = PN.filter(r => r.traffic === t).map(r => {
      const mem = r.strategy === "none" ? "nothing cached" : "+" + bytes(r.mem_added) + " in Redis";
      return row(PN_N[r.strategy][0], PN_N[r.strategy][1] + "; " + mem, r.db_queries / 500, nf(r.db_queries), r.db_queries > 10000 ? "cs-badrow" : "cs-goodrow", "database queries of 50,000");
    }).join("");
    $("#pnWhy").textContent = pnT ? "The same 1,000 missing ids repeated 50 times each. Negative caching queries each id once (1,000 queries) and stores 1,000 small tombstones. The Bloom filter alone let 390 requests through: the few ids that are false positives were asked about again and again, and nothing remembered that they don't exist. Add a short negative TTL behind the filter and those become one query each."
      : "49,986 different missing ids, as a scraper walking random ids would send. Negative caching did nothing useful: each id is asked once, so each one still costs a query, and the cache gained about 4 MB of tombstones (79 bytes each). The Bloom filter answered \"definitely not present\" for 99.5% of them and let 246 through.";
  }

  /* ---------------------------------------------------------------- rc: step through the race */
const RC = [{"name":"set-after-write","steps":[{"who":"W1","step":"UPDATE price = 11; COMMIT","result":"ok","db":"11.00","cache":null},{"who":"W2","step":"UPDATE price = 12; COMMIT","result":"ok","db":"12.00","cache":null},{"who":"W2","step":"SET cache 12","result":"OK","db":"12.00","cache":"12.00"},{"who":"W1","step":"SET cache 11 (arrives late)","result":"OK","db":"12.00","cache":"11.00"}]},{"name":"delete-then-update","steps":[{"who":"R","step":"warm: GET miss, SELECT, SET","result":"miss; SELECT returns 10.00","db":"10.00","cache":"10.00"},{"who":"W","step":"DEL cache","result":"1","db":"10.00","cache":null},{"who":"W","step":"BEGIN; UPDATE price = 12 (not committed)","result":"UPDATE 1","db":"10.00","cache":null},{"who":"R","step":"GET","result":"miss; SELECT returns 10.00","db":"10.00","cache":null},{"who":"R","step":"SET cache with what it read","result":"OK","db":"10.00","cache":"10.00"},{"who":"W","step":"COMMIT","result":"COMMIT","db":"12.00","cache":"10.00"}]},{"name":"delete-before-commit","steps":[{"who":"R","step":"warm: GET miss, SELECT, SET","result":"miss; SELECT returns 10.00","db":"10.00","cache":"10.00"},{"who":"W","step":"BEGIN; UPDATE price = 12","result":"UPDATE 1","db":"10.00","cache":"10.00"},{"who":"W","step":"DEL cache (still inside the transaction)","result":"1","db":"10.00","cache":null},{"who":"R","step":"GET","result":"miss; SELECT returns 10.00","db":"10.00","cache":null},{"who":"R","step":"SET cache with what it read","result":"OK","db":"10.00","cache":"10.00"},{"who":"W","step":"COMMIT","result":"COMMIT","db":"12.00","cache":"10.00"}]},{"name":"update-then-delete","steps":[{"who":"R","step":"GET","result":"miss; SELECT returns 10.00","db":"10.00","cache":null},{"who":"W","step":"BEGIN; UPDATE price = 12; COMMIT","result":"COMMIT","db":"12.00","cache":null},{"who":"W","step":"DEL cache","result":"0","db":"12.00","cache":null},{"who":"R","step":"SET cache with what it read (paused before this)","result":"OK","db":"12.00","cache":"10.00"}]},{"name":"update-then-delete-normal","steps":[{"who":"W","step":"BEGIN; UPDATE price = 12; COMMIT","result":"COMMIT","db":"12.00","cache":null},{"who":"W","step":"DEL cache","result":"0","db":"12.00","cache":null},{"who":"R","step":"GET","result":"miss; SELECT returns 12.00","db":"12.00","cache":null},{"who":"R","step":"SET cache","result":"OK","db":"12.00","cache":"12.00"}]},{"name":"update-then-delete-lease","steps":[{"who":"R","step":"GET miss: take a lease, SELECT","result":"miss; lease granted; SELECT returns 10.00","db":"10.00","cache":null},{"who":"W","step":"BEGIN; UPDATE price = 12; COMMIT","result":"COMMIT","db":"12.00","cache":null},{"who":"W","step":"DEL cache and lease","result":"1","db":"12.00","cache":null},{"who":"R","step":"fill only if the lease is still mine","result":"refused","db":"12.00","cache":null},{"who":"R2","step":"next reader: GET miss, lease, SELECT","result":"miss; lease granted; SELECT returns 12.00","db":"12.00","cache":null},{"who":"R2","step":"fill only if the lease is still mine","result":"stored","db":"12.00","cache":"12.00"}]}];
  const RC_N = {
    "set-after-write": ["Update DB, then SET the cache (two writers)", "Two writers committed in one order and set the cache in the other. The database says 12.00, the cache 11.00 until the TTL. Deleting instead of setting avoids this: a delete has no value that can arrive late."],
    "delete-then-update": ["Delete the cache, then update the DB", "Between the writer's delete and its commit, the reader missed, read the old committed price and filled the cache with it. After the commit nothing removes it: database 12.00, cache 10.00. The window is the writer's whole transaction."],
    "delete-before-commit": ["Update DB and delete inside the transaction", "The delete ran before COMMIT, while every other session still saw the old row. Same result as deleting first: database 12.00, cache 10.00. Delete after the commit returns."],
    "update-then-delete-normal": ["Update DB, commit, then delete (normal timing)", "The reader missed after the delete and could only read the committed 12.00. This is what happens almost every time, which is why it's the recommended order."],
    "update-then-delete": ["Update DB, commit, then delete (reader paused)", "The reader read 10.00 before the commit and set it after the writer's delete, which found nothing to delete. Database 12.00, cache 10.00. It needs the reader to stall between its read and its fill across the writer's commit and delete: rare, not impossible."],
    "update-then-delete-lease": ["Update, commit, delete, with a lease", "Same timing as the paused reader, but the reader took a lease on its miss and fills with a script that writes only if the lease is still its own. The writer deleted the key and the lease, so the stale fill was refused, and the next reader loaded 12.00." ] };
  const RC_ORDER = ["delete-then-update", "delete-before-commit", "update-then-delete-normal", "update-then-delete", "update-then-delete-lease", "set-after-write"];
  let rcS = 0, rcN = 0;
  function rcScen() { const name = RC_ORDER[rcS]; return RC.find(r => r.name === name); }
  function renderRc() {
    const sc = rcScen(), steps = sc.steps, n = Math.min(rcN, steps.length);
    let h = "<thead><tr><th>#</th><th>Who</th><th>Step</th><th>Result</th><th>Database</th><th>Cache</th></tr></thead><tbody>";
    steps.forEach((st, i) => {
      if (i >= n) { h += '<tr class="cs-hidden"><td class="num">' + (i + 1) + '</td><td colspan="5" class="ap-sub">&hellip;</td></tr>'; return; }
      const stale = st.cache !== "None" && st.cache !== null && st.cache !== st.db;
      h += "<tr" + (i === n - 1 ? ' class="cs-cur"' : "") + '><td class="num">' + (i + 1) + "</td><td><b>" + esc(st.who) + "</b></td><td>" + esc(st.step) + "</td><td><code>" + esc(st.result) + "</code></td><td class=\"num\">" + esc(st.db) +
        '</td><td class="num' + (stale ? " cs-stale" : "") + '">' + (st.cache === null || st.cache === "None" ? "(none)" : esc(st.cache)) + "</td></tr>";
    });
    $("#rcT").innerHTML = h + "</tbody>";
    const last = steps[steps.length - 1], done = n >= steps.length;
    const stale = last.cache && last.cache !== last.db;
    $("#rcWhy").textContent = done ? (stale ? "Stale: " : "Consistent: ") + RC_N[sc.name][1] : "Step " + n + " of " + steps.length + ". Press Next step, or Show all.";
    $("#rcNext").disabled = done;
  }

  /* ---------------------------------------------------------------- sr: stale keys under load */
const SR = {"p0":{"set-after-write":[{"stale":1,"misses":106,"updates":4252,"refused":0},{"stale":1,"misses":113,"updates":3543,"refused":0},{"stale":0,"misses":104,"updates":3988,"refused":0}],"delete-then-update":[{"stale":32,"misses":4935,"updates":3716,"refused":0},{"stale":33,"misses":4818,"updates":3609,"refused":0},{"stale":34,"misses":5742,"updates":4326,"refused":0}],"delete-before-commit":[{"stale":6,"misses":5351,"updates":4022,"refused":0},{"stale":4,"misses":4825,"updates":3654,"refused":0},{"stale":2,"misses":4987,"updates":3707,"refused":0}],"update-then-delete":[{"stale":0,"misses":5054,"updates":3825,"refused":0},{"stale":0,"misses":4672,"updates":3497,"refused":0},{"stale":0,"misses":4652,"updates":3476,"refused":0}],"double-delete":[{"stale":0,"misses":8455,"updates":3584,"refused":0},{"stale":0,"misses":8627,"updates":3671,"refused":0},{"stale":0,"misses":8249,"updates":3509,"refused":0}],"update-then-delete-lease":[{"stale":0,"misses":5690,"updates":3947,"refused":67},{"stale":0,"misses":5746,"updates":4017,"refused":70},{"stale":0,"misses":5256,"updates":3639,"refused":63}]},"p5":{"delete-then-update":[{"stale":31,"misses":5894,"updates":3958,"refused":0},{"stale":36,"misses":6092,"updates":4130,"refused":0},{"stale":30,"misses":5883,"updates":3975,"refused":0}],"update-then-delete":[{"stale":1,"misses":6382,"updates":4304,"refused":0},{"stale":2,"misses":5777,"updates":3904,"refused":0},{"stale":0,"misses":7091,"updates":4764,"refused":0}],"double-delete":[{"stale":0,"misses":10718,"updates":4480,"refused":0},{"stale":0,"misses":10188,"updates":4164,"refused":0},{"stale":0,"misses":10081,"updates":4235,"refused":0}],"update-then-delete-lease":[{"stale":0,"misses":6409,"updates":4016,"refused":120},{"stale":0,"misses":6664,"updates":4189,"refused":155},{"stale":0,"misses":6348,"updates":4000,"refused":128}]}};
  const SR_N = { "delete-then-update": "Delete, update, commit", "delete-before-commit": "Update, delete, commit", "set-after-write": "Update, commit, SET new value", "update-then-delete": "Update, commit, delete", "double-delete": "Delete, update, commit, delete again after 0.5 s", "update-then-delete-lease": "Update, commit, delete key and lease" };
  let srP = 0;
  function renderSr() {
    const D = SR[srP ? "p5" : "p0"];
    const order = ["delete-then-update", "delete-before-commit", "set-after-write", "update-then-delete", "double-delete", "update-then-delete-lease"].filter(k => D[k]);
    $("#srRows").innerHTML = order.map(k => {
      const rs = D[k], mx = Math.max(...rs.map(r => r.stale)), m0 = Math.min(...rs.map(r => r.misses)), m1 = Math.max(...rs.map(r => r.misses));
      let sub = "runs: " + rs.map(r => r.stale).join(", ") + " stale; " + nf(m0) + " to " + nf(m1) + " misses";
      if (k === "update-then-delete-lease") sub += "; " + rs.map(r => r.refused).join(", ") + " stale fills refused";
      return row(esc(SR_N[k]), sub, mx, nf(mx), mx >= 10 ? "cs-badrow" : (mx > 0 ? "" : "cs-goodrow"), "stale keys, worst run");
    }).join("");
    $("#srWhy").textContent = srP ? "With readers that stall 5 ms between reading the database and filling the cache, update-then-delete is no longer clean: 1, 2 and 0 stale keys. The second delete 0.5 s later and the lease still left none. (The two delete-inside-transaction and set-after-write paths were run without the pause only.)"
      : "Without a pause: deleting first left 30 to 36 of 100 keys stale in every run, deleting inside the transaction 2 to 6, setting the new value after the commit 0 to 1 (two writers finishing out of order). Update-then-delete, the double delete and the lease left none. The double delete paid with 8,249 to 8,627 misses against 4,652 to 5,054 for a single delete.";
  }

  /* ---------------------------------------------------------------- practice */
  const CARDS = [
    ["Two reasons to cache, and how they differ", "Latency for expensive work (a 150 ms aggregate becomes a 0.13 ms GET) or database capacity (a 95% hit ratio sends 5% of reads to the database). For a primary-key lookup the latency gain is tiny: 0.13 vs 0.15 ms recorded."],
    ["Cache-aside in one breath", "Read the cache; on a miss read the database and SET with a TTL. On a write, update the database, commit, then DEL the key. The application owns the logic; Redis never talks to the database."],
    ["Read-through vs cache-aside?", "Same reads, but a cache layer (loading cache, Hibernate L2, DAX) loads the miss itself. The app talks only to the cache, and the layer is the natural place to collapse concurrent misses."],
    ["Write-through vs write-behind?", "Write-through: the cache layer writes the DB and the cache before acknowledging (slower writes, fresh reads). Write-behind: acknowledge after writing the cache, flush to the DB later in batches (cheap writes, loss window)."],
    ["What did write-behind save and lose?", "12 UPDATE statements in 10 s instead of one per increment. Killed 0.8 s after a flush with persistence off: 4,100 acknowledged increments lost. With AOF everysec all came back after a process crash."],
    ["How do keys expire in Redis?", "Passively when a command touches an expired key, and actively: a cycle samples 20 keys with a TTL per loop, repeats while over ~10% were expired, and may use up to 25 ms per 100 ms (hz 10)."],
    ["What did 1M keys expiring at once cost?", "Cleared in about 3 s on Redis 8.12 and 2 s on Valkey 9.2 with nobody reading them; another client's slowest GET rose from 3-5 ms to 26-28 ms, the expiry cycle's 25 ms budget."],
    ["Which writes drop a TTL?", "A plain SET (use EX/PX again or KEEPTTL). INCR, HSET, LPUSH and other in-place changes keep it. TTL -1 = no expiry, -2 = no key."],
    ["How does Redis approximate LRU?", "A 24-bit access clock per key; to evict, sample maxmemory-samples keys (5) into a 16-entry pool and evict the oldest. Recorded: 76.5% hit ratio vs 76.7% for an exact LRU at 10% size."],
    ["How does the LFU counter work?", "8-bit logarithmic (Morris) counter plus a 16-bit decay time in the same 24 bits. New keys start at 5; recorded OBJECT FREQ 8 to 10 after 100 reads, 48 to 60 after 10,000, 255 after a million. Decays one point per lfu-decay-time minute."],
    ["LRU or LFU for a cache?", "LFU for stable skewed popularity (68% vs 60% at 2% size) and scan resistance (79% vs 66% after a batch scan); LRU when popularity shifts (LFU fell to 69% after a shift)."],
    ["Danger of volatile-lru?", "Only keys with a TTL can be evicted. If keys without a TTL fill memory it behaves like noeviction: 1.7 million writes failed with OOM in the 2% run."],
    ["What is a cache stampede?", "A hot, expensive key expires and every concurrent reader recomputes it. Recorded: 200 queries per expiry taking 0.4 to 2.9 s each, clients waiting up to 2.9 s."],
    ["Stampede defences, ranked by what they did", "Stale-while-revalidate: 1 query, slowest request 10-13 ms. Lock and wait: 1 query, 167-189 ms. Singleflight: 1 query per process. XFetch: usually 1-2, but one run ran away to 1,055."],
    ["How do you release a lock safely?", "Only if the token is yours: DELEX key IFEQ token (Redis 8.4+), DELIFEQ key token (Valkey 9.0+), or a compare-and-delete Lua script. The lock needs a TTL longer than the computation."],
    ["What is a cache avalanche and its fix?", "Many keys miss at once (same TTL, restart, flush). Recorded: misses jumped to ~1,500/s and p99 to 0.23-1.2 s; jittering TTLs to 15-25 s kept the peak at ~700/s and p99 under 60 ms."],
    ["Negative caching vs Bloom filter?", "Negative caching helps when missing ids repeat (1,000 queries for 1,000 ids); a Bloom filter stops ids that never repeat (246 of 50,000 got through at 0.5% false positives, 1.38 MB for 1M ids). Use both."],
    ["Update DB then delete cache, or the reverse?", "Update, commit, then delete. Delete-first left 30-36 of 100 keys stale under load; delete-after-commit left none, except when a reader paused between read and fill (0-2). Leases or a delayed second delete close that gap; a TTL bounds everything."] ];
  const QS = [
    { id: "cs-q1", type: "single", diff: 2, stem: "<p>A service reads users by primary key from PostgreSQL. The database has plenty of spare CPU. A colleague proposes a Redis cache-aside layer to cut latency. What did the recordings in this lesson suggest?</p>",
      options: [["Latency barely changes: a primary-key lookup took 0.15 ms against 0.13 ms for a Redis GET, so the cache mostly adds invalidation work", "Correct. Caching pays for expensive queries or when the database is the bottleneck; here neither is true."],
        ["Latency drops about tenfold, because Redis is in memory", "Wrong: PostgreSQL served the lookup from memory too. Recorded medians: 0.15 ms vs 0.13 ms."],
        ["Latency gets worse, because every request makes two network calls", "Wrong: a hit is one call. Only misses make two (plus a SET)."],
        ["It depends only on the TTL", "Wrong: the TTL decides staleness and hit ratio, not what a hit saves."]], correct: [0],
      explain: "<p>With one client and warm caches, a Redis GET took 0.12 to 0.13 ms and the PostgreSQL lookup 0.15 to 0.16 ms. The category query took about 150 ms; that is the kind of read a cache transforms.</p>" },
    { id: "cs-q2", type: "single", diff: 2, stem: "<p>A cache-aside cache holds the result of a 150 ms query, read 1,000 times a second. What does raising the hit ratio from 90% to 99% do to the database?</p>",
      options: [["Cuts its read load by about 9%", "Wrong: misses fall from 10% to 1%, a tenfold cut, not 9%."],
        ["Nothing noticeable, since 90% is already high", "Wrong: at 90% the database must do 15 s of query work per second, at 99% 1.5 s."],
        ["Cuts the query work it must do from about 15 s to 1.5 s per second", "Correct. Load is proportional to the miss ratio: 100 vs 10 queries a second, times 150 ms."],
        ["Doubles it, because more keys are cached", "Wrong: a higher hit ratio means fewer queries."]], correct: [2],
      explain: "<p>Database load = miss ratio &times; request rate &times; query time. The last few percent of hit ratio are where the database survives or doesn't.</p>" },
    { id: "cs-q3", type: "single", diff: 1, stem: "<p>A key was set with <code>SET product:42 v1 EX 300</code>. Later the code runs <code>SET product:42 v2</code>. What does <code>TTL product:42</code> return?</p>",
      options: [["About 300", "Wrong: that would need KEEPTTL or a new EX."],
        ["-2", "Wrong: -2 means the key doesn't exist; it does."],
        ["-1", "Correct. A plain SET replaces the value and removes the expiry: the key now lives forever."],
        ["0", "Wrong: TTL never returns 0 for a live key without an expiry."]], correct: [2],
      explain: "<p>Pass the TTL on every SET (or use <code>KEEPTTL</code>). <code>INCR</code>, <code>HSET</code> and other in-place changes keep the TTL; a whole-value <code>SET</code> doesn't.</p>" },
    { id: "cs-q4", type: "single", diff: 3, stem: "<p>One million keys expire at the same millisecond on a Redis server nobody else is touching. What happens?</p>",
      options: [["They stay in memory until a client reads them", "Wrong: active expiry removed them without any client: about 3 s on Redis 8.12."],
        ["They are removed instantly in one step", "Wrong: active expiry samples keys in cycles with a time budget; it took about 3 s."],
        ["The server blocks until all of them are deleted", "Wrong: each cycle stops at its budget, so other commands keep running in between."],
        ["A background cycle deletes them over a few seconds, and other clients see waits of up to about 25 ms while it runs", "Correct. Recorded: cleared in about 3 s, another client's slowest GET 26 to 28 ms, against 3 to 5 ms before."]], correct: [3],
      explain: "<p>The slow expiry cycle runs <code>hz</code> times a second (10) and may use 25% of each period: 25 ms during which no command runs. Spreading expiry times spreads that cost.</p>" },
    { id: "cs-q5", type: "single", diff: 2, stem: "<p>A cache uses <code>allkeys-lru</code>. A nightly report reads 300,000 cold keys once each through the cache. What did the recording show for the next 200,000 requests?</p>",
      options: [["No change: LRU ignores keys read once", "Wrong: LRU treats every read as recent use."],
        ["Hit ratio fell from 76% to 66%: the scanned keys pushed out popular ones", "Correct. An exact LRU fell the same way; allkeys-lfu stayed at 79%."],
        ["Hit ratio rose, because more keys were cached", "Wrong: memory is fixed; scanned keys replace hot ones."],
        ["Writes failed with OOM", "Wrong: allkeys-lru evicts instead of failing."]], correct: [1],
      explain: "<p>This is scan pollution. LFU gives a key read once a low counter, so it is evicted before popular keys. LFU's weakness is the opposite case: when popularity changes, old favourites keep high counters (69% vs 73% for LRU right after a shift).</p>" },
    { id: "cs-q6", type: "multi", diff: 3, stem: "<p>A Redis instance mixes cache keys (with a TTL) and session data without a TTL, with <code>maxmemory-policy volatile-lru</code>. Which statements are true? Choose two.</p>",
      options: [["Only keys with a TTL are candidates for eviction", "Correct. That's what volatile means."],
        ["When memory is full, Redis evicts sessions if no cache key is left", "Wrong: keys without a TTL are never evicted under volatile-*."],
        ["If the keys without a TTL fill memory, writes start failing with OOM", "Correct. With nothing evictable, volatile-* behaves like noeviction: 1.7 million writes failed in the 2% run."],
        ["volatile-lru gives a higher hit ratio than allkeys-lru for the cache keys", "Wrong: recorded 41.8% vs 60.2% at 2% size, because half the memory was pinned by keys that couldn't go."]], correct: [0, 2],
      explain: "<p>Keep persistent data and cache data in separate instances, or make sure every key in a cache has a TTL (<code>INFO keyspace</code>: <code>expires</code> close to <code>keys</code>).</p>" },
    { id: "cs-q7", type: "single", diff: 2, stem: "<p>200 clients read one key holding a 150 ms query result. It expires. Which defence kept clients from waiting for the database at all in the recordings?</p>",
      options: [["A lock: the first client recomputes, the others poll", "Wrong: one query, but the others waited for it: slowest request 167 to 189 ms."],
        ["Probabilistic early refresh (XFetch)", "Wrong: the client that recomputes waits, and one run ran away to 1,055 queries."],
        ["In-process request collapsing (singleflight)", "Wrong: waiting clients still wait for their process's query, and every process runs one."],
        ["Stale-while-revalidate: return the old value and refresh in the background under a lock", "Correct. One query per refresh, slowest request 10 to 13 ms."]], correct: [3],
      explain: "<p>Stale-while-revalidate trades freshness for latency: readers may get a value one refresh old. It still needs the lock for the very first fill.</p>" },
    { id: "cs-q8", type: "single", diff: 2, stem: "<p>A deploy warms 8,000 keys in one go, all with <code>EX 20</code>. Traffic is 1,500 reads a second spread over the keys. What happens 20 s later, and what is the fix?</p>",
      options: [["Nothing, because keys expire lazily", "Wrong: they also expire actively, and every read of an expired key is a miss."],
        ["Every read misses at once (~1,500 queries a second, p99 up to 1.2 s); add random jitter to each TTL", "Correct. With TTLs of 15 to 25 s the peak was about 700 a second and p99 stayed under 60 ms."],
        ["Redis runs out of memory; set maxmemory", "Wrong: expiry frees memory."],
        ["A stampede on one key; add a lock", "Wrong: many keys missing together is an avalanche. A per-key lock doesn't help: each key gets its own query anyway."]], correct: [1],
      explain: "<p>Jitter the TTL on the warm-up and on every refill, so keys set together don't expire together.</p>" },
    { id: "cs-q9", type: "single", diff: 2, stem: "<p>A scraper requests random product ids that don't exist, each id once. Which defence protects the database?</p>",
      options: [["Negative caching with a 60 s TTL", "Wrong: each id is asked once, so each still misses: 49,986 queries for 49,986 ids, plus 4 MB of tombstones."],
        ["A longer TTL on real products", "Wrong: the ids don't exist, so there is nothing to cache."],
        ["A Bloom filter of existing ids, checked before the cache", "Correct. Recorded: 246 of 50,000 requests got through (0.5% false positives), 1.38 MB for a million ids."],
        ["allkeys-lfu", "Wrong: eviction policy doesn't matter for keys that are never cached."]], correct: [2],
      explain: "<p>A Bloom filter never says \"absent\" for an id it holds, so real products are never hidden. Keep it updated on inserts, and add a short negative TTL for the false positives that repeat.</p>" },
    { id: "cs-q10", type: "single", diff: 3, stem: "<p>The write path is: update the row, commit, then delete the cache key. Which interleaving can still leave an old value in the cache?</p>",
      options: [["A reader misses after the delete and reads the database", "Wrong: after the commit it can only read the new value."],
        ["A reader misses and reads the old row before the commit, pauses, then sets it after the writer's delete", "Correct. Rare (0 to 2 of 100 keys with 5 ms reader pauses, none without), and closed by a lease, a delayed second delete, or bounded by the TTL."],
        ["Two readers fill the same key at once", "Wrong: both read the same committed value."],
        ["The writer's delete finds no key", "Wrong: that alone is harmless; it's only a problem when a stale fill follows it."]], correct: [1],
      explain: "<p>Delete-first is far worse: the window is the whole write transaction (30 to 36 of 100 keys stale under load). Deleting after the commit leaves only the paused-reader window and the failed-delete case.</p>" } ];
  const OES = [
    { id: "cs-oe1", code: "D", label: "Design / debugging", diff: 2, prompt: "How do you prevent a cache stampede?",
      model: "<p><b>Middle:</b> A stampede is when a popular key expires and many requests miss at once and all query the database. Make sure only one request recomputes it: the first takes a lock in Redis with SET key NX PX and refills the cache; the others wait briefly and read the cache again. Also refresh hot keys before they expire.</p><p><b>Senior:</b> Recorded with 200 clients on one key holding a 150 ms query: no defence ran 200 queries per expiry, each taking 0.4 to 2.9 s because they fought for the CPU, and clients waited up to 2.9 s. A lock cut it to one query and a worst wait of about 180 ms. Stale-while-revalidate (a soft expiry inside the value, a longer key TTL, one background refresh under the lock) removed the wait entirely: the slowest request was 10 to 13 ms. In-process singleflight is free of Redis round trips but runs one query per process. Probabilistic early refresh (XFetch) needs no coordination, but its recompute time is measured under load, and in one run that fed back into constant recomputation (1,055 queries), so cap it and combine it with the lock. Lock details: a TTL longer than the computation, a token checked on release (DELEX IFEQ, DELIFEQ or Lua), a bounded wait, and a recheck after acquiring. Facebook's memcache leases do the same at scale: one token per key per 10 s, peak DB queries 17K/s to 1.3K/s.</p>",
      must: ["One recompute per key (lock / lease / singleflight)", "Others wait or get stale data"], nice: ["Refresh before expiry"], senior: ["Recorded effect of each defence, stale-while-revalidate, XFetch's feedback loop, safe lock release, leases"],
      flags: ["\"Just make the TTL longer\"", "A lock without a TTL or without an owner token"], follow: ["What happens if the lock holder crashes?", "How is a stampede different from an avalanche?"] },
    { id: "cs-oe2", code: "W", label: "Why / mechanism", diff: 2, prompt: "Update the database then delete the cache, or the other way round, and why?",
      model: "<p><b>Middle:</b> Update the database first, commit, then delete the cache key. If you delete first, a reader can miss between the delete and the commit, read the old row and put it back, and the cache stays wrong until the TTL. Delete rather than update the cache, because two writers could set values in the wrong order, and a delete is idempotent.</p><p><b>Senior:</b> Recorded under load (4 writers, 16 readers, 100 rows, 20 s): delete-first left 30 to 36 of 100 keys stale; deleting inside the transaction (before COMMIT) 2 to 6, because other sessions still read the old row; delete after commit left none. One race remains: a reader that reads the old row before the commit and sets it after the delete, which needs a pause at the wrong moment (0 to 2 stale keys once readers paused 5 ms). Also, the delete can fail after the commit. Fixes: always a TTL as the bound; leases (token on miss, conditional fill, writer deletes key and lease), which refused 63 to 155 stale fills per run; a delayed second delete (none stale, but about 70% more misses); versioned values; and invalidation from the commit log (Debezium, binlog) so deletes are retried and in commit order. For data that must never be stale, read the database.</p>",
      must: ["Update, commit, then delete", "Why delete-first fails"], nice: ["Delete, not set"], senior: ["Delete inside the transaction, the paused-reader race, failed delete, leases/double delete/CDC, numbers"],
      flags: ["\"Use a distributed transaction across Redis and the database\"", "\"Order doesn't matter, the TTL fixes it\""], follow: ["How would you make invalidation survive a crash after commit?", "What if two services update the same row?"] },
    { id: "cs-oe3", code: "C", label: "Comparison", diff: 1, prompt: "Cache-aside, read-through, write-through, write-behind: when would you use each?",
      model: "<p><b>Middle:</b> Cache-aside is the default: the application reads the cache, loads from the database on a miss and invalidates on writes. Read-through moves that loading into a cache library or service. Write-through writes the database and cache together so reads after a write are fresh. Write-behind writes the cache and flushes to the database later: fast writes, but you can lose data.</p><p><b>Senior:</b> Cache-aside is what Redis does, because Redis never calls your database; it survives a cache outage (reads get slower, not wrong) and caches only what's read. Read-through is cache-aside centralised, the natural place for miss collapsing (Caffeine loading caches, Hibernate L2, DAX for DynamoDB). Write-through is worth it for hot data read right after writes, but caches cold data and slows writes; without a component owning both writes it degenerates into the set-after-write race. Write-behind fits counters and metrics: recorded 12 statements in 10 s instead of one per increment, but 4,100 acknowledged increments lost when Redis without persistence was killed 0.8 s after a flush (with AOF everysec, a process crash lost nothing; a machine crash can lose a second). It also needs idempotent flushes, or a crashed flusher double-applies a batch.</p>",
      must: ["Who loads on a miss, what a write does", "Write-behind's loss window"], nice: ["Cache-aside as default"], senior: ["Recorded write-behind numbers, idempotent flush, write-through race without an owner, read-through as miss-collapsing point"],
      flags: ["\"Write-behind for orders and payments\"", "\"Redis does read-through for you\""], follow: ["How would you make write-behind flushes idempotent?", "What happens to each pattern when Redis is down?"] },
    { id: "cs-oe4", code: "W", label: "Why / mechanism", diff: 2, prompt: "Your Redis cache is full. What happens, and which eviction policy would you choose?",
      model: "<p><b>Middle:</b> With maxmemory set, Redis evicts keys by maxmemory-policy before commands that add data. The default, noeviction, rejects writes with an OOM error, which is wrong for a cache. For a cache use allkeys-lru or allkeys-lfu; volatile-* only evicts keys with a TTL.</p><p><b>Senior:</b> LRU is approximated: a 24-bit access clock per key, 5 sampled keys and a 16-entry pool; at 10% size it scored 76.5% vs 76.7% for an exact LRU. LFU uses a logarithmic counter in the same bits (new keys at 5, 8 to 10 after 100 reads, 255 after a million) that decays per minute. On a stable skewed workload LFU wins (68% vs 60% at 2%) and resists scans (79% vs 66% after a batch job read 300,000 cold keys); after a popularity shift LFU lags (69% vs 73%). volatile-lru with keys lacking a TTL turned into noeviction: 1.7 million failed writes. allkeys-lrm (Redis 8.6+) refreshes only on writes, so for a read cache it acts like oldest-fill-first. Leave headroom: replication and persistence buffers aren't counted, Lua scripts are checked only at start (a script took a 20 MB instance to 50 MB), and forks need memory. Watch evicted_keys and the hit ratio together.</p>",
      must: ["noeviction rejects writes", "allkeys-lru/lfu for caches, volatile-* caveat"], nice: ["LRU vs LFU trade-off"], senior: ["Sampling and the LFU counter, measured hit ratios, scan pollution vs popularity shift, LRM, headroom"],
      flags: ["\"Redis deletes the oldest key exactly\"", "\"Redis uses swap when memory is full\""], follow: ["How do you tell the cache is too small?", "Why might a script exceed maxmemory?"] },
    { id: "cs-oe5", code: "D", label: "Design / debugging", diff: 3, prompt: "Every few minutes your database CPU spikes and p99 latency rises for a few seconds. Redis looks healthy. How do you find and fix the cause?",
      model: "<p><b>Middle:</b> Probably the cache: something makes many reads miss at once. Check whether keys are set with the same TTL (a warm-up job, a batch refresh) so they expire together, or whether one hot, expensive key expires and many requests rebuild it. Add jitter to TTLs and a lock for expensive keys.</p><p><b>Senior:</b> Correlate the spikes with cache misses (keyspace_misses per second, per prefix from the application), with the database's top queries during the spike (pg_stat_statements, the slow log), and with expirations (expired_keys rate). Many different keys missing together is an avalanche: recorded with 8,000 keys and one TTL, misses jumped to about 1,500 a second and p99 to 0.23 to 1.2 s; TTLs jittered to 15 to 25 s halved the peak and kept p99 under 60 ms. One query repeated many times is a stampede: collapse misses (lock, lease, singleflight) or serve stale while refreshing. Many queries returning no rows is penetration: negative caching or a Bloom filter. Also check for cache restarts or failovers to empty replicas, evictions (evicted_keys) that make hot keys miss, and Redis latency spikes of about 25 ms from mass expiry. Then protect the database regardless: bounded pools, timeouts, load shedding.</p>",
      must: ["Misses at the same time as the spike", "TTL jitter / single recompute"], nice: ["Separate avalanche, stampede, penetration"], senior: ["Which metrics to correlate, recorded effects, restarts and eviction, protecting the database"],
      flags: ["\"Scale up the database\" without finding the miss pattern", "\"Remove TTLs\""], follow: ["How would you warm a cache before a deploy?", "What would you alert on?"] } ];
  const WRONG = [
    ["Redis is in memory, so caching always makes reads much faster.", "For a primary-key lookup PostgreSQL took 0.15 ms against 0.13 ms for a GET. Caching pays for expensive queries and database load, not for cheap lookups."],
    ["Just set a TTL and you're done.", "A TTL bounds staleness; it doesn't stop a stampede on a hot key, an avalanche of keys set together, or misses for ids that don't exist."],
    ["Delete the cache first, then update the database, so nobody reads old data.", "A reader refills the old value between the delete and the commit: 30 to 36 of 100 keys stale in every run."],
    ["Update the database and set the cache to the new value.", "Two writers can set in the opposite order to their commits. Delete instead: deletes are idempotent."],
    ["Update-then-delete is always consistent.", "A reader that read before the commit and fills after the delete leaves an old value. Rare, but it happened once readers paused 5 ms; leases close it, the TTL bounds it."],
    ["Expired keys stay in memory until someone reads them.", "Active expiry removed a million unread keys in about 3 s, at the cost of 25 ms pauses while it ran."],
    ["volatile-lru is safer because it only evicts cache keys.", "If keys without a TTL fill memory, nothing is evictable and writes fail: 1.7 million OOM errors in the 2% run."],
    ["LFU is always better than LRU.", "It won on a stable workload and after a scan, but after a popularity shift it fell to 69% while LRU stayed at 73%."],
    ["Negative caching stops penetration.", "Only for ids that repeat. Against a scraper it stored 50,000 tombstones and saved nothing; a Bloom filter let 0.5% through." ] ];

  Course.lesson({
    id: "m05-l02",
    setup() {
      fillSelect($("#hrQ"), HR_Q, r => r.n, hrQ, v => { hrQ = v; renderHr(); });
      const h = $("#hrH"); h.value = String(hrH); h.addEventListener("input", () => { hrH = +h.value; renderHr(); });
      const r = $("#hrR"); r.value = String(hrR); r.addEventListener("input", () => { hrR = +r.value; renderHr(); });
      renderHr();
      segInit("exC", exC, v => { exC = v; renderEx(); }); renderEx();
      segInit("evW", evW, v => { evW = v; renderEv(); });
      segInit("evS", evS, v => { evS = v; renderEv(); });
      segInit("evE", evE, v => { evE = v; renderEv(); }); renderEv();
      segInit("stS", stS, v => { stS = v; stRuns(); renderSt(); }); stRuns(); renderSt();
      segInit("avM", avM, v => { avM = v; renderAv(); });
      segInit("avR", avR, v => { avR = v; renderAv(); });
      segInit("avY", avY, v => { avY = v; renderAv(); }); renderAv();
      segInit("pnT", pnT, v => { pnT = v; renderPn(); }); renderPn();
      fillSelect($("#rcS"), RC_ORDER, k => RC_N[k][0], rcS, v => { rcS = v; rcN = 0; renderRc(); });
      $("#rcNext").addEventListener("click", () => { rcN++; renderRc(); });
      $("#rcAll").addEventListener("click", () => { rcN = 99; renderRc(); });
      $("#rcReset").addEventListener("click", () => { rcN = 0; renderRc(); });
      renderRc();
      segInit("srP", srP, v => { srP = v; renderSr(); }); renderSr();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
