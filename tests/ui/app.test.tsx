import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const requestSync = vi.fn();
vi.mock('../../src/lib/sync/queue', () => ({ requestSync, runSync: vi.fn(), syncStatus: vi.fn(async () => ({ drive: { state: 'off' }, obsidian: { state: 'off' }, notion: { state: 'off' } })) }));
vi.mock('../../src/lib/resume/pdf', () => ({ renderResumePdf: vi.fn(async () => new Uint8Array([37])) }));
vi.mock('../../src/config', () => ({ config: { polarOrgId: 'org-1', polarPaidBenefitId: 'ben-paid', polarTrialBenefitId: 'ben-trial', buyUrl: '', trialUrl: '', googleClientId: '' } }));
const activate = vi.fn();
vi.mock('../../src/lib/license/polar', async (original) => ({ ...(await original<typeof import('../../src/lib/license/polar')>()), activate }));

const { AppShell } = await import('../../src/ui/app/AppShell');
const { db } = await import('../../src/lib/storage/db');
const { addFact } = await import('../../src/lib/memory/facts');
const { license } = await import('../../src/lib/storage/settings');

beforeEach(async () => {
  requestSync.mockClear();
  await Promise.all([db.facts.clear(), db.applications.clear(), db.variants.clear(), db.baseResumes.clear()]);
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:file');
  globalThis.URL.revokeObjectURL = vi.fn();
});

