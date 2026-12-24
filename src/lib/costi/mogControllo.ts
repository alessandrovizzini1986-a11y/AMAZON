import "server-only";
import { db } from "@/lib/db";
import { confrontoMog, mogChiuso, rischioMog, type ConfrontoMog, type EsitoSalvato, type IntegrazioneFatturata } from "@/domain/mog/confronto";
import { coperturaMog, fattureConfrontabili, mogDaMandare, type CoperturaMog } from "@/domain/mog/coperturaConto";
import { tariffaStandardAttuale } from "@/app/(app)/costi/dati";

// Integrazioni MOG, controllo automatico (titolare 20/12/2026). Il conto del sito sta in `MogEsito` (lo salva da solo ogni
// controllo delle presenze), la fattura di Adecco in `AditRiga` (voce INTEGR_MOG, per mese di competenza). Regole in
// src/domain/mog/confronto.ts. Le somme per mese le fa il database; le righe per persona si leggono solo per un mese.

export type MeseMog = {
  mese: string;
  /** conto del sito: null = per questo mese il sito non l'ha mai fatto */
  calcolato: { persone: number; euro: number; chiuso: boolean; finoA: string | null } | null;
  /** fattura di Adecco: null = nessuna riga di integrazione per quel mese di competenza */
  fatturato: { persone: number; euro: number } | null;
  /** c'è almeno una riga ADIT con quel mese di competenza: senza, «non fatturata» non si può dire */
  aditCaricato: boolean;
  /** di quali station c'è il conto, e fino a che giorno */
  copertura: CoperturaMog;
};

/**
 * Mese per mese: integrazioni calcolate dal sito e fatturate da Adecco, dal più recente; e quali mesi guardare adesso:
 * `aperto` = il mese in corso (chi è a rischio), `daMandare` e `scoperto` = prima dell'invio dei tracking (`mogDaMandare`).
 */
export async function mesiMog(oggi: string, quanti = 8): Promise<{ mesi: MeseMog[]; aperto: string | null; daMandare: string | null; scoperto: string | null }> {
  const [calc, fatt, adit] = await Promise.all([
    db.$queryRaw<{ mese: string; station: string; persone: number; euro: number; fino: string | null }[]>`
      select mese, station, count(*) filter (where "costoIntegrazione" > 0)::int as persone, coalesce(sum("costoIntegrazione"), 0)::float as euro, min("finoA") as fino
      from "MogEsito" group by 1, 2`,
    db.$queryRaw<{ mese: string; persone: number; euro: number }[]>`
      select "meseCompetenza" as mese, count(distinct cf)::int as persone, coalesce(sum(costo), 0)::float as euro from "AditRiga" where voce = 'INTEGR_MOG' group by 1`,
    db.aditRiga.groupBy({ by: ["meseCompetenza"] }),
  ]);
  const conAdit = new Set(adit.map((a) => a.meseCompetenza));
  const mesi: MeseMog[] = [...new Set([...calc.map((c) => c.mese), ...fatt.map((f) => f.mese)])].sort().reverse().slice(0, quanti).map((mese) => {
    const c = calc.filter((x) => x.mese === mese), f = fatt.find((x) => x.mese === mese);
    // il mese è chiuso se le station contate hanno il conto fino a fine mese (il primo dei finoA); righe senza data = salvate a mano a Fine mese
    const fino = c.map((x) => x.fino).filter((x): x is string => !!x).sort()[0] ?? null;
    return {
      mese, copertura: coperturaMog(mese, c.map((x) => ({ station: x.station, finoA: x.fino })), mese < oggi.slice(0, 7)),
      calcolato: c.length ? { persone: c.reduce((t, x) => t + x.persone, 0), euro: c.reduce((t, x) => t + x.euro, 0), chiuso: mogChiuso(mese, fino), finoA: fino } : null,
      fatturato: f ? { persone: f.persone, euro: f.euro } : null, aditCaricato: conAdit.has(mese),
    };
  });
  const dm = mogDaMandare(mesi, conAdit, oggi);
  return { mesi, aperto: mesi.find((m) => m.calcolato && !m.calcolato.chiuso && m.mese === oggi.slice(0, 7))?.mese ?? null, daMandare: dm.mese, scoperto: dm.scoperto };
}

