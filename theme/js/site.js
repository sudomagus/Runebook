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
  const rows = new WeakMap(); // every item of the index keeps its row, so typing only rearranges them

  const loadIndex = () => (index ??= fetch(dialog.dataset.index).then((response) => response.json()).catch(() => {
    index = undefined; // try again next time
    return { Articles: [], Topics: [] };
  }));
  const displays = Object.fromEntries(['light', 'dark'].map((theme) => {
    const name = `Switch to ${theme} mode`;
    return [theme, [{ name, hint: '', text: name.toLowerCase(), run: flipTheme }]];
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

  function resultRow(group, item) {
    const row = element(item.url ? 'a' : 'button', 'ui-cmc__item');
    row.role = 'option';
    row.tabIndex = -1;
    if (item.url) row.href = item.url;
    else row.addEventListener('click', () => { item.run(); dialog.close(); });
    row.addEventListener('pointermove', () => { if (results[selected] !== row) select(results.indexOf(row)); });
    row.innerHTML = `<span class="ui-cmc__icon"><svg viewBox="0 0 24 24" class="ui-cmc__glyph" aria-hidden="true"><path d="${ICONS[group]}"></path></svg></span>`;
    const text = element('span', 'ui-cmc__text');
    text.append(element('span', 'ui-cmc__name', item.name), element('span', 'ui-cmc__hint', item.hint));
    row.append(text);
    return row;
  }

  async function search() {
    await fillList();
    document.body.dataset.search = results.length ? 'found' : 'none';
    select(0);
  }

  let listed; // what the list shows: the query, and the theme that the switch in it leads to
  async function fillList() {
    const query = input.value.trim();
    const words = query.toLowerCase().split(/\s+/);
    const groups = { ...(await loadIndex()), Display: displays[root.dataset.theme === 'dark' ? 'light' : 'dark'] };
    const key = `${groups.Display[0].name} ${query}`;
    if (key === listed) return;
    listed = index && key; // without an index the list is not complete yet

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
        if (!rows.has(item)) rows.set(item, resultRow(name, item));
        const row = rows.get(item);
        row.id = `rb-result-${results.length}`;
        results.push(row);
        group.append(row);
      }
      inner.append(group);
    }
    if (results.length) list.replaceChildren(pill, inner);
    else list.replaceChildren(element('p', 'rb-search__none', `Nothing matches “${query}”. Try a topic, like agents or evals.`));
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
  // The index is small, so the list is made ready once the page has nothing better to do.
  const whenIdle = () => (window.requestIdleCallback ?? setTimeout)(() => { if (!dialog.open) fillList(); });
  if (document.readyState === 'complete') whenIdle();
  else addEventListener('load', whenIdle, { once: true });
  document.addEventListener('keydown', (event) => {
    const typing = event.target.closest?.('input, textarea, select, [contenteditable]');
    const shortcut = (event.key === 'k' && (event.metaKey || event.ctrlKey)) || (event.key === '/' && !typing);
    if (!shortcut) return;
    event.preventDefault();
    openSearch();
  });
  // Browsers that can't prepare the next page on their own at least get it into their cache.
  if (!HTMLScriptElement.supports?.('speculationrules') && !navigator.connection?.saveData) {
    const fetched = new Set();
    const fetchPage = ({ target }) => {
      const link = target.closest?.('a[href]');
      if (!link || link.origin !== location.origin || link.pathname === location.pathname) return;
      const page = link.href.split('#')[0];
      if (!fetched.has(page)) fetch(page, { priority: 'low' }).catch(() => fetched.delete(page));
      fetched.add(page);
    };
    for (const type of ['pointerover', 'touchstart', 'focusin']) document.addEventListener(type, fetchPage, { passive: true });
  }

  addEventListener('pageshow', (event) => { if (event.persisted && dialog.open) dialog.close(); });
})();
