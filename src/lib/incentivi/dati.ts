import "server-only";
import { db } from "@/lib/db";
import { PEAK_2026, rotteDaFatture, type CrGiorno, type FatturaIncentivo, type ParametriPeak, type RotteGiorno } from "@/lib/incentivi-peak";
import { addGiorni } from "@/lib/costo-pacco/periods";
import { categoriaClasse, rottePerGiorno, type RigaRotta } from "@/lib/portale-sync/rotte-vs-forecast";
import { impostazioniGiro } from "@/lib/portale-sync/server";
import { forecastInUsoPer } from "@/lib/forecastVersioni";
import {
  consuntivoFinoA as calcolaConsuntivoFinoA, crDelGiorno, fattureIncentivo, portaleUnito, righeServizio, rotteDaForecastInUso, rotteDaGiro, rotteDaHarmony,
  rotteIncentivi, settimaneProvvisorie as calcolaProvvisorie,
} from "@/domain/incentivi/adattatori";

/**
 * Incentivi Peak: tutto quello che serve alla libreria del kit, letto da quello che il sito ha già (nessun caricamento nuovo).
 * Al sito arrivano solo somme per giorno, DS e servizio (traffico di Neon): fatture settimanali, fatture «Incentivo stagionale»,
 * Harmony e rotte del giro dei giorni non ancora fatturati, forecast in uso, CR e correzioni a mano, fatture in revisione.
 */
export const STAGIONE = "peak-2026";

export type DatiIncentivi = {
  parametri: ParametriPeak; regoleDalDb: boolean; rotte: RotteGiorno[]; cr: CrGiorno[]; fatture: FatturaIncentivo[];
  settimaneProvvisorie: { ds: string; inizio: string }[]; consuntivoFinoA: string | null; ultimoPerDs: Record<string, string>;
  nonRiconosciute: string[]; scartate: string[]; senzaEmissione: string[];
  fonti: { fattura: number; portale: number; forecast: number; manuale: number };
  datiMancanti: string[];
};

const g = (d: Date) => d.toISOString().slice(0, 10);

export async function parametriStagione(): Promise<{ parametri: ParametriPeak; dalDb: boolean }> {
  const s = await db.incentivoStagione.findUnique({ where: { id: STAGIONE } }).catch(() => null);
  return s ? { parametri: { ...PEAK_2026, ...(s.regole as Partial<ParametriPeak>) }, dalDb: true } : { parametri: PEAK_2026, dalDb: false };
}

