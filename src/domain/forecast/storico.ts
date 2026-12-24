/**
 * Storico delle versioni del forecast: stato del forecast a ogni versione,
 * rotte e furgoni per station e settimana, SWA simulate, precisione per anticipo.
 * Regole (docs/forecast-storico/PROMPT_forecast_storico_tendenza.md §5-bis).
 */
import { addGiorni, inizioSettimana, numeroSettimana } from "./settimane";
import { prevedi, type RigaForecast } from "./previsione";
import type { Calibrazione } from "./tariffe";
import { SETTIMANE_ROTTA_MAX, settimanaPiuPiena } from "@/domain/flotta/capacita";

export type Intervallo = { da: string; a: string };
export type FileVersione = { id: string; linea: string; versione: string; caricatoIl: string;
  /** prima e ultima data con righe, per station: serve a chi passa solo una parte delle righe (un mese, una finestra) */
  intervalli?: Record<string, Intervallo> };
export type RigaStorico = { fileId: string; data: string; station: string; cycle: string; classe: string; routes: number };

/**
 * Versione di un file = domenica della settimana di emissione: dal nome (PROF_<wk>_…),
 * risalendo dalla settimana della prima data del file; senza numero nel nome, la settimana della prima data.
 */
export function versioneFile(nome: string, primaData: string): string {
  const s0 = inizioSettimana(primaData);
  const m = /PROF_(\d{1,2})(?!\d)/i.exec(nome);
  if (!m) return s0;
  const wk = Number(m[1]);
  for (let i = 0; i <= 12; i++) { const s = addGiorni(s0, -7 * i); if (numeroSettimana(s) === wk) return s; }
  return s0;
}

/** Ordine dei file: versione più alta, poi caricato più tardi. È la regola di `statoAlla`: chi sceglie il file in uso in un altro modo (una somma fatta dal database) usa questa. */
export const ordineFile = (f: FileVersione) => `${f.versione}|${f.caricatoIl}|${f.id}`;

/**
 * Prima e ultima data con righe di ogni file, per station («fileId|station»): quelle scritte sul file (`intervalli`)
 * allargate con le righe date. Un file «copre» un giorno di una station se il giorno sta in questo intervallo, anche
 * quando per quel giorno non ha righe.
 */
export function intervalliFile(files: FileVersione[], righe: { fileId: string; station: string; data: string }[]): Map<string, Intervallo> {
  const m = new Map<string, Intervallo>();
  for (const f of files) for (const [st, i] of Object.entries(f.intervalli ?? {})) m.set(`${f.id}|${st}`, { da: i.da, a: i.a });
  for (const r of righe) {
    const k = `${r.fileId}|${r.station}`, x = m.get(k);
    if (!x) m.set(k, { da: r.data, a: r.data });
    else { if (r.data < x.da) x.da = r.data; if (r.data > x.a) x.a = r.data; }
  }
  return m;
}
export const copre = (i: Intervallo | undefined, data: string) => !!i && i.da <= data && data <= i.a;

/**
 * Righe del forecast valido alla versione v: per (station, data, linea ND/SD) vince il file con versione più alta (≤ v),
 * poi il caricato più tardi, **tra quelli che coprono quel giorno** (il giorno sta tra la prima e l'ultima data che il
 * file ha per la station), e se ne tengono tutte le righe: una classe che la versione nuova non riporta più non
 * sopravvive dal file vecchio. Un giorno che il forecast nuovo copre ma non riporta (25 e 26 dicembre, 6 gennaio) vale
 * zero: non restano in uso le righe di un file vecchio (titolare 18/12/2026: «sono a zero»).
 */
export function statoAlla(files: FileVersione[], righe: RigaStorico[], v: string): RigaStorico[] {
  const validi = files.filter((f) => f.versione <= v);
  const fv = new Map(validi.map((f) => [f.id, f.linea]));
  const int = intervalliFile(validi, righe.filter((r) => fv.has(r.fileId)));
  // per linea, i file dal più nuovo
  const perLinea = new Map<string, { id: string; o: string }[]>();
  for (const f of validi) { const a = perLinea.get(f.linea); const x = { id: f.id, o: ordineFile(f) }; if (a) a.push(x); else perLinea.set(f.linea, [x]); }
  for (const a of perLinea.values()) a.sort((x, y) => (x.o < y.o ? 1 : x.o > y.o ? -1 : 0));
  const scelti = new Map<string, string | null>();
  const scelto = (station: string, data: string, linea: string) => {
    const k = `${station}|${data}|${linea}`;
    let id = scelti.get(k);
    if (id === undefined) { id = perLinea.get(linea)?.find((f) => copre(int.get(`${f.id}|${station}`), data))?.id ?? null; scelti.set(k, id); }
    return id;
  };
  return righe.filter((r) => { const linea = fv.get(r.fileId); return linea !== undefined && scelto(r.station, r.data, linea) === r.fileId; });
}

