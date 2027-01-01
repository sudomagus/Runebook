// The home page: filters by topic and kind, kept in the address so a filtered view can be shared.
(() => {
  const body = document.body;
  const all = (selector) => [...document.querySelectorAll(selector)];
  const one = (selector) => document.querySelector(selector);

  const tiles = all('.rb-tile');
  const topics = all('.rb-topics [data-topic]');
  const options = all('.rb-pick [data-topic]');
  const kinds = all('.rb-kinds [data-kind]');
  const trigger = one('.rb-pick .ui-selc__trigger');
  const list = one('#rb-pick-list');
  const empty = one('.rb-home .ui-estc');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const state = { topic: '', kind: 'all' };

  const matches = (tile, topic) =>
    (state.kind === 'all' || tile.dataset.kind === state.kind) &&
    (!topic || tile.dataset.topics.split(' ').includes(topic));

  // A large and a tall tile, then rows of three. What is left over shares the last row.
  function sizeOf(position, count) {
    if (count === 1) return 'wide';
    if (position < 2) return position ? 'tall' : 'large';
    const left = (count - 2) % 3;
    if (position < count - left) return 'small';
    return left === 1 ? 'wide' : 'half';
  }

  function readAddress() {
    const query = new URLSearchParams(location.search);
    const known = (items, key, value) => items.some((item) => item.dataset[key] === value);
    state.topic = known(topics, 'topic', query.get('topic')) ? query.get('topic') : '';
    state.kind = known(kinds, 'kind', query.get('kind')) ? query.get('kind') : 'all';
  }

  function writeAddress() {
    const query = new URLSearchParams();
    if (state.topic) query.set('topic', state.topic);
    if (state.kind !== 'all') query.set('kind', state.kind);
    history.pushState(null, '', query.size ? `?${query}` : location.pathname);
  }

  function slidePill() {
    const on = kinds.find((item) => item.dataset.kind === state.kind);
    const pill = one('.rb-kinds .ui-segc__pill');
    pill.style.left = `${on.offsetLeft}px`;
    pill.style.right = `${on.parentElement.offsetWidth - on.offsetLeft - on.offsetWidth}px`;
    pill.style.opacity = 1;
  }

  function render() {
    const shown = tiles.filter((tile) => matches(tile, state.topic));
    tiles.forEach((tile) => { tile.hidden = !shown.includes(tile); });
    shown.forEach((tile, n) => { tile.dataset.size = sizeOf(n, shown.length); });
    const small = shown.filter((tile) => tile.dataset.size === 'small');
    small.forEach((tile, n) => tile.toggleAttribute('data-odd', n === small.length - 1 && n % 2 === 0));

    const topic = topics.find((item) => item.dataset.topic === state.topic);
    const name = topic.querySelector('.ui-tglc__label').textContent;
    for (const item of [...topics, ...options]) {
      const on = item.dataset.topic === state.topic;
      item.setAttribute(item.role === 'option' ? 'aria-selected' : 'aria-pressed', on);
      item.querySelector('.rb-topics__count').textContent = tiles.filter((tile) => matches(tile, item.dataset.topic)).length;
    }
    trigger.querySelector('.ui-selc__value').textContent = name;

    const kind = kinds.find((item) => item.dataset.kind === state.kind);
    for (const item of kinds) {
      item.setAttribute('aria-checked', item === kind);
      item.toggleAttribute('data-active', item === kind);
      item.tabIndex = item === kind ? 0 : -1;
    }
    slidePill();

    body.dataset.hue = topic.dataset.hue;
    body.dataset.pose = topic.dataset.pose;
    body.dataset.topic = state.topic;
    one('.rb-mast__text').textContent = (!state.topic && kind.dataset.text) || topic.dataset.text;
    empty.hidden = shown.length > 0;
    empty.querySelector('.ui-estc__title').textContent =
      `No ${state.kind === 'repost' ? 'reposts' : 'originals'} on ${name.toLowerCase()} yet`;
  }

  function show(change) {
    if (Object.entries(change).every(([key, value]) => state[key] === value)) return;
    Object.assign(state, change);
    writeAddress();
    if (document.startViewTransition && !calm.matches) document.startViewTransition(render);
    else render();
  }

  // The topics fold into this listbox on narrow screens.
  let at = 0;
  const isOpen = () => !list.hidden;
  function point(position) {
    at = position;
    options.forEach((option, n) => option.toggleAttribute('data-at', n === at));
    trigger.setAttribute('aria-activedescendant', options[at].id);
    const glow = list.querySelector('.ui-selc__glow');
    glow.style.height = `${options[at].offsetHeight}px`;
    glow.style.transform = `translateY(${options[at].offsetTop}px)`;
  }
  function toggleList(open) {
    list.hidden = !open;
    trigger.setAttribute('aria-expanded', open);
    trigger.parentElement.toggleAttribute('data-open', open);
    if (open) point(options.findIndex((option) => option.dataset.topic === state.topic));
    else trigger.removeAttribute('aria-activedescendant');
  }
  function pick(option) {
    toggleList(false);
    show({ topic: option.dataset.topic });
  }
  function pickByKey(event) {
    const last = options.length - 1;
    const target = { ArrowDown: Math.min(at + 1, last), ArrowUp: Math.max(at - 1, 0), Home: 0, End: last }[event.key];
    if (!isOpen()) {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      toggleList(true);
    } else if (target !== undefined) point(target);
    else if (event.key === 'Enter' || event.key === ' ') pick(options[at]);
    else if (event.key === 'Escape') toggleList(false);
    else {
      if (event.key === 'Tab') toggleList(false);
      return;
    }
    event.preventDefault();
  }
  trigger.addEventListener('click', () => toggleList(!isOpen()));
  trigger.addEventListener('keydown', pickByKey);
  options.forEach((option, n) => {
    option.addEventListener('pointermove', () => point(n));
    option.addEventListener('click', () => pick(option));
  });
  document.addEventListener('pointerdown', (event) => {
    if (isOpen() && !trigger.parentElement.contains(event.target)) toggleList(false);
  });

  topics.forEach((item) => item.addEventListener('click', () => show({ topic: item.dataset.topic })));
  kinds.forEach((item, n) => {
    item.addEventListener('click', () => show({ kind: item.dataset.kind }));
    item.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = kinds[(n + step + kinds.length) % kinds.length];
      next.focus();
      show({ kind: next.dataset.kind });
    });
  });
  empty.querySelector('button').addEventListener('click', () => show({ kind: 'all' }));
  addEventListener('popstate', () => { readAddress(); render(); });
  addEventListener('resize', slidePill);
  document.fonts?.ready.then(slidePill);

  readAddress();
  render();
})();
