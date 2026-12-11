import "server-only";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, type SessionUser } from "@/lib/auth";
import { getConfigNumber, getConfigRaw, getConfigStringArray } from "@/lib/config";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { giorni, rotteGiorno, statoAlla } from "@/domain/forecast/storico";
import { versioniForecast } from "@/lib/forecastVersioni";
import { addGiorni, intervalloPeriodo, settimanaAmazon } from "@/lib/costo-pacco/periods";
import { avvisiScadenza, type Fatti } from "./pianificatore";
import { FONTI_GIRO } from "./giro";
import { rotteVsForecast, type RigaForecast, type RigaRotta } from "./rotte-vs-forecast";

/** Chi fa il giro del portale: super admin e gli utenti di AppConfig portale.utenti (Sara). */
export async function puoGiro(user: Pick<SessionUser, "id" | "superAdmin">): Promise<boolean> {
  if (user.superAdmin) return true;
  return (await getConfigStringArray("portale.utenti").catch(() => [] as string[])).includes(user.id);
}

export async function requireGiro(): Promise<SessionUser> {
  const user = await requireUser();
  if (!(await puoGiro(user))) redirect("/");
  return user;
}

export const oggiRoma = (ora = new Date()) => ora.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });

/** Cosa il sito ha già, per il pianificatore: periodi con esito ok o vuoto nel registro, per fonte e station. */
export async function fattiGiro(): Promise<Fatti> {
  const righe = await db.portaleSyncPeriodo.findMany({ where: { esito: { in: ["ok", "vuoto"] } }, select: { fonte: true, stazione: true, periodo: true } });
  const fatti: Fatti = new Map();
  for (const r of righe) { const k = `${r.fonte}|${r.stazione}`; (fatti.get(k) ?? fatti.set(k, new Set()).get(k)!).add(r.periodo); }
  return fatti;
}

/** Station da scaricare: AppConfig portale.stazioni, altrimenti quelle con volumi negli ultimi 60 giorni. */
export async function stazioniGiro(oggi = oggiRoma()): Promise<string[]> {
  const conf = await getConfigStringArray("portale.stazioni").catch(() => [] as string[]);
  if (conf.length) return conf;
  const r = await db.volumeStazioneGiorno.groupBy({ by: ["stazione"], where: { data: { gte: addGiorni(oggi, -60) }, spediti: { gt: 0 } } });
  return r.map((x) => x.stazione).sort();
}

export async function impostazioniGiro() {
  const [budget, soglia, orario] = await Promise.all([
    getConfigNumber("portale.budgetChiamate").catch(() => 150),
    getConfigNumber("portale.sogliaPacchi").catch(() => 10),
    getConfigRaw("portale.orarioGiro").catch(() => "14:00"),
  ]);
  return { budget, soglia, orario: /^\d{2}:\d{2}$/.test(orario) ? orario : "14:00" };
}

/** Dati che spariranno dal portale nei prossimi 14 giorni senza essere stati salvati. */
export async function scadenzeGiro(oggi = oggiRoma()) {
  const [fatti, stazioni] = await Promise.all([fattiGiro(), stazioniGiro(oggi)]);
  return avvisiScadenza(FONTI_GIRO, stazioni, fatti, oggi);
}

/**
 * Rotte che Amazon ci sta dando contro il forecast, settimana Amazon in corso (domenica-sabato), per DS e totale.
 * Rotte: driver con più di N pacchi (AppConfig portale.sogliaPacchi) dalle rotte del portale, oggi dal giro (parziale).
 * Forecast: stessa regola della pagina Forecast e del Cruscotto (ultima versione per station e giorno, `rotteGiorno`).
 * Station del portale ricondotte alle DS di fattura (DLZ3 → DLZ2, DVN5/DVN6 → DVN1).
 */
export async function rotteForecastSettimana(oggi = oggiRoma()) {
  const { da, a } = intervalloPeriodo(settimanaAmazon(oggi).etichetta, "settimana_amazon");
  const { soglia } = await impostazioniGiro();
  const [rotte, live, vers, fc] = await Promise.all([
    db.rottaGiorno.findMany({ where: { data: { gte: da, lte: a } }, select: { data: true, stazione: true, transporterId: true, tipoServizio: true, pacchiConsegnati: true } }),
    db.rottaLive.findMany({ where: { data: oggi }, select: { data: true, stazione: true, transporterId: true, tipoServizio: true, pacchiConsegnati: true, aggiornatoIl: true } }),
    versioniForecast(),
    db.forecastRoute.findMany({ where: { data: { gte: new Date(`${da}T00:00:00Z`), lte: new Date(`${a}T00:00:00Z`) } }, select: { fileId: true, data: true, station: true, cycle: true, classe: true, routes: true } }),
  ]);
  const righe: RigaRotta[] = [...rotte, ...live.filter((x) => !rotte.some((r) => r.data === x.data && r.stazione === x.stazione))]
    .map((r) => ({ data: r.data, stazione: dsAmazon(r.stazione), transporter_id: r.transporterId ?? "", tipo_servizio: r.tipoServizio, pacchi_consegnati: r.pacchiConsegnati }));
  const stato = statoAlla(vers, fc.map((r) => ({ fileId: r.fileId, data: r.data.toISOString().slice(0, 10), station: dsAmazon(r.station), cycle: r.cycle, classe: r.classe, routes: r.routes })), "9999-12-31");
  const forecast: RigaForecast[] = giorni(stato).map((g) => ({ data: g.data, stazione: g.station, tipo_servizio: "", rotte: rotteGiorno(g) }));
  const includiOggi = live.length > 0 || rotte.some((r) => r.data === oggi);
  const ultimoLive = live.reduce<Date | null>((m, x) => (!m || x.aggiornatoIl > m ? x.aggiornatoIl : m), null);
  return { confronti: rotteVsForecast(righe, forecast, oggi, { soglia, includiOggi }), oggi, includiOggi, ultimoLive: ultimoLive?.toISOString() ?? null, soglia, ieri: addGiorni(oggi, -1) };
}
