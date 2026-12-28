/**
 * Harmony (portale Amazon Logistics → DSP portal): rotte pagate e km pagati per rotta, dallo ZIP settimanale
 * «PROF Weekly Report-AAAA-MM-GG.zip» (consegne del titolare del 16/12/2026, docs/portale/HARMONY.md). Regole pure, senza
 * database: il file si legge nel browser e al sito arrivano solo le rotte già contate, senza nomi dei driver.
 *
 * Regole (confermate dal titolare):
 * 1. una rotta = station + giorno + `Percorso`;
 * 2. una sola versione per rotta: se c'è almeno una riga con `Escluso? = no` valgono solo quelle; se ci sono solo righe `sì`
 *    la rotta si conta come pagata ed è **provvisoria** (Amazon non l'ha ancora confermata);
 * 3. una rotta con due driver ha due righe: è una rotta sola, i pacchi si sommano, i km stanno su una riga sola;
 * 4. km pagati = somma di `Indennità Distanza Totale`; una cella vuota vuol dire nessun km su quella riga;
 * 5. gli esclusi finora sono quasi tutti MFN Pickup (SWA). Un escluso di un altro tipo **si conta come pagato** (titolare
 *    17/12/2026: «quelle escluse vengono pagate, mettile pagate di default; dopo due settimane arriva la fattura e quella è
 *    ufficiale»): resta provvisorio e segnato (`daVerificare`), per dire quante sono;
 * 6. **ogni rescue vale una rotta** (titolare 28/12/2026): le rescue di un giorno hanno tutte lo stesso `Percorso` (un codice
 *    «D…» uguale per tutte le station, o «Elf» alla vigilia), quindi per loro la regola 1 ne conterebbe una sola. Conta ogni
 *    riga, e la fattura fa lo stesso («Rescue - Block of 7 Hours 48 Minutes», quantità = quante sono).
 */
import { classifica } from "@/domain/fatture/classifica";

export type RigaHarmony = {
  data: string; stazione: string; percorso: string; tipo: string; durataMin: number | null;
  inizio: string | null; fine: string | null; kmPianificati: number | null; kmPagati: number | null;
  consegnati: number | null; resi: number | null; ritiri: number | null; escluso: boolean;
  /** solo per contare i driver della rotta nel browser: non esce mai dal PC */
  driver: string;
};

export type RottaHarmony = {
  data: string; stazione: string; percorso: string; tipoServizio: string; durataMin: number | null;
  kmPianificati: number; kmPagati: number; pacchiConsegnati: number; pacchiResi: number; ritiri: number; nDriver: number;
  checkIn: string | null; checkOut: string | null;
  /** SWA = rotte MFN Pickup (SWAIN…) */
  swa: boolean;
  /** solo righe «Escluso? = sì»: contata come pagata, in attesa di Amazon */
  provvisoria: boolean;
  /** escluso di un tipo diverso da MFN: contato come pagato (provvisorio), segnato per poterlo dire */
  daVerificare: boolean;
};

export type GiornoHarmony = {
  data: string; stazione: string; rotte: number; km: number; rotteSwa: number; kmSwa: number; provvisorie: number;
  daVerificare: number; pacchi: number;
  /** km del CSV di controllo «Weekly Report» (somma delle righe non escluse): null se il CSV non c'è */
  kmControllo: number | null;
  /** buchi nella sequenza SWAIN1…SWAINn del giorno: un indizio di SWA chieste e non ancora entrate, non una prova */
  swaMancanti: string[];
  /** rotte che Amazon ha annullato in ritardo (colonna «Annullamento AMZL in ritardo» del Weekly Report): in fattura sono la
   *  voce «AMZL Late Cancel», pagata a parte, e NON sono rotte. null = il riepilogo non c'è o non lo dice (non è zero) */
  annullateAmzl: number | null;
  /** le stesse annullate divise per tipo di rotta; null = non si sa (file letto prima che il sito le dividesse, o riepilogo senza il tipo) */
  annullateTipi?: AnnullateTipi | null;
};

export type FileHarmony = {
  settimana: string; stazione: string; righe: number; rotte: RottaHarmony[]; giorni: GiornoHarmony[];
  /** cose da dire al titolare (escluso di un tipo nuovo, km che non tornano con il Weekly Report, colonne mancanti…) */
  avvisi: string[];
};

