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

/** «DER1 e DLO2 (somministrati)»: le station a cui manca il tracking, e quale quando ne manca uno solo. */
function elencoStation(mancano: string[], tutte: Combinazione[]): string {
  const xs = [...new Set(tutte.map((c) => c.station))].flatMap((s) => {
    const sic = mancano.includes(`${s} SIC`), std = mancano.includes(`${s} STD`);
    return sic && std ? [s] : sic ? [`${s} (dipendenti)`] : std ? [`${s} (somministrati)`] : [];
  });
  return xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`;
}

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
    const elenco = elencoStation(mancano, x.combinazioni);
    const testi = {
      gentile: { titolo: `Presenze di ${nomeMese(prima)}: da salvare entro il ${GIORNO_SCADENZA}`, testo: `Manca il tracking salvato di ${elenco}. Si salva in Fine mese, entro il ${GIORNO_SCADENZA}.` },
      urgente: { titolo: `Presenze di ${nomeMese(prima)}: scadono il ${GIORNO_SCADENZA}`, testo: `Manca il tracking salvato di ${elenco}. Salvalo in Fine mese entro il ${GIORNO_SCADENZA}.` },
      scaduto: { titolo: `Presenze di ${nomeMese(prima)}: in ritardo`, testo: `Manca il tracking salvato di ${elenco}: la scadenza del ${GIORNO_SCADENZA} è passata. Salvalo in Fine mese. Finché manca, i costi di ${new Set(mancano.map((k) => k.split(" ")[0])).size === 1 ? "quella" : "quelle"} station restano una stima.` },
    }[g];
    out.push({ gradino: g, mese: prima, mancano, ...testi, push: g !== "gentile", href: `/presenze/fine-mese?mese=${prima}` });
  }
  if (giorno >= GIORNO_META_MESE) {
    const conFile = new Set(x.fileMese);
    const senza = [...new Set(x.combinazioni.map((c) => c.station))].filter((s) => !conFile.has(s));
    if (senza.length) out.push({ gradino: "meta-mese", mese, mancano: senza, push: false, href: "/presenze/archivio",
      titolo: `Presenze di ${nomeMese(mese)}: carica il tracking di metà mese`,
      testo: `${senza.join(", ")} non ${senza.length === 1 ? "ha" : "hanno"} ancora un tracking di ${nomeMese(mese)}. Caricalo in Archivio file: serve alle stime del mese. Non è ancora una scadenza.` });
  }
  return out;
}
