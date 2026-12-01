import { db } from "@/lib/db";
import { rateoFerie, type RateoFerie, type ValoreAssenza } from "@/domain/personale/buste";

const prima = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 1 ? `${a - 1}-12` : `${a}-${String(b - 1).padStart(2, "0")}`; };

/**
 * Rateo di ferie e permessi per mese e station (SIC Amazon), dai saldi delle buste e dal valore di un giorno di ferie
 * e di un'ora di permesso dell'anagrafica dei costi più recente. Collega tre parti del sito: buste, anagrafica costi, organico.
 */
export async function rateiFerie(): Promise<RateoFerie[]> {
  const ultimaCdl = await db.anagraficaCDL.findFirst({ orderBy: { meseVersione: "desc" }, select: { meseVersione: true } });
  if (!ultimaCdl) return [];
  const [ratei, legami, cdl] = await Promise.all([
    db.personaleRateiPersona.findMany({ where: { gruppo: "SIC", station: { not: "GLS" } }, select: { mese: true, station: true, codice: true, ferieMatur: true, ferieGoduto: true, rolMatur: true, rolGoduto: true, exfestMatur: true, exfestGoduto: true } }),
    db.bustaLavoroPersona.findMany({ where: { gruppo: "SIC" }, select: { station: true, codice: true, cf: true }, distinct: ["station", "codice"] }),
    db.anagraficaCDL.findMany({ where: { meseVersione: ultimaCdl.meseVersione }, select: { cf: true, savingFeGg: true, savingRolH: true, savingExfH: true } }),
  ]);
  const cf = new Map(legami.map((l) => [`${l.station}|${l.codice}`, l.cf]));
  const val = new Map<string, ValoreAssenza>(cdl.filter((c) => c.savingFeGg !== null).map((c) => [c.cf, { ferieGg: Number(c.savingFeGg), rolH: Number(c.savingRolH ?? 0), exfH: Number(c.savingExfH ?? 0) }]));
  const valore = (station: string, codice: string) => val.get(cf.get(`${station}|${codice}`) ?? "") ?? null;
  const perMese = new Map<string, typeof ratei>();
  for (const r of ratei) perMese.set(r.mese, [...(perMese.get(r.mese) ?? []), r]);
  // gennaio azzera i contatori dell'anno: senza la busta di dicembre il rateo non si calcola
  return [...perMese.keys()].filter((m) => !m.endsWith("-01") && perMese.has(prima(m))).flatMap((m) => rateoFerie(m, perMese.get(m)!, perMese.get(prima(m))!, valore));
}

/**
 * Quanto vale per l'azienda un giorno di ferie e un'ora di ROL o di ex festività di ogni persona (SIC Amazon), dall'anagrafica
 * dei costi più recente. Chi non è in anagrafica prende la media della sua station. Chiave: station|gruppo|codice.
 */
export async function valoriAssenze(persone: { station: string; gruppo: string; codice: string }[]): Promise<Record<string, ValoreAssenza>> {
  const ultimaCdl = await db.anagraficaCDL.findFirst({ orderBy: { meseVersione: "desc" }, select: { meseVersione: true } });
  if (!ultimaCdl) return {};
  const [legami, cdl] = await Promise.all([
    db.bustaLavoroPersona.findMany({ where: { gruppo: "SIC" }, select: { station: true, codice: true, cf: true }, distinct: ["station", "codice"] }),
    db.anagraficaCDL.findMany({ where: { meseVersione: ultimaCdl.meseVersione, savingFeGg: { not: null } }, select: { cf: true, station: true, savingFeGg: true, savingRolH: true, savingExfH: true } }),
  ]);
  const cf = new Map(legami.map((l) => [`${l.station}|${l.codice}`, l.cf]));
  const val = new Map<string, ValoreAssenza>(cdl.map((c) => [c.cf, { ferieGg: Number(c.savingFeGg), rolH: Number(c.savingRolH ?? 0), exfH: Number(c.savingExfH ?? 0) }]));
  const media = new Map<string, ValoreAssenza>();
  for (const st of new Set(cdl.map((c) => c.station))) { const q = cdl.filter((c) => c.station === st), m = (k: "savingFeGg" | "savingRolH" | "savingExfH") => q.reduce((a, c) => a + Number(c[k] ?? 0), 0) / q.length; media.set(st, { ferieGg: m("savingFeGg"), rolH: m("savingRolH"), exfH: m("savingExfH") }); }
  const out: Record<string, ValoreAssenza> = {};
  for (const p of persone) { if (p.gruppo !== "SIC" || p.station === "GLS") continue; const v = val.get(cf.get(`${p.station}|${p.codice}`) ?? "") ?? media.get(p.station); if (v) out[`${p.station}|${p.gruppo}|${p.codice}`] = v; }
  return out;
}
