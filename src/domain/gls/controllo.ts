import { quantile, QUOTA_GIALLO, QUOTA_ROSSO, type Colore } from "@/domain/forecast/soglieRotte";
import { VOLUMI_IN_PIU, conVolumiInPiu } from "@/domain/gls/rotte";

/**
 * Controllo giornaliero di GLS (deposito E3, Castel Maggiore): una riga per giorno. Regole della specifica del titolare
 * (`docs/gls/SPECIFICA.md` §5 e §6) e copia in TypeScript del suo calcolo di riferimento (`docs/gls/riferimento/calcolo.py`:
 * `controllo_giornaliero`, `tendenza_previsione`): stessi numeri di `docs/gls/dati_2026/controllo_giornaliero_2026.csv`.
 * Non cambiarle senza dirglielo con i numeri.
 *
 * Principi: le medie sono sempre somma ÷ somma, mai media di medie; un dato che manca è null (in pagina un trattino),
 * mai zero; Amazon e GLS non si sommano.
 */

/** I volumi di un giorno, sommati dal mandato che vale per quel giorno (tutte le righe con il palmare, anche dei terzi). */
export type TotaleMandato = {
  data: string;
  /** rotte con la regola unica di `eRotta` (società 91 e 94, giornata > 0, fuori i palmari dei terzi) */
  rotte: number; affidate: number; consegnate: number; nonConsegnate: number; ritiriFatti: number; ritiriNonFatti: number; stopConsegne: number; stopRitiri: number;
};
/** La riga del report giornaliero compilato a mano dal deposito. Vuoto = non compilato (null), non zero. */
export type ReportDelGiorno = { data: string; giri: number | null; backlog9002: number | null; malattie: number | null; ferie: number | null; permessi: number | null; altro: number | null; autIndeterminati: number | null; autDeterminati: number | null; totAutisti: number | null;
  /** i mezzi usciti per tipo scritti nel report (per il confronto con le rotte per tipo) */
  mezzi?: { VAN: number | null; CASSONATO: number | null; SPONDA: number | null; MOTRICE: number | null } };

export type Volumi = { rotte: number; affidate: number; consegnate: number; nonConsegnate: number; ritiriAffidati: number; ritiriFatti: number; stopConsegne: number; stopRitiri: number };
export type Rapporti = { performance: number | null; percRitiriFatti: number | null; affidatePerRotta: number | null; ritiriPerRotta: number | null; totalePerRotta: number | null };

export const GIORNI_SETTIMANA = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"] as const;
export type GiornoSettimana = (typeof GIORNI_SETTIMANA)[number];

export type RigaGiorno = {
  data: string; annoIso: number; week: number; giorno: GiornoSettimana;
  /** c'è un mandato per questo giorno (senza, i volumi sono null: trattino e link al caricamento) */
  haMandato: boolean;
  /** giorno con almeno una rotta */
  operativo: boolean;
  /** spedizioni previste da GLS; 0 = giorno chiuso; null = il forecast non c'è */
  fcast: number | null;
  volumi: (Volumi & Rapporti) | null;
  /** affidate − forecast, e in quota sul forecast; null senza forecast, con forecast 0 o senza mandato */
  scostamento: number | null; scostamentoPct: number | null;
  report: ReportDelGiorno | null;
  /** ogni voce di assenza ÷ organico del giorno (TOT AUTISTI del report) */
  assenzePct: { malattie: number | null; ferie: number | null; permessi: number | null; altro: number | null };
  /** palmari distinti con una riga nel log quel giorno; null se il log non ha il giorno */
  presentiLog: number | null;
  /** feriale con meno della metà delle rotte normali (sciopero): resta fuori dalle medie */
  anomalo: boolean;
  /** performance degli ultimi 5 giorni buoni fino a questo compreso (somma ÷ somma) */
  perfMedia5: number | null;
  /** media 5 giorni meno la media dei 5 prima, in quota (0,01 = un punto) */
  perfTendenza: number | null;
  /** previsione fatta la sera prima: media degli ultimi 5 giorni buoni prima di questo */
  perfPrevista: number | null;
};

const giornoUtc = (d: string) => new Date(`${d}T12:00:00Z`);
/** 0 = lunedì … 6 = domenica */
export const giornoDellaSettimana = (d: string) => (giornoUtc(d).getUTCDay() + 6) % 7;

