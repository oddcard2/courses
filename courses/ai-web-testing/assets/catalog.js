/* AI-Assisted Web Testing for QA Engineers
 * Add each available lesson to ready and bump version when its files change.
 * The shared engine derives lesson IDs from the module number and lesson order.
 */
window.COURSE = {
  version: "13",
  title: "AI-Assisted Web Testing for QA Engineers",
  storeKey: "ai-web-testing",
  home: {
    eyebrow: "Self-paced course for manual QA engineers",
    lede: "Follow the modules in order. Use AI to design and review tests for a local practice shop, then verify those tests yourself with Python and Playwright. Plan for 60–80 hours including labs. You can start with no programming experience."
  },
  modules: [
    { n: 1, title: "GitHub and AI setup", hours: 7, lessons: [
      "Start here",
      "Use self-checks to decide when to continue",
      "Set up your QA repository and open your first pull request",
      "Ask your AI tutor about a lesson"
    ] },
    { n: 2, title: "AI-assisted test design", hours: 8, lessons: [
      "Read the checkout requirements",
      "Review and prioritize AI-drafted test cases"
    ] },
    { n: 3, title: "Exploratory testing and documentation", hours: 8, lessons: [
      "Write a charter and explore the shop",
      "Turn observations into bug reports"
    ] },
    { n: 4, title: "QA harness and browser automation", hours: 17, lessons: [
      "Set up pytest, reset, and traces",
      "Read and run a Python Playwright test",
      "Draft and review a browser regression with AI",
      "Use an agent skill to review a Playwright test"
    ] },
    { n: 5, title: "API testing", hours: 7, lessons: [
      "Verify checkout through the API and browser",
      "Review API assertions against the contract"
    ] },
    { n: 6, title: "Intermittent failures", hours: 9, lessons: [
      "Use traces and network evidence to investigate",
      "Control response order and add a regression check"
    ] },
    { n: 7, title: "Capstone", hours: 14, lessons: [
      "Plan coverage from a feature brief",
      "Submit and review a release recommendation"
    ] }
  ],
  ready: {
    "m01-l01": { q: 1, min: 10 },
    "m01-l02": { q: 1, min: 10 },
    "m04-l04": { q: 2, min: 35 },
    "m05-l01": { q: 2, min: 60 }
  }
};
