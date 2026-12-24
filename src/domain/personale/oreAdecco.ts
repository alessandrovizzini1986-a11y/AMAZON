/**
 * "Report ore lavorate MM AAAA" di Adecco: una riga per persona, giorno e voce pagata (Stipendio, straordinari,
 * ferie, malattia…), per tutti i clienti dell'agenzia. Si tengono Amazon (CDC 5569) e GLS solo con il progetto
 * "GLS - Servizi di distribuzione Bologna" (come per il file dei somministrati), e si sommano per persona e giorno.
 * Poi si confrontano con il tracking: giorno per giorno (Presenze Amazon → Fine mese, dove il tracking è aperto)
 * e mese per mese (le ore del tracking salvate in TrackingPersonaMese).
 */
import { text, type Cell, type SheetGrid } from "@/domain/presenze/grid";
import type { Lavoratore } from "@/domain/presenze/lavoratori";
import { chiaveNome } from "./organico";
import { stessoNome } from "@/domain/mog/mog";
import { ESCLUSI } from "@/domain/costi/adit";

/** Ore pagate da Adecco in un giorno, per gruppo di voci. Le maggiorazioni non sono ore in più: stanno a parte. */
export const CAMPI_ORE = ["lavoro", "straord", "suppl", "ferie", "permessi", "malattia", "infortunio", "nonRetribuite"] as const;
export type CampoOre = (typeof CAMPI_ORE)[number];
export type GiornoAdecco = { mese: string; station: string; cf: string; nome: string; giorno: string } & Record<CampoOre, number>;

export const NOME_CAMPO: Record<CampoOre, string> = {
  lavoro: "Ore lavorate", straord: "Straordinario", suppl: "Supplementare", ferie: "Ferie", permessi: "Permessi (ROL, ex festività)",
  malattia: "Malattia", infortunio: "Infortunio", nonRetribuite: "Assenze non retribuite",
};

/**
 * Voce del report → gruppo di ore. null = voce che non è un'ora del giorno (maggiorazioni, festività pagate, ticket,
 * carenza: la carenza è già nelle ore di malattia). Eccezione, in `leggiReportOre`: nei giorni senza Stipendio
 * (domeniche e festivi lavorati) le ore lavorate sono la quantità della "Maggiorazione … 50%".
 */
export function campoVoce(descrizione: string): CampoOre | null {
  const s = descrizione.trim(), l = s.toLowerCase();
  if (s === "Stipendio") return "lavoro";
  if (l.includes("maggiorazion") || l.includes("festivit") || l.includes("ticket") || l.includes("carenza") || l.startsWith("1inf")) return null;
  if (l.startsWith("straordinario")) return "straord";
  if (l.startsWith("supplementare")) return "suppl";
  if (/^fer\b/i.test(s)) return "ferie";
  if (/^(perm|exfs|rol)\b/i.test(s)) return "permessi";
  if (/^infortun/i.test(s)) return "infortunio";
  if (/^(a\.nr|pnr|asng|hass|m\.nr|maln)\b/i.test(s)) return "nonRetribuite";
  if (/^(malp|cema|mals|m\.fs|malb)\b/i.test(s) || l.includes("malattia")) return "malattia";
  return null;
}

/** Gruppi in cui la stessa ora può comparire con due codici nello stesso giorno (es. MALP e CEMA): si prende il massimo. */
const UNA_VOLTA: CampoOre[] = ["malattia", "infortunio", "nonRetribuite"];

const num = (v: Cell) => (typeof v === "number" ? v : Number(String(v ?? "").replace(",", ".")) || 0);
const data = (v: Cell): string | null => {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text(v).trim());
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};

const intestazione = (s: SheetGrid) => s.rows.slice(0, 5).findIndex((r) => r.some((v) => text(v).trim() === "InvoiceDescription") && r.some((v) => text(v).trim() === "Codice Fiscale"));
export const isReportOreAdecco = (sheets: SheetGrid[]) => sheets.some((s) => intestazione(s) >= 0 && s.rows[intestazione(s)].some((v) => text(v).trim() === "Quantità"));

/** Il progetto GLS che è nostro (come in StdContratto). */
export const PROGETTO_GLS = "GLS - Servizi di distribuzione Bologna";