/** Settimana ISO: il 2026 ne ha 53, e l'1–3 gennaio 2027 sono ancora la W53 del 2026. */
export function settimanaIso(d: string): { anno: number; week: number } {
  const t = giornoUtc(d);
  t.setUTCDate(t.getUTCDate() + 3 - giornoDellaSettimana(d)); // il giovedì della stessa settimana decide l'anno
  const anno = t.getUTCFullYear(), primo = Date.UTC(anno, 0, 4, 12);
  const lunediPrima = primo - ((new Date(primo).getUTCDay() + 6) % 7) * 86_400_000;
  return { anno, week: 1 + Math.round((t.getTime() - 3 * 86_400_000 - lunediPrima) / (7 * 86_400_000)) };
}
export const chiaveWeek = (d: string) => { const s = settimanaIso(d); return `${s.anno}-W${String(s.week).padStart(2, "0")}`; };

const div = (x: number, y: number) => (y ? x / y : null);
export function rapporti(v: Volumi): Rapporti {
  return { performance: div(v.consegnate, v.affidate), percRitiriFatti: div(v.ritiriFatti, v.ritiriAffidati), affidatePerRotta: div(v.affidate, v.rotte), ritiriPerRotta: div(v.ritiriAffidati, v.rotte), totalePerRotta: div(v.affidate + v.ritiriAffidati, v.rotte) };
}
const volumiDi = (t: TotaleMandato): Volumi => ({ rotte: t.rotte, affidate: t.affidate, consegnate: t.consegnate, nonConsegnate: t.nonConsegnate, ritiriAffidati: t.ritiriFatti + t.ritiriNonFatti, ritiriFatti: t.ritiriFatti, stopConsegne: t.stopConsegne, stopRitiri: t.stopRitiri });

/**
 * Una riga per ogni giorno che ha il mandato, o una riga compilata nel report, o il forecast. In ordine di data.
 * Tendenza e previsione sono già dentro (`tendenzaPrevisione`).
 */
export function controlloGiornaliero(totali: readonly TotaleMandato[], report: readonly ReportDelGiorno[], forecast: readonly { data: string; fcast: number }[], presenti: readonly { data: string; presenti: number }[]): RigaGiorno[] {
  const tot = new Map(totali.map((t) => [t.data, t])), rep = new Map(report.map((r) => [r.data, r])), fc = new Map(forecast.map((f) => [f.data, f.fcast])), pres = new Map(presenti.map((p) => [p.data, p.presenti]));
  const giorni = [...new Set([...tot.keys(), ...report.filter((r) => r.giri || r.totAutisti).map((r) => r.data), ...fc.keys()])].sort();
  const righe = giorni.map((data): RigaGiorno => {
    const s = settimanaIso(data), t = tot.get(data), v = t ? volumiDi(t) : null, fcast = fc.get(data) ?? null, r = rep.get(data) ?? null;
    const scostamento = fcast && v ? v.affidate - fcast : null, org = r?.totAutisti || null;
    const quota = (x: number | null | undefined) => (org && x != null ? x / org : null);
    return {
      data, annoIso: s.anno, week: s.week, giorno: GIORNI_SETTIMANA[giornoDellaSettimana(data)], haMandato: !!t, operativo: !!t && t.rotte > 0, fcast,
      volumi: v ? { ...v, ...rapporti(v) } : null, scostamento, scostamentoPct: scostamento !== null ? scostamento / fcast! : null,
      report: r, assenzePct: { malattie: quota(r?.malattie), ferie: quota(r?.ferie), permessi: quota(r?.permessi), altro: quota(r?.altro) },
      presentiLog: pres.get(data) ?? null, anomalo: false, perfMedia5: null, perfTendenza: null, perfPrevista: null,
    };
  });
  return tendenzaPrevisione(righe);
}

export const FINESTRA_MEDIA = 5, BASE_ROTTE_NORMALI = 20;
/** Sotto questa quota delle rotte normali un feriale è «anomalo» (sciopero) e non entra nelle medie. */
export const QUOTA_ANOMALO = 0.5;
/** La tendenza è «stabile» entro mezzo punto. */
export const TENDENZA_STABILE = 0.005;

