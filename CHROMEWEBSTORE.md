# Chrome Web Store Listing — summit

> Last Updated: 2026-11-16

Source of truth for the Chrome Developer Dashboard. Facts here come from the built manifest (`wxt.config.ts`, `src/lib/hosts.ts`) and the design spec (§10 licensing, §11 security and privacy). If either changes, update this file.

## Store Listing

**Extension Name** [REQUIRED]

summit

**Short Description** [REQUIRED]

Tailors your resume to the job you're looking at, truthfully, and fills the application for your review.

**Detailed Description** [REQUIRED]

<!-- Plain text: the store strips Markdown. -->

summit reads the job posting in your current tab, asks you about gaps in your experience, writes a tailored resume that only claims what you've actually done, and fills the application form for you to check before you submit.

What it does for you:
Shows how your experience covers the posting's must-have, strongly desired and nice-to-have requirements.
Asks a few short questions where the posting needs something your resume doesn't show, and remembers your answers so it never asks again.
Writes a tailored resume from your own base resume, then checks every claim against your sources and removes anything they don't support. It never invents skills, titles or numbers.
Produces a real-text PDF that applicant tracking systems can read, and shows you the exact text they will see.
Fills the standard fields and attaches the resume on Greenhouse, Lever, Ashby and Workday application forms, and marks every field it touched so you can check it. It never presses Submit or Next.
On LinkedIn and Indeed it only reads the posting you have open. It never writes to those pages.
Keeps a log of the applications you prepared, and can copy your resumes and log to Google Drive, an Obsidian folder or Notion.
Writes each resume in the language of the base resume it starts from. It doesn't translate.

How to use it:
1. Activate a license key, or start the free 30-day trial to get one by email.
2. Connect your own AI account: OpenAI, Anthropic, Google Gemini or xAI. You pay the provider directly for what you use.
3. Add your details and upload your current resume. summit converts it to its working format, and you confirm it.
4. Open a job posting and click the summit icon. Answer any questions, review the tailored resume, then approve it to fill the form.

Privacy:
summit has no server and no analytics. Your resumes, answers and application log stay in Chrome on your computer. Posting text and your resume go only to the AI provider you chose, using your own key. Your license key goes only to Lemon Squeezy to check it. Sync goes only to the Drive, Obsidian or Notion destinations you turn on. Your AI key is stored in Chrome on this computer, unencrypted. You can export everything or delete it all from Settings at any time, and an expired license never locks you out of your own data.

Support:
TODO: support email or URL.

**Category** [REQUIRED]

Productivity

**Single Purpose** [REQUIRED]

Helps the user apply to the job posting open in their tab, by tailoring their resume to it truthfully and filling its application form for them to review.

**Primary Language** [REQUIRED]

English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | public/icon/128.png |
| Screenshot 1 [REQUIRED] | 1280×800 or 640×400 | ⬜ Not created | |
| Screenshot 2 [RECOMMENDED] | 1280×800 or 640×400 | ⬜ Not created | |
| Screenshot 3 [RECOMMENDED] | 1280×800 or 640×400 | ⬜ Not created | |
| Screenshot 4 | 1280×800 or 640×400 | ⬜ Not created | |
| Screenshot 5 | 1280×800 or 640×400 | ⬜ Not created | |
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | |
| Marquee Promo Tile | 1400×560 | ⬜ Not created | |

### Screenshot Notes

1. A Greenhouse posting with the side panel open, showing coverage ("9 / 12") and the requirements list.
2. The Questions step: one gap question with its one-tap answers.
3. The tailored resume: PDF preview, "What changed?", and the claims flagged for the user to confirm.
4. A filled Greenhouse form with summit's field marks, next to the panel's fill results ("Filled", "Check this", "Needs you").
5. The full-page Memory view with base resumes and facts.

