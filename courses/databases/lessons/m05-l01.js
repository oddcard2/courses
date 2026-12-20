/* Lesson V.1 (m05-l01): Redis architecture and data structures.
 * Widgets: where a request's time goes (ft), one slow command everyone waits (bl), encoding explorer (en),
 * what a command costs as the key grows (cx), pick a structure (pk), one million users in eight layouts (mm), SCAN on 100,000 keys (sc).
 * Recorded on 2026-12-20 with Redis 8.12.2 (docker redis:8.12.2) and Valkey 9.2.2 (docker valkey/valkey:9.2.2), default settings,
 * one 4 vCPU VM with 16 GB of memory; clients on the same VM (redis-py 6.4, redis-benchmark 8.12.2).
 * ft: redis-benchmark -c 50 --threads 2 -t set,get -r 100000 -d 64, -P 1 (1M requests) and -P 16 (6M), io-threads 1 and 4, two runs.
 *     CPU: 2,000,000 GET product:42, change in used_cpu_user+used_cpu_sys, command time from INFO commandstats.
 * bl: SLOWLOG duration (threshold 200 us) and the longest round trip of a GET loop (1 ms pause) on a second connection.
 * en: OBJECT ENCODING and MEMORY USAGE key SAMPLES 0. cx: usec_per_call from INFO commandstats after CONFIG RESETSTAT.
 * mm: change in used_memory after FLUSHALL SYNC and loading 1,000,000 users. sc: full SCAN iterations from redis-py.
 * pk: reasoning aid; the sizes it quotes come from the en and mm recordings. */