/** File ND in uso alla versione v (versione più alta, poi caricato più tardi). */
export function ultimoNd(files: FileVersione[], v: string): FileVersione | null {
  return files.filter((f) => f.linea === "ND" && f.versione <= v).sort((a, b) => `${b.versione}|${b.caricatoIl}`.localeCompare(`${a.versione}|${a.caricatoIl}`))[0] ?? null;
}

export type Giorno = { station: string; data: string; nd: number; ndFurgone: number; swa: number; swaSimulate: number; sdA: number; sdB: number; sdC: number };

const cicloSd = (cycle: string): "A" | "B" | "C" | null => { const m = /SD_([ABC])/i.exec(cycle); return m ? (m[1].toUpperCase() as "A" | "B" | "C") : null; };

/** Aggregato per station e giorno; il same day si legge dal ciclo (CYCLE_SD_A/B/C), non dalla classe. */
export function giorni(righe: RigaStorico[]): Giorno[] {
  const m = new Map<string, Giorno>();
  for (const r of righe) {
    if (r.classe === "NON_MAPPATO") continue;
    const k = `${r.station}|${r.data}`;
    const g = m.get(k) ?? { station: r.station, data: r.data, nd: 0, ndFurgone: 0, swa: 0, swaSimulate: 0, sdA: 0, sdB: 0, sdC: 0 };
    if (r.classe.startsWith("SD_")) {
      const c = cicloSd(r.cycle) ?? (r.classe.slice(3, 4) as "A" | "B" | "C");
      if (c === "A") g.sdA += r.routes; else if (c === "B") g.sdB += r.routes; else g.sdC += r.routes;
    } else {
      g.nd += r.routes;
      if (r.classe !== "ND_CARGOBIKE") g.ndFurgone += r.routes;
      if (r.classe === "ND_SWA") g.swa += r.routes;
    }
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => a.station.localeCompare(b.station) || a.data.localeCompare(b.data));
}

/**
 * SWA / MFN pickup oltre l'orizzonte del next: per ogni station, media per giorno della settimana
 * delle SWA del file ND in uso (`fonte`: le sue righe), applicata dal giorno dopo la sua ultima data
 * con SWA fino a `fino`, sui giorni senza SWA. Restituisce anche le righe simulate (per i €).
 */
export function simulaSwa(gs: Giorno[], fino: string, fonte: RigaStorico[]): { giorni: Giorno[]; righe: RigaStorico[] } {
  const out = gs.map((g) => ({ ...g }));
  const righe: RigaStorico[] = [];
  const dow = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
  // indici (stessi risultati dei filtri riga per riga): righe della fonte per station e giorni già presenti per station|data
  const perStation = new Map<string, RigaStorico[]>();
  for (const r of fonte) { const a = perStation.get(r.station); if (a) a.push(r); else perStation.set(r.station, [r]); }
  const giorno = new Map<string, Giorno>();
  for (const g of out) { const k = `${g.station}|${g.data}`; if (!giorno.has(k)) giorno.set(k, g); }
  for (const st of [...new Set(fonte.filter((r) => r.classe === "ND_SWA").map((r) => r.station))]) {
    const nd = perStation.get(st)!;
    const swa = nd.filter((r) => r.classe === "ND_SWA");
    const ultimaSwa = swa.reduce((m, r) => (r.data > m ? r.data : m), swa[0].data);
    const swaGiorno = new Map<string, number>();
    for (const r of swa) swaGiorno.set(r.data, (swaGiorno.get(r.data) ?? 0) + r.routes);
    // media per giorno della settimana sui giorni coperti dal file (con o senza SWA quel giorno)
    const giorniFile = [...new Set(nd.map((r) => r.data))].filter((d) => d <= ultimaSwa);
    const somma = Array(7).fill(0), n = Array(7).fill(0);
    for (const d of giorniFile) { n[dow(d)]++; somma[dow(d)] += swaGiorno.get(d) ?? 0; }
    const media = somma.map((x, i) => (n[i] ? Math.round(x / n[i]) : 0));
    for (let d = addGiorni(ultimaSwa, 1); d <= fino; d = addGiorni(d, 1)) {
      const q = media[dow(d)];
      if (!q) continue;
      const k = `${st}|${d}`;
      let g = giorno.get(k);
      if (g?.swa) continue;
      if (!g) { g = { station: st, data: d, nd: 0, ndFurgone: 0, swa: 0, swaSimulate: 0, sdA: 0, sdB: 0, sdC: 0 }; out.push(g); giorno.set(k, g); }
      g.swaSimulate += q; g.nd += q; g.ndFurgone += q;
      righe.push({ fileId: "SIMULATE", data: d, station: st, cycle: "SWA_PM", classe: "ND_SWA", routes: q });
    }
  }
  out.sort((a, b) => a.station.localeCompare(b.station) || a.data.localeCompare(b.data));
  return { giorni: out, righe };
}

