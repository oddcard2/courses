lessons[3].guide = {
  intro: "Which facts about the past can replace a second scan?",
  sections: [
    {
      title:"Two scans of the same badge",
      text:[
        "A gate reports up to 100,000 badge IDs, one at a time. IDs are small integers, written here as letters. Count pairs of scans with the same ID at distinct positions i &lt; j. A scan may belong to several pairs. For <b>A B A A</b>, list the index pairs from zero. Give a boundary test and propose two approaches before checking."
      ],
      ask:"Would your answer change if we permuted the stream? What if the gate printed a running total after every scan?",
      answer:"A permutation preserves each badge’s number of copies and hence the final count. The order matters for intermediate answers. AA starts with one pair after two scans, AB with none. Empty input and a lone scan both give zero. We could compare each arrival with every earlier scan, or sort the complete log and process runs. Sorting first delays the first report.",
      after:"Tell the interviewer which contract you are solving. Start with the running version. Keep your simplest working approach as a reference for tests."
    },
    {
      title:"Turn the inner loop into a question",
      text:[
        "Fix the later scan j and try every earlier i. There are 0 + 1 + … + (n − 1) comparisons. Adding this sequence to its reverse gives n copies of n − 1. Divide by two. Even when every ID differs, n = 100,000 means <b>4,999,950,000 comparisons</b>. The indexed version takes Θ(n²) time and constant extra space. A live stream would have to retain all prior IDs.",
        "Read just the inner loop aloud. For every arrival x, it asks “how many earlier scans equal x?” We could keep a list of distinct IDs with a tally beside each one, but finding the right row can still take a full scan. Could we go straight to that row?"
      ],
      code:`def reference(labels):
    total = 0
    for j, x in enumerate(labels):
        for i in range(j):
            if labels[i] == x:
                total += 1
    return total`,
      compare:"The range stops just before j. That excludes both self-matches and the reversed copy of a pair.",
      ask:"A set offers a quick test for a repeat. Add one on every hit. Find the shortest stream where that sounds reasonable and fails. Can the algorithm recover from the set and the running total together?",
      answer:"One or two scans work. AAA adds 0, 1, 1 by this rule, but the final A has two partners. Even an exact total cannot rescue the set. AAB and ABB have the same length, set {A, B} and total 1. Append A to both. The answers must increase by 2 and 1 respectively.",
      after:"When stuck, manufacture two histories your proposed state makes indistinguishable. Append the same event. If the required answers split, name the lost fact. Try saving just the latest position per ID on AABBA and ABBBA, then append B.",
      deeper:["Does the latest position solve it?", "AABBA and ABBBA have A last at 4 and B last at 3. Both have four pairs. The next B adds two versus three."]
    },
    {
      title:"Read the old count, then publish",
      text:[
        "Keep one tally per ID in a dictionary. The ID is the <b>key</b> used to find a row. Its <b>value</b> is the tally. Python’s Counter is a dictionary that reads an absent count as zero. Start with no entries and a total of zero.",
        "Before processing position j, counts[x] equals the number of copies of x at indices below j, and total counts all matching pairs wholly before j. This claim, our <b>invariant</b>, holds for the empty prefix. Every new pair has second index j and exactly one of those earlier copies as first index. Add the old tally, then increment it. Other tallies stay correct. We have restored the claim for j + 1. At the end it covers every pair exactly once."
      ],
      diagram:[["j","Badge","Old → new","New pairs","Total"],[0,"A","0 → 1","—",0],[1,"B","0 → 1","—",0],[2,"A","1 → 2","(0, 2)",1],[3,"A","2 → 3","(0, 3), (2, 3)",3]],
      code:lessons[3].code,
      compare:"The first update uses the prefix ending just before this scan. The second update makes the scan available to the next iteration. With a plain dict, read old = counts.get(x, 0), add old, then assign counts[x] = old + 1.",
      ask:"Suppose we reverse the two working updates to get the code below. Which state first disagrees with the invariant, and by how much would the broken version overcount n labels?",
      bug:`# Broken loop body
counts[x] += 1
total += counts[x]`,
      answer:"The shown increment admits position j too soon. A single A gives 1 instead of 0. Each step adds a new (j, j), so the final excess is n. Reverse these lines to repair the loop. Check the table immediately before the read, even if the end-of-step counts look perfect.",
      after:"There is a second proof for a batch of scans. A badge appearing f times makes f(f − 1) ordered choices of distinct scans. Half have i &lt; j. Thus its contribution is f(f − 1) // 2. The streaming additions 0 through f − 1 sum to the same number. Interleaving badges changes neither sum.",
      lab:"Predict the two totals after the very first A. Pause before the final addition and explain it using only the earlier counts."
    },
    {
      title:"What does a lookup cost?",
      text:[
        "Suppose IDs are 0 through 99. Allocate 100 zeros and index directly. A domain of size D costs Θ(D) time and space before the first event, then constant time per access. For sparse IDs up to a billion that is over a billion slots, even for two scans. A dictionary allocates space according to the keys it actually stores.",
        "Think of a hash table as a directory of slots. A hash is an integer derived from a key. It suggests a starting slot. A different key may point there too, a <b>collision</b>. Compare keys to confirm a match and continue probing on a mismatch. The toy table below tries the next free slot using key modulo 4 as a starting point. Python uses its own probe sequence."
      ],
      diagram:[["Insert","Start","Probe","Stored at"],["5","1","empty",1],["9","1","5 ≠ 9 → empty",2],["5 again","1","5 = 5",1]],
      ask:"Why keep the key instead of just its hash? Price n scans with u distinct small IDs, then force all keys to share one hash.",
      answer:"Replacing a key with its hash can merge unequal IDs. Keeping the keys makes collisions a cost issue. With well-distributed hashes and spare slots, expect a bounded number of probes per operation. Growing the table occasionally copies many entries. Geometric growth spreads that cost over insertions because 1 + 2 + 4 + … up to u is less than 2u. Each scan does a constant number of reads and writes, so expect O(n) time. Keep u keys, counts and proportional spare slots, or O(u + 1) auxiliary space. If every hash collides, a lookup may compare all u keys. Work can reach Θ(n²) with n distinct keys.",
      after:"A <a href='https://docs.python.org/3/glossary.html#term-hashable'>hashable</a> key needs a stable hash. Equal keys must hash alike. Use a tuple of integers, even when a list was easier to build. A tuple containing a list still fails. Python treats 1, True and 1.0 as equal keys. Include type(x) in a tuple if the task distinguishes them. See <a href='https://docs.python.org/3/library/stdtypes.html#mapping-types-dict'>dictionary semantics</a> and <a href='https://docs.python.org/3/builtins/time-complexity.html'>CPython costs</a>.",
      deeper:["When would sorting win?", "For a batch of orderable IDs, sort and walk equal runs. The sorted sequence AAAB yields 3·2/2 + 1·0/2 = 3. Comparison sorting costs O(n log n) worst case and the scan O(n). Python’s sorted makes a new list and sorting may need linear temporary storage. If IDs arrive already sorted, close each run when the ID changes and flush the last one at the end. That takes O(n) time and O(1) extra space. On unsorted ABA, the same scan would miss the pair."]
    },
    {
      title:"A count, a distance or every partner?",
      text:[
        "The gate now flags scans of the same badge close together. Find the smallest positive index gap, or None if there is no repeat. On A B A A the final A can use index 0 or 2. Which past scan can never beat the other for any future arrival?",
        "Before opening the reasoning, sketch the saved row for A if the interviewer asks for the <b>largest</b> gap instead. Then ask for all pairs."
      ],
      ask:"ABBA and BAAB have identical counts and identical totals. Do they have the same largest gap between two As? Can a count recover the partners?",
      answer:"The A gaps are 3 and 1. For a fixed end j, the latest earlier i minimizes j − i and the earliest maximizes it. Save the latest for a minimum, replacing it after each read. Save the first for a maximum, writing only on the first occurrence. For ABAA the minimum candidates are 2 then 1. The maximum candidates are 2 then 3. A set suffices only for the yes/no repeat question. To emit all pairs, keep a list of earlier indices per ID and append j after emitting.",
      after:"One position per ID gives expected O(n) time and O(u + 1) space. Lists keep n positions and visit one entry per reported pair. For P pairs the expected work is O(n + P), with O(n) working storage and another O(P) to materialize the output. All equal IDs force P = n(n − 1)/2. Yielding pairs saves the result list, never the work.",
      code:`def closest_repeat(labels):
    last, best = {}, None
    for j, x in enumerate(labels):
        if x in last:
            gap = j - last[x]
            if best is None or gap < best:
                best = gap
        last[x] = j
    return best`,
      compare:"Read before overwriting, even when the earlier index is zero. Every arrival tests its best possible partner. Taking the minimum over all arrivals is exhaustive. Distinct IDs leave best at None."
    },
    {
      title:"Design a key that forgets exactly enough",
      text:[
        "A printer may reorder the letters on a label. Decide whether two strings could come from the same original. Repeated letters matter. A <b>canonical key</b> is a shared representation for all equivalent inputs. Prove both directions. Equal objects under the rule must get the same key, and equal keys must imply a valid match.",
        "Try the whole word, then the set of letters. Predict which keys will agree for aba versus baa before showing the results. Now build two equal-length labels using exactly the same letters that must stay separate."
      ],
      widget:"keys",
      ask:"Which representations pass both tests? Can you distinguish a bad grouping rule from a harmless hash collision?",
      answer:"The raw word splits aba and baa. A frozenset merges aba and abb because it retains presence alone. This error survives perfect hashing because the keys themselves are equal. Sorting yields aab versus abb. A vector with one count per letter gives (2, 1) versus (1, 2) over a and b. Rearranging preserves every count. Conversely, equal counts let us pair every occurrence of each letter one-to-one, so a rearrangement exists. The sorted spelling lists exactly those copies in a fixed order.",
      after:"For length k, sorting costs O(k log k) comparisons for k ≥ 2 plus O(k) to join and hash a new string. Equality can inspect k characters. For an alphabet of size σ, zero σ counters, process k letters and freeze a tuple. Copying, first hashing and a full comparison each cost O(σ). Expect O(k + σ) work with small counts, and σ slots per retained key versus k characters. For tiny words in a huge alphabet, sorting may be cheaper. For lowercase a–z, σ stays 26. Try the signature function in Python tricks.",
      extensionPrompt:"A program keeps one key per group. Compare two batches of 1,000 words. The first repeats ab or ba. The second has 1,000 different rearrangement groups, each represented by one 100-letter word. Price all key builds, then count only the key contents retained after grouping. What else stays in memory?",
      deeper:["Compare the storage budgets","In the first batch we build 1,000 keys but keep one. Sorted keys contain 2,000 characters across all builds and retain two. Count tuples copy 26,000 slots across builds and retain 26. In the second batch every key survives. Sorted keys retain 100,000 characters, compared with 26,000 tuple slots. Sorting costs O(k log k) per word of length k here. Counting takes O(k + 26). Both approaches still keep 1,000 output references and a list per group. Characters and tuple slots have different byte costs. A tuple holds references to integer objects. Measure actual memory before declaring a winner."]
    },
    {
      title:"Build the lookup from the rule",
      text:[
        "Two lists of readings come from separate shifts. Count pairs, one from each shift, where the later reading is exactly 3 higher. Morning [1, 1, 4], evening [4, 7, 4]. Write the nine comparisons as three questions, one per evening reading. A set can answer whether a partner exists. What would it lose?"
      ],
      ask:"For each evening reading, write down the required morning value and the number of matches. Now require the same sensor as well. Morning has (red, 1) and (blue, 1). Evening has (red, 4). Which fact must the key carry?",
      answer:"For a reading y the equation y − x = 3 leaves just one eligible morning value x = y − 3. The keys are 1, 4, 1. Each evening 4 contributes two choices and 7 contributes one, giving 2 + 1 + 2 = 5. A set would give just three hits. With disjoint shifts we may index the entire morning first. Each pair belongs to one evening index. For lengths m and n we replace mn comparisons with m inserts and n lookups, expected O(m + n) time and O(u + 1) space for u distinct morning readings. An empty shift gives zero.</p><p>For the sensor example, the value alone predicts two. Use a tuple (sensor, reading), then query (red, 1) for one match. Tag different kinds of rules too. For example, a bay numbered 2 and a truck numbered 2 are unrelated. For closest values there may be no single lookup. With 1 and 9 around 6, the winner is 9. Sort once, then search for the insertion point and compare the neighbors on either side. All further values on each side are at least as far away.",
      answerDiagram:[
        ["Morning data indexed","Value only","Sensor and value"],
        ["After (red, 1)","1 → 1","(red, 1) → 1"],
        ["After (blue, 1)","1 → 2","(red, 1) → 1<br>(blue, 1) → 1"],
        ["Partners for (red, 4)","2 including blue","1 from red"]
      ],
      after:"Use equality when the equation identifies a key. For a sorted range and a threshold, moving pointers may eliminate many candidates at once. For a contiguous block you may need to expire old keys. See <a href='#m01-l02/1'>Two pointers and k-sum</a> and <a href='#m01-l05/1'>Variable windows</a>.",
      extensionPrompt:"Choose one red ticket, one blue ticket and one voucher. The ticket prices must sum to the voucher value. Equal prices still identify different tickets. With red [1, 1], blue [2, 3] and vouchers [4, 4], count the triples. Which search would you repeat for each voucher? What could you prepare once?",
      deeper:["Compare your ticket search", "For each voucher a direct search checks every red and blue combination. Both vouchers trigger the same four sums, 3, 4, 3, 4. Each 4 matches two ticket pairs, so the two vouchers give four triples. Generate each ticket pair once, tally by sum and query per voucher. For lengths r, b and v the work is O(rb + v) expected for nonempty lists. At most rb distinct totals survive. A set of prices would report just two triples."]
    },
    {
      title:"Charge each scan to a distinct event",
      text:[
        "A courier has a directory from locker ID to a list of parcels. Each parcel belongs to exactly one locker. Collect everything in the requested lockers, taking each parcel once. A holds [12, 19], B holds [21] and C holds [35, 38, 41]. Requests arrive in a batch B, A, B, A.",
        "The obvious loop visits each requested list, adding parcel IDs to a result set to remove duplicates. It returns the right three IDs, but reads six entries. If one locker holds n parcels and appears m times, that loop makes mn visits. What would let you skip a whole inner loop?"
      ],
      ask:"Sketch both loops. Count the lists opened and the parcel visits. Now put 19 in two lockers. Which step of your proof breaks?",
      answer:"First remove repeated locker IDs. The requests reduce to A and B in either order. Walk each list once, visiting 12, 19 and 21. Every requested parcel is collected because its locker gets a turn. No parcel can repeat because lists are disjoint. With 19 also in B, separate lockers can contain the same ID. Deduplicate the results as well, and count work by list entries, including duplicates.",
      after:"Building a set of m requests takes expected O(m) time and O(d) space for d distinct lockers. There are d directory lookups. If the requested lists contain P entries in total, the nested walks cost O(P) time. Expect O(m + P) including lookup and collection, plus O(P) result storage. No requests means no visits. When stuck, label each inner step with the object paying for it. Can two different starts make that same object pay twice?"
    }
  ],
  checks:[
    ["A client wants identical sets of letters, ignoring repeats and order. Which key alone always works?",["tuple(word)","frozenset(word)","tuple(sorted(word))"],1,"A frozenset records presence and is hashable. The raw tuple splits ab and ba. Sorting still splits ab and aab, which should now match."],
    ["Pairwise unequal keys all return the same hash. What can a Python dict do with n of them?",["Retain all, possibly quadratic build","Keep just one","Guarantee a linear build"],0,"The keys compare unequal, so they all survive. Two separate instances that compare equal with the same hash share one entry. Comparing each arriving key against many prior entries breaks the linear guarantee."],
    ["Return all matching index pairs for n identical labels. What can a generator save?",["All time spent finding matches","Quadratic time","A quadratic result list"],2,"Yielding streams the pairs, but all n(n − 1)/2 must still be produced. You still have to generate each match, even when prior positions are implicit in range(j)."]
  ],
  challenge:"Up to 100,000 login events have small integer account IDs. Count pairs from the same account with at least one intervening event. Give the answer for A A B A A. Change the rule to at least k intervening events, k ≥ 0. How would you handle a stream?",
  solution:"The pairs are (0, 3), (0, 4), (1, 3), (1, 4). Counting every matching pair gives six. Comparing all indices costs quadratic time. At j admit exactly the newly eligible index j − k − 1 if nonnegative, then query the current ID. Initially none qualify. Each update extends the eligible prefix by one, so the tally covers all and only valid earlier indices. With k = 0 even adjacent copies qualify. With k ≥ n there are no pairs. Expect O(n) time and O(u + 1) extra space for indexed input. For a stream, keep a FIFO queue of waiting labels. Before querying, release the oldest if more than k are waiting. Enqueue the current one afterward. A deque adds O(min(n, k + 1)) space and supports constant-time removal from the front.",
  recap:"When a scan keeps asking about exact matches, solve for the lookup key. Test which histories it merges. Save presence, a position, a count or every witness according to the output. For i &lt; j read before inserting j. Test a singleton and three repeats. Charge for key construction, collisions and output. For ordered neighbors, reconsider sorting.",
  debug:["Find the first bad prefix","Copy reference from part 2, then run this instrumented version of the lab function. Swap only the two update lines inside checked_pairs. Predict the first failed assertion and inspect its numbers. Restore the lines and retest. Slicing here is deliberately slow, so keep the test inputs tiny.",
    `from itertools import product
from collections import Counter

def checked_pairs(labels):
    counts, total = Counter(), 0
    for j, x in enumerate(labels):
        old = counts[x]
        before = total
        assert old == labels[:j].count(x)
        # Swap these two updates to reproduce the bug
        total += counts[x]
        counts[x] += 1
        prefix = labels[:j+1]
        expected = reference(prefix)
        assert total == expected, (
            f"{j=} {old=} added={total-before} "
            f"{total=} {expected=}"
        )
        assert counts == Counter(prefix)
    return total

for n in range(6):
    for xs in product("ABC", repeat=n):
        assert checked_pairs(xs) == reference(xs)`]
}
