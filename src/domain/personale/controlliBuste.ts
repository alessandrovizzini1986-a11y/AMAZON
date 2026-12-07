/**
 * Controlli dall'Archivio buste (calcoli puri): straordinario a forfait, costo per rotta degli STD, trattenute per persona.
 */
import { categoriaVoce } from "./categoriaVoce";

const r2 = (x: number) => Math.round(x * 100) / 100;

// ── 1. Straordinario a forfait ────────────────────────────────────────────────────────────────────────────────────────
/** Tipo di una voce "di ore in più" dalla descrizione. */
export function tipoOreExtra(descrizione: string): "FORFAIT" | "STRAORDINARIO" | "SUPPLEMENTARE" | "MAGGIORAZIONE" | null {
  const d = descrizione.toUpperCase();
  if (/FORFAIT|FORFETT|FORF\./.test(d)) return "FORFAIT";
  if (/STRAORD/.test(d)) return "STRAORDINARIO";
  if (/SUPPL/.test(d)) return "SUPPLEMENTARE";
  if (/MAGG/.test(d)) return "MAGGIORAZIONE";
  return null;
}
export type VoceExtra = { mese: string; station: string; gruppo: string; codice: string; nome: string; descrizione: string; quantita: number; importo: number };
export type RigaForfait = { mese: string; station: string; codice: string; nome: string; forfait: number; straordinari: number; oreStraordinari: number; supplementari: number; oreSupplementari: number; maggiorazioni: number; voci: string[] };

/**
 * Un cedolino "ha il forfait" se c'è la voce di straordinario a forfait pagata. In quel mese non dovrebbero esserci
 * straordinari o supplementari pagati; le maggiorazioni (festive, notturne) si mostrano a parte, da valutare.
 */
export function controlloForfait(voci: VoceExtra[]): { righe: RigaForfait[]; conErrore: RigaForfait[]; persone: { codice: string; nome: string; station: string; mesiForfait: number; forfait: number; straordinari: number; supplementari: number; maggiorazioni: number; mesiConErrore: number }[] } {
  const m = new Map<string, RigaForfait>();
  for (const v of voci) {
    const t = tipoOreExtra(v.descrizione); if (!t) continue;
    const k = `${v.mese}|${v.gruppo}|${v.codice}`;
    const x = m.get(k) ?? { mese: v.mese, station: v.station, codice: v.codice, nome: v.nome, forfait: 0, straordinari: 0, oreStraordinari: 0, supplementari: 0, oreSupplementari: 0, maggiorazioni: 0, voci: [] };
    if (t === "FORFAIT") x.forfait = r2(x.forfait + v.importo);
    else if (t === "STRAORDINARIO") { x.straordinari = r2(x.straordinari + v.importo); x.oreStraordinari = r2(x.oreStraordinari + v.quantita); x.voci.push(v.descrizione); }
    else if (t === "SUPPLEMENTARE") { x.supplementari = r2(x.supplementari + v.importo); x.oreSupplementari = r2(x.oreSupplementari + v.quantita); x.voci.push(v.descrizione); }
    else x.maggiorazioni = r2(x.maggiorazioni + v.importo);
    m.set(k, x);
  }
  const righe = [...m.values()].filter((x) => x.forfait > 0).sort((a, b) => a.nome.localeCompare(b.nome) || a.mese.localeCompare(b.mese));
  const conErrore = righe.filter((x) => x.straordinari + x.supplementari > 0.005);
  const p = new Map<string, ReturnType<typeof controlloForfait>["persone"][number]>();
  for (const x of righe) {
    const y = p.get(x.codice) ?? { codice: x.codice, nome: x.nome, station: x.station, mesiForfait: 0, forfait: 0, straordinari: 0, supplementari: 0, maggiorazioni: 0, mesiConErrore: 0 };
    y.station = x.station; y.mesiForfait++; y.forfait = r2(y.forfait + x.forfait); y.straordinari = r2(y.straordinari + x.straordinari); y.supplementari = r2(y.supplementari + x.supplementari); y.maggiorazioni = r2(y.maggiorazioni + x.maggiorazioni);
    if (x.straordinari + x.supplementari > 0.005) y.mesiConErrore++;
    p.set(x.codice, y);
  }
  return { righe, conErrore, persone: [...p.values()].sort((a, b) => b.straordinari + b.supplementari - a.straordinari - a.supplementari || a.nome.localeCompare(b.nome)) };
}

