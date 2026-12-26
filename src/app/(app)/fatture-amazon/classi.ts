/** Le voci di fattura come si dicono. Il codice (`ND_STANDARD`) resta nei dati, negli Excel e nelle regole di «Rotte previste». */
const NOMI: Record<string, string> = {
  SD_A: "Same day, mattina", SD_B: "Same day, pomeriggio (B)", SD_C: "Same day, pomeriggio (C)", SD_ALTRO: "Same day, altro",
  ND_STANDARD: "Next day", ND_ORDT: "Next day (ORDT)", ND_SWA: "Ritiri SWA (MFN)", ND_CARGOBIKE: "Cargo bike", ND_MICRO: "Micro Oversize",
  EXTRA_CARBURANTE: "Rimborso carburante", EXTRA_BONUS: "Bonus copertura", EXTRA_ABORT: "Tagliate la mattina", EXTRA_TRAINING: "Formazione",
  EXTRA_PDR: "Premio di risultato", EXTRA_INCENTIVI: "Incentivi, pedaggi e parcheggi", EXTRA_ALTRO: "Altro",
};
export const nomeClasse = (classe: string): string => NOMI[classe] ?? classe;
