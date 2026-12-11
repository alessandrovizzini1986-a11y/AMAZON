/**
 * Export Telepass Business (CSV ";") → righe della tabella Toll, con STATION
 * dalla mappa dispositivi (porting della funzione telepass() dello script).
 */
import { GLS_CM, mesePrevalente, MESI, numIt, ordinaStation, settimaneDelMese, STATION_TELEPASS, weeknumExcel } from "./comune";

/**
 * Regola d'oro del 3/11/2026 (DLO4): ogni transazione pagata con la TARGA
 * (colonna Pagamento = "Targa", cioè gli accessi Area C Milano) va a DLO4 a
 * prescindere dal codice dispositivo, e l'importo è sempre −7,50
 * (i −4,50 diventano −7,50).
 */
export const AREA_C = { station: "DLO4", importo: -7.5 } as const;

export const INTESTAZIONE_TELEPASS = "ID Transazione;ID Codificato;Movimento;";

/** Il testo è un export Telepass? (prima riga, BOM tolto) */
export const isTelepassCsv = (testo: string) => testo.replace(/^﻿/, "").startsWith("ID Transazione;ID Codificato");

/** Valore in uscita: le date sono Date UTC a mezzanotte, gli orari frazioni di giorno (come Excel). */
export type ValToll = string | number | Date | null;

export type AnomaliaTelepass = { tipo: string; chiave: string; n: number; nota: string };

/** Le tre voci del totale Telepass di una station: pedaggi autostradali, accessi Area C Milano, altro (parcheggi convenzionati, traghetti…). */
export type VociTelepass = { pedaggi: number; areaC: number; altro: number };
export type VoceTelepass = keyof VociTelepass;
export const NOMI_VOCI: Record<VoceTelepass, string> = { pedaggi: "Pedaggi", areaC: "Area C", altro: "Altro" };

/** Voce di una transazione: Area C se è pagata con la targa o il movimento è "Area C Milano", pedaggi se il movimento è "Pedaggio", altro il resto. */
export function voceTelepass(movimento: string | null | undefined, pagataConTarga: boolean): VoceTelepass {
  const m = (movimento ?? "").trim().toLowerCase();
  if (pagataConTarga || m.startsWith("area c")) return "areaC";
  if (m === "pedaggio") return "pedaggi";
  return "altro";
}

/** Un accesso Area C (si paga a giornata): data AAAA-MM-GG, ora HH:MM solo se è vera, importo del file in positivo (se diverso da 7,50 è stato corretto). */
export type AccessoAreaC = { id: string; data: string; ora: string; targa: string; importoFile: number | null };

/** Somma le voci di più station (o aggiunge gli RMPP ai pedaggi): totale per voce, arrotondato al centesimo. */
export function sommaVoci(lista: VociTelepass[]): VociTelepass {
  const t = { pedaggi: 0, areaC: 0, altro: 0 };
  for (const v of lista) { t.pedaggi += v.pedaggi; t.areaC += v.areaC; t.altro += v.altro; }
  return { pedaggi: r2(t.pedaggi), areaC: r2(t.areaC), altro: r2(t.altro) };
}

export type EsitoTelepass = {
  anno: number;
  mese: number;
  nomeFile: string; // MM_Telepass_<Mese>_<AAAA>.xlsx
  foglio: string;
  intestazione: string[]; // 36 colonne (Stato → STATION, + WEEK)
  righe: ValToll[][]; // 35 valori per riga (WEEK è una formula)
  iData: number;
  iOra: number;
  iImporto: number;
  iStation: number;
  settimane: number[];
  stazioni: string[];
  /** station → settimana → somma Importo (come la griglia PVT dopo il ricalcolo) */
  totali: Record<string, Record<number, number>>;
  /** station → totale del mese (somma dei valori grezzi, poi arrotondata) */
  perStation: Record<string, number>;
  totale: number;
  nonMappati: { codice: string; n: number }[];
  /** righe pagate con targa portate a DLO4 (regola Area C) */
  areaC: { n: number; importiCorretti: number; daAltreStation: number; delta: number; perImporto: Record<string, number> };
  /** station → totale del mese diviso in pedaggi, Area C e altro (la somma delle tre voci è perStation) */
  voci: Record<string, VociTelepass>;
  /** gli accessi Area C del file, uno per transazione */
  accessiAreaC: AccessoAreaC[];
  ricondotti: { codice: string; station: string; n: number; importo: number }[];
  fuoriMese: number;
  anomalie: AnomaliaTelepass[];
};

