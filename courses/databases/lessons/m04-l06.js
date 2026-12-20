/* Lesson IV.6 (m04-l06): Backup, restore and disaster recovery.
 * Widgets: which copy saves you (sv), backup and restore times (bt), choose the recovery target (rt),
 * replay the binary log three ways (bl), estimate RPO and RTO (rc), what does this broken backup do (bb).
 * Recorded on 2026-12-20 with PostgreSQL 18.7 (docker postgres:18.7) and MySQL 8.4.13 (docker mysql:8.4.13), default settings
 * unless named, one 4 vCPU VM with 16 GB of memory. mysqlbinlog and xtrabackup 8.4.0-8 from docker percona/percona-xtrabackup:8.4.
 * bt: PostgreSQL pgbench scale 100 + orders (5,000,000 rows, 3 secondary indexes) = 2,426 MB, 632 MB of indexes; MySQL shop.orders
 *     2,000,000 rows, 3 secondary indexes, 370 MB. Backups to a Docker volume on the same disk, one run each.
 * rt: base backup at 2/96000028; pgbench -c 4 -T 60 (269,147 tx) + 20 inserts/s into orders; DELETE FROM orders at 16:41:27.21,
 *     xid 271523, commit 16:41:29.542997, LSN 3/1CF27910; 2,159 MB of WAL from the backup to the commit. Each target restored
 *     in a fresh container, recovery_target_action = pause. Counts read on the paused server.
 * bl: dump at binlog.000002:135377982; inserts GTID 9-308; DELETE GTID 309 (binlog.000003 at 99798, events stamped 17:02:21,
 *     committed 17:06:15, 135,387,609 bytes); inserts GTID 310-359.
 * rc: arithmetic; replay 100 MB/s and logical restore 2,426 MB in 14.1 s from bt/rt.
 * sv: reasoning table; the replica rows for "DELETE without WHERE" recorded (rep0 0 rows, repd 1,101,000 rows one second later). */
