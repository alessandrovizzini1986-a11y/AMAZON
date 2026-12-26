"use server";

import { stationForecast } from "@/domain/forecast/mappa";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { calcolaForecast, tabelleExport, type TabellaExport } from "./dati";

const PATH = "/fatture-amazon/forecast";

/** Registra il file (sha256 univoco: lo stesso file non si carica due volte). */
export async function creaForecastFile(input: { nome: string; sha256: string; linea: "ND" | "SD" }): Promise<{ id: string } | { errore: string }> {
  const user = await requireUser();
  assertCan(user, "forecast.import");
  const f = z.object({ nome: z.string().min(1).max(200), sha256: z.string().regex(/^[0-9a-f]{64}$/), linea: z.enum(["ND", "SD"]) }).parse(input);
  const gia = await db.forecastFile.findUnique({ where: { sha256: f.sha256 } });
  if (gia) return { errore: `questo file è già stato caricato il ${gia.caricatoIl.toLocaleString("it-IT", { timeZone: "Europe/Rome" })} come ${gia.nome}` };
  const r = await db.forecastFile.create({ data: { ...f, caricatoDaId: user.id } });
  return { id: r.id };
}

const riga = z.object({ week: z.number().int(), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), station: z.string().min(1).max(10), cycle: z.string().max(40), serviceType: z.string().max(120), routes: z.number().int(), classe: z.string().max(30) });

export async function aggiungiRigheForecast(fileId: string, righe: z.infer<typeof riga>[]) {
  const user = await requireUser();
  assertCan(user, "forecast.import");
  const r = z.array(riga).max(500).parse(righe).map((x) => ({ ...x, station: stationForecast(x.station) }));
  await db.forecastFile.findUniqueOrThrow({ where: { id: fileId } });
  await db.forecastRoute.createMany({ data: r.map((x) => ({ ...x, fileId, data: new Date(x.data + "T00:00:00Z") })) });
  return { ok: r.length };
}

export async function concludiForecast(fileId: string, c: { righe: number; nonMappate: number; settimane: number[] }) {
  const user = await requireUser();
  assertCan(user, "forecast.import");
  const f = await db.forecastFile.findUniqueOrThrow({ where: { id: fileId } });
  await audit({ userId: user.id, action: "forecast.import", entity: "ForecastFile", entityId: fileId, meta: { nome: f.nome, linea: f.linea, ...c } });
  revalidatePath(PATH);
}

/**
 * Chi lascia la pagina con un forecast letto e non salvato riceve subito l'avviso in campanella e sul telefono
 * (titolare 18/12/2026: «lo devi ricordare a chi carica»). Vale solo per i file che risultano davvero non salvati.
 */
export async function avvisaForecastNonSalvato(hash: string[]): Promise<void> {
  const user = await requireUser();
  assertCan(user, "forecast.import");
  const h = z.array(z.string().regex(/^[0-9a-f]{64}$/)).max(10).parse(hash);
  if (!h.length) return;
  const { ricordaForecastNonSalvati } = await import("@/lib/forecast/nonSalvati");
  await ricordaForecastNonSalvati({ userId: user.id, hash: h }).catch(() => 0);
}

const regola = z.object({ serviceType: z.string().trim().min(1).max(120), cycle: z.string().trim().min(1).max(40), station: z.string().trim().min(1).max(10), classe: z.string().trim().regex(/^(ND|SD)_[A-Z]+$/) });

export async function salvaRegolaMappa(formData: FormData) {
  const user = await requireUser();
  assertCan(user, "forecast.import");
  const r = regola.parse({ serviceType: formData.get("serviceType"), cycle: formData.get("cycle") || "*", station: formData.get("station") || "*", classe: formData.get("classe") });
  await db.forecastClasseMap.upsert({ where: { serviceType_cycle_station: { serviceType: r.serviceType, cycle: r.cycle, station: r.station } }, create: r, update: { classe: r.classe } });
  await audit({ userId: user.id, action: "forecast.mappa.salva", entity: "ForecastClasseMap", meta: r });
  revalidatePath(PATH);
}

export async function eliminaRegolaMappa(id: string) {
  const user = await requireUser();
  assertCan(user, "forecast.import");
  const r = await db.forecastClasseMap.delete({ where: { id } });
  await audit({ userId: user.id, action: "forecast.mappa.elimina", entity: "ForecastClasseMap", entityId: id, meta: r });
  revalidatePath(PATH);
}

/** I fogli dell'Excel del forecast, preparati quando si preme "Scarica in Excel" (stessi conti della pagina, backtest compreso). */
export async function fogliExcelForecast(n: number, oggi: string): Promise<TabellaExport[]> {
  const user = await requireUser();
  assertCan(user, "forecast.view");
  const nn = Math.min(12, Math.max(1, Number(n) || 5));
  const giorno = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(oggi);
  return tabelleExport(await calcolaForecast(nn, giorno));
}

/**
 * Il forecast in uso oggi per le date di un file nuovo, per confrontarli prima di salvare (prompt «sito intelligente»,
 * fase 5): rotte per station e giorno della stessa linea (ND o SD), prese con la stessa regola delle pagine (per ogni
 * station, giorno e linea vale il file con la versione più alta). Somme fatte dal database, poche centinaia di righe.
 */
export async function forecastInUso(input: { linea: "ND" | "SD"; da: string; a: string }): Promise<{ station: string; data: string; routes: number }[]> {
  const user = await requireUser();
  assertCan(user, "forecast.import");
  const x = z.object({ linea: z.enum(["ND", "SD"]), da: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), a: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(input);
  const { forecastInUsoPer } = await import("@/lib/forecastVersioni");
  return forecastInUsoPer(x.linea, x.da, x.a);
}
