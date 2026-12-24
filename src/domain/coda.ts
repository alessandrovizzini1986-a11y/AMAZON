/**
 * Coda delle decisioni di Da fare (prompt «sito intelligente», fase 4, titolare 15/12/2026): poche voci, ordinate per gravità,
 * soldi in gioco e scadenza; ognuna con il contesto già pronto, chi la deve fare, le opzioni e la conseguenza di ciascuna.
 * Le decisioni del titolare (fatto, rimanda, non serve) si registrano e cambiano la coda con regole dichiarate:
 * - FATTO non nasconde niente: conta solo il dato che cambia (come il gattino: aprire la pagina non basta). Se il dato è
 *   come quando si è deciso, la voce resta con la nota «segnata fatta, ma il dato non è cambiato»;
 * - RIMANDATO nasconde fino alla data scelta;
 * - NON_SERVE nasconde per 30 giorni, finché il dato resta uguale; tre «non serve» dello stesso tipo in 90 giorni abbassano
 *   di un gradino la gravità di quel tipo (il sito impara cosa conta davvero).
 * Regole pure: le voci si costruiscono in src/lib/coda.ts.
 */

export type Gravita = "alta" | "media" | "bassa";
export const ORDINE_GRAVITA: Gravita[] = ["alta", "media", "bassa"];
export type Opzione = { etichetta: string; conseguenza: string; href?: string };
export type VoceCoda = {
  chiave: string; tipo: string; titolo: string;
  /** il contesto già pronto, in una o due frasi con i numeri */
  contesto: string;
  gravita: Gravita;
  /** soldi in gioco, quando si possono calcolare dai dati */
  impattoEuro: number | null;
  impattoTesto: string;
  /** entro quando (AAAA-MM-GG); passata = in ritardo */
  scadenza: string | null;
  responsabile: string;
  href: string;
  opzioni: Opzione[];
  /** come è il dato adesso: se cambia, la voce torna anche se era stata messa da parte */
  impronta: string;
};
export type Azione = "FATTO" | "RIMANDATO" | "NON_SERVE";
export type Decisione = { chiave: string; tipo: string; azione: Azione; motivo: string; finoAl: string | null; impronta: string; creataIl: string };
export type VoceMostrata = VoceCoda & { gravitaVera: Gravita; declassata: boolean; nota: string | null; perche: string };

export const MAX_VOCI = 7;
export const GIORNI_NON_SERVE = 30;
export const NON_SERVE_PER_DECLASSARE = 3;

const giorni = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const gma = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const eur = (x: number) => `${Math.round(x).toLocaleString("it-IT")} €`;

/** Tipi che il titolare ha messo da parte almeno 3 volte negli ultimi 90 giorni: la loro gravità scende di un gradino. */
export function tipiDeclassati(dec: Decisione[], oggi: string): Set<string> {
  const conta = new Map<string, number>();
  for (const d of dec) if (d.azione === "NON_SERVE" && giorni(d.creataIl.slice(0, 10), oggi) <= 90) conta.set(d.tipo, (conta.get(d.tipo) ?? 0) + 1);
  return new Set([...conta].filter(([, n]) => n >= NON_SERVE_PER_DECLASSARE).map(([t]) => t));
}

const giu = (g: Gravita): Gravita => (g === "alta" ? "media" : "bassa");

/** La riga «perché è qui», in chiaro. */
export function perche(v: VoceCoda, gravita: Gravita, declassata: boolean, oggi: string): string {
  const p = [`gravità ${gravita}${declassata ? " (abbassata: questo tipo l'hai messo da parte più volte)" : ""}`];
  if (v.impattoEuro) p.push(`in gioco ≈ ${eur(v.impattoEuro)}`);
  if (v.scadenza) { const g = giorni(oggi, v.scadenza); p.push(g < 0 ? `in ritardo di ${-g} giorni` : g === 0 ? "scade oggi" : `scade tra ${g} giorni (${gma(v.scadenza)})`); }
  return `È qui per: ${p.join(" · ")}.`;
}

/** Controlli che la coda prende da altre fonti più precise (punti ciechi, totali, doppioni, contratti STD dai rinnovi). */
const DA_ALTRE_FONTI = new Set(["punti-ciechi", "totali", "doppioni", "std-scadenza"]);
/** L'id del controllo senza l'anno («forfait-2026» → «forfait»). */
export const idControllo = (id: string) => id.replace(/-\d{4}$/, "");

/**
 * I controlli che diventano una voce (con casi aperti) e quanti sono senza dato. Un controllo senza dato non è un controllo a
 * posto: con anche uno solo «niente da decidere» non si può dire senza dirlo. Non è una lettura fallita: alcuni il dato non
 * ce l'hanno per natura (il MOG a rischio nei primi giorni del mese), quindi il risultato si tiene in cache lo stesso.
 */
export function controlliDellaCoda<S extends { id: string; livello: "ok" | "guarda" | "rosso" | "nd"; casi: number | null }>(ss: S[]): { aperti: S[]; senzaDato: number } {
  const miei = ss.filter((s) => !DA_ALTRE_FONTI.has(idControllo(s.id)));
  return { aperti: miei.filter((s) => s.livello !== "ok" && s.livello !== "nd" && !!s.casi), senzaDato: miei.filter((s) => s.livello === "nd").length };
}

