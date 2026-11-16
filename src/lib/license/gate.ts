// What a license allows right now (spec §10). Viewing, editing memory, export and sync are never gated.
import type { LicenseState } from '../types';

export type GateReason = 'ok' | 'grace' | 'no_license' | 'expired' | 'recheck_needed' | 'disabled';
export interface Gate {
  canTailor: boolean;
  reason: GateReason;
}

export const DAY = 86_400_000;
export const RECHECK_AFTER_DAYS = 7;
export const OFFLINE_GRACE_DAYS = 30;

export function gate(state: LicenseState | null, now: Date): Gate {
  if (!state || state.status === 'inactive') return { canTailor: false, reason: 'no_license' };
  if (state.status === 'disabled') return { canTailor: false, reason: 'disabled' };
  if (state.status === 'expired' || (state.expiresAt && new Date(state.expiresAt) <= now)) return { canTailor: false, reason: 'expired' };
  const age = now.getTime() - new Date(state.lastValidatedAt).getTime();
  if (age > OFFLINE_GRACE_DAYS * DAY) return { canTailor: false, reason: 'recheck_needed' };
  if (age > RECHECK_AFTER_DAYS * DAY) return { canTailor: true, reason: 'grace' };
  return { canTailor: true, reason: 'ok' };
}
