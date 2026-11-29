/* Course catalogue: single source of truth for the hub and lesson navigation.
   status: "available" lessons have a file; everything else renders as "coming soon". */
window.COURSE = {
  title: "Databases for Backend Interviews",
  subtitle: "From storage internals to distributed design, up to Senior Backend level",
  parts: [
    {
      id: "I", title: "Foundations", blurb: "How one database stores and protects data, and how to pick a data model on purpose.",
      lessons: [
        { id: "I.1", title: "How a database stores and protects data", topics: "Pages, buffer pool, WAL, checkpoints, crash recovery", engines: ["PostgreSQL", "MySQL"], weight: "High",
          status: "available", href: "lessons/01-01-storage-and-wal.html", minutes: 70 },
        { id: "I.2", title: "B-tree vs LSM-tree storage engines", topics: "Read, write and space amplification; compaction", engines: ["PostgreSQL", "MySQL", "Cassandra"], weight: "High" },
        { id: "I.3", title: "Data modeling for backend systems", topics: "Normalization, keys, hierarchies, multi-tenancy", engines: ["PostgreSQL", "MySQL"], weight: "High" },
        { id: "I.4", title: "SQL vs NoSQL: choosing on purpose", topics: "ACID vs BASE, data models, schema-on-read", engines: ["All"], weight: "High" }
      ]
    },
    {
      id: "II", title: "Indexes and query performance", blurb: "Index structures, the planner, and a repeatable way to fix slow queries.",
      lessons: [
        { id: "II.1", title: "Index structures", topics: "B-tree, hash, GIN, GiST, BRIN; clustered vs secondary", engines: ["PostgreSQL", "MySQL"], weight: "Very high" },
        { id: "II.2", title: "Designing indexes", topics: "Composite order, covering, partial, expression indexes", engines: ["PostgreSQL", "MySQL"], weight: "Very high" },
        { id: "II.3", title: "How the planner chooses a plan", topics: "Statistics, EXPLAIN ANALYZE, join algorithms", engines: ["PostgreSQL", "MySQL"], weight: "Very high" },
        { id: "II.4", title: "Query performance troubleshooting playbook", topics: "N+1, keyset pagination, plan regressions", engines: ["PostgreSQL", "MySQL"], weight: "Very high" }
      ]
    },
    {
      id: "III", title: "Transactions and concurrency", blurb: "ACID with mechanisms, isolation levels, MVCC, locks and the races they prevent.",
      lessons: [
        { id: "III.1", title: "ACID, letter by letter", topics: "Which mechanism provides each guarantee", engines: ["PostgreSQL", "MySQL"], weight: "Very high" },
        { id: "III.2", title: "Isolation levels and anomalies", topics: "Six anomalies, four levels, real engine behavior", engines: ["PostgreSQL", "MySQL"], weight: "Very high",
          status: "available", href: "lessons/03-02-isolation-levels.html", minutes: 60 },
        { id: "III.3", title: "MVCC in PostgreSQL and InnoDB", topics: "Tuple versions, VACUUM, undo log, long transactions", engines: ["PostgreSQL", "MySQL"], weight: "Very high" },
        { id: "III.4", title: "Locks and deadlocks", topics: "Lock modes, SKIP LOCKED, gap locks, deadlock prevention", engines: ["PostgreSQL", "MySQL"], weight: "Very high" },
        { id: "III.5", title: "Concurrency bugs in application code", topics: "Overselling, upsert races, idempotency, retries", engines: ["PostgreSQL", "MySQL"], weight: "Very high" }
      ]
    },
    {
      id: "IV", title: "Running and scaling relational databases", blurb: "Tune, pool, replicate, partition, and only then shard. Plus migrations and recovery.",
      lessons: [
        { id: "IV.1", title: "Replication", topics: "Physical vs logical, lag, read-your-writes, failover", engines: ["PostgreSQL", "MySQL"], weight: "High" },
        { id: "IV.2", title: "Connections and pooling", topics: "Process model, PgBouncer modes, pool sizing", engines: ["PostgreSQL", "MySQL"], weight: "High" },
        { id: "IV.3", title: "Partitioning a large table", topics: "Range, list, hash; pruning; retention", engines: ["PostgreSQL", "MySQL"], weight: "High" },
        { id: "IV.4", title: "Sharding", topics: "Shard keys, hot shards, consistent hashing, resharding", engines: ["PostgreSQL", "MySQL"], weight: "High" },
        { id: "IV.5", title: "Zero-downtime schema migrations", topics: "Lock queues, expand-and-contract, backfills", engines: ["PostgreSQL", "MySQL"], weight: "High" },
        { id: "IV.6", title: "Backup, restore and disaster recovery", topics: "PITR, RPO and RTO, tested restores", engines: ["PostgreSQL", "MySQL"], weight: "Medium" },
        { id: "IV.7", title: "PostgreSQL vs MySQL: the comparison round", topics: "Storage, MVCC, replication, extensibility", engines: ["PostgreSQL", "MySQL"], weight: "High" }
      ]
    },
    {
      id: "V", title: "NoSQL engines", blurb: "Key-value, document, wide-column and search: architecture, modeling, durability, patterns.",
      groups: ["Redis", "MongoDB", "Cassandra", "Elasticsearch"],
      lessons: [
        { id: "V.1", group: "Redis", title: "Redis architecture and data structures", topics: "Event loop, encodings, big and hot keys", engines: ["Redis"], weight: "High" },
        { id: "V.2", group: "Redis", title: "Caching patterns", topics: "Cache-aside, eviction, stampedes, consistency", engines: ["Redis"], weight: "Very high" },
        { id: "V.3", group: "Redis", title: "Redis persistence, replication and cluster", topics: "RDB vs AOF, Sentinel, hash slots", engines: ["Redis"], weight: "High" },
        { id: "V.4", group: "Redis", title: "Atomicity and coordination patterns", topics: "MULTI/EXEC, Lua, locks, rate limiters, streams", engines: ["Redis"], weight: "High" },
        { id: "V.5", group: "MongoDB", title: "Document modeling", topics: "Embed vs reference, schema patterns, 16 MB limit", engines: ["MongoDB"], weight: "High" },
        { id: "V.6", group: "MongoDB", title: "MongoDB indexes and query execution", topics: "ESR rule, multikey, explain, aggregation cost", engines: ["MongoDB"], weight: "Medium" },
        { id: "V.7", group: "MongoDB", title: "Replica sets and consistency", topics: "Elections, oplog, write and read concern", engines: ["MongoDB"], weight: "High" },
        { id: "V.8", group: "MongoDB", title: "MongoDB sharding and transactions", topics: "Shard keys, balancer, scatter-gather", engines: ["MongoDB"], weight: "High" },
        { id: "V.9", group: "Cassandra", title: "Cassandra architecture", topics: "Ring, tokens, vnodes, gossip, coordinator", engines: ["Cassandra"], weight: "Medium" },
        { id: "V.10", group: "Cassandra", title: "Write and read paths", topics: "Commit log, memtable, SSTables, tombstones", engines: ["Cassandra"], weight: "Medium" },
        { id: "V.11", group: "Cassandra", title: "Tunable consistency", topics: "Quorums, repair, last-write-wins, LWT", engines: ["Cassandra"], weight: "High" },
        { id: "V.12", group: "Cassandra", title: "Query-first modeling and DynamoDB comparison", topics: "Partition design, time buckets, single-table design", engines: ["Cassandra", "DynamoDB"], weight: "High" },
        { id: "V.13", group: "Elasticsearch", title: "Search next to the primary database", topics: "Inverted index, shards, refresh, sync via CDC", engines: ["Elasticsearch"], weight: "Medium" }
      ]
    },
    {
      id: "VI", title: "Distributed data and system design", blurb: "Turn engine knowledge into Senior-level design arguments.",
      lessons: [
        { id: "VI.1", title: "CAP and PACELC without the clichés", topics: "Partitions, latency vs consistency, placing real engines", engines: ["All"], weight: "Very high" },
        { id: "VI.2", title: "Consistency models", topics: "Linearizable to eventual; session guarantees", engines: ["All"], weight: "Very high" },
        { id: "VI.3", title: "Consensus and leader election", topics: "Raft, split brain, fencing", engines: ["All"], weight: "High" },
        { id: "VI.4", title: "Distributed transactions and messaging", topics: "2PC, sagas, outbox, CDC, idempotency", engines: ["All"], weight: "Very high" },
        { id: "VI.5", title: "Choosing and combining databases", topics: "Decision framework, reference designs", engines: ["All"], weight: "Very high" }
      ]
    },
    {
      id: "VII", title: "Interview practice", blurb: "Rehearse the four formats a database topic takes in a real loop.",
      lessons: [
        { id: "VII.1", title: "Rapid-fire fundamentals round", topics: "60 timed questions, Middle and Senior answers", engines: ["All"], weight: "Practice" },
        { id: "VII.2", title: "Debugging scenarios", topics: "Latency spikes, lag, bloat, failovers", engines: ["All"], weight: "Practice" },
        { id: "VII.3", title: "Design capstones", topics: "Booking, ledger, chat, rate limiter, SaaS", engines: ["All"], weight: "Practice" },
        { id: "VII.4", title: "Production stories", topics: "STAR stories and follow-up drills", engines: ["All"], weight: "Practice" }
      ]
    }
  ]
};