/** Lettore CSV con virgolette ("a, b" e "" dentro le virgolette), BOM iniziale, a capo \n o \r\n. */
export function leggiCsv(testo: string): string[][] {
  const t = testo.replace(/^﻿/, "");
  const righe: string[][] = [];
  let riga: string[] = [], cella = "", dentro = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (dentro) {
      if (c === '"') { if (t[i + 1] === '"') { cella += '"'; i++; } else dentro = false; } else cella += c;
    } else if (c === '"') dentro = true;
    else if (c === ",") { riga.push(cella); cella = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      riga.push(cella); righe.push(riga); riga = []; cella = "";
    } else cella += c;
  }
  if (cella !== "" || riga.length) { riga.push(cella); righe.push(riga); }
  return righe.filter((r) => r.some((x) => x.trim() !== ""));
}

/** Numero di una cella: vuoto o N/D = null; accetta la virgola decimale. */
export function numero(s: string | undefined): number | null {
  const x = (s ?? "").trim().replace(/\s/g, "");
  if (!x || /^n\/?d$/i.test(x) || x === "-") return null;
  const n = Number(/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(x) ? x.replace(/\./g, "").replace(",", ".") : x.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** «7 h 48 min», «9 ora», «3 h 54 min», «45 min», «PT7H48M» → minuti. */
export function durataMinuti(s: string | undefined): number | null {
  const x = (s ?? "").trim();
  if (!x || /^n\/?d$/i.test(x)) return null;
  const iso = /^PT(?:(\d+)H)?(?:(\d+)M)?$/i.exec(x);
  if (iso) return Number(iso[1] ?? 0) * 60 + Number(iso[2] ?? 0);
  const h = /(\d+)\s*(?:h|ora|ore)\b/i.exec(x), m = /(\d+)\s*min/i.exec(x);
  if (!h && !m) return null;
  return Number(h?.[1] ?? 0) * 60 + Number(m?.[1] ?? 0);
}

/** «Bologna (DER1)» → DER1. */
export const stazioneDa = (s: string) => (/\(([A-Z]{3}\d)\)/.exec(s)?.[1] ?? s.trim().toUpperCase());
const SI = (s: string) => /^s[iì]$/i.test(s.trim()) || /^true$/i.test(s.trim());
export const eSwa = (tipo: string) => /MFN/i.test(tipo);
export const eRescue = (tipo: string) => /^rescue\b/i.test(tipo.trim());

const COLONNE = {
  data: "Data", stazione: "Stazione", driver: "Affiliato consegna", percorso: "Percorso", tipo: "Tipo di servizio", durata: "Durata pianificata",
  inizio: "Inizio turno", fine: "Fine turno", kmPianificati: "Distanza totale pianificata", kmPagati: "Indennità Distanza Totale",
  consegnati: "Pacchetti pianificati consegnati", resi: "Pacchi restituiti", ritiri: "Pacchetti di ritiro pianificati", escluso: "Escluso?",
} as const;

/** Righe del CSV «PROF Service Details Report». Lancia un errore chiaro se mancano colonne. */
export function righeServiceDetails(testo: string): RigaHarmony[] {
  const [testa, ...corpo] = leggiCsv(testo);
  if (!testa) throw new Error("Il CSV delle rotte è vuoto.");
  const idx = Object.fromEntries(Object.entries(COLONNE).map(([k, nome]) => [k, testa.findIndex((h) => h.trim() === nome)])) as Record<keyof typeof COLONNE, number>;
  const mancano = Object.entries(idx).filter(([k, i]) => i < 0 && k !== "ritiri").map(([k]) => COLONNE[k as keyof typeof COLONNE]);
  if (mancano.length) throw new Error(`Nel CSV delle rotte mancano le colonne: ${mancano.join(", ")}.`);
  const v = (r: string[], k: keyof typeof COLONNE) => (idx[k] >= 0 ? (r[idx[k]] ?? "").trim() : "");
  return corpo
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(v(r, "data")) && v(r, "percorso"))
    .map((r) => ({
      data: v(r, "data"), stazione: stazioneDa(v(r, "stazione")), percorso: v(r, "percorso"), tipo: v(r, "tipo"), durataMin: durataMinuti(v(r, "durata")),
      inizio: v(r, "inizio") || null, fine: v(r, "fine") || null, kmPianificati: numero(v(r, "kmPianificati")), kmPagati: numero(v(r, "kmPagati")),
      consegnati: numero(v(r, "consegnati")), resi: numero(v(r, "resi")), ritiri: numero(v(r, "ritiri")), escluso: SI(v(r, "escluso")), driver: v(r, "driver"),
    }));
}

/** Km del CSV di controllo «PROF Weekly Report» per station e giorno (righe per tipo di servizio, solo non escluse). */
export function kmWeeklyReport(testo: string): Map<string, number> {
  const [testa, ...corpo] = leggiCsv(testo);
  const iD = testa?.indexOf("Data") ?? -1, iS = testa?.indexOf("Stazione") ?? -1, iK = testa?.indexOf("Indennità Distanza Totale") ?? -1;
  const m = new Map<string, number>();
  if (iD < 0 || iS < 0 || iK < 0) return m;
  for (const r of corpo) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r[iD] ?? "")) continue;
    const k = `${stazioneDa(r[iS])}|${r[iD]}`;
    m.set(k, (m.get(k) ?? 0) + (numero(r[iK]) ?? 0));
  }
  return m;
}

