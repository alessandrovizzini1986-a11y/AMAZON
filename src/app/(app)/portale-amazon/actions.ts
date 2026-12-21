"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { collegaAutomatico } from "@/lib/costoPacco/dati";
import { pianificaGiro } from "@/lib/portale-sync/pianificatore";
import { FONTI_GIRO, PAUSA_MS, richiesta, richiestaOggi, type Richiesta } from "@/lib/portale-sync/giro";
import { hashGiro, salvaLotto } from "@/lib/portale-sync/salva";
import { fattiGiro, giroDiOggi, impostazioniGiro, lettiOggiGiro, oggiRoma, requireGiro, stazioniGiro } from "@/lib/portale-sync/server";
import { addGiorni } from "@/lib/costo-pacco/periods";
import { sceltaFattureGiro } from "@/lib/portale-sync/fatture";
import { progressivo } from "@/domain/fatture/numero";
import { registraFatture } from "@/lib/fatture/registra";
import type { FatturaDaRegistrare } from "@/domain/fatture/daRegistrare";

const Stazione = z.object({ codice: z.string().min(1).max(20), serviceAreaId: z.string().max(80) });

export type PianoGiro = {
  giroId: string; dsp: string; oggi: string; pausaMs: number; rimandate: number;
  chiamate: { fonte: string; stazione: string; periodi: string[]; da: string; a: string; motivo: string; dataSetId?: string; richiesta: Richiesta }[];
  oggiStazioni: { stazione: string; richiesta: Richiesta }[];
  /** L'ora dell'ultimo giro finito bene oggi («14:32»), se c'è: da lì si scarica solo quello che manca. */
  giaFattoAlle: string | null;
  /** Le rotte di oggi che il sito aveva prima di questo giro, per station: per dire se sono cambiate. null = mai lette oggi. */
  rotteOggiPrima: Record<string, number> | null;
};

/** Cosa scaricare in questo giro: dati mancanti o da rileggere (pianificatore del kit) + le rotte di oggi di ogni station. */
/** Letture del giro di recupero (modo file): abbastanza per mettersi in pari in una volta. */
const RECUPERO = 3000;

export async function pianoGiro(input: { dsp: string; stazioni: z.infer<typeof Stazione>[]; recupero?: boolean }): Promise<PianoGiro> {
  const user = await requireGiro();
  const recupero = input.recupero === true;
  if (recupero && !user.superAdmin) throw new Error("Il giro di recupero lo fa il super admin");
  const dsp = z.string().min(1).max(20).parse(input.dsp);
  const portale = z.array(Stazione).max(100).parse(input.stazioni);
  const oggi = oggiRoma();
  const [volute, fatti, { budget }, lettiOggi, giaFattoAlle, live] = await Promise.all([
    stazioniGiro(oggi), fattiGiro(), impostazioniGiro(),
    // il recupero su file non salva niente nel registro: lì non c'è niente da saltare
    recupero ? new Map<string, Set<string>>() : lettiOggiGiro(oggi), recupero ? null : giroDiOggi(oggi),
    db.rottaLive.groupBy({ by: ["stazione"], where: { data: oggi }, _count: { _all: true } }),
  ]);
  const stazioni = portale.filter((s) => volute.includes(s.codice));
  const { chiamate, rimandate } = pianificaGiro(FONTI_GIRO, stazioni.map((s) => s.codice), fatti, oggi, recupero ? RECUPERO : budget, lettiOggi);
  // le rotte di oggi si sostituiscono a ogni lettura: una station letta oggi e senza rotte non ha righe, quindi «prima» si sa solo se un giro di oggi c'è stato
  const rotteOggiPrima = giaFattoAlle ? Object.fromEntries(stazioni.map((s) => [s.codice, live.find((x) => x.stazione === s.codice)?._count._all ?? 0])) : null;
  const giroId = randomUUID();
  await db.portaleImport.create({
    data: { caricatoDaId: user.id, nomeFile: `${recupero ? "Recupero portale (file)" : "Giro portale"} ${oggi}`, hashFile: hashGiro(giroId), dspCodice: dsp, periodoDa: oggi, periodoA: addGiorni(oggi, -1), versioneEstrattore: `giro:${giroId}`, righeStazione: 0, righeDriver: 0, righeRotte: 0, avvisi: { chiamate: chiamate.length, rimandate, recupero } },
  });
  return {
    giroId, dsp, oggi, pausaMs: PAUSA_MS, rimandate,
    chiamate: chiamate.map((c) => ({ ...c, dataSetId: FONTI_GIRO.find((f) => f.id === c.fonte)?.parametri.dataSetId, richiesta: richiesta(c, dsp, stazioni) })),
    oggiStazioni: stazioni.map((s) => ({ stazione: s.codice, richiesta: richiestaOggi(oggi, s) })),
    giaFattoAlle, rotteOggiPrima,
  };
}

