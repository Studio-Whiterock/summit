# summit: design spec

*Date: 2026-10-23 · Status: draft for review*

## 1. What this is

summit is a paid Chrome extension (Manifest V3) that turns a job posting into a tailored, ATS-friendly resume and fills in the application form, with the user reviewing everything and pressing Submit themselves.

It is the browser version of the author's existing Claude Code skill, [`tailored-resume`](https://github.com/emrekgn/tailored-resume-skill). The skill already defines the tailoring workflow, the honesty rules, the facts ledger and the resume format. summit wraps that workflow in a side panel, runs it on the AI provider the user chooses with their own API key, and adds what a browser makes possible: reading the posting from the page, filling the form, and syncing results to storage the user owns.

## 2. Why, for whom, and what success looks like

**The problem.** The job market is competitive, so people apply to many jobs, and tailoring a resume for each one is painful. Even with the Claude Code skill, the loop is: copy the posting into Claude Code, ask for a resume, copy the result back, then fill in the form by hand. summit removes that loop. Convenience is the product.

**Who buys it.** Anyone applying to a lot of jobs, technical or not. That includes people who have never used an API key, so setup has to walk them through it.

**What makes it worth paying for:**
- **One place, one click.** Open a posting, open summit, review, submit.
- **Memory that compounds.** Every gap question answered and every correction is saved to a facts ledger, so each application needs fewer questions and less editing than the last.
- **The user owns their data.** Nothing passes through a summit server. Memory, resumes and the application log stay local and can be synced to the user's own Google Drive, Notion or Obsidian.

**Success:** at least 1,000 installs in the first 6 months, with about 3% converting to a paid license. Both can be measured without adding analytics: installs from the Chrome Web Store dashboard, and trial keys versus paid licenses from Polar.

## 3. Goals, non-goals, anti-goals

### Goals (version 1)
1. Read a job posting from the current page on Greenhouse, Lever, Ashby and Workday (full support), LinkedIn (read-only), and any other page (generic reading, with a paste-the-posting fallback).
2. Show coverage of the posting's requirements, ask about gaps, and save the answers permanently.
3. Produce a tailored resume as Markdown plus a real-text, ATS-friendly PDF. The user approves it or asks for changes until it's right.
4. Fill the known fields on supported application forms, upload the resume PDF, and flag what's uncertain or left for the user.
5. Keep a simple application log.
6. Sync memory, resumes and the log, one-way, to Google Drive, Obsidian and/or Notion.
7. Sell a lifetime license through Polar, with a free 30-day trial.

### Non-goals for version 1 (planned for version 2)
- Cover letter generation.
- Drafting answers to free-text application questions ("Why do you want to work here?") in the form itself, and reusing past answers.
- Application tracker features: a status the user updates (applied, interviewing, rejected), and checking whether a posting is still open.

### Non-goals (not planned)
- Two-way sync. Edits made in Drive, Notion or Obsidian are not pulled back into summit.
- Browsers other than Chrome, in version 1.
- Translating screens into other languages, in version 1. The UI is English.
- Fetching anything from the web on the user's behalf, such as GitHub profiles or blog links. Supporting material is uploaded or pasted.

### Anti-goals (failure even if everything technically works)
- **Inventing experience.** summit never invents skills, tools, metrics, titles or responsibilities, and never strengthens a claim beyond what its sources support. This is the skill's core rule and summit's too (see §6.3).
- **Submitting for the user.** summit never presses Submit, never applies to many jobs in one action, and never runs in the background without the user asking.
- **Automating LinkedIn or similar boards.** On LinkedIn, Indeed and other large boards whose terms forbid automation, summit only reads the open posting when the user clicks. It never fills forms, clicks, or crawls there.
- **Holding data hostage.** When a trial or license ends, the user can still view, export and sync everything.
- **A middleman server.** Prompts, resumes and personal data never pass through infrastructure run by summit's author.

## 4. Relationship to the `tailored-resume` skill

The skill is the source of truth for how tailoring works. summit ships a **pinned copy** of the skill's content and records the skill's commit hash. Improvements to the skill reach users through new summit releases.

