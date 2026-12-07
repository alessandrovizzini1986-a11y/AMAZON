/**
 * Eventi di malattia di un mese dal calendario del LUL: giorni di malattia di fila = un evento; i riposi e i festivi
 * in mezzo (giorni senza ore e senza altri giustificativi) non lo spezzano. Un giorno lavorato o un'altra assenza sì.
 */
export type GiornoLul = { g: number; ore: number; str?: number; giust: [string, number][] };
/** Codici di malattia nei calendari Zucchetti (MA, MAL…); MAT e simili sono maternità, non malattia. */
export const eMalattia = (codice: string) => /^MA(L\w*)?$/i.test(codice) || /^MA\d/i.test(codice);

export function eventiMalattia(giorni: GiornoLul[]): { eventi: number; giorni: number } {
  let eventi = 0, gg = 0, dentro = false;
  for (const d of [...giorni].sort((a, b) => a.g - b.g)) {
    const mal = d.giust.some(([c]) => eMalattia(c));
    if (mal) { gg++; if (!dentro) { eventi++; dentro = true; } }
    else if (d.ore > 0 || (d.str ?? 0) > 0 || d.giust.length > 0) dentro = false;
  }
  return { eventi, giorni: gg };
}
