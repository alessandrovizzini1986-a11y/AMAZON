/**
 * Lettori dei file Excel di GLS E3 usati dal controllo giornaliero (docs/gls/SPECIFICA.md, punto 2; copia in TypeScript di
 * docs/gls/riferimento/lettori_xlsx.py, stessi numeri sui file veri):
 *   REPORT GIORNALIERO   giri, presenze, assenze, mezzi usciti, backlog 9002
 *   LOG GIORNALIERO      palmare, targa, zona, orari E1/U1/E2/U2, km
 *   FORECAST GLS         previsione dei volumi per giorno, riga della sede E3
 *   STATO PARCO          targa → tipo di mezzo (il file ha anche i PIN delle carte: qui si leggono solo targa e tipo)
 * Lavorano su un foglio già letto come matrice di celle (`matriceFoglio`: le date sono il numero seriale di Excel, le ore
 * la frazione di giorno). Ogni lettore si ferma con un errore chiaro se l'intestazione non è quella attesa: meglio
 * fermarsi che leggere la colonna sbagliata. Una cella vuota è null (dato mancante), mai zero.
 * **Il nome dell'autista del log non esce da qui**: lo legge solo `autisti.ts`, che ne tiene la chiave della persona. Puro.
 */

export type Cella = string | number | boolean | null | undefined;
export type TipoXlsx = "LOG_GIORNALIERO" | "REPORT_GIORNALIERO" | "FORECAST_GLS" | "STATO_PARCO";

const norm = (v: Cella) => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim().toUpperCase());
/** Il numero seriale di Excel di una data (dal 2000 al 2100) → «AAAA-MM-GG»; altro → null. */
export function dataCella(v: Cella): string | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 36526 || v > 73050) return null;
  return new Date(Date.UTC(1899, 11, 30) + Math.floor(v + 1e-9) * 864e5).toISOString().slice(0, 10);
}
/** Numero intero o null. Una cella vuota è null (dato mancante), NON zero. */
export function interoCella(v: Cella): number | null {
  if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : null;
  const x = Number(String(v).trim().replace(/\./g, "").replace(",", "."));
  return String(v).trim() !== "" && Number.isFinite(x) ? Math.round(x) : null;
}
/** L'ora in minuti dall'inizio del giorno, o null. Accetta la frazione di giorno di Excel e i testi «9:05» / «09.05». */
export function oraCella(v: Cella): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") {
    // una cella con il formato dell'ora e un numero da 1 in su (qualcuno ha scritto «9,4»): Excel ne mostra solo la parte dopo
    // la virgola come ora, e così fa il lettore di riferimento. Sono una decina di celle su 55.000: gli orari fuori ordine
    // (E1 ≤ U1 ≤ E2 ≤ U2) restano comunque fuori dalla giornata tipo.
    if (!Number.isFinite(v) || v < 0) return null;
    const m = Math.round((v % 1) * 1440);
    return m < 1440 ? m : 0;
  }
  const m = /^\s*(\d{1,2})[:.](\d{2})/.exec(String(v));
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Il tipo di file dai nomi dei fogli e dalle prime righe del primo foglio (mai dal nome del file). */
export function classificaXlsx(fogli: readonly string[], primeRighe: readonly Cella[][]): TipoXlsx | null {
  if (fogli.includes("LOG_GIORNALIERO")) return "LOG_GIORNALIERO";
  if (fogli.includes("Stato parco")) return "STATO_PARCO";
  const piatto = primeRighe.slice(0, 8).map((r) => r.slice(0, 24).map(norm).join(" | ")).join(" | ");
  if (piatto.includes("AUTISTI INDETERMINATI") && piatto.includes("MEZZI USCITI")) return "REPORT_GIORNALIERO";
  // da dicembre 2026 GLS manda il file anche senza il titolo: si riconosce dalle righe «TOTALE GRUPPO» e «SEDE PUNTO DEST»
  if (piatto.includes("PREVISIONE VOLUMI") || (piatto.includes("TOTALE GRUPPO") && piatto.includes("SEDE PUNTO") && piatto.includes("SPEDIZIONI"))) return "FORECAST_GLS";
  return null;
}
/** Il foglio da leggere per ogni tipo (null = il primo del file). */
export const FOGLIO_DI: Record<TipoXlsx, string | null> = { LOG_GIORNALIERO: "LOG_GIORNALIERO", REPORT_GIORNALIERO: "Foglio1", FORECAST_GLS: null, STATO_PARCO: "Stato parco" };