/**
 * Media a 5 giorni, tendenza e previsione della performance (§5.4). Nelle medie entrano solo i giorni «buoni»: da lunedì a
 * venerdì, operativi, con almeno metà delle rotte normali (normali = mediana degli ultimi 20 giorni buoni). La previsione
 * di un giorno è la media dei 5 giorni buoni prima di lui: vale anche per i giorni futuri che hanno solo il forecast.
 */
export function tendenzaPrevisione(righe: RigaGiorno[]): RigaGiorno[] {
  const validi: { c: number; a: number }[] = [], rotte: number[] = [];
  const media = (xs: { c: number; a: number }[]) => xs.reduce((s, x) => s + x.c, 0) / xs.reduce((s, x) => s + x.a, 0);
  return righe.map((g) => {
    const prima = validi.slice(-FINESTRA_MEDIA), perfPrevista = prima.length === FINESTRA_MEDIA ? media(prima) : null;
    const feriale = giornoDellaSettimana(g.data) < 5, v = g.volumi;
    if (!g.operativo || !v || !v.affidate) return { ...g, anomalo: false, perfMedia5: null, perfTendenza: null, perfPrevista };
    const base = rotte.slice(-BASE_ROTTE_NORMALI), normali = base.length ? quantile(base, 0.5) : null;
    const buono = feriale && (normali === null || v.rotte >= QUOTA_ANOMALO * normali);
    if (buono) { validi.push({ c: v.consegnate, a: v.affidate }); rotte.push(v.rotte); }
    const ultimi = validi.slice(-FINESTRA_MEDIA), perfMedia5 = ultimi.length === FINESTRA_MEDIA ? media(ultimi) : null;
    const prec = validi.slice(-2 * FINESTRA_MEDIA, -FINESTRA_MEDIA);
    return { ...g, anomalo: feriale && !buono, perfMedia5, perfTendenza: perfMedia5 !== null && prec.length === FINESTRA_MEDIA ? perfMedia5 - media(prec) : null, perfPrevista };
  });
}

export type Freccia = "su" | "giu" | "stabile";
export const frecciaDi = (tendenza: number | null): Freccia | null => (tendenza === null ? null : tendenza > TENDENZA_STABILE ? "su" : tendenza < -TENDENZA_STABILE ? "giu" : "stabile");

/** Un giorno «buono» per medie e soglie: feriale, operativo, non anomalo, con la performance. */
export const giornoBuono = (g: RigaGiorno) => g.operativo && !g.anomalo && giornoDellaSettimana(g.data) < 5 && g.volumi?.performance != null;

export const GIORNI_STORICO_SOGLIE = 365, MIN_GIORNI_SOGLIE = 30;
export type SogliePerformance = { giallo: number | null; rosso: number | null; mediana: number | null; campione: number; dal: string | null; al: string | null };

/**
 * Semaforo della performance, come per le rotte Amazon (stesse quote e stesso modo di contare di `soglieRotte`): sui giorni
 * buoni dell'ultimo anno prima di `oggi`, giallo sotto il valore in cui è finito il 30% dei giorni, rosso sotto quello del 10%.
 * Con meno di 30 giorni la soglia non c'è, e senza soglia non c'è colore (mai verde al posto di un dato che manca).
 */
export function sogliePerformance(righe: readonly RigaGiorno[], oggi: string): SogliePerformance {
  const da = new Date(giornoUtc(oggi).getTime() - GIORNI_STORICO_SOGLIE * 86_400_000).toISOString().slice(0, 10);
  const buoni = righe.filter((g) => g.data >= da && g.data < oggi && giornoBuono(g)), v = buoni.map((g) => g.volumi!.performance!);
  const base = { campione: v.length, dal: buoni[0]?.data ?? null, al: buoni.at(-1)?.data ?? null };
  if (v.length < MIN_GIORNI_SOGLIE) return { giallo: null, rosso: null, mediana: null, ...base };
  return { giallo: quantile(v, QUOTA_GIALLO), rosso: quantile(v, QUOTA_ROSSO), mediana: quantile(v, 0.5), ...base };
}
export function colorePerformance(perf: number | null | undefined, s: SogliePerformance | null | undefined): Colore | null {
  if (perf == null || !s || s.giallo === null || s.rosso === null) return null;
  return perf < s.rosso ? "rosso" : perf < s.giallo ? "giallo" : "verde";
}