/** Righe del report → una riga per persona e giorno. `mese` = il mese più presente nelle date. */
export function leggiReportOre(sheets: SheetGrid[]): { mese: string; giorni: GiornoAdecco[]; altriClienti: number; senzaStation: number } {
  const ws = sheets.find((s) => intestazione(s) >= 0);
  if (!ws) throw new Error('non trovo l\'intestazione con "Codice Fiscale" e "InvoiceDescription": non sembra il Report ore lavorate');
  const hr = intestazione(ws), h = ws.rows[hr].map((v) => text(v).trim());
  // "CDC" c'è due volte: la prima è la filiale Adecco, quella del cliente è l'ultima
  const col = (n: string) => h.indexOf(n), ultima = (n: string) => h.lastIndexOf(n);
  const k = { cf: col("Codice Fiscale"), cog: col("Cognome"), nom: col("Nome"), data: col("Data"), q: col("Quantità"), desc: col("InvoiceDescription"), cdc: ultima("CDC"), of: col("Progetto OF"), st: h.findIndex((x) => x.toUpperCase().startsWith("STATION")) };
  const per = new Map<string, GiornoAdecco>(); const mesi = new Map<string, number>();
  // domeniche e festivi lavorati: Adecco non mette lo Stipendio ma la "Maggiorazione … 50%", con le ore lavorate come quantità
  const festa = new Map<string, number>();
  let altriClienti = 0, senzaStation = 0;
  for (const r of ws.rows.slice(hr + 1)) {
    const cdc = text(r[k.cdc]).trim(), cf = text(r[k.cf]).trim().toUpperCase(), g = data(r[k.data]);
    if (!cf || !g) continue;
    const gls = cdc === "5565" && text(r[k.of]).trim() === PROGETTO_GLS;
    if (cdc !== "5569" && !gls) { altriClienti++; continue; }
    // esclusi per regola, come nell'ADIT (non sono driver)
    const cog = text(r[k.cog]).trim().toLowerCase(), nom = text(r[k.nom]).trim().toLowerCase();
    if (ESCLUSI.some(([c, n]) => cog === c && nom === n)) continue;
    let station = gls ? "GLS" : text(r[k.st]).trim().toUpperCase();
    if (!/^[A-Z]{3}\d$/.test(station) && station !== "GLS") { station = ""; senzaStation++; }
    const chiave = `${cf}|${g}`;
    const x = per.get(chiave) ?? { mese: g.slice(0, 7), station, cf, nome: `${text(r[k.cog]).trim()} ${text(r[k.nom]).trim()}`.trim(), giorno: g, lavoro: 0, straord: 0, suppl: 0, ferie: 0, permessi: 0, malattia: 0, infortunio: 0, nonRetribuite: 0 };
    if (!x.station && station) x.station = station;
    const desc = text(r[k.desc]), campo = campoVoce(desc);
    const q = num(r[k.q]);
    if (/maggiorazione.*50/i.test(desc)) festa.set(chiave, Math.max(festa.get(chiave) ?? 0, q));
    if (campo) x[campo] = UNA_VOLTA.includes(campo) ? Math.max(x[campo], q) : x[campo] + q;
    per.set(chiave, x);
    mesi.set(g.slice(0, 7), (mesi.get(g.slice(0, 7)) ?? 0) + 1);
  }
  for (const [chiave, ore] of festa) { const x = per.get(chiave)!; if (x.lavoro === 0) x.lavoro = ore; }
  const mese = [...mesi].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const giorni = [...per.values()].map((x) => { const y = { ...x }; for (const c of CAMPI_ORE) y[c] = r2(y[c]); return y; });
  return { mese, giorni, altriClienti, senzaStation };
}

// ── confronto con il tracking ────────────────────────────────────────────────

/** Ore del tracking di un giorno nei gruppi del report. */
export function oreTrackingGiorno(g: Lavoratore["giorni"][string]): Record<CampoOre, number> {
  return {
    // l'Accordo non si confronta: lo paga l'azienda a parte, non Adecco (si mostra a parte)
    lavoro: g.Standard ?? 0, straord: g.Straordinario ?? 0, suppl: g.Supplementare ?? 0, ferie: g.FERIE ?? 0,
    permessi: (g.ROL ?? 0) + (g.ExF ?? 0), malattia: g.MALATTIA ?? 0, infortunio: g.INFORTUNIO ?? 0, nonRetribuite: (g.PERM_NR ?? 0) + (g.ASS_INGIUST ?? 0),
  };
}