// ── 2. Costo per rotta degli STD ──────────────────────────────────────────────────────────────────────────────────────
export type BustaStd = { mese: string; station: string; codice: string; nome: string; competenze: number; giorni: number };
export type CostoStdMese = { mese: string; station: string; costo: number };
export type RigaStdRotta = { codice: string; nome: string; station: string; mesi: number; competenze: number; costo: number; giorni: number; costoRotta: number | null };

/**
 * Il costo vero degli STD è la fattura dell'agenzia (consuntivo contabile, per station e mese). Lo si divide tra le
 * persone in proporzione alle competenze della loro busta di quel mese; le rotte sono i giorni lavorati del calendario.
 * Contano solo i mesi in cui ci sono sia le buste sia il consuntivo.
 */
export function costoRottaStd(buste: BustaStd[], costi: CostoStdMese[]): { righe: RigaStdRotta[]; stationMese: { mese: string; station: string; costo: number; competenze: number; coefficiente: number | null; persone: number; giorni: number; costoRotta: number | null }[]; mesi: string[]; senzaCalendario: string[] } {
  const costo = new Map(costi.map((c) => [`${c.mese}|${c.station}`, c.costo]));
  const gruppi = new Map<string, BustaStd[]>();
  for (const b of buste) { const k = `${b.mese}|${b.station}`; if (!costo.has(k)) continue; if (!gruppi.has(k)) gruppi.set(k, []); gruppi.get(k)!.push(b); }
  const per = new Map<string, RigaStdRotta & { st: Map<string, number>; ms: Set<string> }>();
  const stationMese: ReturnType<typeof costoRottaStd>["stationMese"] = [];
  const senza = new Set<string>();
  for (const [k, bs] of gruppi) {
    const [mese, station] = k.split("|"), tot = bs.reduce((s, b) => s + Math.max(0, b.competenze), 0), c = costo.get(k)!;
    const gg = bs.reduce((s, b) => s + b.giorni, 0);
    // buste senza calendario (nessun giorno lavorato in tutta la station): il mese non si può contare
    if (!gg) { senza.add(mese); continue; }
    stationMese.push({ mese, station, costo: r2(c), competenze: r2(tot), coefficiente: tot ? Math.round((c / tot) * 1000) / 1000 : null, persone: bs.length, giorni: gg, costoRotta: gg ? r2(c / gg) : null });
    for (const b of bs) {
      const x = per.get(b.codice) ?? { codice: b.codice, nome: b.nome, station, mesi: 0, competenze: 0, costo: 0, giorni: 0, costoRotta: null, st: new Map<string, number>(), ms: new Set<string>() };
      x.ms.add(mese); x.competenze += b.competenze; x.costo += tot ? (c * Math.max(0, b.competenze)) / tot : 0; x.giorni += b.giorni; x.st.set(station, (x.st.get(station) ?? 0) + b.giorni + 0.001);
      per.set(b.codice, x);
    }
  }
  const righe = [...per.values()].map(({ st, ms, ...x }) => ({ ...x, station: [...st].sort((a, b) => b[1] - a[1])[0][0], mesi: ms.size, competenze: r2(x.competenze), costo: r2(x.costo), costoRotta: x.giorni ? r2(x.costo / x.giorni) : null }))
    .sort((a, b) => (b.costoRotta ?? -1) - (a.costoRotta ?? -1));
  return { righe, stationMese: stationMese.sort((a, b) => a.mese.localeCompare(b.mese) || a.station.localeCompare(b.station)), mesi: [...new Set(stationMese.map((x) => x.mese))].sort(), senzaCalendario: [...senza].sort() };
}

// ── 2b. Carenza di malattia ───────────────────────────────────────────────────────────────────────────────────────────
/** Percentuale pagata da una voce di carenza ("Carenza malattia 100%" → 100); null = non è una voce di carenza. */
export function percentualeCarenza(descrizione: string): number | null {
  if (!/CARENZA/i.test(descrizione) || /INFORTUN/i.test(descrizione)) return null;
  const m = /(\d{2,3})\s*%/.exec(descrizione);
  return m ? Number(m[1]) : 100;
}
export type VoceCarenza = { codice: string; nome: string; station: string; descrizione: string; giorni: number; importo: number };
export type RigaCarenza = { codice: string; nome: string; station: string; eventi: number; giorniPieni: number; giorniRidotti: number; pagatoPieno: number; pagatoRidotto: number; segnale: boolean };
/** Soglia del segnale: con molti eventi nell'anno in busta compaiono carenze ridotte (75%, 50%, 25%). Il numero è una scelta prudente, da confermare con l'ufficio paghe. */
export const EVENTI_SOGLIA_CARENZA = 4;