/** Un lotto del giro (righe già lette dal portale nel browser): si salva come farebbe l'import del file. */
export async function salvaLottoGiro(lotto: unknown) {
  await requireGiro();
  return salvaLotto(lotto);
}

const Esito = z.object({ chiamate: z.number().int(), salvate: z.number().int(), errori: z.number().int(), righeStazione: z.number().int(), righeDriver: z.number().int(), righeRotte: z.number().int(), periodoDa: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), periodoA: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), fermato: z.string().max(200).nullable(), fatture: z.object({ nuove: z.number().int(), errori: z.number().int(), inRevisione: z.number().int() }).nullable().optional(),
  versionePreferito: z.number().int().min(0).max(99).optional(),
  harmony: z.object({ modo: z.string().max(10), letti: z.number().int(), giorni: z.number().int(), errori: z.number().int(), fermato: z.string().max(20).nullable() }).nullable().optional() });

/** Fine del giro: il caricamento risulta fatto (semafori, "caricato fino a"), i driver nuovi si collegano alle persone. */
export async function chiudiGiro(giroId: string, esito: z.infer<typeof Esito>) {
  const user = await requireGiro();
  const e = Esito.parse(esito);
  const imp = await db.portaleImport.findFirst({ where: { versioneEstrattore: `giro:${z.string().uuid().parse(giroId)}` }, select: { id: true } });
  if (imp) await db.portaleImport.update({ where: { id: imp.id }, data: { completato: !e.fermato && e.salvate > 0, nuove: e.salvate, righeStazione: e.righeStazione, righeDriver: e.righeDriver, righeRotte: e.righeRotte, periodoDa: e.periodoDa, periodoA: e.periodoA, avvisi: { chiamate: e.chiamate, errori: e.errori, fermato: e.fermato, versionePreferito: e.versionePreferito ?? null, harmony: e.harmony ?? null } } });
  // registro: le fatture si guardano a ogni giro (un periodo per giorno, station "*")
  if (e.fatture) {
    const oggi = oggiRoma();
    const dati = { esito: e.fatture.errori ? "errore" : e.fatture.nuove ? "ok" : "vuoto", righe: e.fatture.nuove, errore: e.fatture.errori ? `${e.fatture.errori} PDF non letti: si riprovano al prossimo giro` : null, giroId: z.string().uuid().parse(giroId) };
    await db.portaleSyncPeriodo.upsert({ where: { fonte_stazione_periodo: { fonte: "fatture", stazione: "*", periodo: oggi } }, create: { fonte: "fatture", stazione: "*", periodo: oggi, ...dati }, update: dati });
  }
  const collegati = await collegaAutomatico().catch(() => 0);
  await audit({ userId: user.id, action: "portale.giro", entity: "PortaleImport", entityId: imp?.id ?? giroId, meta: e });
  revalidatePath("/portale-amazon"); revalidatePath("/costo-pacco"); revalidatePath("/cruscotto"); revalidatePath("/fatture-amazon", "layout");
  return { collegati };
}

const FatturaPortaleZ = z.object({ numero: z.string().regex(/^INV-[A-Z0-9]+-\d+$/), ds: z.string().max(20), data: z.string().max(10).nullable(), importo: z.number().nullable(), stato: z.enum(["IN REVISIONE", "DA ACCETTARE", "PRONTA PER IL PAGAMENTO", "COMPLETATA"]), draftInvoiceNumber: z.string().max(100) });

/**
 * Fatture del portale: quali PDF scaricare in questo giro (`sceltaFattureGiro`). Le fatture in revisione si annotano
 * (PortaleDatoGrezzo, fonte fatture_in_revisione) e non si importano mai.
 */
