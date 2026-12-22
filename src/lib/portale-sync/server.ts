import "server-only";
import { redirect } from "next/navigation";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { db } from "@/lib/db";
import { requireUser, type SessionUser } from "@/lib/auth";
import { utenteGiroTelefono } from "./biglietto";
import { getConfigNumber, getConfigRaw, getConfigStringArray } from "@/lib/config";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { giorni, rotteGiorno, statoAlla } from "@/domain/forecast/storico";
import { versioniForecast } from "@/lib/forecastVersioni";
import { addGiorni, intervalloPeriodo, settimanaAmazon } from "@/lib/costo-pacco/periods";
import { avvisiScadenza, type Fatti } from "./pianificatore";
import { FONTI_GIRO } from "./giro";
import { categoriaClasse, confrontoSettimana, type RigaForecast, type RigaRotta } from "./rotte-vs-forecast";
import { rotteWidget, type AnnullatePerTipo, type RotteWidget } from "./rotte-widget";
import { rottePagateHarmony } from "@/domain/harmonyRotte";
import { conSoglieNext, soglieRotte, type SoglieRotte } from "@/domain/forecast/soglieRotte";

/** Chi fa il giro del portale: super admin e gli utenti di AppConfig portale.utenti (Sara). */
export async function puoGiro(user: Pick<SessionUser, "id" | "superAdmin">): Promise<boolean> {
  if (user.superAdmin) return true;
  return (await getConfigStringArray("portale.utenti").catch(() => [] as string[])).includes(user.id);
}

