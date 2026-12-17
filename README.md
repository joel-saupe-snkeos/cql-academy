# CQL Academy

A mobile-first app for learning FHIR Clinical Quality Language (CQL). It has a 10-lesson crash course,
12 deep dives, quizzes, flashcards, "predict the result" drills, an exam mode and an interactive
Timing Lab for interval operators.

No dependencies and no framework: plain HTML, CSS and ES modules, plus a few Node scripts.

## Build

```bash
npm run build
```

This checks the content, then writes `dist/`:

- `dist/index.html`: the whole app in one self-contained file (styles, code and every lesson inlined).
  Upload this file as a claude.ai artifact, or open it straight from disk.
- `dist/manifest.webmanifest`, `dist/sw.js`, `dist/icons/`: host the `dist/` folder on any HTTPS static
  host (GitHub Pages, Netlify, Cloudflare Pages…) and it becomes an installable PWA that works offline.

Progress is stored in `localStorage` when hosted, in artifact storage when the artifact supports it,
and in memory otherwise. Installing and offline mode only work when the app is hosted, not inside an artifact.

## Develop

```bash
npm run dev       # source version at http://localhost:5181 (edits show on reload)
npm run preview   # built dist/ at http://localhost:5180 (service worker active)
npm run check     # validate lesson Markdown, quizzes, cards and links
npm run icons     # regenerate icons/
```

## Layout

| Path | What |
|---|---|
| `content/course.json` | Tracks, lesson order, titles, card decks |
| `content/lessons/*.md` | Lessons, in the Markdown dialect described in `content/FORMAT.md` |
| `content/cards/*.json` | Flashcards |
| `content/glossary.json`, `cheatsheet.md`, `resources.md` | Reference pages |
| `js/` | App code: router and views (`app.js`), Markdown renderer, highlighter, quiz, Timing Lab, storage |
| `css/app.css` | All styles, light and dark |
| `pwa/` | Manifest and service worker templates copied into `dist/` |
| `scripts/` | Build, content checker, icon generator, local server |

## Editing content

Lessons are Markdown with two extra blocks: `reveal` (a hidden answer) and `quiz` (multiple choice).
`content/FORMAT.md` covers the syntax, the voice, and the spec facts the lessons were checked against.
Run `npm run check` after editing.

CQL and FHIR are trademarks of HL7 International. This project isn't affiliated with HL7.
