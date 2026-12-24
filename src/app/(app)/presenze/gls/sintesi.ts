import type { TracciaVerificaGls } from "@/domain/percorsi/lavori";

/**
 * La risposta in testa alla Verifica GLS: le presenze tornano? «Sì» si dice solo se tutti i controlli sono stati fatti e
 * arrivano fino al giorno scelto; se manca un file, se il log o i certificati si fermano prima, o se il confronto con i
 * certificati non c'è ancora, si dice che cosa non si è potuto controllare.
 */
export type RispostaGls = { tono: "si" | "no" | "forse"; frase: string; nota: string | null };

const elenco = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Fin dove arriva il log dei giri, rispetto ai giorni con ore lavorate nel file presenze. */
export type CoperturaLog = {
  /** l'ultimo giorno del log, senza andare oltre il giorno scelto; null = fino a quel giorno nel log non c'è niente */ finoAl: string | null;
  /** giorni con ore lavorate dopo la fine del log, e quelli che nel log mancano in mezzo */ dopo: string[]; mancano: string[];
};
export function coperturaLog(lavorati: string[], dateLog: string[], fino: string): CoperturaLog {
  const log = [...new Set(dateLog)].filter((d) => d <= fino).sort(), finoAl = log[log.length - 1] ?? null;
  const fuori = [...new Set(lavorati)].filter((d) => d <= fino && !log.includes(d)).sort();
  return { finoAl, dopo: finoAl ? fuori.filter((d) => d > finoAl) : fuori, mancano: finoAl ? fuori.filter((d) => d < finoAl) : [] };
}
/** Quello che il log non ha permesso di controllare, in parole. Null = c'è tutto. */
export function notaLog(c: CoperturaLog, fino: string): string | null {
  if (!c.finoAl) return `Nel log non c'è nessun giro fino al ${ddmm(fino)}: chi era in giro non l'ho controllato.`;
  return [
    c.dopo.length ? `Il log arriva al ${ddmm(c.finoAl)}: i giorni dopo non li ho controllati.` : "",
    c.mancano.length ? `Nel log ${c.mancano.length === 1 ? `manca il ${ddmm(c.mancano[0])}` : c.mancano.length <= 4 ? `mancano i giorni ${elenco(c.mancano.map(ddmm))}` : `mancano ${c.mancano.length} giorni in cui qualcuno ha lavorato`}: lì non ho controllato chi era in giro.` : "",
  ].filter(Boolean).join(" ") || null;
}

export type CoperturaCertificati = { certificatiFinoAl: string | null; giudicatoFinoAl: string | null; nonGiudicabili: number };
/** Quello che i certificati arrivati non permettono di giudicare. Null = coprono tutto fino al giorno scelto. */
export function notaCertificati(c: CoperturaCertificati, fino: string): string | null {
  if (!c.certificatiFinoAl) return "Non è ancora arrivato nessun certificato: le malattie non le ho potute controllare.";
  if (!c.giudicatoFinoAl) return `I certificati arrivano al ${ddmm(c.certificatiFinoAl)}: le malattie di questo mese non le posso giudicare.`;
  if (c.giudicatoFinoAl < fino) return `I certificati arrivano al ${ddmm(c.certificatiFinoAl)}: le malattie cominciate dopo il ${ddmm(c.giudicatoFinoAl)} non le posso ancora giudicare.`;
  if (c.nonGiudicabili) return `I certificati arrivano al ${ddmm(c.certificatiFinoAl)}, ma ${c.nonGiudicabili === 1 ? "un giorno di malattia non lo posso giudicare: mancano i certificati di quel giorno" : `${c.nonGiudicabili} giorni di malattia non li posso giudicare: mancano i certificati di quei giorni`}.`;
  return null;
}