export async function fattureDaPrendere(input: { elenco: z.infer<typeof FatturaPortaleZ>[] }) {
  await requireGiro();
  const elenco = z.array(FatturaPortaleZ).max(5000).parse(input.elenco);
  const oggi = oggiRoma();
  const [noti, primo] = await Promise.all([
    db.amazonInvoice.findMany({ where: { numero: { in: elenco.map((f) => f.numero) } }, select: { numero: true } }),
    db.amazonInvoice.findMany({ where: { numero: { startsWith: "INV-" }, dataFattura: { gte: new Date("2026-01-01T00:00:00Z") } }, select: { numero: true } }),
  ]);
  const progressivi = primo.map((x) => progressivo(x.numero)).filter((n): n is number => n !== null);
  const scelta = sceltaFattureGiro(elenco, new Set(noti.map((x) => x.numero)), progressivi.length ? Math.min(...progressivi) : null);
  for (const f of scelta.inRevisione.slice(0, 200)) {
    const dati = { numero: f.numero, ds: f.ds, data: f.data, importo: f.importo };
    await db.portaleDatoGrezzo.upsert({ where: { fonte_stazione_periodo_chiave: { fonte: "fatture_in_revisione", stazione: f.ds || "*", periodo: oggi, chiave: f.numero } }, create: { fonte: "fatture_in_revisione", stazione: f.ds || "*", periodo: oggi, chiave: f.numero, dati }, update: { dati } });
  }
  return { scarica: scelta.scarica.map((f) => ({ numero: f.numero, ds: f.ds, draftInvoiceNumber: f.draftInvoiceNumber })), rimandate: scelta.rimandate, inRevisione: scelta.inRevisione.map((f) => f.numero), vecchie: scelta.vecchie, giaNelSito: scelta.giaNelSito };
}

/** Fatture lette nel browser dai PDF del portale: si registrano come in Fatture → Importa, ma "da incollare" in fatt_2026. */
export async function registraFattureGiro(input: { fatture: FatturaDaRegistrare[] }) {
  const user = await requireGiro();
  return registraFatture(input.fatture, user.id, { esportata: false });
}

// ── Harmony: ZIP settimanale (fase 1, titolare 16/12/2026) ──────────────────────────────────────────────────────────────
const RottaH = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), stazione: z.string().regex(/^[A-Z]{3}\d$/), percorso: z.string().min(1).max(40), tipoServizio: z.string().max(120),
  durataMin: z.number().int().min(0).max(1440).nullable(), kmPianificati: z.number().min(0).max(100000), kmPagati: z.number().min(0).max(100000),
  pacchiConsegnati: z.number().int().min(0).max(100000), pacchiResi: z.number().int().min(0).max(100000), ritiri: z.number().int().min(0).max(100000),
  nDriver: z.number().int().min(0).max(20), checkIn: z.string().datetime().nullable(), checkOut: z.string().datetime().nullable(),
  swa: z.boolean(), provvisoria: z.boolean(), daVerificare: z.boolean(),
}).strict();

/** Per l'anteprima: cosa c'è già nel sito per i giorni del file. */
export async function giorniHarmonyNelSito(chiavi: { data: string; stazione: string }[]) {
  await requireGiro();
  const { giorniSalvatiHarmony } = await import("@/lib/portale-sync/harmony");
  return giorniSalvatiHarmony(z.array(z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), stazione: z.string().regex(/^[A-Z]{3}\d$/) })).max(200).parse(chiavi));
}

const N5000 = z.number().int().min(0).max(5000);
/** Salva le rotte di uno ZIP di Harmony già lette nel browser (senza nomi dei driver). */
export async function importaHarmony(input: { nomeFile: string; estrattoIl: string; rotte: unknown[]; kmControllo: Record<string, number>; annullate?: Record<string, number>; annullateTipi?: Record<string, { next: number; same: number; swa: number; altro: number }>; avvisi: string[] }) {
  const user = await requireGiro();
  const x = z.object({
    nomeFile: z.string().max(300), estrattoIl: z.string().datetime(), rotte: z.array(RottaH).min(1).max(5000),
    kmControllo: z.record(z.string().regex(/^[A-Z]{3}\d\|\d{4}-\d{2}-\d{2}$/), z.number()), annullate: z.record(z.string().regex(/^[A-Z]{3}\d\|\d{4}-\d{2}-\d{2}$/), z.number().int().min(0).max(5000)).optional(),
    annullateTipi: z.record(z.string().regex(/^[A-Z]{3}\d\|\d{4}-\d{2}-\d{2}$/), z.object({ next: N5000, same: N5000, swa: N5000, altro: N5000 })).optional(), avvisi: z.array(z.string().max(500)).max(100),
  }).parse(input);
  const { salvaHarmony } = await import("@/lib/portale-sync/harmony");
  const esito = await salvaHarmony({ ...x, estrattoIl: new Date(x.estrattoIl), utente: user.name || user.email });
  await audit({ userId: user.id, action: "portale.harmony", entity: "HarmonyGiorno", meta: { file: x.nomeFile, estrattoIl: x.estrattoIl, giorni: esito.giorni.length, saltati: esito.saltati, rotte: esito.rotte, km: esito.km } });
  revalidatePath("/portale-amazon");
  return esito;
}

