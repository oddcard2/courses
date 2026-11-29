/* Shared helpers: progress storage (per browser, best effort) and lesson lookup. */
(function () {
  var KEY = "dbcourse.progress.v1";
  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function write(p) {
    try { localStorage.setItem(KEY, JSON.stringify(p)); return true; } catch (e) { return false; }
  }
  function flat() {
    var out = [];
    window.COURSE.parts.forEach(function (part) {
      part.lessons.forEach(function (l) { out.push(Object.assign({ part: part }, l)); });
    });
    return out;
  }
  /* The hub now runs on the shared engine, which saves per lesson as "dbcourse-m01-l01:done" etc.
     Until these old pages are replaced (T-007, T-008), mirror "completed" and "quizBest" there too,
     so the course map shows what the reader does here. See assets/migrate.js. */
  var ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
  function mirror(id, patch) {
    var m = /^([IVX]+)\.(\d+)$/.exec(id); if (!m || ROMAN.indexOf(m[1]) < 0) return;
    var pre = "dbcourse-m" + String(ROMAN.indexOf(m[1]) + 1).padStart(2, "0") + "-l" + String(+m[2]).padStart(2, "0") + ":";
    try {
      if ("completed" in patch) localStorage.setItem(pre + "done", JSON.stringify(!!patch.completed));
      if ("quizBest" in patch) localStorage.setItem(pre + "quizBest", JSON.stringify(patch.quizBest));
    } catch (e) { /* storage unavailable */ }
  }
  window.CourseProgress = {
    get: function (id) { return read()[id] || {}; },
    set: function (id, patch) { var p = read(); p[id] = Object.assign({}, p[id] || {}, patch); mirror(id, patch); return write(p); },
    all: read
  };
  window.CourseNav = {
    lessons: flat,
    find: function (id) { return flat().find(function (l) { return l.id === id; }); },
    neighbors: function (id) {
      var list = flat(), i = list.findIndex(function (l) { return l.id === id; });
      return { prev: list[i - 1] || null, next: list[i + 1] || null, index: i, total: list.length };
    }
  };
})();
