/* Kubernetes on Two VMs: bring readers over from the course's first engine (migrate.js).
 * Load after shared/engine/course.js and before Course.start().
 *
 * 1. Old addresses. The first engine used ids like #m2-l3, #m12b-l1, #cap-l1 and #overview. They are turned
 *    into the shared engine's ids (#m02-l03, #m12b-l01, #m14-l01, #home), so old bookmarks still work.
 *
 * 2. Saved data, copied once per browser, then "k8s-app:legacyImported" is set. The old keys are left as they
 *    are (never change them: legacy.html still uses them).
 *      k8s-course-env          { DOMAIN, MY_IP, … }    → store "env",  "values"  (fills only missing values)
 *      k8s-course-done         { "m2-l3": true }       → lesson store "done" = true
 *      k8s-course-lab-<old id> { "3": true }           → lesson store "lab" → { "lab-steps": [3, …] } (merged)
 *      k8s-course-last         "m2-l3"                 → store "app", "last" (if not set yet)
 *    Store names follow shared/engine/course.js: "<storeKey>-<store>:<name>", storeKey "k8s".
 *    "lab-steps" is the list id the lab widget gives a lesson's lab (assets/k8s-widgets.js).
 *
 * legacy.html (the old shell, still used by lessons with `href` in the catalog) writes the same new keys every
 * time it saves, so nothing drifts apart after this import. Delete this file's import part with legacy.html
 * (T-008); keep the address mapping.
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

  // 1. old addresses
  var h = decodeURIComponent(location.hash.replace(/^#/, ""));
  if (h === "overview") history.replaceState(null, "", "#home");
  else if (newId(h)) history.replaceState(null, "", "#" + newId(h));

  // 2. one-time import
  var mk = Course.util.makeStore, app = mk("app");
  if (app.get("legacyImported", false)) return;
  function read(k, d) { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }
  try {
    var env = read("k8s-course-env", null);
    if (env && typeof env === "object") {
      var envStore = mk("env"), cur = envStore.get("values", {}) || {};
      Object.keys(env).forEach(function (k) { if (!cur[k] && env[k]) cur[k] = env[k]; });
      envStore.set("values", cur);
    }
    var done = read("k8s-course-done", {}) || {};
    Object.keys(done).forEach(function (old) {
      var id = newId(old); if (id && done[old]) mk(id).set("done", true);
    });
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (!key || key.indexOf("k8s-course-lab-") !== 0) continue;
      var id = newId(key.slice("k8s-course-lab-".length)); if (!id) continue;
      var ticks = read(key, {}) || {}, st = mk(id), all = st.get("lab", {}) || {};
      var set = {}; (all["lab-steps"] || []).forEach(function (n) { set[n] = true; });
      Object.keys(ticks).forEach(function (n) { if (ticks[n]) set[Number(n)] = true; });
      all["lab-steps"] = Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
      st.set("lab", all);
    }
    var last = newId(read("k8s-course-last", ""));
    if (last && !app.get("last", "")) app.set("last", last);
  } catch (e) { return; } // storage blocked or unreadable: try again next time
  app.set("legacyImported", true);
})();
