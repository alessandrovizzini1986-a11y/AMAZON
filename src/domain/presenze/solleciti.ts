/**
 * Solleciti a gradini per il tracking delle presenze (prompt «sito intelligente», fase 4, sul modello del gattino):
 * promemoria gentile, poi urgenza che sale, poi la conseguenza detta chiara. Conta solo l'aggiornamento vero: il tracking
 * salvato con Presenze Amazon → Fine mese (righe di TrackingPersonaMese per station e popolazione); aprire la pagina non basta.
 *
 * Mese scorso (scadenza: il 5 del mese, come il registro di completezza):
 * - giorni 1–2: gentile, solo campanella;
 * - giorni 3–5: urgente, campanella e telefono;
 * - dal 6: scaduto, campanella e telefono, con la conseguenza.
 * Mese in corso, dal 20: promemoria gentile per caricare il file del tracking a metà mese (serve alle stime), solo campanella,
 * solo per le station senza nessun file del mese.
 * Ogni gradino parte una volta sola per mese; quando il tracking c'è, la station esce dall'elenco.
 */
export type Gradino = "gentile" | "urgente" | "scaduto" | "meta-mese";
export type Combinazione = { station: string; gruppo: "SIC" | "STD" };
export type Sollecito = { gradino: Gradino; mese: string; mancano: string[]; titolo: string; testo: string; push: boolean; href: string };

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const meseScorso = (m: string) => { const [a, n] = m.split("-").map(Number); return n === 1 ? `${a - 1}-12` : `${a}-${String(n - 1).padStart(2, "0")}`; };

export const GIORNO_SCADENZA = 5;
export const GIORNO_META_MESE = 20;

export function gradinoDelGiorno(giorno: number): "gentile" | "urgente" | "scaduto" {
  return giorno <= 2 ? "gentile" : giorno <= GIORNO_SCADENZA ? "urgente" : "scaduto";
}

/**
 * I solleciti di oggi. `salvati` = combinazioni station × gruppo con il tracking del mese scorso salvato; `fileMese` = station
 * con almeno un file di tracking del mese in corso caricato in Presenze.
 */
export function solleciti(x: { oggi: string; combinazioni: Combinazione[]; salvati: Combinazione[]; fileMese: string[] }): Sollecito[] {
  const out: Sollecito[] = [];
  const giorno = Number(x.oggi.slice(8, 10)), mese = x.oggi.slice(0, 7), prima = meseScorso(mese);
  const chiave = (c: Combinazione) => `${c.station} ${c.gruppo}`;
  const ok = new Set(x.salvati.map(chiave));
  const mancano = x.combinazioni.map(chiave).filter((k) => !ok.has(k));
  if (mancano.length && giorno <= 15) {
    const g = gradinoDelGiorno(giorno);
    const elenco = mancano.join(", ");
    const testi = {
      gentile: { titolo: `Presenze di ${nomeMese(prima)}: da salvare entro il ${GIORNO_SCADENZA}`, testo: `Manca il tracking salvato di ${elenco}. Si salva in Presenze Amazon → Fine mese; c'è tempo fino al ${GIORNO_SCADENZA}.` },
      urgente: { titolo: `Presenze di ${nomeMese(prima)}: scadono il ${GIORNO_SCADENZA}`, testo: `Ancora da salvare: ${elenco}. Dopo il ${GIORNO_SCADENZA} il mese resta scoperto.` },
      scaduto: { titolo: `Presenze di ${nomeMese(prima)}: in ritardo`, testo: `Il tracking di ${elenco} non è salvato e la scadenza del ${GIORNO_SCADENZA} è passata. Conseguenza: per quelle station il costo per rotta e il conto economico di ${nomeMese(prima)} restano stimati, il confronto con le buste e con le ore di Adecco non si fa, e il registro di completezza lo segna come punto cieco.` },
    }[g];
    out.push({ gradino: g, mese: prima, mancano, ...testi, push: g !== "gentile", href: `/presenze/fine-mese?mese=${prima}` });
  }
  if (giorno >= GIORNO_META_MESE) {
    const conFile = new Set(x.fileMese);
    const senza = [...new Set(x.combinazioni.map((c) => c.station))].filter((s) => !conFile.has(s));
    if (senza.length) out.push({ gradino: "meta-mese", mese, mancano: senza, push: false, href: "/presenze/archivio",
      titolo: `Presenze di ${nomeMese(mese)}: carica il tracking di metà mese`,
      testo: `${senza.join(", ")} non ${senza.length === 1 ? "ha" : "hanno"} ancora un file del tracking di ${nomeMese(mese)}. Caricarlo ora serve alle stime del mese (costi e persone); non è ancora una scadenza.` });
  }
  return out;
}
