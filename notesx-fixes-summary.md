# Final Diff Summary (Original -> Working)

Compared against:
- Original `/Users/ioanniskarmpadakis/Obsidian/notes-server/app/static/assets/app.js` vs working `/Users/ioanniskarmpadakis/Downloads/app.js`
- Original `/Users/ioanniskarmpadakis/Obsidian/notes-server/docker-compose.yml` vs working `/Users/ioanniskarmpadakis/Downloads/docker-compose.yml`

## 1) app.js changes

- Added explicit MathJax CHTML font source:
  - `window.MathJax.chtml.fontURL = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/output/chtml/fonts/woff-v2'`
- In `initDocument()`, added:
  - `queueMathTypeset()`
  - `ensureMathJaxCharRules()`
- Added new fallback helper `ensureMathJaxCharRules()`:
  - Converts `mjx-c...` class-based glyph markers into real Unicode text (`String.fromCodePoint(...)`).
  - Injects fallback CSS so `mjx-c` renders as inline text and disables broken pseudo-element glyph rendering:
    - `mjx-c { display:inline; width:auto; height:auto; }`
    - `mjx-c::before { content:none; }`
- Existing app behavior remains intact (callouts/lists toggle, theme toggle, copy button, responsive classes, lucide refresh).

## 2) docker-compose.yml changes

- Added read-only bind mount for app override:
  - `./overrides/app.js:/notesx/app/static/assets/app.js:ro`
- Added read-only bind mount for local MathJax fonts:
  - `./overrides/mathjax-fonts:/notesx/app/static/assets/output/chtml/fonts/woff-v2:ro`
- Kept existing container behavior unchanged (image, ports, env, DB/userfiles mounts, healthcheck).

## 3) Net effect

- Fixed broken/gibberish math rendering by:
  - forcing correct MathJax font resolution,
  - adding a robust glyph fallback path,
  - and pinning both via Docker bind mounts so updates survive redeploys.

