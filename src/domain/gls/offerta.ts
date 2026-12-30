/**
 * Legge i numeri dell'offerta dal file Excel della tariffa GLS (docs/gls/PROMPT_tariffa.md, seconda parte). Pure: riceve i fogli
 * già aperti. Il sito **non rifà i conti dell'Excel**: prende i valori delle righe con quel nome, così pagina e file dicono la
 * stessa cosa. Una riga che manca non si indovina: il file si tiene, ma i numeri in pagina restano quelli di prima.
 * Nel codice ci sono solo i nomi delle righe, mai le cifre.
 */
import type { PersoneSim } from "./simulatorePersone";

export type Cella = string | number | boolean | null;
export type Fogli = Record<string, Cella[][]>;
/** I fogli che servono: se ci sono i primi due, il file è un'offerta. */
export const FOGLI = ["OFFERTA", "BREAK EVEN", "CONFRONTO ENGINEER", "QUANTO PAGA GLS OGGI", "PIANO 2027", "RIEPILOGO"] as const;
export const eOfferta = (nomi: readonly string[]) => nomi.includes("OFFERTA") && nomi.includes("BREAK EVEN");

export type RigaMesi = { mese: string; fatturato: number; rotte: number; affidate: number; perRotta: number; perSpedizione: number };
export type Rischio = { nome: string; aRotta: number; aSpedizione: number; spiega: string };
/** Sei valori, uno per fase del piano (quattro mesi l'una). */
export type PerFase = number[];
export type Offerta = {
  versione: 1; esodo: string; fasi: string[]; periodi: string[];
  volumi: { giorno: PerFase; mese: PerFase; perRotta: PerFase; rotte: PerFase; autisti: PerFase; mezzi: PerFase; partTime: PerFase };
  costo: { personale: PerFase; mezzi: PerFase; altri: PerFase; esodo: PerFase; consuntivo: PerFase; totale: PerFase };
  prezzo: { spedizione: PerFase; rotta: PerFase; unicoSpedizione: number; unicoRotta: number; incasso24: number };
  minimo: { spedizioni: PerFase; rotte: PerFase };
  pareggio: { fissi: PerFase; capacita: PerFase; inPiu: PerFase; spedizioni: PerFase; rotte: PerFase; calo: PerFase };
  engineer: { scritto: PerFase; scrittoMedia: number; senzaEsodo: PerFase; senzaEsodoMedia: number; noi: PerFase; noiMedia: number };
  oggi: { mesi: RigaMesi[]; perRotta: number; perSpedizione: number };
  quarter: { dipendenti: PerFase; partTime: PerFase; mog: PerFase; mezzi: PerFase; altri: PerFase; spesa: PerFase; incasso: PerFase; resta: PerFase; resta24: number };
  /** dodici valori, da gennaio a dicembre 2027 */
  anno: { affidate: number[]; martedi: number[]; massima: number[]; mezzi: number[]; fissi: number[]; partTime: number[]; mog: number[]; spesa: number[]; incasso: number[]; resta: number[] };
  rischi: Rischio[];
  /** il foglio SIMULATORE; manca nei file letti prima del 30/12/2026 o senza i fogli interni */
  persone?: PersoneSim | null;
  testi: { contratto: string[]; pareggio: string[]; engineer: string[]; oggi: string[]; breve: string[] };
};

const piano = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim();
const numero = (x: Cella | undefined): x is number => typeof x === "number" && Number.isFinite(x);

