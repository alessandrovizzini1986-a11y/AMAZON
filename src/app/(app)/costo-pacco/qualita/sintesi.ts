/**
 * «Dati di Amazon: manca qualcosa?» (ordine del sito, P115): la risposta in testa, dai controlli che la pagina fa già
 * (`controlliQualita`). Le rotte in fattura contro quelle del portale non c'entrano: si contano in modo diverso, non è un controllo.
 */
import type { Anomalia } from "@/lib/costo-pacco/qualita";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { giroFermo, pacchiFermi } from "@/domain/costoPacco/giroFermo";

const elencoE = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);

/** Per tipo di controllo: il titolo nell'elenco e come si dice in una frase (uno, tanti). */
export const NOMI_ANOMALIE: Record<string, { titolo: string; uno: string; tanti: string }> = {
  CONSEGNATI_GT_SPEDITI: { titolo: "Più pacchi consegnati che affidati", uno: "giorno con più pacchi consegnati che affidati", tanti: "giorni con più pacchi consegnati che affidati" },
  PACCHI_SENZA_ROTTE: { titolo: "Pacchi senza rotte", uno: "giorno con pacchi e senza rotte", tanti: "giorni con pacchi e senza rotte" },
  GIORNO_MANCANTE: { titolo: "Giorni senza dati per una station", uno: "giorno senza dati per una station", tanti: "giorni senza dati per una station" },
  PACCHI_ROTTA_ANOMALI: { titolo: "Pacchi per rotta lontani dal solito (oltre il 40%)", uno: "giorno con molti più o molti meno pacchi per rotta", tanti: "giorni con molti più o molti meno pacchi per rotta" },
  DRIVER_NON_QUADRANO: { titolo: "Autisti sommati diversi dalla station (oltre il 2%)", uno: "giorno in cui gli autisti sommati non fanno il totale della station", tanti: "giorni in cui gli autisti sommati non fanno il totale della station" },
  DRIVER_NON_COLLEGATI: { titolo: "Autisti da collegare a una persona", uno: "autista da collegare a una persona", tanti: "autisti da collegare a una persona" },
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
 * La domanda è «manca qualcosa?»: «No» se nessun controllo dà un errore o un avviso; i segnali che sono solo da sapere (per
 * esempio i giorni con molte rotte brevi) si dicono a parte e non fanno un «Sì».
 */
export function rispostaDati(anomalie: Anomalia[], dal?: string, fermiAl?: string | null): { torna: boolean; frase: string; /** cosa non torna, una voce per riga: tutto dentro la frase era un muro di numeri */ cosa: string[]; segnali: string; prima: number } {
  // con `dal` la risposta è sulle ultime settimane: un «No» fisso per i buchi di mesi fa non direbbe niente a nessuno
  const daAllora = dal ? anomalie.filter((a) => !a.data || a.data >= dal) : anomalie;
  // DVN5, DVN6 e DLZ3 lavorano solo in certi periodi: un giorno senza i loro dati non è un buco, si dice e basta
  const figlia = (a: Anomalia) => a.codice === "GIORNO_MANCANTE" && !!a.stazione && dsAmazon(a.stazione) !== a.stazione;
  const recenti = daAllora.filter((a) => !figlia(a)), figlie = [...new Set(daAllora.filter(figlia).map((a) => a.stazione!))].sort();
  const vecchie = perTipo(anomalie.filter((a) => !daAllora.includes(a) && !figlia(a))).filter((x) => x.conta).reduce((t, x) => t + x.quante, 0);
  const tipi = perTipo(recenti);
  const parole = (x: { codice: string; quante: number }) => { const n = NOMI_ANOMALIE[x.codice]; return `${x.quante.toLocaleString("it-IT", { useGrouping: "always" })} ${n ? (x.quante === 1 ? n.uno : n.tanti) : x.codice}`; };
  const no = tipi.filter((x) => x.conta), info = tipi.filter((x) => !x.conta), quando = dal ? "nelle ultime 4 settimane " : "";
  // dati fermi: le «ultime 4 settimane» sono quelle prima di quel giorno, e un «Sì» verde parlerebbe di giorni che non ci sono
  const fermi = fermiAl ? `Sì: mancano i giorni dopo il ${fermiAl}. Nelle 4 settimane prima ${no.length ? "qualcosa non torna:" : "i dati tornano."}` : null;
  return {
    torna: no.length === 0 && !fermi,
    frase: fermi ? fermi : no.length ? `Sì, ${quando}qualcosa non torna:` : `No, ${quando}i dati di Amazon tornano.`,
    cosa: no.map(parole),
    segnali: [info.length ? `Da sapere, ma non è un errore: ${info.map(parole).join(", ")}.` : "", figlie.length ? `${elencoE(figlie)} non ${figlie.length === 1 ? "ha" : "hanno"} dati tutti i giorni: ${figlie.length === 1 ? "lavora" : "lavorano"} solo in certi periodi.` : ""].filter(Boolean).join(" "),
    prima: vecchie,
  };
}

/**
 * I dati sono vecchi? «giro» = i pacchi sono fermi e l'ultimo giro è di tre giorni fa o più; «pacchi» = i pacchi sono fermi
 * anche se il giro è stato fatto (le letture dei pacchi possono non essere riuscite); null = i pacchi ci sono. La soglia è quella di tutto il sito
 * (`giroFermo.ts`).
 */
export function datiVecchi(giorniDalGiro: number | null, pacchiFinoAl: string, oggi: string): "giro" | "pacchi" | null {
  if (!pacchiFermi(pacchiFinoAl, oggi)) return null;
  return giroFermo(giorniDalGiro) ? "giro" : "pacchi";
}
