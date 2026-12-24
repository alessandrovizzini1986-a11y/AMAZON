import { dsAmazon } from "@/domain/fatture/fatturato";
import { copre, giorni, intervalliFile, rotteGiorno, statoAlla, type FileVersione, type RigaStorico } from "./storico";

/** `rotte` = come «In breve» e Dati Amazon; `conFurgone` = le stesse senza la cargo bike, che non usa un furgone. */
export type PrevisteGiorno = { rotte: number; conFurgone: number };

/**
 * Rotte previste da Amazon per una station in un giorno, dal forecast in uso: lo stesso conto di `rotteForecastSettimana`
 * (`statoAlla` + `giorni` + `rotteGiorno`), con le station figlie dentro la loro (DVN5 e DVN6 in DVN1, DLZ3 in DLZ2).
 * Un giorno che il forecast copre ma non riporta (un festivo) vale zero; null = nessun file arriva a quel giorno per la
 * station (o la station non è di Amazon): il dato manca. Decisione del titolare del 24/12/2026.
 */
export function previsteGiorno(files: FileVersione[], righe: RigaStorico[], station: string, data: string): PrevisteGiorno | null {
  const ds = dsAmazon(station);
  const sue = righe.map((r) => ({ ...r, station: dsAmazon(r.station) })).filter((r) => r.station === ds && r.data === data);
  const coperti = intervalliFile(files, sue);
  if (!files.some((f) => copre(coperti.get(`${f.id}|${ds}`), data))) return null;
  const [g] = giorni(statoAlla(files, sue, "9999-12-31"));
  if (!g) return { rotte: 0, conFurgone: 0 };
  const rotte = rotteGiorno(g);
  return { rotte, conFurgone: rotte - (g.nd - g.ndFurgone) };
}
