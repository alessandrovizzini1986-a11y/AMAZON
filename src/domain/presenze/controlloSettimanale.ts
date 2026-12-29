/**
 * Controllo settimanale: tracking (STD + SIC) vs CSV Amazon.
 *
 * Due livelli:
 * 1. esito BASE: porting fedele di controllo_trasferte_v2.py (Esito OK /
 *    ALERT +1 / ALERT -1 / CHECK formula / N/D con categoria A…I) — è ciò che il
 *    test golden confronta con attesi/Controllo_trasferte_<DS>_ott26.xlsx;
 * 2. CATEGORIA finale per gli Ops (+1, -1, H, A, ORE, ACC, ok, ?), con le regole
 *    nuove: dispatcher esclusi, giustificativi della riga RIPOSO e dei commenti
 *    di cella, ricerca del driver in tutti i tracking e CSV caricati (prestiti),
 *    e le regole dell'addendum del 3/11 (R1 malattia batte il lavorato, R2 ore
 *    > 10, R3 valore > 24, R4 Accordo di domenica per gli STD).
 */
import { addDays, at, daysBetween, g, GG, num, text, weekday, type Cell } from "./grid";
import { type FlexRow } from "./flex";
import {
  ALTRADS_V2,
  IND_EUR,
  NONGUIDA_V2,
  normName,
  okId,
  SOGLIA_ORE,
  SOGLIA_PACCHI,
  type Station,
  type StationCsv,
  CODICI_SAME,
} from "./regole";
import { cellNote, findTrackingSheet, headerCol, isFormula, trackingBlocks, type TrackingSheet } from "./tracking";
import type { SheetGrid } from "./grid";
import { normVoce, type Voce } from "./lavoratori";
import { leggiRiposo, SIGLE_NOTE_DI_BASE } from "./sigle";

// voci riconosciute per prefisso (normVoce): "SupplementAUe" o "ALTRI PERMESSI (104, cong. Par)" non rompono nulla
const WORK = new Set<Voce>(["Standard", "Straordinario", "Supplementare", "Accordo"]);
const ABS = new Set<Voce>(["FERIE", "ROL", "ExF", "104", "MALATTIA", "INFORTUNIO", "PERM_SIND", "ALTRI_PERM", "PERM_NR", "ASS_INGIUST"]);

export type TipoFile = "STD" | "SIC";

/** Un file tracking già letto: fogli in formato neutro + popolazione e station. */
export type TrackingInput = { station: Station; tipo: TipoFile; fileName: string; sheets: SheetGrid[] };

type Rec = {
  ore_lav?: number;
  ore_ass?: number;
  totali_file?: number;
  riposo?: string;
  trasf_file?: number;
  trasf_formula?: boolean;
  trasf_trk?: number;
  note?: string[]; // commenti di cella del giorno
  ore_mal?: number; // malattia + infortunio (R1)
  ore_acc?: number; // riga Accordo (R4)
  anomalo?: string[]; // valori > 24 h nelle righe di lavoro (R3)
  doppio?: [number, number]; // ore lavorate nel tracking STD e in quello SIC nello stesso giorno
};

type Info = { nome: string; cf: string; contratto: string; tipo: string; riga: number; id: string };

export type Anomalia = { file: string; riga: number | ""; driver: string; anomalia: string; /** ID_ALTRUI = nel blocco del driver c'è l'ID di un altro: diventa una richiesta per l'OS */ codice?: "ID_ALTRUI"; breve?: string };

export type EsitoBase = "OK" | "ALERT +1" | "ALERT -1" | "CHECK formula" | "N/D";
export type Categoria = "+1" | "-1" | "H" | "A" | "ORE" | "ACC" | "ok" | "?" | "";
/** Alert che non dipendono da Amazon (R2–R4): si aggiungono a qualsiasi esito del giorno. */
export type AlertExtra = { cat: "ORE" | "ACC"; nota: string };
export const SOGLIA_ORE_GIORNO = 10; // R2
/** Un MOG in rotta con almeno queste ore (e meno di 4) ha fatto il suo turno corto: nessuna richiesta. */
export const ORE_TURNO_CORTO_MOG = 3;

/** Una riga driver × giorno (foglio Dettaglio). */
export type RisultatoGiorno = {
  station: Station;
  tipo: string; // STD | SIC | STD+SIC | AMAZON
  driver: string;
  driverId: string;
  contratto: string;
  data: string;
  giorno: string;
  ore: number;
  oreAssenza: number;
  trasferta: number; // trasferta del tracking (ricalcolata se a formula)
  trasfRicalcolata: number;
  pacchi: number | null;
  match: "" | "ID" | "NOME" | "NOME~";
  riposo: string;
  inRotta: number;
  esitoBase: EsitoBase;
  categoriaBase: string;
  notaBase: string;
  categoria: Categoria;
  nota: string;
  noteCelle: string;
  oreMalattia: number;
  oreAccordo: number;
  valoreAnomalo: string;
  /** ore del giorno nei due tracking [STD, SIC] quando il driver compare in entrambi (le ore totali sono la somma) */
  oreDoppie?: [number, number] | null;
  /** alert R2–R4 del giorno (anche se il simbolo mostrato è +1/−1/H) */
  extra: AlertExtra[];
  /** sigle della riga RIPOSO che il sito non conosce, in un giorno dove un giustificativo cambierebbe l'esito: da chiedere */
  sigleIgnote?: string[];
  /** codice fiscale scritto nel tracking (vuoto se manca): serve a incrociare il giorno con i certificati di malattia */
  cf?: string;
  /**
   * Malattia o infortunio nel tracking, zero ore lavorate, e quel giorno una rotta su Amazon (titolare 22/12/2026, caso
   * scuola: malattia nel tracking e 134 pacchi consegnati). Per le ore resta la regola di sempre («malattia batte il
   * lavorato»: nessun −1), ma la Verifica ne fa una riga a parte, da guardare subito.
   */
  malattiaConRotta?: { pacchi: number; dove?: string };
};

export type ParametriSettimanale = {
  station: Station;
  da: string;
  a: string;
  sogliaPacchi?: number;
  sogliaOre?: number;
  /** codici della riga RIPOSO che chiudono il giorno (regole nuove) */
  giustificativi?: string[];
  /** sigle conosciute che non giustificano, imparate dopo l'approvazione del titolare (oltre a quelle di sempre) */
  sigleNote?: string[];
  /** dispatcher (cognome nome, ordine indifferente): esclusi da ogni alert */
  dispatcher?: string[];
  /** addetti allo spostamento mezzi (cognome nome): lavorano senza rotta Amazon, quindi niente +1 né H; gli altri controlli restano */
  addettiMezzi?: string[];
  /** true = un ID che è l'ID ufficiale di un altro driver non viene usato per questo blocco (cella finita nella riga sbagliata) */
  idRigoroso?: boolean;
  /** true = l'Accordo di domenica dei somministrati (ACC) non si segnala: lo guarda il responsabile (deciso il 24/11/2026) */
  senzaAccordoDomenica?: boolean;
};

