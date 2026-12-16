import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { oggiRoma } from "@/lib/compliance/dati";
import { datiCruscotto } from "@/lib/cruscotto";
import { contoEconomico } from "@/lib/conto/dati";
import { rotteDsMese } from "@/lib/conto/perche";
import { semaforiTenuti } from "@/lib/semafori";
import { codaDecisioni } from "@/lib/coda";
import { registroCompletezza } from "@/lib/completezza";
import { fabbisognoPersone } from "@/lib/personale/fabbisogno";
import { righeRecapBuste } from "@/lib/personale/archivioBuste";
import { rolExfInScadenza } from "@/lib/personale/rolExf";
import { caricoScadenze } from "@/lib/carico";
import { scadenzeMezzi } from "@/lib/flotta/scadenze";
import { rotteForecastSettimana } from "@/lib/portale-sync/server";
import { riassuntoCruscotto } from "@/lib/costoPacco/dati";
import { qualitaStazioni } from "@/lib/portale-sync/qualita";
import { METRICHE } from "@/domain/qualitaAmazon";
import { recapBuste } from "@/domain/personale/recapBuste";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { DOMINI, DOMINIO, puntiCiechi } from "@/domain/completezza";
import { STATI_FURGONI_ROTTE } from "@/domain/flotta/stati";
import { contaLivelli, meseDaRiga, type MeseConto } from "@/domain/panoramica";
import { addGiorni } from "@/domain/forecast/settimane";

/** Cambiala se cambia la forma del risultato: la copia in cache sopravvive alle pubblicazioni. */
const VERSIONE = 5;

const tenta = async <T>(p: () => Promise<T>, se: T): Promise<T> => { try { return await p(); } catch { return se; } };

/**
 * I numeri delle panoramiche, presi da quello che il sito calcola già (ognuno con la sua copia in cache): Cruscotto, Conto
 * economico dell'anno, semafori dei Controlli, coda delle decisioni, registro di completezza, persone per le rotte,
 * archivio buste, carico delle scadenze. Qui non si rifà nessun conto: si scelgono i numeri e si mettono in fila per mese
 * e per DS. Si tiene in cache finché non cambia `versioneDati` (al massimo un'ora): una lettura sola per tutte e quattro
 * le panoramiche.
 */
export async function datiPanoramica(oggi = oggiRoma()) {
  const v = await versioneDati();
  return unstable_cache(() => calcola(oggi), ["panoramica", String(VERSIONE), oggi, v], { revalidate: CACHE_MAX_SECONDI, tags: ["cruscotto"] })();
}
export type DatiPanoramica = Awaited<ReturnType<typeof calcola>>;

