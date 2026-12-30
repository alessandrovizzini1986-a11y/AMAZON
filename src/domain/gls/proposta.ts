/**
 * Legge i numeri della proposta di tariffa dal suo Excel (docs/gls/PROMPT_tariffa.md, terza parte). Pure: riceve i fogli già aperti.
 * Come per l'offerta di prima, il sito non rifà i conti: prende i valori delle righe con quel nome. Una riga che manca non si indovina.
 * Nel codice ci sono solo i nomi delle righe, mai le cifre.
 */
import type { Cella, Fogli } from "./offerta";

export const FOGLI_PROPOSTA = ["PROPOSTA PER GLS", "COSA È SUCCESSO NEL 2026", "I CONTI", "LE 3 IPOTESI", "DATI E PROVE"] as const;
export const eProposta = (nomi: readonly string[]) => nomi.includes("PROPOSTA PER GLS") && nomi.includes("I CONTI");

/** Quattro valori, uno per periodo di prezzo. */
export type Quattro = number[];
export type Voce = { nome: string; valori: number[] };
export type Proposta = {
  tipo: "proposta"; versione: 2; periodi: string[];
  prezzo: { spedizione: Quattro; rotta: Quattro; abort: Quattro; partenza: Quattro; impegno: Quattro; consegnate: string[]; /** null = da concordare */ capacita: (number | null)[] };
  adeguamento: { cosa: string; pct: Quattro; spedizione: Quattro; rotta: Quattro; tariffaSpedizione: Quattro; tariffaRotta: Quattro };
  alternative: { furgoni: Quattro; pesanti: Quattro; sabato: Quattro };
  condizioni: string[];
  conti: {
    esodo: string; premio: number; quotaPremio: number; spedizioni: Quattro; rotte: Quattro; /** malattie, infortuni e congedi: senza ferie e ROL, che stanno in `base.ferie` */ assenze: Quattro; responsabili: Quattro; giorniResponsabili: Quattro;
    autisti: string[]; /** a inizio periodo, se ne esce uno al mese */ daUscire: Quattro; interinali: Quattro; ufficio: string[]; mezzi: Quattro;
    costo: Voce[]; totale: Quattro; esodoPenali: Quattro; struttura: Quattro; pareggio: Quattro; pieno: Quattro;
    resta26: Quattro; resta27: Quattro; restaAdeguato: Quattro; fermi: Quattro; minimo: Quattro;
    aumenti: { contratto: Quattro; premio: Quattro; daCoprire: Quattro }; scelte: Voce[]; frasi: string[];
  };
  /** i numeri fissi e i canoni: servono a rifare i conti muovendo i parametri (domain/gls/provaProposta.ts) */
  base: BaseProposta;
  anno: { mesi: string[]; affidate: number[]; rotte: number[]; perRotta: number[]; costi: Voce[]; totale: number[]; struttura: number[]; margine: number[]; fatturato: number[]; costoRotta: number[]; fatturatoRotta: number[]; costoSpedizione: number[]; giornate: Voce[]; frasi: string[] };
  ipotesi: { nomi: string[]; righe: { nome: string; testi: string[] }[]; frasi: string[] };
  prove: { nome: string; esito: string; cosa: string }[]; mancano: string[]; /** le spiegazioni scritte accanto alle righe: le legge l'assistente (domain/gls/propostaChat.ts) */ spiegazioni?: string[];
};

export type BaseProposta = { ufficio: number; motricisti: number; autisti: number; assenze: number; /** la parte di ferie e ROL: è un diritto, resta uguale (manca nei file letti prima) */ ferie?: number; malattia: number; flotta: number; struttura: number; margine: number; esodo: number; penali: number; scatti: [number, number]; fissa: number; cassonati: number; /** dal più caro, nell'ordine del file */ canoni: { cassonato: boolean; canone: number }[] };

const piano = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim();
const numero = (x: Cella | undefined): x is number => typeof x === "number" && Number.isFinite(x);
const TITOLO = /^(\d+) — /;

