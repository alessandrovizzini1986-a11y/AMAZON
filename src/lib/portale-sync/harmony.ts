import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { domenicaDi, giorniHarmony, sostituisce, type AnnullateTipi, type GiornoHarmony, type RottaHarmony } from "@/domain/harmony";
import { modoHarmony, SETTIMANE_INDIETRO, type ModoHarmony, type SettimanaNelSito } from "@/domain/harmonyGiro";
import { getConfigRaw } from "@/lib/config";

/**
 * Salvataggio delle rotte di Harmony (ZIP settimanale, regole in src/domain/harmony.ts). Per ogni station e giorno del file:
 * se nel sito c'è già un file estratto dopo, il giorno resta com'è; altrimenti tutte le rotte di quel giorno si sostituiscono
 * in una transazione (un upsert lascerebbe le rotte che Amazon ha tolto) e il riepilogo tiene rotte e km di prima.
 */
export type EsitoHarmony = { giorni: { data: string; stazione: string; salvato: boolean; rotte: number; km: number; rottePrima: number | null; kmPrima: number | null }[]; rotte: number; km: number; saltati: number };

export async function salvaHarmony(input: { nomeFile: string; estrattoIl: Date; rotte: RottaHarmony[]; kmControllo: Record<string, number>; annullate?: Record<string, number>; annullateTipi?: Record<string, AnnullateTipi>; avvisi: string[]; utente: string }): Promise<EsitoHarmony> {
  const giorni = giorniHarmony(input.rotte, new Map(Object.entries(input.kmControllo)), new Map(Object.entries(input.annullate ?? {})), new Map(Object.entries(input.annullateTipi ?? {})));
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
        const dati = { rotte: g.rotte, km: g.km, rotteSwa: g.rotteSwa, kmSwa: g.kmSwa, provvisorie: g.provvisorie, daVerificare: g.daVerificare, pacchi: g.pacchi, annullateAmzl: g.annullateAmzl, annullateTipi: g.annullateTipi ?? Prisma.DbNull,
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
      daVerificare: r.daVerificare, pacchi: r.pacchi, annullateAmzl: r.annullateAmzl, kmControllo: n(r.kmControllo), swaMancanti: r.swaMancanti ? r.swaMancanti.split(",") : [],
      estrattoIl: r.estrattoIl.toISOString(), rottePrima: r.rottePrima, kmPrima: n(r.kmPrima),
    })),
  };
}

// ── Fase 2: lo ZIP lo scarica il giro del portale (regole in src/domain/harmonyGiro.ts) ─────────────────────────────────────────

export const modoHarmonySito = async (): Promise<ModoHarmony> => modoHarmony(await getConfigRaw("portale.harmony").catch(() => "prova"));

