/**
 * Dai cedolini dei dipendenti (SIC, Amazon e GLS) di una busta, nella forma dell'archivio `BustaCedolino`, le righe delle
 * tabelle che le pagine usano. Come `derivaStd`, ma per i dipendenti la busta del mese M porta il calendario del mese prima:
 *  - con il mese della busta: PersonaleBustaMese, PersonaleBustaVoce, PersonaleOrePersona, PersonaleRateiPersona, PersonaleAddebito;
 *  - con il mese di lavoro: PersonaleMese, PersonaleAssenzaPersona, BustaLavoroPersona (solo Amazon).
 *
 * Le regole sono quelle dei mesi già nel sito, ricavate il 30/12/2026 rifacendo le buste di ottobre e novembre 2026 dai
 * cedolini in archivio: cambiarle sposta il confronto con i mesi prima.
 */
import { categoriaVoce } from "./categoriaVoce";
import { eMalattia, eventiMalattia } from "./eventiMalattia";
import type { GiornoCedolino, VoceCedolino } from "./derivaStd";

export type CedolinoSic = {
  station: string; codice: string; cf: string; nome: string; qualifica: string; meseLavoro: string | null; totCompetenze: number | null;
  voci: (VoceCedolino & { nota?: string })[]; ratei: Record<string, Record<string, number>> | null; calendario: { mese?: string | null; giorni?: GiornoCedolino[] } | null;
};
const r2 = (x: number) => Math.round(x * 100) / 100, r3 = (x: number) => Math.round(x * 1000) / 1000;
/** Categorie che nel sito hanno anche il dettaglio voce per voce. */
const DETTAGLIO = new Set(["ALTRO", "FINE_RAPPORTO", "MAGGIORAZIONI", "STRAORDINARI", "TRASFERTE", "T_DANNI_DISCIPLINARI", "T_MULTE", "INDENNITA", "PREMI", "RIMBORSI"]);
const INGIUSTIFICATE = new Set(["AI", "AIG"]);
/** Assenze non retribuite del calendario Zucchetti (scioperi e sospensioni non si contano qui: li vede Controlli sulle buste). */
const NON_RETRIBUITE = new Set(["AN", "ANR", "PNR", "PN"]);
/** Nel calendario Zucchetti le ore sono scritte ore.minuti: 7,48 vuol dire 7 ore e 48 minuti, cioè 7,8 ore. */
export const oreDaMinuti = (x: number) => { const h = Math.trunc(x); return h + Math.round((x - h) * 100) / 60; };
const lavorato = (d: GiornoCedolino) => d.ore + (d.str ?? 0) > 4;
const eTd = (c: CedolinoSic) => c.voci.some((v) => /T\.D\./.test(`${v.descrizione ?? ""} ${v.nota ?? ""}`));

