// Injected on demand into the job page's frames. Exposes fill helpers for the side panel to call via scripting.executeScript.
// It receives the profile and the resume PDF only; it never sees API keys and never clicks or submits anything.
import { clearMarks, focusField } from '../lib/fill/dom';
import { fillForm, findFields, replaceResume, watchWorkdaySteps } from '../lib/fill/run';
import type { DetectedField } from '../lib/fill/types';
import { detectSite } from '../lib/sites/detect';
import type { Profile } from '../lib/types';

type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };

function attempt<T>(fn: () => T): Outcome<T> {
  try {
    return { ok: true, value: fn() };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const pdfFile = (bytes: number[], name: string) => new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });

export default defineUnlistedScript(() => {
  const g = globalThis as unknown as { __summitFiller?: unknown };
  if (g.__summitFiller) return;
  const site = () => detectSite(location.href);
  let fields: DetectedField[] = [];
  let stopWatching: (() => void) | null = null;

  g.__summitFiller = {
    count: () => {
      try {
        return findFields(document, site()).length;
      } catch {
        return 0;
      }
    },
    fill: (profile: Profile, bytes: number[], name: string) =>
      attempt(() => {
        const reports = fillForm(document, site(), profile, pdfFile(bytes, name));
        fields = findFields(document, site());
        if (site() === 'workday' && !stopWatching) {
          stopWatching = watchWorkdaySteps(document, () => void browser.runtime.sendMessage({ type: 'workday-step' }));
        }
        return reports;
      }),
    replace: (bytes: number[], name: string) => attempt(() => replaceResume(document, site(), pdfFile(bytes, name))),
    focus: (index: number) => {
      const f = fields[index];
      if (f) focusField(f.el);
    },
    clear: () => {
      clearMarks();
      stopWatching?.();
      stopWatching = null;
    },
  };
});
