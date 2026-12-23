/**
 * Mandato di pagamento GLS della filiale E3 (file «E3_AL_ggmmaa.txt»): distribuzione, sanzioni e magazzino.
 * Specifica in docs/gls/MANDATI_E3_formato.md (del titolare, 21/12/2026), con il suo parser di riferimento in Python: questo
 * file ne è la copia in TypeScript e deve dare gli stessi numeri (valori di controllo della sezione 9).
 *
 * Principi della specifica:
 *  - si legge tutto, così com'è: ogni colonna, ogni riga (anche a zero), ogni società, le sanzioni e il magazzino;
 *  - qui non c'è nessuna regola di business (niente PDA esclusi): quelle stanno in `rotte.ts`, nelle viste;
 *  - le colonne si leggono dall'intestazione e si verificano: se GLS cambia il tracciato la lettura si ferma;
 *  - un file che non passa i controlli (`controlliMandato`) non entra.
 * Puro: riceve il testo già decodificato (vedi `decodificaMandato`).
 */

/** Le 44 colonne della riga giornaliera di distribuzione (indice = posizione del campo separato da spazi, da 0). */
export const COLS_DIST = [
  "data", "tipo_tariffa", "gg", "imp_nolo", "imp_quota_presenza", "imp_special", "imp_altro",
  "cons_affid", "cons_fatte", "cons_non_fatte", "cons_shop", "cons_sds",
  "cons_kg_aff", "cons_kg_fatti", "cons_kg_non", "cons_kg_shop", "cons_kg_sds",
  "cons_col_aff", "cons_col_fatti", "cons_col_non", "cons_col_shop", "cons_col_sds",
  "cons_stop_tot", "cons_stop_shop", "cons_stop_sds", "imp_per_consegne",
  "rit_fatti", "rit_non_fatti", "rit_shop", "rit_sped_tot", "rit_sped_shop", "rit_kg_tot", "rit_kg_shop",
  "rit_col_tot", "rit_col_shop", "rit_stop_tot", "rit_stop_shop", "imp_per_ritiri",
  "imp_altro_variabile", "totale_servizi", "imp_totale", "imp_bonus_malus", "imp_immagine", "imp_fuel_surcharge",
] as const;
/** Le 42 colonne numeriche (senza data e tipo tariffa). */
export const NUM_DIST = COLS_DIST.slice(2) as unknown as readonly ColDist[];
export type ColDist = Exclude<(typeof COLS_DIST)[number], "data" | "tipo_tariffa">;

