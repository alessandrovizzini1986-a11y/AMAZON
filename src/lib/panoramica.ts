import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { oggiRoma } from "@/lib/compliance/dati";
import { datiCruscotto } from "@/lib/cruscotto";
import { LETTURE } from "@/domain/cruscotto";
import { sommaIntera } from "@/domain/inizio";
import { contoUltimiMesi } from "@/lib/conto/ultimiMesi";
import { rotteDsMese } from "@/lib/conto/perche";
import { semaforiTenuti } from "@/lib/semafori";
import { codaDecisioni } from "@/lib/coda";
import { registroCompletezza } from "@/lib/completezza";
import { fabbisognoPersone } from "@/lib/personale/fabbisogno";
import { mancanoDs } from "@/domain/personale/fabbisogno";
import { righeRecapBuste } from "@/lib/personale/archivioBuste";
import { rolExfInScadenza } from "@/lib/personale/rolExf";
import { caricoScadenze } from "@/lib/carico";
import { scadenzeMezzi } from "@/lib/flotta/scadenze";
import { rotteForecastSettimana } from "@/lib/portale-sync/server";
import { riassuntoCruscotto } from "@/lib/costoPacco/dati";
import { qualitaStazioni } from "@/lib/portale-sync/qualita";
import { METRICHE } from "@/domain/qualitaAmazon";
import { recapBuste } from "@/domain/personale/recapBuste";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { DOMINI, DOMINIO, hrefBuco, nonLettiInParole, puntiCiechi, quantiCiechi } from "@/domain/completezza";
import { STATI_FURGONI_ROTTE } from "@/domain/flotta/stati";
import { contaLivelli, meseDaRiga, type MeseConto } from "@/domain/panoramica";
import { addGiorni } from "@/domain/forecast/settimane";
import { meseSpostato } from "@/lib/mesi";

/** Cambiala se cambia la forma del risultato: la copia in cache sopravvive alle pubblicazioni. */
const VERSIONE = 14;

/** Un pezzo che non si riesce a leggere non ferma la pagina: prende il suo ripiego e finisce nell'elenco dei falliti. */
const tentaCon = (falliti: string[]) => async <T>(nome: string, p: () => Promise<T>, se: T): Promise<T> => { try { return await p(); } catch { falliti.push(nome); return se; } };
/** Risultato con qualche pezzo fallito: si mostra, ma non si tiene in cache (un errore passeggero non deve durare un'ora). */
class Incompleto extends Error { constructor(public dati: DatiPanoramica) { super("panoramica incompleta"); } }

/**
 * I numeri delle panoramiche, presi da quello che il sito calcola già (ognuno con la sua copia in cache): Cruscotto, Conto
 * economico dell'anno, semafori dei Controlli, coda delle decisioni, registro di completezza, persone per le rotte,
 * archivio buste, carico delle scadenze. Qui non si rifà nessun conto: si scelgono i numeri e si mettono in fila per mese
 * e per DS. Si tiene in cache finché non cambia `versioneDati` (al massimo un'ora): una lettura sola per tutte e quattro
 * le panoramiche.
 */
/** Un risultato incompleto si tiene qualche minuto in memoria: un pezzo che fallisce sempre non deve far rifare tutti i conti a ogni clic. */
const MINUTI_INCOMPLETO = 3;
let incompleto: { chiave: string; fino: number; dati: DatiPanoramica } | null = null;

export async function datiPanoramica(oggi = oggiRoma()): Promise<DatiPanoramica> {
  const v = await versioneDati(), chiave = `${VERSIONE}|${oggi}|${v}`;
  if (incompleto && incompleto.chiave === chiave && incompleto.fino > Date.now()) return incompleto.dati;
  try {
    const r = await unstable_cache(async () => { const x = await calcola(oggi); if (x.falliti.length || x.controlli.decisioni?.nonLette.length || x.controlli.datiNonLetti) throw new Incompleto(x); return x; }, ["panoramica", String(VERSIONE), oggi, v], { revalidate: CACHE_MAX_SECONDI, tags: ["cruscotto"] })();
    incompleto = null;
    return r;
  } catch (e) {
    if (!(e instanceof Incompleto)) throw e;
    incompleto = { chiave, fino: Date.now() + MINUTI_INCOMPLETO * 60_000, dati: e.dati };
    return e.dati;
  }
}
export type DatiPanoramica = Awaited<ReturnType<typeof calcola>>;