/** Sotto mezz'ora di differenza in un giorno è arrotondamento. */
export const TOLLERANZA_GIORNO = 0.5;
/** Sul mese: sotto un'ora è arrotondamento. */
export const TOLLERANZA_MESE = 1;

export type TipoGiorno = "PAGATO_NON_LAVORATO" | "LAVORATO_NON_PAGATO" | "ORE_DIVERSE" | "EXTRA_DIVERSO";
export const NOME_TIPO: Record<TipoGiorno, string> = {
  PAGATO_NON_LAVORATO: "Adecco paga ore lavorate, il tracking non ne ha",
  LAVORATO_NON_PAGATO: "Lavorato nel tracking, Adecco non paga ore",
  ORE_DIVERSE: "Ore lavorate diverse",
  EXTRA_DIVERSO: "Straordinario o supplementare diverso",
};
export type GiornoDiverso = { station: string; nome: string; cf: string; giorno: string; tipo: TipoGiorno; tracking: Record<CampoOre, number>; adecco: Record<CampoOre, number>; differenza: number; accordo: number };

const zero = (): Record<CampoOre, number> => ({ lavoro: 0, straord: 0, suppl: 0, ferie: 0, permessi: 0, malattia: 0, infortunio: 0, nonRetribuite: 0 });
const soloOre = (g: GiornoAdecco): Record<CampoOre, number> => { const o = zero(); for (const c of CAMPI_ORE) o[c] = g[c]; return o; };
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Giorno per giorno, per i lavoratori del tracking di una station (STD). Le persone si abbinano per codice fiscale,
 * poi per nome. Le assenze (ferie, malattia…) non fanno scattare il "pagato non lavorato": Adecco le paga a parte.
 */
export function confrontaGiorni(lavoratori: Lavoratore[], adecco: GiornoAdecco[], mese: string, station: string): GiornoDiverso[] {
  const perCf = new Map<string, GiornoAdecco[]>(), perNome = new Map<string, GiornoAdecco[]>();
  for (const g of adecco) {
    if (!g.giorno.startsWith(mese)) continue;
    (perCf.get(g.cf) ?? perCf.set(g.cf, []).get(g.cf)!).push(g);
    const n = chiaveNome(g.nome); if (n) (perNome.get(n) ?? perNome.set(n, []).get(n)!).push(g);
  }
  const out: GiornoDiverso[] = [];
  for (const l of lavoratori) {
    const cf = l.cf.trim().toUpperCase();
    const suoi = (cf && perCf.get(cf)) || perNome.get(chiaveNome(l.nome)) || [...perNome.values()].find((gs) => stessoNome(gs[0].nome, l.nome)) || [];
    const ad = new Map(suoi.map((g) => [g.giorno, g]));
    const giorni = new Set([...Object.keys(l.giorni).filter((d) => d.startsWith(mese)), ...ad.keys()]);
    for (const d of [...giorni].sort()) {
      const t = l.giorni[d] ? oreTrackingGiorno(l.giorni[d]) : zero(), a = ad.get(d) ? soloOre(ad.get(d)!) : zero();
      const extraT = t.straord + t.suppl, extraA = a.straord + a.suppl;
      let tipo: TipoGiorno | null = null, diff = 0;
      if (a.lavoro > TOLLERANZA_GIORNO && t.lavoro + extraT <= TOLLERANZA_GIORNO) { tipo = "PAGATO_NON_LAVORATO"; diff = a.lavoro; }
      else if (t.lavoro + extraT > TOLLERANZA_GIORNO && a.lavoro + extraA <= TOLLERANZA_GIORNO) { tipo = "LAVORATO_NON_PAGATO"; diff = -(t.lavoro + extraT); }
      else if (Math.abs(a.lavoro - t.lavoro) > TOLLERANZA_GIORNO && Math.abs(a.lavoro + extraA - t.lavoro - extraT) > TOLLERANZA_GIORNO) { tipo = "ORE_DIVERSE"; diff = a.lavoro + extraA - t.lavoro - extraT; }
      else if (Math.abs(extraA - extraT) > TOLLERANZA_GIORNO) { tipo = "EXTRA_DIVERSO"; diff = extraA - extraT; }
      if (tipo) out.push({ station: suoi[0]?.station || station, nome: l.nome.trim() || suoi[0]?.nome || "", cf: cf || suoi[0]?.cf || "", giorno: d, tipo, tracking: t, adecco: a, differenza: r2(diff), accordo: l.giorni[d]?.Accordo ?? 0 });
    }
  }
  return out;
}

