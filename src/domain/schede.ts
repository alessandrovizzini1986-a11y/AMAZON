/**
 * Le righe di schede in cima alle pagine: quale scheda è accesa e quando sotto ce n'è una seconda (24/12/2026, pagine di
 * Amazon). Regole pure, le usano `Tabs` e `SchedeDoppie`.
 */
export type Scheda = { href: string; label: string; exact?: boolean; /** le pagine della seconda riga, la scheda stessa compresa */ sotto?: Scheda[] };

/** `p` è la pagina `h` o una pagina sotto di lei. */
export const sullaPagina = (p: string, h: string): boolean => p === h || p.startsWith(`${h}/`);

/** Una scheda con le sue pagine sotto è accesa su quelle pagine e basta: «Fatture» non si accende sul Forecast, che sta sotto lo stesso indirizzo. */
export const schedaAccesa = (p: string, s: Scheda): boolean => (s.sotto ? s.sotto.some((x) => schedaAccesa(p, x)) : s.exact ? p === s.href : sullaPagina(p, s.href));

/** Le due righe da disegnare: con una scheda sola non c'è niente da scegliere, e la riga non c'è. `di` = la scheda accesa. */
export function righeSchede(p: string, schede: Scheda[]): { sopra: Scheda[]; sotto: Scheda[]; di: string | null } {
  const accesa = schede.find((s) => schedaAccesa(p, s)), sotto = accesa?.sotto ?? [];
  return { sopra: schede.length >= 2 ? schede : [], sotto: sotto.length >= 2 ? sotto : [], di: accesa?.label ?? null };
}
