/**
 * L'app Android «FleetDSP Giro» e il sito: come il sito capisce che versione dell'app ha davanti e cosa le dice a fine giro.
 * L'app non legge le pagine: sa come è andata dall'ancora dell'indirizzo. Dalla versione 2 (titolare 21/12/2026, «rifai
 * l'app con la striscia giusta») il codice dentro l'app dice la versione nel saluto iniziale (`app` nel messaggio «ciao») e
 * l'app conosce anche «niente»: giro finito senza niente di nuovo. La versione 1 non lo dice e conosce solo «fine» e
 * «fermato»: a lei «niente» non si manda mai, altrimenti resterebbe su «Giro in corso». Regole pure.
 * (Provato e scartato: mettere la versione nel nome del browser della finestra del sito. Una finestra aperta dalla pagina
 * di Amazon parte con il nome del browser di quella pagina, e al sito non arrivava.)
 */
export type AncoraApp = "fine" | "niente" | "fermato";

/** La versione dell'app dal saluto del codice che porta dentro. Senza il campo (o con un valore strano) è la versione 1. */
export function versioneAppDaSaluto(app: unknown): number {
  const n = Number(app);
  return Number.isInteger(n) && n >= 1 && n <= 9999 ? n : 1;
}

/** L'ancora da mettere nell'indirizzo a fine giro, per la versione dell'app che c'è davanti. */
export function ancoraApp(riuscito: boolean, nienteDiNuovo: boolean, versioneApp: number): AncoraApp {
  if (!riuscito) return "fermato";
  return nienteDiNuovo && versioneApp >= 2 ? "niente" : "fine";
}

/** C'è nel sito un'app più nuova di quella aperta? `ultima` = versione del file da scaricare (null = non si sa). */
export const appDaAggiornare = (versioneApp: number, ultima: number | null | undefined): boolean => !!ultima && ultima > versioneApp;

/**
 * A che punto è una persona con l'app: i tre fatti che il sito vede da sé nel registro delle azioni (scaricata, aperta,
 * giro finito). Contano solo per la versione che si scarica adesso: con un'app nuova nel sito i passi si riaprono, e
 * `aggiornamento` dice che la persona aveva già quella di prima (non è una prima installazione). Una riga senza versione
 * è della 1. Le righe arrivano dalla più recente.
 */
export type StatoApp = { scaricata: string | null; aperta: string | null; giro: string | null; aggiornamento: boolean };
export const AZIONI_APP = ["app.android.scaricata", "app.android.aperta", "app.android.giro"] as const;

const quando = (d: Date | null | undefined) => (d ? d.toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" }) : null);

export function statoDaRegistro(righe: { action: string; createdAt: Date; versione: number }[], versione: number): StatoApp {
  const di = (a: string) => quando(righe.find((r) => r.action === a && r.versione >= versione)?.createdAt);
  const scaricata = di(AZIONI_APP[0]), aperta = di(AZIONI_APP[1]), giro = di(AZIONI_APP[2]);
  // se l'app di questa versione si è già collegata, la persona ce l'ha: niente avviso, da dovunque l'abbia presa
  return { scaricata, aperta, giro, aggiornamento: !aperta && righe.some((r) => r.versione < versione) };
}