// ------------------------------------------------------------------ REPORT GIORNALIERO
// Foglio «Foglio1»: una riga di gruppi, una di intestazioni, poi una riga per giorno. Due gruppi hanno le stesse intestazioni
// (VAN L2H2, CASSONATI, SPONDA, MOTRICI): le colonne si leggono PER POSIZIONE.
const REPORT_COLONNE = [
  ["data", "DATA"], ["giri_report", "GIRI"], ["aut_indeterminati", "AUTISTI INDETERMINATI"], ["aut_determinati", "AUTISTI DETERMINATI"],
  ["malattie", "MALATTIE"], ["ferie", "FERIE"], ["permessi", "PERMESSI"], ["altro", "ALTRO"], ["tot_autisti", "TOT AUTISTI"],
  ["mezzi_van", "VAN L2H2"], ["mezzi_cassonati", "CASSONATI"], ["mezzi_sponda", "SPONDA"], ["mezzi_motrici", "MOTRICI"], ["tot_mezzi", "TOT MEZZI"],
  ["merce_van", "VAN L2H2"], ["merce_cassonati", "CASSONATI"], ["merce_sponda", "SPONDA"], ["merce_motrici", "MOTRICI"], ["tot_merce_uscita", "TOT MERCE USCITA"],
  ["backlog_9002", "9002"], ["mancanze", "MANCANZE"], ["note", "NOTE"], ["uscita", "USCITA"], ["rientri", "RIENTRI"],
] as const;
type CampoReport = Exclude<(typeof REPORT_COLONNE)[number][0], "data" | "note" | "mancanze">;
export const CAMPI_REPORT = REPORT_COLONNE.map((c) => c[0]).filter((c): c is CampoReport => c !== "data" && c !== "note" && c !== "mancanze");
export type RigaReport = { data: string; note: string | null; mancanze: string | null } & Record<CampoReport, number | null>;
export type ReportGiornaliero = { tipo: "REPORT_GIORNALIERO"; righe: RigaReport[]; avvisi: string[] };

/** Si tengono solo i giorni con almeno un dato (il foglio ha già le date future, vuote). Un valore null è «non compilato», diverso da 0. */
export function leggiReportGiornaliero(m: readonly Cella[][]): ReportGiornaliero {
  const attese = REPORT_COLONNE.map((c) => c[1]);
  const ih = m.slice(0, 8).findIndex((r) => norm(r[0]) === "DATA" && norm(r[1]) === "GIRI");
  if (ih < 0) throw new Error("REPORT GIORNALIERO: non trovo la riga delle intestazioni (DATA, GIRI, …)");
  const h = attese.map((_, i) => norm(m[ih][i]));
  const diverse = attese.map((a, i) => (h[i] === a ? null : `colonna ${i + 1}: mi aspetto «${a}», trovo «${h[i]}»`)).filter(Boolean);
  if (diverse.length) throw new Error(`REPORT GIORNALIERO: le colonne non sono quelle attese (${diverse.slice(0, 3).join("; ")})`);
  const out: ReportGiornaliero = { tipo: "REPORT_GIORNALIERO", righe: [], avvisi: [] };
  const viste = new Set<string>();
  for (const r of m.slice(ih + 1)) {
    const d = dataCella(r[0]);
    if (!d) continue;
    const rec = { data: d, note: null, mancanze: null } as RigaReport;
    REPORT_COLONNE.forEach(([campo], i) => {
      if (campo === "data") return;
      const v = r[i];
      if (campo === "note" || campo === "mancanze") rec[campo] = v === null || v === undefined ? null : String(v).trim() || null;
      else rec[campo] = interoCella(v);
    });
    if (rec.note === null && rec.mancanze === null && CAMPI_REPORT.every((c) => rec[c] === null)) continue;
    if (viste.has(d)) { out.avvisi.push(`il ${d} è scritto due volte: tengo la prima riga`); continue; }
    viste.add(d);
    out.righe.push(rec);
  }
  return out;
}
/** Il giorno è compilato? Sì se ha i giri o l'organico (le righe future hanno solo i totali a zero delle formule). */
export const reportCompilato = (r: Pick<RigaReport, "giri_report" | "tot_autisti">) => !!r.giri_report || !!r.tot_autisti;

export type EsitoLettore = { ok: boolean; falliti: string[]; note: string[] };
const giorniScritti = (g: string[]) => (g.length <= 4 ? g.map((d) => `${d.slice(8)}/${d.slice(5, 7)}`).join(", ") : `${g.length} giorni`);
/**
 * C1: TOT AUTISTI = indeterminati + determinati + malattie + ferie + permessi + altro (è l'organico del giorno, assenti
 * compresi). C2: TOT MEZZI = somma dei 4 tipi. Dove non torna si segnala, non si corregge e non si blocca.
 */
