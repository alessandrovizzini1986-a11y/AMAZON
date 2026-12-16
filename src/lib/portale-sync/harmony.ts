import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { giorniHarmony, sostituisce, type GiornoHarmony, type RottaHarmony } from "@/domain/harmony";

/**
 * Salvataggio delle rotte di Harmony (ZIP settimanale, regole in src/domain/harmony.ts). Per ogni station e giorno del file:
 * se nel sito c'è già un file estratto dopo, il giorno resta com'è; altrimenti tutte le rotte di quel giorno si sostituiscono
 * in una transazione (un upsert lascerebbe le rotte che Amazon ha tolto) e il riepilogo tiene rotte e km di prima.
 */
export type EsitoHarmony = { giorni: { data: string; stazione: string; salvato: boolean; rotte: number; km: number; rottePrima: number | null; kmPrima: number | null }[]; rotte: number; km: number; saltati: number };

export async function salvaHarmony(input: { nomeFile: string; estrattoIl: Date; rotte: RottaHarmony[]; kmControllo: Record<string, number>; avvisi: string[]; utente: string }): Promise<EsitoHarmony> {
  const giorni = giorniHarmony(input.rotte, new Map(Object.entries(input.kmControllo)));
  const salvati = await db.harmonyGiorno.findMany({ where: { OR: giorni.map((g) => ({ data: g.data, stazione: g.stazione })) } });
  const prima = new Map(salvati.map((s) => [`${s.stazione}|${s.data}`, s]));
  const daSalvare = giorni.filter((g) => sostituisce(input.estrattoIl.toISOString(), prima.get(`${g.stazione}|${g.data}`)?.estrattoIl.toISOString() ?? null));
  const tieni = new Set(daSalvare.map((g) => `${g.stazione}|${g.data}`));
  const rotte = input.rotte.filter((r) => tieni.has(`${r.stazione}|${r.data}`));
  const stazioni = [...new Set(giorni.map((g) => g.stazione))].sort().join(",");
  const settimana = giorni.map((g) => g.data).sort()[0] ?? "";
  const kmTot = Math.round(daSalvare.reduce((t, g) => t + g.km, 0) * 100) / 100;
  const imp = await db.harmonyImport.create({ data: {
    nomeFile: input.nomeFile.slice(0, 300), settimana, stazione: stazioni, estrattoIl: input.estrattoIl, caricatoDa: input.utente,
    giorni: daSalvare.length, saltati: giorni.length - daSalvare.length, rotte: daSalvare.reduce((t, g) => t + g.rotte, 0), km: kmTot, avvisi: input.avvisi.slice(0, 50),
  } });
  if (daSalvare.length) {
    await db.$transaction([
      ...daSalvare.map((g) => db.harmonyRotta.deleteMany({ where: { data: g.data, stazione: g.stazione } })),
      db.harmonyRotta.createMany({ data: rotte.map((r) => ({
        data: r.data, stazione: r.stazione, percorso: r.percorso, tipoServizio: r.tipoServizio, durataMin: r.durataMin,
        kmPianificati: r.kmPianificati, kmPagati: r.kmPagati, pacchiConsegnati: r.pacchiConsegnati, pacchiResi: r.pacchiResi, ritiri: r.ritiri,
        nDriver: r.nDriver, checkIn: r.checkIn ? new Date(r.checkIn) : null, checkOut: r.checkOut ? new Date(r.checkOut) : null,
        swa: r.swa, provvisoria: r.provvisoria, daVerificare: r.daVerificare, importId: imp.id,
      })) }),
      ...daSalvare.map((g) => {
        const p = prima.get(`${g.stazione}|${g.data}`);
        const dati = { rotte: g.rotte, km: g.km, rotteSwa: g.rotteSwa, kmSwa: g.kmSwa, provvisorie: g.provvisorie, daVerificare: g.daVerificare, pacchi: g.pacchi,
          kmControllo: g.kmControllo, swaMancanti: g.swaMancanti.join(","), estrattoIl: input.estrattoIl, importId: imp.id, aggiornatoIl: new Date() };
        // «prima» = l'ultimo file diverso: ricaricando lo stesso file la differenza resta quella con il file precedente
        const rif = p && p.estrattoIl.getTime() === input.estrattoIl.getTime() ? { rottePrima: p.rottePrima, kmPrima: p.kmPrima } : { rottePrima: p?.rotte ?? null, kmPrima: p?.km ?? null };
        return db.harmonyGiorno.upsert({ where: { data_stazione: { data: g.data, stazione: g.stazione } }, create: { data: g.data, stazione: g.stazione, ...dati, ...rif }, update: { ...dati, ...rif } });
      }),
    ]);
  }
  return {
    giorni: giorni.map((g) => {
      const p = prima.get(`${g.stazione}|${g.data}`);
      return { data: g.data, stazione: g.stazione, salvato: tieni.has(`${g.stazione}|${g.data}`), rotte: g.rotte, km: g.km, rottePrima: p?.rotte ?? null, kmPrima: p ? Number(p.km) : null };
    }),
    rotte: rotte.length, km: kmTot, saltati: giorni.length - daSalvare.length,
  };
}

