Course.lesson({
  id: "m04-l04",
  questions: [
    {
      id: "skill-inputs",
      type: "single",
      diff: 1,
      stem: "<p>You invoke the review skill with a test file. The reviewer assumes what the shop should do because it could not find the requirement. What should you do next?</p>",
      options: [
        ["Supply the relevant requirement and ask the reviewer to reassess the assertion.", "The requirement gives the reviewer evidence for the expected result."],
        ["Accept the finding if the suggested code looks plausible.", "Plausible code can check the wrong behavior when the expected result was guessed."],
        ["Ask the agent to edit the test and see if it passes.", "A passing test can still accept incorrect product behavior."]
      ],
      correct: [0],
      explain: "<p>Provide the relevant requirement and verify that the finding connects it to a specific assertion.</p>"
    },
    {
      id: "verify-finding",
      type: "single",
      diff: 1,
      stem: "<p>The skill says your out-of-stock test could pass while the Add to cart button is enabled. Your assertion checks only that the button is visible. What should you do?</p>",
      options: [
        ["Check the requirement, assert the disabled state, and rerun the test.", "This connects the assertion to the required behavior and verifies the edit."],
        ["Repeat the same visibility check after a wait.", "Waiting for the same condition leaves the enabled state unchecked."],
        ["Save the review finding as proof the regression works.", "A review finding identifies a risk. A test run supplies evidence about the revised assertion."]
      ],
      correct: [0],
      explain: "<p>Check the requirement, make the smallest correction, inspect the diff, and use the rerun as evidence.</p>"
    }
  ]
});
