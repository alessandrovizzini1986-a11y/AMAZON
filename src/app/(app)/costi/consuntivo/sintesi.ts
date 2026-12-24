/**
 * Il payroll («Costi del personale PS») ha dentro Amazon (CDC 5569) e GLS (CDC 5565): si carica una volta sola, qui, e il
 * sito salva tutte e due le parti (titolare 24/12/2026). I due totali restano sempre separati. Una parte che nel file non
 * c'è si dice, e il mese che il sito ha già non si tocca.
 */
const it = (m: string) => m.split("-").reverse().join("/");
const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const dip = (n: number) => `${n} ${n === 1 ? "dipendente" : "dipendenti"}`;

/** Una parte del file. `righe` = quante se ne salvano: zero vuol dire che nel file quella parte non c'è. */
export type PartePayroll = { righe: number; dipendenti: number; totale: number };
export type PartiPayroll = { amazon: PartePayroll; gls: PartePayroll };

/** Il pulsante che salva dice che cosa salva: le parti che nel file ci sono e il mese di paga scelto nell'anteprima. */
export function bottonePayroll(x: PartiPayroll, mesePaga: string): string {
  const parti = x.amazon.righe && x.gls.righe ? ", Amazon e GLS" : x.gls.righe ? ", solo GLS" : x.amazon.righe ? ", solo Amazon" : "";
  return `Salva Costi del personale${mesePaga ? ` ${it(mesePaga)}` : ""}${parti}`;
}

/** Le due righe in testa all'anteprima, una per appalto: quanto c'è nel file, o che quella parte manca e non si tocca niente. */
export function righePayroll(x: PartiPayroll): { appalto: "Amazon" | "GLS"; frase: string }[] {
  const riga = (appalto: "Amazon" | "GLS", cdc: number, p: PartePayroll) => ({ appalto, frase: p.righe ? `${appalto} (CDC ${cdc}): ${eur(p.totale)} €, ${dip(p.dipendenti)}.` : `${appalto} (CDC ${cdc}): nel file non c'è nessuna riga. Quello che il sito ha già resta com'è.` });
  return [riga("Amazon", 5569, x.amazon), riga("GLS", 5565, x.gls)];
}

/** Com'è andata, dopo il salvataggio. */
export function esitoPayroll(x: PartiPayroll, mesePaga: string): string {
  const m = it(mesePaga), { amazon, gls } = x;
  if (amazon.righe && gls.righe) return `Costi del personale ${m}: Amazon e GLS salvati. Amazon ${eur(amazon.totale)} €, GLS ${eur(gls.totale)} €.`;
  if (gls.righe) return `Costi del personale ${m}: GLS salvato, ${eur(gls.totale)} €. Nel file non c'è nessuna riga di Amazon: quella parte resta com'era.`;
  return `Costi del personale ${m}: Amazon salvato, ${eur(amazon.totale)} €. Nel file non c'è nessuna riga di GLS: quella parte resta com'era.`;
}

/**
 * Il salvataggio di GLS si è interrotto: si dice che cosa è già salvato e che si può premere di nuovo lo stesso pulsante. Il
 * primo blocco toglie il mese prima di riscriverlo, quindi quello che c'era può non esserci più, o esserci solo in parte.
 */
export const parteGlsNonSalvata = (mesePaga: string, amazonSalvato: boolean, perche: string) =>
  `${amazonSalvato ? `La parte Amazon di ${it(mesePaga)} è salvata, quella GLS no` : `La parte GLS di ${it(mesePaga)} non è salvata`}: ${perche.replace(/\.$/, "")}. Per quel mese il payroll di GLS adesso può essere vuoto o a metà: non usare «Costo del personale GLS» finché non è salvato. Premi di nuovo il pulsante: riscrive tutto da capo, senza doppioni.`;
