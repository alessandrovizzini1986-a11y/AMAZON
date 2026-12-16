import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { codiciDs } from "@/domain/fatture/fatturato";
import { driverDa, METRICHE, scorecardDa, type DriverSettimana, type ScorecardSettimana } from "@/domain/qualitaAmazon";

type Riga = { fonte: string; stazione: string; periodo: string; dati: Record<string, unknown> };

// Dal JSON di Amazon si leggono solo i campi che servono: il resto (chiavi tecniche, codici) non lascia il database.
const CAMPI_STATION = [...new Set(["dsp_metric", "dsp_final_tier", "dsp_tier", "quality_swc_category_score", "quality_swc_category_tier", "safety_compl_category_score", "safety_compl_category_tier",
  "delivered_count", "delivered", "total_score", "status", "last_updated_time", ...METRICHE.flatMap((m) => [m.campo, ...(m.campoGiudizio ? [m.campoGiudizio] : [])])])];
const CAMPI_DRIVER = ["delivered", "dispatched", "dcr_metric", "dnr", "dnr_dpmo_metric", "dsc_dpmo", "cdf_dpmo", "pod_metric", "cc_metric", "escalations_count"];
const snello = (campi: string[]) => Prisma.sql`(select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(dati) where key = any(${campi}))`;

/**
 * Le scorecard di Amazon per station delle ultime settimane (qualità e sicurezza insieme), dalle righe che il giro del portale
 * salva ogni settimana. `settimane` in ordine dalla più recente; una station che in una settimana non c'è manca, non è a zero.
 */
export async function qualitaStazioni(quante = 8): Promise<{ settimane: string[]; righe: ScorecardSettimana[]; qualitaFinoA: string | null; sicurezzaFinoA: string | null }> {
  const per = await db.portaleDatoGrezzo.groupBy({ by: ["fonte", "periodo"], where: { fonte: { in: ["qualita_stazione_settimana", "sicurezza_stazione_settimana"] } }, orderBy: { periodo: "desc" }, take: quante * 2 + 4 });
  const settimane = [...new Set(per.map((p) => p.periodo))].sort().reverse().slice(0, quante);
  if (!settimane.length) return { settimane: [], righe: [], qualitaFinoA: null, sicurezzaFinoA: null };
  const righe = await db.$queryRaw<Riga[]>`select fonte, stazione, periodo, ${snello(CAMPI_STATION)} as dati from "PortaleDatoGrezzo"
    where fonte in ('qualita_stazione_settimana', 'sicurezza_stazione_settimana') and periodo in (${Prisma.join(settimane)})`;
  const k = (r: { stazione: string; periodo: string }) => `${r.stazione}|${r.periodo}`;
  const q = new Map(righe.filter((r) => r.fonte === "qualita_stazione_settimana").map((r) => [k(r), r.dati]));
  const s = new Map(righe.filter((r) => r.fonte === "sicurezza_stazione_settimana").map((r) => [k(r), r.dati]));
  const chiavi = [...new Set(righe.map(k))];
  const ultima = (fonte: string) => per.filter((p) => p.fonte === fonte).map((p) => p.periodo).sort().pop() ?? null;
  return {
    settimane,
    righe: chiavi.map((c) => { const [stazione, periodo] = c.split("|"); return scorecardDa(stazione, periodo, q.get(c), s.get(c)); }),
    qualitaFinoA: ultima("qualita_stazione_settimana"), sicurezzaFinoA: ultima("sicurezza_stazione_settimana"),
  };
}

/** I driver di una DS (con le sue station esterne) in una settimana, con il nome del portale. Dati individuali: solo per il super admin. */
export async function qualitaDriver(ds: string, settimana: string): Promise<(DriverSettimana & { nome: string })[]> {
  const righe = await db.$queryRaw<{ stazione: string; chiave: string; dati: Record<string, unknown> }[]>`select stazione, chiave, ${snello(CAMPI_DRIVER)} as dati from "PortaleDatoGrezzo"
    where fonte = 'qualita_driver_settimana' and periodo = ${settimana} and stazione in (${Prisma.join(codiciDs(ds))})`;
  const nomi = new Map((righe.length ? await db.transporterAmazon.findMany({ where: { transporterId: { in: righe.map((r) => r.chiave) } }, select: { transporterId: true, nomeAmazon: true } }) : []).map((t) => [t.transporterId, t.nomeAmazon]));
  return righe.map((r) => ({ ...driverDa(r.stazione, r.chiave, r.dati), nome: nomi.get(r.chiave) ?? "" }));
}
