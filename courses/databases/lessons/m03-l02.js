/* Lesson III.2: isolation levels. Original PostgreSQL 16.15 trace data retained verbatim. */
(function () {
  "use strict";
  const { $, $$ } = Course.util;
  const TRACES = {"dirty":{"RU":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"UPDATE accounts SET balance = balance - 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"ROLLBACK","kind":"ok","result":"ROLLBACK","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1000],[2,1000]]}]},"RC":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"UPDATE accounts SET balance = balance - 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"ROLLBACK","kind":"ok","result":"ROLLBACK","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1000],[2,1000]]}]},"RR":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"UPDATE accounts SET balance = balance - 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"ROLLBACK","kind":"ok","result":"ROLLBACK","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1000],[2,1000]]}]},"SER":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"UPDATE accounts SET balance = balance - 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"ROLLBACK","kind":"ok","result":"ROLLBACK","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1000],[2,1000]]}]}},"nonrepeatable":{"RU":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 900 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1000]]},{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"900","state":[[1,900],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1000]]}]},"RC":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 900 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1000]]},{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"900","state":[[1,900],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1000]]}]},"RR":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 900 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1000]]},{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,900],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1000]]}]},"SER":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 900 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1000]]},{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,900],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1000]]}]}},"phantom":{"RU":{"initial":[[1,150],[2,300],[3,40]],"events":[{"tx":"T1","sql":"SELECT count(*) FROM orders WHERE amount > 100","kind":"ok","result":"2","state":[[1,150],[2,300],[3,40]]},{"tx":"T2","sql":"INSERT INTO orders(amount) VALUES (500)","kind":"ok","result":"INSERT 0 1","state":[[1,150],[2,300],[3,40]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,150],[2,300],[3,40],[4,500]]},{"tx":"T1","sql":"SELECT count(*) FROM orders WHERE amount > 100","kind":"ok","result":"3","state":[[1,150],[2,300],[3,40],[4,500]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,150],[2,300],[3,40],[4,500]]}]},"RC":{"initial":[[1,150],[2,300],[3,40]],"events":[{"tx":"T1","sql":"SELECT count(*) FROM orders WHERE amount > 100","kind":"ok","result":"2","state":[[1,150],[2,300],[3,40]]},{"tx":"T2","sql":"INSERT INTO orders(amount) VALUES (500)","kind":"ok","result":"INSERT 0 1","state":[[1,150],[2,300],[3,40]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,150],[2,300],[3,40],[4,500]]},{"tx":"T1","sql":"SELECT count(*) FROM orders WHERE amount > 100","kind":"ok","result":"3","state":[[1,150],[2,300],[3,40],[4,500]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,150],[2,300],[3,40],[4,500]]}]},"RR":{"initial":[[1,150],[2,300],[3,40]],"events":[{"tx":"T1","sql":"SELECT count(*) FROM orders WHERE amount > 100","kind":"ok","result":"2","state":[[1,150],[2,300],[3,40]]},{"tx":"T2","sql":"INSERT INTO orders(amount) VALUES (500)","kind":"ok","result":"INSERT 0 1","state":[[1,150],[2,300],[3,40]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,150],[2,300],[3,40],[4,500]]},{"tx":"T1","sql":"SELECT count(*) FROM orders WHERE amount > 100","kind":"ok","result":"2","state":[[1,150],[2,300],[3,40],[4,500]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,150],[2,300],[3,40],[4,500]]}]},"SER":{"initial":[[1,150],[2,300],[3,40]],"events":[{"tx":"T1","sql":"SELECT count(*) FROM orders WHERE amount > 100","kind":"ok","result":"2","state":[[1,150],[2,300],[3,40]]},{"tx":"T2","sql":"INSERT INTO orders(amount) VALUES (500)","kind":"ok","result":"INSERT 0 1","state":[[1,150],[2,300],[3,40]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,150],[2,300],[3,40],[4,500]]},{"tx":"T1","sql":"SELECT count(*) FROM orders WHERE amount > 100","kind":"ok","result":"2","state":[[1,150],[2,300],[3,40],[4,500]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,150],[2,300],[3,40],[4,500]]}]}},"readskew":{"RU":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance + 100 WHERE id = 2","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1100]]},{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 2","kind":"ok","result":"1100","state":[[1,900],[2,1100]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1100]]}]},"RC":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance + 100 WHERE id = 2","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1100]]},{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 2","kind":"ok","result":"1100","state":[[1,900],[2,1100]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1100]]}]},"RR":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance + 100 WHERE id = 2","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1100]]},{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 2","kind":"ok","result":"1000","state":[[1,900],[2,1100]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1100]]}]},"SER":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance + 100 WHERE id = 2","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1100]]},{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 2","kind":"ok","result":"1000","state":[[1,900],[2,1100]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,900],[2,1100]]}]}},"lostupdate":{"RU":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"UPDATE accounts SET balance = 1100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 950 WHERE id = 1","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 950 WHERE id = 1","kind":"resumed-ok","result":"UPDATE 1","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,950],[2,1000]]}]},"RC":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"UPDATE accounts SET balance = 1100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 950 WHERE id = 1","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 950 WHERE id = 1","kind":"resumed-ok","result":"UPDATE 1","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,950],[2,1000]]}]},"RR":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"UPDATE accounts SET balance = 1100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 950 WHERE id = 1","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 950 WHERE id = 1","kind":"resumed-error","result":"ERROR: could not serialize access due to concurrent update","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"rollback","result":"ROLLBACK","state":[[1,1100],[2,1000]]}]},"SER":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"UPDATE accounts SET balance = 1100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 950 WHERE id = 1","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 950 WHERE id = 1","kind":"resumed-error","result":"ERROR: could not serialize access due to concurrent update","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"rollback","result":"ROLLBACK","state":[[1,1100],[2,1000]]}]}},"lostupdate_atomic":{"RU":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"UPDATE accounts SET balance = balance + 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 50 WHERE id = 1","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 50 WHERE id = 1","kind":"resumed-ok","result":"UPDATE 1","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1050],[2,1000]]}]},"RC":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"UPDATE accounts SET balance = balance + 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 50 WHERE id = 1","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 50 WHERE id = 1","kind":"resumed-ok","result":"UPDATE 1","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1050],[2,1000]]}]},"RR":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"UPDATE accounts SET balance = balance + 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 50 WHERE id = 1","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 50 WHERE id = 1","kind":"resumed-error","result":"ERROR: could not serialize access due to concurrent update","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"rollback","result":"ROLLBACK","state":[[1,1100],[2,1000]]}]},"SER":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"UPDATE accounts SET balance = balance + 100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 50 WHERE id = 1","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = balance - 50 WHERE id = 1","kind":"resumed-error","result":"ERROR: could not serialize access due to concurrent update","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"rollback","result":"ROLLBACK","state":[[1,1100],[2,1000]]}]}},"lostupdate_lock":{"RU":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"UPDATE accounts SET balance = 1100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"resumed-ok","result":"1100","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 1050 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1050],[2,1000]]}]},"RC":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"UPDATE accounts SET balance = 1100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"resumed-ok","result":"1100","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 1050 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1050],[2,1000]]}]},"RR":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"UPDATE accounts SET balance = 1100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"resumed-error","result":"ERROR: could not serialize access due to concurrent update","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 1050 WHERE id = 1","kind":"error","result":"ERROR: current transaction is aborted, commands ignored until end of transaction block","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"rollback","result":"ROLLBACK","state":[[1,1100],[2,1000]]}]},"SER":{"initial":[[1,1000],[2,1000]],"events":[{"tx":"T1","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"ok","result":"1000","state":[[1,1000],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"blocked","result":"waiting for lock\u2026","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"UPDATE accounts SET balance = 1100 WHERE id = 1","kind":"ok","result":"UPDATE 1","state":[[1,1000],[2,1000]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"SELECT balance FROM accounts WHERE id = 1 FOR UPDATE","kind":"resumed-error","result":"ERROR: could not serialize access due to concurrent update","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"UPDATE accounts SET balance = 1050 WHERE id = 1","kind":"error","result":"ERROR: current transaction is aborted, commands ignored until end of transaction block","state":[[1,1100],[2,1000]]},{"tx":"T2","sql":"COMMIT","kind":"rollback","result":"ROLLBACK","state":[[1,1100],[2,1000]]}]}},"writeskew":{"RU":{"initial":[["alice",true],["bob",true]],"events":[{"tx":"T1","sql":"SELECT count(*) FROM doctors WHERE on_call","kind":"ok","result":"2","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"SELECT count(*) FROM doctors WHERE on_call","kind":"ok","result":"2","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"UPDATE doctors SET on_call = false WHERE name = 'alice'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"UPDATE doctors SET on_call = false WHERE name = 'bob'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",false]]}]},"RC":{"initial":[["alice",true],["bob",true]],"events":[{"tx":"T1","sql":"SELECT count(*) FROM doctors WHERE on_call","kind":"ok","result":"2","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"SELECT count(*) FROM doctors WHERE on_call","kind":"ok","result":"2","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"UPDATE doctors SET on_call = false WHERE name = 'alice'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"UPDATE doctors SET on_call = false WHERE name = 'bob'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",false]]}]},"RR":{"initial":[["alice",true],["bob",true]],"events":[{"tx":"T1","sql":"SELECT count(*) FROM doctors WHERE on_call","kind":"ok","result":"2","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"SELECT count(*) FROM doctors WHERE on_call","kind":"ok","result":"2","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"UPDATE doctors SET on_call = false WHERE name = 'alice'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"UPDATE doctors SET on_call = false WHERE name = 'bob'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",false]]}]},"SER":{"initial":[["alice",true],["bob",true]],"events":[{"tx":"T1","sql":"SELECT count(*) FROM doctors WHERE on_call","kind":"ok","result":"2","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"SELECT count(*) FROM doctors WHERE on_call","kind":"ok","result":"2","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"UPDATE doctors SET on_call = false WHERE name = 'alice'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"UPDATE doctors SET on_call = false WHERE name = 'bob'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"COMMIT","kind":"error","result":"ERROR: could not serialize access due to read/write dependencies among transactions","state":[["alice",false],["bob",true]]}]}},"writeskew_lock":{"RU":{"initial":[["alice",true],["bob",true]],"events":[{"tx":"T1","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"ok","result":"alice, bob","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"blocked","result":"waiting for lock\u2026","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"UPDATE doctors SET on_call = false WHERE name = 'alice'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"resumed-ok","result":"bob","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",true]]}]},"RC":{"initial":[["alice",true],["bob",true]],"events":[{"tx":"T1","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"ok","result":"alice, bob","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"blocked","result":"waiting for lock\u2026","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"UPDATE doctors SET on_call = false WHERE name = 'alice'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"resumed-ok","result":"bob","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",true]]}]},"RR":{"initial":[["alice",true],["bob",true]],"events":[{"tx":"T1","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"ok","result":"alice, bob","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"blocked","result":"waiting for lock\u2026","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"UPDATE doctors SET on_call = false WHERE name = 'alice'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"resumed-error","result":"ERROR: could not serialize access due to concurrent update","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"COMMIT","kind":"rollback","result":"ROLLBACK","state":[["alice",false],["bob",true]]}]},"SER":{"initial":[["alice",true],["bob",true]],"events":[{"tx":"T1","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"ok","result":"alice, bob","state":[["alice",true],["bob",true]]},{"tx":"T2","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"blocked","result":"waiting for lock\u2026","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"UPDATE doctors SET on_call = false WHERE name = 'alice'","kind":"ok","result":"UPDATE 1","state":[["alice",true],["bob",true]]},{"tx":"T1","sql":"COMMIT","kind":"ok","result":"COMMIT","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"SELECT name FROM doctors WHERE on_call FOR UPDATE","kind":"resumed-error","result":"ERROR: could not serialize access due to concurrent update","state":[["alice",false],["bob",true]]},{"tx":"T2","sql":"COMMIT","kind":"rollback","result":"ROLLBACK","state":[["alice",false],["bob",true]]}]}}};
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function seg(host, items, current, onPick) {
    host.innerHTML = "";
    items.forEach(function (it) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = it.name; b.setAttribute("aria-pressed", String(it.id === current));
      b.addEventListener("click", function () { onPick(it.id); });
      host.appendChild(b);
    });
  }

  /* ---------- Timeline SVG generator (used by the anomaly catalogue and quiz) ---------- */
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

  /* ---------- Anomaly catalogue ---------- */
  var ANOMS = [
    { name: "Dirty read", code: "P1", def: "A transaction reads data another transaction wrote but has not committed.",
      steps: [{ tx: 1, t: "UPDATE x: 1000 → 900" }, { tx: 2, t: "READ x → 900", bad: 1 }, { tx: 1, t: "ROLLBACK", k: "rb" }, { tx: 2, t: "COMMIT", k: "c" }],
      hurt: "T2 acted on a balance of 900 that was rolled back and <b>never existed</b>.",
      where: "Standard: forbidden from Read Committed up. PostgreSQL: never, at any level. MySQL: only at Read Uncommitted." },
    { name: "Non-repeatable read", code: "P2", def: "Reading the same row twice in one transaction returns different values.",
      steps: [{ tx: 1, t: "READ x → 1000" }, { tx: 2, t: "UPDATE x = 900" }, { tx: 2, t: "COMMIT", k: "c" }, { tx: 1, t: "READ x → 900", bad: 1 }],
      hurt: "A report takes a fee from the first read and a total from the second. <b>The numbers disagree.</b>",
      where: "Forbidden from Repeatable Read up, in the standard and in both engines." },
    { name: "Phantom read", code: "P3", def: "Re-running a query with the same condition returns a different set of rows because rows were inserted or deleted.",
      steps: [{ tx: 1, t: "COUNT(amount>100) → 2" }, { tx: 2, t: "INSERT amount 500" }, { tx: 2, t: "COMMIT", k: "c" }, { tx: 1, t: "COUNT(amount>100) → 3", bad: 1 }],
      hurt: "A batch job pages through unpaid invoices while <b>the set changes under it</b>.",
      where: "Standard: only Serializable forbids it. PostgreSQL and InnoDB already stop it at Repeatable Read." },
    { name: "Lost update", code: "P4", def: "Two transactions read a value, both write a value computed from it, and the later write erases the earlier one.",
      steps: [{ tx: 1, t: "READ x → 1000" }, { tx: 2, t: "READ x → 1000" }, { tx: 1, t: "WRITE x = 1100 (+100)" }, { tx: 1, t: "COMMIT", k: "c" }, { tx: 2, t: "WRITE x = 950 (−50)", bad: 1 }, { tx: 2, t: "COMMIT", k: "c" }],
      hurt: "A deposit and a withdrawal end at 950 instead of 1050. <b>The deposit is gone.</b>",
      where: "Not named by the standard. PostgreSQL aborts it at Repeatable Read; MySQL Repeatable Read does not detect it." },
    { name: "Read skew", code: "A5A", def: "A transaction sees part of another transaction's changes: some data from before it, some from after.",
      steps: [{ tx: 1, t: "READ a → 1000" }, { tx: 2, t: "UPDATE a = 900" }, { tx: 2, t: "UPDATE b = 1100" }, { tx: 2, t: "COMMIT", k: "c" }, { tx: 1, t: "READ b → 1100", bad: 1 }],
      hurt: "An audit sums a + b = 2100 during a transfer and reports <b>money created from nothing</b>.",
      where: "Not named by the standard. Prevented at Repeatable Read in both engines, because both reads share one snapshot." },
    { name: "Write skew", code: "A5B", def: "Two transactions read the same data, each updates a different row based on it, and together they break a rule neither broke alone.",
      steps: [{ tx: 1, t: "COUNT(on_call) → 2" }, { tx: 2, t: "COUNT(on_call) → 2" }, { tx: 1, t: "alice: on_call = false" }, { tx: 2, t: "bob: on_call = false" }, { tx: 1, t: "COMMIT", k: "c" }, { tx: 2, t: "COMMIT", k: "c", bad: 1 }],
      hurt: "Each doctor saw the other still on call and left. <b>Nobody is on shift.</b>",
      where: "Not named by the standard. Allowed by Repeatable Read in both engines; only Serializable stops it." }
  ];
  /* ---------- Isolation matrix ---------- */
  var LV = [{ id: "RU", name: "Read Uncommitted" }, { id: "RC", name: "Read Committed" }, { id: "RR", name: "Repeatable Read" }, { id: "SER", name: "Serializable" }];
  var NOTSTD = "The standard does not name this anomaly, so it says nothing about this level. Whether it happens depends on the engine.";
  var SERSTD = "Serializable requires a result equal to some serial order, and no serial order can produce this anomaly.";
  var M = {
    standard: {
      "Dirty read": [["yes", "Read Uncommitted is the only level that permits dirty reads (P1)."], ["no", "Forbidden from Read Committed up."], ["no", "Forbidden from Read Committed up."], ["no", "Forbidden at every level above Read Uncommitted."]],
      "Non-repeatable read": [["yes", "Permitted."], ["yes", "Read Committed only promises that what you read was committed. It may change before your next read."], ["no", "This is the phenomenon Repeatable Read exists to forbid."], ["no", "Forbidden."]],
      "Phantom read": [["yes", "Permitted."], ["yes", "Permitted."], ["yes", "The standard still allows phantoms at Repeatable Read: rows you read stay put, but new rows may appear."], ["no", SERSTD]],
      "Lost update": [["na", NOTSTD], ["na", NOTSTD], ["na", NOTSTD], ["no", SERSTD]],
      "Read skew": [["na", NOTSTD], ["na", NOTSTD], ["na", NOTSTD], ["no", SERSTD]],
      "Write skew": [["na", NOTSTD], ["na", NOTSTD], ["na", NOTSTD], ["no", SERSTD]]
    },
    pg: {
      "Dirty read": [["no", "PostgreSQL treats Read Uncommitted as Read Committed. Uncommitted row versions are never visible to other transactions."], ["no", "Snapshots contain only committed transactions."], ["no", "Snapshots contain only committed transactions."], ["no", "Snapshots contain only committed transactions."]],
      "Non-repeatable read": [["yes", "Same as Read Committed."], ["yes", "Each statement takes a fresh snapshot, so a commit between two reads is visible to the second read."], ["no", "One snapshot for the whole transaction, taken at its first statement."], ["no", "Same snapshot rule as Repeatable Read."]],
      "Phantom read": [["yes", "Same as Read Committed."], ["yes", "A new snapshot per statement sees rows committed in between."], ["no", "Stronger than the standard: the transaction's snapshot hides rows other transactions commit later."], ["no", "Prevented by the snapshot."]],
      "Lost update": [["yes", "Same as Read Committed."], ["yes", "Read in the app, then write: the second UPDATE waits for the lock, then applies to the newest version and overwrites it. Use an atomic UPDATE or SELECT ... FOR UPDATE."], ["abort", "The second writer waits, then fails with SQLSTATE 40001: could not serialize access due to concurrent update (first-updater-wins). Retry the transaction."], ["abort", "Same 40001 error as Repeatable Read. Retry the transaction."]],
      "Read skew": [["yes", "Same as Read Committed."], ["yes", "The two reads use different snapshots, so they can straddle another transaction's commit."], ["no", "Both reads use the same snapshot."], ["no", "Both reads use the same snapshot."]],
      "Write skew": [["yes", "Same as Read Committed."], ["yes", "Nothing stops it."], ["yes", "The transactions write different rows, so first-updater-wins sees no conflict. Snapshot isolation allows write skew."], ["abort", "SSI finds the read/write dependency cycle and fails one transaction with 40001, usually at COMMIT."]]
    },
    mysql: {
      "Dirty read": [["yes", "InnoDB really returns uncommitted row versions at this level."], ["no", "Consistent reads see only committed data."], ["no", "Consistent reads see only committed data."], ["no", "Reads are locking reads of committed data."]],
      "Non-repeatable read": [["yes", "Permitted."], ["yes", "Each consistent read creates a fresh read view."], ["no", "Consistent reads reuse the read view created by the transaction's first read."], ["no", "Plain SELECTs take shared locks, so the row cannot change until you commit."]],
      "Phantom read": [["yes", "Permitted."], ["yes", "No gap locking at Read Committed, except for foreign-key and duplicate-key checks."], ["no", "Plain SELECTs read the snapshot; locking reads take next-key locks so inserts into the range wait. Mixing snapshot and locking reads in one transaction can still surface new rows."], ["no", "Next-key locks on every read range."]],
      "Lost update": [["yes", "Permitted."], ["yes", "Last writer wins silently."], ["yes", "InnoDB does not detect lost updates. The second UPDATE does a current read of the latest committed row and overwrites it without error."], ["abort", "Plain SELECTs take shared locks. Both transactions hold one, each UPDATE needs an exclusive lock, so they deadlock and InnoDB rolls one back (error 1213)."]],
      "Read skew": [["yes", "Permitted."], ["yes", "Different read views per statement."], ["no", "Both reads use the same read view."], ["no", "Shared locks keep the rows stable."]],
      "Write skew": [["yes", "Permitted."], ["yes", "Permitted."], ["yes", "Each transaction updates a different row, so nothing conflicts."], ["abort", "The reads' shared locks conflict with the other transaction's update; the pair deadlocks and one transaction is rolled back."]]
    }
  };
  var LABEL = { yes: "Possible", no: "Prevented", abort: "Aborts one", na: "Not defined" };
  var RB = { standard: "SQL standard", pg: "PostgreSQL", mysql: "MySQL InnoDB" };
  var mState = { r: "pg", a: "Write skew", l: 2 };
  function renderMatrix() {
    var rows = Object.keys(M[mState.r]);
    var h = '<thead><tr><th scope="col">Anomaly</th>' + LV.map(function (l) { return '<th scope="col">' + l.name + '</th>'; }).join("") + '</tr></thead><tbody>';
    rows.forEach(function (a) {
      h += '<tr><th scope="row">' + a + '</th>';
      M[mState.r][a].forEach(function (c, i) {
        var on = a === mState.a && i === mState.l;
        h += '<td><button type="button" class="cell ' + c[0] + '" data-a="' + a + '" data-l="' + i + '" aria-pressed="' + on + '">' + LABEL[c[0]] + '</button></td>';
      });
      h += "</tr>";
    });
    $("#matrix").innerHTML = h + "</tbody>";
    var c = M[mState.r][mState.a][mState.l];
    $("#matrix-detail").innerHTML = '<b>' + RB[mState.r] + ' · ' + LV[mState.l].name + ' · ' + mState.a + ': ' + LABEL[c[0]].toLowerCase() + '</b><p style="margin-top:4px">' + esc(c[1]) + '</p>';
    $$("#matrix button.cell").forEach(function (b) {
      b.addEventListener("click", function () { mState.a = b.dataset.a; mState.l = +b.dataset.l; renderMatrix(); });
    });
  }
  /* ---------- Simulator (traces recorded on PostgreSQL 16.15) ---------- */
  var T = TRACES;
  var TABLE = {
    accounts: { title: "accounts", cols: ["id", "balance"], note: "Two accounts, 1000 each. Total must stay 2000." },
    orders: { title: "orders", cols: ["id", "amount"], note: "Orders above 100 are 'large'." },
    doctors: { title: "doctors", cols: ["name", "on_call"], note: "Rule: at least one doctor on call." }
  };
  function first(ev, tx, re) { return ev.filter(function (e) { return e.tx === tx && re.test(e.sql); }); }
  function hasErr(ev) { return ev.some(function (e) { return /^ERROR/.test(e.result) || e.kind === "rollback"; }); }
  function finalState(ev) { return ev[ev.length - 1].state; }
  var SCEN = [
    { id: "dirty", name: "Dirty read", table: "accounts",
      variants: [{ id: "dirty", name: "Default",
        story: "<span class='tx1'>T1</span> withdraws 100 but later rolls back. <span class='tx2'>T2</span> reads the balance while T1 is still open. Can T2 see 900?",
        verdict: function (ev, lv) {
          var r = first(ev, "T2", /^SELECT/)[0].result;
          if (r === "900") return ["bad", "Dirty read", "T2 saw 900, a value that was rolled back."];
          return ["ok", "Prevented", "T2 read 1000. PostgreSQL never exposes uncommitted changes" + (lv === "RU" ? ", even at Read Uncommitted, which it runs as Read Committed." : ".")];
        } }] },
    { id: "nonrep", name: "Non-repeatable read", table: "accounts",
      variants: [{ id: "nonrepeatable", name: "Default",
        story: "<span class='tx1'>T1</span> reads account 1 twice. Between the reads, <span class='tx2'>T2</span> changes it to 900 and commits.",
        verdict: function (ev) {
          var r = first(ev, "T1", /^SELECT/).map(function (e) { return e.result; });
          if (r[0] !== r[1]) return ["bad", "Non-repeatable read", "Inside one transaction T1 read " + r[0] + ", then " + r[1] + "."];
          return ["ok", "Prevented", "T1 read " + r[0] + " both times: it kept the snapshot from its first statement."];
        } }] },
    { id: "phantom", name: "Phantom read", table: "orders",
      variants: [{ id: "phantom", name: "Default",
        story: "<span class='tx1'>T1</span> counts large orders twice. In between, <span class='tx2'>T2</span> inserts a 500 order and commits.",
        verdict: function (ev) {
          var r = first(ev, "T1", /^SELECT/).map(function (e) { return e.result; });
          if (r[0] !== r[1]) return ["bad", "Phantom read", "The same query returned " + r[0] + " rows, then " + r[1] + "."];
          return ["ok", "Prevented", "Both counts returned " + r[0] + ". The new row is committed but invisible to T1's snapshot."];
        } }] },
    { id: "readskew", name: "Read skew", table: "accounts",
      variants: [{ id: "readskew", name: "Default",
        story: "<span class='tx2'>T2</span> transfers 100 from account 1 to account 2. <span class='tx1'>T1</span> is an audit that reads account 1 before the transfer and account 2 after it.",
        verdict: function (ev) {
          var r = first(ev, "T1", /^SELECT/).map(function (e) { return +e.result; });
          var sum = r[0] + r[1];
          if (sum !== 2000) return ["bad", "Read skew", "T1 saw a = " + r[0] + " and b = " + r[1] + ". Sum " + sum + ": the audit reports money created from nothing."];
          return ["ok", "Prevented", "T1 saw a = " + r[0] + " and b = " + r[1] + ", a consistent picture from before the transfer."];
        } }] },
    { id: "lost", name: "Lost update", table: "accounts",
      variants: [
        { id: "lostupdate", name: "Read, compute in app, write",
          story: "Both transactions read the balance (1000). <span class='tx1'>T1</span> writes 1000 + 100. <span class='tx2'>T2</span> writes 1000 − 50. The correct result is 1050.",
          verdict: function (ev) {
            if (hasErr(ev)) return ["abort", "Prevented by aborting T2", "T2 failed with 40001 after T1 committed. Balance is 1100; T2 must retry, re-read 1100 and write 1050."];
            var b = finalState(ev)[0][1];
            return b === 950 ? ["bad", "Lost update", "Final balance 950. T1's +100 deposit vanished; it should be 1050."] : ["ok", "Correct", "Final balance " + b + "."];
          } },
        { id: "lostupdate_atomic", name: "Atomic UPDATE",
          story: "Same deposit and withdrawal, but each is a single <code>UPDATE ... SET balance = balance ± n</code>. No value is carried through the application.",
          verdict: function (ev) {
            if (hasErr(ev)) return ["abort", "Prevented by aborting T2", "Even an atomic UPDATE fails with 40001 at this level when the row changed after T2's snapshot. Correct, but you need a retry loop."];
            return ["ok", "Correct", "Final balance " + finalState(ev)[0][1] + ". T2 waited for T1's row lock, then applied −50 to the new value."];
          } },
        { id: "lostupdate_lock", name: "SELECT … FOR UPDATE",
          story: "Both transactions read with <code>FOR UPDATE</code> before computing. <span class='tx1'>T1</span> takes the row lock first.",
          verdict: function (ev) {
            if (hasErr(ev)) return ["abort", "Prevented by aborting T2", "At this level the FOR UPDATE itself fails once T1 commits: the locked row changed after T2's snapshot. Retry the transaction."];
            return ["ok", "Correct", "T2 waited on the row lock, then read 1100 and wrote 1050."];
          } }
      ] },
    { id: "skew", name: "Write skew", table: "doctors",
      variants: [
        { id: "writeskew", name: "Plain SELECT",
          story: "Alice (<span class='tx1'>T1</span>) and Bob (<span class='tx2'>T2</span>) both ask to go off call. Each checks that 2 doctors are on call, then removes only themselves.",
          verdict: function (ev) {
            if (hasErr(ev)) return ["abort", "Prevented by aborting T2", "T2's COMMIT failed with 40001: SSI found the dependency cycle. Bob stays on call."];
            var on = finalState(ev).filter(function (r) { return r[1]; }).length;
            return on === 0 ? ["bad", "Write skew", "Both commits succeeded and nobody is on call, although each transaction alone kept the rule."] : ["ok", "Correct", on + " doctor on call."];
          } },
        { id: "writeskew_lock", name: "SELECT … FOR UPDATE",
          story: "Both transactions lock the on-call rows while checking. If only one doctor is left, the app refuses the request, so T2 commits without an update.",
          verdict: function (ev) {
            if (hasErr(ev)) return ["abort", "Prevented by aborting T2", "T2's FOR UPDATE failed with 40001 after T1 committed. On retry it will see only Bob on call."];
            return ["ok", "Correct", "T2 waited for T1, then got only Bob back. The app sees one doctor on call and keeps Bob on shift."];
          } }
      ] }
  ];
  var sim = { sc: "skew", v: "writeskew", lv: "RR", step: 0 };
  function curScen() { return SCEN.find(function (s) { return s.id === sim.sc; }); }
  function curVar() { return curScen().variants.find(function (v) { return v.id === sim.v; }); }
  function trace(vid, lv) { return T[vid][lv]; }
  function stateAt(tr, i) { return i === 0 ? tr.initial : tr.events[i - 1].state; }
  function resultHtml(e) {
    if (e.kind === "blocked") return '<span class="res wait">⏳ waiting for lock</span>';
    var cls = /^ERROR/.test(e.result) ? "err" : (e.kind === "rollback" ? "err" : "okr");
    var txt = e.kind === "rollback" ? "ROLLBACK (the transaction had failed)" : e.result;
    return '<span class="res ' + cls + '">' + (e.kind.indexOf("resumed") === 0 ? "↳ lock acquired: " : "→ ") + esc(txt) + '</span>';
  }
  function renderSim() {
    var sc = curScen(), v = curVar(), tr = trace(v.id, sim.lv), ev = tr.events;
    seg($("#sc-buttons"), SCEN, sim.sc, function (id) { sim.sc = id; sim.v = SCEN.find(function (s) { return s.id === id; }).variants[0].id; sim.step = 0; renderSim(); });
    $("#variant-row").hidden = sc.variants.length < 2;
    seg($("#var-buttons"), sc.variants, sim.v, function (id) { sim.v = id; sim.step = 0; renderSim(); });
    seg($("#lv-buttons"), LV, sim.lv, function (id) { sim.lv = id; sim.step = 0; renderSim(); });
    $("#story").innerHTML = v.story;

    var h = '<div class="lanes-head"><div></div><div class="h1">T1</div><div class="h2">T2</div></div>';
    ev.forEach(function (e, i) {
      var shown = i < sim.step, cur = i === sim.step - 1;
      var sql = (e.kind.indexOf("resumed") === 0 ? "" : esc(e.sql));
      var body = '<div class="op ' + (e.tx === "T1" ? "t1" : "t2") + (e.kind === "blocked" ? " blocked" : "") + '">' + (sql || '<span class="muted">' + esc(e.sql) + '</span>') + (shown ? resultHtml(e) : "") + '</div>';
      h += '<div class="lane-row' + (shown ? "" : " future") + (cur ? " current" : "") + '"><div class="n">' + (i + 1) + '</div>' +
        '<div class="slot">' + (e.tx === "T1" ? body : "") + '</div><div class="slot">' + (e.tx === "T2" ? body : "") + '</div></div>';
    });
    $("#lanes").innerHTML = h;

    var meta = TABLE[sc.table], now = stateAt(tr, sim.step), prev = stateAt(tr, Math.max(0, sim.step - 1));
    var d = '<h4>Committed data: ' + meta.title + '</h4><table><thead><tr>' + meta.cols.map(function (c) { return "<th>" + c + "</th>"; }).join("") + '</tr></thead><tbody>';
    now.forEach(function (row, r) {
      d += "<tr>" + row.map(function (val, c) {
        var changed = sim.step > 0 && (!prev[r] || prev[r][c] !== val);
        return '<td class="' + (changed ? "changed" : "") + '">' + esc(val) + "</td>";
      }).join("") + "</tr>";
    });
    d += '</tbody></table><div class="note">' + meta.note + ' Only committed rows are shown; each transaction may see a different version.</div>';
    $("#data").innerHTML = d;

    $("#count").textContent = "Step " + sim.step + " of " + ev.length;
    $("#b-back").disabled = sim.step === 0;
    $("#b-next").disabled = sim.step === ev.length;
    var vd = $("#verdict");
    if (sim.step < ev.length) {
      vd.className = "verdict v-pending";
      vd.innerHTML = "<b>Outcome</b>Step through to the end to see what happened. Predict it first.";
    } else {
      var r = v.verdict(ev, sim.lv);
      vd.className = "verdict v-" + r[0];
      vd.innerHTML = "<b>" + esc(r[1]) + "</b>" + r[2];
    }
    var g = "";
    LV.forEach(function (l) {
      var r = v.verdict(trace(v.id, l.id).events, l.id);
      var cls = r[0] === "bad" ? "g-bad" : r[0] === "ok" ? "g-ok" : "g-abort";
      var word = r[0] === "bad" ? "Anomaly" : r[0] === "ok" ? "Prevented" : "Aborts, retry";
      g += '<button type="button" data-lv="' + l.id + '" aria-pressed="' + (l.id === sim.lv) + '"><b>' + l.name + '</b><span class="' + cls + '">' + word + "</span></button>";
    });
    $("#glance").innerHTML = g;
    $$("#glance button").forEach(function (b) { b.addEventListener("click", function () { sim.lv = b.dataset.lv; sim.step = trace(curVar().id, sim.lv).events.length; renderSim(); }); });
  }
  var CARDS = [
    ["Dirty read", "Reading another transaction's uncommitted write. Impossible in PostgreSQL; possible in MySQL at Read Uncommitted."],
    ["Non-repeatable read", "The same row read twice in one transaction returns different values because someone committed in between."],
    ["Phantom read", "The same query condition returns a different set of rows because rows were inserted or deleted."],
    ["Lost update", "Two read-modify-write cycles on one value; the later write silently overwrites the earlier one."],
    ["Read skew", "Seeing some data from before and some from after another transaction's commit, so the parts don't add up."],
    ["Write skew", "Two transactions check the same condition, each writes a different row, and together they break the rule."],
    ["Snapshot isolation", "Each transaction reads from one consistent snapshot. Prevents lost update and read skew, but allows write skew. PostgreSQL's Repeatable Read."],
    ["First-updater-wins", "At PostgreSQL Repeatable Read, the second writer of a row changed after its snapshot fails with 40001."],
    ["SSI", "Serializable Snapshot Isolation: snapshots plus tracking of read/write dependencies; aborts one transaction when a cycle is possible."],
    ["Next-key lock", "InnoDB lock on an index record plus the gap before it. Blocks inserts into a scanned range to stop phantoms."],
    ["SQLSTATE 40001", "serialization_failure. Expected at Repeatable Read and Serializable. Retry the whole transaction, not the statement."],
    ["Serializable", "The outcome equals some one-at-a-time order of the committed transactions. Not the same as actually running one at a time."]
  ];
  var QUIZ = [
    { q: "In PostgreSQL, what do you get after SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED?",
      o: ["Dirty reads become possible", "Exactly Read Committed behavior", "An error: the level is not supported", "Repeatable Read behavior"], a: 1,
      e: "PostgreSQL accepts all four names but maps Read Uncommitted to Read Committed. Its MVCC design never exposes uncommitted row versions." },
    { q: "Two users book room 7 for 10:00. Name the anomaly.", tl: [{ tx: 1, t: "COUNT(room 7, 10:00) → 0" }, { tx: 2, t: "COUNT(room 7, 10:00) → 0" }, { tx: 1, t: "INSERT booking" }, { tx: 2, t: "INSERT booking" }, { tx: 1, t: "COMMIT", k: "c" }, { tx: 2, t: "COMMIT", k: "c", bad: 1 }],
      o: ["Lost update", "Write skew", "Dirty read", "Read skew"], a: 1,
      e: "Both checked the same condition and each wrote a different (new) row. It is write skew caused by a phantom. Locking existing rows cannot help, because there were none to lock." },
    { q: "Which anomaly can still happen at PostgreSQL Repeatable Read?",
      o: ["Phantom read", "Lost update", "Write skew", "Non-repeatable read"], a: 2,
      e: "Repeatable Read is snapshot isolation. It hides phantoms and aborts lost updates with 40001, but two transactions writing different rows never conflict, so write skew passes." },
    { q: "At PostgreSQL Read Committed, T2's UPDATE waits on T1's lock for the same row. T1 commits. What happens to T2?",
      o: ["It fails with SQLSTATE 40001", "It re-checks its WHERE clause against the new row version and applies the update", "It deadlocks", "It applies its update to the old version it originally saw"], a: 1,
      e: "Read Committed re-evaluates the row after the wait. That is why balance = balance + 100 is safe there, while a value computed in the application is not." },
    { q: "MySQL InnoDB at its default level. T1 and T2 both SELECT balance (1000), compute in the app, and UPDATE. What happens?",
      o: ["The second UPDATE fails with a serialization error", "The last writer wins silently and one update is lost", "Always a deadlock", "The second UPDATE is rejected because it saw 1000"], a: 1,
      e: "InnoDB Repeatable Read does not detect lost updates. UPDATE does a current read of the newest committed row and overwrites it. PostgreSQL would raise 40001 here." },
    { q: "After moving to SERIALIZABLE, your service logs SQLSTATE 40001 several times a minute. Best first response?",
      o: ["Go back to Read Committed", "Retry the whole transaction with backoff, then look for missing indexes and long transactions", "Retry only the statement that failed", "Increase deadlock_timeout"], a: 1,
      e: "40001 is expected under SSI. Retry the entire transaction. Sequential scans make predicate locks coarse and raise the failure rate, so indexes and shorter transactions help." },
    { q: "When does a PostgreSQL REPEATABLE READ transaction take its snapshot?",
      o: ["At BEGIN", "At its first statement after BEGIN", "At its first write", "At COMMIT"], a: 1,
      e: "The snapshot is taken by the first statement that is not a transaction-control command. Anything committed between BEGIN and that statement is visible." },
    { q: "Which change does NOT stop a lost update at PostgreSQL Read Committed?",
      o: ["UPDATE ... SET x = x + 1", "SELECT ... FOR UPDATE, then UPDATE", "A version column in the WHERE clause", "Putting the read and the write in one transaction"], a: 3,
      e: "A transaction alone is not enough at Read Committed: the simulator's Lost update scenario runs inside transactions and still ends at 950." },
    { q: "You must guarantee no overlapping bookings under heavy concurrency, without SERIALIZABLE. Best tool?",
      o: ["SELECT ... FOR UPDATE on existing bookings, then INSERT", "An exclusion constraint on (room_id, during)", "Repeatable Read", "A check against an application cache"], a: 1,
      e: "The constraint is checked for concurrent inserts too, so the second overlapping booking fails at any isolation level. FOR UPDATE locks only rows that exist." }
  ];
  var IQ = [
    { q: "List the standard isolation levels and what each one guarantees.",
      mid: "<p>Four levels. Read Uncommitted allows dirty reads. Read Committed shows only committed data, but a row can change between two reads. Repeatable Read keeps rows you have read stable, but the standard still allows phantoms. Serializable gives a result equal to running the transactions one at a time in some order.</p>",
      sen: "<ul><li>The standard defines levels by three phenomena only. Lost update, read skew and write skew come from Berenson et al., and engines differ on them.</li><li>PostgreSQL: Read Uncommitted is Read Committed; Repeatable Read is snapshot isolation, so no phantoms, lost updates fail with 40001, write skew passes; Serializable is SSI and needs a retry loop.</li><li>MySQL InnoDB defaults to Repeatable Read with next-key locks for locking reads, and does not detect lost updates.</li><li>I pick a level per transaction from the invariant I must protect, not per database.</li></ul>" },
    { q: "What is write skew, and how do you prevent it?",
      mid: "<p>Two transactions read the same data, each updates a different row based on it, and the combined result breaks a rule. Example: two on-call doctors both leave because each saw the other on call. Serializable prevents it.</p>",
      sen: "<p>Snapshot isolation allows it because the write sets do not overlap, so first-updater-wins never fires. The options below go from narrowest to widest.</p><ul><li>Lock the rows the decision depends on with <code>SELECT ... FOR UPDATE</code>. Only works if those rows exist; the booking variant (checking for absence) needs something else.</li><li>Materialize the conflict: a row per shift or room-slot that every transaction locks first.</li><li>A constraint, such as an exclusion constraint for overlapping time ranges.</li><li>SERIALIZABLE: SSI detects the read/write dependency cycle and aborts one transaction; costs retries and some false positives.</li></ul>" },
    { q: "Two requests update the same balance at the same time. How do you make sure neither update is lost?",
      mid: "<p>Use an atomic <code>UPDATE ... SET balance = balance + :delta</code>, or read with <code>SELECT ... FOR UPDATE</code> before computing the new value.</p>",
      sen: "<p>The bug is a read-modify-write across two statements. The fixes below are in order of preference.</p><ul><li>Atomic statement, safe at Read Committed.</li><li><code>FOR UPDATE</code> when logic between read and write is complex; lock in a consistent order to avoid deadlocks.</li><li>Optimistic version column when the read and write are far apart (forms, APIs with ETags).</li><li>Engine detail: PostgreSQL Repeatable Read raises 40001 for this, MySQL Repeatable Read silently loses the update.</li><li>For money I would also prefer an append-only ledger of entries over mutating a balance, and an idempotency key so client retries do not double-apply.</li></ul>" },
    { q: "Why does PostgreSQL default to Read Committed while MySQL defaults to Repeatable Read?",
      mid: "<p>PostgreSQL's Read Committed is cheap and never raises serialization errors. MySQL chose Repeatable Read as its default.</p>",
      sen: "<p>MySQL's default dates from statement-based binlog replication: replicas re-execute statements, and Repeatable Read with gap locks makes them produce the same rows. With row-based binlogs many teams switch to Read Committed to cut gap-lock waits and deadlocks. PostgreSQL's snapshots make Read Committed cheap, and stronger levels would surface 40001 errors that most application code does not retry.</p>" },
    { q: "You switched a service to SERIALIZABLE and the error rate went up. What is happening, and what do you do?",
      mid: "<p>These are serialization failures. The application needs to catch them and retry the transaction.</p>",
      sen: "<ul><li>SSI aborts transactions whose read/write dependencies could form a cycle; some aborts are false positives. That is the contract.</li><li>Retry the whole transaction with jittered backoff and a cap, and make side effects inside it idempotent, because a retry re-runs them.</li><li>Shorten transactions; check plans, because sequential scans take relation-level predicate locks and inflate conflicts.</li><li>Mark long reports <code>READ ONLY DEFERRABLE</code>.</li><li>Track the 40001 rate per endpoint, and keep SERIALIZABLE only on paths whose invariants need it.</li></ul>" }
  ];
  var WRONG = [
    ["Serializable means transactions run one at a time.", "It means the result equals some serial order. PostgreSQL runs them concurrently and aborts one when that promise is at risk."],
    ["Repeatable Read prevents everything except phantoms.", "That is the standard's wording, not engine behavior. PostgreSQL Repeatable Read stops phantoms but allows write skew; MySQL Repeatable Read allows lost updates."],
    ["Read Uncommitted is faster in PostgreSQL.", "It is the same code path as Read Committed. There is nothing to gain."],
    ["Just use Serializable everywhere.", "Without a retry loop it turns concurrency into user-facing errors. Name the invariant, pick the narrowest fix, and use Serializable with retries where invariants are complex."],
    ["SELECT FOR UPDATE prevents phantoms.", "It locks rows that exist. A concurrent insert of a new matching row is not blocked in PostgreSQL. Use a constraint or Serializable."],
    ["Wrapping the code in a transaction fixes the race.", "At Read Committed a transaction alone does not stop lost updates or write skew. Isolation level and locking decide that."],
    ["The snapshot is taken at BEGIN.", "In PostgreSQL it is taken at the first statement of the transaction."]
  ];

  const feedback = [["PostgreSQL never exposes another transaction's uncommitted row versions.",null,"PostgreSQL accepts the name and maps it to Read Committed.","Repeatable Read freezes the transaction snapshot; Read Uncommitted does not."],["Lost update overwrites the same value; these are distinct inserted rows.",null,"Both transactions read committed data, not uncommitted writes.","Read skew means seeing different portions of a committed change; here both write based on the same predicate."],["PostgreSQL Repeatable Read hides new rows with its snapshot.","A concurrent update to the same row aborts the second writer with 40001.",null,"Repeated reads see the same transaction snapshot."],["At Repeatable Read or Serializable the concurrent update may raise 40001; Read Committed rechecks the row.",null,"A one-way lock wait is not a deadlock; there must be a dependency cycle.","The old row version is not the version used after the wait."],["InnoDB Repeatable Read does not perform PostgreSQL's first-updater-wins check.",null,"A wait on one row does not necessarily create a cycle, and these plain reads do not hold shared row locks.","A plain snapshot read does not impose an optimistic version check on the later UPDATE."],["Lowering isolation can reintroduce the invariant violation; first handle expected serialization failures.",null,"The transaction may be aborted and its decisions need recomputing from a new snapshot.","deadlock_timeout controls deadlock detection timing; it does not prevent SSI serialization failures."],["BEGIN alone does not acquire the transaction snapshot.",null,"A preceding SELECT can establish the snapshot before any write.","The snapshot is needed to execute statements long before COMMIT."],["An atomic increment operates on the latest row under its update lock.","A locking read prevents a concurrent writer from changing the row before the update.","The version predicate detects a stale value when the update affects zero rows.",null],["Locking existing rows cannot protect an empty matching range in PostgreSQL.",null,"Snapshot isolation permits write skew across distinct inserted rows.","A cache check is not an atomic database constraint and can race."]];
  const QS = QUIZ.map((q, i) => ({
    id: "iso-q" + (i + 1), type: "single", diff: 3,
    stem: "<p>" + esc(q.q) + "</p>" + (q.tl ? '<div class="iso-quiz-timeline">' + timeline(q.tl, "Quiz timeline") + "</div>" : ""),
    options: q.o.map((o, j) => [esc(o), j === q.a ? esc(q.e) : esc(feedback[i][j])]),
    correct: [q.a], explain: "<p>" + esc(q.e) + "</p>"
  }));
  const MUST = [["Name all four isolation levels.","Explain the standard's dirty read, non-repeatable read and phantom guarantees.","Define serializability as equivalence to some serial order."],["Explain reads of a shared condition and writes to different rows.","Give the on-call doctors example.","Identify Serializable as a prevention mechanism."],["Use an atomic increment or lock the row before computing the new balance.","Explain why a read-modify-write race loses an update."],["Name PostgreSQL Read Committed and InnoDB Repeatable Read as defaults.","Explain the difference in their practical trade-offs."],["Identify serialization failures as expected under Serializable.","Retry the whole transaction, not just a failed statement."]];
  const OES = IQ.map((q, i) => ({
    id: "iso-oe" + (i + 1), code: ["C", "W", "D", "C", "D"][i],
    label: ["Comparison", "Why / mechanism", "Design / debugging", "Comparison", "Design / debugging"][i], diff: 3,
    prompt: q.q, model: '<p class="eyebrow">Middle answer</p>' + q.mid,
    must: MUST[i], nice: [],
    senior: [...q.sen.matchAll(/<(p|li)>([\s\S]*?)<\/\1>/g)].map(m => m[2]),
    flags: [], follow: []
  }));
  Course.lesson({ id: "m03-l02", cards: CARDS, questions: QS, openEnded: OES,
    setup() {
  ["#anoms", "#anoms-2", "#anoms-3"].forEach(function (id, i) {
    $(id).innerHTML = ANOMS.slice(i * 2, i * 2 + 2).map(function (a) {
    return '<div class="card anom"><h3>' + esc(a.name) + ' <small>' + a.code + '</small></h3><p class="def">' + esc(a.def) + '</p>' +
      timeline(a.steps, a.name + " timeline") + '<p class="hurt">' + a.hurt + '</p><p class="muted" style="font-size:.86rem">' + esc(a.where) + '</p></div>';
    }).join("");
  });


  $$("#rulebook button").forEach(function (b) {
    b.addEventListener("click", function () {
      mState.r = b.dataset.r;
      $$("#rulebook button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      renderMatrix();
    });
  });
  renderMatrix();


  $("#b-next").addEventListener("click", function () { sim.step++; renderSim(); });
  $("#b-back").addEventListener("click", function () { sim.step--; renderSim(); });
  $("#b-reset").addEventListener("click", function () { sim.step = 0; renderSim(); });
  $("#b-all").addEventListener("click", function () { sim.step = trace(curVar().id, sim.lv).events.length; renderSim(); });
  sim.step = 2; renderSim();


  $("#wrong").innerHTML = WRONG.map(function (w) {
    return '<div class="card wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + '</div></div>';
  }).join("");


    }
  });
})();
