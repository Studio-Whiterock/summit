import { useState } from 'react';
import { Wordmark } from '../Wordmark';
import { HistoryPage } from './HistoryPage';
import { MemoryPage } from './MemoryPage';
import { SettingsPage } from './SettingsPage';

type Tab = 'settings' | 'memory' | 'history';
const TABS: { id: Tab; label: string }[] = [
  { id: 'memory', label: 'Memory' },
  { id: 'history', label: 'History' },
  { id: 'settings', label: 'Settings' },
];

/** The full-page view: everything that doesn't fit the side panel. Never gated by the license. */
export function AppShell({ initialTab = 'memory' }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-3xl items-center gap-6 px-4 py-3">
          <Wordmark />
          <nav role="tablist" aria-label="summit" className="flex gap-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-[13px] focus-visible:outline-2 focus-visible:outline-focus ${tab === t.id ? 'bg-brand-subtle font-semibold text-brand-on-subtle' : 'font-medium text-muted hover:bg-hover hover:text-ink'}`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">
        {tab === 'memory' && <MemoryPage />}
        {tab === 'history' && <HistoryPage />}
        {tab === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
}