(function () {
  const { $, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function fillSelect(sel, items, label, cur, on) {
    sel.innerHTML = items.map((r, i) => '<option value="' + i + '">' + esc(label(r)) + "</option>").join("");
    sel.value = String(cur);
    sel.addEventListener("change", () => on(+sel.value));
  }
  function bytes(b) {
    if (b >= 1048576) return (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + " MB";
    if (b >= 1024) return (b / 1024).toFixed(1) + " KB";
    return nf(b) + " B";
  }
  function row(name, sub, pct, num, cls, numSub) {
    return '<div class="ap-row' + (cls ? " " + cls : "") + '"><span class="ap-name"><b>' + name + "</b>" + (sub ? '<span class="ap-sub">' + sub + "</span>" : "") +
      '</span><span class="ap-bar"><i style="width:' + Math.max(0.8, Math.min(100, pct)).toFixed(1) + '%"></i></span><span class="ap-num">' + num + (numSub ? '<span class="ap-sub">' + numSub + "</span>" : "") + "</span></div>";
  }

  /* ---------------------------------------------------------------- ft: where a request's time goes */
  const FT = [
    { n: "No pipelining, io-threads 1", s: "the default", get: [148126, 148126], set: [133298, 148104] },
    { n: "No pipelining, io-threads 4", s: "three extra I/O threads", get: [137552, 133280], set: [124844, 128833] },
    { n: "Pipelining 16, io-threads 1", s: "-P 16", get: [922226, 1089918], set: [999334, 1042934] },
    { n: "Pipelining 16, io-threads 4", s: "-P 16 and I/O threads", get: [1410437, 1262095], set: [1198801, 1198083] } ];
  const FT_CPU = [
    { n: "No pipelining", s: "2,000,000 GETs: 12.97 s of server CPU", tot: 6.49, cmd: 0.13 },
    { n: "Pipelining 16", s: "2,000,000 GETs: 1.55 s of server CPU", tot: 0.77, cmd: 0.09 } ];
  let ftM = 0;
  function renderFt() {
    if (ftM === 0) {
      const max = 1500000;
      $("#ftRows").innerHTML = FT.map(r => {
        const g = (r.get[0] + r.get[1]) / 2, s = (r.set[0] + r.set[1]) / 2;
        return row(esc(r.n), "GET " + nf(Math.min(...r.get)) + " to " + nf(Math.max(...r.get)) + " a second; SET " + nf(Math.min(...r.set)) + " to " + nf(Math.max(...r.set)), g / max * 100, nf(g), r.n.indexOf("Pipelining") === 0 ? "rd-goodrow" : "", "GET, mean of 2 runs");
      }).join("");
      $("#ftWhy").textContent = "Without pipelining each of the 50 clients sends one request and waits for its reply, so throughput is capped by round trips: about 140,000 a second, and I/O threads can't help because the server isn't the bottleneck yet (the benchmark shared the same 4 vCPUs). With 16 requests per round trip the server reads, parses and answers in batches: about seven times the throughput. Only then do I/O threads add something here (about 20 to 30% more), by taking the socket reads and writes off the main thread.";
    } else {
      const max = 6.49;
      $("#ftRows").innerHTML = FT_CPU.map(r => {
        const a = (r.tot - r.cmd) / max * 100, b = r.cmd / max * 100;
        return '<div class="ap-row"><span class="ap-name"><b>' + esc(r.n) + '</b><span class="ap-sub">' + esc(r.s) + '</span></span><span class="ap-bar rd-stack"><i class="rd-net" style="width:' + a.toFixed(1) + '%"></i><i class="rd-cmd" style="width:' + Math.max(0.8, b).toFixed(1) + '%"></i></span><span class="ap-num">' + r.tot.toFixed(2) + ' &micro;s<span class="ap-sub">command ' + r.cmd.toFixed(2) + " &micro;s (" + Math.round(r.cmd / r.tot * 100) + "%)</span></span></div>";
      }).join("") + '<p class="ap-sub rd-legend"><i class="rd-net"></i> reading, parsing, event loop, writing the reply &nbsp; <i class="rd-cmd"></i> executing GET</p>';
      $("#ftWhy").textContent = "Server CPU per request: the whole bar is what the main thread spent, the dark end is the command. Unpipelined, the server spent 6.5 microseconds per request and 0.13 of them on GET itself: 98% went to system calls and the event loop. Pipelining shares one read and one write among 16 requests, so CPU per request fell to 0.77 microseconds while the command cost the same. This is why \"single-threaded\" isn't the limit people expect: the command is rarely what fills the thread.";
    }
  }

  /* ---------------------------------------------------------------- bl: one slow command, everyone waits */
  const BL = [
{
"n": "KEYS * on 1,000,000 keys",
"cmd": "KEYS *",
"r": [
[
177.0,
176.7,
766.8
],
[
170.9,
175.0,
659.8
],
[
163.0,
163.0,
800.8
]
],
"k": [
[
86.1,
85.6,
714.8
],
[
91.7,
91.8,
719.8
]
],
"why": "Walks every key in the database and returns all of them: 163 to 177 ms on Redis, 86 to 92 ms on Valkey, and the other client waited exactly that long. The time grows with the number of keys, so a KEYS that was harmless in testing becomes an outage as the data grows."
},
{
"n": "SMEMBERS of a 1,000,000-member set",
"cmd": "SMEMBERS big",
"r": [
[
126.4,
131.4,
949.1
],
[
126.2,
126.7,
939.1
],
[
116.6,
116.4,
947.9
]
],
"k": [
[
84.5,
85.4,
942.7
],
[
80.8,
80.4,
920.5
]
],
"why": "Returns every member: 117 to 126 ms of the main thread on Redis, 81 to 85 ms on Valkey, with every other client waiting. The reading client then spent most of a second receiving and parsing a million strings, so the cost lands on the application too."
},
{
"n": "HGETALL of a 1,000,000-field hash",
"cmd": "HGETALL big",
"r": [
[
104.9,
104.8,
1559.4
],
[
143.9,
147.1,
1626.9
],
[
98.1,
98.9,
1527.3
]
],
"k": [
[
85.1,
84.6,
1536.1
],
[
100.8,
103.9,
1806.7
]
],
"why": "About 100 ms of the main thread (98 to 144 ms on Redis), all of it felt by the other client, and 1.5 to 1.8 s for the reading client to receive and parse two million strings. Page through it with HSCAN, or don't let a hash grow without bound."
},
{
"n": "ZRANGE 0 -1 of a 1,000,000-member sorted set",
"cmd": "ZRANGE big 0 -1",
"r": [
[
43.1,
42.8,
671.5
],
[
42.4,
42.3,
666.8
],
[
37.9,
37.4,
668.8
]
],
"k": [
[
75.0,
74.6,
719.7
],
[
69.6,
71.5,
699.6
]
],
"why": "Walking the ordered index is cheaper (38 to 43 ms on Redis 8.12, 70 to 75 ms on Valkey 9.2), but it still stops everyone. Page it with ZRANGE big 0 999, ZRANGE big 1000 1999 and so on."
},
{
"n": "LRANGE 0 -1 of a 1,000,000-item list",
"cmd": "LRANGE big 0 -1",
"r": [
[
35.1,
35.2,
673.9
],
[
34.3,
33.9,
668.8
],
[
41.6,
44.2,
848.7
]
],
"k": [
[
26.4,
25.9,
718.0
],
[
27.6,
27.4,
741.3
]
],
"why": "A quicklist is read in big contiguous chunks, so a million items took 34 to 42 ms on Redis and 26 to 28 ms on Valkey. Still linear, still on the main thread."
},
{
"n": "DEL of a 1,000,000-member set",
"cmd": "DEL big",
"r": [
[
93.9,
93.6,
94.7
],
[
99.0,
98.8,
99.8
],
[
98.0,
98.8,
98.9
]
],
"k": [
[
null,
3.3,
0.5
],
[
null,
3.7,
0.5
]
],
"why": "Redis 8.12 frees a million separately allocated members before DEL returns: 94 to 99 ms with everyone waiting. Valkey 9.2 ships with lazyfree-lazy-user-del yes, so the same DEL only unlinks the key and a background thread frees the memory: nothing reached the slow log."
},
{
"n": "DEL of a 1,000,000-field hash",
"cmd": "DEL big",
"r": [
[
114.7,
114.4,
115.5
],
[
114.6,
114.4,
115.6
],
[
119.8,
119.7,
120.7
]
],
"k": [
[
null,
3.2,
0.4
],
[
null,
4.0,
0.5
]
],
"why": "Same as the set: one allocation per field, 115 to 120 ms on Redis, background on Valkey."
},
{
"n": "DEL of a 1,000,000-member sorted set",
"cmd": "DEL big",
"r": [
[
2.9,
3.4,
3.3
],
[
2.8,
3.1,
3.4
],
[
2.9,
3.3,
3.5
]
],
"k": [
[
null,
3.4,
0.4
],
[
null,
4.3,
0.8
]
],
"why": "Only about 3 ms on Redis 8.12, because its B+ tree stores members in large shared nodes instead of one node per member: fewer allocations to free. The cost of DEL follows the number of allocations, not the number of elements."
},
{
"n": "DEL of a 1,000,000-item list",
"cmd": "DEL big",
"r": [
[
0.4,
3.0,
0.8
],
[
0.5,
3.6,
0.9
],
[
0.3,
3.1,
0.6
]
],
"k": [
[
null,
3.2,
0.6
],
[
null,
3.7,
0.5
]
],
"why": "Under 1 ms on Redis: a quicklist is a chain of 8 KB listpacks, so a million items are about 1,800 allocations."
},
{
"n": "UNLINK of a 1,000,000-member set",
"cmd": "UNLINK big",
"r": [
[
null,
3.4,
0.8
],
[
null,
3.4,
0.5
],
[
null,
4.1,
0.5
]
],
"k": [
[
null,
3.9,
0.5
],
[
null,
4.2,
0.6
]
],
"why": "UNLINK removes the key from the keyspace at once and hands the value to the bio_lazy_free thread. On both servers it returned in under a millisecond and nobody waited."
}
];
  let blC = 0, blE = 0;
  function renderBl() {
    const b = BL[blC], runs = blE ? b.k : b.r;
    $("#blSql").textContent = (blE ? "valkey-cli> " : "redis-cli> ") + b.cmd;
    const max = 200;
    $("#blRows").innerHTML = runs.map((r, i) => {
      const s = r[0] == null ? "under 0.2 ms" : r[0].toFixed(1) + " ms";
      const c = r[2] > 100 ? "; the reading client took " + (r[2] >= 1000 ? (r[2] / 1000).toFixed(1) + " s" : Math.round(r[2]) + " ms") : "";
      const bad = r[1] > 20;
      return row("Run " + (i + 1), "server time (SLOWLOG): " + s + c, r[1] / max * 100, r[1].toFixed(1) + " ms", bad ? "rd-badrow" : "rd-goodrow", "longest wait of the other client");
    }).join("");
    $("#blWhy").textContent = b.why;
  }

  /* ---------------------------------------------------------------- en: encoding explorer */
  const EN_R = {"list": {"10": [[1, "listpack", 39], [10, "listpack", 147], [100, "listpack", 1227], [128, "listpack", 1563], [129, "listpack", 1575], [512, "listpack", 6171], [513, "listpack", 6183], [1000, "quicklist", 12162], [10000, "quicklist", 120773], [100000, "quicklist", 1206977]], "64": [[1, "listpack", 94], [10, "listpack", 697], [100, "listpack", 6727], [128, "quicklist", 8738], [129, "quicklist", 8805], [512, "quicklist", 34607], [513, "quicklist", 34674], [1000, "quicklist", 67491], [10000, "quicklist", 673922], [100000, "quicklist", 6738608]], "65": [[1, "listpack", 95], [10, "listpack", 707], [100, "listpack", 6827], [128, "quicklist", 8866], [129, "quicklist", 8934], [512, "quicklist", 35119], [513, "quicklist", 35187], [1000, "quicklist", 68491], [10000, "quicklist", 684016], [100000, "quicklist", 6839266]]}, "hash": {"10": [[1, "listpack", 43], [10, "listpack", 187], [100, "listpack", 1717], [128, "listpack", 2221], [129, "listpack", 2239], [512, "listpack", 9133], [513, "hashtable", 26626], [1000, "hashtable", 44158], [10000, "hashtable", 565574], [100000, "hashtable", 5361830]], "64": [[1, "listpack", 98], [10, "listpack", 737], [100, "listpack", 7217], [128, "listpack", 9261], [129, "listpack", 9334], [512, "listpack", 37293], [513, "hashtable", 54328], [1000, "hashtable", 98158], [10000, "hashtable", 1105574], [100000, "hashtable", 10761830]], "65": [[1, "hashtable", 197], [10, "hashtable", 1158], [100, "hashtable", 10602], [128, "hashtable", 12638], [129, "hashtable", 14777], [512, "hashtable", 50654], [513, "hashtable", 58937], [1000, "hashtable", 99158], [10000, "hashtable", 1115574], [100000, "hashtable", 10861830]]}, "set": {"10": [[1, "listpack", 39], [10, "listpack", 147], [100, "listpack", 1227], [128, "listpack", 1563], [129, "hashtable", 5736], [512, "hashtable", 18508], [513, "hashtable", 26728], [1000, "hashtable", 36268], [10000, "hashtable", 476684], [100000, "hashtable", 4372940]], "64": [[1, "listpack", 94], [10, "listpack", 697], [100, "listpack", 6727], [128, "listpack", 8603], [129, "hashtable", 14508], [512, "hashtable", 53324], [513, "hashtable", 61612], [1000, "hashtable", 104268], [10000, "hashtable", 1156684], [100000, "hashtable", 11172940]], "65": [[1, "hashtable", 204], [10, "hashtable", 1228], [100, "hashtable", 11212], [128, "hashtable", 13388], [129, "hashtable", 15532], [512, "hashtable", 53324], [513, "hashtable", 61612], [1000, "hashtable", 104268], [10000, "hashtable", 1156684], [100000, "hashtable", 11172940]]}, "setint": {"10": [[1, "intset", 30], [10, "intset", 48], [100, "intset", 228], [128, "intset", 284], [129, "intset", 286], [512, "intset", 1052], [513, "hashtable", 18931], [1000, "hashtable", 29158], [10000, "hashtable", 415574], [100000, "hashtable", 3861830]]}, "zset": {"10": [[1, "listpack", 41], [10, "listpack", 167], [100, "listpack", 1427], [128, "listpack", 1819], [129, "btree", 8068], [512, "btree", 17284], [513, "btree", 17284], [1000, "btree", 29060], [10000, "btree", 237060], [100000, "btree", 2206852]], "64": [[1, "listpack", 96], [10, "listpack", 717], [100, "listpack", 6927], [128, "listpack", 8859], [129, "btree", 14468], [512, "btree", 42116], [513, "btree", 42116], [1000, "btree", 83204], [10000, "btree", 786180], [100000, "btree", 7708548]], "65": [[1, "btree", 644], [10, "btree", 1284], [100, "btree", 9860], [128, "btree", 14468], [129, "btree", 14468], [512, "btree", 42116], [513, "btree", 46212], [1000, "btree", 83204], [10000, "btree", 798468], [100000, "btree", 7833220]]}};
  const EN_K = {"list": {"10": [[1, "listpack", 48], [10, "listpack", 152], [100, "listpack", 1304], [128, "listpack", 1816], [129, "listpack", 1816], [512, "listpack", 7192], [513, "listpack", 7192], [1000, "quicklist", 12432], [10000, "quicklist", 121496], [100000, "quicklist", 1209144]], "64": [[1, "listpack", 104], [10, "listpack", 792], [100, "listpack", 7192], [128, "quicklist", 8784], [129, "quicklist", 8848], [512, "quicklist", 34824], [513, "quicklist", 34824], [1000, "quicklist", 67752], [10000, "quicklist", 675088], [100000, "quicklist", 6748256]], "65": [[1, "listpack", 104], [10, "listpack", 792], [100, "listpack", 7192], [128, "quicklist", 8976], [129, "quicklist", 8976], [512, "quicklist", 35592], [513, "quicklist", 35592], [1000, "quicklist", 69032], [10000, "quicklist", 686432], [100000, "quicklist", 6860432]]}, "hash": {"10": [[1, "listpack", 48], [10, "listpack", 216], [100, "listpack", 1816], [128, "listpack", 2584], [129, "listpack", 2584], [512, "listpack", 10264], [513, "hashtable", 20816], [1000, "hashtable", 49720], [10000, "hashtable", 387640], [100000, "hashtable", 3735224]], "64": [[1, "listpack", 104], [10, "listpack", 792], [100, "listpack", 8216], [128, "listpack", 10264], [129, "listpack", 10264], [512, "listpack", 40984], [513, "hashtable", 49544], [1000, "hashtable", 105720], [10000, "hashtable", 947640], [100000, "hashtable", 9335224]], "65": [[1, "hashtable", 264], [10, "hashtable", 1048], [100, "hashtable", 9336], [128, "hashtable", 13496], [129, "hashtable", 12488], [512, "hashtable", 53560], [513, "hashtable", 49544], [1000, "hashtable", 105720], [10000, "hashtable", 947640], [100000, "hashtable", 9335224]]}, "set": {"10": [[1, "listpack", 48], [10, "listpack", 152], [100, "listpack", 1304], [128, "listpack", 1816], [129, "hashtable", 4280], [512, "hashtable", 21224], [513, "hashtable", 17080], [1000, "hashtable", 42088], [10000, "hashtable", 305256], [100000, "hashtable", 2930600]], "64": [[1, "listpack", 104], [10, "listpack", 792], [100, "listpack", 7192], [128, "listpack", 10264], [129, "hashtable", 12664], [512, "hashtable", 53928], [513, "hashtable", 49848], [1000, "hashtable", 105960], [10000, "hashtable", 947560], [100000, "hashtable", 9334568]], "65": [[1, "hashtable", 248], [10, "hashtable", 1032], [100, "hashtable", 9384], [128, "hashtable", 13480], [129, "hashtable", 12536], [512, "hashtable", 53608], [513, "hashtable", 49528], [1000, "hashtable", 105896], [10000, "hashtable", 948520], [100000, "hashtable", 9334760]]}, "setint": {"10": [[1, "intset", 40], [10, "intset", 56], [100, "intset", 248], [128, "intset", 344], [129, "intset", 344], [512, "intset", 1304], [513, "hashtable", 12720], [1000, "hashtable", 34024], [10000, "hashtable", 227496], [100000, "hashtable", 2134376]]}, "zset": {"10": [[1, "listpack", 48], [10, "listpack", 184], [100, "listpack", 1560], [128, "listpack", 2072], [129, "btree", 8944], [512, "btree", 27864], [513, "btree", 27888], [1000, "btree", 52376], [10000, "btree", 475416], [100000, "btree", 4627672]], "64": [[1, "listpack", 104], [10, "listpack", 792], [100, "listpack", 7192], [128, "listpack", 10264], [129, "btree", 16296], [512, "btree", 56472], [513, "btree", 56552], [1000, "btree", 108120], [10000, "btree", 1037720], [100000, "btree", 10231640]], "65": [[1, "btree", 2856], [10, "btree", 3640], [100, "btree", 12504], [128, "btree", 16088], [129, "btree", 16168], [512, "btree", 56152], [513, "btree", 56232], [1000, "btree", 107992], [10000, "btree", 1038680], [100000, "btree", 10231832]]}};
  const EN_T = ["hash", "set", "setint", "zset", "list"];
  const EN_N = [1, 10, 100, 128, 129, 512, 513, 1000, 10000, 100000];
  const EN_VS = ["10", "64", "65"];
  const EN_NOTE = {
    listpack: "listpack: every element in one contiguous block, no pointers. Compact, and scanning a few KB is fast.",
    hashtable: "hashtable: one allocation per element, O(1) lookups, and much more memory per element.",
    intset: "intset: a sorted array of integers, binary search, about 2 bytes per small integer.",
    btree: "btree: the B+ tree sorted-set encoding of Redis 8.12 and Valkey 9.2 (a skip list in older versions), next to a member-to-score hash table.",
    quicklist: "quicklist: a linked list of listpacks of up to 8 KB each, so pushes and pops at the ends stay O(1)." };
  let enT = 0, enV = 0, enN = 4;
  function enLookup(src) {
    const t = EN_T[enT], vs = t === "setint" ? "10" : EN_VS[enV];
    const arr = src[t][vs];
    return arr.find(x => x[0] === EN_N[enN]);
  }
  function renderEn() {
    const t = EN_T[enT];
    $("#enVw").hidden = t === "setint";
    $("#enNo").textContent = nf(EN_N[enN]);
    const r = enLookup(EN_R), k = enLookup(EN_K);
    const show = (x) => '<span class="k">' + x[1] + '</span><span class="v">' + bytes(x[2]) + '</span><span class="s">' + (x[2] / x[0]).toFixed(1) + " bytes per element</span>";
    $("#enR").innerHTML = show(r); $("#enK").innerHTML = show(k);
    $("#enR").className = "kpi " + (r[1] === "listpack" || r[1] === "intset" ? "rd-ok" : "rd-warn");
    $("#enK").className = "kpi " + (k[1] === "listpack" || k[1] === "intset" ? "rd-ok" : "rd-warn");
    const lim = { hash: "Hashes stay listpack up to 512 fields with values up to 64 bytes.", set: "Sets stay listpack up to 128 members of up to 64 bytes.",
      setint: "Sets of integers stay intset up to 512 members.", zset: "Sorted sets stay listpack up to 128 members of up to 64 bytes.",
      list: "Lists convert by size: one listpack node holds up to 8 KB (list-max-listpack-size -2)." }[t];
    $("#enWhy").textContent = lim + " " + EN_NOTE[r[1]];
  }

  /* ---------------------------------------------------------------- cx: what a command costs as the key grows */
  const CX = [
{
"n": "ZINCRBY",
"cmd": "ZINCRBY lb 5 member",
"o": "O(log N)",
"v": [
1.45,
3.62,
3.76
],
"why": "The leaderboard write. Atomic, so two clients adding points at once can't lose an update."
},
{
"n": "ZADD (update one score)",
"cmd": "ZADD lb score member",
"o": "O(log N)",
"v": [
5.01,
5.51,
7.47
],
"why": "Updates a member's score: find it in the hash table, move it in the ordered index. The 5 to 7.5 microseconds include parsing the score."
},
{
"n": "ZSCORE",
"cmd": "ZSCORE lb member",
"o": "O(1)",
"v": [
1.37,
2.0,
2.44
],
"why": "Answered from the member-to-score hash table, never from the ordered index."
},
{
"n": "ZREVRANK",
"cmd": "ZREVRANK lb member",
"o": "O(log N)",
"v": [
0.98,
2.82,
2.37
],
"why": "A player's rank: the ordered index keeps counts per node, so the position is found without counting members one by one."
},
{
"n": "ZREVRANGE 0 9 (top 10)",
"cmd": "ZREVRANGE lb 0 9 WITHSCORES",
"o": "O(log N + M)",
"v": [
1.58,
1.83,
1.77
],
"why": "Top 10: find the end of the index, read 10 entries. The same at a thousand members and at a million."
},
{
"n": "ZRANGE by rank in the middle, 10 items",
"cmd": "ZRANGE lb 500000 500009",
"o": "O(log N + M)",
"v": [
1.53,
1.28,
1.9
],
"why": "Players around rank r: jump to the position, read 10. This is the \"players near me\" query."
},
{
"n": "ZCOUNT over the whole score range",
"cmd": "ZCOUNT lb 0 10000000",
"o": "O(log N)",
"v": [
2.57,
0.67,
1.46
],
"why": "Counting members in a score range doesn't visit them: it subtracts two ranks."
},
{
"n": "SISMEMBER",
"cmd": "SISMEMBER s member",
"o": "O(1)",
"v": [
1.53,
1.59,
2.39
],
"why": "A hash table lookup."
},
{
"n": "HGET",
"cmd": "HGET h field",
"o": "O(1)",
"v": [
1.52,
1.91,
2.01
],
"why": "A hash table lookup."
},
{
"n": "RPOP (queue pop)",
"cmd": "RPOP q",
"o": "O(1)",
"v": [
2.02,
1.96,
3.03
],
"why": "A pop at either end touches only the first or last listpack node."
},
{
"n": "LRANGE 0 9",
"cmd": "LRANGE q 0 9",
"o": "O(S + M)",
"v": [
1.67,
1.54,
1.82
],
"why": "The first 10 items: S is the distance from the nearer end, here 0."
},
{
"n": "LINDEX in the middle",
"cmd": "LINDEX q 500000",
"o": "O(N)",
"v": [
1.65,
1.87,
9.09
],
"why": "Walks the list from the nearer end. N here is the number of 8 KB nodes, about 1,500 for a million short items, which is why it still took only 9 microseconds; with bigger items or a plain linked list it would be far slower."
},
{
"n": "SCARD",
"cmd": "SCARD s",
"o": "O(1)",
"v": [
0.74,
0.69,
0.75
],
"why": "The size is stored, not counted."
},
{
"n": "SMEMBERS (whole set)",
"cmd": "SMEMBERS s",
"o": "O(N)",
"v": [
51.65,
11068.15,
148068.0
],
"why": "Every member, all on the main thread. Use SSCAN, or don't keep collections you need to read whole."
},
{
"n": "LRANGE 0 -1 (whole list)",
"cmd": "LRANGE q 0 -1",
"o": "O(N)",
"v": [
30.9,
3940.85,
40704.67
],
"why": "The whole list. Cheaper per item than a set because the items are packed in listpacks, but still linear."
},
{
"n": "ZRANGE 0 -1 (whole sorted set)",
"cmd": "ZRANGE lb 0 -1",
"o": "O(N)",
"v": [
41.35,
4929.1,
60943.33
],
"why": "The whole leaderboard. A page of the top 100 costs microseconds; all of it costs tens of milliseconds and blocks everyone."
}
];
  let cxC = 0;
  function fmtUs(u) { return u >= 1000 ? (u / 1000).toFixed(u >= 10000 ? 0 : 1) + " ms" : u.toFixed(u >= 100 ? 0 : 2) + " &micro;s"; }
  function renderCx() {
    const c = CX[cxC], ns = ["1,000", "100,000", "1,000,000"];
    const lmax = Math.log10(200000), lmin = Math.log10(0.5);
    $("#cxRows").innerHTML = c.v.map((u, i) => row(ns[i] + " members", i === 0 ? esc(c.cmd) + " &middot; " + c.o : "", (Math.log10(Math.max(u, 0.5)) - lmin) / (lmax - lmin) * 100, fmtUs(u), u > 1000 ? "rd-badrow" : "rd-goodrow")).join("");
    $("#cxWhy").textContent = c.why;
  }

  /* ---------------------------------------------------------------- pk: pick a structure */
  const PK = [
    { n: "Game leaderboard: top 10, my rank, players near me", q: "10 million players, scores change all day.\nShow the top 10, a player's rank, and the 10 players around them.",
      o: [["Sorted set", "good", "Every operation is O(log N): ZINCRBY to add points, ZRANGE 0 9 REV for the top, ZREVRANK for a rank, ZRANGE r-5 r+5 REV for the neighbours. Recorded: 1.8 to 3.8 microseconds at a million members. Split by region or season before one key gets too big."],
        ["Hash of player to score", "bad", "Scores by player in O(1), but no order: the top 10 means reading all 10 million fields and sorting them in the application."],
        ["List kept sorted by the application", "bad", "Inserting a score in the right place is O(N) and races with other writers; rank lookups are O(N) too."]] },
    { n: "Unique visitors per page per day", q: "50 million visits a day across 10,000 pages.\nShow \"unique visitors today\" per page; 1% error is fine.",
      o: [["HyperLogLog", "good", "12 KB per page per day whatever the count (14,356 bytes reported by MEMORY USAGE), PFADD per visit, PFCOUNT to read, PFMERGE for a week. Recorded: 1,000,000 distinct ids counted as 1,005,024, 0.5% off."],
        ["Set of visitor ids", "ok", "Exact, and you can list or remove visitors, but 100,000 ten-byte ids took 4.4 MB in our recordings, so millions of visitors cost tens of MB per page per day. Only worth it if you need the ids."],
        ["Bitmap by user id", "ok", "Exact and tiny if visitors are logged-in users with dense integer ids (1.25 MB for 10 million ids), useless for anonymous visitors with random ids."]] },
    { n: "Daily active users and \"active both days\"", q: "10 million registered users with ids 1 to 10,000,000.\nCount actives per day and users active on both of two days.",
      o: [["Bitmap", "good", "SETBIT active:2026-12-20 <user id> 1 per login, BITCOUNT per day, BITOP AND for both days. 10,000,000 bits is 1.25 MB per day (1,310,740 bytes recorded)."],
        ["HyperLogLog", "bad", "Counts each day fine, but has no intersection: you'd estimate it from three approximate counts (A, B and A or B), and their errors can be larger than the overlap you want."],
        ["Set of user ids", "ok", "Exact and SINTERCARD gives the overlap, but millions of members cost tens of MB per day and the intersection is O(N) on the main thread."]] },
    { n: "Job queue where no job may be lost", q: "Workers take jobs; a worker can crash mid-job.\nThe job must be retried, not lost.",
      o: [["Stream with a consumer group", "good", "XREADGROUP hands each entry to one consumer and records it as pending until XACK; XAUTOCLAIM gives entries of a dead consumer to another. Trim with MAXLEN ~ (lesson V.4)."],
        ["List with LPUSH and BRPOP", "bad", "Fast and simple, but BRPOP removes the job: if the worker dies before finishing, the job is gone. LMOVE to a processing list plus a reaper fixes it, which is a stream built by hand."],
        ["Sorted set by run time", "ok", "Good for delayed jobs (score = when to run), but you build claiming and acknowledgement yourself."]] },
    { n: "User session with 10 fields", q: "Read the user id on every request; update last_seen often.\nExpire the session after 30 minutes idle.",
      o: [["Hash", "good", "HGET one field, HSET one field, EXPIRE the key. Ten small fields stay one listpack: about 200 bytes of value plus the key's overhead."],
        ["One JSON string", "ok", "Fine if you always read the whole session. Updating last_seen means read, modify, write the whole blob, with a race unless you use a script."],
        ["One key per field", "bad", "Ten keys pay ten per-key overheads (2.7 times a hash in our layouts recording) and expire separately."]] },
    { n: "Latest 100 activity items per user", q: "Show a user's latest 100 events, newest first.\nOlder ones can be dropped.",
      o: [["List with LPUSH + LTRIM", "good", "LPUSH feed:{user} item, LTRIM feed:{user} 0 99, LRANGE 0 19 for a page. Capped, so it never becomes a big key."],
        ["Sorted set by timestamp", "ok", "Works and allows time-range queries, at more memory per item; trim with ZREMRANGEBYRANK."],
        ["Stream", "ok", "XADD with MAXLEN 100 and XREVRANGE also works and gives each entry an id and fields; more than a feed usually needs."]] },
    { n: "Skip webhook events already processed (24 hours)", q: "A provider retries webhooks; each has an event id.\nProcess each id once, remember ids for 24 hours.",
      o: [["String per id: SET seen:{id} 1 NX EX 86400", "good", "One atomic command both checks and records, and each id expires on its own. The reply tells you whether this is the first time."],
        ["One set of all ids", "ok", "SADD returns 0 for a repeat, but before Redis 8.12 set members couldn't expire, so the set grows forever and becomes a big key. Redis 8.12 adds SEXPIRE per member; check your version."],
        ["HyperLogLog", "bad", "Approximate and can't answer \"have I seen this id?\" reliably."]] },
    { n: "API rate limit: 100 requests a minute per key", q: "Reject a client after 100 requests in a minute.",
      o: [["String counter: INCR + EXPIRE", "good", "INCR rl:{key}:{minute}, EXPIRE on the first increment; one round trip with a pipeline or script. A fixed window allows bursts at the boundary (lesson V.4 has sliding windows)."],
        ["Sorted set of request times", "ok", "A true sliding window (ZADD now, ZREMRANGEBYSCORE older than a minute, ZCARD), at O(log N) per request and memory per request."],
        ["List of request times", "bad", "Trimming old entries by time means scanning; no atomic check-and-add without a script."]] } ];
  let pkS = 0, pkPick = -1;
  function renderPk() {
    const s = PK[pkS];
    $("#pkQ").textContent = s.q;
    $("#pkO").innerHTML = s.o.map((o, i) => '<button type="button" class="btn sm rd-pick' + (i === pkPick ? " rd-" + o[1] : "") + '" data-i="' + i + '" aria-pressed="' + (i === pkPick) + '">' + esc(o[0]) + "</button>").join("");
    if (pkPick < 0) { $("#pkWhy").textContent = "Pick the structure you'd use."; return; }
    const o = s.o[pkPick], label = { good: "Fits.", ok: "Works, with a trade-off.", bad: "Doesn't fit." }[o[1]];
    $("#pkWhy").innerHTML = "<b>" + label + "</b> " + esc(o[2]);
  }

  /* ---------------------------------------------------------------- mm: one million users, eight layouts */
  const MM = [
    { n: "One key per field", s: "user:N:name, user:N:email … (5,000,000 keys)", r: 382369576, k: 297718240 },
    { n: "One JSON string per user", s: "user:N = {\"name\":…} (about 85 bytes)", r: 158050008, k: 145475584 },
    { n: "One hash per user", s: "5 fields, a listpack each", r: 142080416, k: 145455520 },
    { n: "JSON in hashes of 1,000 users", s: "users:B field N; over 512 fields and 64 bytes: hashtable", r: 125900720, k: 138063616 },
    { n: "8-byte value, one string key each", s: "user:N = 00000042 (1,000,000 keys)", r: 62002408, k: 57375680, small: 1 },
    { n: "8-byte values in hashes of 1,000", s: "over 512 fields: hashtable (1,000 keys)", r: 37101872, k: 49264768, small: 1 },
    { n: "8-byte values in hashes of 500", s: "listpack (2,000 keys)", r: 14427552, k: 14433920, small: 1 },
    { n: "8-byte values in hashes of 100", s: "listpack (10,000 keys)", r: 13292520, k: 13287936, small: 1 } ];
  let mmE = 0;
  function renderMm() {
    const max = 382369576, mbs = b => (b / 1048576).toFixed(1) + " MB";
    let html = "";
    MM.forEach(m => {
      if (mmE !== 1) html += row(esc(m.n), esc(m.s) + (mmE === 2 ? " &middot; Redis" : ""), m.r / max * 100, mbs(m.r), "rd-rrow" + (m.small ? " rd-small" : ""), (m.r / 1e6).toFixed(1) + " bytes per user");
      if (mmE !== 0) html += row(esc(m.n), esc(m.s) + (mmE === 2 ? " &middot; Valkey" : ""), m.k / max * 100, mbs(m.k), "rd-krow" + (m.small ? " rd-small" : ""), (m.k / 1e6).toFixed(1) + " bytes per user");
    });
    $("#mmRows").innerHTML = html;
    $("#mmWhy").textContent = ["Redis 8.12: the same users take 382 MB as one key per field and 142 MB as one hash each, 2.7 times less. Per-key overhead dominates small values: a million 8-byte values cost 62 MB as keys and 13 MB inside listpack hashes.",
      "Valkey 9.2: lower overhead per key than Redis (57.4 vs 62.0 MB for a million small keys; 298 vs 382 MB for one key per field), from the hash table it introduced in 8.1. Hashes past the listpack limit cost more here than on Redis (49.3 vs 37.1 MB for hashes of 1,000).",
      "Side by side: the order of the layouts is the same on both servers; the per-key overhead differs, and the listpack layouts cost the same, because a listpack is the same bytes in both."][mmE];
  }

  /* ---------------------------------------------------------------- sc: SCAN on 100,000 keys */
  const SC_R = {"count10": {"calls": 9627, "returned": 100000, "unique": 100000}, "count100": {"calls": 996, "returned": 100000, "unique": 100000}, "count1000": {"calls": 100, "returned": 100000, "unique": 100000}, "match": {"calls": 996, "empty_pages": 985, "found": 11}, "grow0": {"calls": 1290, "returned": 129594, "dups": 0, "orig_never_deleted": 99388, "orig_missing": 0, "deleted": 612, "deleted_seen": 326, "new_added": 61200, "new_seen": 29880, "dbsize_end": 160588}, "grow1": {"calls": 1297, "returned": 130356, "dups": 0, "orig_never_deleted": 99376, "orig_missing": 0, "deleted": 624, "deleted_seen": 335, "new_added": 62400, "new_seen": 30645, "dbsize_end": 161776}, "grow2": {"calls": 1292, "returned": 129864, "dups": 0, "orig_never_deleted": 99388, "orig_missing": 0, "deleted": 612, "deleted_seen": 326, "new_added": 61200, "new_seen": 30150, "dbsize_end": 160588}};
  const SC_K = {"count10": {"calls": 7639, "returned": 100000, "unique": 100000}, "count100": {"calls": 971, "returned": 100000, "unique": 100000}, "count1000": {"calls": 100, "returned": 100000, "unique": 100000}, "match": {"calls": 971, "empty_pages": 960, "found": 11}, "grow0": {"calls": 1231, "returned": 126187, "dups": 0, "orig_never_deleted": 99448, "orig_missing": 0, "deleted": 552, "deleted_seen": 281, "new_added": 55200, "new_seen": 26458, "dbsize_end": 154648}, "grow1": {"calls": 1239, "returned": 126948, "dups": 0, "orig_never_deleted": 99450, "orig_missing": 0, "deleted": 550, "deleted_seen": 275, "new_added": 55000, "new_seen": 27223, "dbsize_end": 154450}, "grow2": {"calls": 1244, "returned": 127532, "dups": 0, "orig_never_deleted": 99432, "orig_missing": 0, "deleted": 568, "deleted_seen": 288, "new_added": 56800, "new_seen": 27812, "dbsize_end": 156232}};
  const SC_SHRINK = { r: [[385, 38593], [385, 38641], [385, 38686]], k: [[384, 39364], [384, 39364], [384, 39364]] };
  const SC_RUNS = ["COUNT 10, nothing changes", "COUNT 100, nothing changes", "COUNT 1000, nothing changes", "MATCH k:4242* COUNT 100", "Keys added and deleted during the scan (3 runs)", "95% of 200,000 keys deleted mid-scan (3 runs)"];
  let scR = 4, scE = 0;
  function renderSc() {
    const d = scE ? SC_K : SC_R, sh = scE ? SC_SHRINK.k : SC_SHRINK.r;
    let h = "", w = "";
    if (scR <= 2) {
      const c = d["count" + [10, 100, 1000][scR]];
      h = kpi("Calls", nf(c.calls), "until the cursor came back as 0") + kpi("Keys returned", nf(c.returned), nf(c.unique) + " unique", "rd-ok") + kpi("Keys per call", (c.returned / c.calls).toFixed(1), "COUNT " + [10, 100, 1000][scR] + " is a hint");
      w = "With nothing changing, one full iteration returned every key exactly once. COUNT sets how much work each call does, so the number of round trips falls as COUNT rises; each call still returns a variable number of keys.";
    } else if (scR === 3) {
      const m = d.match;
      h = kpi("Calls", nf(m.calls), "same walk as COUNT 100") + kpi("Empty pages", nf(m.empty_pages), Math.round(m.empty_pages / m.calls * 100) + "% of calls", "rd-warn") + kpi("Keys found", nf(m.found), "k:4242 and k:42420 to k:42429", "rd-ok");
      w = "MATCH is applied after each batch is fetched, so the server does the same work as an unfiltered scan and most pages come back empty. The loop must continue until the cursor is 0, never stop at an empty page.";
    } else if (scR === 4) {
      const g = [d.grow0, d.grow1, d.grow2];
      const sum = (f) => g.map(f).join(" / ");
      h = kpi("Untouched keys missed", sum(x => x.orig_missing), "of about 99,400 per run", "rd-ok") + kpi("Duplicates", sum(x => x.dups), "allowed by the contract", "rd-ok") +
        kpi("New keys returned", sum(x => nf(x.new_seen)), "of " + sum(x => nf(x.new_added)) + " added") + kpi("Deleted keys returned", sum(x => x.deleted_seen), "of " + sum(x => x.deleted) + " deleted");
      w = "The table grew from 100,000 to about 160,000 keys during each iteration, so it was resized under the cursor. Every key that existed from start to end came back; about half the keys added or deleted during the iteration were seen, as the contract allows.";
    } else {
      h = kpi("Calls per run", sh.map(x => x[0]).join(" / "), "fewer: most keys were gone") + kpi("Keys returned", sh.map(x => nf(x[1])).join(" / "), "includes keys seen before the delete") + kpi("Surviving keys missed", "0 / 0 / 0", "10,000 survivors per run", "rd-ok") + kpi("Duplicates", "0 / 0 / 0", "possible when the table shrinks", "rd-ok");
      w = "After 300 calls, 190,000 of the 200,000 keys were deleted and the table shrank. None of the 10,000 keys that survived was missed. Shrinking is the case where the algorithm can return a key twice; we didn't see it in these runs, which shows it's rare, not impossible.";
    }
    $("#scK").innerHTML = h; $("#scWhy").textContent = w;
  }

  /* ---------------------------------------------------------------- cards, quiz, interview answers, wrong answers */
  const CARDS = [
    ["What in Redis is single-threaded?", "Command execution: one main thread runs every command against the keyspace, one at a time. Reading and writing sockets can use I/O threads, freeing memory and fsync run on background threads, snapshots in a forked child."],
    ["Why does one thread make Redis commands atomic?", "No two commands ever run at the same time, so INCR, LPUSH or ZINCRBY can't interleave with another client's command and the data structures need no locks."],
    ["Where does a Redis server's CPU go for a simple GET?", "Mostly the network loop. Recorded: 6.5 µs of CPU per unpipelined request, 0.13 µs of it executing GET (2%)."],
    ["What does pipelining change?", "Many requests share one round trip and one read/write system call. Recorded: about 140,000 to over 900,000 requests a second with 16 per round trip; CPU per request 6.5 → 0.77 µs."],
    ["What do I/O threads do, and what don't they do?", "They read, parse and write for a share of the clients (io-threads > 1). Commands still run on the main thread, so a slow command still blocks everyone."],
    ["What happens to other clients during KEYS * on a million keys?", "They wait. Recorded on Redis 8.12: 163 to 177 ms with every other client's command queued behind it."],
    ["What does a whole-collection read cost?", "HGETALL of a million fields: about 100 ms of the main thread with every client waiting, then 1.5 to 1.8 s for the calling client to receive and parse the reply. Page with HSCAN instead."],
    ["DEL vs UNLINK on a big key?", "DEL frees every element on the main thread (94 to 99 ms for a million-member set on Redis 8.12). UNLINK removes the key at once and frees it on bio_lazy_free. Valkey makes DEL lazy by default."],
    ["What is a listpack?", "A compact encoding: all elements in one contiguous block with small headers, no pointers. Used for small hashes, sets, sorted sets and list nodes."],
    ["Listpack thresholds in Redis 8.12 and Valkey 9.2?", "Hashes: 512 fields; sets and sorted sets: 128 members; values up to 64 bytes; intsets: 512 integers; list nodes: 8 KB."],
    ["What did one field past the limit cost?", "A hash of 512 small fields: 9.1 KB; with 513: 26.6 KB (Redis 8.12). The whole key converts to a hash table, and it stays converted until a restart reloads it."],
    ["How is a large sorted set stored?", "A hash table from member to score (ZSCORE in O(1)) plus an ordered index by score: a skip list before, a B+ tree (encoding btree) in Redis 8.12 and Valkey 9.2."],
    ["Leaderboard commands and costs?", "ZINCRBY to add points, ZRANGE 0 9 REV WITHSCORES for the top, ZREVRANK member WITHSCORE for a rank, ZRANGE r-5 r+5 REV for neighbours. All O(log N): 2 to 8 µs at a million members."],
    ["How are ties ordered in a sorted set?", "By member, byte by byte. To rank earlier achievers first, fold time into the score, keeping it below 2^53 so it stays exact."],
    ["When a HyperLogLog, when a bitmap, when a set?", "HLL: approximate distinct count, 12 KB per key, no list of members. Bitmap: dense integer ids, exact, BITOP AND/OR. Set: you need the members themselves."],
    ["What does SCAN guarantee?", "A full iteration returns every key present from start to end. Keys may repeat; keys added or removed meanwhile may or may not appear; COUNT is a hint; only cursor 0 ends it."],
    ["What is a hot key and why don't more shards help?", "One key with a large share of traffic. It lives on one shard and runs on one thread, so extra shards don't touch it. Cache it in the app, read replicas, or split it into copies."],
    ["Redis vs Valkey in one breath?", "Valkey: BSD fork of Redis 7.2.4 (March 2024, Linux Foundation). Redis: RSALv2/SSPLv1 from 7.4, AGPLv3 added in 8.0. Protocol-compatible today, but defaults, memory use, bundled modules and new commands differ."] ];
  const QS = [
    { id: "rd-q1", type: "single", diff: 2, stem: "<p>A Redis server's main thread is at 100% CPU. <code>INFO commandstats</code> shows <code>usec_per_call</code> under 1 &micro;s for every command. What is the most likely bottleneck?</p>",
      options: [["Command execution: the data structures are too slow", "Wrong: the commands themselves take under a microsecond. Recorded: 0.13 µs of 6.5 µs per request."],
        ["The network loop: reading, parsing and writing for many small requests", "Correct. Pipelining or batching (MGET), I/O threads, then more shards are the levers."],
        ["Disk fsync on every write", "Wrong: fsync of the append-only file runs on a background thread, and reads don't touch disk at all."],
        ["Lock contention between client threads", "Wrong: one thread owns the data, so there are no locks to contend on."]], correct: [1],
      explain: "<p>With 2,000,000 unpipelined GETs, the server spent 13.0 s of CPU and 0.26 s of it executing commands. The rest is system calls and the event loop.</p>" },
    { id: "rd-q2", type: "single", diff: 1, stem: "<p>A cron job runs <code>KEYS session:*</code> on a server with a million keys. What happens to other clients' commands while it runs?</p>",
      options: [["They run on other threads as usual", "Wrong: there is one thread for commands. I/O threads only move bytes."],
        ["They are rejected with a BUSY error", "Wrong: BUSY is for scripts that pass their time limit. Normal commands just queue."],
        ["They wait until KEYS finishes, then run", "Correct. Recorded: 163 to 177 ms during which every other client's command waited."],
        ["They read a snapshot taken before KEYS started", "Wrong: Redis has no snapshots for reads; commands simply run one after another."]], correct: [2],
      explain: "<p>KEYS is O(N) over the whole keyspace. Replace it with SCAN, and remove it from application users with ACLs.</p>" },
    { id: "rd-q3", type: "multi", diff: 2, stem: "<p>Which of these does a full <code>SCAN</code> iteration guarantee? Pick all that apply.</p>",
      options: [["Every key present from the start to the end of the iteration is returned", "Correct: this is the core guarantee, and our runs with keys added during the scan never missed one."],
        ["No key is returned twice", "Wrong: duplicates are allowed (they can appear when the table shrinks). Make per-key work idempotent."],
        ["Each call returns exactly COUNT keys", "Wrong: COUNT is a hint for the work per call; calls return more or fewer, and small collections return everything at once."],
        ["Keys added during the iteration may or may not be returned", "Correct: about half of the new keys appeared in our runs."],
        ["An empty page means the iteration is finished", "Wrong: only cursor 0 ends it. With MATCH, 985 of 996 calls returned empty pages."]], correct: [0, 3],
      explain: "<p>SCAN trades a snapshot for not blocking the server. The application must handle duplicates and treat only cursor 0 as the end.</p>" },
    { id: "rd-q4", type: "single", diff: 2, stem: "<p>A hash has 512 fields with short values and uses 9.1 KB. You add one more field. What happens to its memory on Redis 8.12?</p>",
      options: [["It grows by about 20 bytes, the size of the new field", "Wrong: that's what happens below the limit, inside the listpack."],
        ["It shrinks, because the new encoding is more efficient", "Wrong: the hash table is faster for big hashes, not smaller."],
        ["Nothing changes until 1,000 fields", "Wrong: the default limit is 512 fields."],
        ["It nearly triples: the whole hash converts to a hash table", "Correct. Recorded: 9,133 bytes at 512 fields, 26,626 at 513."]], correct: [3],
      explain: "<p>Past <code>hash-max-listpack-entries</code> (512) or a value over 64 bytes, the key converts to a hash table with one allocation per field, and it doesn't convert back while the server runs.</p>" },
    { id: "rd-q5", type: "numeric", diff: 2, stem: "<p>About how many kilobytes does one HyperLogLog key take once it has counted a million distinct items (dense representation)?</p>",
      answer: 12, tol: 1.5, unit: "KB",
      mistakes: { "1000": "That would be a set of ids. A HyperLogLog stores 16,384 6-bit registers, whatever the count.", "0.81": "0.81% is its standard error, not its size.", "14": "Close: 14,356 bytes is what MEMORY USAGE reports including overhead; the registers themselves are 12 KB." },
      explain: "<p>16,384 registers of 6 bits are 12 KB. MEMORY USAGE reported 14,356 bytes, and the count for 1,000,000 distinct ids was 1,005,024 (0.5% off).</p>" },
    { id: "rd-q6", type: "code", diff: 1, stem: "<p>What does the last command return?</p><pre><code>ZADD lb 3120 alice 2990 bob 3120 carol\nZINCRBY lb 50 bob\nZRANGE lb 0 2 REV</code></pre>",
      options: [["carol, alice, bob", "Correct: alice and carol tie at 3120 and are ordered by name, reversed because the range is REV; bob has 3040."],
        ["alice, carol, bob", "Wrong: ties are ordered by member name, and REV reverses that too."],
        ["bob, carol, alice", "Wrong: bob has 2990 + 50 = 3040, less than 3120."],
        ["alice, bob, carol", "Wrong: this is insertion order; a sorted set never keeps that."]], correct: [0],
      explain: "<p>Equal scores sort by member, byte by byte. If ties should favour whoever got there first, fold the time into the score.</p>" },
    { id: "rd-q7", type: "single", diff: 2, stem: "<p>On Redis 8.12 with default settings, which command removes a key holding a 1,000,000-member set without stalling other clients?</p>",
      options: [["DEL big", "Wrong on Redis 8.12 defaults: 94 to 99 ms of the main thread. On Valkey 9.2 it's lazy by default."],
        ["EXPIRE big 0", "Wrong: the expired key is freed by the main thread unless lazyfree-lazy-expire is on."],
        ["UNLINK big", "Correct: the key disappears at once and bio_lazy_free frees the members in the background."],
        ["SREM of every member in one command", "Wrong: that's a million removals in one command, worse than DEL."]], correct: [2],
      explain: "<p>Or set <code>lazyfree-lazy-user-del yes</code>, which makes every DEL behave like UNLINK.</p>" },
    { id: "rd-q8", type: "single", diff: 3, stem: "<p>In a 6-shard Redis Cluster, one product key takes 30% of all reads and its shard's CPU is at 100%. You add 6 more shards. What happens to that key?</p>",
      options: [["Its load is spread over 12 shards", "Wrong: a key belongs to one hash slot, which lives on one shard."],
        ["Nothing: it still lives on one shard and is served by one thread", "Correct. Fix it by caching in the application, reading from replicas, or splitting it into copies."],
        ["Its reads move to replicas automatically", "Wrong: clients read from primaries unless they ask for replica reads."],
        ["Redis splits the key's members across the new shards", "Wrong: a key is never split; that's why big keys and hot keys are design problems."]], correct: [1],
      explain: "<p>HOTKEYS (Redis 8.6+) finds such a key by CPU time and network bytes; in our run one key took 32% of command CPU time.</p>" },
    { id: "rd-q9", type: "single", diff: 2, stem: "<p>Users have integer ids from 1 to 10,000,000. You need daily active users and the users active on both of two days, exactly. Which structure?</p>",
      options: [["One HyperLogLog per day", "Wrong: approximate, and it can't give an exact intersection."],
        ["One set of ids per day", "Works and exact, but millions of members cost tens of MB a day and SINTER is O(N) on the main thread."],
        ["One sorted set per day scored by login time", "Wrong: even more memory than a set, and nothing gained for this question."],
        ["One bitmap per day, bit = user id", "Correct: 1.25 MB a day, BITCOUNT for the count, BITOP AND for both days."]], correct: [3],
      explain: "<p>A bitmap's size follows the largest id, so it fits dense integer ids. For anonymous, random ids it would waste memory.</p>" },
    { id: "rd-q10", type: "single", diff: 2, stem: "<p>A leaderboard sorted set has 1,000,000 members. Which command is safe to run on it at peak traffic?</p>",
      options: [["<code>ZRANGE lb 0 99 REV WITHSCORES</code>", "Correct: O(log N + 100), a few microseconds. A page of the board, not the board."],
        ["<code>ZRANGE lb 0 -1 WITHSCORES</code>", "Wrong: the whole board. Recorded: about 40 ms of the main thread on Redis 8.12 for the members alone, with everyone waiting, and the reply still has to reach the client."],
        ["<code>ZRANGE lb -inf +inf BYSCORE</code>", "Wrong: every score matches, so it returns the whole board, the same O(N) as above."],
        ["<code>ZUNIONSTORE lb_copy 1 lb</code>", "Wrong: copies every member into a new key on the main thread, O(N) plus the memory of a second board."]], correct: [0],
      explain: "<p>Range commands cost O(log N + M): finding the position is cheap, M is what you return. Keep M small and page.</p>" } ];
  const OES = [
    { id: "rd-oe1", code: "W", label: "Why / mechanism", diff: 1, prompt: "Why is Redis fast if it's single-threaded?",
      model: "<p><b>Middle:</b> The data is in memory, so there's no disk on the read path. One thread executes every command, so there are no locks and every command is atomic. The data structures are simple and their costs are known (most common commands are O(1) or O(log N)). And it uses an event loop with non-blocking sockets, so one thread can serve thousands of connections.</p><p><b>Senior:</b> The command is rarely the cost. On Redis 8.12, 2,000,000 unpipelined GETs used 13.0 s of server CPU, of which 0.26 s was executing GET: 98% went to reading, parsing and writing. That's why the levers are network levers: pipelining (16 requests per round trip took throughput from about 140,000 to about a million a second and CPU per request from 6.5 to 0.77 µs), batching with MGET, I/O threads (which move socket work off the main thread but never run commands), and then more processes: replicas for reads, cluster shards for writes. Single-threaded execution is also the main risk: one O(N) command (KEYS on a million keys: 163 to 177 ms) blocks every client. Not everything is single-threaded: background threads free memory (UNLINK), fsync the AOF and close files, and a forked child writes snapshots.</p>",
      must: ["Memory + no locks + event loop", "Only command execution is single-threaded"], nice: ["Simple structures with known Big-O"], senior: ["Where CPU goes (network loop), pipelining and I/O threads with numbers, the blocking risk, scale out not up"],
      flags: ["\"It's fast because it's single-threaded\" with nothing else", "\"Redis can't use more than one core at all\""], follow: ["What would you do if the main thread is at 100% CPU?", "What do I/O threads not help with?"] },
    { id: "rd-oe2", code: "D", label: "Design / debugging", diff: 2, prompt: "Design a leaderboard for a game with 10 million players: top 100, a player's rank, the players around them, and daily and weekly boards.",
      model: "<p><b>Middle:</b> A sorted set with player id as member and score as score. ZINCRBY to add points, ZRANGE 0 99 REV WITHSCORES for the top 100, ZREVRANK for a player's rank, and a range around that rank for neighbours. All O(log N). Separate keys per day and week with expiry.</p><p><b>Senior:</b> Costs stay flat: recorded 2 to 8 µs per command at a million members. Ties are ordered by member name, so if earlier achievers should win, encode time into the score (points × 10^10 + (9,999,999,999 − unix seconds)) and keep it below 2^53 or ranks silently go wrong. Write to the daily and weekly key in the same pipeline (or a script) instead of a nightly ZUNIONSTORE, which is O(N) on the main thread. 10 million members is one key on one shard (hundreds of MB): split by region or league and merge top lists, keep exact ranks only for the top tiers and approximate percentiles below, and never call ZRANGE 0 -1 on it. For durability, Redis is the serving copy; the source of truth for scores lives in a database or event log so the board can be rebuilt (V.3). Name the failure modes: hot key on the global board (cache the top 100 for a second in the app), big key on delete (UNLINK), and float precision.</p>",
      must: ["Sorted set with the four operations", "O(log N) costs", "Separate keys per period"], nice: ["Tie handling"], senior: ["Score encoding within 2^53, write-time aggregation, big/hot key at 10M, rebuild from source of truth"],
      flags: ["Sorting in the application on every read", "ZRANGE 0 -1 to compute a rank"], follow: ["How do you show a player's rank among friends?", "What changes at 100 million players?"] },
    { id: "rd-oe3", code: "W", label: "Why / mechanism", diff: 2, prompt: "Why is KEYS dangerous in production, and what exactly does SCAN guarantee?",
      model: "<p><b>Middle:</b> KEYS walks every key in one command, and because one thread runs all commands, everyone waits until it finishes; the time grows with the database. SCAN walks the keyspace in small steps with a cursor, so each call is short. A full SCAN returns every key that existed for the whole iteration, but it may return duplicates, and keys added or removed during it may or may not appear.</p><p><b>Senior:</b> Recorded: KEYS on a million keys took 163 to 177 ms on Redis 8.12 and every other client waited that long; one SCAN call took about 0.5 ms. Details people get wrong: COUNT is a hint for work per call, not a page size; MATCH is applied after fetching, so with a rare pattern 985 of 996 calls returned empty pages, and only cursor 0 ends the loop; small hashes, sets and sorted sets ignore COUNT and come back whole; in a cluster you scan each primary. The guarantee holds through resizes because the cursor walks buckets in reverse-binary order; duplicates can come from a shrinking table. In our runs, 60,000 keys added mid-scan: no untouched key missed, about half the new keys seen. So per-key work must be idempotent, and KEYS should be blocked with ACLs for application users.</p>",
      must: ["KEYS is O(N) and blocks everyone", "SCAN's guarantee and its non-guarantees"], nice: ["Cursor 0 is the only end"], senior: ["COUNT is a hint, MATCH after fetch, small encodings, cluster per node, reverse-binary cursor, idempotent processing"],
      flags: ["\"SCAN is a consistent snapshot\"", "Stopping at the first empty page"], follow: ["How would you delete all keys matching a pattern safely?", "Why can SCAN return a key twice?"] },
    { id: "rd-oe4", code: "D", label: "Design / debugging", diff: 3, prompt: "Every few minutes, p99 latency of every Redis command in your service jumps to hundreds of milliseconds, then recovers. How do you find the cause?",
      model: "<p><b>Middle:</b> If every command slows at once, something is blocking the single thread. Check SLOWLOG GET for slow commands (KEYS, big HGETALL or SMEMBERS, DEL of big keys, long Lua scripts) and look for a cron job or admin tool running at that interval.</p><p><b>Senior:</b> Correlate the spikes with: SLOWLOG entries (with the CPU-time field in Redis 8.12 to tell a slow command from CPU starvation), LATENCY LATEST / LATENCY DOCTOR after setting latency-monitor-threshold, and INFO persistence (a fork for a snapshot or AOF rewrite pauses the main thread, longer with a big dataset; lesson V.3). Then find the big keys behind slow commands with redis-cli --bigkeys/--memkeys or MEMORY USAGE, and expirations of big keys (freed on the main thread unless lazyfree-lazy-expire). If one shard is affected, look for a hot key (HOTKEYS in 8.6+). Fixes: SCAN instead of KEYS, paged reads, UNLINK or lazyfree settings, splitting big keys, moving the job off peak, ACLs to block dangerous commands. Measure from outside (redis-cli --latency or client metrics) to confirm the fix, not only SLOWLOG.</p>",
      must: ["Single thread blocked by one command", "SLOWLOG and a periodic job"], nice: ["LATENCY monitor"], senior: ["Fork pauses, big-key expiry, CPU-time field, hot key on one shard, measure from outside"],
      flags: ["\"Add more replicas\" without finding the cause", "Restarting Redis as the fix"], follow: ["How would you tell a fork pause from a slow command?", "How do you delete a 10-million-member set safely?"] },
    { id: "rd-oe5", code: "C", label: "Comparison", diff: 2, prompt: "Redis or Valkey for a new service? Does the license change matter?",
      model: "<p><b>Middle:</b> Redis changed its license in 2024 (RSALv2/SSPLv1 from 7.4), and the Linux Foundation forked Valkey from Redis 7.2.4 under BSD. Redis 8 added AGPLv3 as an option. For an application that just connects to Redis, both work with the same clients and commands; the choice is mostly about what your cloud provider offers and supports.</p><p><b>Senior:</b> The license mostly matters to whoever modifies, embeds or resells the server, and that's a legal question. Technically they've diverged since 2024: in our runs with defaults, Valkey 9.2 frees DEL'd keys in the background (lazyfree-lazy-user-del yes) while Redis 8.12 blocked 94 to 99 ms on a million-member set; Valkey used less memory per key (57.4 vs 62.0 MB for a million small strings) and for large hashes and sets, Redis less for large sorted sets (2.2 vs 4.6 MB at 100,000 members); Redis bundles JSON, search, time series, probabilistic types and vector sets, and has newer commands like HOTKEYS and set-member TTLs. So: pick by managed-service support and the features you depend on, avoid engine-specific commands if you want to keep the option to switch, and test your own workload on both rather than trusting \"drop-in compatible\".</p>",
      must: ["Timeline: 7.4 license change, Valkey fork from 7.2.4, AGPL in 8", "Protocol compatible for apps"], nice: ["Choice driven by managed service support"], senior: ["Measured differences in defaults and memory, bundled modules, avoiding lock-in, testing the workload"],
      flags: ["\"Redis isn't open source any more\" (wrong since 8.0)", "\"Valkey is identical\""], follow: ["Which Redis features would stop you from switching?", "Who needs to care about AGPL?"] } ];
  const WRONG = [
    ["Redis is single-threaded, so it uses one core and nothing else.", "Only command execution is. I/O threads move bytes, bio threads free memory and fsync, and a forked child writes snapshots; a fresh Redis 8.12 runs six threads."],
    ["It's fast because it's single-threaded.", "No locks is one reason. Memory, simple structures and an efficient network loop are the others, and the network loop is where 98% of the CPU went per unpipelined GET."],
    ["KEYS is fine, our database is small.", "It's O(N) and blocks everyone: 163 to 177 ms at a million keys on Redis 8.12. The database grows; the cron job doesn't change."],
    ["SCAN gives me a consistent snapshot.", "It guarantees only that keys present for the whole iteration come back. Duplicates are allowed, and keys changed meanwhile may or may not appear."],
    ["An empty SCAN page means I'm done.", "Only cursor 0 ends it. With MATCH, 985 of 996 calls returned empty pages before the end."],
    ["Sorted sets are a skip list.", "They are a hash table plus an ordered index; that index is a B+ tree (encoding btree) in Redis 8.12 and Valkey 9.2. Interviewers accept the skip list answer, but know which version you mean."],
    ["DEL is O(1).", "It frees every element: 94 to 99 ms for a million-member set on Redis 8.12. UNLINK, or lazyfree-lazy-user-del, moves that to a background thread."],
    ["The data structure doesn't matter, just store JSON.", "Memory and access change with it: one key per field took 382 MB for a million users, one hash each 142 MB, and updating one field of a JSON string rewrites all of it."],
    ["We'll add shards to fix the hot key.", "A key lives in one slot on one shard and is served by one thread. Cache it in the application, read from replicas, or split it into copies." ] ];

  Course.lesson({
    id: "m05-l01",
    setup() {
      segInit("ftM", ftM, v => { ftM = v; renderFt(); }); renderFt();
      fillSelect($("#blC"), BL, r => r.n, blC, v => { blC = v; renderBl(); });
      segInit("blE", blE, v => { blE = v; renderBl(); }); renderBl();
      segInit("enT", enT, v => { enT = v; renderEn(); });
      segInit("enV", enV, v => { enV = v; renderEn(); });
      const n = $("#enN"); n.value = String(enN); n.addEventListener("input", () => { enN = +n.value; renderEn(); }); renderEn();
      fillSelect($("#cxC"), CX, r => r.n, cxC, v => { cxC = v; renderCx(); }); renderCx();
      fillSelect($("#pkS"), PK, r => r.n, pkS, v => { pkS = v; pkPick = -1; renderPk(); });
      $("#pkO").addEventListener("click", e => {
        const b = e.target.closest ? e.target.closest("button[data-i]") : null; if (!b) return;
        pkPick = +b.dataset.i; renderPk();
      });
      renderPk();
      segInit("mmE", mmE, v => { mmE = v; renderMm(); }); renderMm();
      fillSelect($("#scR"), SC_RUNS, r => r, scR, v => { scR = v; renderSc(); });
      segInit("scE", scE, v => { scE = v; renderSc(); }); renderSc();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
