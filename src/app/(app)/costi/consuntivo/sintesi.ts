import { meseScritto } from "@/lib/mesi";

/**
 * Il payroll («Costi del personale PS») ha dentro Amazon (CDC 5569) e GLS (CDC 5565): si carica una volta sola, qui, e il
 * sito salva tutte e due le parti (titolare 24/12/2026). I due totali restano sempre separati. Una parte che nel file non
 * c'è si dice, e il mese che il sito ha già non si tocca.
 */
const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const dip = (n: number) => `${n} ${n === 1 ? "dipendente" : "dipendenti"}`;

/** Una parte del file. `righe` = quante se ne salvano: zero vuol dire che nel file quella parte non c'è. */
export type PartePayroll = { righe: number; dipendenti: number; totale: number };
export type PartiPayroll = { amazon: PartePayroll; gls: PartePayroll };

/** Il pulsante che salva dice che cosa salva: le parti che nel file ci sono e il mese di paga scelto nell'anteprima. */
export function bottonePayroll(x: PartiPayroll, mesePaga: string): string {
  const parti = x.amazon.righe && x.gls.righe ? ", Amazon e GLS" : x.gls.righe ? ", solo GLS" : x.amazon.righe ? ", solo Amazon" : "";
  return `Salva le paghe${mesePaga ? ` di ${meseScritto(mesePaga)}` : ""}${parti}`;
}

/** Le due righe in testa all'anteprima, una per appalto: quanto c'è nel file, o che quella parte manca e non si tocca niente. */
export function righePayroll(x: PartiPayroll): { appalto: "Amazon" | "GLS"; frase: string }[] {
  const riga = (appalto: "Amazon" | "GLS", p: PartePayroll) => ({ appalto, frase: p.righe ? `${appalto}: ${eur(p.totale)} €, ${dip(p.dipendenti)}.` : `${appalto}: nel file non c'è nessuna riga. Quello che il sito ha già resta com'è.` });
  return [riga("Amazon", x.amazon), riga("GLS", x.gls)];
}

/** Com'è andata, dopo il salvataggio. */
export function esitoPayroll(x: PartiPayroll, mesePaga: string): string {
  const m = meseScritto(mesePaga), { amazon, gls } = x;
  if (amazon.righe && gls.righe) return `Paghe di ${m} salvate ✓ Amazon ${eur(amazon.totale)} €, GLS ${eur(gls.totale)} €.`;
  if (gls.righe) return `Paghe di ${m}, GLS: salvate ✓ ${eur(gls.totale)} €. Nel file non c'è nessuna riga di Amazon: quella parte resta com'era.`;
  return `Paghe di ${m}, Amazon: salvate ✓ ${eur(amazon.totale)} €. Nel file non c'è nessuna riga di GLS: quella parte resta com'era.`;
}

/**
 * Il salvataggio di GLS si è interrotto: si dice che cosa è già salvato e che si può premere di nuovo lo stesso pulsante. Il
 * primo blocco toglie il mese prima di riscriverlo, quindi quello che c'era può non esserci più, o esserci solo in parte.
 */
export const parteGlsNonSalvata = (mesePaga: string, amazonSalvato: boolean, perche: string) =>
  `${amazonSalvato ? `Le paghe Amazon di ${meseScritto(mesePaga)} sono salvate, quelle di GLS forse no` : `Le paghe GLS di ${meseScritto(mesePaga)} forse non sono salvate`}: ${/^Non ho avuto risposta/.test(perche) ? "non ho avuto risposta" : perche.replace(/\.$/, "")}. Quelle di GLS adesso possono essere vuote o a metà. Premi di nuovo il pulsante: riscrive tutto da capo, senza doppioni.`;

/**
 * La fattura dell'agenzia (ADIT): Amazon e GLS Bologna nello stesso file, salvati insieme in due tabelle e mai sommati
 * (titolare 29/12/2026). `gls` null = nel file non c'è la colonna del progetto: non si sa, e non si tocca niente.
 */
export type ParteAdit = { righe: number; persone: number; costo: number };
export type PartiAdit = { amazon: ParteAdit; gls: ParteAdit | null };
const pers = (n: number) => `${n} ${n === 1 ? "persona" : "persone"}`;

export function bottoneAdit(x: PartiAdit, meseFattura: string): string {
  const g = !!x.gls?.righe;
  return `Salva la fattura dell'agenzia di ${meseScritto(meseFattura)}${x.amazon.righe && g ? ", Amazon e GLS" : g ? ", solo GLS" : ", solo Amazon"}`;
}

export function righeParteAdit(x: PartiAdit): { appalto: "Amazon" | "GLS"; frase: string }[] {
  const riga = (appalto: "Amazon" | "GLS", p: ParteAdit | null) => ({ appalto, frase: !p ? `${appalto}: nel file manca la colonna «Progetto OF», quindi non so quali righe sono di Bologna. Quello che il sito ha già resta com'è.` : p.righe ? `${appalto}: ${eur(p.costo)} €, ${pers(p.persone)}.` : `${appalto}: nel file non c'è nessuna riga. Quello che il sito ha già resta com'è.` });
  return [riga("Amazon", x.amazon), riga("GLS", x.gls)];
}

export function esitoAdit(x: PartiAdit, meseFattura: string): string {
  const m = meseScritto(meseFattura), g = x.gls?.righe ? x.gls : null;
  if (x.amazon.righe && g) return `Fattura dell'agenzia di ${m} salvata ✓ Amazon ${eur(x.amazon.costo)} €, GLS ${eur(g.costo)} €.`;
  if (g) return `Fattura dell'agenzia di ${m}, GLS: salvata ✓ ${eur(g.costo)} €. Nel file non c'è nessuna riga di Amazon: quella parte resta com'era.`;
  return `Fattura dell'agenzia di ${m}, Amazon: salvata ✓ ${eur(x.amazon.costo)} €. ${x.gls ? "Nel file non c'è nessuna riga di GLS" : "Le righe di GLS non si riconoscono"}: quella parte resta com'era.`;
}

export const aditGlsNonSalvata = (meseFattura: string, amazonSalvato: boolean, perche: string) =>
  `${amazonSalvato ? `La fattura Amazon di ${meseScritto(meseFattura)} è salvata, la parte GLS forse no` : `La parte GLS della fattura di ${meseScritto(meseFattura)} forse non è salvata`}: ${/^Non ho avuto risposta/.test(perche) ? "non ho avuto risposta" : perche.replace(/\.$/, "")}. Quella di GLS adesso può essere vuota o a metà. Premi di nuovo il pulsante: riscrive tutto da capo, senza doppioni.`;
