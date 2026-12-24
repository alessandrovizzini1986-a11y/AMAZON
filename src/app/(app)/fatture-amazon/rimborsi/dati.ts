import { ricaviPerDsMese } from "@/lib/fatture/ricaviMese";
import "server-only";
import { db } from "@/lib/db";
import { DS_FATTURATO, codiciDs, dsAmazon } from "@/domain/fatture/fatturato";
import { carburanteSettimane, classificaRighe, costoParcheggio, fatturaStornata, nuoviStd, recapVoce, totaliRun, voceRimborso, VOCI_RIMBORSO, type RecapVoce, type VoceRimborso } from "@/domain/fatture/rimborsi";
import { parametriAlla } from "@/domain/costi/parametri";
import { type Rifornimento } from "@/domain/fatture/carburanteKm";
import { spesaCarburanteMese } from "@/domain/fatture/spesaCarburante";
import { costoDaElaborazioni } from "@/domain/telepass/costoStation";
import type { Elaborazione } from "@/domain/telepass/elaborazione";
import type { NonLette } from "./sintesi";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const meseSucc = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 12 ? `${a + 1}-01` : `${a}-${String(b + 1).padStart(2, "0")}`; };

/**
 * Tutti i conti della pagina Rimborsi per l'anno del mese scelto (e l'anno prima).
 * Li usano la pagina e l'Excel (che li chiede al clic): una sola regola, gli stessi numeri.
 * `solo` = station dell'utente che vede solo la propria, altrimenti null.
 */
