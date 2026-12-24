/**
 * Quali stati di un veicolo contano, in un solo posto. Sono due misure diverse, con due nomi diversi:
 * - FURGONI DISPONIBILI PER LE ROTTE (Cruscotto → Capacità, Rotte previste → Storico): vedi `furgoniDisponibili`.
 *   Il sostitutivo esce in rotta al posto di un mezzo guasto, non in più; i mezzi a uso ufficio non fanno rotte.
 * - VEICOLI IN FLOTTA (Situazione per stazione, costi dei canoni): tutti i non dismessi tranne i sostitutivi, quindi anche
 *   quelli a uso ufficio. Il sostitutivo copre un veicolo già contato e di regola non ha canone.
 * 
 */
export const STATI_FURGONI_ROTTE = ["ATTIVO", "SOSTITUTIVO", "IN_OFFICINA"] as const;
export const STATI_FUORI_FLOTTA = ["DISMESSO", "SOSTITUTIVO"] as const;

/**
 * Furgoni che possono uscire in rotta. Ogni sostitutivo copre un mezzo guasto: insieme fanno UN furgone.
 * Nell'anagrafica il mezzo guasto resta quasi sempre «in servizio» (ATTIVO), quindi è già contato: il sostitutivo non aggiunge niente.
 * Solo se il guasto è segnato «in officina» il sostitutivo prende il suo posto: per questo si aggiungono al massimo tanti
 * sostitutivi quanti sono i mezzi in officina. Esempio: 81 in servizio e 15 sostitutivi = 81 disponibili, non 96.
 */
export function furgoniDisponibili(f: { attivi: number; officina: number; sostitutivi: number }): number {
  return f.attivi + Math.min(f.sostitutivi, f.officina);
}
/** Frase per le spiegazioni dei furgoni disponibili. */
export const SPIEGA_DISPONIBILI = "Furgoni in servizio, più i sostitutivi solo se coprono un mezzo segnato in officina: un sostitutivo copre un furgone guasto, non si somma (81 in servizio e 15 sostitutivi = 81).";
