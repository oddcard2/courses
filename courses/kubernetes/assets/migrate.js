/* Kubernetes on Two VMs: old addresses (migrate.js).
 * Load after shared/engine/course.js and before Course.start().
 *
 * The course's first engine used ids like #m2-l3, #m12b-l1, #cap-l1 and #overview. They are turned into the
 * shared engine's ids (#m02-l03, #m12b-l01, #m14-l01, #home), so old bookmarks still work.
 *
 * Until T-008 this file also copied saved data from the first engine's keys (k8s-course-env, -done, -lab-*,
 * -last) into the shared stores, once per browser. T-008 removed that import together with legacy.html; the old
 * keys are left in readers' browsers untouched. The import is in Git history (T-006, PR #88) if a reader who
 * last opened the course before 2026-12-17 ever needs it back.
 */
(function () {
  "use strict";
  // "m2-l3" → "m02-l03", "m12b-l1" → "m12b-l01", "cap-l2" → "m14-l02"; null if it is not an old lesson id
  function newId(old) {
    var m = /^(?:m(\d+b?)|(cap))-l(\d+)$/.exec(old || "");
    if (!m) return null;
    var id = "m" + (m[2] ? "14" : m[1].padStart(2, "0")) + "-l" + m[3].padStart(2, "0");
    return Course.catalog.byId[id] ? id : null;
  }

  var h = decodeURIComponent(location.hash.replace(/^#/, ""));
  if (h === "overview") history.replaceState(null, "", "#home");
  else if (newId(h)) history.replaceState(null, "", "#" + newId(h));
})();