export function leggiOfferta(f: Fogli): { offerta: Offerta } | { manca: string[] } {
  const manca: string[] = [];
  /** `nome` intero, oppure solo l'inizio se finisce con «*»; vale la prima riga del foglio (o della parte data). */
  const cerca = (righe: Cella[][], nome: string) => { const n = nome.toLowerCase(), i = n.endsWith("*") ? n.slice(0, -1) : null; return righe.find((r) => { const a = piano(r[0]).toLowerCase(); return i === null ? a === n : a.startsWith(i); }); };
  const no = (foglio: string, nome: string) => { manca.push(`«${nome.replace(/\*$/, "")}» nel foglio ${foglio}`); };
  const valori = (foglio: string, nome: string, quanti = 6, righe = f[foglio] ?? []): number[] => {
    const v = (cerca(righe, nome) ?? []).slice(1, 1 + quanti);
    if (v.length === quanti && v.every(numero)) return v as number[];
    no(foglio, nome); return Array(quanti).fill(0);
  };
  const uno = (foglio: string, nome: string, colonna = 7): number => { const x = cerca(f[foglio] ?? [], nome)?.[colonna]; if (numero(x)) return x; no(foglio, nome); return 0; };
  /** Le righe di una parte numerata («5 — Il 2027 mese per mese»), fino alla parte dopo. */
  const parte = (foglio: string, titolo: RegExp): Cella[][] => {
    const m = f[foglio] ?? [], da = m.findIndex((r) => /^\d+ — /.test(piano(r[0])) && titolo.test(piano(r[0])));
    if (da < 0) return [];
    const a = m.findIndex((r, i) => i > da && /^\d+ — /.test(piano(r[0])));
    return m.slice(da + 1, a < 0 ? undefined : a);
  };
  const frasi = (foglio: string, titolo: RegExp) => parte(foglio, titolo).map((r) => piano(r[0])).filter((t) => /^\d+\. /.test(t)).map((t) => t.replace(/^\d+\. /, ""));

  const testa = cerca(f.OFFERTA ?? [], "Fase del piano di uscite"), fasi = (testa ?? []).slice(1, 7).map(piano);
  if (fasi.length !== 6 || fasi.some((x) => !x)) no("OFFERTA", "Fase del piano di uscite");
  const O = "OFFERTA", B = "BREAK EVEN", C = "CONFRONTO ENGINEER", G = "QUANTO PAGA GLS OGGI", P = "PIANO 2027", R = "RIEPILOGO";
  const quando = (f[P] ?? []).find((r) => /^Q1 /.test(piano(r[1]))), anno = parte(P, /2027 mese per mese/i), mesi = (nome: string) => valori(P, nome, 12, anno);
  const oggi = parte(G, /mese per mese/i).filter((r) => piano(r[0]) !== "Mese" && !/^TOTALE/i.test(piano(r[0])) && [1, 2, 3, 8, 9].every((k) => numero(r[k]))).map((r): RigaMesi => ({ mese: piano(r[0]), fatturato: r[1] as number, rotte: r[2] as number, affidate: r[3] as number, perRotta: r[8] as number, perSpedizione: r[9] as number }));
  if (!oggi.length) no(G, "Quanto paga GLS, mese per mese");

  const offerta: Offerta = {
    versione: 1, esodo: piano(cerca(f.OFFERTA ?? [], "ESODO IN TARIFFA?")?.[1]) || "No", fasi,
    periodi: (quando ?? []).slice(1, 7).map((x) => piano(x).replace(/^Q\d · M\d+–M\d+ ?/, "")),
    volumi: { giorno: valori(O, "Spedizioni affidate al giorno"), mese: valori(O, "Spedizioni affidate al mese"), perRotta: valori(O, "Spedizioni affidate per rotta*"), rotte: valori(O, "Rotte al mese"), autisti: valori(O, "Autisti dipendenti*"), mezzi: valori(O, "Mezzi della flotta"), partTime: valori(O, "Persone part-time*") },
    costo: { personale: valori(O, "Personale dipendente*"), mezzi: valori(O, "Mezzi della flotta:*"), altri: valori(O, "Altri costi:*"), esodo: valori(O, "Incentivo esodo, solo se*"), consuntivo: valori(O, "Parte a consuntivo attesa al mese"), totale: valori(O, "Totale mensile atteso") },
    prezzo: { spedizione: valori(O, "€ PER SPEDIZIONE AFFIDATA"), rotta: valori(O, "€ per rotta (la stessa offerta*"), unicoSpedizione: uno(O, "€ PER SPEDIZIONE AFFIDATA, prezzo unico*"), unicoRotta: uno(O, "€ per rotta, prezzo unico*"), incasso24: uno(O, "Incasso della fase*") },
    minimo: { spedizioni: valori(O, "Affidato minimo pagato*"), rotte: valori(O, "Rotte minime pagate*") },
    pareggio: { fissi: valori(B, "Costi fissi al mese*"), capacita: valori(B, "Spedizioni che portano i nostri autisti*"), inPiu: valori(B, "Costo di ogni spedizione in più*"), spedizioni: valori(B, "BREAK EVEN, spedizioni al mese"), rotte: valori(B, "Break even, rotte al mese"), calo: valori(B, "Quanto possono calare le spedizioni*") },
    engineer: { scritto: valori(C, "ENGINEER, € PER ROTTA"), scrittoMedia: uno(C, "ENGINEER, € PER ROTTA"), senzaEsodo: valori(C, "Engineer, tolto il suo esodo"), senzaEsodoMedia: uno(C, "Engineer, tolto il suo esodo"), noi: valori(C, "NOI, € PER ROTTA"), noiMedia: uno(C, "NOI, € PER ROTTA") },
    oggi: { mesi: oggi, perRotta: uno(G, "TOTALE", 8), perSpedizione: uno(G, "TOTALE", 9) },
    quarter: { dipendenti: valori(P, "Dipendenti: autisti*"), partTime: valori(P, "Part-time 60%"), mog: valori(P, "MOG"), mezzi: valori(P, "Mezzi: canoni e danni"), altri: valori(P, "Telefoni, DPI*"), spesa: valori(P, "QUANTO SPENDO"), incasso: valori(P, "Incasso con la nostra offerta*"), resta: valori(P, "RESTA, prima delle penali"), resta24: uno(P, "RESTA, prima delle penali") },
    anno: { affidate: mesi("Spedizioni affidate"), martedi: mesi("Rotte che servono, media del martedì"), massima: mesi("Rotta massima*"), mezzi: mesi("MEZZI"), fissi: mesi("Autisti G1 a libro paga"), partTime: mesi("Part-time 60%, persone"), mog: mesi("MOG, persone nel giorno più pieno"), spesa: mesi("QUANTO SPENDO"), incasso: mesi("Incasso con la nostra offerta*"), resta: mesi("RESTA, prima delle penali") },
    rischi: parte(R, /se le cose cambiano/i).filter((r) => numero(r[1]) && numero(r[2])).map((r) => ({ nome: piano(r[0]), aRotta: r[1] as number, aSpedizione: r[2] as number, spiega: piano(r[3]) })),
    testi: { contratto: frasi(O, /contratto/i), pareggio: frasi(B, /come si calcola/i), engineer: frasi(C, /perché i prezzi/i), oggi: frasi(G, /come si legge/i), breve: frasi(R, /in breve/i) },
  };
  // il file ha la sua prova: i due modi di fare il prezzo devono dare lo stesso totale
  const prova = cerca(f.OFFERTA ?? [], "Controllo con CALCOLI E FONTI*")?.slice(1, 7) ?? [];
  if (prova.some((x) => numero(x) && Math.abs(x) > 1)) manca.push("il controllo del foglio OFFERTA non fa zero");
  // un prezzo, un costo o un pareggio a zero non è un'offerta: è un file salvato senza i valori calcolati
  if (!manca.length && [offerta.prezzo.spedizione, offerta.prezzo.rotta, offerta.pareggio.fissi, offerta.pareggio.spedizioni, offerta.volumi.perRotta].some((v) => v.some((x) => x <= 0))) manca.push("i valori calcolati: prezzo o pareggio sono a zero");
  return manca.length ? { manca: [...new Set(manca)] } : { offerta };
}
/** Quello che sta nel database: si usa solo se ha la forma di adesso. */
export const offertaSalvata = (x: unknown): Offerta | null => (x && typeof x === "object" && (x as Offerta).versione === 1 && Array.isArray((x as Offerta).fasi) ? (x as Offerta) : null);