async function calcola(oggi: string) {
  const anno = oggi.slice(0, 4);
  const [c, conti, rotteMese, sem, coda, registro, fabb, recap, rol, carico, scadenze, rvf, cpp, noleggiatori, qual] = await Promise.all([
    datiCruscotto(oggi),
    tenta(() => contoEconomico(`${anno}-01`, oggi.slice(0, 7)), []),
    tenta(() => rotteDsMese(`${anno}-01`, oggi.slice(0, 7)), new Map<string, number>()),
    tenta(() => semaforiTenuti(), null),
    tenta(() => codaDecisioni(oggi), null),
    tenta(() => registroCompletezza(oggi), null),
    tenta(() => fabbisognoPersone(oggi), null),
    tenta(() => righeRecapBuste(`${anno}-01`), []),
    tenta(() => rolExfInScadenza(oggi), null),
    tenta(() => caricoScadenze(oggi), null),
    tenta(() => scadenzeMezzi(), []),
    tenta(() => rotteForecastSettimana(oggi), null),
    tenta(() => riassuntoCruscotto(anno), null),
    tenta(() => db.vehicle.groupBy({ by: ["leasingCompany"], where: { stato: { in: [...STATI_FURGONI_ROTTE] } }, _count: { _all: true } }), []),
    tenta(() => qualitaStazioni(8), null),
  ]);

  // ── Soldi: il Conto economico dell'anno, mese per mese (Amazon, GLS) e per DS ──
  const rotteDi = (mese: string, ds?: string) => (ds ? rotteMese.get(`${ds}|${mese}`) ?? null : (() => { const r = DS_FATTURATO.map((d) => rotteMese.get(`${d}|${mese}`)).filter((x): x is number => x !== undefined); return r.length ? r.reduce((a, b) => a + b, 0) : null; })());
  const amazon: (MeseConto & { rotte: number | null })[] = conti.map((m) => ({ ...meseDaRiga(m.mese, m.amazon), rotte: rotteDi(m.mese) }));
  const gls: MeseConto[] = conti.map((m) => meseDaRiga(m.mese, m.gls));
  const perDs = Object.fromEntries(DS_FATTURATO.map((ds) => [ds, conti.map((m) => { const r = m.perStation.find((x) => x.chiave === ds); return r ? { ...meseDaRiga(m.mese, r), rotte: rotteDi(m.mese, ds) } : null; }).filter((x): x is MeseConto & { rotte: number | null } => !!x)])) as Record<string, (MeseConto & { rotte: number | null })[]>;

  // ── Persone: in forza oggi (organico HR e file dell'agenzia), persone in busta per mese, chi manca per le rotte ──
  const sicMese = recapBuste(recap, "SIC", DS_FATTURATO), stdMese = recapBuste(recap, "STD", DS_FATTURATO);
  const mesiBuste = [...new Set([...sicMese.mesi, ...stdMese.mesi])].sort();
  const inBusta = mesiBuste.map((m) => ({ mese: m, sic: sicMese.totali[m]?.teste ?? null, std: stdMese.totali[m]?.teste ?? null }));
  const mancano = (fabb?.ds ?? []).map((d) => {
    const peggio = [...d.righe].sort((a, b) => b.mancanoConRinnovi - a.mancanoConRinnovi)[0];
    return { ds: d.ds, inForza: d.inForza.sic + d.inForza.std, settimana: peggio?.settimana ?? null, necessari: peggio?.necessari ?? null, disponibili: peggio?.disponibili ?? null, mancano: peggio ? Math.max(0, peggio.mancanoConRinnovi) : null, allarme: d.righe.some((r) => r.allarme), rinnovi: d.righe.reduce((a, r) => Math.max(a, r.rinnoviNecessari), 0) };
  });
  const fine8 = addGiorni(oggi, 56);
  const settimaneCarico = (carico?.righe ?? []).map((r) => ({ settimana: r.settimana, std: r.perTipo.std, sic: r.perTipo.sic, compliance: r.perTipo.compliance, mezzi: r.perTipo.mezzi, totale: r.totale, collo: r.collo }));

  // ── Mezzi: flotta per DS con la rotta massima, noleggiatori, scadenze ──
  const flotta = [...c.righe.map((r) => ({ ds: r.ds, attivi: r.flotta.attivi, sostitutivi: r.flotta.sostitutivi, officina: r.flotta.officina, rottaMax: r.rottaMax?.valore ?? null, liberi: r.furgoniLiberi, mezziRotta: r.mezziRotta, fattRottaMezzi: r.fattRottaMezzi }))];
  const perNoleggiatore = noleggiatori.map((n) => ({ nome: (n.leasingCompany ?? "").trim() || "Senza noleggiatore", mezzi: n._count._all })).sort((a, b) => b.mezzi - a.mezzi);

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
    oggi, anno: Number(anno), calcolatoAlle: new Date().toISOString(),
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
      sic: c.totale.sic, std: c.totale.std, perDs: c.righe.map((r) => ({ ds: r.ds, sic: r.sic, std: r.std, persTotRotta: r.persTotRotta, fattRottaPers: r.fattRottaPers })),
      gls: c.gls.std, versioneOrganico: c.versioneOrganico, versioneStd: c.versioneStd,
      inBusta, mancano, settimaneBase: fabb?.settimaneBase ?? [],
      stdInScadenza: settimaneCarico.reduce((a, r) => a + r.std, 0), sicInScadenza: settimaneCarico.reduce((a, r) => a + r.sic, 0),
      rol: rol ? { persone: rol.totali.persone, ore: rol.totali.rol + rol.totali.exfest, valore: rol.totali.valore, scadenza: rol.scadenza } : null,
      persTotRotta: c.totale.persTotRotta, persSicRotta: c.totale.persSicRotta, persStdRotta: c.totale.persStdRotta, fattRottaPers: c.totale.fattRottaPers, mesiPersonale: c.mesiPersonale, fontiPersonale: c.fontiPersonale,
    },
    mezzi: {
      flotta, totale: { attivi: c.totale.flotta.attivi, sostitutivi: c.totale.flotta.sostitutivi, officina: c.totale.flotta.officina, liberi: c.totale.furgoniLiberi },
      gls: c.gls.flotta, perNoleggiatore,
      scadenze: scadenze.filter((s) => s.scadenza <= fine8).map((s) => ({ tipo: s.tipo, scadenza: s.scadenza, station: s.station })),
      mezziRotta: c.totale.mezziRotta, fattRottaMezzi: c.totale.fattRottaMezzi, mesiMezzi: c.mesiMezzi, daContabilita: c.mezziDaContabilita,
      carbLordo: c.totale.carbLordo, carbNetto: c.totale.carbNetto, carbFinoAl: c.totale.carbFinoAl,
      settimaneRottaMax: c.rotteMax.map((w) => ({ week: w.week, settimana: w.settimana, totale: w.totale, parziale: w.parziale })),
    },
    // scorecard di Amazon: punteggio e giudizi così come li dà Amazon (il sito non li ricalcola), per station e settimana
    qualita: qual && qual.settimane.length ? {
      settimane: [...qual.settimane].sort(), qualitaFinoA: qual.qualitaFinoA, sicurezzaFinoA: qual.sicurezzaFinoA,
      righe: qual.righe.map((r) => ({ ds: r.stazione, settimana: r.settimana, punteggio: r.punteggio, giudizio: r.giudizio, metriche: Object.fromEntries(METRICHE.map((m) => [m.id, r.metriche[m.id]?.giudizio ?? null])) as Record<string, string | null> })),
    } : null,
    carico: settimaneCarico,
    controlli: {
      livelli, perGruppo, alle: sem?.alle ?? null,
      decisioni: coda ? { totale: vociCoda.length, urgenti: vociCoda.filter((x) => x.gravitaVera === "alta").length, euro: vociCoda.reduce((a, x) => a + (x.impattoEuro ?? 0), 0), prime: vociCoda.slice(0, 3).map((x) => ({ titolo: x.titolo, gravita: x.gravitaVera })) } : null,
      puntiCiechi: ciechi ? ciechi.length : null, ciechiPerArea,
      semafori: (sem?.s ?? []).map((x) => ({ id: x.id, titolo: x.titolo, gruppo: x.gruppo, livello: x.livello, casi: x.casi, href: x.href, euro: x.impattoEuro ?? null, dettaglio: x.dettaglio })),
      coda: vociCoda.slice(0, 5).map((x) => ({ titolo: x.titolo, gravita: x.gravitaVera, euro: x.impattoEuro, scadenza: x.scadenza, contesto: x.contesto })),
      mesiRegistro, matrice,
    },
  };
}
