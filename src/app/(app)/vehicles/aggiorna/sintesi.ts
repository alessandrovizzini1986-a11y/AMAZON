/**
 * «Aggiorna da Lista Targhe»: a che punto è ogni file letto. Un file letto non è un file salvato (titolare 18/12/2026): la
 * Lista e le fatture cambiano il sito solo con «Applica sul sito», e la fattura Europcar serve anche al costo del mese, che si
 * salva a parte. Il segno di spunta verde c'è solo quando non resta niente da fare con quel file. Quello che è già stato
 * applicato resta applicato anche se dopo si trascina un altro file.
 */

/**
 * La fattura come costo vero del mese: «no» = non serve a quello, «salvato» = salvata adesso proprio questa, «nel-sito» = il
 * sito il costo di quel mese ce l'aveva già, «manca» = va salvato, «non-so» = non si è potuto controllare.
 */
export type CostoMese = "no" | "salvato" | "nel-sito" | "manca" | "non-so";
export type FileFattura = { nome: string; fornitore: string; righe: number; costo: CostoMese; /** mese della fattura (AAAA-MM), dal nome del file */ mese: string | null; /** i suoi canoni sono già stati applicati */ applicata: boolean };

/** Lo stesso file, anche se preso due volte (qui sopra e nella zona di sotto): nome e peso. */
export const improntaFile = (f: { name: string; size: number }) => `${f.name}|${f.size}`;

/** Una fattura salvata come costo del mese da quando la pagina è aperta. */
export type CostoSalvato = { impronta: string; mese: string };

/** `nelSito`: cosa ha risposto il sito quando il file è stato letto (null = non si sa). */
export function costoDellaFattura(f: { costoMese: boolean; mese: string | null; nelSito: boolean | null }, impronta: string, salvati: CostoSalvato[]): CostoMese {
  if (!f.costoMese) return "no";
  if (salvati.some((s) => s.impronta === impronta)) return "salvato";
  if (f.nelSito || salvati.some((s) => s.mese === f.mese)) return "nel-sito";
  return f.nelSito === null ? "non-so" : "manca";
}

export type Punto = { stato: "da-caricare" | "letto" | "fatto"; testo: string };

export function puntoLista(nome: string | null, applicata: boolean): Punto {
  if (!nome) return { stato: "da-caricare", testo: "" };
  return applicata ? { stato: "fatto", testo: `${nome}, applicata al sito` } : { stato: "letto", testo: `${nome}: letta, non ancora applicata al sito` };
}

const elenco = (f: FileFattura[]) => f.map((x) => `${x.fornitore} (${x.righe})`).join(", ");

export function puntoFatture(fatture: FileFattura[], listaApplicata: boolean): Punto {
  if (!fatture.length) return { stato: "da-caricare", testo: "" };
  const fatte = fatture.filter((f) => f.applicata), nuove = fatture.filter((f) => !f.applicata);
  if (nuove.length) {
    const una = nuove.length === 1;
    const lette = `${elenco(nuove)}: ${una ? "letta, non ancora applicata" : "lette, non ancora applicate"} al sito`;
    return { stato: "letto", testo: [...(fatte.length ? [`${elenco(fatte)}: canoni applicati`] : []), listaApplicata ? `${lette}, per i ${una ? "suoi" : "loro"} canoni serve una nuova «Applica sul sito»` : lette].join("; ") };
  }
  const testo = `${elenco(fatte)}: canoni applicati`;
  if (fatte.some((f) => f.costo === "manca")) return { stato: "letto", testo: `${testo}, ma il costo del mese non è ancora salvato` };
  if (fatte.some((f) => f.costo === "non-so")) return { stato: "letto", testo: `${testo}, ma non so se il costo del mese è già salvato` };
  return { stato: "fatto", testo };
}

/** Cosa dire della fattura Europcar messa tra i file della flotta: a che punto sono i canoni e il costo vero del mese. */
export function avvisoCostoMese(f: Pick<FileFattura, "costo" | "mese" | "applicata">, listaApplicata: boolean) {
  const canoni = f.applicata ? "I canoni sono stati applicati con la Lista Targhe."
    : listaApplicata ? "La Lista è già applicata: per i canoni di questa fattura serve una nuova «Applica sul sito»."
    : "I canoni cambiano solo quando applichi la Lista Targhe.";
  const costo = f.costo === "nel-sito" ? `Il costo di ${f.mese ? f.mese.split("-").reverse().join("/") : "questo mese"} il sito ce l'ha già: salvalo di nuovo solo se la fattura è cambiata.`
    : f.costo === "non-so" ? "Non so se il costo del mese è già salvato."
    : "Il costo vero del mese non è ancora salvato.";
  return `Fattura letta. ${canoni} ${costo}`;
}

/**
 * C'è ancora qualcosa di letto e non salvato? La Lista non applicata, una fattura non applicata (se non è già servita adesso
 * come costo del mese), o i canoni stimati ancora scelti.
 */
export function restaDaSalvare(x: { lista: boolean; listaApplicata: boolean; fatture: FileFattura[]; stimeScelte: number }) {
  return x.stimeScelte > 0 || (x.lista && !x.listaApplicata) || x.fatture.some((f) => !f.applicata && f.costo !== "salvato");
}
