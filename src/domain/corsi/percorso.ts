/**
 * Percorso a fermate («Il giro sicuro», titolare 17/12/2026, docs/corsi/PROMPT_corso_sicurezza_hse.md).
 * Ogni fermata ha quattro mosse: indovina, guarda, tocca, porta via. Lungo il giro niente voto: le domande che contano
 * sono solo alla fine (verifica), poi la firma delle Golden Rule e i ripassi a distanza. Puro: niente rete né database.
 */

export type Versione = "amazon" | "gls";

/** Stima un numero prima di vederlo. Non dà voto: serve a far restare il numero. */
export type IndovinaNumero = { tipo: "numero"; domanda: string; min: number; max: number; passo: number; unita: string; vero: number; rivela: string };
/** Due strade, una risposta. Non dà voto. */
export type IndovinaBivio = { tipo: "bivio"; domanda: string; a: string; b: string; giusta: "a" | "b"; rivela: string };
export type Indovina = IndovinaNumero | IndovinaBivio;

export type Tono = "male" | "bene" | "neutro";
export type NumeroGrande = { valore: string; etichetta: string; nota?: string; tono?: Tono };
/** Dati del sito, letti al momento e mostrati solo a chi può vederli. */
export type DatoSito = "infortuni" | "nuovi" | "dvic";
export type Figura =
  | { tipo: "numeri"; titolo?: string; numeri: NumeroGrande[] }
  | { tipo: "barre"; titolo: string; unita?: string; barre: { nome: string; valore: number; evidenzia?: boolean; nota?: string }[]; nota?: string }
  /** due quote dello stesso fenomeno a confronto (es. 36% degli eventi, 56% dei giorni) */
  | { tipo: "quote"; titolo: string; quote: { nome: string; pct: number; nota: string }[]; nota?: string }
  | { tipo: "passi"; titolo: string; passi: { titolo: string; testo: string }[] }
  | { tipo: "sito"; dato: DatoSito };

/** Un pericolo dentro una scena: centro e raggio in centesimi della scena (0–100). */
export type Pericolo = { id: string; x: number; y: number; r: number; titolo: string; perche: string };
export type TrovaPericolo = { tipo: "scena"; scena: string; consegna: string; pericoli: Pericolo[] };
export type Storia = { tipo: "storia"; situazione: string; scelte: { testo: string; esito: string; sicura: boolean }[]; morale: string };
export type Tocca = TrovaPericolo | Storia;

export type Parti = { apertura: string; indovina?: Indovina; guarda: Figura[]; testo: string; tocca?: Tocca; portaVia: string };
export type Fermata = Parti & {
  slug: string; titolo: string; breve: string; minuti: number;
  /** Golden Rule che si prendono a questa fermata */
  carte?: string[];
  /** fermata pensata per chi coordina (si vede comunque: lo dice il titolo) */
  coordina?: boolean;
  /** cosa cambia nella versione GLS */
  gls?: Partial<Parti>;
};

/** Una regola della carta: cosa fare e cosa non fare. */
export type RegolaCarta = { titolo: string; sotto?: string; si: string[]; no: string[]; allarme?: string };
export type GoldenRule = { id: string; titolo: string; rev: string; frase: string; motto: string[]; regole: RegolaCarta[] };

/** Domanda della verifica finale. `fermata` = dove si rilegge se la si sbaglia. */
export type Domanda = { id: string; fermata: string; domanda: string; opzioni: string[]; giusta: number; perche: string; solo?: Versione };
export type DomandaVista = { id: string; domanda: string; opzioni: string[] };
export type EsitoDomanda = { id: string; ok: boolean; giusta: number; perche: string; fermata: string };

export type Percorso = { id: string; titolo: string; descrizione: string; fermate: Fermata[]; carte: GoldenRule[]; domande: Domanda[] };

export const DOMANDE_VERIFICA = 12;
export const SOGLIA_VERIFICA = 10;
export const DOMANDE_RIPASSO = 3;
/** Giorni dopo la verifica superata in cui arriva un ripasso. */
export const RIPASSI = [2, 7, 30] as const;

/** La fermata nella versione chiesta: le parti scritte per GLS prendono il posto di quelle di Amazon. */
export function fermataPer(f: Fermata, v: Versione): Fermata {
  return v === "gls" && f.gls ? { ...f, ...f.gls } : f;
}

export type StatoFermata = "fatta" | "aperta" | "chiusa";
/** Il giro si fa in ordine: fatte quelle consegnate, aperta la prima da fare, chiuse le altre. */
export function statoFermate(fermate: { slug: string }[], fatte: Set<string>): StatoFermata[] {
  let aperta = false;
  return fermate.map((f) => {
    if (fatte.has(f.slug)) return "fatta";
    if (!aperta) { aperta = true; return "aperta"; }
    return "chiusa";
  });
}
export const giroFinito = (fermate: { slug: string }[], fatte: Set<string>) => fermate.every((f) => fatte.has(f.slug));

