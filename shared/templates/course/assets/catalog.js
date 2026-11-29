/* COURSE TITLE — course catalog (catalog.js)
 * The single list of modules and lessons. The home page and the lesson router both read it.
 * To publish a lesson: add lessons/<id>.html and lessons/<id>.js, add its id to `ready`, bump `version`.
 * Lesson ids are m<module, 2 digits>-l<lesson, 2 digits>, e.g. m01-l02 is lesson 1.2.
 * All settings are described at the top of shared/engine/course.js.
 */
window.COURSE = {
  version: "1",
  title: "COURSE TITLE",
  storeKey: "UNIQUE-KEY",   // unique across the repo, never changed after publishing
  home: {
    eyebrow: "Who this course is for",
    lede: "One or two sentences: what the reader will be able to do after the course."
  },
  priorities: [
    { id: "core", label: "Core", note: "must know" },
    { id: "extra", label: "Extra", note: "good to know" }
  ],
  modules: [
    { n: 1, title: "First module", era: "", pri: "core", hours: 2, lessons: [
      "First lesson", "Second lesson"] }
  ],
  ready: {
    "m01-l01": { q: 1, min: 30 }
  }
};
