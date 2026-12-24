import { domenicaOFestivo, festiviAnno } from "@/domain/costi/festivi";

const GIORNO = 86_400_000;

/**
 * I dati a giorni di una station (pacchi di Amazon, ore di un tracking) si fermano prima della fine del periodo. Un giorno
 * solo in fondo non conta (può essere una domenica o un festivo in cui la station era chiusa), e nemmeno più giorni se sono
 * tutti domeniche o feste nazionali (Natale).
 */
export function siFermaPrima(ultimo: string, finoA: string, station: string): boolean {
  const n = Math.round((Date.parse(finoA) - Date.parse(ultimo)) / GIORNO), feste = festiviAnno(Number(finoA.slice(0, 4))).filter((f) => f.descrizione.startsWith("Nazionale"));
  if (n < 2) return false;
  return Array.from({ length: n }, (_, i) => new Date(Date.parse(finoA) - i * GIORNO).toISOString().slice(0, 10)).some((d) => !domenicaOFestivo(d, station, feste));
}
