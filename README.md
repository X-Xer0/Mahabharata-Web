# The Mahabharata — One Page at a Time

**Live site:** https://x-xer0.github.io/mahabharata-reader/

A calm, book-like web reader with **one paragraph summary for every one of
the 3723 PDF pages** of Bibek Debroy's Mahabharata translation (Penguin
Books; text based on the Bhandarkar critical edition), plus a public
continuity ledger of people, places and timeline grown page by page as
the summaries were written.

## Read it

Just open the live site above — no account, no tracking, works offline
after the first visit (service worker), and installs like an app via
"Add to Home screen" where supported. Deep links work too:
`…/mahabharata-reader/#p3723` opens the final page.

Everything also works straight from disk: open `index.html` in any
browser (no server, no build step). Volumes 2–10 load lazily on demand,
so the first paint is fast; switching volumes, jumping, and searching
across all 3723 pages load what they need automatically.

Special section: the **Bhagavad Gita** tab reads the Song Celestial in
the original Sanskrit (Devanagari, with optional IAST transliteration)
beside an English or Hindi translation for every one of its 700 verses
(18 chapters) — see `NOTICE` for dataset attribution. Deep links such
as `#gita-2-47` open a specific verse.

Extras for reading: a **♪ Tanpura** toggle weaves a soft, synthesised
tanpura drone (Web Audio, no audio files) under your reading at
near-zero volume, automatically ducking while the Gita is narrated.
In the Gita view, **Listen** (per verse) and **Play chapter** narrate
the Sanskrit aloud with your device's Hindi voice — the closest free
Sanskrit pronunciation available on-device, with the current verse
highlighted as it plays.

Controls: volume switcher (Volumes 1–10), Previous/Next (arrow keys
too), go-to-PDF-page, full-text search, bookmarks and reading progress
(kept in your browser), text size, parchment / evening-lamp themes, and
print of the current page only.

## Coverage

| Volume | PDF pages | Contents |
|---|---|---|
| 1 | 1–276 | Sections 1–15 (story ends 226) |
| 2 | 277–551 | Sections 16–32 |
| 3 | 552–882 | Sections 33–44 |
| 4 | 883–1185 | Sections 45–59 |
| 5 | 1186–1496 | Sections 60–66 (incl. Bhagavad Gita, Bhishma-vadha) |
| 6 | 1497–1767 | Sections 67–72 |
| 7 | 1768–2253 | Sections 73–77 (war ends) |
| 8 | 2254–2988 | Sections 78–86 (part) |
| 9 | 2989–3356 | Sections 86–87 (part) |
| 10 | 3357–3723 | Sections 87–95 (to Svargarohana, the end) |

Each volume is followed by its preview, acknowledgements, endnotes and
imprint, so the count is exactly the PDF's 3723 pages. The ledger holds
483 people, 186 places and 347 timeline entries (see the People /
Places / Timeline views), with the 13-name main line
Soma … Janamejaya traced on PDF pages 14–15.

## How it was made

One summary paragraph per PDF page, page-bound: every capitalised name
and every number in a summary appears on that source page (checked by
script per 25-page chunk), plain modern English in source order, PDF
spellings kept exactly (Droupadi, not Draupadi), image pages described
from the rendered page without naming uncaptioned figures. See
`NOTICE` for attribution and rights.

## Development

No build step, no dependencies — plain HTML/CSS/JS (`index.html`,
`assets/`, `data/`). Node is only needed for the checks:

```bash
for f in data/*.js assets/*.js sw.js tools/*.js; do node --check "$f"; done
node tools/smoke.js       # data integrity: 3723 pages, ledger refs, main line
node tools/smoke_dom.js   # real app.js in a fake DOM: navigation, lazy volumes, search, storage failure
```

CI (`.github/workflows/ci.yml`) runs the same checks on every push, and
`.github/workflows/pages.yml` deploys the site to GitHub Pages on every
push to `main`. To update content: edit/add a `data/volNN.js`, bump
`CACHE_VERSION` in `sw.js`, push.

## License

Reader software: MIT (see `LICENSE`). Page summaries: see `NOTICE` —
non-commercial reading use; underlying translation © Bibek Debroy /
Penguin Books. The source PDF is not included in this repository.
