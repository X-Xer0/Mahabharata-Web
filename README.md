<p align="center">
  <img src="icon.svg" width="96" alt="Mahabharata-Web logo">
</p>

<h1 align="center">Mahabharata-Web</h1>

<p align="center">A web reader with a one-paragraph summary for every page of Bibek Debroy's Mahabharata translation.</p>

<p align="center"><a href="https://x-xer0.github.io/Mahabharata-Web/"><strong>Open the live site</strong></a></p>

---

[Quick start](#quick-start) · [Reading](#reading) · [Project layout](#project-layout) · [License](#license)

---

This site presents all 3,723 PDF pages of Bibek Debroy's Mahabharata
translation (Penguin Books, based on the Bhandarkar critical edition), one
summary paragraph per page. Alongside the summaries it keeps a public ledger
of people, places, and timeline entries traced page by page, plus a Bhagavad
Gita section. It is for private study and reading, with no account and no
tracking.

## Quick start

There is no build step: the reader is plain HTML, CSS, and JavaScript. Serve
the folder with any static server and open it in a browser:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. A local server is needed because the later
volumes and the Gita data are loaded on demand; the service worker also only
runs over http, and it is what lets the site work offline after the first
visit and install like an app where supported.

To check the data files, with Node.js installed:

```bash
node tools/smoke.js
node tools/smoke_dom.js
```

## Reading

- One summary paragraph for each of the 3,723 pages, across [data](data)
  volumes 1 to 10, with volume switching, previous/next, arrow keys, and
  go-to-page controls
- Full-text search across all pages, plus bookmarks and reading progress
  kept in your browser
- Text-size controls and parchment / evening-lamp themes, and printing of
  the current page
- The ledger in `data/ledger.js`: 483 people, 186 places, and 347 timeline
  entries, with the 13-name main line traced on pages 14–15
- The Bhagavad Gita in `data/gita.js`: all 700 verses and 18 chapters in
  Sanskrit with transliteration and English or Hindi translation, matching
  PDF pages 1247–1279 of the printed set
- Deep links such as `#p3723` for a page and `#gita-2-47` for a Gita verse

Attribution and rights for the summaries and the Gita dataset are recorded
in [NOTICE](NOTICE).

## Project layout

```
Mahabharata-Web/
├── assets/            # reader code: app.js and style.css
├── data/              # vol01.js … vol10.js, ledger.js, gita.js
├── tools/             # data checks and the Gita data builder
├── index.html         # the reader page
├── sw.js              # service worker for offline reading
└── icon.svg           # site icon
```

## License

MIT License. See [LICENSE](LICENSE). As stated in that file, the licence
covers the reader software only; the page summaries in `data/` are based on
Bibek Debroy's copyrighted translation and are not covered by it — see
[NOTICE](NOTICE) for their terms.
