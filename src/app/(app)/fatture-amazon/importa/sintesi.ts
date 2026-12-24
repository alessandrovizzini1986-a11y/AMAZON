/**
 * Le frasi dell'importazione dei PDF (regola dei caricamenti, 18/12/2026: un file letto non deve sembrare caricato). Qui il
 * pulsante che salva non si chiama «Salva»: le fatture entrano nel sito con «Scarica Excel» o «Copia righe», e va detto.
 */
export function fraseDaRegistrare(nuove: number) {
  return nuove === 1
    ? "Una fattura letta, non ancora salvata: entra nel sito quando scarichi o copi le righe."
    : `${nuove} fatture lette, non ancora salvate: entrano nel sito quando scarichi o copi le righe.`;
}

export function fraseRegistrate(n: number) {
  return n === 0 ? "Nessuna fattura registrata nel sito." : n === 1 ? "1 fattura registrata nel sito." : `${n} fatture registrate nel sito.`;
}

/** Nessuna fattura da salvare: o il sito le aveva già tutte, o i file non si sono potuti leggere. */
export function fraseNienteDaRegistrare(errori: number) {
  return errori ? "Nessuna fattura da salvare: guarda qui sotto cosa non va in ogni file." : "Niente da salvare: queste fatture il sito le ha già.";
}