async function esitiDelMese(mese: string): Promise<EsitoSalvato[]> {
  const r = await db.mogEsito.findMany({ where: { mese }, select: { station: true, cf: true, nome: true, stato: true, oreMog: true, gap: true, costoIntegrazione: true, finoA: true } });
  return r.map((e) => ({ station: e.station, cf: e.cf, nome: e.nome, stato: e.stato, oreMog: e.oreMog === null ? null : Number(e.oreMog), gap: e.gap === null ? null : Number(e.gap), costoIntegrazione: Number(e.costoIntegrazione), finoA: e.finoA }));
}

/** Persona per persona, per un mese con il conto del sito chiuso. Null se il sito non ha il conto di quel mese. Le station senza conto non si confrontano. */
export async function confrontoMogMese(mese: string): Promise<(ConfrontoMog & { copertura: CoperturaMog }) | null> {
  const [esiti, adit] = await Promise.all([
    esitiDelMese(mese),
    db.aditRiga.findMany({ where: { voce: "INTEGR_MOG", meseCompetenza: mese }, select: { station: true, cf: true, cognome: true, nome: true, costo: true } }),
  ]);
  if (!esiti.length) return null;
  const fatt: IntegrazioneFatturata[] = adit.map((a) => ({ station: a.station, cf: a.cf, nome: `${a.cognome} ${a.nome}`.trim(), costo: Number(a.costo) }));
  const copertura = coperturaMog(mese, esiti, true);
  return { ...confrontoMog(esiti, fattureConfrontabili(fatt, esiti, copertura)), copertura };
}

/** Il mese in corso (conto non ancora a fine mese): chi è a rischio di integrazione e quanto costerebbe. */
export async function rischioMogMese(mese: string) {
  const [esiti, t] = await Promise.all([esitiDelMese(mese), tariffaStandardAttuale()]);
  // il giorno della station più avanti; quelle rimaste indietro sono in `copertura.ferme`, con il loro
  const finoA = esiti.map((e) => e.finoA).filter((x): x is string => !!x).sort().at(-1) ?? null;
  return { mese, finoA, copertura: coperturaMog(mese, esiti, false), tariffa: t.tariffa, ...rischioMog(esiti, t.tariffa) };
}

/**
 * Prima della fattura (il punto che interessa al titolare, 20/12/2026): l'ultimo mese chiuso di cui Adecco non ha ancora
 * mandato l'ADIT. Chi è sotto il monte ore lì si può ancora sistemare nel tracking (ferie o assenze non giustificate nei
 * giorni vuoti) prima di mandarlo; dopo, Adecco lo addebita. Contano solo le station con il conto di tutto il mese: le altre
 * sono in `copertura` e la pagina le nomina. Le righe vengono dall'ultimo conto salvato (Fine mese, o Verifica tracking dell'ufficio).
 */
export async function mogPrimaDellInvio(mese: string) {
  const esiti = await esitiDelMese(mese);
  const copertura = coperturaMog(mese, esiti, true);
  const righe = esiti.filter((e) => e.costoIntegrazione > 0 && copertura.chiuse.includes(e.station)).map((e) => ({ station: e.station, cf: e.cf, nome: e.nome, stato: e.stato, oreMancanti: Math.round(Math.max(0, -(e.gap ?? 0)) * 10) / 10, costo: e.costoIntegrazione }))
    .sort((a, b) => a.station.localeCompare(b.station) || b.costo - a.costo);
  return { mese, righe, copertura, persone: righe.length, ore: Math.round(righe.reduce((t, r) => t + r.oreMancanti, 0) * 10) / 10, costo: Math.round(righe.reduce((t, r) => t + r.costo, 0) * 100) / 100 };
}

/**
 * Per i semafori dei Controlli: l'ultimo mese chiuso che ha sia il conto del sito sia la fattura (confronto), e il mese
 * in corso se il sito ne ha già un conto (rischio). `senzaConto` = mesi con integrazioni fatturate che il sito non ha mai
 * calcolato: lì il confronto non si può fare.
 */
export async function controlloMogAutomatico(oggi: string) {
  const { mesi, aperto, daMandare, scoperto } = await mesiMog(oggi, 12);
  const chiuso = mesi.find((m) => m.calcolato?.chiuso && m.aditCaricato) ?? null;
  // mese chiuso con il conto del sito e senza ADIT: i tracking stanno per partire, o sono partiti e la fattura non c'è ancora
  const [confronto, rischio, prima] = await Promise.all([chiuso ? confrontoMogMese(chiuso.mese) : null, aperto ? rischioMogMese(aperto) : null, daMandare ? mogPrimaDellInvio(daMandare) : null]);
  return { mesi, chiuso: chiuso && confronto ? { mese: chiuso.mese, ...confronto } : null, rischio, prima, scoperto };
}
