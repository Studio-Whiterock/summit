# Chrome Web Store listing

## Name

summit: truthful tailored resumes

## Short description (132 characters max)

Tailors your resume to the job you're viewing, asks about gaps instead of inventing them, and fills the form for your review.

## Long description

Applying to a lot of jobs? summit turns the posting you're looking at into a tailored, ATS-friendly resume and fills in the application, and you stay in control the whole way.

How it works:
• Open a job posting on Greenhouse, Lever, Ashby, Workday, LinkedIn or almost any careers page, and open summit.
• See how your experience covers the role: must-haves, strongly desired and nice-to-haves, each with the evidence from your resume.
• Answer a few quick questions about gaps summit can't settle on its own. Your answers are saved, so it never asks the same thing twice.
• Get a tailored resume as a real-text PDF and Markdown. Approve it or ask for changes until it's right.
• On supported sites, summit fills in your details and attaches the PDF, marks what you should check, and leaves the rest for you. You press Submit, never summit.

Built to stay truthful: summit never invents skills, metrics or titles, and never makes a claim stronger than your sources support. Gaps are reported to you, not hidden.

Your data stays yours: there is no summit server and no analytics. Your resumes, memory and keys stay in Chrome on your computer. Optionally sync copies to your own Google Drive, Obsidian vault or Notion workspace.

Bring your own AI key: works with OpenAI, Anthropic (Claude), Google Gemini or xAI (Grok). Requests go straight from your browser to the provider you choose.

Pricing: a one-time lifetime license, with a free 30-day trial key. You pay your AI provider directly for what you use, typically a few cents per application.

## Category

Productivity (alternative: Tools)

## Single purpose

summit helps you apply for jobs: it reads the job posting you're viewing, writes a resume tailored to it from your own verified experience, and fills the application form for you to review and submit yourself.

## Permission justifications

| Permission | Why summit needs it |
|---|---|
| `sidePanel` | summit's interface lives in Chrome's side panel next to the job posting. |
| `storage` | Saves settings, the license status, the profile and API keys locally. |
| `unlimitedStorage` | Resumes, PDFs and the facts ledger are stored locally in IndexedDB and can exceed the default quota. |
| `identity` | Signs in to Google Drive (drive.file scope) when the user chooses to sync there. |
| `activeTab` | Reads the job posting in the current tab when the user opens summit. |
| `scripting` | Injects summit's reader and form-filling scripts into the job page when the user asks. |
| `alarms` | Re-checks the license weekly and retries sync for destinations that were offline. |
| Host: `api.openai.com`, `api.anthropic.com`, `generativelanguage.googleapis.com`, `api.x.ai` | Sends tailoring requests to the AI provider the user chose, with the user's own key. |
| Host: `api.lemonsqueezy.com` | Activates and validates the user's license key. |
| Host: `www.googleapis.com` | Uploads files to the user's Google Drive when Drive sync is on. |
| Host: `api.notion.com` | Writes pages to the user's Notion workspace when Notion sync is on. |
| Host: Greenhouse, Lever, Ashby, Workday domains | Reads postings and fills application forms on these applicant tracking systems. |
| Host: `*.linkedin.com/jobs/*`, `*.indeed.com` | Reads the open job posting only. summit never writes to these pages. |
| Optional host: `<all_urls>` | Requested one site at a time, only when the user asks summit to read a job page on a site it doesn't support yet. |

## Remote code

No. All code is bundled in the extension package. AI responses are treated as data (text and JSON), never executed.

## Data use disclosure (Chrome Web Store form)

- Personally identifiable information: **Yes.** Name, email, phone, location from the profile. Used only to fill forms and write resumes. Stored locally; sent only to the user's chosen AI provider and sync destinations.
- Authentication information: **Yes.** The user's AI API keys and Notion token, stored locally, sent only to the matching provider.
- Website content: **Yes.** The text of job postings the user opens, sent to the user's chosen AI provider.
- Health, financial and payment, personal communications, location tracking, web history, user activity: **No.**
- Certifications: data is not sold to third parties, not used or transferred for purposes unrelated to the single purpose, and not used to determine creditworthiness or for lending.

## Privacy policy URL

Host `docs/privacy-policy.md` as a public page, for example on GitHub Pages, and enter that URL.
