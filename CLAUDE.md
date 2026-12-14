# CLAUDE.md

summit is a free, open-source (MIT) browser extension, Manifest V3, for Chrome and Firefox. It reads a job posting, asks the user about gaps in their experience, writes a truthful tailored resume (Markdown + real-text PDF), fills supported application forms for the user to review, and syncs one-way to the user's Google Drive, Obsidian or Notion. Users bring their own AI key (OpenAI, Anthropic, Gemini or xAI). There are no license keys, trials or paid tiers.

## Source of truth

- Design spec: `docs/superpowers/specs/2026-10-23-summit-design.md`. Read it before changing behavior. If code and spec disagree, ask the user. Don't silently pick one.
- Implementation plan: `docs/superpowers/plans/2026-10-23-summit-v1.md`. It covers the task order, file layout and the shared type names (Task 3).
- `skill/`: a vendored copy of github.com/emrekgn/tailored-resume-skill, pinned at the commit in `skill/SKILL_COMMIT`. The prompts are built from these files. Update them only with `scripts/update-skill.sh <ref>` and never edit them by hand.
- `CONTRIBUTING.md`: contributor workflow and the AI usage disclosure every pull request carries. Follow it when you write a PR description.

## Rules

- **Never run `git add`, `git commit` or `git push`.** The user reviews and commits everything.
- **Honesty first.** Every writing and checking prompt includes the skill's honesty rules word for word. Never invent skills, metrics, titles or responsibilities, and never strengthen a claim. Gaps are reported to the user, not hidden.
- **Network allowlist.** All network calls go through `netFetch` in `src/lib/net.ts`. Allowed hosts are the four AI APIs, `www.googleapis.com` and `api.notion.com`. No analytics, telemetry, CDNs or remote fonts. Adding a host requires changing the spec.
- **Never submit.** Fill code never clicks Submit, Next or any button. LinkedIn and Indeed are read-only: summit reads the open posting and never writes to the page.
- **No translation.** A resume is always written in the language of the base resume it's built from.
- **PDFs are real text.** Render with pdfmake using the skill's layout rules. Never use html2pdf, canvas or image rendering. Never shrink fonts or margins to make a resume fit.
- **API keys stay out of content scripts.** AI calls run in extension pages. Keys are stored unencrypted in `chrome.storage.local`, and UI copy must not claim encryption.
- **Storage split.** Small settings go in `chrome.storage.local` (`src/lib/storage/settings.ts`). Documents, facts, variants, the application log, sync state and folder handles go in IndexedDB through Dexie (`src/lib/storage/db.ts`).
- **Both browsers.** Every feature works in Chrome and Firefox, or is turned off in Firefox with UI copy that says so. Branch on `import.meta.env.BROWSER === 'firefox'` (under Vitest `import.meta.env.FIREFOX` is the string `"false"`, which is truthy) or on feature detection. Per-browser manifest keys live in `wxt.config.ts`. Known Firefox gaps: no side panel API (the same page is a `sidebar_action`, toggled by the toolbar button in `background.ts`), no `identity.getAuthToken` (Drive sync off), no File System Access API (Obsidian sync off). UI copy names "your browser", not "Chrome", unless the sentence is about Chrome only.

## Stack and commands

TypeScript (strict), WXT, React, Tailwind v4, Vitest and pnpm (pinned to 10.x in `package.json`). Scripts are in `package.json`; each browser has `dev`, `build` and `zip` (`:firefox` suffix for Firefox). Load a Chrome build unpacked from `.output/chrome-mv3[-dev]`; `pnpm dev:firefox` launches Firefox with the extension. Run `pnpm test` and `pnpm typecheck` before you call a change done, and build both browsers when you touch `wxt.config.ts`, `background.ts` or browser APIs (`tests/manifest.test.ts` checks the built manifests).

Copy `.env.example` to `.env` for the Google OAuth client id and the dev manifest key. Both are optional.

## Conventions

- Tests mirror `src/lib` under `tests/`. Site fixtures in `tests/fixtures/sites/` are captured from real pages (`google-chrome --headless=new --dump-dom <url>`, then scripts, styles, iframes and inline handlers stripped; each file notes its source URL). Never hand-write fake ATS markup. The one exception is `workday-form.synthetic.html`: Workday's form is behind sign-in. It's labelled SYNTHETIC and should be replaced with a real capture.
- PDF and pdf.js tests run in the Node environment (`// @vitest-environment node`) and load fonts with `setFontLoader` from `public/fonts`.
- The background script must stay light: don't import the pipeline, pdfmake or pdf.js into `src/entrypoints/background.ts` (use `src/lib/pipeline/freeze.ts` and similar small modules). It is a service worker in Chrome and an event page in Firefox.
- Real resumes and facts ledgers never go into the repo, fixtures, issues or logs. Use `skill/example-resume.md`.
- UI colors and fonts come from the tokens in `src/ui/theme.css`, which follow the Whiterock Design System (Catppuccin Latte/Mocha, mauve brand, Geist + Geist Mono). Use the Tailwind names mapped there, never raw hex. Fonts are bundled locally.
- Logo files in `assets/logo/`, `assets/store/` and `public/icon/` are generated by `scripts/logo/kit.py` (run `uv run scripts/logo/kit.py` after `pnpm install`). Change the script, never the generated files.
- Keep `CHROMEWEBSTORE.md` (Chrome Web Store listing, permission justifications, data disclosure) in step with the manifest. The chrome-extensions skill documents its format.
