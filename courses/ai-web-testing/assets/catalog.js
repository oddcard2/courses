/* AI-Assisted Web Testing for QA Engineers
 * Add each available lesson to ready and bump version when its files change.
 * The shared engine derives lesson IDs from the module number and lesson order.
 */
window.COURSE = {
  version: "24",
  title: "AI-Assisted Web Testing for QA Engineers",
  storeKey: "ai-web-testing",
  home: {
    eyebrow: "Self-paced course for manual QA engineers",
    lede: "Follow the modules in order. Use AI to design and review tests for a local practice shop, then verify those tests yourself with Python and Playwright. Plan for 66–88 hours including labs and the capstone. The optional AI evaluation lab adds 2–3 hours. You can start with no programming experience."
  },
  modules: [
    { n: 1, title: "GitHub and AI setup", hours: 7, lessons: [
      "Start here",
      "Use self-checks to decide when to continue",
      "Set up your QA repository and open your first pull request",
      "Ask your AI tutor about a lesson"
    ] },
    { n: 2, title: "AI-assisted test design", hours: 10, lessons: [
      "Read the checkout requirements",
      "Review and prioritize AI-drafted test cases"
    ] },
    { n: 3, title: "Exploratory testing and documentation", hours: 9, lessons: [
      "Write a charter and explore the shop",
      "Turn observations into bug reports"
    ] },
    { n: 4, title: "QA harness and browser automation", hours: 18, lessons: [
      "Set up pytest, reset, and traces",
      "Read and run a Python Playwright test",
      "Draft and review a browser regression with AI",
      "Use an agent skill to review a Playwright test"
    ] },
    { n: 5, title: "API testing", hours: 9, lessons: [
      "Verify checkout through the API and browser",
      "Review API assertions against the contract"
    ] },
    { n: 6, title: "Intermittent failures", hours: 11, lessons: [
      "Use traces and network evidence to investigate",
      "Control response order and add a regression check"
    ] },
    { n: 7, title: "Capstone", hours: 14, lessons: [
      "Plan coverage from a feature brief",
      "Submit and review a release recommendation",
      "Optional: evaluate a shop support assistant"
    ] }
  ],
  ready: {
    "m01-l01": { q: 1, min: 10 },
    "m01-l02": { q: 1, min: 10 },
    "m01-l03": { q: 1, min: 45 },
    "m01-l04": { q: 1, min: 20 },
    "m02-l01": { q: 1, min: 25 },
    "m02-l02": { q: 1, min: 45 },
    "m03-l01": { q: 1, min: 30 },
    "m03-l02": { q: 1, min: 30 },
    "m04-l01": { q: 1, min: 85 },
    "m04-l02": { q: 1, min: 35 },
    "m04-l03": { q: 1, min: 40 },
    "m04-l04": { q: 2, min: 50 },
    "m05-l01": { q: 3, min: 75 },
    "m05-l02": { q: 1, min: 60 },
    "m06-l01": { q: 1, min: 55 },
    "m06-l02": { q: 1, min: 65 },
    "m07-l01": { q: 1, min: 60 },
    "m07-l02": { q: 1, min: 50 },
    "m07-l03": { q: 1, min: 120 }
  }
};