export function leggiProposta(f: Fogli): { proposta: Proposta } | { manca: string[] } {
  const manca: string[] = [], [P, A, C, I, D] = FOGLI_PROPOSTA;
  const no = (foglio: string, nome: string) => { manca.push(`«${nome.replace(/\*$/, "")}» nel foglio ${foglio}`); };
  /** Le righe di una parte numerata («3 — Quanto costa una rotta»), fino alla parte dopo; senza numero tutto il foglio. */
  const parte = (foglio: string, n?: number): Cella[][] => {
    const m = f[foglio] ?? [];
    if (n === undefined) return m;
    const da = m.findIndex((r) => TITOLO.exec(piano(r[0]))?.[1] === String(n));
    if (da < 0) return [];
    const a = m.findIndex((r, i) => i > da && TITOLO.test(piano(r[0])));
    return m.slice(da + 1, a < 0 ? undefined : a);
  };
  /** `nome` intero, oppure solo l'inizio se finisce con «*». Vale la prima riga. */
  const riga = (foglio: string, nome: string, n?: number): Cella[] | null => {
    const x = nome.toLowerCase(), i = x.endsWith("*") ? x.slice(0, -1) : null;
    return parte(foglio, n).find((r) => { const a = piano(r[0]).toLowerCase(); return i === null ? a === x : a.startsWith(i); }) ?? null;
  };
  const valori = (foglio: string, nome: string, n?: number, quanti = 4): number[] => {
    const v = (riga(foglio, nome, n) ?? []).slice(1, 1 + quanti);
    if (v.length === quanti && v.every(numero)) return v as number[];
    no(foglio, nome); return Array(quanti).fill(0);
  };
  const testi = (foglio: string, nome: string, n?: number, quanti = 4): string[] => {
    const v = (riga(foglio, nome, n) ?? []).slice(1, 1 + quanti).map(piano);
    if (v.length === quanti && v.every(Boolean)) return v;
    no(foglio, nome); return Array(quanti).fill("");
  };
  const frasi = (foglio: string) => (f[foglio] ?? []).map((r) => piano(r[0])).filter((t) => /^\d+\. /.test(t)).map((t) => t.replace(/^\d+\. /, ""));
  const punti = (foglio: string, n: number) => parte(foglio, n).map((r) => piano(r[0])).filter((t) => t.startsWith("•")).map((t) => t.replace(/^•\s*/, ""));
  const voci = (foglio: string, nomi: readonly string[], n: number | undefined, quanti = 4): Voce[] => nomi.map((nome) => ({ nome, valori: valori(foglio, nome, n, quanti) }));

  const periodi = ((f[P] ?? []).find((r) => TITOLO.test(piano(r[0]))) ?? []).slice(1, 5).map(piano);
  if (periodi.length !== 4 || periodi.some((x) => !x)) no(P, "i quattro periodi");
  const cap = (riga(P, "Capacità massima al giorno*", 1) ?? []).slice(1, 5);
  if (!cap.some(numero)) no(P, "Capacità massima al giorno");
  const mesi = ((f[A] ?? []).find((r) => piano(r[1]) === "Gennaio") ?? []).slice(1).map(piano).filter(Boolean), q = mesi.length;
  if (q < 2) no(A, "i mesi");
  const COSTI = ["Autisti e motricisti", "Interinali", "Coordinatori e ufficio", "Mezzi", "Telefoni, DPI, formazione, materiale"] as const;
  const nomiI = ((f[I] ?? []).find((r) => TITOLO.exec(piano(r[0]))?.[1] === "2") ?? []).slice(1, 4).map(piano);
  if (nomiI.length !== 3 || nomiI.some((x) => !x)) no(I, "i nomi delle tre ipotesi");
  const prove = parte(D, 4).filter((r) => piano(r[0]) !== "Prova" && piano(r[3])).map((r) => ({ nome: piano(r[0]), esito: piano(r[3]), cosa: piano(r[4]) }));
  if (!prove.length) no(D, "le prove");
  const premio = riga(C, "PREMIO DI RISULTATO*");

  const uno = (foglio: string, nome: string, n?: number, colonna = 1): number => { const x = riga(foglio, nome, n)?.[colonna]; if (numero(x)) return x; no(foglio, nome); return 0; };
  const canoni = parte(D, 3).filter((r) => /^(furgone|cassonato)$/i.test(piano(r[0])) && numero(r[1])).map((r) => ({ cassonato: /^cassonato$/i.test(piano(r[0])), canone: r[1] as number }));
  if (!canoni.length) no(D, "i canoni dei mezzi");

  const spiega = (foglio: string, colonna: number, righe = f[foglio] ?? []) => righe.flatMap((r) => (piano(r[0]) && piano(r[colonna]) && piano(r[0]) !== "Voce" ? [`${piano(r[0])}: ${piano(r[colonna])}`] : []));
  // i numeri del sabato stanno in una tabella a parte: tre colonne, spesso solo l'ultima
  const daSabato = parte(I, 3), k0 = daSabato.findIndex((r) => /^Il sabato, in un anno/.test(piano(r[0])));
  const sabato = k0 < 0 ? [] : daSabato.slice(k0 + 1).filter((r) => piano(r[0]) && r.slice(1, 4).some(numero)).map((r) => `${piano(r[0])}: ${r.slice(1, 4).flatMap((v, i) => (numero(v) ? [`${["lunedì–venerdì", "lunedì–sabato", "differenza"][i]} ${Math.round(v * 10) / 10}`] : [])).join(", ")}`);

  const proposta: Proposta = {
    tipo: "proposta", versione: 2, periodi,
    prezzo: { spedizione: valori(P, "TARIFFA, € a spedizione affidata", 2), rotta: valori(P, "La stessa tariffa, € a rotta", 2), abort: valori(P, "Rotta annullata*", 2), partenza: valori(P, "Spedizioni affidate per rotta: partenza", 1), impegno: valori(P, "Spedizioni affidate per rotta: impegno*", 1), consegnate: testi(P, "Consegnate su 100 affidate*", 1), capacita: Array.from({ length: 4 }, (_, i) => (numero(cap[i]) ? (cap[i] as number) : null)) },
    adeguamento: { cosa: piano(riga(C, "COSA CHIEDIAMO A GLS DI COPRIRE?")?.[1]), pct: valori(P, "Aumento della tariffa", 3), spedizione: valori(P, "€ a spedizione", 3), rotta: valori(P, "€ a rotta", 3), tariffaSpedizione: valori(P, "TARIFFA CON L’AUMENTO*", 3), tariffaRotta: valori(P, "la stessa, € a rotta", 3) },
    alternative: { furgoni: valori(P, "Due tariffe*", 4), pesanti: valori(P, "sponde e motrici, € a rotta", 4), sabato: valori(P, "Sabato a chiamata*", 4) },
    condizioni: punti(P, 5),
    conti: {
      esodo: piano(riga(C, "ESODO NEL PREZZO?*")?.[1]) || "NO", premio: numero(premio?.[1]) ? (premio![1] as number) : 0, quotaPremio: numero(premio?.[4]) ? (premio![4] as number) : 1,
      spedizioni: valori(C, "Spedizioni al mese", 2), rotte: valori(C, "Rotte al mese", 2), assenze: valori(C, "Malattie, infortuni e congedi su 100*", 1), responsabili: valori(C, "Responsabili che escono a consegnare*", 1), giorniResponsabili: valori(C, "giorni al mese, ciascuno", 1),
      autisti: testi(C, "Autisti + motricisti", 2), daUscire: valori(C, "Autisti ancora da far uscire*", 2), interinali: valori(C, "Interinali, in media", 2), ufficio: testi(C, "Coordinatori + ufficio", 2), mezzi: valori(C, "Mezzi", 2),
      costo: voci(C, COSTI, 3), totale: valori(C, "COSTO DI UNA ROTTA", 3), esodoPenali: valori(C, "Esodo e penali", 3), struttura: valori(C, "Struttura, 7%", 3), pareggio: valori(C, "SOTTO QUESTO PREZZO SI PERDE", 3), pieno: valori(C, "Prezzo con il margine pieno*", 3),
      resta26: valori(C, "CI RESTA AL MESE, con i costi del 2026", 4), resta27: valori(C, "CI RESTA AL MESE, con gli aumenti del 2027", 4), restaAdeguato: valori(C, "CI RESTA AL MESE, con l’adeguamento scelto", 5), fermi: valori(C, "Se il prezzo scende ma*", 4), minimo: valori(C, "PREZZO MINIMO A ROTTA*", 4),
      aumenti: { contratto: valori(C, "Contratto, € al mese", 5), premio: valori(C, "Premio di risultato, € al mese", 5), daCoprire: valori(C, "DA COPRIRE AL MESE*", 5) },
      scelte: voci(C, ["Nessun adeguamento", "Solo lo scatto di giugno", "Percentuale fissa", "Tutti e due gli scatti", "Scatti e premio"], 5), frasi: frasi(C),
    },
    base: {
      ufficio: uno(D, "Coordinatori e ufficio, al mese", 1), motricisti: uno(D, "Motricisti, al mese", 1), autisti: uno(D, "Autisti a libro paga*", 1), assenze: uno(D, "Assenze del*", 1), ferie: uno(D, "Ferie e permessi (ROL)*", 1), malattia: uno(D, "Un giorno di malattia*", 1), flotta: uno(D, "Mezzi in flotta", 1),
      struttura: uno(D, "Struttura, sui costi", 1), margine: uno(D, "Margine pieno, sui costi", 1), esodo: uno(D, "Esodo, al mese", 1), penali: valori(D, "Penali", 2, Math.max(1, q - 1)).reduce((a, b) => a + b, 0) / Math.max(1, q - 1),
      scatti: [uno(C, "Contratto nazionale: scatto*", 5), uno(C, "Contratto nazionale: scatto*", 5, 2)], fissa: uno(C, "COSA CHIEDIAMO A GLS DI COPRIRE?", 5, 4), cassonati: uno(C, "Cassonati che posso restituire*", 1), canoni,
    },
    anno: {
      mesi, affidate: valori(A, "Spedizioni affidate", undefined, q), rotte: valori(A, "Rotte fatte", undefined, q), perRotta: valori(A, "Affidate per rotta", undefined, q), costi: voci(A, COSTI, undefined, q), totale: valori(A, "TUTTI I COSTI", undefined, q),
      struttura: valori(A, "Struttura, 7%", undefined, q), margine: valori(A, "Margine che è rimasto", undefined, q), fatturato: valori(A, "FATTURATO", undefined, q), costoRotta: valori(A, "Costo di una rotta", undefined, q), fatturatoRotta: valori(A, "Fatturato di una rotta", undefined, q), costoSpedizione: valori(A, "Costo di una spedizione", undefined, q),
      giornate: voci(A, ["Tutte", "Senza scioperi, agosto e sabati", "Senza le giornate sotto*", "GIORNATE BUONE*"], undefined, 6).map((v) => ({ ...v, nome: piano(riga(A, v.nome)?.[0]) })), frasi: frasi(A),
    },
    ipotesi: { nomi: nomiI, righe: parte(I, 2).map((r) => ({ nome: piano(r[0]), testi: r.slice(1, 4).map(piano) })).filter((r) => r.nome && r.testi.every(Boolean) && r.testi.length === 3), frasi: frasi(I) },
    prove, mancano: punti(D, 5), spiegazioni: [...spiega(C, 5), ...sabato, ...spiega(I, 5), ...spiega(D, 2, parte(D, 1))],
  };
  // un prezzo o un costo a zero non è una proposta: è un file salvato senza i valori calcolati
  if (!manca.length && [proposta.prezzo.spedizione, proposta.prezzo.rotta, proposta.conti.totale, proposta.anno.fatturato].some((v) => v.some((x) => x <= 0))) manca.push("i valori calcolati: un prezzo o un costo è a zero");
  // il file ha le sue prove: se una non torna, i suoi numeri non vanno in pagina
  if (!manca.length) for (const p of prove) if (p.esito.toLowerCase() !== "torna") manca.push(`la prova «${p.nome}» non torna`);
  return manca.length ? { manca: [...new Set(manca)] } : { proposta };
}
/** Quello che sta nel database: si usa solo se ha la forma di adesso. */
export const propostaSalvata = (x: unknown): Proposta | null => (x && typeof x === "object" && (x as Proposta).tipo === "proposta" && (x as Proposta).versione === 2 && Array.isArray((x as Proposta).periodi) ? (x as Proposta) : null);

/** Il periodo di prezzo di un mese: tre da quattro mesi nel 2027, poi il 2028. Prima del 2027 vale il primo. */
export function periodoDelMese(mese: string): number {
  const [a, m] = mese.split("-").map(Number);
  return a < 2027 ? 0 : a > 2027 ? 3 : Math.floor((m - 1) / 4);
}
