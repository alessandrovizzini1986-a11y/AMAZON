// Token dell'agente (lato server). Formato dei lotti e controlli in ./lotto.
import { createHash, timingSafeEqual } from 'node:crypto';
export * from './lotto';

export const hashToken = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');

/** Confronto a tempo costante tra il token ricevuto e l'hash salvato nel DB. */
export function tokenValido(headerAuthorization: string | null | undefined, hashSalvato: string): boolean {
  const m = /^Bearer\s+(\S{32,})$/.exec(headerAuthorization ?? '');
  if (!m) return false;
  const a = Buffer.from(hashToken(m[1]), 'hex');
  const b = Buffer.from(hashSalvato, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
