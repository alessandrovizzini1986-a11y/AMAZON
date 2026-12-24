import "server-only";
import { db } from "@/lib/db";
import { DAL_GIRO } from "@/domain/fatture/allinea";
import type { SessionUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { bloccato, puoAprire } from "@/components/navModel";
import { festiviAnno } from "@/domain/costi/festivi";
import { bustaStimata } from "@/domain/gls/costo";
import { mesePresenzeDalNome, PAGINE_PRESENZE_GLS } from "@/domain/gls/ultimiFile";
import { foglioMeta, LAVORO, statoInvii, verificaGlsFatta, zucchettiGlsFatto } from "@/domain/percorsi/lavori";
import { meseDelleVerifiche, percorsoConsuntivo, percorsoCostiFineMese, percorsoFatture, percorsoGls, percorsoMetaMese, percorsoPresenze, percorsoTelepass, type Percorso } from "@/domain/percorsi/percorso";
import { statoOreSalvate } from "@/domain/presenze/oreSalvate";
import { metaMeseAperta } from "@/domain/presenze/scadenzeOperations";
import { verificheSalvate, type VerificaSalvata } from "@/domain/presenze/verificheSalvate";
import { statoElaborazione } from "@/domain/telepass/elaborazione";
import { STATION_ORDINE } from "@/lib/costi/stimaPersonale";
import { elencoFileCondivisi } from "@/lib/fileCondivisiServer";
import { puoCaricareGls } from "@/lib/gls/accesso";
import { giorniSenzaMandato } from "@/lib/gls/file";
import { inviiPerMese, lavoriGlsDaQuando, righeLavoro } from "@/lib/lavori";
import { meseSpostato } from "@/lib/mesi";

const oggiRoma = (ora = new Date()) => ora.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const iso = (d: Date) => d.toISOString().slice(0, 10);
const mesePrec = (m: string) => meseSpostato(m, -1), meseSucc = (m: string) => meseSpostato(m, 1);
const etaMesi = (mese: string, oggi: string) => { const [a, m] = mese.split("-").map(Number); const [ao, mo] = oggi.split("-").map(Number); return (ao - a) * 12 + (mo - m); };
/** un elenco di testi scritto nei dettagli di una riga di registro; undefined se non c'è */
const testi = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : undefined);
const giorniFa = (n: number) => new Date(Date.now() - n * 864e5);
/** Una lettura che non riesce dà `d` (niente percorso): in Da fare non è mai un lavoro «fatto». */
const sicuro = async <T,>(f: () => Promise<T>, d: T): Promise<T> => { try { return await f(); } catch { return d; } };

/** Costi: chiusura del mese scorso e consuntivo del mese prima (l'ADIT arriva ~5 settimane dopo). */
export async function percorsiCosti(oggi = oggiRoma()): Promise<Percorso[]> {
  const M = mesePrec(oggi.slice(0, 7)), C = mesePrec(M);
  return sicuro(async () => {
    const [anag, aditPrec, mog, std, sic, aditC, oreC, payC, ric] = await Promise.all([
      db.anagraficaCDL.findFirst({ orderBy: { meseVersione: "desc" }, select: { meseVersione: true } }),
      db.aditRiga.count({ where: { meseFattura: mesePrec(M) } }),
      db.mogContratto.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }),
      db.stimaCosti.count({ where: { mese: M, popolazione: "STD" } }),
      db.stimaCosti.count({ where: { mese: M, popolazione: "SIC" } }),
      db.aditRiga.count({ where: { meseFattura: C } }),
      db.adeccoOreGiorno.findFirst({ where: { mese: C }, select: { mese: true } }),
      db.payrollRiga.count({ where: { mesePaga: meseSucc(C) } }),
      db.riconciliazione.groupBy({ by: ["popolazione"], where: { mese: C } }),
    ]);
    return [
      percorsoCostiFineMese({ mese: M, oggi, anagraficaEtaMesi: anag ? etaMesi(anag.meseVersione, oggi) : null, aditMesePrec: aditPrec > 0, mogVersione: mog?.versione ?? null, stimaStd: std > 0, stimaSic: sic > 0 }),
      percorsoConsuntivo({ mese: C, aditMese: aditC > 0, reportOre: !!oreC, payrollMeseSucc: payC > 0, ricStd: ric.some((r) => r.popolazione === "STD"), ricSic: ric.some((r) => r.popolazione === "SIC") }),
    ];
  }, []);
}

/** Fatture: il giro della settimana (ultimi 7 giorni) e quante arrivate dal giro aspettano di essere prese per il proprio file. */
export async function percorsoFattureSettimana(): Promise<Percorso | null> {
  return sicuro(async () => {
    const [importate, ultima, inAttesa] = await Promise.all([
      db.amazonInvoice.count({ where: { fonte: "PDF", createdAt: { gte: giorniFa(7) } } }),
      db.amazonInvoice.aggregate({ _max: { dataFattura: true } }),
      db.amazonInvoice.count({ where: DAL_GIRO }),
    ]);
    return percorsoFatture({ importateSettimana: importate, ultima: ultima._max.dataFattura ? iso(ultima._max.dataFattura) : null, inAttesa });
  }, null);
}