/** Rotte del giorno: next (tutte) + same A + max(same B, same C). */
export const rotteGiorno = (g: Giorno) => g.nd + g.sdA + Math.max(g.sdB, g.sdC);
export const rotteNdGiorno = (g: Giorno) => g.nd;
export const rotteSdGiorno = (g: Giorno) => g.sdA + Math.max(g.sdB, g.sdC);

export type Settimana = {
  station: string; settimana: string; week: number; rotte: number; rotteND: number; rotteSD: number;
  /** picco next con furgone (senza cargo bike) + picco max(A, B, C) */
  furgoni: number; piccoND: number; piccoSD: number; piccoStessoGiorno: number;
  swaSimulate: number; parziale: boolean;
  /** per giorno, da domenica a sabato: rotte next e il giro same day più grande (max tra A, B e C: i giri same sono in orari diversi). Rotta massima = next + questo. */
  giorniND: number[]; giorniSD: number[];
  /** il giorno della rotta massima: next con furgone, cargo bike (non contano: non usano un furgone) e giro same day più grande */
  giornoPicco?: { data: string; next: number; cargo: number; same: number } | null;
};

/** Rotte e furgoni per station e settimana. Parziale = settimana senza next nel forecast (solo same day e/o SWA simulate). */
export function settimane(gs: Giorno[]): Settimana[] {
  const m = new Map<string, Giorno[]>();
  for (const g of gs) { const k = `${g.station}|${inizioSettimana(g.data)}`; if (!m.has(k)) m.set(k, []); m.get(k)!.push(g); }
  return [...m.entries()].map(([k, xs]) => {
    const [station, settimana] = k.split("|");
    const piccoND = Math.max(0, ...xs.map((g) => g.ndFurgone)), piccoSD = Math.max(0, ...xs.map((g) => Math.max(g.sdA, g.sdB, g.sdC)));
    const sum = (f: (g: Giorno) => number) => xs.reduce((s, g) => s + f(g), 0);
    const perGiorno = (f: (g: Giorno) => number) => { const a = Array<number>(7).fill(0); for (const g of xs) a[Math.round((Date.parse(g.data) - Date.parse(settimana)) / 864e5)] += f(g); return a; };
    return {
      giorniND: perGiorno(rotteNdGiorno), giorniSD: perGiorno((g) => Math.max(g.sdA, g.sdB, g.sdC)),
      station, settimana, week: numeroSettimana(settimana), rotte: sum(rotteGiorno), rotteND: sum(rotteNdGiorno), rotteSD: sum(rotteSdGiorno),
      furgoni: piccoND + piccoSD, piccoND, piccoSD, piccoStessoGiorno: Math.max(0, ...xs.map((g) => g.ndFurgone + Math.max(g.sdA, g.sdB, g.sdC))),
      swaSimulate: sum((g) => g.swaSimulate), parziale: sum((g) => g.nd - g.swaSimulate) === 0,
      giornoPicco: (() => { const g = xs.reduce<Giorno | null>((m, y) => (!m || y.ndFurgone + Math.max(y.sdA, y.sdB, y.sdC) > m.ndFurgone + Math.max(m.sdA, m.sdB, m.sdC) ? y : m), null); return g ? { data: g.data, next: g.ndFurgone, cargo: g.nd - g.ndFurgone, same: Math.max(g.sdA, g.sdB, g.sdC) } : null; })(),
    };
  }).sort((a, b) => a.settimana.localeCompare(b.settimana) || a.station.localeCompare(b.station));
}