/**
 * Rotte annullate in ritardo da Amazon per station e giorno, dal «PROF Weekly Report» (colonna «Annullamento AMZL in ritardo»,
 * una riga per tipo di servizio). Cella vuota = nessuna; «N/D» = Amazon non lo dice: quella riga non si conta. Un giorno
 * senza righe leggibili non entra nella mappa (dato mancante, non zero). Se la colonna non c'è la mappa è vuota.
 */
export function annullateWeeklyReport(testo: string): Map<string, number> {
  const [testa, ...corpo] = leggiCsv(testo);
  const iD = testa?.indexOf("Data") ?? -1, iS = testa?.indexOf("Stazione") ?? -1, iA = testa?.findIndex((c) => /^Annullamento AMZL in ritardo\??$/i.test(c.trim())) ?? -1;
  const m = new Map<string, number>();
  if (iD < 0 || iS < 0 || iA < 0) return m;
  for (const r of corpo) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r[iD] ?? "")) continue;
    const v = (r[iA] ?? "").trim();
    if (v !== "" && !/^\d+$/.test(v)) continue;
    const k = `${stazioneDa(r[iS])}|${r[iD]}`;
    m.set(k, (m.get(k) ?? 0) + (v === "" ? 0 : Number(v)));
  }
  return m;
}

/** Le annullate in ritardo divise per tipo di rotta: sommate danno `annullateAmzl`. */
export type AnnullateTipi = { next: number; same: number; swa: number; /** tipo di servizio che il sito non riconosce */ altro: number };
/** Il tipo di rotta di una riga del riepilogo, con la stessa classificazione delle fatture (tipo di servizio + durata del blocco). */
export function tipoRotta(tipoServizio: string, durataMin: number | null): keyof AnnullateTipi {
  const tipo = tipoServizio.trim();
  if (!tipo) return "altro";
  const h = durataMin ? Math.floor(durataMin / 60) : 0, m = durataMin ? durataMin % 60 : 0;
  const classe = classifica(durataMin ? `${tipo} - Block of ${h} Hours${m ? ` ${m} Minutes` : ""}` : tipo);
  return classe === "ND_SWA" ? "swa" : classe.startsWith("ND_") ? "next" : classe.startsWith("SD_") ? "same" : "altro";
}
/**
 * Le stesse annullate di `annullateWeeklyReport`, divise per tipo di rotta (il riepilogo ha una riga per tipo di servizio, con
 * la durata del blocco). Stesse regole: vuoto = nessuna, «N/D» non si conta, un giorno senza righe leggibili non entra.
 */
