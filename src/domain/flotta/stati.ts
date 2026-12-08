/**
 * Quali stati di un veicolo contano, in un solo posto. Sono due misure diverse, con due nomi diversi:
 * - FURGONI PER LE ROTTE (Cruscotto → Capacità): in servizio, in officina e sostitutivi. Il sostitutivo esce davvero
 *   in rotta al posto di un mezzo fermo; i mezzi a uso ufficio non fanno rotte.
 * - VEICOLI IN FLOTTA (Situazione per stazione, costi dei canoni): tutti i non dismessi tranne i sostitutivi, quindi anche
 *   quelli a uso ufficio. Il sostitutivo copre un veicolo già contato e di regola non ha canone.
 * La differenza tra i due numeri = sostitutivi − mezzi a uso ufficio.
 */
export const STATI_FURGONI_ROTTE = ["ATTIVO", "SOSTITUTIVO", "IN_OFFICINA"] as const;
export const STATI_FUORI_FLOTTA = ["DISMESSO", "SOSTITUTIVO"] as const;
/** Frase da mettere accanto ai «Furgoni per le rotte» del Cruscotto. */
export const SPIEGA_DIFFERENZA_FLOTTA = "Diverso da «Veicoli in flotta» di Situazione per stazione, che toglie i sostitutivi e tiene quelli a uso ufficio.";
