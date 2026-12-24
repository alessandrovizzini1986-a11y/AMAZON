import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { avvisi, calcolaPeak, stressTest, verifica } from "@/lib/incentivi-peak";
import { inizioSettimana } from "@/lib/incentivi-peak/calcolo";
import { datiIncentivi, STAGIONE } from "@/lib/incentivi/dati";
import { correzioniRicavi, perchePerDs, kpi, nonPagatiPerPeriodo, previsione, recapPerDs, righeVista, valoreCambioLivello } from "@/domain/incentivi/vista";

/**
 * Incentivi Peak calcolati dal sito: dati (src/lib/incentivi/dati.ts) → calcolo e verifica della libreria del kit → vista
 * (stato dei ricorsi, numeri in testa, previsione, stress test, avvisi). In cache finché non cambia `versioneDati`
 * (fatture, forecast, giro e ogni azione registrata, comprese CR, correzioni e ricorsi), al massimo un'ora.
 */
async function calcola(oggi: string) {
  const [d, stati] = await Promise.all([
    datiIncentivi(),
    db.incentivoVerificaStato.findMany({ where: { stagioneId: STAGIONE } }),
  ]);
  const p = d.parametri;
  const calcolo = calcolaPeak(d.rotte, p, d.cr);
  const ver = verifica(calcolo, d.fatture, p, { oggi, settimaneProvvisorie: d.settimaneProvvisorie });
  const righe = righeVista(ver, stati.map((s) => ({ ...s, importoContestato: s.importoContestato === null ? null : Number(s.importoContestato), importoRecuperato: s.importoRecuperato === null ? null : Number(s.importoRecuperato) })), oggi);
  const decise = new Set(righe.filter((r) => r.stato && r.stato !== "aperta").map((r) => `${r.settimana}|${r.ds}`));
  // fatturato di ogni DS (DS della fattura) nelle settimane già pagate, senza gli incentivi: base delle percentuali del recap
  const pagate = righe.filter((r) => r.pagato !== null).map((r) => r.inizio).sort();
  const fattDs = pagate.length ? await db.$queryRaw<{ ds: string; avere: number }[]>`
    select coalesce(i."dsFattura", l.ds) as ds, sum(l.avere)::float as avere from "AmazonInvoiceLine" l join "AmazonInvoice" i on i.id = l."invoiceId"
    where l.data between ${new Date(`${pagate[0]}T00:00:00Z`)} and ${new Date(`${pagate.at(-1)}T00:00:00Z`)} + interval '6 day'
      and not (l.descrizione = any(${p.descrizioniFatturaIncentivo})) group by 1`.catch(() => []) : [];
  const scadute = new Set(righe.filter((r) => r.scaduto).map((r) => `${r.settimana}|${r.ds}`));
  const futuro = [...new Set(righe.filter((r) => r.pagato === null).map((r) => r.inizio))];
  const settimanaOggi = inizioSettimana(oggi);
  const livelli = calcolo
    .filter((c) => c.inizio >= settimanaOggi && c.baseline !== null && (((c.rottePerLivelloSu ?? 99) <= 10) || ((c.rottePerLivelloGiu ?? 99) <= 10)))
    .map((c) => ({ settimana: c.settimana, inizio: c.inizio, chiave: c.chiave, fonte: c.fonte, livello: c.livello, su: c.rottePerLivelloSu, giu: c.rottePerLivelloGiu,
      valoreSu: valoreCambioLivello(c, p, "su"), valoreGiu: valoreCambioLivello(c, p, "giu") }));
  return {
    oggi, parametri: p, regoleDalDb: d.regoleDalDb, consuntivoFinoA: d.consuntivoFinoA, fonti: d.fonti,
    nonRiconosciute: d.nonRiconosciute, scartate: d.scartate, datiMancanti: d.datiMancanti, settimaneProvvisorie: d.settimaneProvvisorie,
    crInseriti: d.cr.length,
    righe, kpi: kpi(righe, oggi), calcolo,
    // niente avvisi per le settimane già decise o con il ricorso scaduto (stanno nella tabella); testo senza «null rotte»
    avvisi: avvisi(ver, calcolo, oggi)
      .filter((a) => !decise.has(`${a.settimana}|${a.ds}`) && !scadute.has(`${a.settimana}|${a.ds}`))
      .map((a) => ({ ...a, testo: a.testo.replace(/conta circa null rotte in piu' del registro fatture/, "ha pagato più del calcolo: forse mancano rotte nelle fatture settimanali") })),
    recapDs: recapPerDs(righe), perche: perchePerDs(calcolo, p),
    fattureIncentivo: d.fatture.map((f) => ({ numero: f.numero, ds: f.ds, settimana: f.dataPeriodo, importo: f.importoNetto })), fatturatoDs: Object.fromEntries(fattDs.map((f) => [f.ds, Math.round(f.avere)])), periodoPagato: pagate.length ? { da: pagate[0], a: pagate.at(-1)! } : null,
    correzioni: correzioniRicavi(calcolo, d.rotte, p, d.cr, righe), ultimoFatturato: d.ultimoPerDs,
    livelli, previsione: previsione(d.rotte, p, d.cr, futuro), nonPagati: nonPagatiPerPeriodo(calcolo, d.rotte, p, d.cr, futuro),
    stress: stressTest(d.rotte, p, d.cr), stressStima: stressTest(d.rotte, p, d.cr, (r) => r.fonte !== "fattura"),
  };
}

/** Cambiala quando cambia la forma del risultato: la cache dei dati sopravvive alle pubblicazioni. */
const VERSIONE_CALCOLO = "5";

export type IncentiviPeak = Awaited<ReturnType<typeof calcola>>;

export async function incentiviPeak(oggi: string): Promise<IncentiviPeak> {
  const v = await versioneDati();
  return unstable_cache(() => calcola(oggi), ["incentivi-peak", VERSIONE_CALCOLO, oggi, v], { revalidate: CACHE_MAX_SECONDI, tags: ["incentivi"] })();
}

/** Input dell'Excel con le formule vive (stessi dati della pagina, non in cache: il file si genera a richiesta). */
export async function inputExcel(oggi: string, generatoDa: string) {
  const d = await datiIncentivi();
  const ora = new Date().toLocaleString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).replace(",", "");
  return {
    parametri: d.parametri, rotte: d.rotte, cr: d.cr, fatture: d.fatture, settimaneProvvisorie: d.settimaneProvvisorie,
    stress: stressTest(d.rotte, d.parametri, d.cr), perche: perchePerDs(calcolaPeak(d.rotte, d.parametri, d.cr), d.parametri), datiMancanti: d.datiMancanti, generatoIl: ora, generatoDa, oggi,
    tracciabilita: [
      { dato: "Rotte consuntive", fonte: `fatture settimanali Amazon del sito (righe per giorno, DS della fattura), fino al ${d.consuntivoFinoA ?? "—"} per tutte le DS`, trasformazione: "servizi idonei → ND/SD, note di credito sommate", puntoDebole: "fatture in revisione o riemesse: il calcolo è giusto solo sulla versione definitiva" },
      { dato: "Rotte non ancora fatturate", fonte: "Harmony (rotte pagate), poi rotte del giro delle 14", trasformazione: "per tipo di servizio; giro contato come lo paga Amazon", puntoDebole: "Harmony solo per le station caricate; giro senza le rotte sotto 10 pacchi" },
      { dato: "Rotte future", fonte: "forecast PROF next/same in uso (stessa regola della pagina Rotte previste)", trasformazione: "per linea; station fuori perimetro scartate", puntoDebole: "errore di volume del forecast: ±10% di rotte muove l'incentivo di circa −30%/+50%" },
      { dato: "CR giornaliera", fonte: d.cr.length ? "inserita a mano nel sito" : "nessuna", trasformazione: "100% dove manca", puntoDebole: "non verificata: un giorno sotto 100% costa il P1 del giorno e metà P2" },
      { dato: "Pagato", fonte: "righe «Incentivo stagionale» delle fatture", trasformazione: "somma per domenica × DS", puntoDebole: "P1 e P2 non distinguibili; data di emissione solo dalle fatture lette dal PDF" },
    ],
  };
}
