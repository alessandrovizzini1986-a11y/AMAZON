import "server-only";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { chiaveLuogo, recidiva } from "@/domain/telematicaCase";
import { quantoVicina } from "@/domain/telematicaVicine";
import { datiGiornata, caseEOfficine } from "./giornata";
import { inviaPush } from "@/lib/push";

/** Station dove si controllano i furgoni la notte a casa dei lavoratori (AppConfig telematica.case.station). */
export const stationCase = () => getConfigStringArray("telematica.case.station").catch(() => ["DER2", "GLS"]);

/**
 * Salva le notti del giorno in cui un furgone si è fermato la sera a casa di un lavoratore (NotteFuoriBase), senza toccare
 * stato e nota di quelle già viste. Completa anche "alle" della notte prima se il furgone riparte dallo stesso posto.
 */
export async function registraNotti(giorno: string): Promise<number> {
  let n = 0;
  for (const station of await stationCase()) {
    // qui si possono cercare sulla mappa le vie nuove (case e soste della sera), al massimo 40 per station
    const g = await datiGiornata(station, giorno, { cerca: 40 });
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
      const vicina = case_[r.finisceA] ?? case_[chiaveLuogo(r.finisceA) ?? ""] ? undefined : g.vicine[r.finisceA];
      const persona = case_[r.finisceA] ?? case_[chiaveLuogo(r.finisceA) ?? ""] ?? vicina?.nome ?? "";
      const metri = vicina ? vicina.metri : null;
      await db.notteFuoriBase.upsert({
        where: { giorno_targa: { giorno, targa: r.targa } },
        update: { luogo: r.finisceA, persona: persona || "?", metri, dalle: r.rientro, autista: autisti.get(r.targa) ?? null },
        create: { giorno, station, targa: r.targa, luogo: r.finisceA, persona: persona || "?", metri, dalle: r.rientro, autista: autisti.get(r.targa) ?? null },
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
/**
 * Avviso ai super admin dei furgoni a casa di un lavoratore: nella campanella del sito e sul telefono (notifiche web).
 * La sera alle 20 con la giornata ancora in corso ("probabile"), il mattino per le notti trovate dopo. Ogni notte una volta sola.
 */
export async function avvisaNotti(giorno: string, quando: "sera" | "mattino" = "mattino"): Promise<number> {
  const notti = await db.notteFuoriBase.findMany({ where: { giorno, avvisataIl: null, stato: "DA_VERIFICARE" }, orderBy: [{ station: "asc" }, { targa: "asc" }] });
  if (!notti.length) return 0;
  const titolo = quando === "sera" ? `Stasera ${notti.length === 1 ? "un furgone è" : `${notti.length} furgoni sono`} probabilmente a casa di un lavoratore` : `Furgoni la notte a casa di un lavoratore: ${it(giorno)}/${giorno.slice(0, 4)}`;
  const da = new Date(Date.parse(giorno + "T12:00:00Z") - 95 * 864e5).toISOString().slice(0, 10);
  const storico = await db.notteFuoriBase.findMany({ where: { giorno: { gte: da, lte: giorno } }, select: { giorno: true, persona: true, stato: true } });
  const righe = notti.map((x) => {
    const r = recidiva(storico, x.persona, giorno);
    const volte = r.n30 > 1 ? ` — ${r.n30}ª volta in 30 giorni (${r.ultime.filter((d) => d !== giorno).map(it).join(", ")})` : r.n90 > 1 ? ` — ${r.n90}ª volta in 90 giorni` : "";
    return `${x.targa} (${x.station}) in ${x.luogo}, ${x.metri != null ? `${quantoVicina(x.metri)} dalla casa di` : "casa di"} ${x.persona}${x.dalle ? ` dalle ${x.dalle}` : ""}${x.autista ? `, guidava ${x.autista}` : ""}${volte}${r.recidivo ? " ⚠ succede spesso" : ""}`;
  });
  const capi = await db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } });
  const href = `/telematica/furgoni-casa?giorno=${giorno}`;
  await db.$transaction([
    db.notificaUtente.createMany({ data: capi.map((c) => ({ userId: c.id, titolo, testo: righe.join(" · "), href, etichetta: "Vedi le notti", creataDa: quando === "sera" ? "Controllo delle 20 della telematica" : "Controllo notturno della telematica" })) }),
    db.notteFuoriBase.updateMany({ where: { id: { in: notti.map((n) => n.id) } }, data: { avvisataIl: new Date() } }),
  ]);
  await inviaPush(capi.map((c) => c.id), { titolo, testo: righe.join("\n"), url: href, tag: `notti-${giorno}` }).catch(() => 0);
  return notti.length;
}

/** Per la prima pagina: le notti da verificare di stasera (dopo le 20) o, se non ce ne sono, dell'ultima notte. */
export async function furgoniACasaRecenti(ora = new Date()) {
  const oggi = ora.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const ieri = new Date(Date.parse(oggi + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
  const notti = await db.notteFuoriBase.findMany({ where: { giorno: { in: [oggi, ieri] }, stato: "DA_VERIFICARE" }, orderBy: [{ giorno: "desc" }, { station: "asc" }, { targa: "asc" }] });
  // se il controllo di stasera è già passato (scarico di oggi presente) si mostra stasera anche quando è vuoto
  const scaricatoOggi = !!(await db.telematicaScarico.findUnique({ where: { giorno: oggi }, select: { giorno: true } }));
  const giorno = scaricatoOggi || notti.some((n) => n.giorno === oggi) ? oggi : ieri;
  return { giorno, etichetta: giorno === oggi ? "stasera" : "ieri sera", notti: notti.filter((n) => n.giorno === giorno) };
}

/** Pulizia: case di chi è uscito da più di 30 giorni, notti e soste durante il giro più vecchie di 24 mesi. */
export async function puliziaCase(ora = new Date()) {
  await db.casaLavoratore.deleteMany({ where: { cessatoIl: { lt: new Date(ora.getTime() - 30 * 864e5) } } });
  const vecchie = { giorno: { lt: new Date(ora.getTime() - 730 * 864e5).toISOString().slice(0, 10) } };
  await db.notteFuoriBase.deleteMany({ where: vecchie });
  await db.sostaGiro.deleteMany({ where: vecchie });
  await db.sostaGiroGiorno.deleteMany({ where: vecchie });
}
