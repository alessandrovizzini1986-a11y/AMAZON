/**
 * Registro dei certificati di malattia (file «Malattie MM_Vn», titolare 19/12/2026): l'elenco dei certificati INPS di
 * tutta l'azienda, tutti i clienti. Qui si leggono **solo le righe delle nostre station** (le 7 Amazon e GLS Castel
 * Maggiore): le altre si contano e basta, non lasciano mai il browser. Niente diagnosi: il file non le ha.
 *
 * Ogni file è cumulativo dentro il mese (V1, V2…): la chiave è il numero del certificato, una riga già salvata non
 * cambia. Regole pure, nessuna lettura qui.
 */
import { DS_FATTURATO } from "@/domain/fatture/fatturato";

export type TipoCertificato = "INIZIO" | "CONT" | "RICAD" | "RICOVERO" | "";
export type Certificato = {
  numero: string; cf: string; nome: string; matricola: string; station: string;
  inizio: string; fine: string | null; rilascio: string | null; prognosiClinica: string | null; tipo: TipoCertificato;
};

export const NOME_TIPO: Record<TipoCertificato, string> = { INIZIO: "inizio", CONT: "continuazione", RICAD: "ricaduta", RICOVERO: "ricovero", "": "non indicato" };
export const STATION_CERTIFICATI = [...DS_FATTURATO, "GLS"];

/**
 * La station di un appalto, solo per i nostri: «… AMAZON SIC DLO2» → DLO2; «CASTEL MAGGIORE_GENERAL LOGISTICS…» → GLS
 * (GLS Bologna: le altre sedi GLS non sono nostre). Tutto il resto è di altri clienti: null.
 */
export function stationDiAppalto(appalto: string): string | null {
  const a = appalto.toUpperCase().replace(/\s+/g, " ").trim();
  const m = /\bAMAZON\b.*\bSIC (D[A-Z]{2}\d)\b/.exec(a);
  if (m) return DS_FATTURATO.includes(m[1]) ? m[1] : null;
  return /^CASTEL MAGGIORE[ _-]+GENERAL LOGISTICS/.test(a) ? "GLS" : null;
}

/** Primo e ultimo giorno di un mese «AAAA-MM». */
export function estremiMese(mese: string): { primo: string; ultimo: string } {
  const a = Number(mese.slice(0, 4)), m = Number(mese.slice(5, 7));
  return { primo: `${mese}-01`, ultimo: new Date(Date.UTC(a, m, 0, 12)).toISOString().slice(0, 10) };
}
const piu = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const giorni = (da: string, a: string) => Math.round((Date.parse(a + "T12:00:00Z") - Date.parse(da + "T12:00:00Z")) / 864e5);

/** Una data del file: cella data di Excel, «2026-10-28…», «28/10/2026» o il numero seriale di Excel. */
export function dataCella(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : new Date(v.getTime() + 12 * 3600e3).toISOString().slice(0, 10);
  if (typeof v === "number" && v > 30000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5) + 12 * 3600e3).toISOString().slice(0, 10);
  const s = String(v ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s); if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

function tipoCella(v: unknown): TipoCertificato {
  const s = String(v ?? "").trim().toLowerCase();
  return s.startsWith("iniz") ? "INIZIO" : s.startsWith("cont") ? "CONT" : s.startsWith("ricad") ? "RICAD" : s.startsWith("ricov") ? "RICOVERO" : "";
}

const norm = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z]/g, "");
// le colonne si riconoscono dal titolo, non dalla posizione
const COLONNE = { nome: /^lavoratore/, matricola: /^matr/, appalto: /^appalto/, numero: /^numcert/, cf: /^codicefiscale/, inizio: /^iniziomalattia/, fine: /^finemalattia/, rilascio: /^datarilascio/, prognosi: /^prognosiclinica/, tipo: /^inizcont/ } as const;
type Col = keyof typeof COLONNE;

function intestazione(rows: unknown[][]): { riga: number; col: Record<Col, number> } | null {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const t = (rows[i] ?? []).map(norm), col = {} as Record<Col, number>;
    for (const k of Object.keys(COLONNE) as Col[]) col[k] = t.findIndex((x) => COLONNE[k].test(x));
    if (col.numero >= 0 && col.cf >= 0 && col.appalto >= 0 && col.inizio >= 0 && col.tipo >= 0) return { riga: i, col };
  }
  return null;
}

/** È il registro dei certificati di malattia? Lo dicono i titoli delle colonne (serve al riconoscimento dei file). */
export const isRegistroMalattie = (rows: unknown[][]) => intestazione(rows) !== null;

export type RegistroLetto = {
  nostri: Certificato[];
  /** righe di altri clienti: si contano soltanto */
  altri: number;
  /** righe nostre senza numero di certificato o senza data d'inizio: non si salvano */
  scartate: number;
  rilascioDa: string | null; rilascioA: string | null;
};