const indietro = (giorno: string, n: number) => { const d = new Date(`${giorno}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

/** Cosa il sito sa delle ultime settimane di ogni station: ultimo file letto (a mano o dal giro) e giorni che Amazon può ancora cambiare. */
export async function settimaneHarmonyNelSito(oggi: string): Promise<SettimanaNelSito[]> {
  const dal = indietro(domenicaDi(oggi), 7 * SETTIMANE_INDIETRO);
  const [imp, reg, giorni] = await Promise.all([
    db.harmonyImport.groupBy({ by: ["stazione", "settimana"], where: { settimana: { gte: dal } }, _max: { estrattoIl: true } }),
    // solo le letture andate bene: se la rilettura di una settimana già letta fallisce, la riga resta «ok» con l'errore annotato e
    // la data è quella del tentativo fallito, che non è una lettura (la settimana sembrerebbe chiusa e non si rileggerebbe più).
    // Quando è stata letta bene lo dice comunque il file salvato (`HarmonyImport`)
    db.portaleSyncPeriodo.findMany({ where: { fonte: "harmony", periodo: { gte: dal }, esito: { in: ["ok", "vuoto"] }, errore: null }, select: { stazione: true, periodo: true, aggiornatoIl: true } }),
    db.harmonyGiorno.findMany({ where: { data: { gte: dal } }, select: { data: true, stazione: true, provvisorie: true, daVerificare: true, swaMancanti: true } }),
  ]);
  const m = new Map<string, SettimanaNelSito>();
  const riga = (stazione: string, domenica: string) => m.get(`${stazione}|${domenica}`) ?? m.set(`${stazione}|${domenica}`, { stazione, domenica, lettaIl: null, aperti: 0 }).get(`${stazione}|${domenica}`)!;
  const giornoRoma = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const letta = (r: SettimanaNelSito, quando: Date | null) => {
    const t = quando?.toISOString() ?? null; if (t && (!r.lettaIl || t > r.lettaIl)) r.lettaIl = t;
    if (quando && giornoRoma(quando) === oggi) r.lettaOggi = true;
  };
  for (const i of imp) for (const st of i.stazione.split(",")) letta(riga(st, i.settimana), i._max.estrattoIl);
  for (const r of reg) letta(riga(r.stazione, r.periodo), r.aggiornatoIl);
  for (const g of giorni) if (g.provvisorie > 0 || g.daVerificare > 0 || g.swaMancanti) riga(g.stazione, domenicaDi(g.data)).aperti++;
  return [...m.values()];
}

/** In prova niente si salva: del giro resta solo il registro. Serve a non rileggere nella stessa giornata le settimane già lette oggi. */
export async function settimaneProvaLetteOggi(oggi: string): Promise<SettimanaNelSito[]> {
  const reg = await db.portaleSyncPeriodo.findMany({
    where: { fonte: "harmony_prova", esito: { in: ["ok", "vuoto"] }, errore: null, aggiornatoIl: { gte: new Date(Date.now() - 26 * 3600_000) } },
    select: { stazione: true, periodo: true, aggiornatoIl: true },
  });
  return reg.filter((r) => r.aggiornatoIl.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }) === oggi)
    .map((r) => ({ stazione: r.stazione, domenica: r.periodo, lettaIl: r.aggiornatoIl.toISOString(), aperti: 0, lettaOggi: true }));
}

/** Le settimane che il giro guarda per sapere cosa chiedere, secondo il modo: la pagina Dati Amazon usa le stesse per dire cosa resta da riprovare. */
export const nelSitoPerIlGiro = (oggi: string, modo: ModoHarmony): Promise<SettimanaNelSito[]> =>
  modo === "attivo" ? settimaneHarmonyNelSito(oggi) : modo === "prova" ? settimaneProvaLetteOggi(oggi) : Promise.resolve([]);

/**
 * Ultimo giorno fatturato per station: il sabato della settimana dell'ultima riga di km pagati (FuelAllowance), come `taglioPerDs`
 * del Cruscotto. Da lì in poi le rotte le dà Harmony; prima sono già a consuntivo con le fatture. Il conto lo fa il database.
 */
export async function fatturatoFinoAl(oggi: string): Promise<Record<string, string>> {
  const dal = new Date(`${indietro(oggi, 60)}T00:00:00Z`);
  const r = await db.$queryRaw<{ ds: string; ultimo: string }[]>`select ds, to_char(max(data), 'YYYY-MM-DD') as ultimo from "AmazonInvoiceLine" where data >= ${dal} and descrizione ~* '^fuel ?allowance' group by ds`;
  return Object.fromEntries(r.map((x) => { const d = new Date(`${x.ultimo}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + (6 - d.getUTCDay())); return [x.ds, d.toISOString().slice(0, 10)]; }));
}

export type GiornoProva = { data: string; stazione: string; rotte: number; km: number; kmControllo: number | null; provvisorie: number; rotteSwa: number; daVerificare: number; kmTornano: boolean | null };