// ── Harmony fase 2: lo ZIP settimanale lo scarica il giro (titolare 16/12/2026, regole in src/domain/harmonyGiro.ts) ────────────

/** Gli ZIP di Harmony da chiedere in questo giro: prima le 7 DS, poi le altre station del portale. */
export async function pianoHarmony(input: { stazioni: z.infer<typeof Stazione>[] }) {
  await requireGiro();
  const portale = z.array(Stazione).max(100).parse(input.stazioni);
  const oggi = oggiRoma();
  const { fatturatoFinoAl, modoHarmonySito, settimaneHarmonyNelSito, settimaneProvaLetteOggi } = await import("@/lib/portale-sync/harmony");
  const { settimaneDaLeggere } = await import("@/domain/harmonyGiro");
  const { DS_FATTURATO, dsAmazon } = await import("@/domain/fatture/fatturato");
  const modo = await modoHarmonySito();
  if (modo === "spento") return { modo, oggi, rimandate: 0, letture: [] };
  const volute = await stazioniGiro(oggi);
  const peso = (c: string) => (DS_FATTURATO.includes(c) ? 0 : 1);
  const st = portale.filter((s) => volute.includes(s.codice) && /^[A-Z]{3}\d$/.test(s.codice) && s.serviceAreaId).sort((a, b) => peso(a.codice) - peso(b.codice) || a.codice.localeCompare(b.codice));
  // Harmony serve solo per i giorni non ancora a consuntivo con le fatture: una station esterna segue la fattura della sua DS
  const [nelSito, fatt] = modo === "attivo" ? await Promise.all([settimaneHarmonyNelSito(oggi), fatturatoFinoAl(oggi)]) : [await settimaneProvaLetteOggi(oggi), {} as Record<string, string>];
  const fatturato = Object.fromEntries(st.map((s) => [s.codice, fatt[s.codice] ?? fatt[dsAmazon(s.codice)] ?? null]));
  const { letture, rimandate } = settimaneDaLeggere(oggi, st.map((s) => s.codice), nelSito, modo, fatturato);
  return { modo, oggi, rimandate, letture: letture.map((l) => ({ ...l, serviceAreaId: st.find((s) => s.codice === l.stazione)!.serviceAreaId })) };
}

const GiornoProvaZ = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), stazione: z.string().regex(/^[A-Z]{3}\d$/), rotte: z.number().int().min(0).max(5000), km: z.number().min(0).max(1e6),
  kmControllo: z.number().min(0).max(1e6).nullable(), provvisorie: z.number().int().min(0).max(5000), rotteSwa: z.number().int().min(0).max(5000), daVerificare: z.number().int().min(0).max(5000), kmTornano: z.boolean().nullable(),
}).strict();

/** Esito di una lettura di Harmony del giro: va nel registro; in prova i giorni letti si tengono da parte per la pagina. */
export async function registraHarmonyGiro(input: { giroId: string; stazione: string; domenica: string; esito: "ok" | "vuoto" | "errore"; errore?: string | null; estrattoIl?: string | null; giorni?: unknown[] }) {
  await requireGiro();
  const x = z.object({
    giroId: z.string().uuid(), stazione: z.string().regex(/^[A-Z]{3}\d$/), domenica: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), esito: z.enum(["ok", "vuoto", "errore"]),
    errore: z.string().max(500).nullable().optional(), estrattoIl: z.string().datetime().nullable().optional(), giorni: z.array(GiornoProvaZ).max(40).optional(),
  }).parse(input);
  const { registraLetturaHarmony } = await import("@/lib/portale-sync/harmony");
  return registraLetturaHarmony({ ...x, errore: x.errore ?? null, estrattoIl: x.estrattoIl ?? null, giorni: x.giorni ?? [] });
}

/** Il super admin ha visto che i numeri della prova tornano: da ora il giro salva Harmony da solo (o torna in prova, o lo spegne). */
export async function impostaHarmony(modo: "prova" | "attivo" | "spento") {
  const user = await requireGiro();
  if (!user.superAdmin) throw new Error("Lo decide il super admin");
  const valore = z.enum(["prova", "attivo", "spento"]).parse(modo);
  const { CONFIG_DEFAULTS } = await import("@/lib/config");
  await db.appConfig.upsert({ where: { key: "portale.harmony" }, create: { key: "portale.harmony", value: valore, type: "string", description: CONFIG_DEFAULTS["portale.harmony"].description, updatedById: user.id }, update: { value: valore, updatedById: user.id } });
  await audit({ userId: user.id, action: "portale.harmony.modo", entity: "AppConfig", entityId: "portale.harmony", meta: { modo: valore } });
  revalidatePath("/portale-amazon");
  return { modo: valore };
}