/** Cosa c'è già nel sito per i giorni del file: per l'anteprima prima di salvare. */
export async function giorniSalvatiHarmony(chiavi: { data: string; stazione: string }[]) {
  if (!chiavi.length) return [];
  const r = await db.harmonyGiorno.findMany({ where: { OR: chiavi }, select: { data: true, stazione: true, rotte: true, km: true, provvisorie: true, estrattoIl: true } });
  return r.map((x) => ({ ...x, km: Number(x.km), estrattoIl: x.estrattoIl.toISOString() }));
}

export type RigaGiornoHarmony = Omit<GiornoHarmony, "km" | "kmSwa" | "kmControllo" | "swaMancanti"> & {
  km: number; kmSwa: number; kmControllo: number | null; swaMancanti: string[]; estrattoIl: string; rottePrima: number | null; kmPrima: number | null;
};

/** Le ultime settimane di Harmony per la pagina Dati Amazon: riepiloghi per station e giorno (poche righe, nessuna rotta). */
export async function statoHarmony(giorni = 35) {
  const dal = new Date(Date.now() - giorni * 86400000).toISOString().slice(0, 10);
  const [righe, tot, ultimo] = await Promise.all([
    db.harmonyGiorno.findMany({ where: { data: { gte: dal } }, orderBy: [{ data: "desc" }, { stazione: "asc" }] }),
    db.harmonyGiorno.aggregate({ _min: { data: true }, _max: { data: true }, _count: { _all: true } }),
    db.harmonyImport.findFirst({ orderBy: { caricatoIl: "desc" }, select: { caricatoIl: true, nomeFile: true, stazione: true, saltati: true } }),
  ]);
  const n = (x: Prisma.Decimal | null) => (x === null ? null : Number(x));
  return {
    da: tot._min.data, a: tot._max.data, righe: tot._count._all, ultimo: ultimo ? { ...ultimo, caricatoIl: ultimo.caricatoIl.toISOString() } : null,
    giorni: righe.map((r): RigaGiornoHarmony => ({
      data: r.data, stazione: r.stazione, rotte: r.rotte, km: Number(r.km), rotteSwa: r.rotteSwa, kmSwa: Number(r.kmSwa), provvisorie: r.provvisorie,
      daVerificare: r.daVerificare, pacchi: r.pacchi, kmControllo: n(r.kmControllo), swaMancanti: r.swaMancanti ? r.swaMancanti.split(",") : [],
      estrattoIl: r.estrattoIl.toISOString(), rottePrima: r.rottePrima, kmPrima: n(r.kmPrima),
    })),
  };
}
