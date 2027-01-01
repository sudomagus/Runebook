---
name: show-me
description: use when the user wants an article, or something explained with pictures, not with a wall of text
disable-model-invocation: true
---

# Show me

Help the reader understand the topic visually. Skip the preamble and keep prose brief. Pick the smallest view that makes the key point clear.
People come here when reading isn't working. What tires them is not the text, it is building the picture in their head while they read. Give them the picture, and the text becomes pleasant again.

Your habit will be to copy your source: code becomes pseudocode, a config becomes YAML, a system becomes a list of its parts. That is right when it reads in one glance. When it doesn't, you have left them the work they asked you to do.

So before choosing a format, find the one thing they are missing, and what someone who already gets it sees in their mind. Make that visible. It may be three lines of text, or an HTML figure where things have a place, a size, a movement. What has to be seen decides, not the effort.

Then explain it, as you would to a friend at a whiteboard. A picture shows what happens. Only words say why it is so, and what it changes for them. Take one idea at a time: say it, show it, say why it matters. Real sentences that follow each other from top to bottom, each next to its picture, not labels and captions, and not hidden behind a click.

Look at the article rendered before handing it over, as someone new to the topic. With only the pictures, do they see the idea? With only the text, is it a pleasant read? It needs both. Then open it for the user.

# In Runebook

What you make is an article: the text in `articles/<slug>.md`, and its facts in `runebook.yaml`.

## The two files

The Markdown starts with the first paragraph. The page takes the title, the description and the rest from the catalog, so don't repeat them:

```yaml
  - file: articles/my-article.md
    title: The point of the article in a few words
    description: One or two sentences on what the reader will understand afterwards.
    categories: [agents]   # ids from the top of the file, the first one gives the color
    date: 2027-01-31
    reading_time: 2        # the check tells you the right number
```

Use `##` sections whose headings say the point. Link another article by its file name: `[the other one](my-article.md)`.

A repost explains, in your own words, the one idea that makes somebody else's article worth reading. It is never a copy, and it leaves the rest to the original. Keep the title, shortened if it is over 70 characters, leave out `reading_time`, and say who wrote it:

```yaml
    repost:
      authors: [Ada Lovelace]
      source: example.org
      url: https://example.org/post
      published: 2026-12-31
```

## The pictures

**An HTML figure**, for anything that has a place, a size or a movement. It sits between two paragraphs, and both tags start their line:

```html
<figure class="rb-fig" aria-label="What the picture shows, for someone who can't see it">
<style>
.row { display: grid; grid-template-columns: 3fr 1fr; gap: var(--space-4); }
.part { padding: var(--space-8); border-radius: var(--aui-radius); background: var(--aui-subtle); color: var(--aui-ink); }
.new { background: var(--aui-success-soft); animation: arrive 1.2s var(--aui-ease) both; }
@keyframes arrive { from { opacity: 0; transform: translateX(24px); } }
</style>
<div class="row"><div class="part">…</div><div class="part new">…</div></div>
</figure>
```

- The `<style>` only reaches its own figure, so short class names are safe.
- Draw with the AUI design system. Colors, spacing and radii are the tokens in `design-system/tokens.css`, so the figure works in light and dark. Color carries meaning, such as a state or a data series; the rest is ink on a quiet surface with a hairline. Use `--aui-ink` for what must be read, sentence case, weights 400 and 500, no emoji.
- AUI also has ready-made pictures. `uv run runebook components` lists them, and `uv run runebook components ContextWindow` prints the markup of one. Use one when it shows your idea, not because it is there. Set its state with `data-*` attributes and leave its `ui-…` classes alone.
- It is 640px wide at most, and 340px on a phone. Text in an `<svg>` shrinks with the drawing, so keep its `viewBox` near 340 wide.
- Movement must explain something, like an order or a cause. It starts when the reader scrolls to the figure. Some readers turn it off, and then see the end state: make sure that shows the idea too. There are no scripts.
- Numbers you made up to explain are fine. Say that they are examples.
- Add a `<figcaption>` only for a source or a note. What matters belongs in the text around the picture.

**Code**, when the code itself is the thing to see. `mark` highlights the lines you talk about, and the `diff` language colors what changed. Wrap lines at 100 characters, and a phone shows about 40:

````md
```python title="agent.py" mark="3,6-7"
````

**Mermaid**, when who talks to whom, or what follows what, reads in one glance. Use short labels and three participants at most, or it gets too wide to read. The title describes it, and the site colors it:

````md
```mermaid title="The second edit overwrites the first"
````

## Before you hand it over

1. Run `uv run runebook check <slug>`. It takes well under a second and settles everything about format. Fix what it prints, and don't check those things by hand.
2. Start `uv run runebook serve` in the background and look at `http://localhost:8000/Runebook/articles/<slug>/` with the browser you have, on a wide and a 390px screen, in light and dark. Scroll from one picture to the next, since a full-page screenshot is too tall to read, and look at a moving one halfway and at its end. Ask the two questions above: only the pictures, then only the text. If you have no browser, say which pictures nobody has seen.
3. Spend the rest of your time on what is true. Open the sources, run the code, and add up the numbers in the pictures.
4. Give the user the link.
