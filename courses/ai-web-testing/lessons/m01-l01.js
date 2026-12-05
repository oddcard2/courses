Course.lesson({
  id: "m01-l01",
  questions: [
    {
      id: "checkout-expectation",
      type: "single",
      diff: 1,
      stem: "<p>AI drafts a checkout test with an expected shipping fee. What should you do before accepting that expectation?</p>",
      options: [
        ["Use the fee you see in the shop.", "The shop may have a defect. What you observe is evidence of actual behavior."],
        ["Compare the fee with the written checkout requirement.", "The requirement defines the expected fee for the test data."],
        ["Accept the fee if the test passes.", "A test can pass while checking the wrong expectation."]
      ],
      correct: [1],
      explain: "<p>Start with the written requirement. Use it to predict the fee for your test data, then compare the prediction with what the shop shows.</p>"
    }
  ]
});
