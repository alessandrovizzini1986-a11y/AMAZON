/**
 * Le impostazioni della pagina Configurazione divise per argomento, con il nome in parole. Il gruppo e il nome di ogni chiave
 * stanno accanto al suo valore di partenza (src/lib/config.ts); qui l'ordine dei gruppi e la regola per metterle in fila.
 */
export const GRUPPI_IMPOSTAZIONI = ["Giro del portale Amazon", "GLS e gli altri appalti", "Furgoni la notte a casa", "Soste del giro", "Riconsegne dei furgoni", "Malattia", "Chi riceve gli avvisi", "Chi fa cosa", "Widget del telefono"] as const;
export type GruppoImpostazioni = (typeof GRUPPI_IMPOSTAZIONI)[number];
/** Le chiavi salvate nel sito che il programma non conosce (più): restano in vista, nessuna si perde. */
export const ALTRE = "Altre";

export type InfoImpostazione = { nome: string; gruppo: GruppoImpostazioni };

/** Le righe salvate, gruppo per gruppo (i vuoti non escono); dentro un gruppo restano nell'ordine in cui arrivano. */
export function perGruppo<T extends { key: string }>(righe: T[], info: Record<string, InfoImpostazione>): { gruppo: string; righe: (T & { nome: string })[] }[] {
  const di = (k: string) => (Object.hasOwn(info, k) ? info[k] : null);
  return [...GRUPPI_IMPOSTAZIONI, ALTRE].map((gruppo) => ({ gruppo, righe: righe.filter((r) => (di(r.key)?.gruppo ?? ALTRE) === gruppo).map((r) => ({ ...r, nome: di(r.key)?.nome ?? r.key })) })).filter((g) => g.righe.length > 0);
}
