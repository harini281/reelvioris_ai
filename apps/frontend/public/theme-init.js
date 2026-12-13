// Applies the saved theme before first paint, so there is no flash of the wrong theme.
try {
  var s = JSON.parse(localStorage.getItem("rf-ui") || "{}").state || {};
  var t = s.theme || "dark";
  if (t === "system") t = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  document.documentElement.dataset.theme = t;
} catch (e) {}
