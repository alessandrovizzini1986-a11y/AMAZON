"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { STATIONS } from "@/domain/presenze/regole";
import { fondiRichieste, type Stato } from "@/domain/presenze/verifica";
import { stationDiChiave, trovateDiOperations } from "@/domain/presenze/operations";
import { eTipoMalattia, salvateDaToccare, type EsitoMalattia } from "@/domain/presenze/verificaMalattia";
import { salvateSenzaMog, TIPO_MOG } from "@/domain/presenze/verificaMog";
import { richiesteMalattiaMese } from "@/lib/presenze/verificaMalattia";
import { accessoLettura, accessoScrittura, copre } from "@/lib/presenze/accesso";
import { DESTINATARI, ENTITA_LAVORO, erroreMeseLavoro, INVIO, LAVORO, statoInvii, type Invii } from "@/domain/percorsi/lavori";
import { inviiPerMese } from "@/lib/lavori";
import { can } from "@/lib/rbac";

const station = z.enum(STATIONS);

const fileMeta = z.object({
  tipo: z.enum(["TRACKING_SIC", "TRACKING_STD", "FLEX_CSV", "ZUCCHETTI"]),
  station,
  anno: z.number().int().min(2020).max(2100),
  mese: z.number().int().min(1).max(12),
  giorno: z.number().int().min(0).max(31),
  nomeFile: z.string().min(1).max(300),
  hashSha256: z.string().regex(/^[0-9a-f]{64}$/),
  righe: z.number().int().min(0),
});
export type FileMeta = z.infer<typeof fileMeta>;

/** Registra i metadati dei file caricati nell'archivio (i file restano nel browser). */
export async function registraFile(items: FileMeta[]): Promise<{ ok: number }> {
  const user = await requireUser();
  // l'ufficio registra tutto; un operations solo i tracking e gli export Zucchetti delle sue station
  const accesso = can(user, "presenze.run") ? ({ tutte: true } as const) : can(user, "presenze.station") ? accessoScrittura(user) : null;
  if (!accesso) throw new Error("Permesso negato");
  const parsed = z.array(fileMeta).max(5000).parse(items).filter((m) => accesso.tutte || ((m.tipo.startsWith("TRACKING") || m.tipo === "ZUCCHETTI") && copre(accesso, m.station)));
  if (!parsed.length) return { ok: 0 };
  for (const m of parsed) {
    await db.presenzeFile.upsert({
      where: { tipo_hashSha256_station_anno_mese_giorno: { tipo: m.tipo, hashSha256: m.hashSha256, station: m.station, anno: m.anno, mese: m.mese, giorno: m.giorno } },
      create: { ...m, caricatoDaId: user.id, caricatoDa: user.name },
      update: { nomeFile: m.nomeFile, righe: m.righe, caricatoDaId: user.id, caricatoDa: user.name, caricatoIl: new Date() },
    });
  }
  const files = [...new Set(parsed.map((m) => m.nomeFile))];
  await audit({ userId: user.id, action: "presenze.file", entity: "PresenzeFile", meta: { file: files.slice(0, 50), righe: parsed.length } });
  revalidatePath("/presenze/archivio");
  return { ok: parsed.length };
}

const risultato = z.object({
  station, tipo: z.string().max(20), driver: z.string().max(200), driverId: z.string().max(100),
  categoria: z.string().max(20), giorni: z.array(z.unknown()).max(62), oreTracking: z.number(),
  trasferte: z.number().int(), rotte: z.number().int(), nota: z.string().max(2000),
});
const run = z.object({
  tipo: z.literal("FINE_MESE"),
  station: station.nullable(),
  periodoDa: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodoA: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  riepilogo: z.unknown(),
  risultati: z.array(risultato).max(5000),
});
export type RunInput = z.infer<typeof run>;

/**
 * Salva un controllo di fine mese: riepilogo + una riga per driver e categoria di anomalia. Il controllo settimanale non si salva più
 * (titolare 24/12/2026): le risposte delle station stanno solo nella Verifica. Quelli salvati prima restano e si rileggono.
 */
