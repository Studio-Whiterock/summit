import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'accent' | 'quiet' | 'link';

/* Whiterock Button: accent = DS primary (brand fill, the main action), primary = DS tonal,
   quiet = DS outline, link = DS ghost text. Hover never changes hue; press scales to 0.98. */
const STYLES: Record<Variant, string> = {
  primary: 'bg-brand-subtle text-brand-on-subtle border border-transparent hover:bg-selected',
  accent: 'bg-brand text-brand-on border border-transparent hover:bg-brand-hover active:bg-brand-pressed',
  quiet: 'bg-card text-ink border border-line-strong hover:bg-hover',
  link: 'text-brand-on-subtle underline-offset-2 hover:underline px-0 py-0 border-0 bg-transparent',
};

export function Button({ variant = 'quiet', busy, className = '', children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  const shape = variant === 'link' ? '' : 'rounded-lg px-3 py-2 font-semibold tracking-[0.01em] enabled:active:scale-[0.98]';
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`${shape} text-[12.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-45 ${STYLES[variant]} ${className}`}
    >
      {children}
    </button>
  );
}