export function annullateTipiWeeklyReport(testo: string): Map<string, AnnullateTipi> {
  const [testa, ...corpo] = leggiCsv(testo);
  const col = (re: RegExp) => testa?.findIndex((c) => re.test(c.trim())) ?? -1;
  const iD = col(/^Data$/), iS = col(/^Stazione$/), iA = col(/^Annullamento AMZL in ritardo\??$/i), iT = col(/^Tipo di servizio$/i), iH = col(/^Durata pianificata$/i);
  const m = new Map<string, AnnullateTipi>();
  if (iD < 0 || iS < 0 || iA < 0 || iT < 0) return m;
  for (const r of corpo) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r[iD] ?? "")) continue;
    const v = (r[iA] ?? "").trim();
    if (v !== "" && !/^\d+$/.test(v)) continue;
    const k = `${stazioneDa(r[iS])}|${r[iD]}`;
    const t = m.get(k) ?? m.set(k, { next: 0, same: 0, swa: 0, altro: 0 }).get(k)!;
    t[tipoRotta(r[iT] ?? "", iH < 0 ? null : durataMinuti(r[iH]))] += v === "" ? 0 : Number(v);
  }
  return m;
}

const arr = (n: number) => Math.round(n * 100) / 100;
const minimo = (xs: (string | null)[]) => xs.filter((x): x is string => !!x).sort()[0] ?? null;
const massimo = (xs: (string | null)[]) => xs.filter((x): x is string => !!x).sort().at(-1) ?? null;

const chiaveRescue = (stazione: string, data: string, durataMin: number | null) => `${stazione}|${data}|${durataMin ?? ""}`;
/** Quante rescue Amazon scrive nel riepilogo «PROF Weekly Report» (colonna «completato»), per station, giorno e durata. */
export function rescueWeeklyReport(testo: string): Map<string, number> {
  const [testa, ...corpo] = leggiCsv(testo);
  const col = (nome: string) => testa?.findIndex((c) => c.trim() === nome) ?? -1;
  const iD = col("Data"), iS = col("Stazione"), iT = col("Tipo di servizio"), iH = col("Durata pianificata"), iC = col("completato");
  const m = new Map<string, number>();
  if (iD < 0 || iS < 0 || iT < 0 || iC < 0) return m;
  for (const r of corpo) {
    const n = numero(r[iC]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r[iD] ?? "") || !eRescue(r[iT] ?? "") || !n) continue;
    const k = chiaveRescue(stazioneDa(r[iS]), r[iD], iH < 0 ? null : durataMinuti(r[iH]));
    m.set(k, (m.get(k) ?? 0) + n);
  }
  return m;
}

/** Un totale diviso in n parti che, sommate, danno di nuovo il totale: il resto va sulla prima. */
function parti(totale: number, n: number): number[] {
  const una = Math.floor(totale / n);
  return Array.from({ length: n }, (_, i) => (i ? una : arr(totale - una * (n - 1))));
}

/**
 * Le rotte pagate: una per station, giorno e percorso, con le regole in testa al file; le rescue una per riga («Elf», «Elf #2»…).
 * `rescue` (dal riepilogo) serve se Amazon ne scrive più d'una su una riga sola: la riga si divide, i km totali non cambiano.
 */