export async function salvaEsecuzione(input: RunInput): Promise<{ id: string }> {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  const r = run.parse(input);
  const created = await db.presenzeRun.create({
    data: {
      tipo: r.tipo, station: r.station, periodoDa: new Date(r.periodoDa + "T00:00:00Z"), periodoA: new Date(r.periodoA + "T00:00:00Z"),
      eseguitoDaId: user.id, eseguitoDa: user.name, riepilogoJson: (r.riepilogo ?? {}) as object, nAlert: r.risultati.length,
      risultati: { create: r.risultati.map((x) => ({ ...x, giorni: x.giorni as object[] })) },
    },
  });
  await audit({ userId: user.id, action: "presenze.run", entity: "PresenzeRun", entityId: created.id, meta: { tipo: r.tipo, station: r.station, da: r.periodoDa, a: r.periodoA, alert: r.risultati.length } });
  revalidatePath("/presenze/fine-mese");
  return { id: created.id };
}

/** Esito della verifica con gli Ops su una riga salvata. */
export async function aggiornaEsitoOps(id: string, esitoOps: string, notaOps: string): Promise<void> {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  const esito = z.enum(["aperto", "chiuso", "giustificato"]).parse(esitoOps);
  const nota = z.string().max(2000).parse(notaOps).trim();
  const r = await db.presenzeRisultato.update({ where: { id }, data: { esitoOps: esito, notaOps: nota || null, aggiornatoIl: new Date() } });
  await audit({ userId: user.id, action: "presenze.esitoOps", entity: "PresenzeRisultato", entityId: id, meta: { esito, nota } });
  revalidatePath(`/presenze/esecuzioni/${r.runId}`);
}

const meseRe = z.string().regex(/^\d{4}-\d{2}$/);
const statoRichiesta = z.enum(["DA_FARE", "RICHIESTA", "OK", "RISOLTA"]);
const richiesta = z.object({
  chiave: z.string().min(5).max(300), mese: meseRe, station, pop: z.string().max(20), driver: z.string().max(200), tipo: z.string().max(20),
  rif: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), periodo: z.string().max(30), testo: z.string().max(1000), breve: z.string().max(600),
});
export type RichiestaVista = { chiave: string; mese: string; station: string; pop: string; driver: string; tipo: string; rif: string; periodo: string; testo: string; breve: string | null; stato: Stato; nota: string; aggiornataIl: string; aggiornataDa: string | null };

const vista = (r: { chiave: string; mese: string; station: string; pop: string; driver: string; tipo: string; rif: string; periodo: string; testo: string; breve: string | null; stato: string; nota: string | null; aggiornataIl: Date; aggiornataDa: string | null }): RichiestaVista =>
  ({ ...r, stato: r.stato as Stato, nota: r.nota ?? "", aggiornataIl: r.aggiornataIl.toISOString() });

/** Richieste salvate di un mese (per riaprire la pagina senza rifare il controllo). */
export async function richiesteDelMese(mese: string): Promise<RichiestaVista[]> {
  const user = await requireUser();
  const accesso = can(user, "presenze.view") ? ({ tutte: true } as const) : can(user, "presenze.station") ? accessoLettura(user) : null;
  if (!accesso) throw new Error("Permesso negato");
  // un operations vede solo le richieste delle sue station
  return (await db.presenzeRichiesta.findMany({ where: { mese: meseRe.parse(mese), ...(accesso.tutte ? {} : { station: { in: accesso.stations } }) }, orderBy: [{ station: "asc" }, { driver: "asc" }, { rif: "asc" }] })).map(vista);
}

/**
 * Salva l'esito di una verifica: le richieste nuove nascono "da chiedere", quelle già note tengono lo stato,
 * quelle sparite dal controllo (tracking corretto) diventano "sparita da sola". Regole: fondiRichieste.
 */
