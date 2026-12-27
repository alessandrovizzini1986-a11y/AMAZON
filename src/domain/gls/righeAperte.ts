/** Dalle stampe di consegne e ritiri, le righe che restano aperte (regole in ./mattina.ts) e i numeri visti quel giorno. Puro. */
import { leggiConsegne, leggiRitiriOrario, type Consegne, type RitiriOrario } from "./lettoriTxt";
import { SENZA_MOTIVO, type RigaAperta } from "./mattina";

export type RigaNuova = Omit<RigaAperta, "rivista" | "rivistaFatto" | "riuscitaIl" | "giacenzaIl">;
/** `viste` = ogni numero della stampa e se è andata a buon fine: chiude le righe rimaste aperte nei giorni prima. `inGiacenza` = quelle con il numero della giacenza. */
export type Aperte = { data: string; genere: RigaAperta["genere"]; righe: RigaNuova[]; viste: Map<string, boolean>; inGiacenza: Set<string> };

/** Un ritiro nelle penali è «E3 1234567890»: sigla della sede e dieci cifre, le altre lettere sono di servizio. */
const chiaveRitiro = (n: string) => `${n.slice(0, 2).toUpperCase()} ${n.slice(2, 12)}`;
export function aperteConsegne(o: Consegne): Aperte | null {
  if (!o.data) return null;
  const viste = new Map<string, boolean>(), inGiacenza = new Set<string>(), righe: RigaNuova[] = [];
  for (const r of o.righe) {
    const chiave = r.spedizione.toUpperCase();
    viste.set(chiave, (viste.get(chiave) ?? false) || r.consegnata);
    if (r.inGiacenza) inGiacenza.add(chiave);
    // con la giacenza aperta la palla è al mittente: non resta niente da fare a noi
    if (!r.consegnata && !r.inGiacenza) righe.push({ data: r.data, genere: "CONSEGNA", riga: r.riga, chiave, pda: r.pda, zona: null, motivo: r.motivo ?? "altro", giacenza: r.daAprire, ora: r.ora });
  }
  return { data: o.data, genere: "CONSEGNA", righe: righe.filter((r) => r.data === o.data), viste, inGiacenza };
}
export function aperteRitiri(o: RitiriOrario): Aperte | null {
  if (!o.data) return null;
  const viste = new Map<string, boolean>(), righe: RigaNuova[] = [], data = o.data;
  for (const r of o.righe) {
    const chiave = chiaveRitiro(r.n_ritiro);
    viste.set(chiave, (viste.get(chiave) ?? false) || r.fatto);
    if (!r.fatto && r.motivo && (r.nap || SENZA_MOTIVO.has(r.motivo))) righe.push({ data, genere: "RITIRO", riga: r.riga, chiave, pda: null, zona: r.zona || null, motivo: r.motivo, giacenza: false, ora: r.ora });
  }
  return { data, genere: "RITIRO", righe, viste, inGiacenza: new Set() };
}
export const aperteDi = (bytes: Uint8Array, tipo: "CONSEGNE" | "RITIRI_ORARIO"): Aperte | null => (tipo === "CONSEGNE" ? aperteConsegne(leggiConsegne(bytes)) : aperteRitiri(leggiRitiriOrario(bytes)));