/**
 * Quanti furgoni servono adesso: per ogni station e settimana il giorno più pieno tra quelli **da oggi in avanti** (oggi
 * compreso) e prima di `fine` (titolare 24/12/2026: i giorni già passati della settimana non chiedono più furgoni). Se una
 * settimana è parziale lo dicono tutti i suoi giorni, anche quelli passati. Una settimana in corso a cui restano solo giorni
 * senza rotte (un festivo) ha bisogno di zero furgoni: è uno zero vero, ma solo se la station ha ancora giorni con le next da
 * oggi in avanti (anche oltre `fine`: per questo `gs` li deve avere tutti). Next e same day arrivano in due file: se le next
 * finiscono prima di oggi e il same day continua, il numero è solo quello del same day e la settimana è parziale, anche se
 * nei giorni passati le next c'erano; se non resta niente, quella settimana manca.
 */
export function picchiDaOggi(gs: Giorno[], oggi: string, fine: string): Settimana[] {
  const intere = settimane(gs.filter((g) => g.data >= inizioSettimana(oggi) && g.data < fine));
  const resto = new Map(settimane(gs.filter((g) => g.data >= oggi && g.data < fine)).map((w) => [`${w.station}|${w.settimana}`, w]));
  const conNext = nextDaOggi(gs, oggi);
  return intere.flatMap((w) => {
    const r = resto.get(`${w.station}|${w.settimana}`), next = conNext.has(w.station);
    if (!next && !r?.piccoStessoGiorno) return [];
    return [{ ...(r ?? { ...w, piccoStessoGiorno: 0, giornoPicco: null }), parziale: w.parziale || !next }];
  });
}

/** Le station che hanno ancora almeno un giorno con le next (scritte da Amazon, non stimate) da oggi in avanti. */
const nextDaOggi = (gs: Giorno[], oggi: string) => new Set(gs.filter((g) => g.data >= oggi && g.nd - g.swaSimulate > 0).map((g) => g.station));

/**
 * «Ne servono» per station, dal forecast in uso: lo stesso conto del Cruscotto (`picchiDaOggi` sulle tre settimane, poi
 * `settimanaPiuPiena`), senza i ritiri SWA stimati. Una station che non c'è = non si sa.
 */
export function servonoAdesso(files: FileVersione[], righe: RigaStorico[], oggi: string): Record<string, { picco: number; parziale: boolean }> {
  const S = inizioSettimana(oggi), perDs = new Map<string, { settimana: string; picco: number; parziale: boolean }[]>();
  // bastano le righe da questa settimana in poi; i giorni coperti da ogni file si leggono da `intervalli`
  for (const w of picchiDaOggi(giorni(statoAlla(files, righe.filter((r) => r.data >= S), "9999-12-31")), oggi, addGiorni(S, 7 * SETTIMANE_ROTTA_MAX))) perDs.set(w.station, [...(perDs.get(w.station) ?? []), { settimana: w.settimana, picco: w.piccoStessoGiorno, parziale: w.parziale }]);
  return Object.fromEntries([...perDs].map(([ds, xs]) => { const w = settimanaPiuPiena(xs)!; return [ds, { picco: w.picco, parziale: w.parziale }]; }));
}

export type PuntoVersione = Settimana & { versione: string; versioneWeek: number; anticipo: number; eur: number; eurND: number; eurSD: number;
  /** solo per la settimana in corso, se si passa `oggi`: il giorno più pieno da oggi in avanti; null = le next della station finiscono prima di oggi (il same day da solo non lo dice) */
  piccoDaOggi?: number | null };

/**
 * Per ogni versione: stato del forecast, SWA simulate, rotte/furgoni e € per station × settimana
 * target (solo target ≥ versione: anticipo = settimane tra versione e target).
 * `calPer(settimana)` dà la calibrazione da usare per quella settimana target. Con `oggi` la settimana in corso ha anche il
 * suo giorno più pieno da oggi in avanti (`piccoDaOggi`), per dire quanti furgoni servono adesso.
 */