export async function sincronizzaRichieste(input: { mese: string; stations: string[]; trovate: z.infer<typeof richiesta>[]; finoA?: string; /** le station controllate per intero: due tracking e pacchi di Amazon */ intere?: string[]; /** le station per cui il browser ha fatto il conto del MOG */ mog?: string[] }): Promise<{ nuove: number; riaperte: number; sparite: number; richieste: RichiestaVista[]; malattia: EsitoMalattia | null }> {
  const user = await requireUser();
  const accesso = can(user, "presenze.run") ? ({ tutte: true } as const) : can(user, "presenze.station") ? accessoScrittura(user) : null;
  if (!accesso) throw new Error("Permesso negato");
  const mese = meseRe.parse(input.mese);
  // un operations salva solo per le sue station: quelle che non sono sue si scartano qui, qualunque cosa mandi il browser
  const stations = z.array(station).max(7).parse(input.stations).filter((s) => copre(accesso, s));
  // la fascia dei passi conta queste: una station senza un tracking o senza i pacchi non è stata confrontata con Amazon
  const intere = input.intere && z.array(station).max(7).parse(input.intere).filter((s) => stations.includes(s));
  // le righe di malattia non le manda mai il browser: le calcola il sito qui sotto, dai certificati
  let trovate = z.array(richiesta).max(20000).parse(input.trovate).filter((t) => t.mese === mese && !eTipoMalattia(t.tipo));
  let salvate = await db.presenzeRichiesta.findMany({ where: { mese, ...(accesso.tutte ? {} : { station: { in: accesso.stations } }) }, select: { chiave: true, stato: true, testo: true, breve: true } });
  // …e una riga «in rotta su Amazon ma non nel tracking» non nasce dalla sua verifica (gli mancano i tracking delle altre station)
  if (!accesso.tutte) trovate = trovateDiOperations(trovate, accesso.stations, new Set(salvate.map((x) => x.chiave)));
  // MOG: le righe valgono solo per le station in cui il conto è stato fatto davvero; nelle altre quelle salvate non si toccano
  const mogContate = new Set(z.array(station).max(7).parse(input.mog ?? []).filter((s) => (stations as string[]).includes(s)) as string[]);
  trovate = trovate.filter((t) => t.tipo !== TIPO_MOG || mogContate.has(t.station));
  salvate = salvateSenzaMog(salvate, mogContate);
  // malattia: tracking dei dipendenti contro certificati, per le station appena controllate e fino al giorno della verifica
  const fineMese = new Date(Date.UTC(Number(mese.slice(0, 4)), Number(mese.slice(5)), 0)).toISOString().slice(0, 10);
  const finoA = input.finoA && /^\d{4}-\d{2}-\d{2}$/.test(input.finoA) && input.finoA.startsWith(mese) ? input.finoA : fineMese;
  let malattia: EsitoMalattia | null = null;
  try {
    const m = await richiesteMalattiaMese(mese, stations, finoA, trovate);
    trovate = [...m.trovate, ...m.richieste];
    malattia = m.esito;
  } catch { /* il confronto non è riuscito: le righe di malattia già salvate non si toccano (sotto) */ }
  // dove il confronto non si è potuto fare, una riga di malattia salvata non deve «sparire da sola»
  salvate = salvateDaToccare(salvate, malattia);
  const f = fondiRichieste(salvate.map((s) => ({ ...s, stato: s.stato as Stato })), trovate as never, stations, mese);
  await db.$transaction(async (tx) => {
    if (f.crea.length) await tx.presenzeRichiesta.createMany({ data: f.crea.map((c) => ({ ...c, aggiornataDa: user.name })), skipDuplicates: true });
    for (const a of f.aggiorna) await tx.presenzeRichiesta.update({ where: { chiave: a.chiave }, data: { stato: a.stato, testo: a.testo, ...(a.breve !== undefined ? { breve: a.breve } : {}), ...(a.riaperta ? { nota: "riaperta: i dati sono cambiati" } : {}) } });
  }, { timeout: 60_000 });
  const sparite = f.aggiorna.filter((a) => a.stato === "RISOLTA").length, riaperte = f.aggiorna.filter((a) => a.riaperta).length;
  await audit({ userId: user.id, action: "presenze.verifica", entity: "PresenzeRichiesta", meta: { mese, stations, finoA, ...(intere ? { intere } : {}), trovate: trovate.length, nuove: f.crea.length, riaperte, sparite, malattia: malattia?.righe ?? null, mog: [...mogContate] } });
  revalidatePath("/presenze/verifica");
  return { nuove: f.crea.length, riaperte, sparite, richieste: await richiesteDelMese(mese), malattia };
}