(function () {
  const { $, segInit, escapeHTML } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  function kpi(k, v, s, cls) {
    return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (s ? '<span class="s">' + s + "</span>" : "") + "</div>";
  }
  function hms(sec) {
    if (sec < 60) return sec.toFixed(sec < 10 ? 1 : 0) + " s";
    if (sec < 3600) return Math.round(sec / 60) + " min";
    if (sec < 86400 * 2) { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h + " h" + (m ? " " + m + " min" : ""); }
    return (sec / 86400).toFixed(1) + " days";
  }

  /* ---------------------------------------------------------------- sv: which copy saves you */
  const SV_COLS = ["Streaming replica", "Delayed replica (1 h)", "Nightly dump, 7 days", "Base + WAL archive, 14 days", "Locked copy, other account"];
  // [tag y|p|n, short, sub]
  const SV = [
    { f: "The primary's disk or server is lost",
      c: [["y", "promote it", "seconds, no restore; loses only unreplicated commits"], ["y", "promote it", "after replaying the hour it holds back"], ["p", "restore", "loses up to 24 h of writes, slow index rebuild"], ["y", "restore + replay", "loses only unarchived WAL"], ["y", "restore + replay", "slower to fetch from far away"]],
      why: "Every copy helps, but at very different costs. The replica needs no restore at all, which is why replicas exist; the archive gives the same data back after a restore; the nightly dump loses up to a day." },
    { f: "DELETE without WHERE, noticed after 10 minutes",
      c: [["n", "0 rows", "recorded: empty one second later"], ["y", "pause, copy out", "recorded: all 1,101,000 rows still there"], ["p", "last night's rows", "everything since the dump is missing"], ["y", "PITR to the xid", "every row, then merge with the primary"], ["y", "PITR to the xid", "same, from the remote copy"]],
      why: "This is the failure replicas can't help with: the DELETE reached the streaming replica within a second. The delayed replica and point-in-time recovery both give the rows back exactly; the dump gives back yesterday's version of them." },
    { f: "A bug corrupted prices for 3 days before anyone noticed",
      c: [["n", "corrupted too", ""], ["n", "corrupted too", "the delay is only an hour"], ["p", "clean copy", "from before the bug, then compare row by row"], ["y", "PITR to before the bug", "then compare and copy the clean values back"], ["y", "PITR", "if its retention covers the 3 days"]],
      why: "Slow damage outruns short delays. You need a copy from before the first bad write, which means retention longer than the time it takes to notice, plus a way to tell good rows from bad." },
    { f: "The whole region is down",
      c: [["n", "same region", "unless you run one in another region"], ["n", "same region", ""], ["n", "same region", "stored in the same account and region"], ["n", "same region", ""], ["y", "restore there", "the only copy outside the region"]],
      why: "Copies in the same region share its fate. Cross-region replicas or a backup copy in another region are the only way back, and the restore has to be rehearsed there too (instance types, network, DNS)." },
    { f: "Someone with admin credentials deletes the database and its backups",
      c: [["n", "deleted", ""], ["n", "deleted", ""], ["n", "deleted", "same account"], ["n", "deleted", "same account"], ["y", "can't be deleted", "object lock until retention ends"]],
      why: "Ransomware and mistaken cleanup scripts delete everything the credentials can reach. A copy in another account with a retention lock, which production can write but not delete, is what survives." } ];
  let svF = 1;
  function renderSv() {
    const lab = { y: "yes", p: "partly", n: "no" };
    let h = "<thead><tr><th>What went wrong</th>" + SV_COLS.map(c => "<th>" + c + "</th>").join("") + "</tr></thead><tbody>";
    SV.forEach((r, i) => {
      h += '<tr class="' + (i === svF ? "bk-sel" : "") + '"><th>' + esc(r.f) + "</th>" + r.c.map(c => '<td><span class="bk-tag bk-' + c[0] + '">' + lab[c[0]] + "</span> " + esc(c[1]) + (c[2] ? '<span class="bk-sub">' + esc(c[2]) + "</span>" : "") + "</td>").join("") + "</tr>";
    });
    $("#svT").innerHTML = h + "</tbody>";
    $("#svL").innerHTML = SV[svF].c.map((c, j) => '<div class="ap-row"><span class="ap-name"><b>' + esc(SV_COLS[j]) + '</b>' + (c[2] ? '<span class="ap-sub">' + esc(c[2]) + "</span>" : "") + '</span><span class="ap-num"><span class="bk-tag bk-' + c[0] + '">' + lab[c[0]] + "</span>" + esc(c[1]) + "</span></div>").join("");
    $("#svWhy").textContent = SV[svF].why;
  }

  /* ---------------------------------------------------------------- bt: backup and restore times */
  // [label, sub, seconds or MB, cls]
  const BT = [
    [ ["pg_dump -Fc (custom, compressed)", "one job", 22.5], ["pg_dump -Fd -j 4 (directory)", "four jobs; one big table limits it", 17.7], ["pg_dump, plain SQL", "no compression", 6.3],
      ["pg_basebackup, plain", "-X stream -c fast", 3.0], ["pg_basebackup -Ft -z", "tar, gzip on the client", 46.4], ["mysqldump --single-transaction", "MySQL, 370 MB", 0.96] ],
    [ ["pg_restore, one job", "13.6 s rows + 14.6 s indexes and constraints", 28.3, "bk-badrow"], ["pg_restore -j 4", "directory format", 14.1, "bk-badrow"], ["psql < plain SQL", "one session", 24.6, "bk-badrow"],
      ["base backup: copy + start", "1.7 s copy on the same disk + 0.23 s start", 1.93, "bk-goodrow"], ["xtrabackup --prepare", "MySQL, then copy files back", 2.7, "bk-goodrow"], ["mysql < dump", "MySQL, 370 MB, 2 million rows", 73.5, "bk-badrow"] ],
    [ ["Database", "PostgreSQL, as stored", 2426], ["pg_dump -Fc / -Fd", "compressed rows, no indexes", 232], ["plain SQL dump", "uncompressed rows, no indexes", 1434],
      ["pg_basebackup, plain", "files + WAL", 2560], ["pg_basebackup -Ft -z", "gzip", 445], ["mysqldump / xtrabackup", "MySQL 370 MB database", 184, "", 521] ] ];
  const BT_WHY = [
    "Writing a dump is mostly reading rows and compressing them; the base backup is a file copy. Compression is a trade: the gzipped base backup was 6 times smaller and 15 times slower here, because gzip on one core became the bottleneck.",
    "A logical restore rebuilds what the dump didn't store: half of pg_restore's 28.3 s was index builds and constraints. MySQL's 2 million single-row-index inserts took 73.5 s against under a second to dump. Physical restores only copy bytes back and replay a little log.",
    "Dumps are small because they hold no indexes and no free space: 232 MB for a 2.4 GB database. That smallness is paid for at restore time. The MySQL row shows the dump at 184 MB and the XtraBackup copy at 521 MB." ];
  let btM = 1;
  function renderBt() {
    const rows = BT[btM];
    const max = Math.max(...rows.map(r => Math.max(r[2], r[4] || 0)));
    $("#btRows").innerHTML = rows.map(r => {
      const v = r[2], pct = Math.max(1, v / max * 100);
      const val = btM === 2 ? (r[4] ? nf(v) + " / " + nf(r[4]) + " MB" : nf(v) + " MB") : (v < 10 ? v.toFixed(2) : v.toFixed(1)) + " s";
      return '<div class="ap-row ' + (r[3] || "") + '"><span class="ap-name"><b>' + esc(r[0]) + '</b><span class="ap-sub">' + esc(r[1]) + '</span></span><span class="ap-bar"><i style="width:' + pct.toFixed(1) + '%"></i></span><span class="ap-num">' + val + "</span></div>";
    }).join("");
    $("#btWhy").textContent = BT_WHY[btM];
  }

  /* ---------------------------------------------------------------- rt: choose the recovery target */
  const RT_BEFORE = 5001561, RT_HIST = 269147;
  const RT = [
    { n: "recovery_target_time = '16:41:00' (the minute someone remembers)", set: "recovery_target_time = '2026-12-20 16:41:00+00'", orders: 5000987, hist: 216496, t: 25.1,
      log: "LOG:  starting point-in-time recovery to 2026-12-20 16:41:00+00\nLOG:  recovery stopping before commit of transaction 218345, time 2026-12-20 16:41:00.000239+00\nLOG:  pausing at the end of recovery",
      why: "All the deleted rows are back, but so is the database as it was 29 seconds before the DELETE: 574 orders and 52,651 pgbench transactions committed in that half minute are missing from this copy. For a merge that may be acceptable if you only copy the deleted table; as a whole-database rewind it loses real work." },
    { n: "recovery_target_time = '16:41:27' (the statement's start, from a log)", set: "recovery_target_time = '2026-12-20 16:41:27+00'", orders: 5001511, hist: RT_HIST, t: 18.3,
      log: "LOG:  starting point-in-time recovery to 2026-12-20 16:41:27+00\nLOG:  recovery stopping before commit of transaction 271519, time 2026-12-20 16:41:27.02125+00\nLOG:  pausing at the end of recovery",
      why: "Close, but 50 orders short. The DELETE ran for 2.3 seconds; orders that committed during that time came after 16:41:27 and are cut off, even though the DELETE didn't remove them. Time targets compare commit times, not statement starts." },
    { n: "recovery_target_xid = 271523 (default inclusive = on)", set: "recovery_target_xid = '271523'", orders: 46, hist: RT_HIST, t: 19.1, bad: true,
      log: "LOG:  starting point-in-time recovery to XID 271523\nLOG:  recovery stopping after commit of transaction 271523, time 2026-12-20 16:41:29.542997+00\nLOG:  pausing at the end of recovery",
      why: "The right transaction and the wrong side of it. recovery_target_inclusive defaults to on, so recovery applies the target transaction and stops after it: the DELETE is replayed and only the 46 orders it never saw are left. The log says \"after commit\"; read it before you copy anything." },
    { n: "recovery_target_xid = 271523, inclusive = off", set: "recovery_target_xid = '271523'\nrecovery_target_inclusive = off", orders: 5001561, hist: RT_HIST, t: 63.8, good: true,
      log: "LOG:  starting point-in-time recovery to XID 271523\nLOG:  recovery stopping before commit of transaction 271523, time 2026-12-20 16:41:29.542997+00\nLOG:  pausing at the end of recovery",
      why: "Exactly the state before the DELETE committed: every order, including the 46 inserted while it ran. Copy the 5,001,515 deleted rows back into the primary (81 s here) and the primary keeps the 348 orders written since. This run took 64 s; the same replay took 15 to 26 s in the other runs." },
    { n: "recovery_target_lsn = '3/1CF27910', inclusive = off", set: "recovery_target_lsn = '3/1CF27910'\nrecovery_target_inclusive = off", orders: 5001561, hist: RT_HIST, t: 15.4, good: true,
      log: "LOG:  starting point-in-time recovery to WAL location (LSN) \"3/1CF27910\"\nLOG:  recovery stopping before WAL location (LSN) \"3/1CF27910\"\nLOG:  pausing at the end of recovery",
      why: "The same result by WAL position: 3/1CF27910 is where pg_waldump showed the DELETE's commit record. LSN targets are useful when the damage isn't one transaction id, for example a DROP TABLE you found by its WAL record." },
    { n: "recovery_target_time = '16:41:30' (just after the commit)", set: "recovery_target_time = '2026-12-20 16:41:30+00'", orders: 54, hist: RT_HIST, t: 25.6, bad: true,
      log: "LOG:  starting point-in-time recovery to 2026-12-20 16:41:30+00\nLOG:  recovery stopping before commit of transaction 271578, time 2026-12-20 16:41:30.024851+00\nLOG:  pausing at the end of recovery",
      why: "Half a second too late: the DELETE committed at 16:41:29.54, so it is replayed. 54 orders: the 46 the DELETE didn't see and 8 inserted after it. Because the server paused instead of promoting, you could check, shut it down and restore again with an earlier target." } ];
  let rtS = 3;
  function renderRt() {
    const r = RT[rtS];
    $("#rtSql").textContent = "restore_command = 'cp /archive/%f %p'\n" + r.set + "\nrecovery_target_action = pause   # the default";
    const lost = RT_BEFORE - r.orders;
    $("#rtKpi").innerHTML =
      kpi("orders in the copy", nf(r.orders), "of " + nf(RT_BEFORE) + " before the DELETE", r.good ? "bk-ok" : r.bad ? "bk-bad" : "bk-warn") +
      kpi("orders missing", nf(lost), lost ? "compared with just before the DELETE" : "none", lost ? (r.bad ? "bk-bad" : "bk-warn") : "bk-ok") +
      kpi("other transactions lost", nf(RT_HIST - r.hist), "pgbench writes, if you rewound the whole database", r.hist < RT_HIST ? "bk-warn" : "") +
      kpi("start to pause", r.t.toFixed(1) + " s", "replaying up to 2.2 GB of WAL", "");
    $("#rtLog").textContent = r.log;
    $("#rtWhy").textContent = r.why;
  }

  /* ---------------------------------------------------------------- bl: binlog replay */
  const BL = [
    { cmd: "mysqlbinlog --start-position=135377982 --stop-position=99798 \\\n    binlog.000002 binlog.000003 | mysql", rows: 2000300, after: 0, t: "1.5 s", cls: "bk-ok",
      why: "Exact: everything from the dump's position up to the first byte of the DELETE's transaction (its GTID event at position 99798 in binlog.000003). All 2,000,300 rows are back; the 50 orders written after the DELETE are not in this copy and need a merge, as in PostgreSQL." },
    { cmd: "mysqlbinlog --exclude-gtids=a028302d-fc96-11f1-8417-9aade63d21dd:309 \\\n    binlog.000003 binlog.000004 binlog.000005 | mysql", rows: 2000350, after: 50, t: "2.2 s", cls: "bk-ok",
      why: "Everything except transaction 309, including the 50 later orders, in one replay. GTIDs already applied on the target are skipped automatically, which is why replaying whole files again was safe. Use it only when later transactions don't depend on the skipped one; here they only inserted new rows." },
    { cmd: "mysql> SET GLOBAL max_allowed_packet = 1073741824;\nmysqlbinlog --start-position=135377982 --stop-datetime=\"2026-12-20 17:05:00\" \\\n    binlog.000002 binlog.000003 | mysql --max-allowed-packet=1G", rows: 0, after: 0, t: "244 s", cls: "bk-bad",
      why: "The table was found empty at 17:06, so 17:05 looks safe. But the DELETE's events are stamped 17:02:21, when the statement started, and mysqlbinlog stops at the first event at or after 17:05:00. The whole DELETE was replayed (4 minutes) and the table ended empty." },
    { cmd: "mysqlbinlog --start-position=135377982 --stop-datetime=\"2026-12-20 17:05:00\" \\\n    binlog.000002 binlog.000003 | mysql", rows: 2000300, after: 0, t: "3 s", cls: "bk-warn", err: "ERROR 2013 (HY000) at line 41849: Lost connection to MySQL server during query",
      why: "With the default max_allowed_packet of 64 MB, the replay of the 135 MB DELETE transaction broke the connection; the transaction rolled back and the table kept its 2,000,300 rows by accident. A replay that dies halfway leaves the server at an arbitrary point: check the result of every replay, and raise the packet size before replaying big transactions." } ];
  let blM = 1;
  function renderBl() {
    const b = BL[blM];
    $("#blSql").textContent = b.cmd + (b.err ? "\n" + b.err : "");
    $("#blKpi").innerHTML = kpi("rows in shop.orders", nf(b.rows), "2,000,300 existed before the DELETE", b.cls) +
      kpi("later orders kept", nf(b.after) + " of 50", b.after ? "no merge needed" : "merge separately", b.after ? "bk-ok" : "") +
      kpi("replay time", b.t, "after a 73.5 s restore of the dump", "");
    $("#blWhy").textContent = b.why;
  }

  /* ---------------------------------------------------------------- rc: RPO / RTO estimate */
  const RC_SIZE = [100, 500, 2000, 10000];          // GB
  const RC_WAL = [20, 200, 1000];                   // GB per day
  const RC_FETCH = [100, 500, 2000];                // MB/s
  const REPLAY = 100;                               // MB/s, recorded middle
  const LOGICAL = 2426 / 14.1;                      // MB/s, pg_restore -j 4 recorded
  let rcS = 2, rcW = 1, rcP = 1, rcF = 1;
  function renderRc() {
    const size = RC_SIZE[rcS] * 1000, wal = RC_WAL[rcW] * 1000, fetch = RC_FETCH[rcF];   // MB
    let rpo, rpoS, fetchT, restoreT = 0, replayT = 0, replayMB = 0, note;
    if (rcP === 0) {
      const dump = size * 0.1;                      // compressed dump about 10 % (232 MB of 2,426 MB recorded)
      rpo = "up to 24 h"; rpoS = "everything since the last dump";
      fetchT = dump / fetch; restoreT = size / LOGICAL;
      note = "Restore rebuilds every row and index; at this size that is " + hms(restoreT) + " even at the rate of a small database whose indexes fit in memory, and the real figure is worse.";
    } else {
      rpo = "about 1 min"; rpoS = "archive_timeout; about 1 s with pg_receivewal";
      const days = rcP === 1 ? 7 : 1;
      replayMB = wal * days;
      let fetchMB = size;
      if (rcP === 3) { replayMB = wal * 1; fetchMB = size + wal * 0.25 * 6; }
      fetchT = fetchMB / fetch; replayT = replayMB / REPLAY;
      note = replayT > fetchT ? "Replay dominates: PostgreSQL applies WAL in one process. Take base backups (or incrementals) more often, or keep a delayed replica for the common case." :
        "Fetching the backup dominates: restore from a copy close to the new server, use faster storage, or keep a standby so that most failures need no restore at all.";
    }
    const total = fetchT + restoreT + replayT;
    $("#rcKpi").innerHTML =
      kpi("RPO", rpo, rpoS, rcP === 0 ? "bk-bad" : "bk-ok") +
      kpi("fetch", hms(fetchT), "at " + nf(fetch) + " MB/s", "") +
      (rcP === 0 ? kpi("load + index builds", hms(restoreT), "linear from 2.4 GB in 14.1 s", "bk-warn") :
        kpi("replay WAL", hms(replayT), (replayMB >= 1e6 ? (replayMB / 1e6).toFixed(1) + " TB" : nf(replayMB / 1000) + " GB") + " at 100 MB/s, worst case", replayT > 3600 ? "bk-warn" : "")) +
      kpi("RTO, restore part", hms(total), "plus detection, decision, checks, switch-over", total > 4 * 3600 ? "bk-bad" : total > 3600 ? "bk-warn" : "bk-ok");
    $("#rcWhy").textContent = note;
  }

  /* ---------------------------------------------------------------- bb: broken backups */
  const BB = [
    { n: "WAL archive with one segment missing, recovery with no target", cmd: "base backup + archive without 000000010000000000000007\nrecovery.signal, restore_command = 'cp /archive/%f %p', no recovery target",
      out: "LOG:  restored log file \"000000010000000000000005\" from archive\nLOG:  restored log file \"000000010000000000000006\" from archive\nLOG:  redo done at 0/6D35978\nLOG:  selected new timeline ID: 2\nLOG:  archive recovery complete\nLOG:  database system is ready to accept connections\n\nshop=# SELECT count(*) FROM items;\n 201000          -- the source had 501000",
      why: "The worst kind: no error. With no target, \"recover to the end of the archive\" and \"recover until a segment is missing\" look the same, so PostgreSQL promoted and opened for writes with 300,000 rows missing. Catch it with a target (next case), by comparing the last replayed time with when the source failed, and by monitoring archive_command so the gap never happens." },
    { n: "The same gap, with a recovery target after it", cmd: "same backup and archive\nrecovery_target_time = '2026-12-20 16:48:51+00'   # a time after the gap",
      out: "LOG:  restored log file \"000000010000000000000006\" from archive\nLOG:  redo done at 0/6D35978\nFATAL:  recovery ended before configured recovery target was reached",
      why: "Since PostgreSQL 13, recovery that runs out of WAL before its target refuses to finish. Giving an explicit target, even \"the time the source died\", turns a silent gap into an error you will see." },
    { n: "Base backup taken with -X none, started on its own", cmd: "pg_basebackup -D /backup/nowal -X none -c fast\n# copy to a new data directory, start PostgreSQL",
      out: "NOTICE:  all required WAL segments have been archived\n\nLOG:  starting backup recovery with redo LSN 0/2000028, checkpoint LSN 0/2000080, on timeline ID 1\nLOG:  invalid checkpoint record\nFATAL:  could not locate required checkpoint record at 0/2000080\nHINT:  If you are restoring from a backup, touch \".../recovery.signal\" or \".../standby.signal\" and add required recovery options.",
      why: "The files of a base backup are copied while the database changes them; the WAL written during the copy is what makes them consistent. Without it (and without access to the archive) the backup can't start. pg_verifybackup reports it at once: \"WAL parsing failed for timeline 1\"." },
    { n: "Two bytes changed in one file of a base backup", cmd: "printf '\\x00\\x01' | dd of=/backup/broken/base/5/1259 bs=1 seek=40000 conv=notrunc\npg_verifybackup /backup/broken",
      out: "pg_verifybackup: error: checksum mismatch for file \"base/5/1259\"",
      why: "The backup manifest stores a checksum for every file; pg_verifybackup compares them (0.5 s for 2.5 GB here) and checks that the WAL needed is present and parses. Run it after every backup and after every copy to remote storage." },
    { n: "pg_dump of a database whose tables belong to a role", cmd: "pg_dump -Fc -f /backup/shop.dump shop\n# on a fresh server:\ncreatedb shop && pg_restore -d shop /backup/shop.dump",
      out: "pg_restore: error: could not execute query: ERROR:  role \"app\" does not exist\nCommand was: ALTER TABLE public.items OWNER TO app;\n\npg_restore: warning: errors ignored on restore: 1\n\nshop=# SELECT tableowner FROM pg_tables WHERE tablename = 'items';\n postgres",
      why: "Roles are cluster-wide and not part of a database dump. The data came back, but owned by the wrong role and without the grants to app; an application connecting as app would fail. Back up roles with pg_dumpall --globals-only and restore them first. pg_restore exits with status 1, which a script must not ignore." },
    { n: "archive_command failing for a minute", cmd: "chmod 555 /archive   # archive directory not writable\n3 x pg_switch_wal(), wait 70 s\nSELECT failed_count, last_failed_wal FROM pg_stat_archiver;",
      out: "cp: cannot create regular file '/archive/00000001000000000000000D': Permission denied\nLOG:  archive command failed with exit code 1\n...\n failed_count | last_failed_wal\n            9 | 00000001000000000000000D\n\n3 segments waiting (.ready) in pg_wal/archive_status",
      why: "Nothing visible to the application: commits kept working. But every second of it is lost RPO, and the segments wait in pg_wal until archiving succeeds, so a long outage fills the disk. After the directory was writable again, the archiver caught up at its next retry. Alert on failed_count and on the age of last_archived_time." },
    { n: "MySQL: replaying a 135 MB transaction with the default packet size", cmd: "mysqlbinlog --start-position=135377982 --stop-datetime=\"2026-12-20 17:05:00\" \\\n    binlog.000002 binlog.000003 | mysql",
      out: "ERROR 2013 (HY000) at line 41849: Lost connection to MySQL server during query",
      why: "Row-format binary logs store a big DELETE as one huge transaction, and mysqlbinlog turns it into statements larger than the server's max_allowed_packet (64 MB by default). The replay stopped after 3 s with the restore half done. Raise max_allowed_packet on the target and in the client before replaying, and check that the last GTID you expected is in gtid_executed." } ];
  let bbS = 0;
  function renderBb() {
    const b = BB[bbS];
    $("#bbSql").textContent = b.cmd;
    $("#bbOut").textContent = b.out;
    $("#bbWhy").textContent = b.why;
  }

  /* ---------------------------------------------------------------- drill */
  const CARDS = [
    ["Why is a replica not a backup?", "It copies every change within milliseconds, including the bad ones. A DELETE of 1,101,000 rows had reached the streaming replica a second later. Replicas protect against losing a server, not against a bad write."],
    ["RPO and RTO", "RPO: how much recent data you may lose (time). RTO: how long you may be down while recovering. RPO is set by how often data leaves the server; RTO is detect + decide + fetch + restore + replay + check + switch."],
    ["Logical vs physical backup", "Logical (pg_dump, mysqldump): rows and DDL, portable, per table, small; restore reloads rows and rebuilds every index. Physical (pg_basebackup, XtraBackup, snapshots): files + log, same major version, whole server; restore copies bytes. Only physical is a base for PITR in PostgreSQL."],
    ["What did pg_restore spend its time on?", "On 2.4 GB: 13.6 s loading rows and 14.6 s in post-data (index builds and constraints), 28.3 s in total; 14.1 s with -j 4. The physical copy restored in about 2 s on the same disk."],
    ["What makes a base backup consistent?", "Nothing during the copy: files are copied while they change. backup_label records the WAL start position, and replaying the WAL written during the copy (-X stream, the default) brings every file to one consistent point."],
    ["The pieces of PITR in PostgreSQL", "archive_mode + archive_command (or pg_receivewal), regular base backups, and on restore: recovery.signal, restore_command and a recovery target (time, xid, LSN or restore point)."],
    ["recovery_target_inclusive", "Default on: stop after the target transaction, so recovering to the bad transaction's xid replays it. For \"just before\" use off. The log says \"stopping after commit\" or \"stopping before commit\"."],
    ["recovery_target_action", "Default pause: stop read-only so you can check and copy rows out. promote opens for writes on a new timeline; shutdown stops the server."],
    ["How do you find the bad transaction in PostgreSQL?", "pg_waldump over the archived WAL: -r Heap shows the first DELETE record with its tx, -r Transaction shows that transaction's COMMIT time and LSN."],
    ["DELETE without WHERE: restore in place or beside?", "Beside: restore a copy to just before the DELETE, then copy the missing rows back into the primary. Rewinding the primary also throws away every write since (348 orders and more in our run)."],
    ["Why can a time target lose rows?", "Time targets compare commit times. A target at the statement's start (16:41:27) cut off 50 orders that committed during the 2.3-second DELETE; a remembered minute (16:41:00) lost 574 orders and 52,651 other transactions."],
    ["MySQL PITR", "Restore a dump (mysqldump --single-transaction --source-data=2 records the binlog position) or a physical backup, then mysqlbinlog from that position | mysql, stopping with --stop-position, --exclude-gtids or --stop-datetime."],
    ["--exclude-gtids", "Replays everything except the named transactions, including what came after. Brought back 2,000,300 deleted rows and kept 50 later orders in one replay. Safe only if later transactions don't depend on the skipped one."],
    ["The --stop-datetime trap", "Binlog events carry the statement's start time. A DELETE that started 17:02:21 and committed 17:06:15 was replayed by --stop-datetime 17:05:00."],
    ["What did a WAL archive gap do?", "With no recovery target: recovery ended at the gap, said \"archive recovery complete\" and opened with 201,000 of 501,000 rows. With a target: FATAL \"recovery ended before configured recovery target was reached\"."],
    ["How do you know backups work?", "Scheduled restores to a real server with checks and timings (the measured time is your RTO), pg_verifybackup after every backup, archive monitoring (failed_count, last_archived_time), rehearsed runbooks."],
    ["Delayed replica", "recovery_min_apply_delay = '1h': receives WAL at once, applies each commit after the delay. Pause it with pg_wal_replay_pause() and copy the rows out. Fastest fix for mistakes noticed within the delay."],
    ["3-2-1 today", "Three copies, two kinds of storage, one off-site; in the cloud that means one copy in another account and region with a retention lock that production can't delete. Encrypt, and back up the key separately."],
    ["Incremental backups in PostgreSQL 17+", "summarize_wal = on, pg_basebackup --incremental=<manifest>, pg_combinebackup to merge. Size follows changed blocks: 867 MB after 30 s of random updates, 39 MB after 570 inserts, on a 3.1 GB database."] ];

  const QS = [
    { id: "bk-q1", type: "single", diff: 1, stem: "<p>A team has three streaming replicas in two availability zones and no backups. Which failure are they <b>not</b> protected against?</p>",
      options: [["Losing the primary's disk", "Wrong: promote a replica; this is what replicas are for."],
        ["Losing one availability zone", "Wrong: a replica in the other zone survives it."],
        ["A DELETE without WHERE", "Correct. The DELETE is replicated within milliseconds; in our run the streaming replica had 0 rows a second later. Only a copy of the past helps."],
        ["A primary crash during a write burst", "Wrong: crash recovery on the primary, or failover to a replica, handles it."]], correct: [2],
      explain: "<p>Replicas protect against losing a server, not against a bad write. A delayed replica, a WAL archive with base backups, or a dump is needed for the second.</p>" },
    { id: "bk-q2", type: "single", diff: 2, stem: "<p>You restore to <code>recovery_target_xid = '271523'</code>, the id of the transaction that ran <code>DELETE FROM orders</code>, and change nothing else. What do you get?</p>",
      options: [["The table as it was just before the DELETE", "Wrong: that needs recovery_target_inclusive = off."],
        ["The table after the DELETE: only the rows it didn't see", "Correct. recovery_target_inclusive defaults to on, so the target transaction is replayed; the log says \"recovery stopping after commit of transaction 271523\" and our copy had 46 rows."],
        ["An error, because xid targets need a timeline", "Wrong: xid targets work on the current timeline without extra settings."],
        ["The database at the end of the archive", "Wrong: recovery stops at the target, here right after it."]], correct: [1],
      explain: "<p>Set <code>recovery_target_inclusive = off</code> to stop before the target, and read the \"stopping before / after commit\" log line before using the copy.</p>" },
    { id: "bk-q3", type: "single", diff: 2, stem: "<p>The DELETE started at 16:41:27.21 and committed at 16:41:29.54. You recover to <code>recovery_target_time = '16:41:27'</code>. Why did 50 orders inserted before the DELETE finished go missing?</p>",
      options: [["The DELETE removed them", "Wrong: they committed after the DELETE's snapshot, so it didn't see them."],
        ["Time targets are rounded to the minute", "Wrong: they are compared to the microsecond."],
        ["The archive lacked their WAL", "Wrong: the same archive gave every row back with an xid target."],
        ["Time targets compare commit times, and those orders committed after 16:41:27", "Correct. Recovery stopped before the first commit after 16:41:27 (16:41:27.02), cutting off everything that committed during the 2.3-second DELETE."]], correct: [3],
      explain: "<p>A statement's start time from a log is not the same as the moments other transactions committed. Find the bad transaction in the WAL and target its xid or LSN with inclusive off.</p>" },
    { id: "bk-q4", type: "single", diff: 2, stem: "<p>On a 2.4 GB PostgreSQL database with 632 MB of indexes, <code>pg_restore</code> with one job took 28.3 s. Roughly what was the other half of the time, besides loading rows?</p>",
      options: [["Building indexes and adding constraints", "Correct. The post-data section took 14.6 s of the 28.3 s; the dump contains index definitions, not indexes, so every one is built again."],
        ["Decompressing the dump", "Wrong: decompression happens while loading rows and is part of the 13.6 s data section."],
        ["Creating tables", "Wrong: pre-data took 0.13 s."],
        ["Writing WAL for the archive", "Wrong: WAL is written while loading, but it isn't a separate phase and wasn't the cost here."]], correct: [0],
      explain: "<p>Logical restores pay for every index again, which is why their time grows faster than the data once index builds spill out of memory. Physical restores copy the indexes as files.</p>" },
    { id: "bk-q5", type: "multi", diff: 2, stem: "<p>Which of these does a <code>pg_dump</code> of one database <b>not</b> contain? Select all that apply.</p>",
      options: [["Role definitions and passwords", "Correct: roles are cluster-wide; pg_dumpall --globals-only dumps them. Our restore failed with role \"app\" does not exist."],
        ["Index definitions", "Wrong: the dump has CREATE INDEX statements; the restore builds them."],
        ["postgresql.conf and pg_hba.conf", "Correct: server configuration files aren't part of any dump."],
        ["Table ownership and grants", "Wrong: the dump has ALTER ... OWNER and GRANT statements; they fail only if the roles don't exist."],
        ["WAL you could replay on top of it", "Correct: PostgreSQL can't apply WAL to a logical dump, so a dump is a single point in time."]], correct: [0, 2, 4],
      explain: "<p>A complete logical backup needs the dump, the globals and the configuration. For point-in-time recovery you need a physical base backup.</p>" },
    { id: "bk-q6", type: "single", diff: 3, stem: "<p>A restore drill replays the archive with no recovery target. The log ends with <code>selected new timeline ID: 2</code> and <code>archive recovery complete</code>, and the server opens. What is the risk?</p>",
      options: [["None: the archive was replayed to its end", "Wrong: \"the end\" may be a missing segment rather than the real end."],
        ["The new timeline breaks replication", "Wrong: a new timeline after promotion is normal."],
        ["A gap in the archive ends recovery early without an error", "Correct. With one segment missing, our recovery opened with 201,000 of 501,000 rows and the same two log lines. A recovery target after the gap gives FATAL instead."],
        ["The base backup was not verified", "Wrong: that is a separate check; the log shown doesn't depend on it."]], correct: [2],
      explain: "<p>Always give an explicit target (or compare the last replayed transaction time with when the source failed), and monitor the archiver so gaps don't happen.</p>" },
    { id: "bk-q7", type: "single", diff: 3, stem: "<p>MySQL: a DELETE started at 17:02:21 and committed at 17:06:15. You restore last night's dump and replay with <code>mysqlbinlog --stop-datetime=\"17:05:00\"</code>. What do you get?</p>",
      options: [["The table as it was at 17:05", "Wrong: the DELETE is applied, because its events are stamped 17:02:21."],
        ["An empty table", "Correct. Row events carry the statement's start time; mysqlbinlog stops at the first event at or after 17:05:00, after the whole DELETE."],
        ["An error, because the DELETE spans the stop time", "Wrong: mysqlbinlog doesn't check commit times."],
        ["Only the rows inserted after 17:05", "Wrong: nothing after 17:05 is replayed."]], correct: [1],
      explain: "<p>Use <code>--stop-position</code> at the bad transaction's GTID event, or <code>--exclude-gtids</code>, found with <code>mysqlbinlog --base64-output=decode-rows -v</code>.</p>" },
    { id: "bk-q8", type: "single", diff: 2, stem: "<p>You have a 2 TB database, 200 GB of WAL a day, weekly base backups and a WAL archive. A restore just before the next weekly backup is due takes hours. What reduces RTO most directly?</p>",
      options: [["Compressing the WAL archive harder", "Wrong: smaller WAL files fetch faster, but replay still applies the same 1.4 TB of changes."],
        ["Raising archive_timeout", "Wrong: that changes RPO, not restore time."],
        ["Switching to nightly pg_dump", "Wrong: RPO becomes 24 hours and the restore rebuilds every index."],
        ["Taking base backups more often, or incremental backups daily", "Correct. Replay of up to 7 days of WAL (1.4 TB at about 100 MB/s, roughly 4 hours) is the largest term; a daily base or incremental cuts it to one day's worth."]], correct: [3],
      explain: "<p>RTO is fetch + restore + replay + checks. PostgreSQL replays WAL in one process, so the WAL since the base backup is often the term to cut.</p>" },
    { id: "bk-q9", type: "single", diff: 2, stem: "<p><code>pg_stat_archiver.failed_count</code> has been rising for an hour, but the application is fine. What is happening?</p>",
      options: [["Nothing serious: archiving retries forever", "Wrong: until it succeeds, nothing new is backed up, and WAL accumulates."],
        ["Every minute is lost RPO, and pg_wal grows until archiving succeeds or the disk fills", "Correct. In our run the database and application noticed nothing while segments queued as .ready files; a long outage fills the disk and stops the primary."],
        ["The primary has stopped accepting writes", "Wrong: commits continue; archiving is asynchronous."],
        ["Replicas will fall behind", "Wrong: streaming replicas don't depend on the archive."]], correct: [1],
      explain: "<p>Alert on <code>failed_count</code> increasing and on the age of <code>last_archived_time</code>; fix the archive destination before the disk fills.</p>" },
    { id: "bk-q10", type: "order", diff: 2, stem: "<p>Put the steps for recovering a table emptied by <code>DELETE FROM orders</code> on a busy PostgreSQL primary in order.</p>",
      items: ["Stop whatever ran it and make sure the WAL up to now is archived", "Find the transaction's id and commit LSN with pg_waldump", "Restore the last base backup before it to a separate server", "Recover with recovery_target_xid and inclusive = off, pausing at the end", "Copy the missing rows from the paused copy into the primary"],
      start: [3, 0, 4, 2, 1],
      explain: "<p>Don't touch the primary until the copy is ready: it holds every write made since the DELETE. Recovering beside it and merging keeps both.</p>" } ];

  const OES = [
    { id: "bk-oe1", code: "D", label: "Design / debugging", diff: 2, prompt: "Someone ran DELETE without WHERE at 14:03. Recover the data.",
      model: "<p><b>Middle:</b> Restore the latest backup and replay the WAL (PostgreSQL) or binary log (MySQL) up to just before 14:03, then copy the deleted rows back. A replica doesn't help because it replayed the DELETE too.</p><p><b>Senior:</b> First stop the source and confirm the archive has WAL up to now. Don't rewind the primary: it has writes since 14:03. Find the exact transaction: pg_waldump -r Heap over the archive for the first DELETE record on the table, -r Transaction for its COMMIT time and LSN (MySQL: mysqlbinlog --base64-output=decode-rows -v, the GTID before \"### DELETE\"). Restore the last base backup before it to a separate server with recovery_target_xid and recovery_target_inclusive = off (the default on replays the DELETE), recovery_target_action = pause, check the log says \"stopping before commit\". Copy the rows back (COPY out of the paused copy, into the primary; 5 million rows took 81 s here), resolving conflicts for rows changed since. A time target is risky: it compares commit times, so 14:03:00 or the statement start cuts off transactions that committed during the DELETE. MySQL: restore the dump, mysqlbinlog --stop-position at the GTID event, or --exclude-gtids to keep later writes in the same replay; never --stop-datetime from the statement start, because events carry start times. If a delayed replica exists and it's within the delay, pause it and copy the rows: minutes, no restore.</p>",
      must: ["Replicas don't help", "Restore + log replay to just before", "Copy rows back rather than rewinding the primary"], nice: ["Find the exact transaction in the WAL/binlog"], senior: ["inclusive = off, pause; time-target pitfalls; --exclude-gtids; delayed replica"],
      flags: ["\"Fail over to the replica\"", "Restoring over the primary and losing everything since"], follow: ["What if rows were updated after the DELETE was noticed?", "How long will the restore take for a 2 TB database?"] },
    { id: "bk-oe2", code: "W", label: "Why / mechanism", diff: 1, prompt: "We have three replicas. Do we still need backups?",
      model: "<p><b>Middle:</b> Yes. Replicas copy every change, including mistakes and corruption caused by the application, so they protect against losing a server but not against a bad write. Backups keep the past.</p><p><b>Senior:</b> Go through the failure list: hardware loss (replicas win, no restore), bad writes (replicas copy them within milliseconds: a 1.1-million-row DELETE reached ours in under a second), slow corruption noticed after days (needs retention longer than detection time), region loss (needs a copy elsewhere), credentials compromised or a cleanup script (needs a copy in another account with a retention lock). A delayed replica is a useful middle ground for mistakes noticed within the delay, but it isn't a backup either: it has no history beyond the delay and lives in the same account. Then state RPO and RTO and pick base backups + WAL archive for PITR, plus an off-site locked copy, plus restore drills.</p>",
      must: ["Replicas replicate mistakes", "Backups keep history"], nice: ["Delayed replica as a partial answer"], senior: ["Failure list, retention vs detection time, off-site locked copy, RPO/RTO"],
      flags: ["\"Replicas are our backups\"", "\"Snapshots in the same account are enough\""], follow: ["What retention would you choose and why?", "How do you protect backups from someone with admin access?"] },
    { id: "bk-oe3", code: "C", label: "Comparison", diff: 2, prompt: "Logical or physical backups for a 2 TB PostgreSQL database? What do you lose with each?",
      model: "<p><b>Middle:</b> Physical (base backups with WAL archiving) for the main backup: fast restore, point-in-time recovery. Logical dumps are portable and per table, but slow to restore and only a single point in time.</p><p><b>Senior:</b> A dump's restore reloads every row and rebuilds every index: on 2.4 GB, 28.3 s of which 14.6 s was index builds (14.1 s with -j 4); at 2 TB that is many hours and worse once builds spill to disk, against fetching 2 TB of files at storage throughput. A dump also runs for hours holding one snapshot (vacuum held back, ACCESS SHARE locks that make DDL wait) and gives RPO of a day. Physical backups need the same major version and restore the whole cluster; tables can't be picked individually, so table-level recovery means restoring beside the primary and copying. Keep logical dumps as a secondary: for major-version upgrades, single-table restores, a check that the data is readable, or long-term archives. Tools: pgBackRest, Barman or WAL-G for the physical side (parallel, compressed, encrypted, verified, retention).</p>",
      must: ["Physical + WAL for PITR", "Logical restore rebuilds indexes"], nice: ["Dump holds a long snapshot"], senior: ["Recorded restore split, version constraint, table-level recovery via side restore, tools"],
      flags: ["\"pg_dump nightly is fine for 2 TB\" without discussing restore time or RPO"], follow: ["How would you restore one table from a physical backup?", "How do you upgrade major versions with physical backups?"] },
    { id: "bk-oe4", code: "D", label: "Design / debugging", diff: 2, prompt: "What are your RPO and RTO, and how does your backup design meet them?",
      model: "<p><b>Middle:</b> RPO is how much data we can lose, RTO how long we can be down. With WAL archiving we lose at most a minute; restore time depends on database size and how much WAL to replay.</p><p><b>Senior:</b> State the numbers the business accepts, then show the arithmetic. RPO: archive_timeout (about a minute) with archive_command, about a second with pg_receivewal streaming, zero only with synchronous replication to a second site. RTO = detect + decide + fetch (size / throughput from backup storage) + restore + replay (WAL since base / replay speed; PostgreSQL replays in one process, about 100 MB/s on our test machine) + checks + switch-over. Example: 2 TB, 200 GB WAL a day, weekly bases: up to 1.4 TB of replay, about 4 hours; daily bases or incrementals cut it to under an hour of replay, leaving the fetch. For most failures a standby gives an RTO of seconds; backups cover what standbys can't. And the only trustworthy RTO is a measured restore drill.</p>",
      must: ["Definitions", "RPO from archiving method"], nice: ["RTO as a sum"], senior: ["Worked arithmetic, replay as single process, measured drills, standby vs backup roles"],
      flags: ["Quoting an RTO that has never been measured"], follow: ["How do you get RPO to zero, and what does it cost?", "What dominates RTO in your design?"] },
    { id: "bk-oe5", code: "W", label: "Why / mechanism", diff: 3, prompt: "How do you know your backups work?",
      model: "<p><b>Middle:</b> Test restores regularly, and monitor that backups and WAL archiving succeed.</p><p><b>Senior:</b> Automate a restore drill: fetch the latest backup from the remote copy, restore to a scratch server, replay WAL to a recent explicit target, start it, check row counts against the source at that time, run pg_amcheck and some application queries, record each step's duration (that's the real RTO) and alert on failure or growth. Between drills: pg_verifybackup after every backup and copy (manifest checksums and WAL parse), data checksums in the source, pg_stat_archiver failed_count and last_archived_time alerts, backup age alerts. Know the silent failures: a WAL gap with no target opened our restore with 201,000 of 501,000 rows and no error; a dump without globals restored tables owned by the wrong role with exit status 1; a backup taken with -X none can't start on its own; in MySQL a big transaction broke binlog replay at max_allowed_packet. Rehearse the incident runbook so pg_waldump isn't new on the day.</p>",
      must: ["Regular restore tests", "Monitor backups and archiving"], nice: ["pg_verifybackup, checksums"], senior: ["Automated drills with measured RTO, silent failure modes, explicit targets, runbook rehearsal"],
      flags: ["\"The backup job reports success\""], follow: ["What would you check after a restore to call it good?", "How often would you run the drill?"] } ];

  const WRONG = [
    ["Our replicas are our backups.", "A DELETE of 1,101,000 rows had reached the streaming replica a second later. Replicas cover a lost server, not a bad write."],
    ["We take nightly snapshots, so we're covered.", "That is an RPO of up to 24 hours, and snapshots in the same account and region disappear with the region or with stolen credentials."],
    ["Restore the backup and replay to 14:03.", "A remembered minute lost 574 orders here, and the statement's start time still lost 50: time targets compare commit times. Find the transaction and stop just before it."],
    ["Restore the primary to before the DELETE.", "That throws away every write since, 348 orders and more in our run. Restore beside the primary and copy the rows back."],
    ["recovery_target_xid set to the bad transaction gets us the data back.", "Only with recovery_target_inclusive = off. With the default, recovery stopped after the DELETE's commit and the table was empty again."],
    ["pg_dump is our backup; restore is just running it.", "Restore rebuilds every index: half of the 28.3 s on 2.4 GB, many hours on terabytes. And the dump doesn't include roles."],
    ["The backup job succeeds every night, so backups work.", "A WAL gap opened our restore with 201,000 of 501,000 rows and no error; only a restore with a target or a check would have shown it."],
    ["In MySQL, mysqlbinlog --stop-datetime just before the table went empty.", "Binlog events carry the statement's start time: a DELETE that started 17:02:21 and committed 17:06:15 was replayed by --stop-datetime 17:05."],
    ["Archiving failures don't matter as long as the database is up.", "Every failed minute is lost RPO, and WAL waits in pg_wal until archiving succeeds or the disk fills and the primary stops."] ];

  Course.lesson({
    id: "m04-l06",
    setup() {
      const svSel = $("#svF");
      svSel.innerHTML = SV.map((r, i) => '<option value="' + i + '">' + esc(r.f) + "</option>").join("");
      svSel.value = String(svF);
      svSel.addEventListener("change", () => { svF = +svSel.value; renderSv(); });
      renderSv();
      segInit("btM", btM, v => { btM = v; renderBt(); }); renderBt();
      const rtSel = $("#rtS");
      rtSel.innerHTML = RT.map((r, i) => '<option value="' + i + '">' + esc(r.n) + "</option>").join("");
      rtSel.value = String(rtS);
      rtSel.addEventListener("change", () => { rtS = +rtSel.value; renderRt(); });
      renderRt();
      segInit("blM", blM, v => { blM = v; renderBl(); }); renderBl();
      segInit("rcS", rcS, v => { rcS = v; renderRc(); });
      segInit("rcW", rcW, v => { rcW = v; renderRc(); });
      segInit("rcP", rcP, v => { rcP = v; renderRc(); });
      segInit("rcF", rcF, v => { rcF = v; renderRc(); }); renderRc();
      const bbSel = $("#bbS");
      bbSel.innerHTML = BB.map((r, i) => '<option value="' + i + '">' + esc(r.n) + "</option>").join("");
      bbSel.value = String(bbS);
      bbSel.addEventListener("change", () => { bbS = +bbSel.value; renderBb(); });
      renderBb();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
