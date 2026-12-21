/**
 * Consuntivo contabile completo: file "Outsourcing SOLITO del mese di …" (foglio SOLITO) e "MM_AA_FO_PER_VALERIO"
 * (foglio Outsourcing). Stesse colonne: Mese, Category code, Rapp. Lavoro, CDC, …, Ragione Sociale Fornitore,
 * Tipologia Costo, Zona, Note, Costo Accantonato, Costo Effettivo, …, Fatturato.
 *
 * Si tengono tutte le voci del CDC 5569 (Amazon, per DS) e 5565 (GLS), sommate per mese, DS, tipologia e fornitore.
 * Costo di competenza = accantonato + effettivo (nel file: "Costo del venduto").
 * Non si salvano note né nomi di dipendenti: il costo del lavoro è già un totale per mese.
 */
type Cella = string | number | boolean | Date | null | undefined;

export const CDC_CONSUNTIVO = { "5569": "Amazon", "5565": "GLS" } as const;
export type Cdc = keyof typeof CDC_CONSUNTIVO;
export const FOGLI_CONSUNTIVO = ["SOLITO", "OUTSOURCING"];

export type RigaCons = {
  anno: number; mese: number; cdc: Cdc;
  /** DER1…; "GLS" per il CDC 5565; "" = costo Amazon non ripartito su una DS */
  ds: string;
  categoria: string; tipologia: string; rapporto: string; fornitore: string;
  accantonato: number; effettivo: number; fatturato: number;
};

export const GRUPPI = ["RICAVI", "PERSONALE_SIC", "PERSONALE_STD", "PERSONALE_ALTRO", "STAFF", "FURGONI", "DANNI", "CARBURANTE", "PEDAGGI", "PARCHEGGI", "ALTRO"] as const;
export type Gruppo = (typeof GRUPPI)[number];
export const ETICHETTA_GRUPPO: Record<Gruppo, string> = {
  RICAVI: "Ricavi", PERSONALE_SIC: "Personale SIC (con trasferte e PDR)", PERSONALE_STD: "Personale STD (agenzia)", PERSONALE_ALTRO: "Buoni pasto, INPS", STAFF: "Staff (fuori dai costi per rotta)",
  FURGONI: "Furgoni: noleggi e servizi", DANNI: "Danni e multe", CARBURANTE: "Carburante", PEDAGGI: "Pedaggi", PARCHEGGI: "Parcheggi", ALTRO: "Altri costi",
};

const MESI = ["GENNAIO", "FEBBRAIO", "MARZO", "APRILE", "MAGGIO", "GIUGNO", "LUGLIO", "AGOSTO", "SETTEMBRE", "OTTOBRE", "NOVEMBRE", "DICEMBRE"];
const t = (v: Cella) => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());
const num = (v: Cella) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const r2 = (x: number) => Math.round(x * 100) / 100;
const DS = /^D[A-Z]{2}\d$/;

/**
 * Fornitori che nel file stanno sotto una tipologia che non dice il servizio vero (indicazioni del titolare, dic 2026):
 * Beedeez è registrato tra i pedaggi ma sono corsi di formazione per gli autisti.
 */
const GRUPPO_FORNITORE: Record<string, Gruppo> = { BEEDEEZ: "ALTRO" };
/** Costi Amazon senza DS da dividere in parti uguali tra le station (indicazione del titolare): la consulenza Agicom. */
export const DA_RIPARTIRE = ["AGICOM"];
export const DS_RIPARTO = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"];

/**
 * Gruppo di una voce, dalla categoria e dalla tipologia del file (e dal fornitore, dove serve).
 * Staff (CDL e accantonamenti "- STAFF") è a parte: non entra nei costi per rotta.
 * Il PDR, premio di risultato pagato con Edenred ("TICKET COMPLIMENTS"), e la diaria delle trasferte sono costo dei SIC.
 */
export function gruppoDi(categoria: string, tipologia: string, fornitore = ""): Gruppo {
  if (categoria.toUpperCase() === "RICAVO") return "RICAVI";
  const x = tipologia.toUpperCase();
  const f = GRUPPO_FORNITORE[fornitore.toUpperCase()];
  if (f) return f;
  if (x.endsWith("- STAFF")) return "STAFF";
  if (x === "TICKET COMPLIMENTS") return "PERSONALE_SIC";
  if (x === "INTERNAL TEMPS") return "PERSONALE_STD"; // fatture dell'agenzia: somministrati a termine e staff leasing
  if (x.startsWith("CDL SIC") || x.startsWith("ACCANTONAMENTO SIC") || x === "NOTE SPESE") return "PERSONALE_SIC";
  if (x === "BUONI PASTO" || x === "INPS") return "PERSONALE_ALTRO";
  if (x === "AUTOMEZZI" || x === "PNEUMATICI") return "FURGONI";
  if (x === "DANNI" || x.startsWith("MULTE")) return "DANNI";
  if (x === "CARBURANTE") return "CARBURANTE";
  if (x === "PEDAGGI") return "PEDAGGI";
  if (x === "AFFITTI AMAZON") return "PARCHEGGI";
  return "ALTRO";
}

/**
 * Gruppo di una voce del consuntivo GLS (CDC 5565): come `gruppoDi`, ma pedaggi, ZTL e parcheggi, che la contabilità GLS
 * scrive tra gli AUTOMEZZI con il fornitore (Telepass, Autostrade, ZTL Bologna, APCOA), vanno nelle loro voci.
 */
export function gruppoGls(categoria: string, tipologia: string, fornitore = ""): Gruppo {
  const g = gruppoDi(categoria, tipologia, fornitore), f = fornitore.toUpperCase();
  if (g !== "FURGONI") return g;
  return /TELEPASS|AUTOSTRADE|ZTL/.test(f) ? "PEDAGGI" : /APCOA|PARCHEGG/.test(f) ? "PARCHEGGI" : g;
}

