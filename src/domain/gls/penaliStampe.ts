/** Cerca nelle stampe di ogni giorno i numeri scritti accanto alle penali del mandato (regole in ./penali.ts). Puro. */
import { leggiConsegne, leggiRitiriOrario } from "./lettoriTxt";
import type { RigaStampa } from "./penali";

/** Le righe di una stampa che parlano di uno dei numeri cercati. Il lettore è quello di sempre: i nomi non escono. */
export function righeCercate(bytes: Uint8Array, tipo: "CONSEGNE" | "RITIRI_ORARIO", numeri: ReadonlySet<string>): RigaStampa[] {
  if (tipo === "CONSEGNE") return leggiConsegne(bytes).righe.filter((r) => numeri.has(r.spedizione.toUpperCase())).map((r) => ({ chiave: r.spedizione.toUpperCase(), giorno: r.data, riga: r.riga, sped: null, ...(r.point ? { point: true } : {}), pda: r.pda, zona: null, fatto: r.consegnata, motivo: r.motivo, ora: r.ora }));
  const o = leggiRitiriOrario(bytes);
  return o.righe.flatMap((r) => { const chiave = `${r.n_ritiro.slice(0, 2).toUpperCase()} ${r.n_ritiro.slice(2, 12)}`; return o.data && numeri.has(chiave) ? [{ chiave, giorno: o.data, riga: r.riga, sped: r.spedizione, pda: null, zona: r.zona || null, fatto: r.fatto, motivo: r.motivo, ora: r.ora }] : []; });
}