export function rotteHarmony(righe: RigaHarmony[], rescue?: Map<string, number>): RottaHarmony[] {
  const gruppi = new Map<string, RigaHarmony[]>();
  for (const r of righe) { const k = `${r.stazione}|${r.data}|${r.percorso}`; (gruppi.get(k) ?? gruppi.set(k, []).get(k)!).push(r); }
  const out: RottaHarmony[] = [];
  const rotta = (solo: RigaHarmony[], percorso: string, provvisoria: boolean): RottaHarmony => {
    const tipo = solo.find((r) => r.tipo)?.tipo ?? "";
    const somma = (f: (r: RigaHarmony) => number | null) => arr(solo.reduce((t, r) => t + (f(r) ?? 0), 0));
    return {
      data: solo[0].data, stazione: solo[0].stazione, percorso, tipoServizio: tipo,
      durataMin: solo.map((r) => r.durataMin).find((x) => x !== null) ?? null,
      kmPianificati: somma((r) => r.kmPianificati), kmPagati: somma((r) => r.kmPagati),
      pacchiConsegnati: somma((r) => r.consegnati), pacchiResi: somma((r) => r.resi), ritiri: somma((r) => r.ritiri),
      nDriver: new Set(solo.map((r) => r.driver).filter(Boolean)).size,
      checkIn: minimo(solo.map((r) => r.inizio)), checkOut: massimo(solo.map((r) => r.fine)),
      swa: eSwa(tipo), provvisoria, daVerificare: provvisoria && !eSwa(tipo),
    };
  };
  const nome = (percorso: string, i: number) => (i ? `${percorso} #${i + 1}` : percorso);
  for (const g of gruppi.values()) {
    const valide = g.filter((r) => !r.escluso);
    const solo = valide.length ? valide : g;
    const provvisoria = !valide.length;
    const normali = solo.filter((r) => !eRescue(r.tipo)), soccorsi = solo.filter((r) => eRescue(r.tipo));
    if (normali.length) out.push(rotta(normali, g[0].percorso, provvisoria));
    soccorsi.forEach((r, i) => out.push(rotta([r], nome(g[0].percorso, i + (normali.length ? 1 : 0)), provvisoria)));
  }
  // una sola riga per più rescue: si divide per quante ne dice il riepilogo di Amazon
  for (const [k, n] of rescue ?? []) {
    const qui = out.filter((r) => eRescue(r.tipoServizio) && !r.provvisoria && chiaveRescue(r.stazione, r.data, r.durataMin) === k);
    if (qui.length !== 1 || n < 2 || !Number.isInteger(n)) continue;
    const r = qui[0], km = parti(r.kmPagati, n), kmP = parti(r.kmPianificati, n), pc = parti(r.pacchiConsegnati, n), rs = parti(r.pacchiResi, n), rt = parti(r.ritiri, n);
    out.splice(out.indexOf(r), 1, ...km.map((x, i) => ({ ...r, percorso: nome(r.percorso, i), kmPagati: x, kmPianificati: kmP[i], pacchiConsegnati: pc[i], pacchiResi: rs[i], ritiri: rt[i] })));
  }
  return out.sort((a, b) => a.stazione.localeCompare(b.stazione) || a.data.localeCompare(b.data) || a.percorso.localeCompare(b.percorso, "it", { numeric: true }));
}


/** I tipi valgono solo se, sommati, danno il totale del giorno: altrimenti restano null (meglio mancante che sbagliato). */
function tipiSeTornano(totale: number | undefined, t: AnnullateTipi | undefined): AnnullateTipi | null {
  if (totale === undefined || !t) return null;
  const ok = [t.next, t.same, t.swa, t.altro].every((x) => Number.isInteger(x) && x >= 0) && t.next + t.same + t.swa + t.altro === totale;
  return ok ? { next: t.next, same: t.same, swa: t.swa, altro: t.altro } : null;
}

/** Riepilogo per station e giorno. `kmControllo` dal Weekly Report, se c'è. */
export function giorniHarmony(rotte: RottaHarmony[], kmControllo?: Map<string, number>, annullate?: Map<string, number>, annullateTipi?: Map<string, AnnullateTipi>): GiornoHarmony[] {
  const per = new Map<string, GiornoHarmony>();
  const swaVisti = new Map<string, Set<number>>();
  for (const r of rotte) {
    const k = `${r.stazione}|${r.data}`;
    const g = per.get(k) ?? { data: r.data, stazione: r.stazione, rotte: 0, km: 0, rotteSwa: 0, kmSwa: 0, provvisorie: 0, daVerificare: 0, pacchi: 0, kmControllo: kmControllo?.has(k) ? kmControllo.get(k)! : null, annullateAmzl: annullate?.has(k) ? annullate.get(k)! : null, annullateTipi: tipiSeTornano(annullate?.get(k), annullateTipi?.get(k)), swaMancanti: [] };
    per.set(k, g);
    const n = /^SWAIN(\d+)$/i.exec(r.percorso);
    if (n) (swaVisti.get(k) ?? swaVisti.set(k, new Set()).get(k)!).add(Number(n[1]));
    if (r.daVerificare) g.daVerificare++; // escluse non SWA: contate come pagate, e contate a parte per dirlo
    g.rotte++; g.km = arr(g.km + r.kmPagati); g.pacchi += r.pacchiConsegnati;
    if (r.swa) { g.rotteSwa++; g.kmSwa = arr(g.kmSwa + r.kmPagati); }
    if (r.provvisoria) g.provvisorie++;
  }
  for (const [k, s] of swaVisti) {
    const max = Math.max(...s);
    per.get(k)!.swaMancanti = Array.from({ length: max }, (_, i) => i + 1).filter((i) => !s.has(i)).map((i) => `SWAIN${i}`);
  }
  return [...per.values()].sort((a, b) => a.stazione.localeCompare(b.stazione) || a.data.localeCompare(b.data));
}