export function storico(files: FileVersione[], righe: RigaStorico[], calPer: (settimana: string) => Calibrazione, oggi?: string): PuntoVersione[] {
  const versioni = [...new Set(files.map((f) => f.versione))].sort();
  const out: PuntoVersione[] = [];
  // Indici fatti una volta sola (stesso risultato di statoAlla per ogni versione, senza ripassare le stringhe di tutte le rotte):
  // rango di ogni file nell'ordine versione|caricato|id, chiave station|data|linea di ogni riga come numero, righe per file.
  const ordine = files.map((f) => ({ f, o: `${f.versione}|${f.caricatoIl}|${f.id}` })).sort((a, b) => (a.o < b.o ? -1 : a.o > b.o ? 1 : 0));
  const rango = new Map<string, number>(), lineaFile = new Map<string, string>();
  ordine.forEach((x, i) => { rango.set(x.f.id, i); lineaFile.set(x.f.id, x.f.linea); });
  const chiavi = new Map<string, number>(), rangoRiga = new Int32Array(righe.length), chiaveRiga = new Int32Array(righe.length);
  const righeFile = new Map<string, RigaStorico[]>(), indiciFile = new Map<string, number[]>();
  righe.forEach((r, i) => {
    const a = righeFile.get(r.fileId); if (a) a.push(r); else righeFile.set(r.fileId, [r]);
    const ra = rango.get(r.fileId);
    if (ra === undefined) { rangoRiga[i] = -2; chiaveRiga[i] = 0; return; }
    const k = `${r.station}|${r.data}|${lineaFile.get(r.fileId)}`;
    let c = chiavi.get(k); if (c === undefined) { c = chiavi.size; chiavi.set(k, c); }
    rangoRiga[i] = ra; chiaveRiga[i] = c;
    const ix = indiciFile.get(r.fileId); if (ix) ix.push(i); else indiciFile.set(r.fileId, [i]);
  });
  // per ogni chiave, i ranghi dei file della sua linea che coprono quel giorno (anche senza righe quel giorno), dal più basso
  const int = intervalliFile(files, righe.filter((r) => rango.has(r.fileId)));
  const copertura: number[][] = new Array(chiavi.size);
  for (const [k, c] of chiavi) {
    const [station, data, linea] = k.split("|");
    copertura[c] = ordine.flatMap((x, i) => (x.f.linea === linea && copre(int.get(`${x.f.id}|${station}`), data) ? [i] : []));
  }
  const migliore = new Int32Array(chiavi.size).fill(-1);
  const settDi = new Map<string, string>();
  const sett0 = (d: string) => { let w = settDi.get(d); if (w === undefined) { w = inizioSettimana(d); settDi.set(d, w); } return w; };
  let incluso = 0;
  for (const v of versioni) {
    // i file con versione ≤ v entrano in ordine di rango (la versione è l'inizio della chiave d'ordine)
    while (incluso < ordine.length && ordine[incluso].f.versione <= v) incluso++;
    // il file in uso per ogni chiave: il rango più alto, tra quelli già entrati, che copre il giorno
    for (let c = 0; c < copertura.length; c++) { const a = copertura[c]; let j = a.length - 1; while (j >= 0 && a[j] >= incluso) j--; migliore[c] = j >= 0 ? a[j] : -1; }
    const stato = righe.filter((_, i) => rangoRiga[i] >= 0 && rangoRiga[i] < incluso && migliore[chiaveRiga[i]] === rangoRiga[i]);
    if (!stato.length) continue;
    const fino = stato.reduce((m, r) => (r.data > m ? r.data : m), stato[0].data);
    const nd = ultimoNd(files, v);
    const veri = giorni(stato);
    const sim = simulaSwa(veri, fino, nd ? righeFile.get(nd.id) ?? [] : []);
    const tutte = [...stato, ...sim.righe].filter((r) => sett0(r.data) >= v);
    const sett = settimane(sim.giorni.filter((g) => sett0(g.data) >= v));
    const inCorso = oggi ? sett0(oggi) : null;
    const daOggi = new Map(oggi && inCorso ? settimane(sim.giorni.filter((g) => g.data >= oggi && sett0(g.data) === inCorso)).map((w) => [w.station, w.piccoStessoGiorno]) : []);
    // i ritiri stimati non fanno un forecast: la station deve avere next vere da oggi in avanti. Una settimana già parziale
    // (senza next nemmeno nei giorni passati) tiene il numero del same day, che la pagina segna con l'asterisco
    const conNext = oggi ? nextDaOggi(veri, oggi) : new Set<string>(), ancora = new Set(oggi ? veri.filter((g) => g.data >= oggi).map((g) => g.station) : []);
    const piccoOggi = (s: Settimana) => (conNext.has(s.station) ? daOggi.get(s.station) ?? 0 : s.parziale && ancora.has(s.station) ? daOggi.get(s.station) || null : null);
    const perW = new Map<string, RigaForecast[]>();
    for (const r of tutte) { const w = sett0(r.data); if (!perW.has(w)) perW.set(w, []); perW.get(w)!.push({ data: r.data, station: r.station, classe: r.classe, routes: r.routes }); }
    const eur = new Map<string, { t: number; nd: number; sd: number }>();
    for (const [w, rs] of perW) for (const p of prevedi(rs, calPer(w))) {
      const extraNd = p.rotteND + p.rotteSD ? (p.previstoExtra * p.rotteND) / (p.rotteND + p.rotteSD) : 0;
      eur.set(`${p.ds}|${w}`, { t: p.totale, nd: p.previstoND + extraNd, sd: p.totale - p.previstoND - extraNd });
    }
    for (const s of sett) {
      const e = eur.get(`${s.station}|${s.settimana}`) ?? { t: 0, nd: 0, sd: 0 };
      out.push({ ...s, ...(s.settimana === inCorso ? { piccoDaOggi: piccoOggi(s) } : {}), versione: v, versioneWeek: numeroSettimana(v), anticipo: Math.round((Date.parse(s.settimana) - Date.parse(v)) / (7 * 864e5)), eur: e.t, eurND: e.nd, eurSD: e.sd });
    }
  }
  return out;
}