export function derivaSic(cedolini: CedolinoSic[], meseBusta: string, meseLavoro: string) {
  const perSt = new Map<string, CedolinoSic[]>();
  for (const c of cedolini) { let a = perSt.get(c.station); if (!a) perSt.set(c.station, (a = [])); a.push(c); }
  const out = {
    mese: [] as Record<string, string | number | boolean>[], bustaMese: [] as Record<string, string | number>[],
    voce: [] as { mese: string; station: string; gruppo: string; categoria: string; voce: string; importo: number; ore: number; persone: number }[],
    ore: [] as Record<string, string | number | null>[], ratei: [] as Record<string, string | number | null>[],
    addebiti: [] as { mese: string; station: string; gruppo: string; codice: string; nome: string; tipo: string; voce: string; importo: number }[],
    assenze: [] as Record<string, string | number>[], lavoro: [] as Record<string, string | number>[],
  };
  for (const [station, cs] of perSt) {
    const base = { mese: meseBusta, station, gruppo: "SIC" };
    const cat = new Map<string, { importo: number; ore: number; persone: Set<string> }>();
    const metti = (categoria: string, voce: string, imp: number, ore: number, cod: string) => { const k = `${categoria}|${voce}`; const x = cat.get(k) ?? { importo: 0, ore: 0, persone: new Set<string>() }; x.importo += imp; x.ore += ore; x.persone.add(cod); cat.set(k, x); };
    let lordo = 0, impInps = 0, tfr = 0, senzaTotali = 0;
    const M = { mese: meseLavoro, station, gruppo: "SIC", teste: 0, calendario: true, rotte: 0, rotteTd: 0, rotteStimate: false, ggLavorati: 0, ggMalattia: 0, ggInfortunio: 0, ggAltre: 0, ggFerie: 0, ggRol: 0, ggExfest: 0, persMalattia: 0, persInfortunio: 0, persAssenti: 0 };
    for (const c of cs) {
      let oreStr = 0, oreMagg = 0, oreSuppl = 0;
      for (const v of c.voci) {
        if (v.codice === "TFR200" || /^QUOTA TFR/i.test(v.descrizione ?? "")) tfr += v.figurato ?? v.competenza ?? 0;
        if (v.sezione !== "VOCI" || v.esclusa) continue;
        const lordizz = /^LORDIZZAZIONE INPS/i.test(v.descrizione ?? "") && !v.competenza; // riga figurativa: sta con gli anticipi INPS
        const k = lordizz ? "ANTICIPI_INPS" : categoriaVoce(v.codice ?? "", v.descrizione ?? "", v);
        if (!k) continue;
        const imp = (lordizz ? v.figurato : v.competenza || v.trattenuta) || 0, nome = (v.descrizione ?? "").trim();
        if (!imp) continue;
        const q = v.quantita ?? 0;
        if (k === "STRAORDINARI") { if (/SUPPL/i.test(nome)) oreSuppl += q; oreStr += q; }
        if (k === "MAGGIORAZIONI") oreMagg += q;
        const ore = k === "STRAORDINARI" || k === "MAGGIORAZIONI" ? q : 0;
        metti(k, "", imp, ore, c.codice);
        if (DETTAGLIO.has(k)) metti(k, nome, imp, k === "TRASFERTE" || k === "INDENNITA" ? q : ore, c.codice);
        if (k === "T_MULTE" || k === "T_DANNI_DISCIPLINARI") out.addebiti.push({ ...base, codice: c.codice, nome: c.nome, tipo: k === "T_MULTE" ? "MULTA" : /DISCIPLIN/i.test(nome) ? "DISCIPLINARE" : "DANNO", voce: nome, importo: r2(imp) });
      }
      if (c.totCompetenze === null || c.totCompetenze === undefined) senzaTotali++; else lordo += c.totCompetenze;
      impInps += Math.max(0, ...c.voci.filter((v) => v.sezione === "PREVIDENZIALI" && /INPS/i.test(v.descrizione ?? "") && v.trattenuta).map((v) => v.unitario ?? 0));
      const giorni = c.calendario?.giorni ?? [];
      const oreCal = giorni.reduce((s, d) => s + oreDaMinuti(d.ore) + oreDaMinuti(d.str ?? 0), 0), ggLav = giorni.filter(lavorato).length;
      out.ore.push({ ...base, codice: c.codice, nome: c.nome, qualifica: c.qualifica, meseLavoro: giorni.length ? meseLavoro : null, oreLav: giorni.length ? r2(oreCal) : null, ggLav: giorni.length ? ggLav : null, oreStr: r2(oreStr), oreMagg: r2(oreMagg) });
      const R = c.ratei ?? {}, n = (x: number | undefined) => (x === undefined ? null : x);
      // saldo: quello scritto; se manca si calcola (residuo anno prima + maturato − goduto)
      const saldo = (X: Record<string, number>) => X.Saldo ?? (X.Matur !== undefined || X.Goduto !== undefined ? r3((X["Res.ap"] ?? 0) + (X.Matur ?? 0) - (X.Goduto ?? 0)) : null);
      const F = R["FERIE"] ?? {}, L = R["R.O.L."] ?? {}, E = R["ExFEST"] ?? {};
      out.ratei.push({ ...base, codice: c.codice, nome: c.nome, qualifica: c.qualifica, ferieUnita: "GG", ferieSaldo: saldo(F), ferieMatur: n(F.Matur), ferieGoduto: n(F.Goduto), ferieResAP: n(F["Res.ap"]), rolSaldo: saldo(L), rolMatur: n(L.Matur), rolGoduto: n(L.Goduto), exfestSaldo: saldo(E), exfestMatur: n(E.Matur), exfestGoduto: n(E.Goduto) });
      if (!giorni.length) continue;
      // ── dal calendario del mese di lavoro
      const oreDi = (f: (k: string) => boolean) => r2(giorni.reduce((s, d) => s + d.giust.filter(([k]) => f(k.toUpperCase())).reduce((t, [, h]) => t + oreDaMinuti(h), 0), 0));
      const ggDi = (f: (k: string) => boolean) => giorni.filter((d) => d.giust.some(([k]) => f(k.toUpperCase()))).length;
      const inf = (k: string) => k === "IN" || /^INF/.test(k);
      const p = { mese: meseLavoro, station, gruppo: "SIC", codice: c.codice, nome: c.nome, ggLavorati: ggLav, ggMalattia: ggDi(eMalattia), ggInfortunio: ggDi(inf), ggAltre: 0, ggNonRetribuite: ggDi((k) => NON_RETRIBUITE.has(k)), ggIngiustificate: ggDi((k) => INGIUSTIFICATE.has(k)), ggMalattiaFiglio: ggDi((k) => k === "MB"), eventiMalattia: eventiMalattia(giorni).eventi };
      p.ggAltre = giorni.filter((d) => d.giust.some(([k]) => NON_RETRIBUITE.has(k.toUpperCase()) || INGIUSTIFICATE.has(k.toUpperCase()) || k.toUpperCase() === "MB")).length;
      out.assenze.push(p);
      M.teste++; M.ggLavorati += ggLav; M.ggMalattia += p.ggMalattia; M.ggInfortunio += p.ggInfortunio; M.ggAltre += p.ggAltre;
      M.ggFerie += ggDi((k) => k === "FE"); M.ggRol += ggDi((k) => k === "RL"); M.ggExfest += ggDi((k) => k === "EX");
      if (station === "GLS" || /^Autista/i.test(c.qualifica)) { M.rotte += ggLav; if (station !== "GLS" && eTd(c)) M.rotteTd += ggLav; }
      if (p.ggMalattia) M.persMalattia++;
      if (p.ggInfortunio) M.persInfortunio++;
      if (p.ggMalattia || p.ggInfortunio) M.persAssenti++;
      if (station !== "GLS") out.lavoro.push({ meseLavoro, station, gruppo: "SIC", cf: c.cf, codice: c.codice, nome: c.nome, meseBusta, oreOrdinarie: r2(oreCal), oreStraord: r2(oreStr - oreSuppl), oreSuppl: r2(oreSuppl), oreFerie: oreDi((k) => k === "FE"), ggFerie: ggDi((k) => k === "FE"), oreRol: oreDi((k) => k === "RL"), oreExf: oreDi((k) => k === "EX"), oreMalattia: oreDi(eMalattia), oreInfortunio: oreDi(inf) });
    }
    out.bustaMese.push({ ...base, teste: cs.length, lordo: r2(lordo), tfr: r2(tfr), impInps: r2(impInps), senzaTotali });
    for (const [k, x] of cat) { const [categoria, voce] = k.split("|"); out.voce.push({ ...base, categoria, voce, importo: r2(x.importo), ore: r2(x.ore), persone: x.persone.size }); }
    out.mese.push(M);
  }
  return out;
}
