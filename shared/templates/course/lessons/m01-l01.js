/* Lesson template script. See shared/COMPONENTS.md. */
(function () {
const { $ } = Course.util;

const Demo = {
  init() {
    $("#demoN").addEventListener("input", () => Demo.render());
    Demo.render();
  },
  render() {
    const n = Number($("#demoN").value);
    $("#demoOut").innerHTML = `n = <b>${n}</b>, n² = <b>${n * n}</b>`;
  }
};

const CARDS = [
  ["A question to answer from memory", "Its short answer"]
];

const QS = [
  { id: "q1", type: "single", diff: 1,
    stem: "<p>The question.</p>",
    options: [["A wrong option", "Why it is wrong"], ["The right option", "Correct. Why it is right"]],
    correct: [1],
    explain: "<p>The general explanation, shown after checking.</p>" }
];

const OES = [
  { id: "o1", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "An open question.",
    model: "<p>The model answer.</p>",
    must: ["Point a good answer must make"], nice: ["Point that makes it better"], senior: ["Point that shows depth"],
    flags: ["A red flag in an answer"], follow: ["A follow-up question"] }
];

Course.lesson({
  id: "m01-l01",
  setup() { Demo.init(); },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