describe('Memory', () => {
  it('deletes a fact and syncs the change', async () => {
    await addFact({ kind: 'confirmed', text: 'Used Rust in side projects', topic: 'Rust' }, 'question', '2026-10-20');
    requestSync.mockClear();
    render(<AppShell initialTab="memory" />);
    const item = (await screen.findByText('Used Rust in side projects')).closest('li')!;
    await userEvent.click(within(item).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Used Rust in side projects')).toBeNull());
    expect(requestSync).toHaveBeenCalled();
    expect(await db.facts.count()).toBe(0);
  });

  it('edits a fact', async () => {
    await addFact({ kind: 'never_claim', text: 'No Kubernetes operators' }, 'manual', '2026-10-20');
    render(<AppShell initialTab="memory" />);
    const item = (await screen.findByText('No Kubernetes operators')).closest('li')!;
    await userEvent.click(within(item).getByRole('button', { name: 'Edit' }));
    const input = within(item).getByLabelText('Fact');
    await userEvent.clear(input);
    await userEvent.type(input, 'No Kubernetes operators, only Helm charts');
    await userEvent.click(within(item).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('No Kubernetes operators, only Helm charts')).toBeInTheDocument();
  });

  it('still lets you edit memory when the license has expired', async () => {
    await license.setValue({ key: 'k', instanceId: 'i', kind: 'trial', expiresAt: '2026-01-01T00:00:00Z', lastValidatedAt: '2026-01-01T00:00:00Z', status: 'expired' });
    render(<AppShell initialTab="memory" />);
    await userEvent.selectOptions(await screen.findByLabelText('Kind'), 'confirmed');
    await userEvent.type(screen.getByLabelText('New fact'), 'Ran the payments on-call rotation');
    await userEvent.type(screen.getByLabelText('Role (optional)'), 'Acme');
    await userEvent.click(screen.getByRole('button', { name: 'Add fact' }));
    expect(await screen.findByText('Ran the payments on-call rotation')).toBeInTheDocument();
    expect((await db.facts.toArray())[0]).toMatchObject({ kind: 'confirmed', role: 'Acme', origin: 'manual' });
  });
});

describe('Base resume editing', () => {
  it('edits the base resume Markdown, warns about unsupported Markdown, and saves it', async () => {
    await db.baseResumes.put({ language: 'en', markdown: '# Jane\n## Experience\n**Engineer** | Acme | 2020 – 2024', approved: true, updatedAt: '2026-10-01T00:00:00Z' });
    render(<AppShell initialTab="memory" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const editor = screen.getByLabelText('Base resume Markdown');
    await userEvent.clear(editor);
    await userEvent.type(editor, '# Jane{enter}## Experience{enter}### Oops');
    expect(await screen.findByText('"### Oops" is a heading level the format does not support.')).toBeInTheDocument();
    await userEvent.clear(editor);
    await userEvent.type(editor, '# Jane{enter}## Experience{enter}**Engineer** | Acme | 2019 – 2024');
    requestSync.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Save base resume' }));
    await waitFor(async () => expect((await db.baseResumes.get('en'))?.markdown).toBe('# Jane\n## Experience\n**Engineer** | Acme | 2019 – 2024'));
    expect((await db.baseResumes.get('en'))?.approved).toBe(true);
    expect(requestSync).toHaveBeenCalled();
  });
});

describe('History', () => {
  it('lists each application with its posting and resume downloads', async () => {
    await db.variants.put({ id: 'v1', jobKey: 'k', applicationId: 'a1', language: 'en', markdown: '# Jane', pdf: new Uint8Array([37, 80]), status: 'sent', fileBase: 'jane-doe-resume-acme', createdAt: '', updatedAt: '' });
    await db.applications.bulkPut([
      { id: 'a1', company: 'Acme', role: 'Backend Engineer', preparedAt: '2026-10-20', postingUrl: 'https://jobs.lever.co/acme/1', site: 'lever', variantId: 'v1' },
      { id: 'a2', company: 'Globex', role: 'Platform Engineer', preparedAt: '2026-10-22', postingUrl: 'https://jobs.ashbyhq.com/globex/2', site: 'ashby', variantId: 'missing' },
    ]);
    render(<AppShell initialTab="history" />);
    const rows = await screen.findAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(within(rows[1]!).getByText('Globex')).toBeInTheDocument();
    const acme = rows.find((r) => within(r).queryByText('Acme'))!;
    expect(within(acme).getByRole('link', { name: 'Backend Engineer' })).toHaveAttribute('href', 'https://jobs.lever.co/acme/1');
    const saved = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await userEvent.click(within(acme).getByRole('button', { name: 'PDF' }));
    await userEvent.click(within(acme).getByRole('button', { name: 'Markdown' }));
    expect(saved.mock.contexts.map((a) => (a as HTMLAnchorElement).download)).toEqual(['jane-doe-resume-acme.pdf', 'jane-doe-resume-acme.md']);
    saved.mockRestore();
  });

  it('deletes a record for a job you abandoned', async () => {
    await db.applications.put({ id: 'a1', company: 'Acme', role: 'Backend', preparedAt: '2026-10-20', postingUrl: 'https://x/1', site: 'lever', variantId: 'v1' });
    render(<AppShell initialTab="history" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete record' }));
    await waitFor(async () => expect(await db.applications.count()).toBe(0));
    expect(requestSync).toHaveBeenCalled();
  });
});

describe('Settings', () => {
  it('keeps "Delete all data" disabled until you type delete', async () => {
    render(<AppShell initialTab="settings" />);
    const button = await screen.findByRole('button', { name: 'Delete all data' });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Type delete to confirm'), 'delet');
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Type delete to confirm'), 'e');
    expect(button).toBeEnabled();
  });

  it('activates a license key right here when this device has none', async () => {
    activate.mockResolvedValue({ key: 'K', instanceId: 'i', kind: 'paid', expiresAt: null, lastValidatedAt: '2026-10-23T00:00:00Z', status: 'active' });
    render(<AppShell initialTab="settings" />);
    expect(await screen.findByText('No license on this device. Paste your key to activate summit.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('License key'), 'K');
    await userEvent.click(screen.getByRole('button', { name: 'Activate' }));
    expect(await screen.findByText('Lifetime')).toBeInTheDocument();
    expect(activate).toHaveBeenCalledWith('K');
    expect((await license.getValue())?.key).toBe('K');
  });

  it('offers to activate again when this device was removed from the license', async () => {
    await license.setValue({ key: 'k', instanceId: 'i', kind: 'paid', expiresAt: null, lastValidatedAt: '2026-10-23T00:00:00Z', status: 'inactive' });
    render(<AppShell initialTab="settings" />);
    expect(await screen.findByText('This device was removed from the license. Paste a key to activate it again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Activate' })).toBeDisabled();
  });

  it("turns off Google Drive when the build has no OAuth client id", async () => {
    render(<AppShell initialTab="settings" />);
    expect(await screen.findByRole('button', { name: 'Connect Google Drive' })).toBeDisabled();
    expect(screen.getByText("Drive sync isn't set up in this build.")).toBeInTheDocument();
  });
});
