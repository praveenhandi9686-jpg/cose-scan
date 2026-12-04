/* Applies the saved look before the page paints (no flash). Loaded in <head>. */
(function () {
  var v = localStorage.getItem("vibe") || "zine", t = localStorage.getItem("theme") || (v === "zine" ? "light" : "dark");
  document.documentElement.dataset.vibe = v; document.documentElement.dataset.theme = t;
})();
