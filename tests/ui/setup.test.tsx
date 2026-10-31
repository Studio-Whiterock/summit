import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const activate = vi.fn();
vi.mock('../../src/lib/license/lemon', () => ({ activate, gate: () => ({ canTailor: true, reason: 'ok' }) }));
const testKey = vi.fn();
const listModels = vi.fn(async () => ['claude-sonnet-5-5', 'claude-opus-5-5']);
vi.mock('../../src/lib/ai/registry', () => ({
  getProvider: () => ({ testKey, listModels }),
  DEFAULT_MODELS: { openai: 'gpt-6.1-sol', anthropic: 'claude-sonnet-5-5', gemini: 'gemini-3.8-flash', xai: 'grok-4.7' },
  PROVIDER_NAMES: { openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Google Gemini', xai: 'xAI Grok' },
}));
const extractText = vi.fn(async () => ({ text: 'Jane Doe resume text' }));
vi.mock('../../src/lib/ingest/extract', () => ({ extractText, IngestError: class extends Error {} }));
const bootstrapBaseResume = vi.fn(async () => ({ markdown: '# Jane Doe\n## Experience', language: 'en' }));
vi.mock('../../src/lib/pipeline/write', () => ({ bootstrapBaseResume }));
vi.mock('../../src/lib/resume/pdf', () => ({ renderResumePdf: vi.fn(async () => new Uint8Array([37, 80, 68, 70])) }));
vi.mock('../../src/lib/sync/queue', () => ({ requestSync: vi.fn(), runSync: vi.fn(), syncStatus: vi.fn(async () => ({ drive: { state: 'off' }, obsidian: { state: 'off' }, notion: { state: 'off' } })) }));

const { SetupWizard } = await import('../../src/ui/setup/SetupWizard');
const { AiError } = await import('../../src/lib/ai/errors');
const { license, setup, profile, providers } = await import('../../src/lib/storage/settings');
const { db } = await import('../../src/lib/storage/db');

beforeEach(async () => {
  vi.clearAllMocks();
  await db.baseResumes.clear();
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:preview');
  globalThis.URL.revokeObjectURL = vi.fn();
});

describe('license step', () => {
  it('only lets you continue once the key is activated', async () => {
    activate.mockResolvedValue({ key: 'K', instanceId: 'i', kind: 'trial', expiresAt: '2026-11-22T00:00:00Z', lastValidatedAt: '', status: 'active' });
    render(<SetupWizard onDone={() => {}} />);
    const next = await screen.findByRole('button', { name: 'Continue' });
    expect(next).toBeDisabled();
    await userEvent.type(screen.getByLabelText('License key'), 'K');
    await userEvent.click(screen.getByRole('button', { name: 'Activate' }));
    await waitFor(() => expect(next).toBeEnabled());
    expect(screen.getByText(/Free trial active until/)).toBeInTheDocument();
    expect((await license.getValue())?.key).toBe('K');
  });

  it('shows why activation failed', async () => {
    activate.mockRejectedValue(new Error("That license key wasn't recognised. Check you copied all of it."));
    render(<SetupWizard onDone={() => {}} />);
    await userEvent.type(await screen.findByLabelText('License key'), 'bad');
    await userEvent.click(screen.getByRole('button', { name: 'Activate' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("That license key wasn't recognised.");
  });
});

describe('provider step', () => {
  beforeEach(() => setup.setValue({ completed: false, step: 'provider' }));

  it('explains a rejected key in plain words', async () => {
    testKey.mockRejectedValue(new AiError('invalid_key', '401'));
    render(<SetupWizard onDone={() => {}} />);
    await userEvent.click(await screen.findByRole('radio', { name: /Anthropic/ }));
    await userEvent.type(screen.getByLabelText('API key'), 'sk-ant-bad');
    await userEvent.click(screen.getByRole('button', { name: 'Test key' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That key was rejected by Anthropic. Check you copied all of it.');
  });

  it('saves a working key, makes it the active provider and shows a rough cost', async () => {
    testKey.mockResolvedValue(undefined);
    render(<SetupWizard onDone={() => {}} />);
    await userEvent.click(await screen.findByRole('radio', { name: /Anthropic/ }));
    await userEvent.type(screen.getByLabelText('API key'), ' sk-ant-good ');
    await userEvent.click(screen.getByRole('button', { name: 'Test key' }));
    expect(await screen.findByText('Key works.')).toBeInTheDocument();
    expect(screen.getByText(/per application/)).toBeInTheDocument();
    expect(screen.getByText(/stored in Chrome on this computer, unencrypted/)).toBeInTheDocument();
    expect(await providers.getValue()).toMatchObject({ active: 'anthropic', keys: { anthropic: 'sk-ant-good' } });
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });
});

describe('resuming setup', () => {
  it('opens on the step you left', async () => {
    await setup.setValue({ completed: false, step: 'profile' });
    render(<SetupWizard onDone={() => {}} />);
    expect(await screen.findByRole('heading', { name: 'Your details' })).toBeInTheDocument();
  });
});

describe('resume step', () => {
  beforeEach(async () => {
    await setup.setValue({ completed: false, step: 'resume' });
    await profile.setValue({ firstName: 'Jane', lastName: 'Doe', email: 'j@x.io', phone: '', city: 'Berlin', country: 'Germany' });
  });

  it('cannot finish until you confirm the converted base resume', async () => {
    render(<SetupWizard onDone={() => {}} />);
    const input = await screen.findByLabelText('Your current resume');
    await userEvent.upload(input, new File(['%PDF'], 'cv.pdf', { type: 'application/pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Convert' }));
    const ok = await screen.findByRole('button', { name: 'Looks right' });
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    expect((await setup.getValue()).step).toBe('resume');
    expect(await db.baseResumes.count()).toBe(0);
    await userEvent.click(ok);
    await waitFor(async () => expect((await setup.getValue()).step).toBe('sync'));
    expect(await db.baseResumes.get('en')).toMatchObject({ markdown: '# Jane Doe\n## Experience', approved: true });
  });
});

describe('sync step', () => {
  it('"Skip for now" finishes setup', async () => {
    await setup.setValue({ completed: false, step: 'sync' });
    const onDone = vi.fn();
    render(<SetupWizard onDone={onDone} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Skip for now' }));
    await waitFor(async () => expect((await setup.getValue()).completed).toBe(true));
    expect(onDone).toHaveBeenCalled();
  });
});