/** Intestazione attesa (riga 1, riga 2) di ognuna delle 44 colonne: se cambia, la lettura si ferma. */
const HDR_DIST: [string, string][] = [
  ["", "Data"], ["Tipo", "Tariffa"], ["", "GG"], ["", "Nolo"], ["Quota", "Presenza"], ["", "Special"],
  ["", "Altro"], ["Cons.", "Affid."], ["Cons.", "Fatte"], ["Cons.", "Non Fatte"], ["Cons.", "Shop"],
  ["Cons.", "SDS"], ["Cons.", "Kg.Aff."], ["Cons.", "Kg.Fatti"], ["Cons.", "Kg.Non"], ["Cons.", "Kg.Shop"],
  ["Cons.", "Kg.SDS"], ["Cons.", "Col.Aff."], ["Cons.", "Col.Fatti"], ["Cons.", "Col.Non"],
  ["Cons.", "Col.Shop"], ["Cons.", "Col.SDS"], ["Cons.", "Stop TOT"], ["Cons.", "Stop Shop"],
  ["Cons.", "Stop SDS"], ["Per", "Consegne"], ["Ritiri", "Fatti"], ["Ritiri", "Non Fatti"],
  ["Ritiri", "Shop"], ["Ritiri", "Sped TOT"], ["Ritiri", "Sped Shop"], ["Ritiri", "Kg TOT"],
  ["Ritiri", "Kg Shop"], ["Ritiri", "Col. TOT"], ["Ritiri", "Col. Shop"], ["Ritiri", "Stop TOT"],
  ["Ritiri", "Stop Shop"], ["Per", "Ritiri"], ["Altro", "Variabile"], ["Totale", "Servizi"],
  ["", "Totale"], ["Bonus", "Malus"], ["", "Immagine"], ["Fuel", "Surcharge"],
];
/** Le 30 colonne del magazzino. */
export const COLS_MAG = [
  "data", "part_sped", "part_peso", "part_colli", "part_costo_sped", "part_costo_kg", "part_costo_collo",
  "part_lim_costo_sped", "part_lim_costo_kg", "part_lim_costo_collo", "part_sup_costo_sped",
  "part_sup_costo_kg", "part_sup_costo_collo", "part_importo",
  "arr_sped", "arr_peso", "arr_colli", "arr_costo_sped", "arr_costo_kg", "arr_costo_collo",
  "arr_lim_costo_sped", "arr_lim_costo_kg", "arr_lim_costo_collo", "arr_sup_costo_sped",
  "arr_sup_costo_kg", "arr_sup_costo_collo", "arr_importo", "quota_fissa", "importo_varie", "totale",
] as const;
export const NUM_MAG = COLS_MAG.slice(1) as unknown as readonly ColMag[];
export type ColMag = Exclude<(typeof COLS_MAG)[number], "data">;
const HDR_MAG: [string, string][] = [
  ["", "Data"], ["N. Sped.", "Partenze"], ["Peso", "Partenze"], ["N. Colli", "Partenze"],
  ["Costo", "Sped."], ["Costo", "Kg"], ["Costo", "Collo"], ["Lim.Costo", "Sped."], ["Lim.Costo", "Kg"],
  ["Lim.Costo", "Collo"], ["Sup.Costo", "Sped."], ["Sup.Costo", "Kg"], ["Sup.Costo", "Collo"],
  ["Importo", "Partenze"], ["N. Sped", "Arrivi"], ["Peso", "Arrivi"], ["N. Colli", "Arrivi"],
  ["Costo", "Sped."], ["Costo", "Kg"], ["Costo", "Collo"], ["Lim.Costo", "Sped."], ["Lim.Costo", "Kg"],
  ["Lim.Costo", "Collo"], ["Sup.Costo", "Sped."], ["Sup.Costo", "Kg"], ["Sup.Costo", "Collo"],
  ["Importo", "Arrivi"], ["Quota", "Fissa"], ["Importo", "Varie"], ["", "Totale"],
];

const RE_TITOLO = /MANDATO DI PAGAMENTO (\S+) \*\*(\S+)\*\*/;
const RE_PERIODO = /Periodo dal (\d{2})\/(\d{2})\/(\d{4}) al (\d{2})\/(\d{2})\/(\d{4})/;
const RE_FILIALE = /^\s*Filiale di\s+(\S+)\s*$/;
const RE_SOCIETA = /^\s*Societa':\s+(\d+)\s+(.*?)\s*$/;
const RE_COOP = /^\s*Cooperativa':\s+(\d+)\s+(.*?)\s*$/;
const RE_CONTRATTO = /^\s*Contratto Magazzino:\s*(\S+)\s*$/;
const RE_AUTISTA = /^\s*Autista:\s+(-?\d+)\s*(.*?)\s*$/;
const RE_TOT_SOC = /^\s*TOTALE SOCIETA' (.*?)\s*$/;
const RE_TOT_COOP = /^\s*TOTALE COOPERATIVA (.*?)\s*$/;
const RE_DASH_GROUPS = /^-+( +-+)+\s*$/;
const RE_DASH_LONG = /^-{50,}\s*$/;
const RE_DASH_ANY = /^\s*-+\s*$/;
const RE_RIGA_DIST = /^(\d{2})\/(\d{2})\/(\d{4}) (\S+)\s/;
const RE_RIGA_MAG = /^(\d{2})\/(\d{2})\/(\d{4})\s/;
const RE_RIGA_SANZ = /^(\d{2})\/(\d{2})\/(\d{2}) /;
const RE_PER = /^\s*(Per Consegne|Per Ritiri)\s+(-?[\d.]+,\d+)\s*$/;
/**
 * Riepilogo della società o del magazzino. Dai mandati di novembre 2026 GLS scrive «Totale» al posto di «Totale Imponibile»
 * (stessa riga, stesso valore: sanzioni con il segno della sezione): si legge come lo stesso campo.
 */
