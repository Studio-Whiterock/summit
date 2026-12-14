# summit privacy policy

*Last updated: 2026-12-14.*

summit is a free, open-source browser extension for Chrome and Firefox that tailors your resume to the job posting you're viewing and helps you fill in the application. This policy explains what summit does with your data. The short version: **your data stays on your computer, and summit's makers never receive it.**

## There is no summit server

summit has no server of its own and no account system. Its source code is public, so you can check every claim in this policy. It doesn't collect analytics, usage statistics, crash reports or telemetry. Nobody at summit can see your resumes, your answers, your application history or your API keys.

## What summit stores, and where

Everything is stored locally in your browser on your computer:

- **Settings** (in the extension's local storage): your chosen AI provider, your AI API key(s), your profile (name, email, phone, city, country, links, optional work authorization), resume preferences, and sync settings including a Notion integration token if you add one. **API keys and tokens are stored unencrypted** in your browser's extension storage on your computer.
- **Documents** (in IndexedDB): your base resume(s), the facts you confirm or correct (your "facts ledger"), supporting documents you upload, tailored resumes (Markdown and PDF), the list of applications you prepared, and sync bookkeeping (which files were synced, and the Obsidian folder you chose).

Uninstalling summit deletes all of this. Settings → Your data → **Delete all data** deletes it without uninstalling, and **Export all** downloads a copy as a zip file.

## Who summit sends data to

summit only connects to the services below, only over HTTPS, and only for the purpose stated.

| Service | When | What is sent |
|---|---|---|
| The AI provider you chose (OpenAI `api.openai.com`, Anthropic `api.anthropic.com`, Google Gemini `generativelanguage.googleapis.com`, or xAI `api.x.ai`) | When you tailor a resume or answer a question | The job posting text, your base resume, your facts ledger, supporting documents you uploaded, your profile details needed for the resume, and your API key. Your use is governed by that provider's terms and privacy policy. |
| Google Drive (`www.googleapis.com`) | Only if you connect Drive (Chrome only) | Your memory files, approved resumes and application log, written to a "summit" folder. summit uses the `drive.file` permission, so it can only see files it created. |
| Notion (`api.notion.com`) | Only if you connect Notion | The same files, as pages and an Applications database under the page you choose. |
| Obsidian | Only if you choose a vault folder (Chrome only) | Files are written to that folder on your computer. Nothing is sent over the network. |

## Job pages

summit reads the text of the job posting you have open when you use it. On supported application sites (Greenhouse, Lever, Ashby, Workday) it fills in form fields with your profile details and attaches your resume when you approve it. **summit never submits an application.** You review the form and press the site's own submit button. On LinkedIn and Indeed, summit only reads the open posting and never changes the page. On other sites, summit reads pages only after you allow that site.

## Your choices

- Choose which AI provider receives your data, or remove your key at any time in Settings.
- Sync is off until you connect a destination, and you can turn each one off.
- Edit or delete any fact, base resume or application record in summit's Memory and History pages.

## Changes and contact

If this policy changes, the new version will be published at the same address with a new date.

Questions and problems: open an issue at https://github.com/Studio-Whiterock/summit/issues.