const elenco = (xs: readonly string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
/** Una coda letta a metà ha un numero più basso del vero: lo dice, con le fonti che mancano. null = letta tutta. */
export const possonoEsserePiu = (nonLette: readonly string[]) => (nonLette.length ? `possono essere di più: non riesco a leggere ${elenco(nonLette)}` : null);
/** «Niente da decidere» quando qualche controllo è senza dato: quello che si sa e quello che non si sa, in una frase. */
export const NIENTE_NEI_CONTROLLI_FATTI = "Nei controlli che ho potuto fare non c'è niente da decidere";
export const sonoSenzaDato = (n: number) => (n === 1 ? "uno è senza dato" : `${n} sono senza dato`);

/** La frase di un riquadro che ha contato le decisioni (panoramiche): «niente da decidere» solo se si è letto tutto. null = ci sono e si sono lette tutte. */
export function fraseDecisioni(d: { totale: number; nonLette: readonly string[]; senzaDato: number } | null): string | null {
  if (!d) return "Le decisioni non riesco a leggerle adesso.";
  const piu = possonoEsserePiu(d.nonLette);
  if (piu) return `Le decisioni ${piu}.`;
  if (d.totale) return null;
  return d.senzaDato ? `${NIENTE_NEI_CONTROLLI_FATTI}: ${sonoSenzaDato(d.senzaDato)}.` : "Niente da decidere, oggi.";
}

/** Il semaforo del portale guarda lo stesso buco del registro, ma il registro è più preciso (station e giorni) e scatta prima. */
const MEGLIO_NEL_REGISTRO: Record<string, string> = { "portale-amazon": "portale" };

/**
 * Una voce sola per ogni cosa che manca: un controllo e un dato del registro che dicono lo stesso buco non fanno due schede.
 * - Il controllo dice quali buchi copre (`copre`): quelli escono dai punti ciechi. Solo quelli: se manca anche un mese più
 *   vecchio, il punto cieco resta per quel mese.
 * - Per il portale Amazon è il contrario: resta il punto cieco e il controllo si salta.
 * Si toglie solo quando l'altra voce c'è davvero: `controlli` sono quelli con casi aperti, `buchi` quelli letti dal registro;
 * se uno dei due elenchi non si è potuto leggere (vuoto) l'altro resta intero.
 */
export function unaVocePerBuco<C extends { id: string; copre?: { dominio: string; mese?: string }[] }, B extends { dominio: string; mese: string }>(controlli: C[], buchi: B[]): { controlli: C[]; buchi: B[] } {
  const coperto = (b: B) => controlli.some((c) => c.copre?.some((x) => x.dominio === b.dominio && (!x.mese || x.mese === b.mese)));
  return {
    controlli: controlli.filter((c) => !buchi.some((b) => b.dominio === MEGLIO_NEL_REGISTRO[c.id])),
    buchi: buchi.filter((b) => !coperto(b)),
  };
}

/** Applica le decisioni, ordina e taglia: le prime `MAX_VOCI` in vista, le altre in «altre», le messe da parte a parte. */
export function coda(voci: VoceCoda[], dec: Decisione[], oggi: string) {
  const ultima = new Map<string, Decisione>();
  for (const d of [...dec].sort((a, b) => a.creataIl.localeCompare(b.creataIl))) ultima.set(d.chiave, d);
  const declassati = tipiDeclassati(dec, oggi);
  const mostrate: VoceMostrata[] = [], parte: { voce: VoceCoda; decisione: Decisione }[] = [];
  for (const v of voci) {
    const d = ultima.get(v.chiave);
    const uguale = !!d && d.impronta === v.impronta;
    if (d?.azione === "RIMANDATO" && d.finoAl && d.finoAl > oggi) { parte.push({ voce: v, decisione: d }); continue; }
    if (d?.azione === "NON_SERVE" && uguale && giorni(d.creataIl.slice(0, 10), oggi) < GIORNI_NON_SERVE) { parte.push({ voce: v, decisione: d }); continue; }
    const declassata = declassati.has(v.tipo);
    const gravitaVera = declassata ? giu(v.gravita) : v.gravita;
    const nota = d?.azione === "FATTO" ? (uguale ? `Segnata fatta il ${gma(d.creataIl.slice(0, 10))}, ma il dato non è ancora cambiato.` : `Segnata fatta il ${gma(d.creataIl.slice(0, 10))}; il dato è cambiato ma non basta ancora.`) : null;
    mostrate.push({ ...v, gravitaVera, declassata, nota, perche: perche(v, gravitaVera, declassata, oggi) });
  }
  // ordine: gravità, poi in ritardo prima, poi soldi in gioco, poi scadenza più vicina
  const ritardo = (v: VoceCoda) => (v.scadenza && v.scadenza < oggi ? 0 : 1);
  mostrate.sort((a, b) => ORDINE_GRAVITA.indexOf(a.gravitaVera) - ORDINE_GRAVITA.indexOf(b.gravitaVera) || ritardo(a) - ritardo(b)
    || (b.impattoEuro ?? 0) - (a.impattoEuro ?? 0) || (a.scadenza ?? "9999").localeCompare(b.scadenza ?? "9999") || a.chiave.localeCompare(b.chiave));
  // niente doppioni: una chiave una volta sola
  const viste = new Set<string>(), uniche = mostrate.filter((v) => (viste.has(v.chiave) ? false : (viste.add(v.chiave), true)));
  return { inVista: uniche.slice(0, MAX_VOCI), altre: uniche.slice(MAX_VOCI), parte };
}
