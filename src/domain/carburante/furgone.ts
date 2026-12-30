import { REGOLE_GIRI as G } from "./tessere";
/**
 * Il dettaglio di un furgone o di una tessera in un mese (titolare 30/12/2026: «vorrei cliccare, vedere i rifornimenti con il
 * totale e il giornale di bordo che prova che le transazioni sono fatte da lui»). La prova sono i km scritti alla pompa: se
 * stanno tra partenza e arrivo di un furgone, quel furgone era lì. La tessera scritta nel foglio non è una prova: la mette
 * una formula che parte dalla targa. Come si decide `prova` è in `conFurgone` (`src/lib/carburante/tessere.ts`). Solo calcoli.
 */
export type Prova = "SUO" | "FILA" | "ALTRO" | "DUBBIO" | "NESSUNO" | "SENZA";
export type RifornimentoFurgone = { carta: string; pan: string; station: string; giorno: string; ora: string; litri: number; importo: number; citta: string | null; indirizzo: string | null; km: number | null; /** il furgone su cui la tessera doveva stare */ attesa: string | null; /** il furgone a cui va il rifornimento */ targa: string | null; /** quanti furgoni hanno quei km quel giorno */ adatti: number; prova: Prova };
export type GiroFurgone = { station: string; giorno: string; targa: string; kmDa: number | null; kmA: number | null; pan: string; carta: string | null; autista: string };

const it = (n: number) => n.toLocaleString("it-IT", { maximumFractionDigits: 0, useGrouping: "always" });
const giorno = (g: string) => `${g.slice(8)}/${g.slice(5, 7)}`;
export type Esito = "si" | "no" | "nonso";
/** Un rifornimento, visto dal furgone `targa`: è suo? E perché. Senza `targa` (dettaglio di una tessera): su che furgone era. */
export function esitoRifornimento(r: RifornimentoFurgone, targa?: string): { esito: Esito; perche: string } {
  if (r.prova === "SENZA") return { esito: "nonso", perche: "alla pompa non hanno scritto i km" };
  if (r.prova === "DUBBIO") return { esito: "nonso", perche: r.adatti > 1 ? `quei km vanno bene per ${r.adatti} furgoni` : "i km sono tondi: con un furgone tornano, ma può essere un caso" };
  if (r.prova === "NESSUNO") return { esito: "no", perche: "nessun furgone della station aveva quei km quel giorno" };
  if (r.prova === "FILA" && (!targa || r.targa === targa)) return { esito: "si", perche: `i km sono in fila con i giri di ${targa ? "questo furgone" : r.targa} prima e dopo` };
  if (!targa) return r.prova === "SUO" ? { esito: "si", perche: `i km sono quelli di ${r.targa}` } : { esito: "si", perche: `i km sono quelli di ${r.targa}${r.attesa ? `, non di ${r.attesa}` : ""}` };
  if (r.targa !== targa) return { esito: "no", perche: `i km sono quelli di ${r.targa}` };
  return { esito: "si", perche: r.prova === "SUO" ? "i km sono i suoi" : `i km sono i suoi, ma la tessera era assegnata a ${r.attesa ?? "nessun furgone"}` };
}
/** I rifornimenti che contano per il furgone: quelli con i km di un altro si vedono, ma i loro litri non sono suoi. */
export const deiSuoi = (rs: RifornimentoFurgone[], targa?: string) => (targa ? rs.filter((r) => r.targa === targa) : rs);
export const kmDelGiro = (g: Pick<GiroFurgone, "kmDa" | "kmA">): number | null => (g.kmDa !== null && g.kmA !== null && g.kmA > g.kmDa && g.kmA - g.kmDa <= G.kmGiroMax ? g.kmA - g.kmDa : null);
/**
 * I km che il furgone ha fatto tra un giro scritto e quello dopo: giri che mancano dal foglio. Oltre `kmGiornoMax` al giorno è
 * un numero scritto male e non si conta. Vale per i giri di un furgone solo. La stessa regola è nel database, in `assetati`.
 */
export function kmNonScritti(gs: GiroFurgone[]): number {
  const buoni = gs.filter((g) => !!g.kmDa && kmDelGiro(g) !== null).sort((a, b) => a.giorno.localeCompare(b.giorno) || a.kmDa! - b.kmDa!);
  return buoni.reduce((a, g, i) => {
    if (!i) return 0;
    const p = buoni[i - 1], buco = g.kmDa! - p.kmA!, giorni = Math.max((Date.parse(g.giorno) - Date.parse(p.giorno)) / 86400000, 1);
    return a + (buco >= 1 && buco <= G.kmGiornoMax * giorni ? buco : 0);
  }, 0);
}
const somma = (rs: RifornimentoFurgone[]) => rs.reduce((a, r) => a + r.litri, 0);

/** La risposta in testa: di quei litri quanti sono provati dai km, quanti no, quanti non si sa. */
export function fraseDettaglio(rs: RifornimentoFurgone[], targa?: string): string {
  const suoi = deiSuoi(rs, targa);
  if (!suoi.length) return targa ? "Nessun rifornimento di questo furgone nel mese." : "Nessun rifornimento con questa tessera nel mese.";
  const di = (e: Esito) => suoi.filter((r) => esitoRifornimento(r, targa).esito === e), [si, no, boh] = [di("si"), di("no"), di("nonso")];
  const n = (x: RifornimentoFurgone[]) => `${it(somma(x))} litri in ${x.length === 1 ? "un rifornimento" : `${x.length} rifornimenti`}`;
  const testa = si.length === suoi.length ? "Sì, tornano tutti" : si.length ? "In parte" : no.length ? "No" : "Non lo so";
  const altri = targa ? rs.filter((r) => r.targa !== targa) : [], dove = [...new Set(altri.map((r) => r.targa))];
  return `${testa}: ${[si.length ? `${n(si)} ${targa ? "hanno i km di questo furgone" : "hanno i km di un furgone della station"}` : "", no.length ? `${n(no)} non tornano con nessun furgone` : "", boh.length ? `per ${n(boh)} non si può dire` : ""].filter(Boolean).join(", ")}.${altri.length ? ` ${altri.length === 1 ? "Un altro rifornimento" : `Altri ${altri.length} rifornimenti`} con le tessere assegnate a lui ${altri.length === 1 ? "ha" : "hanno"} i km di ${dove.slice(0, 3).join(", ")}${dove.length > 3 ? ` e altri ${dove.length - 3}` : ""}: ${altri.length === 1 ? "lo" : "li"} conto lì.` : ""}`;
}

/** I giri scritti male che spostano il conto dei km: arrivo prima della partenza, giri troppo lunghi, km mancanti. */
export function giriStrani(gs: GiroFurgone[]): string[] {
  return gs.flatMap((g) => (g.kmDa === null || g.kmA === null ? [`il ${giorno(g.giorno)} mancano i km`] : g.kmA < g.kmDa ? [`il ${giorno(g.giorno)} l'arrivo è prima della partenza`] : g.kmA - g.kmDa > G.kmGiroMax ? [`il ${giorno(g.giorno)} ${it(g.kmA - g.kmDa)} km in un giro solo`] : []));
}