export type LettoVerificaGls = {
  righe: number; persone: number;
  /** il giorno scelto («Controlla fino al») */ fino: string;
  /** l'ultimo giorno con ore lavorate nel file presenze, senza andare oltre il giorno scelto; null = nessuno */ presenzeFinoAl: string | null;
  /** null = il log non c'è */ log: CoperturaLog | null;
  conTimbrature: boolean;
  /** lo Zucchetti è del mese giusto e ha degli orari scritti */ conOrari: boolean;
  /** «no» = il confronto non si è potuto fare */ malattia: "attesa" | "no" | CoperturaCertificati;
  /**
   * quante persone ha la tabella Badgebox per la sede (`controlloBadgebox`), tutte: conta il mese intero, le timbrature come
   * sono e le ore scritte dall'app, quindi può segnalare giorni che le righe giorno per giorno danno per buoni.
   * «no» = le timbrature ci sono ma quel controllo non si è potuto fare; senza timbrature non si passa
   */ badgebox?: number | "no";
  /** c'è un file presenze più recente che non si è aperto: la risposta è su quello di prima */ superato?: boolean;
};
/** Quante persone da guardare ha la tabella Badgebox: zero anche se le timbrature mancano o quel controllo non si è potuto fare (lo dice la nota). */
const personeBadgebox = (x: LettoVerificaGls) => (x.conTimbrature && typeof x.badgebox === "number" ? x.badgebox : 0);
export function rispostaVerificaGls(x: LettoVerificaGls): RispostaGls {
  const saltati = [x.log ? "" : "chi era in giro", x.malattia === "no" ? "le malattie con i certificati" : "", x.conTimbrature ? "" : "chi timbra", x.conTimbrature && x.badgebox === "no" ? "lo scarto delle ore timbrate nel mese" : "", x.conOrari ? "" : "l'orario di contratto"].filter(Boolean);
  const daSede = personeBadgebox(x);
  const nota = [
    x.superato ? "Vale per il file presenze di prima: quello più recente non sono riuscito ad aprirlo." : "",
    x.presenzeFinoAl && x.presenzeFinoAl < x.fino ? `Nel file le presenze arrivano al ${ddmm(x.presenzeFinoAl)}: per i giorni dopo non lo so dire.` : "",
    x.log ? notaLog(x.log, x.fino) : "",
    x.malattia === "attesa" ? "Sto ancora confrontando le malattie con i certificati." : x.malattia === "no" ? "" : notaCertificati(x.malattia, x.fino),
    saltati.length ? `Non ho controllato ${elenco(saltati)}.` : "",
    daSede ? `Nel controllo Badgebox (timbrature), che conta il mese intero, ${daSede === 1 ? "c'è una persona" : `ci sono ${daSede} persone`} da guardare.` : "",
  ].filter(Boolean).join(" ") || null;
  if (x.righe) return { tono: "no", frase: `No, ${x.righe === 1 ? "c'è una riga" : `ci sono ${x.righe} righe`} da guardare${x.persone ? `, di ${x.persone === 1 ? "una persona" : `${x.persone} persone`}` : ""}`, nota };
  if (!x.presenzeFinoAl) return { tono: "forse", frase: "Non so dirlo: fino a quel giorno nel file presenze non ci sono ore lavorate", nota: null };
  if (daSede) return { tono: "forse", frase: "Nelle righe giorno per giorno non trovo niente da correggere", nota };
  if (nota) return { tono: "forse", frase: "Per ora non trovo niente da correggere", nota };
  return { tono: "si", frase: "Sì, tornano: non c'è niente da correggere", nota: null };
}

/**
 * Quello che resta scritto nel registro di una verifica (mese, fino a che giorno, conteggi): serve ai passi del mese di GLS.
 * Null se non c'è ancora una risposta intera: malattie in attesa, file presenze più recente che non si è aperto, nessuna ora lavorata.
 */
export function tracciaVerificaGls(mese: string, x: LettoVerificaGls): TracciaVerificaGls | null {
  if (!x.presenzeFinoAl || x.superato || x.malattia === "attesa") return null;
  // le persone della tabella Badgebox tolgono anche loro il «Sì» in testa, ma non sono righe: si contano a parte
  // «malattie» è vero solo se la pagina non ha niente da dire sui certificati: la stessa regola della nota sotto la risposta
  return { mese, finoA: x.presenzeFinoAl, righe: x.righe, persone: x.persone, badgebox: personeBadgebox(x), senzaLog: x.log?.mancano.length ?? 0, controlli: { giri: !!x.log?.finoAl && !x.log.dopo.length, malattie: x.malattia !== "no" && !notaCertificati(x.malattia, x.presenzeFinoAl), timbrature: x.conTimbrature, orario: x.conOrari } };
}
