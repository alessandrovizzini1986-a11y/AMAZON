import "server-only";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { chiaveLuogo, recidiva } from "@/domain/telematicaCase";
import { datiGiornata, caseEOfficine } from "./giornata";

/** Station dove si controllano i furgoni la notte a casa dei lavoratori (AppConfig telematica.case.station). */
export const stationCase = () => getConfigStringArray("telematica.case.station").catch(() => ["DER2", "GLS"]);

/**
 * Salva le notti del giorno in cui un furgone si è fermato la sera a casa di un lavoratore (NotteFuoriBase), senza toccare
 * stato e nota di quelle già viste. Completa anche "alle" della notte prima se il furgone riparte dallo stesso posto.
 */
export async function registraNotti(giorno: string): Promise<number> {
  let n = 0;
  for (const station of await stationCase()) {
    const g = await datiGiornata(station, giorno);
    if (!g.scaricato) continue;
    const { case_ } = await caseEOfficine(station, g.luoghi);
    const autisti = new Map((await db.telematicaGiorno.findMany({ where: { giorno, targa: { in: g.righe.map((r) => r.targa) } }, select: { targa: true, autista: true } })).map((x) => [x.targa, x.autista]));
    const ieri = new Date(Date.parse(giorno + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
    const trovate: string[] = [];
    for (const r of g.righe) {
      // la mattina riparte dalla casa della notte prima: chiude l'orario di quella notte
      if (r.parteDa && r.partenza) {
        const prima = await db.notteFuoriBase.findUnique({ where: { giorno_targa: { giorno: ieri, targa: r.targa } } });
        if (prima && !prima.alle && chiaveLuogo(prima.luogo) === chiaveLuogo(r.parteDa)) await db.notteFuoriBase.update({ where: { id: prima.id }, data: { alle: r.partenza } });
      }
      if (!r.avvisi.some((a) => a.codice === "CASA_DRIVER") || !r.finisceA) continue;
      const persona = case_[r.finisceA] ?? case_[chiaveLuogo(r.finisceA) ?? ""] ?? "";
      await db.notteFuoriBase.upsert({
        where: { giorno_targa: { giorno, targa: r.targa } },
        update: { luogo: r.finisceA, persona: persona || "?", dalle: r.rientro, autista: autisti.get(r.targa) ?? null },
        create: { giorno, station, targa: r.targa, luogo: r.finisceA, persona: persona || "?", dalle: r.rientro, autista: autisti.get(r.targa) ?? null },
      });
      trovate.push(r.targa);
      n++;
    }
    // ricalcolo (case o officine cambiate): toglie le notti non più trovate, se nessuno le ha ancora guardate
    await db.notteFuoriBase.deleteMany({ where: { giorno, station, stato: "DA_VERIFICARE", targa: { notIn: trovate } } });
  }
  return n;
}

const it = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
/** Avviso del mattino ai super admin con le notti del giorno, e per ognuna quante volte nelle ultime settimane. Una volta per giorno. */
export async function avvisaNotti(giorno: string): Promise<number> {
  const notti = await db.notteFuoriBase.findMany({ where: { giorno }, orderBy: [{ station: "asc" }, { targa: "asc" }] });
  if (!notti.length) return 0;
  const titolo = `Furgoni la notte a casa di un autista: ${it(giorno)}/${giorno.slice(0, 4)}`;
  if (await db.notificaUtente.findFirst({ where: { titolo } })) return 0;
  const da = new Date(Date.parse(giorno + "T12:00:00Z") - 95 * 864e5).toISOString().slice(0, 10);
  const storico = await db.notteFuoriBase.findMany({ where: { giorno: { gte: da, lte: giorno } }, select: { giorno: true, persona: true, stato: true } });
  const righe = notti.map((x) => {
    const r = recidiva(storico, x.persona, giorno);
    const volte = r.n30 > 1 ? ` — ${r.n30}ª volta in 30 giorni (${r.ultime.filter((d) => d !== giorno).map(it).join(", ")})` : r.n90 > 1 ? ` — ${r.n90}ª volta in 90 giorni` : "";
    return `${x.targa} (${x.station}) in ${x.luogo}, casa di ${x.persona}${x.dalle ? ` dalle ${x.dalle}` : ""}${x.autista ? `, guidava ${x.autista}` : ""}${volte}${r.recidivo ? " ⚠ recidivo" : ""}`;
  });
  const capi = await db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } });
  await db.notificaUtente.createMany({ data: capi.map((c) => ({ userId: c.id, titolo, testo: righe.join(" · "), href: `/telematica/furgoni-casa?giorno=${giorno}`, etichetta: "Vedi le notti", creataDa: "Controllo notturno della telematica" })) });
  return capi.length;
}

/** Pulizia: case di chi è uscito da più di 30 giorni, notti più vecchie di 24 mesi. */
export async function puliziaCase(ora = new Date()) {
  await db.casaLavoratore.deleteMany({ where: { cessatoIl: { lt: new Date(ora.getTime() - 30 * 864e5) } } });
  await db.notteFuoriBase.deleteMany({ where: { giorno: { lt: new Date(ora.getTime() - 730 * 864e5).toISOString().slice(0, 10) } } });
}
