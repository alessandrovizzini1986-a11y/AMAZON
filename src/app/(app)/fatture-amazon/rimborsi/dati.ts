import "server-only";
import { db } from "@/lib/db";
import { DS_FATTURATO, codiciDs } from "@/domain/fatture/fatturato";
import { carburanteSettimane, classificaRighe, costoParcheggio, fatturaStornata, nuoviStd, recapVoce, totaliRun, voceRimborso, VOCI_RIMBORSO, type RecapVoce, type VoceRimborso } from "@/domain/fatture/rimborsi";
import { parametriAlla } from "@/domain/costi/parametri";
import { etichettaTaglio, q8FinoAlTaglio, taglioPerDs, type Rifornimento } from "@/domain/fatture/carburanteKm";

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
  const [linee, tp, q8, par, mogV, cons, q8g] = await Promise.all([
    db.amazonInvoiceLine.findMany({
      where: { data: { gte: da, lt: a }, ...filtroDs, OR: [{ descrizione: { contains: "archegg", mode: "insensitive" } }, { descrizione: { contains: "edagg", mode: "insensitive" } }, { descrizione: { startsWith: "Fuel", mode: "insensitive" } }, { descrizione: { startsWith: "Modifiche - Carburante" } }, { descrizione: { startsWith: "Training" } }, { descrizione: { startsWith: "OTR Services" } }, { descrizione: { startsWith: "Credit Note for", mode: "insensitive" } }] },
      select: { ds: true, data: true, week: true, descrizione: true, quantita: true, avere: true, invoice: { select: { numero: true } } },
    }).catch(() => []),
    db.telepassRun.findMany({ where: { anno: { in: [anno - 1, anno] } }, orderBy: { eseguitoIl: "asc" }, select: { anno: true, mese: true, totaliJson: true, nomeFile: true } }).catch(() => []),
    db.q8Run.findMany({ where: { anno: { in: [anno - 1, anno] } }, orderBy: { eseguitoIl: "asc" }, select: { anno: true, mese: true, totaliJson: true, nomeFile: true } }).catch(() => []),
    db.parametro.findMany({ where: { OR: [{ chiave: { startsWith: "PARCHEGGIO_" } }, { chiave: "TRAINING_EURO" }] } }).catch(() => []),
    db.mogContratto.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }).catch(() => null),
    db.costoConsuntivo.findMany({ where: { anno: { in: [anno - 1, anno] } } }).catch(() => []),
    // rifornimenti Q8 per giorno: il costo carburante si confronta fino all'ultimo giorno fatturato
    db.q8Transazione.groupBy({ by: ["station", "giorno"], where: { giorno: { gte: `${anno - 1}-01-01`, lt: `${anno + 1}-01-01` } }, _sum: { importoNoIva: true } }).catch(() => []),
  ]);
  const rifornimenti: Rifornimento[] = q8g.filter((x) => x.station).map((x) => ({ ds: x.station!, giorno: x.giorno, litri: 0, euro: x._sum.importoNoIva ?? 0 }));
  // voce delle fatture stornate dalle note credito
  const rif = [...new Set(linee.map((l) => fatturaStornata(l.descrizione)).filter((x): x is string => !!x))];
  // le due letture non dipendono una dall'altra: insieme
  const [mogRighe, righeRif] = await Promise.all([
    mogV ? db.mogContratto.findMany({ where: { versione: mogV.versione }, select: { station: true, dataInizio: true } }).catch(() => []) : [],
    rif.length ? db.amazonInvoiceLine.findMany({ where: { invoice: { numero: { in: rif } } }, select: { descrizione: true, invoice: { select: { numero: true } } } }).catch(() => []) : [],
  ]);
  const mog = mogRighe.map((c) => ({ station: c.station, dataInizio: c.dataInizio ? iso(c.dataInizio) : null }));
  const voceFattura = new Map<string, VoceRimborso>();
  for (const r of righeRif) { const v = voceRimborso(r.descrizione); if (v && !voceFattura.has(r.invoice.numero)) voceFattura.set(r.invoice.numero, v); }
  const righe = classificaRighe(linee.map((l) => ({ numero: l.invoice.numero, ds: l.ds, data: iso(l.data), descrizione: l.descrizione, quantita: l.quantita, avere: Number(l.avere), week: l.week })), voceFattura);
  // costi da contabilità (es. consuntivo 2025): se ci sono per mese e voce, valgono loro
  const consuntivo = new Map<string, number>();
  for (const c of cons) { const k = `${c.anno}-${String(c.mese).padStart(2, "0")}|${c.voce}|${c.ds}`; consuntivo.set(k, (consuntivo.get(k) ?? 0) + Number(c.importo)); }
  const haCons = (m: string, v: VoceRimborso) => cons.some((c) => `${c.anno}-${String(c.mese).padStart(2, "0")}` === m && c.voce === v);
  const daCons = (m: string, v: VoceRimborso) => (ds: string) => Math.round((consuntivo.get(`${m}|${v}|${ds}`) ?? 0) * 100) / 100;

  const parametri = par.map((p) => ({ chiave: p.chiave, validaDal: iso(p.validaDal), valore: Number(p.valore) }));
  const ultimo = <T extends { anno: number; mese: number }>(runs: T[], m: string) => [...runs].reverse().find((r) => r.anno === Number(m.slice(0, 4)) && r.mese === Number(m.slice(5, 7))) ?? null;
  const mesiDi = (y: number) => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`);
  const recapMese = (m: string): RecapVoce[] => {
    const t = ultimo(tp, m), f = ultimo(q8, m);
    const tTot = t ? totaliRun(t.totaliJson, dsList) : null, fTot = f ? totaliRun(f.totaliJson, dsList) : null;
    const nuovi = nuoviStd(mog, m);
    const euroTraining = parametriAlla(parametri, `${m}-01`).TRAINING_EURO ?? 80;
    return VOCI_RIMBORSO.map((v) => {
      if (v !== "TRAINING" && haCons(m, v)) return recapVoce(v, m, righe, daCons(m, v), "costo da consuntivo contabile (mese di registrazione: i pedaggi sono di solito del mese prima)", dsList);
      if (v === "PARCHEGGI") return recapVoce(v, m, righe, (ds) => costoParcheggio(parametri, ds, m), "costo da Parametri (PARCHEGGIO_<DS>, pro-rata ai giorni)", dsList);
      if (v === "PEDAGGI") return recapVoce(v, m, righe, (ds) => (tTot ? tTot[ds] ?? 0 : null), t ? `Telepass: ${t.nomeFile}` : "Telepass del mese non elaborato", dsList);
      if (v === "CARBURANTE") {
        const delMese = rifornimenti.filter((x) => x.giorno.startsWith(m));
        if (delMese.length) {
          const taglio = taglioPerDs(righe.map((x) => ({ ds: x.ds, data: x.data, classe: "", descrizione: x.descrizione, quantita: x.quantita, avere: x.avere })), m, dsList);
          const costo = q8FinoAlTaglio(delMese, taglio, m);
          const t = [...new Set(Object.values(taglio).filter(Boolean))];
          const nota = t.length === 1 && Object.values(taglio).every(Boolean) ? `Q8 dal 1° al ${etichettaTaglio(t[0])}, ultimo giorno in fattura` : `Q8 fino all'ultimo giorno in fattura di ogni DS: ${dsList.map((d) => `${d} ${etichettaTaglio(taglio[d])}`).join(", ")}`;
          return recapVoce(v, m, righe, (ds) => costo[ds] ?? null, `${nota} (dettaglio in Carburante e km)`, dsList);
        }
        return recapVoce(v, m, righe, (ds) => (fTot ? fTot[ds] ?? 0 : null), f ? `Q8: ${f.nomeFile} (mese intero)` : "Q8 del mese non elaborato", dsList);
      }
      return recapVoce(v, m, righe, (ds) => (mog.length ? (nuovi[ds] ?? 0) * euroTraining : null), mog.length ? `atteso = nuovi STD del mese (inizio contratto nel file MOG ${mogV!.versione.split("-").reverse().join("/")}) × ${euroTraining} €; i nuovi SIC non sono contati` : "file MOG non caricato", dsList);
    });
  };
  const oggiM = meseSucc(new Date().toISOString().slice(0, 7));
  const tutti = mesiDi(anno).filter((m) => m <= oggiM).map((m) => ({ mese: m, recap: recapMese(m) }));
  const tuttiPrec = mesiDi(anno - 1).map((m) => ({ mese: m, recap: recapMese(m) }));
  const ultimi = (y: number) => mesiDi(y).map((m) => ultimo(q8, m)?.totaliJson).filter(Boolean);
  const settimane = carburanteSettimane(righe.filter((r) => r.data.startsWith(String(anno))), ultimi(anno), dsList);
  const qui = tutti.find((x) => x.mese === mese)?.recap ?? recapMese(mese);
  return { anno, dsList, tutti, tuttiPrec, settimane, qui, righeAnno: righe.filter((r) => r.data.startsWith(String(anno))) };
}