// ───────── l'offerta messa sui volumi veri ─────────
/** La fase di un mese: la prima comincia a gennaio 2027 e ognuna dura quattro mesi. Prima vale la prima, dopo l'ultima. */
export function faseDelMese(mese: string): number {
  const [a, m] = mese.split("-").map(Number);
  return Math.max(0, Math.min(5, Math.floor(((a - 2027) * 12 + m - 1) / 4)));
}
export type Conto = { pagate: number; incasso: number; costi: number; resta: number; sottoMinimo: boolean };
/**
 * Quanto resta in un mese con `spedizioni` affidate: lo stesso conto del foglio BREAK EVEN (costi fissi, più il costo di ogni
 * spedizione oltre quelle che portano i nostri autisti). `conMinimo`: sotto il minimo garantito GLS paga il minimo.
 */
export function contoMese(o: Offerta, fase: number, spedizioni: number, prezzo = o.prezzo.spedizione[fase], conMinimo = true): Conto {
  const minimo = conMinimo ? o.minimo.spedizioni[fase] : 0, pagate = Math.max(spedizioni, minimo), incasso = pagate * prezzo;
  const costi = o.pareggio.fissi[fase] + Math.max(0, spedizioni - o.pareggio.capacita[fase]) * o.pareggio.inPiu[fase];
  return { pagate, incasso, costi, resta: incasso - costi, sottoMinimo: spedizioni < minimo };
}
/** Le spedizioni al mese a cui i conti tornano con quel prezzo (senza il minimo garantito); null = con quel prezzo non si arriva mai in pari. */
export function pareggioCon(o: Offerta, fase: number, prezzo: number): number | null {
  if (!(prezzo > 0)) return null;
  const { fissi, capacita, inPiu } = o.pareggio, x = fissi[fase] / prezzo;
  if (x <= capacita[fase]) return x;
  return prezzo > inPiu[fase] ? (fissi[fase] - capacita[fase] * inPiu[fase]) / (prezzo - inPiu[fase]) : null;
}

