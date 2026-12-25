lessons[1].guide = {
  intro: "How can you prove the first route you find is the shortest?",
  sections: [
    {
      title: "A robot needs a route",
      text: [
        "A robot starts at S in the upper left and must reach G in the upper right of a 3 × 4 board. Each step moves one square up, down, left or right. The two center squares of the middle row are walls. Sketch both routes before you continue. Every step takes a second. The interviewer first asks if a route exists, then asks how soon the robot can arrive.",
        "Think of each open square as a vertex, a possible state. A legal move is an edge. A list of neighbors for each vertex would be an explicit graph. Here coordinates and four offsets generate the neighbors when needed. This is an implicit graph. It saves building a second representation of the warehouse."
      ],
      ask: "Suppose you always explore downward first and follow one route until you have to turn back. Will the first route to G settle both questions?",
      widget: "routes",
      answer: "The outside detour takes 7 moves. Crossing the top row takes 3. Depth-first search (DFS) can follow the detour all the way to G. That proves reachability. It gives no reason to stop if we need the minimum time.",
      after: "You could try every simple route, avoiding cells already on the current path. Even an empty grid has many possible routes. Two paths arriving at the same cell face the same future choices here. What information about the arrivals lets you discard one?"
    },
    {
      title: "Invent a search that cannot arrive late",
      text: [
        "If one route reaches a square at second 2 and another at second 5, the earlier arrival can take the same remaining steps. The later one can never win. This argument assumes a static board with no other resources. It suggests processing all one-step trips before any two-step trip.",
        "Begin with a list containing S. Build a fresh list of unseen neighbors for the next second. Repeat. This is breadth-first search (BFS). The current group of cells is called the frontier. We can use one first-in, first-out queue instead of two lists. New cells join the back while we remove old cells from the front."
      ],
      ask: "Using (row, column) from zero and checking down before right, write the queue after removing S and after removing its first neighbor.",
      answer: "After S the queue is [(1, 0), (0, 1)]. Removing (1, 0) adds (2, 0) behind (0, 1). The queue now mixes distances 1 and 2, but all remaining distance-1 cells come first. A stack would put the newest candidate first.",
      after: "Proof by layers. Distance 0 is correct at S. Suppose all distances through d were discovered correctly. A vertex whose shortest path takes d + 1 moves has a predecessor at distance d on that path. Expanding layer d must discover it unless another parent already did. An undiscovered neighbor cannot have a shorter path because an earlier layer would have found it. This proves the first assigned distance is final."
    },
    {
      title: "Mark a discovery exactly once",
      text: [
        "Picture an open 2 × 2 board with S at the top left. Both adjacent squares can discover the opposite corner. If you wait until the corner leaves the queue to mark it, both parents can enqueue it. Mark the moment you accept it. This gives one queue entry and one parent choice per cell.",
        "Decide what to return before writing the loop. For distance alone a table of numbers suffices. To return a path, record the cell you came from on first discovery. The start has no parent. The dictionary doubles as a visited set."
      ],
      compare: "Look for the moment a neighbor gets a parent. It must happen before another queued cell gets a chance to discover it.",
      code: `from collections import deque

def route(board, start, goal):
    rows, cols = len(board), len(board[0])
    if board[start[0]][start[1]] == "#" or board[goal[0]][goal[1]] == "#":
        return []
    parent = {start: None}
    q = deque([start])
    while q:
        r, c = q.popleft()
        if (r, c) == goal:
            break
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = r + dr, c + dc
            if 0 <= a < rows and 0 <= b < cols:
                if board[a][b] != "#" and (a, b) not in parent:
                    parent[a, b] = (r, c)
                    q.append((a, b))
    if goal not in parent:
        return []
    path = []
    cell = goal
    while cell is not None:
        path.append(cell)
        cell = parent[cell]
    return path[::-1]`,
      ask: "On the warehouse board, what sequence does the backward walk produce? How many seconds does that represent?",
      answer: "The chain is (0, 3), (0, 2), (0, 1), (0, 0). Every parent decreases distance by one. Reverse it to get four cells and three moves. If start equals goal, a single open cell represents zero moves. An empty list means unreachable.",
      after: "For V vertices and E edges in adjacency lists, each vertex enters once and each outgoing edge is inspected once per endpoint, giving O(V + E) time and O(V) auxiliary space. In an R × C grid there are at most RC cells and four checks per cell. The worst-case queue, parent map and reconstructed path each fit in O(RC). Dictionary lookups here assume expected constant time."
    },
    {
      title: "When every exit matters",
      text: [
        "Change the task. For every square, find the walking distance to the nearest exit. With N open squares, searching separately from every square can take O(N²) on a long corridor. Running once from each of k exits and taking the minimum still repeats work up to k times.",
        "Reverse the trips. On this board every path can be walked backward. The first exit wave to reach a square gives its answer. Put all exits in the queue with distance zero before expanding any of them. The layer proof still applies because the base layer may contain several vertices."
      ],
      ask: "In the corridor S . . . S, which cells enter in each round? Should the center be queued twice if both sides reach it?",
      answer: "Indices 0 and 4 start at zero. Indices 1 and 3 enter at one. Index 2 enters once at two. Both routes have equal length, so one discovery is sufficient. To count shortest routes you would instead add the second parent’s route count on a tie without queueing the cell again.",
      after: "For a simulation, snapshot len(q) before processing a round. Newly reached cells act in the next minute. With distances stored per cell, that outer layer boundary is optional. An unreachable open square keeps the unseen sentinel. Keep the wall information separately so you can distinguish it. With one-way doors you must reverse the edges when searching backward.",
      lab: "Predict the nearest distance of the upper-right cell with two sources. Remove the lower source and replay. Compare the changes with the number of steps along the top row."
    },
    {
      title: "When a coordinate loses information",
      text: [
        "A locked door stands between junction J and the goal. From S you can go straight to J in one move or take a three-move detour via a key to J. The short arrival cannot open the door. The later arrival can. If you record only visited[J], your earlier dominance argument fails.",
        "Ask whether two histories at the same location permit exactly the same future actions. If a single reusable key matters, use (row, col, has_key). Each cell can be visited in two states. Pick up the key on entry, test the door before crossing and store parents by full state. This costs at most twice as many states as the original grid."
      ],
      ask: "What changes if the robot may pass through up to k walls? Can the same idea still give a shortest route?",
      answer: "Keep (row, col, remaining). Entering a wall consumes one unit. Reject negative balances. All legal transitions still cost one move, so BFS on this larger graph works. At most RC(k + 1) states are reachable and each has at most four neighbors.",
      after: "Contrast this with counting separate rooms. There the history makes no difference. Scan every square, start a traversal only on unseen floor, and increment the room count once per start. BFS and DFS both work. A diagonal pair of open squares separated by two walls forms two rooms with four directions but one with eight."
    },
    {
      title: "Choose the data structure from the cost model",
      text: [
        "A direct trip uses two edges costing 9 each. A detour uses three edges costing 1 each. A queue ordered by hop count prefers 18 to 3. If costs differ, an earlier discovery in number of moves need not be cheaper. Keep best known costs and allow improvements.",
        "If every cost is 0 or 1, a zero-cost step stays at the current distance and a unit step joins the next distance. Use a deque, pushing improvements to the front for zero and the back for one. This is 0–1 BFS. With arbitrary nonnegative costs use Dijkstra’s algorithm, which removes the cheapest candidate from a priority queue. Revisit Weighted paths for the implementation."
      ],
      ask: "Find two independent bugs. Test a one-row board and a first-column cell.",
      bug: `dist = [[-1] * cols] * rows
if board[r][c - 1] != "#":
    dist[r][c - 1] = dist[r][c] + 1`,
      answer: "In column zero, c − 1 wraps to the last column. On an open row of length four that creates a one-step shortcut. On multiple rows, the repeated inner list aliases every row, so writing one changes them all. Build rows with a comprehension and check 0 ≤ c − 1 before indexing. Also guard against overwriting an already discovered distance.",
      after: "Use collections.deque for constant-time operations at both ends. A Python list’s pop(0) shifts the remaining references. An entire wide frontier can make these shifts dominate the cost. For a reproducible check on small boards, compare each multi-source distance with the minimum length from independent single-source searches, excluding unreachable paths."
    }
  ],
  checks: [
    ["A single open square is both start and goal. The problem counts cells along the path. What should you return?",["0","1","−1"],1,"The path has one cell and zero edges. Read the requested unit first."],
    ["A moving hazard alternates between two squares each second. Which extra information might distinguish arrivals at one cell?",["The queue length","The previous row","Time modulo 2"],2,"A periodic hazard can change which next moves are safe. Include its phase in the state."],
    ["Every move costs either zero or one. A later route improves a known cost. How should you handle a zero-cost improvement?",["Update and push to the front","Ignore visited cells","Append to the back"],0,"Keep candidates in cost order. First discovery alone no longer settles the distance."]
  ],
  challenge: "A campus has one-way corridors and several shelters. For every building, return a shortest escape route or report that none exists. Each corridor takes one minute. How many searches do you need? What if one corridor takes ten minutes?",
  solution: "Reverse every edge and seed one queue with all shelters at distance zero. When the reversed search discovers u from v, save v as the next hop from u in the original graph. Each hop lowers distance by one. Unseen buildings are trapped. This takes O(V + E) before printing routes, which costs their total length. For unequal positive times, use multi-source Dijkstra on the reversed graph.",
  recap: "Define a state that determines future moves. Decide what an edge costs, which states belong at time zero and whether to count cells or edges. Mark on enqueue for ordinary BFS. Test a tie, a trapped region and a start that is already the goal.",
  debug: ["Verify an unobstructed grid","On open four-way grids the distance is the sum of row and column differences. Every move fixes at most one unit and moving along rows then columns achieves the bound. Run this after defining route.",`board = ["...."] * 3  # immutable strings are safe to share
for r in range(3):
    for c in range(4):
        path = route(board, (0, 0), (r, c))
        assert len(path) - 1 == r + c
        assert path[-1] == (r, c)`]
}
