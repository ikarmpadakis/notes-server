# KaTeX LaTeX Rendering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace broken MathJax CHTML rendering in the share-note plugin with KaTeX, delivering correct full LaTeX rendering for all shared notes.

**Architecture:** The Obsidian plugin forks the share-note source, adds a math extraction step that reads raw markdown to rebuild LaTeX source strings, and replaces `<mjx-container>` elements in the captured HTML with raw `$...$`/`$$...$$` delimiters before upload. The server is extended to bundle KaTeX 0.16.11 assets and inject them via a new `enableKatex()` method on `WebNote`, replacing `enableMathjax()`.

**Tech Stack:** TypeScript (Obsidian plugin), KaTeX 0.16.11 (browser rendering), Node.js/Hono (server), Docker bind mounts (NAS deployment).

---

## File Structure

### Plugin side (fork of `github.com/alangrainger/share-note`)
- Create: `src/math.ts` — `extractMathBlocks(markdown)` and `replaceMathContainers(dom, blocks)`
- Modify: `src/NoteTemplate.ts` — add `katex?: boolean` field
- Modify: `src/note.ts` — read raw markdown, call math replacement, set `template.katex = true`

### Server side (`notes-server`)
- New dir: `app/static/assets/katex/` — KaTeX 0.16.11 js + css + fonts
- Modify: `app/src/v1/templates/note.html` — add `TEMPLATE_KATEX_CSS` in `<head>`
- Modify: `app/src/v1/WebNote.ts` — add `enableKatex()` method, `katexCss` placeholder
- Modify: `app/src/v1/File.ts` — call `note.enableKatex(!!template.katex)` in `createNote()`

---

## Task 1: Fork and clone share-note plugin source

**Files:**
- Create: `~/dev/share-note/` (local fork directory, outside vault)

- [ ] **Step 1: Fork on GitHub**

  Go to `https://github.com/alangrainger/share-note` and click Fork → your account.

- [ ] **Step 2: Clone your fork**

  ```bash
  mkdir -p ~/dev
  git clone https://github.com/YOUR_USERNAME/share-note ~/dev/share-note
  cd ~/dev/share-note
  ```

- [ ] **Step 3: Install dependencies**

  ```bash
  cd ~/dev/share-note
  npm install
  ```

- [ ] **Step 4: Confirm build works**

  ```bash
  cd ~/dev/share-note
  npm run build
  ```

  Expected: `main.js` generated with no errors.

- [ ] **Step 5: Symlink built plugin into vault for live testing**

  ```bash
  # Remove the existing compiled-only plugin directory contents
  # Back up existing main.js first
  cp "/Users/ioanniskarmpadakis/Obsidian/IK_work/.obsidian/plugins/share-note/main.js" \
     "/Users/ioanniskarmpadakis/Obsidian/IK_work/.obsidian/plugins/share-note/main.js.bak"

  # Copy built output to vault plugin directory
  cp ~/dev/share-note/main.js \
     "/Users/ioanniskarmpadakis/Obsidian/IK_work/.obsidian/plugins/share-note/main.js"
  ```

  Note: Keep a copy script handy. Each build step will need `cp ~/dev/share-note/main.js "/Users/ioanniskarmpadakis/Obsidian/IK_work/.obsidian/plugins/share-note/main.js"` to deploy.

- [ ] **Step 6: Commit fork baseline**

  ```bash
  cd ~/dev/share-note
  git checkout -b katex-rendering
  git push origin katex-rendering
  ```

---

## Task 2: Create `src/math.ts` — LaTeX extraction and DOM replacement

**Files:**
- Create: `~/dev/share-note/src/math.ts`

The core challenge: the plugin sends rendered HTML (with `<mjx-container>` nodes) to the server. KaTeX needs raw LaTeX strings. We read the raw markdown to recover them, then substitute.

