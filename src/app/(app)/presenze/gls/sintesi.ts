/**
 * La risposta in testa alla Verifica GLS: le presenze tornano? «Sì» si dice solo se tutti i controlli sono stati fatti; se
 * manca un file, o il confronto con i certificati non c'è ancora, si dice che cosa non si è potuto controllare.
 */
export type RispostaGls = { tono: "si" | "no" | "forse"; frase: string; nota: string | null };

const elenco = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

export function rispostaVerificaGls(x: {
  righe: number; persone: number;
  /** nel file presenze c'è almeno un giorno compilato */ compilato: boolean;
  conLog: boolean; conTimbrature: boolean;
  /** lo Zucchetti è del mese giusto e ha degli orari scritti */ conOrari: boolean;
  malattia: "attesa" | "ok" | "no";
}): RispostaGls {
  const saltati = [x.conLog ? "" : "chi era in giro", x.malattia === "no" ? "le malattie con i certificati" : "", x.conTimbrature ? "" : "chi timbra", x.conOrari ? "" : "l'orario di contratto"].filter(Boolean);
  const nota = [
    x.malattia === "attesa" ? "Sto ancora confrontando le malattie con i certificati." : "",
    saltati.length ? `Non ho controllato ${elenco(saltati)}.` : "",
  ].filter(Boolean).join(" ") || null;
  if (x.righe) return { tono: "no", frase: `No, ${x.righe === 1 ? "c'è una riga" : `ci sono ${x.righe} righe`} da guardare${x.persone ? `, di ${x.persone === 1 ? "una persona" : `${x.persone} persone`}` : ""}`, nota };
  if (!x.compilato) return { tono: "forse", frase: "Non so dirlo: nel file presenze non ci sono ancora ore lavorate", nota: null };
  if (nota) return { tono: "forse", frase: "Per ora non trovo niente da correggere", nota };
  return { tono: "si", frase: "Sì, tornano: non c'è niente da correggere", nota: null };
}