| Skill piece | In summit |
|---|---|
| `base-resume.md` | One base resume per language, stored locally (§7) |
| `facts.md` ledger (preferences, corrections, confirmed facts, never claim, already sent) | The memory store. Stored as structured entries, rendered back to `facts.md` for prompts and sync |
| Honesty rules | Included in every relevant prompt, for every provider |
| Workflow: tiers P1/P2/P3, evidence mapping, writing the variant | AI pipeline steps (§6) |
| Report: coverage table, emphasis, gap questions | The Coverage and Questions sections of the side panel |
| `references/format.md` (Markdown subset) | The resume Markdown format, unchanged |
| `scripts/build_resume.py` (HTML + headless Chrome print) | Rewritten in TypeScript to build a **pdfmake** document using the same layout rules (§8) |
| `--check` (page count + extracted text) | pdf.js text extraction inside the extension (§8.3) |
| Bootstrap (convert existing resume, user checks it) | Setup step 4 (§5.1) |
| Correction handling ("fix it in other variants, except ones already sent") | See §7.3 |

Parts of the skill that only make sense in Claude Code (shell commands, working in a folder, `pdftoppm` previews) are replaced by extension code. The AI does only the reasoning and writing steps.

## 5. User flows

### 5.1 First-run setup (side panel, about 5 minutes)
1. **License.** Paste a paid or trial key, or follow a link to the free trial checkout to get one (§10). summit activates the key with Polar.
2. **AI provider.** Choose OpenAI, Anthropic, Google Gemini or xAI Grok. Includes a short guide to getting a key from that provider, a rough cost per application, and a **Test key** button. summit uses a recommended model for each provider; an Advanced setting lets the user pick another model from the provider's model list. More than one provider can be stored, with one active.
3. **Profile.** Name, email, phone, location, LinkedIn, GitHub, portfolio, and optional work authorization. This is used for form filling and for the resume's contact line.
4. **Base resume.** Upload PDF, DOCX, Markdown or plain text, with optional supporting documents (for example a LinkedIn "Save to PDF" export, or GitHub and project READMEs). summit extracts the text, converts it to the skill's Markdown format **without tailoring it**, creates an empty facts ledger with the preferences filled in (page target, paper size), and asks the user to check both. Setup can't continue until the user approves the base resume. If a PDF has no extractable text (a scan), summit asks for another format.
5. **Sync (optional, can be done later).** Connect Drive, Obsidian and/or Notion (§9).

### 5.2 One application (the core flow)
The side panel shows **one page for the current job**, top to bottom. Each section collapses to a one-line summary once it's done. This layout (option B) was chosen over a step-by-step wizard and over a chat-style layout. Mockups are in `.superpowers/brainstorm/` (`panel-layout.html`, `apply-flow.html`).

1. **Job header:** title, company, location, source site. Taken from the page. If reading fails or the page isn't recognized, a "Paste the posting" box appears.
2. **Coverage:** requirements sorted into P1 (must-have), P2 (strongly desired) and P3 (nice-to-have), each marked strong, partial or gap, with a summary like "9 of 12" and expandable evidence.
3. **Questions:** gaps and inferred claims summit can't settle from the base resume or ledger become short questions, with one-tap answers ("Yes, at work", "Side projects", "No") or free text. Answers are saved to the ledger immediately, with the date and the role they belong to if known. A question already answered in the ledger is never asked again. The user can skip questions.
4. **Tailored resume:** a rendered preview, plus page count and paper size, and links for "Open full preview", "What changed?" (difference from the base resume) and "ATS text view" (the text extracted from the PDF). Below that is a box to ask for changes ("shorter summary", "lead with the Kafka work"). The user **doesn't edit the resume by hand**: they approve it or ask for changes, as many rounds as needed. If a change request is really a correction or a confirmed fact ("I didn't lead that team, I was on it"), summit saves it to the ledger too, and tells the user it did.
5. **Approve & fill form.** Approving saves the variant (Markdown + PDF), creates the application log entry, starts the sync, and fills the form on supported sites (§8.4 and §5.3). The fill section lists each field as *filled*, *check this* or *needs you*, with a **Jump to next flagged field** button. The user reviews the page and presses the site's own Submit button.

Shortcut: if there are no open questions, the user can go straight from Coverage to the resume.

