/* Widget test page for Kubernetes on Two VMs (catalog.js). Not part of the course: it exists to check
 * assets/k8s-widgets.js on the shared engine (T-005). Its own storeKey keeps test values apart from the
 * course's real saved data. */
window.COURSE = {
  version: "1",
  title: "Kubernetes widgets · test page",
  storeKey: "k8s-widget-test",
  home: {
    eyebrow: "Test page",
    lede: "Every widget of the Kubernetes course running on the shared engine. Open the lesson below."
  },
  modules: [
    { n: 0, title: "Widget library", era: "", hours: 0, lessons: ["Every widget"] }
  ],
  ready: {
    "m00-l01": { q: 0, min: 10 }
  }
};