/** Le verifiche del tracking salvate per un mese: ogni «Fai la verifica» salvata lascia una riga nel registro, con il mese, le station controllate e fino a che giorno. */
async function verificheDelMese(mese: string): Promise<VerificaSalvata[]> {
  const righe = await db.auditLog.findMany({ where: { entity: "PresenzeRichiesta", action: "presenze.verifica", createdAt: { gte: new Date(`${mese}-01T00:00:00Z`) }, meta: { path: ["mese"], equals: mese } }, orderBy: { createdAt: "desc" }, take: 500, select: { meta: true, createdAt: true } });
  return righe.map((v) => {
    const x = (v.meta ?? {}) as { stations?: unknown; intere?: unknown; finoA?: unknown };
    return { salvataIl: oggiRoma(v.createdAt), stations: testi(x.stations) ?? [], intere: testi(x.intere), finoA: typeof x.finoA === "string" ? x.finoA : null };
  });
}

/**
 * Presenze: file e verifica del mese da chiudere (il mese scorso finché il suo Fine mese non è salvato, poi quello in corso),
 * ore e controllo con Zucchetti del mese scorso.
 * Solo schede e conteggi: i file non si aprono.
 */
export async function percorsoPresenzeOra(oggi = oggiRoma()): Promise<Percorso | null> {
  return sicuro(async () => {
    const meseInCorso = oggi.slice(0, 7), M = mesePrec(meseInCorso), [a, m] = M.split("-").map(Number);
    const [fm, ore, invii] = await Promise.all([
      db.presenzeRun.count({ where: { tipo: "FINE_MESE", periodoDa: { lte: new Date(Date.UTC(a, m - 1, 28)) }, periodoA: { gte: new Date(Date.UTC(a, m - 1, 1)) } } }),
      db.trackingPersonaMese.groupBy({ by: ["station", "gruppo"], where: { mese: M } }),
      // le due spunte sono facoltative: se non si leggono i loro passi non ci sono, e il resto si vede lo stesso
      inviiPerMese(M).then((x) => x[M] ?? statoInvii([])).catch(() => undefined),
    ]);
    const oreSalvate = statoOreSalvate(ore, STATION_ORDINE), zucchettiSalvato = fm > 0;
    const mese = meseDelleVerifiche({ oreSalvate, zucchettiSalvato, meseScorso: M, meseInCorso });
    const [file, salvate, richieste] = await Promise.all([
      db.presenzeFileCondiviso.findMany({ where: { kind: "TRACKING", mesi: { has: mese }, completo: true, eliminatoIl: null, scadeIl: { gt: new Date() } }, select: { station: true, tipo: true } }),
      verificheDelMese(mese),
      // anche quelle del mese scorso: chiuso il Fine mese, chi non ha ancora risposto si deve vedere lo stesso
      db.presenzeRichiesta.groupBy({ by: ["mese"], where: { mese: { in: [...new Set([M, mese])] }, stato: { in: ["DA_FARE", "RICHIESTA"] } }, _count: { _all: true } }),
    ]);
    return percorsoPresenze({
      mese, stations: STATION_ORDINE, file, verifiche: verificheSalvate(salvate, mese, oggi), richiesteAperte: richieste.map((r) => ({ mese: r.mese, n: r._count._all })),
      meseFine: M, oreSalvate, zucchettiSalvato, invii,
    });
  }, null);
}

/** Telepass e carburante: mese scorso. */
export async function percorsoTelepassOra(oggi = oggiRoma()): Promise<Percorso | null> {
  return sicuro(async () => {
    const M = mesePrec(oggi.slice(0, 7)), [a, m] = M.split("-").map(Number);
    const [anag, tp, q8] = await Promise.all([
      db.anagraficaImport.groupBy({ by: ["tipo"], _max: { eseguitoIl: true } }),
      db.telepassRun.findFirst({ where: { anno: a, mese: m }, orderBy: { eseguitoIl: "desc" }, select: { eseguitoIl: true, nonMappati: true, ricondotti: true } }),
      db.q8Run.findFirst({ where: { anno: a, mese: m }, orderBy: { eseguitoIl: "desc" }, select: { eseguitoIl: true, nonCensite: true, perIdentificativo: true } }),
    ]);
    const di = (tipo: string) => { const d = anag.find((x) => x.tipo === tipo)?._max.eseguitoIl; return d ? oggiRoma(d) : null; };
    const elaborato = (d: Date | null | undefined) => statoElaborazione(d ? { il: d.toISOString() } : "DA_FARE", a, m);
    return percorsoTelepass({ mese: M, oggi, anagrafiche: { telepass: di("TELEPASS"), fuelcard: di("FUELCARD") }, telepass: elaborato(tp?.eseguitoIl), q8: elaborato(q8?.eseguitoIl), anomalie: { telepass: tp ? tp.nonMappati + tp.ricondotti : 0, q8: q8 ? q8.nonCensite + q8.perIdentificativo : 0 } });
  }, null);
}

