/**
 * «Aggiorna da Lista Targhe»: a che punto è ogni file letto. Un file letto non è un file salvato (titolare 18/12/2026): la
 * Lista e le fatture cambiano il sito solo con «Applica sul sito», e la fattura Europcar serve anche al costo del mese, che si
 * salva a parte. Il segno di spunta verde c'è solo quando non resta niente da fare con quel file.
 */
export type FileFattura = { nome: string; fornitore: string; righe: number; /** si legge anche come fattura del mese (costo vero) */ costoMese: boolean; costoSalvato: boolean };

/** Lo stesso file, anche se preso due volte (qui sopra e nella zona di sotto): nome e peso. */
export const improntaFile = (f: { name: string; size: number }) => `${f.name}|${f.size}`;

export type Punto = { stato: "da-caricare" | "letto" | "fatto"; testo: string };

export function puntoLista(nome: string | null, applicata: boolean): Punto {
  if (!nome) return { stato: "da-caricare", testo: "" };
  return applicata ? { stato: "fatto", testo: `${nome}, applicata al sito` } : { stato: "letto", testo: `${nome}: letta, non ancora applicata al sito` };
}

export function puntoFatture(fatture: FileFattura[], applicata: boolean): Punto {
  if (!fatture.length) return { stato: "da-caricare", testo: "" };
  const quali = fatture.map((f) => `${f.fornitore} (${f.righe})`).join(", ");
  const manca = fatture.some((f) => f.costoMese && !f.costoSalvato);
  if (!applicata) return { stato: "letto", testo: `${quali}: ${fatture.length === 1 ? "letta, non ancora applicata" : "lette, non ancora applicate"} al sito` };
  return manca ? { stato: "letto", testo: `${quali}: canoni applicati, ma il costo del mese non è ancora salvato` } : { stato: "fatto", testo: `${quali}: canoni applicati` };
}

/** Cosa dire della fattura Europcar messa tra i file della flotta, finché non è salvata come costo del mese. */
export function avvisoCostoMese(applicata: boolean) {
  return `Fattura letta. ${applicata ? "I canoni sono stati applicati con la Lista Targhe." : "I canoni cambiano solo quando applichi la Lista Targhe."} Il costo vero del mese non è ancora salvato.`;
}

/**
 * C'è ancora qualcosa di letto e non salvato? Prima di «Applica» la Lista, o una fattura che non sia già servita come costo del
 * mese; dopo, i canoni stimati ancora scelti.
 */
export function restaDaSalvare(x: { lista: boolean; fatture: FileFattura[]; applicata: boolean; stimeScelte: number }) {
  if (x.applicata) return x.stimeScelte > 0;
  return x.lista || x.fatture.some((f) => !(f.costoMese && f.costoSalvato));
}