/** Km delle rotte non provvisorie: è quello che il Weekly Report somma (non conta le righe escluse). */
export const kmConfermati = (rotte: RottaHarmony[], stazione: string, data: string) =>
  arr(rotte.filter((r) => r.stazione === stazione && r.data === data && !r.provvisoria).reduce((t, r) => t + r.kmPagati, 0));

/** Domenica della settimana Amazon di un giorno (la settimana va da domenica a sabato). */
export function domenicaDi(giorno: string): string {
  const d = new Date(`${giorno}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

/** Il file completo: CSV delle rotte (obbligatorio) e Weekly Report di controllo (se c'è). */
export function leggiFileHarmony(serviceDetails: string, weeklyReport?: string | null): FileHarmony {
  const righe = righeServiceDetails(serviceDetails);
  if (!righe.length) throw new Error("Il CSV delle rotte non ha righe.");
  const stazioni = [...new Set(righe.map((r) => r.stazione))];
  const rescue = weeklyReport ? rescueWeeklyReport(weeklyReport) : undefined;
  const rotte = rotteHarmony(righe, rescue);
  const controllo = weeklyReport ? kmWeeklyReport(weeklyReport) : undefined;
  const giorni = giorniHarmony(rotte, controllo, weeklyReport ? annullateWeeklyReport(weeklyReport) : undefined, weeklyReport ? annullateTipiWeeklyReport(weeklyReport) : undefined);
  const avvisi: string[] = [];
  for (const r of rotte.filter((x) => x.daVerificare)) avvisi.push(`${r.stazione} ${r.data}, rotta ${r.percorso} (${r.tipoServizio || "tipo vuoto"}): è solo «esclusa» e non è una SWA. È contata come pagata: la fattura dirà se Amazon la paga.`);
  for (const [k, n] of rescue ?? []) {
    const [stazione, data] = k.split("|"), contate = rotte.filter((r) => eRescue(r.tipoServizio) && !r.provvisoria && chiaveRescue(r.stazione, r.data, r.durataMin) === k).length;
    if (contate !== n) avvisi.push(`${stazione} ${data}: le rescue contate dal sito sono ${contate}, il riepilogo di Amazon ne scrive ${n}.`);
  }
  for (const g of giorni) {
    if (g.kmControllo === null) continue;
    const conf = kmConfermati(rotte, g.stazione, g.data);
    if (Math.abs(conf - g.kmControllo) > 0.5) avvisi.push(`${g.stazione} ${g.data}: i km delle rotte confermate (${conf}) non tornano con il riepilogo del Weekly Report (${g.kmControllo}).`);
  }
  if (stazioni.length > 1) avvisi.push(`Il file ha più station (${stazioni.join(", ")}): si salvano tutte, ognuna con i suoi giorni.`);
  return { settimana: domenicaDi(righe.map((r) => r.data).sort()[0]), stazione: stazioni.join(","), righe: righe.length, rotte, giorni, avvisi };
}

/** Nomi dei CSV dentro lo ZIP. */
export const eServiceDetails = (nome: string) => /Service Details Report.*\.csv$/i.test(nome);
export const eWeeklyReport = (nome: string) => /(^|\/)[^/]*Weekly Report-\d{4}-\d{2}-\d{2}\.csv$/i.test(nome) && !/Unplanned/i.test(nome);

/**
 * Un giorno già salvato si sostituisce solo con un file estratto dopo (o nello stesso momento): Amazon corregge i dati
 * nei giorni seguenti, e un file vecchio riporterebbe indietro le correzioni.
 */
export const sostituisce = (estrattoNuovo: string, estrattoSalvato: string | null) => !estrattoSalvato || estrattoNuovo >= estrattoSalvato;
