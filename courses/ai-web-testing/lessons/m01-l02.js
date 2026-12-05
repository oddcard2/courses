Course.lesson({
  id: "m01-l02",
  questions: [
    {
      id: "lab-evidence",
      type: "single",
      diff: 1,
      stem: "<p>You answered the quiz correctly. In the lab, an out-of-stock checkout was rejected, but you skipped checking the order history. The requirement says the rejected checkout must leave order state unchanged. What evidence do you still need?</p>",
      options: [
        ["The order history before and after the rejected request.", "The comparison shows whether the rejected checkout changed the order state."],
        ["A second copy of the quiz result.", "The quiz result shows how you answered a question. It gives no evidence of what happened in this run."],
        ["The rejection message alone.", "The rejection message shows what the shop returned. A defect could still have written an order."]
      ],
      correct: [0],
      explain: "<p>Check the order history against its starting state. Once you can explain what each check shows, decide whether to repeat the lab or continue.</p>"
    }
  ]
});