/**
 * Per persona: eventi di malattia dell'anno (dai calendari) e carenza pagata, piena (100%) o ridotta.
 * Segnale = almeno 4 eventi e nessun giorno di carenza ridotta: da verificare se la riduzione andava applicata.
 */
export function controlloCarenza(voci: VoceCarenza[], eventi: { codice: string; eventi: number }[]): RigaCarenza[] {
  const ev = new Map<string, number>(); for (const e of eventi) ev.set(e.codice, (ev.get(e.codice) ?? 0) + e.eventi);
  const m = new Map<string, RigaCarenza>();
  for (const v of voci) {
    const p = percentualeCarenza(v.descrizione); if (p === null) continue;
    const x = m.get(v.codice) ?? { codice: v.codice, nome: v.nome, station: v.station, eventi: ev.get(v.codice) ?? 0, giorniPieni: 0, giorniRidotti: 0, pagatoPieno: 0, pagatoRidotto: 0, segnale: false };
    if (p >= 100) { x.giorniPieni = r2(x.giorniPieni + v.giorni); x.pagatoPieno = r2(x.pagatoPieno + v.importo); } else { x.giorniRidotti = r2(x.giorniRidotti + v.giorni); x.pagatoRidotto = r2(x.pagatoRidotto + v.importo); }
    m.set(v.codice, x);
  }
  return [...m.values()].map((x) => ({ ...x, segnale: x.eventi >= EVENTI_SOGLIA_CARENZA && x.giorniRidotti === 0 && x.pagatoPieno > 0 })).sort((a, b) => Number(b.segnale) - Number(a.segnale) || b.eventi - a.eventi || b.pagatoPieno - a.pagatoPieno);
}

// ── 2c. Assenze non retribuite: trattenute davvero? ───────────────────────────────────────────────────────────────────
/** Famiglie di assenza senza paga: codici del calendario del LUL (SIC) e descrizione della voce che la toglie dalla busta. */
export const ASSENZE_NON_RETRIBUITE = {
  // la sospensione cautelare (codice SOC, voce "Sospensione cautelare") si paga fino alla decisione disciplinare: non è qui (titolare, dic 2026)
  SOSPENSIONE: { nome: "Sospensione", codici: ["SPS", "SD"], voce: /sospens(?!.*cautelar)/i },
  PERMESSO: { nome: "Permesso non retribuito", codici: ["PN"], voce: /permess.*non retr/i },
  INGIUSTIFICATA: { nome: "Assenza ingiustificata", codici: ["AI", "AIG"], voce: /ingiustif/i },
  ASPETTATIVA: { nome: "Aspettativa non retribuita", codici: ["AN"], voce: /aspettativa/i },
  SCIOPERO: { nome: "Sciopero", codici: ["SC"], voce: /sciopero/i },
} as const;
export type FamigliaAssenza = keyof typeof ASSENZE_NON_RETRIBUITE;
export const famigliaDaCodice = (c: string) => (Object.keys(ASSENZE_NON_RETRIBUITE) as FamigliaAssenza[]).find((f) => (ASSENZE_NON_RETRIBUITE[f].codici as readonly string[]).includes(c)) ?? null;
export const famigliaDaVoce = (d: string) => (Object.keys(ASSENZE_NON_RETRIBUITE) as FamigliaAssenza[]).find((f) => ASSENZE_NON_RETRIBUITE[f].voce.test(d)) ?? null;

/** Ore di calendario (mese di lavoro) o trattenuta in busta, per persona, famiglia e mese. */
export type MovimentoAssenza = { codice: string; nome: string; station: string; famiglia: FamigliaAssenza; mese: string; ore: number; giorni: number; trattenuta: number };
export type RigaAssenza = {
  codice: string; nome: string; station: string; famiglia: FamigliaAssenza; ore: number; giorni: number; trattenuto: number;
  /** € trattenuti per ora di assenza; null se niente è stato trattenuto */
  euroOra: number | null; atteso: number; mancante: number; segnale: "" | "mai trattenuta" | "trattenuta bassa";
  mesiCalendario: string[]; mesiTrattenuta: string[];
};
/** Sotto questa quota del valore tipico di un'ora la trattenuta è "bassa". */
export const QUOTA_TRATTENUTA_BASSA = 0.7;

/**
 * Per persona e tipo di assenza, su tutto l'anno: ore in calendario contro euro trattenuti in busta.
 * Il confronto è sull'anno perché la trattenuta può arrivare nella busta del mese dopo.
 * Valore di un'ora = retribuzione mensile della persona ÷ 176 (22 giorni da 8 ore: così la busta valuta un giorno di assenza;
 * vale anche per i part-time, che hanno la retribuzione già ridotta). Senza retribuzione: mediana della famiglia.
 */
