/**
 * «E se cambio?»: gli stessi conti del foglio I CONTI della proposta di tariffa, rifatti muovendo i parametri (titolare 30/12/2026:
 * «tutti i parametri… se faccio uscire 2 responsabili?»). Pure. Con i parametri del file deve ridare i numeri del file: lo controlla
 * `tornaConIlFile`, e se non succede la pagina non mostra la prova. Se cambia una formula nell'Excel va cambiata anche qui.
 */
import type { Proposta } from "./proposta";

/** Giugno = solo lo scatto di giugno: gennaio e il premio sono già nel prezzo di partenza */
export type Copre = "Niente" | "Giugno" | "Contratto" | "Tutto" | "Fissa";
export type Parametri = {
  /** uno per periodo */
  perRotta: number[]; prezzo: number[]; responsabili: number[]; giorni: number[]; assenze: number[];
  spedizioni: number; cassonati: number; esodo: boolean; quotaPremio: number; copre: Copre; fissa: number;
};
export function parametriDelFile(p: Proposta): Parametri {
  const c = p.conti, copre = p.adeguamento.cosa;
  return {
    perRotta: c.spedizioni.map((s, i) => s / c.rotte[i]), prezzo: [...p.prezzo.rotta], responsabili: [...c.responsabili], giorni: [...c.giorniResponsabili], assenze: [...c.assenze],
    spedizioni: c.spedizioni[0], cassonati: p.base.cassonati, esodo: /^s/i.test(c.esodo), quotaPremio: c.quotaPremio, copre: copre === "Tutto" || copre === "Fissa" || copre === "Contratto" ? copre : "Giugno", fissa: p.base.fissa,
  };
}
export type EsitoProva = { rotte: number; autisti: number; mezzi: number; costoRotta: number; pareggio: number; minimo: number; aSpedizione: number; adeguamento: number; tariffaSpedizione: number; resta26: number; resta: number; daUscire: number };

export function provaProposta(p: Proposta, x: Parametri): EsitoProva[] {
  const { base: b, anno: a } = p, k = a.mesi.length - 1, alMese = (v: number[]) => v[k] / k, voce = (i: number) => alMese(a.costi[i].valori);
  // l'ordine delle voci è quello del foglio: autisti, interinali, ufficio, mezzi, altri
  const rotte0 = alMese(a.rotte), autisti0 = voce(0) - b.motricisti, interinali0 = voce(1), mezzi0 = voce(3), altri0 = voce(4), str = 1 + b.struttura;
  let cassonati = 0;
  const siPuo = b.canoni.filter((c) => !c.cassonato || ++cassonati <= x.cassonati).map((c) => c.canone);
  let autistiPrima = 0;
  return x.perRotta.map((q, i) => {
    const R = x.spedizioni / q, rt = (R - x.responsabili[i] * x.giorni[i]) / rotte0, assenti = x.assenze[i] + (b.ferie ?? 0), fa = (1 - b.assenze) / (1 - assenti); // ferie e ROL si coprono sempre
    const autisti = b.autisti * rt * fa, mezzi = Math.ceil((b.flotta * R) / rotte0 - 1e-9);
    const lavoro = autisti0 * rt * fa * (1 + (1 - b.malattia) * (b.assenze - assenti)) + b.motricisti + interinali0 * rt + b.ufficio;
    const costo = lavoro + mezzi0 * Math.max(1, R / rotte0) - siPuo.slice(0, Math.max(0, b.flotta - mezzi)).reduce((s, c) => s + c, 0) + altri0;
    const pareggio = ((costo + (x.esodo ? b.esodo : 0) + b.penali) * str) / R, incasso = x.prezzo[i] * R;
    const [s1, s2] = b.scatti, scatto = i === 0 ? s1 : i === 1 ? (1 + s1) * (1 + s2 * 0.75) - 1 : (1 + s1) * (1 + s2) - 1;
    const contratto = lavoro * scatto * str, tutto = contratto + p.conti.premio * x.quotaPremio * str;
    // lo scatto di giugno è un aumento solo, arrotondato al decimo come nel file; a maggio non c'è ancora: nel conto del periodo vale tre mesi su quattro
    const giugno = i === 0 ? 0 : Math.round(((lavoro * (1 + s1) * s2 * str) / incasso) * 1000) / 1000;
    const adeguamento = x.copre === "Niente" ? 0 : x.copre === "Fissa" ? x.fissa : x.copre === "Giugno" ? giugno : (x.copre === "Tutto" ? tutto : contratto) / incasso;
    const inMedia = adeguamento * (x.copre === "Giugno" && i === 1 ? 0.75 : 1);
    const resta26 = incasso - pareggio * R;
    if (i === 0) autistiPrima = autisti;
    return { rotte: R, autisti, mezzi, costoRotta: costo / R, pareggio, minimo: pareggio + tutto / R, aSpedizione: x.prezzo[i] / q, adeguamento, tariffaSpedizione: (x.prezzo[i] / q) * (1 + adeguamento), resta26, resta: resta26 - tutto + incasso * inMedia, daUscire: Math.max(0, autistiPrima - autisti - 4 * i) };
  });
}
/** Con i parametri del file i conti ridanno il file, entro un euro al mese? */
export function tornaConIlFile(p: Proposta): boolean {
  const c = p.conti;
  return provaProposta(p, parametriDelFile(p)).every((e, i) => Math.abs(e.resta26 - c.resta26[i]) < 1 && Math.abs(e.resta - c.restaAdeguato[i]) < 1 && Math.abs(e.costoRotta - c.totale[i]) < 0.01 && Math.abs(e.minimo - c.minimo[i]) < 0.01 && e.mezzi === c.mezzi[i] && Math.abs(e.daUscire - c.daUscire[i]) < 0.01);
}
