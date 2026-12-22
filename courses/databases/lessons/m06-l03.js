/* Lesson VI.3 (m06-l03): Consensus and leader election.
 * Widgets: cluster size and placement (qm, computed), Raft step by step (rf, scripted illustration), breaking the etcd leader (ef, recorded),
 * Patroni failover with a cut-off and a paused primary (pt, recorded), fencing tokens on an etcd lock (fz, recorded).
 * Recorded on 2026-12-22 on one 4 vCPU VM with 16 GB: etcd 3.7.5, PostgreSQL 18.7 and Patroni 5.0.0 in Docker; clients Python 3.13
 * (standard library against etcd's JSON gateway, psycopg 3 against PostgreSQL). DATA holds the recorded results (built from the raw
 * client logs, Raft logs and Patroni logs by scripts kept outside the repo). */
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
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  const DATA = {"EF":{"cut_1000_1":{"el":1.037,"gap":1.262,"tb":2,"ta":3,"lat":3.6,"s":[[-1.0,7,0],[-0.9,7,0],[-0.8,8,0],[-0.7,7,0],[-0.6,7,0],[-0.5,7,0],[-0.4,7,0],[-0.3,8,0],[-0.2,7,0],[-0.1,7,0],[-0.0,7,0],[0.1,0,1],[0.2,0,0],[0.3,0,0],[0.4,0,1],[0.5,0,0],[0.6,0,0],[0.7,0,1],[0.8,0,0],[0.9,0,0],[1.0,0,1],[1.1,0,0],[1.2,0,0],[1.3,4,0],[1.4,5,0],[1.5,6,0],[1.6,6,0],[1.7,6,0],[1.8,7,0],[1.9,8,0],[2.0,7,0],[2.1,7,0],[2.2,7,0],[2.3,7,0],[2.4,7,0],[2.5,7,0],[2.6,7,0],[2.7,7,0],[2.8,7,0],[2.9,7,0],[3.0,7,0],[3.1,7,0],[3.2,7,0],[3.3,7,0],[3.4,7,0],[3.5,7,0],[3.6,7,0],[3.7,7,0],[3.8,7,0],[3.9,7,0],[4.0,7,0],[4.1,7,0],[4.2,7,0],[4.3,7,0],[4.4,7,0],[4.5,7,0],[4.6,7,0],[4.7,7,0],[4.8,7,0],[4.9,8,0],[5.0,7,0]],"timeouts":4,"rs":[14,13,967,2.54],"rl":[14,14]},"cut_1000_2":{"el":1.018,"gap":1.263,"tb":2,"ta":3,"lat":3.71,"s":[[-1.0,8,0],[-0.9,7,0],[-0.8,7,0],[-0.7,8,0],[-0.6,7,0],[-0.5,7,0],[-0.4,7,0],[-0.3,7,0],[-0.2,8,0],[-0.1,7,0],[0.0,2,1],[0.1,0,0],[0.2,0,0],[0.3,0,1],[0.4,0,0],[0.5,0,0],[0.6,0,1],[0.7,0,0],[0.8,0,0],[0.9,0,1],[1.0,0,0],[1.1,0,0],[1.2,1,0],[1.3,8,0],[1.4,7,0],[1.5,7,0],[1.6,8,0],[1.7,7,0],[1.8,8,0],[1.9,7,0],[2.0,7,0],[2.1,8,0],[2.2,7,0],[2.3,7,0],[2.4,8,0],[2.5,7,0],[2.6,8,0],[2.7,6,0],[2.8,8,0],[2.9,7,0],[3.0,7,0],[3.1,8,0],[3.2,7,0],[3.3,8,0],[3.4,7,0],[3.5,7,0],[3.6,8,0],[3.7,7,0],[3.8,8,0],[3.9,7,0],[4.0,7,0],[4.1,8,0],[4.2,7,0],[4.3,7,0],[4.4,8,0],[4.5,7,0],[4.6,8,0],[4.7,7,0],[4.8,7,0],[4.9,8,0]],"timeouts":4,"rs":[14,13,1001,2.28],"rl":[14,14]},"kill_1000_1":{"el":1.233,"gap":1.264,"tb":2,"ta":3,"lat":3.44,"s":[[-1.0,7,0],[-0.9,7,0],[-0.8,7,0],[-0.7,7,0],[-0.6,7,0],[-0.5,8,0],[-0.4,7,0],[-0.3,7,0],[-0.2,8,0],[-0.1,7,0],[0.0,4,1],[0.1,0,0],[0.2,0,0],[0.3,0,1],[0.4,0,0],[0.5,0,0],[0.6,0,1],[0.7,0,0],[0.8,0,0],[0.9,0,1],[1.0,0,0],[1.1,0,0],[1.2,0,0],[1.3,7,0],[1.4,7,0],[1.5,7,0],[1.6,7,0],[1.7,8,0],[1.8,7,0],[1.9,7,0],[2.0,8,0],[2.1,7,0],[2.2,7,0],[2.3,8,0],[2.4,7,0],[2.5,7,0],[2.6,8,0],[2.7,7,0],[2.8,7,0],[2.9,7,0],[3.0,8,0],[3.1,7,0],[3.2,7,0],[3.3,7,0],[3.4,8,0],[3.5,7,0],[3.6,7,0],[3.7,7,0],[3.8,8,0],[3.9,7,0],[4.0,7,0],[4.1,7,0],[4.2,8,0],[4.3,7,0],[4.4,7,0],[4.5,7,0],[4.6,8,0],[4.7,7,0],[4.8,7,0],[4.9,7,0]],"timeouts":4},"kill_1000_2":{"el":1.734,"gap":1.888,"tb":2,"ta":3,"lat":3.78,"s":[[-1.0,7,0],[-0.9,7,0],[-0.8,7,0],[-0.7,7,0],[-0.6,7,0],[-0.5,7,0],[-0.4,8,0],[-0.3,7,0],[-0.2,7,0],[-0.1,7,0],[-0.0,5,1],[0.1,0,0],[0.2,0,0],[0.3,0,1],[0.4,0,0],[0.5,0,0],[0.6,0,0],[0.7,0,1],[0.8,0,0],[0.9,0,0],[1.0,0,1],[1.1,0,0],[1.2,0,0],[1.3,0,1],[1.4,0,0],[1.5,0,0],[1.6,0,1],[1.7,0,0],[1.8,0,0],[1.9,4,0],[2.0,7,0],[2.1,8,0],[2.2,7,0],[2.3,7,0],[2.4,8,0],[2.5,7,0],[2.6,7,0],[2.7,8,0],[2.8,7,0],[2.9,8,0],[3.0,7,0],[3.1,7,0],[3.2,8,0],[3.3,7,0],[3.4,7,0],[3.5,8,0],[3.6,7,0],[3.7,7,0],[3.8,8,0],[3.9,7,0],[4.0,8,0],[4.1,7,0],[4.2,8,0],[4.3,7,0],[4.4,8,0],[4.5,7,0],[4.6,7,0],[4.7,8,0],[4.8,7,0],[4.9,7,0],[5.0,8,0]],"timeouts":6},"kill_2500_1":{"el":3.345,"gap":3.447,"tb":2,"ta":3,"lat":3.69,"s":[[-1.0,7,0],[-0.9,7,0],[-0.8,7,0],[-0.7,7,0],[-0.6,8,0],[-0.5,7,0],[-0.4,7,0],[-0.3,7,0],[-0.2,8,0],[-0.1,7,0],[0.0,4,1],[0.1,0,0],[0.2,0,0],[0.3,0,1],[0.4,0,0],[0.5,0,0],[0.6,0,1],[0.7,0,0],[0.8,0,0],[0.9,0,1],[1.0,0,0],[1.1,0,0],[1.2,0,0],[1.3,0,1],[1.4,0,0],[1.5,0,0],[1.6,0,1],[1.7,0,0],[1.8,0,0],[1.9,0,1],[2.0,0,0],[2.1,0,0],[2.2,0,1],[2.3,0,0],[2.4,0,0],[2.5,0,1],[2.6,0,0],[2.7,0,0],[2.8,0,1],[2.9,0,0],[3.0,0,0],[3.1,0,1],[3.2,0,0],[3.3,0,0],[3.4,1,0],[3.5,7,0],[3.6,7,0],[3.7,8,0],[3.8,7,0],[3.9,7,0],[4.0,7,0],[4.1,8,0],[4.2,7,0],[4.3,7,0],[4.4,8,0],[4.5,7,0],[4.6,7,0],[4.7,8,0],[4.8,7,0],[4.9,7,0]],"timeouts":11},"kill_2500_2":{"el":3.268,"gap":3.446,"tb":2,"ta":3,"lat":3.6,"s":[[-1.0,7,0],[-0.9,7,0],[-0.8,8,0],[-0.7,7,0],[-0.6,7,0],[-0.5,8,0],[-0.4,7,0],[-0.3,7,0],[-0.2,7,0],[-0.1,8,0],[0.0,2,1],[0.1,0,0],[0.2,0,0],[0.3,0,1],[0.4,0,0],[0.5,0,0],[0.6,0,1],[0.7,0,0],[0.8,0,0],[0.9,0,1],[1.0,0,0],[1.1,0,0],[1.2,0,1],[1.3,0,0],[1.4,0,0],[1.5,0,1],[1.6,0,0],[1.7,0,0],[1.8,0,0],[1.9,0,1],[2.0,0,0],[2.1,0,0],[2.2,0,1],[2.3,0,0],[2.4,0,0],[2.5,0,1],[2.6,0,0],[2.7,0,0],[2.8,0,1],[2.9,0,0],[3.0,0,0],[3.1,0,1],[3.2,0,0],[3.3,0,0],[3.4,3,0],[3.5,7,0],[3.6,7,0],[3.7,8,0],[3.8,7,0],[3.9,7,0],[4.0,8,0],[4.1,7,0],[4.2,8,0],[4.3,7,0],[4.4,8,0],[4.5,7,0],[4.6,8,0],[4.7,7,0],[4.8,8,0],[4.9,7,0]],"timeouts":11},"pause_1000_1":{"el":1.53,"gap":1.575,"tb":2,"ta":3,"lat":3.67,"s":[[-1.0,8,0],[-0.9,7,0],[-0.8,7,0],[-0.7,7,0],[-0.6,8,0],[-0.5,7,0],[-0.4,7,0],[-0.3,8,0],[-0.2,7,0],[-0.1,7,0],[-0.0,5,1],[0.1,0,0],[0.2,0,0],[0.3,0,1],[0.4,0,0],[0.5,0,0],[0.6,0,1],[0.7,0,0],[0.8,0,0],[0.9,0,0],[1.0,0,1],[1.1,0,0],[1.2,0,0],[1.3,0,1],[1.4,0,0],[1.5,0,0],[1.6,5,0],[1.7,7,0],[1.8,7,0],[1.9,8,0],[2.0,7,0],[2.1,7,0],[2.2,7,0],[2.3,7,0],[2.4,7,0],[2.5,8,0],[2.6,7,0],[2.7,7,0],[2.8,7,0],[2.9,7,0],[3.0,7,0],[3.1,8,0],[3.2,7,0],[3.3,7,0],[3.4,7,0],[3.5,7,0],[3.6,7,0],[3.7,7,0],[3.8,8,0],[3.9,7,0],[4.0,7,0],[4.1,7,0],[4.2,7,0],[4.3,7,0],[4.4,7,0],[4.5,8,0],[4.6,7,0],[4.7,7,0],[4.8,7,0],[4.9,7,0],[5.0,8,0]],"timeouts":5},"pause_1000_2":{"el":1.133,"gap":1.263,"tb":2,"ta":3,"lat":3.52,"s":[[-1.0,7,0],[-0.9,7,0],[-0.8,7,0],[-0.7,8,0],[-0.6,7,0],[-0.5,7,0],[-0.4,8,0],[-0.3,7,0],[-0.2,8,0],[-0.1,7,0],[-0.0,4,1],[0.1,0,0],[0.2,0,0],[0.3,0,1],[0.4,0,0],[0.5,0,0],[0.6,0,1],[0.7,0,0],[0.8,0,0],[0.9,0,1],[1.0,0,0],[1.1,0,0],[1.2,0,0],[1.3,7,0],[1.4,6,0],[1.5,7,0],[1.6,7,0],[1.7,7,0],[1.8,7,0],[1.9,7,0],[2.0,7,0],[2.1,6,0],[2.2,7,0],[2.3,6,0],[2.4,6,0],[2.5,7,0],[2.6,7,0],[2.7,7,0],[2.8,7,0],[2.9,7,0],[3.0,7,0],[3.1,7,0],[3.2,7,0],[3.3,6,0],[3.4,6,0],[3.5,7,0],[3.6,8,0],[3.7,7,0],[3.8,7,0],[3.9,7,0],[4.0,8,0],[4.1,7,0],[4.2,7,0],[4.3,6,0],[4.4,5,0],[4.5,8,0],[4.6,7,0],[4.7,7,0],[4.8,8,0],[4.9,7,0],[5.0,7,0]],"timeouts":4}},"PT":{"cut_async_1":{"demote":16.97,"lastA":16.95,"np":27.88,"heal":60.22,"npn":"pg3","aAck":785,"aLost":775,"bLost":775,"overlap":0,"hang":0.01,"bGap":10.91,"Aok":[47,46,47,46,46,10,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Alost":[0,0,0,0,0,36,46,47,46,46,47,46,46,46,47,46,46,46,47,46,46,45,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bold":[47,46,47,46,46,46,46,47,46,46,47,46,46,46,47,46,46,46,47,46,46,45,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bnew":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,7,47,46,47,46,46,46,46,46,47,46,46,47,46,46,47,45,43,47,46,46,46,47,46,46,46,47,46,47,45,47,46,46,47,46,46,47,46,47,46,46,47,46],"Blost":[0,0,0,0,0,36,46,47,46,46,47,46,46,46,47,46,46,46,47,46,46,45,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]},"cut_async_2":{"demote":16.52,"lastA":16.5,"np":27.24,"heal":60.22,"npn":"pg3","aAck":767,"aLost":757,"bLost":757,"overlap":0,"hang":0.02,"bGap":10.64,"Aok":[46,46,46,44,45,10,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Alost":[0,0,0,0,0,36,47,46,46,46,46,47,47,46,47,46,47,46,47,46,47,24,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bold":[46,46,46,44,46,46,47,46,46,46,46,47,47,46,47,46,47,46,47,47,46,24,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bnew":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,40,47,46,47,46,46,46,46,46,47,46,46,47,46,46,47,46,47,46,46,46,47,46,46,46,46,47,46,46,46,47,46,46,47,46,46,46,47,46,47,46,47,46],"Blost":[0,0,0,0,0,36,47,46,46,46,46,47,47,46,47,46,47,46,47,47,46,24,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]},"cut_sync_1":{"demote":16.07,"lastA":0.18,"np":26.87,"heal":60.23,"npn":"pg2","aAck":7,"aLost":0,"bLost":0,"overlap":0,"hang":15.88,"bGap":26.78,"Aok":[45,46,45,45,45,7,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Alost":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bold":[45,46,45,45,45,7,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bnew":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,47,46,47,46,47,46,47,44,46,47,47,45,47,47,46,46,46,47,46,47,47,44,45,44,45,44,43,41,39,44,44,44,45,44,45,44,45,45,45,44,45,45,45],"Blost":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]},"cut_sync_2":{"demote":16.37,"lastA":0.14,"np":27.05,"heal":60.21,"npn":"pg2","aAck":7,"aLost":0,"bLost":0,"overlap":0,"hang":16.21,"bGap":27.09,"Aok":[45,45,46,45,45,7,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Alost":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bold":[45,45,46,45,45,7,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bnew":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,36,45,44,45,45,45,45,44,45,44,45,45,45,45,44,45,44,37,45,44,44,45,45,45,44,45,45,45,45,45,45,45,44,45,45,43,46,45,45,45,44,46,45],"Blost":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]},"pause_async_1":{"demote":50.29,"lastA":50.27,"np":27.69,"heal":50.06,"npn":"pg2","aAck":12,"aLost":9,"bLost":9,"overlap":9,"hang":50.03,"bGap":50.04,"Aok":[46,47,47,47,46,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Alost":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,9,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bold":[46,47,47,47,46,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,9,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bnew":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,23,47,46,46,47,46,47,46,46,47,47,46,47,47,46,47,47,46,47,46],"Blost":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,9,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"zwin":0.21},"pause_async_2":{"demote":50.31,"lastA":50.29,"np":27.75,"heal":50.08,"npn":"pg3","aAck":12,"aLost":9,"bLost":9,"overlap":9,"hang":50.03,"bGap":50.05,"Aok":[47,46,47,46,47,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Alost":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,9,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bold":[47,46,47,46,47,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,9,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"Bnew":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,22,46,47,46,47,46,47,46,47,46,46,47,46,47,42,46,47,46,47,46],"Blost":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,9,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"zwin":0.21}},"FZ":{"claim_1":{"n":100,"final":200,"claimed":200,"rejected":26,"freezes":26,"ep":[[1.015,"w2","acquired",41],[1.017,"w2","freeze",41],[3.051,"w1","writes",3,20,23,43],[3.173,"w1","acquired",50],[3.174,"w1","freeze",50],[4.017,"w2","thaw",41],[4.018,"w2","write_rejected",41,20,21]]},"claim_2":{"n":100,"final":200,"claimed":200,"rejected":21,"freezes":26,"ep":[[1.028,"w2","acquired",41],[1.03,"w2","freeze",41],[3.416,"w1","writes",14,20,34,43],[3.992,"w1","acquired",72],[3.993,"w1","freeze",72],[4.03,"w2","thaw",41],[4.031,"w2","write_rejected",41,20,21]]},"fenced_1":{"n":100,"final":199,"claimed":200,"rejected":21,"freezes":26,"ep":[[56.989,"w2","acquired",399],[56.99,"w2","freeze",399],[59.373,"w1","acquired",401],[59.374,"w1","freeze",401],[59.99,"w2","thaw",399],[59.992,"w2","write_ok",399,179,180],[61.372,"w2","acquired",403],[61.373,"w2","freeze",403],[62.374,"w1","thaw",401],[62.376,"w1","write_ok",401,179,180]]},"fenced_2":{"n":100,"final":200,"claimed":200,"rejected":20,"freezes":26,"ep":[[1.026,"w2","acquired",41],[1.026,"w2","freeze",41],[3.202,"w1","writes",14,20,34,43],[3.753,"w1","acquired",72],[3.754,"w1","freeze",72],[4.027,"w2","thaw",41],[4.028,"w2","write_rejected",41,20,21]]},"plain_1":{"n":100,"final":140,"claimed":200,"rejected":0,"freezes":22,"ep":[[1.043,"w1","writes",1,20,21,41],[1.114,"w2","acquired",43],[1.116,"w2","freeze",43],[3.493,"w1","writes",2,21,23,45],[3.567,"w1","acquired",50],[3.568,"w1","freeze",50],[4.116,"w2","thaw",43],[4.118,"w2","write_ok",43,21,22]]},"plain_2":{"n":100,"final":131,"claimed":200,"rejected":0,"freezes":23,"ep":[[1.056,"w1","writes",1,20,21,41],[1.086,"w2","acquired",43],[1.087,"w2","freeze",43],[3.33,"w1","writes",13,21,34,45],[3.811,"w1","acquired",72],[3.812,"w1","freeze",72],[4.087,"w2","thaw",43],[4.089,"w2","write_ok",43,21,22]]}}};

  /* ---------- Cluster size and placement (qm, computed) ---------- */
  let qmN = "3", qmZ = "1";
  function renderQm() {
    const N = +qmN, Z = +qmZ, maj = Math.floor(N / 2) + 1, tol = N - maj;
    const per = Array.from({ length: Z }, (_, i) => Math.floor(N / Z) + (i < N % Z ? 1 : 0));
    const biggest = Math.max.apply(null, per), zoneOk = Z > 1 && N - biggest >= maj;
    const W = 640, H = 120, zw = (W - 20) / Z;
    let s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + N + " voting members in " + Z + " zone" + (Z > 1 ? "s" : "") + ": " + per.join(" + ") + '">';
    per.forEach((c, z) => {
      const x0 = 10 + z * zw;
      s += '<rect x="' + (x0 + 4) + '" y="8" width="' + (zw - 8) + '" height="' + (H - 16) + '" rx="10" class="soft-box"/><text x="' + (x0 + 14) + '" y="26" class="sv-small">zone ' + String.fromCharCode(65 + z) + "</text>";
      for (let i = 0; i < c; i++) {
        const cx = x0 + 30 + i * 44, cy = 70;
        s += '<circle cx="' + cx + '" cy="' + cy + '" r="16" class="' + (zoneOk || Z === 1 ? "ok-box" : (c === biggest ? "warn-box" : "ok-box")) + '"/><text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" class="sv-mono">' + "n" + (per.slice(0, z).reduce((a, b) => a + b, 0) + i + 1) + "</text>";
      }
    });
    $("#qmSvg").innerHTML = s + "</svg>";
    $("#qmK").innerHTML = kpi("Majority (votes needed)", maj + " of " + N) + kpi("Members that may fail", String(tol), tol === 0 ? "any failure stops writes" : "", tol === 0 ? "tc-bad" : "tc-ok") +
      kpi("Zone that may fail", Z === 1 ? "none" : (zoneOk ? "any one" : "not the biggest"), Z === 1 ? "one zone is one failure domain" : per.join(" + ") + " members", Z === 1 || !zoneOk ? "tc-warn" : "tc-ok");
    const notes = [];
    if (N === 2) notes.push("Two members need both for a majority: the cluster tolerates no failure at all, worse than one node, because either one going down stops writes.");
    else if (N % 2 === 0) notes.push(N + " members tolerate " + tol + " failure" + (tol > 1 ? "s" : "") + ", the same as " + (N - 1) + ", while every write waits for " + maj + " acknowledgements instead of " + (Math.floor((N - 1) / 2) + 1) + ". The extra member adds cost and one more thing to fail.");
    else notes.push(N + " members tolerate " + tol + " failure" + (tol > 1 ? "s" : "") + ". A write commits when the leader and " + (maj - 1) + " other" + (maj > 2 ? "s" : "") + " have it, so the slowest " + tol + " member" + (tol > 1 ? "s don't" : " doesn't") + " add latency.");
    if (Z === 2) notes.push("With two zones, losing zone A (" + per[0] + " members) leaves " + (N - per[0]) + ", below the majority of " + maj + ": the survivors can't elect a leader. A third site, even with one tie-breaking member, fixes it.");
    if (Z === 3) notes.push(zoneOk ? "Any single zone can fail and the other two still hold a majority." : "The biggest zone holds too many members: losing it leaves less than a majority.");
    $("#qmOut").innerHTML = notes.join(" ");
  }

  /* ---------- Raft step by step (rf, scripted from the paper's rules) ---------- */
  /* node: [role F|C|L, term, log terms, commit index, flags: d = down, c = cut off] ; msgs: lines of text ; cut: draw a partition after node index */
  const N5 = ["S1", "S2", "S3", "S4", "S5"];
  const RF = {
    elect: [
      { n: [["L", 1, [1, 1], 2, "d"], ["F", 1, [1, 1], 2], ["F", 1, [1, 1], 2], ["F", 1, [1, 1], 2], ["F", 1, [1, 1], 2]], m: ["S1, the leader of term 1, has crashed. The others stop receiving heartbeats; each has its own randomized election timer running."],
        t: "Every follower waits for a heartbeat. Their timeouts are random (here between 150 and 300 ms), so one of them almost always fires well before the rest." },
      { n: [["L", 1, [1, 1], 2, "d"], ["F", 1, [1, 1], 2], ["C", 2, [1, 1], 2], ["F", 1, [1, 1], 2], ["F", 1, [1, 1], 2]], m: ["S3 → S2, S4, S5: RequestVote(term 2, last entry: index 2, term 1)", "S3 → S1: no answer (down)"],
        t: "S3's timer fires first. It moves to term 2, becomes a candidate, votes for itself, and asks everyone for a vote, sending the position of its last log entry so voters can apply the election restriction." },
      { n: [["L", 1, [1, 1], 2, "d"], ["F", 2, [1, 1], 2], ["L", 2, [1, 1], 2], ["F", 2, [1, 1], 2], ["F", 1, [1, 1], 2]], m: ["S2 → S3: vote granted (term 2)", "S4 → S3: vote granted (term 2)", "S5: hasn't answered yet"],
        t: "S2 and S4 haven't voted in term 2, and S3's log is at least as up to date as theirs, so both grant. With its own vote S3 has 3 of 5: a majority. It is leader of term 2. Nobody else can win term 2, because each server votes once per term." },
      { n: [["L", 1, [1, 1], 2, "d"], ["F", 2, [1, 1], 2], ["L", 2, [1, 1], 2], ["F", 2, [1, 1], 2], ["F", 2, [1, 1], 2]], m: ["S3 → all: AppendEntries(term 2) heartbeat", "S5 adopts term 2 and resets its timer"],
        t: "The new leader sends heartbeats at once. They reset every follower's timer, so nobody else starts an election. S5 learns about term 2 from the heartbeat." },
      { n: [["F", 1, [1, 1], 2], ["F", 2, [1, 1], 2], ["L", 2, [1, 1], 2], ["F", 2, [1, 1], 2], ["F", 2, [1, 1], 2]], m: ["S1 restarts in term 1", "S3 → S1: AppendEntries(term 2) → S1 adopts term 2, follows S3"],
        t: "S1 comes back. Even if it had resumed believing it led term 1, the first message carrying term 2 would make it step down: a higher term always wins. The term number is Raft's built-in fence against old leaders." }
    ],
    repl: [
      { n: [["F", 2, [1, 1], 2], ["F", 2, [1, 1], 2], ["L", 2, [1, 1, 2], 2], ["F", 2, [1, 1], 2], ["F", 2, [1], 1]], m: ["Client → S3: set x = 5", "S3 appends it as entry 3 (term 2), not committed"],
        t: "Only the leader accepts writes. It appends the command to its own log first. The client gets no answer yet. S5 is behind: it never received entry 2." },
      { n: [["F", 2, [1, 1, 2], 2], ["F", 2, [1, 1, 2], 2], ["L", 2, [1, 1, 2], 2], ["F", 2, [1, 1], 2], ["F", 2, [1], 1]], m: ["S3 → all: AppendEntries(prev: index 2 term 1, entry 3)", "S1, S2: prev matches, stored, ack", "S4: slow, no answer yet", "S5: rejects, it has no entry 2"],
        t: "Each AppendEntries names the entry just before the new one. A follower stores the new entry only if it has that previous entry with the same term: this consistency check keeps every log a prefix of the leader's." },
      { n: [["F", 2, [1, 1, 2], 2], ["F", 2, [1, 1, 2], 2], ["L", 2, [1, 1, 2], 3], ["F", 2, [1, 1], 2], ["F", 2, [1], 1]], m: ["S3 counts itself, S1, S2: 3 of 5", "S3 commits entry 3, applies x = 5, answers the client: OK"],
        t: "Entry 3 is on a majority and was created in the leader's current term, so it's committed. The leader applies it to its state machine and only now replies. From here on, every future leader is guaranteed to have it." },
      { n: [["F", 2, [1, 1, 2], 3], ["F", 2, [1, 1, 2], 3], ["L", 2, [1, 1, 2], 3], ["F", 2, [1, 1, 2], 3], ["F", 2, [1, 1, 2], 3]], m: ["S3 → S5: retry from entry 2 (prev: index 1)", "S3 → all: heartbeat with commit index 3", "S4 stores entry 3; S5 stores entries 2 and 3; all apply up to 3"],
        t: "For S5 the leader walked back one entry and resent from index 2; the check now passes. The next heartbeat carries the commit index, and followers apply everything up to it. The followers acknowledged late, but nothing waited for them." }
    ],
    crash: [
      { n: [["F", 2, [1, 1, 2, 2], 3], ["F", 2, [1, 1, 2], 3], ["L", 2, [1, 1, 2, 2], 3, "d"], ["F", 2, [1, 1], 2], ["F", 2, [1, 1], 2]], m: ["Entry 3 is on S1, S2, S3: committed", "Entry 4 reached only S3 and S1: not committed, its client got no answer", "S3 crashes"],
        t: "The leader crashes mid-replication. Entry 3 is committed (on 3 of 5). Entry 4 is on two servers only, so it was never committed and never acknowledged." },
      { n: [["F", 2, [1, 1, 2, 2], 3], ["F", 2, [1, 1, 2], 3], ["L", 2, [1, 1, 2, 2], 3, "d"], ["F", 2, [1, 1], 2], ["C", 3, [1, 1], 2]], m: ["S5 → all: RequestVote(term 3, last entry: index 2 term 1)", "S4 → S5: granted (same log)", "S1 → S5: refused, my last entry has term 2", "S2 → S5: refused, my last entry has term 2"],
        t: "S5 times out first, but its log lacks the committed entry 3. S1 and S2 refuse: the election restriction. Two votes of five, no majority. This is exactly how a committed entry survives: every majority contains a server that has it." },
      { n: [["F", 4, [1, 1, 2, 2], 3], ["L", 4, [1, 1, 2], 3], ["L", 2, [1, 1, 2, 2], 3, "d"], ["F", 4, [1, 1], 2], ["F", 4, [1, 1], 2]], m: ["S2 → all: RequestVote(term 4, last entry: index 3 term 2)", "S4, S5 → S2: granted", "S1 → S2: refused, my log is longer with the same last term"],
        t: "After another timeout S2 tries in term 4. S4 and S5 grant: S2's log is more up to date than theirs. S1 refuses (its log is longer), but S2 already has 3 of 5. It is leader of term 4 and holds every committed entry." },
      { n: [["F", 4, [1, 1, 2, 4], 3], ["L", 4, [1, 1, 2, 4], 4], ["L", 2, [1, 1, 2, 2], 3, "d"], ["F", 4, [1, 1, 2, 4], 4], ["F", 4, [1, 1, 2, 4], 4]], m: ["S2 appends a term-4 entry at index 4 and replicates it", "S1's old entry 4 (term 2) conflicts and is overwritten", "Entry 4 (term 4) on 4 of 5: committed, and entry 3 with it"],
        t: "The new leader's own entry overwrites S1's uncommitted entry 4 from the old term. That write is lost, but it was never acknowledged, so no client was promised anything. Committing a term-4 entry also commits everything before it (the paper's Figure 8 rule)." }
    ],
    part: [
      { n: [["L", 2, [1, 1, 2], 3], ["F", 2, [1, 1, 2], 3], ["F", 2, [1, 1, 2], 3], ["F", 2, [1, 1, 2], 3], ["F", 2, [1, 1, 2], 3]], m: ["The network splits: {S1, S2} | {S3, S4, S5}", "S1 is still leader of term 2, on the small side"], cut: 1,
        t: "A partition leaves the leader with one follower. Nothing tells S1 that anything happened: it just stops getting acknowledgements from three servers." },
      { n: [["L", 2, [1, 1, 2, 2], 3], ["F", 2, [1, 1, 2, 2], 3], ["F", 2, [1, 1, 2], 3], ["F", 2, [1, 1, 2], 3], ["F", 2, [1, 1, 2], 3]], m: ["Client A → S1: set y = 7", "S1, S2 store it as entry 4 (term 2): 2 of 5, cannot commit", "Client A waits"], cut: 1,
        t: "The old leader still accepts the write into its log, but it can only reach two servers, so the entry can't commit and the client gets no answer. Raft writes are safe on the small side; they just hang." },
      { n: [["L", 2, [1, 1, 2, 2], 3], ["F", 2, [1, 1, 2, 2], 3], ["F", 3, [1, 1, 2], 3], ["L", 3, [1, 1, 2], 3], ["F", 3, [1, 1, 2], 3]], m: ["S4: timer fires, pre-vote: S3, S5 haven't heard a leader, they'd vote", "S4 → S3, S5: RequestVote(term 3) → granted", "S4 is leader of term 3"], cut: 1,
        t: "On the big side the followers' timers fire. S4 wins term 3 with three votes. For a moment two servers call themselves leader, in different terms, but only one of them can commit anything." },
      { n: [["F", 2, [1, 1, 2, 2], 3], ["F", 2, [1, 1, 2, 2], 3], ["F", 3, [1, 1, 2, 3], 4], ["L", 3, [1, 1, 2, 3], 4], ["F", 3, [1, 1, 2, 3], 4]], m: ["Client B → S4: set z = 9 → entry 4 (term 3) on S3, S4, S5: committed, OK", "S1: no majority heard for an election timeout → steps down (check-quorum)", "Client A's request times out: outcome unknown"], cut: 1,
        t: "The majority side keeps working. With check-quorum, S1 notices it hasn't heard from a majority and steps down by itself, still in term 2 (pre-vote keeps it from inflating its term). A linearizable read sent to S1 now fails; a local read returns old data." },
      { n: [["F", 3, [1, 1, 2, 3], 4], ["F", 3, [1, 1, 2, 3], 4], ["F", 3, [1, 1, 2, 3], 4], ["L", 3, [1, 1, 2, 3], 4], ["F", 3, [1, 1, 2, 3], 4]], m: ["The network heals", "S4 → S1, S2: AppendEntries(term 3) → both adopt term 3", "Their entry 4 (term 2, y = 7) conflicts and is replaced by z = 9"],
        t: "The first message from term 3 moves S1 and S2 to term 3, and their uncommitted entry is overwritten. y = 7 is gone, which is correct: it was never committed. Client A must retry, and should use an idempotency key in case it did land (III.5)." }
    ]
  };
  let rfS = "elect", rfI = 0;
  function renderRf() {
    const steps = RF[rfS], st = steps[rfI], W = 640, H = 166, cw = W / 5;
    let s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(st.n.map((x, i) => N5[i] + ": " + ({ L: "leader", C: "candidate", F: "follower" })[x[0]] + ", term " + x[1] + ", " + x[2].length + " entries, committed up to " + x[3] + (x[4] ? ", down" : "")).join("; ")) + '">';
    st.n.forEach((x, i) => {
      const x0 = i * cw + 8, w = cw - 16, down = x[4] === "d";
      const cls = down ? "soft-box" : x[0] === "L" ? "acc-box" : x[0] === "C" ? "warn-box" : "soft-box";
      s += '<rect x="' + x0 + '" y="8" width="' + w + '" height="62" rx="10" class="' + cls + '"' + (down ? ' stroke-dasharray="5 4" opacity="0.6"' : "") + "/>";
      s += '<text x="' + (x0 + w / 2) + '" y="30" text-anchor="middle" class="sv-head">' + N5[i] + (x[0] === "L" ? " &#9733;" : "") + "</text>";
      s += '<text x="' + (x0 + w / 2) + '" y="47" text-anchor="middle" class="sv-small">' + (down ? "down" : ({ L: "leader", C: "candidate", F: "follower" })[x[0]]) + "</text>";
      s += '<text x="' + (x0 + w / 2) + '" y="62" text-anchor="middle" class="sv-mono">term ' + x[1] + "</text>";
      x[2].forEach((t, j) => {
        const bx = x0 + 4 + j * 22, by = 84, com = j < x[3];
        s += '<rect x="' + bx + '" y="' + by + '" width="20" height="24" rx="3" class="' + (t >= 4 ? "acc-box" : t >= 2 ? "p2" : "p1") + '"' + (com ? ' stroke-width="2.2"' : ' stroke-dasharray="3 2"') + (down ? ' opacity="0.6"' : "") + "/>";
        s += '<text x="' + (bx + 10) + '" y="' + (by + 16) + '" text-anchor="middle" class="sv-mono">' + t + "</text>";
      });
      s += '<text x="' + (x0 + 4) + '" y="128" class="sv-tiny">committed: ' + x[3] + "</text>";
    });
    if (st.cut != null) { const cx = (st.cut + 1) * cw; s += '<line x1="' + cx + '" x2="' + cx + '" y1="2" y2="134" class="arrow-warn"/><text x="' + (cx + 4) + '" y="146" class="sv-small">partition</text>'; }
    s += '<text x="4" y="' + (st.cut != null ? 160 : 150) + '" class="sv-tiny">log entries: number = term; solid outline = committed, dashed = not yet</text></svg>';
    $("#rfSvg").innerHTML = s;
    $("#rfPos").textContent = "Step " + (rfI + 1) + " of " + steps.length;
    $("#rfOut").innerHTML = '<ul class="cn-msgs">' + st.m.map(x => "<li>" + esc(x) + "</li>").join("") + "</ul><p>" + st.t + "</p>";
    $("#rfBack").disabled = rfI === 0; $("#rfNext").disabled = rfI === steps.length - 1;
  }

  /* ---------- Breaking the etcd leader (ef, recorded) ---------- */
  /* DATA.EF[fault_election_run]: el = new leader after (s), gap = longest stretch without a successful write (s), tb/ta = term before/after,
     s = [t from fault (s), writes ok, timed-out writes] per 100 ms, rs = reads on the cut-off leader [serializable n, stale, max writes behind, p50 ms], rl = [linearizable n, failed] */
  let efS = "kill", efE = "1000", efR = "1";
  function renderEf() {
    $("#efEctl").hidden = efS !== "kill";
    const e = efS === "kill" ? efE : "1000", d = DATA.EF[efS + "_" + e + "_" + efR];
    const W = 640, H = 170, L = 34, R = 10, top = 12, bot = 28, t0 = -1, t1 = 5, x = (t) => L + (t - t0) / (t1 - t0) * (W - L - R);
    const maxC = Math.max(10, Math.max.apply(null, d.s.map(b => b[1]))), y = (c) => top + (H - top - bot) * (1 - c / maxC);
    let s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Successful writes per 100 ms around the fault: writes stop at the fault and resume ' + f2(d.gap) + ' seconds later, after the new leader is elected at ' + f2(d.el) + ' seconds.">';
    [0, 5, 10].forEach(c => { if (c <= maxC) s += '<line class="cm-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(c) + '" y2="' + y(c) + '"/><text class="ch-lab" x="' + (L - 6) + '" y="' + (y(c) + 4) + '" text-anchor="end">' + c + "</text>"; });
    d.s.forEach(b => {
      const bw = (W - L - R) / ((t1 - t0) * 10) - 1;
      if (b[1]) s += '<rect class="ch-bar" x="' + x(b[0]) + '" y="' + y(b[1]) + '" width="' + bw + '" height="' + (y(0) - y(b[1])) + '"/>';
      if (b[2]) s += '<rect class="cn-tick" x="' + x(b[0]) + '" y="' + (y(0) - 8) + '" width="' + bw + '" height="8"/>';
    });
    s += '<line class="cn-mark" x1="' + x(0) + '" x2="' + x(0) + '" y1="' + top + '" y2="' + y(0) + '"/><text class="ch-lab" x="' + (x(0) + 4) + '" y="' + (top + 10) + '">' + ({ kill: "kill", pause: "pause", cut: "cut" })[efS] + "</text>";
    s += '<line class="cn-mark2" x1="' + x(d.el) + '" x2="' + x(d.el) + '" y1="' + top + '" y2="' + y(0) + '"/><text class="ch-lab" x="' + (x(d.el) + 4) + '" y="' + (top + 24) + '">new leader, term ' + d.ta + "</text>";
    for (let t = -1; t <= 5; t++) s += '<text class="ch-lab" x="' + x(t) + '" y="' + (H - 10) + '" text-anchor="' + (t === 5 ? "end" : t === -1 ? "start" : "middle") + '">' + (t > 0 ? "+" : "") + t + " s</text>";
    $("#efSvg").innerHTML = s + "</svg>";
    let k = kpi("New leader elected after", f2(d.el) + " s", "term " + d.tb + " → " + d.ta) + kpi("Writes stopped for", f2(d.gap) + " s", nf(d.timeouts) + " requests timed out", "tc-warn") + kpi("Write latency before the fault", f1(d.lat) + " ms", "median, through a follower");
    if (d.rs) k += kpi("Local reads on the old leader", nf(d.rs[1]) + " of " + nf(d.rs[0]) + " stale", "up to " + nf(d.rs[2]) + " writes behind", "tc-bad") + kpi("Linearizable reads on the old leader", nf(d.rl[1]) + " of " + nf(d.rl[0]) + " failed", "each hung until the 1 s timeout", "tc-ok");
    $("#efK").innerHTML = k;
    const txt = {
      kill: () => "The leader's container died. The two survivors waited out their election timeout (randomized between " + (e === "1000" ? "1 and 2 s" : "2.5 and 5 s") + "), one ran a pre-vote and a vote, and won with two of three votes in term " + d.ta + ". Writes resumed " + f2(d.gap) + " s after the last one before the kill. Every write acknowledged before the kill was already on a majority, so the new leader had it.",
      pause: () => "The frozen leader looked exactly like a dead one to the others: new leader after " + f2(d.el) + " s. When we unpaused it 15 s later, it " + (efR === "2" ? "still reported itself as leader of term 2 in our status probe 20 ms after waking, and was a follower of term 3 by the next probe 145 ms later" : "was already a follower of term 3 at our first status probe, 133 ms after waking") + ". Its first message to the others carried the old term and was answered with the new one. Nothing it believed while paused could commit anything.",
      cut: () => "The cut-off leader could still talk to our clients, so it kept answering. Local (serializable) reads returned whatever it had applied: " + nf(d.rs[1]) + " of " + nf(d.rs[0]) + " were stale, by up to " + nf(d.rs[2]) + " writes. Every linearizable read hung, because confirming leadership needs a majority. It stopped calling itself leader between 1.1 and 1.7 s after the cut (check-quorum), kept term 2 for the whole cut (pre-vote), and joined term 3 about 1.1 s after we removed the firewall rules."
    };
    $("#efOut").innerHTML = txt[efS]();
  }

  /* ---------- Patroni failover (pt, recorded) ---------- */
  /* DATA.PT[scenario_run]: demote = old primary's first refusal (s after the fault), np = new primary (s), heal = cut removed or unpaused (s),
     aAck/aLost = writer A's acknowledged inserts after the fault / of those lost, bLost, overlap = A's inserts acknowledged by pg1 after np,
     hang = longest wait of one insert (s); Aok/Alost/Bold/Bnew/Blost = acknowledged inserts per second from -5 s to +70 s */
  let ptS = "cut_async", ptR = "1";
  function renderPt() {
    const d = DATA.PT[ptS + "_" + ptR], pause = ptS === "pause_async";
    const W = 640, H = 240, L = 92, R = 10, x = (t) => L + (t + 5) / 75 * (W - L - R), lanes = [[30, "Writer A", "always pg1"], [112, "Writer B", "follows the primary"]];
    const lh = 56, mx = 50, y = (base, c) => base + lh - Math.min(c, mx) / mx * lh, bw = (W - L - R) / 75 - 0.6;
    let s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Acknowledged inserts per second. Old primary stops accepting at ' + f1(d.demote) + ' s, new primary from ' + f1(d.np) + ' s. ' + nf(d.aLost) + ' of writer A\'s acknowledged inserts after the fault were lost.">';
    const band = (a, b, cls, label, ly) => { if (b > a) s += '<rect x="' + x(a) + '" y="16" width="' + (x(b) - x(a)) + '" height="' + (H - 62) + '" class="' + cls + '"/>' + (label ? '<text x="' + (x(a) + 3) + '" y="' + ly + '" class="ch-lab">' + label + "</text>" : ""); };
    band(0, d.heal, "cn-band", (pause ? "pg1 paused" : "pg1 cut off"), 12);
    lanes.forEach(([b, n, sub], li) => {
      s += '<text x="4" y="' + (b + 24) + '" class="sv-head">' + n + '</text><text x="4" y="' + (b + 38) + '" class="sv-tiny">' + sub + '</text><line x1="' + L + '" x2="' + (W - R) + '" y1="' + (b + lh) + '" y2="' + (b + lh) + '" class="cm-grid"/>';
      const ok = li ? d.Bnew : d.Aok, old = li ? d.Bold.map((v, i) => v - d.Blost[i]) : null, lost = li ? d.Blost : d.Alost;
      for (let i = 0; i < 75; i++) {
        const t = i - 5; let cum = 0;
        const put = (c, cls) => { if (!c) return; const y1 = y(b, cum), y0 = y(b, cum + c); s += '<rect x="' + x(t) + '" y="' + y0 + '" width="' + bw + '" height="' + Math.max(0, y1 - y0) + '" class="' + cls + '"/>'; cum += c; };
        put(old ? old[i] : 0, "cn-bold"); put(ok[i], "cn-bok"); put(lost[i], "cn-blost");
      }
    });
    const mark = (t, txt, ly, cls) => { s += '<line x1="' + x(t) + '" x2="' + x(t) + '" y1="16" y2="' + (H - 46) + '" class="' + cls + '"/><text x="' + (x(t) + 3) + '" y="' + ly + '" class="ch-lab">' + txt + "</text>"; };
    mark(Math.min(d.demote, 69), "pg1 refuses", 26, "cn-mark");
    mark(d.np, d.npn + " primary", 108, "cn-mark2");
    for (let t = 0; t <= 70; t += 10) s += '<text class="ch-lab" x="' + x(t) + '" y="' + (H - 30) + '" text-anchor="middle">' + t + " s</text>";
    s += '<rect x="' + L + '" y="' + (H - 14) + '" width="10" height="10" class="cn-bok"/><text x="' + (L + 14) + '" y="' + (H - 5) + '" class="ch-lab">kept</text><rect x="' + (L + 70) + '" y="' + (H - 14) + '" width="10" height="10" class="cn-blost"/><text x="' + (L + 84) + '" y="' + (H - 5) + '" class="ch-lab">acknowledged, then lost</text><rect x="' + (L + 270) + '" y="' + (H - 14) + '" width="10" height="10" class="cn-bold"/><text x="' + (L + 284) + '" y="' + (H - 5) + '" class="ch-lab">writer B on pg1, kept</text>';
    $("#ptSvg").innerHTML = s + "</svg>";
    $("#ptK").innerHTML = kpi("pg1 stopped accepting writes", "+" + f1(pause ? d.demote : d.demote) + " s", pause ? f2(d.zwin) + " s after it woke" : "after the cut") +
      kpi("New primary", "+" + f1(d.np) + " s", d.npn + (pause ? ", while pg1 was frozen" : ", " + f1(d.np - d.demote) + " s after pg1 stopped")) +
      kpi("Writes pg1 acknowledged after the new primary existed", nf(d.overlap), d.overlap ? "two primaries accepting writes" : "no overlap", d.overlap ? "tc-bad" : "tc-ok") +
      kpi("Writer A: acknowledged, then lost", nf(d.aLost), "writer B lost " + nf(d.bLost), d.aLost ? "tc-bad" : "tc-ok");
    const T = {
      cut_async: () => "pg1 couldn't reach etcd. It kept acknowledging both writers' inserts for " + f1(d.demote) + " s (" + nf(d.aAck) + " from writer A alone), then Patroni gave up renewing the key and demoted it: PostgreSQL closed every connection and refused new ones while it shut down to restart as a replica. The key expired and " + d.npn + " was promoted at " + f1(d.np) + " s. Nothing pg1 accepted after the cut had reached a standby, so " + nf(d.aLost) + " of writer A's and " + nf(d.bLost) + " of writer B's acknowledged inserts disappeared when pg1 was rewound. Writer B could write again only from " + f1(d.np) + " s.",
      cut_sync: () => "With synchronous_mode, pg1 needed its synchronous standby to confirm each commit, and the standby was on the other side of the cut. Writer A's next insert just waited, " + f1(d.hang) + " s, until Patroni demoted pg1 and closed the connection: an error, not an acknowledgement (that one insert's outcome was unknown to the client, and it was in fact rolled back by pg_rewind). " + d.npn + ", the synchronous standby, was promoted at " + f1(d.np) + " s. No acknowledged write was lost; the price was " + f1(d.bGap) + " s with no writes at all.",
      pause_async: () => "pg1 was frozen for 50 s. Its key expired and " + d.npn + " became primary at " + f1(d.np) + " s while pg1 slept. At " + f1(d.heal) + " s pg1 woke up still a primary: the inserts sent just before the pause (each had waited " + f1(d.hang) + " s) and a few more were acknowledged in the " + f2(d.zwin) + " s before its Patroni loop noticed it had lost the key and demoted it. " + nf(d.overlap) + " of writer A's inserts were acknowledged by pg1 after " + d.npn + " was already primary, and all " + nf(d.aLost) + " were lost. Writer B sat on its open connection to pg1 for the whole pause instead of moving to " + d.npn + "."
    };
    $("#ptOut").innerHTML = T[ptS]();
  }

  /* ---------- Fencing tokens (fz, recorded) ---------- */
  /* DATA.FZ[mode_run]: n = successful increments per worker, final = counter value, claimed = writes that reported success, rejected = writes refused by the token check,
     freezes = 3 s freezes, ep = one episode of events [t s, worker, event, token, read value, written value]; "writes" = [t, worker, "writes", count, from, to, first token] */
  let fzM = "plain", fzR = "1";
  function renderFz() {
    const d = DATA.FZ[fzM + "_" + fzR], lost = d.claimed - d.final;
    $("#fzK").innerHTML = kpi("Writes that reported success", nf(d.claimed), "two workers × " + d.n) + kpi("Final counter", nf(d.final), lost ? nf(lost) + " increment" + (lost > 1 ? "s" : "") + " lost" : "matches exactly", lost ? "tc-bad" : "tc-ok") +
      kpi("Writes rejected by the token", nf(d.rejected), fzM === "plain" ? "no check in this mode" : "each from a stale lock holder, then retried", fzM === "plain" ? "" : "tc-warn") + kpi("Freezes past the 2 s lease", nf(d.freezes), "3 s each");
    const ep = d.ep, t0 = ep[0][0], tN = ep[ep.length - 1][0], W = 640, H = 136, L = 76, x = (t) => L + (t - t0) / Math.max(4, tN - t0) * (W - L - 24), Y = { w1: 34, w2: 88 };
    let s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="One recorded episode: ' + esc(ep.map(e => (e[1] === "w1" ? "worker 1 " : "worker 2 ") + e[2].replace("_", " ") + (e[2] === "writes" ? " " + e[3] + " times" : " token " + e[3]) + (e[5] != null && e[2] !== "writes" ? ", " + e[4] + " to " + e[5] : "")).join("; ")) + '">';
    ["w1", "w2"].forEach(w => { s += '<text x="4" y="' + (Y[w] + 4) + '" class="sv-head">' + (w === "w1" ? "worker 1" : "worker 2") + '</text><line x1="' + L + '" x2="' + (W - 10) + '" y1="' + Y[w] + '" y2="' + Y[w] + '" class="cm-grid"/>'; });
    ep.filter(e => e[2] === "freeze").forEach(fr => {
      const th = ep.find(e => e[2] === "thaw" && e[1] === fr[1] && e[3] === fr[3]), end = th ? th[0] : tN, yy = Y[fr[1]];
      const bw = Math.max(4, x(end) - x(fr[0]));
      s += '<rect x="' + x(fr[0]) + '" y="' + (yy - 9) + '" width="' + bw + '" height="18" rx="4" class="warn-box" stroke-dasharray="4 3"/>' + (bw > 110 ? '<text x="' + ((x(fr[0]) + x(end)) / 2) + '" y="' + (yy + 4) + '" text-anchor="middle" class="sv-tiny">frozen (token ' + fr[3] + ")</text>" : "");
    });
    ep.forEach(e => {
      const yy = Y[e[1]];
      if (e[2] === "writes") s += '<rect x="' + x(e[0]) + '" y="' + (yy - 5) + '" width="14" height="10" rx="3" class="cn-dok"/><text x="' + (x(e[0]) + 7) + '" y="' + (yy + 22) + '" text-anchor="middle" class="sv-tiny">' + (e[3] > 1 ? e[3] + " writes: " : "wrote ") + e[5] + "</text>";
      else if (e[2] === "write_ok" || e[2] === "write_rejected") s += '<circle cx="' + x(e[0]) + '" cy="' + yy + '" r="6" class="' + (e[2] === "write_ok" ? "cn-dok" : "cn-dbad") + '"/><text x="' + x(e[0]) + '" y="' + (yy + 22) + '" text-anchor="end" class="sv-tiny">' + (e[2] === "write_ok" ? "wrote " + e[5] : "rejected") + "</text>";
      else if (e[2] === "acquired" && !ep.some(f => f[2] === "freeze" && f[3] === e[3])) s += '<circle cx="' + x(e[0]) + '" cy="' + yy + '" r="4" class="cn-dlock"/>';
    });
    s += '<text x="' + L + '" y="' + (H - 4) + '" class="ch-lab">one recorded episode, ' + f1(tN - t0) + " s</text>";
    $("#fzSvg").innerHTML = s + "</svg>";
    const T = {
      plain: () => "Writes reported success " + nf(d.claimed) + " times, but the counter ended at " + nf(d.final) + ": " + nf(lost) + " increments vanished. In the episode above, a worker froze after reading the counter, lost its lease, and woke up to write its old value + 1 over everything the other worker had written meanwhile. etcd never had two holders at once; the overlap was in the workers' heads.",
      fenced: () => nf(d.rejected) + " stale writes were refused (UPDATE 0) and retried under a new lock. " + (lost ? "But " + nf(lost) + " increment was still lost, shown above: worker 2 froze holding token " + ep[0][3] + "; worker 1 took the lock with a newer token and read the counter; worker 2 woke and wrote first, passing the check because nobody had stored a newer token yet; then worker 1 wrote a value based on its earlier read." : "The counter matched the successful writes exactly in this run, but run 1 shows the gap that remains.") ,
      claim: () => "Each new holder first stored its token in the row, then read, then wrote only if the row still held its token. A worker waking from a freeze found a newer token there and was refused (" + nf(d.rejected) + " times). The counter ended at " + nf(d.final) + ", exactly the number of successful writes."
    };
    $("#fzOut").innerHTML = T[fzM]();
  }

  const CARDS = [
    ["What problem does consensus solve in a replicated database?", "Agreeing on one leader per term and on which writes are committed, even when nodes crash, pause or get cut off, and timeouts can't tell those apart."],
    ["Why majorities?", "Any two majorities of the same group share at least one member, so a decision made by one majority is seen by every later majority (the next election, the next commit)."],
    ["What does a cluster of N members tolerate?", "N − (⌊N/2⌋ + 1) failures: 3 tolerate 1, 5 tolerate 2. 4 also tolerate only 1, and 2 tolerate none."],
    ["Raft term", "A numbered period that starts with an election and has at most one leader. Every message carries the sender's term; a server that sees a higher term steps down at once."],
    ["How does a Raft election work?", "A follower that hears no heartbeat for its randomized election timeout increments its term, votes for itself and asks the others. A majority of votes (one per server per term) makes it leader."],
    ["Raft's election restriction", "A server refuses its vote to a candidate whose log is less up to date (last entry's term, then length). So any winner already holds every committed entry."],
    ["When is a Raft entry committed?", "When the leader of its term has stored it on a majority. Only then is it applied and acknowledged. Older-term entries commit only together with a current-term entry."],
    ["What does AppendEntries' consistency check do?", "Each request names the previous entry's index and term; a follower without that exact entry rejects it, and the leader walks back and overwrites the follower's divergent tail."],
    ["Pre-vote", "A would-be candidate first asks whether others would vote for it, without raising its term. Stops an isolated node from inflating terms and disrupting the leader when it returns. Our cut-off etcd leader stayed at term 2 for 15 s."],
    ["Check-quorum", "A leader that hasn't heard from a majority within an election timeout steps down. Our cut-off etcd leader did so 1.1 to 1.7 s after the cut."],
    ["How long did an etcd failover take with defaults?", "1.0 to 1.7 s from the fault to the new leader, writes stalled 1.3 to 1.9 s (election timeout 1,000 ms). With 2,500 ms: about 3.3 s."],
    ["Serializable vs linearizable read in etcd", "Serializable: answered locally, may be stale (13 of 14 stale on our cut-off leader, up to 1,001 writes behind). Linearizable: confirms leadership with a majority (ReadIndex) first; all failed on the cut-off leader."],
    ["Lease read and its risk", "The leader answers locally while it holds a time-based lease after a majority heartbeat. Saves a round trip, but relies on bounded clock drift and no process pauses."],
    ["How does Patroni pick the primary?", "Whoever holds the leader key in etcd (or Consul, ZooKeeper). Created only if absent, renewed only if owned, TTL 30 s by default. The healthiest replica takes it when it expires."],
    ["Patroni's timing rule", "loop_wait + 2 × retry_timeout ≤ ttl (defaults 10 + 2×10 ≤ 30), so a primary that can't renew demotes itself before a replica can take the key."],
    ["What did a cut-off Patroni primary do in our runs?", "Kept acknowledging writes for 16.5 to 17 s, then demoted itself; a replica became primary at 27 to 28 s. No overlap, but 757 to 775 acknowledged writes per client were lost (async)."],
    ["What did synchronous_mode change?", "The cut-off primary couldn't commit: inserts hung about 16 s until it demoted. No acknowledged write was lost; the sync standby was promoted at about 27 s."],
    ["What did a paused Patroni primary do?", "Woke up 22 s after a new primary existed and acknowledged 9 more writes per client in 0.21 s before Patroni demoted it. All lost. The design assumes the old agent runs in time."],
    ["Fencing token", "A number that grows with each change of lock or leader, sent with every write; the resource rejects tokens lower than the highest it has seen. In etcd, the lock key's revision."],
    ["Name four defences against split brain", "Majority-based election with terms; self-demotion on lost quorum or lease; fencing (tokens, STONITH, watchdog); routing clients through the consensus store and synchronous or majority writes."]
  ];
  const QS = [
    { id: "cn-q1", type: "single", diff: 1, stem: "<p>Why do consensus clusters usually have 3 or 5 voting members rather than 4?</p>",
      options: [["4 members can't elect a leader", "They can: 3 of 4 is a majority."],
                ["4 members tolerate one failure, like 3, but need 3 acknowledgements per write", "Correct. The fourth member adds cost and one more thing to fail without adding fault tolerance."],
                ["Raft only works with an odd number", "Raft works with any number; odd numbers are just better value."],
                ["Even numbers cause split votes forever", "Randomized timeouts resolve split votes with any size."]], correct: [1],
      explain: "Majority of N is ⌊N/2⌋ + 1; going from 3 to 4 raises the majority without raising the tolerance." },
    { id: "cn-q2", type: "single", diff: 2, stem: "<p>In Raft, what stops two leaders from being elected in the same term?</p>",
      options: [["Each server votes at most once per term, and a leader needs a majority", "Correct. Two majorities would need a server that voted twice."],
                ["The leader with the longer log wins", "Log length decides who may get votes, not uniqueness."],
                ["Clocks are synchronized across servers", "Raft makes no clock assumptions for safety."],
                ["The old leader hands over leadership", "A crashed leader can't hand over anything."]], correct: [0],
      explain: "Uniqueness per term comes from one vote per server per term plus majority quorums." },
    { id: "cn-q3", type: "single", diff: 2, stem: "<p>A Raft leader crashes after storing a new entry on itself and one follower out of five. What happens to the entry?</p>",
      options: [["It's committed: two copies are enough", "Committing needs a majority: 3 of 5."],
                ["It's always kept, because the follower will become leader", "Any of the other servers may win; then the entry is overwritten."],
                ["It may be overwritten by the next leader, which is fine because no client was told it succeeded", "Correct. It was never committed, so never acknowledged."],
                ["The cluster stops until the old leader returns", "Three of five are still up and can elect a leader."]], correct: [2],
      explain: "Only committed entries are guaranteed; uncommitted ones can be replaced by a new leader's log." },
    { id: "cn-q4", type: "single", diff: 2, stem: "<p>With default timings (heartbeat 100 ms, election timeout 1,000 ms), how long did writes stall when we killed the etcd leader?</p>",
      options: [["About 100 ms", "That's the heartbeat interval; followers wait a full election timeout first."],
                ["About 10 s", "That's MongoDB's default election timeout."],
                ["About 30 s", "That's Patroni's leader-key TTL."],
                ["1.3 to 1.9 s", "Correct. The randomized election timeout (1 to 2 s), plus a round trip, plus the client's retry."]], correct: [3],
      explain: "Failover time is dominated by the election timeout, which you set from the network's round-trip time." },
    { id: "cn-q5", type: "single", diff: 3, stem: "<p>An etcd leader is cut off from both followers but not from your client. What did reads sent to it return in our runs?</p>",
      options: [["Both kinds returned current data", "It hadn't heard any writes made on the majority side."],
                ["Serializable reads answered, mostly stale; linearizable reads hung until the client timed out", "Correct. ReadIndex needs a majority to confirm leadership; local reads don't check."],
                ["Both kinds failed at once", "Serializable reads are served locally and kept answering."],
                ["Linearizable reads answered from a lease", "etcd's linearizable reads confirm with a majority, not a lease."]], correct: [1],
      explain: "Choose serializable reads only where stale data is acceptable." },
    { id: "cn-q6", type: "single", diff: 2, stem: "<p>Patroni's defaults are ttl 30, loop_wait 10, retry_timeout 10. What does the rule loop_wait + 2 × retry_timeout ≤ ttl guarantee?</p>",
      options: [["That failover takes less than 10 s", "It took about 27 s in our runs."],
                ["That no acknowledged write is lost", "With async standbys, hundreds were."],
                ["That a primary which can't renew the key demotes itself before the key can expire and be taken", "Correct. That ordering is what keeps the old and new primary from overlapping, as long as the old agent keeps running."],
                ["That etcd never loses the key", "It's about the primary's timing, not etcd's durability."]], correct: [2],
      explain: "In our cut tests the old primary refused writes at 16.5 to 17 s and the new one appeared at 27 to 28 s." },
    { id: "cn-q7", type: "single", diff: 3, stem: "<p>Why did writes acknowledged by the cut-off Patroni primary disappear, although Patroni never ran two primaries at once?</p>",
      options: [["Patroni deleted them on purpose", "It rewound the old primary's divergent WAL, but the data had never reached the new one."],
                ["Replication was asynchronous, so nothing written after the cut reached the standby that was promoted", "Correct. Leadership was decided by consensus; the data was not."],
                ["etcd lost them", "etcd never sees PostgreSQL rows."],
                ["The client retried them", "They were acknowledged, then absent."]], correct: [1],
      explain: "With synchronous_mode the same inserts hung instead, and none was lost." },
    { id: "cn-q8", type: "single", diff: 3, stem: "<p>The Patroni primary is paused for 50 s and then resumes. What happened in our runs?</p>",
      options: [["It came back as a replica straight away", "PostgreSQL resumed as a primary; only Patroni can demote it."],
                ["It stayed frozen until restarted", "docker unpause resumed it."],
                ["The new primary was demoted", "The new primary owned the key; the old one lost."],
                ["It acknowledged a few more writes for about 0.2 s, then Patroni demoted it; those writes were lost", "Correct. 9 per client in both runs, all after a new primary had existed for 22 s."]], correct: [3],
      explain: "A paused process can't follow a lease. The watchdog, client routing, synchronous commits and fencing cover that gap." },
    { id: "cn-q9", type: "single", diff: 2, stem: "<p>A worker holds an etcd lock with a 2 s lease and pauses for 3 s. What makes its late write harmless?</p>",
      options: [["A longer lease", "Any pause longer than the lease brings the problem back."],
                ["Checking that it still holds the lock just before writing", "It can be paused between the check and the write."],
                ["Sending the lock's revision as a token and having the database reject writes with an older token than it has stored", "Correct. The resource compares two numbers; no clocks, no cooperation from the paused worker."],
                ["Synchronized clocks", "Clocks don't help a process that isn't running."]], correct: [2],
      explain: "In our runs the token check rejected the stale writes and the counter matched the successful increments exactly." },
    { id: "cn-q10", type: "single", diff: 1, stem: "<p>Which of these uses consensus for every write, not only for choosing the leader?</p>",
      options: [["PostgreSQL with Patroni and async standbys", "Only the leader key goes through consensus."],
                ["Redis Sentinel", "Sentinels vote on failover; data replication is asynchronous."],
                ["MongoDB with w: 1", "w: 1 is acknowledged by the primary alone."],
                ["etcd", "Correct. Every write is a Raft log entry committed by a majority."]], correct: [3],
      explain: "Consensus for the decision, replication for the data: know which one a system does for writes." }
  ];
  const OES = [
    { id: "cn-oe1", code: "W", label: "Mechanism", diff: 2, prompt: "How does a replica set elect a new primary, and what prevents two primaries?",
      model: "<p><b>Middle:</b> Members exchange heartbeats. If secondaries don't hear from the primary within the election timeout (10 s in MongoDB), one starts an election in a new term and asks for votes. Each member votes once per term and only for a candidate whose oplog is at least as recent as its own. A candidate needs a majority, so only one can win. The old primary steps down when it can't see a majority or sees a higher term.</p><p><b>Senior:</b> A majority can't be split in two, which makes one winner per term; the election restriction makes the winner hold every majority-committed write. The old primary is kept out in layers: terms make its messages stale, it steps down on losing a majority (etcd's check-quorum took 1.1 to 1.7 s in our runs), and for whatever slips through you fence. There can still be a short window where two nodes think they're primary: writes acknowledged with <code>w: 1</code> there are rolled back, <code>w: \"majority\"</code> writes can't be acknowledged. Patroni does the same for PostgreSQL with a leader key in etcd: in our runs a cut-off primary demoted itself at 16.5 to 17 s, before a replica took over at 27 to 28 s. A paused primary breaks the assumption: ours woke up 22 s after the new one existed and acknowledged 9 more writes per client, so production adds a watchdog, client routing through the key and fencing tokens.</p>",
      must: ["Majority vote, one vote per term", "Old primary steps down / is fenced"], nice: ["Election restriction on log position", "Election timeout sets failover time"], senior: ["Terms as fence", "Window of two self-declared primaries and what w:1 vs majority means there", "Paused process case and watchdog / fencing"], flags: ["\"The replica with the lowest latency wins\"", "\"Heartbeats alone prevent split brain\""], follow: ["What if the cluster is split 2 + 2 across two data centres?", "How long is your app unavailable during failover, and what sets it?"] },
    { id: "cn-oe2", code: "W", label: "Mechanism", diff: 2, prompt: "Explain Raft: terms, leader election, log replication, commit.",
      model: "<p><b>Middle:</b> Servers are followers, candidates or a leader. Time is split into terms, each with at most one leader. A follower that misses heartbeats for a randomized timeout becomes a candidate in the next term and asks for votes; a majority makes it leader. The leader appends client commands to its log and replicates them with AppendEntries; an entry is committed once a majority has it, then it's applied and the client gets its answer.</p><p><b>Senior:</b> Safety rests on two rules that fit together: a voter refuses a candidate with a less up-to-date log, and commitment means a majority has the entry, so the winner's voters include someone with every committed entry. AppendEntries carries the previous entry's index and term, so followers reject divergent logs and the leader overwrites their tails. A leader commits older-term entries only by committing one of its own term (the paper's Figure 8). Extensions in etcd: pre-vote keeps isolated nodes from inflating terms, check-quorum makes a stranded leader step down. Linearizable reads need ReadIndex (a majority heartbeat round) or a clock-based lease. Measured on etcd 3.7: a leader failure costs about one election timeout, 1.3 to 1.9 s of stalled writes with defaults.</p>",
      must: ["Terms and one leader per term", "Majority commit"], nice: ["Randomized timeouts", "Consistency check in AppendEntries"], senior: ["Election restriction + commit rule = safety", "Figure 8 subtlety", "Pre-vote, check-quorum, ReadIndex"], flags: ["\"The leader waits for all followers\"", "\"Raft needs synchronized clocks for safety\""], follow: ["What happens to an uncommitted entry when the leader crashes?", "How would you make reads linearizable?"] },
    { id: "cn-oe3", code: "D", label: "Design / debugging", diff: 2, prompt: "What is split brain, how does it happen in practice, and what is a fencing token?",
      model: "<p><b>Middle:</b> Split brain is two nodes acting as leader or primary at once, both accepting writes, so data diverges and one side's writes are lost. It happens when failover happens without a majority (a script promotes a replica that only lost contact), when a two-site setup has no tie-breaker, or when an old primary keeps serving clients. A fencing token is a number that grows each time leadership or a lock changes hands; the storage rejects writes carrying a smaller token than it has seen.</p><p><b>Senior:</b> The subtle cause is a paused process: a GC pause or VM freeze longer than the lease. In our Patroni run the paused primary woke 22 s after a new primary was elected and acknowledged 9 writes per client in 0.21 s before demoting itself. Locks have the same flaw: with an etcd lock and a 2 s lease, 3 s freezes lost increments without fencing, while a check <code>WHERE tok &lt;= $token</code> rejected every stale write and the counter matched exactly. The token must be checked atomically by the resource; in etcd it's the lock key's revision, inside Raft it's the term. Other fences: STONITH, a watchdog, routing clients through the consensus store, synchronous commits so a zombie can't acknowledge.</p>",
      must: ["Two writers believing they lead", "Token checked by the resource"], nice: ["Majority-less failover as a cause", "Two sites without a witness"], senior: ["Process pause beyond the lease", "Recorded zombie window and lost updates", "Atomic conditional write as the check", "Other fences and their limits"], flags: ["\"A longer timeout fixes it\"", "\"Check the lock before writing\" as the whole answer"], follow: ["How do you fence a side effect that isn't a database write, like sending an email?", "Where would you get the token in ZooKeeper or Redis?"] },
    { id: "cn-oe4", code: "C", label: "Comparison", diff: 1, prompt: "Why does a consensus cluster need an odd number of nodes, and what does a 2-node or 4-node cluster buy you?",
      model: "<p><b>Middle:</b> Decisions need a majority, ⌊N/2⌋ + 1. Three nodes tolerate one failure, five tolerate two. Four still tolerate only one, and two tolerate none: losing either node leaves one of two, which isn't a majority.</p><p><b>Senior:</b> Even sizes add write latency (one more acknowledgement) and failure probability without adding tolerance, so you'd only see 4 during a migration. Placement matters as much: with two zones the larger one is a single point of failure for the whole cluster, so you need a third zone, even with only a tie-breaking member (MongoDB arbiter, a small etcd member, a Patroni DCS member). Five members across three zones (2 + 2 + 1) survive a whole zone. More members also make writes slower only slightly, since the leader waits for the fastest majority, but every member still has to receive every write.</p>",
      must: ["Majority formula", "3 tolerates 1, 5 tolerates 2, 2 tolerates 0"], nice: ["4 adds cost without tolerance"], senior: ["Zone placement and the third site", "Witness / arbiter trade-offs", "Latency of fastest majority"], flags: ["\"Two nodes give high availability\"", "\"More nodes always means more availability\""], follow: ["What do you lose with an arbiter instead of a full member?", "How would you place five members in two regions?"] },
    { id: "cn-oe5", code: "D", label: "Design / debugging", diff: 3, prompt: "How does Patroni decide to fail over PostgreSQL, and how long does it take?",
      model: "<p><b>Middle:</b> Each node runs a Patroni agent. The primary holds a leader key in etcd (or Consul, ZooKeeper) with a TTL, 30 s by default, renewing it every loop (10 s). If the key expires, the healthiest replica creates it atomically and promotes itself; HAProxy or the app finds the primary through Patroni's REST API. So failover takes roughly the TTL: about 27 to 28 s in our runs.</p><p><b>Senior:</b> The primary that can't renew demotes itself after retry_timeout, and the rule loop_wait + 2 × retry_timeout ≤ ttl makes that happen before the key expires: our cut-off primary refused writes at 16.5 to 17 s, the replica took over at 27 to 28 s, no overlap. Consensus covers the leadership, not the data: with async standbys 757 to 775 acknowledged inserts per client were lost; with synchronous_mode the writes hung for about 16 s and none was lost. A paused primary escapes the timing rule (ours acknowledged writes for 0.21 s after waking, 22 s into the new primary's term), hence the watchdog, keepalives on client connections and routing through the key. Tuning: lower ttl means faster failover but more false ones; etcd itself must be three or five members in three zones, and failsafe_mode avoids demoting a healthy primary only because etcd is down.</p>",
      must: ["Leader key with TTL in a DCS", "Replica takes the expired key and promotes"], nice: ["REST API for routing", "Defaults 30 / 10 / 10"], senior: ["Timing rule and demotion before expiry", "Recorded demote and promote times", "Async loss vs synchronous_mode", "Paused primary and watchdog"], flags: ["\"Patroni replicates the data\"", "\"Failover is instant\""], follow: ["How would you cut failover time, and what would it cost?", "What happens if etcd itself is unavailable?"] }
  ];
  const WRONG = [
    ["When the primary stops answering, the replica with the most data promotes itself.", "Without a majority vote, two replicas can each decide that, or one can promote while the old primary still serves clients (VI.1 recorded 797 of 799 writes lost that way)."],
    ["Heartbeats and a timeout are enough to detect failure.", "A timeout can't tell a dead node from a slow or cut-off one. Safety must not depend on the guess being right; that's what majorities and terms are for."],
    ["Two nodes give you high availability.", "A majority of 2 is 2: either node failing stops the cluster. You need 3, or a witness."],
    ["Four nodes are safer than three.", "Both tolerate one failure; four just need one more acknowledgement per write."],
    ["Raft's leader waits for all followers before committing.", "It waits for a majority; slow followers catch up later without delaying commits."],
    ["Once a leader is elected, it can serve reads from memory safely.", "It may already have been replaced. Linearizable reads need a majority confirmation (ReadIndex) or a clock-based lease; our cut-off etcd leader served stale local reads up to 1,001 writes behind."],
    ["Patroni replicates the data with consensus.", "Only the leader key goes through etcd. Data is ordinary streaming replication: async standbys lost 757 to 775 acknowledged writes per client in our cut tests."],
    ["Patroni makes split brain impossible.", "It makes two key holders impossible. A paused primary still acknowledged writes for 0.21 s after waking in our runs; the watchdog, routing and fencing cover that."],
    ["Failover is instant.", "It takes about the election timeout or TTL: 1.3 to 1.9 s for etcd defaults, about 10.5 s for MongoDB, about 27 s for Patroni defaults."],
    ["A lock with a lease guarantees only one worker acts at a time.", "Only if nobody pauses longer than the lease. A frozen holder wakes up and writes; you need a fencing token checked by the resource."],
    ["Just check that you still hold the lock right before writing.", "The pause can happen between the check and the write. The check must be atomic at the resource."],
    ["Increase the timeouts and split brain goes away.", "Longer timeouts make failover slower and only make pauses less likely to exceed them; they don't fence anything."]
  ];

  Course.lesson({
    id: "m06-l03",
    setup() {
      segInit("qmN", qmN, v => { qmN = v; renderQm(); }); segInit("qmZ", qmZ, v => { qmZ = v; renderQm(); }); renderQm();
      segInit("rfS", rfS, v => { rfS = v; rfI = 0; renderRf(); }); renderRf();
      $("#rfNext").addEventListener("click", () => { if (rfI < RF[rfS].length - 1) { rfI++; renderRf(); } });
      $("#rfBack").addEventListener("click", () => { if (rfI > 0) { rfI--; renderRf(); } });
      segInit("efS", efS, v => { efS = v; renderEf(); }); segInit("efE", efE, v => { efE = v; renderEf(); }); segInit("efR", efR, v => { efR = v; renderEf(); }); renderEf();
      segInit("ptS", ptS, v => { ptS = v; renderPt(); }); segInit("ptR", ptR, v => { ptR = v; renderPt(); }); renderPt();
      segInit("fzM", fzM, v => { fzM = v; renderFz(); }); segInit("fzR", fzR, v => { fzR = v; renderFz(); }); renderFz();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