export const ORE_MESE_ASSENZA = 176;
export function controlloAssenze(mov: MovimentoAssenza[], retribuzione: Map<string, number> = new Map()): RigaAssenza[] {
  const m = new Map<string, RigaAssenza>();
  for (const v of mov) {
    const k = `${v.codice}|${v.famiglia}`;
    const x = m.get(k) ?? { codice: v.codice, nome: v.nome, station: v.station, famiglia: v.famiglia, ore: 0, giorni: 0, trattenuto: 0, euroOra: null, atteso: 0, mancante: 0, segnale: "" as const, mesiCalendario: [], mesiTrattenuta: [] };
    x.ore = r2(x.ore + v.ore); x.giorni += v.giorni; x.trattenuto = r2(x.trattenuto + v.trattenuta);
    if (v.ore > 0 && !x.mesiCalendario.includes(v.mese)) x.mesiCalendario.push(v.mese);
    if (v.trattenuta > 0 && !x.mesiTrattenuta.includes(v.mese)) x.mesiTrattenuta.push(v.mese);
    if (v.nome) { x.nome = v.nome; x.station = v.station; }
    m.set(k, x);
  }
  const righe = [...m.values()].filter((x) => x.ore > 0);
  const tipico = new Map<string, number>();
  for (const f of Object.keys(ASSENZE_NON_RETRIBUITE)) {
    const v = righe.filter((x) => x.famiglia === f && x.trattenuto > 0).map((x) => x.trattenuto / x.ore).sort((a, b) => a - b);
    if (v.length) tipico.set(f, v[Math.floor(v.length / 2)]);
  }
  return righe.map((x) => {
    const paga = retribuzione.get(x.codice) ?? 0, t = paga > 0 ? paga / ORE_MESE_ASSENZA : tipico.get(x.famiglia) ?? 0, atteso = r2(x.ore * t), euroOra = x.trattenuto > 0 ? r2(x.trattenuto / x.ore) : null;
    const segnale: RigaAssenza["segnale"] = x.trattenuto <= 0 ? "mai trattenuta" : t > 0 && x.trattenuto / x.ore < t * QUOTA_TRATTENUTA_BASSA ? "trattenuta bassa" : "";
    return { ...x, mesiCalendario: x.mesiCalendario.sort(), mesiTrattenuta: x.mesiTrattenuta.sort(), euroOra, atteso, mancante: segnale ? r2(Math.max(0, atteso - x.trattenuto)) : 0, segnale };
  }).sort((a, b) => Number(!!b.segnale) - Number(!!a.segnale) || b.mancante - a.mancante || b.ore - a.ore);
}

// ── 3. Trattenute per persona ─────────────────────────────────────────────────────────────────────────────────────────
export const TIPI_TRATTENUTA = { T_MULTE: "Multe stradali", T_DANNI_DISCIPLINARI: "Danni e disciplinari", T_TERZI: "Cessioni e pignoramenti", T_SINDACALI: "Sindacali", T_ANTICIPI_ALTRE: "Anticipi e altre" } as const;
export type TipoTrattenuta = keyof typeof TIPI_TRATTENUTA;
export type VoceTrattenuta = { gruppo: string; station: string; codice: string; nome: string; voce: string; descrizione: string; importo: number; mesi: number };
export type RigaTrattenute = { gruppo: string; station: string; codice: string; nome: string; totale: number; mesi: number; voci: string[] } & Record<TipoTrattenuta, number>;

export function trattenutePerPersona(voci: VoceTrattenuta[]): RigaTrattenute[] {
  const m = new Map<string, RigaTrattenute>();
  for (const v of voci) {
    const t = categoriaVoce(v.voce, v.descrizione, { trattenuta: v.importo });
    if (!t || !(t in TIPI_TRATTENUTA)) continue;
    const k = `${v.gruppo}|${v.codice}`;
    const x = m.get(k) ?? { gruppo: v.gruppo, station: v.station, codice: v.codice, nome: v.nome, totale: 0, mesi: 0, voci: [], T_MULTE: 0, T_DANNI_DISCIPLINARI: 0, T_TERZI: 0, T_SINDACALI: 0, T_ANTICIPI_ALTRE: 0 };
    x[t as TipoTrattenuta] = r2(x[t as TipoTrattenuta] + v.importo); x.totale = r2(x.totale + v.importo); x.mesi = Math.max(x.mesi, v.mesi);
    if (!x.voci.includes(v.descrizione)) x.voci.push(v.descrizione);
    m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.totale - a.totale);
}