/** Ore del mese di una persona dal tracking salvato (TrackingPersonaMese). */
export type TrackingMese = { station: string; cf: string; nome: string; oreLavoro: number; oreAccordo?: number; oreStraord: number; oreSuppl: number; oreFerie: number; oreRol: number; oreExf: number; oreMalattia: number; oreInfortunio: number };
export type RigaMeseAdecco = {
  station: string; nome: string; cf: string; tracking: Record<CampoOre, number>; adecco: Record<CampoOre, number>;
  /** ore pagate (lavoro + straordinario + supplementare) meno ore del tracking: positivo = Adecco paga di più */
  differenza: number;
  /** ore di Accordo nel tracking: non si confrontano (Adecco non le paga come ore lavorate) */
  accordo: number; esito: "UGUALE" | "PAGA_DI_PIU" | "PAGA_DI_MENO" | "SOLO_ADECCO" | "SOLO_TRACKING";
};

/** Mese per mese: ore pagate da Adecco contro ore del tracking salvato, persona per persona (codice fiscale, poi nome). */
export function confrontaMese(tracking: TrackingMese[], adecco: GiornoAdecco[]): RigaMeseAdecco[] {
  const somme = new Map<string, { station: string; nome: string; cf: string; ore: Record<CampoOre, number> }>();
  for (const g of adecco) {
    const x = somme.get(g.cf) ?? { station: g.station, nome: g.nome, cf: g.cf, ore: zero() };
    for (const c of CAMPI_ORE) x.ore[c] += g[c];
    if (!x.station && g.station) x.station = g.station;
    somme.set(g.cf, x);
  }
  const perNome = new Map([...somme.values()].map((x) => [chiaveNome(x.nome), x]));
  const usati = new Set<string>(); const out: RigaMeseAdecco[] = [];
  const pagate = (o: Record<CampoOre, number>) => o.lavoro + o.straord + o.suppl;
  for (const t of tracking) {
    const x = (t.cf && somme.get(t.cf.toUpperCase())) || perNome.get(chiaveNome(t.nome)) || [...somme.values()].find((s) => !usati.has(s.cf) && stessoNome(s.nome, t.nome));
    const to: Record<CampoOre, number> = { lavoro: r2(t.oreLavoro - (t.oreAccordo ?? 0)), straord: t.oreStraord, suppl: t.oreSuppl, ferie: t.oreFerie, permessi: t.oreRol + t.oreExf, malattia: t.oreMalattia, infortunio: t.oreInfortunio, nonRetribuite: 0 };
    if (!x) { if (pagate(to) > TOLLERANZA_MESE) out.push({ station: t.station, nome: t.nome, cf: t.cf, tracking: to, adecco: zero(), differenza: r2(-pagate(to)), accordo: t.oreAccordo ?? 0, esito: "SOLO_TRACKING" }); continue; }
    usati.add(x.cf);
    const d = r2(pagate(x.ore) - pagate(to));
    out.push({ station: t.station, nome: t.nome || x.nome, cf: x.cf, tracking: to, adecco: Object.fromEntries(CAMPI_ORE.map((c) => [c, r2(x.ore[c])])) as Record<CampoOre, number>, differenza: d, accordo: t.oreAccordo ?? 0, esito: Math.abs(d) <= TOLLERANZA_MESE ? "UGUALE" : d > 0 ? "PAGA_DI_PIU" : "PAGA_DI_MENO" });
  }
  for (const x of somme.values()) if (!usati.has(x.cf) && pagate(x.ore) > TOLLERANZA_MESE) out.push({ station: x.station, nome: x.nome, cf: x.cf, tracking: zero(), adecco: Object.fromEntries(CAMPI_ORE.map((c) => [c, r2(x.ore[c])])) as Record<CampoOre, number>, differenza: r2(pagate(x.ore)), accordo: 0, esito: "SOLO_ADECCO" });
  return out;
}
