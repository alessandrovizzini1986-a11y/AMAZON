/**
 * Verifica del tracking GLS di Castel Maggiore, come la "Verifica tracking" di Amazon ma con i file di GLS:
 *  - il file presenze ("GLS_Castel_Maggiore_-_Presenze_<MESE>_<AAAA>_Delivery.xlsx"), foglio "Presenze":
 *    una riga per persona e giorno con entrate, uscite, ore lavorate e giustificativi;
 *  - lo Zucchetti ("GLS_<AAAA>_<MM>_Castelmaggiore__Autisti.xlsm"), foglio "ORARI": l'orario standard di
 *    ogni dipendente, giorno per giorno (E1, U1, E2, U2);
 *  - l'export delle timbrature (Badgebox), fogli "Quantità verticali" e "Timbrature verticali".
 * Tre domande: le ore scritte tornano con l'orario di contratto? chi non timbra e quando? le ore imputate
 * sono quelle timbrate? Modulo puro: nessuna dipendenza dal server.
 */
import { at, isoOf, num, text, weekday, type Cell, type SheetGrid } from "@/domain/presenze/grid";
import { normCf } from "@/domain/costi/anagrafica";
import { MESI_IT, leggiAnagraficaGls } from "./presenze";
import { NOME_BADGEBOX } from "./badgebox";

const s = (v: Cell) => text(v).trim();
const r2 = (x: number) => Math.round(x * 100) / 100;
const isoData = (v: Cell): string | null => {
  if (v instanceof Date) return isoOf(v);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s(v));
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return /^\d{4}-\d{2}-\d{2}/.test(s(v)) ? s(v).slice(0, 10) : null;
};
/** Ora di una cella Excel in minuti dalla mezzanotte: orario (Date), frazione di giorno o testo "HH:MM". */
export function minutiDi(v: Cell): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return v.getUTCHours() * 60 + v.getUTCMinutes();
  if (typeof v === "number") return v >= 0 && v < 1 ? Math.round(v * 1440) : null;
  const m = /^(\d{1,2})[:.](\d{2})/.exec(s(v));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
export const hhmm = (min: number | null) => (min === null ? "" : `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`);
/** Ore tra entrata e uscita (se l'uscita è prima dell'entrata, è il giorno dopo). */
const durata = (e: number, u: number) => ((u >= e ? u - e : u + 1440 - e) / 60);

// ───────────────────────── File presenze: foglio "Presenze" (una riga per persona e giorno) ─────────────────────────

export const GIUSTIFICATIVI_GLS = ["Ferie", "Ex festività", "ROL", "Legge 104", "Permesso sindacale", "Malattia", "PNR", "Visita medica", "Donazione sangue", "Altri giustificativi"] as const;
export type GiustificativoGls = (typeof GIUSTIFICATIVI_GLS)[number];
/** Intestazioni del foglio (minuscole) → giustificativo. La colonna senza nome ("..") è "Altri giustificativi", come nel foglio del mese. */
const COL_GIUST: [RegExp, GiustificativoGls][] = [
  [/^ore ferie$/, "Ferie"], [/^ore ex fest/, "Ex festività"], [/^rol$/, "ROL"], [/^ore 104$/, "Legge 104"], [/^permesso sindacale$/, "Permesso sindacale"],
  [/^ore malattia$/, "Malattia"], [/^pnr$/, "PNR"], [/visita medica/, "Visita medica"], [/donazione sangue/, "Donazione sangue"], [/^\.+$|altri giustificativi/, "Altri giustificativi"],
];

export type GiornoGls = {
  cf: string; nome: string; tipo: "SIC" | "STD" | ""; mansione: string; pct: number | null; oreGiorno: number; data: string;
  /** entrate e uscite scritte nel file, in minuti dalla mezzanotte */
  e1: number | null; u1: number | null; e2: number | null; u2: number | null;
  oreLavorate: number; giustificativi: Partial<Record<GiustificativoGls, number>>; oreExtra: number; festivo: boolean; cessato: boolean; riga: number;
  /** avviso scritto dal file nella colonna "CHECK RIPOSO" */
  checkRiposo: string;
};
export type GiornalieroGls = { mese: string; giorni: GiornoGls[]; date: string[] };

export const isGiornalieroGls = (sheets: SheetGrid[]) => sheets.some((w) => w.name.trim().toLowerCase() === "presenze" && w.rows.slice(0, 4).some((r) => r.some((v) => s(v).toLowerCase() === "ore lavorate")));

