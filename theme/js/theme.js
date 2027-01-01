// Runs in the head, before the first paint: the saved choice, or what the system prefers.
(() => {
  function apply() {
    let theme;
    try { theme = localStorage.getItem('theme'); } catch { /* storage can be blocked */ }
    document.documentElement.dataset.theme =
      theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  apply();
  // A page prepared ahead of the click may predate a change of theme.
  if (document.prerendering) document.addEventListener('prerenderingchange', apply, { once: true });
})();
