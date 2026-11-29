/* Databases course: carry progress over from the course's first engine (runs once per browser).
 *
 * The first engine saved everything under one key, "dbcourse.progress.v1":
 *   { "I.1": { visited, completed, quizBest }, "III.2": { ... } }
 * The shared engine saves per lesson under "dbcourse-<lesson id>:<name>" (see shared/engine/course.js).
 * This copies "completed" → "done" and "quizBest" → "quizBest" for every lesson, then sets
 * "dbcourse-app:legacyImported" so it never runs again. The old key is left untouched.
 * Old lesson pages keep both in step until they are replaced (assets/course.js, T-007 / T-008).
 * Load after shared/engine/course.js and before Course.start().
 */
(function () {
  var OLD_KEY = "dbcourse.progress.v1";
  var ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
  var app = Course.util.makeStore("app");
  if (app.get("legacyImported", false)) return;
  var old;
  try { old = JSON.parse(localStorage.getItem(OLD_KEY) || "{}") || {}; } catch (e) { return; } // storage blocked: try next time
  Object.keys(old).forEach(function (oldId) {
    var m = /^([IVX]+)\.(\d+)$/.exec(oldId), rec = old[oldId] || {};
    if (!m || ROMAN.indexOf(m[1]) < 0) return;
    var id = "m" + String(ROMAN.indexOf(m[1]) + 1).padStart(2, "0") + "-l" + String(+m[2]).padStart(2, "0");
    var l = Course.catalog.byId[id]; if (!l) return;
    var st = Course.util.makeStore(l.store);
    if (rec.completed) st.set("done", true);
    if (rec.quizBest > 0) st.set("quizBest", rec.quizBest);
  });
  app.set("legacyImported", true);
})();