export function leggiGiornalieroGls(sheets: SheetGrid[], mese: string): GiornalieroGls {
  const ws = sheets.find((w) => w.name.trim().toLowerCase() === "presenze");
  if (!ws) throw new Error('Nel file presenze di GLS non trovo il foglio «Presenze».');
  const hr = ws.rows.slice(0, 5).findIndex((r) => r.some((v) => s(v).toLowerCase() === "codice fiscale") && r.some((v) => s(v).toLowerCase() === "ore lavorate"));
  if (hr < 0) throw new Error('Nel foglio «Presenze» non trovo i titoli delle colonne (Codice fiscale … Ore lavorate).');
  const h = ws.rows[hr].map((v) => s(v).toLowerCase().replace(/\s+/g, " "));
  const c = (...n: string[]) => h.findIndex((x) => n.includes(x));
  const k = { tipo: c("sic/std"), mans: c("man.", "mansione"), pct: c("pt/ft"), og: c("ore giorno"), data: c("data"), cf: c("codice fiscale"), nome: c("nome e cognome"), dec: c("ore decimale"), extra: c("ore extra"), riposo: c("check riposo"), stato: c("status"), tg: c("tipo giorno quota diurna") };
  const manca = (["data", "cf", "dec"] as const).filter((x) => k[x] < 0);
  if (manca.length) throw new Error(`Nel foglio «Presenze» mancano delle colonne (${manca.join(", ")}).`);
  // le quattro colonne orario si chiamano "ENTRATA 1, USCITA 1, ENTRATA 1, USCITA 1": valgono per posizione
  const orari = h.map((x, i) => (/^(entrata|uscita)/.test(x) ? i : -1)).filter((i) => i >= 0).slice(0, 4);
  if (orari.length < 4) throw new Error('Nel foglio «Presenze» mancano le colonne di entrata e uscita.');
  const giust = h.map((x, i) => [i, COL_GIUST.find(([re]) => re.test(x))?.[1]] as const).filter((x): x is readonly [number, GiustificativoGls] => !!x[1] && x[0] > orari[3] && (k.extra < 0 || x[0] < k.extra));
  // il nome nel foglio è una formula: quando non si legge, vale quello dell'Anagrafica
  const anag = new Map<string, string>();
  try { for (const a of leggiAnagraficaGls(sheets)) anag.set(a.cf, `${a.cognome} ${a.nome}`.trim()); } catch { /* file senza Anagrafica: restano i nomi del foglio */ }
  const nomeDi = (cf: string, v: Cell) => { const t = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : ""; return anag.get(cf) || t || cf; };
  const giorni: GiornoGls[] = [];
  for (let r = hr + 1; r < ws.rows.length; r++) {
    const cf = normCf(s(at(ws, r, k.cf))), data = isoData(at(ws, r, k.data));
    if (!cf || !data?.startsWith(mese)) continue;
    const [e1, u1, e2, u2] = orari.map((i) => minutiDi(at(ws, r, i)));
    const g: Partial<Record<GiustificativoGls, number>> = {};
    for (const [i, nome] of giust) { const v = num(at(ws, r, i)); if (v) g[nome] = r2((g[nome] ?? 0) + v); }
    const tipo = s(at(ws, r, k.tipo)).toUpperCase(), pct = k.pct >= 0 && s(at(ws, r, k.pct)) !== "" ? num(at(ws, r, k.pct)) : null;
    const riposo = k.riposo >= 0 ? s(at(ws, r, k.riposo)) : "";
    giorni.push({
      cf, nome: nomeDi(cf, k.nome >= 0 ? at(ws, r, k.nome) : null), tipo: tipo === "SIC" || tipo === "STD" ? tipo : "", mansione: k.mans >= 0 ? s(at(ws, r, k.mans)) : "",
      pct: pct === null ? null : pct > 1 ? pct / 100 : pct, oreGiorno: k.og >= 0 ? num(at(ws, r, k.og)) : 0, data, e1, u1, e2, u2,
      oreLavorate: r2(num(at(ws, r, k.dec))), giustificativi: g, oreExtra: k.extra >= 0 ? r2(num(at(ws, r, k.extra))) : 0,
      festivo: k.tg >= 0 && s(at(ws, r, k.tg)).toLowerCase() === "festivo" && weekday(data) < 5, cessato: k.stato >= 0 && s(at(ws, r, k.stato)).toLowerCase() === "cessato", riga: r + 1,
      checkRiposo: riposo.startsWith("#") ? "" : riposo,
    });
  }
  if (!giorni.length) throw new Error(`Nel foglio «Presenze» non c'è niente di ${MESI_IT[Number(mese.slice(5)) - 1].toLowerCase()}.`);
  return { mese, giorni, date: [...new Set(giorni.map((x) => x.data))].sort() };
}

// ───────────────────────── Zucchetti: orario standard per dipendente e giorno ─────────────────────────

export type GiornoStandard = { e1: number | null; u1: number | null; e2: number | null; u2: number | null; ore: number };
export type PersonaZucchetti = { matricola: string; cf: string; nome: string; pct: number | null; giorni: Record<string, GiornoStandard> };
export type Zucchetti = { mese: string; persone: PersonaZucchetti[]; date: string[] };

const rigaTestataZ = (ws: SheetGrid) => ws.rows.slice(0, 6).findIndex((r) => r.some((v) => s(v).toUpperCase() === "MATR") && r.some((v) => s(v).toUpperCase() === "VERSO"));
export const isZucchetti = (sheets: SheetGrid[]) => sheets.some((w) => rigaTestataZ(w) >= 0);

export function leggiZucchetti(sheets: SheetGrid[]): Zucchetti {
  const ws = sheets.find((w) => rigaTestataZ(w) >= 0);
  if (!ws) throw new Error("Non sembra uno Zucchetti: non trovo le colonne MATR e VERSO.");
  const hr = rigaTestataZ(ws), h = ws.rows[hr];
  const c = (n: string) => h.findIndex((v) => s(v).toUpperCase() === n);
  const k = { matr: c("MATR"), cf: c("CODICE FISCALE"), nome: c("COGNOME NOME"), pt: c("%PT"), verso: c("VERSO") };
  if (k.cf < 0) throw new Error('Nello Zucchetti manca la colonna «CODICE FISCALE».');
  const cols: { c: number; d: string }[] = [];
  h.forEach((v, i) => { const d = i > k.verso ? isoData(v) : null; if (d) cols.push({ c: i, d }); });
  if (!cols.length) throw new Error("Nello Zucchetti mancano le colonne dei giorni.");
  const mese = cols[0].d.slice(0, 7);
  const per = new Map<string, PersonaZucchetti & { versi: Record<string, (number | null)[]> }>();
  for (let r = hr + 1; r < ws.rows.length; r++) {
    const cf = normCf(s(at(ws, r, k.cf))), verso = s(at(ws, r, k.verso)).toUpperCase();
    if (!cf || !["E1", "U1", "E2", "U2"].includes(verso)) continue;
    const pt = k.pt >= 0 && s(at(ws, r, k.pt)) !== "" ? num(at(ws, r, k.pt)) : null;
    const p = per.get(cf) ?? { matricola: s(at(ws, r, k.matr)), cf, nome: k.nome >= 0 ? s(at(ws, r, k.nome)) : "", pct: pt === null ? null : pt > 1 ? pt / 100 : pt, giorni: {}, versi: {} };
    p.versi[verso] = cols.map((x) => minutiDi(at(ws, r, x.c)));
    per.set(cf, p);
  }
  const persone = [...per.values()].map(({ versi, ...p }) => {
    cols.forEach((x, i) => {
      const [e1, u1, e2, u2] = ["E1", "U1", "E2", "U2"].map((v) => versi[v]?.[i] ?? null);
      const ore = (e1 !== null && u1 !== null ? durata(e1, u1) : 0) + (e2 !== null && u2 !== null ? durata(e2, u2) : 0);
      if (ore > 0) p.giorni[x.d] = { e1, u1, e2, u2, ore: r2(ore) };
    });
    return p;
  });
  return { mese, persone, date: cols.map((x) => x.d) };
}

