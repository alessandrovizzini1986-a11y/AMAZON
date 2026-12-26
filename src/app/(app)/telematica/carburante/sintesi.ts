import { giornoBreve } from "./testi";

/** quello che serve della copertura di una flotta (`CoperturaFlotta`) */
type Coperta = { flotta: string; q8: { transazioni: number; ultimoGiorno: string | null }; targa: { giorniScaricati: number; giorniDaScaricare: number } };

/**
 * L'ultimo giorno del file Q8, se il mese è finito e il file si ferma prima (null = arriva in fondo, o il mese non è finito).
 * Un file che finisce uno o due giorni prima può essere solo un fine mese senza rifornimenti: conta da tre giorni in su.
 */
export function fileQ8Corto(q8: Coperta["q8"], mese: string, oggi: string): string | null {
  const [a, m] = mese.split("-").map(Number), giorni = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const giorno = (g: number) => `${mese}-${String(g).padStart(2, "0")}`;
  return oggi > giorno(giorni) && q8.transazioni > 0 && q8.ultimoGiorno && q8.ultimoGiorno < giorno(giorni - 2) ? q8.ultimoGiorno : null;
}

/** Cosa manca al confronto del mese, in parole (null = niente): file Q8 mai caricato o fermo prima della fine, giorni di telematica. */
export function datiMancanti(copertura: Coperta[], mese: string, oggi: string): string | null {
  const senza = copertura.filter((c) => c.q8.transazioni === 0).map((c) => c.flotta);
  const parti = senza.length ? [`manca il file Q8 di ${senza.join(" e di ")}`] : [];
  for (const c of copertura) { const g = fileQ8Corto(c.q8, mese, oggi); if (g) parti.push(`il file Q8 di ${c.flotta} arriva solo al ${giornoBreve(g)}`); }
  if (copertura.some((c) => c.targa.giorniScaricati < c.targa.giorniDaScaricare)) parti.push("mancano giorni del GPS");
  return parti.length ? parti.join(", ") : null;
}

/**
 * La risposta in testa a «Gasolio pagato e gasolio messo», con la copertura nella stessa frase: pochi rifornimenti da guardare su pochi
 * verificabili non vuol dire che è tutto a posto. Sono i numeri delle schede, nessun conto nuovo. I «rifornimenti da guardare»
 * comprendono quelli senza pagamento, che non hanno litri mancanti: per questo i litri si dicono a parte.
 * Le righe archiviate non sono nei numeri: se sono archiviate tutte il mese non è vuoto, e la frase lo dice.
 */
export function fraseCarburante(x: {
  mese: string; anomalie: number; litriMancanti: number; euroMancanti: number; righe: number; nonVerificabili: number; archiviate: number;
  /** targa o flotta scelta («la targa AB123CD», «GLS»); null = tutto il mese */ scelta: string | null;
  /** cosa manca, in parole; null = i dati ci sono tutti */ incompleto: string | null;
}): string {
  const n = (v: number, d = 0) => v.toLocaleString("it-IT", { maximumFractionDigits: d, useGrouping: "always" } as Intl.NumberFormatOptions);
  const di = (testo: string) => (x.incompleto ? `I dati non sono completi (${x.incompleto}). Per ora: ${testo}` : testo[0].toUpperCase() + testo.slice(1));
  if (!x.righe && x.archiviate > 0) return di(`nessun rifornimento da guardare: ${x.archiviate === 1 ? "l'unico è già chiuso" : `sono ${n(x.archiviate)}, tutti già chiusi`}.`);
  if (!x.righe) return x.scelta ? di(`per ${x.scelta} a ${x.mese} non c'è niente da confrontare.`) : `Per ${x.mese} non c'è ancora niente da confrontare.`;
  const verificabili = x.righe - x.nonVerificabili;
  if (!verificabili) return di(`non te lo so dire: ${x.righe === 1 ? "l'unico rifornimento non" : `i rifornimenti sono ${n(x.righe)} e nessuno`} si può verificare.`);
  const trovati = x.anomalie === 0 ? "nessun rifornimento da guardare" : x.anomalie === 1 ? "un rifornimento da guardare" : `${n(x.anomalie)} rifornimenti da guardare`;
  const litri = x.litriMancanti > 0 ? `; ${n(x.litriMancanti, 1)} litri pagati e non entrati nel serbatoio, circa ${n(x.euroMancanti)} €` : "";
  const quanti = `su ${n(x.righe)} (${Math.round((verificabili / x.righe) * 100)}%).`;
  // lo zero vale solo per quelli verificati, e si dice nella stessa frase
  return di(!x.anomalie && !litri ? `${trovati} tra quelli che ho potuto verificare: ${n(verificabili)} ${quanti}` : `${trovati}${litri}. Ho potuto verificare ${verificabili === 1 ? "un rifornimento" : `${n(verificabili)} rifornimenti`} ${quanti}`);
}
