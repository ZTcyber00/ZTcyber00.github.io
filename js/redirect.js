(function () {
  var params = new URLSearchParams(window.location.search);
  var rawId = (params.get("id") || "").trim();
  var safeId = /^[a-z0-9-]+$/i.test(rawId) ? rawId : "";
  window.location.replace(safeId ? "index.html#project/" + encodeURIComponent(safeId) : "index.html#projects");
})();
