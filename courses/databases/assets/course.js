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
  window.CourseProgress = {
    get: function (id) { return read()[id] || {}; },
    set: function (id, patch) { var p = read(); p[id] = Object.assign({}, p[id] || {}, patch); return write(p); },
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