/** I versi di una persona nello Zucchetti: le quattro righe dell'orario e la riga del totale. */
export type VersoZucchetti = "E1" | "U1" | "E2" | "U2" | "TOTALE";
/**
 * Dove sta ogni cella dello Zucchetti (indici della griglia, da zero): per chi deve scriverci dentro
 * (`src/domain/gls/compilaZucchetti.ts`). Stessa lettura della testata di `leggiZucchetti`.
 */
export type MappaZucchetti = { foglio: string; righe: Record<string, Partial<Record<VersoZucchetti, number>>>; colonne: { d: string; c: number }[] };
export function mappaZucchetti(sheets: SheetGrid[]): MappaZucchetti {
  const ws = sheets.find((w) => rigaTestataZ(w) >= 0);
  if (!ws) throw new Error("Non sembra uno Zucchetti: non trovo le colonne MATR e VERSO.");
  const hr = rigaTestataZ(ws), h = ws.rows[hr];
  const c = (n: string) => h.findIndex((v) => s(v).toUpperCase() === n);
  const k = { cf: c("CODICE FISCALE"), verso: c("VERSO") };
  if (k.cf < 0) throw new Error('Nello Zucchetti manca la colonna «CODICE FISCALE».');
  const colonne: MappaZucchetti["colonne"] = [];
  h.forEach((v, i) => { const d = i > k.verso ? isoData(v) : null; if (d) colonne.push({ d, c: i }); });
  const righe: MappaZucchetti["righe"] = {};
  for (let r = hr + 1; r < ws.rows.length; r++) {
    const cf = normCf(s(at(ws, r, k.cf))), verso = s(at(ws, r, k.verso)).toUpperCase();
    if (!cf || !["E1", "U1", "E2", "U2", "TOTALE"].includes(verso)) continue;
    (righe[cf] ??= {})[verso as VersoZucchetti] ??= r;
  }
  return { foglio: ws.name, righe, colonne };
}

// ───────────────────────── Timbrature: una riga per timbratura ─────────────────────────

export type Timbratura = { min: number; verso: "E" | "U"; nota: string };
export type PersonaTimbrature = { cf: string; nome: string; giorni: Record<string, Timbratura[]> };
export type Timbrature = { mese: string; persone: PersonaTimbrature[] };

const foglioTv = (sheets: SheetGrid[]) => sheets.find((w) => w.name.trim().toLowerCase().startsWith("timbrature vert"));
export const isTimbrature = (sheets: SheetGrid[]) => !!foglioTv(sheets);

/** Tutte le timbrature del mese, per codice fiscale (l'export contiene anche le station Amazon: si filtra dopo, per persona). */
export function leggiTimbrature(sheets: SheetGrid[], mese: string): Timbrature {
  const tv = foglioTv(sheets);
  if (!tv) throw new Error('Nel file delle timbrature non trovo il foglio «Timbrature verticali».');
  const th = tv.rows.slice(0, 15).findIndex((r) => r.some((v) => s(v).toLowerCase() === "codice") && r.some((v) => s(v).toLowerCase() === "v"));
  if (th < 0) throw new Error('Nel foglio «Timbrature verticali» non trovo i titoli delle colonne (Codice, D, H, V).');
  const h = tv.rows[th].map((v) => s(v).toLowerCase());
  const k = { nome: h.indexOf("nome"), cog: h.indexOf("cognome"), cf: h.indexOf("codice"), d: h.indexOf("d"), h: h.indexOf("h"), v: h.indexOf("v"), nota: h.indexOf("note") };
  const per = new Map<string, PersonaTimbrature>();
  for (let r = th + 1; r < tv.rows.length; r++) {
    const cf = normCf(s(at(tv, r, k.cf))), d = isoData(at(tv, r, k.d)), min = minutiDi(at(tv, r, k.h)), v = s(at(tv, r, k.v)).toUpperCase();
    if (!cf || !d?.startsWith(mese) || min === null || (v !== "E" && v !== "U")) continue;
    const p = per.get(cf) ?? { cf, nome: `${s(at(tv, r, k.cog))} ${s(at(tv, r, k.nome))}`.trim(), giorni: {} };
    (p.giorni[d] ??= []).push({ min, verso: v, nota: k.nota >= 0 ? s(at(tv, r, k.nota)) : "" });
    per.set(cf, p);
  }
  for (const p of per.values()) for (const d of Object.keys(p.giorni)) p.giorni[d].sort((a, b) => a.min - b.min || (a.verso === b.verso ? 0 : a.verso === "E" ? -1 : 1));
  return { mese, persone: [...per.values()] };
}

/**
 * Timbrature ripetute o sbagliate, sistemate prima di contare le ore:
 *  - entrata e uscita nello stesso minuto sono un tocco solo (il lettore le registra tutte e due): vale come
 *    entrata se la persona è fuori, come uscita se è dentro;
 *  - un'uscita premuta per sbaglio subito prima dell'entrata si ignora;
 *  - più entrate di fila contano come la prima, più uscite di fila come l'ultima.
 */
export function senzaDoppie(grezze: Timbratura[], sbaglioMin = 3): Timbratura[] {
  type Tocco = { min: number; verso: "E" | "U" | "?"; nota: string };
  const tocchi: Tocco[] = [];
  for (let i = 0; i < grezze.length; i++) {
    const x = grezze[i], y = grezze[i + 1];
    if (x.verso === "E" && y?.verso === "U" && y.min - x.min <= 1) {
      tocchi.push({ ...x, verso: "?" });
      while (grezze[i + 1] && grezze[i + 1].min - x.min <= 1) i++; // tutte le registrazioni dello stesso tocco
    }
    else tocchi.push(x);
  }
  const out: Timbratura[] = [];
  let dentro = false;
  tocchi.forEach((x, i) => {
    const dopo = tocchi[i + 1];
    if (x.verso === "U" && !dentro && dopo && dopo.verso !== "U" && dopo.min - x.min <= sbaglioMin) return;
    const verso = x.verso === "?" ? (dentro ? "U" : "E") : x.verso, u = out[out.length - 1];
    if (u && u.verso === verso) { if (verso === "U") out[out.length - 1] = { ...x, verso }; }
    else out.push({ ...x, verso });
    dentro = verso === "E";
  });
  return out;
}

/**
 * Ore timbrate in un giorno: somma delle coppie entrata → uscita, pause comprese se non sono timbrate ("lorde").
 * `dispari` = manca un'entrata o un'uscita: le ore non si possono calcolare.
 */
