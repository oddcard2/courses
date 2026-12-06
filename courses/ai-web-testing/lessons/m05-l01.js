Course.lesson({
  id: "m05-l01",
  questions: [
    {
      id: "rejected-order-state",
      type: "single",
      diff: 1,
      stem: "<p>After one valid mug order, the tote request returns HTTP 409. Which evidence shows that the rejected request left the same order history?</p>",
      options: [
        ["The shop shows one order with the same ID before and after the rejection.", "The count and matching ID show the same order is present."],
        ["The response contains OUT_OF_STOCK.", "The error identifies the rejection. The server could still have changed the saved orders."],
        ["The shop shows one order after the rejection.", "A count alone could stay at one even if a new record replaced the original."]
      ],
      correct: [0],
      explain: "<p>Compare both count and ID before and after the rejected request. The API test checks the saved state as well as the response.</p>"
    },
    {
      id: "stock-preserved",
      type: "single",
      diff: 1,
      stem: "<p>A checkout was rejected and the original order is still present. How would you detect a partial inventory change?</p>",
      options: [
        ["Compare stock for each SKU before and after the request.", "This detects a deduction on any line."],
        ["Read the order ID again.", "An inventory deduction can occur without a new order."]
      ],
      correct: [0],
      explain: "<p>Order history and stock are separate effects of checkout. Observe both.</p>"
    },
    {
      id: "browser-shipping-evidence",
      type: "single",
      diff: 1,
      stem: "<p>The checkout review is visible. The API reports 500 cents shipping, but the review displays $0.00 for one $49.99 mug. Which browser assertion catches the defect?</p>",
      options: [
        ["Check that the checkout review is visible.", "The review opened successfully. Its visibility says nothing about the fee."],
        ["Check that the Shipping value in the review is $5.00.", "This compares the value the user sees with the required fee for that cart."],
        ["Check the HTTP status of the checkout API request.", "The API response and the review are different observations. The response can be correct while the review shows the wrong fee."]
      ],
      correct: [1],
      explain: "<p>Keep the expected fee at $5.00 in both runs. The assertion should fail on the planted build and pass with corrected shipping.</p>"
    }
  ]
});