const RE_RIEPILOGO = /^\s*(Totale Sanzioni|Totale Imponibile|Imponibile Handling|Totale)\s+(-?[\d.]+,\d+)\s*$/;
const RE_NUMERICA = /^[\s\d.,-]+$/;
const RE_NUM = /^-?\d{1,3}(\.\d{3})+(,\d+)?$|^-?\d+(,\d+)?$/;

/** Numero in formato italiano: «1.067» = 1067, «9.194,8» = 9194,8. Un valore scritto in un altro modo è un errore, non uno zero. */
export function numIt(tok: string): number {
  const t = tok.trim();
  if (!RE_NUM.test(t)) throw new Error(`numero non valido: «${t}»`);
  return Number(t.replace(/\./g, "").replace(",", "."));
}
/** Vero se il testo del numero ha i decimali (serve ai controlli: interi uguali, decimali con tolleranza). */
const haDecimali = (tok: string) => tok.includes(",");

/**
 * I file nascono in Windows-1252; qualcuno è stato risalvato in UTF-8. Si prova UTF-8 (senza il BOM) e, se non è valido,
 * Windows-1252. I caratteri non si correggono.
 */
export function decodificaMandato(bytes: Uint8Array): { testo: string; codifica: "utf-8" | "cp1252" } {
  const b = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes;
  try { return { testo: new TextDecoder("utf-8", { fatal: true }).decode(b), codifica: "utf-8" }; }
  catch { return { testo: new TextDecoder("windows-1252").decode(b), codifica: "cp1252" }; }
}

export type Numeri<K extends string> = Record<K, number>;
export type RigaDist = { data: string; societa_cod: number; pda: number; descrizione: string; tipo_tariffa: string; riga_file: number } & Numeri<ColDist>;
export type BloccoMandato = { societa_cod: number; pda: number; descrizione: string; riga_file: number; n_righe: number; totale: Numeri<ColDist> | null; per_consegne: number | null; per_ritiri: number | null };
export type RiepilogoSocieta = { per_consegne?: number; per_ritiri?: number; totale_sanzioni?: number; totale_imponibile?: number };
export type SocietaMandato = { cod: number; nome: string; totale: Numeri<ColDist> | null; riepilogo: RiepilogoSocieta };
export type SanzioneMandato = { societa_cod: number; data: string; causale: string; quantita: number; unitario: number; totale: number; note: string; riga_file: number };
export type RigaMag = { data: string; riga_file: number } & Numeri<ColMag>;
export type MagazzinoMandato = {
  cooperativa_cod: number | null; cooperativa: string | null; contratto: string | null; righe: RigaMag[];
  n_giorni: number | null; totale: Partial<Numeri<ColMag>> | null; totale_cooperativa: Partial<Numeri<ColMag>> | null;
  riepilogo: { imponibile_handling?: number; totale_sanzioni?: number; totale_imponibile?: number };
};
export type Mandato = {
  stato: string | null; filiale: string | null; periodo_dal: string | null; periodo_al: string | null;
  societa: SocietaMandato[]; blocchi: BloccoMandato[]; righe: RigaDist[]; sanzioni: SanzioneMandato[]; magazzino: MagazzinoMandato;
  /** righe non riconosciute e simili: un file con avvisi non entra */
  avvisi: string[];
  /** colonne con i decimali nel file (per i controlli) */
  decimali: Set<string>;
};

type Span = [number, number];
const gruppiTrattini = (riga: string): Span[] => [...riga.matchAll(/-+/g)].map((m) => [m.index!, m.index! + m[0].length]);
const campiIntestazione = (h1: string, h2: string, sp: Span[]) => sp.map(([a, b]) => [h1.slice(a, b).trim(), h2.slice(a, b).trim()] as [string, string]);
const uguali = (a: [string, string][], b: [string, string][]) => a.length === b.length && a.every((x, i) => x[0] === b[i][0] && x[1] === b[i][1]);

