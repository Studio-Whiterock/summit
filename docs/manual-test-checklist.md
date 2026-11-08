# Manual test checklist (v1)

Run against a production build (`pnpm build`, then load `.output/chrome-mv3` unpacked in `chrome://extensions`) with a real `.env`: Lemon Squeezy store and product ids, the Google OAuth client id, and the manifest key. Record pass or fail per row with the date and build.

## Setup

- [ ] Click the summit toolbar button: the side panel opens on "Activate summit".
- [ ] Trial key from the trial checkout activates; the banner shows "Free trial active until …" (30 days out).
- [ ] Paid key activates; the banner shows "Lifetime license active."
- [ ] A 4th device with the paid key is refused with the "already used on 3 devices" message. Settings → Remove this device on another device frees a slot.
- [ ] Each provider (OpenAI, Anthropic, Gemini, xAI): a bad key shows "That key was rejected by …"; a good key shows "Key works.", the cost line, and the Advanced model list.
- [ ] Profile saves; closing and reopening the panel mid-setup resumes at the same step.
- [ ] Base resume: PDF, DOCX and Markdown each convert without tailoring; the preview and Markdown match the original wording; "Looks right" is required to continue.
- [ ] A scanned (image-only) PDF is refused with the "no readable text" message.

## One application per site

For each site, run the whole flow: open the posting → coverage appears → answer one question with a chip and one in your own words → "Tailor resume" → ask for one change that is a correction (it should say "Saved to your facts") → approve.

- [ ] Greenhouse (job-boards.greenhouse.io): approve fills name, email, phone and resume; LinkedIn is marked "check"; free-text questions are marked "you"; nothing is submitted.
- [ ] Greenhouse embedded in a company careers page (iframe): summit reads and fills inside the iframe.
- [ ] Lever (posting page, then the /apply page): fills full name, email, phone, links; location is "check".
- [ ] Ashby (/application): fills name, email and resume; the "Autofill from resume" box is left alone.
- [ ] Workday: after signing in on the site, "My Information" fills first and last name, email, phone, city and resume; dropdowns are "you". Moving to the next step shows "Workday moved to a new page" and "Fill this page" works. **Replace `tests/fixtures/sites/workday-form.synthetic.html` with a real capture of this page** (scripts stripped, personal data removed) and re-run `pnpm test`.
- [ ] LinkedIn Easy Apply job: only Approve, Download PDF and Copy text; summit never touches the LinkedIn page.
- [ ] LinkedIn "Apply on company website" to a Greenhouse, Lever, Ashby or Workday tab within 10 minutes: the panel offers "Continue with …"; continuing keeps the resume and fills the form.
- [ ] Generic careers page: "Allow summit to read <site>" prompts for that one site; after allowing, coverage appears. A page with no posting shows the paste box; pasted text works.
- [ ] "Jump to next flagged field" scrolls to each check/you field in order.
- [ ] After filling, ask for another change: the form's resume attachment is replaced with the new PDF.
- [ ] A posting in German with only an English base resume: the notice says the resume is in English; the resume is in English (never translated).
- [ ] Close the tab (or navigate to another job): History shows the application, and its resume is marked sent. Reopening the job and asking for changes creates a new "-2" resume; the sent one is unchanged.
- [ ] A correction while another approved, unsent resume exists: "This correction also affects 1 unsent resumes. Update them?" appears and updating works.

## Honesty spot checks

- [ ] Ask for something the sources don't support (for example "say I led the team"): the claim check removes or refuses it, and "What changed?" shows "Removed unsupported: …".
- [ ] "ATS text view" shows dates on the same line as each job title and each skill row on one line.
- [ ] A long resume with a 1-page target is trimmed, or shows the "still longer than 1 page" warning.

## Sync

- [ ] Google Drive: Connect → the Chrome account prompt → files appear in Drive under summit/ (memory/, resumes/, applications.csv). Changing a fact updates facts.md within about 5 seconds.
- [ ] Obsidian: choose a folder in a vault → files and one note per application appear. After restarting Chrome, the status shows "Needs reconnecting"; "Reconnect folder" works.
- [ ] Notion: paste the token → Find pages → choose a page → Connect → a "summit" page with an Applications database (with the PDF attached), "Facts" and "Base resume (en)" pages.
- [ ] Turning a destination off stops syncing to it.

## License states

- [ ] Expired trial: the job page shows "Your summit license has expired…"; tailoring, questions and filling are disabled; Memory, History, Export and Sync still work.
- [ ] Offline for over 30 days (set the system clock forward, or edit `lastValidatedAt` in the extension's storage): the "recheck" banner appears; "Re-check license" restores it when online.

## Data

- [ ] Export all downloads a zip with memory/, resumes/, applications.csv and sources/.
- [ ] Delete all data (after typing "delete") empties Memory and History and returns the panel to setup; the license slot is freed.

## Network

- [ ] In DevTools → Network for the side panel, service worker and app page, the only hosts contacted are the chosen AI provider, api.lemonsqueezy.com, and the enabled sync destinations.
