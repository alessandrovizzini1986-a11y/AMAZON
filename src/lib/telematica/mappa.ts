/**
 * Vie sulla mappa per i furgoni la notte a casa (regola in src/domain/telematicaVicine.ts).
 * Al servizio Photon (OpenStreetMap) va solo "via, comune": niente civico, niente nomi, niente targhe.
 * Ogni via si cerca una volta e resta in LuogoMappa; le pagine leggono solo da lì, la ricerca la fanno il controllo
 * della sera e il ricalcolo delle notti.
 */
import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getConfigNumber } from "@/lib/config";
import { chiaveLuogo } from "@/domain/telematicaCase";
import { GIORNI_NON_TROVATA, RAGGIO_CASA_METRI, pezziDaPhoton, testoDaCercare, vieVicine, type CasaVicina, type Riquadro } from "@/domain/telematicaVicine";

export const raggioCasa = () => getConfigNumber("telematica.case.raggioMetri").catch(() => RAGGIO_CASA_METRI);

/** cerca una via su Photon; null se il servizio non risponde (si riprova la volta dopo) */
async function cercaPhoton(luogo: string): Promise<Riquadro[] | null> {
  const t = testoDaCercare(luogo);
  if (!t) return [];
  try {
    const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(t.q)}&limit=50&osm_tag=highway&dedupe=0`, { headers: { "User-Agent": "FleetDSP/1.0" }, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!r.ok) return null;
    return pezziDaPhoton(await r.json(), t.via, t.comune);
  } catch { return null; }
}

/** Pezzi delle vie (per chiave "via|comune"). Con `cerca` > 0 cerca sulla mappa al massimo tante vie nuove. */
export async function mappaLuoghi(luoghi: string[], cerca = 0): Promise<Record<string, Riquadro[] | null>> {
  const perChiave = new Map<string, string>();
  for (const l of luoghi) { const k = chiaveLuogo(l); if (k && !perChiave.has(k)) perChiave.set(k, l); }
  if (!perChiave.size) return {};
  const salvate = await db.luogoMappa.findMany({ where: { chiave: { in: [...perChiave.keys()] } } });
  const out: Record<string, Riquadro[] | null> = {};
  const vecchia = Date.now() - GIORNI_NON_TROVATA * 864e5;
  const daCercare: string[] = [];
  for (const k of perChiave.keys()) {
    const s = salvate.find((x) => x.chiave === k);
    if (s) out[k] = s.trovato ? (s.pezzi as Riquadro[]) : null;
    if (!s || (!s.trovato && s.cercatoIl.getTime() < vecchia)) daCercare.push(k);
  }
  for (const k of daCercare.slice(0, Math.max(0, cerca))) {
    const luogo = perChiave.get(k)!;
    const pezzi = await cercaPhoton(luogo);
    if (pezzi === null) break; // servizio giù: niente altre richieste per ora
    const dati = { luogo, pezzi: pezzi.length ? (pezzi as unknown as Prisma.InputJsonValue) : Prisma.DbNull, trovato: pezzi.length > 0, cercatoIl: new Date() };
    await db.luogoMappa.upsert({ where: { chiave: k }, create: { chiave: k, ...dati }, update: dati });
    out[k] = pezzi.length ? pezzi : null;
  }
  return out;
}

/** Luoghi candidati vicini a una casa della station (case_ = luogo → nomi). Prima si cercano le case, poi i candidati. */
export async function caseVicine(case_: Record<string, string>, candidati: string[], cerca = 0): Promise<Record<string, CasaVicina>> {
  const raggio = await raggioCasa();
  if (!(raggio > 0) || !candidati.length) return {};
  const case2 = Object.keys(case_).filter((l) => !l.includes("|"));
  if (!case2.length) return {};
  const mappa = await mappaLuoghi([...case2, ...candidati], cerca);
  return vieVicine(candidati, case_, mappa, raggio);
}
