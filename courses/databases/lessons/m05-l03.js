/* Lesson V.3 (m05-l03): Redis persistence, replication and cluster.
 * Widgets: what a crash loses (cr), throughput by persistence setting (fs), slow disk (sl), restart time (ld),
 * fork and copy-on-write (cw), failover data loss (rl), Sentinel failover timeline (sn), split brain (sb),
 * key slot calculator (ks), cluster failover (cf), slot migration (mg).
 * Recorded on 2026-12-20 with Redis 8.12.2 (docker redis:8.12.2), default settings unless named, one 4 vCPU VM with 16 GB;
 * clients on the same VM (Python 3.13, redis-py 6.4, redis-benchmark). fsync on this disk: 0.07 ms median; slower disks
 * simulated with an LD_PRELOAD library that sleeps before every fsync/fdatasync.
 * cr: one client INCR as fast as possible, SIGKILL after 20 s (95 s for RDB), restart, GET; two runs.
 * fs: redis-benchmark -t set -d 100, ~6 s per run, two runs; mean of runs in the bar.
 * sl: 20 benchmark clients + a probe SET every 1 ms for 15 s; slowest probe per second.
 * ld: 10,000,000 keys written twice (20,000,000 SETs), restart from each file, load time from the server log; two runs.
 * cw: DEBUG-free load of 2.5/5/10 million 300-byte values; BGSAVE idle / 50 clients on 10,000 keys / 50 clients on all keys.
 * rl: primary + replica through a delay proxy; INCR loop, kill primary (and the proxy for "host lost") after 10 s; three runs.
 * sn: 3 Sentinels quorum 2, primary + 2 replicas, INCR every 10 ms through redis-py Sentinel, kill primary; two runs.
 * sb: primary on two networks, cut from Sentinels/replicas for 30 s while a client keeps writing to it; two runs.
 * cf: 3 primaries + 3 replicas, one client thread per primary writing every 10 ms, kill one primary; two runs.
 * mg: 3 primaries, one slot with 100,000 keys of 1 KB moved while a client reads/writes/MGETs keys of that slot; two runs. */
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
  function mb(b) { return b >= 1073741824 ? f2(b / 1073741824) + " GB" : (b >= 1048576 ? nf(b / 1048576) + " MB" : nf(b / 1024) + " KB"); }

  const CR = {"none":[{"acked":347999,"lost":347999,"lost_s":20.13},{"acked":354158,"lost":354158,"lost_s":20.11}],"rdb":[{"acked":1661524,"lost":612971,"lost_s":35.09},{"acked":1670230,"lost":622804,"lost_s":35.47}],"aof-no":[{"acked":364855,"lost":0,"lost_s":0.0},{"acked":335840,"lost":0,"lost_s":0.0}],"aof-everysec":[{"acked":349290,"lost":0,"lost_s":0.0},{"acked":331041,"lost":0,"lost_s":0.0}],"aof-always":[{"acked":153049,"lost":-1,"lost_s":-0.0},{"acked":147001,"lost":-1,"lost_s":-0.0}]};
  const FS = {"none|0|1":{"rps":[22804,23786],"p50":[0.039,0.039],"p99":[0.079,0.063]},"none|0|50":{"rps":[142465,127039],"p50":[0.191,0.207],"p99":[0.447,0.575]},"rdb|0|1":{"rps":[24313,23902],"p50":[0.039,0.039],"p99":[0.071,0.071]},"rdb|0|50":{"rps":[134997,139168],"p50":[0.199,0.191],"p99":[0.503,0.607]},"aof-no|0|1":{"rps":[23164,21571],"p50":[0.039,0.047],"p99":[0.071,0.087]},"aof-no|0|50":{"rps":[128666,137952],"p50":[0.223,0.215],"p99":[0.639,0.527]},"aof-no|1000|1":{"rps":[22397,22111],"p50":[0.039,0.047],"p99":[0.079,0.079]},"aof-no|1000|50":{"rps":[129266,154416],"p50":[0.223,0.199],"p99":[0.735,0.503]},"aof-no|5000|1":{"rps":[23420,23379],"p50":[0.039,0.039],"p99":[0.071,0.071]},"aof-no|5000|50":{"rps":[154034,138463],"p50":[0.183,0.207],"p99":[0.463,0.551]},"aof-everysec|0|1":{"rps":[23229,24158],"p50":[0.039,0.039],"p99":[0.071,0.071]},"aof-everysec|0|50":{"rps":[132795,140151],"p50":[0.223,0.207],"p99":[0.607,0.463]},"aof-everysec|1000|1":{"rps":[22211,23519],"p50":[0.047,0.039],"p99":[0.079,0.071]},"aof-everysec|1000|50":{"rps":[145042,123445],"p50":[0.215,0.239],"p99":[0.591,0.527]},"aof-everysec|5000|1":{"rps":[23161,23483],"p50":[0.039,0.039],"p99":[0.079,0.071]},"aof-everysec|5000|50":{"rps":[139231,147158],"p50":[0.199,0.191],"p99":[0.639,0.479]},"aof-always|0|1":{"rps":[8893,8678],"p50":[0.111,0.111],"p99":[0.223,0.231]},"aof-always|0|50":{"rps":[86426,88222],"p50":[0.519,0.495],"p99":[0.943,1.055]},"aof-always|1000|1":{"rps":[776,783],"p50":[1.263,1.255],"p99":[1.575,1.527]},"aof-always|1000|50":{"rps":[19695,19801],"p50":[2.799,2.743],"p99":[3.615,4.071]},"aof-always|5000|1":{"rps":[183,183],"p50":[5.431,5.447],"p99":[5.831,5.951]},"aof-always|5000|50":{"rps":[5177,5221],"p50":[11.023,10.927],"p99":[12.119,11.791]}};
  const SL = [[{"stalls":[],"ev":[[9.61,"end"],[14.95,"end"]],"mx":24.7,"n":11686,"delayed":0,"rw":4},{"stalls":[],"ev":[[4.85,"end"],[9.6,"end"]],"mx":22.7,"n":11881,"delayed":0,"rw":4}],[{"stalls":[[1.73,1005],[3.54,2010],[7.16,1006],[9.06,2009],[14.09,1007]],"ev":[[5.54,"end"],[11.07,"end"]],"mx":2010.5,"n":6327,"delayed":0,"rw":3},{"stalls":[[1.93,1005],[3.73,2010],[7.35,1007],[9.26,2009],[14.79,1008]],"ev":[[5.73,"end"],[11.26,"end"]],"mx":2010.1,"n":6847,"delayed":0,"rw":3}],[{"stalls":[[3.34,6006],[12.66,12012]],"ev":[[0.23,"delayed"],[3.25,"delayed"],[11.35,"delayed"]],"mx":12012,"n":5060,"delayed":3,"rw":1},{"stalls":[[3.25,6016],[12.58,12014]],"ev":[[0.23,"delayed"],[3.25,"delayed"],[11.26,"delayed"]],"mx":12014,"n":5025,"delayed":3,"rw":1}],[{"stalls":[],"ev":[[0.22,"delayed"],[3.23,"delayed"],[6.26,"delayed"],[9.28,"delayed"],[12.31,"delayed"]],"mx":16.7,"n":11435,"delayed":5,"rw":0},{"stalls":[],"ev":[[0.22,"delayed"],[3.24,"delayed"],[6.27,"delayed"],[9.3,"delayed"],[12.34,"delayed"]],"mx":17.7,"n":11427,"delayed":5,"rw":0}]];
  const LD = [{"c":"aof-incr-20M-writes","load":[27.04,27.58],"size":2720004208},{"c":"aof-rewritten-no-preamble","load":[13.79,14.75],"size":1360004119},{"c":"aof-rewritten-rdb-preamble","load":[8.72,8.62],"size":378829473},{"c":"rdb","load":[7.71,8.05],"size":378825377}];
  const LD_RW = "6 to 7";
  const CW = {"2500000|idle":{"used":965296048,"fork":[11.3,9.8],"save":[1.72,1.72],"cow":[2277376,2744320],"wps":[]},"2500000|hot-10k":{"used":965296048,"fork":[8.0,7.9],"save":[1.82,1.72],"cow":[6696960,4976640],"wps":[150113,156053]},"2500000|uniform":{"used":965296048,"fork":[13.2,18.2],"save":[1.93,1.83],"cow":[607932416,603533312],"wps":[108373,104598]},"5000000|idle":{"used":1928966320,"fork":[27.0,17.8],"save":[3.54,3.83],"cow":[1314816,3534848],"wps":[]},"5000000|hot-10k":{"used":1928966320,"fork":[16.7,18.4],"save":[3.44,3.75],"cow":[7081984,6918144],"wps":[155025,133827]},"5000000|uniform":{"used":1928966320,"fork":[21.4,37.8],"save":[3.15,3.47],"cow":[1120038912,1178087424],"wps":[105229,105202]},"10000000|idle":{"used":3856370784,"fork":[56.4,49.3],"save":[7.7,7.8],"cow":[1003520,2846720],"wps":[]},"10000000|hot-10k":{"used":3856370784,"fork":[43.6,45.3],"save":[7.9,8.12],"cow":[6844416,8314880],"wps":[123643,108228]},"10000000|uniform":{"used":3856370784,"fork":[51.6,93.2],"save":[8.54,9.8],"cow":[2436075520,2692452352],"wps":[90103,98232]}};
  const RL = {"host|0|0":[{"lost":357,"rate":12728,"wait_ms":null,"acked":129149,"replica":128792},{"lost":403,"rate":12591,"wait_ms":null,"acked":127516,"replica":127113},{"lost":296,"rate":13201,"wait_ms":null,"acked":133585,"replica":133289}],"host|0|1":[{"lost":0,"rate":3285,"wait_ms":0.19,"acked":33299,"replica":33300},{"lost":0,"rate":3548,"wait_ms":0.19,"acked":36036,"replica":36037},{"lost":0,"rate":3385,"wait_ms":0.2,"acked":34313,"replica":34314}],"host|1|0":[{"lost":349,"rate":11565,"wait_ms":null,"acked":117344,"replica":116995},{"lost":443,"rate":11278,"wait_ms":null,"acked":114525,"replica":114082},{"lost":377,"rate":13507,"wait_ms":null,"acked":136876,"replica":136499}],"host|1|1":[{"lost":0,"rate":351,"wait_ms":2.63,"acked":3557,"replica":3558},{"lost":0,"rate":362,"wait_ms":2.56,"acked":3668,"replica":3669},{"lost":0,"rate":352,"wait_ms":2.63,"acked":3563,"replica":3564}],"host|10|0":[{"lost":477,"rate":13803,"wait_ms":null,"acked":139674,"replica":139197},{"lost":559,"rate":12315,"wait_ms":null,"acked":125062,"replica":124503},{"lost":437,"rate":14007,"wait_ms":null,"acked":142210,"replica":141773}],"host|10|1":[{"lost":0,"rate":46,"wait_ms":21.08,"acked":469,"replica":469},{"lost":0,"rate":46,"wait_ms":21.05,"acked":469,"replica":470},{"lost":0,"rate":46,"wait_ms":21.13,"acked":467,"replica":467}],"host|50|0":[{"lost":1092,"rate":13790,"wait_ms":null,"acked":139734,"replica":138642},{"lost":1140,"rate":13276,"wait_ms":null,"acked":134284,"replica":133144},{"lost":1090,"rate":12982,"wait_ms":null,"acked":131759,"replica":130669}],"host|50|1":[{"lost":0,"rate":10,"wait_ms":101.46,"acked":98,"replica":98},{"lost":0,"rate":10,"wait_ms":101.52,"acked":98,"replica":98},{"lost":0,"rate":10,"wait_ms":101.34,"acked":98,"replica":98}],"process|0|0":[{"lost":0,"rate":13631,"wait_ms":null,"acked":138335,"replica":138335},{"lost":0,"rate":14345,"wait_ms":null,"acked":154483,"replica":154484},{"lost":0,"rate":13796,"wait_ms":null,"acked":139934,"replica":139934}],"process|1|0":[{"lost":0,"rate":12999,"wait_ms":null,"acked":131781,"replica":131782},{"lost":0,"rate":13764,"wait_ms":null,"acked":139426,"replica":139426},{"lost":0,"rate":14029,"wait_ms":null,"acked":142533,"replica":142533}],"process|10|0":[{"lost":0,"rate":13283,"wait_ms":null,"acked":134814,"replica":134814},{"lost":0,"rate":13384,"wait_ms":null,"acked":136242,"replica":136242},{"lost":0,"rate":14070,"wait_ms":null,"acked":142401,"replica":142402}],"process|50|0":[{"lost":0,"rate":14671,"wait_ms":null,"acked":148548,"replica":148548},{"lost":0,"rate":13407,"wait_ms":null,"acked":135954,"replica":135954},{"lost":0,"rate":13458,"wait_ms":null,"acked":136193,"replica":136193}]};
  const SN = [[{"down":5000,"unavail":6.27,"acked":488,"after":489,"events":[[5.001,"+sdown"],[5.054,"+odown"],[5.054,"+new-epoch"],[5.054,"+try-failover"],[5.055,"+vote-for-leader"],[5.139,"+elected-leader"],[5.139,"+failover-state-select-slave"],[5.222,"+selected-slave"],[5.222,"+failover-state-send-slaveof-noone"],[5.295,"+failover-state-wait-promotion"],[6.111,"+promoted-slave"],[6.111,"+failover-state-reconf-slaves"],[6.165,"+slave-reconf-sent"],[7.149,"+slave-reconf-inprog"],[7.149,"+slave-reconf-done"],[7.207,"-odown"],[7.207,"+failover-end"],[7.207,"+switch-master"],[7.207,"+slave"],[7.207,"+slave"],[12.253,"+sdown"]]},{"down":5000,"unavail":6.34,"acked":486,"after":487,"events":[[4.983,"+sdown"],[5.067,"+odown"],[5.067,"+new-epoch"],[5.067,"+try-failover"],[5.068,"+vote-for-leader"],[5.152,"+elected-leader"],[5.152,"+failover-state-select-slave"],[5.253,"+selected-slave"],[5.253,"+failover-state-send-slaveof-noone"],[5.306,"+failover-state-wait-promotion"],[6.128,"+promoted-slave"],[6.128,"+failover-state-reconf-slaves"],[6.21,"+slave-reconf-sent"],[7.159,"+slave-reconf-inprog"],[7.159,"+slave-reconf-done"],[7.225,"-odown"],[7.225,"+failover-end"],[7.225,"+switch-master"],[7.225,"+slave"],[7.225,"+slave"],[12.233,"+sdown"]]}],[{"down":30000,"unavail":30.83,"acked":483,"after":484,"events":[[30.006,"+sdown"],[30.075,"+new-epoch"],[30.075,"+vote-for-leader"],[30.083,"+odown"],[30.73,"+config-update-from"],[30.73,"+switch-master"],[30.73,"+slave"],[30.73,"+slave"]]},{"down":30000,"unavail":30.51,"acked":486,"after":487,"events":[[29.919,"+sdown"],[29.971,"+odown"],[29.971,"+new-epoch"],[29.971,"+try-failover"],[29.972,"+vote-for-leader"],[30.031,"+elected-leader"],[30.031,"+failover-state-select-slave"],[30.107,"+selected-slave"],[30.107,"+failover-state-send-slaveof-noone"],[30.17,"+failover-state-wait-promotion"],[30.325,"+promoted-slave"],[30.325,"+failover-state-reconf-slaves"],[30.396,"+slave-reconf-sent"],[31.045,"-odown"],[31.367,"+slave-reconf-inprog"],[31.367,"+slave-reconf-done"],[31.425,"+failover-end"],[31.425,"+switch-master"],[31.425,"+slave"],[31.425,"+slave"]]}]];
  const SB = [[{"lost":2885,"last_ok":30.03,"errs":0,"b_ok":2264,"during":2878},{"lost":2903,"last_ok":30.03,"errs":0,"b_ok":2298,"during":2897}],[{"lost":1086,"last_ok":11.23,"errs":1792,"b_ok":2273,"during":1079},{"lost":1070,"last_ok":11.23,"errs":1767,"b_ok":2209,"during":1064}]];
  const CF = [[{"timeout":15000,"fail":17.03,"ok":18.07,"keys":[{"victim":true,"first_ok":18.4,"errors":{"TimeoutError":35},"acked":1565,"final":1565,"tl":[[-3.0,47,0],[-2.5,47,0],[-2.0,48,0],[-1.5,47,0],[-1.0,47,0],[-0.5,47,0],[0.0,14,3],[0.5,0,1],[1.0,0,1],[1.5,0,1],[2.0,0,1],[2.5,0,1],[3.0,0,1],[3.5,0,1],[4.0,0,1],[4.5,0,1],[5.0,0,1],[5.5,0,1],[6.0,0,1],[6.5,0,1],[7.0,0,1],[7.5,0,1],[8.0,0,1],[8.5,0,1],[9.0,0,1],[9.5,0,1],[10.0,0,1],[10.5,0,1],[11.0,0,1],[11.5,0,1],[12.0,0,1],[13.0,0,1],[13.5,0,1],[14.0,0,1],[14.5,0,1],[15.0,0,1],[15.5,0,1],[16.0,0,1],[16.5,0,1],[17.0,0,1],[17.5,0,1],[18.0,0,1],[18.5,34,0],[19.0,47,0],[19.5,47,0],[20.0,47,0],[20.5,46,0],[21.0,47,0],[21.5,47,0],[22.0,47,0],[22.5,46,0],[23.0,47,0],[23.5,47,0],[24.0,47,0],[24.5,47,0],[25.0,47,0],[25.5,47,0],[26.0,48,0],[26.5,47,0],[27.0,46,0],[27.5,47,0],[28.0,47,0],[28.5,47,0],[29.0,46,0],[29.5,47,0],[30.0,24,0]]},{"victim":false,"first_ok":0.0,"errors":{"The cluster is down":4},"acked":3202,"final":3202,"tl":[[-3.0,47,0],[-2.5,47,0],[-2.0,48,0],[-1.5,47,0],[-1.0,47,0],[-0.5,47,0],[0.0,47,0],[0.5,48,0],[1.0,47,0],[1.5,48,0],[2.0,47,0],[2.5,48,0],[3.0,47,0],[3.5,48,0],[4.0,47,0],[4.5,48,0],[5.0,47,0],[5.5,48,0],[6.0,47,0],[6.5,48,0],[7.0,47,0],[7.5,48,0],[8.0,48,0],[8.5,47,0],[9.0,48,0],[9.5,47,0],[10.0,48,0],[10.5,47,0],[11.0,47,0],[11.5,48,0],[12.0,47,0],[12.5,47,0],[13.0,48,0],[13.5,48,0],[14.0,47,0],[14.5,47,0],[15.0,48,0],[15.5,47,0],[16.0,48,0],[16.5,47,0],[17.0,26,1],[17.5,0,2],[18.0,0,1],[18.5,45,0],[19.0,47,0],[19.5,47,0],[20.0,47,0],[20.5,46,0],[21.0,47,0],[21.5,47,0],[22.0,46,0],[22.5,47,0],[23.0,47,0],[23.5,47,0],[24.0,47,0],[24.5,47,0],[25.0,47,0],[25.5,47,0],[26.0,48,0],[26.5,47,0],[27.0,46,0],[27.5,47,0],[28.0,47,0],[28.5,47,0],[29.0,46,0],[29.5,47,0],[30.0,24,0]]},{"victim":false,"first_ok":0.0,"errors":{"The cluster is down":4},"acked":3202,"final":3202,"tl":[[-3.0,47,0],[-2.5,47,0],[-2.0,48,0],[-1.5,47,0],[-1.0,47,0],[-0.5,47,0],[0.0,47,0],[0.5,48,0],[1.0,47,0],[1.5,48,0],[2.0,47,0],[2.5,48,0],[3.0,47,0],[3.5,48,0],[4.0,47,0],[4.5,48,0],[5.0,47,0],[5.5,48,0],[6.0,47,0],[6.5,48,0],[7.0,47,0],[7.5,48,0],[8.0,48,0],[8.5,47,0],[9.0,48,0],[9.5,47,0],[10.0,48,0],[10.5,47,0],[11.0,47,0],[11.5,48,0],[12.0,47,0],[12.5,47,0],[13.0,48,0],[13.5,48,0],[14.0,47,0],[14.5,47,0],[15.0,48,0],[15.5,47,0],[16.0,48,0],[16.5,47,0],[17.0,26,1],[17.5,0,2],[18.0,0,1],[18.5,45,0],[19.0,47,0],[19.5,47,0],[20.0,47,0],[20.5,46,0],[21.0,47,0],[21.5,47,0],[22.0,46,0],[22.5,47,0],[23.0,47,0],[23.5,47,0],[24.0,47,0],[24.5,47,0],[25.0,47,0],[25.5,47,0],[26.0,48,0],[26.5,47,0],[27.0,46,0],[27.5,47,0],[28.0,47,0],[28.5,47,0],[29.0,46,0],[29.5,47,0],[30.0,24,0]]}]},{"timeout":15000,"fail":20.77,"ok":21.5,"keys":[{"victim":true,"first_ok":21.99,"errors":{"TimeoutError":42},"acked":1223,"final":1223,"tl":[[-3.0,47,0],[-2.5,48,0],[-2.0,47,0],[-1.5,47,0],[-1.0,48,0],[-0.5,47,0],[0.0,12,4],[0.5,0,1],[1.0,0,1],[1.5,0,1],[2.0,0,1],[2.5,0,1],[3.0,0,1],[3.5,0,1],[4.0,0,1],[4.5,0,1],[5.0,0,1],[5.5,0,1],[6.0,0,1],[6.5,0,1],[7.0,0,1],[7.5,0,1],[8.0,0,1],[8.5,0,1],[9.0,0,1],[9.5,0,1],[10.0,0,1],[10.5,0,1],[11.0,0,1],[11.5,0,1],[12.0,0,1],[13.0,0,1],[13.5,0,1],[14.0,0,1],[14.5,0,1],[15.0,0,1],[15.5,0,1],[16.0,0,1],[16.5,0,1],[17.0,0,1],[17.5,0,1],[18.0,0,1],[18.5,0,1],[19.0,0,1],[19.5,0,1],[20.0,0,1],[20.5,0,1],[21.0,0,1],[21.5,0,1],[22.0,25,0],[22.5,47,0],[23.0,47,0],[23.5,47,0],[24.0,47,0],[24.5,46,0],[25.0,47,0],[25.5,46,0],[26.0,47,0],[26.5,46,0],[27.0,47,0],[27.5,47,0],[28.0,46,0],[28.5,47,0],[29.0,47,0],[29.5,47,0],[30.0,23,0]]},{"victim":false,"first_ok":0.01,"errors":{"The cluster is down":3},"acked":3221,"final":3221,"tl":[[-3.0,47,0],[-2.5,48,0],[-2.0,47,0],[-1.5,48,0],[-1.0,48,0],[-0.5,47,0],[0.0,47,0],[0.5,47,0],[1.0,47,0],[1.5,47,0],[2.0,47,0],[2.5,48,0],[3.0,46,0],[3.5,47,0],[4.0,48,0],[4.5,47,0],[5.0,47,0],[5.5,47,0],[6.0,47,0],[6.5,47,0],[7.0,47,0],[7.5,47,0],[8.0,47,0],[8.5,47,0],[9.0,48,0],[9.5,47,0],[10.0,47,0],[10.5,47,0],[11.0,47,0],[11.5,48,0],[12.0,46,0],[12.5,48,0],[13.0,47,0],[13.5,47,0],[14.0,48,0],[14.5,47,0],[15.0,47,0],[15.5,48,0],[16.0,47,0],[16.5,47,0],[17.0,47,0],[17.5,48,0],[18.0,46,0],[18.5,48,0],[19.0,48,0],[19.5,47,0],[20.0,48,0],[20.5,47,0],[21.0,2,2],[21.5,3,1],[22.0,47,0],[22.5,47,0],[23.0,47,0],[23.5,47,0],[24.0,47,0],[24.5,46,0],[25.0,47,0],[25.5,46,0],[26.0,47,0],[26.5,47,0],[27.0,46,0],[27.5,47,0],[28.0,46,0],[28.5,47,0],[29.0,47,0],[29.5,47,0],[30.0,23,0]]},{"victim":false,"first_ok":0.01,"errors":{"The cluster is down":3},"acked":3221,"final":3221,"tl":[[-3.0,47,0],[-2.5,48,0],[-2.0,47,0],[-1.5,47,0],[-1.0,48,0],[-0.5,47,0],[0.0,47,0],[0.5,47,0],[1.0,47,0],[1.5,47,0],[2.0,47,0],[2.5,48,0],[3.0,47,0],[3.5,46,0],[4.0,48,0],[4.5,47,0],[5.0,47,0],[5.5,47,0],[6.0,47,0],[6.5,47,0],[7.0,47,0],[7.5,47,0],[8.0,47,0],[8.5,48,0],[9.0,47,0],[9.5,47,0],[10.0,47,0],[10.5,47,0],[11.0,47,0],[11.5,47,0],[12.0,47,0],[12.5,48,0],[13.0,47,0],[13.5,47,0],[14.0,48,0],[14.5,47,0],[15.0,47,0],[15.5,48,0],[16.0,47,0],[16.5,47,0],[17.0,47,0],[17.5,48,0],[18.0,46,0],[18.5,48,0],[19.0,48,0],[19.5,47,0],[20.0,48,0],[20.5,47,0],[21.0,2,2],[21.5,3,1],[22.0,47,0],[22.5,47,0],[23.0,47,0],[23.5,47,0],[24.0,47,0],[24.5,46,0],[25.0,47,0],[25.5,46,0],[26.0,47,0],[26.5,46,0],[27.0,47,0],[27.5,47,0],[28.0,46,0],[28.5,47,0],[29.0,47,0],[29.5,47,0],[30.0,23,0]]}]}],[{"timeout":5000,"fail":5.52,"ok":6.68,"keys":[{"victim":true,"first_ok":7.1,"errors":{"TimeoutError":13},"acked":1676,"final":1676,"tl":[[-3.0,47,0],[-2.5,46,0],[-2.0,47,0],[-1.5,47,0],[-1.0,46,0],[-0.5,46,0],[0.0,11,5],[0.5,0,1],[1.0,0,1],[1.5,0,1],[2.0,0,1],[2.5,0,1],[3.0,0,1],[3.5,0,1],[4.0,0,1],[4.5,0,1],[5.0,0,1],[5.5,0,1],[6.0,0,1],[6.5,0,1],[7.0,15,0],[7.5,48,0],[8.0,47,0],[8.5,46,0],[9.0,47,0],[9.5,46,0],[10.0,47,0],[10.5,47,0],[11.0,46,0],[11.5,47,0],[12.0,46,0],[12.5,46,0],[13.0,47,0],[13.5,46,0],[14.0,47,0],[14.5,47,0],[15.0,46,0],[15.5,48,0],[16.0,46,0],[16.5,47,0],[17.0,47,0],[17.5,46,0],[18.0,47,0],[18.5,47,0],[19.0,47,0],[19.5,47,0],[20.0,23,0]]},{"victim":false,"first_ok":0.0,"errors":{"The cluster is down":4},"acked":2236,"final":2236,"tl":[[-3.0,47,0],[-2.5,46,0],[-2.0,47,0],[-1.5,47,0],[-1.0,46,0],[-0.5,46,0],[0.0,46,0],[0.5,47,0],[1.0,46,0],[1.5,47,0],[2.0,47,0],[2.5,47,0],[3.0,47,0],[3.5,47,0],[4.0,47,0],[4.5,47,0],[5.0,48,0],[5.5,25,1],[6.0,0,2],[6.5,0,1],[7.0,45,0],[7.5,48,0],[8.0,47,0],[8.5,46,0],[9.0,47,0],[9.5,46,0],[10.0,47,0],[10.5,47,0],[11.0,46,0],[11.5,47,0],[12.0,46,0],[12.5,46,0],[13.0,47,0],[13.5,46,0],[14.0,47,0],[14.5,47,0],[15.0,46,0],[15.5,48,0],[16.0,46,0],[16.5,47,0],[17.0,47,0],[17.5,46,0],[18.0,47,0],[18.5,47,0],[19.0,47,0],[19.5,47,0],[20.0,23,0]]},{"victim":false,"first_ok":0.0,"errors":{"The cluster is down":4},"acked":2236,"final":2236,"tl":[[-3.0,47,0],[-2.5,46,0],[-2.0,47,0],[-1.5,47,0],[-1.0,46,0],[-0.5,46,0],[0.0,46,0],[0.5,47,0],[1.0,46,0],[1.5,47,0],[2.0,47,0],[2.5,47,0],[3.0,47,0],[3.5,47,0],[4.0,47,0],[4.5,48,0],[5.0,47,0],[5.5,25,1],[6.0,0,2],[6.5,0,1],[7.0,45,0],[7.5,48,0],[8.0,47,0],[8.5,46,0],[9.0,47,0],[9.5,46,0],[10.0,47,0],[10.5,47,0],[11.0,46,0],[11.5,47,0],[12.0,46,0],[12.5,46,0],[13.0,47,0],[13.5,46,0],[14.0,47,0],[14.5,47,0],[15.0,46,0],[15.5,48,0],[16.0,46,0],[16.5,47,0],[17.0,47,0],[17.5,46,0],[18.0,47,0],[18.5,47,0],[19.0,47,0],[19.5,47,0],[20.0,23,0]]}]},{"timeout":5000,"fail":6.8,"ok":7.76,"keys":[{"victim":true,"first_ok":8.15,"errors":{"TimeoutError":15},"acked":1579,"final":1579,"tl":[[-3.0,46,0],[-2.5,45,0],[-2.0,47,0],[-1.5,46,0],[-1.0,46,0],[-0.5,46,0],[0.0,1,16],[0.5,0,1],[1.0,0,1],[1.5,0,1],[2.0,0,1],[2.5,0,1],[3.0,0,1],[3.5,0,1],[4.0,0,1],[4.5,0,1],[5.0,0,1],[5.5,0,1],[6.0,0,1],[6.5,0,1],[7.0,0,1],[7.5,0,1],[8.0,10,0],[8.5,47,0],[9.0,46,0],[9.5,47,0],[10.0,47,0],[10.5,46,0],[11.0,47,0],[11.5,46,0],[12.0,47,0],[12.5,47,0],[13.0,47,0],[13.5,47,0],[14.0,46,0],[14.5,47,0],[15.0,47,0],[15.5,47,0],[16.0,47,0],[16.5,46,0],[17.0,47,0],[17.5,46,0],[18.0,47,0],[18.5,47,0],[19.0,47,0],[19.5,47,0],[20.0,23,0]]},{"victim":false,"first_ok":0.01,"errors":{"The cluster is down":4},"acked":2248,"final":2248,"tl":[[-3.0,46,0],[-2.5,45,0],[-2.0,47,0],[-1.5,46,0],[-1.0,46,0],[-0.5,46,0],[0.0,47,0],[0.5,47,0],[1.0,47,0],[1.5,47,0],[2.0,47,0],[2.5,46,0],[3.0,47,0],[3.5,46,0],[4.0,47,0],[4.5,47,0],[5.0,47,0],[5.5,47,0],[6.0,47,0],[6.5,47,0],[7.0,5,2],[7.5,0,2],[8.0,18,0],[8.5,48,0],[9.0,46,0],[9.5,47,0],[10.0,47,0],[10.5,46,0],[11.0,47,0],[11.5,46,0],[12.0,47,0],[12.5,47,0],[13.0,47,0],[13.5,47,0],[14.0,46,0],[14.5,47,0],[15.0,47,0],[15.5,47,0],[16.0,47,0],[16.5,46,0],[17.0,47,0],[17.5,46,0],[18.0,47,0],[18.5,47,0],[19.0,47,0],[19.5,47,0],[20.0,23,0]]},{"victim":false,"first_ok":0.01,"errors":{"The cluster is down":4},"acked":2248,"final":2248,"tl":[[-3.0,46,0],[-2.5,45,0],[-2.0,47,0],[-1.5,46,0],[-1.0,46,0],[-0.5,46,0],[0.0,47,0],[0.5,47,0],[1.0,47,0],[1.5,47,0],[2.0,47,0],[2.5,46,0],[3.0,47,0],[3.5,46,0],[4.0,47,0],[4.5,47,0],[5.0,47,0],[5.5,47,0],[6.0,47,0],[6.5,47,0],[7.0,5,2],[7.5,0,2],[8.0,18,0],[8.5,48,0],[9.0,46,0],[9.5,47,0],[10.0,47,0],[10.5,46,0],[11.0,47,0],[11.5,46,0],[12.0,47,0],[12.5,47,0],[13.0,47,0],[13.5,47,0],[14.0,46,0],[14.5,47,0],[15.0,47,0],[15.5,47,0],[16.0,47,0],[16.5,46,0],[17.0,47,0],[17.5,46,0],[18.0,47,0],[18.5,47,0],[19.0,47,0],[19.5,47,0],[20.0,23,0]]}]}]];
  const MG = [[{"migrate_s":1.33,"replies":{"ASK":158,"TRYAGAIN":97,"MOVED":1},"failed":9,"ops":55528,"p99":0.42,"mx":110.1},{"migrate_s":1.08,"replies":{"ASK":65,"TRYAGAIN":88,"MOVED":1},"failed":8,"ops":57393,"p99":0.22,"mx":109.2}],[{"migrate_s":0.15,"replies":{"MOVED":1},"failed":0,"ops":65401,"p99":0.11,"mx":3.5},{"migrate_s":0.15,"replies":{"MOVED":1},"failed":0,"ops":59958,"p99":0.13,"mx":4.0}]];

  /* ---------------------------------------------------------------- cr: what a crash loses */
  const CR_N = { "none": ["No persistence", "save \"\", appendonly no"], "rdb": ["RDB, default save points", "3600 1 300 100 60 10000"],
    "aof-no": ["AOF, appendfsync no", "kernel flushes when it likes"], "aof-everysec": ["AOF, appendfsync everysec", "the default AOF policy"],
    "aof-always": ["AOF, appendfsync always", "fsync before each reply"] };
  const CR_M = { "none": ["everything", 100, "Nothing was ever on disk."],
    "rdb": ["everything since the last snapshot", 90, "The same as a process crash: the snapshot was fsynced, the rest only ever lived in memory."],
    "aof-no": ["up to about 30 s", 60, "The kernel writes dirty pages back after vm.dirty_expire_centisecs (3000 = 30 s here, the default)."],
    "aof-everysec": ["about 1 s, up to 2 s", 12, "The last fsync was at most a second ago; on a slow disk Redis postpones writing the AOF by up to 2 s, and then even a killed process loses that (recorded 0.15 to 1.83 s with 3 s fsyncs)."],
    "aof-always": ["nothing, if the disk honours fsync", 1, "Every reply came after an fsync. A disk or virtual disk that acknowledges fsync from a volatile cache breaks this."] };
  let crK = 0;
  function renderCr() {
    let rows = "";
    Object.keys(CR_N).forEach(k => {
      const n = CR_N[k], runs = CR[k];
      if (crK === 0) {
        const lost = runs.map(r => r.lost), secs = runs.map(r => r.lost_s);
        const neg = lost.some(x => x < 0);
        const num = neg ? "0 lost" : (Math.max(...lost) === 0 ? "0 lost" : rng(secs, f1) + " s");
        const sub = neg ? "one more increment than acknowledged, both runs" : (Math.max(...lost) === 0 ? nf(mean(runs.map(r => r.acked))) + " acknowledged, all back" : rng(lost, nf) + " of " + rng(runs.map(r => r.acked), nf) + " lost");
        const pct = Math.max(...secs) / 20 * 100;
        rows += row(esc(n[0]), esc(n[1]), Math.min(100, pct), num, Math.max(...lost) > 0 ? "ps-badrow" : "ps-goodrow", sub);
      } else {
        const m = CR_M[k];
        rows += row(esc(n[0]), esc(n[1]), m[1], esc(m[0]), m[1] > 30 ? "ps-badrow" : (m[1] > 5 ? "" : "ps-goodrow"), "documented bound");
      }
    });
    $("#crRows").innerHTML = rows;
    $("#crWhy").innerHTML = crK === 0
      ? "A killed process loses what was only in its own memory. Writes passed to the kernel with <code>write()</code> are safe from this kind of crash, fsynced or not. RDB's last snapshot was taken 60 s after writing began (the <code>60 10000</code> save point); the kill came 35 s later and took those 35 s with it: 613,000 to 623,000 acknowledged increments."
      : "A power cut or kernel panic also loses the kernel's page cache. What survives is what was fsynced. " + CR_M["aof-everysec"][2] + " " + CR_M["aof-no"][2];
  }

  /* ---------------------------------------------------------------- fs: throughput by setting */
  const FS_CONF = [["none", "No persistence"], ["rdb", "RDB (default save points)"], ["aof-no", "AOF, appendfsync no"], ["aof-everysec", "AOF, appendfsync everysec"], ["aof-always", "AOF, appendfsync always"]];
  const FS_D = [0, 1000, 5000];
  let fsD = 0, fsC = 1;
  function renderFs() {
    const c = fsC ? 50 : 1, d = FS_D[fsD];
    const top = Math.max(...FS_CONF.map(([k]) => { const r = FS[k + "|" + (k === "none" || k === "rdb" ? 0 : d) + "|" + c]; return r ? mean(r.rps) : 0; }));
    let rows = "";
    FS_CONF.forEach(([k, n]) => {
      const dd = (k === "none" || k === "rdb") ? 0 : d, r = FS[k + "|" + dd + "|" + c];
      const sub = "p50 " + rng(r.p50, v => v.toFixed(2)) + " ms, p99 " + rng(r.p99, v => v.toFixed(2)) + " ms" + (dd !== d ? " (this disk)" : "");
      rows += row(esc(n), sub, mean(r.rps) / top * 100, nf(mean(r.rps)) + " /s", k === "aof-always" ? "ps-badrow" : "", r.rps.map(nf).join(" and "));
    });
    $("#fsRows").innerHTML = rows;
    const a = FS["aof-always|" + d + "|" + c], e = FS["aof-everysec|" + d + "|" + c];
    let w = "With <code>always</code>, " + (c === 1 ? "one client waits for one fsync per write, so it gets about " + nf(mean(a.rps)) + " writes a second" + (d ? ", close to 1 / (" + (d / 1000) + " ms + the rest of the round trip)." : ".") :
      "50 clients share each fsync: " + nf(mean(a.rps)) + " writes a second" + (d ? ", about " + nf(mean(a.rps) * (d / 1000 + 0.07) / 1000) + " writes per fsync." : "."));
    w += " <code>everysec</code> got " + nf(mean(e.rps)) + ": its fsync runs in a background thread and the client never waits for it.";
    $("#fsWhy").innerHTML = w;
  }

  /* ---------------------------------------------------------------- sl: slow disk */
  const SL_N = ["fsync 0.07 ms (this disk)", "fsync 0.5 s", "fsync 3 s", "fsync 3 s, AOF rewrites off"];
  let slD = 2;
  function renderSl() {
    const runs = SL[slD], d = runs[0];
    const x0 = 20, x1 = 660, X = t => x0 + (x1 - x0) * Math.min(15, Math.max(0, t)) / 15;
    let s = '<line x1="' + x0 + '" y1="170" x2="' + x1 + '" y2="170" class="ch-axis"/>';
    for (let t = 0; t <= 15; t += 3) s += '<line x1="' + X(t) + '" y1="170" x2="' + X(t) + '" y2="175" class="ch-axis"/><text x="' + X(t) + '" y="188" text-anchor="middle" class="ch-lab">' + t + " s</text>";
    s += '<text x="' + x0 + '" y="24" class="ch-lab">probe writes (one SET a millisecond): red = no reply for longer than 100 ms</text>';
    s += '<rect x="' + x0 + '" y="34" width="' + (x1 - x0) + '" height="26" class="ps-okbar"/>';
    d.stalls.forEach(([t, ms]) => {
      s += '<rect x="' + X(t) + '" y="34" width="' + Math.max(2, X(t + ms / 1000) - X(t)) + '" height="26" class="ps-lostbar"/><text x="' + (X(t) + 4) + '" y="51" class="ch-lab">' + (ms >= 1000 ? f1(ms / 1000) + " s" : nf(ms) + " ms") + " without a reply</text>";
    });
    const lanes = { delayed: [82, "fsync took too long: wrote without waiting"], start: [112, "AOF rewrite starts"], end: [142, "AOF rewrite finished"] };
    Object.keys(lanes).forEach(k => { s += '<text x="' + x0 + '" y="' + (lanes[k][0] - 6) + '" class="ch-lab">' + lanes[k][1] + "</text>"; });
    d.ev.forEach(([t, k]) => { const y = lanes[k][0]; s += '<circle cx="' + X(t) + '" cy="' + (y + 6) + '" r="4" class="' + (k === "delayed" ? "ps-hotdot" : "ps-dot") + '"/>'; });
    $("#slSvg").innerHTML = s;
    $("#slK").innerHTML = kpi("SLOWEST PROBE WRITE", runs.map(r => r.mx >= 1000 ? f1(r.mx / 1000) + " s" : f1(r.mx) + " ms").join(" / "), "run 1 / run 2", d.mx > 1000 ? "ps-bad" : (d.mx > 50 ? "ps-warn" : "ps-ok")) +
      kpi("PROBE WRITES IN 15 S", runs.map(r => nf(r.n)).join(" / "), "about 11,500 when nothing stalls") +
      kpi("AOF REWRITES", runs.map(r => r.rw).join(" / "), slD === 3 ? "auto-aof-rewrite-percentage 0" : "started by themselves at 64 MB, then at each doubling") +
      kpi("aof_delayed_fsync", runs.map(r => r.delayed).join(" / "), "times Redis stopped waiting after 2 s", d.delayed ? "ps-warn" : "");
  }

  /* ---------------------------------------------------------------- ld: restart */
  const LD_N = { "aof-incr-20M-writes": ["AOF, never rewritten", "base + 20 million SET commands"], "aof-rewritten-no-preamble": ["AOF rewritten, aof-use-rdb-preamble no", "10 million SET commands"],
    "aof-rewritten-rdb-preamble": ["AOF rewritten, RDB preamble (default)", "base file in RDB format"], "rdb": ["RDB snapshot", "dump.rdb"] };
  function renderLd() {
    const top = Math.max(...LD.map(r => Math.max(...r.load)));
    $("#ldRows").innerHTML = LD.map(r => row(esc(LD_N[r.c][0]), esc(LD_N[r.c][1]) + ", " + mb(r.size), Math.max(...r.load) / top * 100, rng(r.load, f1) + " s", r.c === "aof-incr-20M-writes" ? "ps-badrow" : "", "to load")).join("");
    const a = LD.find(r => r.c === "aof-incr-20M-writes"), b = LD.find(r => r.c === "rdb");
    $("#ldWhy").innerHTML = "The never-rewritten AOF is " + mb(a.size) + " and took " + rng(a.load, f1) + " s; the snapshot of the same data is " + mb(b.size) + " and took " + rng(b.load, f1) + " s. The rewrites themselves took " + LD_RW + " s each in a forked child, while Redis kept serving.";
  }

  /* ---------------------------------------------------------------- cw: fork and copy-on-write */
  const CW_N = [2500000, 5000000, 10000000], CW_M = ["idle", "hot-10k", "uniform"];
  let cwN = 2, cwM = 2;
  function renderCw() {
    const d = CW[CW_N[cwN] + "|" + CW_M[cwM]], used = d.used;
    $("#cwK").innerHTML = kpi("DATASET", mb(used), nf(CW_N[cwN]) + " keys of 300 bytes") +
      kpi("FORK (MAIN THREAD BLOCKED)", rng(d.fork, v => f1(v)) + " ms", "latest_fork_usec", Math.max(...d.fork) > 50 ? "ps-warn" : "ps-ok") +
      kpi("SAVE TOOK", rng(d.save, f1) + " s", "in the child process") +
      kpi("COPY-ON-WRITE", rng(d.cow, v => mb(v)), (100 * Math.max(...d.cow) / used).toFixed(0) + "% of the dataset at most", Math.max(...d.cow) / used > 0.3 ? "ps-bad" : "ps-ok");
    const top = used * 1.8;
    $("#cwRows").innerHTML = row("Before the save", "used_memory", used / top * 100, mb(used), "") +
      row("Peak during the save", "dataset + copy-on-write" + (d.wps ? ", " + nf(mean(d.wps)) + " writes a second" : ", no writes"), (used + Math.max(...d.cow)) / top * 100, mb(used + Math.max(...d.cow)), Math.max(...d.cow) / used > 0.3 ? "ps-badrow" : "ps-goodrow");
    const w = cwM === 0 ? "No writes, so almost no pages were copied: the copy-on-write is Redis's own bookkeeping." :
      cwM === 1 ? "Over 100,000 writes a second, but always to the same 10,000 keys: those pages are copied once, then written again for free." :
      "Random keys across the whole dataset: nearly every write lands on a page nobody has copied yet, so the copy grows for the whole save. The longer the save, the more of the dataset is copied.";
    $("#cwWhy").textContent = w;
  }

  /* ---------------------------------------------------------------- rl: failover data loss */
  const RL_D = [0, 1, 10, 50];
  let rlD = 2, rlW = 0;
  function renderRl() {
    const runs = RL["host|" + RL_D[rlD] + "|" + (rlW ? 1 : 0)], pk = RL["process|" + RL_D[rlD] + "|0"];
    const lost = runs.map(r => r.lost), rate = mean(runs.map(r => r.rate));
    $("#rlK").innerHTML = kpi("HOST LOST: ACKED WRITES MISSING", rng(lost, nf), "primary and its network gone at once, 3 runs", Math.max(...lost) > 0 ? "ps-bad" : "ps-ok") +
      kpi("WRITES A SECOND", nf(rate), rlW ? "WAIT took " + rng(runs.map(r => r.wait_ms), v => f1(v)) + " ms each" : "one client, no waiting") +
      kpi("PROCESS KILLED ONLY", pk ? rng(pk.map(r => r.lost), nf) : "&mdash;", "the kernel still sent what Redis had written to the socket", "ps-ok") +
      kpi("AT THIS RATE, IN-FLIGHT TIME", rlW ? "&mdash;" : rng(runs.map(r => r.lost / r.rate * 1000), v => f1(v)) + " ms", rlW ? "nothing acknowledged was in flight" : "missing writes / write rate");
    let w;
    if (rlW) w = "Each write waited for the replica's acknowledgement, a round trip through the proxy, so a write was counted only once the replica had it. The price: " + nf(rate) + " writes a second instead of about 13,000. The replica sometimes had one write more than acknowledged: it arrived, the acknowledgement didn't.";
    else w = "The replica missed what was still between the two machines when the primary's host died: at " + nf(rate) + " writes a second and " + (RL_D[rlD] ? RL_D[rlD] + " ms each way" : "no added delay") + ", " + rng(lost, nf) + " acknowledged writes. Killing only the Redis process lost nothing: the kernel kept the socket open long enough to send what was already written to it.";
    $("#rlWhy").textContent = w;
  }

  /* ---------------------------------------------------------------- sn: Sentinel timeline */
  let snD = 0, snR = 0;
  const SN_LBL = { "+sdown": "subjectively down", "+odown": "objectively down (quorum)", "+try-failover": "starts a failover", "+vote-for-leader": "votes for a leader", "+elected-leader": "elected leader (majority)",
    "+selected-slave": "picks a replica", "+promoted-slave": "replica is now primary", "+slave-reconf-done": "other replica reconfigured", "+switch-master": "announces the new primary", "+failover-end": "failover done" };
  function renderSn() {
    const d = SN[snD][snR], T = d.down / 1000;
    const keep = d.events.filter(e => SN_LBL[e[1]]).filter((e, i, a) => a.findIndex(x => x[1] === e[1]) === i);
    const t0 = T - 1.5, t1 = T + 3.5, x0 = 20, x1 = 660, X = t => x0 + (x1 - x0) * (Math.min(t1, Math.max(t0, t)) - t0) / (t1 - t0);
    let s = '<line x1="' + x0 + '" y1="40" x2="' + x1 + '" y2="40" class="ch-axis"/>';
    for (let t = Math.ceil(t0 * 2) / 2; t <= t1; t += 0.5) s += '<line x1="' + X(t) + '" y1="40" x2="' + X(t) + '" y2="45" class="ch-axis"/>' + (Math.abs(t - Math.round(t)) < 0.01 ? '<text x="' + X(t) + '" y="58" text-anchor="middle" class="ch-lab">' + t + " s</text>" : "");
    s += '<rect x="' + X(t0) + '" y="20" width="' + (X(d.unavail) - X(t0)) + '" height="14" class="ps-downbar"/><text x="' + (X(t0) + 4) + '" y="31" class="ch-lab">client writes failing (since 0 s, the kill)</text>';
    keep.forEach((e, i) => {
      const x = X(e[0]), y = 80 + i * 17;
      s += '<line x1="' + x + '" y1="40" x2="' + x + '" y2="' + (y - 4) + '" class="ch-grid"/><circle cx="' + x + '" cy="' + (y - 4) + '" r="3" class="ps-dot"/>' +
        '<text x="' + (x + 6) + '" y="' + y + '" class="ch-lab"' + (x > 470 ? ' text-anchor="end" dx="-12"' : "") + ">" + esc(e[1]) + " " + e[0].toFixed(2) + " s</text>";
    });
    $("#snSvg").innerHTML = s;
    const ev = n => { const e = d.events.find(x => x[1] === n); return e ? e[0] : null; };
    $("#snK").innerHTML = kpi("WRITES UNAVAILABLE", f2(d.unavail) + " s", "last success before the kill to first after", "ps-warn") +
      kpi("DETECTION", f2(ev("+odown")) + " s", "down-after-milliseconds " + nf(d.down)) +
      kpi("VOTE TO NEW PRIMARY ANNOUNCED", f2(ev("+switch-master") - ev("+odown")) + " s", "odown to switch-master on this Sentinel") +
      kpi("ACKED WRITES LOST", nf(Math.max(0, d.acked - (d.after - 1))), "counter continued from " + nf(d.after - 1), "ps-ok");
    $("#snT").innerHTML = "<thead><tr><th class=\"num\">t</th><th>Event</th><th>Meaning</th></tr></thead><tbody>" + keep.map(e => '<tr><td class="num">' + e[0].toFixed(3) + " s</td><td><code>" + esc(e[1]) + "</code></td><td>" + esc(SN_LBL[e[1]]) + "</td></tr>").join("") + "</tbody>";
  }

  /* ---------------------------------------------------------------- sb: split brain */
  let sbM = 0;
  function renderSb() {
    const runs = SB[sbM], d = runs[0];
    const x0 = 20, x1 = 660, X = t => x0 + (x1 - x0) * (t + 3) / 51;
    let s = '<line x1="' + x0 + '" y1="150" x2="' + x1 + '" y2="150" class="ch-axis"/>';
    [0, 10, 20, 30, 40].forEach(t => { s += '<line x1="' + X(t) + '" y1="150" x2="' + X(t) + '" y2="155" class="ch-axis"/><text x="' + X(t) + '" y="168" text-anchor="middle" class="ch-lab">' + t + " s</text>"; });
    s += '<rect x="' + X(0) + '" y="20" width="' + (X(30) - X(0)) + '" height="124" class="ps-partbox"/><text x="' + (X(0) + 6) + '" y="36" class="ch-lab">30 s partition</text>';
    s += '<line x1="' + X(5) + '" y1="44" x2="' + X(5) + '" y2="150" class="ch-mark"/><text x="' + (X(5) + 4) + '" y="54" class="ch-lab">replica promoted</text>';
    const okEnd = d.last_ok;
    s += '<text x="' + (X(0) + 6) + '" y="76" class="ch-lab">old primary: ' + (okEnd < 29 ? "acked then lost, then NOREPLICAS" : "acked, all lost later") + '</text>';
    s += '<rect x="' + X(0) + '" y="82" width="' + (X(okEnd) - X(0)) + '" height="16" class="ps-lostbar"/>';
    if (okEnd < 29) s += '<rect x="' + X(okEnd) + '" y="82" width="' + (X(30) - X(okEnd)) + '" height="16" class="ps-refbar"/>';
    s += '<text x="' + (X(5) + 6) + '" y="118" class="ch-lab">new primary, via Sentinel: kept</text>';
    s += '<rect x="' + X(5) + '" y="124" width="' + (X(45) - X(5)) + '" height="16" class="ps-okbar"/>';
    s += '<line x1="' + X(30) + '" y1="20" x2="' + X(30) + '" y2="150" class="ch-mark"/><text x="' + (X(30) + 4) + '" y="54" class="ch-lab">heal</text>';
    $("#sbSvg").innerHTML = s;
    $("#sbK").innerHTML = kpi("ACKED WRITES LOST", runs.map(r => nf(r.lost)).join(" / "), "run 1 / run 2", "ps-bad") +
      kpi("OLD PRIMARY TOOK WRITES FOR", runs.map(r => f1(r.last_ok) + " s").join(" / "), sbM ? "then NOREPLICAS until the heal" : "the whole partition, no errors") +
      kpi("ERRORS ITS CLIENT SAW", runs.map(r => nf(r.errs)).join(" / "), sbM ? "Not enough good replicas to write" : "none: it looked healthy") +
      kpi("WRITES TO THE NEW PRIMARY", runs.map(r => nf(r.b_ok)).join(" / "), "during the partition, kept");
  }

  /* ---------------------------------------------------------------- ks: key slot calculator */
  function crc16(bytes) {
    let crc = 0;
    for (const b of bytes) { crc ^= b << 8; for (let i = 0; i < 8; i++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF; }
    return crc;
  }
  function tagOf(key) {
    const s = key.indexOf("{");
    if (s < 0) return null;
    const e = key.indexOf("}", s + 1);
    if (e < 0 || e === s + 1) return null;
    return key.slice(s + 1, e);
  }
  const KS_EX = ["user:1000", "{user:1000}:cart", "{user:1000}:orders", "foo", "foo{}{bar}", "foo{{bar}}zap", "{mv}:1", "123456789"];
  function renderKs() {
    const key = $("#ksIn").value, tag = tagOf(key), hashed = tag === null ? key : tag;
    const bytes = new TextEncoder().encode(hashed), crc = crc16(bytes), slot = crc % 16384;
    const owner = slot <= 5460 ? 1 : (slot <= 10922 ? 2 : 3);
    $("#ksK").innerHTML = kpi("HASHED PART", hashed === "" ? "(empty key)" : "<code>" + esc(hashed) + "</code>", tag === null ? "no valid hash tag: the whole key" : "the hash tag") +
      kpi("CRC16", "0x" + crc.toString(16).toUpperCase().padStart(4, "0"), nf(crc)) + kpi("SLOT", nf(slot), "CRC16 mod 16384") +
      kpi("PRIMARY", "node " + owner, ["0 to 5460", "5461 to 10922", "10923 to 16383"][owner - 1]);
    $("#ksRows").innerHTML = KS_EX.map(k => { const t = tagOf(k), sl = crc16(new TextEncoder().encode(t === null ? k : t)) % 16384; return row("<code>" + esc(k) + "</code>", t === null ? "whole key" : "tag <code>" + esc(t) + "</code>", sl / 16384 * 100, "slot " + nf(sl), sl === slot ? "ps-goodrow" : ""); }).join("");
    $("#ksWhy").innerHTML = tag === null && key.indexOf("{") >= 0 ? "There is a <code>{</code>, but no <code>}</code> after it with at least one character between, so the whole key is hashed." :
      (tag !== null ? "Only <code>" + esc(tag) + "</code> is hashed. Every key with the same tag lands in slot " + nf(slot) + ", so they can be used together in one MGET, transaction or script." : "No braces: the whole key is hashed. Highlighted rows share this slot.");
  }

  /* ---------------------------------------------------------------- cf: cluster failover */
  let cfT = 0, cfR = 0;
  function renderCf() {
    const d = CF[cfT][cfR], T = d.timeout / 1000, t1 = T + 9;
    const x0 = 112, x1 = 660, X = t => x0 + (x1 - x0) * (t + 2) / (t1 + 2), bw = (x1 - x0) / ((t1 + 2) * 2);
    let s = "";
    d.keys.forEach((k, i) => {
      const y = 22 + i * 52;
      s += '<text x="' + (x0 - 8) + '" y="' + (y + 22) + '" text-anchor="end" class="ch-lab">' + (k.victim ? "dead primary" : "other primary") + "</text>";
      k.tl.forEach(([b, ok, err]) => {
        if (b < -2 || b > t1 - 0.5) return;
        const x = X(b);
        if (ok) s += '<rect x="' + x.toFixed(1) + '" y="' + (y + 30 - Math.min(30, ok * 0.6)).toFixed(1) + '" width="' + (bw - 1).toFixed(1) + '" height="' + Math.min(30, ok * 0.6).toFixed(1) + '" class="ch-bar"/>';
        if (err) s += '<rect x="' + x.toFixed(1) + '" y="' + (y + 32) + '" width="' + (bw - 1).toFixed(1) + '" height="8" class="ps-errbar"/>';
      });
    });
    const yb = 22 + 3 * 52;
    s += '<line x1="' + x0 + '" y1="' + yb + '" x2="' + x1 + '" y2="' + yb + '" class="ch-axis"/>';
    for (let t = 0; t <= t1; t += (T > 10 ? 5 : 2)) s += '<line x1="' + X(t) + '" y1="' + yb + '" x2="' + X(t) + '" y2="' + (yb + 4) + '" class="ch-axis"/><text x="' + X(t) + '" y="' + (yb + 16) + '" text-anchor="middle" class="ch-lab">' + t + " s</text>";
    s += '<line x1="' + X(0) + '" y1="14" x2="' + X(0) + '" y2="' + yb + '" class="ch-mark"/><text x="' + (X(0) + 3) + '" y="12" class="ch-lab">kill</text>';
    s += '<line x1="' + X(d.fail) + '" y1="14" x2="' + X(d.fail) + '" y2="' + yb + '" class="ch-mark"/><text x="' + (X(d.fail) - 3) + '" y="12" text-anchor="end" class="ch-lab">FAIL ' + f1(d.fail) + " s</text>";
    s += '<line x1="' + X(d.ok) + '" y1="14" x2="' + X(d.ok) + '" y2="' + yb + '" class="ch-mark"/><text x="' + (X(d.ok) + 3) + '" y="12" class="ch-lab">state ok ' + f1(d.ok) + " s</text>";
    $("#cfSvg").innerHTML = s;
    const v = d.keys.find(k => k.victim), o = d.keys.filter(k => !k.victim);
    $("#cfK").innerHTML = kpi("KILLED PRIMARY'S KEYS DOWN", f1(v.first_ok) + " s", "kill to first successful write", "ps-bad") +
      kpi("FAIL AGREED", f1(d.fail) + " s", "cluster-node-timeout " + nf(d.timeout) + " ms") +
      kpi("ALL OTHER KEYS: CLUSTERDOWN", f1(d.ok - d.fail) + " s", o.map(k => (k.errors["The cluster is down"] || 0)).join(" and ") + " refused writes", "ps-warn") +
      kpi("ACKED WRITES LOST", nf(d.keys.reduce((a, k) => a + Math.max(0, k.acked - k.final), 0)), "idle network: the replica was up to date", "ps-ok");
    $("#cfNote").innerHTML = "<b>What to notice.</b> The dead primary's slots were unavailable for the detection time plus about a second: " + f1(v.first_ok) + " s here. The other primaries kept working until the cluster agreed the node had failed; then, for " + f1(d.ok - d.fail) + " s until its replica was promoted, every node answered <code>CLUSTERDOWN</code>, because with <code>cluster-require-full-coverage yes</code> a cluster with unserved slots refuses all queries. Set it to <code>no</code> if the rest of the data should stay available while some slots are down.";
  }

  /* ---------------------------------------------------------------- mg: slot migration */
  let mgM = 0;
  function renderMg() {
    const runs = MG[mgM];
    const keysOf = o => Object.keys(o);
    const all = ["MOVED", "ASK", "TRYAGAIN"];
    $("#mgK").innerHTML = kpi("MOVE TOOK", rng(runs.map(r => r.migrate_s), f2) + " s", "100,000 keys of 1 KB, one slot") +
      kpi("CLIENT P99", rng(runs.map(r => r.p99), f2) + " ms", "max " + rng(runs.map(r => r.mx), f1) + " ms") +
      kpi("FAILED OPERATIONS", rng(runs.map(r => r.failed), nf), "gave up after 10 tries", runs.some(r => r.failed) ? "ps-bad" : "ps-ok") +
      kpi("REDIRECTS AND RETRIES", rng(runs.map(r => (r.replies.ASK || 0) + (r.replies.TRYAGAIN || 0) + (r.replies.MOVED || 0)), nf), "replies the client had to handle", runs.some(r => r.replies.ASK) ? "ps-warn" : "ps-ok");
    const top = Math.max(1, ...MG.flat().map(r => Math.max(...all.map(k => r.replies[k] || 0))));
    $("#mgRows").innerHTML = all.map(k => row("-" + k, k === "ASK" ? "key already on the target: ask there once" : (k === "MOVED" ? "slot owned elsewhere: update the map" : "multi-key command split between nodes"),
      Math.max(...runs.map(r => r.replies[k] || 0)) / top * 100, runs.map(r => nf(r.replies[k] || 0)).join(" / "), (runs.some(r => r.replies[k]) && k !== "MOVED") ? "ps-badrow" : "", "replies, run 1 / run 2")).join("");
  }

  /* ---------------------------------------------------------------- practice */
  const CARDS = [
    ["RDB vs AOF in one line each?", "RDB: a forked child writes a point-in-time snapshot (default save points 3600 1 / 300 100 / 60 10000). AOF: every write command appended to a log, replayed on restart."],
    ["What does each appendfsync policy lose on a machine crash?", "always: nothing, if the disk honours fsync. everysec: about 1 s, up to 2 s on a slow disk. no: whatever the kernel hasn't flushed, up to about 30 s on Linux defaults."],
    ["What did a killed process (SIGKILL) lose with AOF everysec?", "Nothing on a healthy disk, even with appendfsync no: the writes were in the kernel's page cache. With 3 s fsyncs it lost 0.15 to 1.83 s, because Redis had postponed writing them to the file."],
    ["Why can appendfsync always still reach tens of thousands of writes a second?", "Group commit: one fsync per event-loop pass covers every write in it. Recorded with 1 ms fsyncs: 780 writes/s for one client, 19,700 for 50."],
    ["What is the multi-part AOF?", "Since 7.0: a directory with a manifest, one base file (RDB format by default) and incremental files. A rewrite writes a new base in a child and swaps the manifest atomically."],
    ["Restart times for 10 million keys?", "Never-rewritten AOF with 20 million commands: 27 s. Rewritten AOF with RDB preamble: 8.6 s. RDB: 7.7 to 8.0 s. Restart time is part of recovery time."],
    ["What does fork cost?", "The main thread stops while page tables are copied: 8 to 93 ms recorded for 0.9 to 3.6 GB. Shown in latest_fork_usec."],
    ["How much extra memory does a BGSAVE need?", "One page per page written during the save (copy-on-write). Writes to the same 10,000 keys: a few MB. Random writes over everything: 58 to 70% of the dataset."],
    ["Why vm.overcommit_memory = 1?", "With heuristic overcommit the kernel may refuse to fork a large process although copy-on-write would never need most pages. Redis warns at start-up."],
    ["Partial vs full resync?", "Replica sends PSYNC id offset. Offset still in the backlog (1 MB default): only the missing bytes. Otherwise a fork, a full snapshot and a replica reload."],
    ["Do replicas expire keys?", "No. They hide keys whose TTL passed (reads return nil) but keep them until the primary's DEL arrives. DBSIZE on a replica can be higher."],
    ["What does WAIT guarantee?", "That this connection's writes reached N replicas' memory when it returns N. On timeout the write is not rolled back, and a failover may still promote a replica without it. Not consensus."],
    ["Quorum vs majority in Sentinel?", "Quorum Sentinels must agree the primary is down (odown). The failover itself needs a leader elected by a majority of all Sentinels."],
    ["How long did a Sentinel failover take?", "down-after-milliseconds plus about 1.3 s: 6.3 s with 5,000 ms, 30.5 to 30.8 s with the 30,000 ms default."],
    ["What does min-replicas-to-write 1 with max-lag 10 do?", "The primary refuses writes (NOREPLICAS) when no replica acknowledged for 10 s. In the split brain it cut the loss from about 2,900 writes to about 1,080."],
    ["How is a key's slot computed?", "CRC16 (XMODEM) of the key mod 16384. If the key has {...} with at least one character inside, only that part is hashed (hash tag)."],
    ["MOVED vs ASK?", "MOVED: the slot lives elsewhere, update your map. ASK: during a migration this key already moved, send only this command there, preceded by ASKING."],
    ["What happens to the rest of the cluster when one primary dies?", "It keeps serving until FAIL is agreed, then answers CLUSTERDOWN for about 1 s until the replica is promoted (cluster-require-full-coverage yes)."],
    ["What is atomic slot migration?", "Redis 8.4+ CLUSTER MIGRATION IMPORT: the target copies the slot and its live writes, then ownership switches in one step. No ASK or TRYAGAIN for clients."],
    ["Sentinel or Cluster?", "Sentinel: one dataset that fits one machine, needs failover. Cluster: data or writes beyond one node, at the price of single-slot multi-key operations and a cluster-aware client."]
  ];
  const QS = [
    { id: "ps-q1", type: "single", diff: 1, stem: "<p>Redis runs with <code>appendonly yes</code> and <code>appendfsync everysec</code>. The disk is healthy (fsync takes well under a millisecond). The Redis process is killed with SIGKILL; the machine keeps running. How many acknowledged writes are lost?</p>",
      options: [["Up to one second of writes", "Wrong: that is the bound for a machine crash. A killed process has already handed its writes to the kernel."],
        ["None: the writes were already passed to the kernel with write(), which survived", "Correct. Recorded: all 331,000 to 349,000 increments came back, and even appendfsync no lost nothing."],
        ["Everything since the last RDB snapshot", "Wrong: that applies to RDB without AOF (recorded: the last 35 s)."],
        ["Up to 30 seconds of writes", "Wrong: that is the bound for appendfsync no on a machine crash."]], correct: [1],
      explain: "<p>fsync protects against losing the kernel's page cache, which only happens when the machine or kernel goes down. A process crash leaves the page cache intact.</p>" },
    { id: "ps-q2", type: "single", diff: 2, stem: "<p>With <code>appendfsync always</code> and every fsync taking about 1 ms, one client got 780 writes a second. Fifty clients together got about 19,700. Why?</p>",
      options: [["Redis switches to everysec under load", "Wrong: the policy doesn't change."],
        ["The 50 clients used pipelining", "Wrong: redis-benchmark sent one command per round trip here."],
        ["The disk got faster with more load", "Wrong: every fsync was slowed by the same 1 ms."],
        ["Redis fsyncs once per event-loop pass, covering every write that arrived in it: group commit", "Correct. About 20 writes per fsync with 50 clients waiting."]], correct: [3],
      explain: "<p>The cost of <code>always</code> is paid per fsync, not per write. Many concurrent clients make it cheaper per write; a single client pays the whole fsync every time.</p>" },
    { id: "ps-q3", type: "single", diff: 2, stem: "<p>A Redis container ran with default settings (RDB only) and had 1,000 keys in <code>dump.rdb</code>. Someone restarts it with <code>--appendonly yes</code> to get better durability. How many keys does it have after the restart?</p>",
      options: [["1,000: Redis loads dump.rdb and starts the AOF from it", "Wrong: with appendonly yes Redis loads only the AOF."],
        ["0: Redis found no AOF, created an empty one and ignored dump.rdb", "Correct. Recorded in the lab: \"Creating AOF base file ... on server start\" and DBSIZE 0. Turn the AOF on with CONFIG SET appendonly yes while the data is loaded."],
        ["It refuses to start until you run redis-check-aof", "Wrong: it starts, empty."],
        ["1,000, but only after a BGREWRITEAOF", "Wrong: the data isn't in memory to rewrite."]], correct: [1],
      explain: "<p>The persistence docs warn that switching by changing the config and restarting can lose data. <code>CONFIG SET appendonly yes</code> writes a full AOF from memory first.</p>" },
    { id: "ps-q4", type: "single", diff: 2, stem: "<p>A 3.6 GB Redis instance runs <code>BGSAVE</code> while clients rewrite random keys across the whole dataset at about 95,000 writes a second. The save takes 8 to 10 s. About how much extra memory did it need?</p>",
      options: [["Almost none: the child only reads", "Wrong: the parent's writes copy pages."],
        ["Exactly 3.6 GB: fork copies the whole process", "Wrong: fork copies page tables; pages are copied only when written."],
        ["2.3 to 2.5 GB: most pages were written during the save and had to be copied", "Correct. Recorded rdb_last_cow_size of 2.3 to 2.5 GB, 63 to 70% of the dataset."],
        ["About 50 MB, the size of the replication backlog", "Wrong: the backlog is 1 MB by default and unrelated to the save."]], correct: [2],
      explain: "<p>Copy-on-write grows with the number of distinct pages written during the save. Writes to the same 10,000 keys cost 7 to 8 MB at the same size.</p>" },
    { id: "ps-q5", type: "multi", diff: 2, stem: "<p>Which statements about Redis replicas are true? Pick all that apply.</p>",
      options: [["A replica deletes expired keys itself, on the same schedule as the primary", "Wrong: only the primary deletes them and sends DEL. The replica hides them meanwhile (EXISTS 0, DBSIZE still counts them)."],
        ["After a short disconnection a replica can catch up with only the missing bytes, if they are still in the backlog", "Correct: a partial resync (sync_partial_ok)."],
        ["Replication is asynchronous: the client gets its reply before the replica has the write", "Correct. That is the data-loss window of a failover."],
        ["A replica evicts keys when it reaches its own maxmemory", "Wrong: replica-ignore-maxmemory yes is the default; evictions come from the primary as DELs."]], correct: [1, 2],
      explain: "<p>Two of four. The replica is a follower of the primary's stream: expiry and eviction decisions come from the primary.</p>" },
    { id: "ps-q6", type: "single", diff: 3, stem: "<p>A client runs <code>SET a 2</code> then <code>WAIT 1 1000</code>. The only replica is frozen. WAIT returns 0 after one second. What is the state of key <code>a</code>?</p>",
      options: [["2 on the primary, visible to every client; it may or may not survive a failover", "Correct. Recorded in the lab: GET a returned \"2\". WAIT reports, it doesn't roll back."],
        ["Unchanged: the write was rolled back because no replica confirmed it", "Wrong: Redis has no rollback; the write was applied before WAIT ran."],
        ["2 on the primary, but hidden from other clients until a replica confirms", "Wrong: Redis has no such visibility rule."],
        ["The primary refuses further writes until the replica returns", "Wrong: only min-replicas-to-write does that."]], correct: [0],
      explain: "<p>That is why WAIT isn't consensus: a timed-out write is already committed on the primary. The application decides what a 0 means.</p>" },
    { id: "ps-q7", type: "single", diff: 2, stem: "<p>Three Sentinels watch a primary with <code>quorum 2</code> and <code>down-after-milliseconds 30000</code>. The primary's process dies. Roughly how long were writes unavailable in our recording?</p>",
      options: [["About 1 second: Sentinels ping every second", "Wrong: they must wait down-after-milliseconds first."],
        ["About 60 seconds: failover-timeout", "Wrong: failover-timeout limits retries; it isn't the detection time."],
        ["About 15 seconds: half of down-after-milliseconds", "Wrong: the whole timeout must pass."],
        ["About 31 seconds: the timeout, then about a second for the vote, promotion and announcement", "Correct. Recorded 30.5 and 30.8 s; with 5,000 ms it was 6.3 s."]], correct: [3],
      explain: "<p>The detection timeout dominates. Lowering it shortens failovers and raises the chance of failing over on a pause.</p>" },
    { id: "ps-q8", type: "numeric", diff: 2, stem: "<p>What hash slot does the key <code>{user:1000}:orders</code> map to? (Hint: the key <code>user:1000</code> is in slot 1649.)</p>",
      answer: 1649, tol: 0, unit: "", mistakes: { "16383": "Slots go from 0 to 16383, but the slot is computed from the tag, not taken from the end of the range." },
      explain: "<p>Only <code>user:1000</code> inside the braces is hashed, so the key shares slot 1649 with <code>user:1000</code> and every other key tagged <code>{user:1000}</code>.</p>" },
    { id: "ps-q9", type: "single", diff: 3, stem: "<p>A six-node cluster (three primaries, three replicas, defaults) loses one primary. What happens to writes for keys on the <i>other</i> two primaries?</p>",
      options: [["They are never affected: each primary is independent", "Wrong: recorded CLUSTERDOWN on every node for about a second."],
        ["They work until the cluster flags the node FAIL, then fail with CLUSTERDOWN for about a second until the replica is promoted", "Correct. With cluster-require-full-coverage yes, a cluster with unserved slots refuses all queries."],
        ["They fail for the whole cluster-node-timeout", "Wrong: they keep working until FAIL is agreed."],
        ["They are redirected with ASK to the replica", "Wrong: ASK belongs to slot migration."]], correct: [1],
      explain: "<p>Recorded with 15,000 ms: FAIL at 17.0 and 20.8 s, state ok about a second later. <code>cluster-require-full-coverage no</code> keeps the other slots available.</p>" },
    { id: "ps-q10", type: "single", diff: 3, stem: "<p>During a key-by-key migration of slot 8999, a client sends <code>MGET {mv}:1 {mv}:2</code> to the source node. <code>{mv}:1</code> has already moved, <code>{mv}:2</code> hasn't. What does the client get?</p>",
      options: [["Both values: the source fetches the moved key from the target", "Wrong: nodes don't proxy for clients."],
        ["MOVED to the target", "Wrong: the slot still belongs to the source."],
        ["-TRYAGAIN: the keys of one command are split between nodes", "Correct. Recorded in the lab: TRYAGAIN Multiple keys request during rehashing of slot."],
        ["ASK for the moved key and the value of the other", "Wrong: a single command can't be split; that is what TRYAGAIN is for."]], correct: [2],
      explain: "<p>Single-key commands get ASK for moved keys. Multi-key commands get TRYAGAIN until all keys are on one side. Atomic slot migration (8.4+) avoids both.</p>" }
  ];
  const OES = [
    { id: "ps-oe1", code: "W", label: "Mechanism", diff: 2, prompt: "How much data can you lose when Redis crashes?",
      model: "<p><b>Middle:</b> It depends on persistence. With no persistence, everything. With RDB only, everything since the last snapshot (minutes with default save points). With AOF and everysec, about one second. With AOF always, nothing, at a throughput cost.</p><p><b>Senior:</b> Separate the process crash from the machine crash. A killed process loses only what was in its own memory: recorded, AOF with any fsync policy lost nothing, RDB lost the 35 s since its last save point, no persistence lost everything; with always the restarted server even had one write more than the client saw acknowledged. A machine crash loses the page cache, so the fsync policy decides: always nothing if the disk honours fsync, everysec about 1 s, up to 2 s on a slow disk because Redis postpones the AOF write while an fsync runs (and then even a process crash loses it: recorded 0.15 to 1.83 s with 3 s fsyncs), no up to about 30 s on Linux defaults. Then add replication: an asynchronous failover loses what wasn't on the replica yet (in our recording, 296 to 1,140 writes when the primary's host died, more with more network delay; nothing when only the process was killed), and a split brain loses everything the isolated primary accepted unless min-replicas-to-write bounds it. Verify on a live system with aof_delayed_fsync, rdb_last_save_time and master_repl_offset vs replica offsets.</p>",
      must: ["Separates process crash from machine crash", "Gives the loss per fsync policy"], nice: ["Mentions that a failover adds the replication lag"], senior: ["Knows the 2 s postponement of everysec on a slow disk"], flags: ["\"Redis has persistence, so nothing is lost\"", "Treats RDB and AOF as the same"], follow: ["What does appendfsync always cost?", "How do you check the replication lag?"] },
    { id: "ps-oe2", code: "C", label: "Comparison", diff: 2, prompt: "Sentinel or Cluster? When would you pick each?",
      model: "<p><b>Middle:</b> Sentinel monitors one primary and its replicas and fails over automatically; every node has all the data. Cluster shards the data over several primaries, each with replicas and built-in failover. Use Sentinel when the data fits one machine, Cluster when it doesn't or one primary can't take the writes.</p><p><b>Senior:</b> They solve different problems: Sentinel availability, Cluster size and write throughput plus availability. Cluster costs you multi-key operations across slots (CROSSSLOT; hash tags fix it for related keys), database 0 only in Redis, a cluster-aware client handling MOVED and ASK, and resharding. Failover timing is similar: down-after-milliseconds or cluster-node-timeout plus about a second (recorded 6.3 s with 5 s detection for Sentinel, 7.1 to 8.2 s with a 5 s node timeout for Cluster). Cluster has a surprise: while a primary's slots are unserved, every node answers CLUSTERDOWN for about a second unless cluster-require-full-coverage is no. Both lose acknowledged writes in a failover because replication is asynchronous. I'd also weigh fork cost: one 50 GB primary forks slowly and needs huge copy-on-write headroom; ten 5 GB shards don't. Managed services hide the choice but not the trade-offs.</p>",
      must: ["Sentinel = HA for one dataset, Cluster = sharding + HA", "Names the multi-key limitation"], nice: ["Mentions hash tags", "Cluster-aware client"], senior: ["Fork and memory headroom as a reason to shard"], flags: ["\"Cluster is just better HA\"", "Doesn't know that both replicate asynchronously"], follow: ["How do you keep a user's keys together in a cluster?", "What happens to the other shards when one primary fails?"] },
    { id: "ps-oe3", code: "D", label: "Design / debugging", diff: 3, prompt: "Redis uses 10 GB on a 16 GB server and latency spikes every few minutes; once it was OOM-killed during a save. What is happening and what do you change?",
      model: "<p><b>Middle:</b> Background saves fork the process. The fork itself pauses Redis, and copy-on-write during the save needs extra memory, up to the size of the data if all of it is written meanwhile. Leave more headroom, save less often, or save on a replica.</p><p><b>Senior:</b> Confirm with INFO: latest_fork_usec against the spikes (recorded 8 to 93 ms for 0.9 to 3.6 GB, so a 10 GB fork is likely 100 to 250 ms), rdb_last_cow_size and the save times against the OOM. Copy-on-write depends on distinct pages written during the save: recorded 5 to 8 MB for hot keys and 58 to 70% of the dataset for random writes, so 10 GB with random writes can need 6 to 7 GB more: past 16 GB. Fixes: set vm.overcommit_memory = 1 so forks aren't refused; lower maxmemory or move to a bigger box (50 to 75% of RAM for write-heavy persisted instances, counting replica output buffers and the backlog); turn persistence off on the primary and save on a replica (careful: a primary with persistence off must not auto-restart empty); fewer save points or AOF with rewrites less often; shard into smaller instances so each fork is short. Keep THP off (Redis does by default).</p>",
      must: ["Identifies fork and copy-on-write", "Proposes headroom or saving on a replica"], nice: ["Uses latest_fork_usec and rdb_last_cow_size"], senior: ["Explains that COW depends on the write pattern", "Warns about an empty auto-restarted primary"], flags: ["Blames the network", "\"Add swap\""], follow: ["How would you measure copy-on-write in production?", "Why is a 50 GB instance worse than five 10 GB ones?"] },
    { id: "ps-oe4", code: "W", label: "Mechanism", diff: 3, prompt: "Does WAIT make Redis strongly consistent?",
      model: "<p><b>Middle:</b> No. WAIT blocks until N replicas acknowledged the connection's writes, which makes loss in a failover less likely, but Redis still replicates asynchronously and failover is best effort.</p><p><b>Senior:</b> Three gaps. On timeout the write is not rolled back: it is already visible on the primary (in the lab, WAIT returned 0 and GET returned the new value). The failover may promote a replica other than the one that acknowledged. And the acknowledgement means the replica's memory, not its disk, unless you use WAITAOF (7.2+). Recorded: with WAIT after every write, no acknowledged write was missing after the primary's host died, but one client's throughput fell from about 13,000 to about 3,400 writes a second with no added delay, 350 with 1 ms each way and 46 with 10 ms. Strong consistency needs consensus on every write (Raft or Paxos); Redis-compatible services that promise durability, such as MemoryDB, put a replicated log underneath.</p>",
      must: ["Says no", "Explains timeout without rollback"], nice: ["Mentions WAITAOF"], senior: ["Gives the throughput cost per round trip", "Names consensus as what's missing"], flags: ["\"WAIT makes it synchronous, so it's consistent\""], follow: ["What would you do when WAIT returns 0?", "What does min-replicas-to-write add?"] },
    { id: "ps-oe5", code: "D", label: "Design / debugging", diff: 2, prompt: "Can Redis be the primary database for this service?",
      model: "<p><b>Middle:</b> For data you can afford to lose a little of, or rebuild, yes, with AOF and replicas. For data that must never be lost or needs rich queries, no. Redis is limited by memory, and replication is asynchronous.</p><p><b>Senior:</b> Walk through the five limits with numbers. Durability on one node: appendfsync always loses nothing on a machine crash and costs an fsync per event-loop pass (8,800 writes/s for one client on a 0.07 ms disk, 780 with 1 ms fsyncs, 19,700 with 50 clients); everysec bounds the loss to 1 to 2 s. Across nodes: an asynchronous failover loses in-flight writes, a split brain up to min-replicas-max-lag seconds; WAIT and WAITAOF narrow it without consensus. Memory is the capacity, with headroom for forks. Queries are by key and structure. Restarts take time (8 to 27 s for 10 million keys). Then decide per data: sessions, counters, leaderboards, rate limits: yes. Money, orders, audit: no, put them in PostgreSQL, or use a Redis-compatible service built on a replicated log if you need both.</p>",
      must: ["Answers per kind of data", "Names asynchronous replication"], nice: ["Gives the cost of appendfsync always"], senior: ["Covers memory headroom and restart time"], flags: ["Yes or no without conditions"], follow: ["Which settings would you use for a session store?", "What would make you move data out of Redis?"] }
  ];
  const WRONG = [
    ["AOF everysec means a crash loses one second.", "A killed process lost nothing with any AOF policy on a healthy disk; the second is for a machine crash. On a slow disk it is up to two seconds, and with 3 s fsyncs even a killed process lost up to 1.8 s."],
    ["appendfsync always is unusably slow.", "It costs one fsync per event-loop pass, shared by everything in it: 19,700 writes a second with 50 clients and 1 ms fsyncs."],
    ["RDB is enough, it saves every minute.", "The default save points need 10,000 changes for the 1-minute rule; with fewer writes a snapshot can be 5 minutes or an hour old. Recorded: a kill lost the 35 s since the last save."],
    ["To switch to AOF, set appendonly yes and restart.", "Redis then loads only the (missing) AOF and starts empty: recorded DBSIZE 0. Use CONFIG SET appendonly yes on the running server."],
    ["BGSAVE runs in the background, so it costs nothing.", "The fork blocks the main thread (8 to 93 ms recorded), and copy-on-write needed up to 70% of the dataset in extra memory."],
    ["Replication makes the data safe.", "It is asynchronous: when the primary's host died, 296 to 1,140 acknowledged writes were missing on the replica, more with more network delay."],
    ["WAIT makes writes synchronous and consistent.", "On timeout nothing is rolled back, and a failover may promote another replica. It narrows the window; it isn't consensus."],
    ["Sentinel with quorum 2 can fail over with two Sentinels alive.", "The quorum detects; the failover needs a majority of all Sentinels to elect a leader."],
    ["Redis Cluster gives you high availability, so use it instead of Sentinel.", "Cluster is for sharding; it brings CROSSSLOT limits and a cluster-aware client. Its failover loses writes the same way."],
    ["In a cluster, one dead primary only affects its own keys.", "With cluster-require-full-coverage yes, every node answered CLUSTERDOWN for about a second until the replica was promoted."]
  ];


  Course.lesson({
    id: "m05-l03",
    setup() {
      segInit("crK", crK, v => { crK = v; renderCr(); }); renderCr();
      segInit("fsD", fsD, v => { fsD = v; renderFs(); });
      segInit("fsC", fsC, v => { fsC = v; renderFs(); }); renderFs();
      segInit("slD", slD, v => { slD = v; renderSl(); }); renderSl();
      renderLd();
      segInit("cwN", cwN, v => { cwN = v; renderCw(); });
      segInit("cwM", cwM, v => { cwM = v; renderCw(); }); renderCw();
      segInit("rlD", rlD, v => { rlD = v; renderRl(); });
      segInit("rlW", rlW, v => { rlW = v; renderRl(); }); renderRl();
      segInit("snD", snD, v => { snD = v; renderSn(); });
      segInit("snR", snR, v => { snR = v; renderSn(); }); renderSn();
      segInit("sbM", sbM, v => { sbM = v; renderSb(); }); renderSb();
      $("#ksEx").innerHTML = KS_EX.slice(0, 6).map((k, i) => '<button type="button" data-v="' + i + '">' + esc(k) + "</button>").join("");
      segInit("ksEx", 1, v => { $("#ksIn").value = KS_EX[v]; renderKs(); });
      $("#ksIn").addEventListener("input", renderKs); renderKs();
      segInit("cfT", cfT, v => { cfT = v; renderCf(); });
      segInit("cfR", cfR, v => { cfR = v; renderCf(); }); renderCf();
      segInit("mgM", mgM, v => { mgM = v; renderMg(); }); renderMg();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