/**
 * Quanto sbaglia la previsione: sui giorni buoni dell'ultimo anno che l'avevano, la media di |prevista − vera|, in quota.
 * È il «± N» da scrivere accanto alla previsione. Null con meno di 30 giorni.
 */
export function errorePrevisione(righe: readonly RigaGiorno[], oggi: string): { medio: number | null; giorni: number } {
  const da = new Date(giornoUtc(oggi).getTime() - GIORNI_STORICO_SOGLIE * 86_400_000).toISOString().slice(0, 10);
  const e = righe.filter((g) => g.data >= da && g.data < oggi && giornoBuono(g) && g.perfPrevista !== null).map((g) => Math.abs(g.perfPrevista! - g.volumi!.performance!));
  return { medio: e.length >= MIN_GIORNI_SOGLIE ? e.reduce((s, x) => s + x, 0) / e.length : null, giorni: e.length };
}

export type Riepilogo = Volumi & Rapporti & { giorniOperativi: number; giorniConMandato: number; fcast: number | null; scostamentoPct: number | null };

/**
 * Riga di riepilogo di una settimana o di un mese: somme e medie come rapporto di somme. Il forecast si confronta solo
 * sui giorni che hanno sia il mandato sia il forecast (mele con mele).
 */
export function riepilogo(righe: readonly RigaGiorno[]): Riepilogo {
  const v: Volumi = { rotte: 0, affidate: 0, consegnate: 0, nonConsegnate: 0, ritiriAffidati: 0, ritiriFatti: 0, stopConsegne: 0, stopRitiri: 0 };
  let giorniOperativi = 0, giorniConMandato = 0, fc = 0, affConFc = 0, conFc = 0;
  for (const g of righe) {
    if (!g.volumi) continue;
    giorniConMandato++; if (g.operativo) giorniOperativi++;
    for (const k of Object.keys(v) as (keyof Volumi)[]) v[k] += g.volumi[k];
    if (g.fcast) { fc += g.fcast; affConFc += g.volumi.affidate; conFc++; }
  }
  return { ...v, ...rapporti(v), giorniOperativi, giorniConMandato, fcast: conFc ? fc : null, scostamentoPct: conFc ? (affConFc - fc) / fc : null };
}

/** I mesi (AAAA-MM) che hanno almeno un giorno con il mandato, con rotte e giorni operativi: la tabellina in alto. */
export function mesiConRotte(righe: readonly RigaGiorno[]): { mese: string; rotte: number; giorniOperativi: number; affidate: number; performance: number | null }[] {
  const per = new Map<string, RigaGiorno[]>();
  for (const g of righe) if (g.volumi) per.set(g.data.slice(0, 7), [...(per.get(g.data.slice(0, 7)) ?? []), g]);
  return [...per].sort(([a], [b]) => a.localeCompare(b)).map(([mese, gg]) => { const r = riepilogo(gg); return { mese, rotte: r.rotte, giorniOperativi: r.giorniOperativi, affidate: r.affidate, performance: r.performance }; });
}

// ───────────────────────── confronto con l'anno prima (§8) ─────────────────────────

/**
 * Lo stesso giorno dell'anno prima: **stessa settimana ISO e stesso giorno della settimana**, non la stessa data (con le
 * date uguali si confronterebbe un lunedì con una domenica). Il martedì della W10 2027 con il martedì della W10 2026.
 * null se nell'anno prima quella settimana non c'è (la W53 esiste solo in alcuni anni: il 2026 ce l'ha, il 2027 no).
 */
export function giornoAnnoPrima(data: string): string | null {
  const s = settimanaIso(data), anno = s.anno - 1;
  const quattro = Date.UTC(anno, 0, 4, 12), lunedi = quattro - ((new Date(quattro).getUTCDay() + 6) % 7) * 86_400_000;
  const d = new Date(lunedi + ((s.week - 1) * 7 + giornoDellaSettimana(data)) * 86_400_000).toISOString().slice(0, 10);
  const t = settimanaIso(d);
  return t.anno === anno && t.week === s.week ? d : null;
}