### 5.3 Site-specific behavior
- **Greenhouse, Lever, Ashby:** full flow, including filling the form. This includes their forms embedded in iframes on company sites, and Greenhouse job pages on the MyGreenhouse candidate portal (`my.greenhouse.io/jobs/<company>/<id>`, same job as the company's board).
- **Workday:** full flow, best effort. Workday applications span several pages, so summit keeps the job context for that tab, fills the page currently shown, and offers to fill again when the user moves to the next page.
- **LinkedIn (and Indeed and similar boards):** read-only. summit reads the open posting when the user clicks, then runs coverage, questions and the resume. For Easy Apply, summit offers **Download PDF** and **Copy text** so the user can attach the resume themselves. If the user clicks "Apply on company website" and lands on a supported ATS, summit carries over the job and resume it already made and fills that form. The same carry-over is offered from any page summit can't fill (for example a posting viewed on the my.greenhouse.io candidate dashboard) when it opens a supported ATS in a new tab.
- **Any other page:** summit reads the posting with a generic extractor (or the user pastes it) and produces the resume and download. *Builder's call:* whether to attempt generic form filling on unknown sites. Version 1 is allowed to skip it.

### 5.4 After a license ends
Tailoring, questions and form filling are disabled, with a clear way to buy. Viewing and editing memory, viewing and downloading past resumes and the log, exporting everything, and syncing keep working.

## 6. AI layer

### 6.1 Providers
- Bring your own key, required. Supported: OpenAI, Anthropic, Google Gemini, xAI Grok, called directly over HTTPS from the extension to their official APIs.
- A single provider interface: send a system prompt and messages, optionally with a JSON schema for the response. Each adapter uses that provider's structured output feature. xAI's API is OpenAI-compatible.
- Calls to Anthropic from a browser need the `anthropic-dangerous-direct-browser-access: true` header.
- Default model per provider: the provider's current recommended general model at build time. The builder chooses it, and it should be easy to update.
- Show an estimated cost per application from token counts, as a rough range.
- Errors (invalid key, rate limit, out of credit, timeout) appear in plain language next to the step that failed, with a retry.

### 6.2 Pipeline for one posting
Each step is its own call with structured output where noted, so the UI can show progress and results section by section.
1. **Extract the posting** (structured): title, company, location, language, and requirements with tier (P1/P2/P3) and keywords. Uses the page text from the content script.
2. **Map evidence** (structured): for each requirement, strong / partial / gap, with the evidence and its source (base resume line or ledger entry).
3. **Generate questions** (structured): for P1/P2 gaps and inferred claims, skipping anything the ledger already settles.
4. **Write the variant:** Markdown in the skill's format, following the skill's workflow (summary, skills, bullets, ledger, projects, career-change rule) in the **language of the base resume being used**. summit never translates.
5. **Check claims** (structured): every new or changed bullet against its source. Anything unsupported is removed or flagged to the user before they see the resume.
6. **Render and verify** (§8.3). If the page count is over target, ask the model to trim, following the skill's trim order, and repeat a limited number of times.
7. **Revisions:** each change request reruns steps 4–6 with the request added, and classifies whether the request contains a fact for the ledger.

### 6.3 Honesty rules (non-negotiable)
The skill's honesty rules are included in every writing and checking prompt: never invent; rewording is fine but strengthening is not; no self-praise the sources don't contain; attribute facts to the right role; keep metrics exactly as stated; keep real job titles; check every changed bullet. A gap is reported to the user, never hidden. These rules have priority over making the resume fit or match better.

## 7. Memory and local data

### 7.1 Where things live
- **`chrome.storage.local`** for small settings: license state, provider choice, API keys, model choices, Notion token, sync settings, profile, setup progress. API keys are stored **unencrypted**. Encrypting them with a key kept on the same machine would only obscure them, so the spec doesn't claim that protection. The privacy policy and settings screen say plainly that keys are stored locally in Chrome.
- **IndexedDB** for documents and anything large or queryable: base resumes, ledger entries, supporting documents, tailored variants (Markdown + PDF blob), the application log, sync state, and the Obsidian folder handle (which Chrome only allows to be stored in IndexedDB).
- Request the `unlimitedStorage` permission.

### 7.2 Data model (the builder may refine it)
- **BaseResume:** language, Markdown, updated date. One per language. English is expected; others are optional.
- **FactEntry:** kind (preference / correction / confirmed / never-claim), text, role (optional), date, origin (setup, gap question, revision, manual edit). Rendered to `facts.md` in the skill template's layout for prompts and sync. **One ledger shared by all languages.**
- **SupportingDoc:** name, extracted text.
- **Variant:** application id, language, Markdown, PDF, created date, sent flag.
- **Application:** company, role, date (the date it was *prepared*, since summit can't tell whether the user pressed Submit), posting URL, source site, variant id. The user can delete a record for a job they abandoned.
- **JobContext:** per tab and URL, the extracted posting and pipeline state, so the panel survives switching tabs and moving between Workday pages.

### 7.3 Memory behavior
- Answers and corrections are saved immediately and never asked again.
- A **Memory** page lets the user view and edit base resumes and the ledger, and delete entries (for privacy, or to fix a wrong answer).
- *My call, on when a variant counts as sent:* a variant is **open** while its job is the one in the panel. The user can keep asking for changes after filling or downloading. Each change makes a new version of the same variant, re-uploads the PDF into the form if one was filled, and overwrites the synced files. The variant becomes **sent**, and is frozen, when the user closes that job in the panel, opens a different job, or closes or navigates away from the tab. A frozen variant never changes again.
- *My call, on spreading corrections:* a new correction always updates the open variant. If other variants are approved but still unsent (rare, because opening another job freezes the previous one), summit says "This correction also affects N unsent resumes. Update them?" and re-tailors them only after the user agrees. It never does this in the background. Sent variants are never changed, which matches the skill's rule.
- Language: summit detects the posting's language and uses that language's base resume. If there isn't one, it says so and offers to use the English base resume, and the tailored resume is then written in English. **Translating is not summit's job:** the AI never translates a resume, because job titles, metrics and claim strength drift in translation. Users who want a resume in another language add a base resume in that language.

## 8. Resumes and form filling

### 8.1 Resume format
The skill's Markdown subset (`references/format.md`), unchanged: `# Name`, contact line, `## Section`, skill rows (`- **Label**: values`), entry headers (`**Title** | Org | [Location |] Dates`), a fully italic bullet as a technologies footnote, normal bullets, and only `**bold**` and `*italic*` inline.

### 8.2 PDF rendering with pdfmake
- Rebuild `build_resume.py`'s layout in pdfmake: the same order, font sizes, section rules, margins (0.45in × 0.5in), Letter or A4 from the user's preference, no tables or columns, and dates on the same line as the title.
- Hyphenated words must not break across lines, because text extraction drops the hyphen. Entry headers stay with their first bullets, and bullets don't split across pages.
- Text must be real, selectable text with embedded fonts. Bundle a font covering at least Latin (including Turkish characters), Cyrillic and Greek. Scripts outside that set are out of scope for version 1.
- Don't shrink fonts or margins to make it fit (the skill's rule).
- html2pdf.js and any canvas or image-based approach are ruled out, because they produce PDFs ATS software can't read.

### 8.3 Checking the PDF
After rendering, extract the text with pdf.js and check the page count against the target (from preferences: 1 page under about 10 years of experience, otherwise 2), that every role header line includes its dates, and that every skill row reads as one line with its label. Show the extracted text in "ATS text view".

### 8.4 Form filling
- A content script with one adapter per site (Greenhouse, Lever, Ashby, Workday) finds the fields and maps them to profile data: name, email, phone, location, links, work authorization (if set), and the resume file.
- Standard fields are mapped deterministically, with label matching as a fallback. Dropdowns are filled only when a profile value clearly matches an option. *My call:* no AI is needed for filling in version 1.
- The resume upload is set on the file input programmatically, with the events each site needs. Inputs controlled by frameworks like React get their values in a way that framework registers.
- Every field summit touches is outlined and labeled on the page: green "summit" (filled), amber "check" (unsure), red "you" (needs the user). Free-text questions and fields with no profile value are always "you".
- summit never clicks Submit, Next or any button that sends data.

## 9. Sync

- **One-way, automatic:** after a resume is approved, and shortly after ledger or log changes. summit's local data is the source of truth and overwrites its own files at the destination. The UI warns that edits made at the destination will be overwritten. More than one destination can be on. Failures show a quiet status with a retry, and summit keeps working locally.
- **What syncs:** `memory/base-resume[.<lang>].md`, `memory/facts.md`, each variant (`<slug>-resume-<company>.md` and `.pdf`, using the skill's naming), and the application log.
- **Google Drive:** sign in with `chrome.identity` and the `drive.file` scope (summit can only see files it created). Folder layout: `summit/memory/`, `summit/resumes/`, `summit/applications.csv`. Needs a Google Cloud OAuth client tied to the extension's ID.
- **Obsidian:** a folder in the user's vault, chosen with the File System Access API (the picker must be opened from an extension page after a user click). The handle is stored in IndexedDB. When Chrome requires the permission again, sync waits and shows a "Reconnect folder" button. Same file layout, with each application as its own note carrying properties (company, role, date, url, resume) so Obsidian can query them. The Local REST API plugin route is out of scope for version 1.
- **Notion:** the user creates an internal Notion integration and pastes its token, and shares a parent page with it. Notion's public sign-in flow would need a server to complete. Setup walks the user through this. summit creates a "summit" page with an **Applications** database (company, role, date, posting URL, resume PDF attached through Notion's file upload API) and pages for the base resume(s) and facts.

## 10. Licensing and trial (Polar)

- **Products:** a paid lifetime license (one-time price, License Key benefit with activation limit 3 devices, no expiry) and a free "summit trial" product (free price with email, License Key benefit that expires after 30 days, activation limit 1). There's no free tier beyond the trial and no subscription. The price is to be set by the author in Polar. (Moved from Polar, which stops processing payments on 2027-03-31.)
- **Flow:** use Polar's public customer-portal License Key API (`activate`, `validate`, `deactivate` under `api.polar.sh/v1/customer-portal/license-keys`, no auth, scoped by `organization_id`). Store the key, activation id, kind (trial or paid), expiry, and last successful check. Trial and paid are two separate Polar products, each with its own License Key benefit, told apart by benefit id; any other benefit is rejected and its activation freed. Polar answers 404 for a revoked, expired or removed key alike: summit marks it expired when the stored expiry has passed, otherwise inactive.
- **Re-checks:** every 7 days. If offline, summit keeps working for up to 30 days since the last successful check, then asks to re-check before tailoring again.
- **Dev builds:** in `pnpm dev` builds only, the keys `dev-lifetime` and `dev-trial` (30 days) activate offline without calling Polar, and re-check and remove skip the network. The code sits behind `import.meta.env.DEV`, so production builds and store zips don't contain it.
- **Devices:** Settings shows "Remove this device", which deactivates the instance so the user can move their license. When there is no license on the device, or it was removed, Settings shows a key field to activate one directly.
- **Known gap, accepted:** someone could create several trial keys with different emails.

## 11. Security and privacy

- No summit server and no analytics or telemetry. Network traffic goes only to: the active AI provider, Polar, and the sync destinations the user turned on. Everything over HTTPS.
- All personal data stays in `chrome.storage.local` and IndexedDB, plus whatever destinations the user chooses.
- Content scripts run on the supported sites, plus the active tab when the user invokes summit (`activeTab`). Content scripts never get API keys. AI calls are made from the background service worker or extension pages.
- An **Export all** feature (zip of Markdown, PDFs and log) and a **Delete all data** option in Settings.
- The Chrome Web Store needs a hosted privacy policy and an accurate data-use disclosure. Both should state the facts in this section.

## 12. Technology (decided)

- Manifest V3, TypeScript, React and Tailwind, built with **WXT** (a Vite-based extension framework). These were the author's suggested options; React + WXT is my call.
- UI: the side panel (`chrome.sidePanel`) for setup and the per-job flow, plus a full-page Settings / Memory / History view.
- Libraries: pdfmake (PDF), pdf.js (reading uploaded PDFs and checking output), mammoth (DOCX), an IndexedDB wrapper such as Dexie.
- Permissions (expected): `sidePanel`, `storage`, `unlimitedStorage`, `identity`, `activeTab`, `scripting`, `alarms` (for license re-checks and sync retries). Optional host permission `<all_urls>`, requested one site at a time when the user asks summit to read a page on a site it doesn't support. Host permissions for the four ATS domains (including `*.myworkdayjobs.com`), LinkedIn jobs pages, the four AI API hosts, `api.polar.sh`, Google APIs, and `api.notion.com`.
- Visual style: the Whiterock Design System (Studio Whiterock). Catppuccin Latte in light mode and Mocha in dark mode (follows the system setting), mauve brand accent (`#8839ef` / `#cba6f7`), Geist for UI text and Geist Mono for data, both bundled locally. Status colours (success, warning, error) are separate from the brand, and in small text the status colour goes in a dot next to readable ink. This replaced the earlier Claude-style tokens (cream, clay `#C96442`, serif headings) from the mockups.

## 13. Release

All of version 1 (every goal in §3) ships together as one release. There are no partial public releases. Internal milestones are the builder's call.

## 14. Left to the builder

- Exact prompts, JSON schemas and the default model per provider.
- How the per-site adapters detect fields, and the generic posting extractor's method.
- The exact data schema, sync debounce timing, and retry policy.
- Whether to attempt generic form filling on unknown sites in version 1.
- How many trim iterations to allow, and the wording of the cost estimate.
- Test strategy. A suggestion: saved copies of real Greenhouse, Lever, Ashby and Workday pages as test inputs, plus golden PDFs checked by text extraction.

## 15. Risks to watch

- **Workday** changes its page structure often. Expect ongoing adapter maintenance.
- **Bring-your-own-key friction** for non-technical buyers. This is the biggest setup risk to conversion.
- **Matching the PDF layout:** pdfmake has to reproduce the skill's layout. Compare outputs side by side early.
- **LinkedIn's terms:** the read-only approach is low risk but not risk-free.