export async function datiIncentivi(): Promise<DatiIncentivi> {
  const { parametri: p, dalDb } = await parametriStagione();
  const da = [p.p1.da, p.p2.da].sort()[0], a = [p.p1.a, p.p2.a].sort()[1];
  const dal = new Date(`${da}T00:00:00Z`), al = new Date(`${a}T00:00:00Z`);

  const [servizio, ultimi, incentivi, cr, correzioni, revisione] = await Promise.all([
    db.$queryRaw<{ ds: string; data: Date; descrizione: string; quantita: bigint }[]>`
      select coalesce(i."dsFattura", l.ds) as ds, l.data, l.descrizione, sum(l.quantita) as quantita
      from "AmazonInvoiceLine" l join "AmazonInvoice" i on i.id = l."invoiceId"
      where i.numero like 'INV-%' and l.data between ${dal} and ${al}
      group by 1, 2, 3`,
    // ultimo giorno con rotte fatturate per DS della fattura (in assoluto: dice fin dove arrivano le settimanali)
    db.$queryRaw<{ ds: string; ultimo: Date }[]>`
      select coalesce(i."dsFattura", l.ds) as ds, max(l.data) as ultimo
      from "AmazonInvoiceLine" l join "AmazonInvoice" i on i.id = l."invoiceId"
      where i.numero like 'INV-%' and (l.classe like 'ND%' or l.classe like 'SD%') and l.data >= ${dal}
      group by 1`,
    db.$queryRaw<{ numero: string; ds: string; dsFattura: string | null; data: Date; dataFattura: Date; fonte: string; avere: number; descrizione: string }[]>`
      select i.numero, l.ds, i."dsFattura", l.data, i."dataFattura", i.fonte, sum(l.avere)::float as avere, l.descrizione
      from "AmazonInvoiceLine" l join "AmazonInvoice" i on i.id = l."invoiceId"
      where l.descrizione = any(${p.descrizioniFatturaIncentivo}) and l.data between ${dal} and ${al}
      group by 1, 2, 3, 4, 5, 6, 8`,
    db.capacityReliabilityGiorno.findMany({ where: { data: { gte: da, lte: a } }, select: { data: true, ds: true, linea: true, cr100: true, creatoIl: true }, orderBy: { creatoIl: "asc" } }),
    db.rotteIncentivoCorrezione.findMany({ where: { data: { gte: da, lte: a } }, select: { data: true, ds: true, linea: true, rotte: true, creatoIl: true }, orderBy: { creatoIl: "asc" } }),
    db.portaleDatoGrezzo.findFirst({ where: { fonte: "fatture_in_revisione" }, orderBy: { periodo: "desc" }, select: { periodo: true } })
      .then((u) => (u ? db.portaleDatoGrezzo.findMany({ where: { fonte: "fatture_in_revisione", periodo: u.periodo }, select: { dati: true, periodo: true } }) : [])),
  ]);

  const ultimoPerDs = Object.fromEntries(ultimi.map((u) => [u.ds, g(u.ultimo)]));
  const fatt = rotteDaFatture(righeServizio(servizio.map((r) => ({ ds: r.ds, dsFattura: null, data: g(r.data), descrizione: r.descrizione, quantita: Number(r.quantita) }))));
  const consuntivoFinoA = calcolaConsuntivoFinoA(ultimoPerDs, p);

  // giorni non ancora fatturati: Harmony (rotte pagate) e rotte del giro, dal giorno dopo la DS fatturata meno avanti
  const primoAperto = addGiorni(Object.values(ultimoPerDs).sort()[0] ?? da, 1);
  const [harmony, giro, { soglia }, tipi, fcNd, fcSd] = await Promise.all([
    db.harmonyRotta.groupBy({ by: ["data", "stazione", "tipoServizio"], where: { data: { gte: primoAperto, lte: a } }, _count: { _all: true } }),
    db.rottaGiorno.findMany({ where: { data: { gte: primoAperto, lte: a } }, select: { data: true, stazione: true, transporterId: true, tipoServizio: true, pacchiConsegnati: true, partenzaPianificata: true } }),
    impostazioniGiro(),
    db.forecastRoute.groupBy({ by: ["serviceType", "classe"], where: { data: { gte: new Date(`${addGiorni(primoAperto, -120)}T00:00:00Z`) }, classe: { not: "NON_MAPPATO" } } }),
    forecastInUsoPer("ND", consuntivoFinoA ? addGiorni(consuntivoFinoA, 1) : da, a),
    forecastInUsoPer("SD", consuntivoFinoA ? addGiorni(consuntivoFinoA, 1) : da, a),
  ]);
  const har = rotteDaHarmony(harmony.map((h) => ({ data: h.data, stazione: h.stazione, tipoServizio: h.tipoServizio, rotte: h._count._all })));
  const mappa = new Map(tipi.map((t) => [t.serviceType.trim(), categoriaClasse(t.classe)] as const));
  const righeGiro: RigaRotta[] = giro.map((r) => ({ data: r.data, stazione: r.stazione, transporter_id: r.transporterId ?? "", tipo_servizio: r.tipoServizio, pacchi_consegnati: r.pacchiConsegnati, partenza: r.partenzaPianificata }));
  const portale = portaleUnito(har.rotte, rotteDaGiro(rottePerGiorno(righeGiro, { soglia, mappa })));
  const nd = rotteDaForecastInUso(fcNd, "ND", p.stazioni), sd = rotteDaForecastInUso(fcSd, "SD", p.stazioni);

  const rotte = rotteIncentivi({
    fatture: fatt.rotte, portale, forecast: [...nd.rotte, ...sd.rotte], ultimoPerDs, consuntivoFinoA,
    correzioni: correzioni.map((c) => ({ ...c, creatoIl: c.creatoIl.toISOString() })),
  });
  const fatture = fattureIncentivo(incentivi.map((r) => ({ ...r, data: g(r.data), dataFattura: g(r.dataFattura), avere: Number(r.avere) })));
  const provvisorie = calcolaProvvisorie(revisione.map((r) => ({ ...(r.dati as { ds: string; data: string | null }), lettaIl: r.periodo })));
  const crGiorni = crDelGiorno(cr.map((c) => ({ ...c, creatoIl: c.creatoIl.toISOString() })));
  const senzaEmissione = fatture.filter((f) => !f.dataEmissione).map((f) => f.numero);

  const fonti = { fattura: 0, portale: 0, forecast: 0, manuale: 0 };
  for (const r of rotte) fonti[r.fonte]++;
  const datiMancanti = [
    ...(crGiorni.length ? [] : ["Capacity Reliability giornaliera per DS e linea: nessun giorno inserito, assunta 100% (un giorno sotto il 100% costa il P1 del giorno e il P2 a metà prezzo)."]),
    ...(senzaEmissione.length ? [`Data di emissione delle fatture incentivo ${senzaEmissione.join(", ")} (fatture dello storico, senza PDF): la scadenza del ricorso non si calcola.`] : []),
    ...(provvisorie.length ? [`Fatture settimanali in revisione da Amazon (${provvisorie.map((x) => `${x.ds} dal ${x.inizio}`).join(", ")}): quelle settimane restano provvisorie finché non arriva la versione definitiva.`] : []),
    ...(fcNd.length || fcSd.length ? [] : ["Forecast PROF next e same per le settimane ancora da fatturare: senza, la stima delle settimane future manca."]),
    "Conferma del DPM: fine del P2 (24 o 26/12) e regola della CR per il P1 (giornaliera o settimanale).",
  ];
  return {
    parametri: p, regoleDalDb: dalDb, rotte, cr: crGiorni, fatture, settimaneProvvisorie: provvisorie, consuntivoFinoA, ultimoPerDs,
    nonRiconosciute: [...new Set([...fatt.nonRiconosciute, ...har.nonRiconosciuti])].sort(), scartate: [...nd.scartate, ...sd.scartate], senzaEmissione, fonti, datiMancanti,
  };
}
