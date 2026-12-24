/**
 * Qualità e sicurezza di Amazon, per station e settimana (titolare 16/12/2026: «qualità e sicurezza collegali a una pagina»).
 * Il giro del portale salva ogni settimana le righe così come le dà Amazon (`PortaleDatoGrezzo`, fonti qualita_stazione_settimana,
 * sicurezza_stazione_settimana, qualita_driver_settimana): qui si leggono con nomi stabili. Punteggi e giudizi (Fantastic, Great,
 * Fair, Poor) sono quelli di Amazon: il sito non li ricalcola e non inventa soglie. Puro: niente rete né database.
 */

export const GIUDIZI = ["Fantastic+", "Fantastic", "Great", "Fair", "Poor"] as const;
export type Giudizio = (typeof GIUDIZI)[number];

/** Amazon scrive il giudizio in modi diversi ("GREAT", "Great", "Fantastic Plus"): si riporta a una forma sola. null = non c'è. */
export function giudizio(v: unknown): Giudizio | null {
  const t = String(v ?? "").trim().toLowerCase().replace(/[\s_]+/g, "");
  if (!t) return null;
  if (t === "fantastic+" || t === "fantasticplus") return "Fantastic+";
  return GIUDIZI.find((g) => g.toLowerCase() === t) ?? null;
}

