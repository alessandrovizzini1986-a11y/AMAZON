/**
 * «Dati del portale: tornano?» (ordine del sito, P115): la risposta in testa, dai controlli che la pagina fa già
 * (`controlliQualita`). Le rotte in fattura contro quelle del portale non c'entrano: si contano in modo diverso, non è un controllo.
 */
import type { Anomalia } from "@/lib/costo-pacco/qualita";
import { dsAmazon } from "@/domain/fatture/fatturato";

const elencoE = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);

/** Per tipo di controllo: il titolo nell'elenco e come si dice in una frase (uno, tanti). */
export const NOMI_ANOMALIE: Record<string, { titolo: string; uno: string; tanti: string }> = {
  CONSEGNATI_GT_SPEDITI: { titolo: "Consegnati più degli spediti", uno: "giorno con più consegnati che spediti", tanti: "giorni con più consegnati che spediti" },
  PACCHI_SENZA_ROTTE: { titolo: "Pacchi senza rotte completate", uno: "giorno con pacchi e senza rotte", tanti: "giorni con pacchi e senza rotte" },
  GIORNO_MANCANTE: { titolo: "Giorno senza dati per la station", uno: "giorno senza dati per una station", tanti: "giorni senza dati per una station" },
  PACCHI_ROTTA_ANOMALI: { titolo: "Pacchi a rotta lontani dalla mediana (oltre ±40 %)", uno: "giorno con i pacchi a rotta lontani dal solito", tanti: "giorni con i pacchi a rotta lontani dal solito" },
  DRIVER_NON_QUADRANO: { titolo: "Somma dei driver diversa dalla station (oltre 2 %)", uno: "giorno in cui la somma dei driver non fa il totale della station", tanti: "giorni in cui la somma dei driver non fa il totale della station" },
  DRIVER_NON_COLLEGATI: { titolo: "Driver senza persona collegata", uno: "driver senza la persona collegata", tanti: "driver senza la persona collegata" },
};

/** Quante cose dice una riga di controllo: quella dei driver non collegati è una sola e porta il numero dei driver. */
const quante = (l: Anomalia[]) => l.reduce((t, a) => t + (a.codice === "DRIVER_NON_COLLEGATI" ? a.valore ?? 1 : 1), 0);

/** I conteggi per tipo, i più gravi prima: `conta` = c'è almeno un errore o un avviso (non solo un segnale da sapere). */
export function perTipo(anomalie: Anomalia[]): { codice: string; righe: Anomalia[]; quante: number; conta: boolean }[] {
  const m = new Map<string, Anomalia[]>();
  for (const a of anomalie) (m.get(a.codice) ?? m.set(a.codice, []).get(a.codice)!).push(a);
  return [...m].map(([codice, righe]) => ({ codice, righe, quante: quante(righe), conta: righe.some((a) => a.gravita !== "info") }))
    .sort((x, y) => Number(y.conta) - Number(x.conta));
}

/**
 * «Sì» se nessun controllo dà un errore o un avviso; i segnali che sono solo da sapere (per esempio i giorni con molte rotte
 * brevi) si dicono a parte e non fanno un «No».
 */
export function rispostaDati(anomalie: Anomalia[], dal?: string, fermiAl?: string | null): { torna: boolean; frase: string; segnali: string; prima: number } {
  // con `dal` la risposta è sulle ultime settimane: un «No» fisso per i buchi di mesi fa non direbbe niente a nessuno
  const daAllora = dal ? anomalie.filter((a) => !a.data || a.data >= dal) : anomalie;
  // DVN5, DVN6 e DLZ3 lavorano solo in certi periodi: un giorno senza i loro dati non è un buco, si dice e basta
  const figlia = (a: Anomalia) => a.codice === "GIORNO_MANCANTE" && !!a.stazione && dsAmazon(a.stazione) !== a.stazione;
  const recenti = daAllora.filter((a) => !figlia(a)), figlie = [...new Set(daAllora.filter(figlia).map((a) => a.stazione!))].sort();
  const vecchie = perTipo(anomalie.filter((a) => !daAllora.includes(a) && !figlia(a))).filter((x) => x.conta).reduce((t, x) => t + x.quante, 0);
  const tipi = perTipo(recenti);
  const parole = (x: { codice: string; quante: number }) => { const n = NOMI_ANOMALIE[x.codice]; return `${x.quante.toLocaleString("it-IT")} ${n ? (x.quante === 1 ? n.uno : n.tanti) : x.codice}`; };
  const no = tipi.filter((x) => x.conta), info = tipi.filter((x) => !x.conta), quando = dal ? "nelle ultime 4 settimane " : "";
  // dati fermi: le «ultime 4 settimane» sono quelle prima di quel giorno, e un «Sì» verde parlerebbe di giorni che non ci sono
  const fermi = fermiAl ? `I dati si fermano al ${fermiAl}: nelle 4 settimane prima ${no.length ? `qualcosa non torna, ${no.map(parole).join(", ")}` : "tornano"}.` : null;
  return {
    torna: no.length === 0 && !fermi,
    frase: fermi ? fermi : no.length ? `No, ${quando}qualcosa non torna: ${no.map(parole).join(", ")}.` : `Sì, ${quando}i dati del portale tornano.`,
    segnali: [info.length ? `Da sapere, ma non è un errore: ${info.map(parole).join(", ")}.` : "", figlie.length ? `${elencoE(figlie)} non ${figlie.length === 1 ? "ha" : "hanno"} dati tutti i giorni: ${figlie.length === 1 ? "lavora" : "lavorano"} solo in certi periodi.` : ""].filter(Boolean).join(" "),
    prima: vecchie,
  };
}

/** Oltre questi giorni i dati sono vecchi (la stessa soglia del semaforo dei Controlli). */
const GIORNI_VECCHI = 14;
/**
 * I dati sono vecchi? «giro» = da più di 14 giorni nessuno fa il giro; «pacchi» = il giro è stato fatto, ma i pacchi si fermano a più
 * di 14 giorni fa (un giro risulta fatto anche se le letture dei pacchi non sono riuscite); null = no.
 */
export function datiVecchi(giorniDalGiro: number | null, giorniDaiPacchi: number): "giro" | "pacchi" | null {
  if (giorniDalGiro === null || giorniDalGiro > GIORNI_VECCHI) return "giro";
  return giorniDaiPacchi > GIORNI_VECCHI ? "pacchi" : null;
}
export const quantoFa = (giorniDa: number | null): string => (giorniDa === null ? "mai" : giorniDa === 0 ? "nelle ultime 24 ore" : giorniDa === 1 ? "1 giorno fa" : `${giorniDa} giorni fa`);