/**
 * Il mese di GLS appena chiuso, solo con i passi delle pagine che questa persona apre. Undefined = non è un lavoro suo (o non
 * c'è ancora niente da dire); null = la lettura non è riuscita. Poche letture e piccole: la fascia sta su tutte le pagine di GLS.
 */
export async function percorsoGlsOra(user: SessionUser, oggi = oggiRoma()): Promise<Percorso | null | undefined> {
  const presenze = can(user, "presenze.run") && puoAprire(user, "/presenze/gls"), costi = can(user, "costi.run") && puoAprire(user, "/costi/gls");
  // il mandato si carica in File GLS (chi segue quella pagina) o, per gli altri, in Mandati GLS
  const mandato = (await puoCaricareGls(user)) && !bloccato("/gls/file", user.nascosti ?? []) ? "file" : costi && puoAprire(user, "/costi/gls/mandati") ? "mandati" : null;
  if (!presenze && !costi && !mandato) return undefined;
  return sicuro(async () => {
    const mese = mesePrec(oggi.slice(0, 7));
    const [zucchetti, verifiche, daQuando, mancano, salvati, payroll] = await Promise.all([
      presenze ? righeLavoro(LAVORO.zucchettiGls, mese, 1) : [],
      presenze ? righeLavoro(LAVORO.verificaGls, mese) : [],
      presenze ? lavoriGlsDaQuando() : null,
      mandato ? giorniSenzaMandato(mese, oggi) : null,
      costi ? db.stimaCosti.findFirst({ where: { mese, popolazione: "GLS" }, orderBy: { creataIl: "desc" }, select: { creataIl: true, versioneAnagrafica: true } }) : null,
      costi ? db.payrollGlsRiga.findFirst({ where: { mesePaga: mese }, select: { id: true } }) : null,
    ]);
    return percorsoGls({
      mese,
      zucchetti: daQuando && zucchettiGlsFatto({ mese, zucchetti, verifiche, daQuando: daQuando.zucchetti }),
      verifica: daQuando && verificaGlsFatta({ mese, verifiche, daQuando: daQuando.verifica, festivi: festiviAnno(Number(mese.slice(0, 4))) }),
      mandato: mandato && mancano ? { mancano, href: mandato === "file" ? `/gls/file?mese=${mese}#manca` : "/costi/gls/mandati#carica" } : null,
      costi: costi ? { il: salvati ? oggiRoma(salvati.creataIl) : null, bustaStimata: bustaStimata(salvati?.versioneAnagrafica) } : null,
      // il payroll si carica in Consuntivo, che salva insieme Amazon e GLS; chi non lo apre lo trascina in Costi GLS
      payroll: costi ? { fatto: !!payroll, href: puoAprire(user, "/costi/consuntivo") ? "/costi/consuntivo#carica" : `/costi/gls?mese=${mese}` } : null,
    }) ?? undefined;
  }, null);
}

/** La stima di metà mese, solo per chi apre quella pagina. Undefined = non è un lavoro suo, non è il momento, o è già fatta: fuori da quei giorni non si legge niente. Null = la lettura non è riuscita. */
export async function percorsoMetaMeseOra(user: SessionUser, oggi = oggiRoma()): Promise<Percorso | null | undefined> {
  if (!can(user, "costi.run") || !puoAprire(user, "/costi/meta-mese")) return undefined;
  const quando = metaMeseAperta(oggi);
  if (!quando) return undefined;
  return sicuro(async () => {
    const { mese, finoA } = quando;
    const [fogli, salvate, file] = await Promise.all([
      righeLavoro(LAVORO.metaMese, mese),
      verificheDelMese(mese),
      // solo i nomi, e solo i file che questa persona può aprire (sono riservati): gli stessi che la pagina riprende da sola
      elencoFileCondivisi(PAGINE_PRESENZE_GLS),
    ]);
    // il più recente con quel mese nel nome, o con nessun mese: di questi il mese lo legge la pagina dal contenuto
    const ultimo = (m: string | null) => { const f = file.find((x) => x.caricatoIl >= `${mese}-01` && mesePresenzeDalNome(x.nome) === m); return f ? oggiRoma(new Date(f.caricatoIl)) : null; };
    return percorsoMetaMese({ ...quando, stations: STATION_ORDINE, verifiche: verificheSalvate(salvate, mese, oggi, finoA), presenzeGls: ultimo(mese), presenzeSenzaMese: ultimo(null), fogli: fogli.map(foglioMeta) }) ?? undefined;
  }, null);
}