// ------------------------------------------------------------------ tracking (v2)

/**
 * Il nome è in un elenco (dispatcher, addetti ai mezzi)? Vale anche se nel tracking è scritto in un altro ordine o senza un pezzo
 * (es. "FREDDY HERNAN" per "NAVAS CASTILLO FREDDY HERNAN"), purché entrambi abbiano almeno due parole: una parola sola è troppo poco.
 */
export function nomeInElenco(elenco: Set<string>, nome: string): boolean {
  const n = normName(nome);
  if (elenco.has(n)) return true;
  if (n.split(" ").length < 2) return false;
  for (const e of elenco) if (e.split(" ").length >= 2 && stessaPersona(e, n)) return true;
  return false;
}

/** [901,902,903,906] → "901–903, 906" */
export function righeInBreve(rr: number[]): string {
  const s = [...new Set(rr)].sort((a, b) => a - b), out: string[] = [];
  for (let i = 0; i < s.length;) { let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++; out.push(j > i ? `${s[i]}–${s[j]}` : `${s[i]}`); i = j + 1; }
  return out.join(", ");
}

/** Due nomi sono la stessa persona se le parole del più corto stanno tutte nel più lungo (l'ordine nome/cognome non conta). */
export function stessaPersona(a: string, b: string): boolean {
  const pa = normName(a).split(" ").filter(Boolean), pb = normName(b).split(" ").filter(Boolean);
  if (!pa.length || !pb.length) return false;
  const [corto, lungo] = pa.length <= pb.length ? [pa, new Set(pb)] : [pb, new Set(pa)];
  return corto.every((w) => lungo.has(w));
}

