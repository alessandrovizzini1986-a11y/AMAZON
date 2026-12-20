// Integrazioni MOG: il conto del sito contro la fattura di Adecco, e chi è a rischio nel mese in corso
// (titolare 20/12/2026: «occhio alle integrazioni MOG, anche lì va messo un controllo automatico»). Puro.
//
// L'integrazione MOG è quello che Adecco fattura quando un somministrato ha fatto meno ore del suo monte ore garantito:
// ore pagate senza averle lavorate. Il sito la calcola con le regole di Adecco (src/domain/mog/mog.ts) a ogni controllo
// delle presenze e la tiene in `MogEsito`; Adecco la scrive nell'ADIT (voce «INTEGRAZIONE MOG»).

/** Sotto questa differenza, in euro, il conto del sito e la fattura si considerano uguali. */
export const TOLLERANZA_MOG_EURO = 5;

export type EsitoSalvato = { station: string; cf: string; nome: string; stato: string; oreMog: number | null; gap: number | null; costoIntegrazione: number; finoA: string | null };
export type IntegrazioneFatturata = { station: string; cf: string; nome: string; costo: number };

export type EsitoConfrontoMog = "UGUALE" | "IN_PIU" | "NON_PREVISTA" | "IN_MENO" | "NON_FATTURATA";
export const NOME_ESITO_MOG: Record<EsitoConfrontoMog, string> = {
  UGUALE: "torna", IN_PIU: "fatturata più del conto", NON_PREVISTA: "fatturata, per il sito non dovuta", IN_MENO: "fatturata meno del conto", NON_FATTURATA: "calcolata, non fatturata",
};
export type RigaConfrontoMog = { cf: string; nome: string; station: string; stato: string | null; calcolato: number; fatturato: number; differenza: number; esito: EsitoConfrontoMog };

const ultimoGiorno = (mese: string) => { const [a, m] = mese.split("-").map(Number); return `${mese}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`; };
/** Il conto è del mese intero? Gli esiti salvati a mano prima del 20/12/2026 non hanno la data: erano di Fine mese. */
export const mogChiuso = (mese: string, finoA: string | null) => finoA === null || finoA >= ultimoGiorno(mese);
const c2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Persona per persona (codice fiscale): integrazione calcolata dal sito contro quella fatturata per lo stesso mese di
 * competenza. Da guardare sono le due righe in cui Adecco chiede più del conto: «fatturata più del conto» e «fatturata, per
 * il sito non dovuta». Chi non ha né l'una né l'altra non compare.
 */
export function confrontoMog(esiti: EsitoSalvato[], fatturate: IntegrazioneFatturata[], tolleranza = TOLLERANZA_MOG_EURO) {
  const k = (cf: string) => cf.trim().toUpperCase();
  const calc = new Map<string, EsitoSalvato & { tot: number }>();
  for (const e of esiti) { const x = calc.get(k(e.cf)); if (x) x.tot += e.costoIntegrazione; else calc.set(k(e.cf), { ...e, tot: e.costoIntegrazione }); }
  const fatt = new Map<string, IntegrazioneFatturata>();
  for (const f of fatturate) { const x = fatt.get(k(f.cf)); if (x) x.costo += f.costo; else fatt.set(k(f.cf), { ...f }); }
  const righe: RigaConfrontoMog[] = [];
  for (const cf of new Set([...calc.keys(), ...fatt.keys()])) {
    const e = calc.get(cf), f = fatt.get(cf);
    const calcolato = c2(e?.tot ?? 0), fatturato = c2(f?.costo ?? 0);
    if (Math.abs(calcolato) < 0.005 && Math.abs(fatturato) < 0.005) continue;
    const differenza = c2(fatturato - calcolato);
    const esito: EsitoConfrontoMog = Math.abs(differenza) <= tolleranza ? "UGUALE" : fatturato > tolleranza && calcolato <= tolleranza ? "NON_PREVISTA" : calcolato > tolleranza && fatturato <= tolleranza ? "NON_FATTURATA" : differenza > 0 ? "IN_PIU" : "IN_MENO";
    righe.push({ cf, nome: e?.nome || f?.nome || "", station: e?.station ?? f!.station, stato: e?.stato ?? null, calcolato, fatturato, differenza, esito });
  }
  const peso: Record<EsitoConfrontoMog, number> = { NON_PREVISTA: 0, IN_PIU: 1, NON_FATTURATA: 2, IN_MENO: 3, UGUALE: 4 };
  righe.sort((a, b) => peso[a.esito] - peso[b.esito] || Math.abs(b.differenza) - Math.abs(a.differenza) || a.nome.localeCompare(b.nome));
  const daGuardare = righe.filter((r) => r.esito === "IN_PIU" || r.esito === "NON_PREVISTA");
  return {
    righe, daGuardare,
    calcolato: c2(righe.reduce((t, r) => t + r.calcolato, 0)), fatturato: c2(righe.reduce((t, r) => t + r.fatturato, 0)),
    personeCalcolate: righe.filter((r) => r.calcolato > 0).length, personeFatturate: righe.filter((r) => r.fatturato > 0).length,
    /** quanto Adecco chiede oltre il conto del sito, sulle sole righe da guardare */
    inPiu: c2(daGuardare.reduce((t, r) => t + r.differenza, 0)),
  };
}
export type ConfrontoMog = ReturnType<typeof confrontoMog>;

export type RigaRischioMog = { station: string; cf: string; nome: string; stato: string; oreMancanti: number; stima: number };
/**
 * Mese non ancora chiuso: chi finirà sotto il monte ore se non gli si danno ore («A RISCHIO», dalla proiezione) e chi ha un
 * contratto attivo e nessuna ora («ZERO ORE»). La stima è ore mancanti × tariffa Standard: è quanto Adecco fatturerebbe.
 */
export function rischioMog(esiti: EsitoSalvato[], tariffa: number) {
  const righe: RigaRischioMog[] = esiti.filter((e) => e.stato === "A RISCHIO" || e.stato === "ZERO ORE").map((e) => {
    const ore = Math.round(Math.max(0, -(e.gap ?? 0)) * 10) / 10;
    return { station: e.station, cf: e.cf, nome: e.nome, stato: e.stato, oreMancanti: ore, stima: c2(ore * tariffa) };
  }).sort((a, b) => b.stima - a.stima || a.nome.localeCompare(b.nome));
  return { righe, persone: righe.length, ore: Math.round(righe.reduce((t, r) => t + r.oreMancanti, 0) * 10) / 10, stima: c2(righe.reduce((t, r) => t + r.stima, 0)) };
}
