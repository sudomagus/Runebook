// On an article: copy buttons, the current section in the contents, moving figures and Mermaid diagrams.
const MERMAID = 'https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.esm.min.mjs';

for (const button of document.querySelectorAll('.ui-codec__copy')) {
  button.addEventListener('click', async () => {
    const lines = [...button.closest('.ui-codec').querySelectorAll('.ui-codec__text')];
    await navigator.clipboard.writeText(lines.map((line) => line.textContent).join('\n'));
    button.dataset.copied = 'true';
    setTimeout(() => delete button.dataset.copied, 1600);
  });
}

followContents();
// In a page prepared ahead of the click, figures wait until the reader opens it.
if (document.prerendering) document.addEventListener('prerenderingchange', showFigures, { once: true });
else showFigures();

function showFigures() {
  startFigures();
  drawDiagrams();
}

function followContents() {
  const links = [...document.querySelectorAll('.rb-toc .rb-jump')];
  const inline = document.querySelector('.rb-inline-toc');
  inline?.addEventListener('click', (event) => { if (event.target.closest('a')) inline.open = false; });
  if (!links.length) return;

  const headings = links.map((link) => document.getElementById(link.hash.slice(1)));
  const end = document.querySelector('.rb-next');
  let queued = false;
  function track() {
    queued = false;
    const ended = end.getBoundingClientRect().top < innerHeight * 0.8;
    const at = ended ? links.length - 1 : headings.findLastIndex((heading) => heading.getBoundingClientRect().top < 180);
    links.forEach((link, n) => (n === at ? link.setAttribute('aria-current', 'location') : link.removeAttribute('aria-current')));
  }
  addEventListener('scroll', () => {
    if (!queued) requestAnimationFrame(track);
    queued = true;
  }, { passive: true });
  track();
}

// A figure that moves starts when it is well into the screen, see article.css.
function startFigures() {
  const inView = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      inView.unobserve(target);
      target.dataset.seen = '';
    }
  }, { rootMargin: '0px 0px -25%' });
  document.querySelectorAll('.rb-fig').forEach((figure) => inView.observe(figure));
}

// Mermaid is large, so it loads only when a diagram comes near the screen.
function drawDiagrams() {
  const figures = [...document.querySelectorAll('.rb-mermaid')];
  if (!figures.length) return;
  const drawn = new Set();
  const near = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      near.unobserve(target);
      drawn.add(target);
      draw(target);
    }
  }, { rootMargin: '800px' });
  figures.forEach((figure) => near.observe(figure));
  new MutationObserver(() => drawn.forEach(draw)).observe(document.documentElement, { attributeFilter: ['data-theme'] });
}

let count = 0;
async function draw(figure) {
  const source = figure.querySelector('.rb-mermaid__source');
  try {
    const { default: mermaid } = await import(MERMAID);
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', look: 'classic', theme: 'base', themeVariables: mermaidColors() });
    const { svg } = await mermaid.render(`rb-diagram-${++count}`, source.textContent);
    const canvas = figure.querySelector('.rb-mermaid__canvas') ?? document.createElement('div');
    canvas.className = 'rb-mermaid__canvas';
    canvas.innerHTML = svg;
    const drawing = canvas.firstElementChild;
    // A wide diagram shrinks a little to fit, then scrolls, so its text stays readable.
    drawing.style.minWidth = `${parseFloat(drawing.style.maxWidth) * 0.75}px`;
    drawing.role = 'img';
    drawing.ariaLabel = figure.querySelector('figcaption')?.textContent ?? 'Diagram';
    source.before(canvas);
    source.hidden = true;
  } catch (error) {
    console.error('This diagram could not be drawn, its source is shown instead.', error);
  }
}

// Mermaid computes with colors, so the tokens are resolved to plain values first.
function mermaidColors() {
  const probe = document.createElement('i');
  document.body.append(probe);
  const color = (value) => {
    probe.style.color = value;
    const canvas = new OffscreenCanvas(1, 1).getContext('2d');
    canvas.fillStyle = getComputedStyle(document.body).backgroundColor;
    canvas.fillRect(0, 0, 1, 1);
    canvas.fillStyle = getComputedStyle(probe).color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  };
  const surface = color('var(--aui-subtle)');
  const ink = color('var(--aui-ink)');
  const line = color('var(--rb-quiet)');
  const edge = color('var(--aui-border-strong)');
  const note = color('var(--aui-warning-soft)');
  const page = color('var(--rb-page)');
  probe.remove();
  return {
    darkMode: document.documentElement.dataset.theme === 'dark',
    fontFamily: getComputedStyle(document.body).fontFamily,
    fontSize: '14px',
    background: page,
    primaryColor: surface, primaryTextColor: ink, primaryBorderColor: edge,
    secondaryColor: surface, tertiaryColor: page, tertiaryBorderColor: edge,
    lineColor: line, textColor: ink, edgeLabelBackground: page,
    actorBkg: surface, actorBorder: edge, actorTextColor: ink, actorLineColor: edge,
    signalColor: line, signalTextColor: ink, labelBoxBkgColor: surface, labelBoxBorderColor: edge,
    noteBkgColor: note, noteBorderColor: edge, noteTextColor: ink,
    activationBkgColor: surface, activationBorderColor: edge,
  };
}
