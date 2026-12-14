<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo/summit-horizontal-dark.svg">
    <img src="assets/logo/summit-horizontal.svg" alt="summit" width="240">
  </picture>
</h1>

A free, open-source browser extension for Chrome and Firefox that tailors your resume to the job you're looking at. It stays truthful and keeps your data in your hands.

> **Status:** in development. Design and plan are in `docs/superpowers/`.

## What it does

1. **Reads the posting** on Greenhouse, Lever, Ashby, Workday, LinkedIn or almost any careers page.
2. **Shows how you match.** Requirements are sorted into must-have, strongly desired and nice-to-have, each with the evidence from your resume.
3. **Asks about gaps** it can't settle ("Have you used Rust?"). It saves your answers, so it never asks the same thing twice.
4. **Writes a tailored resume** as editable Markdown and an ATS-friendly PDF made of real text. You approve it or ask for changes until it's right.
5. **Fills the application form** on supported sites: your details and the resume upload. It marks what you should check and what's left for you. **You press Submit, never summit.**
6. **Keeps a log** of where you applied, and syncs your memory, resumes and log to **your** Google Drive, Obsidian vault or Notion.

The more you use it, the less it asks: every answer and correction goes into your personal facts ledger.

## Principles

- **It never invents experience.** summit is built on the [tailored-resume](https://github.com/emrekgn/tailored-resume-skill) skill and its honesty rules. Rewording is fine; overstating is not.
- **Local first.** There is no summit server. Your resumes, memory and keys stay in your browser on your machine, plus whatever destinations you choose to sync to.
- **Bring your own AI key.** It works with OpenAI, Anthropic (Claude), Google Gemini or xAI (Grok). Requests go straight from your browser to that provider, and you pay the provider for what you use. summit itself is free.
- **A human stays in the loop.** summit prepares the application, and you review it and submit it yourself. On LinkedIn and similar boards it only reads the posting.

## Browser support

| | Chrome (and Chromium browsers) | Firefox 140+ (desktop) |
|---|---|---|
| Panel | Side panel | Sidebar (the toolbar button toggles it) |
| Reading postings, tailoring, form filling | Yes | Yes |
| Notion sync, Export all | Yes | Yes |
| Google Drive sync | Yes | No: Firefox has no `identity.getAuthToken` |
| Obsidian sync | Yes (not in Brave, which turns the File System Access API off) | No: Firefox has no File System Access API |

## Development

The stack is TypeScript, [WXT](https://wxt.dev), React, Tailwind CSS, Vitest and pnpm 10.

```bash
pnpm install
cp .env.example .env    # optional: Google OAuth client id (Drive sync) and dev manifest key
pnpm dev                # Chrome: hot-reloading build in .output/chrome-mv3-dev; load it once in chrome://extensions → Developer mode → Load unpacked
pnpm dev:firefox        # Firefox: opens a Firefox profile with the extension loaded
pnpm test
pnpm typecheck
pnpm build              # Chrome: load .output/chrome-mv3 unpacked
pnpm build:firefox      # Firefox: load .output/firefox-mv3/manifest.json in about:debugging → This Firefox → Load Temporary Add-on
pnpm zip                # Chrome Web Store package (.output/summit-<version>-chrome.zip), without the manifest key
pnpm zip:firefox        # addons.mozilla.org package plus the sources zip reviewers rebuild from
```

To reproduce a store build from source: Node 22 or later, `pnpm install --frozen-lockfile`, then `pnpm zip` or `pnpm zip:firefox`. Without a `.env`, Drive sync is turned off in the build.

Project layout, task order and conventions are in `docs/superpowers/plans/2026-10-23-summit-v1.md` and `CLAUDE.md`.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, including the AI usage disclosure every pull request needs.

## Docs

- Design spec: `docs/superpowers/specs/2026-10-23-summit-design.md`
- Implementation plan: `docs/superpowers/plans/2026-10-23-summit-v1.md`
- Privacy policy (to host publicly): `docs/privacy-policy.md`
- Chrome Web Store listing, permission justifications and data disclosure: `CHROMEWEBSTORE.md`
- Manual test checklist: `docs/manual-test-checklist.md`

## License

[MIT](LICENSE). The vendored `skill/` directory is also MIT-licensed, from [emrekgn/tailored-resume-skill](https://github.com/emrekgn/tailored-resume-skill). Bundled fonts keep their own licenses (`public/fonts/NotoSans-OFL.txt`; Geist via `@fontsource`, SIL OFL).