export function oreTimbrate(grezze: Timbratura[]): { ore: number | null; coppie: number; dispari: boolean; da: number | null; a: number | null } {
  const t = senzaDoppie(grezze);
  if (!t.length) return { ore: null, coppie: 0, dispari: false, da: null, a: null };
  let ore = 0, coppie = 0, aperta: number | null = null, dispari = false;
  for (const x of t) {
    if (x.verso === "E") { if (aperta !== null) dispari = true; aperta = x.min; }
    else if (aperta === null) dispari = true;
    else { ore += (x.min - aperta) / 60; coppie++; aperta = null; }
  }
  if (aperta !== null) dispari = true;
  return { ore: dispari ? null : r2(ore), coppie, dispari, da: t[0].min, a: t[t.length - 1].min };
}

// ───────────────────────── Log giornaliero: chi è uscito in giro, giorno per giorno ─────────────────────────

/** Una riga del log: un driver, un giorno, un giro. Il log non ha il codice fiscale: il driver si riconosce dal nome. */
export type GiroLog = { data: string; cod: string; driver: string; giro: number; e1: number | null; u2: number | null; durata: number | null; nota: string };
export type LogGls = { mese: string; giri: GiroLog[]; date: string[] };

const foglioLog = (sheets: SheetGrid[]) => sheets.find((w) => w.name.trim().toUpperCase() === "LOG_GIORNALIERO") ?? sheets.find((w) => rigaTestataLog(w) >= 0);
function rigaTestataLog(ws: SheetGrid) { return ws.rows.slice(0, 6).findIndex((r) => r.some((v) => s(v).toUpperCase() === "DRIVER") && r.some((v) => s(v).toUpperCase() === "DURATA GIRO")); }
export const isLogGls = (sheets: SheetGrid[]) => sheets.some((w) => w.name.trim().toUpperCase() === "LOG_GIORNALIERO" && rigaTestataLog(w) >= 0);

export function leggiLogGls(sheets: SheetGrid[], mese: string): LogGls {
  const ws = foglioLog(sheets);
  const hr = ws ? rigaTestataLog(ws) : -1;
  if (!ws || hr < 0) throw new Error('Nel log giornaliero non trovo il foglio «LOG_GIORNALIERO» con le colonne DRIVER e DURATA GIRO.');
  const h = ws.rows[hr].map((v) => s(v).toUpperCase());
  const c = (n: string) => h.indexOf(n);
  const k = { data: c("DATA"), cod: c("COD"), driver: c("DRIVER"), giro: c("GIRO"), e1: c("ENTRATA 1"), u1: c("USCITA 1"), e2: c("ENTRATA 2"), u2: c("USCITA 2"), durata: c("DURATA GIRO"), ass: c("ASSENTE"), chiusa: c("AZ.CHIUSA"), note: c("NOTE") };
  const giri: GiroLog[] = [];
  for (let r = hr + 1; r < ws.rows.length; r++) {
    const data = isoData(at(ws, r, k.data)), driver = s(at(ws, r, k.driver)).replace(/\s+/g, " ");
    if (!data?.startsWith(mese) || !driver) continue;
    const e1 = minutiDi(at(ws, r, k.e1)), u2 = minutiDi(at(ws, r, k.u2)) ?? minutiDi(at(ws, r, k.e2)) ?? minutiDi(at(ws, r, k.u1));
    const d = k.durata >= 0 ? minutiDi(at(ws, r, k.durata)) : null;
    giri.push({
      data, cod: s(at(ws, r, k.cod)), driver, giro: k.giro >= 0 ? num(at(ws, r, k.giro)) || 1 : 1, e1, u2,
      durata: d !== null && d > 0 ? r2(d / 60) : e1 !== null && u2 !== null && u2 > e1 ? r2((u2 - e1) / 60) : null,
      nota: [k.ass, k.chiusa, k.note].filter((i) => i >= 0).map((i) => s(at(ws, r, i))).filter(Boolean).join("; "),
    });
  }
  return { mese, giri, date: [...new Set(giri.map((g) => g.data))].sort() };
}

/** Nome senza accenti, spazi doppi e segni: per riconoscere un driver del log (nome spesso tagliato o scritto diverso) nel file presenze. */
export const nomeChiave = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();
/** Parole del nome senza doppie ("ROSSINI" = "ROSINI"), in ordine alfabetico: due scritture della stessa persona danno la stessa chiave. */
const paroleChiave = (n: string) => nomeChiave(n).split(" ").map((w) => w.replace(/(.)\1+/g, "$1")).sort();
const unaDifferenza = (a: string, b: string) => {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++d > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return d + (a.length - i) + (b.length - j) <= 1;
};
/** Il nome del log può essere quello della persona? Stesse parole (anche in altro ordine o tagliato), o una lettera di differenza. */
function nomiCompatibili(log: string, persona: string): "uguale" | "si" | "forse" | "no" {
  const l = paroleChiave(log), p = paroleChiave(persona), lc = l.join(""), pc = p.join("");
  if (lc === pc) return "uguale";
  if (unaDifferenza(lc, pc)) return "si";
  const ln = nomeChiave(log).replace(/ /g, ""), ordini = (() => { const w = nomeChiave(persona).split(" "); return [w.join(""), [...w.slice(1), w[0]].join(""), [w[w.length - 1], ...w.slice(0, -1)].join("")]; })();
  if (ln.length >= 8 && ordini.some((o) => o.startsWith(ln) || ln.startsWith(o))) return "si"; // nome tagliato dal log
  // stesso cognome e stesso primo nome, il resto diverso (un secondo nome scritto male): vale solo se tornano anche i giorni
  const wl = nomeChiave(log).split(" "), wp = nomeChiave(persona).split(" ");
  return wl.length >= 2 && wp.length >= 2 && wl[0] === wp[0] && wl[1] === wp[1] ? "forse" : "no";
}
/**
 * Abbina i driver del log alle persone del file presenze. Il log non ha il codice fiscale e scrive i nomi a mano,
 * quindi un driver è "un codice con un nome": si cerca chi ha un nome compatibile e, se sono più d'uno (omonimi) o il
 * nome torna solo in parte, decide chi ha lavorato negli stessi giorni. Chi resta incerto non si controlla e si elenca.
 */