function parseTrackingV2(input: TrackingInput, p: { da: string; a: string; sogliaOre: number; idRigoroso?: boolean }, amIds: Set<string>, amNome: Map<string, string> = new Map()) {
  const [yy, mmFrom] = p.da.split("-").map(Number);
  const mmTo = Number(p.a.split("-")[1]);
  const mese = mmFrom !== mmTo ? mmTo : mmFrom;
  const anno = mmFrom !== mmTo ? Number(p.a.split("-")[0]) : yy;
  const ts: TrackingSheet = findTrackingSheet(input.sheets, anno, mese);
  const tipoFile = input.tipo;
  const idc = headerCol(ts, ["driver id", "id"], 11);
  const namec = headerCol(ts, ["lavoratore", "driver"], 11);
  const cfc = headerCol(ts, ["codice fiscale"], 11);
  const contrc = headerCol(ts, ["tipo contratto"], 11);
  if (idc === null || namec === null || contrc === null) {
    throw new Error(`intestazione non riconosciuta (servono Driver ID, Lavoratore, Tipo contratto): ${ts.header.slice(0, 11).join(", ")}`);
  }
  const rows = new Map<string, Map<string, Rec>>();
  const info = new Map<string, Info>();
  const anomalie: Anomalia[] = [];
  const recOf = (k: string, d: string) => {
    let m = rows.get(k);
    if (!m) rows.set(k, (m = new Map()));
    let r = m.get(d);
    if (!r) m.set(d, (r = {}));
    return r;
  };
  const cell = (r: number, c: number): Cell => at(ts.grid, r, c);

  const blocchi = trackingBlocks(ts);
  // ID scritto nella prima riga (Standard) di ogni blocco: è l'ID "ufficiale" di quel driver
  const idPrimaRiga = new Set(blocchi.map((b) => (okId(cell(b.rows[0], idc)) ? text(cell(b.rows[0], idc)).trim().toUpperCase() : "")).filter(Boolean));
  const nomiBlocchi = blocchi.map((b) => text(cell(b.rows[0], namec)).trim()).filter(Boolean);
  const nomeDiId = new Map(blocchi.flatMap((b) => (okId(cell(b.rows[0], idc)) ? [[text(cell(b.rows[0], idc)).trim().toUpperCase(), text(cell(b.rows[0], namec)).trim()] as [string, string]] : [])));
  for (const b of blocchi) {
    const r0 = b.rows[0];
    const nome = text(cell(r0, namec)).trim();
    const id0Letto = okId(cell(r0, idc)) ? text(cell(r0, idc)).trim().toUpperCase() : null;
    // Un ID che compare in una riga del blocco ma è l'ID ufficiale di un ALTRO driver è una cella finita nella riga sbagliata
    // (tipico: l'ultima riga del blocco con l'ID del driver sotto): non va usato, altrimenti due persone diventano una e le ore si sommano.
    // Controllo con Amazon, che vale più della posizione nel blocco (chiesto da Alessandro il 25/11/2026: "va fatto sempre"):
    // se Amazon conosce un ID con il nome di un ALTRO driver di questo tracking, quell'ID non è di questo blocco, in qualunque riga sia
    // (anche nella prima). Se conosce un ID con il nome di questo driver, quello è il suo, anche se sta nella riga della trasferta.
    const tuttiId = b.rows.filter((r) => okId(cell(r, idc))).map((r) => ({ r, id: text(cell(r, idc)).trim().toUpperCase() }));
    const diUnAltro = (i: string) => { const n = amNome.get(i); return !!n && !stessaPersona(n, nome) && nomiBlocchi.some((x) => x !== nome && stessaPersona(n, x)); };
    const suoPerAmazon = p.idRigoroso ? [...new Set(tuttiId.map((x) => x.id))].filter((i) => { const n = amNome.get(i); return !!n && stessaPersona(n, nome); }) : [];
    const altruiAmazon = p.idRigoroso ? tuttiId.filter((x) => diUnAltro(x.id)) : [];
    if (altruiAmazon.length) {
      // un pezzo per ogni proprietario vero: "nelle righe 901–906 c'è l'ID che su Amazon è di …"
      const perChi = new Map<string, number[]>();
      for (const x of altruiAmazon) perChi.set(amNome.get(x.id)!, [...(perChi.get(amNome.get(x.id)!) ?? []), x.r + 1]);
      const dove = [...perChi.entries()].map(([chi, rr]) => `${rr.length > 1 ? "nelle righe" : "alla riga"} ${righeInBreve(rr)} c'è l'ID che su Amazon è di ${chi}`).join("; ");
      anomalie.push({ file: tipoFile, riga: r0 + 1, driver: nome, codice: "ID_ALTRUI", breve: `ID sbagliato: ${dove}`, anomalia: `Nel blocco, ${dove}${suoPerAmazon.length ? `; il suo ID (${suoPerAmazon[0]}) è in un'altra riga` : ""}: ID sbagliato ignorato` });
    }
    const scartati = new Set(altruiAmazon.map((x) => x.id));
    const id0 = id0Letto && scartati.has(id0Letto) ? null : id0Letto;
    const ids = tuttiId.map((x) => x.id).filter((i) => !scartati.has(i)).filter((i) => !p.idRigoroso || i === id0 || suoPerAmazon.includes(i) || !idPrimaRiga.has(i));
    // senza l'aiuto di Amazon resta la regola della posizione: un ID che è il primo di un altro blocco è una cella finita nella riga sbagliata
    const idAltrui = !altruiAmazon.length && tuttiId.some((x) => x.id !== id0 && !suoPerAmazon.includes(x.id) && idPrimaRiga.has(x.id));
    // Va segnalato sempre, anche quando il driver ha il suo ID nella prima riga (chiesto da Alessandro il 25/11/2026):
    // un ID altrui in una riga del blocco fa leggere le ore alla persona sbagliata.
    if (p.idRigoroso && idAltrui) {
      const altrui = tuttiId.filter((x) => x.id !== id0 && !suoPerAmazon.includes(x.id) && idPrimaRiga.has(x.id));
      const diChi = [...new Set(altrui.map((x) => nomeDiId.get(x.id) ?? x.id))].join(", ");
      const righe = altrui.map((x) => `${x.r + 1} (${text(cell(x.r, ts.tipoCol)).trim() || "?"})`).join(", ");
      // qui Amazon non aiuta (nessuno dei due ID ha rotte nel periodo): non si sa quale dei due blocchi ha ragione, lo si dice senza dare la colpa
      anomalie.push({ file: tipoFile, riga: r0 + 1, driver: nome, codice: "ID_ALTRUI", breve: `Lo stesso ID è anche nel blocco di ${diChi} (riga ${righe}): uno dei due è sbagliato`,
        anomalia: `Nel blocco c'è un ID che compare anche nel blocco di ${diChi}, alla riga ${righe}${id0 ? "" : ", e manca il suo"}: ID ignorato${id0 ? "" : ", driver cercato per nome"}` });
    }
    const uniq = [...new Set(ids)];
    const inAm = uniq.filter((i) => amIds.has(i));
    let did: string | null = suoPerAmazon.length ? suoPerAmazon[0] : inAm.length === 1 ? inAm[0] : id0 ?? (ids.length ? mostCommon(ids) : null);
    if (!did) {
      did = "NOID|" + normName(nome);
      anomalie.push({ file: tipoFile, riga: r0 + 1, driver: nome, anomalia: "Driver ID mancante" });
    } else if (uniq.length > 1) {
      anomalie.push({ file: tipoFile, riga: r0 + 1, driver: nome, anomalia: `ID diversi nello stesso blocco: ${uniq.sort().join(", ")}` });
    }
    const k = `${tipoFile}|${did}`;
    if (info.has(k)) anomalie.push({ file: tipoFile, riga: r0 + 1, driver: nome, anomalia: `Driver duplicato nel file (ID ${did})` });
    info.set(k, {
      nome,
      cf: cfc !== null ? text(cell(r0, cfc)) : "",
      contratto: text(cell(r0, contrc)),
      tipo: tipoFile,
      riga: r0 + 1,
      id: did,
    });
    for (const r of b.rows) {
      const tl = text(cell(r, ts.tipoCol)).trim().toLowerCase();
      const voce = normVoce(tl);
      for (const { col, date } of ts.dayCols) {
        const v = cell(r, col);
        let x = num(v);
        const rec = recOf(k, date);
        if (WORK.has(voce) || ABS.has(voce) || voce === "Totali") {
          if (x > 24) {
            if (p.da <= date && date <= p.a) {
              anomalie.push({ file: tipoFile, riga: r + 1, driver: nome, anomalia: `Valore anomalo ${g(x)} h il ${ddmm(date)} riga ${tl}: non usato per trasferta/rotta, segnalato come ORE` });
              if (WORK.has(voce)) (rec.anomalo ??= []).push(`${g(x)} h in ${text(cell(r, ts.tipoCol)).trim()}`);
            }
            x = 0;
          }
        }
        if (WORK.has(voce)) {
          rec.ore_lav = (rec.ore_lav ?? 0) + x;
          if (voce === "Accordo") rec.ore_acc = (rec.ore_acc ?? 0) + x;
        } else if (ABS.has(voce)) {
          rec.ore_ass = (rec.ore_ass ?? 0) + x;
          if (voce === "MALATTIA" || voce === "INFORTUNIO") rec.ore_mal = (rec.ore_mal ?? 0) + x;
        } else if (voce === "Totali") rec.totali_file = x;
        else if (voce === "RIPOSO") {
          if (v !== null && v !== "" && v !== " ") rec.riposo = text(v).trim();
        } else if (voce === "TRASFERTA") {
          rec.trasf_file = x;
          rec.trasf_formula = isFormula(ts, r, col);
        }
        const nt = cellNote(ts, r, col);
        if (nt) (rec.note ??= []).push(nt.replace(/\s+/g, " ").trim());
      }
    }
  }
  let stale = 0;
  let manual = 0;
  const mdrv = new Set<string>();
  for (const [k, days] of rows) {
    for (const rec of days.values()) {
      if (rec.trasf_formula === undefined) continue;
      const calc = (rec.ore_lav ?? 0) > p.sogliaOre ? 1 : 0;
      if (rec.trasf_formula) {
        if (Math.trunc(rec.trasf_file ?? 0) !== calc) stale++;
        rec.trasf_trk = calc;
      } else {
        manual++;
        rec.trasf_trk = Math.trunc(rec.trasf_file ?? 0);
        mdrv.add(k);
      }
    }
  }
  if (stale) anomalie.push({ file: tipoFile, riga: "", driver: "(file)", anomalia: `${stale} celle "Indennità Trasferta" con formula il cui valore salvato non corrisponde alle ore (file non ricalcolato): usato il ricalcolo` });
  if (manual) anomalie.push({ file: tipoFile, riga: "", driver: "(file)", anomalia: `Info: ${manual} celle "Indennità Trasferta" scritte a mano su ${mdrv.size} driver (0 a mano = ignorato; 1 a mano senza ore/rotta = alert)` });
  return { rows, info, anomalie, foglio: ts.grid.name };
}

function mostCommon(a: string[]): string {
  const c = new Map<string, number>();
  for (const x of a) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((x, y) => y[1] - x[1])[0][0];
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

// ------------------------------------------------------------------ controllo

type Am = { nome: string; pacchi: number };

export type EsitoSettimanale = {
  station: Station;
  da: string;
  a: string;
  dettaglio: RisultatoGiorno[];
  /** driver in Amazon (questa station) non trovati nei tracking: base del caso A */
  nonInTracking: { data: string; driver: string; driverId: string; pacchi: number; inRotta: number; categoria: Categoria; nota: string }[];
  idMancanti: { file: string; riga: number; driver: string; driverIdAmazon: string; esito: string }[];
  anomalie: Anomalia[];
  giorniCsv: string[];
  giorniSenzaCsv: string[];
  fogli: Record<string, string>;
};

/**
 * Esegue il controllo per una station sul periodo.
 * `altriTracking` = tracking delle altre station (per riconoscere i prestiti);
 * `flex` = righe Amazon di tutte le station caricate.
 */
export function controlloSettimanale(
  tracking: TrackingInput[],
  flex: FlexRow[],
  p: ParametriSettimanale,
  altriTracking: TrackingInput[] = [],
): EsitoSettimanale {
  const sogliaPacchi = p.sogliaPacchi ?? SOGLIA_PACCHI;
  const sogliaOre = p.sogliaOre ?? SOGLIA_ORE;
  const st = p.station;

  // Amazon della station: chiave ID|data (l'ultima riga vince, come lo script)
  const am = new Map<string, Am & { did: string; d: string }>();
  for (const r of flex) if (r.station === st) am.set(`${r.driverId}|${r.data}`, { nome: r.nome, pacchi: r.pacchi, did: r.driverId, d: r.data });
  if (am.size === 0) throw new Error(`nessuna riga Amazon per ${st}`);
  const amIds = new Set([...am.values()].map((a) => a.did));
  const amNome = new Map([...am.values()].map((a) => [a.did, a.nome] as [string, string]));

  const own = tracking.filter((t) => t.station === st);
  for (const tag of ["STD", "SIC"] as const) {
    if (own.filter((t) => t.tipo === tag).length !== 1) throw new Error(`tracking ${tag} di ${st}: servono esattamente 1 file (trovati ${own.filter((t) => t.tipo === tag).length})`);
  }
  const allRows = new Map<string, Map<string, Rec>>();
  const allInfo = new Map<string, Info>();
  const anom: Anomalia[] = [];
  const fogli: Record<string, string> = {};
  for (const tipo of ["STD", "SIC"] as const) {
    const t = own.find((x) => x.tipo === tipo)!;
    const res = parseTrackingV2(t, { da: p.da, a: p.a, sogliaOre, idRigoroso: p.idRigoroso }, amIds, amNome);
    for (const [k, v] of res.rows) allRows.set(k, v);
    for (const [k, v] of res.info) allInfo.set(k, v);
    anom.push(...res.anomalie);
    fogli[tipo] = res.foglio;
  }
  // stesso ID in STD e SIC: ore unite
  const idsStd = new Set([...allInfo.keys()].filter((k) => k.startsWith("STD|")).map((k) => k.slice(4)));
  for (const k of [...allInfo.keys()].filter((k) => k.startsWith("SIC|"))) {
    const d = k.slice(4);
    if (!idsStd.has(d)) continue;
    anom.push({ file: "STD+SIC", riga: "", driver: allInfo.get(`STD|${d}`)!.nome, anomalia: `Stesso Driver ID ${d} in STD e SIC: ore unite` });
    const a = allRows.get(`STD|${d}`) ?? new Map();
    const b = allRows.get(`SIC|${d}`) ?? new Map();
    for (const date of new Set([...a.keys(), ...b.keys()])) {
      const ra = a.get(date) ?? {};
      const rb = b.get(date) ?? {};
      const sum = (f: keyof Rec) => ((ra[f] as number) ?? 0) + ((rb[f] as number) ?? 0);
      a.set(date, {
        ore_lav: sum("ore_lav"),
        ore_ass: sum("ore_ass"),
        totali_file: sum("totali_file"),
        trasf_file: Math.min(1, sum("trasf_file")),
        trasf_trk: Math.min(1, sum("trasf_trk")),
        riposo: ra.riposo || rb.riposo || "",
        note: [...(ra.note ?? []), ...(rb.note ?? [])],
        ore_mal: sum("ore_mal"),
        ore_acc: ra.ore_acc ?? 0, // R4 vale solo per la parte STD
        anomalo: [...(ra.anomalo ?? []), ...(rb.anomalo ?? [])],
        // lo stesso driver (stesso ID o stesso nome) ha ore in tutti e due i tracking nello stesso giorno: le ore qui sono la somma
        doppio: (ra.ore_lav ?? 0) > 0 && (rb.ore_lav ?? 0) > 0 ? [ra.ore_lav ?? 0, rb.ore_lav ?? 0] : undefined,
      });
    }
    allRows.set(`STD|${d}`, a);
    allInfo.get(`STD|${d}`)!.tipo = "STD+SIC";
    allInfo.delete(k);
    allRows.delete(k);
  }

  const amByName = new Map<string, Am>();
  for (const a of am.values()) amByName.set(`${normName(a.nome)}|${a.d}`, a);
  const amNames = new Set([...am.values()].map((a) => normName(a.nome)));
  const fuzzy = (nome: string): string | null => {
    const w = new Set(normName(nome).split(" ").filter(Boolean));
    const n0 = normName(nome);
    const c = [...amNames].filter((n) => {
      const ns = n.split(" ");
      if (ns.length < 2 || n === n0) return false;
      const sub = (x: Set<string> | string[], y: Set<string>) => [...x].every((t) => y.has(t));
      return sub(ns, w) || (w.size >= 2 && sub(w, new Set(ns)));
    });
    return c.length === 1 ? c[0] : null;
  };

  const days = daysBetween(p.da, p.a);
  const amDays = [...new Set([...am.values()].map((a) => a.d).filter((d) => p.da <= d && d <= p.a))].sort();
  const missingCsv = days.filter((d) => !amDays.includes(d));

  const sortedInfo = [...allInfo.entries()].sort(([, x], [, y]) => cmpStr(x.tipo, y.tipo) || cmpStr(normName(x.nome), normName(y.nome)));
  const dettaglio: RisultatoGiorno[] = [];
  for (const [k, inf] of sortedInfo) {
    const did = inf.id;
    const recs = allRows.get(k) ?? new Map<string, Rec>();
    for (const d of days) {
      const rec = recs.get(d) ?? {};
      const ore = rec.ore_lav ?? 0;
      const ass = rec.ore_ass ?? 0;
      const tCalc = ore > sogliaOre ? 1 : 0;
      const tFile = Math.trunc(rec.trasf_trk ?? rec.trasf_file ?? 0);
      const manual0 = rec.trasf_formula !== undefined && !rec.trasf_formula && tFile === 0;
      const rip = (rec.riposo ?? "").trim().toUpperCase();
      const altraDs = ALTRADS_V2.test(rip);
      let a: Am | undefined = am.get(`${did}|${d}`);
      let via: RisultatoGiorno["match"] = "ID";
      if (!a) {
        a = amByName.get(`${normName(inf.nome)}|${d}`);
        via = a ? "NOME" : "";
      }
      if (!a) {
        const fz = fuzzy(inf.nome);
        if (fz) {
          a = amByName.get(`${fz}|${d}`);
          via = a ? "NOME~" : "";
        }
      }
      const pacchi = a ? a.pacchi : null;
      const flexIn = (pacchi ?? 0) > sogliaPacchi ? 1 : 0;
      let esito: EsitoBase = "OK";
      let nota = "";
      let cat = "";
      if (missingCsv.includes(d)) {
        esito = "N/D"; nota = "CSV Amazon mancante per questo giorno"; cat = "F. Giorno senza export Amazon";
      } else if (tFile === 1 && flexIn === 0) {
        esito = "ALERT +1";
        if (ass > 0 && ore === 0) { cat = "A. Trasferta su giorno di assenza"; nota = `${g(ass)} h di assenza e 0 h lavorate: la formula Totali include le assenze`; }
        else if (!a) { cat = "B. Driver non in Amazon"; nota = `Tracking ${g(ore)} h con trasferta, nessuna riga Amazon quel giorno: chiedere agli Operations`; }
        else { cat = "C. Sotto soglia pacchi"; nota = `Tracking ${g(ore)} h con trasferta, Amazon solo ${pacchi} pacchi (rescue/attivita non di consegna?)`; }
      } else if (tFile === 0 && flexIn === 1 && manual0 && ore > 0) {
        esito = "OK"; nota = `Trasferta 0 scritta a mano con ${g(ore)} h e ${pacchi} pacchi: considerata voluta`;
      } else if (tFile === 0 && flexIn === 1) {
        esito = "ALERT -1";
        if (ore > sogliaOre) { cat = "D. Ore >4 nel tracking ma trasferta 0 (formula)"; nota = `Tracking ${g(ore)} h, trasferta 0; Amazon ${pacchi} pacchi`; }
        else if (ore === sogliaOre) { esito = "OK"; nota = ""; }
        // poche ore di lavoro e il resto della giornata in permesso (ROL, ex festività, ferie a ore): le ore non mancano
        // (riunione sul controllo dei tracking, titolare 29/12/2026: «3 ore di lavoro + 5 di ROL su 8» non è un'anomalia)
        else if (ore > 0 && ass - (rec.ore_mal ?? 0) > 0 && ore + ass - (rec.ore_mal ?? 0) >= sogliaOre) { esito = "OK"; nota = `${g(ore)} h di lavoro e ${g(ass - (rec.ore_mal ?? 0))} h di permesso o ferie nello stesso giorno, Amazon ${pacchi} pacchi: giornata completa`; }
        else if (ore > 0) { cat = "D3. Ore <4 nel tracking, Amazon in rotta"; nota = `Tracking solo ${g(ore)} h, Amazon ${pacchi} pacchi: ore probabilmente incomplete`; }
        else { cat = "D. Nessuna ora nel tracking, Amazon in rotta"; nota = `Amazon ${pacchi} pacchi, tracking 0 h: giornata mancante nel tracking`; }
      }
      if (esito === "ALERT +1" && NONGUIDA_V2.has(rip)) {
        esito = "OK"; cat = ""; nota = `Giustificativo ${rip} nel tracking: nessun alert`;
      } else if (esito === "ALERT +1" && altraDs) {
        esito = "OK"; cat = ""; nota = `Prestato ad altra station (${rip}): trasferta giustificata, verificare nel CSV di ${rip}`;
      } else if (esito === "ALERT +1" && rip === "RESCUE") {
        esito = "OK"; cat = ""; nota = "Rescue: indennita dovuta (art. 8b)";
      } else if (esito === "OK" && rip === "RESCUE" && tFile === 0 && ore > sogliaOre) {
        esito = "CHECK formula"; cat = "I. Rescue senza trasferta: indennita dovuta"; nota = `Codice RESCUE con ${g(ore)} h ma trasferta 0`;
      }
      if ((esito === "OK" || esito === "ALERT +1" || esito === "ALERT -1") && tFile === 1 && tCalc === 0) {
        nota = (nota ? nota + " | " : "") + `trasferta = 1 scritta a mano ma solo ${g(ore)} h lavorate`;
        if (esito === "OK") { esito = "CHECK formula"; cat = "E. Trasferta 1 scritta a mano con ore <=4"; }
      }
      dettaglio.push({
        station: st, tipo: inf.tipo, driver: inf.nome, driverId: did, cf: inf.cf, contratto: inf.contratto, data: d, giorno: GG[(new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7],
        ore, oreAssenza: ass, trasferta: tFile, trasfRicalcolata: tCalc, pacchi, match: via, riposo: rip, inRotta: flexIn,
        esitoBase: esito, categoriaBase: cat, notaBase: nota, categoria: "", nota: "", noteCelle: (rec.note ?? []).join(" | "),
        oreMalattia: rec.ore_mal ?? 0, oreAccordo: rec.ore_acc ?? 0, valoreAnomalo: (rec.anomalo ?? []).join(", "), oreDoppie: rec.doppio ?? null, extra: [],
      });
    }
  }

  // ID mancanti nel tracking: proposti da Amazon
  const amNameIds = new Map<string, Set<string>>();
  for (const a of am.values()) {
    const n = normName(a.nome);
    if (!amNameIds.has(n)) amNameIds.set(n, new Set());
    amNameIds.get(n)!.add(a.did);
  }
  const idMancanti: EsitoSettimanale["idMancanti"] = [];
  for (const inf of allInfo.values()) {
    if (!inf.id.startsWith("NOID|")) continue;
    let ids = [...(amNameIds.get(normName(inf.nome)) ?? [])].sort();
    if (!ids.length) ids = [...(amNameIds.get(fuzzy(inf.nome) ?? "") ?? [])].sort();
    idMancanti.push({
      file: inf.tipo, riga: inf.riga, driver: inf.nome,
      driverIdAmazon: ids.length === 1 ? ids[0] : ids.join(" / "),
      esito: ids.length === 1 ? "trovato" : ids.length ? "ambiguo" : "NON trovato in Amazon",
    });
  }

  // Amazon non nei tracking della station
  const idsTrk = new Set([...allInfo.values()].map((i) => i.id));
  const namesTrk = new Set<string>([...allInfo.values()].map((i) => normName(i.nome)));
  for (const i of allInfo.values()) {
    const fz = fuzzy(i.nome);
    if (fz) namesTrk.add(fz);
  }
  const nonInTracking: EsitoSettimanale["nonInTracking"] = [...am.values()]
    .filter((a) => !idsTrk.has(a.did) && !namesTrk.has(normName(a.nome)) && p.da <= a.d && a.d <= p.a)
    .sort((x, y) => cmpStr(x.d, y.d) || cmpStr(x.did, y.did))
    .map((a) => ({ data: a.d, driver: a.nome, driverId: a.did, pacchi: a.pacchi, inRotta: a.pacchi > sogliaPacchi ? 1 : 0, categoria: "" as Categoria, nota: "" }));

  applicaRegoleNuove({ st, dettaglio, nonInTracking, flex, altriTracking, p, sogliaOre, sogliaPacchi });

  return { station: st, da: p.da, a: p.a, dettaglio, nonInTracking, idMancanti, anomalie: anom, giorniCsv: amDays, giorniSenzaCsv: missingCsv, fogli };
}

const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ------------------------------------------------------------------ regole nuove (categorie per gli Ops)

/** Ore lavorate per driver e giorno in un tracking qualsiasi (per i prestiti tra station). */
type PresenzaAltrove = { station: Station; tipo: string; ore: number };

function indiceAltriTracking(altri: TrackingInput[], da: string, a: string): { byId: Map<string, PresenzaAltrove[]>; byName: Map<string, PresenzaAltrove[]>; membri: Map<string, Station> } {
  /** chi è scritto in un altro tracking (per ID e per nome), anche senza ore: è la sua station di appartenenza */
  const membri = new Map<string, Station>();
  const byId = new Map<string, PresenzaAltrove[]>();
  const byName = new Map<string, PresenzaAltrove[]>();
  const push = (m: Map<string, PresenzaAltrove[]>, k: string, v: PresenzaAltrove) => {
    const l = m.get(k);
    if (l) l.push(v);
    else m.set(k, [v]);
  };
  for (const t of altri) {
    let res;
    try {
      res = parseTrackingV2(t, { da, a, sogliaOre: SOGLIA_ORE }, new Set());
    } catch {
      continue; // un tracking illeggibile non blocca il controllo della station
    }
    for (const [k, inf] of res.info) {
      if (!inf.id.startsWith("NOID|") && !membri.has(inf.id)) membri.set(inf.id, t.station);
      if (!membri.has(normName(inf.nome))) membri.set(normName(inf.nome), t.station);
      for (const [d, rec] of res.rows.get(k) ?? []) {
        if (d < da || d > a || (rec.ore_lav ?? 0) <= 0) continue;
        const v = { station: t.station, tipo: t.tipo, ore: rec.ore_lav ?? 0 };
        if (!inf.id.startsWith("NOID|")) push(byId, `${inf.id}|${d}`, v);
        push(byName, `${normName(inf.nome)}|${d}`, v);
      }
    }
  }
  return { byId, byName, membri };
}

const isDispatcher = (contratto: string, nome: string, dispatcher: Set<string>) =>
  /dispatcher/i.test(contratto) || nomeInElenco(dispatcher, nome);

function giustificativo(riposo: string, noteCelle: string, codici: Set<string>, note: Set<string>): string | null {
  // la riga RIPOSO: la cella intera, oppure più sigle insieme («P+VM»: basta una che giustifica)
  const rip = leggiRiposo(riposo, codici, note).giust;
  if (rip) return rip;
  // commenti di cella: valgono se contengono un codice (es. "mezzi", "DLO4")
  const up = noteCelle.toUpperCase();
  // le sigle di turno (C1+, L1…) valgono solo nella riga RIPOSO: nei commenti si cercano solo le parole di almeno 3 lettere o cifre
  for (const c of codici) if (/^[A-Z0-9]{3,}$/.test(c) && new RegExp(`(^|[^A-Z0-9])${c}([^A-Z0-9]|$)`).test(up)) return c;
  return null;
}

function applicaRegoleNuove(x: {
  st: Station;
  dettaglio: RisultatoGiorno[];
  nonInTracking: EsitoSettimanale["nonInTracking"];
  flex: FlexRow[];
  altriTracking: TrackingInput[];
  p: ParametriSettimanale;
  sogliaOre: number;
  sogliaPacchi: number;
}) {
  const codici = new Set((x.p.giustificativi ?? []).map((c) => c.trim().toUpperCase()).filter(Boolean));
  // sigle conosciute che non giustificano: quelle di sempre più quelle imparate (Presenze Amazon → Impostazioni delle presenze)
  const note = new Set([...SIGLE_NOTE_DI_BASE, ...(x.p.sigleNote ?? [])].map((c) => c.trim().toUpperCase()).filter(Boolean));
  const dispatcher = new Set((x.p.dispatcher ?? []).map(normName));
  const altri = indiceAltriTracking(x.altriTracking.filter((t) => t.station !== x.st), x.p.da, x.p.a);
  // rotte Amazon nelle ALTRE station, per ID e per nome
  const rottaAltrove = new Map<string, StationCsv[]>();
  const pacchiAltrove = new Map<string, number>();
  const presenteAltrove = new Map<string, Set<StationCsv>>();
  for (const r of x.flex) {
    if (r.station === x.st || r.data < x.p.da || r.data > x.p.a) continue;
    if (!presenteAltrove.has(r.driverId)) presenteAltrove.set(r.driverId, new Set());
    presenteAltrove.get(r.driverId)!.add(r.station);
    if (r.pacchi <= x.sogliaPacchi) continue;
    for (const k of [`${r.driverId}|${r.data}`, `${normName(r.nome)}|${r.data}`]) {
      rottaAltrove.set(k, [...(rottaAltrove.get(k) ?? []), r.station]);
      pacchiAltrove.set(k, (pacchiAltrove.get(k) ?? 0) + r.pacchi);
    }
  }

  const mezzi = new Set((x.p.addettiMezzi ?? []).map(normName));
  for (const r of x.dettaglio) {
    if (isDispatcher(r.contratto, r.driver, dispatcher)) {
      r.categoria = "";
      if (r.esitoBase !== "OK" || r.ore > 0) r.nota = "Dispatcher: escluso dai controlli";
      continue;
    }
    // R2–R4: indipendenti da Amazon, valgono anche nei giorni senza CSV
    if (r.valoreAnomalo || r.ore > SOGLIA_ORE_GIORNO) {
      const parti = [
        ...(r.valoreAnomalo ? [`Valore anomalo: ${r.valoreAnomalo} (non usato per trasferta/rotta)`] : []),
        ...(r.ore > SOGLIA_ORE_GIORNO ? [r.oreDoppie ? `risultano ${g(r.ore)} h perché è in tutti e due i tracking: ${g(r.oreDoppie[0])} h nel tracking STD e ${g(r.oreDoppie[1])} h nel tracking SIC (stesso ID driver o stesso nome). In uno dei due va tolto` : `Ore giornaliere oltre 10: ${g(r.ore)} h lavorate`] : []),
      ];
      r.extra.push({ cat: "ORE", nota: parti.join(" | ") + ": verificare e correggere il tracking" });
    }
    if (!x.p.senzaAccordoDomenica && r.tipo.includes("STD") && weekday(r.data) === 6 && r.oreAccordo > 0) {
      r.extra.push({ cat: "ACC", nota: `Accordo di domenica (STD): ${g(r.oreAccordo)} h nella riga Accordo, cancellare` });
    }
    // Ha fatto una rotta Amazon in un'altra DS e qui non ha ore: il problema è della station di appartenenza (questa), anche se manca il suo CSV
    const kAltrove = rottaAltrove.has(`${r.driverId}|${r.data}`) ? `${r.driverId}|${r.data}` : `${normName(r.driver)}|${r.data}`;
    const fuori = rottaAltrove.get(kAltrove);
    if (fuori && r.ore === 0 && r.pacchi === null) {
      const dove = [...new Set(fuori)].join(", ");
      if (r.oreMalattia > 0) { r.categoria = ""; r.nota = `Malattia batte il lavorato: ${g(r.oreMalattia)} h di malattia/infortunio nel tracking, rotta Amazon su ${dove}`; r.malattiaConRotta = { pacchi: pacchiAltrove.get(kAltrove) ?? 0, dove }; }
      else { r.categoria = "-1"; r.nota = `Ha lavorato in altra DS: rotta Amazon su ${dove} (${pacchiAltrove.get(kAltrove)} pacchi), nel tracking di ${x.st} 0 ore. Scrivere ore e trasferta` + (r.riposo ? ` | riga RIPOSO: ${r.riposo}` : ""); }
      promuoviExtra(r);
      continue;
    }
    if (r.esitoBase === "N/D") {
      r.categoria = fuori ? "" : "?";
      r.nota = fuori ? `Rotta Amazon su ${[...new Set(fuori)].join(", ")}: prestito ad altra station` : "CSV Amazon mancante per questo giorno";
      promuoviExtra(r);
      continue;
    }
    // addetto ai mezzi: vale come se avesse sempre il giustificativo MEZZI
    const giust = giustificativo(r.riposo, r.noteCelle, codici, note) ?? (nomeInElenco(mezzi, r.driver) ? "MEZZI (addetto allo spostamento mezzi)" : null);
    // sigle della riga RIPOSO che il sito non conosce: non decidono niente, ma dove un giustificativo cambierebbe l'esito
    // (+1 e ore senza rotta) si chiede a chi fa la verifica cosa vogliono dire
    const ignote = giust ? [] : leggiRiposo(r.riposo, codici, note).ignote;
    const altrove = rottaAltrove.get(`${r.driverId}|${r.data}`) ?? rottaAltrove.get(`${normName(r.driver)}|${r.data}`);
    const noteCella = r.noteCelle && !r.riposo ? ` (commento di cella: ${r.noteCelle})` : "";
    if (r.esitoBase === "ALERT +1" || (r.esitoBase === "CHECK formula" && r.categoriaBase.startsWith("E."))) {
      if (giust) { r.categoria = ""; r.nota = `Giustificativo ${giust}${noteCella}: nessun alert`; }
      else if (altrove) { r.categoria = ""; r.nota = `Rotta Amazon su ${[...new Set(altrove)].join(", ")}: prestito ad altra station`; }
      else { r.categoria = "+1"; r.nota = r.notaBase + (r.riposo ? ` | riga RIPOSO: ${r.riposo} (non è un giustificativo)` : ""); if (ignote.length) r.sigleIgnote = ignote; }
    } else if (r.esitoBase === "ALERT -1" && r.ore === 0 && r.oreMalattia > 0) {
      // R1: il tracking è la fonte retributiva, malattia/infortunio prevalgono sul lavorato
      r.categoria = "";
      r.nota = `Malattia batte il lavorato: ${g(r.oreMalattia)} h di malattia/infortunio nel tracking, Amazon ${r.pacchi} pacchi`;
      r.malattiaConRotta = { pacchi: r.pacchi ?? 0 };
    } else if (r.esitoBase === "ALERT -1" && r.ore > 0 && giust && CODICI_SAME.has(giust)) {
      // same day: giro corto con poche ore e la rotta su Amazon, scritto nella riga RIPOSO o nel commento della cella (chiarito dagli OS il 25/11/2026)
      r.categoria = "";
      r.nota = `Same day${noteCella}: ${g(r.ore)} h con ${r.pacchi} pacchi, nessun alert`;
    } else if (r.esitoBase === "ALERT -1" && r.categoriaBase.startsWith("D3.") && r.ore >= ORE_TURNO_CORTO_MOG && /\bmog\b/i.test(r.contratto)) {
      // i somministrati MOG fanno turni corti (3–3,5 h con pochi pacchi): è il loro turno, non ore mancanti (deciso il 01/12/2026)
      r.categoria = "";
      r.nota = `Turno corto MOG: ${g(r.ore)} h con ${r.pacchi} pacchi, nessun alert`;
    } else if (r.esitoBase === "ALERT -1") {
      r.categoria = "-1";
      r.nota = r.notaBase;
    } else if (r.trasferta === 1 && r.inRotta === 1) {
      r.categoria = "ok";
      r.nota = r.notaBase;
    } else if (r.ore > 0 && r.inRotta === 0 && r.trasferta === 0) {
      // Ore pagate senza una rotta: nessuna riga su Amazon, oppure una riga con zero o pochi pacchi (riunione sul controllo dei
      // tracking, titolare 29/12/2026: il 24/12 a DVN1 quattro ore per la restituzione dei mezzi, riga Amazon a zero pacchi,
      // nessuna segnalazione). Prima si guardava solo chi su Amazon non c'era per niente.
      if (giust) { r.categoria = ""; r.nota = `Giustificativo ${giust}${noteCella}`; }
      else if (altrove) { r.categoria = ""; r.nota = `Rotta Amazon su ${[...new Set(altrove)].join(", ")}: prestito ad altra station`; }
      else { r.categoria = "H"; r.nota = `${g(r.ore)} h nel tracking, ${r.pacchi === null ? "nessuna riga Amazon" : r.pacchi === 0 ? "su Amazon zero pacchi" : r.pacchi === 1 ? "su Amazon un pacco solo" : `su Amazon solo ${r.pacchi} pacchi`}, trasferta 0` + (r.riposo ? ` | riga RIPOSO: ${r.riposo}` : ""); if (ignote.length) r.sigleIgnote = ignote; }
    } else {
      r.categoria = "";
      r.nota = r.notaBase;
    }
    promuoviExtra(r);
  }

  // A: in Amazon con rotta, assente dai tracking della station
  for (const n of x.nonInTracking) {
    if (!n.inRotta) { n.categoria = ""; n.nota = "Sotto soglia pacchi: nessun alert"; continue; }
    const prest = altri.byId.get(`${n.driverId}|${n.data}`) ?? altri.byName.get(`${normName(n.driver)}|${n.data}`);
    if (prest?.length) {
      n.categoria = "";
      n.nota = `Prestito da ${prest.map((v) => `${v.station} ${v.tipo}`).join(", ")}: nel tracking con ${prest.map((v) => g(v.ore)).join("+")} h quel giorno`;
      continue;
    }
    // è scritto nel tracking di un'altra nostra station ma quel giorno lì non ha ore: lo segnala la sua station, qui niente
    const casa = altri.membri.get(n.driverId) ?? altri.membri.get(normName(n.driver));
    if (casa) { n.categoria = ""; n.nota = `È di ${casa}: segnalato tra i problemi di ${casa} (ha lavorato in altra DS, senza ore nel suo tracking)`; continue; }
    n.categoria = "A";
    const other = [...(presenteAltrove.get(n.driverId) ?? [])].sort();
    n.nota = other.length ? `presente in Amazon anche su: ${other.join(", ")} → probabile prestito` : "nuovo assunto, dimesso o nome diverso nel tracking?";
  }
}

/** Se il giorno non ha già un alert +1/−1/H, il simbolo diventa ORE o ACC (R5). */
function promuoviExtra(r: RisultatoGiorno) {
  if (!r.extra.length || ["+1", "-1", "H"].includes(r.categoria)) return;
  r.categoria = r.extra[0].cat;
  r.nota = r.extra.map((e) => e.nota).join(" | ");
}

/** Tutti gli alert di un giorno: il simbolo principale (+1/−1/H) più ORE/ACC. */
export function alertDelGiorno(r: RisultatoGiorno): Categoria[] {
  const out: Categoria[] = ["+1", "-1", "H"].includes(r.categoria) ? [r.categoria] : [];
  for (const e of r.extra) out.push(e.cat);
  return out;
}

// ------------------------------------------------------------------ riepiloghi

export type RiepilogoTipo = {
  tipo: string; driver: number; trasferteTracking: number; giorniInRottaAmazon: number;
  alertPiu1: number; alertMeno1: number; trasf1AManoSenzaOre: number; eurPiu1: number; eurMeno1: number;
};

/** Riepilogo come lo script v2 (per tipo STD / SIC / TOT, esiti base). */
export function riepilogoBase(e: EsitoSettimanale): RiepilogoTipo[] {
  return (["STD", "SIC", "TOT"] as const).map((tipo) => {
    const sub = e.dettaglio.filter((r) => (tipo === "TOT" || r.tipo.includes(tipo)) && r.esitoBase !== "N/D");
    const p1 = sub.filter((r) => r.esitoBase === "ALERT +1").length;
    const m1 = sub.filter((r) => r.esitoBase === "ALERT -1").length;
    return {
      tipo, driver: new Set(sub.map((r) => r.driverId)).size,
      trasferteTracking: sub.reduce((s, r) => s + r.trasferta, 0),
      giorniInRottaAmazon: sub.reduce((s, r) => s + r.inRotta, 0),
      alertPiu1: p1, alertMeno1: m1,
      trasf1AManoSenzaOre: sub.filter((r) => r.esitoBase === "CHECK formula").length,
      eurPiu1: p1 * IND_EUR, eurMeno1: m1 * IND_EUR,
    };
  });
}

/** Una riga per driver (pagina e foglio Risultato), con i simboli per giorno. */
export type RigaDriver = {
  station: Station; tipo: string; driver: string; driverId: string; contratto: string;
  simboli: Record<string, Categoria>; giorniLavorati: number; trasferte: number; rotte: number;
  piu1: number; meno1: number; h: number; a: number; ore: number; acc: number; daVerificare: string; nota: string;
};

export function righePerDriver(e: EsitoSettimanale): RigaDriver[] {
  const by = new Map<string, RisultatoGiorno[]>();
  for (const r of e.dettaglio) {
    const k = `${r.tipo}|${r.driverId}|${r.driver}`;
    by.set(k, [...(by.get(k) ?? []), r]);
  }
  const out: RigaDriver[] = [];
  for (const rs of by.values()) {
    const f = rs[0];
    const simboli: Record<string, Categoria> = {};
    for (const r of rs) simboli[r.data] = r.categoria;
    const alert = rs.filter((r) => alertDelGiorno(r).length > 0);
    const conta = (c: string) => rs.filter((r) => alertDelGiorno(r).includes(c as Categoria)).length;
    out.push({
      station: e.station, tipo: f.tipo, driver: f.driver, driverId: f.driverId.startsWith("NOID|") ? "" : f.driverId, contratto: f.contratto,
      simboli, giorniLavorati: rs.filter((r) => r.ore > 0).length, trasferte: rs.reduce((s, r) => s + r.trasferta, 0),
      rotte: rs.reduce((s, r) => s + r.inRotta, 0),
      piu1: conta("+1"), meno1: conta("-1"), h: conta("H"), a: 0, ore: conta("ORE"), acc: conta("ACC"),
      daVerificare: alert.flatMap((r) => alertDelGiorno(r).map((c) => `${Number(r.data.slice(8, 10))}(${c})`)).join(", "),
      nota: [...new Set([
        ...(f.driverId.startsWith("NOID|") ? ["ID mancante nel tracking"] : []),
        ...rs.filter((r) => r.categoria === "" && r.nota.startsWith("Dispatcher")).slice(0, 1).map((r) => r.nota),
        ...alert.flatMap((r) => [r.nota, ...r.extra.map((e) => e.nota)]).filter(Boolean).slice(0, 3),
      ])].join(" | "),
    });
  }
  // driver Amazon senza tracking (A): una riga per driver
  const byA = new Map<string, EsitoSettimanale["nonInTracking"]>();
  for (const n of e.nonInTracking) if (n.categoria === "A") byA.set(n.driverId, [...(byA.get(n.driverId) ?? []), n]);
  for (const ns of byA.values()) {
    const simboli: Record<string, Categoria> = {};
    for (const n of ns) simboli[n.data] = "A";
    out.push({
      station: e.station, tipo: "AMAZON", driver: ns[0].driver, driverId: ns[0].driverId, contratto: "",
      simboli, giorniLavorati: 0, trasferte: 0, rotte: ns.length, piu1: 0, meno1: 0, h: 0, a: ns.length, ore: 0, acc: 0,
      daVerificare: ns.map((n) => `${Number(n.data.slice(8, 10))}(A)`).join(", "), nota: ns[0].nota,
    });
  }
  const tot = (r: RigaDriver) => r.piu1 + r.meno1 + r.h + r.a + r.ore + r.acc;
  return out.sort((x, y) => tot(y) - tot(x) || cmpStr(x.tipo, y.tipo) || cmpStr(x.driver, y.driver));
}

/** Per i test e gli export: giorni consecutivi lavorati più lunghi in una lista di date ISO. */
export function maxConsecutivi(dateLavorate: string[]): { n: number; dal: string; al: string } {
  const s = [...new Set(dateLavorate)].sort();
  let best = { n: 0, dal: "", al: "" };
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && addDays(s[i - 1], 1) !== s[i]) start = i;
    const n = i - start + 1;
    if (n > best.n) best = { n, dal: s[start], al: s[i] };
  }
  return best;
}
