# sohba.pxlmint.com (Vercel), with the old address kept

Branch `feat/custom-domain`, from `origin/main` cca6e72. Local commits only: nothing was
pushed, deployed or configured, and the live site is unchanged.

## What changed

| Area | Change |
|---|---|
| Base path | One variable, `NEXT_PUBLIC_BASE_PATH`: empty (root) by default, `/sohba` for the old address. `next.config.mjs` refuses a malformed value |
| `public/sw.js` | Takes its folder from its own address |
| `public/manifest.webmanifest` | Relative `start_url`, `scope` and icons; no `id`, so it equals `start_url`. Root: `/`. Old address: `/sohba/`, the same identity as before |
| `scripts/check-base.mjs` | Runs after every build (`postbuild`). Root: fails on any `/sohba` path. Old: fails on an address in the HTML without `/sohba` |
| Home, new address | One line on an empty first visit, opening the import in Settings; dismissed for good |
| Home, old address | «صُحبة انتقلت لعنوان جديد» card, only with `NEXT_PUBLIC_MOVED_TO`; «بعدين» hides it for a week |
| `vercel.json`, `package.json` | Static export settings and headers; Node `24.x` |
| Scripts, tests, README, `SERVICE_WORKER.md` | Both builds. CI covers the root build; run the `/sohba` build by hand before publishing it |

No `CNAME` file. The app has no canonical or Open Graph address, so none was added.

The worker and manifest get the base path from where they are served, not from a step that
rewrites them: same result, nothing to run, and `npm run dev` behaves like a build.

### "Data" for the restore line

Any `sohba.` key counts, except what appears without the person saving anything, and the
answer to the city question (`sohba.place.v1`, `sohba.place.declined`). That question is the
first thing a returning user sees; answering it should not take the offer away.

## Moving the data

Tested: every key and collection filled in a cca6e72 build at `/sohba/`, exported with its
own button, imported into the root build on another origin. Chromium and WebKit, merge and
replace. 21 settings and 5 collections arrived equal.

**The backup does not carry:**

- `sohba.friday.v2`: this week's Friday checklist. Tick it again.
- The date of the last backup and the reminder's state (`sohba.mine.backup`): starts fresh.
- `sohba.theme.resolved` (recalculated), `sohba.adhan.fired` and `sohba.mine.persist-asked`
  (internal notes).
- Damaged data set aside (`*.bak.*`).
- Browser permissions (location, notifications), offline copies and the home-screen icon.

Two things to tell the person:

- **iPhone:** an app on the home screen has its own storage, apart from Safari. Export from
  inside the old installed app; add the new one to the home screen, then import inside it.
- **Merge keeps what the device already has.** If a city or a setting was chosen on the new
  address before importing, «بدّل» takes the file's instead.

## Vercel project settings

| Setting | Value |
|---|---|
| Repository | `mohamedatefdesign/sohba` |
| Production branch | `main` |
| Root directory | `./` |
| Framework preset | Next.js |
| Install command | `npm ci` (from `vercel.json`) |
| Build command | `npm run build` (from `vercel.json`; `next build` alone would skip the check) |
| Output directory | leave at the default, no override |
| Node.js version | 24.x (`engines.node` overrides the project setting) |
| Environment variables | **none**. Do not set `NEXT_PUBLIC_BASE_PATH` or `NEXT_PUBLIC_MOVED_TO` |
| Analytics, Speed Insights | off |
| Domain | `sohba.pxlmint.com` |

## Switch order

1. Review and merge. Merging does not publish GitHub Pages (that is the `gh-pages` branch).
   The README's main link points to the new address, so continue the same day.
2. Create the Vercel project with the table above and deploy.
3. On the `*.vercel.app` address: open a deep link (`/quran/`), a wrong one (our 404, status
   404), check `curl -I <address>/sw.js` for `must-revalidate`, install, go offline.
4. Add the domain in Vercel; at the DNS provider add the `CNAME` record for `sohba` with the
   value Vercel shows. Wait for HTTPS and open it on a phone.
5. Only then publish the old address again, with the card:

        NEXT_PUBLIC_BASE_PATH=/sohba NEXT_PUBLIC_MOVED_TO=https://sohba.pxlmint.com npm run build

   On Windows flatten `out/` (below), then publish `out/` to `gh-pages` as before. In
   git-bash on another machine add `MSYS_NO_PATHCONV=1`, or `/sohba` is rewritten.
6. Export on the old address, import on the new one, compare a few things.

`flatten-next.mjs` is not in this repository; the copy used is in the Tech Lead's
`engineering-decision-council` skill, `scripts/`.

## The way back

- **Stop sending people over:** publish the old address again without `NEXT_PUBLIC_MOVED_TO`.
  The card is gone. The old address never stopped working.
- **Data saved on the new address** comes back the same way: export there, import on the old.
- **Retiring the new address:** first deploy `KILL = true` in `public/sw.js` on Vercel and
  leave it for weeks (see `SERVICE_WORKER.md`), then remove the domain and the DNS record.
  Without it, installed copies keep opening their saved pages.
- **The code:** revert the merge commit.

## Results

- From a clean export of the commit, after `npm ci`: typecheck clean, 968 tests passed at the
  root and 968 with `/sohba`, both builds pass `check-base`, `bare-scan` runs on both
  (home, first visit). No local import differs from its file in letter case.
- `scripts/radio-check.mjs` follows the variable too but was not run: no `ffmpeg.exe` here.
- Root build, served with the headers, slash redirect and 404 of `vercel.json` imitated by a
  local server, Chromium and WebKit, 393 and 1366: every route by direct open (169: Chromium
  393, WebKit 1366), the main ones in all four; in-app navigation, back and forward with no
  reload; `__next` prefetch all 200; 404; fonts, photo, Quran and hadith data, share image,
  print booklet, manifest, offline after one visit; no console errors; no request to `/sohba`.
- Dhikr audio: plays in Chromium. Headless WebKit on Windows asked for no file, for
  cca6e72 too: check on an iPhone.
- `/sohba` build: worker scope, cache names, install identity and offline as cca6e72; no card.
  A browser holding cca6e72 takes the new worker and keeps its data.
- Five screens (home, times, adhkar, more, settings), both browsers, both widths, root and
  `/sohba` builds against cca6e72: identical. Where pixels differed (home and times in
  Chromium 393, settings at 1366), cca6e72 compared with itself differs in the same way.
- WebKit sometimes reported no saved surah after a worker update; it did so with cca6e72
  updating to itself as well.
- A first visit on a phone moves down 120px when the city question appears. cca6e72 does the
  same; the new line adds no movement (within 1px).

Screenshots: the Tech Lead's scratch, `sohba-domain/shots/`.

## Not verified

- **No Linux build here** (Docker Desktop would not start). Vercel builds on Linux; CI, which
  runs on Ubuntu, is the first proof on the pull request.
- **Nothing ran on Vercel.** The headers, redirect and 404 were imitated, so step 3 matters.
- Nothing downloads at build time, by reading the code: fonts and data are committed, there is
  no `next/font`, and `scripts/fetch-*` are run by hand. It was not tried without a network.
- No physical iPhone or Android phone.