async function calcola(oggi: string) {
  const anno = oggi.slice(0, 4);
  const falliti: string[] = [], tenta = tentaCon(falliti);
  // gli ultimi 12 mesi, non l'anno solare: a gennaio si vedono ancora i mesi dell'anno prima (altrimenti nessun mese pieno)
  const meseA = oggi.slice(0, 7), meseDa = meseSpostato(meseA, -11);
  const [c, conti, rotteMese, sem, coda, registro, fabb, recap, rol, carico, scadenze, rvf, cpp, noleggiatori, qual, stazioniDb] = await Promise.all([
    datiCruscotto(oggi),
    tenta("conto economico", () => contoUltimiMesi(oggi), []), // la stessa lettura del Cruscotto, fatta una volta sola
    tenta("rotte fatturate", () => rotteDsMese(meseDa, meseA), new Map<string, number>()),
    tenta("Controlli", () => semaforiTenuti(), null),
    tenta("Da fare", () => codaDecisioni(oggi), null),
    tenta("Registro di completezza", () => registroCompletezza(oggi), null),
    tenta("persone che servono per le rotte", () => fabbisognoPersone(oggi), null),
    tenta("cedolini in archivio", () => righeRecapBuste(meseDa, { rilancia: true }), []),
    tenta("ROL ed ex festività", () => rolExfInScadenza(oggi), null),
    tenta("carico delle scadenze", () => caricoScadenze(oggi), null),
    tenta("scadenze dei mezzi", () => scadenzeMezzi(), []),
    tenta("rotte contro forecast", () => rotteForecastSettimana(oggi), null),
    tenta("costo per pacco", () => riassuntoCruscotto(oggi), null),
    tenta("noleggiatori", () => db.vehicle.groupBy({ by: ["leasingCompany"], where: { stato: { in: [...STATI_FURGONI_ROTTE] } }, _count: { _all: true } }), []),
    tenta("scorecard di Amazon", () => qualitaStazioni(8), null),
    // per i collegamenti alle pagine che filtrano per id della station (Mezzi, Situazione per stazione, Telematica)
    tenta("station", () => db.station.findMany({ where: { active: true }, select: { id: true, code: true } }), [] as { id: string; code: string }[]),
  ]);
  // le letture non riuscite del Cruscotto contano anche qui: i suoi numeri sono nelle panoramiche (delle novità no: qui non ci sono)
  falliti.push(...c.falliti.filter((x) => x !== LETTURE.novita && !falliti.includes(x)));

  // ── Soldi: il Conto economico dell'anno, mese per mese (Amazon, GLS) e per DS ──
  const rotteDi = (mese: string, ds?: string) => (ds ? rotteMese.get(`${ds}|${mese}`) ?? null : (() => { const r = DS_FATTURATO.map((d) => rotteMese.get(`${d}|${mese}`)).filter((x): x is number => x !== undefined); return r.length ? r.reduce((a, b) => a + b, 0) : null; })());
  const amazon: (MeseConto & { rotte: number | null })[] = conti.map((m) => ({ ...meseDaRiga(m.mese, m.amazon), rotte: rotteDi(m.mese) }));
  const gls: MeseConto[] = conti.map((m) => meseDaRiga(m.mese, m.gls));
  const perDs = Object.fromEntries(DS_FATTURATO.map((ds) => [ds, conti.map((m) => { const r = m.perStation.find((x) => x.chiave === ds); return r ? { ...meseDaRiga(m.mese, r), rotte: rotteDi(m.mese, ds) } : null; }).filter((x): x is MeseConto & { rotte: number | null } => !!x)])) as Record<string, (MeseConto & { rotte: number | null })[]>;

  // ── Persone: in forza oggi (organico HR e file dell'agenzia), persone in busta per mese, chi manca per le rotte ──
  const sicMese = recapBuste(recap, "SIC", DS_FATTURATO), stdMese = recapBuste(recap, "STD", DS_FATTURATO);
  const mesiBuste = [...new Set([...sicMese.mesi, ...stdMese.mesi])].sort();
  // solo le 7 station Amazon (DVN5, DVN6 e DLZ3 dentro le loro): i totali del recap comprendono anche GLS
  const amazonDi = (g: typeof sicMese, m: string) => (g.mesi.includes(m) ? g.stations.filter((st) => DS_FATTURATO.includes(dsAmazon(st))).reduce((a, st) => a + (g.celle[st]?.[m]?.teste ?? 0), 0) : null);
  const inBusta = mesiBuste.map((m) => ({ mese: m, sic: amazonDi(sicMese, m), std: amazonDi(stdMese, m) }));
  // chi manca: la stessa regola di Persone per le rotte (`mancanoDs`); null = station senza rotte previste, non «zero»
  if (fabb && !fabb.stdLetto && !falliti.includes(LETTURE.std)) falliti.push(LETTURE.std); // `righe` vuote: «non so», e niente cache
  const mancano = (fabb?.ds ?? []).map((d) => ({ ds: d.ds, inForza: d.inForza.sic + d.inForza.std, ...mancanoDs(d.righe), soglia: d.soglia }));
  const fine8 = addGiorni(oggi, 56);
  const settimaneCarico = (carico?.righe ?? []).map((r) => ({ settimana: r.settimana, std: r.perTipo.std, sic: r.perTipo.sic, compliance: r.perTipo.compliance, mezzi: r.perTipo.mezzi, totale: r.totale, collo: r.collo }));

  // sostitutivi che prendono il posto di un mezzo segnato in officina: solo questi entrano nei furgoni che possono uscire
  const alPosto = (f: { totale: number | null; attivi: number | null }) => (f.totale === null || f.attivi === null ? null : f.totale - f.attivi);
  // ── Mezzi: flotta per DS con la rotta massima, noleggiatori, scadenze ──
  const flotta = [...c.righe.map((r) => ({ ds: r.ds, attivi: r.flotta.attivi, alPosto: alPosto(r.flotta), sostitutivi: r.flotta.sostitutivi, officina: r.flotta.officina, disponibili: r.flotta.totale, rottaMax: r.rottaMax && !r.rottaMax.parziale ? r.rottaMax.valore : null, liberi: r.furgoniLiberi, mezziRotta: r.mezziRotta, fattRottaMezzi: r.fattRottaMezzi }))];
  const perNome = new Map<string, number>();
  for (const n of noleggiatori) { const nome = (n.leasingCompany ?? "").trim() || "Senza noleggiatore"; perNome.set(nome, (perNome.get(nome) ?? 0) + n._count._all); }
  const perNoleggiatore = [...perNome].map(([nome, mezzi]) => ({ nome, mezzi })).sort((a, b) => b.mezzi - a.mezzi);

  // ── Controlli e dati ──
  const livelli = sem ? contaLivelli(sem.s) : null;
  const perGruppo = sem ? Object.entries(sem.s.reduce<Record<string, { rosso: number; guarda: number; ok: number; nd: number }>>((a, s) => { (a[s.gruppo] ??= { rosso: 0, guarda: 0, ok: 0, nd: 0 })[s.livello] += 1; return a; }, {})).map(([gruppo, n]) => ({ gruppo, ...n })) : [];
  const ciechi = registro ? puntiCiechi(registro.righe) : null;
  const ciechiPerArea = ciechi ? ciechi.reduce<Record<string, number>>((a, r) => { const g = DOMINIO[r.dominio]?.gruppo ?? "Soldi"; a[g] = (a[g] ?? 0) + 1; return a; }, {}) : null;
  const vociCoda = coda ? [...coda.inVista, ...coda.altre] : [];
  // registro di completezza in piccolo: per ogni dato e mese, quante station ce l'hanno, quante lo aspettano e quante mancano
  const mesiRegistro = registro ? registro.mesi.slice(-6) : [];
  const matrice = registro ? DOMINI.map((dom) => {
    const righe = registro.righe.filter((r) => r.dominio === dom.id);
    return { id: dom.id, nome: dom.nome, gruppo: dom.gruppo, station: righe.length, celle: mesiRegistro.map((m) => { const n = { ok: 0, parziale: 0, atteso: 0, mancante: 0 }; for (const r of righe) { const st = r.celle[m]?.stato; if (st === "mancante") n.mancante += 1; else if (st === "ok") n.ok += 1; else if (st === "parziale" || st === "utile") n.parziale += 1; else if (st === "atteso") n.atteso += 1; } return n; }) };
  }).filter((r) => r.station > 0) : [];

  return {
    oggi, anno: Number(anno), calcolatoAlle: new Date().toISOString(), falliti,
    idStation: Object.fromEntries(DS_FATTURATO.map((ds) => [ds, stazioniDb.find((s) => s.code === ds)?.id ?? null])) as Record<string, string | null>,
    soldi: {
      amazon, gls, perDs,
      fattCorr: c.totale.fattCorr, taglioCorrMin: c.taglioCorrMin, taglioCorrMax: c.taglioCorrMax, meseCorr: c.meseCorr, mesePrec: c.mesePrec,
      fattPrecStessiGiorni: c.totale.fattPrecStessiGiorni, fattYtd: c.totale.fattYtd, finoAl: c.finoAl,
      costoPacco: cpp?.totale ? { mese: cpp.mese, costoPacco: cpp.totale.cppConsegnati, ricavoPacco: cpp.totale.ricavoPerPacco, marginePacco: cpp.totale.marginePerPacco } : null,
      costoPaccoDs: Object.fromEntries((cpp?.perDs ?? []).map((r) => [r.stazione, { mese: cpp!.mese, costoPacco: r.cppConsegnati, ricavoPacco: r.ricavoPerPacco, marginePacco: r.marginePerPacco }])) as Record<string, { mese: string | null; costoPacco: number | null; ricavoPacco: number | null; marginePacco: number | null }>,
      corrDs: Object.fromEntries(c.righe.map((r) => [r.ds, { fattCorr: r.fattCorr, fattPrecStessiGiorni: r.fattPrecStessiGiorni, taglioCorr: r.taglioCorr, fattYtd: r.fattYtd }])) as Record<string, { fattCorr: number | null; fattPrecStessiGiorni: number | null; taglioCorr: string | null; fattYtd: number }>,
    },
    rotte: rvf && rvf.totale.giorni.length ? { settimana: rvf.settimana, giorni: rvf.totale.giorni, rotte: rvf.totale.tutte.rotte, forecast: rvf.totale.tutte.forecast, pct: rvf.totale.tutte.differenzaPct, perDs: rvf.stazioni.filter((s) => s.giorni.length).map((s) => ({ ds: s.stazione, rotte: s.tutte.rotte, forecast: s.tutte.forecast, pct: s.tutte.differenzaPct, giorni: s.giorni.length, mancanti: s.mancanti.length, harmony: s.giorniHarmony.length })), forecastSettimana: rvf.forecastSettimanaIntera } : null,
    persone: {
      // in forza = SIC + STD; se uno dei due non si è letto il totale manca (null), non è la metà che c'è
      sic: c.totale.sic, std: c.totale.std, inForza: sommaIntera([c.totale.sic, c.totale.std]), perDs: c.righe.map((r) => ({ ds: r.ds, sic: r.sic, std: r.std, inForza: sommaIntera([r.sic, r.std]), persTotRotta: r.persTotRotta, fattRottaPers: r.fattRottaPers })),
      gls: c.gls.std, versioneOrganico: c.versioneOrganico, versioneStd: c.versioneStd,
      inBusta, mancano, settimaneBase: fabb?.settimaneBase ?? [],
      stdInScadenza: settimaneCarico.reduce((a, r) => a + r.std, 0), sicInScadenza: settimaneCarico.reduce((a, r) => a + r.sic, 0),
      rol: rol ? { persone: rol.totali.persone, ore: rol.totali.rol + rol.totali.exfest, valore: rol.totali.valore, scadenza: rol.scadenza } : null,
      persTotRotta: c.totale.persTotRotta, persSicRotta: c.totale.persSicRotta, persStdRotta: c.totale.persStdRotta, fattRottaPers: c.totale.fattRottaPers, mesiPersonale: c.mesiPersonale, fontiPersonale: c.fontiPersonale,
    },
    mezzi: {
      flotta, totale: { attivi: c.totale.flotta.attivi, alPosto: alPosto(c.totale.flotta), sostitutivi: c.totale.flotta.sostitutivi, officina: c.totale.flotta.officina, disponibili: c.totale.flotta.totale, liberi: c.totale.furgoniLiberi },
      gls: { ...c.gls.flotta, disponibili: c.gls.flotta.totale }, perNoleggiatore,
      scadenze: scadenze.filter((s) => s.scadenza <= fine8).map((s) => ({ tipo: s.tipo, scadenza: s.scadenza, station: s.station, passata: s.scadenza < oggi })),
      mezziRotta: c.totale.mezziRotta, fattRottaMezzi: c.totale.fattRottaMezzi, mesiMezzi: c.mesiMezzi, mesiMezziStimati: c.mesiMezziStimati,
      carbLordo: c.totale.carbLordo, carbNetto: c.totale.carbNetto, carbFinoAl: c.totale.carbFinoAl,
      settimaneRottaMax: c.rotteMax.map((w) => ({ week: w.week, settimana: w.settimana, totale: w.totale, parziale: w.parziale })),
    },
    // scorecard di Amazon: punteggio e giudizi così come li dà Amazon (il sito non li ricalcola), per station e settimana
    qualita: qual && qual.settimane.length ? {
      settimane: [...qual.settimane].sort(), qualitaFinoA: qual.qualitaFinoA, sicurezzaFinoA: qual.sicurezzaFinoA,
      // la settimana dei numeri di sintesi: l'ultima che ha la qualità E almeno un giudizio già scritto da Amazon
      settimanaGiudizi: [...qual.settimane].sort().reverse().find((w) => !!qual.qualitaFinoA && w <= qual.qualitaFinoA && qual.righe.some((r) => r.settimana === w && r.giudizio !== null)) ?? null,
      righe: qual.righe.map((r) => ({ ds: r.stazione, settimana: r.settimana, punteggio: r.punteggio, giudizio: r.giudizio, metriche: Object.fromEntries(METRICHE.map((m) => [m.id, r.metriche[m.id]?.giudizio ?? null])) as Record<string, string | null>, valori: Object.fromEntries(METRICHE.map((m) => [m.id, r.metriche[m.id]?.valore ?? null])) as Record<string, number | null> })),
    } : null,
    carico: settimaneCarico,
    controlli: {
      livelli, perGruppo, alle: sem?.alle ?? null,
      // `nonLette` non va tra i `falliti`: la foto dei furgoni e delle persone di ogni giorno non dipende dalla coda e si scatta lo stesso
      decisioni: coda ? { nonLette: coda.nonLette, senzaDato: coda.senzaDato, totale: vociCoda.length, urgenti: vociCoda.filter((x) => x.gravitaVera === "alta").length, euro: vociCoda.reduce((a, x) => a + (x.impattoEuro ?? 0), 0), prime: vociCoda.slice(0, 3).map((x) => ({ titolo: x.titolo, gravita: x.gravitaVera })) } : null,
      puntiCiechi: registro ? quantiCiechi(registro) : null, ciechiPerArea,
      // dati del registro che adesso non si leggono, in parole (null = letti tutti): le loro righe non sono nei conti qui sotto
      datiNonLetti: registro && nonLettiInParole(registro.nonLetti),
      // i punti ciechi uno per uno (dato × station), per la schermata di una station
      ciechiElenco: (ciechi ?? []).map((r) => ({ station: r.station, dato: DOMINIO[r.dominio]?.nome ?? r.dominio, gruppo: DOMINIO[r.dominio]?.gruppo ?? "Soldi", mancaDal: r.mancaDal, href: DOMINIO[r.dominio] ? hrefBuco(r.dominio, r.mancaDal) : "/caricamenti?sezione=registro" })),
      semafori: (sem?.s ?? []).map((x) => ({ id: x.id, titolo: x.titolo, gruppo: x.gruppo, livello: x.livello, casi: x.casi, href: x.href, euro: x.impattoEuro ?? null, dettaglio: x.dettaglio })),
      coda: vociCoda.slice(0, 5).map((x) => ({ titolo: x.titolo, gravita: x.gravitaVera, euro: x.impattoEuro, scadenza: x.scadenza, contesto: x.contesto })),
      mesiRegistro, matrice,
    },
  };
}
