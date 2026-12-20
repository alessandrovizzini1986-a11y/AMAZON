/**
 * Harmony nel giro del portale (fase 2, titolare 16/12/2026, docs/portale/PROMPT_giro_harmony_fatture_csv.md): quali ZIP
 * dell'«Esportazione settimanale» chiedere a ogni giro e i controlli prima di salvarli. Regole pure: niente rete né database.
 * La lettura dello ZIP e il salvataggio sono quelli della fase 1 (src/domain/harmony.ts, salvaHarmony).
 */
import { domenicaDi, type FileHarmony } from "./harmony";

/** AppConfig portale.harmony: prova = il giro legge e mostra, senza salvare; attivo = salva; spento = non legge. */
export type ModoHarmony = "spento" | "prova" | "attivo";
export const modoHarmony = (v: string | null | undefined): ModoHarmony => (v === "attivo" || v === "spento" ? v : "prova");

/** Il portale torna indietro di 4 settimane: è il massimo, se le fatture sono in ritardo. */
export const SETTIMANE_INDIETRO = 4;
/** ZIP al massimo per giro (uno ogni 1,5 secondi). Il resto va al giro dopo. */
export const MAX_ZIP_GIRO = 60;

const piu = (giorno: string, n: number) => { const d = new Date(`${giorno}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const giorniTra = (da: string, a: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${da}T12:00:00Z`)) / 86400000);

/** Cosa il sito sa di una settimana di una station. */
export type SettimanaNelSito = {
  stazione: string; domenica: string;
  /** quando è stato estratto l'ultimo file letto (ISO), a mano o dal giro; null = mai letta */
  lettaIl: string | null;
  /** giorni della settimana con rotte provvisorie, escluse da decidere o SWA che mancano: Amazon può ancora cambiarli */
  aperti: number;
  /** già letta bene oggi (dal giro o a mano): in un secondo giro della giornata non si rilegge */
  lettaOggi?: boolean;
};

/**
 * Una settimana è chiusa quando l'ultimo file è stato estratto da martedì della settimana dopo in poi (Amazon ha finito le
 * correzioni dei primi giorni) e nessun giorno è ancora aperto. Finché non è chiusa il giro la rilegge, per 4 settimane.
 */
export const settimanaChiusa = (s: SettimanaNelSito | undefined): boolean => !!s?.lettaIl && s.lettaIl >= `${piu(s.domenica, 9)}T00:00:00.000Z` && s.aperti === 0;

export type LetturaHarmony = { stazione: string; domenica: string; localDate: string; motivo: "in corso" | "da chiudere" | "mai letta" };

/**
 * Gli ZIP da chiedere in questo giro. Harmony serve solo per i giorni che le fatture non hanno ancora chiuso (titolare 16/12/2026:
 * «il numero di rotte dopo 2 settimane mi va a consuntivo con le fatture, a me interessa il dato più veritiero il giorno dopo»):
 * settimana in corso da lunedì (di domenica non ha ancora giorni chiusi) e le settimane prima **non ancora fatturate** per quella
 * station e non chiuse. `fatturatoFinoAl` = ultimo giorno fatturato per station (stessa regola del Cruscotto); una station senza
 * fatture note guarda solo la settimana prima. In prova (niente si salva, quindi niente si chiude): settimana in corso e, fino a
 * martedì, quella prima. `localDate` è il giorno che si passa ad Amazon per scegliere la settimana: oggi per quella in corso, il
 * sabato per le altre.
 */
export function settimaneDaLeggere(oggi: string, stazioni: string[], nelSito: SettimanaNelSito[], modo: ModoHarmony, fatturatoFinoAl: Record<string, string | null | undefined> = {}, max = MAX_ZIP_GIRO): { letture: LetturaHarmony[]; rimandate: number } {
  if (modo === "spento") return { letture: [], rimandate: 0 };
  const corrente = domenicaDi(oggi), giornoSettimana = giorniTra(corrente, oggi);
  const stato = new Map(nelSito.map((s) => [`${s.stazione}|${s.domenica}`, s]));
  const tutte: LetturaHarmony[] = [];
  // prima la settimana in corso di tutte le station, poi le settimane prima dalla più recente
  // una lettura al giorno (titolare 20/12/2026): Harmony dà il giorno prima, rileggerlo nella stessa giornata non porta niente
  const lettaOggi = (stazione: string, domenica: string) => stato.get(`${stazione}|${domenica}`)?.lettaOggi === true;
  if (giornoSettimana >= 1) for (const stazione of stazioni) if (!lettaOggi(stazione, corrente)) tutte.push({ stazione, domenica: corrente, localDate: oggi, motivo: "in corso" });
  for (let k = 1; k <= SETTIMANE_INDIETRO; k++) {
    const domenica = piu(corrente, -7 * k);
    if (modo === "prova" && (k > 1 || giornoSettimana > 2)) break;
    for (const stazione of stazioni) {
      const s = stato.get(`${stazione}|${domenica}`);
      if (s?.lettaOggi) continue;
      if (modo === "attivo") {
        const fatturato = fatturatoFinoAl[stazione];
        // già a consuntivo con le fatture (o station senza fatture note oltre la settimana scorsa): Harmony non serve più
        if (fatturato ? piu(domenica, 6) <= fatturato : k > 1) continue;
        if (settimanaChiusa(s)) continue;
      }
      tutte.push({ stazione, domenica, localDate: piu(domenica, 6), motivo: s?.lettaIl ? "da chiudere" : "mai letta" });
    }
  }
  return { letture: tutte.slice(0, max), rimandate: Math.max(0, tutte.length - max) };
}

/**
 * Controlli sullo ZIP prima di salvarlo: se Amazon risponde con un'altra station o un'altra settimana il file non si salva.
 * Un file con più station va bene se c'è quella chiesta (le rotte mandate in un'altra station restano con la loro).
 */
export function controllaZip(chiesta: Pick<LetturaHarmony, "stazione" | "domenica">, f: Pick<FileHarmony, "stazione" | "settimana" | "giorni">): string | null {
  const stazioni = f.stazione.split(",").filter(Boolean);
  if (!stazioni.includes(chiesta.stazione)) return `Amazon ha dato le rotte di ${stazioni.join(", ") || "nessuna station"} invece di ${chiesta.stazione}: non salvo.`;
  const fuori = f.giorni.filter((g) => domenicaDi(g.data) !== chiesta.domenica);
  if (fuori.length) return `Amazon ha dato la settimana del ${domenicaDi(fuori[0].data).split("-").reverse().join("/")} invece di quella del ${chiesta.domenica.split("-").reverse().join("/")}: non salvo.`;
  return null;
}

/** Il codice dell'azienda dentro la risposta di work-summaries ({giorno: {codice: {…}}}). Resta nel browser: non si salva. */
export function codiceAzienda(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  for (const giorno of Object.values(body as Record<string, unknown>)) {
    if (!giorno || typeof giorno !== "object") continue;
    const k = Object.keys(giorno as object).find((x) => /^amzn1\.flex\.provider\.[A-Za-z0-9.\-]{10,80}$/.test(x));
    if (k) return k;
  }
  return null;
}