- [ ] **Step 1: Create `src/math.ts`**

  ```typescript
  // src/math.ts

  export interface MathBlock {
    display: boolean   // true = block ($$), false = inline ($)
    source: string     // raw LaTeX, e.g. "\frac{a}{2}"
  }

  /**
   * Extract all LaTeX blocks from raw Obsidian markdown in document order.
   * Handles both inline ($...$) and display ($$...$$) math.
   * Returns them in the order they appear so they can be index-matched
   * against mjx-container elements in the rendered HTML.
   */
  export function extractMathBlocks(markdown: string): MathBlock[] {
    const blocks: MathBlock[] = []
    // Match $$...$$ (display) before $...$ (inline) to avoid greedy conflicts.
    // Use a single regex with alternation; DOTALL via [\s\S].
    const re = /\$\$([\s\S]*?)\$\$|\$([^\$\n]+?)\$/g
    let m: RegExpExecArray | null
    while ((m = re.exec(markdown)) !== null) {
      if (m[1] !== undefined) {
        blocks.push({ display: true, source: m[1].trim() })
      } else if (m[2] !== undefined) {
        blocks.push({ display: false, source: m[2].trim() })
      }
    }
    return blocks
  }

  /**
   * Replace every <mjx-container> node in `dom` with a plain text node
   * containing the corresponding LaTeX delimiters ($...$ or $$...$$).
   * Matching is purely by index — mjx-containers appear in the same order
   * as math blocks in the source markdown.
   *
   * Any excess mjx-containers (no matching source block) are removed.
   */
  export function replaceMathContainers(
    dom: Document,
    blocks: MathBlock[]
  ): void {
    const containers = Array.from(dom.querySelectorAll('mjx-container'))
    containers.forEach((container, i) => {
      const block = blocks[i]
      if (!block) {
        container.remove()
        return
      }
      const delimiter = block.display ? '$$' : '$'
      const text = dom.createTextNode(`${delimiter}${block.source}${delimiter}`)
      container.replaceWith(text)
    })
  }
  ```

- [ ] **Step 2: Verify TypeScript compiles**

  ```bash
  cd ~/dev/share-note
  npx tsc --noEmit
  ```

  Expected: no errors from `math.ts`.

- [ ] **Step 3: Commit**

  ```bash
  cd ~/dev/share-note
  git add src/math.ts
  git commit -m "feat: add math.ts for LaTeX extraction and mjx-container replacement"
  ```

---

## Task 3: Modify `src/NoteTemplate.ts` — add `katex` field

**Files:**
- Modify: `~/dev/share-note/src/NoteTemplate.ts`

- [ ] **Step 1: Read the current file**

  ```bash
  cat ~/dev/share-note/src/NoteTemplate.ts
  ```

- [ ] **Step 2: Add `katex` field to the class**

  The existing class has `mathJax` (or similar). Add `katex`:

  ```typescript
  export class NoteTemplate {
    elements: ElementStyle[] = []
    mathJax?: boolean       // existing — keep for legacy server compatibility
    katex?: boolean         // new — tells server to inject KaTeX instead
    // ... (all other existing fields unchanged)
  }
  ```

  If the class uses interface instead:
  ```typescript
  export interface NoteTemplate {
    // ... existing fields ...
    mathJax?: boolean
    katex?: boolean
  }
  ```

- [ ] **Step 3: Commit**

  ```bash
  cd ~/dev/share-note
  git add src/NoteTemplate.ts
  git commit -m "feat: add katex flag to NoteTemplate"
  ```

---

## Task 4: Modify `src/note.ts` — integrate KaTeX path

**Files:**
- Modify: `~/dev/share-note/src/note.ts`

- [ ] **Step 1: Read the relevant section of note.ts**

  ```bash
  grep -n "mathJax\|contentDom\|vault\|cachedRead\|file\|template\." ~/dev/share-note/src/note.ts | head -40
  ```

- [ ] **Step 2: Import math helpers at the top of note.ts**

  Add after existing imports:
  ```typescript
  import { extractMathBlocks, replaceMathContainers } from './math'
  ```

- [ ] **Step 3: Replace the `template.mathJax = true` line**

  Find the line (currently near the end of the upload flow):
  ```typescript
  // Always enable MathJax for shared notes to avoid false negatives in DOM-based detection.
  this.template.mathJax = true;
  ```

  Replace with the KaTeX path:
  ```typescript
  // Replace mjx-container nodes with raw LaTeX for KaTeX re-render on the server page.
  const rawMarkdown = await this.app.vault.cachedRead(this.file)
  const mathBlocks = extractMathBlocks(rawMarkdown)
  if (mathBlocks.length > 0) {
    replaceMathContainers(this.contentDom, mathBlocks)
    this.template.katex = true
  } else {
    // No math detected — fall back to MathJax so the page still works.
    this.template.mathJax = true
  }
  ```

  Note: `this.file` is the `TFile` reference; `this.app` is the Obsidian `App` instance. Check what the actual variable names are in the file before editing (the grep in Step 1 will confirm them).

