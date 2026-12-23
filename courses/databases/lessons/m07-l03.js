/* Lesson VII.3 (m07-l03): Design capstones.
 * Widgets: where an invariant lives (wl); the design room (dr): five problems, each in five steps (ask, size, decide, push back,
 * one-minute answer). Recorded results are from runs on 2026-12-23 (postgres:18.7, redis:8.12.2, cassandra:5.0.9), two runs each;
 * earlier lessons' numbers are named by lesson. The sizing step is computed in the browser from the inputs. Results are saved in this browser. */
(function () {
  const { $, escapeHTML, makeStore } = Course.util;
  const esc = (t) => escapeHTML(String(t)).replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const store = makeStore("m07-l03");
  const fmt = (n, d) => { d = d || 0; if (!isFinite(n)) return "&mdash;"; return Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 }); };
  const bytes = (b) => b >= 1e15 ? fmt(b / 1e15, 1) + " PB" : b >= 1e12 ? fmt(b / 1e12, 1) + " TB" : b >= 1e9 ? fmt(b / 1e9, 1) + " GB" : b >= 1e6 ? fmt(b / 1e6, 0) + " MB" : fmt(b / 1e3, 0) + " KB";

  /* ---------- where an invariant lives ---------- */
  const PLACES = ["Check in the application", "Lock a parent row first", "A constraint", "One atomic statement or script", "One owner (shard, region, partition)"];
  const WL = [
    { t: "No two confirmed bookings of a room overlap (PostgreSQL).", best: [2], ok: [1],
      why: "An exclusion constraint sees both concurrent inserts; insert with ON CONFLICT DO NOTHING so doomed inserts don't deadlock. Locking the room row also works and is the choice on MySQL or when a booking spans rooms. An application check let 12 overlapping pairs through in our runs." },
    { t: "A wallet balance never goes below zero.", best: [3], ok: [1, 2],
      why: "UPDATE … SET balance = balance - $a WHERE id = $1 AND balance >= $a decides and writes in one statement. A CHECK (balance >= 0) is a good safety net; locking the row and checking also works but takes two round trips." },
    { t: "A payment request is applied once, however often the client retries.", best: [2], ok: [],
      why: "A unique idempotency key inserted first, in the same transaction as the money. Checking the key in the application and recording it after commit still let 297 to 314 duplicates through." },
    { t: "An API key gets at most 100 requests a minute across 50 servers.", best: [3], ok: [],
      why: "One Redis script reads, decides and writes with nothing in between. GET, compare, then INCR let 110 to 124 through per window in V.4." },
    { t: "An email address is unique among active accounts.", best: [2], ok: [],
      why: "A partial unique index (WHERE deleted_at IS NULL) on lower(email), I.3. A SELECT-then-INSERT check races." },
    { t: "Each property's bookings are taken by one writer even with two data centres.", best: [4], ok: [],
      why: "Give each property a home region that owns its writes. Two writers can't both enforce a constraint without coordinating." },
    { t: "Messages in a chat channel are stored once even if the client retries the send.", best: [2, 3], ok: [],
      why: "A client-generated message id as part of the key: the retry writes the same row (an upsert in Cassandra, ON CONFLICT DO NOTHING in PostgreSQL)." },
    { t: "Inventory of a room type for a night never goes below zero.", best: [3], ok: [1],
      why: "A conditional UPDATE per night (left = left - 1 WHERE left > 0), III.5. Locking the inventory rows in night order also works." }
  ];
  let wlState = WL.map(() => null);
  function renderWl() {
    const box = $("#wlBox"); if (!box) return;
    box.innerHTML = WL.map((w, i) => {
      const s = wlState[i];
      let h = '<div class="wl-item"><p class="wl-t"><b>' + (i + 1) + ".</b> " + esc(w.t) + '</p><div class="wl-opts" role="group" aria-label="Where it lives, invariant ' + (i + 1) + '">';
      h += PLACES.map((p, j) => {
        let cls = "btn sm wl-opt";
        if (s !== null) cls += w.best.includes(j) ? " wl-best" : w.ok.includes(j) ? " wl-ok" : j === s ? " wl-bad" : "";
        return '<button type="button" class="' + cls + '" data-i="' + i + '" data-j="' + j + '" aria-pressed="' + (s === j) + '">' + esc(p) + "</button>";
      }).join("") + "</div>";
      if (s !== null) {
        const g = w.best.includes(s) ? "Strongest place." : w.ok.includes(s) ? "Works, with a cost." : "This one breaks under concurrency.";
        h += '<p class="wl-why"><b>' + g + "</b> " + esc(w.why) + "</p>";
      }
      return h + "</div>";
    }).join("");
    const done = wlState.filter(x => x !== null).length, best = wlState.filter((x, i) => x !== null && WL[i].best.includes(x)).length;
    $("#wlScore").textContent = done ? best + " of " + done + " in the strongest place" : "";
    box.querySelectorAll(".wl-opt").forEach(b => b.addEventListener("click", () => { wlState[Number(b.dataset.i)] = Number(b.dataset.j); renderWl(); const nb = box.querySelector('.wl-opt[data-i="' + b.dataset.i + '"][data-j="' + b.dataset.j + '"]'); if (nb) nb.focus(); }));
  }

  /* ---------- the design room ---------- */
  /* Each capstone: id, title, tab, prompt, invariant,
     ask: [text, matters, why] (pick the three that change the design most),
     size: inputs and calc(v) -> { rows: [[label, value]], verdict },
     decide: { q, metric (label for the bar), options: [{ t, grade: "best" | "ok" | "bad", bar (0..1 of the worst), val, res, why }] },
     push: [[follow-up, strong reply]], say: one-minute answer, board: schema. */
  const CAPS = [
    /* ---------- 1. booking ---------- */
    { id: "booking", tab: "Booking", title: "Hotel booking without double booking",
      prompt: "&ldquo;Design hotel room booking. A room must never be booked twice for the same night.&rdquo;",
      invariant: "No two confirmed bookings of the same room overlap.",
      ask: [
        ["Do guests book a specific room, or a room type?", true, "A specific room is an overlap rule on date ranges; a room type is a count per night. Different invariants, different enforcement."],
        ["Is there a hold while the guest pays, and how long?", true, "A hold must block the room too, and expire. It changes the status column and the constraint's WHERE clause."],
        ["Roughly how many bookings and searches a day?", true, "It decides that bookings fit one primary and searches go to a derived copy."],
        ["Which colours and fonts does the booking page use?", false, "Doesn't touch the data."],
        ["Which algorithm ranks hotels in search?", false, "A search-ranking question; park it."],
        ["Which payment provider do we use?", false, "The provider's name doesn't change the model; how the hold and the payment interact does (covered by the hold question)."]
      ],
      size: { inputs: [
          { id: "rooms", label: "Rooms", min: 10000, max: 5000000, step: 10000, v: 1000000 },
          { id: "bpd", label: "Bookings a day", min: 10000, max: 20000000, step: 10000, v: 2000000 },
          { id: "spb", label: "Searches per booking", min: 10, max: 2000, step: 10, v: 300 }],
        calc(v) {
          const avg = v.bpd / 86400, peak = avg * 5, year = v.bpd * 365 * 200, srch = peak * v.spb;
          const rows = [["Bookings a second, average and peak (5 times)", fmt(avg, 1) + " / " + fmt(peak, 0)],
            ["Booking rows a year, about 200 bytes each with indexes", bytes(year)],
            ["Availability searches a second at peak", fmt(srch, 0)],
            ["Bookings per room a day", fmt(v.bpd / v.rooms, 2)]];
          const verdict = (peak < 3000 ? "Bookings fit one PostgreSQL primary with plenty of room (VI.5: 13,000 to 26,000 simple writes a second on two cores). " : "At this peak, plan to shard bookings by property so each room's rule stays on one shard. ") +
            (srch > 20000 ? "Searches are " + fmt(srch / Math.max(peak, 1), 0) + " times the bookings: serve them from a derived availability index or cache that may lag, and re-check at booking." : "Searches could be served from replicas; a derived index is still the usual choice.");
          return { rows, verdict };
        } },
      decide: { q: "Sixteen clients book concurrently. What stops two overlapping bookings of one room?", metric: "1 hot room: seconds for 6,400 attempts (run 1)",
        options: [
          { t: "Check for an overlapping booking, then insert (Read Committed)", grade: "bad", val: "2.4 s", bar: 2.4 / 281,
            res: "12 and 12 overlapping pairs in two runs over 20 rooms; on the hot room 12 and 8 of its 13 and 10 bookings overlapped another.",
            why: "Both requests read &ldquo;free&rdquo; before either inserts. A plain SELECT blocks nothing." },
          { t: "The same check at Serializable, retrying 40001", grade: "ok", val: "2.3 s", bar: 2.3 / 281,
            res: "No overlaps, but over 20 rooms 7,553 and 7,597 retries for 6,400 attempts, 6.3 to 7.1 s instead of about 2.5, p99 169 to 182 ms.",
            why: "Correct, but predicate locks on the GiST index cover whole pages, so bookings of different rooms looked like conflicts. Every caller needs a retry loop." },
          { t: "SELECT … FOR UPDATE on the room row, then check and insert", grade: "ok", val: "2.2 s", bar: 2.2 / 281,
            res: "No overlaps; 3.1 to 3.5 s over 20 rooms, 2.2 to 4.2 s on the hot room, p99 9 to 22 ms.",
            why: "Correct and predictable: bookings of one room queue on its row. The choice on MySQL, or when a booking spans several rooms (lock them in id order)." },
          { t: "An exclusion constraint, plain INSERT, catch the violation", grade: "bad", val: "281 s", bar: 1,
            res: "No overlaps, fastest over 20 rooms (2.4 to 2.7 s); on the hot room 369 deadlocks and 281 s in run 1, and run 2 was stopped after 22 minutes with 1,096 deadlocks.",
            why: "The constraint is checked after the row is inserted; two doomed inserts find each other's row and wait for each other. Each deadlock costs a second to detect while the room's queue grows." },
          { t: "An exclusion constraint, INSERT … ON CONFLICT DO NOTHING", grade: "best", val: "2.9 s", bar: 2.9 / 281,
            res: "No overlaps, no deadlocks: 2.3 to 2.4 s over 20 rooms and 2.4 to 2.9 s on the hot room, p99 11 to 15 ms.",
            why: "The database enforces the rule, and speculative insertion backs out its own row before waiting, so contended inserts don't deadlock. No retry loop." },
          { t: "One row per room-night with PRIMARY KEY (room_id, night)", grade: "ok", val: "3.7 s", bar: 3.7 / 281,
            res: "No overlaps; 3.3 to 3.6 s over 20 rooms, 3.5 to 3.7 s on the hot room: a row per night costs more writes.",
            why: "A unique index does the meeting. Works on any engine, and suits per-night prices and inventory." }
        ] },
      push: [
        ["&ldquo;What if the guest double-clicks Book?&rdquo;", "The request carries an idempotency key with a unique constraint, so the second click returns the first booking instead of &ldquo;room taken&rdquo;. Without it the second attempt fails on the constraint, which is safe but confusing."],
        ["&ldquo;Search said the room was free, booking says it isn't.&rdquo;", "Expected: search reads a derived copy that may lag by seconds. The insert on the primary is the authority; the UI says &ldquo;just taken&rdquo; and offers the next room. Don't make search strongly consistent to avoid it; it's tens of thousands of reads a second."],
        ["&ldquo;We sell room types, not rooms.&rdquo;", "Then the rule is a count per night: an inventory row per (property, type, night), decremented with a conditional UPDATE … WHERE left > 0 for each night in one transaction, in night order. The physical room is assigned at check-in."]
      ],
      board: "room (id, property_id, room_type)\nbooking (id, room_id, stay daterange, status, guest_id,\n         request_key uuid UNIQUE, held_until timestamptz)\n  EXCLUDE USING gist (room_id WITH =, stay WITH &&)\n    WHERE (status <> 'cancelled')\n\nINSERT INTO booking (...) VALUES (...)\n  ON CONFLICT DO NOTHING RETURNING id;   -- no row: taken",
      say: "The invariant is no two confirmed bookings of a room overlap, and overlap is a range property, so I enforce it with a PostgreSQL exclusion constraint on room and stay, excluding cancelled rows. I insert with ON CONFLICT DO NOTHING: an application check let overlaps through in our runs, Serializable retried more than it booked, and a plain insert deadlocked badly on a popular room. Bookings are a few hundred a second, one primary; searches are tens of thousands and read a derived index that may lag, because the insert re-checks. Retries carry an idempotency key, holds expire, and I'd shard by property if I ever had to." },

    /* ---------- 2. ledger ---------- */
    { id: "ledger", tab: "Ledger", title: "A payments ledger",
      prompt: "&ldquo;Design the storage for a payments ledger.&rdquo;",
      invariant: "Money is neither created nor lost, a balance that must stay positive does, and each request is applied once.",
      ask: [
        ["Can a balance go negative (wallets vs merchant receivables)?", true, "Decides whether a debit needs a conditional check, and which accounts can skip locking."],
        ["Do payments leave our system (card networks, banks)?", true, "External calls can't be inside a database transaction: you need a pending state, the same key at the provider, and a reconciliation job."],
        ["What must an auditor be able to reconstruct?", true, "Decides append-only entries over updatable balances, and retention."],
        ["Which programming language is the service in?", false, "Doesn't change the model."],
        ["Should the receipt email be HTML or text?", false, "Out of scope for storage."],
        ["How many engineers are on the team?", false, "Matters for operations, not for the ledger's invariants; ask later if at all."]
      ],
      size: { inputs: [
          { id: "ppd", label: "Payments a day", min: 100000, max: 200000000, step: 100000, v: 20000000 },
          { id: "pk", label: "Peak to average", min: 2, max: 10, step: 1, v: 5 },
          { id: "top", label: "Biggest merchant's share of payments (%)", min: 0, max: 50, step: 1, v: 10 }],
        calc(v) {
          const avg = v.ppd / 86400, peak = avg * v.pk, hot = peak * v.top / 100, year = v.ppd * 365 * 400;
          const rows = [["Payments a second, average and peak", fmt(avg, 0) + " / " + fmt(peak, 0)],
            ["Ledger entries a second at peak (two per payment)", fmt(peak * 2, 0)],
            ["Storage a year, about 400 bytes per payment with indexes", bytes(year)],
            ["Payments into the biggest merchant a second at peak", fmt(hot, 0)]];
          let verdict = peak < 6000 ? "One primary carries the writes (VI.5: 6,400 to 7,200 four-statement transfers a second on two cores). " : "Past what VI.5 measured on two cores: a bigger primary, or partition the ledger by account. ";
          verdict += hot > 900 ? "The biggest merchant's balance row would be a queue (VI.5: one row took 900 to 1,500 payments a second): append its credits without locking it, or split it into sub-accounts." : "No single account is near the 900 to 1,500 a second that one balance row took in VI.5.";
          return { rows, verdict };
        } },
      decide: { q: "Clients time out after 40 ms and retry; 5% of replies are lost after commit. How do you write a transfer?", metric: "transfers applied twice (run 1)",
        options: [
          { t: "Read both balances, check in the app, write them back; no key", grade: "bad", val: "564", bar: 1,
            res: "564 and 521 duplicates, and 4,236.02 and 3,712.89 created out of 5,000.00; all 50 balances disagreed with their entries.",
            why: "A write-back of an app-computed balance loses concurrent debits, so money appears. And every retry moves money again." },
          { t: "Conditional debit, accounts in request order; no key", grade: "bad", val: "554", bar: 554 / 564,
            res: "Money conserved, 554 and 544 duplicates; 4 and 2 deadlocks made the run three times as long (15 s vs 5).",
            why: "A→B and B→A each hold one row and wait for the other. Lock accounts in id order." },
          { t: "Conditional debit, accounts locked in id order; no key", grade: "bad", val: "445", bar: 445 / 564,
            res: "Money conserved, no deadlocks, 445 and 454 duplicates.",
            why: "Correct arithmetic, but a retry is a new transfer." },
          { t: "… plus an idempotency key checked first, recorded after commit", grade: "bad", val: "297", bar: 297 / 564,
            res: "297 and 314 duplicates: every one a retry that arrived while the first attempt was still running.",
            why: "Catches retries of finished transfers, not concurrent ones: both attempts see &ldquo;no key&rdquo;." },
          { t: "… plus the key inserted first, in the same transaction, with the response stored", grade: "best", val: "0", bar: 0,
            res: "0 duplicates in both runs; 725 and 721 retries answered by replaying the stored response; money conserved.",
            why: "The second attempt waits on the key's unique index for the first to finish, then replays its answer." }
        ] },
      push: [
        ["&ldquo;Why keep entries if you have a balance column?&rdquo;", "The entries are the record; the balance is a cached sum. You can audit, rebuild and explain entries, and a nightly query checks each balance against them. In our naive run that query showed all 50 balances wrong."],
        ["&ldquo;A refund?&rdquo;", "A new transfer in the opposite direction with its own key, linked to the original. Entries are never updated or deleted, so the history stays true."],
        ["&ldquo;One merchant gets 5,000 payments a second.&rdquo;", "Its balance row would queue every payment (VI.5: 900 to 1,500 a second per row). Credits need no balance check, so append them without locking and compute the balance from a snapshot plus later entries, or spread the merchant over sub-accounts."]
      ],
      board: "account (id, currency, kind, balance bigint)\ntransfer (id, request_key uuid UNIQUE, src, dst, amount, at)\nentry (transfer_id, account_id, amount)  -- append-only\nidem (key uuid PRIMARY KEY, request_hash, response)\n\nBEGIN;\n INSERT INTO idem (key) VALUES ($k) ON CONFLICT DO NOTHING RETURNING key;\n -- none: SELECT response FROM idem WHERE key = $k; replay\n SELECT … FROM account WHERE id IN ($a, $b) ORDER BY id FOR UPDATE;\n UPDATE account SET balance = balance - $x WHERE id = $src AND balance >= $x;\n UPDATE account SET balance = balance + $x WHERE id = $dst;\n INSERT transfer, entries (-x, +x); UPDATE idem SET response = …;\nCOMMIT;",
      say: "Three invariants: money is conserved, wallet balances never go negative, and each request is applied once. Double-entry append-only entries are the record; a balance column is updated in the same transaction with a conditional debit, accounts locked in id order. The idempotency key goes in first, under a unique index, in the same transaction, with the response stored; in our runs that was the only design with zero duplicates, while a key recorded after commit still let about 300 through. Card charges happen outside the transaction with a pending state and the same key at the provider. A hot merchant gets append-only credits or sub-accounts. A nightly reconciliation checks balances against entries." },

    /* ---------- 3. chat ---------- */
    { id: "chat", tab: "Chat", title: "Chat message storage",
      prompt: "&ldquo;Design message storage for a chat app with millions of channels.&rdquo;",
      invariant: "Within a channel every reader sees the same order, and a retried send is stored once.",
      ask: [
        ["How big do channels get, and how uneven are they?", true, "Decides the bucket: a size that suits the busiest channels leaves quiet ones with empty buckets."],
        ["Which reads matter: newest page, scroll back, jump to a message, unread counts?", true, "Each access pattern gets its table or key (query-first modeling, V.12)."],
        ["Can messages be edited and deleted, and how long are they kept?", true, "Deletes write tombstones and retention decides TTL and compaction: both shape the partition."],
        ["Which emoji set do reactions use?", false, "Doesn't change storage."],
        ["How do push notifications reach phones?", false, "A separate delivery system; say so and keep the round on storage."],
        ["Is the client written in React?", false, "Irrelevant to the data layer."]
      ],
      size: { inputs: [
          { id: "dau", label: "Daily active users (millions)", min: 1, max: 500, step: 1, v: 50 },
          { id: "mpu", label: "Messages per user a day", min: 1, max: 200, step: 1, v: 40 },
          { id: "busy", label: "Busiest channel, messages a minute", min: 10, max: 20000, step: 10, v: 1000 }],
        calc(v) {
          const mpd = v.dau * 1e6 * v.mpu, avg = mpd / 86400, peak = avg * 3, year = mpd * 365 * 200;
          const busyDay = v.busy * 1440 * 200, mib = 100 * 1048576;
          const bucket = busyDay <= mib ? "a day" : busyDay / 24 <= mib ? "an hour" : busyDay / 1440 <= mib ? "a minute" : "per-message-count buckets (or a sub-shard)";
          const rows = [["Messages a second, average and peak (3 times)", fmt(avg, 0) + " / " + fmt(peak, 0)],
            ["Raw storage a year at 200 bytes, before replication", bytes(year)],
            ["Busiest channel per day", bytes(busyDay)],
            ["Largest time bucket that keeps it under 100 MiB", bucket]];
          const verdict = (peak < 5000 && year < 5e12 ? "PostgreSQL with an index on (channel_id, id) and monthly partitions is simpler and enough. " : "Past one primary on writes or storage: partition by channel and time bucket in a wide-column store (or shard PostgreSQL). ") +
            "With buckets of " + bucket + ", quiet channels need a bucket index so the newest page doesn't walk empty buckets.";
          return { rows, verdict };
        } },
      decide: { q: "Messages live in ((channel_id, day), message_id). How does &ldquo;last 50 messages&rdquo; find them for a channel that's been quiet for a while?", metric: "median ms, channel quiet for 90 days (run 1)",
        options: [
          { t: "Drop the bucket: partition by channel_id alone", grade: "bad", val: "unbounded", bar: 0,
            res: "Not run here; V.12 recorded what an unbounded partition does: slices stayed fast (2 to 4 ms) but count(*) timed out and reading a 10-million-row partition took 40.5 s, and one hot partition pinned its replica at the CPU cap.",
            why: "Busy channels grow without bound, and compaction, repair and streaming handle a partition in one piece." },
          { t: "Walk day buckets back from today until 50 are found", grade: "bad", val: "66 ms", bar: 1,
            res: "Active channel: 3 or 4 queries, 4 to 7 ms. Quiet 30 days: 33 queries, 25 to 28 ms. 90 days: 93 queries, 66 to 69 ms. A year: 368 queries, 249 to 259 ms.",
            why: "One query per empty bucket: quiet channels pay for their silence." },
          { t: "Keep a channel_buckets table (one row per non-empty bucket) and read it first", grade: "best", val: "3.4 ms", bar: 3.37 / 66.45,
            res: "4 queries and 3.4 to 5.1 ms median at every age from today to a year, p99 5 to 12 ms.",
            why: "One small extra upsert per message buys a read cost that doesn't depend on activity." },
          { t: "Use much bigger buckets (a year) so quiet channels have fewer", grade: "bad", val: "", bar: 0,
            res: "Not run here: a channel at 1,000 messages a minute writes about 290 MB a day, so a year's bucket is about 100 GB in one partition.",
            why: "Fixes the quiet channels by breaking the busy ones." }
        ] },
      push: [
        ["&ldquo;Why not PostgreSQL?&rdquo;", "At a few thousand messages a second and a few TB it's the better answer: one index range scan for the newest page, transactions for membership, partitions for retention. At 70,000 a second and 150 TB a year it no longer fits one primary."],
        ["&ldquo;Unread counts for 300 channels at login?&rdquo;", "Keep each user's last-read message id per channel; unread is the count of newer messages, capped at 99+ so it reads at most a page. The sidebar's totals come from a per-user summary updated asynchronously."],
        ["&ldquo;A moderator deletes a spammer's 50,000 messages.&rdquo;", "Deletes are tombstones that reads must step over until compaction (VII.2's queue partition failed past 100,000). Mark messages deleted instead, filter in the read path, and expire old buckets with a TTL."]
      ],
      board: "messages ((channel_id, bucket), message_id timeuuid DESC)\n  author_id, body, nonce, edited_at, deleted\nchannel_buckets ((channel_id), bucket DESC)\nread_state ((user_id), channel_id) -> last_read_id\nchannels_by_user ((user_id), channel_id)\n\nlast 50: SELECT bucket FROM channel_buckets WHERE channel_id = ? LIMIT 10;\n         then SELECT … FROM messages WHERE channel_id = ? AND bucket = ? LIMIT n",
      say: "At 70,000 messages a second at peak and 150 TB a year this is past one primary, so I'd partition by channel and a time bucket in Cassandra, with time-ordered message ids as the clustering key, newest first. The bucket keeps partitions bounded; I size it for the busiest channels, and add a small per-channel bucket index so quiet channels don't walk empty buckets: in our runs that took a 90-day-quiet channel from 93 queries and 66 ms to 4 queries and about 4 ms. Retried sends carry a client message id, so they overwrite rather than duplicate. Unread counts come from last-read ids, deletes are soft, retention is TTL with time-window compaction, and search is a derived index." },

    /* ---------- 4. rate limiter ---------- */
    { id: "limiter", tab: "Rate limiter", title: "A rate limiter for a public API",
      prompt: "&ldquo;Design a rate limiter for a public API that runs on 50 servers.&rdquo;",
      invariant: "No API key gets more than its limit in a window, within a stated tolerance.",
      ask: [
        ["What's the key: API key, user, IP, endpoint, or several?", true, "Decides the Redis key and how many keys are active."],
        ["Are bursts allowed, and how exact must the limit be?", true, "Chooses the algorithm: token bucket for bursts, sliding counter for a rolling window, sliding log only if exact."],
        ["What should happen when the limiter's store is down?", true, "Fail open or closed, and the timeout: an availability decision the interviewer wants you to make out loud."],
        ["Which HTTP status code is returned?", false, "429 with a retry header; a detail, not a design driver."],
        ["Which load balancer do we use?", false, "Doesn't change where the counters live."],
        ["Which logging library do the servers use?", false, "Irrelevant."]
      ],
      size: { inputs: [
          { id: "rps", label: "Requests a second at peak", min: 1000, max: 2000000, step: 1000, v: 200000 },
          { id: "keys", label: "Active keys in a window (thousands)", min: 1, max: 50000, step: 1, v: 1000 },
          { id: "lim", label: "Limit per key per window", min: 10, max: 128, step: 1, v: 100 }],
        calc(v) {
          const shards = Math.max(1, Math.ceil(v.rps / (65000 * 0.6)));
          const k = v.keys * 1000, logB = k * 3479 * v.lim / 96;
          const rows = [["Redis primaries for decisions (about 65,000 a second per core, kept at 60%)", fmt(shards, 0)],
            ["Token bucket memory (135 B per active key)", bytes(k * 135)],
            ["Sliding counter memory (90 B per key)", bytes(k * 90)],
            ["Sliding log memory (about 36 B per allowed request, measured at about 96 per key)", bytes(logB)]];
          const verdict = "A token bucket or sliding counter keeps a constant, small state per key; the sliding log grows with the limit, and above 128 entries a sorted set leaves its compact encoding. " + (shards > 1 ? "Spread keys over " + shards + " primaries with Redis Cluster; one key's state stays on one shard, so a decision is one script." : "One primary (plus a replica) carries it.");
          return { rows, verdict };
        } },
      decide: { q: "Which limiter do you put in front of 200,000 requests a second?", metric: "bytes per active key (recorded)",
        options: [
          { t: "GET the count, compare in the server, then INCR", grade: "bad", val: "races", bar: 0,
            res: "V.4 recorded 110 to 124 requests let through per window for a limit of 100.",
            why: "Read, decide, write: many servers read the same count." },
          { t: "Fixed window in a Lua script (INCR, set expiry on first)", grade: "ok", val: "82 B", bar: 82 / 3479,
            res: "109,421 to 111,037 decisions a second on one core, as fast as a plain INCR; 82 bytes per key.",
            why: "Cheapest, but allows up to twice the limit across a window boundary." },
          { t: "Token bucket in a Lua script, Redis clock", grade: "best", val: "135 B", bar: 135 / 3479,
            res: "69,478 to 75,233 decisions a second on one core, p99 1.0 to 1.3 ms; 135 bytes per key.",
            why: "Bursts up to capacity, then the rate; one round trip; constant memory." },
          { t: "Sliding log in a sorted set", grade: "ok", val: "3,479 B", bar: 1,
            res: "64,131 to 65,274 decisions a second; 3,478 to 3,479 bytes per key with about 96 requests in the window: about 3.5 GB for a million active keys.",
            why: "Exact, but memory and the trimming step grow with the limit. Use it for a few keys that need exact counts." },
          { t: "A counter per row in PostgreSQL", grade: "bad", val: "", bar: 0,
            res: "Not run here: 200,000 row updates a second on hot rows; III.5 measured one atomic counter at a few thousand updates a second.",
            why: "Durable, transactional state for data that's cheap to lose." }
        ] },
      push: [
        ["&ldquo;Redis goes down. What happens to the API?&rdquo;", "A short client timeout, then a local limiter of limit ÷ servers in each process: fail open, but bounded. For abusable endpoints such as login or SMS, fail closed instead. Say which and why."],
        ["&ldquo;Why not keep counters in each server's memory?&rdquo;", "With 50 servers each sees a fiftieth of a client's traffic; a local limit is either 50 times too generous or wrong for sticky clients. Local limits are the fallback, not the design."],
        ["&ldquo;What does a failover cost?&rdquo;", "Replication is asynchronous, so the new primary's counters are slightly behind: a client may exceed its limit briefly. Persistence stays off; the state is cheap to lose."]
      ],
      board: "key: rl:{api_key}  (one hash: tokens, ts)\nEVALSHA bucket 1 rl:{api_key} <capacity> <ms to refill>\n  now = TIME; tokens = min(cap, tokens + (now - ts) * cap / full)\n  if tokens >= 1: tokens -= 1; allow\n  HSET tokens, ts; PEXPIRE full\nRedis Cluster, 3 to 4 primaries + replicas, AOF/RDB off\nclient timeout 5 to 20 ms -> local limiter (limit / 50)",
      say: "Counters must be shared, because 50 servers each see a fraction of a client's traffic, and they're cheap to lose, so they go in Redis, not the database. Each decision is one Lua script on the shard that owns the client's key, so read-decide-write is atomic; the naive GET-then-INCR let up to 24% too many through in V.4. I'd use a token bucket: one core did about 70,000 decisions a second at 135 bytes per active key, against 3.5 KB for a sliding log. At 200,000 a second that's a cluster of three or four primaries. The script uses Redis's clock, the client has a short timeout and falls back to a local limiter, and a failover may allow a brief burst." },

    /* ---------- 5. multi-tenant SaaS ---------- */
    { id: "tenant", tab: "Multi-tenant", title: "The data layer of a multi-tenant SaaS product",
      prompt: "&ldquo;Design the data layer of a multi-tenant SaaS product: 10,000 tenants, a few of them very large.&rdquo;",
      invariant: "No tenant ever sees another tenant's data, and no tenant's load ruins another's latency.",
      ask: [
        ["How uneven are tenants: what share does the largest have?", true, "Tenant sizes usually follow a power law; the giants decide placement and whether some get their own database."],
        ["Do any tenants require their own database, region or encryption keys?", true, "Contracts and regulation force silos for some tenants regardless of size."],
        ["Must we restore, export or delete one tenant's data on its own?", true, "Easy with a database per tenant, a batched job with shared tables: it shapes the layout and the keys."],
        ["Which SSO providers do tenants log in with?", false, "Authentication, not the data layer."],
        ["What's the pricing model?", false, "May correlate with size, but the size question already covers it."],
        ["Which frontend framework is the admin panel in?", false, "Irrelevant."]
      ],
      size: { inputs: [
          { id: "n", label: "Tenants", min: 100, max: 50000, step: 100, v: 10000 },
          { id: "s", label: "Skew (Zipf exponent &times; 10)", min: 5, max: 15, step: 1, v: 10 },
          { id: "k", label: "Shards", min: 2, max: 64, step: 1, v: 8 }],
        calc(v) {
          const s = v.s / 10, n = v.n, k = v.k;
          let H = 0; const w = new Array(n); for (let i = 0; i < n; i++) { w[i] = Math.pow(i + 1, -s); H += w[i]; }
          let top10 = 0; for (let i = 0; i < Math.min(10, n); i++) top10 += w[i] / H;
          const hashLoad = new Array(k).fill(0), dirLoad = new Array(k).fill(0);
          for (let i = 0; i < n; i++) {           /* hash placement: a fixed integer hash of the tenant id */
            let x = (i + 1) * 2654435761 >>> 0; x ^= x >>> 16; x = Math.imul(x, 2246822507) >>> 0; x ^= x >>> 13;
            hashLoad[(x >>> 0) % k] += w[i] / H;
          }
          for (let i = 0; i < n; i++) {           /* directory placement: largest first onto the least-loaded shard */
            let m = 0; for (let j = 1; j < k; j++) if (dirLoad[j] < dirLoad[m]) m = j; dirLoad[m] += w[i] / H;
          }
          const avg = 1 / k, hashMax = Math.max.apply(null, hashLoad) / avg, dirMax = Math.max.apply(null, dirLoad) / avg, big = w[0] / H;
          const rows = [["Largest tenant's share of all load", fmt(big * 100, 1) + "%"],
            ["Top 10 tenants' share", fmt(top10 * 100, 1) + "%"],
            ["Busiest shard vs average, tenants placed by hash", fmt(hashMax, 2) + "&times;"],
            ["Busiest shard vs average, placed by a directory (largest first)", fmt(dirMax, 2) + "&times;"]];
          const verdict = (big > avg ? "The largest tenant alone is more than one shard's fair share (" + fmt(big / avg, 1) + "&times;): no placement fixes that; give it its own database or split it by a second key. " : "Every tenant fits within one shard's fair share. ") +
            "A directory can move tenants and balance shards; a hash can't move one without moving others.";
          return { rows, verdict };
        } },
      decide: { q: "The largest tenant (60% of all rows) runs four heavy reports at once on the shared PostgreSQL. What protects everyone else's latency?", metric: "small tenants' p99 ms at 1,500 requests a second (run 1)",
        options: [
          { t: "Nothing: shared tables, every tenant on equal terms", grade: "bad", val: "9.04", bar: 9.04 / 9.04,
            res: "Small tenants' p99 went from 1.15 to 1.17 ms with no reports to 9.04 to 10.26 ms (p50 about 0.5 to 0.7 ms); the big tenant finished 30 reports in 36 s in both runs.",
            why: "Four parallel reports used every core; a point lookup waits for a CPU." },
          { t: "Limit the big tenant's role: one connection, no parallel workers, a statement timeout", grade: "ok", val: "4.32", bar: 4.32 / 9.04,
            res: "Small tenants' p99 4.32 to 4.60 ms; the big tenant finished 18 reports in both runs instead of 30: its own work slowed down.",
            why: "Caps the damage at about one core, at the big tenant's expense. Good as a first step and for tenants that are big but not huge." },
          { t: "Move the big tenant to its own database (silo), small tenants stay pooled", grade: "best", val: "1.29", bar: 1.29 / 9.04,
            res: "Small tenants' p99 1.08 to 1.29 ms, the same as running alone; the big tenant finished 24 reports on its own single-core server.",
            why: "Isolation by hardware. A tenant directory makes the move a routing change instead of a re-hash." },
          { t: "Give every one of the 10,000 tenants its own schema", grade: "bad", val: "", bar: 0,
            res: "Not run here: I.3 measured 1,000 schemas of 10 tables at 60,000 relations and 430 to 450 MB; VI.5 measured a session touching 5,000 schemas at 79 MB of catalog cache and per-tenant queries at under half the shared table's rate.",
            why: "Schemas don't isolate CPU at all, and the catalog grows with tenants × tables." }
        ] },
      push: [
        ["&ldquo;How do you stop one tenant reading another's rows?&rdquo;", "tenant_id leads every primary key and index, foreign keys include tenant_id so rows can't point across tenants, and row-level security filters every query by the session's tenant as a safety net, with the application not connecting as the table owner (I.3)."],
        ["&ldquo;A tenant leaves and asks for all their data deleted.&rdquo;", "In a silo, drop the database. In shared tables, delete by tenant_id in batches, child tables first, and remember backups: either keep per-tenant encryption keys and destroy the key, or document when old backups expire."],
        ["&ldquo;Sharding by tenant: what about queries across tenants?&rdquo;", "Product queries stay inside one tenant, so one shard; cross-tenant analytics go to a warehouse fed by CDC, not to the shards. Citus does exactly this with tenant_id as the distribution column (IV.4)."]
      ],
      board: "tenant (id, plan, placement)          -- directory: pool shard or silo\norders (tenant_id, id, ...) PRIMARY KEY (tenant_id, id)\n  FOREIGN KEY (tenant_id, customer_id) REFERENCES customer (tenant_id, id)\nALTER TABLE orders ENABLE ROW LEVEL SECURITY;\nCREATE POLICY t ON orders USING (tenant_id = current_setting('app.tenant')::int);\nbig tenants: own database; small tenants: pooled shards\nper-tenant limits: role connection limit, statement_timeout, no parallelism",
      say: "Two invariants: no tenant sees another's data, and no tenant's load ruins another's latency. Small tenants share tables with tenant_id leading every key, composite foreign keys and row-level security as a net. Placement goes through a tenant directory, so a tenant that grows can move. Tenant sizes are skewed, so the largest ones get their own database: in our recording four reports from one big tenant took the others' p99 from about 1.2 to 9 or 10 ms; limiting its role halved that, and moving it out brought it back to about 1.2 ms. Schema per tenant doesn't scale to 10,000 and doesn't isolate CPU. Deletion, export and restore per tenant follow from the layout." }
  ];

  const STEPS = ["Ask", "Size", "Decide", "Push back", "One minute"];
  let cur = 0;
  const saved = store.get("dr", {});
  const state = CAPS.map(c => ({ step: 0, picks: [], askDone: false, vals: Object.fromEntries(c.size.inputs.map(i => [i.id, i.v])), opt: null, shown: {} }));
  function save(c, patch) { saved[c.id] = Object.assign({}, saved[c.id] || {}, patch); store.set("dr", saved); renderSum(); }

  function stepAsk(c, s) {
    let h = '<p class="dr-q">Pick the <b>three</b> questions that change the design most.</p><div class="dr-asks">';
    c.ask.forEach((a, i) => {
      const on = s.picks.includes(i);
      let cls = "dr-ask";
      if (s.askDone) cls += a[1] ? " dr-right" : on ? " dr-wrong" : "";
      h += '<label class="' + cls + '"><input type="checkbox" data-i="' + i + '"' + (on ? " checked" : "") + (s.askDone ? " disabled" : "") + "> <span>" + esc(a[0]) + "</span></label>";
      if (s.askDone) h += '<p class="dr-why">' + (a[1] ? "<b>Changes the design.</b> " : "<b>Doesn't.</b> ") + esc(a[2]) + "</p>";
    });
    h += "</div>";
    if (!s.askDone) h += '<button type="button" class="btn sm primary" id="drAskGo"' + (s.picks.length === 3 ? "" : " disabled") + ">Check my three</button>";
    else {
      const right = s.picks.filter(i => c.ask[i][1]).length;
      h += '<p class="dr-verdict ' + (right === 3 ? "dr-v-ok" : "dr-v-bad") + '"><b>' + right + " of 3.</b> " + (right === 3 ? "Those are the questions whose answers change the data model." : "The ones marked green change the data model; the others can be skipped or parked.") + ' The invariant to say next: <i>' + esc(c.invariant) + '</i></p><button type="button" class="btn sm" id="drAskAgain">Try again</button>';
    }
    return h;
  }
  function stepSize(c, s) {
    let h = '<p class="dr-q">Move the inputs; the estimate updates. The verdict compares it with what one node did in VI.5.</p><div class="controls dr-ctl">';
    c.size.inputs.forEach(i => {
      h += '<label class="ctl dr-in"><span>' + esc(i.label) + ' <b id="drv-' + i.id + '">' + fmt(s.vals[i.id]) + '</b></span><input type="range" min="' + i.min + '" max="' + i.max + '" step="' + i.step + '" value="' + s.vals[i.id] + '" data-id="' + i.id + '" aria-label="' + esc(i.label) + '"></label>';
    });
    h += '</div><div id="drSizeOut"></div>';
    return h;
  }
  function sizeOut(c, s) {
    const r = c.size.calc(s.vals);
    return '<table class="cmp dr-size"><tbody>' + r.rows.map(x => "<tr><td>" + esc(x[0]) + "</td><td><b>" + x[1] + "</b></td></tr>").join("") + '</tbody></table><p class="dr-verdict dr-v-info">' + r.verdict + "</p>";
  }
  function stepDecide(c, s) {
    const d = c.decide;
    let h = '<p class="dr-q">' + d.q + '</p><fieldset class="dr-opts"><legend>Your design</legend>';
    d.options.forEach((o, i) => {
      let cls = "dr-opt";
      if (s.opt !== null) cls += o.grade === "best" ? " dr-right" : i === s.opt ? (o.grade === "ok" ? " dr-okay" : " dr-wrong") : "";
      h += '<label class="' + cls + '"><input type="radio" name="drOpt" value="' + i + '"' + (s.opt === i ? " checked" : "") + "> <span>" + esc(o.t) + "</span></label>";
    });
    h += "</fieldset>";
    if (s.opt !== null) {
      const o = d.options[s.opt];
      const g = o.grade === "best" ? "Strong choice." : o.grade === "ok" ? "Correct, with a cost." : "This one fails.";
      h += '<div class="dr-verdict ' + (o.grade === "best" ? "dr-v-ok" : o.grade === "ok" ? "dr-v-mid" : "dr-v-bad") + '"><p><b>' + g + "</b> " + o.why + "</p><p>" + (/^Not run here[:;] ?/.test(o.res) ? "<b>Not recorded here.</b> " + o.res.replace(/^Not run here[:;] ?(.)/, (m, c) => c.toUpperCase()) : "<b>Recorded:</b> " + o.res) + "</p></div>";
      h += '<div class="dr-bars" role="img" aria-label="' + esc(d.metric) + ' for each option">' + '<p class="dr-bars-h">' + esc(d.metric) + "</p>" +
        d.options.map((x, i) => '<div class="dr-bar-row' + (i === s.opt ? " dr-mine" : "") + '"><span class="dr-bar-l">' + esc(x.t) + '</span><span class="dr-bar-track"><span class="dr-bar dr-g-' + x.grade + '" style="width:' + Math.max(x.val ? 1.5 : 0, Math.round(x.bar * 1000) / 10) + '%"></span></span><span class="dr-bar-v">' + esc(x.val || "not run") + "</span></div>").join("") + "</div>";
    }
    return h;
  }
  function stepPush(c, s) {
    let h = '<p class="dr-q">The interviewer pushes back. Answer out loud, then compare.</p><div class="dr-push">';
    c.push.forEach((p, i) => {
      h += '<div class="dr-pq"><p><b>' + p[0] + '</b></p><button type="button" class="btn sm" data-p="' + i + '" aria-expanded="' + !!s.shown[i] + '">' + (s.shown[i] ? "Hide" : "Show") + " a strong reply</button>" + (s.shown[i] ? '<div class="rf-ans rf-sen"><p>' + p[1] + "</p></div>" : "") + "</div>";
    });
    return h + "</div>";
  }
  function stepSay(c) {
    return '<p class="dr-q">The whiteboard, and the answer in about a minute.</p><pre class="tc-doc dr-board">' + esc(c.board) + '</pre><div class="rf-ans rf-mid"><p><b>One minute.</b> ' + c.say + "</p></div>";
  }
  function renderDr() {
    const c = CAPS[cur], s = state[cur], box = $("#drBox");
    let h = '<p class="dr-prompt">' + c.prompt + '</p><div class="seg dr-steps" role="group" aria-label="Steps">' +
      STEPS.map((t, i) => '<button type="button" data-s="' + i + '" aria-pressed="' + (s.step === i) + '">' + (i + 1) + " " + t + "</button>").join("") + '</div><div class="dr-body">';
    h += [stepAsk, stepSize, stepDecide, stepPush, stepSay][s.step](c, s) + "</div>";
    h += '<div class="dr-nav">' + (s.step > 0 ? '<button type="button" class="btn sm" id="drPrev">Back</button>' : "") + (s.step < 4 ? '<button type="button" class="btn sm" id="drNext">Next: ' + STEPS[s.step + 1] + "</button>" : "") + "</div>";
    box.innerHTML = h;
    box.querySelectorAll(".dr-steps button").forEach(b => b.addEventListener("click", () => { s.step = Number(b.dataset.s); renderDr(); focusStep(); }));
    const pv = $("#drPrev"); if (pv) pv.addEventListener("click", () => { s.step--; renderDr(); focusStep(); });
    const nx = $("#drNext"); if (nx) nx.addEventListener("click", () => { s.step++; renderDr(); focusStep(); });
    if (s.step === 0) {
      box.querySelectorAll(".dr-asks input").forEach(inp => inp.addEventListener("change", () => {
        const i = Number(inp.dataset.i);
        if (inp.checked) { if (s.picks.length >= 3) { inp.checked = false; $("#drLive").textContent = "Three already picked; untick one first."; return; } s.picks.push(i); }
        else s.picks = s.picks.filter(x => x !== i);
        const go = $("#drAskGo"); if (go) go.disabled = s.picks.length !== 3;
      }));
      const go = $("#drAskGo"); if (go) go.addEventListener("click", () => { s.askDone = true; const right = s.picks.filter(i => c.ask[i][1]).length; const prev = (saved[c.id] || {}).ask; if (prev === undefined || right > prev) save(c, { ask: right }); renderDr(); $("#drLive").textContent = right + " of 3 questions change the design."; });
      const ag = $("#drAskAgain"); if (ag) ag.addEventListener("click", () => { s.askDone = false; s.picks = []; renderDr(); });
    }
    if (s.step === 1) {
      const out = () => { $("#drSizeOut").innerHTML = sizeOut(c, s); };
      box.querySelectorAll(".dr-ctl input").forEach(inp => inp.addEventListener("input", () => { s.vals[inp.dataset.id] = Number(inp.value); $("#drv-" + inp.dataset.id).innerHTML = fmt(inp.value); out(); }));
      out();
    }
    if (s.step === 2) box.querySelectorAll("input[name=drOpt]").forEach(r => r.addEventListener("change", () => {
      s.opt = Number(r.value); const g = c.decide.options[s.opt].grade;
      const prev = (saved[c.id] || {}).decide; const rank = { bad: 0, ok: 1, best: 2 };
      if (!prev || rank[g] > rank[prev]) save(c, { decide: g });
      renderDr(); const nr = box.querySelector("input[name=drOpt][value='" + s.opt + "']"); if (nr) nr.focus();
      $("#drLive").textContent = g === "best" ? "Strong choice." : g === "ok" ? "Correct, with a cost." : "This option fails.";
    }));
    if (s.step === 3) box.querySelectorAll(".dr-pq button").forEach(b => b.addEventListener("click", () => { const i = Number(b.dataset.p); s.shown[i] = !s.shown[i]; if (s.shown[i]) save(c, { push: Math.max((saved[c.id] || {}).push || 0, Object.values(s.shown).filter(Boolean).length) }); renderDr(); const nb = box.querySelector('.dr-pq button[data-p="' + i + '"]'); if (nb) nb.focus(); }));
    if (s.step === 4) save(c, { seen: true });
  }
  function focusStep() { const b = document.querySelector('#drBox .dr-steps button[aria-pressed="true"]'); if (b) b.focus(); }
  function kpi(k, v, sub, cls) { return '<div class="kpi' + (cls ? " " + cls : "") + '"><span class="k">' + k + '</span><span class="v">' + v + "</span>" + (sub ? '<span class="s">' + sub + "</span>" : "") + "</div>"; }
  function renderSum() {
    const el = $("#drSum"); if (!el) return;
    el.innerHTML = CAPS.map(c => {
      const r = saved[c.id];
      if (!r) return kpi(esc(c.tab), "Not started", "", "");
      const parts = [];
      if (r.ask !== undefined) parts.push(r.ask + "/3 questions");
      if (r.decide) parts.push(r.decide === "best" ? "strong design" : r.decide === "ok" ? "correct design" : "design failed");
      const done = r.decide === "best" && r.ask === 3;
      return kpi(esc(c.tab), done ? "Done" : r.seen ? "Walked through" : "In progress", parts.join(", "), done ? "tc-ok" : "tc-warn");
    }).join("");
  }

  /* ---------- practice ---------- */
  const CARDS = [
    ["Invariant", "The rule that must never break (no overlapping bookings, money conserved, at most N a minute). Name it before the schema; every later choice is judged by it."],
    ["Where an invariant can live", "App check (races), lock on a parent row, constraint, one atomic statement or script, one owner. Strongest: the place both concurrent requests must pass through."],
    ["Exclusion constraint", "EXCLUDE USING gist (room_id WITH =, stay WITH &&): no two rows with equal room and overlapping ranges. Needs btree_gist for the equality part; can have a WHERE clause."],
    ["Why a plain EXCLUDE insert can deadlock", "PostgreSQL checks it after inserting the index entry; two concurrent conflicting inserts each wait for the other. Recorded: 369 deadlocks and 281 s on one hot room."],
    ["INSERT … ON CONFLICT DO NOTHING with EXCLUDE", "Speculative insertion: backs out its own entry before waiting, so contended inserts don't deadlock. Returns no row when the range is taken."],
    ["Serializable on a GiST check", "Predicate locks cover index pages, so unrelated rooms can conflict. Recorded: 7,553 to 7,597 retries for 6,400 attempts. Correct, but every caller must retry."],
    ["Room type vs room", "A specific room: overlap of ranges (EXCLUDE). A room type: a count per night (inventory row, conditional UPDATE … WHERE left > 0)."],
    ["Double-entry ledger", "Every transfer writes entries that sum to zero; a balance is the sum of its entries. Entries are append-only; a refund is a new reversing transfer."],
    ["Idempotency key, done right", "Inserted first, under a unique index, in the same transaction as the money, with the response stored. A concurrent retry waits, then replays. Recorded: 0 duplicates."],
    ["Idempotency key recorded after commit", "Catches retries of finished requests, not retries that overlap the first attempt. Recorded: 297 to 314 duplicates in 4,800 requests."],
    ["Lost update in a ledger", "Writing back a balance the app computed. Recorded: 4,236.02 and 3,712.89 created out of 5,000.00, and every balance disagreed with its entries."],
    ["Lock accounts in id order", "Transfers A→B and B→A otherwise deadlock. Recorded: 4 and 2 deadlocks tripled the run time (15 s vs 5 s)."],
    ["Hot account", "One balance row takes payments one commit at a time (VI.5: 900 to 1,500 a second). Append credits without locking it, or split it into sub-accounts."],
    ["Time bucket", "A coarse time column in the partition key, so no partition grows without bound. Size it for the busiest partitions."],
    ["Empty-bucket problem", "Quiet partitions with fine buckets: the newest page walks empty buckets. Recorded: 93 queries and 66 to 69 ms for a channel quiet for 90 days."],
    ["Bucket index", "A small table of non-empty buckets per channel, read first. Recorded: 4 queries and about 4 ms at any age."],
    ["Token bucket", "Tokens refill at the rate up to a capacity; a request takes one. Bursts up to capacity, then the rate. Recorded: about 70,000 decisions a second per Redis core, 135 B per key."],
    ["Sliding log cost", "One sorted-set entry per allowed request. Recorded: 3,478 B per key at about 96 entries; above 128 entries the set leaves its compact encoding."],
    ["Fail open, bounded", "If the limiter's store is down, fall back to a local limiter of limit ÷ servers. Fail closed for abusable endpoints."],
    ["Pool and silo", "Multi-tenant hybrid: small tenants share tables (tenant_id first in every key, RLS as a net); large or regulated tenants get their own database."]
  ];

  const QS = [
    { id: "first", type: "single", diff: 1, stem: "<p>The prompt is &lsquo;design hotel room booking so a room is never double-booked.&rsquo; What should you say first?</p>",
      options: [["The services you'd deploy and how they talk.", "Boxes and arrows before the problem: the interviewer still doesn't know whether you've seen the hard part."],
        ["The invariant (no two confirmed bookings of a room overlap) and the questions that change it (room or room type, holds, scale).", "Correct. Naming the invariant shows you found the point of the problem and frames everything after it."],
        ["That you'd use Cassandra for scale.", "A technology before requirements and numbers; a few hundred bookings a second fit one PostgreSQL primary."],
        ["The REST endpoints.", "Useful later, but they don't decide the data model."]], correct: [1],
      explain: "<p>Invariant first, then the questions whose answers change it, then numbers. The method diagram's first box.</p>" },
    { id: "race", type: "single", diff: 1, stem: "<p>A booking service runs <code>SELECT count(*) … WHERE room_id = $1 AND stay &amp;&amp; $2</code> and inserts if the count is 0, at Read Committed. What happens under concurrency?</p>",
      options: [["Two requests can both see 0 and both insert; we recorded 12 overlapping pairs in about 1,450 bookings over 20 rooms.", "Correct. And on one popular room, most of its bookings overlapped another."],
        ["Nothing goes wrong: the SELECT locks the rows it reads.", "A plain SELECT takes no lock that blocks another transaction's INSERT."],
        ["The second INSERT fails with a deadlock.", "Without a constraint there's nothing to conflict on."],
        ["Read Committed re-runs the SELECT at commit.", "It doesn't; each statement sees what was committed when it started."]], correct: [0],
      explain: "<p>Read, decide, write: the window between the check and the insert is where both requests decide on the same stale fact.</p>" },
    { id: "excl", type: "single", diff: 3, stem: "<p>With an exclusion constraint on <code>(room_id WITH =, stay WITH &amp;&amp;)</code>, sixteen clients hammer one room with plain INSERTs. We recorded hundreds of deadlocks. Why?</p>",
      options: [["The constraint is buggy.", "It never let an overlap through; it behaves as the source code describes."],
        ["GiST indexes take table locks on insert.", "GiST takes short page locks; the waits here were on the other transaction (Lock: transactionid)."],
        ["Read Committed doesn't support exclusion constraints.", "It does; the deadlocks don't depend on the isolation level."],
        ["PostgreSQL inserts the new entry, then checks for conflicts; two concurrent conflicting inserts find each other's uncommitted row and each waits for the other.", "Correct. execIndexing.c describes exactly this, and the speculative-insertion path (ON CONFLICT) avoids it."]], correct: [3],
      explain: "<p>Most attempts on a full room were doomed anyway, but they still inserted before checking and deadlocked with each other; each deadlock took deadlock_timeout (1 s) to detect. <code>INSERT … ON CONFLICT DO NOTHING</code> on the same constraint ran in 2.4 to 2.9 s with none.</p>" },
    { id: "idem", type: "single", diff: 2, stem: "<p>A payment API checks an idempotency key, moves the money, commits, and then records the key. A client times out after 40 ms and retries while the first attempt is still running. What happens?</p>",
      options: [["The retry finds the key and replays.", "The key is written only after the first attempt commits, so the retry doesn't see it yet."],
        ["The second attempt deadlocks.", "Nothing makes them wait for each other."],
        ["Both attempts see no key and both move the money; we recorded 297 and 314 duplicates in 4,800 requests.", "Correct. Retries of finished requests were caught; overlapping ones weren't."],
        ["The unique index on the key rejects the first attempt.", "The first attempt inserts the key last; the second one's insert fails, after its money already moved, unless both are in one transaction."]], correct: [2],
      explain: "<p>Insert the key first, in the same transaction, so the second attempt waits on the unique index and then replays the stored response: 0 duplicates in both runs.</p>" },
    { id: "money", type: "single", diff: 2, stem: "<p>Which ledger design can <i>create</i> money under concurrency?</p>",
      options: [["Reading the balance into the application, checking it, and writing the computed balance back.", "Correct. Concurrent debits overwrite each other while their credits stay: 3,712.89 to 4,236.02 created out of 5,000.00 in our runs."],
        ["Conditional debits with accounts locked in id order.", "Conservation held in both runs."],
        ["Inserting the idempotency key first.", "It prevents duplicates; it doesn't change the arithmetic."],
        ["Double-entry with append-only entries.", "Entries sum to zero per transfer by construction."]], correct: [0],
      explain: "<p>Let the database do the arithmetic (<code>balance = balance - $a WHERE balance &gt;= $a</code>), and verify with a reconciliation query: balances against entries.</p>" },
    { id: "bucket", type: "single", diff: 2, stem: "<p>Chat messages are stored as <code>((channel_id, day), message_id)</code>. Reading the last 50 messages of a channel that's been quiet for 90 days takes 93 queries. What's the best fix?</p>",
      options: [["Make the bucket a year.", "A busy channel's year-long partition would be tens of GB."],
        ["Add ALLOW FILTERING.", "That scans; it doesn't find buckets."],
        ["Add more nodes.", "Each empty-bucket query is cheap; it's the count that grows."],
        ["Keep a small per-channel table of non-empty buckets and read it first.", "Correct. Recorded: 4 queries and about 4 ms at any age."]], correct: [3],
      explain: "<p>Size buckets for the busiest channels, then stop quiet channels from paying for empty ones with a bucket index or a last-bucket pointer in the channel's metadata.</p>" },
    { id: "limit", type: "single", diff: 2, stem: "<p>Why is a token bucket usually preferred over a sliding log for a public API's per-key limit?</p>",
      options: [["The sliding log isn't atomic in Redis.", "In a Lua script both are atomic."],
        ["The sliding log allows twice the limit at window boundaries.", "That's the fixed window; the sliding log is exact."],
        ["The token bucket keeps constant state per key (135 B recorded) while the sliding log keeps an entry per allowed request (3,478 B at about 96).", "Correct. At a million active keys that's about 135 MB against 3.5 GB."],
        ["Token buckets don't need a clock.", "They do; read it with TIME inside the script so servers agree."]], correct: [2],
      explain: "<p>Throughput was similar (64,000 to 75,000 decisions a second per core); memory decides. Use the log only for a few keys that need exact counts.</p>" },
    { id: "failopen", type: "single", diff: 2, stem: "<p>The limiter's Redis is unreachable. What does a strong design do for an ordinary API endpoint?</p>",
      options: [["Wait until Redis answers.", "A client with no timeout turns a cache outage into an API outage."],
        ["Time out within a few milliseconds and fall back to a local limiter of the limit divided by the number of servers.", "Correct: fail open, but bounded."],
        ["Refuse every request.", "Fail closed suits abusable endpoints (login, SMS), not ordinary traffic."],
        ["Write counters to PostgreSQL until Redis is back.", "Moves the load to the database at the worst moment."]], correct: [1],
      explain: "<p>Make the choice out loud and per endpoint; that's the part interviewers grade.</p>" },
    { id: "skew", type: "numeric", diff: 2, stem: "<p>One merchant's balance row took 900 to 1,500 payments a second in VI.5. If a merchant receives 15% of 20,000 payments a second, how many payments a second hit its row?</p>", answer: 3000, tol: 0, unit: "payments a second",
      mistakes: { 300: "That's 1.5%, not 15%.", 30000: "That's 150%." },
      explain: "<p>0.15 &times; 20,000 = 3,000, two to three times what one row could take: append its credits without locking, or split it into sub-accounts.</p>" },
    { id: "order", type: "order", diff: 1, stem: "<p>Put the phases of a 45-minute design round in order.</p>",
      items: ["Requirements and the invariant", "Numbers compared with one node", "Access patterns and data model", "The hard part: options, prices, a choice", "Failure, scale and verification"],
      start: [2, 4, 0, 3, 1],
      explain: "<p>The method diagram. Most of the time goes to the model and the hard part.</p>" }
  ];

  const OES = [
    { id: "booking", code: "D", label: "Design / debugging", diff: 2, prompt: "Design hotel room booking so that a room is never booked twice for the same night.",
      model: "<p>Invariant: no two confirmed bookings of a room overlap. Ask: room or room type, holds, scale. Numbers: about 120 bookings a second at peak, tens of thousands of searches; one PostgreSQL primary for bookings, a derived availability index for search. Model: <code>booking (room_id, stay daterange, status, request_key UNIQUE)</code> with <code>EXCLUDE USING gist (room_id WITH =, stay WITH &amp;&amp;) WHERE (status &lt;&gt; 'cancelled')</code>, inserted with <code>ON CONFLICT DO NOTHING</code>. Price the alternatives: an app check races (12 overlapping pairs in our runs), Serializable retried more than it booked, locking the room row works (and is the MySQL answer), a plain insert deadlocked on a hot room. Then holds with expiry, idempotency keys, sharding by property, and a nightly overlap query as verification.</p>",
      must: ["States the invariant", "Enforces it in the database (constraint or lock), not an app check", "Separates booking writes from search reads"],
      nice: ["Holds that expire", "Idempotency key"], senior: ["Prices Serializable and the deadlock case", "Room-type inventory as a count per night"],
      flags: ["Check-then-insert in the application", "Distributed store before numbers"],
      follow: ["Guests book a room type. What changes?", "Two regions both take bookings. What changes?"] },
    { id: "ledger", code: "D", label: "Design / debugging", diff: 2, prompt: "Design the storage for a payments ledger, including retries from clients and one merchant that receives thousands of payments a second.",
      model: "<p>Three invariants: conservation, non-negative wallet balances, once-only application. Double-entry append-only entries; a balance column updated in the same transaction with a conditional debit; accounts locked in id order; the idempotency key inserted first under a unique index with the stored response. In our runs that was the only design with zero duplicates; writing the key after commit still let about 300 of 4,800 through, and writing back app-computed balances created money. The hot merchant: credits need no check, so append them without locking and read the balance from a snapshot plus later entries, or use sub-accounts (VI.5: one row took 900 to 1,500 a second). External charges: pending state, the same key at the provider, a reconciliation job. Verification: balances equal entries; entries sum to zero; duplicates per key are zero.</p>",
      must: ["Double-entry, append-only", "Idempotency key in the same transaction, inserted first", "Conditional debit or equivalent"],
      nice: ["Integer minor units, currency per account", "Lock order"], senior: ["Hot account design", "Card network outside the transaction with reconciliation"],
      flags: ["Floats for money", "Exactly-once delivery as a claim"],
      follow: ["How do you issue a refund?", "Would you shard it? By what?"] },
    { id: "chat", code: "D", label: "Design / debugging", diff: 2, prompt: "Design message storage for a chat app with 50 million daily users.",
      model: "<p>About 2 billion messages a day, 70,000 a second at peak, 150 TB a year before replication: partition from the start. Cassandra with <code>PRIMARY KEY ((channel_id, bucket), message_id)</code>, time-ordered ids, newest first; buckets sized for the busiest channels; a per-channel bucket index so quiet channels don't walk empty buckets (recorded: 93 queries and 66 ms down to 4 queries and 4 ms for a channel quiet 90 days). A client message id makes retried sends idempotent. Unread counts from last-read ids, capped; soft deletes to avoid tombstone-heavy partitions; TTL and time-window compaction for retention; search as a derived index. Say when PostgreSQL would be the better answer.</p>",
      must: ["Partition key includes a time bucket", "Clustering order serves the newest page", "Sizing that justifies the store"],
      nice: ["Bucket index", "Idempotent sends"], senior: ["Hot channels and tombstones", "When PostgreSQL is enough"],
      flags: ["Partition by channel alone", "Secondary index or ALLOW FILTERING for the main read"],
      follow: ["How do you show unread counts for 300 channels?", "A moderator deletes 50,000 messages. What happens?"] },
    { id: "limiter", code: "D", label: "Design / debugging", diff: 2, prompt: "Design a rate limiter for a public API running on 50 servers, 200,000 requests a second at peak.",
      model: "<p>Counters must be shared and are cheap to lose: Redis, not the database, not process memory. One Lua script per decision on the shard that owns the key, so read-decide-write is atomic (the naive version let 10 to 24% too many through in V.4). A token bucket: about 70,000 decisions a second per core and 135 bytes per active key in our runs, against 3.5 KB for a sliding log; three or four cluster primaries with replicas. Redis's own clock via TIME. A client timeout of a few milliseconds with a bounded local fallback; fail closed for abusable endpoints. Failover may allow a brief burst; persistence off.</p>",
      must: ["Shared store with atomic decision", "An algorithm chosen with its trade-off", "What happens when the store is down"],
      nice: ["Memory per key", "Clock source"], senior: ["Cluster sizing from measured throughput", "Fail open vs closed per endpoint"],
      flags: ["GET then INCR", "Per-server counters as the design"],
      follow: ["Two regions?", "One client is sending 50% of all traffic. What happens?"] },
    { id: "tenant", code: "D", label: "Design / debugging", diff: 3, prompt: "Design the data layer for a multi-tenant SaaS product with 10,000 tenants, a few of them very large.",
      model: "<p>Two invariants: no tenant ever sees another's data, and no tenant's load ruins another's latency. Pool small tenants in shared tables with tenant_id leading every key and composite foreign keys, row-level security as a safety net with the app not connecting as owner (I.3, VI.5); give the largest or regulated tenants their own database (silo), placed through a tenant directory rather than a fixed hash so tenants can move. Sharding by tenant keeps every query on one shard, but a power-law tenant distribution leaves the shard with the biggest tenant hot. Noisy neighbours: limit a tenant's concurrency and parallelism per role or in the pool, and move it out when that isn't enough, as our recording shows. Migrations, backups and deletion per tenant follow from the layout.</p>",
      must: ["Data isolation enforced in keys and a safety net", "Pool vs silo with a reason", "Noisy-neighbour control"],
      nice: ["Tenant directory for placement"], senior: ["Skew with hash placement", "Per-tenant restore and deletion"],
      flags: ["Schema per tenant for 10,000 tenants without costs", "Only application filters for isolation"],
      follow: ["A tenant asks for all their data deleted. How?", "Cross-tenant analytics?"] }
  ];

  const WRONG = [
    ["We'll check availability, then insert.", "An application check races: 12 overlapping pairs in about 1,450 bookings, and most bookings of a popular room overlapped. Enforce it where both requests meet."],
    ["Just use Serializable everywhere.", "It's correct, but our GiST-backed booking check retried 7,553 times for 6,400 attempts. Every caller needs a retry loop, and the cost depends on the plan."],
    ["An exclusion constraint is all you need.", "It never let an overlap through, but plain inserts on a hot room deadlocked hundreds of times. Insert with ON CONFLICT DO NOTHING."],
    ["Store the balance and update it.", "Without entries you can't audit or rebuild it, and writing back app-computed balances created money in our runs."],
    ["Payments are exactly once.", "Delivery is at least once; an idempotency key inserted first in the same transaction makes the effect once."],
    ["Record the idempotency key after the payment succeeds.", "Retries that overlap the first attempt both pass: 297 to 314 duplicates in 4,800 requests."],
    ["Use floats for amounts.", "0.10 isn't representable in binary floating point; store integer minor units and a currency."],
    ["Partition chat messages by channel.", "Busy channels grow without bound and turn into hot, unrepairable partitions. Add a time bucket, and a bucket index for quiet channels."],
    ["Use Cassandra for chat because it scales.", "Say the numbers first: at a few thousand messages a second, PostgreSQL is simpler and enough."],
    ["Rate-limit in each server's memory.", "With 50 servers each sees a fraction of a client's traffic. Shared counters, local limits only as a fallback."],
    ["A sliding log is the most accurate, so use it.", "Accurate and 3.5 KB per active key at a limit of 100, against 135 B for a token bucket. Accuracy you don't need costs gigabytes."],
    ["If Redis is down, block everything.", "That turns a cache outage into an API outage. Fail open with a bounded local limiter, closed only where abuse is costly."],
    ["Give every tenant its own schema.", "At thousands of tenants that's tens of thousands of relations, N-times migrations and growing per-connection catalog caches (VI.5)."],
    ["Hash tenants across shards and you're done.", "Tenant sizes follow a power law; the shard with the biggest tenant is hot, and a hash can't move it. Use a directory and silo the giants."]
  ];

  Course.lesson({
    id: "m07-l03",
    setup() {
      const seg = $("#drPick"), btns = Array.from(seg.querySelectorAll("button"));
      const set = (v) => btns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(v))));
      btns.forEach(b => b.addEventListener("click", () => { cur = Number(b.dataset.v); set(cur); renderDr(); }));
      set(0); renderDr(); renderSum(); renderWl();
      $("#wrong").innerHTML = WRONG.map(w => '<div class="wrong-item"><div class="say">' + esc(w[0]) + '</div><div class="wrong-reason">' + esc(w[1]) + "</div></div>").join("");
    },
    cards: CARDS, questions: QS, openEnded: OES
  });
})();