export async function caricaRimborsi(solo: string | null, mese: string) {
  const dsList = solo ? [solo] : DS_FATTURATO;
  const anno = Number(mese.slice(0, 4));
  const da = new Date(`${anno - 1}-01-01T00:00:00Z`), a = new Date(`${anno + 1}-01-01T00:00:00Z`);
  const filtroDs = solo ? { ds: { in: codiciDs(solo) } } : {};
  // null (undefined per i contratti) = lettura non riuscita: la pagina non deve leggerci uno zero (vedi nonLette)
  const [lineeL, tpL, q8L, parL, mogV, consL, q8gL, fatt] = await Promise.all([
    db.amazonInvoiceLine.findMany({
      where: { data: { gte: da, lt: a }, ...filtroDs, OR: [{ descrizione: { contains: "archegg", mode: "insensitive" } }, { descrizione: { contains: "edagg", mode: "insensitive" } }, { descrizione: { startsWith: "Fuel", mode: "insensitive" } }, { descrizione: { startsWith: "Modifiche - Carburante" } }, { descrizione: { startsWith: "Training" } }, { descrizione: { startsWith: "OTR Services" } }, { descrizione: { startsWith: "Credit Note for", mode: "insensitive" } }] },
      select: { ds: true, data: true, week: true, descrizione: true, quantita: true, avere: true, invoice: { select: { numero: true } } },
    }).catch(() => null),
    db.telepassRun.findMany({ where: { anno: { in: [anno - 1, anno] } }, orderBy: { eseguitoIl: "asc" }, select: { anno: true, mese: true, totaliJson: true, nomeFile: true, eseguitoIl: true } }).catch(() => null),
    db.q8Run.findMany({ where: { anno: { in: [anno - 1, anno] } }, orderBy: { eseguitoIl: "asc" }, select: { anno: true, mese: true, totaliJson: true, nomeFile: true } }).catch(() => null),
    db.parametro.findMany({ where: { OR: [{ chiave: { startsWith: "PARCHEGGIO_" } }, { chiave: "TRAINING_EURO" }] } }).catch(() => null),
    db.mogContratto.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }).catch(() => undefined),
    db.costoConsuntivo.findMany({ where: { anno: { in: [anno - 1, anno] } } }).catch(() => null),
    // rifornimenti Q8 per giorno: il costo carburante si confronta fino all'ultimo giorno fatturato
    db.q8Transazione.groupBy({ by: ["station", "giorno"], where: { giorno: { gte: `${anno - 1}-01-01`, lt: `${anno + 1}-01-01` } }, _sum: { importoNoIva: true } }).catch(() => null),
    // fatturato per DS e mese, con la regola del Conto economico (src/lib/conto/dati.ts): serve solo alle percentuali
    ricaviPerDsMese([anno - 1, anno]).catch(() => null),
  ]);
  const linee = lineeL ?? [], tp = tpL ?? [], q8 = q8L ?? [], par = parL ?? [], cons = consL ?? [], q8g = q8gL ?? [];
  /** Fatturato Amazon (AVERE) per mese AAAA-MM e DS: base delle percentuali «del fatturato». */
  const fatturato: Record<string, Record<string, number>> = {};
  // stessa funzione dei ricavi del Conto economico; solo i mesi fatturati fino alla fine (src/lib/fatture/ricaviMese.ts)
  for (const k of fatt?.completi ?? []) {
    const [m, ds] = k.split("|");
    if (!dsList.includes(ds)) continue;
    (fatturato[m] ??= {})[ds] = fatt!.valori[k];
  }
  const rifornimenti: Rifornimento[] = q8g.filter((x) => x.station).map((x) => ({ ds: x.station!, giorno: x.giorno, litri: 0, euro: x._sum.importoNoIva ?? 0 }));
  // voce delle fatture stornate dalle note credito
  const rif = [...new Set(linee.map((l) => fatturaStornata(l.descrizione)).filter((x): x is string => !!x))];
  // le due letture non dipendono una dall'altra: insieme
  const [mogRigheL, righeRifL] = await Promise.all([
    mogV ? db.mogContratto.findMany({ where: { versione: mogV.versione }, select: { station: true, dataInizio: true } }).catch(() => null) : [],
    rif.length ? db.amazonInvoiceLine.findMany({ where: { invoice: { numero: { in: rif } } }, select: { descrizione: true, invoice: { select: { numero: true } } } }).catch(() => null) : [],
  ]);
  const mogRighe = mogRigheL ?? [], righeRif = righeRifL ?? [];
  const mog = mogRighe.map((c) => ({ station: c.station, dataInizio: c.dataInizio ? iso(c.dataInizio) : null }));
  const voceFattura = new Map<string, VoceRimborso>();
  for (const r of righeRif) { const v = voceRimborso(r.descrizione); if (v && !voceFattura.has(r.invoice.numero)) voceFattura.set(r.invoice.numero, v); }
  const righe = classificaRighe(linee.map((l) => ({ numero: l.invoice.numero, ds: l.ds, data: iso(l.data), descrizione: l.descrizione, quantita: l.quantita, avere: Number(l.avere), week: l.week })), voceFattura);
  // costi da contabilità (es. consuntivo 2025): se ci sono per mese e voce, valgono loro
  const consuntivo = new Map<string, number>();
  for (const c of cons) { const k = `${c.anno}-${String(c.mese).padStart(2, "0")}|${c.voce}|${c.ds}`; consuntivo.set(k, (consuntivo.get(k) ?? 0) + Number(c.importo)); }
  const haCons = (m: string, v: VoceRimborso) => cons.some((c) => `${c.anno}-${String(c.mese).padStart(2, "0")}` === m && c.voce === v);
  const consRighe = cons.map((c) => ({ mese: `${c.anno}-${String(c.mese).padStart(2, "0")}`, voce: c.voce, ds: c.ds, importo: Number(c.importo) }));
  const righeFattura = righe.map((x) => ({ ds: x.ds, data: x.data, classe: "", descrizione: x.descrizione, quantita: x.quantita, avere: x.avere }));
  const daCons = (m: string, v: VoceRimborso) => (ds: string) => Math.round((consuntivo.get(`${m}|${v}|${ds}`) ?? 0) * 100) / 100;

  const parametri = par.map((p) => ({ chiave: p.chiave, validaDal: iso(p.validaDal), valore: Number(p.valore) }));
  const ultimo = <T extends { anno: number; mese: number }>(runs: T[], m: string) => [...runs].reverse().find((r) => r.anno === Number(m.slice(0, 4)) && r.mese === Number(m.slice(5, 7))) ?? null;
  const mesiDi = (y: number) => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`);
  // pedaggi: totali di ogni elaborazione (dello stesso mese vale l'ultima) e, per i mesi di un anno, le elaborazioni fino a quell'anno,
  // le stesse del Conto economico: lì si vede se una station non ha dispositivi (zero vero) o se manca
  const totaliTp = new Map(tp.map((r) => [`${r.anno}-${String(r.mese).padStart(2, "0")}`, totaliRun(r.totaliJson, dsList)]));
  const tpFinoA = (y: string) => new Map([...totaliTp].filter(([k]) => k.slice(0, 4) <= y));
  const recapMese = (m: string): RecapVoce[] => {
    const t = ultimo(tp, m), f = ultimo(q8, m), elaborazioni = tpFinoA(m.slice(0, 4));
    const nuovi = nuoviStd(mog, m);
    const euroTraining = parametriAlla(parametri, `${m}-01`).TRAINING_EURO ?? 80;
    return VOCI_RIMBORSO.map((v) => {
      if (v !== "TRAINING" && v !== "CARBURANTE" && haCons(m, v)) return recapVoce(v, m, righe, daCons(m, v), "costo da consuntivo contabile (mese di registrazione: i pedaggi sono di solito del mese prima)", dsList);
      if (v === "PARCHEGGI") return recapVoce(v, m, righe, (ds) => costoParcheggio(parametri, ds, m), "costo da Parametri (PARCHEGGIO_<DS>, pro-rata ai giorni)", dsList);
      if (v === "PEDAGGI") return recapVoce(v, m, righe, (ds) => costoDaElaborazioni(elaborazioni, m, ds, "Telepass").valore, t ? `Telepass: ${t.nomeFile}` : "Telepass del mese non elaborato", dsList, true);
      if (v === "CARBURANTE") {
        // regola unica della spesa di carburante (anche in Conto economico): src/domain/fatture/spesaCarburante.ts
        const s = spesaCarburanteMese({ mese: m, dsList, consuntivo: consRighe, rifornimenti, righeFattura, run: f });
        return recapVoce(v, m, righe, (ds) => s.perDs[ds] ?? null, s.nota, dsList);
      }
      return recapVoce(v, m, righe, (ds) => (mog.length ? (nuovi[ds] ?? 0) * euroTraining : null), mog.length ? `atteso = nuovi STD del mese (inizio contratto nel file MOG ${mogV!.versione.split("-").reverse().join("/")}) × ${euroTraining} €; i nuovi SIC non sono contati` : "file MOG non caricato", dsList);
    });
  };
  /** Per ogni voce di un mese, cosa non si è riusciti a leggere: lì i numeri sarebbero sbagliati e non si risponde. */
  const nonLetteDi = (m: string): NonLette => {
    const nonLette: NonLette = {};
    const segna = (manca: boolean, cosa: string, voci: readonly VoceRimborso[]) => { if (manca) for (const v of voci) nonLette[v] ??= cosa; };
    segna(!lineeL || !righeRifL, "le fatture Amazon", VOCI_RIMBORSO);
    segna(!consL, "i costi della contabilità", ["PARCHEGGI", "PEDAGGI", "CARBURANTE"]);
    segna(!parL, "i parametri dei costi", haCons(m, "PARCHEGGI") ? ["TRAINING"] : ["PARCHEGGI", "TRAINING"]);
    segna(!tpL && !haCons(m, "PEDAGGI"), "le elaborazioni del Telepass", ["PEDAGGI"]);
    segna((!q8gL || (!q8L && !rifornimenti.some((x) => x.giorno.startsWith(m)))) && !haCons(m, "CARBURANTE"), "la spesa Q8", ["CARBURANTE"]);
    segna(mogV === undefined || !mogRigheL, "il file dei contratti", ["TRAINING"]);
    return nonLette;
  };
  const tpMese = ultimo(tp, mese), telepass: Elaborazione = !tpL ? "NON_LETTA" : tpMese ? { il: tpMese.eseguitoIl.toISOString() } : "DA_FARE";
  const oggiM = meseSucc(new Date().toISOString().slice(0, 7));
  const tutti = mesiDi(anno).filter((m) => m <= oggiM).map((m) => ({ mese: m, recap: recapMese(m), nonLette: nonLetteDi(m) }));
  const tuttiPrec = mesiDi(anno - 1).map((m) => ({ mese: m, recap: recapMese(m) }));
  const ultimi = (y: number) => mesiDi(y).map((m) => ultimo(q8, m)?.totaliJson).filter(Boolean);
  const settimane = carburanteSettimane(righe.filter((r) => r.data.startsWith(String(anno))), ultimi(anno), dsList);
  const qui = tutti.find((x) => x.mese === mese)?.recap ?? recapMese(mese);
  return { anno, nonLette: nonLetteDi(mese), telepass, versioneContratti: mogV?.versione ?? null, dsList, tutti, tuttiPrec, settimane, qui, fatturato, righeAnno: righe.filter((r) => r.data.startsWith(String(anno))) };
}