Use the example resume in `skill/example-resume.md`, never a real one.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| sidePanel | permissions | summit's whole interface is a side panel that sits next to the job posting, so the user can read the posting and their tailored resume side by side. |
| storage | permissions | Saves the user's settings, profile, AI provider key, license status and sync choices on this computer, and remembers which tab holds which job while the browser is open. |
| unlimitedStorage | permissions | Keeps the user's base resumes, tailored resume PDFs, facts and application log on their own computer. A PDF per application can exceed the default storage quota. |
| identity | permissions | Signs the user in to Google Drive, only when they click "Connect Google Drive", so summit can copy their resumes into a "summit" folder. It uses the drive.file scope: summit can only see files it created. |
| activeTab | permissions | Lets summit read the job posting in the tab the user is looking at when they open summit from the toolbar, without permanent access to that site. |
| scripting | permissions | Reads the posting text from the job page, and on supported application forms fills the user's details and attaches their resume. It runs only when the user opens or asks summit, and never clicks Submit, Next or any other button. |
| alarms | permissions | Re-checks the license once a day (it only contacts Lemon Squeezy when the last check is 7 days old), and retries sync every 15 minutes when a destination was offline. |
| https://api.openai.com/* | host_permissions | Sends the posting and the user's resume to OpenAI, with the user's own API key, when they choose OpenAI as their AI provider. |
| https://api.anthropic.com/* | host_permissions | Sends the posting and the user's resume to Anthropic, with the user's own API key, when they choose Anthropic as their AI provider. |
| https://generativelanguage.googleapis.com/* | host_permissions | Sends the posting and the user's resume to Google Gemini, with the user's own API key, when they choose Gemini as their AI provider. |
| https://api.x.ai/* | host_permissions | Sends the posting and the user's resume to xAI, with the user's own API key, when they choose xAI Grok as their AI provider. |
| https://api.lemonsqueezy.com/* | host_permissions | Activates, re-checks and removes the user's license key with Lemon Squeezy, summit's license seller. Only the key and this device's activation id are sent. |
| https://www.googleapis.com/* | host_permissions | Uploads the user's resumes, facts and application log to their own Google Drive, only after they connect Drive. |
| https://api.notion.com/* | host_permissions | Copies the user's resumes and application log to their own Notion workspace, using the integration token they paste, only after they connect Notion. |
| https://boards.greenhouse.io/*, https://job-boards.greenhouse.io/*, https://my.greenhouse.io/* | host_permissions | Reads Greenhouse job postings and fills the Greenhouse application form for the user to review. |
| https://jobs.lever.co/*, https://jobs.eu.lever.co/* | host_permissions | Reads Lever job postings and fills the Lever application form for the user to review. |
| https://jobs.ashbyhq.com/* | host_permissions | Reads Ashby job postings and fills the Ashby application form for the user to review. |
| https://*.myworkdayjobs.com/*, https://*.myworkdaysite.com/* | host_permissions | Reads Workday job postings and fills each page of the Workday application for the user to review. |
| https://*.linkedin.com/jobs/* | host_permissions | Reads the LinkedIn job posting the user has open. summit never writes to LinkedIn pages. |
| https://*.indeed.com/* | host_permissions | Reads the Indeed job posting the user has open. summit never writes to Indeed pages. |
| <all_urls> | optional_host_permissions | Not granted at install. Requested for one site at a time, only when the user clicks "Allow summit to read <site>" on a job posting hosted somewhere else, such as a company careers page. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** Yes. Everything is stored on the user's computer. Nothing goes to a summit server, because there isn't one.

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | Yes: name, email, phone, links and resume content the user enters | Yes: resume content to the user's chosen AI provider; profile details into the job application form the user is filling; copies to the sync destinations the user turns on | Writing the tailored resume and filling the application | Only the AI provider the user picks, with their own key, and their own sync destinations |
| Health info | No | | | |
| Financial info | No | | | |
| Authentication info | Yes: the user's AI provider key, Notion token and license key | AI key only to its own provider; Notion token only to Notion; license key only to Lemon Squeezy | Calling the user's AI provider, syncing to Notion, checking the license | No |
| Personal communications | No | | | |
| Location | Yes: only the city and country the user types into their profile | Into application forms, and inside the resume sent to the AI provider | Filling location fields and the resume's contact line | Only as above |
| Web history | Yes: the posting URL of each application the user prepares (the application log) | Only to the sync destinations the user turns on | The user's own record of where they applied | No |
| User activity | No | | | |
| Website content | Yes: the text of the job posting the user opens summit on | To the user's chosen AI provider | Finding the posting's requirements and writing the resume | Only the AI provider the user picks |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]

TODO: host a policy that states the facts in spec §11 and the table above, then put its URL here.

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]

TODO

**Contact Email** [REQUIRED]

TODO

**Support URL / Email** [RECOMMENDED]

TODO

**Homepage URL** [RECOMMENDED]

TODO

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 0.1.0 | 2026-11-16 | First version: posting reading (Greenhouse, Lever, Ashby, Workday, LinkedIn and Indeed read-only, generic pages), gap questions, truthful tailored resume with real-text PDF, form filling for review, Drive/Obsidian/Notion sync, Lemon Squeezy license with 30-day trial. | Draft |

## Review Notes

### Known Issues / Limitations

- Users must bring their own AI key. Without one, summit can't analyze postings or write resumes.
- Google Drive sync needs the OAuth client id in the build (`WXT_GOOGLE_CLIENT_ID`). Without it the manifest has no `oauth2` block and the Drive button is disabled.
- Anthropic calls send the `anthropic-dangerous-direct-browser-access` header. Anthropic requires it for calls from a browser. The key is the user's own and goes only to Anthropic.
- AI keys are stored unencrypted in `chrome.storage.local`, and the UI says so.
- Workday's application form is behind sign-in. Its test fixture is synthetic until a real capture replaces it.
- Make the store zip with `pnpm zip`. It builds without the manifest `key`, which the store rejects on a new item, and it includes only the built extension (no `.env`, `node_modules` or this file).

### Rejection History

None yet.