/** 43 gruppi di trattini per 44 colonne: il gruppo 24 (18 trattini) copre «Stop Shop» e «Stop SDS» e va diviso in due. */
function spansDistribuzione(trattini: string, h1: string, h2: string, dove: string): Span[] {
  let sp = gruppiTrattini(trattini);
  if (sp.length !== 43) throw new Error(`${dove}: ${sp.length} gruppi di trattini invece di 43`);
  const [a, b] = sp[23];
  if (b - a !== 18) throw new Error(`${dove}: il gruppo 24 non è largo 18`);
  sp = [...sp.slice(0, 23), [a, a + 9], [a + 10, b], ...sp.slice(24)];
  const got = campiIntestazione(h1, h2, sp);
  if (!uguali(got, HDR_DIST)) {
    const diff = got.map((g, i) => ({ i, g, e: HDR_DIST[i] })).filter((x) => !x.e || x.g[0] !== x.e[0] || x.g[1] !== x.e[1]).slice(0, 3).map((x) => `colonna ${x.i}: «${x.g.join(" ")}» invece di «${x.e?.join(" ")}»`);
    throw new Error(`${dove}: intestazione della distribuzione diversa da quella attesa (${diff.join("; ")})`);
  }
  return sp;
}
function spansMagazzino(trattini: string, h1: string, h2: string, dove: string): Span[] {
  const sp = gruppiTrattini(trattini);
  if (!uguali(campiIntestazione(h1, h2, sp), HDR_MAG)) throw new Error(`${dove}: intestazione del magazzino diversa da quella attesa`);
  return sp;
}
/** Legge una riga colonna per colonna (nelle righe totale alcune celle sono vuote: null). */
function perPosizione<K extends string>(riga: string, spans: Span[], nomi: readonly K[], decimali?: Set<string>): Record<K, number | null> {
  const out = {} as Record<K, number | null>;
  nomi.forEach((nome, i) => {
    const t = riga.slice(spans[i][0], spans[i][1]).trim();
    out[nome] = t ? numIt(t) : null;
    if (t && decimali && haDecimali(t)) decimali.add(nome);
  });
  return out;
}
const iso = (a: number, m: number, g: number) => `${a}-${String(m).padStart(2, "0")}-${String(g).padStart(2, "0")}`;

