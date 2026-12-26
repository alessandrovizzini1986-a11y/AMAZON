import type { Vista } from "@/domain/personale/analisi";
import { MESI_NOMI } from "@/lib/mesi";

/** Quante frasi del riepilogo stanno in testa alla pagina: le altre sono nella scheda «Da dove cominciare». */
export const FRASI_IN_TESTA = 3;

const nome = (m: string) => MESI_NOMI[Number(m.slice(5, 7)) - 1].toLowerCase();

/** Di chi e di che periodo parlano le frasi e i numeri in testa: cambiano con i filtri, quindi si dice sempre. */
export function diChi(vista: Vista, mesi: string[], gls = false): string {
  const chi = gls ? "autisti GLS" : { TOTALE: "dipendenti e somministrati insieme", SIC: "solo i dipendenti (SIC)", STD: "solo i somministrati (STD)" }[vista];
  if (!mesi.length) return `${chi}, nessun mese con i dati`;
  const da = mesi[0], a = mesi[mesi.length - 1];
  if (da === a) return `${chi}, ${nome(a)} ${a.slice(0, 4)}`;
  return `${chi}, da ${nome(da)}${da.slice(0, 4) === a.slice(0, 4) ? "" : ` ${da.slice(0, 4)}`} a ${nome(a)} ${a.slice(0, 4)}`;
}
