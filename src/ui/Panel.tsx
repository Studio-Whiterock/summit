import type { ReactNode } from 'react';
import { Wordmark } from './Wordmark';

/** The side panel frame: header, scrolling body, sticky footer for the current primary action. */
export function Panel({ header, children, footer }: { header?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex h-screen flex-col bg-surface">
      <header className="flex items-center gap-2 border-b border-line bg-card px-3 py-2.5">
        <Wordmark />
        <div className="flex flex-1 items-center justify-end gap-2">{header}</div>
      </header>
      <main className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">{children}</main>
      {footer && <footer className="flex gap-2 border-t border-line bg-card px-3 py-2.5">{footer}</footer>}
    </div>
  );
}