/** Legge il testo di un mandato. `nome` serve solo ai messaggi d'errore («<nome> riga N»). Lancia se il tracciato non è quello atteso. */
export function leggiMandato(testo: string, nome = "mandato"): Mandato {
  const righe = testo.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").map((r) => r.replace(/\x0c/g, ""));
  const o: Mandato = {
    stato: null, filiale: null, periodo_dal: null, periodo_al: null, societa: [], blocchi: [], righe: [], sanzioni: [],
    magazzino: { cooperativa_cod: null, cooperativa: null, contratto: null, righe: [], n_giorni: null, totale: null, totale_cooperativa: null, riepilogo: {} },
    avvisi: [], decimali: new Set(),
  };
  let sez: string | null = null, soc: SocietaMandato | null = null, blocco: BloccoMandato | null = null;
  let tabella: "DIST" | "MAG" | "SANZ" | null = null;
  let attesa: "BLOCCO" | "SOCIETA" | "MAG" | "COOP" | "SANZ" | null = null;
  let contesto: "SOCIETA" | "COOP" | null = null;
  let spDist: Span[] | null = null, spMag: Span[] | null = null;

  for (let i = 0; i < righe.length; i++) {
    const l = righe[i], s = l.trim(), dove = `${nome} riga ${i + 1}`;
    if (!s) continue;
    let m: RegExpExecArray | null;
    if ((m = RE_TITOLO.exec(l))) {
      sez = m[1];
      if (o.stato && o.stato !== m[2]) o.avvisi.push(`${dove}: stato diverso ${m[2]}`);
      o.stato = o.stato ?? m[2];
      blocco = null; tabella = null; attesa = null; contesto = null;
      continue;
    }
    if ((m = RE_PERIODO.exec(l))) {
      const dal = iso(+m[3], +m[2], +m[1]), al = iso(+m[6], +m[5], +m[4]);
      if (o.periodo_dal && (o.periodo_dal !== dal || o.periodo_al !== al)) throw new Error(`${dove}: periodo diverso dal resto del file`);
      o.periodo_dal = dal; o.periodo_al = al;
      continue;
    }
    if ((m = RE_FILIALE.exec(l))) { o.filiale = m[1]; continue; }
    if ((m = RE_SOCIETA.exec(l))) {
      const cod = +m[1];
      if (!soc || soc.cod !== cod) { soc = { cod, nome: m[2], totale: null, riepilogo: {} }; o.societa.push(soc); }
      continue;
    }
    if ((m = RE_COOP.exec(l))) { o.magazzino.cooperativa_cod = +m[1]; o.magazzino.cooperativa = m[2]; continue; }
    if ((m = RE_CONTRATTO.exec(l))) { o.magazzino.contratto = m[1]; continue; }
    if (sez === "DISTRIBUZIONE" && (m = RE_AUTISTA.exec(l))) {
      if (!soc) throw new Error(`${dove}: «Autista» prima della società`);
      blocco = { societa_cod: soc.cod, pda: +m[1], descrizione: m[2], riga_file: i + 1, n_righe: 0, totale: null, per_consegne: null, per_ritiri: null };
      o.blocchi.push(blocco);
      tabella = null; attesa = null; contesto = null;
      continue;
    }
    if ((m = RE_TOT_SOC.exec(l))) {
      if (!soc || m[1] !== soc.nome) throw new Error(`${dove}: TOTALE SOCIETA' di ${m[1]} ma la società corrente è ${soc?.nome ?? "nessuna"}`);
      contesto = "SOCIETA"; blocco = null;
      continue;
    }
    if (RE_TOT_COOP.test(l)) { contesto = "COOP"; continue; }

    // intestazione: la riga dopo è di trattini a gruppi; la riga prima è la riga 1 dell'intestazione
    if (i + 1 < righe.length && RE_DASH_GROUPS.test(righe[i + 1])) {
      const h1 = righe[i - 1] ?? "", tr = righe[i + 1];
      if (l.includes("Tariffa")) { spDist = spansDistribuzione(tr, h1, l, dove); tabella = "DIST"; attesa = contesto === "SOCIETA" ? "SOCIETA" : null; }
      else if (l.includes("Partenze")) { spMag = spansMagazzino(tr, h1, l, dove); tabella = "MAG"; }
      else if (l.includes("Causale")) tabella = "SANZ";
      else throw new Error(`${dove}: intestazione sconosciuta: «${s.slice(0, 80)}»`);
      i++;
      continue;
    }
    if (RE_DASH_ANY.test(l)) {
      if (RE_DASH_LONG.test(l)) attesa = tabella === "DIST" ? "BLOCCO" : tabella === "MAG" ? (contesto === "COOP" ? "COOP" : "MAG") : null;
      else if (tabella === "SANZ") attesa = "SANZ";
      continue;
    }

    if (tabella === "DIST" && (m = RE_RIGA_DIST.exec(l))) {
      if (!soc || !blocco || !spDist) throw new Error(`${dove}: riga giornaliera fuori da un blocco`);
      const tok = s.split(/\s+/);
      if (tok.length !== 44) throw new Error(`${dove}: ${tok.length} campi invece di 44`);
      if (tok[1] !== "Servizio" && tok[1] !== "Giornata") o.avvisi.push(`${dove}: tipo tariffa nuovo «${tok[1]}»`);
      const r = { data: iso(+m[3], +m[2], +m[1]), societa_cod: soc.cod, pda: blocco.pda, descrizione: blocco.descrizione, tipo_tariffa: tok[1], riga_file: i + 1 } as RigaDist;
      NUM_DIST.forEach((k, j) => { r[k] = numIt(tok[j + 2]); if (haDecimali(tok[j + 2])) o.decimali.add(k); });
      // controllo C0: la lettura per posizione dà gli stessi valori della lettura per campi
      const pos = perPosizione(l, spDist.slice(2), NUM_DIST);
      if (NUM_DIST.some((k) => pos[k] !== r[k])) throw new Error(`${dove}: lettura per posizione diversa dalla lettura per campi`);
      o.righe.push(r); blocco.n_righe++;
      continue;
    }
    if (tabella === "MAG" && (m = RE_RIGA_MAG.exec(l))) {
      const tok = s.split(/\s+/);
      if (tok.length !== 30) throw new Error(`${dove}: magazzino ${tok.length} campi invece di 30`);
      const r = { data: iso(+m[3], +m[2], +m[1]), riga_file: i + 1 } as RigaMag;
      NUM_MAG.forEach((k, j) => { r[k] = numIt(tok[j + 1]); if (haDecimali(tok[j + 1])) o.decimali.add(`mag.${k}`); });
      o.magazzino.righe.push(r);
      continue;
    }
    if (tabella === "SANZ" && (m = RE_RIGA_SANZ.exec(l))) {
      if (!soc) throw new Error(`${dove}: sanzione prima della società`);
      // colonne fisse: Data 0–8, Causale 9–39, Quantità 40–49, Unitario 50–60, Totale 61–71, Note da 72 (tagliata a 50 nel file)
      o.sanzioni.push({ societa_cod: soc.cod, data: iso(2000 + +m[3], +m[2], +m[1]), causale: l.slice(9, 39).trim(), quantita: numIt(l.slice(40, 49)), unitario: numIt(l.slice(50, 60)), totale: numIt(l.slice(61, 71)), note: l.slice(72).trim(), riga_file: i + 1 });
      continue;
    }
    if ((m = RE_PER.exec(l))) {
      const chiave = m[1] === "Per Consegne" ? "per_consegne" : "per_ritiri";
      if (blocco) blocco[chiave] = numIt(m[2]);
      else if (soc) soc.riepilogo[chiave] = numIt(m[2]);
      continue;
    }
    if ((m = RE_RIEPILOGO.exec(l))) {
      const chiave = m[1] === "Totale Sanzioni" ? "totale_sanzioni" : m[1] === "Imponibile Handling" ? "imponibile_handling" : "totale_imponibile";
      if (sez === "MAGAZZINO") o.magazzino.riepilogo[chiave] = numIt(m[2]);
      else if (soc && chiave !== "imponibile_handling") soc.riepilogo[chiave] = numIt(m[2]);
      else o.avvisi.push(`${dove}: riepilogo fuori posto: «${s.slice(0, 90)}»`);
      continue;
    }
    // righe totale (solo numeri), lette per posizione
    if (attesa && RE_NUMERICA.test(l)) {
      if (attesa === "BLOCCO" || attesa === "SOCIETA") {
        const tot = perPosizione(l, spDist!.slice(2), NUM_DIST, o.decimali);
        if (Object.values(tot).some((v) => v === null)) throw new Error(`${dove}: riga totale con celle vuote`);
        if (attesa === "SOCIETA") soc!.totale = tot as Numeri<ColDist>;
        else if (blocco) blocco.totale = tot as Numeri<ColDist>;
      } else if (attesa === "MAG" || attesa === "COOP") {
        const tot = perPosizione(l, spMag!, COLS_MAG);
        const { data: nGiorni, ...resto } = tot;
        const pulito = Object.fromEntries(Object.entries(resto).filter(([, v]) => v !== null)) as Partial<Numeri<ColMag>>;
        if (attesa === "MAG") o.magazzino.totale = pulito; else o.magazzino.totale_cooperativa = pulito;
        o.magazzino.n_giorni = nGiorni;
      }
      attesa = null;
      continue;
    }
    // prima riga dell'intestazione (quella dopo è la riga 2, poi i trattini) e «Importo» sopra le sanzioni
    if (s === "Importo" || (i + 2 < righe.length && RE_DASH_GROUPS.test(righe[i + 2]))) continue;
    o.avvisi.push(`${dove}: riga non riconosciuta: «${s.slice(0, 90)}»`);
  }
  return o;
}

