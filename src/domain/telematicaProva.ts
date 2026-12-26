/**
 * «Il sito entra nel portale GPS?» dalle prove di collegamento salvate (ordine del sito, 23/12/2026). La risposta viene solo
 * dalla riga dell'accesso (`login`): una lettura non riuscita non vuol dire che il sito non entra, e si dice a parte. La data
 * c'è sempre, perché la prova può essere vecchia. Puro.
 */
export type RigaProva = { chiamata: string; ok: boolean; errore: string | null; eseguitaIl?: string };
export type EsitoCollegamento = {
  stato: "SI" | "NO" | "NON_PROVATO";
  /** quando è stata fatta la prova dell'accesso (undefined = appena fatta, non ancora riletta dal database) */
  il?: string;
  errore: string | null;
  letture: number;
  /** null se il sito non è entrato: le letture rimaste sono di una prova di prima */
  nonRiuscite: number | null;
  /** manca o non si legge l'utente e la password salvati: si rimettono in Portali fornitori */
  credenziali: boolean;
};

export function esitoCollegamento(prove: readonly RigaProva[]): EsitoCollegamento {
  const login = prove.find((p) => p.chiamata === "login"), letture = prove.filter((p) => p.chiamata !== "login");
  if (!login) return { stato: "NON_PROVATO", errore: null, letture: letture.length, nonRiuscite: null, credenziali: false };
  return {
    stato: login.ok ? "SI" : "NO", il: login.eseguitaIl, errore: login.ok ? null : login.errore ?? "Accesso non riuscito.",
    letture: letture.length, nonRiuscite: login.ok ? letture.filter((p) => !p.ok).length : null,
    credenziali: !login.ok && /portali fornitori/i.test(login.errore ?? ""),
  };
}

/**
 * La frase per il portale. `quando` = il giorno già scritto («20/12/2026»); `diOggi` = la prova è di oggi: una prova vecchia dice
 * com'era allora, non se il sito entra adesso.
 */
export function fraseCollegamento(e: EsitoCollegamento, quando: string, diOggi: boolean): string {
  if (e.stato === "NON_PROVATO") return "Non provato: premi «Prova il collegamento».";
  if (e.stato === "NO") return diOggi ? `No, il sito non entra. ${e.errore}` : `No: il ${quando} il sito non è entrato. ${e.errore}`;
  if (!diOggi) return `Il ${quando} il sito entrava. Se entra ancora non lo so: premi «Prova il collegamento».`;
  return `Sì, il sito entra.${e.nonRiuscite ? ` ${e.nonRiuscite === 1 ? "Una lettura" : `${e.nonRiuscite} letture`} su ${e.letture} non ${e.nonRiuscite === 1 ? "è riuscita" : "sono riuscite"}.` : ""}`;
}