/**
 * Un mese ancora aperto: le spedizioni già affidate più quelle dei giorni che mancano. Per ogni giorno che manca vale la
 * previsione di GLS; dove non c'è (null), la media dei giorni già fatti. È una stima e la pagina lo dice.
 */
export type Ritmo = { affidate: number; giorni: number; mancano: number; conPrevisione: number; alGiorno: number | null; stima: number | null };
export function ritmoMese(giorni: readonly { data: string; affidate: number; feriale: boolean }[], mancanti: readonly (number | null)[]): Ritmo {
  const fatti = giorni.filter((g) => g.feriale && g.affidate > 0), affidate = giorni.reduce((s, g) => s + g.affidate, 0);
  const alGiorno = fatti.length ? fatti.reduce((s, g) => s + g.affidate, 0) / fatti.length : null;
  const previsti = mancanti.filter((x): x is number => x !== null), senza = mancanti.length - previsti.length;
  const stima = !fatti.length || (senza && alGiorno === null) ? null : Math.round(affidate + previsti.reduce((s, x) => s + x, 0) + senza * (alGiorno ?? 0));
  return { affidate, giorni: fatti.length, mancano: mancanti.length, conPrevisione: previsti.length, alGiorno, stima };
}
/** I giorni da lunedì a venerdì del mese che non hanno ancora un mandato, tolti i festivi, quelli chiusi e quelli segnati «non c'è». */
export function giorniDaFare(mese: string, conMandato: ReadonlySet<string>, chiusi: ReadonlySet<string>): string[] {
  const [a, m] = mese.split("-").map(Number), fine = new Date(Date.UTC(a, m, 0)).getUTCDate(), out: string[] = [];
  for (let g = 1; g <= fine; g++) {
    const d = `${mese}-${String(g).padStart(2, "0")}`, gs = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (gs > 0 && gs < 6 && !conMandato.has(d) && !chiusi.has(d)) out.push(d);
  }
  return out;
}
