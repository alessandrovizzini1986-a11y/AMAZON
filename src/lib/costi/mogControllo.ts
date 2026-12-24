import "server-only";
import { db } from "@/lib/db";
import { confrontoMog, mogChiuso, rischioMog, type ConfrontoMog, type EsitoSalvato, type IntegrazioneFatturata } from "@/domain/mog/confronto";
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
};

/** Mese per mese: integrazioni calcolate dal sito e fatturate da Adecco. */
export async function mesiMog(quanti = 8): Promise<MeseMog[]> {
  const [calc, fatt, adit] = await Promise.all([
    db.$queryRaw<{ mese: string; persone: number; euro: number; fino: string | null; senza: number }[]>`
      select mese, count(*) filter (where "costoIntegrazione" > 0)::int as persone, coalesce(sum("costoIntegrazione"), 0)::float as euro, min("finoA") as fino, count(*) filter (where "finoA" is null)::int as senza
      from "MogEsito" group by 1`,
    db.$queryRaw<{ mese: string; persone: number; euro: number }[]>`
      select "meseCompetenza" as mese, count(distinct cf)::int as persone, coalesce(sum(costo), 0)::float as euro from "AditRiga" where voce = 'INTEGR_MOG' group by 1`,
    db.aditRiga.groupBy({ by: ["meseCompetenza"] }),
  ]);
  const mesi = [...new Set([...calc.map((c) => c.mese), ...fatt.map((f) => f.mese)])].sort().reverse().slice(0, quanti);
  const conAdit = new Set(adit.map((a) => a.meseCompetenza));
  return mesi.map((mese) => {
    const c = calc.find((x) => x.mese === mese), f = fatt.find((x) => x.mese === mese);
    // il mese è chiuso se tutte le station hanno il conto fino a fine mese (min dei finoA); righe senza data = salvate a mano a Fine mese
    return { mese, calcolato: c ? { persone: c.persone, euro: c.euro, chiuso: mogChiuso(mese, c.fino), finoA: c.fino } : null, fatturato: f ? { persone: f.persone, euro: f.euro } : null, aditCaricato: conAdit.has(mese) };
  });
}

async function esitiDelMese(mese: string): Promise<EsitoSalvato[]> {
  const r = await db.mogEsito.findMany({ where: { mese }, select: { station: true, cf: true, nome: true, stato: true, oreMog: true, gap: true, costoIntegrazione: true, finoA: true } });
  return r.map((e) => ({ station: e.station, cf: e.cf, nome: e.nome, stato: e.stato, oreMog: e.oreMog === null ? null : Number(e.oreMog), gap: e.gap === null ? null : Number(e.gap), costoIntegrazione: Number(e.costoIntegrazione), finoA: e.finoA }));
}

/** Persona per persona, per un mese con il conto del sito chiuso. Null se il sito non ha il conto di quel mese. */
export async function confrontoMogMese(mese: string): Promise<ConfrontoMog | null> {
  const [esiti, adit] = await Promise.all([
    esitiDelMese(mese),
    db.aditRiga.findMany({ where: { voce: "INTEGR_MOG", meseCompetenza: mese }, select: { station: true, cf: true, cognome: true, nome: true, costo: true } }),
  ]);
  if (!esiti.length) return null;
  const fatt: IntegrazioneFatturata[] = adit.map((a) => ({ station: a.station, cf: a.cf, nome: `${a.cognome} ${a.nome}`.trim(), costo: Number(a.costo) }));
  return confrontoMog(esiti, fatt);
}

/** Il mese in corso (conto non ancora a fine mese): chi è a rischio di integrazione e quanto costerebbe. */
export async function rischioMogMese(mese: string) {
  const [esiti, t] = await Promise.all([esitiDelMese(mese), tariffaStandardAttuale()]);
  const finoA = esiti.map((e) => e.finoA).filter((x): x is string => !!x).sort()[0] ?? null;
  return { mese, finoA, tariffa: t.tariffa, ...rischioMog(esiti, t.tariffa) };
}

/**
 * Prima della fattura (il punto che interessa al titolare, 20/12/2026): l'ultimo mese chiuso di cui Adecco non ha ancora
 * mandato l'ADIT. Chi è sotto il monte ore lì si può ancora sistemare nel tracking (ferie o assenze non giustificate nei
 * giorni vuoti) prima di mandarlo; dopo, Adecco lo addebita. Le righe vengono dall'ultimo conto salvato (Fine mese, o Verifica tracking dell'ufficio).
 */
export async function mogPrimaDellInvio(mese: string) {
  const esiti = await esitiDelMese(mese);
  const righe = esiti.filter((e) => e.costoIntegrazione > 0).map((e) => ({ station: e.station, cf: e.cf, nome: e.nome, stato: e.stato, oreMancanti: Math.round(Math.max(0, -(e.gap ?? 0)) * 10) / 10, costo: e.costoIntegrazione }))
    .sort((a, b) => a.station.localeCompare(b.station) || b.costo - a.costo);
  return { mese, righe, persone: righe.length, ore: Math.round(righe.reduce((t, r) => t + r.oreMancanti, 0) * 10) / 10, costo: Math.round(righe.reduce((t, r) => t + r.costo, 0) * 100) / 100 };
}

/**
 * Per i semafori dei Controlli: l'ultimo mese chiuso che ha sia il conto del sito sia la fattura (confronto), e il mese
 * in corso se il sito ne ha già un conto (rischio). `senzaConto` = mesi con integrazioni fatturate che il sito non ha mai
 * calcolato: lì il confronto non si può fare.
 */
export async function controlloMogAutomatico(oggi: string) {
  const mesi = await mesiMog(12);
  const chiuso = mesi.find((m) => m.calcolato?.chiuso && m.aditCaricato) ?? null;
  const aperto = mesi.find((m) => m.calcolato && !m.calcolato.chiuso && m.mese === oggi.slice(0, 7)) ?? null;
  // mese chiuso con il conto del sito e senza ADIT: i tracking stanno per partire, o sono partiti e la fattura non c'è ancora
  const daMandare = mesi.find((m) => m.calcolato?.chiuso && !m.aditCaricato) ?? null;
  const [confronto, rischio, prima] = await Promise.all([chiuso ? confrontoMogMese(chiuso.mese) : null, aperto ? rischioMogMese(aperto.mese) : null, daMandare ? mogPrimaDellInvio(daMandare.mese) : null]);
  return { mesi, chiuso: chiuso && confronto ? { mese: chiuso.mese, ...confronto } : null, rischio, prima };
}