export function abbinaLog(giri: Pick<GiroLog, "cod" | "driver" | "data">[], persone: { cf: string; nome: string; giorni: Set<string> }[]): { cf: Map<string, string>; senza: string[] } {
  const chiave = (g: Pick<GiroLog, "cod" | "driver">) => `${g.cod}|${paroleChiave(g.driver).join(" ")}`;
  const gruppi = new Map<string, { driver: string; giorni: Set<string> }>();
  for (const g of giri) { const k = chiave(g), x = gruppi.get(k) ?? { driver: g.driver.trim(), giorni: new Set<string>() }; x.giorni.add(g.data); gruppi.set(k, x); }
  const cf = new Map<string, string>(), senza = new Set<string>();
  for (const [k, x] of gruppi) {
    const cand = persone.map((p) => ({ p, come: nomiCompatibili(x.driver, p.nome), comuni: [...x.giorni].filter((d) => p.giorni.has(d)).length })).filter((c) => c.come !== "no");
    const uguali = cand.filter((c) => c.come === "uguale"), sicuri = uguali.length ? uguali : cand.filter((c) => c.come === "si");
    let scelto: string | null = null;
    if (sicuri.length === 1) scelto = sicuri[0].p.cf;
    else {
      // omonimi, o nome che torna solo in parte: vince chi ha lavorato in quasi tutti i giorni del log, se è uno solo
      const rosa = (sicuri.length ? sicuri : cand).sort((a, b) => b.comuni - a.comuni);
      if (rosa.length && rosa[0].comuni >= Math.max(1, Math.ceil(x.giorni.size * 0.8)) && (rosa.length === 1 || rosa[0].comuni > rosa[1].comuni)) scelto = rosa[0].p.cf;
    }
    if (scelto) cf.set(k, scelto); else senza.add(x.driver);
  }
  return { cf, senza: [...senza].sort() };
}
/** Chiave di un giro per cercare l'abbinamento fatto da `abbinaLog`. */
export const chiaveDriverLog = (g: Pick<GiroLog, "cod" | "driver">) => `${g.cod}|${paroleChiave(g.driver).join(" ")}`;

// ───────────────────────── La verifica ─────────────────────────

export type CodiceGls =
  | "VUOTO" // giorno di contratto senza ore e senza giustificativo
  | "MANCANO" // ore lavorate + giustificativi sotto l'orario di contratto
  | "TROPPE" // giustificativo intero e anche ore lavorate
  | "FUORI_CONTRATTO" // part-time che lavora in un giorno non di contratto: il file le conta come ordinarie
  | "ORARIO" // entrate e uscite incoerenti
  | "RIPOSO" // avviso del file sul riposo
  | "NON_IN_ZUCCHETTI" | "NON_IN_PRESENZE" | "PT_DIVERSO" // confronto con lo Zucchetti
  | "MAI_TIMBRA" | "NON_TIMBRA" | "TIMBRA_SENZA_ORE" | "DISPARI"
  | "ORE_SOPRA" // nel file più ore di quelle passate tra entrata e uscita
  | "ORE_SOTTO" // presenza timbrata molto più lunga delle ore nel file
  | "LOG_SENZA_ORE" // nel log è uscito in giro, nel file presenze quel giorno non ha ore
  | "ORE_SENZA_LOG" // nel file ha ore, nel log quel giorno non c'è
  | "LOG_ORE_SOPRA" // nel file più ore della durata del giro
  | "LOG_ORE_SOTTO" // giro molto più lungo delle ore nel file
  | "LOG_SENZA_NOME" // driver del log che non si riconosce nel file presenze
  // malattia: file presenze contro certificati. Le calcola il sito (src/domain/gls/malattia.ts), non questa verifica
  | "LAV_MAL" | "ASS_MAL" | "MAL_CERT"
  // malattia nel file presenze e, lo stesso giorno, in giro nel log: le due cose non possono essere vere insieme (questa nasce qui)
  | "MAL_GIRO";
export type AreaGls = "PRESENZE" | "ZUCCHETTI" | "LOG" | "MALATTIA" | "TIMBRATURE";
export const AREA: Record<CodiceGls, AreaGls> = {
  VUOTO: "PRESENZE", MANCANO: "PRESENZE", TROPPE: "PRESENZE", FUORI_CONTRATTO: "PRESENZE", ORARIO: "PRESENZE", RIPOSO: "PRESENZE",
  NON_IN_ZUCCHETTI: "ZUCCHETTI", NON_IN_PRESENZE: "ZUCCHETTI", PT_DIVERSO: "ZUCCHETTI",
  LOG_SENZA_ORE: "LOG", ORE_SENZA_LOG: "LOG", LOG_ORE_SOPRA: "LOG", LOG_ORE_SOTTO: "LOG", LOG_SENZA_NOME: "LOG",
  MAL_GIRO: "MALATTIA", LAV_MAL: "MALATTIA", ASS_MAL: "MALATTIA", MAL_CERT: "MALATTIA",
  MAI_TIMBRA: "TIMBRATURE", NON_TIMBRA: "TIMBRATURE", TIMBRA_SENZA_ORE: "TIMBRATURE", DISPARI: "TIMBRATURE", ORE_SOPRA: "TIMBRATURE", ORE_SOTTO: "TIMBRATURE",
};
export const TITOLO: Record<CodiceGls, string> = {
  VUOTO: "Giorno di contratto vuoto", MANCANO: "Ore sotto l'orario di contratto", TROPPE: "Giustificativo e lavoro nello stesso giorno", FUORI_CONTRATTO: "Part-time in un giorno non di contratto",
  ORARIO: "Entrate e uscite incoerenti", RIPOSO: "Riposo da controllare", NON_IN_ZUCCHETTI: "Nel file presenze ma non nello Zucchetti", NON_IN_PRESENZE: "Nello Zucchetti ma non nel file presenze",
  PT_DIVERSO: "Percentuale part-time diversa", MAI_TIMBRA: "Non timbra mai", NON_TIMBRA: "Giorno lavorato senza timbrature", TIMBRA_SENZA_ORE: "Timbrature senza ore nel file",
  LOG_SENZA_ORE: "In giro nel log, senza ore nel file presenze", ORE_SENZA_LOG: "Ore nel file presenze, ma nel log non c'è",
  LOG_ORE_SOPRA: "Ore nel file più lunghe del giro", LOG_ORE_SOTTO: "Giro più lungo delle ore nel file", LOG_SENZA_NOME: "Driver del log non riconosciuto",
  DISPARI: "Manca un'entrata o un'uscita", ORE_SOPRA: "Ore imputate più di quelle timbrate", ORE_SOTTO: "Presenza timbrata più lunga delle ore imputate",
  MAL_GIRO: "Malattia nel file presenze, ma era in giro", LAV_MAL: "Ore di lavoro, ma risulta in malattia", ASS_MAL: "Ferie o permesso, ma risulta in malattia", MAL_CERT: "Malattia senza certificato",
};
/**
 * I confronti sulle ore (quante ne ha fatte, non se c'era): per ora non servono (titolare 22/12/2026: «per ora mi interessa
 * fare il match come con Amazon: se il lavoratore era presente oppure no»). Si accendono con `confrontaOre`.
 */
