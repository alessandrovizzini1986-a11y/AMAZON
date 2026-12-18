/**
 * Dai cedolini dei somministrati (STD) di un mese, nella forma dell'archivio `BustaCedolino`, le righe delle tabelle che
 * le pagine usano: PersonaleMese, PersonaleBustaMese, PersonaleBustaVoce, PersonaleOrePersona, PersonaleRateiPersona,
 * PersonaleAddebito e PersonaleAssenzaPersona. Per gli STD la busta è dello stesso mese del lavoro.
 *
 * Le regole sono quelle dei mesi già nel sito, ricavate il 18/12/2026 rifacendo ottobre 2026 dai cedolini in archivio
 * (totali per station 7 su 7, voci 174 su 175, addebiti 65 su 65, ore 526 su 534): cambiarle sposta il confronto con i
 * mesi prima. Una regola è stata cambiata lo stesso giorno, su tutti i mesi, per decisione del titolare («togli»): i
 * recuperi («REC. …», «RECUPERO …») e il «CONTRIBUTO L. 297/82» sono trattenute e nella categoria si tolgono (prima si
 * sommavano con il segno più: circa 14.000 € in undici mesi).
 */
import { categoriaVoce } from "./categoriaVoce";
import { eMalattia } from "./eventiMalattia";

export type VoceCedolino = { sezione?: string; codice?: string; descrizione?: string; quantita?: number; competenza?: number; trattenuta?: number; figurato?: number; unitario?: number; esclusa?: string };
export type GiornoCedolino = { g: number; ore: number; str?: number; giust: [string, number][] };
export type CedolinoStd = {
  station: string; codice: string; nome: string; qualifica: string; meseLavoro: string | null; oreLav: number | null; totCompetenze: number | null;
  voci: VoceCedolino[]; ratei: Record<string, Record<string, number>> | null; calendario: { giorni?: GiornoCedolino[] } | null;
};

const r2 = (x: number) => Math.round(x * 100) / 100;
/** Categorie che nel sito hanno anche il dettaglio voce per voce. */
const DETTAGLIO = new Set(["FINE_RAPPORTO", "MAGGIORAZIONI", "STRAORDINARI", "TRASFERTE", "T_DANNI_DISCIPLINARI", "T_MULTE", "INDENNITA", "PREMI", "RIMBORSI"]);
/** Un giorno di ferie conta se le ore di ferie sono più di queste (mezza giornata non conta). */
const ORE_FERIE = 5;

/** Categoria di una voce dei cedolini dell'agenzia: le regole dei SIC (`categoriaVoce`) più le voci proprie dell'agenzia. */
export function categoriaStd(v: VoceCedolino): string | null {
  const d = (v.descrizione ?? "").toUpperCase();
  if (/^FESTIVIT/.test(d)) return "FESTIVITA"; // «FESTIVITA' NO TFR»: è una festività, non TFR
  if (/^CONTRIBUTO L\. ?297/.test(d)) return "FINE_RAPPORTO";
  if (/^INTEGRAZIONE MOG/.test(d)) return "RETRIBUZIONE";
  if (/^MENSILIT/.test(d)) return "MENSILITA";
  // assenze non pagate: nei cedolini dell'agenzia sono righe figurative (la paga è a ore, non c'è una trattenuta)
  if (/^(REC\.? ?)?(ASSENZA NON|ASS\.? ?NON|PERMESSO NON RETRIB|PERMESSO MALATTIA BAMB)/.test(d)) return "ASSENZE_NON_PAGATE";
  if (/^LORDIZZAZIONE INPS/.test(d)) return "ANTICIPI_INPS";
  if (/^INFORTUNIO INT|GIORNO INFORTUNIO/.test(d)) return "MALATTIA_AZIENDA";
  // recuperi: nella categoria della voce recuperata (dove si tolgono: vedi `importoStd`)
  const rec = /^REC(?:UPERO)?\.? ?(.+)$/.exec(d);
  if (rec && !v.competenza && v.trattenuta) { const k = categoriaStd({ descrizione: rec[1], competenza: 1 }); if (k) return k; }
  const k = categoriaVoce(v.codice ?? "", v.descrizione ?? "", v);
  return k === "ALTRO" ? "RETRIBUZIONE" : k; // «ORE ORDINARIE M.P.» e simili: paga ordinaria
}

/** Una trattenuta finita in una categoria di competenze (un recupero, il contributo sul TFR): lì si toglie. */
export const eRecupero = (v: VoceCedolino, categoria: string) => !v.competenza && !!v.trattenuta && !categoria.startsWith("T_") && categoria !== "ASSENZE_NON_PAGATE";