/** Legge un foglio del registro. Null se non è il registro. Lo stesso certificato scritto due volte conta una volta. */
export function leggiRegistro(rows: unknown[][]): RegistroLetto | null {
  const h = intestazione(rows);
  if (!h) return null;
  const per = new Map<string, Certificato>(); let altri = 0, scartate = 0;
  for (const r of rows.slice(h.riga + 1)) {
    if (!r || r.every((x) => x === null || x === undefined || x === "")) continue;
    const station = stationDiAppalto(String(r[h.col.appalto] ?? ""));
    if (!station) { altri++; continue; }
    const numero = String(r[h.col.numero] ?? "").trim(), inizio = dataCella(r[h.col.inizio]), cf = String(r[h.col.cf] ?? "").trim().toUpperCase();
    if (!numero || !inizio || !cf) { scartate++; continue; }
    per.set(numero, {
      numero, cf, station, inizio, nome: String(r[h.col.nome] ?? "").replace(/\s+/g, " ").trim(), matricola: h.col.matricola >= 0 ? String(r[h.col.matricola] ?? "").trim() : "",
      fine: h.col.fine >= 0 ? dataCella(r[h.col.fine]) : null, rilascio: h.col.rilascio >= 0 ? dataCella(r[h.col.rilascio]) : null,
      prognosiClinica: h.col.prognosi >= 0 ? dataCella(r[h.col.prognosi]) : null, tipo: tipoCella(r[h.col.tipo]),
    });
  }
  const nostri = [...per.values()], ril = nostri.map((c) => c.rilascio ?? c.inizio).sort();
  return { nostri, altri, scartate, rilascioDa: ril[0] ?? null, rilascioA: ril[ril.length - 1] ?? null };
}

/** Giorni della prognosi scritta sul certificato (dal primo all'ultimo giorno). Null se il certificato non ha la fine. */
export const prognosi = (c: Pick<Certificato, "inizio" | "fine">) => (c.fine ? giorni(c.inizio, c.fine) + 1 : null);

export type Assente = { cf: string; nome: string; station: string; dal: string; fino: string | null; tipo: TipoCertificato };
/**
 * Chi è in malattia in un giorno: per ogni persona vale l'ultimo certificato (per data d'inizio, poi di rilascio) che
 * copre quel giorno. «Dal» è l'inizio della catena (i certificati attaccati prima), «fino» la fine di quell'ultimo
 * certificato. Un certificato senza fine conta solo se è cominciato da non più di 30 giorni.
 */
export function assentiIl(certificati: Certificato[], giorno: string): Assente[] {
  const per = new Map<string, Certificato[]>();
  for (const c of certificati) per.set(c.cf, [...(per.get(c.cf) ?? []), c]);
  const out: Assente[] = [];
  for (const cs of per.values()) {
    cs.sort((a, b) => a.inizio.localeCompare(b.inizio) || (a.rilascio ?? "").localeCompare(b.rilascio ?? ""));
    const copre = cs.filter((c) => c.inizio <= giorno && (c.fine ? c.fine >= giorno : giorni(c.inizio, giorno) <= 30));
    const u = copre[copre.length - 1];
    if (!u) continue;
    // l'inizio della catena: certificati che finiscono il giorno prima (o si sovrappongono) vanno indietro
    let dal = u.inizio;
    for (let i = cs.indexOf(u) - 1; i >= 0; i--) { const c = cs[i]; if (c.fine && c.fine >= piu(dal, -1)) dal = c.inizio < dal ? c.inizio : dal; else break; }
    out.push({ cf: u.cf, nome: u.nome, station: u.station, dal, fino: u.fine, tipo: u.tipo });
  }
  return out.sort((a, b) => a.station.localeCompare(b.station) || (a.fino ?? "9").localeCompare(b.fino ?? "9") || a.nome.localeCompare(b.nome));
}

export type Intervallo = { da: string; a: string };
/**
 * Fino a dove arriva il registro e dove ha buchi: ogni file copre i certificati rilasciati tra il suo primo e il suo
 * ultimo giorno. Un buco = giorni di rilascio che nessun file copre (i certificati di quei giorni mancano).
 */
export function copertura(file: Intervallo[]): { tratti: Intervallo[]; buchi: Intervallo[]; finoAl: string | null; dal: string | null } {
  const ord = [...file].sort((a, b) => a.da.localeCompare(b.da)), tratti: Intervallo[] = [];
  for (const f of ord) { const u = tratti[tratti.length - 1]; if (u && f.da <= piu(u.a, 1)) u.a = f.a > u.a ? f.a : u.a; else tratti.push({ ...f }); }
  const buchi = tratti.slice(1).map((t, i) => ({ da: piu(tratti[i].a, 1), a: piu(t.da, -1) }));
  return { tratti, buchi, dal: tratti[0]?.da ?? null, finoAl: tratti[tratti.length - 1]?.a ?? null };
}

/**
 * Giorni da cui il registro non si aggiorna, e se si può ancora dire «oggi». Il titolare carica un file nuovo una volta a
 * settimana (22/12/2026: «sì, porta la soglia a 8 giorni»; prima erano 4, quando i file arrivavano due o tre volte a settimana).
 */
