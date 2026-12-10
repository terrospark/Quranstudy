// Runs before the app bundle. If the app has not replaced the loading note after 20 s (very slow
// network, an old browser, a blocked script), say so and point to the app stores.
(function () {
  setTimeout(function () {
    var boot = document.getElementById('jariya-boot');
    if (boot) boot.className = 'failed';
  }, 20000);
})();