export function controlliReport(o: ReportGiornaliero): EsitoLettore {
  const sei = ["aut_indeterminati", "aut_determinati", "malattie", "ferie", "permessi", "altro"] as const;
  const e1 = o.righe.filter((r) => r.tot_autisti && r.aut_indeterminati !== null && r.tot_autisti !== sei.reduce((t, k) => t + (r[k] ?? 0), 0)).map((r) => r.data);
  const e2 = o.righe.filter((r) => r.tot_mezzi !== null && r.tot_mezzi !== (["mezzi_van", "mezzi_cassonati", "mezzi_sponda", "mezzi_motrici"] as const).reduce((t, k) => t + (r[k] ?? 0), 0)).map((r) => r.data);
  const note = [...o.avvisi];
  if (e1.length) note.push(`il totale degli autisti non è la somma delle sue voci in ${giorniScritti(e1)}`);
  if (e2.length) note.push(`il totale dei mezzi non è la somma dei quattro tipi in ${giorniScritti(e2)}`);
  return { ok: o.righe.length > 0, falliti: o.righe.length ? [] : ["Nel report non c'è nessun giorno compilato."], note };
}

// ------------------------------------------------------------------ LOG GIORNALIERO
// Foglio «LOG_GIORNALIERO»: intestazione nelle prime righe, poi una riga per palmare (COD = PDA), giorno e giro.
const LOG_COLONNE = ["DATA", "COD", "DRIVER", "TARGA", "COD.ZONA", "GIRO", "ENTRATA 1", "USCITA 1", "ENTRATA 2", "USCITA 2", "DURATA GIRO", "TEMPO IN GIRO", "TEMPO CARICO", "KM"];
/** E1 = arrivo in magazzino, U1 = partenza, E2 = rientro, U2 = fine giro: minuti dall'inizio del giorno. */
export type RigaLog = { data: string; pda: number; giro: number; targa: string | null; zona: string | null; e1: number | null; u1: number | null; e2: number | null; u2: number | null; km: number | null };
export type LogGiornaliero = { tipo: "LOG_GIORNALIERO"; righe: RigaLog[]; anomalie: { senza_targa: number; orari_non_validi: number; cod_non_numerico: number } };

/** Le righe del log con una data, dopo aver controllato l'intestazione; `pda` null = il codice non è un numero (riga da saltare). */
export function corpoLog(m: readonly Cella[][]): { data: string; pda: number | null; targa: string | null; celle: Cella[] }[] {
  const ih = m.slice(0, 10).findIndex((r) => norm(r[0]) === "DATA" && norm(r[1]) === "COD");
  if (ih < 0) throw new Error("LOG: non trovo la riga delle intestazioni (DATA, COD, …) nelle prime 10 righe");
  const h = LOG_COLONNE.map((_, i) => norm(m[ih][i]));
  if (h.join("|") !== LOG_COLONNE.join("|")) throw new Error(`LOG: le colonne non sono quelle attese (trovo ${h.filter(Boolean).slice(0, 14).join(", ")})`);
  return m.slice(ih + 1).flatMap((celle) => { const data = dataCella(celle[0]); return data ? [{ data, pda: interoCella(celle[1]), targa: norm(celle[3]).replace(/[^A-Z0-9]/g, "") || null, celle }] : []; });
}
/** Le durate NON si leggono dal file (lì sono formule): si ricalcolano dagli orari. */
export function leggiLogGiornaliero(m: readonly Cella[][]): LogGiornaliero {
  const out: LogGiornaliero = { tipo: "LOG_GIORNALIERO", righe: [], anomalie: { senza_targa: 0, orari_non_validi: 0, cod_non_numerico: 0 } };
  for (const { data, pda, targa, celle: r } of corpoLog(m)) {
    if (pda === null) { out.anomalie.cod_non_numerico++; continue; }
    if (!targa) out.anomalie.senza_targa++;
    const ora = (i: number) => { const v = oraCella(r[i]); if (r[i] !== null && r[i] !== undefined && r[i] !== "" && v === null) out.anomalie.orari_non_validi++; return v; };
    out.righe.push({ data, pda, giro: interoCella(r[5]) || 1, targa, zona: norm(r[4]) || null, e1: ora(6), u1: ora(7), e2: ora(8), u2: ora(9), km: interoCella(r[13]) });
  }
  return out;
}
export function controlliLog(o: LogGiornaliero): EsitoLettore {
  const chiavi = new Set(o.righe.map((r) => `${r.data}|${r.pda}|${r.giro}`));
  const doppie = o.righe.length - chiavi.size, a = o.anomalie, note: string[] = [];
  if (a.senza_targa) note.push(`${a.senza_targa} ${a.senza_targa === 1 ? "riga senza targa" : "righe senza targa"}`);
  if (a.orari_non_validi) note.push(`${a.orari_non_validi} ${a.orari_non_validi === 1 ? "orario illeggibile" : "orari illeggibili"}`);
  if (a.cod_non_numerico) note.push(`${a.cod_non_numerico} ${a.cod_non_numerico === 1 ? "riga saltata perché il codice non è un numero" : "righe saltate perché il codice non è un numero"}`);
  if (doppie) note.push(`${doppie} ${doppie === 1 ? "riga con lo stesso giorno, palmare e giro di un'altra" : "righe con lo stesso giorno, palmare e giro di un'altra"}`);
  return { ok: o.righe.length > 0, falliti: o.righe.length ? [] : ["Nel log non c'è nessuna riga con la data e il codice del palmare."], note };
}

