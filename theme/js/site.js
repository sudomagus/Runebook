// On every page: the theme switch and the search dialog.
(() => {
  const root = document.documentElement;
  const ICONS = {
    Articles: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h6M9 17h6',
    Topics: 'M4 11V4h7l9 9-7 7zM8 8h.01',
    Display: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  };

  function flipTheme() {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme;
    try { localStorage.setItem('theme', theme); } catch { /* storage can be blocked */ }
  }
  document.querySelector('[data-theme-toggle]').addEventListener('click', flipTheme);

  const dialog = document.querySelector('.rb-search');
  const input = dialog.querySelector('input');
  const list = dialog.querySelector('.ui-cmc__list');
  let index;
  let results = [];
  let selected = 0;

  const loadIndex = () => (index ??= fetch(dialog.dataset.index).then((response) => response.json()).catch(() => {
    index = undefined; // try again next time
    return { Articles: [], Topics: [] };
  }));

  async function openSearch() {
    if (dialog.open) return;
    input.value = '';
    dialog.showModal();
    await search();
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function resultRow(group, item, position) {
    const row = element(item.url ? 'a' : 'button', 'ui-cmc__item');
    row.id = `rb-result-${position}`;
    row.role = 'option';
    row.tabIndex = -1;
    if (item.url) row.href = item.url;
    else row.addEventListener('click', () => { item.run(); dialog.close(); });
    row.addEventListener('pointermove', () => select(position));
    row.innerHTML = `<span class="ui-cmc__icon"><svg viewBox="0 0 24 24" class="ui-cmc__glyph" aria-hidden="true"><path d="${ICONS[group]}"></path></svg></span>`;
    const text = element('span', 'ui-cmc__text');
    text.append(element('span', 'ui-cmc__name', item.name), element('span', 'ui-cmc__hint', item.hint));
    row.append(text);
    return row;
  }

  async function search() {
    const words = input.value.trim().toLowerCase().split(/\s+/);
    const display = `Switch to ${root.dataset.theme === 'dark' ? 'light' : 'dark'} mode`;
    const groups = { ...(await loadIndex()), Display: [{ name: display, hint: '', text: display.toLowerCase(), run: flipTheme }] };

    results = [];
    const pill = element('span', 'ui-cmc__pill');
    pill.dataset.lit = 'true';
    const inner = element('div', 'ui-cmc__inner');
    for (const [name, items] of Object.entries(groups)) {
      const found = items.filter((item) => words.every((word) => item.text.includes(word)));
      if (!found.length) continue;
      const group = element('div', 'ui-cmc__group');
      group.role = 'group';
      group.ariaLabel = name;
      group.append(element('span', 'ui-cmc__label', name));
      for (const item of found) {
        const row = resultRow(name, item, results.length);
        results.push(row);
        group.append(row);
      }
      inner.append(group);
    }
    if (results.length) list.replaceChildren(pill, inner);
    else list.replaceChildren(element('p', 'rb-search__none', `Nothing matches “${input.value.trim()}”. Try a topic, like agents or evals.`));
    document.body.dataset.search = results.length ? 'found' : 'none';
    select(0);
  }

  function select(position) {
    selected = position;
    results.forEach((row, n) => row.setAttribute('aria-selected', n === selected));
    const row = results[selected];
    if (!row) return input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-activedescendant', row.id);
    const pill = list.querySelector('.ui-cmc__pill');
    pill.style.height = `${row.offsetHeight}px`;
    pill.style.transform = `translateY(${row.offsetTop}px)`;
  }

  input.addEventListener('input', search);
  input.addEventListener('keydown', (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && results.length) {
      event.preventDefault();
      select((selected + step + results.length) % results.length);
      results[selected].scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      results[selected]?.click();
    }
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => delete document.body.dataset.search);

  const opener = document.querySelector('[data-search-open]');
  opener.addEventListener('click', openSearch);
  opener.addEventListener('pointerenter', loadIndex, { once: true });
  document.addEventListener('keydown', (event) => {
    const typing = event.target.closest?.('input, textarea, select, [contenteditable]');
    const shortcut = (event.key === 'k' && (event.metaKey || event.ctrlKey)) || (event.key === '/' && !typing);
    if (!shortcut) return;
    event.preventDefault();
    openSearch();
  });
  addEventListener('pageshow', (event) => { if (event.persisted && dialog.open) dialog.close(); });
})();
