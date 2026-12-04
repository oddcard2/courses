/* Lesson I.1: How a database stores and protects data. All interactive parts live here.
   R holds output recorded on PostgreSQL 16.15 and MySQL 8.0.46 (see the provenance notes). */
(function () {
  "use strict";
  const R = {"pg":{"commit":{"initial":{"up":true,"wal":["0/15B9E58","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":false,"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{}},"events":[{"tx":"T1","sql":"BEGIN","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15B9E58","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":false,"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{}}},{"tx":"T1","sql":"UPDATE accounts SET balance = 900 WHERE id = 1","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15BB760","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":true,"lsn":"0/15BB760","t":[[1,"732","734",1000],[2,"732","0",1000],[121,"734","0",900]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"in progress"}},"wal":[["0/15B9E58","Heap HOT_UPDATE",6381,6316,"old_xmax: 734, old_off: 1, old_infobits: []"]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15BB788","0/15BB788","0/15BB788"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":true,"lsn":"0/15BB760","t":[[1,"732","734",1000],[2,"732","0",1000],[121,"734","0",900]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"committed"}},"wal":[["0/15BB760","Transaction COMMIT",34,0,"commit record, 11:55:51.227"]]},{"tx":"T1","sql":"UPDATE accounts SET balance = 800 WHERE id = 1","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15BB7F8","0/15BB7F8","0/15BB7F8"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":true,"lsn":"0/15BB7D0","t":[[1,"732","734",1000],[2,"732","0",1000],[121,"734","735",900],[122,"735","0",800]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"committed"}},"note":"autocommit: a second change to the same page, before any checkpoint","wal":[["0/15BB788","Heap HOT_UPDATE",71,0,"old_xmax: 735, old_off: 121, old_infobits: []"],["0/15BB7D0","Transaction COMMIT",34,0,"commit record, 11:55:51.232"]]},{"tx":"SYS","sql":"CHECKPOINT","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15BB8A8","0/15BB8A8","0/15BB8A8"],"ck":["0/15BB7F8","0/15BB830"],"buf":{"dirty":false,"lsn":"0/15BB7D0","t":[[1,"732","734",1000],[2,"732","0",1000],[121,"734","735",900],[122,"735","0",800]]},"disk":{"lsn":"0/15BB7D0","t":[[1,"732","734",1000],[2,"732","0",1000],[121,"734","735",900],[122,"735","0",800]]},"x":{"T1":"committed"}},"wal":[["0/15BB7F8","Standby RUNNING_XACTS",50,0,"list of running transactions (for replicas)"],["0/15BB830","XLOG CHECKPOINT_ONLINE",114,0,"redo 0/15BB7F8"]]},{"tx":"T1","sql":"UPDATE accounts SET balance = 700 WHERE id = 1","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15BD240","0/15BD240","0/15BD240"],"ck":["0/15BB7F8","0/15BB830"],"buf":{"dirty":true,"lsn":"0/15BD218","t":[[1,"732","734",1000],[2,"732","0",1000],[121,"734","735",900],[122,"735","736",800],[123,"736","0",700]]},"disk":{"lsn":"0/15BB7D0","t":[[1,"732","734",1000],[2,"732","0",1000],[121,"734","735",900],[122,"735","0",800]]},"x":{"T1":"committed"}},"note":"autocommit: the first change to the page after the new checkpoint","wal":[["0/15BB8A8","Heap HOT_UPDATE",6485,6420,"old_xmax: 736, old_off: 122, old_infobits: []"],["0/15BD218","Transaction COMMIT",34,0,"commit record, 11:55:51.247"]]}],"meta":null},"crash":{"initial":{"up":true,"wal":["0/15B9E58","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":false,"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{}},"events":[{"tx":"T1","sql":"BEGIN","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15B9E58","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":false,"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"in progress"}}},{"tx":"T1","sql":"UPDATE accounts SET balance = 900 WHERE id = 1","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15BB760","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":true,"lsn":"0/15BB760","t":[[1,"732","734",1000],[2,"732","0",1000],[121,"734","0",900]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"in progress"}},"wal":[["0/15B9E58","Heap HOT_UPDATE",6381,6316,"old_xmax: 734, old_off: 1, old_infobits: []"]]},{"tx":"T2","sql":"BEGIN","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15BB760","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":true,"lsn":"0/15BB760","t":[[1,"732","734",1000],[2,"732","0",1000],[121,"734","0",900]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"in progress","T2":"in progress"}}},{"tx":"T2","sql":"UPDATE accounts SET balance = 1100 WHERE id = 2","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15BB7A8","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":true,"lsn":"0/15BB7A8","t":[[1,"732","734",1000],[2,"732","735",1000],[121,"734","0",900],[122,"735","0",1100]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"in progress","T2":"in progress"}},"wal":[["0/15BB760","Heap HOT_UPDATE",72,0,"old_xmax: 735, old_off: 2, old_infobits: []"]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15BB7D0","0/15BB7D0","0/15BB7D0"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":true,"lsn":"0/15BB7A8","t":[[1,"732","734",1000],[2,"732","735",1000],[121,"734","0",900],[122,"735","0",1100]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"committed","T2":"in progress"}},"wal":[["0/15BB7A8","Transaction COMMIT",34,0,"commit record, 12:14:33.354"]]},{"tx":"SYS","sql":"CRASH (pg_ctl stop -m immediate)","kind":"crash","result":"server killed: shared buffers and WAL buffers are gone","state":{"up":false,"ck":["0/15B9DA8","0/15B9DE0"],"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]}},"ms":4},{"tx":"SYS","sql":"RESTART: crash recovery","kind":"recovery","result":"recovery finished, server accepts connections","state":{"up":true,"wal":["0/15BB848","0/15BB848","0/15BB848"],"ck":["0/15BB7D0","0/15BB7D0"],"buf":{"dirty":false,"lsn":"0/15BB7A8","t":[[1,"732","734",1000],[2,"732","735",1000],[121,"734","0",900],[122,"735","0",1100]]},"disk":{"lsn":"0/15BB7A8","t":[[1,"732","734",1000],[2,"732","735",1000],[121,"734","0",900],[122,"735","0",1100]]},"x":{"T1":"committed","T2":"aborted"}},"log":["database system was interrupted; last known up at 2026-10-31 12:14:33 +04","database system was not properly shut down; automatic recovery in progress","redo starts at 0/15B9DA8","invalid record length at 0/15BB7D0: expected at least 24, got 0","redo done at 0/15BB7A8 system usage: CPU: user: 0.00 s, system: 0.00 s, elapsed: 0.00 s","checkpoint starting: end-of-recovery immediate wait","checkpoint complete: wrote 5 buffers (0.0%); 0 WAL file(s) added, 0 removed, 0 recycled; write=0.001 s, sync=0.001 s, total=0.005 s; sync files=4, longest=0.001 s, average=0.001 s; distance=6 kB, estimate=6 kB; lsn=0/15BB7D0, redo lsn=0/15BB7D0","database system is ready to accept connections"],"wal":[["0/15BB7D0","XLOG CHECKPOINT_SHUTDOWN",114,0,"redo 0/15BB7D0"]]},{"tx":"NEW","sql":"SELECT id, balance FROM accounts WHERE id IN (1, 2) ORDER BY id","kind":"ok","result":"(1, 900), (2, 1000)","state":{"up":true,"wal":["0/15BB848","0/15BB848","0/15BB848"],"ck":["0/15BB7D0","0/15BB7D0"],"buf":{"dirty":false,"lsn":"0/15BB7A8","t":[[1,"732","734",1000],[2,"732","735",1000],[121,"734","0",900],[122,"735","0",1100]]},"disk":{"lsn":"0/15BB7A8","t":[[1,"732","734",1000],[2,"732","735",1000],[121,"734","0",900],[122,"735","0",1100]]},"x":{"T1":"committed","T2":"aborted"}}}],"meta":{"insert_lsn_at_crash":"0/15BB7D0","flush_lsn_at_crash":"0/15BB7D0","wal_end_found_by_recovery":"0/15BB7D0"}},"async":{"initial":{"up":true,"wal":["0/15B9E58","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":false,"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{}},"events":[{"tx":"T1","sql":"SET synchronous_commit = off","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15B9E58","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":false,"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{}}},{"tx":"T1","sql":"BEGIN","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15B9E58","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":false,"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"in progress"}}},{"tx":"T1","sql":"UPDATE accounts SET balance = 900 WHERE id = 1","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15BB760","0/15B9E58","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":true,"lsn":"0/15BB760","t":[[1,"732","734",1000],[2,"732","0",1000],[121,"734","0",900]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"in progress"}},"lost":5984},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"OK","state":{"up":true,"wal":["0/15BB788","0/15BA000","0/15B9E58"],"ck":["0/15B9DA8","0/15B9DE0"],"buf":{"dirty":true,"lsn":"0/15BB760","t":[[1,"732","734",1000],[2,"732","0",1000],[121,"734","0",900]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"committed"}},"lost":40},{"tx":"SYS","sql":"CRASH (pg_ctl stop -m immediate)","kind":"crash","result":"server killed: shared buffers and WAL buffers are gone","state":{"up":false,"ck":["0/15B9DA8","0/15B9DE0"],"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]}},"ms":4},{"tx":"SYS","sql":"RESTART: crash recovery","kind":"recovery","result":"recovery finished, server accepts connections","state":{"up":true,"wal":["0/15BA0C0","0/15BA0C0","0/15BA0C0"],"ck":["0/15BA048","0/15BA048"],"buf":{"dirty":false,"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"ERROR: transaction ID 734 is in the future"}},"log":["database system was interrupted; last known up at 2026-10-31 12:14:31 +04","database system was not properly shut down; automatic recovery in progress","redo starts at 0/15B9DA8","invalid magic number 0000 in WAL segment 000000010000000000000001, LSN 0/15BA000, offset 6004736","redo done at 0/15B9DE0 system usage: CPU: user: 0.00 s, system: 0.00 s, elapsed: 0.00 s","checkpoint starting: end-of-recovery immediate wait","checkpoint complete: wrote 3 buffers (0.0%); 0 WAL file(s) added, 0 removed, 0 recycled; write=0.001 s, sync=0.001 s, total=0.005 s; sync files=2, longest=0.001 s, average=0.001 s; distance=0 kB, estimate=0 kB; lsn=0/15BA048, redo lsn=0/15BA048","database system is ready to accept connections"],"wal":[["0/15BA018","XLOG OVERWRITE_CONTRECORD",42,0,"marks a half-written record at 0/15B9E58"],["0/15BA048","XLOG CHECKPOINT_SHUTDOWN",114,0,"redo 0/15BA048"]]},{"tx":"NEW","sql":"SELECT id, balance FROM accounts WHERE id IN (1, 2) ORDER BY id","kind":"ok","result":"(1, 1000), (2, 1000)","state":{"up":true,"wal":["0/15BA0C0","0/15BA0C0","0/15BA0C0"],"ck":["0/15BA048","0/15BA048"],"buf":{"dirty":false,"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"disk":{"lsn":"0/157EBF0","t":[[1,"732","0",1000],[2,"732","0",1000]]},"x":{"T1":"ERROR: transaction ID 734 is in the future"}}}],"meta":{"insert_lsn_at_crash":"0/15BB788","flush_lsn_at_crash":"0/15B9E58","wal_end_found_by_recovery":"0/15BA000"}}},"innodb":{"version":"8.0.46-0ubuntu0.24.04.4","page":4,"initial":{"up":true,"disk":{"lsn":25680157},"redo":[25681828,25681828,25681828],"buf":{"dirty":false,"oldest":0,"newest":25680157},"trx":[]},"events":[{"tx":"T1","sql":"BEGIN","kind":"ok","result":"OK","state":{"up":true,"disk":{"lsn":25680157},"redo":[25681828,25681828,25681828],"buf":{"dirty":false,"oldest":0,"newest":25680157},"trx":[]}},{"tx":"T1","sql":"UPDATE accounts SET balance = 900 WHERE id = 1","kind":"ok","result":"OK","state":{"up":true,"disk":{"lsn":25680157},"redo":[25681973,25681973,25681828],"buf":{"dirty":true,"oldest":25681904,"newest":25681963},"trx":[["25379","RUNNING",1]]}},{"tx":"T2","sql":"BEGIN","kind":"ok","result":"OK","state":{"up":true,"disk":{"lsn":25680157},"redo":[25681973,25681973,25681828],"buf":{"dirty":true,"oldest":25681904,"newest":25681963},"trx":[["25379","RUNNING",1]]}},{"tx":"T2","sql":"UPDATE accounts SET balance = 1100 WHERE id = 2","kind":"ok","result":"OK","state":{"up":true,"disk":{"lsn":25682092},"redo":[25682102,25682102,25681828],"buf":{"dirty":false,"oldest":0,"newest":25682092},"trx":[["25380","RUNNING",1],["25379","RUNNING",1]]}},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"OK","state":{"up":true,"disk":{"lsn":25682092},"redo":[25682406,25682406,25681828],"buf":{"dirty":false,"oldest":0,"newest":25682092},"trx":[["25380","RUNNING",1]]}},{"tx":"SYS","sql":"(2 seconds pass, no queries)","kind":"wait","result":"background threads keep working","state":{"up":true,"disk":{"lsn":25682092},"redo":[25682406,25682406,25681828],"buf":{"dirty":false,"oldest":0,"newest":25682092},"trx":[["25380","RUNNING",1]]}},{"tx":"SYS","sql":"CRASH (kill -9 mysqld)","kind":"crash","result":"mysqld killed: the buffer pool and log buffer are gone","state":{"up":false,"disk":{"lsn":25682092}}},{"tx":"SYS","sql":"RESTART: crash recovery","kind":"recovery","result":"redo applied, then uncommitted transactions rolled back","state":{"up":true,"disk":{"lsn":25682092},"redo":[25727250,25727250,25681828],"buf":{"dirty":true,"oldest":25710511,"newest":25710571},"trx":[]},"log":["Using './#ib_16384_0.dblwr' for doublewrite","Using './#ib_16384_1.dblwr' for doublewrite","The latest found checkpoint is at lsn = 25681828 in redo log file ./#innodb_redo/#ib_redo7.","The log sequence number 25486737 in the system tablespace does not match the log sequence number 25681828 in the redo log files!","Database was not shutdown normally!","Starting crash recovery.","Starting to parse redo log at lsn = 25681513, whereas checkpoint_lsn = 25681828 and start_lsn = 25681408","Applying a batch of 5 redo log records ...","Apply batch completed!","1 transaction(s) which must be rolled back or cleaned up in total 1 row operations to undo","Starting XA crash recovery...","XA crash recovery finished.","Rolling back trx with id 25380, 1 rows to undo","Rollback of trx with id 25380 completed","Rollback of non-prepared transactions completed","/usr/sbin/mysqld: ready for connections. Version: '8.0.46-0ubuntu0.24.04.4'  socket: '/tmp/mysql.sock'  port: 3307  (Ubuntu)."]},{"tx":"NEW","sql":"SELECT id, balance FROM accounts WHERE id IN (1, 2) ORDER BY id","kind":"ok","result":"(1, 900), (2, 1000)","state":{"up":true,"disk":{"lsn":25682092},"redo":[25727260,25727260,25681828],"buf":{"dirty":true,"oldest":25710511,"newest":25710571},"trx":[]}}]},"dur":{"pg_sync_on":[{"acked":3381,"survived":3381,"cps":3381,"p50":0.274,"binlog":null},{"acked":3127,"survived":3127,"cps":3127,"p50":0.302,"binlog":null},{"acked":2662,"survived":2662,"cps":2662,"p50":0.347,"binlog":null}],"pg_sync_off":[{"acked":10521,"survived":10519,"cps":10521,"p50":0.084,"binlog":null},{"acked":10480,"survived":10471,"cps":10480,"p50":0.082,"binlog":null},{"acked":9773,"survived":9729,"cps":9773,"p50":0.093,"binlog":null}],"pg_fsync_off":[{"acked":11008,"survived":11008,"cps":11008,"p50":0.08,"binlog":null},{"acked":10121,"survived":10121,"cps":10121,"p50":0.087,"binlog":null},{"acked":11090,"survived":11090,"cps":11090,"p50":0.079,"binlog":null}],"my_1":[{"acked":1062,"survived":1062,"cps":1062,"p50":0.865,"binlog":1062},{"acked":1030,"survived":1030,"cps":1030,"p50":0.883,"binlog":1030},{"acked":991,"survived":991,"cps":991,"p50":0.932,"binlog":991}],"my_2":[{"acked":1639,"survived":1639,"cps":1639,"p50":0.557,"binlog":1639},{"acked":1706,"survived":1706,"cps":1706,"p50":0.541,"binlog":1706},{"acked":1411,"survived":1411,"cps":1411,"p50":0.636,"binlog":1411}],"my_0":[{"acked":1948,"survived":1948,"cps":1948,"p50":0.478,"binlog":1948},{"acked":1788,"survived":1787,"cps":1788,"p50":0.491,"binlog":1788},{"acked":1845,"survived":1845,"cps":1845,"p50":0.502,"binlog":1845}]},"ckpt":{"pages":2598,"updates":100000,"runs":[{"K":100000,"c":"off","n":0,"wal":30626112,"fpi":17080584,"rec":29967847,"nfpi":2598,"redo":30626288,"redo_s":0.24,"work_s":1.38},{"K":50000,"c":"off","n":1,"wal":47010696,"fpi":36335640,"rec":46532203,"nfpi":6000,"redo":24606480,"redo_s":0.1,"work_s":1.25},{"K":20000,"c":"off","n":4,"wal":99400976,"fpi":89233656,"rec":98778224,"nfpi":15723,"redo":19102864,"redo_s":0.05,"work_s":1.33},{"K":10000,"c":"off","n":9,"wal":170886280,"fpi":161586788,"rec":170082744,"nfpi":29041,"redo":14730048,"redo_s":0.02,"work_s":1.64},{"K":5000,"c":"off","n":19,"wal":264092880,"fpi":255329308,"rec":263004118,"nfpi":46045,"redo":10057112,"redo_s":0.01,"work_s":2.2},{"K":2000,"c":"off","n":49,"wal":381582168,"fpi":372756488,"rec":380081840,"nfpi":67375,"redo":5771664,"redo_s":0.0,"work_s":3.11},{"K":100000,"c":"lz4","n":0,"wal":11468928,"fpi":3409032,"rec":11289695,"nfpi":3518,"redo":11469104,"redo_s":0.13,"work_s":1.01},{"K":50000,"c":"lz4","n":1,"wal":15896160,"fpi":7828867,"rec":15695302,"nfpi":7021,"redo":8519280,"redo_s":0.06,"work_s":1.13},{"K":20000,"c":"lz4","n":4,"wal":27965248,"fpi":19940292,"rec":27707944,"nfpi":16696,"redo":5830888,"redo_s":0.04,"work_s":1.5},{"K":10000,"c":"lz4","n":9,"wal":43602976,"fpi":35575576,"rec":43270763,"nfpi":29335,"redo":4070104,"redo_s":0.02,"work_s":1.66},{"K":5000,"c":"lz4","n":19,"wal":63571064,"fpi":55576947,"rec":63144032,"nfpi":45343,"redo":2705304,"redo_s":0.01,"work_s":2.0},{"K":2000,"c":"lz4","n":49,"wal":89157888,"fpi":81155375,"rec":88610091,"nfpi":65421,"redo":1464712,"redo_s":0.0,"work_s":2.89}]}};
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fmt(n) { return Number(n).toLocaleString("en-US"); }
  function seg(host, items, current, onPick) {
    host.innerHTML = "";
    items.forEach(function (it) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = it.name; b.setAttribute("aria-pressed", String(it.id === current));
      b.addEventListener("click", function () { onPick(it.id); });
      host.appendChild(b);
    });
  }
  function lsn(s) { var p = s.split("/"); return parseInt(p[0], 16) * 4294967296 + parseInt(p[1], 16); }
  function bytes(n) {
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB";
    return (n / 1048576).toFixed(1) + " MB";
  }
  function mb(n) { return (n / 1e6).toFixed(1) + " MB"; }

  /* ---------- Timeline SVG generator (quiz), same as lesson III.2 ---------- */
  function timeline(steps, label) {
    var W = 404, top = 44, rowH = 36, n = steps.length, H = top + n * rowH + 8, PW = 178;
    var lane = { 1: { x: 36, cls: "p1", c: "p1c" }, 2: { x: 222, cls: "p2", c: "p2c" } };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '">';
    s += '<rect class="p1" x="36" y="8" width="' + PW + '" height="24" rx="12"/><text class="sv-head t1f" x="' + (36 + PW / 2) + '" y="25" text-anchor="middle">T1</text>';
    s += '<rect class="p2" x="222" y="8" width="' + PW + '" height="24" rx="12"/><text class="sv-head t2f" x="' + (222 + PW / 2) + '" y="25" text-anchor="middle">T2</text>';
    s += '<line class="sv-axis" x1="8" y1="' + (top - 4) + '" x2="8" y2="' + (H - 14) + '"/>';
    s += '<polygon points="8,' + (H - 4) + ' 3,' + (H - 15) + ' 13,' + (H - 15) + '" style="fill:var(--line)"/>';
    steps.forEach(function (st, i) {
      var y = top + i * rowH, L = lane[st.tx], cx = L.x + PW / 2;
      s += '<text class="sv-small" x="28" y="' + (y + 18) + '" text-anchor="end">' + (i + 1) + '</text>';
      if (st.k === "c") {
        s += '<rect class="' + L.c + (st.bad ? " pbad" : "") + '" x="' + L.x + '" y="' + y + '" width="' + PW + '" height="28" rx="6"/>';
        s += '<text class="t-on" x="' + cx + '" y="' + (y + 18) + '" text-anchor="middle">' + esc(st.t) + '</text>';
      } else {
        var dash = st.k === "rb" ? ' style="stroke-dasharray:4 3"' : "";
        s += '<rect class="' + L.cls + (st.bad ? " pbad" : "") + '" x="' + L.x + '" y="' + y + '" width="' + PW + '" height="28" rx="6"' + dash + '/>';
        s += '<text class="sv-text" x="' + cx + '" y="' + (y + 18) + '" text-anchor="middle">' + esc(st.t) + '</text>';
      }
    });
    return s + "</svg>";
  }

  /* =====================================================================
     Write-path simulator, driven by recorded traces
     ===================================================================== */
  var XL = {
    commit: { "732": "load", "734": "T1", "735": "T1 #2", "736": "T1 #3" },
    crash: { "732": "load", "734": "T1", "735": "T2" },
    async: { "732": "load", "734": "T1" }
  };
  var TRX = {};
  (function () { // InnoDB trx ids in the order they first appear: T1, then T2
    var seen = [];
    R.innodb.events.forEach(function (e) { (e.state.trx || []).forEach(function (t) { if (seen.indexOf(t[0]) < 0) seen.push(t[0]); }); });
    seen.sort(); if (seen[0]) TRX[seen[0]] = "T1"; if (seen[1]) TRX[seen[1]] = "T2";
  })();

  function evByTx(ev, tx, re) { return ev.filter(function (e) { return e.tx === tx && re.test(e.sql); }); }
  function walOf(e) { return e.wal || []; }
  var SCEN = [
    { id: "commit", name: "Commit, then checkpoint", eng: "pg",
      story: "<span class='tx1'>T1</span> changes one balance and commits. Then it makes two more single-statement changes, one before and one after a CHECKPOINT. Watch where the new row version exists after each step: memory, WAL, or the data file.",
      verdict: function (tr) {
        var ev = tr.events, c = evByTx(ev, "T1", /^COMMIT/)[0], ck = ev.filter(function (e) { return e.sql === "CHECKPOINT"; })[0];
        var ups = ev.filter(function (e) { return /^UPDATE/.test(e.sql); }).map(function (e) { return walOf(e).filter(function (w) { return /Heap/.test(w[1]); })[0]; });
        return ["ok", "Durable at COMMIT, written to the table file only at CHECKPOINT",
          "COMMIT returned once WAL was flushed to <code>" + c.state.wal[2] + "</code>. The data file still held the old page (page LSN <code>" + c.state.disk.lsn + "</code>, balance 1000) until the CHECKPOINT wrote it. " +
          "The first change after each checkpoint carried a full-page image: " + fmt(ups[0][2]) + " and " + fmt(ups[2][2]) + " bytes of WAL. The change in between, with no checkpoint before it, took " + fmt(ups[1][2]) + " bytes."];
      } },
    { id: "crash", name: "Crash after commit", eng: "pg",
      story: "<span class='tx1'>T1</span> sets account 1 to 900 and commits. <span class='tx2'>T2</span> sets account 2 to 1100 but has not committed when the server crashes. The data file still has the old page. What comes back?",
      verdict: function (tr) {
        var ev = tr.events, last = ev[ev.length - 1], rest = ev.filter(function (e) { return e.kind === "recovery"; })[0];
        return ["ok", "Committed work survived; uncommitted work is invisible",
          "After restart: <code>" + esc(last.result) + "</code>. Recovery replayed WAL from the redo point to the end of the log, including T2's update, because T1's commit flushed it too. T2's version (1100) is now in the data file, but <code>pg_xact_status</code> says T2 is <strong>" + esc(rest.state.x.T2) + "</strong>, so every reader skips it. PostgreSQL needed no undo step; VACUUM will remove the dead version later."];
      } },
    { id: "async", name: "Async commit, then crash", eng: "pg",
      story: "Same update, but <span class='tx1'>T1</span> sets <code>synchronous_commit = off</code>. COMMIT returns without waiting for the WAL flush. The server crashes a few milliseconds later. Was the commit durable?",
      verdict: function (tr) {
        var ev = tr.events, last = ev[ev.length - 1], crash = ev.filter(function (e) { return e.kind === "crash"; })[0];
        var lost = ev.reduce(function (a, e) { return a + (e.lost || 0); }, 0);
        var rest = ev.filter(function (e) { return e.kind === "recovery"; })[0];
        return ["bad", "An acknowledged commit was lost",
          "The client was told COMMIT succeeded, yet after restart: <code>" + esc(last.result) + "</code>. The crash came " + crash.ms + " ms after COMMIT, and " + fmt(lost) + " bytes of WAL, including the commit record, were still in WAL buffers. PostgreSQL does not even know transaction 734 existed: <code>" + esc(rest.state.x.T1) + "</code>. The database is consistent; the newest commit is simply gone. With the default 200 ms <code>wal_writer_delay</code> the window is at most 600 ms."];
      } },
    { id: "innodb", name: "InnoDB: crash after commit", eng: "my",
      story: "The same crash on MySQL InnoDB. <span class='tx1'>T1</span> sets account 1 to 900 and commits; <span class='tx2'>T2</span> sets account 2 to 1100 and stays open. Then mysqld is killed. The panels show the clustered-index leaf page, the redo log LSNs and open transactions.",
      verdict: function (tr) {
        var ev = tr.events, last = ev[ev.length - 1], rest = ev.filter(function (e) { return e.kind === "recovery"; })[0];
        var rb = (rest.log || []).filter(function (l) { return /Rolling back/.test(l); })[0] || "";
        return ["ok", "Redo, then undo",
          "After restart: <code>" + esc(last.result) + "</code>. A page cleaner had already written the page to disk while T1 and T2 were both uncommitted (InnoDB writes uncommitted changes too), after first flushing the redo log past the page's LSN. On restart InnoDB applied the redo log, then rolled T2 back from its undo log: <i>" + esc(rb) + "</i>."];
      } }
  ];
  var ws = { sc: "commit", step: 0 };
  function wsScen() { return SCEN.find(function (s) { return s.id === ws.sc; }); }
  function wsTrace() { return ws.sc === "innodb" ? R.innodb : R.pg[ws.sc]; }
  function stAt(tr, i) { return i === 0 ? tr.initial : tr.events[i - 1].state; }
  function lastX(tr, i) { // last known transaction statuses up to step i
    var x = {};
    for (var k = 0; k <= i; k++) { var s = stAt(tr, k); if (s.x) x = s.x; }
    return x;
  }
  function xidName(x) { return XL[ws.sc][x] || x; }
  function xidStatus(xid, X) {
    if (xid === "0") return null;
    if (xid === "732") return "committed";
    var n = XL[ws.sc][xid];
    if (!n) return "unknown";
    if (/#/.test(n)) return "committed";
    var s = X[n];
    if (!s) return "in progress";
    if (/^ERROR/.test(s)) return "unknown";
    return s;
  }
  function visLabel(t, X) {
    var mn = xidStatus(t[1], X), mx = xidStatus(t[2], X);
    if (mn === "in progress") return ["uncommitted", false];
    if (mn === "aborted") return ["aborted: invisible", true];
    if (mn === "unknown") return ["never committed", true];
    if (mx === "committed") return ["dead: replaced", true];
    if (mx === "in progress") return ["live, being replaced", false];
    return ["live", false];
  }
  function xidCell(x) { if (x === "0") return "—"; var n = xidName(x); return n === x ? x : x + " <span class='muted'>" + esc(n) + "</span>"; }
  function tupTable(tuples, prev, X) {
    if (!tuples.length) return '<div class="foot">No row versions decoded.</div>';
    var pk = {}; (prev || []).forEach(function (t) { pk[t[0]] = t.join("|"); });
    var h = '<table><thead><tr><th>lp</th><th>xmin</th><th>xmax</th><th>bal</th><th class="vis">status</th></tr></thead><tbody>';
    tuples.forEach(function (t) {
      var v = visLabel(t, X), ch = prev && pk[t[0]] !== t.join("|");
      h += '<tr class="' + (ch ? "changed" : "") + (v[1] ? " inv" : "") + '"><td>' + t[0] + '</td><td>' + xidCell(t[1]) + '</td><td>' + xidCell(t[2]) + '</td><td>' + t[3] + '</td><td class="vis">' + v[0] + '</td></tr>';
    });
    return h + "</tbody></table>";
  }
  function kv(k, v, changed) { return '<div class="kv' + (changed ? " changed" : "") + '"><span>' + k + '</span><code>' + v + '</code></div>'; }
  function tape(start, durableEnd, end, labels) {
    var span = Math.max(1, end - start), W = 340, x0 = 2, w = W - 4;
    var d = Math.max(0, Math.min(durableEnd, end) - start), dw = Math.max(d > 0 ? 3 : 0, Math.round(w * d / span)), mw = w - dw;
    var s = '<svg viewBox="0 0 ' + W + ' 58" role="img" aria-label="' + esc(labels[0] + " " + bytes(d) + ", " + labels[1] + " " + bytes(Math.max(0, end - durableEnd))) + '">';
    if (dw > 0) s += '<rect class="ok-box" x="' + x0 + '" y="4" width="' + dw + '" height="18" rx="3"/>';
    if (end > durableEnd) s += '<rect class="warn-box" x="' + (x0 + dw) + '" y="4" width="' + Math.max(3, mw) + '" height="18" rx="3"/>';
    if (end <= start) s += '<rect class="soft-box" x="' + x0 + '" y="4" width="' + w + '" height="18" rx="3"/>';
    s += '<text class="sv-small" x="2" y="38">' + esc(labels[0]) + ': ' + bytes(d) + '</text>';
    s += '<text class="sv-small" x="338" y="38" text-anchor="end">' + esc(labels[1]) + ': ' + bytes(Math.max(0, end - durableEnd)) + '</text>';
    s += '<text class="sv-small" x="2" y="52">' + esc(labels[2]) + '</text>';
    return s + "</svg>";
  }
  function pgState(tr, i) {
    var s = stAt(tr, i), p = i > 0 ? stAt(tr, i - 1) : null, X = lastX(tr, i), h = "";
    // memory
    if (s.up && s.buf) {
      h += '<div class="box"><h4>Memory &middot; shared buffers<span class="pill ' + (s.buf.dirty ? "p-dirty" : "p-clean") + '">' + (s.buf.dirty ? "dirty" : "clean") + '</span></h4>' +
        kv("page 0 LSN", s.buf.lsn, p && p.buf && p.buf.lsn !== s.buf.lsn) + tupTable(s.buf.t, p && p.buf ? p.buf.t : null, X) + '</div>';
    } else {
      h += '<div class="box"><h4>Memory &middot; shared buffers<span class="pill p-gone">gone</span></h4><div class="gone">The process died: every cached page and the WAL buffers were discarded.</div></div>';
    }
    // WAL
    if (s.up && s.wal) {
      var R0 = lsn(s.ck[0]), F = lsn(s.wal[2]), I = lsn(s.wal[0]);
      var okRule = lsn(s.disk.lsn) <= F;
      h += '<div class="box"><h4>WAL</h4>' +
        kv("insert LSN", s.wal[0], p && p.wal && p.wal[0] !== s.wal[0]) +
        kv("flushed LSN", s.wal[2], p && p.wal && p.wal[2] !== s.wal[2]) +
        kv("redo point (last checkpoint)", s.ck[0], p && p.ck && p.ck[0] !== s.ck[0]) +
        '<div class="tape">' + tape(R0, F, I, ["durable since redo point", "only in WAL buffers", "Recovery replays from the redo point to the flushed LSN."]) + '</div>' +
        '<div class="rule ' + (okRule ? "r-ok" : "r-bad") + '">Write-ahead rule: disk page LSN ' + s.disk.lsn + (okRule ? " ≤ " : " > ") + "flushed " + s.wal[2] + (okRule ? " ✓" : " ✗") + '</div></div>';
    } else {
      var end = (tr.meta && tr.meta.wal_end_found_by_recovery) || "?";
      h += '<div class="box"><h4>WAL</h4>' + kv("on disk, ends at", end) + kv("redo point in pg_control", s.ck[0]) +
        '<div class="foot">Everything after ' + esc(end) + ' existed only in WAL buffers and is gone.</div></div>';
    }
    // disk
    h += '<div class="box"><h4>Disk &middot; table data file, page 0</h4>' + kv("page LSN on disk", s.disk.lsn, p && p.disk.lsn !== s.disk.lsn) +
      tupTable(s.disk.t, p ? p.disk.t : null, X) + '</div>';
    // transactions
    var names = Object.keys(X);
    h += '<div class="box"><h4>Transaction status (pg_xact)</h4>' + (names.length ? names.map(function (n) {
      var v = s.up ? (s.x || {})[n] || X[n] : "server down"; return kv(n, esc(v), p && p.x && p.x[n] !== (s.x || {})[n]);
    }).join("") : '<div class="foot">No transaction id assigned yet.</div>') + '</div>';
    return h;
  }
  function myState(tr, i) {
    var s = stAt(tr, i), p = i > 0 ? stAt(tr, i - 1) : null, h = "";
    if (s.up && s.buf) {
      h += '<div class="box"><h4>Memory &middot; buffer pool, PK page ' + tr.page + '<span class="pill ' + (s.buf.dirty ? "p-dirty" : "p-clean") + '">' + (s.buf.dirty ? "dirty" : "clean") + '</span></h4>' +
        kv("oldest modification LSN", s.buf.oldest ? s.buf.oldest : "— (clean)", p && p.buf && p.buf.oldest !== s.buf.oldest) +
        kv("newest modification LSN", s.buf.newest, p && p.buf && p.buf.newest !== s.buf.newest) + '</div>';
    } else {
      h += '<div class="box"><h4>Memory &middot; buffer pool<span class="pill p-gone">gone</span></h4><div class="gone">mysqld was killed: the buffer pool and the log buffer were discarded.</div></div>';
    }
    if (s.up && s.redo) {
      var ok = s.disk.lsn <= s.redo[1];
      h += '<div class="box"><h4>Redo log</h4>' + kv("current LSN", s.redo[0], p && p.redo && p.redo[0] !== s.redo[0]) +
        kv("flushed to disk", s.redo[1], p && p.redo && p.redo[1] !== s.redo[1]) +
        kv("checkpoint LSN", s.redo[2], p && p.redo && p.redo[2] !== s.redo[2]) +
        '<div class="tape">' + tape(s.redo[2], s.redo[1], s.redo[0], ["durable since checkpoint", "in log buffer only", "Checkpoint age = current LSN − checkpoint LSN."]) + '</div>' +
        '<div class="rule ' + (ok ? "r-ok" : "r-bad") + '">Write-ahead rule: disk page LSN ' + s.disk.lsn + (ok ? " ≤ " : " > ") + "flushed " + s.redo[1] + (ok ? " ✓" : " ✗") + '</div></div>';
    } else {
      h += '<div class="box"><h4>Redo log</h4><div class="foot">Files in #innodb_redo hold whatever was flushed before the kill.</div></div>';
    }
    h += '<div class="box"><h4>Disk &middot; accounts.ibd, page ' + tr.page + '</h4>' + kv("FIL_PAGE_LSN on disk", s.disk.lsn, p && p.disk.lsn !== s.disk.lsn) + '</div>';
    h += '<div class="box"><h4>Open transactions (innodb_trx)</h4>' + (s.up ? (s.trx && s.trx.length ? s.trx.map(function (t) {
      return kv((TRX[t[0]] || "trx") + " · id " + t[0], t[1].toLowerCase() + ", " + t[2] + " row modified");
    }).join("") : '<div class="foot">None with modifications.</div>') : '<div class="foot">Server down.</div>') + '</div>';
    return h;
  }
  function whoBadge(tx) { return '<span class="a-' + tx + '">' + (tx === "NEW" ? "new" : tx) + '</span>'; }
  function renderWs() {
    var sc = wsScen(), tr = wsTrace(), ev = tr.events;
    seg($("#ws-sc"), SCEN, ws.sc, function (id) { ws.sc = id; ws.step = 0; renderWs(); });
    $("#ws-story").innerHTML = sc.story;
    var h = '<div class="steps-head">Steps</div>';
    ev.forEach(function (e, i) {
      var shown = i < ws.step, cur = i === ws.step - 1;
      var body = esc(e.sql);
      if (shown) {
        var err = /^ERROR/.test(e.result || "");
        body += '<span class="res' + (err || e.kind === "crash" ? " err" : "") + '">→ ' + esc(e.result) + '</span>';
        if (e.note) body += '<span class="nt">' + esc(e.note) + '</span>';
        var recs = walOf(e);
        if (recs.length || e.lost) {
          body += '<div class="walrecs">' + recs.map(function (w) {
            return '<div class="walrec' + (w[3] > 0 ? " fpi" : "") + '" title="' + esc(w[0] + " " + w[4]) + '"><span class="ty">' + esc(w[1]) + '</span><span>' + esc(w[4]) + '</span><span class="sz">' + fmt(w[2]) + ' B' + (w[3] > 0 ? ", " + fmt(w[3]) + " B full-page image" : "") + '</span></div>';
          }).join("") + (e.lost ? '<div class="walrec lost"><span class="ty">' + fmt(e.lost) + ' B of WAL never reached disk</span><span>lost in the crash</span></div>' : "") + '</div>';
        }
        if (e.log) body += '<div class="logbox">' + e.log.map(esc).join("\n") + '</div>';
      }
      h += '<div class="srow' + (shown ? "" : " future") + (cur ? " current" : "") + (e.kind === "crash" && shown ? " crash" : "") + '"><div class="n">' + (i + 1) + '</div><div class="who">' + whoBadge(e.tx) + '</div><div class="body">' + body + '</div></div>';
    });
    $("#ws-steps").innerHTML = h;
    $("#ws-state").innerHTML = (sc.eng === "pg" ? pgState : myState)(tr, ws.step);
    $("#ws-count").textContent = "Step " + ws.step + " of " + ev.length;
    $("#ws-back").disabled = ws.step === 0;
    $("#ws-next").disabled = ws.step === ev.length;
    var vd = $("#ws-verdict");
    if (ws.step < ev.length) {
      vd.className = "verdict v-pending";
      vd.innerHTML = "<b>Outcome</b>Step through to the end to see what happened. Predict it first: after COMMIT, which panel holds the new balance?";
    } else {
      var r = sc.verdict(tr);
      vd.className = "verdict v-" + r[0];
      vd.innerHTML = "<b>" + esc(r[1]) + "</b>" + r[2];
    }
    $("#ws-prov").innerHTML = sc.eng === "pg"
      ? "Recorded on PostgreSQL 16.15. Table <code>accounts</code> has 120 rows on one 8 KB page; the panels show only the versions of accounts 1 and 2. Transaction 732 loaded the table and was frozen by VACUUM. WAL from other background activity, if any, is shown with the step during which it was written."
      : "Recorded on MySQL " + esc(R.innodb.version) + " with default settings. When the page cleaner writes a dirty page varies from run to run; in this run it wrote the page while T1 and T2 were both still open. LSNs are byte positions in InnoDB's redo stream.";
  }


  /* =====================================================================
     Checkpoint explorer (recorded benchmark)
     ===================================================================== */
  var CK = R.ckpt, KS = [100000, 50000, 20000, 10000, 5000, 2000];
  function kName(k) { return k >= CK.updates ? "Never" : "every " + (k / 1000) + "k"; }
  var ck = { k: 20000, c: "off" };
  function run(k, c) { return CK.runs.find(function (r) { return r.K === k && r.c === c; }); }
  function renderCk() {
    seg($("#ck-k"), KS.map(function (k) { return { id: k, name: kName(k) }; }), ck.k, function (k) { ck.k = k; renderCk(); });
    seg($("#ck-c"), [{ id: "off", name: "off (default)" }, { id: "lz4", name: "lz4" }], ck.c, function (c) { ck.c = c; renderCk(); });
    var narrow = ($('#ck-chart').clientWidth || 760) < 560;
    var W = narrow ? 400 : 760, H = narrow ? 280 : 300, L = narrow ? 50 : 58, B = 46, T = 26, Rr = 10, ymax = 400e6, cw = (W - L - Rr) / KS.length, bw = Math.min(64, cw * 0.56);
    function y(v) { return T + (H - T - B) * (1 - v / ymax); }
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="WAL written by the same 100,000 updates for each checkpoint frequency, wal_compression ' + ck.c + '. Bars are split into full-page images and other records.">';
    for (var g = 0; g <= ymax; g += 100e6) {
      s += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y(g) + '" y2="' + y(g) + '" style="stroke:var(--line);stroke-width:1"/>';
      s += '<text class="sv-small" x="' + (L - 8) + '" y="' + (y(g) + 4) + '" text-anchor="end">' + (g / 1e6) + ' MB</text>';
    }
    s += '<text class="sv-small" x="' + L + '" y="14">WAL written by the run</text>';
    KS.forEach(function (k, i) {
      var r = run(k, ck.c), cx = L + cw * i + cw / 2, x = cx - bw / 2, other = r.wal - r.fpi, sel = k === ck.k;
      var yo = y(other), yf = y(r.wal);
      s += '<g class="bar" tabindex="0" role="button" aria-pressed="' + sel + '" data-k="' + k + '" style="opacity:' + (sel ? 1 : 0.5) + '">';
      s += '<title>' + esc(kName(k) + ": " + mb(r.wal) + " WAL, " + mb(r.fpi) + " full-page images, " + r.n + " checkpoints") + '</title>';
      s += '<rect class="hit" x="' + (cx - cw / 2 + 2) + '" y="' + T + '" width="' + (cw - 4) + '" height="' + (H - T - B + 30) + '" style="fill:transparent"/>';
      s += '<rect class="recf" x="' + x + '" y="' + yo + '" width="' + bw + '" height="' + Math.max(1, y(0) - yo) + '" rx="3"/>';
      s += '<rect class="fpif" x="' + x + '" y="' + yf + '" width="' + bw + '" height="' + Math.max(1, yo - yf - 2) + '" rx="3"/>';
      s += '<text class="sv-text" x="' + cx + '" y="' + (yf - 6) + '" text-anchor="middle" style="font-weight:' + (sel ? 700 : 400) + '">' + (r.wal / 1e6).toFixed(0) + ' MB</text>';
      s += '<text class="sv-small" x="' + cx + '" y="' + (H - B + 18) + '" text-anchor="middle" style="fill:currentColor;font-weight:' + (sel ? 700 : 400) + '">' + (narrow ? kName(k).replace("every ", "") : kName(k)) + '</text>';
      s += '<text class="sv-tiny" x="' + cx + '" y="' + (H - B + 32) + '" text-anchor="middle">' + r.n + ' ckpt</text>';
      s += '</g>';
    });
    s += '<line class="sv-axis" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y(0) + '" y2="' + y(0) + '"/>';
    $("#ck-chart").innerHTML = s + "</svg>";
    $$("#ck-chart .bar").forEach(function (b) {
      function pick() { ck.k = +b.getAttribute("data-k"); renderCk(); var nb = $('#ck-chart .bar[data-k="' + ck.k + '"]'); if (nb) nb.focus(); }
      b.addEventListener("click", pick);
      b.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    var r = run(ck.k, ck.c), base = run(CK.updates, ck.c);
    function tile(k, v, sub) { return '<div class="tile"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="s">' + sub + '</div></div>'; }
    $("#ck-tiles").innerHTML =
      tile("WAL written", mb(r.wal), (r.wal / base.wal).toFixed(1) + "× the no-checkpoint run") +
      tile("Full-page images", Math.round(r.fpi / r.wal * 100) + "%", fmt(r.nfpi) + " images, " + mb(r.fpi)) +
      tile("Checkpoints", r.n, "during " + fmt(CK.updates) + " updates") +
      tile("WAL to replay", mb(r.redo), "after a crash at the end") +
      tile("Measured redo", r.redo_s.toFixed(2) + " s", "from the recovery log line") +
      tile("Workload time", r.work_s.toFixed(2) + " s", "including the checkpoints");
    var say = $("#ck-say");
    if (ck.k === CK.updates) {
      say.className = "verdict v-pending";
      say.innerHTML = "<b>No checkpoint during the run</b>Each of the " + fmt(CK.pages) + " heap pages got about one full-page image after the starting checkpoint, then only small records. Cheapest WAL, but a crash at the end means replaying all " + mb(r.redo) + ".";
    } else {
      say.className = "verdict v-abort";
      say.innerHTML = "<b>" + (r.wal / base.wal).toFixed(1) + "× the WAL for " + (base.redo / r.redo).toFixed(1) + "× less recovery work</b>Every checkpoint resets the \"first change since checkpoint\" flag on every page, so hot pages pay a full-page image again. WAL volume also means replica bandwidth, archive storage and backup size." + (ck.c === "lz4" ? " Compression shrinks the images, not their number." : " Try lz4 to see how much of that is compressible.");
    }
    var t = '<table class="cmp"><thead><tr><th>wal_compression</th><th>Checkpoint</th><th>Checkpoints</th><th>WAL</th><th>Full-page images</th><th>WAL to replay</th><th>Redo time</th></tr></thead><tbody>';
    CK.runs.forEach(function (x) { t += "<tr><td>" + x.c + "</td><td>" + kName(x.K) + "</td><td>" + x.n + "</td><td>" + mb(x.wal) + "</td><td>" + mb(x.fpi) + " (" + fmt(x.nfpi) + ")</td><td>" + mb(x.redo) + "</td><td>" + x.redo_s.toFixed(2) + " s</td></tr>"; });
    $("#ck-table").innerHTML = t + "</tbody></table>";
  }


  /* =====================================================================
     Durability matrix (process crash recorded; OS crash from the manuals)
     ===================================================================== */
  var D = R.dur;
  var DROWS = [
    { id: "pg_sync_on", eng: "PostgreSQL", name: "synchronous_commit = on", sub: "default",
      why: "Each COMMIT waited for fdatasync of its WAL, so recovery replayed every acknowledged commit.",
      os: ["no", "Safe", "Every acknowledged commit's WAL was flushed with fdatasync before COMMIT returned. Safe as long as the storage honors flushes."] },
    { id: "pg_sync_off", eng: "PostgreSQL", name: "synchronous_commit = off", sub: "per transaction possible",
      why: "COMMIT returned before the WAL flush. Commits still in WAL buffers vanished with shared memory. Recovery stopped at the last complete record, so everything older is intact and consistent.",
      os: ["abort", "Loses ≤ 600 ms", "Commits from the last 3 × wal_writer_delay (600 ms by default) can be lost. The manual stresses this is data loss, not corruption: transactions are replayed in commit order."] },
    { id: "pg_fsync_off", eng: "PostgreSQL", name: "fsync = off", sub: "never in production",
      why: "Nothing lost: WAL was still handed to the kernel with write(); only the flush was skipped, and the kernel wrote it later. This is exactly why kill -9 tests make fsync = off look safe.",
      os: ["yes", "Corruption possible", "Nothing is ever forced to disk, so the OS may persist data pages before the WAL that describes them, in any order. The manual warns of arbitrarily bad corruption after an OS crash or power loss. Recovering means restoring a backup."] },
    { id: "my_1", eng: "MySQL", name: "innodb_flush_log_at_trx_commit = 1", sub: "default, with sync_binlog = 1",
      why: "Every commit flushed the redo log and the binary log before returning.",
      os: ["no", "Safe", "Redo and binlog are flushed at every commit. Fully durable, and the binlog matches the engine for replicas."] },
    { id: "my_2", eng: "MySQL", name: "innodb_flush_log_at_trx_commit = 2", sub: "sync_binlog = 1",
      why: "Each commit wrote its redo to the OS page cache. Killing mysqld does not clear that cache, so nothing was lost.",
      os: ["abort", "Loses ~1 s", "Redo reaches the OS at each commit but is flushed only about once per second (innodb_flush_log_at_timeout), so an OS crash or power loss can lose about the last second."] },
    { id: "my_0", eng: "MySQL", name: "innodb_flush_log_at_trx_commit = 0", sub: "sync_binlog = 1",
      why: "Commit does not wait for the log at all. MySQL 8.0's log writer thread still writes the log buffer to the OS almost immediately, so a mysqld crash lost at most a commit or two.",
      os: ["abort", "Loses ~1 s", "The log is written and flushed about once per second, so up to about a second of commits can be lost on any crash. With the binlog on, the binlog can then contain transactions the engine lost."] }
  ];
  function durSum(id) {
    var rs = D[id], a = 0, s = 0, mism = [];
    rs.forEach(function (r, i) { a += r.acked; s += r.survived; if (r.binlog != null && r.binlog !== r.survived) mism.push([i + 1, r.binlog, r.survived]); });
    var cps = rs.map(function (r) { return r.cps; }).sort(function (x, y) { return x - y; })[1];
    return { acked: a, lost: a - s, cps: cps, mism: mism };
  }
  var dState = { r: "pg_sync_off", c: 0 };
  var DCOLS = ["Database process crash (recorded)", "OS crash or power loss (from the manuals)", "Commits per second here"];
  function renderDmx() {
    var h = '<thead><tr><th scope="col">Setting</th>' + DCOLS.map(function (c) { return '<th scope="col">' + c + '</th>'; }).join("") + '</tr></thead><tbody>';
    DROWS.forEach(function (row) {
      var sm = durSum(row.id);
      var cells = [
        [sm.lost === 0 ? "no" : "abort", sm.lost === 0 ? "0 of " + fmt(sm.acked) + " lost" : fmt(sm.lost) + " of " + fmt(sm.acked) + " lost"],
        [row.os[0], row.os[1]],
        ["na", "≈ " + fmt(sm.cps) + " / s"]
      ];
      h += '<tr><th scope="row">' + esc(row.name) + '<small>' + esc(row.eng + " · " + row.sub) + '</small></th>';
      cells.forEach(function (c, i) {
        var on = row.id === dState.r && i === dState.c;
        h += '<td><button type="button" class="cell ' + c[0] + '" data-r="' + row.id + '" data-c="' + i + '" aria-pressed="' + on + '">' + esc(c[1]) + '</button></td>';
      });
      h += "</tr>";
    });
    $("#dmx").innerHTML = h + "</tbody>";
    var row = DROWS.find(function (r) { return r.id === dState.r; }), sm = durSum(row.id), rs = D[row.id], txt;
    if (dState.c === 0) {
      txt = "<p style='margin-top:4px'>" + esc(row.why) + "</p><ul style='margin:8px 0 0;padding-left:20px'>" + rs.map(function (r, i) {
        return "<li>Run " + (i + 1) + ": " + fmt(r.acked) + " commits acknowledged, " + fmt(r.survived) + " rows after restart" + (r.binlog != null ? ", " + fmt(r.binlog) + " inserts in the binary log" : "") + "</li>";
      }).join("") + "</ul>";
      if (sm.mism.length) txt += "<p style='margin-top:8px'><b>Binlog and engine disagree.</b> In run " + sm.mism[0][0] + " the binary log held " + fmt(sm.mism[0][1]) + " inserts but the table only " + fmt(sm.mism[0][2]) + ". A replica reading that binlog would have a row the primary lost.</p>";
    } else if (dState.c === 1) {
      txt = "<p style='margin-top:4px'>" + esc(row.os[2]) + "</p>";
    } else {
      txt = "<p style='margin-top:4px'>Single client, autocommit INSERTs, median of three one-second runs: " + rs.map(function (r) { return fmt(r.cps) + "/s (p50 " + r.p50 + " ms)"; }).join(", ") + ". This container's disk flushes fast; on cloud block storage a flush often costs a millisecond or more, which widens the gap.</p>";
    }
    $("#dmx-detail").innerHTML = "<b>" + esc(row.eng + " · " + row.name + " · " + DCOLS[dState.c]) + "</b>" + txt;
    $$("#dmx button.cell").forEach(function (b) {
      b.addEventListener("click", function () { dState.r = b.dataset.r; dState.c = +b.dataset.c; renderDmx(); });
    });
  }

  const CARDS = [
  [
    "Page",
    "The unit of I/O and caching: 8 KB in PostgreSQL, 16 KB in InnoDB. Rows are addressed as page plus slot."
  ],
  [
    "Buffer pool / shared buffers",
    "The engine's in-memory page cache. Queries read and change pages here; disk is touched on misses and write-back."
  ],
  [
    "Dirty page",
    "A cached page changed since it was last written to disk. Written later by a checkpoint, the background writer or page cleaners."
  ],
  [
    "Write-ahead rule",
    "A change's log record must be durable before the changed page is written. Enforced by comparing the page LSN with the flushed LSN."
  ],
  [
    "LSN",
    "Log sequence number: a position in the log stream (a byte offset in PostgreSQL). Every page header stores the LSN of its last change."
  ],
  [
    "What COMMIT waits for",
    "With default settings: the commit record and all WAL before it flushed with fdatasync. Not the data files."
  ],
  [
    "Group commit",
    "One WAL flush makes several concurrent commits durable at once, so throughput is not limited to 1 / fsync latency."
  ],
  [
    "Checkpoint",
    "Writes all pages dirty at its start, then records a redo point. Recovery starts there; older WAL can be recycled."
  ],
  [
    "Full-page image",
    "PostgreSQL logs a whole page on its first change after a checkpoint, so recovery can repair a torn page."
  ],
  [
    "Doublewrite buffer",
    "InnoDB writes pages to a separate file first, then to the tablespace, so a torn write always has an intact copy."
  ],
  [
    "Steal / no-force",
    "Uncommitted changes may reach disk (steal); commit does not force data pages to disk (no-force). Needs redo and, without MVCC, undo."
  ],
  [
    "Clustered index",
    "InnoDB stores the table in the PK B+tree. Secondary indexes hold the PK, so non-covering lookups walk two trees."
  ],
  [
    "synchronous_commit = off",
    "COMMIT returns before the WAL flush. Risks losing the last ≤ 600 ms of commits on a crash, never corruption."
  ],
  [
    "Unlogged table",
    "PostgreSQL table that skips WAL. Fast to load, emptied after a crash, not replicated."
  ]
];
  const QS = [
  {
    "id": "wal-1",
    "type": "single",
    "diff": 3,
    "stem": "<p>PostgreSQL, default settings. COMMIT has just returned for an UPDATE. Which statement is guaranteed?</p>",
    "options": [
      [
        "The commit record and the WAL describing the change are flushed to disk",
        "Correct. COMMIT waits only for the WAL flush. In the simulator the data file still had page LSN 0/157EBF0 and balance 1000 after COMMIT; the page reached disk at the CHECKPOINT."
      ],
      [
        "The new row version is in the table's data file on disk",
        "The heap page can remain dirty in memory after a successful commit."
      ],
      [
        "The changed page has been written to the OS page cache",
        "Data-page writes are not part of the default local commit guarantee."
      ],
      [
        "The change has reached every replica",
        "Default local commit does not wait for every replica."
      ]
    ],
    "correct": [
      0
    ],
    "explain": "<p>COMMIT waits only for the WAL flush. In the simulator the data file still had page LSN 0/157EBF0 and balance 1000 after COMMIT; the page reached disk at the CHECKPOINT.</p>"
  },
  {
    "id": "wal-2",
    "type": "single",
    "diff": 3,
    "stem": "<p>A dirty page has LSN 0/158E310. The WAL is flushed up to 0/1582A28. The background writer wants to evict this page. What happens?</p>",
    "options": [
      [
        "It writes the page; the WAL will catch up at the next commit",
        "That would violate write-ahead ordering and make crash recovery unsafe."
      ],
      [
        "It cannot write the page until the next checkpoint",
        "Dirty pages can be written between checkpoints; the log flush is the prerequisite."
      ],
      [
        "It must first flush WAL up to at least 0/158E310, then write the page",
        "Correct. The write-ahead rule: no page may reach disk before the log records that changed it. The buffer manager calls XLogFlush up to the page LSN before writing."
      ],
      [
        "It writes the page and a full-page image together",
        "A full-page image is a WAL record, not a prerequisite paired data write."
      ]
    ],
    "correct": [
      2
    ],
    "explain": "<p>The write-ahead rule: no page may reach disk before the log records that changed it. The buffer manager calls XLogFlush up to the page LSN before writing.</p>"
  },
  {
    "id": "wal-3",
    "type": "single",
    "diff": 3,
    "stem": "<p>In our recording, an UPDATE right after a CHECKPOINT produced a 6,381-byte WAL record, while the next UPDATE of the same page produced 71 bytes. Why?</p>",
    "options": [
      [
        "The first UPDATE also wrote the index",
        "Index changes are not the reason for the observed record-size difference."
      ],
      [
        "The WAL buffer was empty and had to be initialized",
        "WAL-buffer initialization does not explain the full-page image."
      ],
      [
        "The second UPDATE was compressed",
        "The second record is small because the page has already been logged since the checkpoint."
      ],
      [
        "The first change to a page after a checkpoint includes a full-page image",
        "Correct. With full_page_writes on, the first modification after each checkpoint logs the whole page so recovery can repair a torn write. Later changes log only the delta until the next checkpoint."
      ]
    ],
    "correct": [
      3
    ],
    "explain": "<p>With full_page_writes on, the first modification after each checkpoint logs the whole page so recovery can repair a torn write. Later changes log only the delta until the next checkpoint.</p>"
  },
  {
    "id": "wal-4",
    "type": "single",
    "diff": 3,
    "stem": "<p>You cut checkpoint_timeout from 15 min to 1 min on a write-heavy database. What should you expect?</p>",
    "options": [
      [
        "Less WAL and faster recovery",
        "More frequent checkpoints usually increase WAL via repeated full-page images."
      ],
      [
        "More WAL (more full-page images) and more I/O, but less WAL to replay after a crash",
        "Correct. In our benchmark, checkpointing every 2k updates instead of never made 12.5× more WAL, almost all full-page images, while WAL to replay at a crash fell from 30.6 MB to 5.8 MB."
      ],
      [
        "No change; checkpoints only affect replicas",
        "Checkpoints directly affect data-page writes and crash recovery."
      ],
      [
        "Commits become faster because pages are cleaner",
        "Commit waits on WAL flush, not on how clean the data pages are."
      ]
    ],
    "correct": [
      1
    ],
    "explain": "<p>In our benchmark, checkpointing every 2k updates instead of never made 12.5× more WAL, almost all full-page images, while WAL to replay at a crash fell from 30.6 MB to 5.8 MB.</p>"
  },
  {
    "id": "wal-5",
    "type": "single",
    "diff": 3,
    "stem": "<p>A transaction commits with synchronous_commit = off. The server process crashes a few milliseconds later. What is the outcome?</p>",
    "options": [
      [
        "The transaction may be lost, but the database is consistent",
        "Correct. We recorded exactly this: the commit record was still in WAL buffers, recovery stopped before it, and transaction 734 was &quot;in the future&quot;. Async commit risks losing recent commits, never consistency."
      ],
      [
        "The transaction is always replayed from WAL",
        "The commit record might not yet have reached durable WAL."
      ],
      [
        "The database may be corrupted and needs a restore",
        "Async commit preserves consistency; it does not disable fsync."
      ],
      [
        "The transaction is half-applied",
        "Recovery does not expose a half-committed transaction."
      ]
    ],
    "correct": [
      0
    ],
    "explain": "<p>We recorded exactly this: the commit record was still in WAL buffers, recovery stopped before it, and transaction 734 was &quot;in the future&quot;. Async commit risks losing recent commits, never consistency.</p>"
  },
  {
    "id": "wal-6",
    "type": "single",
    "diff": 3,
    "stem": "<p>PostgreSQL. T2's uncommitted UPDATE was flushed to WAL together with T1's commit, then the server crashed. After recovery, what is true about T2's row version?</p>",
    "options": [
      [
        "Recovery skips it because it was uncommitted",
        "Redo is physical and includes the logged changes of uncommitted transactions."
      ],
      [
        "Recovery replays it, then an undo phase removes it",
        "PostgreSQL does not perform a physical undo pass."
      ],
      [
        "Recovery replays it; it stays in the page but is invisible because T2 is aborted in pg_xact",
        "Correct. PostgreSQL redo replays everything. In the recording the 1100 version was in the data file after recovery, pg_xact_status said aborted, and SELECT returned 1000. VACUUM removes the dead version later."
      ],
      [
        "It becomes visible because its WAL was flushed",
        "Durable WAL does not by itself make an uncommitted version visible."
      ]
    ],
    "correct": [
      2
    ],
    "explain": "<p>PostgreSQL redo replays everything. In the recording the 1100 version was in the data file after recovery, pg_xact_status said aborted, and SELECT returned 1000. VACUUM removes the dead version later.</p>",
    "tl": [
      {
        "tx": 1,
        "t": "UPDATE id 1 → 900"
      },
      {
        "tx": 2,
        "t": "UPDATE id 2 → 1100"
      },
      {
        "tx": 1,
        "t": "COMMIT",
        "k": "c"
      },
      {
        "tx": 2,
        "t": "crash before COMMIT",
        "bad": 1
      }
    ]
  },
  {
    "id": "wal-7",
    "type": "single",
    "diff": 3,
    "stem": "<p>InnoDB table users(id PK, email UNIQUE, name). How does SELECT name FROM users WHERE email = ? find the row?</p>",
    "options": [
      [
        "One descent of the email index, which stores a physical row address",
        "InnoDB secondary index leaves contain the primary key, not a physical address."
      ],
      [
        "Scan the clustered index",
        "A unique email index allows a targeted lookup without scanning the clustered tree."
      ],
      [
        "Descend the email index; name is stored in every secondary index",
        "The name column is not included in this secondary index."
      ],
      [
        "Descend the email index to get the id, then descend the primary-key B+tree",
        "Correct. Secondary index leaves hold the primary key, not a physical address. A query needing only email and id is covered; one needing name walks a second tree."
      ]
    ],
    "correct": [
      3
    ],
    "explain": "<p>Secondary index leaves hold the primary key, not a physical address. A query needing only email and id is covered; one needing name walks a second tree.</p>"
  },
  {
    "id": "wal-8",
    "type": "single",
    "diff": 3,
    "stem": "<p>innodb_flush_log_at_trx_commit = 2. Which failures can lose acknowledged commits?</p>",
    "options": [
      [
        "Neither a mysqld crash nor an OS crash",
        "An OS crash can discard unflushed redo from the kernel page cache."
      ],
      [
        "An OS crash or power loss, but not a mysqld crash",
        "Correct. Redo is written to the OS page cache at each commit, which survives the process dying (we lost 0 of 4,756). It is flushed about once a second, so an OS crash can lose about a second."
      ],
      [
        "A mysqld crash, but not an OS crash",
        "This reverses the failure modes: the OS cache survives a mysqld-only crash."
      ],
      [
        "Both, equally",
        "A mysqld-only crash preserves the OS page cache, unlike power loss."
      ]
    ],
    "correct": [
      1
    ],
    "explain": "<p>Redo is written to the OS page cache at each commit, which survives the process dying (we lost 0 of 4,756). It is flushed about once a second, so an OS crash can lose about a second.</p>"
  },
  {
    "id": "wal-9",
    "type": "single",
    "diff": 3,
    "stem": "<p>A teammate set fsync = off, ran kill -9 on PostgreSQL in a loop, and lost nothing. Is it safe for production?</p>",
    "options": [
      [
        "Yes, the test proves it",
        "A process-only crash cannot test loss of the OS cache or write ordering."
      ],
      [
        "Yes, if synchronous_commit stays on",
        "Keeping synchronous_commit on does not restore disabled fsync barriers."
      ],
      [
        "No: a process crash keeps the OS page cache; power loss or an OS crash can corrupt the cluster",
        "Correct. fsync = off still write()s everything to the kernel, so killing the process loses nothing. Without flushes the kernel can persist pages before their WAL in any order, so an OS crash can leave the cluster corrupt."
      ],
      [
        "No, but the only risk is losing the last second of commits",
        "The risk is corruption as well as loss of acknowledged commits."
      ]
    ],
    "correct": [
      2
    ],
    "explain": "<p>fsync = off still write()s everything to the kernel, so killing the process loses nothing. Without flushes the kernel can persist pages before their WAL in any order, so an OS crash can leave the cluster corrupt.</p>"
  },
  {
    "id": "wal-10",
    "type": "single",
    "diff": 3,
    "stem": "<p>After a crash, an unlogged PostgreSQL table that held 2,000 rows (half of them written before the last checkpoint) has how many rows?</p>",
    "options": [
      [
        "0",
        "Correct. Unlogged tables have no WAL to replay, so PostgreSQL cannot know whether their files are consistent and resets them to empty after any crash. We verified it: 0 rows."
      ],
      [
        "2,000",
        "Unlogged table contents are reset after crash recovery."
      ],
      [
        "1,000, the rows from before the checkpoint",
        "A checkpoint does not make unlogged contents crash-safe."
      ],
      [
        "It depends on synchronous_commit",
        "synchronous_commit does not make an unlogged table recoverable."
      ]
    ],
    "correct": [
      0
    ],
    "explain": "<p>Unlogged tables have no WAL to replay, so PostgreSQL cannot know whether their files are consistent and resets them to empty after any crash. We verified it: 0 rows.</p>"
  }
];
  QS.forEach(q => { if (q.tl) { q.stem += timeline(q.tl, "Quiz timeline"); delete q.tl; } });
  const OES = [
  {
    "id": "wal-interview-1",
    "code": "W",
    "label": "Why / mechanism",
    "diff": 3,
    "prompt": "What happens between COMMIT and the data being safe on disk?",
    "model": "<h4>Middle answer</h4><p>The database writes a commit record to the write-ahead log and flushes the log to disk with fsync. Once that flush returns, the transaction is durable and the client gets OK. The changed data pages stay in memory and are written to the data files later by checkpoints. After a crash, the log is replayed.</p>",
    "must": [
      "COMMIT appends and durably flushes the WAL commit record before acknowledging.",
      "Data pages may remain dirty; replay restores the changes after a crash."
    ],
    "nice": [],
    "senior": [
      "Mechanism (PostgreSQL): the UPDATE dirtied a page in shared buffers and appended WAL records; COMMIT appends a commit record and calls XLogFlush, which does write() + fdatasync() up to that LSN. Group commit lets one flush cover many sessions.",
      "Pages follow later: the checkpointer and background writer write them, always after flushing WAL past the page LSN (the write-ahead rule).",
      "Knobs: synchronous_commit (off returns before the flush, risking ≤ 600 ms of commits, never corruption; remote_write/remote_apply extend the wait to standbys). InnoDB: innodb_flush_log_at_trx_commit plus sync_binlog, with a two-phase commit between redo and binlog.",
      "Caveat: this is only as durable as the storage's flush honesty. Signal: commit latency tracks WAL fsync latency."
    ],
    "flags": [
      "Says COMMIT must force every changed data page."
    ],
    "follow": [
      "How does group commit reduce fsync overhead?",
      "When can a commit wait for a standby?"
    ]
  },
  {
    "id": "wal-interview-2",
    "code": "W",
    "label": "Why / mechanism",
    "diff": 3,
    "prompt": "Why does a database write a log before the data files?",
    "model": "<h4>Middle answer</h4><p>Writing changed pages to random places on disk at every commit is slow. Appending to a sequential log is fast, and the log is enough to rebuild the pages after a crash. It also makes multi-page changes atomic: either the commit record is in the log or the transaction never happened.</p>",
    "must": [
      "Sequential log append avoids forcing scattered data-page writes at commit.",
      "Durable WAL supports redo and atomic transaction outcome after a crash."
    ],
    "nice": [],
    "senior": [
      "Turns random writes of many pages into one sequential append plus one flush, shared across sessions by group commit.",
      "Enables a steal/no-force buffer policy: pages can be written lazily, in any order, even with uncommitted data, because the log can redo (and in InnoDB, undo) them.",
      "Atomicity across heap and index pages, and the same log feeds physical replication and PITR in PostgreSQL.",
      "Costs: write amplification (data written twice, plus full-page images or doublewrite), recovery time proportional to WAL since the last checkpoint, and pg_wal disk usage that slots or a failing archiver can blow up."
    ],
    "flags": [
      "Treats WAL as only a replication feature."
    ],
    "follow": [
      "What do steal and no-force mean?",
      "What can cause pg_wal to grow?"
    ]
  },
  {
    "id": "wal-interview-3",
    "code": "C",
    "label": "Comparison",
    "diff": 3,
    "prompt": "Heap table or clustered index: what is the difference, and when does it matter?",
    "model": "<h4>Middle answer</h4><p>PostgreSQL stores rows in an unordered heap and every index points to a physical row address. InnoDB stores the table inside its primary-key B+tree, and secondary indexes store the primary key. So in InnoDB, PK lookups and range scans are cheap, but secondary lookups need a second tree descent.</p>",
    "must": [
      "PostgreSQL indexes reference heap tuple locations; InnoDB clusters rows by primary key.",
      "InnoDB secondary lookups use the stored primary key for a second descent when not covering."
    ],
    "nice": [],
    "senior": [
      "InnoDB: choose a short, monotonically increasing PK. It is copied into every secondary index, and random keys (UUIDv4) scatter inserts and split pages. No PK means a hidden 6-byte row ID index (GEN_CLUST_INDEX).",
      "Secondary indexes cover the PK for free; design covering indexes to avoid the second descent.",
      "PostgreSQL: new row versions get new ctids, so updates touch every index unless HOT applies (no indexed column changed and the page has room). Leave fillfactor headroom on update-heavy tables.",
      "Range scans by PK are physically sequential in InnoDB; PostgreSQL's CLUSTER reorders once and does not maintain it."
    ],
    "flags": [
      "Claims InnoDB secondary indexes store physical row addresses."
    ],
    "follow": [
      "When does a covering index avoid the second descent?",
      "How do HOT and fillfactor affect PostgreSQL updates?"
    ]
  },
  {
    "id": "wal-interview-4",
    "code": "D",
    "label": "Debugging / operations",
    "diff": 3,
    "prompt": "Your database crashed. What happens on restart, and how do you control how long it takes?",
    "model": "<h4>Middle answer</h4><p>The database finds the last checkpoint and replays the log from there to apply every change that was not yet in the data files. Then it opens. More frequent checkpoints mean less to replay, but more I/O during normal operation.</p>",
    "must": [
      "Find the checkpoint redo point, replay the log, then open for clients.",
      "Explain the recovery-time versus checkpoint-I/O trade-off."
    ],
    "nice": [],
    "senior": [
      "PostgreSQL: read pg_control, redo from the redo point until an invalid record marks the end of WAL, end-of-recovery checkpoint, open. No undo: aborted transactions are invisible via pg_xact and cleaned by VACUUM.",
      "InnoDB: apply redo from the checkpoint LSN, XA recovery against the binlog, open, then roll back incomplete transactions from undo in the background. A huge interrupted transaction keeps rolling back after the server is up.",
      "Recovery time ≈ WAL since the redo point × replay cost; bounded by max_wal_size and checkpoint_timeout (PostgreSQL) or innodb_redo_log_capacity (InnoDB).",
      "Trade-off: frequent checkpoints multiply full-page images (12.5× more WAL in our run). Tune by watching checkpoints_req vs checkpoints_timed and by timing replay on a replica, and remember HA failover often matters more than restart time."
    ],
    "flags": [
      "Claims PostgreSQL physically undoes every uncommitted tuple on restart."
    ],
    "follow": [
      "How do you measure replay time in production?",
      "Why can frequent checkpoints increase WAL volume?"
    ]
  },
  {
    "id": "wal-interview-5",
    "code": "D",
    "label": "Design trade-off",
    "diff": 3,
    "prompt": "Someone proposes synchronous_commit = off, or innodb_flush_log_at_trx_commit = 2, to speed up writes. What do you say?",
    "model": "<h4>Middle answer</h4><p>It makes commits faster because they stop waiting for the disk flush, but a crash can lose the most recent commits. It is fine for data you can lose, not for payments or orders.</p>",
    "must": [
      "Relaxed commit settings reduce flush waits at the cost of recent acknowledged transactions.",
      "Distinguish loss-tolerant writes from payments and other durability-critical data."
    ],
    "nice": [],
    "senior": [
      "Name the exact loss: PostgreSQL off loses up to 3 × wal_writer_delay of commits on any crash, consistently, and can be set per transaction, so scope it to low-value writes. InnoDB 2 survives a mysqld crash but loses about a second on an OS crash or power loss; 0 can lose it on any crash and can leave binlog and engine disagreeing.",
      "Never confuse either with fsync = off, which risks corruption, not just loss.",
      "First check why commits are slow: many tiny transactions (batch them), slow flush latency (storage), or synchronous replication. Group commit already amortizes fsync for concurrent writers.",
      "If clients are told \"saved\", the business must accept the loss window explicitly. Monitor with crash drills, not assumptions."
    ],
    "flags": [
      "Equates async commit with fsync = off or treats a process-only crash as a power-loss test."
    ],
    "follow": [
      "How does a process crash differ from an OS crash?",
      "What would you measure before relaxing durability?"
    ]
  }
];
  const WRONG = [
  [
    "COMMIT writes the row to the table file.",
    "It flushes the WAL. The table file is updated later by a checkpoint or the background writer. Saying this shows you have not seen the write path."
  ],
  [
    "The WAL is mainly for replication and backups.",
    "Its first job is crash recovery and cheap durability. Replication and PITR reuse it in PostgreSQL; InnoDB keeps a separate binlog for replication."
  ],
  [
    "fsync = off is like async commit.",
    "Async commit can lose recent commits but stays consistent. fsync = off can corrupt the whole cluster on an OS crash, and a kill -9 test will not reveal it."
  ],
  [
    "Checkpoint more often to be safer.",
    "It only shortens recovery. It multiplies full-page images and I/O; durability of committed data does not depend on checkpoints at all."
  ],
  [
    "We have SSDs, so full_page_writes can be off.",
    "SSDs do not guarantee atomic 8 KB writes across a power loss. Only storage that guarantees atomic page writes (for example ZFS) makes it safe."
  ],
  [
    "PostgreSQL rolls back uncommitted transactions during recovery.",
    "There is no undo phase. Their versions are replayed and stay invisible because pg_xact marks them aborted; VACUUM removes them."
  ],
  [
    "In InnoDB, every index points to the row on disk.",
    "Secondary indexes store the primary key. A non-covering lookup descends the secondary index, then the clustered index."
  ],
  [
    "Uncommitted data never reaches the data files.",
    "Both engines use a steal policy: page writers flush dirty pages regardless of commit status. Recovery handles it with MVCC (PostgreSQL) or undo (InnoDB)."
  ]
];
  Course.lesson({ id: "m01-l01", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
  $("#ws-next").addEventListener("click", function () { ws.step++; renderWs(); });
  $("#ws-back").addEventListener("click", function () { ws.step--; renderWs(); });
  $("#ws-reset").addEventListener("click", function () { ws.step = 0; renderWs(); });
  $("#ws-all").addEventListener("click", function () { ws.step = wsTrace().events.length; renderWs(); });
  ws.step = 2; renderWs();
      renderCk();
      renderDmx();
      let ckW = $("#ck-chart").clientWidth;
      function resize() { const w = $("#ck-chart").clientWidth; if ((w < 560) !== (ckW < 560)) { ckW = w; renderCk(); } }
      window.addEventListener("resize", resize);
      Course.onCleanup(() => window.removeEventListener("resize", resize));
      Course.onTheme(() => renderCk());
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + '</div></div>').join("");
    }
  });
})();
