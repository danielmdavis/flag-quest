# Flag Quest logo font: handoff

Task: switch the header logo and style menu from Unbounded to Flag Quest Display, and use the new favicon. Body text stays as it is.
The font files are already in place. No app code has been changed.

## Files

- `fonts/FlagQuestDisplay-Regular.woff2`: the web font
- `fonts/FlagQuestDisplay-OFL.txt`: its license, keep it with the font
- `docs/logo-font/FlagQuestDisplay-Regular.ttf`: for design tools or native builds
- `quest-favicon.png`: the star Q, 256px, transparent background
- `docs/logo-font/quest-favicon.svg`: vector version of the favicon
- `docs/logo-font/flag-quest-wordmark.svg`: outlined wordmark, uses `currentColor`

## Steps

1. Add to the end of `fonts/fonts.css`:

```css
/* Flag Quest Display: Hepta Slab Black with a star in the Q */
@font-face {
  font-family: "Flag Quest Display";
  font-style: normal;
  font-weight: 400;
  font-display: block;
  src: url(FlagQuestDisplay-Regular.woff2) format("woff2");
}
```

2. Add to the end of `quest.css`. It loads last, and these selectors override the per-theme logo rules in `styles.css`, which can stay unchanged:

```css
/* ---------- Logo ---------- */
:root header h1,
:root[data-theme] header h1,
:root[data-theme] header .logo-btn {
  font-family: "Flag Quest Display", var(--font-title);
  font-weight: 400;
  letter-spacing: 0;
  font-synthesis: none;
}
```

3. In `index.html`, change the `#logo-btn` text from `FLAG QUEST` to `Flag Quest`. The wordmark was designed in mixed case.

4. Style menu. In `theme.js`, change `<span>FLAG QUEST</span>` to `<span>Flag Quest</span>`. Then add to the end of `quest.css`:

```css
.brand .logo-opt[data-theme-option],
.logo-opt[data-theme-option] span {
  font-family: "Flag Quest Display", var(--font-title);
  font-weight: 400;
  font-size: 20px;
  letter-spacing: 0;
  font-synthesis: none;
}
```

5. The menu is now wider and would cover the Gallery and Timeline tabs on mid-size windows. In `quest.css`, on the rule under the comment "The style menu opens beside the logo", change `max-width: 1150px` to `max-width: 1560px`. Below that width the menu opens underneath the logo.

6. Favicon. In `index.html`, change `href="favicon.png"` to `href="quest-favicon.png"`. The new file is already in the project root. Keep `favicon.png`, since `frozen/auth.html` still uses it.

These steps were rendered in Chromium on a copy of the page. The header logo was checked in all five themes (Default, Acid, Dream, Bolshevik, Midnight), and the star shows the background through it in each one. Acid still displays capitals because of that theme's own styling, as do the Acid and Bolshevik menu options. The 1560px figure includes some slack, because the test copy used fallback fonts for the theme label.

## About the font

- Hepta Slab fixed at weight 900 with one glyph redrawn: the hole in the capital Q is a five-point star tilted 14 degrees clockwise. It is a real hole, so the background shows through.
- Everything else is unmodified Hepta Slab. Every capital Q set in this font gets the star, so use it for the logo and style menu only.
- It has a single weight, registered as 400. Leaving a heading at its default bold would trigger fake bold and shrink the star.
- To color the star, put a colored shape behind the Q.
- License: SIL Open Font License 1.1. Bundling it in the app is allowed. The font cannot be sold by itself, and modified versions must stay under the same license.