export const CODICI_ORE: readonly CodiceGls[] = ["ORE_SENZA_LOG", "LOG_ORE_SOPRA", "LOG_ORE_SOTTO", "ORE_SOPRA", "ORE_SOTTO"];
/** Una riga da controllare: per persona e (quasi sempre) per giorno. `chiave` è stabile, per spuntarla come fatta. */
export type RichiestaGls = { chiave: string; codice: CodiceGls; cf: string; nome: string; tipo: string; data: string | null; breve: string; ore?: number };
export type PersonaVerifica = {
  cf: string; nome: string; tipo: string; pct: number | null; inZucchetti: boolean;
  giorniLavorati: number; oreFile: number; giorniTimbrati: number; oreTimbrate: number; giorniSenzaTimbratura: number;
  /** giorni in cui il log lo dà in giro, e ore di giro (dalla prima entrata all'ultima uscita) */
  giorniLog: number; oreLog: number;
};
export type EsitoVerificaGls = { mese: string; richieste: RichiestaGls[]; persone: PersonaVerifica[]; conZucchetti: boolean; conTimbrature: boolean; conLog: boolean };

export type OpzioniVerificaGls = {
  /** scarto tollerato tra ore del file e orario di contratto (h) */
  tolleranzaOre?: number;
  /** quanto le ore del file possono superare il tempo tra entrata e uscita prima di segnalarlo (h) */
  tolleranzaTimbrature?: number;
  /** pausa non timbrata che si considera normale in una giornata intera (minuti) */
  pausaMin?: number;
  /** oltre la pausa, quanto la presenza timbrata può superare le ore del file prima di segnalarlo (h) */
  tolleranzaPresenza?: number;
  /**
   * Fino a che giorno controllare (AAAA-MM-GG). Le presenze si scrivono qualche giorno dopo: oltre l'ultimo giorno compilato
   * ogni uscita del log sembrerebbe «senza ore nel file». Senza, tutto il mese.
   */
  finoA?: string;
  /** false = solo presente o assente: i confronti sulle ore con il log e con le timbrature (`CODICI_ORE`) non si fanno. Di base sì. */
  confrontaOre?: boolean;
};

/**
 * L'ultimo giorno compilato del file presenze: l'ultimo, prima di oggi, in cui qualcuno ha ore lavorate (le ferie già
 * programmate non contano). È il «fino al» proposto dalla pagina. Null se il file non ha ancora ore.
 */
export function ultimoGiornoCompilatoGls(gio: GiornalieroGls, oggi: string): string | null {
  let ultimo: string | null = null;
  for (const g of gio.giorni) if (g.oreLavorate > 0 && g.data < oggi && (!ultimo || g.data > ultimo)) ultimo = g.data;
  return ultimo;
}

const n1 = (x: number) => (Math.round(x * 100) / 100).toLocaleString("it-IT", { maximumFractionDigits: 2, useGrouping: "always" });
const gg = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const totGiust = (g: GiornoGls) => Object.values(g.giustificativi).reduce((a, x) => a + (x ?? 0), 0);

