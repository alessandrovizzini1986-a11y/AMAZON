import { domenicaOFestivo, festiviAnno } from "@/domain/costi/festivi";

const GIORNO = 86_400_000;
/** I giorni dopo `ultimo` e fino a `finoA` compreso. */
const giorniDopo = (ultimo: string, finoA: string) => Array.from({ length: Math.max(0, Math.round((Date.parse(finoA) - Date.parse(ultimo)) / GIORNO)) }, (_, i) => new Date(Date.parse(finoA) - i * GIORNO).toISOString().slice(0, 10));

/**
 * I dati a giorni di una station (pacchi di Amazon, ore di un tracking) si fermano prima della fine del periodo. Un giorno
 * solo in fondo non conta (può essere una domenica o un festivo in cui la station era chiusa), e nemmeno più giorni se sono
 * tutti domeniche o feste nazionali (Natale).
 */
export function siFermaPrima(ultimo: string, finoA: string, station: string): boolean {
  const mancano = giorniDopo(ultimo, finoA), feste = festiviAnno(Number(finoA.slice(0, 4))).filter((f) => f.descrizione.startsWith("Nazionale"));
  return mancano.length > 1 && mancano.some((d) => !domenicaOFestivo(d, station, feste));
}

/**
 * Le ore di un tracking arrivano davvero fino al giorno controllato? Più severa di `siFermaPrima`: qui anche un giorno solo di
 * lavoro che manca conta, perché per il monte ore sono ore in meno e quindi un'integrazione che non è vera. In fondo possono
 * mancare solo domeniche, feste nazionali e il patrono della station; il 24 e il 31 dicembre si lavora.
 */
export function arrivaFinoA(ultimo: string, finoA: string, station: string): boolean {
  const feste = festiviAnno(Number(finoA.slice(0, 4))).filter((f) => !f.descrizione.startsWith("Semifestivo"));
  return giorniDopo(ultimo, finoA).every((d) => domenicaOFestivo(d, station, feste));
}
