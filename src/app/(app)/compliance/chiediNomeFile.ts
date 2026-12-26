/** Prima di segnare «caricato» si chiede il nome del file (facoltativo). null = ci ha ripensato: non si segna niente. */
export const chiediNomeFile = (nomeStandard: string): string | null =>
  window.prompt(`Come si chiama il file che hai caricato? Se non lo sai lascia vuoto.${nomeStandard ? `\nDi solito: ${nomeStandard}` : ""}`, "");
