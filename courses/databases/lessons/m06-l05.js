/* Lesson VI.5 (m06-l05): Choosing and combining databases.
 * Widgets: primary-store guide (pk, rule-based), one node's capacity (cap, recorded), back-of-the-envelope sizing (env, computed from cap's numbers),
 * short-code collisions (sc, computed), flash sale (fs, recorded), news feed (fd, recorded), hot merchant account (hm, recorded),
 * multi-tenant layouts (mt, recorded).
 * Recorded on 2026-12-23 on one 4 vCPU VM with 16 GB: PostgreSQL 18.7 on 2 CPUs (4 GB, shared_buffers 1 GB) and Redis 8.12.2 on one of them, in Docker;
 * clients on the other 2 CPUs (pgbench 18.7, redis-benchmark 8.12.2, Python 3.13 with psycopg 3.3.11 and redis-py 8.2.1).
 * DATA holds the recorded results (built from the raw client logs by scripts kept outside the repo). */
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
  const f2 = (n) => (Math.round(n * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sig = (n) => n >= 100 ? nf(n) : n >= 10 ? f1(n) : f2(n);
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function row(name, sub, frac, num, cls) {
    return '<div class="ap-row' + (cls ? " " + cls : "") + '"><div class="ap-name"><b>' + name + "</b>" + (sub ? '<span class="ap-sub">' + sub + "</span>" : "") +
      '</div><div class="ap-bar"><i style="width:' + Math.max(0, Math.min(100, frac * 100)).toFixed(1) + '%"></i></div><div class="ap-num">' + num + "</div></div>";
  }
  const DATA = {"E1":{"1":{"pg":{"redirect":{"c1":{"tps":4081,"p50_ms":0.188,"p99_ms":0.906,"failed":0},"c16":{"tps":21944,"p50_ms":0.669,"p99_ms":2.1,"failed":0},"c64":{"tps":20026,"p50_ms":3.029,"p99_ms":8.024,"failed":0}},"shorten":{"c1":{"tps":2404,"p50_ms":0.372,"p99_ms":1.216,"failed":0},"c16":{"tps":13024,"p50_ms":1.129,"p99_ms":2.931,"failed":0},"c64":{"tps":13426,"p50_ms":4.534,"p99_ms":9.811,"failed":0}},"chat_send":{"c1":{"tps":3462,"p50_ms":0.236,"p99_ms":0.944,"failed":0},"c16":{"tps":19517,"p50_ms":0.73,"p99_ms":2.382,"failed":0},"c64":{"tps":21802,"p50_ms":2.75,"p99_ms":6.578,"failed":0}},"chat_read":{"c1":{"tps":6073,"p50_ms":0.146,"p99_ms":0.474,"failed":0},"c16":{"tps":13171,"p50_ms":1.128,"p99_ms":3.239,"failed":0},"c64":{"tps":10206,"p50_ms":5.861,"p99_ms":16.498,"failed":0}},"transfer":{"c1":{"tps":1466,"p50_ms":0.599,"p99_ms":1.864,"failed":0},"c16":{"tps":7157,"p50_ms":2.115,"p99_ms":4.344,"failed":0},"c64":{"tps":6118,"p50_ms":9.97,"p99_ms":21.999,"failed":0}},"claim":{"c1":{"tps":3654,"p50_ms":0.209,"p99_ms":0.957,"failed":0},"c16":{"tps":21254,"p50_ms":0.727,"p99_ms":2.14,"failed":0},"c64":{"tps":26364,"p50_ms":1.691,"p99_ms":7.703,"failed":0}}},"redis":{"c1":{"tps":21887,"p50_ms":0.039,"p99_ms":0.071},"c16":{"tps":72714,"p50_ms":0.199,"p99_ms":0.391},"c64":{"tps":99900,"p50_ms":0.543,"p99_ms":1.487},"memory":{"used_memory":1616489456,"used_memory_dataset":1093606600,"keys":10000000}},"sizes":{"links":{"rows":10000055,"table_bytes":1260691456,"index_bytes":333258752},"messages":{"rows":5000053,"table_bytes":671703040,"index_bytes":197009408},"accounts":{"rows":100000,"table_bytes":4464640,"index_bytes":2260992},"entries":{"rows":0,"table_bytes":0,"index_bytes":16384},"seats":{"rows":1000000,"table_bytes":44335104,"index_bytes":22446080}},"load_s":168},"2":{"pg":{"redirect":{"c1":{"tps":4492,"p50_ms":0.165,"p99_ms":0.846,"failed":0},"c16":{"tps":25850,"p50_ms":0.577,"p99_ms":1.586,"failed":0},"c64":{"tps":19426,"p50_ms":3.063,"p99_ms":8.212,"failed":0}},"shorten":{"c1":{"tps":3101,"p50_ms":0.276,"p99_ms":0.938,"failed":0},"c16":{"tps":14056,"p50_ms":1.046,"p99_ms":2.574,"failed":0},"c64":{"tps":11510,"p50_ms":5.317,"p99_ms":11.296,"failed":0}},"chat_send":{"c1":{"tps":4883,"p50_ms":0.153,"p99_ms":0.728,"failed":0},"c16":{"tps":18914,"p50_ms":0.742,"p99_ms":2.48,"failed":0},"c64":{"tps":16928,"p50_ms":3.525,"p99_ms":8.863,"failed":0}},"chat_read":{"c1":{"tps":5580,"p50_ms":0.16,"p99_ms":0.504,"failed":0},"c16":{"tps":10612,"p50_ms":1.398,"p99_ms":4.078,"failed":0},"c64":{"tps":7748,"p50_ms":7.661,"p99_ms":22.117,"failed":0}},"transfer":{"c1":{"tps":1404,"p50_ms":0.62,"p99_ms":1.985,"failed":0},"c16":{"tps":6409,"p50_ms":2.338,"p99_ms":5.334,"failed":0},"c64":{"tps":4909,"p50_ms":12.327,"p99_ms":29.038,"failed":0}},"claim":{"c1":{"tps":2748,"p50_ms":0.307,"p99_ms":1.173,"failed":0},"c16":{"tps":18008,"p50_ms":0.849,"p99_ms":2.694,"failed":0},"c64":{"tps":18096,"p50_ms":3.173,"p99_ms":11.822,"failed":0}}},"redis":{"c1":{"tps":19248,"p50_ms":0.047,"p99_ms":0.095},"c16":{"tps":69541,"p50_ms":0.207,"p99_ms":0.431},"c64":{"tps":99925,"p50_ms":0.535,"p99_ms":1.591},"memory":{"used_memory":1616499104,"used_memory_dataset":1093616248,"keys":10000000}},"sizes":{"links":{"rows":10000055,"table_bytes":1260691456,"index_bytes":333258752},"messages":{"rows":4999906,"table_bytes":671703040,"index_bytes":197009408},"accounts":{"rows":100000,"table_bytes":4464640,"index_bytes":2260992},"entries":{"rows":0,"table_bytes":0,"index_bytes":16384},"seats":{"rows":1000000,"table_bytes":44335104,"index_bytes":22446080}},"load_s":166}},"E2":{"1":{"cond":{"wall_s":10.04,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":5.74,"seats_per_s":871,"buyer_p50_ms":101.7,"buyer_p99_ms":186.4,"buyer_max_ms":190,"max_conns_in_tx":0,"attempts":85836,"conflicts":80836,"empty":0,"declined":0,"abandoned":0,"errors":0,"resold_after_expiry":0},"lockpay":{"wall_s":46.2,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":42.52,"seats_per_s":118,"buyer_p50_ms":257.7,"buyer_p99_ms":1923.3,"buyer_max_ms":3442,"max_conns_in_tx":20,"attempts":83217,"conflicts":77293,"empty":0,"declined":583,"abandoned":341,"errors":0,"resold_after_expiry":0},"holdpay":{"wall_s":11.02,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":10.93,"seats_per_s":457,"buyer_p50_ms":111.8,"buyer_p99_ms":201.3,"buyer_max_ms":243,"max_conns_in_tx":0,"attempts":83642,"conflicts":77738,"empty":0,"declined":575,"abandoned":329,"errors":0,"resold_after_expiry":314},"bfu":{"wall_s":28.24,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":5.1,"seats_per_s":981,"buyer_p50_ms":303.9,"buyer_p99_ms":353.2,"buyer_max_ms":5483,"max_conns_in_tx":0,"attempts":20000,"conflicts":0,"empty":15000,"declined":0,"abandoned":0,"errors":0,"resold_after_expiry":0},"skip":{"wall_s":12.97,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":2.34,"seats_per_s":2133,"buyer_p50_ms":137.1,"buyer_p99_ms":171.3,"buyer_max_ms":281,"max_conns_in_tx":0,"attempts":20000,"conflicts":0,"empty":15009,"declined":0,"abandoned":0,"errors":0,"resold_after_expiry":0},"counter":{"wall_s":10.29,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":6.61,"seats_per_s":756,"buyer_p50_ms":49.2,"buyer_p99_ms":329.2,"buyer_max_ms":470,"max_conns_in_tx":0,"attempts":20000,"conflicts":0,"empty":0,"declined":0,"abandoned":0,"errors":0,"resold_after_expiry":0},"redis":{"wall_s":2.79,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":1.53,"seats_per_s":3271,"buyer_p50_ms":18.7,"buyer_p99_ms":164.0,"buyer_max_ms":235,"max_conns_in_tx":0,"attempts":20000,"conflicts":0,"empty":0,"declined":0,"abandoned":0,"errors":0,"resold_after_expiry":0}},"2":{"cond":{"wall_s":9.59,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":6.06,"seats_per_s":825,"buyer_p50_ms":111.6,"buyer_p99_ms":119.0,"buyer_max_ms":123,"max_conns_in_tx":0,"attempts":85788,"conflicts":80788,"empty":0,"declined":0,"abandoned":0,"errors":0,"resold_after_expiry":0},"lockpay":{"wall_s":46.14,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":43.29,"seats_per_s":116,"buyer_p50_ms":262.6,"buyer_p99_ms":1872.8,"buyer_max_ms":3649,"max_conns_in_tx":20,"attempts":83200,"conflicts":77271,"empty":0,"declined":632,"abandoned":297,"errors":0,"resold_after_expiry":0},"holdpay":{"wall_s":11.05,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":9.77,"seats_per_s":512,"buyer_p50_ms":112.0,"buyer_p99_ms":202.4,"buyer_max_ms":245,"max_conns_in_tx":0,"attempts":83600,"conflicts":77682,"empty":0,"declined":617,"abandoned":301,"errors":0,"resold_after_expiry":284},"bfu":{"wall_s":29.69,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":5.53,"seats_per_s":904,"buyer_p50_ms":308.1,"buyer_p99_ms":445.5,"buyer_max_ms":5977,"max_conns_in_tx":0,"attempts":20000,"conflicts":0,"empty":15000,"declined":0,"abandoned":0,"errors":0,"resold_after_expiry":0},"skip":{"wall_s":11.86,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":2.1,"seats_per_s":2378,"buyer_p50_ms":127.5,"buyer_p99_ms":151.9,"buyer_max_ms":269,"max_conns_in_tx":0,"attempts":20000,"conflicts":0,"empty":15004,"declined":0,"abandoned":0,"errors":0,"resold_after_expiry":0},"counter":{"wall_s":7.75,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":4.57,"seats_per_s":1094,"buyer_p50_ms":44.2,"buyer_p99_ms":244.2,"buyer_max_ms":350,"max_conns_in_tx":0,"attempts":20000,"conflicts":0,"empty":0,"declined":0,"abandoned":0,"errors":0,"resold_after_expiry":0},"redis":{"wall_s":2.76,"seats_sold":5000,"left_held":0,"oversold":0,"sold_out_s":1.57,"seats_per_s":3183,"buyer_p50_ms":18.1,"buyer_p99_ms":148.2,"buyer_max_ms":259,"max_conns_in_tx":0,"attempts":20000,"conflicts":0,"empty":0,"declined":0,"abandoned":0,"errors":0,"resold_after_expiry":0}}},"E3":{"1":{"fan_pg":[{"bucket":"90","followers":93,"ms":5.8,"wal":15216},{"bucket":"90","followers":95,"ms":3.2,"wal":23776},{"bucket":"90","followers":103,"ms":3.0,"wal":20600},{"bucket":"900","followers":1072,"ms":22.3,"wal":198536},{"bucket":"900","followers":1100,"ms":6.9,"wal":199336},{"bucket":"900","followers":1058,"ms":6.4,"wal":192624},{"bucket":"9000","followers":10515,"ms":35.2,"wal":1976472},{"bucket":"9000","followers":9423,"ms":25.2,"wal":1747936},{"bucket":"celebrity","followers":66894,"ms":138.0,"wal":12723320}],"fan_redis":[{"bucket":"90","followers":93,"ms":3.6},{"bucket":"90","followers":95,"ms":2.7},{"bucket":"90","followers":103,"ms":2.9},{"bucket":"900","followers":1072,"ms":28.8},{"bucket":"900","followers":1100,"ms":19.0},{"bucket":"900","followers":1058,"ms":16.9},{"bucket":"9000","followers":10515,"ms":177.3},{"bucket":"9000","followers":9423,"ms":154.7},{"bucket":"celebrity","followers":66894,"ms":1047.1}],"post_only":{"90":1.22,"900":1.42,"9000":1.0,"celebrity":1.17},"load":{"s":55},"shape":{"following_p50_p90_p99":[74,203,463],"following_max":988,"following_avg":100.7,"users":100000,"followers_p50_p90_p99_p999":[86,98,131,2410],"followers_max":66894,"followers_avg":100.7,"follows_rows":10073141,"sizes":{"users":5922816,"follows":853647360,"posts":378249216}},"celebs":{"count":5,"ids":[2,4,1,3,5]},"read_on_read":{"~50":{"join":{"n":200,"p50_ms":1.37,"p99_ms":2.83,"mean_ms":1.4},"lateral":{"n":200,"p50_ms":0.95,"p99_ms":1.38,"mean_ms":0.95}},"~200":{"join":{"n":200,"p50_ms":2.34,"p99_ms":3.31,"mean_ms":2.41},"lateral":{"n":200,"p50_ms":2.25,"p99_ms":3.6,"mean_ms":2.27}},"~1000":{"join":{"n":77,"p50_ms":7.17,"p99_ms":10.03,"mean_ms":7.38},"lateral":{"n":77,"p50_ms":7.36,"p99_ms":12.96,"mean_ms":7.71}}},"plan_join":{"~50":{"rows_sorted":50.0,"shared_hit":137,"exec_ms":0.572},"~200":{"rows_sorted":50.0,"shared_hit":637,"exec_ms":2.3},"~1000":{"rows_sorted":50.0,"shared_hit":3012,"exec_ms":8.935}},"timeline_fill":{"readers":477,"rows":2258497,"s":20.81,"bytes":238575616},"read_timeline":{"~50":{"pg":{"n":200,"p50_ms":0.95,"p99_ms":1.44,"mean_ms":0.96}},"~200":{"pg":{"n":200,"p50_ms":0.87,"p99_ms":1.86,"mean_ms":0.89}},"~1000":{"pg":{"n":77,"p50_ms":0.86,"p99_ms":1.39,"mean_ms":0.88}}},"read_timeline_redis":{"lrange50":{"n":477,"p50_ms":0.15,"p99_ms":0.53,"mean_ms":0.17},"memory_800_ids":4834},"read_hybrid":{"~50":{"pg":{"n":200,"p50_ms":0.65,"p99_ms":2.44,"mean_ms":0.7}},"~200":{"pg":{"n":200,"p50_ms":0.62,"p99_ms":0.89,"mean_ms":0.63}},"~1000":{"pg":{"n":77,"p50_ms":0.63,"p99_ms":0.85,"mean_ms":0.61}}},"tput":{"~200":{"join":{"per_s":989,"n":14837,"p50_ms":17.17,"p99_ms":45.49,"mean_ms":16.16},"lateral":{"per_s":1023,"n":15349,"p50_ms":16.62,"p99_ms":36.92,"mean_ms":15.61},"timeline":{"per_s":5720,"n":85797,"p50_ms":2.48,"p99_ms":8.1,"mean_ms":2.79}},"~1000":{"join":{"per_s":302,"n":4528,"p50_ms":51.07,"p99_ms":113.9,"mean_ms":53.0},"lateral":{"per_s":313,"n":4701,"p50_ms":49.97,"p99_ms":87.23,"mean_ms":51.05},"timeline":{"per_s":2923,"n":43846,"p50_ms":4.56,"p99_ms":16.13,"mean_ms":5.47}}}},"2":{"fan_pg":[{"bucket":"90","followers":96,"ms":5.9,"wal":15696},{"bucket":"90","followers":96,"ms":2.8,"wal":23936},{"bucket":"90","followers":90,"ms":3.5,"wal":14728},{"bucket":"900","followers":1095,"ms":7.3,"wal":198120},{"bucket":"900","followers":1098,"ms":5.1,"wal":180216},{"bucket":"900","followers":1100,"ms":5.6,"wal":191776},{"bucket":"9000","followers":10479,"ms":25.6,"wal":1922296},{"bucket":"9000","followers":9483,"ms":27.8,"wal":1791016},{"bucket":"celebrity","followers":66844,"ms":144.3,"wal":12691168}],"fan_redis":[{"bucket":"90","followers":96,"ms":6.0},{"bucket":"90","followers":96,"ms":3.1},{"bucket":"90","followers":90,"ms":2.3},{"bucket":"900","followers":1095,"ms":22.2},{"bucket":"900","followers":1098,"ms":17.8},{"bucket":"900","followers":1100,"ms":19.1},{"bucket":"9000","followers":10479,"ms":187.6},{"bucket":"9000","followers":9483,"ms":160.3},{"bucket":"celebrity","followers":66844,"ms":1103.3}],"post_only":{"90":0.9,"900":1.22,"9000":1.41,"celebrity":1.27},"load":{"s":54},"shape":{"following_p50_p90_p99":[74,205,473],"following_max":986,"following_avg":101.4,"users":100000,"followers_p50_p90_p99_p999":[86,99,130,2451],"followers_max":66844,"followers_avg":101.4,"follows_rows":10143476,"sizes":{"users":5922816,"follows":860176384,"posts":378249216}},"celebs":{"count":5,"ids":[2,4,1,3,5]},"read_on_read":{"~50":{"join":{"n":200,"p50_ms":1.84,"p99_ms":4.11,"mean_ms":1.89},"lateral":{"n":200,"p50_ms":0.78,"p99_ms":1.44,"mean_ms":0.82}},"~200":{"join":{"n":200,"p50_ms":2.48,"p99_ms":4.19,"mean_ms":2.54},"lateral":{"n":200,"p50_ms":2.22,"p99_ms":3.19,"mean_ms":2.27}},"~1000":{"join":{"n":77,"p50_ms":7.34,"p99_ms":11.64,"mean_ms":7.58},"lateral":{"n":77,"p50_ms":7.52,"p99_ms":10.67,"mean_ms":7.73}}},"plan_join":{"~50":{"rows_sorted":50.0,"shared_hit":148,"exec_ms":0.562},"~200":{"rows_sorted":50.0,"shared_hit":632,"exec_ms":2.838},"~1000":{"rows_sorted":50.0,"shared_hit":2999,"exec_ms":16.632}},"timeline_fill":{"readers":477,"rows":2248925,"s":18.71,"bytes":237248512},"read_timeline":{"~50":{"pg":{"n":200,"p50_ms":0.7,"p99_ms":1.14,"mean_ms":0.72}},"~200":{"pg":{"n":200,"p50_ms":0.82,"p99_ms":1.82,"mean_ms":0.83}},"~1000":{"pg":{"n":77,"p50_ms":0.63,"p99_ms":1.28,"mean_ms":0.68}}},"read_timeline_redis":{"lrange50":{"n":477,"p50_ms":0.18,"p99_ms":0.79,"mean_ms":0.21},"memory_800_ids":4834},"read_hybrid":{"~50":{"pg":{"n":200,"p50_ms":0.62,"p99_ms":1.43,"mean_ms":0.65}},"~200":{"pg":{"n":200,"p50_ms":0.6,"p99_ms":0.96,"mean_ms":0.61}},"~1000":{"pg":{"n":77,"p50_ms":0.62,"p99_ms":0.93,"mean_ms":0.62}}},"tput":{"~200":{"join":{"per_s":1263,"n":18949,"p50_ms":10.86,"p99_ms":31.01,"mean_ms":12.64},"lateral":{"per_s":1197,"n":17962,"p50_ms":13.31,"p99_ms":31.06,"mean_ms":13.34},"timeline":{"per_s":5229,"n":78437,"p50_ms":2.8,"p99_ms":9.02,"mean_ms":3.06}},"~1000":{"join":{"per_s":268,"n":4026,"p50_ms":52.34,"p99_ms":133.6,"mean_ms":59.64},"lateral":{"per_s":291,"n":4366,"p50_ms":52.22,"p99_ms":116.54,"mean_ms":55.0},"timeline":{"per_s":3164,"n":47460,"p50_ms":4.21,"p99_ms":14.97,"mean_ms":5.05}}}}},"E4":{"1":{"spread":{"c1":{"tps":1393,"p50_ms":0.615,"p99_ms":2.117,"failed":0,"entries":55692,"sum":0},"c16":{"tps":6723,"p50_ms":2.237,"p99_ms":4.979,"failed":0,"entries":268738,"sum":0},"c64":{"tps":5609,"p50_ms":10.961,"p99_ms":23.783,"failed":0,"entries":223972,"sum":0}},"hot":{"c1":{"tps":1440,"p50_ms":0.607,"p99_ms":1.934,"failed":0,"entries":57580,"sum":0},"c16":{"tps":1169,"p50_ms":9.448,"p99_ms":63.023,"failed":0,"entries":46746,"sum":0},"c64":{"tps":922,"p50_ms":47.094,"p99_ms":314.127,"failed":0,"entries":36930,"sum":0}},"bucket":{"c1":{"tps":1603,"p50_ms":0.545,"p99_ms":1.626,"failed":0,"entries":64098,"sum":0},"c16":{"tps":6394,"p50_ms":2.119,"p99_ms":7.026,"failed":0,"entries":255722,"sum":0},"c64":{"tps":4164,"p50_ms":9.713,"p99_ms":98.824,"failed":0,"entries":166594,"sum":0}},"append":{"c1":{"tps":1492,"p50_ms":0.586,"p99_ms":1.716,"failed":0,"entries":59686,"sum":0},"c16":{"tps":7486,"p50_ms":1.995,"p99_ms":4.532,"failed":0,"entries":299374,"sum":0},"c64":{"tps":6265,"p50_ms":9.815,"p99_ms":21.723,"failed":0,"entries":250086,"sum":0}},"read":{"merchant_entries":132215,"tail_entries":7172,"ms":{"sum_all":11.601,"snapshot_plus_tail":1.499,"stored_row":0.004}},"waits":{"lock_wait_avg":37.1,"active_avg":60.95,"samples":20}},"2":{"spread":{"c1":{"tps":1735,"p50_ms":0.52,"p99_ms":1.373,"failed":0,"entries":69378,"sum":0},"c16":{"tps":7380,"p50_ms":2.101,"p99_ms":3.773,"failed":0,"entries":295124,"sum":0},"c64":{"tps":5881,"p50_ms":10.572,"p99_ms":20.668,"failed":0,"entries":235010,"sum":0}},"hot":{"c1":{"tps":1851,"p50_ms":0.487,"p99_ms":1.347,"failed":0,"entries":74014,"sum":0},"c16":{"tps":1457,"p50_ms":7.666,"p99_ms":47.483,"failed":0,"entries":58282,"sum":0},"c64":{"tps":1039,"p50_ms":40.302,"p99_ms":309.753,"failed":0,"entries":41672,"sum":0}},"bucket":{"c1":{"tps":1877,"p50_ms":0.483,"p99_ms":1.251,"failed":0,"entries":75074,"sum":0},"c16":{"tps":6499,"p50_ms":2.081,"p99_ms":7.247,"failed":0,"entries":259948,"sum":0},"c64":{"tps":4568,"p50_ms":9.072,"p99_ms":85.517,"failed":0,"entries":182642,"sum":0}},"append":{"c1":{"tps":1999,"p50_ms":0.46,"p99_ms":1.093,"failed":0,"entries":79968,"sum":0},"c16":{"tps":8283,"p50_ms":1.879,"p99_ms":3.349,"failed":0,"entries":331300,"sum":0},"c64":{"tps":6612,"p50_ms":9.392,"p99_ms":19.916,"failed":0,"entries":264264,"sum":0}},"read":{"merchant_entries":139797,"tail_entries":7665,"ms":{"sum_all":11.594,"snapshot_plus_tail":1.535,"stored_row":0.004}},"waits":{"lock_wait_avg":31.15,"active_avg":62.7,"samples":20}}},"E5":{"1":{"schemas":{"100":{"schemas":{"tenants":100,"create_s":0.6,"new_tenants":100,"db_bytes":31168191,"pg_class":2915,"pg_attribute":14561,"catalog_bytes":13254656},"mem":{"touched":100,"cache_bytes":2840256,"backend_total_bytes":4689240},"mem_fresh_session":{"cache_bytes":748224},"migrate":{"tenants":100,"add_column_s":0.12,"create_index_s":0.14,"dump_schema_s":0.25,"dump_bytes":307948}},"1000":{"schemas":{"tenants":1000,"create_s":6.1,"new_tenants":900,"db_bytes":242341567,"pg_class":25515,"pg_attribute":117361,"catalog_bytes":60588032},"mem":{"touched":1000,"cache_bytes":22464336,"backend_total_bytes":28933656},"mem_fresh_session":{"cache_bytes":748224},"migrate":{"tenants":1000,"add_column_s":0.17,"create_index_s":0.4,"dump_schema_s":1.65,"dump_bytes":3120072}},"5000":{"schemas":{"tenants":5000,"create_s":27.0,"new_tenants":4000,"db_bytes":1191253695,"pg_class":126515,"pg_attribute":575361,"catalog_bytes":272220160},"mem":{"touched":5000,"cache_bytes":79136736,"backend_total_bytes":110091944},"mem_fresh_session":{"cache_bytes":748224},"migrate":{"tenants":5000,"add_column_s":0.46,"create_index_s":1.43,"dump_schema_s":4.99,"dump_bytes":15887858}}},"q":{"q_where":{"prepared":{"tps":21207,"p99_ms":1.782,"p50_ms":0.718,"failed":0,"err":""},"simple":{"tps":13135,"p99_ms":3.033,"p50_ms":1.163,"failed":0,"err":""}},"q_where_tx":{"prepared":{"tps":11816,"p99_ms":2.321,"p50_ms":1.311,"failed":0,"err":""},"simple":{"tps":7935,"p99_ms":3.384,"p50_ms":1.964,"failed":0,"err":""}},"q_rls":{"prepared":{"tps":11990,"p99_ms":2.394,"p50_ms":1.282,"failed":0,"err":""},"simple":{"tps":8088,"p99_ms":3.352,"p50_ms":1.939,"failed":0,"err":""}},"q_schema":{"prepared":{"tps":5317,"p99_ms":8.626,"p50_ms":2.929,"failed":0,"err":""},"simple":{"tps":5433,"p99_ms":5.858,"p50_ms":2.872,"failed":0,"err":""}}},"base":{"db_bytes":7935679,"pg_class":415},"shared":{"tasks_bytes":135340032,"rows":1000000},"rls":"ERROR:  unrecognized configuration parameter \"app.tenant_id\"\nBEGIN\n42\n200\n0\nCOMMIT\n1000000\n","dbs":{"create_s":26.4,"avg_db_bytes":8230591,"template_bytes":8025791}},"2":{"schemas":{"100":{"schemas":{"tenants":100,"create_s":0.6,"new_tenants":100,"db_bytes":31168191,"pg_class":2915,"pg_attribute":14561,"catalog_bytes":13254656},"mem":{"touched":100,"cache_bytes":2840256,"backend_total_bytes":4689240},"mem_fresh_session":{"cache_bytes":748224},"migrate":{"tenants":100,"add_column_s":0.11,"create_index_s":0.14,"dump_schema_s":0.26,"dump_bytes":307948}},"1000":{"schemas":{"tenants":1000,"create_s":5.9,"new_tenants":900,"db_bytes":242341567,"pg_class":25515,"pg_attribute":117361,"catalog_bytes":60588032},"mem":{"touched":1000,"cache_bytes":22464336,"backend_total_bytes":28933656},"mem_fresh_session":{"cache_bytes":748224},"migrate":{"tenants":1000,"add_column_s":0.16,"create_index_s":0.38,"dump_schema_s":1.53,"dump_bytes":3120072}},"5000":{"schemas":{"tenants":5000,"create_s":26.8,"new_tenants":4000,"db_bytes":1191253695,"pg_class":126515,"pg_attribute":575361,"catalog_bytes":272220160},"mem":{"touched":5000,"cache_bytes":79136736,"backend_total_bytes":110091944},"mem_fresh_session":{"cache_bytes":748224},"migrate":{"tenants":5000,"add_column_s":0.44,"create_index_s":1.52,"dump_schema_s":4.9,"dump_bytes":15887858}}},"q":{"q_where":{"prepared":{"tps":21335,"p99_ms":1.754,"p50_ms":0.72,"failed":0,"err":""},"simple":{"tps":13563,"p99_ms":3.042,"p50_ms":1.124,"failed":0,"err":""}},"q_where_tx":{"prepared":{"tps":12008,"p99_ms":2.232,"p50_ms":1.294,"failed":0,"err":""},"simple":{"tps":7939,"p99_ms":3.229,"p50_ms":1.979,"failed":0,"err":""}},"q_rls":{"prepared":{"tps":11278,"p99_ms":2.578,"p50_ms":1.356,"failed":0,"err":""},"simple":{"tps":7566,"p99_ms":3.384,"p50_ms":2.078,"failed":0,"err":""}},"q_schema":{"prepared":{"tps":5507,"p99_ms":8.138,"p50_ms":2.832,"failed":0,"err":""},"simple":{"tps":5485,"p99_ms":5.814,"p50_ms":2.876,"failed":0,"err":""}}},"base":{"db_bytes":7935679,"pg_class":415},"shared":{"tasks_bytes":135340032,"rows":1000000},"rls":"ERROR:  unrecognized configuration parameter \"app.tenant_id\"\nBEGIN\n42\n200\n0\nCOMMIT\n1000000\n","dbs":{"create_s":27.5,"avg_db_bytes":8228982,"template_bytes":8025791}}}};

  /* ---------- Pick a primary store (pk): rule-based guide ---------- */
  const PK = { _: "all", A: "rel", I: "multi", W: "low", S: "small", Q: "adhoc", X: "none", T: "pg" };
  const FAM = {
    rel: ["Relational", "PostgreSQL or MySQL"], doc: ["Document", "MongoDB"], wide: ["Wide-column", "Cassandra or DynamoDB"], kv: ["In-memory key-value", "Redis as the primary"]
  };
  /* each rule: [question, answer, {family: points}, reason shown when it helps or hurts the winner] */
  const RULES = [
    ["_", "all", { kv: -2 }, "Every byte lives in RAM, and the persistence settings that keep writes fast can lose the last second of them (V.3)"],
    ["A", "rel", { rel: 3, wide: -2, kv: -3 }, "Joins and secondary access paths are what a relational planner does; a query-first store needs one table per query"],
    ["A", "kv", { rel: 1, doc: 1, wide: 2, kv: 2 }, "Get and put by key fits every family; the other answers decide"],
    ["A", "series", { rel: 1, wide: 3, kv: -1 }, "Appends read back by key and time range are what partitions plus clustering columns were made for (V.12); PostgreSQL does it with a (key, time) index and partitions up to one node's limits"],
    ["A", "doc", { rel: 1, doc: 3, kv: -1 }, "Whole aggregates read and written by id map to one document each (V.5)"],
    ["I", "multi", { rel: 3, wide: -4, kv: -3 }, "Rules across several records need multi-row transactions or constraints; wide-column stores have neither across partitions, and Redis transactions don't roll back"],
    ["I", "single", { rel: 1, doc: 1, wide: 1 }, "Single-record rules are atomic in every family (a conditional write, a document update, an LWT on one partition)"],
    ["I", "none", { wide: 1, kv: 1 }, "With no invariants to protect, availability-first stores lose their main drawback"],
    ["W", "low", { rel: 2, wide: -1 }, "Under 5,000 writes a second one relational node has headroom (it did 6,000 to 20,000 here); a cluster would be cost without benefit"],
    ["W", "mid", { doc: 1, wide: 1 }, "Tens of thousands of writes a second is one big relational node at its limit, or a small cluster"],
    ["W", "high", { rel: -2, wide: 3, kv: 1 }, "Beyond one node's write rate a relational database needs sharding (IV.4); leaderless stores add nodes for writes"],
    ["S", "small", { rel: 1, kv: 1 }, "Under 1 TB fits on one node, and in memory for Redis"],
    ["S", "mid", { wide: 1, kv: -3 }, "Terabytes in RAM is expensive, and one relational node is getting heavy to back up and restore"],
    ["S", "big", { rel: -2, wide: 2, kv: -5 }, "Tens of terabytes means partitioning data across machines from day one"],
    ["Q", "known", { wide: 1, kv: 1 }, "Known queries let you model each one as a table or a key layout"],
    ["Q", "adhoc", { rel: 2, doc: 1, wide: -3, kv: -3 }, "New questions every month are answered by a new index in SQL; a query-first store needs a new table and a backfill each time"],
    ["T", "pg", { rel: 1 }, "The team already runs it, so the on-call cost is known"],
    ["T", "cloud", { wide: 1 }, "Managed-only teams can use DynamoDB, Atlas or a managed PostgreSQL alike; DynamoDB removes the most operations"],
    ["T", "dist", { wide: 1, doc: 1 }, "Someone can already repair and resize a cluster"]
  ];
  const ADD = {
    none: null,
    hot: ["Cache", "Redis in front, cache-aside with TTLs and stampede protection (V.2); the database stays the truth"],
    text: ["Search index", "Elasticsearch or OpenSearch fed by an outbox or CDC (V.13); first check whether PostgreSQL full-text search is enough at your size"],
    olap: ["Analytics copy", "a read replica for small reports; a columnar warehouse fed by CDC once scans over history slow the primary"]
  };
  function renderPk() {
    const score = { rel: 0, doc: 0, wide: 0, kv: 0 }, hits = [];
    RULES.forEach(r => { if (PK[r[0]] === r[1]) { Object.keys(r[2]).forEach(f => score[f] += r[2][f]); hits.push(r); } });
    const order = Object.keys(score).sort((a, b) => score[b] - score[a]);
    const win = order[0], second = order[1];
    const lo = Math.min(...Object.values(score)), hi = Math.max(...Object.values(score));
    $("#pkRows").innerHTML = order.map(f => row(FAM[f][0], FAM[f][1], hi === lo ? 1 : (score[f] - lo) / (hi - lo) * 0.9 + 0.1, (score[f] > 0 ? "+" : "") + score[f] + " points", f === win ? "ap-pick" : "")).join("");
    const add = ADD[PK.X];
    const close = score[win] - score[second] <= 1;
    $("#pkK").innerHTML = kpi("Primary store", FAM[win][0], FAM[win][1], "tc-ok") + kpi("Add", add ? add[0] : "nothing yet", add ? "derived, fed from the primary" : "until a measured need appears") +
      kpi("Margin", (score[win] - score[second]) + " points over " + FAM[second][0].toLowerCase(), close ? "close: argue it both ways" : "", close ? "tc-warn" : "");
    const pro = hits.filter(r => (r[2][win] || 0) > 0).map(r => r[3]);
    const con = hits.filter(r => (r[2][win] || 0) < 0).map(r => r[3]);
    const qn = { A: "main access pattern", I: "invariants", W: "writes at peak", S: "data in 3 years", Q: "queries", T: "team runs" };
    const swing = RULES.filter(r => r[0] !== "_" && PK[r[0]] !== r[1]).map(r => [r, (r[2][second] || 0) - (r[2][win] || 0)]).filter(x => x[1] >= 2).sort((x, y) => y[1] - x[1]).slice(0, 3)
      .map(([r]) => { const btn = document.querySelector("#pk" + r[0] + ' button[data-v="' + r[1] + '"]'); return qn[r[0]] + ": &ldquo;" + (btn ? esc(btn.textContent) : r[1]) + "&rdquo;"; });
    let t = "<b>Why " + FAM[win][0].toLowerCase() + ":</b> " + esc(pro.join(". ")) + ".";
    if (con.length) t += " <b>Against it:</b> " + esc(con.join(". ")) + ".";
    if (swing.length) t += " <b>Answers that would favour " + FAM[second][0].toLowerCase() + ":</b> " + swing.join(", ") + ".";
    if (add) t += " <b>Then add a " + add[0].toLowerCase() + ":</b> " + esc(add[1]) + ".";
    if (win === "kv") t += " Redis as the only store means every byte in RAM and a persistence setting you have chosen on purpose (V.3); most designs that land here keep a durable store behind it.";
    $("#pkOut").innerHTML = t;
  }

  /* ---------- One node's capacity (cap): recorded ---------- */
  let capC = "16", capR = "1";
  const CAP_W = [
    ["redirect", "URL shortener: redirect", "SELECT long_url … WHERE code = $1 on 10 million links", "read"],
    ["shorten", "URL shortener: new link", "INSERT … ON CONFLICT DO NOTHING (random code)", "write"],
    ["chat_read", "Chat: latest 50 messages", "… WHERE room_id = $1 ORDER BY id DESC LIMIT 50, 5 million messages", "read"],
    ["chat_send", "Chat: send a message", "INSERT into messages (room_id, id)", "write"],
    ["claim", "Booking: claim a seat", "UPDATE seats … WHERE … AND status = 'free', 1 million seats", "write"],
    ["transfer", "Ledger: transfer", "2 balance updates + 2 entries in one transaction", "write"],
    ["redis", "Redis GET", "10 million keys, 80-byte values, one core", "read"]];
  function capGet(r, w, c) {
    const d = DATA.E1[r];
    return w === "redis" ? d.redis["c" + c] : d.pg[w]["c" + c];
  }
  function renderCap() {
    const rows = CAP_W.map(w => [w, capGet(capR, w[0], capC)]);
    const mx = Math.max(...rows.map(x => x[1].tps));
    $("#capRows").innerHTML = rows.map(([w, v]) => row(w[1], esc(w[2]), v.tps / mx, nf(v.tps) + "/s<br>p99 " + f2(v.p99_ms) + " ms", w[0] === "redis" ? "tc-alt" : "")).join("");
    const d = DATA.E1[capR];
    const link = d.sizes.links, msg = d.sizes.messages;
    $("#capK").innerHTML = kpi("Bytes per link", nf((link.table_bytes + link.index_bytes) / link.rows), "table + index, 10 million rows") +
      kpi("Bytes per message", nf((msg.table_bytes + msg.index_bytes) / msg.rows), "table + primary key, 5 million rows") +
      kpi("Redis bytes per key", nf(d.redis.memory.used_memory / d.redis.memory.keys), "same 10 million links in RAM");
    const r1 = capGet(capR, "redirect", capC), t1 = capGet(capR, "transfer", capC), o = capGet(capR === "1" ? "2" : "1", "redirect", capC);
    let t;
    if (capC === "1") t = "One client at a time measures latency, not capacity: " + f2(capGet(capR, "redirect", "1").p50_ms) + " ms for a redirect at the median, almost all of it the round trip. The server is mostly idle.";
    else if (capC === "16") t = "Sixteen clients keep both database cores busy. The simple statements land at " + nf(capGet(capR, "chat_send", "16").tps) + " to " + nf(r1.tps) + " a second with a p99 near 2 ms; the ledger transfer does four writes and costs about three times as much. The other run gave " + nf(o.tps) + " redirects a second.";
    else t = "Sixty-four clients add no throughput (the cores were already busy) and multiply the tail: redirects went from about 2 ms to " + f2(r1.p99_ms) + " ms at p99 and transfers to " + f2(t1.p99_ms) + " ms. More connections than cores is queueing, which is why IV.2 pools them.";
    $("#capOut").innerHTML = t;
  }

  /* ---------- Back-of-the-envelope (env): computed, compared with cap's recorded numbers ---------- */
  const ENV = { u: "1000000", w: "10", r: "10", p: "5", b: "500", y: "3" };
  function renderEnv() {
    const u = +ENV.u, w = +ENV.w, r = +ENV.r, p = +ENV.p, b = +ENV.b, y = +ENV.y;
    const wAvg = u * w / 86400, wPeak = wAvg * p, rPeak = wPeak * r;
    const bytes = u * w * 365 * y * b;
    const d = DATA.E1["1"].pg;
    const insCap = Math.min(d.chat_send.c16.tps, DATA.E1["2"].pg.chat_send.c16.tps), txCap = Math.min(d.transfer.c16.tps, DATA.E1["2"].pg.transfer.c16.tps);
    const rdCap = Math.min(d.redirect.c16.tps, DATA.E1["2"].pg.redirect.c16.tps);
    const hit = 0.95, dbReads = rPeak * (1 - hit);
    const tb = bytes / 1e12;
    const wFrac = wPeak / insCap, rFrac = rPeak / rdCap;
    $("#envK").innerHTML = kpi("Writes at peak", sig(wPeak) + "/s", "average " + sig(wAvg) + "/s") + kpi("Reads at peak", sig(rPeak) + "/s", "with a 95% cache hit ratio: " + sig(dbReads) + "/s reach the database") +
      kpi("Data after " + y + " years", tb >= 1 ? f1(tb) + " TB" : nf(bytes / 1e9) + " GB", nf(u * w * 365 * y / 1e6) + " million rows, " + nf(b) + " B each with indexes");
    const rows = [
      ["Peak writes vs simple inserts", "one 2-vCPU node did " + nf(insCap) + "/s", wFrac],
      ["Peak writes vs ledger transfers", "one node did " + nf(txCap) + "/s", wPeak / txCap],
      ["Peak reads vs key lookups", "one node did " + nf(rdCap) + "/s", rFrac],
      ["Peak reads after the cache", "same node", dbReads / rdCap]];
    $("#envRows").innerHTML = rows.map(x => row(x[0], x[1], Math.min(1, x[2]), x[2] < 0.01 ? "&lt;1%" : nf(x[2] * 100) + "%", x[2] > 0.7 ? "tc-badrow" : "")).join("");
    let v;
    if (wFrac > 3 || tb > 20) v = "<b>Beyond one node.</b> " + (wFrac > 3 ? "Peak writes are " + f1(wFrac) + " times what one node did with simple inserts: shard the relational database by a key that keeps each invariant on one shard (IV.4), or pick a store that adds nodes for writes (V.9)." : "") + (tb > 20 ? " " + f1(tb) + " TB is past what you want to back up and restore as one node: partition by time and drop old partitions, move cold data out, or distribute." : "");
    else if (wFrac > 0.5 || rFrac > 0.5 || tb > 5) v = "<b>One node, at its limits.</b> A bigger machine (this one had 2 cores) buys a few times this, and replicas take reads; plan the split before you need it, and keep the key that you'd shard by in every primary key now.";
    else v = "<b>Fits one node with room.</b> Peak writes use " + nf(wFrac * 100) + "% of what 2 cores did. Spend the complexity budget on correctness, not distribution; add a replica for failover (IV.1), not for load.";
    $("#envOut").innerHTML = v + " The comparison uses the smaller of two runs, 16 clients, with all data in memory: real queries, bigger rows, disks and replication cost more, so treat anything above about 30% as a reason to measure your own workload.";
  }

  /* ---------- Short codes (sc): computed ---------- */
  const SC = { L: "7", N: "1e8" };
  function renderSc() {
    const L = +SC.L, N = +SC.N, space = Math.pow(62, L);
    const pNew = N / space, tries = 1 / (1 - Math.min(pNew, 0.999999));
    const x = N * (N - 1) / (2 * space), pAny = x > 50 ? 1 : -Math.expm1(-x);
    $("#scK").innerHTML = kpi("Possible codes", space >= 1e12 ? f1(space / 1e12) + " trillion" : f1(space / 1e9) + " billion", "62^" + L) +
      kpi("A new random code is taken", pNew < 1e-6 ? "1 in " + nf(1 / pNew) : (pNew * 100 < 0.01 ? (pNew * 100).toExponential(1) : f2(pNew * 100)) + "%", "expected tries per link " + (tries < 1.001 ? "1.00" : f2(tries)), pNew > 0.01 ? "tc-warn" : "") +
      kpi("Some pair of the " + (N >= 1e9 ? nf(N / 1e9) + " billion" : nf(N / 1e6) + " million") + " collides", pAny > 0.999 ? "certain" : (pAny * 100 < 0.01 ? "&lt;0.01%" : f1(pAny * 100) + "%"), "birthday bound, if nobody checks", pAny > 0.5 ? "tc-bad" : "");
    $("#scOut").innerHTML = pAny > 0.5 ? "Random codes of this length will collide, so the insert must be the check: a unique key on <code>code</code> and a retry on conflict (or <code>ON CONFLICT DO NOTHING</code> and try again). " + (pNew > 0.01 ? "With " + f1(pNew * 100) + "% of new codes already taken, retries are no longer rare: lengthen the codes." : "Retries stay rare: about " + f2((tries - 1) * 100) + " in 100 links needs one.")
      : "Collisions are unlikely at this size, but &ldquo;unlikely&rdquo; across billions of inserts is a matter of time: keep the unique key anyway.";
  }

  /* ---------- Flash sale (fs): recorded ---------- */
  let fsS = "holdpay", fsR = "1";
  const FS = {
    cond: ["Claim the seat", "seat-specific, no payment step", "UPDATE seats SET status = 'sold' … WHERE seat_no = $1 AND status = 'free'"],
    lockpay: ["Lock, pay, commit", "seat-specific, 100 ms payment inside the transaction", "BEGIN; SELECT … FOR UPDATE; call the payment provider; UPDATE; COMMIT"],
    holdpay: ["Hold, pay, confirm", "seat-specific, 100 ms payment outside any transaction", "UPDATE … SET status = 'held', held_until = now() + ttl WHERE status = 'free' OR held_until &lt; now(); pay; UPDATE … 'sold'"],
    bfu: ["Best available, FOR UPDATE", "first free seat, no payment step", "SELECT seat_no … WHERE status = 'free' ORDER BY seat_no LIMIT 1 FOR UPDATE; UPDATE"],
    skip: ["Best available, SKIP LOCKED", "first free unlocked seat", "… LIMIT 1 FOR UPDATE SKIP LOCKED; UPDATE"],
    counter: ["One counter row", "seat number = tickets sold so far", "UPDATE ticket_type SET sold = sold + 1 WHERE sold &lt; capacity RETURNING sold; INSERT ticket"],
    redis: ["Redis DECR gate", "Redis admits the first 5,000, PostgreSQL records them", "DECR stock:1 (≥ 0 admits); INSERT ticket"]
  };
  function renderFs() {
    const d = DATA.E2[fsR], x = d[fsS], o = DATA.E2[fsR === "1" ? "2" : "1"][fsS];
    const mx = Math.max(...Object.values(d).map(v => v.seats_per_s));
    $("#fsRows").innerHTML = Object.keys(FS).map(k => row(FS[k][0], FS[k][1], d[k].seats_per_s / mx, nf(d[k].seats_per_s) + " seats/s<br>sold out " + f1(d[k].sold_out_s) + " s", k === fsS ? "ap-pick" : (k === "lockpay" ? "tc-badrow" : ""))).join("");
    $("#fsK").innerHTML = kpi("Seats sold", nf(x.seats_sold) + " of 5,000", x.oversold ? x.oversold + " oversold" : "none oversold, none left held", "tc-ok") +
      kpi("Sale lasted", f1(x.sold_out_s) + " s", nf(x.seats_per_s) + " seats a second; other run " + f1(o.sold_out_s) + " s", fsS === "lockpay" ? "tc-bad" : "") +
      kpi("Buyer waited", "p50 " + nf(x.buyer_p50_ms) + " ms", "p99 " + nf(x.buyer_p99_ms) + " ms, worst " + nf(x.buyer_max_ms) + " ms", x.buyer_p99_ms > 1000 ? "tc-bad" : "") +
      kpi("Pool connections inside a transaction", fsS === "lockpay" ? x.max_conns_in_tx + " of 20" : "none during the payment", fsS === "lockpay" ? "every connection waited on the payment provider" : "", fsS === "lockpay" ? "tc-bad" : "");
    let t = "<code>" + FS[fsS][2] + "</code>. ";
    if (fsS === "cond") t += "The sale itself is one statement per try, and " + nf(x.conflicts) + " of " + nf(x.attempts) + " tries found their seat taken: most buyers wanted the front 1,000 seats. With no payment step this is the fastest seat-specific design, and it's the one III.5 showed can't oversell.";
    else if (fsS === "lockpay") t += "The row lock and the pool connection are held for the whole 100 ms payment, so 20 connections can sell at most 200 seats a second, and every buyer behind a locked seat waits for someone else's payment. The sale took " + f1(x.sold_out_s) + " s instead of about 10, and the slowest buyer waited " + f1(x.buyer_max_ms / 1000) + " s. With a 2 s provider the same pool would cap the sale at 10 seats a second (20 connections / 2 s).";
    else if (fsS === "holdpay") t += "The hold is one short statement; the payment runs with no transaction open, so the connection and the row are free for others. Declined payments released " + nf(x.declined) + " seats at once; " + nf(x.abandoned) + " buyers walked away mid-payment, their holds expired after 2 s (minutes in a real system), and " + nf(x.resold_after_expiry) + " of those seats were sold to someone else before the sale ended. No sweeper ran: the claim itself treats an expired hold as free.";
    else if (fsS === "bfu") t += "Every buyer asks for the same first free seat, so they queue on one row lock. When the holder commits, PostgreSQL re-checks the row, sees it's no longer free and moves on to the next seat in index order, which the buyer just ahead has usually locked by then: a convoy. The " + nf(x.empty) + " empty answers are the buyers who arrived after the last seat. It still sold out in about " + nf(x.sold_out_s) + " s because each transaction is two short statements; any work inside the transaction would be multiplied by the queue.";
    else if (fsS === "skip") t += "Each buyer skips the rows other transactions have locked and takes the next one, so 20 connections sell 20 seats at a time. The fastest PostgreSQL design, and the same trick as a job queue. The empty answers are the 15,000 buyers who arrived after the last seat.";
    else if (fsS === "counter") t += "One row counts all sales, so every purchase waits for the previous one to commit: it's III.5's conditional update on a single hot row. Fine for a few hundred sales a second, and the p99 shows the queue.";
    else t += "Redis decides who gets in (one atomic DECR, " + nf(x.seats_per_s) + " admissions a second in this client), and PostgreSQL only records the winners. The catch: two systems again. If the process dies between the DECR and the INSERT, a ticket is counted but not recorded; reconcile the counter from the table, or treat Redis as a gate in front of a conditional write that still enforces the limit.";
    $("#fsOut").innerHTML = t;
  }

  /* ---------- News feed (fd): recorded ---------- */
  let fdV = "read", fdG = "~200", fdA = "9000", fdR = "1";
  const FD_B = { "90": "about 100 followers", "900": "about 1,000", "9000": "about 10,000", celebrity: "the celebrity" };
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  function renderFd() {
    const d = DATA.E3[fdR];
    document.getElementById("fdGc").hidden = fdV !== "read" && fdV !== "tput";
    document.getElementById("fdAc").hidden = fdV !== "write";
    let rows = [], t = "";
    if (fdV === "read") {
      const g = fdG === "~1000" && fdV === "read" ? fdG : fdG;
      const r = [["Fan-out on read: one join", "follows &#8904; posts, top 50 by time", d.read_on_read[g].join],
        ["Fan-out on read: latest 50 per author", "LATERAL per followee, then top 50", d.read_on_read[g].lateral],
        ["Fan-out on write: timeline table", "50 rows by (owner, time), joined to posts", d.read_timeline[g].pg],
        ["Fan-out on write: Redis list", "LRANGE 0 49 of a capped list", d.read_timeline_redis.lrange50],
        ["Hybrid", "timeline rows + latest posts of followed celebrities", d.read_hybrid[g].pg]];
      const mx = Math.max(...r.map(x => x[2].p99_ms));
      rows = r.map(x => row(x[0], x[1], x[2].p99_ms / mx, "p50 " + f2(x[2].p50_ms) + " ms<br>p99 " + f2(x[2].p99_ms) + " ms"));
      const j = d.read_on_read[g].join, tl = d.read_timeline[g].pg;
      t = "Readers who follow " + (g === "~1000" ? "900 to 1,000 accounts (" + d.read_on_read[g].join.n + " such users exist)" : g.slice(1) + " accounts") + ". Merging at read time cost " + f2(j.p50_ms) + " ms at the median, and the plan touched " + nf(d.plan_join[g].shared_hit) + " buffers for one feed; the precomputed timeline cost " + f2(tl.p50_ms) + " ms whatever the reader follows. One reader at a time hides the real difference: see the throughput view.";
    } else if (fdV === "write") {
      const pg = d.fan_pg.filter(x => x.bucket === fdA), rd = d.fan_redis.filter(x => x.bucket === fdA);
      const f = med(pg.map(x => x.followers)), mpg = med(pg.map(x => x.ms)), mrd = med(rd.map(x => x.ms)), wal = med(pg.map(x => x.wal)), only = d.post_only[fdA];
      const mx = Math.max(mpg, mrd, only);
      rows = [row("Fan-out on read", "insert the post only", only / mx, f2(only) + " ms<br>1 row"),
        row("Fan-out on write: timeline table", "post + one row per follower, one transaction", mpg / mx, f1(mpg) + " ms<br>" + nf(f) + " rows, " + (wal > 1e6 ? f1(wal / 1e6) + " MB" : nf(wal / 1e3) + " KB") + " WAL", fdA === "celebrity" ? "tc-badrow" : ""),
        row("Fan-out on write: Redis lists", "LPUSH + LTRIM per follower, pipelined", mrd / mx, f1(mrd) + " ms<br>" + nf(f) + " lists", fdA === "celebrity" ? "tc-badrow" : "")];
      t = "An author with " + FD_B[fdA] + " (" + nf(f) + " followers" + (pg.length > 1 ? ", median of " + pg.length + " authors" : "") + "). Fan-out on write turns one post into " + nf(f) + " writes. " + (fdA === "celebrity" ? "For the celebrity that's " + f1(mpg) + " ms and " + f1(wal / 1e6) + " MB of WAL in PostgreSQL, " + nf(mrd) + " ms from our client into Redis, for one post. A celebrity posting a few times an hour, plus every account with 10,000 followers, is what fills the fan-out queue; that's why the hybrid design stops fanning out above a threshold." : "That's cheap at this size: the median account has " + nf(d.shape.followers_p50_p90_p99_p999[0]) + " followers, so the average post costs about 100 timeline writes.");
    } else {
      const r = d.tput[fdG === "~50" ? "~200" : fdG];
      const g = fdG === "~50" ? "~200" : fdG;
      const mx = Math.max(r.join.per_s, r.lateral.per_s, r.timeline.per_s);
      rows = [row("Fan-out on read: one join", "", r.join.per_s / mx, nf(r.join.per_s) + " feeds/s<br>p99 " + f1(r.join.p99_ms) + " ms"),
        row("Fan-out on read: latest 50 per author", "", r.lateral.per_s / mx, nf(r.lateral.per_s) + " feeds/s<br>p99 " + f1(r.lateral.p99_ms) + " ms"),
        row("Fan-out on write: timeline table", "", r.timeline.per_s / mx, nf(r.timeline.per_s) + " feeds/s<br>p99 " + f1(r.timeline.p99_ms) + " ms", "ap-pick")];
      t = "Sixteen connections for 15 s, readers who follow " + (g === "~1000" ? "900 to 1,000" : "about 200") + " accounts" + (fdG === "~50" ? " (the throughput test used the ~200 and ~1,000 groups)" : "") + ". The same two cores served " + f1(r.timeline.per_s / Math.max(r.join.per_s, r.lateral.per_s)) + " times as many feeds from precomputed timelines: a merge reads hundreds of index ranges per feed, a timeline reads one.";
    }
    $("#fdRows").innerHTML = rows.join("");
    const tf = d.timeline_fill;
    $("#fdK").innerHTML = kpi("Follow graph", nf(d.shape.follows_rows / 1e6) + " million edges", "100,000 users; median follows " + d.shape.following_p50_p90_p99[0] + ", max " + nf(d.shape.following_max)) +
      kpi("Biggest account", nf(d.shape.followers_max) + " followers", d.celebs.count + " accounts over 10,000; median " + d.shape.followers_p50_p90_p99_p999[0]) +
      kpi("Timeline storage", nf(tf.bytes / tf.rows) + " B per entry", "table + key; Redis: " + nf(d.read_timeline_redis.memory_800_ids) + " B per 800-id list");
    $("#fdOut").innerHTML = t;
  }

  /* ---------- Hot merchant account (hm): recorded ---------- */
  let hmC = "64", hmR = "1";
  const HM = {
    spread: ["No hot account", "random payer to random payee: the baseline", "UPDATE two balance rows (in id order) + INSERT two entries"],
    hot: ["One merchant balance row", "every payment updates the same row", "UPDATE accounts … WHERE id IN (payer, merchant) + INSERT two entries"],
    bucket: ["16 merchant sub-accounts", "payment picks one at random", "UPDATE payer and sub-account k + INSERT two entries"],
    append: ["Merchant side append-only", "payer's row checked and updated; merchant only gets an entry", "UPDATE payer + INSERT two entries; merchant balance = sum of entries"]
  };
  function renderHm() {
    const d = DATA.E4[hmR], o = DATA.E4[hmR === "1" ? "2" : "1"];
    const mx = Math.max(...Object.keys(HM).map(k => d[k]["c" + hmC].tps));
    $("#hmRows").innerHTML = Object.keys(HM).map(k => { const x = d[k]["c" + hmC]; return row(HM[k][0], HM[k][1], x.tps / mx, nf(x.tps) + "/s<br>p99 " + f1(x.p99_ms) + " ms", k === "hot" ? "tc-badrow" : ""); }).join("");
    const h = d.hot["c" + hmC], a = d.append["c" + hmC], rd = d.read;
    $("#hmK").innerHTML = kpi("Hot row", nf(h.tps) + " payments/s", "other run " + nf(o.hot["c" + hmC].tps) + "/s; " + (hmC === "64" ? "about " + nf(d.waits.lock_wait_avg) + " of 64 sessions waiting on a lock at any moment" : "p99 " + f1(h.p99_ms) + " ms"), "tc-bad") +
      kpi("Append-only", nf(a.tps) + " payments/s", f1(a.tps / h.tps) + " times the hot row", "tc-ok") +
      kpi("Reading the merchant balance", f2(rd.ms.snapshot_plus_tail) + " ms", "snapshot + " + nf(rd.tail_entries) + " newer entries; summing all " + nf(rd.merchant_entries) + ": " + f2(rd.ms.sum_all) + " ms");
    let t;
    if (hmC === "1") t = "One client is the same for every design: about " + nf(d.hot.c1.tps) + " payments a second, because nobody waits for anybody. The hot row only shows under concurrency.";
    else t = "At " + hmC + " clients every payment into the hot row waits for the previous one to commit, so the merchant row runs one transaction at a time, " + nf(h.tps) + " a second, while the same work spread over random accounts runs at " + nf(d.spread["c" + hmC].tps) + ". Sixteen sub-accounts bring most of it back (" + nf(d.bucket["c" + hmC].tps) + "/s); not touching a merchant row at all is fastest (" + nf(a.tps) + "/s), and moves the cost to the read: the balance becomes a sum, so keep a snapshot and add only the entries after it.";
    $("#hmOut").innerHTML = t;
  }

  /* ---------- Multi-tenant layouts (mt): recorded ---------- */
  let mtV = "schemas", mtR = "1";
  function renderMt() {
    const d = DATA.E5[mtR], o = DATA.E5[mtR === "1" ? "2" : "1"];
    const S = d.schemas;
    let rows = [], t = "";
    if (mtV === "schemas") {
      const ks = ["100", "1000", "5000"];
      const mx = Math.max(...ks.map(k => S[k].mem.cache_bytes));
      rows = ks.map(k => row(nf(+k) + " tenant schemas", nf(S[k].schemas.pg_class) + " relations; catalog " + nf(S[k].schemas.catalog_bytes / 1e6) + " MB", S[k].mem.cache_bytes / mx,
        nf(S[k].mem.cache_bytes / 1e6) + " MB cache<br>per busy session", k === "5000" ? "tc-badrow" : ""));
      t = "A session that queried one table in each of " + nf(5000) + " tenant schemas held " + nf(S["5000"].mem.cache_bytes / 1e6) + " MB of catalog cache, against " + f1(S["5000"].mem_fresh_session.cache_bytes / 1e6) + " MB for a new session. That memory is per connection: 100 pooled connections that each see every tenant would hold " + f1(S["5000"].mem.cache_bytes * 100 / 1e9) + " GB. Creating the tenants took " + f1(S["5000"].schemas.create_s) + " s for the last 4,000 (" + f1(S["5000"].schemas.create_s / 4000 * 1000) + " ms each).";
    } else if (mtV === "migrate") {
      const ks = ["100", "1000", "5000"];
      const mx = Math.max(...ks.map(k => S[k].migrate.add_column_s + S[k].migrate.create_index_s));
      rows = ks.map(k => row(nf(+k) + " tenants", "ADD COLUMN, then CREATE INDEX, in every schema", (S[k].migrate.add_column_s + S[k].migrate.create_index_s) / mx,
        f1(S[k].migrate.add_column_s) + " s + " + f1(S[k].migrate.create_index_s) + " s<br>pg_dump -s " + f1(S[k].migrate.dump_schema_s) + " s"));
      t = "One schema change is N schema changes, but at this size it wasn't the bottleneck: adding a nullable column to 5,000 tasks tables took " + f2(S["5000"].migrate.add_column_s) + " s and a small index on each " + f2(S["5000"].migrate.create_index_s) + " s, in one transaction (max_locks_per_transaction was raised to 256 so it fit; I.3 shows it failing at the default). Real tables with data, and locks held while each one rewrites or waits for traffic, multiply that. The tooling feels it first: a schema-only dump took " + f1(S["5000"].migrate.dump_schema_s) + " s and wrote " + f1(S["5000"].migrate.dump_bytes / 1e6) + " MB of DDL for 5,000 copies of five tables.";
    } else {
      const q = d.q, L = [["q_where", "Shared table, WHERE tenant_id", "the query names the tenant"], ["q_where_tx", "Shared table, WHERE + set_config", "same, inside BEGIN … COMMIT with the setting"], ["q_rls", "Shared table with row-level security", "policy: tenant_id = current_setting('app.tenant_id')"], ["q_schema", "Schema per tenant", "SET LOCAL search_path per transaction"]];
      const mx = Math.max(...L.map(x => q[x[0]].prepared.tps));
      rows = L.map(x => row(x[1], x[2], q[x[0]].prepared.tps / mx, nf(q[x[0]].prepared.tps) + "/s prepared<br>" + nf(q[x[0]].simple.tps) + "/s simple"));
      const rls = q.q_rls.prepared.tps, wtx = q.q_where_tx.prepared.tps, bare = q.q_where.prepared.tps;
      t = "Sixteen clients, one tenant's 20 newest tasks in one project, 5,000 tenants. The row-level security policy cost little: " + nf(rls) + " transactions a second against " + nf(wtx) + " for the same transaction with an explicit WHERE (0 to 6% across the two runs). What did cost was the transaction around it: setting the tenant needs BEGIN, set_config, the query and COMMIT, four round trips instead of one (" + nf(bare) + "/s for the bare query). Schema per tenant ran the same index scan on a 200-row table at " + nf(q.q_schema.prepared.tps) + "/s, less than half: every transaction switches search_path, so cached plans are thrown away and replanned, and prepared statements stop helping.";
    }
    $("#mtRows").innerHTML = rows.join("");
    $("#mtK").innerHTML = kpi("Disk per tenant schema", nf((S["5000"].schemas.db_bytes - d.base.db_bytes) / 5000 / 1e3) + " KB", "5 tables, 10 indexes, 200 tasks; " + nf((S["5000"].schemas.pg_class - d.base.pg_class) / 5000) + " relations each") +
      kpi("Database per tenant", nf(d.dbs.avg_db_bytes / 1e6) + " MB each", "100 created in " + f1(d.dbs.create_s) + " s; one connection pool each") +
      kpi("Shared table, 1 million tasks", nf(d.shared.tasks_bytes / 1e6) + " MB", "5,000 tenants in one table and two indexes");
    $("#mtOut").innerHTML = t;
  }

  /* ---------- Practice ---------- */
  const CARDS = [
    ["What are the six questions before you name a database?", "Access patterns; invariants and consistency; read/write ratio and peaks; size and growth; query flexibility; team and operations. Asked in that order, because the early answers rule out more."],
    ["What is a primary store, and what is a derived store?", "The primary is the system of record: invariants live there and everything else can be rebuilt from it. A derived store (cache, search index, timeline, analytics copy) is fed from the primary, may lag, and loses every disagreement."],
    ["What is polyglot persistence, and its main cost?", "Different stores for different jobs in one product (a term Fowler popularised in 2011). The cost is every pipeline that keeps the copies in step: lag, duplicates, backfills, monitoring and on-call."],
    ["When is a second store worth its pipeline?", "When the need is measured, the primary's own tools can't meet it, the copy may lag (or reads right after a write are routed around it), and it can be rebuilt from the primary by a team that owns the pipeline."],
    ["How far does one PostgreSQL node go?", "Two cores here did 13,000 to 26,000 key lookups and single-row writes a second at a p99 of 1.6 to 3 ms, and 6,400 to 7,200 four-statement transfers. Production machines have many more cores."],
    ["Why did 64 clients add nothing over 16?", "Two cores were already busy: extra connections only queue, so p99 went up three to five times. Pool connections to roughly the number of cores that do the work (IV.2)."],
    ["The four lines of a back-of-the-envelope estimate?", "Peak writes a second, peak reads a second, bytes per row including indexes, growth over the retention period. Then compare each with what one node does."],
    ["How should a URL shortener generate codes?", "Counter in base 62 scrambled by a bijection or handed out in blocks, or random codes with a unique key and a retry. Random codes need the unique key: at 7 characters, 100 million links make a collision somewhere near certain."],
    ["Why not count clicks on the link row?", "A viral link turns one row into a hot row: every click waits for the previous one's commit. Append click events and aggregate them, or count in Redis and flush."],
    ["How is chat storage partitioned at scale?", "By conversation and a time bucket, so no partition grows without bound (V.12). Discord: 12 Cassandra nodes in 2017, 177 by 2022, then 72 ScyllaDB nodes, by channel and a static time window."],
    ["Fan-out on write vs fan-out on read?", "On write: push each post id to every follower's timeline, so a read is one key; writes multiply by followers. On read: store the post once and merge followed accounts at read time; cheap writes, expensive reads."],
    ["What does the hybrid feed design do?", "Fans out posts of ordinary accounts on write, and merges the few accounts above a follower threshold in at read time. Here the hybrid read stayed at about 0.6 ms."],
    ["What did one celebrity post cost with fan-out on write?", "About 67,000 timeline rows, 140 ms and 12.7 MB of WAL in PostgreSQL, about a second into Redis from one client, against about 1 ms to store the post alone."],
    ["Why hold a seat instead of locking it through payment?", "A lock held across a 100 ms payment pins the row and the connection: 20 connections sell at most 200 seats a second. The sale took 42 to 43 s instead of about 10."],
    ["How does a seat hold expire without a sweeper?", "The claim treats an expired hold as free: UPDATE … WHERE status = 'free' OR held_until < now(). About 300 seats of walked-away buyers were resold that way during the sale."],
    ["FOR UPDATE vs SKIP LOCKED for best available?", "FOR UPDATE makes every buyer queue on the same first free row, then move on and queue again: a convoy. SKIP LOCKED gives each buyer the next unlocked seat: 2.2 to 2.6 times faster in the recorded sale, about 10 times in the lab."],
    ["Why is one merchant balance row a problem?", "Every payment into it waits for the previous one's commit, so throughput is one row's commit rate (about 900 to 1,500 a second here), whatever the hardware. Fix: sub-accounts, or append-only entries with snapshot balances."],
    ["How does an append-only ledger read a balance fast?", "Keep a snapshot (balance up to entry n) and sum only the entries after it, with an index on (account_id, id) INCLUDE (amount)."],
    ["Shared tables, schema per tenant or database per tenant?", "Shared tables with tenant_id leading every key (and RLS as a net) for many tenants; schema per tenant for a few hundred at most; database per tenant for the few largest or regulated ones."],
    ["What does schema per tenant cost at thousands of tenants?", "Relations and catalog grow with tenants × tables, every migration runs N times, and each connection's catalog cache grows with the tenants it touches."]
  ];
  const QS = [
    { id: "cd-q1", type: "single", diff: 1, stem: "<p>An interviewer asks which database you'd use for a new product. What should you say first?</p>",
      options: [["The store you know best, then why it fits", "Familiarity is the tie-breaker (question six), not the starting point."],
        ["Questions about the main reads and writes and the rules that must never break", "Correct. Access patterns and invariants rule out more stores than any other question, and asking shows the interviewer how you'll reason."],
        ["A distributed store, so it scales later", "Scale is question four, and most products never outgrow one node; a cluster you don't need is cost without benefit."],
        ["Whether it should be SQL or NoSQL", "That's a conclusion, not a question: it follows from the access patterns and invariants."]], correct: [1],
      explain: "<p>The order matters: access patterns, invariants, ratio and peaks, size, query flexibility, team. Then one primary store, then derived stores only for measured needs.</p>" },
    { id: "cd-q2", type: "single", diff: 2, stem: "<p>A product expects 1 million daily users writing 10 rows a day, with a 5&times; peak and 10 reads per write. Two PostgreSQL cores did about 19,000 single-row inserts and 22,000 key lookups a second in this lesson. What's the honest conclusion?</p>",
      options: [["It needs sharding from day one", "Peak writes are under 600 a second, a few percent of two cores."],
        ["It needs a wide-column store for the writes", "There's nothing here one node can't carry many times over."],
        ["One node with a replica for failover, and capacity to spare", "Correct. About 580 writes and 5,800 reads a second at peak: a few percent of the writes and about a quarter of the reads that two cores handled, before any cache."],
        ["It can't be decided without a benchmark of the exact schema", "You should measure before relying on it, but the estimate is three orders of magnitude from the limit; it already decides the architecture."]], correct: [2],
      explain: "<p>1,000,000 &times; 10 / 86,400 &asymp; 116 writes a second on average, 580 at peak; reads 5,800 at peak. Spend the complexity budget on correctness, not distribution.</p>" },
    { id: "cd-q3", type: "single", diff: 2, stem: "<p>A ticket service locks the seat row with <code>SELECT … FOR UPDATE</code>, calls the payment provider (100 ms), then updates and commits. It uses a pool of 20 database connections. During an on-sale, what limits it?</p>",
      options: [["Nothing: PostgreSQL handles thousands of updates a second", "The database isn't the bottleneck; the transactions are open while nothing runs in them."],
        ["Deadlocks between buyers", "Each buyer locks one seat at a time, so there's no lock cycle."],
        ["Overselling, because two buyers can lock the same seat", "FOR UPDATE prevents that; the problem is speed."],
        ["Each sale pins a connection and a row lock for the payment, so at most about 200 sales a second, and buyers of a locked seat wait for someone else's payment", "Correct. We measured 116 to 118 seats a second and a sale that took 42 to 43 s instead of about 10 with holds; the slowest buyers waited over 3 s."]], correct: [3],
      explain: "<p>Hold the seat in one short statement with an expiry, pay with no transaction open (with an idempotency key), then confirm with a conditional update that succeeds only if the buyer still holds the seat.</p>" },
    { id: "cd-q4", type: "single", diff: 2, stem: "<p>Seats are sold &ldquo;best available&rdquo;: each buyer takes the lowest-numbered free seat with <code>SELECT … WHERE status = 'free' ORDER BY seat_no LIMIT 1 FOR UPDATE</code>. Under 20 concurrent buyers, what happens?</p>",
      options: [["They queue on the same row; when the holder commits, each waiter re-checks it, moves to the next free seat and usually waits again", "Correct. A convoy: the sale runs about one buyer at a time. SKIP LOCKED was 2.2 to 2.6 times faster in the recorded sale (our client limited it) and about 10 times in the lab."],
        ["Each gets a different seat because FOR UPDATE picks unlocked rows", "That's SKIP LOCKED. Plain FOR UPDATE waits."],
        ["Two buyers get the same seat", "No: the lock and the re-check prevent it. The problem is queueing."],
        ["PostgreSQL raises a serialization error", "Not at Read Committed; it waits and re-checks."]], correct: [0],
      explain: "<p><code>FOR UPDATE SKIP LOCKED</code> lets each buyer take the next unlocked free seat, the same pattern as a job queue.</p>" },
    { id: "cd-q5", type: "single", diff: 2, stem: "<p>In a fan-out-on-write news feed, which event is the most expensive write?</p>",
      options: [["A user with 1,000 followed accounts opening the app", "That's a read, and with precomputed timelines it's one key."],
        ["A new user following 100 accounts", "A few rows in the follow graph and a timeline backfill."],
        ["An ordinary user posting", "About 100 timeline writes here, a few milliseconds."],
        ["An account with tens of thousands of followers posting", "Correct. The celebrity's one post was about 67,000 timeline rows, 140 ms and 12.7 MB of WAL in PostgreSQL, about a second into Redis. Hybrid designs merge such accounts at read time instead."]], correct: [3],
      explain: "<p>Fan-out on write moves the cost from the read to the write and multiplies it by the follower count. The distribution of followers is skewed, so a few accounts dominate the write load.</p>" },
    { id: "cd-q6", type: "single", diff: 2, stem: "<p>A payments ledger updates a merchant's balance row in every payment transaction. Throughput stops growing at about a thousand payments a second, whatever the number of workers. What's the cause, and the fix?</p>",
      options: [["The disk is too slow; use faster storage", "The limit is the lock queue on one row, not I/O."],
        ["Every payment waits for the previous commit on the same row; split the merchant into sub-accounts or stop updating its row and derive the balance from entries", "Correct. Both remove the single serialization point; an append-only merchant side keeps the balance as a snapshot plus newer entries."],
        ["Too few connections; raise max_connections", "More connections only lengthen the queue on that row."],
        ["Missing index on entries", "Inserts don't need it; the update of one row is the bottleneck."]], correct: [1],
      explain: "<p>A hot row caps throughput at its commit rate. The same applies to ticket counters, click counts and inventory for one product.</p>" },
    { id: "cd-q7", type: "multi", diff: 2, stem: "<p>Which are signs that a second (derived) store is justified? Select all that apply.</p>",
      options: [["A measured need the primary's own tools (an index, a replica, a materialized view) can't meet", "Correct."],
        ["The data in it may be seconds old without harming users, or reads right after a write are routed to the primary", "Correct: a derived store lags."],
        ["It can be rebuilt from the primary", "Correct: that's what makes it derived and recoverable."],
        ["It is faster in a vendor benchmark", "A benchmark of someone else's workload isn't a need; measure yours."],
        ["The data must never disagree with the primary, even briefly", "Then it isn't a derived store; it's a second system of record, with VI.4's problems."]], correct: [0, 1, 2],
      explain: "<p>Every derived store needs a feed (outbox or CDC), idempotent consumers, monitoring of its lag and a rebuild path. If the copy can't lag, don't make a copy.</p>" },
    { id: "cd-q8", type: "single", diff: 3, stem: "<p>A SaaS product puts each of its 5,000 tenants in its own PostgreSQL schema. Which problem grows fastest with the number of tenants?</p>",
      options: [["Query latency for a single tenant", "Each tenant's tables are small; a single query stays fast."],
        ["Disk space for data", "Data is the same either way; only the empty-schema overhead grows."],
        ["Catalog size, per-connection cache memory and the time to run each migration N times", "Correct. The recorded runs show all three growing with tenants; shared tables change once and keep the catalog small."],
        ["Row-level security overhead", "Schema per tenant doesn't use RLS."]], correct: [2],
      explain: "<p>Shared tables with <code>tenant_id</code> leading every key, row-level security as a safety net, and dedicated databases only for the few largest or regulated tenants.</p>" },
    { id: "cd-q9", type: "single", diff: 2, stem: "<p>Random 7-character base-62 codes for a URL shortener with 100 million links. Which statement is right?</p>",
      options: [["Collisions are impossible in practice: there are 3.5 trillion codes", "Any one new code is taken 1 time in 35,000, but across 100 million codes some pair collides with near certainty (the birthday bound)."],
        ["Some codes collide; a unique key and a retry on conflict handle it cheaply", "Correct. About 1 insert in 35,000 needs a retry."],
        ["Use an MD5 of the URL instead: hashes don't collide", "Truncating a hash to 7 characters collides exactly like random codes."],
        ["Use a sequence; it's safe to expose", "A plain sequence lets anyone enumerate links; scramble it or hand out blocks."]], correct: [1],
      explain: "<p>Pairs grow with n&sup2;: n(n&minus;1)/2 pairs over 62<sup>7</sup> codes. The unique constraint makes the insert itself the check.</p>" },
    { id: "cd-q10", type: "single", diff: 3, stem: "<p>Your team proposes: messages in Cassandra, users in PostgreSQL, search in Elasticsearch, a Redis cache, for a chat app expected to store 10 million messages a day. What's the strongest objection?</p>",
      options: [["Cassandra can't store chat messages", "It can, partitioned by conversation and time bucket (V.12)."],
        ["Elasticsearch can't index chat", "It can, fed by CDC."],
        ["Redis is unnecessary for a chat app", "Maybe, but it's not the biggest cost."],
        ["Ten million messages a day is about 2 GB a day and a few hundred writes a second, which one PostgreSQL node handles; four stores mean three pipelines and four on-call runbooks for no measured need", "Correct. Start with PostgreSQL (conversation_id, message_id) and monthly partitions; move messages when write rate or size say so."]], correct: [3],
      explain: "<p>Split when a measured need appears; keep the key you'd partition by (conversation_id) in every primary key from the start so the move is possible.</p>" }
  ];
  const OES = [
    { id: "cd-oe1", code: "D", label: "Design", diff: 3, prompt: "Design the data layer for a ticket booking system.",
      model: "<p><b>Middle:</b> Events, seats, orders, payments and tickets in PostgreSQL. The rule that a seat is sold once lives in the database: a conditional update (<code>UPDATE seats SET status = 'held' … WHERE status = 'free'</code>) or a unique key on <code>(event_id, seat_no)</code>, never a check in application code. A buyer holds a seat for a few minutes while paying, then the order is confirmed or the hold released. Seat maps can come from a cache because the hold re-checks the seat.</p><p><b>Senior:</b> Ask first: seated or general admission, how long holds last, the peak (an on-sale with 20,000 buyers for 5,000 seats), the payment provider's latency. The hold is one short statement with <code>held_until</code>, and the claim treats an expired hold as free, so abandoned holds come back without a sweeper (about 300 seats resold that way in our sale). The payment runs with no transaction open and an idempotency key; confirmation succeeds only if the buyer still holds the seat, otherwise refund (VI.4's saga logic). Never hold a row lock through the payment: with a 100 ms provider and 20 connections we measured 116 to 118 seats a second and a 43 s sale, against about 10 s with holds. Best available uses <code>FOR UPDATE SKIP LOCKED</code> (2.2 to 2.6 times plain FOR UPDATE). For spikes, admission control in front (a waiting room or a Redis counter), the invariant still in the conditional write. Shard by <code>event_id</code> only if many big events overlap. Monitor holds outstanding, hold expiries, idle-in-transaction sessions and payment-confirm mismatches.</p>",
      must: ["Invariant enforced by the database", "Holds with expiry"], nice: ["Seat map from a cache", "Idempotent payment"], senior: ["No lock across the payment call", "Expired hold reclaimed by the claim", "Admission control for on-sales", "SKIP LOCKED for best available"], flags: ["\"Check availability, then insert\" in application code", "\"Use Redis as the source of truth for seats\" with no durable record"], follow: ["What if the payment succeeds after the hold expired?", "How do you show a live seat map to 50,000 people?", "What changes for general admission?"] },
    { id: "cd-oe2", code: "D", label: "Design", diff: 2, prompt: "Which database would you use for a URL shortener, and why?",
      model: "<p><b>Middle:</b> It's a key-value workload: get the URL by code, many reads per write. Any store works; I'd use PostgreSQL (or DynamoDB if the team only runs managed AWS services) with <code>code</code> as the primary key, and a cache or CDN in front for popular codes. Codes: random base-62 with a unique key and retry, or a counter encoded in base 62.</p><p><b>Senior:</b> Numbers decide it: two PostgreSQL cores served 22,000 to 26,000 redirects a second at a p99 of about 2 ms, and a link with its index cost about 160 bytes, so a billion links is 160 GB: one node and a replica. Code generation is the real design: a counter is short and collision-free but enumerable, so scramble it with a bijection or allocate blocks per server; random codes collide by the birthday bound (at 7 characters, 100 million links make a collision near certain while each insert retries only 1 time in 35,000), so the unique key is mandatory. A 301 is cached by browsers and hides clicks; a 302 counts them. Clicks go to an event log or Redis counters aggregated into an analytics store, never <code>clicks = clicks + 1</code> on the link row, which becomes a hot row for a viral link.</p>",
      must: ["Key-value access, read-heavy", "Unique key on the code"], nice: ["Cache/CDN for hot codes", "Base 62 counter vs random"], senior: ["Numbers: one node is enough", "Birthday bound", "Clicks off the hot row", "301 vs 302"], flags: ["\"Cassandra, because it scales\" with no numbers", "\"Hashes don't collide\""], follow: ["How do you support custom aliases?", "How would you expire links?"] },
    { id: "cd-oe3", code: "C", label: "Comparison", diff: 2, prompt: "Fan-out on write or fan-out on read for a news feed?",
      model: "<p><b>Middle:</b> Fan-out on read stores each post once and merges the followed accounts' posts when a feed is opened: cheap writes, expensive reads. Fan-out on write pushes each post id into every follower's timeline (a Redis list, say): reads are one key, writes multiply by the follower count. Feeds are read far more than written, so fan-out on write usually wins, with a hybrid for celebrities.</p><p><b>Senior:</b> Measured on one node: merging at read time cost about 2 ms for readers following 200 accounts and 7 ms at 1,000, and under 16 connections served about 1,000 and 300 feeds a second, against 5,000 to 5,700 and about 2,900 from precomputed timelines. The write side: an ordinary post was about 100 timeline rows and a few milliseconds, the celebrity's was 67,000 rows, 140 ms and 12.7 MB of WAL, about a second into Redis. So: fan out on write for accounts below a follower threshold, merge accounts above it at read time (Twitter described this in 2012 with 800-entry Redis timelines), skip inactive users and rebuild their timelines on login, feed the fan-out worker from the change stream, and treat timelines as derived data you can recompute.</p>",
      must: ["Both definitions and their cost side", "Read-heavy, so precompute"], nice: ["Redis lists capped", "Feeds may lag"], senior: ["Celebrity threshold hybrid", "Skip inactive users", "Numbers for both sides", "Timelines are derived, rebuildable"], flags: ["\"Fan-out on write for everyone\" without the celebrity problem", "\"Run the join on every open\" at large scale"], follow: ["How do you handle a user who follows 5,000 accounts?", "How do deletes propagate?"] },
    { id: "cd-oe4", code: "W", label: "Mechanism", diff: 2, prompt: "When is it worth adding a second database next to the primary one, and what does it cost?",
      model: "<p><b>Middle:</b> When the primary can't serve a need well: full-text search with relevance, very hot reads, heavy analytics. The second store gets a copy of the data, so you need a way to keep it in sync and accept that it lags. Don't update both from application code: use an outbox or CDC.</p><p><b>Senior:</b> Four conditions: the need is measured, the primary's own tools (an index, a materialized view, a replica, full-text search, partitions) were tried or clearly can't reach it, the copy may lag or reads after a write are routed to the primary, and it can be rebuilt from the primary. The cost is concrete: a pipeline (an outbox relay at 25 ms median delay, or a CDC slot that holds WAL while its reader is down, about 25 GB a day at 600 updates a second in V.13), at-least-once delivery so idempotent, versioned consumers, a backfill and reindex procedure, lag monitoring, and someone on call. Dual writes from the application are the anti-pattern: about 10,000 of 100,000 products wrong after one 30-second restart in V.13. If the copy can't lag, it's not derived, it's a second system of record, and cross-store invariants need sagas.</p>",
      must: ["Measured need first", "Copy lags; sync via outbox or CDC"], nice: ["Try the primary's own tools", "Rebuild path"], senior: ["Numbers on the pipeline's cost", "Idempotent, versioned consumers", "Derived vs second system of record"], flags: ["\"Just write to both from the service\"", "\"Each microservice should pick its favourite database\" without the sync cost"], follow: ["How would you reindex the search store without downtime?", "How do users see their own write if search lags?"] },
    { id: "cd-oe5", code: "D", label: "Design", diff: 3, prompt: "Design the storage for a payments ledger, including a merchant that receives thousands of payments a second.",
      model: "<p><b>Middle:</b> A relational database with double-entry bookkeeping: every movement is a transaction with entries that sum to zero, entries are append-only (corrections are new entries), and each customer balance is updated in the same transaction with a check that it can't go negative. Idempotency keys make retries safe.</p><p><b>Senior:</b> The merchant's balance row is a hot row: every payment waits for the previous one's commit, so it caps throughput at one row's commit rate: 900 to 1,500 payments a second on two cores, against 6,400 to 8,300 without the hot row. Two fixes: split the merchant into sub-accounts picked at random (balance = their sum), or stop updating the merchant's row at all, since there's no overdraft to check on the receiving side, and derive its balance from entries with a periodic snapshot plus the entries after it. The payer's row still carries the funds check. Keep the ledger immutable and auditable; reconcile daily against the payment provider; feed reporting from CDC into an analytics store rather than querying the primary. Don't put money in a store without multi-row transactions.</p>",
      must: ["Double entry, append-only", "Balance check in the same transaction"], nice: ["Idempotency keys", "Reconciliation"], senior: ["Hot merchant row and its fix", "Snapshot plus tail for balances", "Reporting off the primary"], flags: ["\"Store only balances, update them in place\"", "\"Eventually consistent balances are fine\" for payers"], follow: ["How do you correct a wrong entry?", "How would you shard this when it outgrows one node?"] }
  ];
  const WRONG = [
    ["We'll use Cassandra because it scales.", "Scale is one of six questions, and most products never pass one node. Without the access patterns and the invariants, \"scales\" picks the store that holds your rules worst."],
    ["NoSQL is faster than SQL.", "For a key lookup, two PostgreSQL cores did 22,000 to 26,000 a second at about 2 ms p99. Speed depends on the access pattern and the data's shape, not the label."],
    ["Each microservice picks the database that fits it best.", "Every extra store is a pipeline, a lag, a backfill and an on-call rotation. Fit is worth it only for a measured need."],
    ["Write to the database and to the search index from the service.", "That's a dual write: it lost or corrupted data under every failure measured in V.13 and VI.4. Use an outbox or CDC."],
    ["The cache is always in sync because we update it on every write.", "Concurrent writers, failed deletes and restarts make it disagree; design for staleness with TTLs and treat the database as the truth."],
    ["Lock the seat while the customer pays, so nobody else can take it.", "The row and the connection stay pinned for the payment's duration: the sale took 42 to 43 s instead of about 10. Hold with an expiry instead."],
    ["Check whether the seat is free, then insert the booking.", "Two buyers pass the check together (III.5). The database must enforce it: a conditional update or a unique key."],
    ["Fan out every post to every follower.", "One celebrity post was 67,000 writes and 12.7 MB of WAL here. Above a follower threshold, merge at read time."],
    ["Keep the merchant's balance in one row and update it per payment.", "One row is one commit at a time: 900 to 1,500 payments a second here, against 6,400 to 8,300 without the hot row. Sub-accounts or append-only entries."],
    ["A schema per tenant keeps tenants isolated, so it's the safe default.", "At thousands of tenants the catalog, per-connection memory and every migration grow with the count. Shared tables with tenant_id and RLS are the default."],
    ["Random codes are long enough that collisions won't happen.", "The birthday bound makes some collision near certain at 100 million 7-character codes. Keep the unique key and retry."],
    ["We'll add more connections to get more throughput.", "On two busy cores, 64 clients added nothing over 16 and tripled to quintupled p99. Pool to the cores that do the work."]
  ];

  Course.lesson({
    id: "m06-l05",
    setup() {
      Object.keys(PK).filter(k => k !== "_").forEach(k => segInit("pk" + k, PK[k], v => { PK[k] = v; renderPk(); })); renderPk();
      segInit("capC", capC, v => { capC = v; renderCap(); }); segInit("capR", capR, v => { capR = v; renderCap(); }); renderCap();
      [["envU", "u"], ["envW", "w"], ["envR", "r"], ["envP", "p"], ["envB", "b"], ["envY", "y"]].forEach(([id, k]) => segInit(id, ENV[k], v => { ENV[k] = v; renderEnv(); })); renderEnv();
      segInit("scL", SC.L, v => { SC.L = v; renderSc(); }); segInit("scN", SC.N, v => { SC.N = v; renderSc(); }); renderSc();
      segInit("fdV", fdV, v => { fdV = v; renderFd(); }); segInit("fdG", fdG, v => { fdG = v; renderFd(); }); segInit("fdA", fdA, v => { fdA = v; renderFd(); }); segInit("fdR", fdR, v => { fdR = v; renderFd(); }); renderFd();
      segInit("hmC", hmC, v => { hmC = v; renderHm(); }); segInit("hmR", hmR, v => { hmR = v; renderHm(); }); renderHm();
      segInit("fsS", fsS, v => { fsS = v; renderFs(); }); segInit("fsR", fsR, v => { fsR = v; renderFs(); }); renderFs();
      segInit("mtV", mtV, v => { mtV = v; renderMt(); }); segInit("mtR", mtR, v => { mtR = v; renderMt(); }); renderMt();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