export type EsitoControlli = { ok: boolean; /** un testo per ogni controllo fallito (C1…C8), con il codice davanti */ errori: string[] };

/**
 * I controlli della sezione 8, tutti bloccanti. Interi: uguali. Decimali: GLS calcola i totali sui valori non arrotondati,
 * quindi si accettano 0,05 per ogni riga sommata (magazzino di marzo: 774.471,3 sommando contro 774.471,1 nel totale).
 */
export function controlliMandato(o: Mandato): EsitoControlli {
  const e: string[] = [];
  const uguale = (somma: number, totale: number, n: number, decimale: boolean) => (decimale ? Math.abs(somma - totale) <= 0.05 * Math.max(n, 1) + 1e-9 : Math.round(somma) === totale && Math.abs(somma - Math.round(somma)) < 1e-9);
  if (!o.periodo_dal || !o.periodo_al) e.push("C0: nel file manca la riga «Periodo dal … al …»");
  if (!o.righe.length) e.push("C0: nel file non c'è nessuna riga giornaliera di distribuzione");
  // C1: per ogni blocco la somma delle righe giornaliere è la riga totale del blocco
  let pos = 0, c1 = 0;
  for (const b of o.blocchi) {
    const rr = o.righe.slice(pos, pos + b.n_righe); pos += b.n_righe;
    if (!b.totale) { if (c1++ < 3) e.push(`C1: il blocco del PDA ${b.pda} (riga ${b.riga_file}) non ha la riga totale`); continue; }
    const k = NUM_DIST.find((c) => !uguale(rr.reduce((s, r) => s + r[c], 0), b.totale![c], rr.length, o.decimali.has(c)));
    if (k && c1++ < 3) e.push(`C1: nel blocco del PDA ${b.pda} (riga ${b.riga_file}) la somma di ${k} non è il totale del blocco`);
  }
  if (c1 > 3) e.push(`C1: altri ${c1 - 3} blocchi non tornano con il loro totale`);
  // C2: per ogni società la somma delle sue righe è il TOTALE SOCIETA'
  for (const s of o.societa) {
    const rr = o.righe.filter((r) => r.societa_cod === s.cod);
    if (!s.totale) { e.push(`C2: la società ${s.cod} non ha la riga TOTALE SOCIETA'`); continue; }
    const k = NUM_DIST.find((c) => !uguale(rr.reduce((x, r) => x + r[c], 0), s.totale![c], rr.length, o.decimali.has(c)));
    if (k) e.push(`C2: nella società ${s.cod} la somma di ${k} non è il TOTALE SOCIETA'`);
  }
  // C3: affidate = fatte + non fatte + shop + SDS, riga per riga
  const c3 = o.righe.filter((r) => r.cons_affid !== r.cons_fatte + r.cons_non_fatte + r.cons_shop + r.cons_sds);
  if (c3.length) e.push(`C3: in ${c3.length} righe le consegne affidate non sono fatte + non fatte + shop + SDS (la prima è la riga ${c3[0].riga_file})`);
  // C4: nessun doppione (giorno, società, PDA)
  const visti = new Set<string>(); let c4 = 0;
  for (const r of o.righe) { const k = `${r.data}|${r.societa_cod}|${r.pda}`; if (visti.has(k)) c4++; visti.add(k); }
  if (c4) e.push(`C4: ${c4} righe doppie per giorno, società e PDA`);
  // C5: tutte le date dentro il periodo
  if (o.periodo_dal && o.periodo_al) {
    const fuori = [...o.righe, ...o.magazzino.righe].filter((r) => r.data < o.periodo_dal! || r.data > o.periodo_al!);
    if (fuori.length) e.push(`C5: ${fuori.length} righe con una data fuori dal periodo del file (la prima è la riga ${fuori[0].riga_file})`);
  }
  // C6: la somma delle sanzioni è il «Totale Sanzioni» della società
  for (const s of o.societa) {
    const somma = Math.round(o.sanzioni.filter((x) => x.societa_cod === s.cod).reduce((a, x) => a + x.totale, 0) * 100) / 100;
    if (Math.abs(somma - (s.riepilogo.totale_sanzioni ?? 0)) > 0.005) e.push(`C6: nella società ${s.cod} le sanzioni sommate fanno ${somma} ma il «Totale Sanzioni» è ${s.riepilogo.totale_sanzioni ?? "assente"}`);
  }
  // C7: magazzino, giorni e somme uguali alla riga totale
  const mg = o.magazzino;
  if (mg.righe.length) {
    if (mg.n_giorni !== mg.righe.length) e.push(`C7: il magazzino ha ${mg.righe.length} righe ma il totale dice ${mg.n_giorni ?? "niente"} giorni`);
    if (!mg.totale) e.push("C7: il magazzino non ha la riga totale");
    else {
      const k = NUM_MAG.find((c) => mg.totale![c] !== undefined && !uguale(mg.righe.reduce((s, r) => s + r[c], 0), mg.totale![c]!, mg.righe.length, o.decimali.has(`mag.${c}`)));
      if (k) e.push(`C7: nel magazzino la somma di ${k} non è il totale`);
    }
  }
  // C8: nessuna riga non riconosciuta
  if (o.avvisi.length) e.push(`C8: ${o.avvisi.length} righe non riconosciute (${o.avvisi.slice(0, 2).join("; ")})`);
  return { ok: e.length === 0, errori: e };
}

