/**
 * Le frasi dell'importazione dei PDF (regola dei caricamenti, 18/12/2026: un file letto non deve sembrare caricato). Qui il
 * pulsante che salva non si chiama «Salva»: le fatture entrano nel sito con «Scarica Excel» o «Copia righe», e va detto.
 */
export function fraseDaRegistrare(nuove: number, errori = 0) {
  const lette = nuove === 1
    ? "Una fattura letta, non ancora salvata: entra nel sito quando scarichi o copi le righe."
    : `${nuove} fatture lette, non ancora salvate: entrano nel sito quando scarichi o copi le righe.`;
  return errori ? `${lette} ${maiuscola(nonLetti(errori))}: guarda qui sotto perché.` : lette;
}

const nonLetti = (n: number) => (n === 1 ? "un file non si è potuto leggere" : `${n} file non si sono potuti leggere`);
const maiuscola = (s: string) => s[0].toUpperCase() + s.slice(1);

export function fraseRegistrate(n: number) {
  return n === 0 ? "Nessuna fattura registrata nel sito." : n === 1 ? "1 fattura registrata nel sito." : `${n} fatture registrate nel sito.`;
}

/** Nessuna fattura da salvare: quante il sito le aveva già e quanti file non si sono potuti leggere, senza confondere le due cose. */
export function fraseNienteDaRegistrare(giaNelSito: number, errori: number) {
  if (!errori) return giaNelSito === 1 ? "Niente da salvare: questa fattura il sito ce l'ha già." : "Niente da salvare: queste fatture il sito le ha già.";
  const gia = giaNelSito === 1 ? "una fattura il sito ce l'ha già, " : giaNelSito ? `${giaNelSito} fatture il sito le ha già, ` : "";
  return `Niente da salvare: ${gia}${nonLetti(errori)} (guarda qui sotto perché).`;
}
