/**
 * Il secondo giro della stessa giornata (titolare 20/12/2026: «ha riscaricato le stesse cose, mi aspetto che scarichi solo le
 * cose nuove; se non c'è nient'altro di nuovo mi aspetto che l'app me lo dica»). Ogni dato del portale si rilegge al massimo
 * una volta al giorno (`lettiOggi` nel pianificatore, `lettaOggi` per Harmony); restano le rotte di oggi, che cambiano durante
 * la giornata, e il controllo delle fatture nuove. Qui le frasi: regole pure, niente rete né database.
 */
export type SecondoGiro = {
  /** ora dell'ultimo giro finito bene oggi («14:32»); null = questo è il primo giro della giornata */
  giaFattoAlle: string | null;
  /** letture di dati dei giorni passati fatte in questo giro (mancanti, falliti o rimandati prima) e righe salvate */
  letture: number; righe: number;
  /** rotte di oggi lette adesso e quelle che il sito aveva prima (null = non si sa: nessun giro oggi) */
  rotteOggi: number; rotteOggiPrima: number | null;
  fattureNuove: number;
  /** file di Harmony letti in questo giro */
  harmonyLetti: number;
  /** letture non riuscite (dati, rotte di oggi, fatture, Harmony): con un errore non si dice «niente di nuovo» */
  errori: number;
};

const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" });

/** I dati del portale come si dicono a chi legge: i codici delle fonti (`driver_giorno`) restano nel registro. */
const NOMI_DATI: Record<string, string> = {
  stazione_giorno: "Pacchi per station e giorno", driver_giorno: "Pacchi per autista e giorno", rotte_giorno: "Rotte per giorno", rotte_oggi: "Rotte di oggi",
  stazione_settimana: "Pacchi per station e settimana", driver_settimana: "Pacchi per autista e settimana",
  qualita_stazione_settimana: "Voti di Amazon alla station", qualita_driver_settimana: "Voti di Amazon agli autisti", sicurezza_stazione_settimana: "Sicurezza dei furgoni",
  fatture: "Fatture", harmony: "Rotte e km pagati (Harmony)", harmony_prova: "Rotte e km pagati (Harmony, in prova)",
};
export const nomeDato = (fonte: string): string => NOMI_DATI[fonte] ?? fonte;

/** «Rotte di oggi: 404, come prima.» / «…: 410, 6 in più di prima.» / senza un prima: solo il numero. */
export function fraseRotteOggi(adesso: number, prima: number | null): string {
  if (prima === null) return `Rotte di oggi: ${n(adesso)}.`;
  const d = adesso - prima;
  return `Rotte di oggi: ${n(adesso)}, ${d === 0 ? "come prima" : `${n(Math.abs(d))} in ${d > 0 ? "più" : "meno"} di prima`}.`;
}

/** Dopo un giro già fatto oggi non è arrivato niente: nessun dato che mancava, stesse rotte di oggi, nessuna fattura, niente da Harmony. */
export const nienteDiNuovo = (g: SecondoGiro): boolean =>
  !!g.giaFattoAlle && g.letture === 0 && g.fattureNuove === 0 && g.harmonyLetti === 0 && g.errori === 0 && g.rotteOggiPrima !== null && g.rotteOggi === g.rotteOggiPrima;

/** La riga che il giro scrive appena sa cosa c'è da fare, quando oggi un giro è già stato fatto. */
export function fraseApertura(giaFattoAlle: string, letture: number): string {
  return letture
    ? `Il giro di oggi è già stato fatto alle ${giaFattoAlle}: leggo solo quello che mancava (${letture === 1 ? "1 lettura" : `${n(letture)} letture`}), le rotte di oggi e le fatture nuove.`
    : `Il giro di oggi è già stato fatto alle ${giaFattoAlle}: i dati dei giorni passati sono già nel sito. Guardo solo le rotte di oggi e se ci sono fatture nuove.`;
}

/**
 * Le prime frasi di fine giro quando oggi un giro era già stato fatto. Niente di nuovo: lo dice e basta. Altrimenti dice cosa è
 * arrivato dopo il giro di prima. Le frasi su fatture e Harmony le aggiunge chi chiama, come nel primo giro.
 */
export function frasiSecondoGiro(g: SecondoGiro): string[] {
  if (!g.giaFattoAlle) return [];
  if (nienteDiNuovo(g)) return [
    `Niente di nuovo dal giro delle ${g.giaFattoAlle}: nel sito c'era già tutto.`,
    `Ho guardato solo le rotte di oggi (${n(g.rotteOggi)}, come prima) e le fatture (nessuna nuova).`,
  ];
  return [
    `Giro finito. Dopo quello delle ${g.giaFattoAlle} ho letto solo quello che mancava o è cambiato.`,
    fraseRotteOggi(g.rotteOggi, g.rotteOggiPrima),
    g.letture ? `Dati che mancavano: ${g.letture === 1 ? "1 lettura" : `${n(g.letture)} letture`}, ${n(g.righe)} righe salvate.` : "Dati dei giorni passati: già tutti nel sito.",
  ];
}

/**
 * Una lettura non riuscita si riprova **una volta sola, alla fine dello stesso giro** (titolare 22/12/2026, dopo un giro in cui
 * la pagina di Amazon non aveva risposto alla prima domanda e subito dopo a tutte le altre): solo se Amazon non ha risposto
 * (stato 0) o il portale ha dato un errore suo (5xx). Un blocco (login, captcha, 403) non si riprova mai: lì il giro si ferma.
 * Gli altri errori (4xx) non cambiano riprovando un minuto dopo.
 */
export const siRiprova = (r: { status: number; blocco?: string }): boolean => !r.blocco && (r.status === 0 || r.status >= 500);

/** La frase di fine giro sulle letture riprovate e riuscite; quelle rimaste fallite le dice la frase degli errori. */
export function fraseRiprovate(riuscite: number): string {
  if (riuscite <= 0) return "";
  return riuscite === 1 ? "Una lettura non aveva risposto: l'ho riprovata alla fine ed è andata bene." : `${n(riuscite)} letture non avevano risposto: le ho riprovate alla fine e sono andate bene.`;
}