- [ ] **Step 4: Ensure `this.contentDom` is the correct DOM variable name**

  From the compiled plugin, the rendered DOM is stored as `this.contentDom`. Confirm with:
  ```bash
  grep -n "contentDom\|DOMParser\|body\.innerHTML" ~/dev/share-note/src/note.ts | head -10
  ```

  If the variable name differs, adjust Step 3 accordingly.

- [ ] **Step 5: Build**

  ```bash
  cd ~/dev/share-note
  npm run build
  ```

  Expected: no errors.

- [ ] **Step 6: Commit**

  ```bash
  cd ~/dev/share-note
  git add src/note.ts
  git commit -m "feat: replace mjx-containers with raw LaTeX before upload, set template.katex"
  ```

---

## Task 5: Deploy and manually test the plugin change

**Files:**
- Deploy: `~/dev/share-note/main.js` → vault plugin directory

- [ ] **Step 1: Copy built plugin to vault**

  ```bash
  cp ~/dev/share-note/main.js \
     "/Users/ioanniskarmpadakis/Obsidian/IK_work/.obsidian/plugins/share-note/main.js"
  ```

- [ ] **Step 2: Reload plugin in Obsidian**

  In Obsidian: `Cmd+P` → "Reload app without saving" (or disable/re-enable the plugin in Settings → Community Plugins).

- [ ] **Step 3: Open a note with LaTeX and share it using debug mode**

  In the plugin settings or by editing `data.json`, enable debug HTML return. Share the note [Shortcrested wave modelling.md](../../../IK_work/Collaboration/Shortcrested%20wave%20modelling.md).

- [ ] **Step 4: Verify the sent HTML contains raw LaTeX**

  In the browser console or the debug response, check that there are NO `<mjx-container>` elements and that the body contains `$$\eta_1...$$` raw strings.

  Expected: `document.querySelectorAll('mjx-container').length === 0` and raw `$` delimiters visible in the source.

---

## Task 6: Download KaTeX 0.16.11 assets into the server

**Files:**
- New dir: `notes-server/app/static/assets/katex/`

- [ ] **Step 1: Create the directory**

  ```bash
  mkdir -p /Users/ioanniskarmpadakis/Obsidian/notes-server/app/static/assets/katex/fonts
  ```

- [ ] **Step 2: Download KaTeX release**

  ```bash
  cd /tmp
  curl -L https://github.com/KaTeX/KaTeX/releases/download/v0.16.11/katex.tar.gz -o katex.tar.gz
  tar -xzf katex.tar.gz
  ```

- [ ] **Step 3: Copy required files**

  ```bash
  KATEX_DEST="/Users/ioanniskarmpadakis/Obsidian/notes-server/app/static/assets/katex"
  cp /tmp/katex/katex.min.js "$KATEX_DEST/"
  cp /tmp/katex/contrib/auto-render.min.js "$KATEX_DEST/"
  cp /tmp/katex/katex.min.css "$KATEX_DEST/"
  cp /tmp/katex/fonts/*.woff2 "$KATEX_DEST/fonts/"
  ```

- [ ] **Step 4: Verify file sizes are reasonable**

  ```bash
  ls -lh /Users/ioanniskarmpadakis/Obsidian/notes-server/app/static/assets/katex/
  ```

  Expected: `katex.min.js` ~800 KB, `katex.min.css` ~25 KB, fonts directory with woff2 files.

- [ ] **Step 5: Commit**

  ```bash
  cd /Users/ioanniskarmpadakis/Obsidian/notes-server
  git add app/static/assets/katex/
  git commit -m "feat: add KaTeX 0.16.11 static assets (js, css, fonts)"
  ```

---

## Task 7: Add `TEMPLATE_KATEX_CSS` placeholder to `note.html`

**Files:**
- Modify: `notes-server/app/src/v1/templates/note.html`