/** Numeri a caso ripetibili: lo stesso seme dà la stessa scelta (così il server corregge le domande che ha mandato). */
function caso(seme: number) {
  let a = (seme | 0) + 0x6d2b79f5;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function semeDi(testo: string): number { let h = 2166136261; for (let i = 0; i < testo.length; i++) { h ^= testo.charCodeAt(i); h = Math.imul(h, 16777619); } return h | 0; }
function mescola<T>(x: T[], r: () => number): T[] { const a = [...x]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/**
 * Le domande di un tentativo: prima una per fermata (così la verifica copre tutto il giro), poi le altre a caso.
 * Seme diverso = domande diverse; le domande di un'altra versione restano fuori.
 */
export function pesca(banca: Domanda[], v: Versione, seme: number, quante: number): Domanda[] {
  const r = caso(seme);
  const buone = mescola(banca.filter((d) => !d.solo || d.solo === v), r);
  const prese: Domanda[] = [], viste = new Set<string>();
  for (const d of buone) if (!viste.has(d.fermata) && prese.length < quante) { viste.add(d.fermata); prese.push(d); }
  for (const d of buone) if (prese.length < quante && !prese.includes(d)) prese.push(d);
  return mescola(prese, r);
}
export const vistaDomanda = (d: Domanda): DomandaVista => ({ id: d.id, domanda: d.domanda, opzioni: d.opzioni });

/** Corregge un invio: `risposte` = id della domanda → opzione scelta. */
export function correggi(domande: Domanda[], risposte: Record<string, number | null | undefined>, soglia: number): { esiti: EsitoDomanda[]; giuste: number; superata: boolean } {
  const esiti = domande.map((d) => ({ id: d.id, ok: risposte[d.id] === d.giusta, giusta: d.giusta, perche: d.perche, fermata: d.fermata }));
  const giuste = esiti.filter((e) => e.ok).length;
  return { esiti, giuste, superata: giuste >= soglia };
}

const GIORNO = 86_400_000;
/**
 * I ripassi arrivati a scadenza (0, 1, 2 = dopo 2, 7 e 30 giorni dalla verifica) e non ancora avvisati.
 * Se uno è stato saltato e nel frattempo è scaduto anche quello dopo, si avvisa solo l'ultimo: niente raffica.
 */
export function ripassoDaAvvisare(superataIl: Date, ora: Date, avvisati: Set<number>): number | null {
  const giorni = (ora.getTime() - superataIl.getTime()) / GIORNO;
  let ultimo: number | null = null;
  RIPASSI.forEach((g, i) => { if (giorni >= g) ultimo = i; });
  return ultimo !== null && !avvisati.has(ultimo) ? ultimo : null;
}

/** Chiavi dell'avanzamento (tabella CorsoProgresso, colonna `lezione`). Quelle con «_» non sono fermate. */
export const chiave = {
  fermata: (id: string, slug: string) => `${id}/${slug}`,
  verifica: (id: string) => `${id}/_verifica`,
  firma: (id: string, carta: string) => `${id}/_firma-${carta}`,
  ripasso: (id: string, n: number) => `${id}/_ripasso-${n}`,
};

/** A che punto è una persona con il giro. `ripassi`: avvisato (la riga c'è) e fatto (`fattoIl`). */
export type StatoGiro = {
  fatte: Set<string>;
  verifica: { tentativi: number; superataIl: string | null };
  firme: Map<string, string>;
  ripassi: Map<number, { fattoIl: string | null }>;
};

/** Lo stato del giro dalle righe dell'avanzamento (chiavi in `chiave`): quelle degli altri corsi si saltano. */
export function giroDaRighe(id: string, righe: { lezione: string; tentativi: number; superataIl: string | null }[]): StatoGiro {
  const s: StatoGiro = { fatte: new Set(), verifica: { tentativi: 0, superataIl: null }, firme: new Map(), ripassi: new Map() };
  for (const { lezione, tentativi, superataIl: il } of righe) {
    if (!lezione.startsWith(`${id}/`)) continue;
    const k = lezione.slice(id.length + 1);
    if (k === "_verifica") s.verifica = { tentativi, superataIl: il };
    else if (k.startsWith("_firma-")) { if (il) s.firme.set(k.slice(7), il); }
    else if (k.startsWith("_ripasso-")) s.ripassi.set(Number(k.slice(9)), { fattoIl: il });
    else if (il) s.fatte.add(k);
  }
  return s;
}

/** Quanto manca: frase corta per la mappa. */
export function fraseGiro(n: number, fatte: number, verifica: boolean, firme: number, carte: number): string {
  if (fatte < n) return fatte === 0 ? `${n} fermate, pochi minuti l'una. Si parte.` : `${fatte} fermate su ${n}: ne mancano ${n - fatte}.`;
  if (!verifica) return "Giro finito: manca la verifica.";
  if (firme < carte) return `Verifica superata: mancano ${carte - firme} firme sulle Golden Rule.`;
  return "Giro completo: fermate, verifica e firme.";
}