export const GIORNI_REGISTRO_FRESCO = 8;
export function freschezza(finoAl: string | null, oggi: string): { giorni: number | null; fresco: boolean } {
  if (!finoAl) return { giorni: null, fresco: false };
  const g = giorni(finoAl, oggi);
  return { giorni: g, fresco: g <= GIORNI_REGISTRO_FRESCO };
}

/**
 * Chi è in malattia oggi, detto con quello che il registro sa davvero: con un file a settimana i certificati si fermano quasi
 * sempre a qualche giorno fa, quindi «nessuno» e «N persone» valgono fino a quel giorno, non per oggi.
 */
export function fraseAssenti(quanti: number, finoAl: string, oggi: string): string {
  const fino = `${finoAl.slice(8)}/${finoAl.slice(5, 7)}`, aggiornato = finoAl >= oggi;
  const chi = quanti === 1 ? "1 persona" : `${quanti} persone`;
  if (aggiornato) return quanti ? `Oggi ${quanti === 1 ? "è" : "sono"} in malattia ${chi}.` : "Oggi non è in malattia nessuno.";
  return quanti
    ? `Oggi ${quanti === 1 ? "è" : "sono"} in malattia almeno ${chi}. I certificati arrivano fino al ${fino}: chi si è ammalato dopo non lo so.`
    : `Non lo so: i certificati arrivano fino al ${fino}. Di quelli che ho nessuno copre oggi, ma chi si è ammalato dopo non c'è.`;
}

export type TrackingMalattia = { cf: string; nome: string; station: string; oreMalattia: number };
export type RigaConfronto = { cf: string; nome: string; station: string; oreMalattia: number; giorniCertificati: number; certificati: number };
/**
 * Il tracking del mese (ore di malattia per persona) contro i certificati: chi ha malattia nel tracking e nessun
 * certificato che tocca il mese, e chi ha un certificato nel mese e zero ore di malattia nel tracking. Si guardano solo
 * le persone che sono nel tracking. I giorni certificati sono giorni di calendario dentro il mese (riposi compresi):
 * non si confrontano con le ore una per una.
 */
export function confrontoTracking(tracking: TrackingMalattia[], certificati: Certificato[], mese: string) {
  const { primo, ultimo } = estremiMese(mese);
  const per = new Map<string, { giorni: Set<string>; n: number }>();
  for (const c of certificati) {
    const fine = c.fine ?? c.inizio;
    if (c.inizio > ultimo || fine < primo) continue;
    const p = per.get(c.cf) ?? { giorni: new Set<string>(), n: 0 }; per.set(c.cf, p); p.n++;
    for (let d = c.inizio < primo ? primo : c.inizio; d <= (fine > ultimo ? ultimo : fine); d = piu(d, 1)) p.giorni.add(d);
  }
  const righe: RigaConfronto[] = tracking.filter((t) => t.cf).map((t) => ({ cf: t.cf.toUpperCase(), nome: t.nome, station: t.station, oreMalattia: t.oreMalattia, giorniCertificati: per.get(t.cf.toUpperCase())?.giorni.size ?? 0, certificati: per.get(t.cf.toUpperCase())?.n ?? 0 }));
  const ord = (a: RigaConfronto, b: RigaConfronto) => a.station.localeCompare(b.station) || a.nome.localeCompare(b.nome);
  return {
    primo, ultimo, persone: righe.length,
    conMalattia: righe.filter((r) => r.oreMalattia > 0).length, conCertificato: righe.filter((r) => r.certificati > 0).length,
    senzaCertificato: righe.filter((r) => r.oreMalattia > 0 && r.certificati === 0).sort(ord),
    senzaOre: righe.filter((r) => r.certificati > 0 && r.oreMalattia === 0).sort(ord),
  };
}

/** Il registro copre tutto il mese? Solo allora «nessun certificato» vuol dire davvero che non c'è. */
export function meseCoperto(tratti: Intervallo[], mese: string): boolean {
  const { primo, ultimo } = estremiMese(mese);
  return tratti.some((t) => t.da <= primo && t.a >= ultimo);
}

/** Malattie nuove (certificati di inizio) cominciate dopo l'ultimo mese che le buste coprono: non sono ancora in nessuna busta. */
export function nonAncoraInBusta(certificati: Certificato[], ultimoMeseInBusta: string | null) {
  const nuovi = certificati.filter((c) => c.tipo === "INIZIO" && (!ultimoMeseInBusta || c.inizio.slice(0, 7) > ultimoMeseInBusta));
  const per = new Map<string, { station: string; certificati: number; brevi: number; persone: Set<string> }>();
  for (const c of nuovi) { const p = per.get(c.station) ?? { station: c.station, certificati: 0, brevi: 0, persone: new Set<string>() }; per.set(c.station, p); p.certificati++; p.persone.add(c.cf); const g = prognosi(c); if (g !== null && g < 7) p.brevi++; }
  return { certificati: nuovi, station: [...per.values()].map((p) => ({ station: p.station, certificati: p.certificati, brevi: p.brevi, persone: p.persone.size })).sort((a, b) => Number(a.station === "GLS") - Number(b.station === "GLS") || a.station.localeCompare(b.station)) };
}