Current `<head>` ends with:
```html
<script src='TEMPLATE_ASSETS_WEBROOT/app.js'></script>
TEMPLATE_SCRIPTS
```

- [ ] **Step 1: Add the CSS placeholder before `TEMPLATE_SCRIPTS`**

  Edit [note.html](app/src/v1/templates/note.html) to add:
  ```html
  <script src='TEMPLATE_ASSETS_WEBROOT/app.js'></script>
  TEMPLATE_KATEX_CSS
  TEMPLATE_SCRIPTS
  ```

  The placeholder `TEMPLATE_KATEX_CSS` will be replaced with a `<link>` tag when KaTeX is active, or removed (empty string) otherwise.

- [ ] **Step 2: Commit**

  ```bash
  cd /Users/ioanniskarmpadakis/Obsidian/notes-server
  git add app/src/v1/templates/note.html
  git commit -m "feat: add TEMPLATE_KATEX_CSS placeholder to note.html head"
  ```

---

## Task 8: Add `enableKatex()` to `WebNote.ts`

**Files:**
- Modify: `notes-server/app/src/v1/WebNote.ts`

- [ ] **Step 1: Add `katexCss` to the `placeholders` object**

  In the `placeholders` declaration (around line 12–23), add:
  ```typescript
  private placeholders: { [key: string]: string } = {
    css: 'TEMPLATE_CSS',
    width: 'TEMPLATE_WIDTH',
    title: 'TEMPLATE_TITLE',
    ogTitle: 'TEMPLATE_OG_TITLE',
    metaDescription: 'TEMPLATE_META_DESCRIPTION',
    encryptedData: 'TEMPLATE_ENCRYPTED_DATA',
    noteContent: 'TEMPLATE_NOTE_CONTENT',
    scripts: 'TEMPLATE_SCRIPTS',
    katexCss: 'TEMPLATE_KATEX_CSS',          // ← add this line
    assetsWebroot: 'TEMPLATE_ASSETS_WEBROOT',
    decryptionFunctions: 'TEMPLATE_DECRYPTION_FUNCTIONS'
  }
  ```