const num = (v: unknown): number | null => { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

export type FormatoMetrica = "pct" | "dpmo" | "punti" | "numero";
export type Metrica = {
  id: string; sigla: string; nome: string;
  /** cosa misura, in parole; vuoto = il significato della sigla non è confermato e non si inventa */
  cosa: string;
  formato: FormatoMetrica; meglio: "alto" | "basso";
  fonte: "qualita" | "sicurezza"; campo: string; campoGiudizio: string | null;
  /** il valore di Amazon è una frazione 0–1 (va mostrato in %) */
  frazione?: boolean;
};

/**
 * Le metriche della scorecard, con i nomi dei campi di Amazon. I nomi completi vengono dalla legenda di Amazon data dal
 * titolare il 17/12/2026 (programma AMZL: DCR, CC, DNR DPMO, DSC DPMO, LoR DPMO; KPU, DSLP e NFPS sono del programma AMXL
 * e nei nostri dati non ci sono). DPMO = Defects Per Million Opportunities, difetti ogni milione di occasioni.
 */
export const METRICHE: Metrica[] = [
  { id: "dcr", sigla: "DCR", nome: "Tasso di completamento delle consegne (Delivery Completion Rate)", cosa: "Pacchi consegnati su quelli usciti in consegna.", formato: "pct", meglio: "alto", fonte: "qualita", campo: "dcr_metric", campoGiudizio: "dcr_tier", frazione: true },
  { id: "dnr", sigla: "DNR DPMO", nome: "Consegnato ma non ricevuto (Delivered Not Received)", cosa: "Pacchi segnati consegnati che il cliente dice di non avere, ogni milione di occasioni.", formato: "dpmo", meglio: "basso", fonte: "qualita", campo: "dnr_dpmo_metric", campoGiudizio: "dnr_dpmo_tier" },
  { id: "dsc", sigla: "DSC DPMO", nome: "Delivery Success Conditions", cosa: "Difetti sulle condizioni di riuscita della consegna, ogni milione di occasioni.", formato: "dpmo", meglio: "basso", fonte: "qualita", campo: "dsc_dpmo", campoGiudizio: "dsc_dpmo_tier" },
  { id: "cdf", sigla: "CDF DPMO", nome: "Customer Delivery Feedback", cosa: "Giudizi negativi dei clienti sulla consegna, ogni milione di pacchi.", formato: "dpmo", meglio: "basso", fonte: "qualita", campo: "cdf_dpmo", campoGiudizio: "cdf_dpmo_tier" },
  { id: "ce", sigla: "CE", nome: "Customer Escalation", cosa: "Reclami dei clienti arrivati ad Amazon.", formato: "numero", meglio: "basso", fonte: "qualita", campo: "customerescalation_metric", campoGiudizio: "customerescalation_tier" },
  { id: "pod", sigla: "POD", nome: "Photo On Delivery", cosa: "Consegne con la foto valida, su quelle che la chiedevano.", formato: "pct", meglio: "alto", fonte: "qualita", campo: "pod_metric", campoGiudizio: "pod_tier", frazione: true },
  { id: "cc", sigla: "CC", nome: "Conformità dei contatti (Contact Compliance)", cosa: "Volte in cui il driver ha contattato il cliente prima di riportare il pacco, su quelle in cui doveva.", formato: "pct", meglio: "alto", fonte: "qualita", campo: "cc_metric", campoGiudizio: "cc_tier", frazione: true },
  { id: "dvic", sigla: "DVIC", nome: "Daily Vehicle Inspection Checklist", cosa: "Controlli giornalieri del furgone fatti bene, su quelli dovuti.", formato: "pct", meglio: "alto", fonte: "sicurezza", campo: "dvic_compliance", campoGiudizio: "dvic_tier" },
  { id: "vsa", sigla: "VSA", nome: "Vehicle Safety Audit", cosa: "Verifiche di sicurezza dei furgoni superate, su quelle fatte.", formato: "pct", meglio: "alto", fonte: "sicurezza", campo: "vsa_compliance", campoGiudizio: "vsa_tier" },
];

export type ValoreMetrica = { valore: number | null; giudizio: Giudizio | null };
export type ScorecardSettimana = {
  stazione: string; settimana: string;
  /** punteggio complessivo 0–100 e giudizio di Amazon */
  punteggio: number | null; giudizio: Giudizio | null;
  qualita: ValoreMetrica; sicurezza: ValoreMetrica;
  metriche: Record<string, ValoreMetrica>;
  consegnati: number | null;
  /** quando Amazon ha aggiornato la riga (ISO); la settimana più recente può cambiare ancora */
  aggiornatoIl: string | null;
};

type Grezzo = Record<string, unknown> | null | undefined;

/** La scorecard di una station e settimana dalle due righe di Amazon (qualità e sicurezza). Un valore che manca resta null: non è zero. */
export function scorecardDa(stazione: string, settimana: string, qualita: Grezzo, sicurezza: Grezzo): ScorecardSettimana {
  const q = qualita ?? {}, s = sicurezza ?? {};
  const metriche: Record<string, ValoreMetrica> = {};
  for (const m of METRICHE) {
    const riga = m.fonte === "qualita" ? q : s;
    const v = num(riga[m.campo]);
    metriche[m.id] = { valore: v === null ? null : m.frazione ? Math.round(v * 10000) / 100 : v, giudizio: m.campoGiudizio ? giudizio(riga[m.campoGiudizio]) : null };
  }
  const agg = [q.last_updated_time, s.last_updated_time].map((x) => (typeof x === "string" ? x : "")).sort().pop() || null;
  return {
    stazione, settimana,
    punteggio: num(q.dsp_metric) ?? num(s.total_score), giudizio: giudizio(q.dsp_final_tier ?? q.dsp_tier ?? s.status),
    qualita: { valore: num(q.quality_swc_category_score), giudizio: giudizio(q.quality_swc_category_tier) },
    sicurezza: { valore: num(q.safety_compl_category_score), giudizio: giudizio(q.safety_compl_category_tier) },
    metriche, consegnati: num(q.delivered_count) ?? num(s.delivered), aggiornatoIl: agg,
  };
}

/** "2026-W49" → { anno, settimana } e ordinamento. */
export const numeroSettimana = (s: string) => { const m = /^(\d{4})-W(\d{1,2})$/.exec(s); return m ? { anno: Number(m[1]), n: Number(m[2]) } : null; };

/** Come si muove un valore dalla settimana prima: null se manca uno dei due. `meglio` dice se salire è un bene. */
export function andamento(ora: number | null, prima: number | null, meglio: "alto" | "basso"): { differenza: number; verso: "meglio" | "peggio" | "uguale" } | null {
  if (ora === null || prima === null) return null;
  const d = Math.round((ora - prima) * 100) / 100;
  return { differenza: d, verso: d === 0 ? "uguale" : (d > 0) === (meglio === "alto") ? "meglio" : "peggio" };
}

type Punteggio = Pick<ScorecardSettimana, "stazione" | "settimana" | "punteggio">;
/**
 * Il punteggio di una station e la media delle altre, settimana per settimana, per il grafico. Nelle settimane con la sola
 * sicurezza (dopo `qualitaFinoA`) il punteggio non è quello complessivo: lì manca, come dove Amazon non l'ha dato. La media è
 * delle station che quella settimana hanno il punteggio (`quante`).
 */
export function stationControAltre(righe: Punteggio[], settimane: string[], stazioni: readonly string[], ds: string, qualitaFinoA: string | null): { settimana: string; suo: number | null; altre: number | null; quante: number }[] {
  return settimane.map((w) => {
    if (!qualitaFinoA || w > qualitaFinoA) return { settimana: w, suo: null, altre: null, quante: 0 };
    const di = (st: string) => righe.find((r) => r.stazione === st && r.settimana === w)?.punteggio ?? null;
    const altri = stazioni.filter((st) => st !== ds).map(di).filter((x): x is number => x !== null);
    return { settimana: w, suo: di(ds), altre: altri.length ? Math.round((altri.reduce((t, x) => t + x, 0) / altri.length) * 10) / 10 : null, quante: altri.length };
  });
}

const BASSO: (Giudizio | null)[] = ["Fair", "Poor"];
/**
 * Il riassunto delle metriche: quali sono Fair o Poor secondo Amazon, e dove. Con una station scelta parla solo di lei. Si
 * contano le metriche che hanno un giudizio: una senza dato non è «a posto».
 */
export function riassuntoMetriche(righe: { st: string; metriche: Record<string, ValoreMetrica> | null }[], ds: string | null): string {
  const guardate = ds ? righe.filter((r) => r.st === ds) : righe;
  const voci = METRICHE.map((m) => ({ m, giudicate: guardate.filter((r) => r.metriche?.[m.id]?.giudizio), basse: guardate.filter((r) => BASSO.includes(r.metriche?.[m.id]?.giudizio ?? null)) })).filter((x) => x.giudicate.length);
  const dove = ds ? `${ds}: ` : "";
  if (!voci.length) return `${dove}Amazon non ha ancora dato i giudizi di questa settimana`;
  const quante = voci.length === 1 ? "1 metrica con un giudizio" : `${voci.length} metriche con un giudizio`;
  const basse = voci.filter((x) => x.basse.length);
  if (!basse.length) return `${dove}${quante}, nessuna Fair o Poor`;
  return `${dove}${quante}, ${basse.length} Fair o Poor: ${basse.map((x) => (ds ? `${x.m.sigla} (${x.basse[0].metriche![x.m.id].giudizio})` : `${x.m.sigla} (${x.basse.map((r) => r.st).join(", ")})`)).join(", ")}`;
}

export type DriverSettimana = {
  transporterId: string; stazione: string; consegnati: number | null; spediti: number | null;
  dcr: number | null; dnr: number | null; dnrDpmo: number | null; dscDpmo: number | null; cdfDpmo: number | null; pod: number | null; cc: number | null; reclami: number | null;
};

/** Una riga per driver dalla riga di Amazon. Le frazioni diventano percentuali. */
export function driverDa(stazione: string, transporterId: string, d: Record<string, unknown>): DriverSettimana {
  const p = (v: unknown) => { const n = num(v); return n === null ? null : Math.round(n * 10000) / 100; };
  return { transporterId, stazione, consegnati: num(d.delivered), spediti: num(d.dispatched), dcr: p(d.dcr_metric), dnr: num(d.dnr), dnrDpmo: num(d.dnr_dpmo_metric), dscDpmo: num(d.dsc_dpmo), cdfDpmo: num(d.cdf_dpmo), pod: p(d.pod_metric), cc: p(d.cc_metric), reclami: num(d.escalations_count) };
}