export type Scarto = { diff: number; pct: number | null };
/** Le differenze sull'anno prima: rotte, pacchi, ritiri e media per rotta in numero e in %; la performance in quota (0,01 = un punto). */
export type ConfrontoAnno = { rotte: Scarto; affidate: Scarto; ritiri: Scarto; perRotta: Scarto | null; performance: number | null };
const scarto = (ora: number, prima: number): Scarto => ({ diff: ora - prima, pct: prima ? (ora - prima) / prima : null });
/** Il confronto tra due insiemi di volumi (un giorno, una settimana, un mese). */
export function confrontoVolumi(ora: Volumi & Rapporti, prima: Volumi & Rapporti): ConfrontoAnno {
  return { rotte: scarto(ora.rotte, prima.rotte), affidate: scarto(ora.affidate, prima.affidate), ritiri: scarto(ora.ritiriAffidati, prima.ritiriAffidati),
    perRotta: ora.affidatePerRotta !== null && prima.affidatePerRotta !== null ? scarto(ora.affidatePerRotta, prima.affidatePerRotta) : null,
    performance: ora.performance !== null && prima.performance !== null ? ora.performance - prima.performance : null };
}

/**
 * Un giorno contro lo stesso giorno dell'anno prima. null = non c'è niente da confrontare (questo giorno non ha il mandato,
 * la settimana non esiste nell'anno prima, o dell'anno prima il mandato non è nel sito). "nd" = l'anno prima quel giorno
 * il mandato c'è ma non è operativo (festa, sciopero): si scrive «n.d.», non una differenza enorme.
 */
export function confrontoGiorno(g: RigaGiorno, per: ReadonlyMap<string, RigaGiorno>): ConfrontoAnno | "nd" | null {
  if (!g.volumi || !g.operativo) return null;
  const d = giornoAnnoPrima(g.data), p = d ? per.get(d) : null;
  if (!p || !p.volumi) return null;
  return p.operativo ? confrontoVolumi(g.volumi, p.volumi) : "nd";
}

/** Una settimana contro la stessa settimana ISO dell'anno prima, un mese contro lo stesso mese: null se l'anno prima non ha giorni operativi. */
export function confrontoPeriodo(ora: Riepilogo, prima: readonly RigaGiorno[]): ConfrontoAnno | null {
  const p = riepilogo(prima);
  return ora.giorniOperativi && p.giorniOperativi ? confrontoVolumi(ora, p) : null;
}
export const settimanaAnnoPrima = (chiave: string) => `${Number(chiave.slice(0, 4)) - 1}${chiave.slice(4)}`;
export const meseAnnoPrima = (mese: string) => `${Number(mese.slice(0, 4)) - 1}${mese.slice(4)}`;

// ───────────────────────── divisione per tipo di mezzo (§5.3) ─────────────────────────

/** I cinque tipi della scheda del mezzo e i gruppi della pagina, come nel report giornaliero: l'elettrico sta nei Van. */
export const TIPI_MEZZO = ["FURGONE", "ELETTRICO", "CASSONATO", "SPONDA", "MOTRICE"] as const;
export type TipoMezzo = (typeof TIPI_MEZZO)[number];
export const GRUPPI_MEZZO = ["VAN", "CASSONATO", "SPONDA", "MOTRICE", "NON ABBINATO", "TERZI"] as const;
export type GruppoMezzo = (typeof GRUPPI_MEZZO)[number];
export const NOME_GRUPPO: Record<GruppoMezzo, string> = { VAN: "Van", CASSONATO: "Cassonati", SPONDA: "Sponde", MOTRICE: "Motrici", "NON ABBINATO": "Non abbinato", TERZI: "Terzi" };
export const gruppoDiTipo = (tipo: string | null | undefined): GruppoMezzo | null => (tipo === "FURGONE" || tipo === "ELETTRICO" ? "VAN" : tipo === "CASSONATO" || tipo === "SPONDA" || tipo === "MOTRICE" ? tipo : null);

/**
 * In che gruppo va una riga del mandato (un palmare in un giorno). Catena: palmare → targa del log (del primo giro che ha
 * un mezzo con il tipo) → tipo nella scheda del mezzo. Senza, la descrizione del palmare nel mandato se dice «sponda» o
 * «motrice» (ripiego: è giusta 218 volte su 239). Senza niente: «Non abbinato», che si mostra sempre: il tipo non si
 * indovina e non si spalma sugli altri. Le righe non nostre (altre società, motrici di terzi) vanno in «Terzi».
 * La stessa regola è scritta in SQL in `totaliPerMezzo` (src/lib/gls/controllo.ts): vanno tenute uguali.
 */
