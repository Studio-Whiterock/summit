# summit

A Chrome extension that tailors your resume to the job you're looking at. It stays truthful and keeps your data in your hands.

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
- **Local first.** There is no summit server. Your resumes, memory and keys stay in Chrome on your machine, plus whatever destinations you choose to sync to.
- **Bring your own AI key.** It works with OpenAI, Anthropic (Claude), Google Gemini or xAI (Grok). Requests go straight from your browser to that provider.
- **A human stays in the loop.** summit prepares the application, and you review it and submit it yourself. On LinkedIn and similar boards it only reads the posting.

## Pricing

A one-time lifetime license, with a free 30-day trial key. You pay your AI provider directly for the tokens you use.

## Development

The stack is TypeScript, [WXT](https://wxt.dev), React, Tailwind CSS, Vitest and pnpm.

```bash
pnpm install
cp .env.example .env    # Lemon Squeezy ids, Google OAuth client id, dev manifest key
pnpm dev                # hot-reloading build in .output/chrome-mv3-dev; load it once: chrome://extensions → Developer mode → Load unpacked
                        # dev builds accept the license keys dev-lifetime / dev-trial (no Lemon Squeezy call)
pnpm test
pnpm build              # load .output/chrome-mv3 via chrome://extensions → Load unpacked
pnpm zip                # Chrome Web Store package (.output/summit-<version>-chrome.zip), without the manifest key
```

Project layout, task order and conventions are in `docs/superpowers/plans/2026-10-23-summit-v1.md` and `CLAUDE.md`.

## Docs

- Design spec: `docs/superpowers/specs/2026-10-23-summit-design.md`
- Implementation plan: `docs/superpowers/plans/2026-10-23-summit-v1.md`
- Privacy policy (to host publicly): `docs/privacy-policy.md`
- Chrome Web Store listing and permission justifications: `docs/store-listing.md`
- Manual test checklist: `docs/manual-test-checklist.md`

## License

To be decided before release. The vendored `skill/` directory is MIT-licensed, from [emrekgn/tailored-resume-skill](https://github.com/emrekgn/tailored-resume-skill).