/** Cambia stato e nota di una o più richieste (dalla pagina o dall'Excel ricaricato). */
export async function aggiornaRichieste(items: { chiave: string; stato: string; nota?: string }[]): Promise<{ ok: number }> {
  const user = await requireUser();
  const accesso = can(user, "presenze.run") ? ({ tutte: true } as const) : can(user, "presenze.station") ? accessoScrittura(user) : null;
  if (!accesso) throw new Error("Permesso negato");
  // un operations cambia lo stato solo delle righe delle sue station (la station è scritta nella chiave)
  const xs = z.array(z.object({ chiave: z.string().min(5).max(300), stato: statoRichiesta, nota: z.string().max(500).optional() })).max(20000).parse(items).filter((x) => copre(accesso, stationDiChiave(x.chiave)));
  let ok = 0;
  await db.$transaction(async (tx) => {
    for (const x of xs) ok += (await tx.presenzeRichiesta.updateMany({ where: { chiave: x.chiave, ...(accesso.tutte ? {} : { station: { in: accesso.stations } }) }, data: { stato: x.stato, ...(x.nota !== undefined ? { nota: x.nota.trim() || null } : {}), aggiornataDa: user.name } })).count;
  }, { timeout: 60_000 });
  await audit({ userId: user.id, action: "presenze.richieste", entity: "PresenzeRichiesta", meta: { righe: ok, stati: [...new Set(xs.map((x) => x.stato))], ...(accesso.tutte ? {} : { operations: accesso.stations }) } });
  revalidatePath("/presenze/verifica");
  return { ok };
}

const orePersona = z.object({
  mese: z.string().regex(/^\d{4}-\d{2}$/), station: z.string().min(2).max(8), gruppo: z.enum(["SIC", "STD"]), chiave: z.string().min(1).max(80), cf: z.string().max(20), matricola: z.string().max(20), nome: z.string().max(120), contratto: z.string().max(60),
  oreLavoro: z.number(), oreAccordo: z.number().default(0), oreStraord: z.number(), oreSuppl: z.number(), oreFerie: z.number(), ggFerie: z.number().int(), oreRol: z.number(), oreExf: z.number(), oreMalattia: z.number(), oreInfortunio: z.number(), oreAltro: z.number(),
});

/**
 * Salva le ore del mese per persona lette dai tracking (il file resta sul PC: al sito arrivano solo i totali per voce).
 * Sostituisce le righe delle stesse station e gruppo: rifare il Fine mese con un tracking corretto aggiorna i dati.
 */
export async function salvaOreTracking(righe: z.input<typeof orePersona>[]): Promise<{ ok: number }> {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  const r = z.array(orePersona).max(4000).parse(righe);
  if (!r.length) return { ok: 0 };
  const blocchi = [...new Map(r.map((x) => [`${x.mese}|${x.station}|${x.gruppo}`, { mese: x.mese, station: x.station, gruppo: x.gruppo }])).values()];
  await db.$transaction([
    ...blocchi.map((b) => db.trackingPersonaMese.deleteMany({ where: b })),
    db.trackingPersonaMese.createMany({ data: r, skipDuplicates: true }),
  ]);
  await audit({ userId: user.id, action: "presenze.oreTracking", entity: "TrackingPersonaMese", entityId: r[0].mese, meta: { righe: r.length, blocchi: blocchi.length } });
  return { ok: r.length };
}

/**
 * Segna (o annulla) che i tracking completi di un mese sono stati mandati: i dipendenti a payroll, i somministrati ad Adecco
 * (titolare 24/12/2026). Il sito non manda niente e nessun controllo cambia: resta una riga di registro con il mese, chi l'ha
 * segnato e quante persone avevano le ore salvate, senza nomi. Solo l'ufficio: un operations non ha `presenze.run`.
 */
export async function segnaInvioTracking(input: { mese: string; destinatario: string; segnato: boolean }): Promise<Invii> {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  const mese = meseRe.parse(input.mese), destinatario = z.enum(DESTINATARI).parse(input.destinatario), segnato = z.boolean().parse(input.segnato);
  const errore = erroreMeseLavoro(mese, new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }), "finito");
  if (errore) throw new Error(errore);
  const leggi = async () => (await inviiPerMese(mese))[mese] ?? statoInvii([]);
  const prima = await leggi();
  // già così (un doppio clic, o l'ha fatto un collega): niente righe in più, e resta chi l'ha segnato per primo
  if (!!prima[destinatario] === segnato) return prima;
  const righe = segnato ? await db.trackingPersonaMese.count({ where: { mese, gruppo: INVIO[destinatario].gruppo } }) : 0;
  await audit({ userId: user.id, action: LAVORO.invio, entity: ENTITA_LAVORO, entityId: mese, meta: { mese, destinatario, segnato, ...(segnato ? { righe } : {}) } });
  revalidatePath("/presenze", "layout");
  return leggi();
}
