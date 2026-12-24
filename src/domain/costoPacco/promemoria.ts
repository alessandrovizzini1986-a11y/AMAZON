/**
 * Promemoria dell'estrazione del portale Amazon (richiesta del titolare, 9/12/2026: "una notifica ogni volta che devo
 * scaricare"). Il giro si ricorda ogni giorno alle 14 e dopo 3 giorni i Controlli lo segnano da rifare (`giroFermo.ts`): questo
 * avviso della sera, sul telefono, è il richiamo in più e parte quando l'ultimo caricamento ha 7 giorni o più, al massimo
 * una volta ogni 6 giorni. Oltre 45 giorni è urgente: dopo 60 giorni tra due estrazioni il portale ha già perso rotte.
 */
import { giornoRoma } from "@/domain/telematica";
import { giorniDalGiro } from "./giroFermo";

export const OGNI_GIORNI = 7;
export const URGENTE_GIORNI = 45;

export function promemoriaPortale(o: { ora: Date; ultimoImport: Date | null; ultimoAvviso: Date | null }): { titolo: string; testo: string; urgente: boolean } | null {
  const giorni = giorniDalGiro(o.ultimoImport, giornoRoma(o.ora));
  if (giorni !== null && giorni < OGNI_GIORNI) return null;
  if (o.ultimoAvviso && o.ora.getTime() - o.ultimoAvviso.getTime() < 6 * 864e5) return null;
  const urgente = giorni === null || giorni >= URGENTE_GIORNI;
  return {
    titolo: urgente ? "Scarica subito i dati del portale Amazon" : "È ora di scaricare i dati del portale Amazon",
    testo: `${giorni === null ? "Non c'è ancora nessun caricamento." : `Ultimo caricamento ${giorni} giorni fa.`} Su logistics.amazon.it premi il preferito «FleetDSP – Giro portale» (lo trovi in Amazon → Rotte fatte): il sito scarica da solo quello che manca.${urgente ? " Oltre 60 giorni tra due estrazioni le rotte più vecchie si perdono." : ""}`,
    urgente,
  };
}