/** I numeri di sintesi di un mandato: gli stessi della tabella «valori di controllo» della specifica (sezione 9). */
export function valoriControllo(o: Mandato) {
  const somma = (k: ColDist) => Math.round(o.righe.reduce((s, r) => s + r[k], 0) * 10) / 10;
  return {
    dal: o.periodo_dal, al: o.periodo_al, societa: o.societa.map((s) => s.cod).join("+"), blocchi: o.blocchi.length, righe: o.righe.length,
    righe_attive: o.righe.filter((r) => NUM_DIST.some((k) => r[k] !== 0)).length, giorni: new Set(o.righe.map((r) => r.data)).size,
    cons_affid: somma("cons_affid"), cons_fatte: somma("cons_fatte"), cons_non_fatte: somma("cons_non_fatte"), cons_shop: somma("cons_shop"),
    cons_kg_aff: somma("cons_kg_aff"), cons_col_aff: somma("cons_col_aff"), rit_fatti: somma("rit_fatti"), rit_non_fatti: somma("rit_non_fatti"), rit_shop: somma("rit_shop"),
    rit_sped_tot: somma("rit_sped_tot"), totale_servizi: somma("totale_servizi"), gg: somma("gg"),
    n_sanzioni: o.sanzioni.length, tot_sanzioni: Math.round(o.sanzioni.reduce((s, x) => s + x.totale, 0) * 100) / 100,
    mag_giorni: o.magazzino.righe.length, mag_part_sped: o.magazzino.righe.reduce((s, r) => s + r.part_sped, 0), mag_arr_sped: o.magazzino.righe.reduce((s, r) => s + r.arr_sped, 0),
  };
}

/**
 * Quale versione vale per un giorno (sezione 10.3). `giaCaricati`: per ogni giorno già nel database, il `periodo_al` del file
 * da cui viene. Un giorno già caricato da un file il cui periodo **finisce più tardi** non si tocca; tutti gli altri si sostituiscono
 * per intero (a parità di periodo vince l'ultimo caricamento).
 */
export function giorniDaScrivere(giorniFile: string[], periodoAl: string, giaCaricati: Map<string, string>) {
  const nuovi: string[] = [], sostituiti: string[] = [], saltati: string[] = [];
  for (const g of [...new Set(giorniFile)].sort()) {
    const prima = giaCaricati.get(g);
    if (prima === undefined) nuovi.push(g);
    else if (prima > periodoAl) saltati.push(g);
    else sostituiti.push(g);
  }
  return { nuovi, sostituiti, saltati };
}
