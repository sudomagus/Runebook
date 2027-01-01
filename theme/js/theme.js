// Runs in the head, before the first paint: the saved choice, or what the system prefers.
(() => {
  let theme;
  try { theme = localStorage.getItem('theme'); } catch { /* storage can be blocked */ }
  document.documentElement.dataset.theme =
    theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
})();
