# Flag Quest Implementation Plan

> **For agentic workers:** use superpowers:executing-plans, task by task.

**Goal:** a local, working Flag Quest: sync, admin page, gallery and timeline.
**Architecture:** pure logic in `lib/`, thin handlers in `api/`, static pages. State is `data/quest.json` plus photo copies in `data/photos/`.
**Tech Stack:** Node, `node:test`, `@anthropic-ai/sdk` (only dependency), VEXIL's stylesheet and fonts.
**Spec:** `docs/superpowers/specs/2026-12-30-flag-quest-design.md`

## Global Constraints
- `data/` and `.env.local` are git-ignored. Only `catalog.json` is generated into the repo.
- Photo record: `{id, url, takenAt, tzOffset, removed, guess: {flags, note}|null, flags: [{name, vexilId, role}], place, status}`.
  `role` is `main` or `background`; `status` is `review` or `published`.

## Review Focus
- Names shared by two flags (Georgia): never pick one silently.
- Album page changes shape, or comes back empty: nothing is removed.
- Daniel saves while a sync runs: his save survives.
- A photo ID used as a file path: only known IDs are served.
- A flag seen only in the background: it gets one entry; once it has its own photo, that takes over.

## Tasks
- [ ] **1. Catalog** `lib/catalog.js`: `normalize(s)`, `resolveFlag(text) -> {name, vexilId} | {ambiguous: [labels]}`, `flagById(id)`; `scripts/build-catalog.js`
- [ ] **2. Entries** `lib/quest.js`: `buildEntries(photos)`, `buildTimeline(photos)`, `publicView(photos)`
- [ ] **3. Album and store** `lib/album.js`: `readAlbum(url)`, `parseItems(rows)`; `lib/store.js`: `load()`, `update(fn)`
- [ ] **4. Sync** `lib/sync.js`: `mergeAlbum(state, items)`, `applyGuess(photo, guess)`, `syncAlbum()`; `lib/identify.js`: `identify(jpeg)`
- [ ] **5. Sign-in and handlers** `lib/auth.js`, `api/**`, `scripts/serve.js`
- [ ] **6. Pages** `index.html`, `auth.html`, `app.js`, `admin.js`, `quest.css`
- [ ] **7. Import first-pass guesses for the existing photos, then check in a browser**
