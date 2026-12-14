# Contributing to summit

Thanks for helping. summit is a free, MIT-licensed browser extension for Chrome and Firefox. This guide covers how to set up, what the project won't compromise on, and what a pull request needs, including the AI usage disclosure.

## Before you start

- **Small fixes** (typos, a broken selector on a supported site, a failing test): open a pull request directly.
- **Anything bigger** (a new job site, a new sync destination, a new AI provider, a change to the prompts or the honesty rules, a new permission or network host): open an issue first and describe the change. Some of these need a change to the design spec (`docs/superpowers/specs/2026-10-23-summit-design.md`) before any code, and it's better to agree on that before you spend time on it.
- **Security problems**: don't open a public issue. Use GitHub's private "Report a vulnerability" form on the repository's Security tab.

Be kind and assume good intent in issues and reviews.

## Setup

You need Node 22 or later, pnpm 10, and Chrome and/or Firefox 140+.

```bash
pnpm install
pnpm dev            # Chrome: load .output/chrome-mv3-dev unpacked in chrome://extensions (Developer mode)
pnpm dev:firefox    # Firefox: opens a profile with the extension loaded
pnpm test
pnpm typecheck
```

A `.env` is optional. Copy `.env.example` if you work on Google Drive sync (it needs your own Google Cloud OAuth client of type "Chrome extension") or want a stable unpacked Chrome extension id.

You'll need your own API key for at least one AI provider (OpenAI, Anthropic, Google Gemini or xAI) to try the full flow by hand. Tests never call real APIs.

## What summit won't compromise on

These rules come from the design spec. A pull request that breaks one won't be merged, however useful it is otherwise.

- **Honesty.** summit never invents skills, metrics, titles or responsibilities, and never makes a claim stronger than the user's sources support. Gaps are shown to the user, not hidden. Every writing and checking prompt includes the honesty rules from `skill/` word for word.
- **The user submits.** Form-filling code never clicks Submit, Next or any other button. On LinkedIn and Indeed, summit only reads the open posting and never changes the page.
- **No middleman.** There's no summit server, analytics or telemetry. Every network call goes through `netFetch` (`src/lib/net.ts`), which only allows the AI providers, Google Drive and Notion. Adding a host needs a spec change.
- **No translation.** A resume is always written in the language of the base resume it's built from.
- **Real-text PDFs.** Resumes are rendered with pdfmake so applicant tracking systems can read them. No canvas, image or html2pdf rendering, and no shrinking fonts or margins to make a resume fit.
- **API keys stay in extension pages.** Content scripts never receive them. Keys are stored unencrypted, and UI text must never claim otherwise.
- **Both browsers.** A feature works in Chrome and Firefox, or it's turned off in Firefox with text that says so. See "Both browsers" in `CLAUDE.md` for how to branch.
- **No real personal data.** Real resumes, facts ledgers and API keys never go into the repository, test fixtures, issues, screenshots or logs. Use `skill/example-resume.md`.

The vendored `skill/` directory is a pinned copy of [emrekgn/tailored-resume-skill](https://github.com/emrekgn/tailored-resume-skill). Change it only with `scripts/update-skill.sh <ref>`; improvements to the skill itself go to that repository.

## Code and tests

- TypeScript is strict. Run `pnpm typecheck` and `pnpm test` before you push. If you touch `wxt.config.ts`, the background script or any browser API, also run `pnpm build` and `pnpm build:firefox`: `tests/manifest.test.ts` checks both built manifests.
- Add or update a test for every behavior change. Tests mirror `src/lib` under `tests/`.
- **Site fixtures are captured from real pages, never written by hand.** Capture with `google-chrome --headless=new --dump-dom <url>`, strip scripts, styles, iframes and inline handlers, remove any personal data, and note the source URL at the top of the file. A site's markup changes over time; a fresh capture is the fix.
- UI colors and fonts come from the tokens in `src/ui/theme.css`. Use the Tailwind names mapped there rather than raw hex values.
- If your change affects the store listing, a permission or what data leaves the browser, update `CHROMEWEBSTORE.md`, `docs/privacy-policy.md` and the Firefox `data_collection_permissions` in `wxt.config.ts` in the same pull request.
- For changes you can only check in a real browser (reading or filling a site, sync, the panel), run the relevant rows of `docs/manual-test-checklist.md` in Chrome and in Firefox, and say which you ran.

## Pull requests

- Keep each pull request to one change, and explain what it does and why.
- Link the issue it resolves, if there is one.
- Include before and after screenshots for UI changes, made with the example resume.
- Fill in the **AI usage** section of the pull request template (see below). A pull request without it won't be reviewed.

## AI usage disclosure

AI coding tools are welcome here, and summit itself was built with them. What we ask for is transparency, so reviewers know where to look harder.

**Every pull request states whether AI tools were used**, and if so:

1. **Which tools and models** (for example "Claude Code with Claude Opus", "GitHub Copilot autocomplete", "ChatGPT for a regex").
2. **What they did**: wrote most of the code, wrote the tests, suggested a fix you then rewrote, drafted the PR description, only autocompleted lines, and so on.
3. **How you checked the result**: the tests you ran, the browsers and sites you tried it on, what you read line by line.

If no AI tools were used, say "None". Autocomplete that only finished a line or two can be summarised in one sentence.

By opening a pull request you confirm that:

- You've read and understood every line you're submitting, and can explain and maintain it without the tool. "The AI wrote it" isn't an answer in review.
- You ran the code and the tests yourself. AI-generated tests check what the code does, which isn't always what it should do; make sure they would fail on a real bug.
- You didn't give an AI tool anyone's real resume, facts ledger, API key or other personal data while working on summit.
- AI-generated changes follow the rules above as strictly as hand-written ones. Pay extra attention to prompts and anything touching the honesty rules, the network allowlist and form filling, since these are where a plausible-looking change does the most harm.
- The contribution is yours to license under MIT. Don't submit generated code you believe copies someone else's work.

The same applies to issues and comments: if an AI tool wrote most of the text, say so.

## License

summit is released under the [MIT License](LICENSE). By contributing, you agree that your contribution is licensed under the same terms.
