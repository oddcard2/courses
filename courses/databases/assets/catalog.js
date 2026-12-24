/* Databases for Backend Interviews — course catalog (catalog.js)
 * The single list of modules and lessons for the shared engine (shared/engine/course.js).
 * Modules 1–7 are Parts I–VII of PLAN.md; lesson ids are m<module>-l<lesson>, so III.2 is m03-l02.
 * To publish a lesson: add lessons/<id>.html and lessons/<id>.js, add its id to `ready`, bump `version`.
 * hours: planning estimate of about 1 hour per lesson (the two published lessons take 60–70 min).
 * pri: from each part's interview weight in the plan doc (Very high → core, High → important, Practice → practice).
 */
window.COURSE = {
  version: "46",
  title: "Databases for Backend Interviews",
  storeKey: "dbcourse",
  markComplete: true,
  home: {
    eyebrow: "Interview prep course · 7 parts · 42 lessons",
    lede: "From storage internals to distributed design, up to Senior Backend level. Every lesson has an interview hook, theory with diagrams, an under-the-hood lab you can run in Docker, production trade-offs, an interview drill and the common wrong answers."
  },
  priorities: [
    { id: "core", label: "Core", note: "very high weight in Senior loops" },
    { id: "important", label: "Important", note: "high weight" },
    { id: "practice", label: "Practice", note: "rehearse the interview formats" }
  ],
  modules: [
    { n: 1, title: "Foundations", era: "PostgreSQL · MySQL", pri: "important", hours: 4, lessons: [
      "How a database stores and protects data", "B-tree vs LSM-tree storage engines",
      "Data modeling for backend systems", "SQL vs NoSQL: choosing on purpose"] },
    { n: 2, title: "Indexes and query performance", era: "PostgreSQL · MySQL", pri: "core", hours: 4, lessons: [
      "Index structures", "Designing indexes", "How the planner chooses a plan",
      "Query performance troubleshooting playbook"] },
    { n: 3, title: "Transactions and concurrency", era: "PostgreSQL · MySQL", pri: "core", hours: 5, lessons: [
      "ACID, letter by letter", "Isolation levels and anomalies", "MVCC in PostgreSQL and InnoDB",
      "Locks and deadlocks", "Concurrency bugs in application code"] },
    { n: 4, title: "Running and scaling relational databases", era: "PostgreSQL · MySQL", pri: "important", hours: 7, lessons: [
      "Replication", "Connections and pooling", "Partitioning a large table", "Sharding",
      "Zero-downtime schema migrations", "Backup, restore and disaster recovery",
      "PostgreSQL vs MySQL: the comparison round"] },
    { n: 5, title: "NoSQL engines", era: "Redis · MongoDB · Cassandra · Elasticsearch", pri: "important", hours: 13, lessons: [
      "Redis architecture and data structures", "Caching patterns", "Redis persistence, replication and cluster",
      "Atomicity and coordination patterns", "Document modeling", "MongoDB indexes and query execution",
      "Replica sets and consistency", "MongoDB sharding and transactions", "Cassandra architecture",
      "Write and read paths", "Tunable consistency", "Query-first modeling and DynamoDB comparison",
      "Search next to the primary database"] },
    { n: 6, title: "Distributed data and system design", era: "All engines", pri: "core", hours: 5, lessons: [
      "CAP and PACELC without the clichés", "Consistency models", "Consensus and leader election",
      "Distributed transactions and messaging", "Choosing and combining databases"] },
    { n: 7, title: "Interview practice", era: "All engines", pri: "practice", hours: 4, lessons: [
      "Rapid-fire fundamentals round", "Debugging scenarios", "Design capstones", "Production stories"] }
  ],
  /* Published lessons. q = multiple-choice questions, min = study time.
     href: the lesson is still its old self-contained page (until T-007 / T-008 convert it). */
  ready: {
    "m01-l01": { q: 10, min: 70 },
    "m01-l02": { q: 10, min: 65 },
    "m01-l03": { q: 10, min: 70 },
    "m01-l04": { q: 10, min: 70 },
    "m02-l01": { q: 10, min: 75 },
    "m02-l02": { q: 10, min: 75 },
    "m02-l03": { q: 10, min: 75 },
    "m02-l04": { q: 10, min: 75 },
    "m03-l01": { q: 10, min: 70 },
    "m03-l02": { q: 9, min: 60 },
    "m03-l03": { q: 10, min: 75 },
    "m03-l04": { q: 10, min: 75 },
    "m03-l05": { q: 10, min: 75 },
    "m04-l01": { q: 10, min: 75 },
    "m04-l02": { q: 10, min: 75 },
    "m04-l03": { q: 10, min: 75 },
    "m04-l04": { q: 10, min: 80 },
    "m04-l05": { q: 10, min: 75 },
    "m04-l06": { q: 10, min: 80 },
    "m04-l07": { q: 10, min: 75 },
    "m05-l01": { q: 10, min: 75 },
    "m05-l02": { q: 10, min: 80 },
    "m05-l03": { q: 10, min: 85 },
    "m05-l04": { q: 10, min: 85 },
    "m05-l05": { q: 10, min: 80 },
    "m05-l06": { q: 10, min: 85 },
    "m05-l07": { q: 10, min: 85 },
    "m05-l08": { q: 10, min: 85 },
    "m05-l09": { q: 10, min: 80 },
    "m05-l10": { q: 10, min: 85 },
    "m05-l11": { q: 10, min: 85 },
    "m05-l12": { q: 10, min: 85 },
    "m05-l13": { q: 10, min: 90 },
    "m06-l01": { q: 10, min: 85 },
    "m06-l02": { q: 10, min: 85 },
    "m06-l03": { q: 10, min: 85 },
    "m06-l04": { q: 10, min: 90 },
    "m06-l05": { q: 10, min: 90 },
    "m07-l01": { q: 10, min: 90 },
    "m07-l02": { q: 10, min: 90 },
    "m07-l03": { q: 10, min: 100 },
    "m07-l04": { q: 10, min: 80 }
  }
};
