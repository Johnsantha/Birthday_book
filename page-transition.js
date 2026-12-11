(function () {
  const EXIT_DURATION_MS = 600;
  let navigating = false;

  window.navigateWithTransition = function (url) {
    if (navigating) return;
    navigating = true;
    document.documentElement.classList.add("is-leaving");

    const reducedMotion = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(function () {
      window.location.assign(url);
    }, reducedMotion ? 0 : EXIT_DURATION_MS);
  };

  window.addEventListener("pageshow", function () {
    navigating = false;
    document.documentElement.classList.remove("is-leaving");
  });
})();