export function gruppoDellaRiga(x: { nostra: boolean; tipo: string | null; descrizione: string | null }): GruppoMezzo {
  if (!x.nostra) return "TERZI";
  const g = gruppoDiTipo(x.tipo);
  if (g) return g;
  const d = (x.descrizione ?? "").toUpperCase();
  return d.includes("SPONDA") ? "SPONDA" : d.includes("MOTRICE") ? "MOTRICE" : "NON ABBINATO";
}

export type TotaleGruppo = TotaleMandato & { gruppo: GruppoMezzo };
export type RigaGruppo = Volumi & Rapporti & { gruppo: GruppoMezzo };

/** I volumi di `VOLUMI_IN_PIU` nella divisione per mezzo: in «Non abbinato», perché di che mezzo fossero non si sa. */
export function gruppiConVolumiInPiu(righe: readonly TotaleGruppo[]): TotaleGruppo[] {
  const zero = { rotte: 0, affidate: 0, consegnate: 0, nonConsegnate: 0, ritiriFatti: 0, ritiriNonFatti: 0, stopConsegne: 0, stopRitiri: 0 };
  const eLei = (r: TotaleGruppo) => r.gruppo === "NON ABBINATO" && !!VOLUMI_IN_PIU[r.data];
  const mancano = Object.keys(VOLUMI_IN_PIU).filter((data) => righe.some((r) => r.data === data) && !righe.some((r) => r.data === data && eLei(r)));
  const tutte: TotaleGruppo[] = [...righe, ...mancano.map((data) => ({ data, gruppo: "NON ABBINATO" as const, ...zero }))];
  return tutte.map((r) => (eLei(r) ? conVolumiInPiu([r])[0] : r));
}

/** Per ogni giorno le righe dei gruppi, nell'ordine della pagina (solo i gruppi che quel giorno hanno qualcosa). */
export function perMezzo(totali: readonly TotaleGruppo[]): Map<string, RigaGruppo[]> {
  const out = new Map<string, RigaGruppo[]>();
  for (const t of [...totali].sort((a, b) => GRUPPI_MEZZO.indexOf(a.gruppo) - GRUPPI_MEZZO.indexOf(b.gruppo))) {
    const v = volumiDi(t);
    out.set(t.data, [...(out.get(t.data) ?? []), { gruppo: t.gruppo, ...v, ...rapporti(v) }]);
  }
  return out;
}

/** I gruppi sommati su più giorni (riepilogo del periodo), stesso ordine. */
export function gruppiSommati(giorni: Iterable<RigaGruppo[]>): RigaGruppo[] {
  const m = new Map<GruppoMezzo, Volumi>();
  for (const gg of giorni) for (const g of gg) {
    const v = m.get(g.gruppo) ?? { rotte: 0, affidate: 0, consegnate: 0, nonConsegnate: 0, ritiriAffidati: 0, ritiriFatti: 0, stopConsegne: 0, stopRitiri: 0 };
    for (const k of Object.keys(v) as (keyof Volumi)[]) v[k] += g[k];
    m.set(g.gruppo, v);
  }
  return GRUPPI_MEZZO.filter((g) => m.has(g)).map((g) => ({ gruppo: g, ...m.get(g)!, ...rapporti(m.get(g)!) }));
}

/**
 * Il controllo da tenere acceso: la somma dei gruppi è uguale al totale del giorno (rotte, affidate, consegnate, ritiri).
 * Ritorna i giorni in cui non torna (deve essere sempre vuoto).
 */
export function giorniCheNonTornano(righe: readonly RigaGiorno[], gruppi: ReadonlyMap<string, RigaGruppo[]>): string[] {
  const no: string[] = [];
  for (const g of righe) {
    const gg = gruppi.get(g.data);
    if (!g.volumi || !gg) continue;
    const s = (k: keyof Volumi) => gg.reduce((t, x) => t + x[k], 0);
    if ((["rotte", "affidate", "consegnate", "ritiriAffidati", "ritiriFatti"] as const).some((k) => s(k) !== g.volumi![k])) no.push(g.data);
  }
  return no;
}
