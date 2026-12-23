/** Prima di segnare «caricato» si chiede il nome del file (facoltativo). null = ci ha ripensato: non si segna niente. */
export const chiediNomeFile = (nomeStandard: string): string | null =>
  window.prompt(`Nome del file caricato sul portale (facoltativo)\n${nomeStandard ? `Standard: ${nomeStandard}` : ""}`, "");
