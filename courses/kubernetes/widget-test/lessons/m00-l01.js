(function () {
// Test lesson: starts every widget in the body (see assets/k8s-widgets.js).
Course.lesson({
  id: "m00-l01",
  setup() { K8s.start(); }
});
})();