/**
 * Importo che una voce porta nella sua categoria: la competenza; una trattenuta vale in positivo nelle categorie delle
 * trattenute e delle assenze, in negativo nelle altre (è un recupero); per assenze e INPS, senza altro, il figurativo.
 */
export function importoStd(v: VoceCedolino, categoria: string): number {
  if (v.competenza) return v.competenza;
  if (v.trattenuta) return eRecupero(v, categoria) ? -v.trattenuta : v.trattenuta;
  return categoria === "ASSENZE_NON_PAGATE" || categoria === "ANTICIPI_INPS" ? v.figurato ?? 0 : 0;
}

export function derivaStd(cedolini: CedolinoStd[], mese: string) {
  const perSt = new Map<string, CedolinoStd[]>();
  for (const c of cedolini) { let a = perSt.get(c.station); if (!a) perSt.set(c.station, (a = [])); a.push(c); }
  const out = {
    mese: [] as Record<string, string | number | boolean>[], bustaMese: [] as Record<string, string | number>[], voce: [] as { mese: string; station: string; gruppo: string; categoria: string; voce: string; importo: number; ore: number; persone: number }[],
    ore: [] as Record<string, string | number | null>[], ratei: [] as Record<string, string | number | null>[], addebiti: [] as { mese: string; station: string; gruppo: string; codice: string; nome: string; tipo: string; voce: string; importo: number }[],
    /** una riga per persona con il calendario: in tabella vanno solo quelle scelte da `assenzeDaSalvare` */
    assenze: [] as { mese: string; station: string; gruppo: string; codice: string; nome: string; ggLavorati: number; ggMalattia: number; ggInfortunio: number; ggAltre: number; ggNonRetribuite: number; ggIngiustificate: number; ggMalattiaFiglio: number; eventiMalattia: null }[],
  };
  for (const [station, cs] of perSt) {
    const base = { mese, station, gruppo: "STD" };
    const cat = new Map<string, { importo: number; ore: number; persone: Set<string> }>();
    const metti = (categoria: string, voce: string, imp: number, ore: number, cod: string) => { const k = `${categoria}|${voce}`; const x = cat.get(k) ?? { importo: 0, ore: 0, persone: new Set<string>() }; x.importo += imp; x.ore += ore; x.persone.add(cod); cat.set(k, x); };
    let lordo = 0, impInps = 0, senzaTotali = 0;
    for (const c of cs) {
      let oreStr = 0, oreMagg = 0, comp = 0;
      for (const v of (c.voci ?? []).filter((x) => x.sezione === "VOCI" && !x.esclusa)) {
        if (v.competenza) comp += v.competenza;
        const k = categoriaStd(v);
        if (!k) continue;
        const imp = importoStd(v, k);
        if (!imp) continue;
        const ore = (k === "STRAORDINARI" || k === "MAGGIORAZIONI" ? v.quantita ?? 0 : 0) * (eRecupero(v, k) ? -1 : 1); // le ore di un recupero si tolgono
        if (k === "STRAORDINARI") oreStr += ore;
        if (k === "MAGGIORAZIONI") oreMagg += ore;
        const nome = (v.descrizione ?? "").trim();
        metti(k, "", imp, ore, c.codice);
        if (DETTAGLIO.has(k)) metti(k, nome, imp, ore, c.codice);
        if (k === "T_MULTE" || k === "T_DANNI_DISCIPLINARI") out.addebiti.push({ ...base, codice: c.codice, nome: c.nome, tipo: k === "T_MULTE" ? "MULTA" : /DISCIPLIN|CONTESTAZ/i.test(nome) ? "DISCIPLINARE" : "DANNO", voce: nome, importo: r2(imp) });
      }
      // lordo = totale competenze della busta; senza la riga dei totali si ricostruisce dalle voci
      if (c.totCompetenze === null || c.totCompetenze === undefined) { senzaTotali++; lordo += comp; } else lordo += c.totCompetenze;
      const inps = (c.voci ?? []).filter((v) => v.sezione === "PREVIDENZIALI" && /INPS/i.test(v.descrizione ?? "") && v.trattenuta);
      impInps += inps.length ? Math.max(...inps.map((v) => v.unitario ?? 0)) : 0;
      const giorni = c.calendario?.giorni ?? [];
      // ore lavorate = ore ordinarie della busta più straordinari e supplementari pagati (un recupero le toglie); giorni = quelli con più di 4 ore
      out.ore.push({ ...base, codice: c.codice, nome: c.nome, qualifica: c.qualifica, meseLavoro: c.meseLavoro, oreLav: c.oreLav === null || c.oreLav === undefined ? 0 : r2(c.oreLav + oreStr), ggLav: giorni.filter((d) => d.ore > 4).length, oreStr: r2(oreStr), oreMagg: r2(oreMagg) });
      const R = c.ratei ?? {}, F = R["FERIE"] ?? {}, L = R["R.O.L."] ?? {}, E = R["EX FES"] ?? {};
      const n = (x: number | undefined) => (x === undefined ? null : x);
      // saldo ferie: quello scritto; se manca ma c'è il goduto si calcola (residuo anno prima + maturato − goduto)
      out.ratei.push({ ...base, codice: c.codice, nome: c.nome, qualifica: c.qualifica, ferieUnita: "ORE", ferieSaldo: F.Saldo !== undefined ? F.Saldo : F.Goduto !== undefined ? (F["Res.ap"] ?? 0) + (F.Matur ?? 0) - F.Goduto : null, ferieMatur: n(F.Matur), ferieGoduto: n(F.Goduto), ferieResAP: n(F["Res.ap"]), rolSaldo: n(L.Saldo), rolMatur: n(L.Matur), rolGoduto: n(L.Goduto), exfestSaldo: n(E.Saldo), exfestMatur: n(E.Matur), exfestGoduto: n(E.Goduto) });
    }
    out.bustaMese.push({ ...base, teste: cs.length, lordo: r2(lordo), tfr: 0, impInps: r2(impInps), senzaTotali });
    for (const [k, x] of cat) { const [categoria, voce] = k.split("|"); out.voce.push({ ...base, categoria, voce, importo: r2(x.importo), ore: r2(x.ore), persone: x.persone.size }); }
    // ── dal calendario: giorni lavorati (= rotte), assenze, ferie
    const M = { ...base, teste: 0, calendario: true, rotte: 0, rotteTd: 0, rotteStimate: false, ggLavorati: 0, ggMalattia: 0, ggInfortunio: 0, ggAltre: 0, ggFerie: 0, ggRol: 0, ggExfest: 0, persMalattia: 0, persInfortunio: 0, persAssenti: 0 };
    for (const c of cs) {
      const giorni = c.calendario?.giorni;
      if (!giorni?.length) continue;
      M.teste++;
      const p = { ...base, codice: c.codice, nome: c.nome, ggLavorati: 0, ggMalattia: 0, ggInfortunio: 0, ggAltre: 0, ggNonRetribuite: 0, ggIngiustificate: 0, ggMalattiaFiglio: 0, eventiMalattia: null };
      for (const d of giorni) {
        const cod = d.giust.map(([k]) => k.toUpperCase());
        const oreDi = (k: string) => d.giust.filter(([x]) => x.toUpperCase() === k).reduce((s, [, h]) => s + h, 0);
        if (d.ore + (d.str ?? 0) > 4) p.ggLavorati++;
        if (cod.some((k) => eMalattia(k))) p.ggMalattia++;
        if (cod.some((k) => /^INF/.test(k))) p.ggInfortunio++;
        const nr = cod.some((k) => k === "ANR" || k === "PNR"), ing = cod.some((k) => k === "AN" || k === "AI" || k === "AIG"), mf = cod.includes("MF");
        if (nr) p.ggNonRetribuite++;
        if (ing) p.ggIngiustificate++;
        if (mf) p.ggMalattiaFiglio++;
        if (nr || ing || mf) p.ggAltre++; // un giorno con due codici conta una volta
        if (oreDi("FER") > ORE_FERIE) M.ggFerie++;
        if (cod.includes("PER")) M.ggRol++;
        if (cod.includes("EXF")) M.ggExfest++;
      }
      M.ggLavorati += p.ggLavorati; M.ggMalattia += p.ggMalattia; M.ggInfortunio += p.ggInfortunio; M.ggAltre += p.ggAltre;
      if (p.ggMalattia) M.persMalattia++;
      if (p.ggInfortunio) M.persInfortunio++;
      if (p.ggMalattia || p.ggInfortunio) M.persAssenti++;
      out.assenze.push(p);
    }
    M.rotte = M.ggLavorati; // per gli STD una giornata lavorata è una rotta
    out.mese.push(M);
  }
  return out;
}

/** In `PersonaleAssenzaPersona` degli STD va chi ha un'assenza nel mese o è già in tabella nei mesi prima dell'anno (`giaInTabella`: «station|codice»). */
export function assenzeDaSalvare<T extends { station: string; codice: string; ggMalattia: number; ggInfortunio: number; ggAltre: number }>(righe: T[], giaInTabella: Set<string>): T[] {
  return righe.filter((p) => p.ggMalattia + p.ggInfortunio + p.ggAltre > 0 || giaInTabella.has(`${p.station}|${p.codice}`));
}
