/**
 * La risposta in testa a «Carburante: Q8 e telematica», con la copertura nella stessa frase: poche righe da guardare su poche
 * righe verificabili non vuol dire che è tutto a posto. Sono i numeri delle schede, nessun conto nuovo. Le «righe da guardare»
 * comprendono i rifornimenti senza pagamento, che non hanno litri mancanti: per questo i litri si dicono a parte.
 */
export function fraseCarburante(x: { mese: string; anomalie: number; litriMancanti: number; euroMancanti: number; righe: number; nonVerificabili: number; /** cosa manca, in parole; null = i dati ci sono tutti */ incompleto: string | null }): string {
  const n = (v: number, d = 0) => v.toLocaleString("it-IT", { maximumFractionDigits: d, useGrouping: "always" } as Intl.NumberFormatOptions);
  if (!x.righe) return `Per ${x.mese} non c'è ancora niente da confrontare.`;
  const verificabili = x.righe - x.nonVerificabili, prima = x.incompleto ? `I dati non sono completi (${x.incompleto}). Per ora: ` : "";
  if (!verificabili) return `${prima}${prima ? "non" : "Non"} te lo so dire, nessuna delle ${n(x.righe)} righe si può verificare.`;
  const righe = x.anomalie === 0 ? "nessuna riga da guardare" : x.anomalie === 1 ? "una riga da guardare" : `${n(x.anomalie)} righe da guardare`;
  const litri = x.litriMancanti > 0 ? `; ${n(x.litriMancanti, 1)} litri pagati e non entrati nel serbatoio, circa ${n(x.euroMancanti)} €` : "";
  const testo = `${righe}${litri}, su ${n(verificabili)} righe verificabili di ${n(x.righe)} (${Math.round((verificabili / x.righe) * 100)}%).`;
  return prima ? prima + testo : testo[0].toUpperCase() + testo.slice(1);
}