/**
 * Fornitori dell'energia per i furgoni elettrici (titolare 21/12/2026: «elettricità la vedi sotto Gewiss o JoinOn»). Nella
 * contabilità GLS stanno tra gli AUTOMEZZI: nel Conto economico restano nei mezzi, i costi per rotta li mostrano a parte.
 */
export const eEnergiaElettrica = (fornitore: string) => /GEWISS|JOIN\s?ON/i.test(fornitore);

/** Ragione sociale uniforme: maiuscolo, senza punti ("S.P.A." e "SPA." diventano "SPA"). */
export const nomeFornitore = (s: string) => s.toUpperCase().replace(/\./g, "").replace(/\s+/g, " ").trim();

/** Costo di competenza della riga. */
export const costoDi = (r: Pick<RigaCons, "accantonato" | "effettivo">) => r2(r.accantonato + r.effettivo);

export type LetturaCons = { righe: RigaCons[]; scartate: number; mesi: number[]; altriCdc: number };

/**
 * Legge il foglio. `anno` si dà da fuori (nel file c'è solo il nome del mese).
 * Scartate = righe Amazon con una zona che non è una DS; altriCdc = righe di altri centri di costo, ignorate.
 */
export function leggiConsuntivoCompleto(m: Cella[][], anno: number): LetturaCons {
  const hr = m.findIndex((r) => r.some((v) => t(v) === "Tipologia Costo") && r.some((v) => t(v) === "Costo Effettivo"));
  if (hr < 0) throw new Error('non trovo le colonne "Tipologia Costo" e "Costo Effettivo": serve il foglio SOLITO (o Outsourcing) del consuntivo');
  const h = m[hr].map(t);
  const c = {
    mese: h.indexOf("Mese"), cat: h.indexOf("Category code"), rap: h.indexOf("Rapp. Lavoro"), cdc: h.indexOf("CDC"), forn: h.findIndex((x) => x.startsWith("Cognome e Nome")),
    tip: h.indexOf("Tipologia Costo"), zona: h.indexOf("Zona"), acc: h.indexOf("Costo Accantonato"), eff: h.indexOf("Costo Effettivo"), fatt: h.indexOf("Fatturato"),
  };
  const manca = Object.entries(c).filter(([, i]) => i < 0).map(([k]) => k);
  if (manca.length) throw new Error(`mancano colonne nel foglio: ${manca.join(", ")}`);
  const somma = new Map<string, RigaCons>();
  let scartate = 0, altriCdc = 0;
  for (const r of m.slice(hr + 1)) {
    const mi = MESI.indexOf(t(r[c.mese]).toUpperCase());
    if (mi < 0) continue;
    const cdc = t(r[c.cdc]).slice(0, 4);
    if (!(cdc in CDC_CONSUNTIVO)) { altriCdc++; continue; }
    const categoria = t(r[c.cat]).toUpperCase(), tipologia = t(r[c.tip]).toUpperCase(), rapporto = t(r[c.rap]);
    const zona = t(r[c.zona]).toUpperCase();
    const ds = cdc === "5565" ? "GLS" : zona;
    if (cdc === "5569" && ds && !DS.test(ds)) { scartate++; continue; }
    // dipendenti e ricavi: nessun nome; fornitori veri (noleggiatori, Q8, buoni pasto…): la ragione sociale
    const fornitore = categoria === "RICAVO" || (categoria === "COSTO LAVORO" && !/P\.?\s?IVA/i.test(rapporto)) ? "" : nomeFornitore(t(r[c.forn]));
    // costi senza DS da dividere in parti uguali tra le station
    const dove = cdc === "5569" && !ds && DA_RIPARTIRE.includes(fornitore) ? DS_RIPARTO : [ds];
    for (const d of dove) {
      const k = [mi + 1, cdc, d, categoria, tipologia, rapporto.toUpperCase(), fornitore].join("|");
      const x = somma.get(k) ?? { anno, mese: mi + 1, cdc: cdc as Cdc, ds: d, categoria, tipologia, rapporto, fornitore, accantonato: 0, effettivo: 0, fatturato: 0 };
      x.accantonato += num(r[c.acc]) / dove.length; x.effettivo += num(r[c.eff]) / dove.length; x.fatturato += num(r[c.fatt]) / dove.length;
      somma.set(k, x);
    }
  }
  const righe = [...somma.values()].map((x) => ({ ...x, accantonato: r2(x.accantonato), effettivo: r2(x.effettivo), fatturato: r2(x.fatturato) }))
    .filter((x) => Math.abs(x.accantonato) > 0.004 || Math.abs(x.effettivo) > 0.004 || Math.abs(x.fatturato) > 0.004)
    .sort((a, b) => a.mese - b.mese || a.cdc.localeCompare(b.cdc) || a.ds.localeCompare(b.ds) || a.tipologia.localeCompare(b.tipologia) || a.fornitore.localeCompare(b.fornitore));
  return { righe, scartate, mesi: [...new Set(righe.map((x) => x.mese))].sort((a, b) => a - b), altriCdc };
}

/** Totali per mese e gruppo di un cliente (anteprima e controlli): ricavi dal fatturato, costi da accantonato + effettivo. */
export function totaliMeseGruppo(righe: RigaCons[], cdc: Cdc): Record<string, number> {
  const o: Record<string, number> = {};
  for (const x of righe) {
    if (x.cdc !== cdc) continue;
    const g = gruppoDi(x.categoria, x.tipologia, x.fornitore), k = `${x.mese}|${g}`;
    o[k] = r2((o[k] ?? 0) + (g === "RICAVI" ? x.fatturato : costoDi(x)));
  }
  return o;
}