const NUMERICHE = ["Importo", "Prezzo unitario", "Quantità", "Prezzo", "KM", "Durata"];

function data(s: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  return d.getUTCMonth() === +m[2] - 1 ? d : null;
}

function orario(s: string): number | string {
  const m = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(s.trim());
  if (!m || +m[1] > 23 || +m[2] > 59 || +m[3] > 59) return s;
  return (+m[1] * 3600 + +m[2] * 60 + +m[3]) / 86400;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * @param tabella righe del CSV già divise (prima riga = intestazione)
 * @param mappa codice dispositivo → station (dalla tabella TelepassDispositivo)
 */
export function elaboraTelepass(tabella: string[][], mappa: Map<string, string>, opzioni: { regolaAreaC?: boolean } = {}): EsitoTelepass {
  const regolaAreaC = opzioni.regolaAreaC ?? true;
  const hdr = tabella[0].map((h, i) => (i === 0 ? h.replace(/^﻿/, "") : h));
  const body = tabella.slice(1).filter((r) => r.some((x) => x !== ""));
  const idx = (n: string) => {
    const i = hdr.indexOf(n);
    if (i < 0) throw new Error(`nel CSV Telepass manca la colonna "${n}"`);
    return i;
  };
  const iData = idx("Data"), iOra = idx("Orario"), iImp = idx("Importo"), iStato = idx("Stato"), iDisp = idx("Codice dispositivo"), iCdc = idx("CDC veicolo");
  const iPag = hdr.indexOf("Pagamento"), iMov = hdr.indexOf("Movimento"), iTarga = hdr.indexOf("Targa"), iId = hdr.indexOf("ID Transazione");
  const numeriche = new Set(NUMERICHE.map((n) => hdr.indexOf(n)).filter((i) => i >= 0));
  const date = body.map((r) => data(r[iData] ?? ""));
  const { anno, mese } = mesePrevalente(date);
  const intestazione = [...hdr];
  intestazione[iStato] = "STATION";
  intestazione.push("WEEK");

  const nonMappati = new Map<string, number>();
  const ricondotti = new Map<string, { codice: string; station: string; n: number; importo: number }>();
  let fuoriMese = 0;
  const areaC = { n: 0, importiCorretti: 0, daAltreStation: 0, delta: 0, perImporto: {} as Record<string, number> };
  const righe: ValToll[][] = [];
  const vocePerRiga: VoceTelepass[] = [];
  const accessiAreaC: AccessoAreaC[] = [];
  body.forEach((r, k) => {
    const d = date[k];
    if (!d || d.getUTCFullYear() !== anno || d.getUTCMonth() + 1 !== mese) fuoriMese++;
    const disp = (r[iDisp] ?? "").trim();
    let st: string;
    let importo: number | string | null = numIt(r[iImp]);
    const s0 = mappa.get(disp);
    const pagTarga = regolaAreaC && iPag >= 0 && (r[iPag] ?? "").trim().toLowerCase() === "targa";
    if (pagTarga) {
      st = AREA_C.station;
      areaC.n++;
      areaC.perImporto[r[iImp] ?? ""] = (areaC.perImporto[r[iImp] ?? ""] ?? 0) + 1;
      if (importo !== AREA_C.importo) {
        areaC.importiCorretti++;
        if (typeof importo === "number") areaC.delta += AREA_C.importo - importo;
        importo = AREA_C.importo;
      }
      if (s0 !== AREA_C.station) areaC.daAltreStation++;
    } else if (s0 === undefined) {
      st = "NON MAPPATO";
      nonMappati.set(disp, (nonMappati.get(disp) ?? 0) + 1);
    } else if (!STATION_TELEPASS.includes(s0)) {
      // regola confermata il 3/11/2026: STATION non standard (es. VALERIO, VIZZINI) → GLS - CASTEL MAGGIORE
      const kk = `${disp}|${s0}`;
      const x = ricondotti.get(kk) ?? { codice: disp, station: s0, n: 0, importo: 0 };
      x.n++;
      const imp = numIt(r[iImp]);
      if (typeof imp === "number") x.importo += imp;
      ricondotti.set(kk, x);
      st = GLS_CM;
    } else st = s0;
    const voce = voceTelepass(iMov >= 0 ? r[iMov] : null, pagTarga);
    vocePerRiga.push(voce);
    if (voce === "areaC") {
      const imp0 = numIt(r[iImp]);
      const ore = /^(\d{1,2}):(\d{2})/.exec((r[iOra] ?? "").trim());
      accessiAreaC.push({
        id: (iId >= 0 ? r[iId] ?? "" : "").trim() || `${r[iData]}|${r[iOra]}|${k}`,
        data: d ? d.toISOString().slice(0, 10) : "",
        // l'Area C si paga a giornata: Telepass scrive 00:00:01, che non è un orario vero
        ora: ore && !(+ore[1] === 0 && +ore[2] === 0) ? `${ore[1].padStart(2, "0")}:${ore[2]}` : "",
        targa: (iTarga >= 0 ? r[iTarga] ?? "" : "").replace(/\s/g, "").toUpperCase(),
        importoFile: typeof imp0 === "number" && Math.abs(imp0) !== Math.abs(AREA_C.importo) ? Math.abs(imp0) : null,
      });
    }
    righe.push(r.map((v, j): ValToll => {
      if (j === iData) return d;
      if (j === iOra) return orario(v);
      if (j === iStato) return st;
      if (j === iImp) return importo;
      if (numeriche.has(j)) return numIt(v);
      if (j === iDisp || j === iCdc) return /^\d+$/.test(v ?? "") ? Number(v) : v || null;
      return v !== "" ? v : null;
    }));
  });

  const settimane = settimaneDelMese(anno, mese);
  const totali: Record<string, Record<number, number>> = {};
  let totale = 0;
  const perStation: Record<string, number> = {};
  const voci: Record<string, VociTelepass> = {};
  righe.forEach((r, k) => {
    const st = r[iStato] as string;
    const d = r[iData];
    const imp = typeof r[iImp] === "number" ? (r[iImp] as number) : 0;
    totale += imp;
    perStation[st] = (perStation[st] ?? 0) + imp;
    (voci[st] ??= { pedaggi: 0, areaC: 0, altro: 0 })[vocePerRiga[k]] += imp;
    totali[st] ??= {};
    if (d instanceof Date) { const w = weeknumExcel(d); totali[st][w] = (totali[st][w] ?? 0) + imp; }
  });
  for (const st of Object.keys(perStation)) perStation[st] = r2(perStation[st]);
  for (const st of Object.keys(voci)) voci[st] = sommaVoci([voci[st]]);
  for (const st of Object.keys(totali)) for (const w of Object.keys(totali[st])) totali[st][+w] = r2(totali[st][+w]);
  const stazioni = Object.keys(totali).sort(ordinaStation);

  const nm = [...nonMappati].map(([codice, n]) => ({ codice, n })).sort((a, b) => b.n - a.n);
  const ric = [...ricondotti.values()].sort((a, b) => b.n - a.n).map((x) => ({ ...x, importo: r2(x.importo) }));
  const anomalie: AnomaliaTelepass[] = [
    ...nm.map((x) => ({ tipo: "Telepass non in TELEPASS FINALE", chiave: x.codice, n: x.n, nota: "aggiungere il dispositivo in TBusiness_carica_veicoli" })),
    ...ric.map((x) => ({ tipo: "STATION non standard ricondotta a GLS - CASTEL MAGGIORE", chiave: x.codice, n: x.n, nota: `in TELEPASS FINALE STATION = '${x.station}' (regola confermata il 3/11/2026)` })),
    ...(areaC.n ? [{ tipo: "Pagamento con targa (Area C) attribuito a DLO4", chiave: "", n: areaC.n, nota: `regola del 3/11/2026: STATION DLO4 a prescindere dal dispositivo (${areaC.daAltreStation} righe da altre station) e importo sempre -7,50 (${areaC.importiCorretti} importi corretti, ${Object.entries(areaC.perImporto).map(([k, v]) => `${k}: ${v}`).join(", ")})` }] : []),
    ...(fuoriMese ? [{ tipo: "Righe fuori dal mese prevalente", chiave: "", n: fuoriMese, nota: `mese prevalente ${MESI[mese]} ${anno}` }] : []),
  ];
  const mm = String(mese).padStart(2, "0");
  return {
    anno, mese, nomeFile: `${mm}_Telepass_${MESI[mese]}_${anno}.xlsx`, foglio: `${mm}_Telepass_${MESI[mese]}_${anno}`,
    intestazione, righe, iData, iOra, iImporto: iImp, iStation: iStato, settimane, stazioni, totali, perStation, totale: r2(totale),
    nonMappati: nm, ricondotti: ric, areaC: { ...areaC, delta: r2(areaC.delta) }, voci, accessiAreaC, fuoriMese, anomalie,
  };
}

/** Totale per station sul mese. */
export const totaleStation = (e: { perStation: Record<string, number> }, st: string) => e.perStation[st] ?? 0;
