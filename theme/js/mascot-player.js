// Plays the mascot on the home page. The pose follows attributes that other scripts set on the page.
(() => {
  const FRAME = 40; // milliseconds, the rig is drawn for 25 frames a second
  const SETTLED = 2.9; // seconds into a pose, a good moment for a still picture
  const SLEEP_AFTER = 45_000;
  const MASCOT_SHOWN = matchMedia('(min-width: 701px)'); // the same breakpoint as in library.css
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const svg = document.querySelector('.rb-mascot');
  const paths = [...svg.querySelectorAll('[data-ink]')];
  const rigUrl = document.currentScript.dataset.rig;
  const { body, documentElement: root } = document;
  let machine;
  let start;
  let last = 0;
  let frame;
  let visible = true;
  let asleep = false;
  let nap;

  function wantedPose() {
    if (body.dataset.search) return body.dataset.search === 'found' ? 'researching' : 'stuck';
    if (!body.dataset.topic && (asleep || root.dataset.theme === 'dark')) return 'sleeping';
    return body.dataset.pose;
  }

  const draw = (shapes) => paths.forEach((path) => path.setAttribute('d', shapes[path.dataset.ink]));

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - last < FRAME) return;
    last = now;
    draw(machine.frame((now - start) / 1000));
  }

  function update() {
    if (!machine) return;
    cancelAnimationFrame(frame);
    const pose = wantedPose();
    if (calm.matches) return draw(new SudomagusMascot.Machine(pose).frame(SETTLED));
    machine.set(pose, (performance.now() - start) / 1000);
    if (visible) frame = requestAnimationFrame(tick);
  }

  function stir() {
    clearTimeout(nap);
    nap = setTimeout(() => { asleep = true; update(); }, SLEEP_AFTER);
    if (asleep) { asleep = false; update(); }
  }

  function begin() {
    // Starts at the moment the picture in the page shows, so nothing jumps.
    machine = new SudomagusMascot.Machine('idle');
    start = performance.now() - SETTLED * 1000;
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(svg);
    const watch = new MutationObserver(update);
    watch.observe(root, { attributeFilter: ['data-theme'] });
    watch.observe(body, { attributeFilter: ['data-pose', 'data-topic', 'data-search'] });
    calm.addEventListener('change', update);
    for (const type of ['pointermove', 'keydown', 'scroll']) addEventListener(type, stir, { passive: true });
    stir();
    update();
  }

  function load() {
    if (!MASCOT_SHOWN.matches) return MASCOT_SHOWN.addEventListener('change', load, { once: true });
    const script = document.createElement('script');
    script.src = rigUrl;
    script.onload = begin;
    document.head.append(script);
  }
  function loadAfterPage() {
    if (document.readyState === 'complete') load();
    else addEventListener('load', load, { once: true });
  }
  // In a page prepared ahead of the click, he waits until the reader opens it.
  if (document.prerendering) document.addEventListener('prerenderingchange', loadAfterPage, { once: true });
  else loadAfterPage();
})();