/** Registro di una lettura di Harmony fatta dal giro. In prova i giorni letti si tengono da parte (PortaleDatoGrezzo), senza toccare le tabelle di Harmony. */
export async function registraLetturaHarmony(x: { giroId: string; stazione: string; domenica: string; esito: "ok" | "vuoto" | "errore"; errore: string | null; estrattoIl: string | null; giorni: GiornoProva[] }) {
  const modo = await modoHarmonySito();
  if (modo === "spento") return { modo };
  const fonte = modo === "attivo" ? "harmony" : "harmony_prova";
  const chiave = { fonte_stazione_periodo: { fonte, stazione: x.stazione, periodo: x.domenica } };
  const prima = await db.portaleSyncPeriodo.findUnique({ where: chiave, select: { esito: true, tentativi: true } });
  const dati = { esito: x.esito, righe: x.giorni.reduce((t, g) => t + g.rotte, 0), errore: x.errore?.slice(0, 500) ?? null, giroId: x.giroId, tentativi: x.esito === "errore" && prima?.esito === "errore" ? prima.tentativi + 1 : 1 };
  // un errore non cancella una settimana già letta bene: resta com'è, si annota solo l'errore
  if (x.esito === "errore" && prima && prima.esito !== "errore") await db.portaleSyncPeriodo.update({ where: chiave, data: { errore: dati.errore, giroId: x.giroId } });
  else await db.portaleSyncPeriodo.upsert({ where: chiave, create: { fonte, stazione: x.stazione, periodo: x.domenica, ...dati }, update: dati });
  if (modo === "prova") for (const g of x.giorni) {
    const d = { ...g, estrattoIl: x.estrattoIl, chiesta: x.stazione };
    await db.portaleDatoGrezzo.upsert({ where: { fonte_stazione_periodo_chiave: { fonte: "harmony_prova", stazione: g.stazione, periodo: g.data, chiave: "-" } }, create: { fonte: "harmony_prova", stazione: g.stazione, periodo: g.data, chiave: "-", dati: d }, update: { dati: d } });
  }
  return { modo };
}

/** Per la pagina Dati Amazon: come va Harmony nel giro (modo, ultime letture, errori) e, in prova, i giorni letti accanto a quelli del sito. */
export async function harmonyDalGiro(oggi: string) {
  const dal = indietro(domenicaDi(oggi), 7 * SETTIMANE_INDIETRO);
  const modo = await modoHarmonySito();
  const [registro, prova, importi] = await Promise.all([
    db.portaleSyncPeriodo.findMany({ where: { fonte: { in: ["harmony", "harmony_prova"] }, periodo: { gte: dal } }, orderBy: { aggiornatoIl: "desc" }, select: { fonte: true, stazione: true, periodo: true, esito: true, errore: true, tentativi: true, aggiornatoIl: true } }),
    modo === "prova" ? db.portaleDatoGrezzo.findMany({ where: { fonte: "harmony_prova", periodo: { gte: dal } }, orderBy: [{ periodo: "desc" }, { stazione: "asc" }], select: { dati: true, aggiornatoIl: true } }) : Promise.resolve([]),
    db.harmonyImport.findMany({ where: { nomeFile: { startsWith: "Giro portale" }, settimana: { gte: dal } }, orderBy: { caricatoIl: "desc" }, take: 60, select: { stazione: true, settimana: true, caricatoIl: true, avvisi: true } }),
  ]);
  // avvisi dell'ultima lettura di ogni station e settimana (escluse da decidere, km che non tornano con il riepilogo di Amazon)
  const visti = new Set<string>();
  const avvisi = importi.filter((i) => { const k = `${i.stazione}|${i.settimana}`; if (visti.has(k)) return false; visti.add(k); return true; })
    .flatMap((i) => (Array.isArray(i.avvisi) ? (i.avvisi as unknown[]).map(String) : [])).slice(0, 20);
  const giorni = prova.map((p) => ({ ...(p.dati as unknown as GiornoProva & { estrattoIl: string | null }), lettoIl: p.aggiornatoIl.toISOString() }));
  const nelSito = giorni.length ? await giorniSalvatiHarmony(giorni.map((g) => ({ data: g.data, stazione: g.stazione }))) : [];
  const ultima = registro[0]?.aggiornatoIl.toISOString() ?? null;
  return {
    modo, ultima, avvisi,
    errori: registro.filter((r) => r.esito === "errore").map((r) => ({ stazione: r.stazione, settimana: r.periodo, errore: r.errore ?? "", volte: r.tentativi, prova: r.fonte === "harmony_prova" })),
    prova: giorni.map((g) => { const s = nelSito.find((x) => x.data === g.data && x.stazione === g.stazione); return { ...g, sito: s ? { rotte: s.rotte, km: s.km, estrattoIl: s.estrattoIl } : null }; }),
  };
}
