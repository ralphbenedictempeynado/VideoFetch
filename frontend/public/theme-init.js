// Applies the saved or system theme before first paint to avoid a flash. Loaded as a blocking script.
(function () {
  try {
    var t = localStorage.getItem('videofetch-theme');
    if (!t) t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    if (t === 'dark') document.documentElement.classList.add('dark');
  } catch (e) {
    /* storage unavailable */
  }
})();
