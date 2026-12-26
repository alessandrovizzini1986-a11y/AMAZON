/**
 * Raccordo dei totali (prompt «sito intelligente», fase 2, titolare 15/12/2026): ogni grandezza (persone SIC, STD, mezzi…) ha
 * un totale di riferimento (la definizione canonica) e ogni pagina che la conta in un altro modo è una variante dichiarata:
 * totale della pagina = riferimento + pezzi con un nome. Quello che i pezzi non spiegano è il residuo; un pezzo che non ha una
 * ragione buona (codice fiscale diverso, persona senza scheda HR…) è un'eccezione, con causa probabile e cosa fare.
 * Regole pure, senza database: le letture stanno in src/lib/riconciliazione.ts.
 */

export type Eccezione = { causa: string; azione: string; href: string; impatto: string };
/** `valore` con il segno: + aggiunge al riferimento, − toglie. `nomi`: chi c'è dentro (solo per le persone, pagina del super admin). */
export type Pezzo = { testo: string; valore: number; nomi?: string[]; eccezione?: Eccezione };
export type Voce = {
  pagina: string; href: string; etichetta: string; valore: number | null; regola: string;
  /** il totale di riferimento della grandezza (uno per blocco) */
  riferimento?: boolean;
  /** un totale di un'altra cosa mostrato accanto (es. GLS vicino ad Amazon): non si raccorda */
  aParte?: boolean;
  pezzi: Pezzo[];
};
export type Blocco = { id: string; titolo: string; periodo: string; voci: Voce[] };

export const riferimentoDi = (b: Blocco) => b.voci.find((v) => v.riferimento) ?? null;

/** Quanto della differenza tra la pagina e il riferimento i pezzi non spiegano. Null se manca un dato. */
export function residuo(v: Voce, rif: Voce | null): number | null {
  if (v.riferimento || v.aParte || !rif || rif.valore === null || v.valore === null) return null;
  return v.valore - rif.valore - v.pezzi.reduce((a, p) => a + p.valore, 0);
}

/** Un totale che si dovrebbe confrontare ma non si può (il dato manca o la lettura è fallita): resta in elenco come «manca un dato», mai saltato in silenzio. */
export const voceMancante = (v: Pick<Voce, "pagina" | "href" | "etichetta" | "regola">, valore: number | null = null): Voce => ({ ...v, valore, pezzi: [] });

/** Quanti totali non si sono potuti confrontare: finché ce n'è uno non si può dire che tornano tutti. */
export const confrontiMancanti = (blocchi: Blocco[]) => blocchi.reduce((a, b) => a + b.voci.filter((v) => !v.riferimento && !v.aParte && residuo(v, riferimentoDi(b)) === null).length, 0);

const segno = (n: number) => (n >= 0 ? `+ ${n.toLocaleString("it-IT", { useGrouping: "always" })}` : `− ${(-n).toLocaleString("it-IT", { useGrouping: "always" })}`);

/** La riga di raccordo leggibile: «393 = 388 in forza oggi + 5 usciti dopo − 3 …». */
export function fraseRaccordo(v: Voce, rif: Voce): string {
  const pezzi = v.pezzi.filter((p) => p.valore !== 0);
  const r = residuo(v, rif);
  return [`${(v.valore ?? 0).toLocaleString("it-IT", { useGrouping: "always" })} = ${(rif.valore ?? 0).toLocaleString("it-IT", { useGrouping: "always" })} ${rif.etichetta}`,
    ...pezzi.map((p) => `${segno(p.valore)} ${p.testo}`),
    ...(r ? [`${segno(r)} non spiegati`] : [])].join(" ");
}

export type RigaEccezione = { blocco: string; voce: string; testo: string; quanti: number; nomi: string[] } & Eccezione;

/** Tutte le eccezioni: i pezzi senza una ragione buona e i residui che i dati non spiegano. */
export function eccezioni(blocchi: Blocco[]): RigaEccezione[] {
  const out: RigaEccezione[] = [];
  for (const b of blocchi) {
    const rif = riferimentoDi(b);
    for (const v of b.voci) {
      for (const p of v.pezzi) if (p.eccezione && p.valore !== 0) out.push({ blocco: b.titolo, voce: `${v.pagina}: ${v.etichetta}`, testo: p.testo, quanti: Math.abs(p.valore), nomi: p.nomi ?? [], ...p.eccezione });
      const r = residuo(v, rif);
      if (r) out.push({ blocco: b.titolo, voce: `${v.pagina}: ${v.etichetta}`, testo: "differenza che i dati non spiegano", quanti: Math.abs(r), nomi: [],
        causa: "La pagina conta con una regola che questo confronto non conosce, oppure i dati sono cambiati tra una lettura e l'altra.", azione: "Riapri la pagina: se la differenza resta, va aggiunta al raccordo la regola mancante.", href: v.href, impatto: "Il totale della pagina non torna con il riferimento." });
    }
  }
  return out;
}

export type PersonaRaccordo = { cf: string; nome: string; station: string; assunto?: string | null; cessato?: string | null };

const parole = (n: string) => n.toUpperCase().replace(/[^A-ZÀ-Ü' ]/g, " ").split(/\s+/).filter(Boolean).sort().join(" ");
const caratteriDiversi = (a: string, b: string) => (a.length !== b.length ? 99 : [...a].filter((c, i) => c !== b[i]).length);

/**
 * Persone che stanno in un elenco e non nell'altro, con le coppie che sono probabilmente la stessa persona: stessa station e
 * codice fiscale diverso di al massimo 4 caratteri, oppure stesse parole del nome (l'ordine di nome e cognome cambia da un file all'altro).
 */
export function confrontaPersone(a: PersonaRaccordo[], b: PersonaRaccordo[]) {
  const inB = new Set(b.map((p) => p.cf)), inA = new Set(a.map((p) => p.cf));
  const soloA = a.filter((p) => !inB.has(p.cf)), soloB = b.filter((p) => !inA.has(p.cf));
  const coppie: { a: PersonaRaccordo; b: PersonaRaccordo; diversi: number }[] = [];
  const usati = new Set<string>();
  for (const x of soloA) {
    const y = soloB.find((y) => !usati.has(y.cf) && ((y.station === x.station && caratteriDiversi(x.cf, y.cf) <= 4) || (x.nome && parole(x.nome) === parole(y.nome))));
    if (y) { usati.add(y.cf); coppie.push({ a: x, b: y, diversi: caratteriDiversi(x.cf, y.cf) }); }
  }
  const inCoppiaA = new Set(coppie.map((c) => c.a.cf)), inCoppiaB = new Set(coppie.map((c) => c.b.cf));
  return { soloA: soloA.filter((p) => !inCoppiaA.has(p.cf)), soloB: soloB.filter((p) => !inCoppiaB.has(p.cf)), coppie };
}
