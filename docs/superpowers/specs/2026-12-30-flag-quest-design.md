# Flag Quest: design

**Why:** Daniel hunts for flags in the wild and takes a picture with each one. The photos live in a shared
Google Photos album. Flag Quest turns that album into a collection people can browse. Sister project to VEXIL.

## What it does
- **Timeline (public), the first view:** a histogram. Each month is a stack of little flags, oldest month on the left. Flags near the
  pointer swell, and the one under it springs open into its photo (`chart.js`). Filtering restacks the matches. Icons are
  VEXIL's flag images, or crops of Daniel's photos (`scripts/icons.py`).
- **Cards (public):** one card per flag, in VEXIL's card grid. The photo shows first; clicking swaps to
  the official flag, when VEXIL has one. Gray lines give the kind of place or group (`lib/kinds.js`), then place and date. Search and sorting. No categories.
- **Naming:** Daniel names unclear flags and gives places ("Quebec City", never an address) in the working session,
  the way new VEXIL flags are okayed. `scripts/name.js` saves the answers. The admin view is built but frozen
  (`frozen/`, 2026-12-30).
- **Sync:** reads the album daily and on demand. New photos get an automatic guess. Sure guesses publish
  themselves; the rest wait, unpublished.

## Rules
- The box takes the photo's shape. Long photos are trimmed to the stretch holding Daniel and the flag (`data/crops.json`), or evenly to 0.75–1.5 without one; a click shows them whole.
- Flag artwork: `art/index.json` by flag name (with its source), else VEXIL's image, else a crop of the photo.
- In the timeline only the touched column swells; the columns beside it stir a little and the rest stay put.
- One photo per flag, the one Daniel picks, else the oldest where the flag is alone,
  else the oldest. Other photos stay on file.
- The U.S., UK and France are too common: they count only in a photo with no other flag. Variants of a flag are separate entries.
- A background flag counts only if that flag has no photo where it is the main one; then its earliest photo is used.
- A photo that leaves the album leaves the site. Daniel's names and places are kept in case it returns.
- A sync that reads nothing, or finds most photos gone, changes nothing and reports an error.
- Automatic guesses never overwrite something Daniel saved.
- Unpublished photos and guesses never reach visitors. Neither do Google links, contributors or exact times.

## Constraints
- Same shape as VEXIL: static pages plus `api/` handlers.
- The repo will be public: no album link, keys, photos or account data in it.
- Google's official API cannot read the album, so sync reads the share link's page data. This can break.
- Identification uses Claude (`claude-opus-5-6`). With no key, new photos wait for Daniel.

## Approaches
1. **Read the share link, keep copies (chosen):** automatic; survives Google breakage with what it already has.
2. Google's Picker API: official, but Daniel must hand-pick photos every time.
3. Google Takeout exports: official and complete, but manual.

## Publishing
flagquest.vexil.me is a static copy: `scripts/build.js` gathers the pages, the published flags and only the images they use
into `.vercel/output`, and `vercel deploy --prebuilt --prod` sends it. The album is synced and flags are named on Daniel's
computer; nothing changes on the site until the next publish.

## Not now
Category view, adding pride flags to VEXIL.
