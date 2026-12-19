/** Le sole azioni che il giro dal telefono può chiamare con il biglietto: quelle del giro, nient'altro. Puro. */
export const AZIONI_TELEFONO = [
  "pianoGiro", "salvaLottoGiro", "chiudiGiro", "fattureDaPrendere", "registraFattureGiro", "pianoHarmony", "importaHarmony", "registraHarmonyGiro",
] as const;
export type AzioneTelefono = (typeof AZIONI_TELEFONO)[number];
export const eAzioneTelefono = (x: unknown): x is AzioneTelefono => typeof x === "string" && (AZIONI_TELEFONO as readonly string[]).includes(x);
/** Indirizzo fisso delle chiamate del giro dal telefono. */
export const RPC_TELEFONO = "/giro-portale/telefono/rpc";