// ------------------------------------------------------------------ FORECAST GLS
// «Previsione Volumi per data prevista consegna»: una riga per sede, una colonna per giorno. La riga con le date è quella
// che in colonna A ha «SEDE PUNTO».
export type ForecastGls = { tipo: "FORECAST_GLS"; sede: string; righe: { data: string; fcast: number }[] };
export function leggiForecastGls(m: readonly Cella[][], sede = "E3"): ForecastGls {
  const ih = m.slice(0, 30).findIndex((r) => /^SEDE PUNTO( DEST\.?)?$/.test(norm(r[0])));
  if (ih < 0) throw new Error("FORECAST: non trovo la riga «SEDE PUNTO»");
  const riga = m.slice(ih + 1).find((r) => norm(r[0]) === sede.toUpperCase());
  if (!riga) throw new Error(`FORECAST: nel file non c'è la sede ${sede}`);
  const out: ForecastGls = { tipo: "FORECAST_GLS", sede, righe: [] };
  m[ih].forEach((c, j) => {
    const d = dataCella(c), v = riga[j];
    if (d && typeof v === "number" && Number.isFinite(v)) out.righe.push({ data: d, fcast: Math.round(v) });
  });
  return out;
}
export function controlliForecast(o: ForecastGls): EsitoLettore {
  const date = o.righe.map((r) => r.data), doppie = date.length - new Set(date).size;
  const falliti: string[] = [];
  if (!date.length) falliti.push("Nel file non c'è nessun giorno con la previsione.");
  if (doppie) falliti.push(`Lo stesso giorno compare ${doppie + 1} volte.`);
  return { ok: !falliti.length, falliti, note: [] };
}

// ------------------------------------------------------------------ STATO PARCO
export const TIPI_MEZZO = ["FURGONE", "ELETTRICO", "CASSONATO", "SPONDA", "MOTRICE"] as const;
export type TipoMezzo = (typeof TIPI_MEZZO)[number];
/** Solo targa e tipo (colonna PARK): le altre colonne del file, PIN delle carte compresi, non si leggono. */
export function leggiStatoParco(m: readonly Cella[][]): { righe: { targa: string; tipo: TipoMezzo | null }[]; avvisi: string[] } {
  const ih = m.slice(0, 12).findIndex((r) => r.map(norm).includes("TARGA") && r.map(norm).includes("PARK"));
  if (ih < 0) throw new Error("STATO PARCO: non trovo l'intestazione con TARGA e PARK");
  const h = m[ih].map(norm), it = h.indexOf("TARGA"), ip = h.indexOf("PARK");
  const out = { righe: [] as { targa: string; tipo: TipoMezzo | null }[], avvisi: [] as string[] };
  const viste = new Set<string>();
  for (const r of m.slice(ih + 1)) {
    const targa = norm(r[it]).replace(/[^A-Z0-9]/g, "");
    if (!targa) continue;
    const t = norm(r[ip]);
    const tipo = (TIPI_MEZZO as readonly string[]).includes(t) ? (t as TipoMezzo) : null;
    if (!tipo) out.avvisi.push(`${targa}: tipo «${t}» non previsto`);
    if (viste.has(targa)) { out.avvisi.push(`${targa}: scritta due volte, tengo la prima`); continue; }
    viste.add(targa);
    out.righe.push({ targa, tipo });
  }
  return out;
}