/** Ultimo punto per (station, settimana): la versione più alta. */
export function ultimaVersione(p: PuntoVersione[]): PuntoVersione[] {
  const m = new Map<string, PuntoVersione>();
  for (const x of p) { const k = `${x.station}|${x.settimana}`; const y = m.get(k); if (!y || x.versione > y.versione) m.set(k, x); }
  return [...m.values()];
}

export type Precisione = { station: string; anticipo: 0 | 1 | 2 | 3; errore: number; settimane: number };

/**
 * Errore medio |previsto − reale| / reale per station e anticipo (0, 1, 2, 3+) sulle settimane
 * chiuse; per ogni (settimana, anticipo) la versione con quell'anticipo (3+ = la più lontana ≥ 3).
 * `reale(station, settimana)` → € fatturati o null. "TUTTE" = sui totali delle DS.
 */
export function precisione(p: PuntoVersione[], reale: (station: string, settimana: string) => number | null, chiusa: (settimana: string) => boolean): Precisione[] {
  const sel = new Map<string, PuntoVersione>();
  for (const x of p.filter((y) => chiusa(y.settimana) && !y.parziale)) {
    const a = Math.min(3, x.anticipo) as 0 | 1 | 2 | 3;
    const k = `${x.station}|${x.settimana}|${a}`;
    const y = sel.get(k);
    if (!y || (a === 3 ? x.anticipo > y.anticipo : x.versione > y.versione)) sel.set(k, x);
  }
  const acc = new Map<string, { s: number; n: number }>();
  const add = (k: string, e: number) => { const z = acc.get(k) ?? { s: 0, n: 0 }; z.s += e; z.n++; acc.set(k, z); };
  const tot = new Map<string, { prev: number; real: number; n: number }>();
  for (const [k, x] of sel) {
    const r = reale(x.station, x.settimana);
    if (!r) continue;
    const a = k.split("|")[2];
    add(`${x.station}|${a}`, Math.abs(x.eur - r) / r);
    const t = tot.get(`${x.settimana}|${a}`) ?? { prev: 0, real: 0, n: 0 }; t.prev += x.eur; t.real += r; t.n++; tot.set(`${x.settimana}|${a}`, t);
  }
  for (const [k, t] of tot) add(`TUTTE|${k.split("|")[1]}`, Math.abs(t.prev - t.real) / t.real);
  return [...acc.entries()].map(([k, z]) => { const [station, a] = k.split("|"); return { station, anticipo: Number(a) as 0 | 1 | 2 | 3, errore: Math.round((z.s / z.n) * 1000) / 10, settimane: z.n }; })
    .sort((a, b) => a.station.localeCompare(b.station) || a.anticipo - b.anticipo);
}
