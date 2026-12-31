# Service worker (`public/sw.js`)

Registered by `components/ServiceWorker.tsx`, production builds only.

Scope is the folder the app is served from: `/` on sohba.pxlmint.com, `/sohba/` on the old
GitHub Pages address (`NEXT_PUBLIC_BASE_PATH=/sohba`). The registration takes it from the
build, and `sw.js` takes it from its own address, so the file is the same in both and nothing
edits it. The two are different origins: neither sees the other's worker, caches or storage.

## What is kept

| Request | Rule | Cache | Limit (entries) |
|---|---|---|---|
| HTML, router `.txt` payloads | network first (4s if a copy exists) | `sohba-pages-VERSION` | 400 |
| `_next/static/**` (hashed) | cache first | `sohba-static-VERSION` | 300 |
| icons, manifest, `mushaf/*.svg,json` | network first | `sohba-static-VERSION` | (same) |
| `quran/N.json`, hadith chapters and indexes | network first | `sohba-content-CONTENT_VERSION` | 280 |

Oldest entries go first. Never kept: audio, streams, range requests, anything from another
origin (mushaf pages and their fonts, adhan and recitation audio), `*-search.json`, `sw.js`.

Each adhkar chapter's text is in its own page and router payload, so a visited chapter works
offline. There are 132 of them: the page limit is high enough that reading them does not push
the other screens out.

## Updating

- A normal deploy needs no change here: HTML is network first and assets are hashed.
- Changed the caching rules? Bump `VERSION`. The new worker takes over at once
  (`skipWaiting` + `clients.claim`) and deletes older `sohba-` caches. Pages are not force-reloaded.
- Bump `CONTENT_VERSION` only to throw away saved surahs and hadith chapters.
- The old address shares its origin with other apps: only caches starting with `sohba-` are
  ever deleted. The prefix is the same on both addresses.
- On Vercel `vercel.json` makes the browser revalidate `sw.js` on every check.
- Retiring an address: ship the kill switch there first, while it still resolves.

## Kill switch

1. In `public/sw.js` set `const KILL = true;`.
2. Build and deploy as usual.

On each user's next visit the browser fetches the new `sw.js`, which deletes every `sohba-`
cache, unregisters itself and intercepts nothing. No reload is forced. Keep `KILL = true`
deployed for weeks, so rarely used installs see it. Do not just delete `sw.js`: a missing
file does not reliably remove an installed worker.

## Tests

`npx vitest run tests/pwa`