export async function requireGiro(): Promise<SessionUser> {
  // giro dal telefono: la chiamata è arrivata con il biglietto, e chi l'ha fatta è già stato controllato (rpc del riquadro)
  const telefono = utenteGiroTelefono.getStore();
  if (telefono) return telefono;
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

/**
 * Periodi letti bene oggi (ora di Roma), per fonte e station: il pianificatore non li rilegge in un secondo giro della giornata.
 * Un periodo con un errore annotato dopo (la rilettura di oggi è fallita) non conta: si riprova.
 */
export async function lettiOggiGiro(oggi = oggiRoma()): Promise<Fatti> {
  const righe = await db.portaleSyncPeriodo.findMany({
    where: { esito: { in: ["ok", "vuoto"] }, errore: null, aggiornatoIl: { gte: new Date(Date.now() - 26 * 3600_000) } },
    select: { fonte: true, stazione: true, periodo: true, aggiornatoIl: true },
  });
  const letti: Fatti = new Map();
  for (const r of righe) {
    if (oggiRoma(r.aggiornatoIl) !== oggi) continue;
    const k = `${r.fonte}|${r.stazione}`; (letti.get(k) ?? letti.set(k, new Set()).get(k)!).add(r.periodo);
  }
  return letti;
}

/** L'ultimo giro finito bene oggi (ora di Roma, «14:32»), se c'è: un secondo giro lo dice e scarica solo il nuovo. */
export async function giroDiOggi(oggi = oggiRoma()): Promise<string | null> {
  const r = await db.portaleImport.findMany({
    where: { completato: true, versioneEstrattore: { startsWith: "giro:" }, creatoIl: { gte: new Date(Date.now() - 26 * 3600_000) } },
    orderBy: { creatoIl: "desc" }, select: { creatoIl: true }, take: 20,
  });
  const ultimo = r.find((x) => oggiRoma(x.creatoIl) === oggi);
  return ultimo ? ultimo.creatoIl.toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" }) : null;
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
 * Rotte che Amazon ci sta dando contro il forecast, settimana Amazon in corso (domenica-sabato), «mele con mele»: per ogni DS solo i
 * giorni chiusi con le rotte scaricate (RottaGiorno o registro del giro), contro il forecast degli stessi giorni; oggi a parte
 * (rotte del giro, provvisorie). Tipi: next, same, MFN pickup con la classificazione del file forecast.
 * Forecast: stessa regola della pagina Forecast e del Cruscotto (ultima versione per station e giorno, `giorni`).
 * Station del portale ricondotte alle DS di fattura (DLZ3 → DLZ2, DVN5/DVN6 → DVN1).
 * Una sola verità per giorno e DS (titolare 16/12/2026): nei giorni che Harmony ha già, valgono le rotte che Amazon paga, contate
 * come la fattura (`rottePagateHarmony`); negli altri le rotte eseguite del giro. Il conto dei gruppi di Harmony lo fa il database.
 */
export async function rotteForecastSettimana(oggi = oggiRoma(), settimana?: string) {
  // `settimana`: una settimana Amazon già passata (AAAA-Wnn); senza, quella in corso
  const inCorso = settimanaAmazon(oggi).etichetta, sett = settimana && /^\d{4}-W\d{2}$/.test(settimana) && settimana < inCorso ? settimana : inCorso;
  const { da, a } = intervalloPeriodo(sett, "settimana_amazon");
  const { soglia } = await impostazioniGiro();
  const [rotte, live, vers, fc, registro, tipi, harmony] = await Promise.all([
    db.rottaGiorno.findMany({ where: { data: { gte: da, lte: a } }, select: { data: true, stazione: true, transporterId: true, tipoServizio: true, pacchiConsegnati: true, partenzaPianificata: true } }),
    db.rottaLive.findMany({ where: { data: oggi }, select: { data: true, stazione: true, transporterId: true, tipoServizio: true, pacchiConsegnati: true, pacchiRimanenti: true, partenzaPianificata: true, aggiornatoIl: true } }),
    versioniForecast(),
    db.forecastRoute.findMany({ where: { data: { gte: new Date(`${da}T00:00:00Z`), lte: new Date(`${a}T00:00:00Z`) } }, select: { fileId: true, data: true, station: true, cycle: true, classe: true, routes: true } }),
    db.portaleSyncPeriodo.findMany({ where: { fonte: "rotte_giorno", esito: { in: ["ok", "vuoto"] }, periodo: { gte: da, lte: a } }, select: { stazione: true, periodo: true } }),
    db.forecastRoute.groupBy({ by: ["serviceType", "classe"], where: { data: { gte: new Date(`${addGiorni(oggi, -120)}T00:00:00Z`) }, classe: { not: "NON_MAPPATO" } } }),
    db.harmonyRotta.groupBy({ by: ["data", "stazione", "tipoServizio", "durataMin"], where: { data: { gte: da, lte: a } }, _count: { _all: true } }).catch(() => []),
  ]);
  const pagate = rottePagateHarmony(harmony.map((h) => ({ data: h.data, stazione: h.stazione, tipoServizio: h.tipoServizio, durataMin: h.durataMin, rotte: h._count._all })));
  const riga = (r: { data: string; stazione: string; transporterId: string | null; tipoServizio: string; pacchiConsegnati: number; partenzaPianificata: string | null }): RigaRotta =>
    ({ data: r.data, stazione: dsAmazon(r.stazione), transporter_id: r.transporterId ?? "", tipo_servizio: r.tipoServizio, pacchi_consegnati: r.pacchiConsegnati, partenza: r.partenzaPianificata });
  const coperti = new Set([...rotte.map((r) => `${r.data}|${dsAmazon(r.stazione)}`), ...registro.map((r) => `${r.periodo}|${dsAmazon(r.stazione)}`)]);
  const mappa = new Map(tipi.map((t) => [t.serviceType.trim(), categoriaClasse(t.classe)] as const));
  const stato = statoAlla(vers, fc.map((r) => ({ fileId: r.fileId, data: r.data.toISOString().slice(0, 10), station: dsAmazon(r.station), cycle: r.cycle, classe: r.classe, routes: r.routes })), "9999-12-31");
  // SWA/Micro (`mfn`) = i ritiri più la micro cargo: nel forecast il cargo bike (`nd − ndFurgone`); le next sono quelle a blocco pieno
  const forecast: RigaForecast[] = giorni(stato).map((g) => ({ data: g.data, stazione: g.station, next: g.ndFurgone - g.swa, mfn: g.swa + (g.nd - g.ndFurgone), same: rotteGiorno(g) - g.nd }));
  const ultimoLive = live.reduce<Date | null>((m, x) => (!m || x.aggiornatoIl > m ? x.aggiornatoIl : m), null);
  return { ...confrontoSettimana(rotte.map(riga), forecast, oggi, { soglia, mappa, coperti, live: live.map((r) => ({ ...riga(r), pacchi_rimanenti: r.pacchiRimanenti, letta: r.aggiornatoIl.toISOString() })), pagate, settimana: sett }), inCorso: sett === inCorso, settimanaPrima: settimanaAmazon(addGiorni(da, -1)).etichetta, ultimoLive: ultimoLive?.toISOString() ?? null, soglia, ieri: addGiorni(oggi, -1) };
}

/** Le annullate per tipo come sono salvate in `HarmonyGiorno.annullateTipi`: null se il campo manca o non è fatto di numeri. */
function tipiSalvati(v: unknown): AnnullatePerTipo | null {
  if (typeof v !== "object" || v === null) return null;
  const x = v as Record<string, unknown>;
  return ["next", "same", "swa"].every((k) => typeof x[k] === "number" && Number.isFinite(x[k])) ? { next: x.next as number, same: x.same as number, swa: x.swa as number } : null;
}

/** Quanto il connettore aspetta le soglie: il widget del telefono ha 15 secondi per tutta la risposta. */
const ATTESA_SOGLIE_MS = 4000;
/**
 * Soglie del semaforo del widget (`soglieRotte`), dallo storico di `storicoRotte`: nessun conto nuovo. Lo storico è pesante
 * (circa 6 MB a freddo) e le soglie cambiano poco: si rifanno una volta al giorno, e quando il giro chiude un altro giorno
 * della settimana. Non devono mai fermare le rotte: se non sono pronte in tempo il campo è null per questa volta (il widget
 * resta del suo colore) e il conto finisce dopo la risposta, così la volta dopo c'è.
 */
async function soglieWidget(oggi: string, finoAl: string | null): Promise<SoglieRotte | null> {
  const conto = unstable_cache(async () => {
    const { storicoRotte } = await import("./previsioneRotte"); // import al momento: quel modulo legge da questo
    const { storicoDiTipo } = await import("@/domain/forecast/previsioneRotte");
    const giorni = (await storicoRotte(oggi)).giorni;
    // accanto alle soglie di tutte le rotte, quelle delle sole Next Day: stesso storico, solo le next contro il forecast delle next
    return conSoglieNext(soglieRotte(giorni, oggi, DS_FATTURATO, finoAl), soglieRotte(storicoDiTipo(giorni, "next"), oggi, DS_FATTURATO, finoAl));
  }, ["soglie-rotte", "4", oggi, finoAl ?? ""], { revalidate: 86400 })().catch(() => null);
  try { after(() => conto); } catch { /* fuori da una richiesta (prove, script): si aspetta e basta */ }
  return Promise.race([conto, new Promise<null>((ok) => setTimeout(() => ok(null), ATTESA_SOGLIE_MS))]);
}

/**
 * Rotte contro forecast per il connettore di Claude: gli stessi conti di `rotteForecastSettimana`, rifatti solo quando il giro
 * o un file di forecast cambiano qualcosa (al più tardi dopo un'ora). Così il widget, che chiede ogni quarto d'ora, non
 * rilegge ogni volta le rotte della settimana.
 */
export async function rotteWidgetAdesso(oggi = oggiRoma()): Promise<RotteWidget> {
  return (await rotteAdesso(oggi)).widget;
}
/**
 * Lo stesso, più quello che serve solo alle pagine del sito e non esce dal connettore: per ogni DS quante delle rotte di oggi
 * non avevano ancora l'autista sul portale quando il giro le ha lette (`daAssegnare`: contate perché in programma).
 */
export async function rotteAdesso(oggi = oggiRoma()): Promise<{ widget: RotteWidget; daAssegnare: Record<string, number> }> {
  const { da } = intervalloPeriodo(settimanaAmazon(oggi).etichetta, "settimana_amazon");
  const [registroOggi, giro, forecast, harmony] = await Promise.all([
    db.portaleSyncPeriodo.findMany({ where: { fonte: "rotte_oggi", periodo: oggi }, select: { stazione: true, esito: true } }),
    db.portaleSyncPeriodo.aggregate({ where: { fonte: { in: ["rotte_oggi", "rotte_giorno"] }, periodo: { gte: da, lte: oggi } }, _max: { aggiornatoIl: true }, _count: { _all: true } }),
    db.forecastFile.aggregate({ _max: { caricatoIl: true }, _count: { _all: true } }),
    db.harmonyGiorno.aggregate({ where: { data: { gte: da, lte: oggi } }, _max: { aggiornatoIl: true }, _count: { _all: true } }).catch(() => null),
  ]);
  const versione = [giro._max.aggiornatoIl?.toISOString() ?? "", giro._count._all, forecast._max.caricatoIl?.toISOString() ?? "", forecast._count._all, harmony?._max.aggiornatoIl?.toISOString() ?? "", harmony?._count._all ?? 0].join("|");
  const settimana = await unstable_cache(() => rotteForecastSettimana(oggi), ["rotte-settimana", "5", oggi, versione], { revalidate: 3600 })();
  // rotte annullate in ritardo da Amazon (Harmony): solo i giorni in cui il dato c'è, DLZ3 in DLZ2 e DVN5/DVN6 in DVN1
  const ieri = addGiorni(oggi, -1); // la domenica «ieri» è nella settimana prima: si legge da lì
  const annullate = await db.harmonyGiorno.findMany({ where: { data: { gte: ieri < da ? ieri : da, lte: oggi }, annullateAmzl: { not: null } }, select: { data: true, stazione: true, annullateAmzl: true, annullateTipi: true } }).catch(() => []);
  const lateCancel = new Map<string, number>();
  // per tipo: il giorno di una DS vale solo se tutte le sue station (DVN1 con DVN5 e DVN6) hanno le annullate divise
  const perTipo = new Map<string, AnnullatePerTipo | null>();
  for (const g of annullate) {
    const k = `${g.data}|${dsAmazon(g.stazione)}`;
    lateCancel.set(k, (lateCancel.get(k) ?? 0) + (g.annullateAmzl ?? 0));
    const t = tipiSalvati(g.annullateTipi), p = perTipo.get(k);
    perTipo.set(k, !t || p === null ? null : p ? { next: p.next + t.next, same: p.same + t.same, swa: p.swa + t.swa } : { next: t.next, same: t.same, swa: t.swa });
  }
  const lateCancelTipi = new Map([...perTipo].filter((x): x is [string, AnnullatePerTipo] => x[1] !== null));
  const senza = rotteWidget({ settimana, registroOggi, ds: DS_FATTURATO, alle: settimana.ultimoLive, lateCancel, lateCancelTipi, ieri });
  const daAssegnare = Object.fromEntries((settimana.oggi?.perStazione ?? []).filter((x) => (x.daAssegnare ?? 0) > 0).map((x) => [x.stazione, x.daAssegnare ?? 0]));
  return { widget: { ...senza, soglie: await soglieWidget(oggi, senza.settimana.finoAl) }, daAssegnare };
}

/**
 * Cosa c'è nel sito dei dati del portale Amazon, per la pagina Dati Amazon: per ogni tipo di dato il primo e l'ultimo
 * giorno (o settimana) salvato. Stesse tabelle che leggono Costo per pacco, Presenze, Fatture e il confronto con il forecast.
 */
export async function statoDatiAmazon() {
  const [st, dr, ro, live, grezzi, fatt, revisione] = await Promise.all([
    db.volumeStazioneGiorno.aggregate({ _min: { data: true }, _max: { data: true }, _count: { _all: true } }),
    db.volumeDriverGiorno.aggregate({ _min: { data: true }, _max: { data: true }, _count: { _all: true } }),
    db.rottaGiorno.aggregate({ _min: { data: true }, _max: { data: true }, _count: { _all: true } }),
    db.rottaLive.aggregate({ _max: { aggiornatoIl: true }, _count: { _all: true } }),
    db.portaleDatoGrezzo.groupBy({ by: ["fonte"], where: { fonte: { notIn: ["fatture_in_revisione", "harmony_prova"] } }, _min: { periodo: true }, _max: { periodo: true }, _count: { _all: true } }),
    db.amazonInvoice.findFirst({ where: { numero: { startsWith: "INV-" } }, orderBy: { numero: "desc" }, select: { numero: true, dataFattura: true, periodoA: true } }),
    db.portaleDatoGrezzo.findFirst({ where: { fonte: "fatture_in_revisione" }, orderBy: { periodo: "desc" }, select: { periodo: true } }),
  ]);
  const inRevisione = revisione ? await db.portaleDatoGrezzo.count({ where: { fonte: "fatture_in_revisione", periodo: revisione.periodo } }) : 0;
  return {
    stazione: { da: st._min.data, a: st._max.data, righe: st._count._all },
    driver: { da: dr._min.data, a: dr._max.data, righe: dr._count._all },
    rotte: { da: ro._min.data, a: ro._max.data, righe: ro._count._all },
    live: { ultimo: live._max.aggiornatoIl?.toISOString() ?? null, righe: live._count._all },
    settimanali: grezzi.map((g) => ({ fonte: g.fonte, da: g._min.periodo, a: g._max.periodo, righe: g._count._all })),
    fatture: { ultima: fatt?.numero ?? null, data: fatt?.dataFattura.toISOString().slice(0, 10) ?? null, finoAl: fatt?.periodoA.toISOString().slice(0, 10) ?? null, inRevisione, revisioneAl: revisione?.periodo ?? null },
  };
}