- [ ] **Step 2: Add the `enableKatex()` method after `enableMathjax()`**

  After the existing `enableMathjax()` method (line 114–118), add:
  ```typescript
  enableKatex (enable = false) {
    if (enable) {
      const base = this.app.baseWebUrl + '/assets/katex'
      this.replace(this.placeholders.katexCss,
        `<link rel="stylesheet" href="${base}/katex.min.css">`)
      this.replace(this.placeholders.scripts,
        `<script defer src="${base}/katex.min.js"></script>` +
        `<script defer src="${base}/auto-render.min.js" ` +
        `onload="renderMathInElement(document.body,{` +
        `delimiters:[` +
        `{left:'$$',right:'$$',display:true},` +
        `{left:'$',right:'$',display:false}` +
        `]})"></script>`)
    }
  }
  ```

- [ ] **Step 3: Commit**

  ```bash
  cd /Users/ioanniskarmpadakis/Obsidian/notes-server
  git add app/src/v1/WebNote.ts
  git commit -m "feat: add enableKatex() method to WebNote with CSS + auto-render script"
  ```

---

## Task 9: Call `enableKatex()` in `File.ts`

**Files:**
- Modify: `notes-server/app/src/v1/File.ts`

- [ ] **Step 1: Add `enableKatex` call in `createNote()`**

  Find the block in `createNote()` (around line 209–211):
  ```typescript
  note.setCss(this.getDisplayUrl(await this.getCssFilename(), 'css'))
  note.setWidth(template.width)
  note.enableMathjax(!!template.mathJax)
  ```

  Add KaTeX call after it:
  ```typescript
  note.setCss(this.getDisplayUrl(await this.getCssFilename(), 'css'))
  note.setWidth(template.width)
  note.enableMathjax(!!template.mathJax)
  note.enableKatex(!!template.katex)
  ```

- [ ] **Step 2: Verify TypeScript compiles**

  ```bash
  cd /Users/ioanniskarmpadakis/Obsidian/notes-server
  npm run build 2>&1 | tail -20
  ```

  Expected: no TypeScript errors.

- [ ] **Step 3: Commit**

  ```bash
  cd /Users/ioanniskarmpadakis/Obsidian/notes-server
  git add app/src/v1/File.ts
  git commit -m "feat: call enableKatex in File.createNote() from template.katex flag"
  ```

---

## Task 10: Local end-to-end test before NAS deployment

- [ ] **Step 1: Ensure local Docker is running**

  ```bash
  cd /Users/ioanniskarmpadakis/Obsidian/notes-server
  docker compose up -d
  ```

- [ ] **Step 2: Share [Shortcrested wave modelling.md](../../../IK_work/Collaboration/Shortcrested%20wave%20modelling.md) from Obsidian**

  Using the share-note plugin (with your fork deployed). Copy the resulting share link.

- [ ] **Step 3: Open share link in browser and verify**

  Check:
  - `\frac{a}{2}` renders as a proper fraction (horizontal bar, stacked numerator/denominator)
  - `\eta_1`, `\cos\theta`, `\hat` accent, `\mathbf{k}`, `\cosh`, `\sinh` all render correctly
  - No `mjx-container` elements in the page source
  - KaTeX CSS is loaded (`/assets/katex/katex.min.css` in Network tab)

- [ ] **Step 4: Verify page source has raw LaTeX**

  ```bash
  # Get the note URL from step 2, then:
  curl -s http://localhost:3000/YOUR_NOTE_ID | grep -o '\$\$[^$]*\$\$' | head -3
  ```

  Expected: raw LaTeX strings like `$$\eta_1(\mathbf r,t)=...$$` in the HTML source.

---

## Task 11: Deploy to NAS

- [ ] **Step 1: Build the server**

  ```bash
  cd /Users/ioanniskarmpadakis/Obsidian/notes-server
  npm run build
  ```

- [ ] **Step 2: Sync files to NAS via rsync (or scp)**

  ```bash
  # Adjust NAS host/path as needed
  rsync -av --progress \
    app/static/assets/katex/ \
    NAS_USER@NAS_HOST:/volume1/docker/share-note/app/static/assets/katex/

  rsync -av --progress \
    app/src/v1/templates/note.html \
    app/src/v1/WebNote.ts \
    app/src/v1/File.ts \
    NAS_USER@NAS_HOST:/volume1/docker/share-note/app/src/v1/
  ```

  Alternatively, if the NAS pulls from git:
  ```bash
  ssh NAS_USER@NAS_HOST "cd /volume1/docker/share-note && git pull origin main"
  ```

- [ ] **Step 3: Rebuild the container on NAS**

  ```bash
  ssh NAS_USER@NAS_HOST "cd /volume1/docker/share-note && sudo docker compose up -d --build"
  ```

- [ ] **Step 4: Purge Cloudflare cache**

  In the Cloudflare dashboard for `notes.kcoast.co.uk`, purge cache for:
  - `https://notes.kcoast.co.uk/assets/katex/katex.min.js`
  - `https://notes.kcoast.co.uk/assets/katex/katex.min.css`
  - `https://notes.kcoast.co.uk/assets/katex/auto-render.min.js`

- [ ] **Step 5: Re-share the note and verify on production**

  Share [Shortcrested wave modelling.md](../../../IK_work/Collaboration/Shortcrested%20wave%20modelling.md) again to get a fresh note URL, then verify all fractions and accents render correctly at `notes.kcoast.co.uk`.

---

## Notes

**KaTeX font path**: `katex.min.css` references fonts via relative paths (`fonts/KaTeX_*.woff2`). The fonts must be served from the same URL path as the CSS. Since CSS is at `/assets/katex/katex.min.css`, fonts must be at `/assets/katex/fonts/`. The download in Task 6 places them correctly.

**`defer` vs `async` for KaTeX scripts**: `defer` is used so both `katex.min.js` and `auto-render.min.js` load in order after HTML parse, and `onload` on `auto-render` fires after KaTeX is ready.

**Encrypted notes**: For encrypted notes, `initDocument()` in `app.js` already calls `queueMathTypeset()` after content injection. KaTeX auto-render runs at page load; for encrypted notes the content is injected later via JS. You may need to call `renderMathInElement(document.body, ...)` from `initDocument()` as well, after the content is decrypted. This is a follow-up if encrypted notes are used.

**Fallback**: `template.mathJax` path is preserved. Notes shared before this change continue to use MathJax. Only notes shared after the plugin update use KaTeX.
