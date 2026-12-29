/**
 * Le impostazioni della pagina Configurazione divise per argomento, con il nome in parole. Il gruppo e il nome di ogni chiave
 * stanno accanto al suo valore di partenza (src/lib/config.ts); qui l'ordine dei gruppi e la regola per metterle in fila.
 */
export const GRUPPI_IMPOSTAZIONI = ["Giro del portale Amazon", "Tariffe di Amazon", "GLS e gli altri appalti", "Furgoni la notte a casa", "Soste del giro", "Lista Targhe", "Riconsegne dei furgoni", "Malattia", "Chi riceve gli avvisi", "Chi fa cosa", "Widget del telefono"] as const;
export type GruppoImpostazioni = (typeof GRUPPI_IMPOSTAZIONI)[number];
/** Cosa si decide in ogni gruppo: la riga che si legge prima di aprirlo. */
const COSA: Record<GruppoImpostazioni, string> = {
  "Giro del portale Amazon": "chi scarica ogni giorno i dati da Amazon, a che ora il sito lo ricorda e cosa si scarica",
  "Tariffe di Amazon": "i prezzi nuovi che Amazon ha scritto, da confrontare con le fatture",
  "GLS e gli altri appalti": "chi carica i file di GLS e cosa conta come rotta o come furgone",
  "Furgoni la notte a casa": "quali station si controllano la sera e quanto vicino a casa conta",
  "Soste del giro": "dopo quanti minuti una sosta si segnala, e in quali station",
  "Lista Targhe": "come leggere le targhe scritte male nel file",
  "Riconsegne dei furgoni": "nome e numero di chi riceve il messaggio WhatsApp delle restituzioni",
  Malattia: "in quali station le malattie brevi ripetute si pagano meno",
  "Chi riceve gli avvisi": "chi riceve ogni promemoria, oltre al titolare",
  "Chi fa cosa": "chi vede i file riservati, chi può chiedere modifiche, chi deve dare ogni dato",
  "Widget del telefono": "acceso o spento",
};
export const cosaGruppo = (gruppo: string): string | null => (Object.hasOwn(COSA, gruppo) ? COSA[gruppo as GruppoImpostazioni] : null);
/** Le chiavi salvate nel sito che il programma non conosce (più): restano in vista, nessuna si perde. */
export const ALTRE = "Altre";

export type InfoImpostazione = { nome: string; gruppo: GruppoImpostazioni };

/** Le righe salvate, gruppo per gruppo (i vuoti non escono); dentro un gruppo restano nell'ordine in cui arrivano. */
export function perGruppo<T extends { key: string }>(righe: T[], info: Record<string, InfoImpostazione>): { gruppo: string; righe: (T & { nome: string })[] }[] {
  const di = (k: string) => (Object.hasOwn(info, k) ? info[k] : null);
  return [...GRUPPI_IMPOSTAZIONI, ALTRE].map((gruppo) => ({ gruppo, righe: righe.filter((r) => (di(r.key)?.gruppo ?? ALTRE) === gruppo).map((r) => ({ ...r, nome: di(r.key)?.nome ?? r.key })) })).filter((g) => g.righe.length > 0);
}