export function verificaGls(x: { giornaliero: GiornalieroGls; zucchetti?: Zucchetti | null; timbrature?: Timbrature | null; log?: LogGls | null }, o: OpzioniVerificaGls = {}): EsitoVerificaGls {
  const tolOre = o.tolleranzaOre ?? 0.05, tolT = o.tolleranzaTimbrature ?? 0.25, pausa = o.pausaMin ?? 60, tolP = o.tolleranzaPresenza ?? 0.5;
  const { zucchetti: zu, timbrature: ti } = x;
  const fino = o.finoA ?? null, entro = (d: string) => !fino || d <= fino;
  // oltre il giorno scelto non si guarda niente: né il file presenze, né il log, né le timbrature
  const gio = fino ? { ...x.giornaliero, giorni: x.giornaliero.giorni.filter((g) => entro(g.data)) } : x.giornaliero;
  const mese = gio.mese, out: RichiestaGls[] = [];
  const perCf = new Map<string, GiornoGls[]>();
  for (const g of gio.giorni) perCf.set(g.cf, [...(perCf.get(g.cf) ?? []), g]);
  const zPer = new Map((zu?.mese === mese ? zu.persone : []).map((p) => [p.cf, p]));
  const tPer = new Map((ti?.persone ?? []).map((p) => [p.cf, p]));
  const conZ = !!zu && zu.mese === mese, conT = !!ti;
  // log: giri per persona e giorno (un driver può fare due giri: si sommano)
  const lg = x.log?.mese === mese ? (fino ? { ...x.log, giri: x.log.giri.filter((g) => entro(g.data)), date: x.log.date.filter(entro) } : x.log) : null, conL = !!lg;
  const abb = lg ? abbinaLog(lg.giri, [...perCf].map(([cf, r]) => ({ cf, nome: r[0].nome, giorni: new Set(r.filter((g) => g.oreLavorate > 0).map((g) => g.data)) }))) : { cf: new Map<string, string>(), senza: [] };
  const senzaNome = new Set(abb.senza);
  const logPer = new Map<string, Map<string, { ore: number | null; da: number | null; a: number | null; nota: string }>>();
  for (const g of lg?.giri ?? []) {
    const cf = abb.cf.get(chiaveDriverLog(g));
    if (!cf) continue;
    const m = logPer.get(cf) ?? new Map(), v = m.get(g.data);
    m.set(g.data, v ? { ore: v.ore === null || g.durata === null ? v.ore ?? g.durata : r2(v.ore + g.durata), da: v.da, a: g.u2 ?? v.a, nota: [v.nota, g.nota].filter(Boolean).join("; ") } : { ore: g.durata, da: g.e1, a: g.u2, nota: g.nota });
    logPer.set(cf, m);
  }
  const giorniLog = new Set(lg?.date ?? []);
  const persone: PersonaVerifica[] = [];
  const push = (codice: CodiceGls, p: { cf: string; nome: string; tipo: string }, data: string | null, breve: string, ore?: number) =>
    out.push({ chiave: `${mese}|GLS|${p.cf}|${codice}|${data ?? ""}`, codice, cf: p.cf, nome: p.nome, tipo: p.tipo, data, breve, ore });

  for (const [cf, righe] of perCf) {
    righe.sort((a, b) => a.data.localeCompare(b.data));
    const p = { cf, nome: righe[0].nome, tipo: righe[0].tipo }, z = zPer.get(cf), t = tPer.get(cf);
    const attivo = righe.some((g) => g.oreLavorate > 0 || totGiust(g) > 0);
    const lavorati = righe.filter((g) => g.oreLavorate > 0);

    // ── Zucchetti: chi c'è e con che part-time (lo Zucchetti riguarda i dipendenti, non i somministrati)
    if (conZ && p.tipo === "SIC" && !z && attivo) push("NON_IN_ZUCCHETTI", p, null, "ha ore o giustificativi nel file presenze, ma nello Zucchetti non c'è");
    if (z && righe[0].pct !== null && z.pct !== null && Math.abs(righe[0].pct - z.pct) > 0.005) push("PT_DIVERSO", p, null, `part-time ${n1(righe[0].pct * 100)}% nel file presenze, ${n1(z.pct * 100)}% nello Zucchetti`);

    for (const g of righe) {
      const st = z?.giorni[g.data], giust = totGiust(g), tot = g.oreLavorate + giust;
      // ── Presenze: orario di contratto (solo per chi è nello Zucchetti, dove l'orario è scritto giorno per giorno)
      if (z && !g.cessato) {
        if (st && !g.festivo) {
          if (tot <= tolOre) push("VUOTO", p, g.data, `orario di contratto ${n1(st.ore)} h, nel file non c'è niente: manca un giustificativo?`, st.ore);
          else if (tot < st.ore - tolOre) push("MANCANO", p, g.data, `${n1(tot)} h tra lavoro e giustificativi, l'orario di contratto è ${n1(st.ore)} h: mancano ${n1(st.ore - tot)} h`, r2(st.ore - tot));
        }
        if (!st && g.oreLavorate > 0 && weekday(g.data) < 5 && !g.festivo && (z.pct ?? 1) < 0.999 && g.oreExtra < g.oreLavorate - tolOre)
          push("FUORI_CONTRATTO", p, g.data, `${n1(g.oreLavorate)} h in un giorno che non è di contratto: il file ne conta ${n1(g.oreLavorate - g.oreExtra)} come ordinarie`, r2(g.oreLavorate - g.oreExtra));
      }
      if (g.oreLavorate > 0 && giust >= g.oreGiorno - tolOre && g.oreGiorno > 0) push("TROPPE", p, g.data, `${n1(giust)} h di ${Object.keys(g.giustificativi).join(" + ").toLowerCase()} e anche ${n1(g.oreLavorate)} h lavorate`, g.oreLavorate);
      const orari = [g.e1, g.u1, g.e2, g.u2];
      if ((g.e1 === null) !== (g.u2 === null) || (g.u1 === null) !== (g.e2 === null) || (g.e1 !== null && g.u1 !== null && g.u1 < g.e1) || (g.u1 !== null && g.e2 !== null && g.e2 < g.u1) || g.oreLavorate > 13)
        push("ORARIO", p, g.data, `orari scritti: ${orari.map((m) => hhmm(m) || "—").join(" · ")} (${n1(g.oreLavorate)} h)`);
      if (/obblig/i.test(g.checkRiposo)) push("RIPOSO", p, g.data, g.checkRiposo.toLowerCase());

      // ── Log giornaliero: chi è uscito in giro quel giorno
      if (conL) {
        const giro = logPer.get(cf)?.get(g.data);
        // malattia nel file presenze e in giro nel log (caso scuola del titolare, 22/12/2026): riga a parte, da guardare subito
        if (giro && !g.oreLavorate && (g.giustificativi.Malattia ?? 0) > 0) push("MAL_GIRO", p, g.data, `nel file presenze è segnata malattia, ma nel log quel giorno è in giro${giro.da !== null ? ` (${hhmm(giro.da)}–${hhmm(giro.a)})` : ""}: da verificare subito.`, giro.ore ?? undefined);
        else if (giro && !g.oreLavorate) push("LOG_SENZA_ORE", p, g.data, `nel log è in giro${giro.da !== null ? ` (${hhmm(giro.da)}–${hhmm(giro.a)})` : ""}, nel file presenze 0 h${giust ? `: c'è scritto ${Object.keys(g.giustificativi).join(", ").toLowerCase()}` : ""}`, giro.ore ?? undefined);
        else if (!giro && g.oreLavorate > 0 && giorniLog.has(g.data) && logPer.has(cf)) push("ORE_SENZA_LOG", p, g.data, `${n1(g.oreLavorate)} h nel file presenze, ma quel giorno nel log non c'è`, g.oreLavorate);
        else if (giro && giro.ore !== null && g.oreLavorate > 0) {
          const orari = `${hhmm(giro.da)}–${hhmm(giro.a)}`, pausaAttesa = giro.ore >= 6 ? pausa / 60 : 0;
          if (g.oreLavorate > giro.ore + tolT) push("LOG_ORE_SOPRA", p, g.data, `${n1(g.oreLavorate)} h nel file, il giro è durato ${n1(giro.ore)} h (${orari}): ${n1(g.oreLavorate - giro.ore)} h in più`, r2(g.oreLavorate - giro.ore));
          else if (giro.ore - pausaAttesa > g.oreLavorate + tolP) push("LOG_ORE_SOTTO", p, g.data, `giro di ${n1(giro.ore)} h (${orari}), nel file ${n1(g.oreLavorate)} h: anche tolta la pausa restano ${n1(giro.ore - pausaAttesa - g.oreLavorate)} h non imputate`, r2(giro.ore - pausaAttesa - g.oreLavorate));
        }
      }

      // ── Timbrature, giorno per giorno
      if (conT && t) {
        const tim = t.giorni[g.data] ?? [], ot = oreTimbrate(tim);
        if (g.oreLavorate > 0 && !tim.length) push("NON_TIMBRA", p, g.data, `${n1(g.oreLavorate)} h nel file, nessuna timbratura`, g.oreLavorate);
        else if (!g.oreLavorate && tim.length) push("TIMBRA_SENZA_ORE", p, g.data, `timbrature ${tim.map((y) => `${y.verso} ${hhmm(y.min)}`).join(", ")}, nel file 0 h${giust ? ` (${Object.keys(g.giustificativi).join(", ").toLowerCase()})` : ""}`);
        else if (ot.dispari) push("DISPARI", p, g.data, `timbrature ${tim.map((y) => `${y.verso} ${hhmm(y.min)}`).join(", ")}: manca ${tim.filter((y) => y.verso === "E").length > tim.filter((y) => y.verso === "U").length ? "un'uscita" : "un'entrata"}`);
        else if (ot.ore !== null && g.oreLavorate > 0) {
          // le ore timbrate sono lorde (pausa compresa): nel file devono stare sotto, ma non troppo
          const orari = `${hhmm(ot.da)}–${hhmm(ot.a)}`, pausaAttesa = ot.coppie === 1 && ot.ore >= 6 ? pausa / 60 : 0;
          if (g.oreLavorate > ot.ore + tolT) push("ORE_SOPRA", p, g.data, `${n1(g.oreLavorate)} h nel file, ma tra entrata e uscita (${orari}) ci sono ${n1(ot.ore)} h: ${n1(g.oreLavorate - ot.ore)} h in più`, r2(g.oreLavorate - ot.ore));
          else if (ot.ore - pausaAttesa > g.oreLavorate + tolP) push("ORE_SOTTO", p, g.data, `timbrate ${n1(ot.ore)} h (${orari}), nel file ${n1(g.oreLavorate)} h: anche tolta la pausa restano ${n1(ot.ore - pausaAttesa - g.oreLavorate)} h non imputate`, r2(ot.ore - pausaAttesa - g.oreLavorate));
        }
      }
    }
    // ── Timbrature: chi non timbra mai
    const conTimbr = t ? Object.keys(t.giorni).filter((d) => d.startsWith(mese) && entro(d)) : [];
    if (conT && lavorati.length && !conTimbr.length) push("MAI_TIMBRA", p, null, `${lavorati.length} giorni lavorati nel file (${n1(lavorati.reduce((a, g) => a + g.oreLavorate, 0))} h), nessuna timbratura nel mese`, lavorati.length);
    let oreT = 0; for (const d of conTimbr) oreT += oreTimbrate(t!.giorni[d]).ore ?? 0;
    persone.push({
      cf, nome: p.nome, tipo: p.tipo, pct: righe[0].pct, inZucchetti: !!z, giorniLavorati: lavorati.length, oreFile: r2(lavorati.reduce((a, g) => a + g.oreLavorate, 0)),
      giorniTimbrati: conTimbr.length, oreTimbrate: r2(oreT), giorniSenzaTimbratura: conT ? lavorati.filter((g) => !(t?.giorni[g.data]?.length)).length : 0,
      giorniLog: logPer.get(cf)?.size ?? 0, oreLog: r2([...(logPer.get(cf)?.values() ?? [])].reduce((a, v) => a + (v.ore ?? 0), 0)),
    });
  }
  if (conZ) for (const z of zPer.values()) if (!perCf.has(z.cf)) push("NON_IN_PRESENZE", { cf: z.cf, nome: z.nome, tipo: "SIC" }, null, `ha l'orario nello Zucchetti (${Object.keys(z.giorni).length} giorni), ma nel file presenze non c'è`);
  for (const d of senzaNome) { const gg = (lg?.giri ?? []).filter((g) => g.driver.trim() === d && !abb.cf.has(chiaveDriverLog(g))); if (!gg.length) continue; push("LOG_SENZA_NOME", { cf: `LOG:${d}`, nome: d, tipo: "" }, null, `nel log ha ${gg.length} giri (dal ${gg[0].data.slice(8)}/${gg[0].data.slice(5, 7)}), ma nel file presenze non trovo con certezza chi è`, gg.length); }
  // chi non timbra mai ha già la sua riga: i suoi giorni senza timbratura non si ripetono uno per uno
  const mai = new Set(out.filter((r) => r.codice === "MAI_TIMBRA").map((r) => r.cf));
  const richieste = out.filter((r) => !(r.codice === "NON_TIMBRA" && mai.has(r.cf)) && (o.confrontaOre !== false || !CODICI_ORE.includes(r.codice)));
  const ordine = Object.keys(AREA) as CodiceGls[];
  richieste.sort((a, b) => ordine.indexOf(a.codice) - ordine.indexOf(b.codice) || a.nome.localeCompare(b.nome) || (a.data ?? "").localeCompare(b.data ?? ""));
  return { mese, richieste, persone: persone.sort((a, b) => a.nome.localeCompare(b.nome)), conZucchetti: conZ, conTimbrature: conT, conLog: conL };
}

/** Conteggi per codice, nell'ordine in cui si leggono. */
export function riepilogoVerificaGls(e: EsitoVerificaGls) {
  const per = new Map<CodiceGls, { righe: number; persone: Set<string> }>();
  for (const r of e.richieste) { const x = per.get(r.codice) ?? { righe: 0, persone: new Set<string>() }; x.righe++; x.persone.add(r.cf); per.set(r.codice, x); }
  return (Object.keys(AREA) as CodiceGls[]).filter((c) => per.has(c)).map((c) => ({ codice: c, area: AREA[c], titolo: TITOLO[c], righe: per.get(c)!.righe, persone: per.get(c)!.persone.size }));
}

/** Elenco da mandare o da tenere: una riga per richiesta, apribile con Excel. */
export function csvVerificaGls(e: EsitoVerificaGls): string {
  const r = [["Area", "Cosa", "Persona", "SIC/STD", "Giorno", "Dettaglio"]];
  const AREE: Record<AreaGls, string> = { PRESENZE: "Presenze", ZUCCHETTI: "Zucchetti", LOG: "Log giornaliero", MALATTIA: "Malattia e certificati", TIMBRATURE: NOME_BADGEBOX };
  for (const x of e.richieste) r.push([AREE[AREA[x.codice]], TITOLO[x.codice], x.nome, x.tipo, x.data ? `${x.data.slice(8, 10)}/${x.data.slice(5, 7)}/${x.data.slice(0, 4)}` : "", x.breve]);
  return "﻿" + r.map((y) => y.map((v) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(";")).join("\r\n");
}

export { gg as giornoBreve };
