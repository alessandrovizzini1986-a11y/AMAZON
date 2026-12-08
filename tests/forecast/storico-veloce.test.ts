import { describe, it, expect } from "vitest";
import { giorni, settimane, statoAlla, storico, ultimoNd, type FileVersione, type Giorno, type PuntoVersione, type RigaStorico } from "@/domain/forecast/storico";
import { addGiorni, inizioSettimana, numeroSettimana } from "@/domain/forecast/settimane";
import { prevedi, type RigaForecast } from "@/domain/forecast/previsione";
import type { Calibrazione } from "@/domain/forecast/tariffe";

// ---- copia della versione di prima (riga per riga, senza indici), per confronto ----
function simulaSwaVecchia(gs: Giorno[], fino: string, fonte: RigaStorico[]): { giorni: Giorno[]; righe: RigaStorico[] } {
  const out = gs.map((g) => ({ ...g }));
  const righe: RigaStorico[] = [];
  const dow = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
  for (const st of [...new Set(fonte.filter((r) => r.classe === "ND_SWA").map((r) => r.station))]) {
    const nd = fonte.filter((r) => r.station === st);
    const swa = nd.filter((r) => r.classe === "ND_SWA");
    const ultimaSwa = swa.reduce((m, r) => (r.data > m ? r.data : m), swa[0].data);
    const giorniFile = [...new Set(nd.map((r) => r.data))].filter((d) => d <= ultimaSwa);
    const somma = Array(7).fill(0), n = Array(7).fill(0);
    for (const d of giorniFile) { n[dow(d)]++; somma[dow(d)] += swa.filter((r) => r.data === d).reduce((t, r) => t + r.routes, 0); }
    const media = somma.map((x, i) => (n[i] ? Math.round(x / n[i]) : 0));
    for (let d = addGiorni(ultimaSwa, 1); d <= fino; d = addGiorni(d, 1)) {
      const q = media[dow(d)];
      if (!q) continue;
      let g = out.find((x) => x.station === st && x.data === d);
      if (g?.swa) continue;
      if (!g) { g = { station: st, data: d, nd: 0, ndFurgone: 0, swa: 0, swaSimulate: 0, sdA: 0, sdB: 0, sdC: 0 }; out.push(g); }
      g.swaSimulate += q; g.nd += q; g.ndFurgone += q;
      righe.push({ fileId: "SIMULATE", data: d, station: st, cycle: "SWA_PM", classe: "ND_SWA", routes: q });
    }
  }
  out.sort((a, b) => a.station.localeCompare(b.station) || a.data.localeCompare(b.data));
  return { giorni: out, righe };
}

function storicoVecchio(files: FileVersione[], righe: RigaStorico[], calPer: (settimana: string) => Calibrazione): PuntoVersione[] {
  const versioni = [...new Set(files.map((f) => f.versione))].sort();
  const out: PuntoVersione[] = [];
  for (const v of versioni) {
    const stato = statoAlla(files, righe, v);
    if (!stato.length) continue;
    const fino = stato.reduce((m, r) => (r.data > m ? r.data : m), stato[0].data);
    const nd = ultimoNd(files, v);
    const sim = simulaSwaVecchia(giorni(stato), fino, nd ? righe.filter((r) => r.fileId === nd.id) : []);
    const tutte = [...stato, ...sim.righe].filter((r) => inizioSettimana(r.data) >= v);
    const sett = settimane(sim.giorni.filter((g) => inizioSettimana(g.data) >= v));
    const perW = new Map<string, RigaForecast[]>();
    for (const r of tutte) { const w = inizioSettimana(r.data); if (!perW.has(w)) perW.set(w, []); perW.get(w)!.push({ data: r.data, station: r.station, classe: r.classe, routes: r.routes }); }
    const eur = new Map<string, { t: number; nd: number; sd: number }>();
    for (const [w, rs] of perW) for (const p of prevedi(rs, calPer(w))) {
      const extraNd = p.rotteND + p.rotteSD ? (p.previstoExtra * p.rotteND) / (p.rotteND + p.rotteSD) : 0;
      eur.set(`${p.ds}|${w}`, { t: p.totale, nd: p.previstoND + extraNd, sd: p.totale - p.previstoND - extraNd });
    }
    for (const s of sett) {
      const e = eur.get(`${s.station}|${s.settimana}`) ?? { t: 0, nd: 0, sd: 0 };
      out.push({ ...s, versione: v, versioneWeek: numeroSettimana(v), anticipo: Math.round((Date.parse(s.settimana) - Date.parse(v)) / (7 * 864e5)), eur: e.t, eurND: e.nd, eurSD: e.sd });
    }
  }
  return out;
}

// ---- dati inventati ----
function casuale(seme: number) { let x = seme; return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; }; }
const STATION = ["DER1", "DER2", "DMI3"];
const CLASSI_ND = ["ND_STANDARD", "ND_STANDARD", "ND_CARGOBIKE", "ND_SWA", "NON_MAPPATO"];
const SD = [["SD_A", "CYCLE_SD_A"], ["SD_B", "CYCLE_SD_B"], ["SD_C", "CYCLE_SD_C"], ["SD_C", "CYCLE_1"]];

function dati(seme: number) {
  const rnd = casuale(seme);
  const files: FileVersione[] = [], righe: RigaStorico[] = [];
  let n = 0;
  for (let w = 0; w < 8; w++) {
    const versione = addGiorni("2026-09-06", 7 * w);
    for (const linea of ["ND", "SD"]) for (let copie = 0; copie < 1 + Math.floor(rnd() * 2); copie++) {
      const id = `f${n++}`;
      files.push({ id, linea, versione, caricatoIl: `2026-10-${String(1 + Math.floor(rnd() * 28)).padStart(2, "0")}T08:00:00Z` });
      const inizio = addGiorni(versione, 7), giorniFile = linea === "ND" ? 21 : 7;
      for (let g = 0; g < giorniFile; g++) for (const st of STATION) {
        if (rnd() < 0.15) continue; // giorni o station che il file non riporta
        const d = addGiorni(inizio, g);
        if (linea === "ND") {
          for (const c of CLASSI_ND) if (rnd() < 0.8 && !(c === "ND_SWA" && g > 12)) righe.push({ fileId: id, data: d, station: st, cycle: c === "ND_SWA" ? "SWA_PM" : "CYCLE_1", classe: c, routes: 1 + Math.floor(rnd() * 40) });
        } else for (const [c, cy] of SD) if (rnd() < 0.7) righe.push({ fileId: id, data: d, station: st, cycle: cy, classe: c, routes: 1 + Math.floor(rnd() * 15) });
      }
    }
  }
  righe.push({ fileId: "sconosciuto", data: "2026-10-05", station: "DER1", cycle: "CYCLE_1", classe: "ND_STANDARD", routes: 99 });
  // righe mescolate: l'ordine non deve cambiare il confronto
  for (let i = righe.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [righe[i], righe[j]] = [righe[j], righe[i]]; }
  return { files, righe };
}

const tariffe = ["ND_STANDARD", "ND_CARGOBIKE", "ND_SWA", "SD_A", "SD_B", "SD_C"].flatMap((classe, i) => ["DER1", "DER2"].map((ds) => ({ ds, classe, rotte: 10, avere: 1000 + i, tariffa: 180.37 + i * 3.11 })));
const calPer = (w: string): Calibrazione => ({ settimane: {}, tariffe, extra: [], extraPerRotta: { DER1: 12.5, DER2: w > "2026-10-15" ? 7.3 : 0 }, nonPreviste: [], sdMedia: { DMI3: { rotte: 50, avere: 9000, perClasse: {} } }, mediaClasse: { ND_STANDARD: 181, SD_A: 190 } });

describe("storico più veloce: stessi risultati della versione di prima", () => {
  for (const seme of [1, 7, 42, 2026]) it(`dati inventati, seme ${seme}`, () => {
    const { files, righe } = dati(seme);
    const nuovo = storico(files, righe, calPer), vecchio = storicoVecchio(files, righe, calPer);
    expect(nuovo.length).toBeGreaterThan(20);
    expect(nuovo.some((p) => p.swaSimulate > 0)).toBe(true);
    expect(nuovo).toEqual(vecchio);
  });
  it("senza file e con file senza righe", () => {
    expect(storico([], [], calPer)).toEqual([]);
    const files = [{ id: "x", linea: "ND", versione: "2026-10-04", caricatoIl: "2026-10-05T08:00:00Z" }];
    expect(storico(files, [], calPer)).toEqual(storicoVecchio(files, [], calPer));
  });
});
