/**
 * Malattia: tracking contro certificati, dentro la Verifica tracking (titolare 22/12/2026: «aggiungile alla Verifica degli
 * operations e dell'ufficio»). Il confronto è quello di `controlloGiorni` (src/domain/personale/malattiaTracking.ts), che
 * fino a oggi vedeva solo il titolare: qui diventa righe della verifica, come le altre.
 *
 * Regole:
 * - le righe le calcola **il sito**, mai il browser: i certificati non arrivano al computer di chi fa la verifica;
 * - una riga dice il giorno e cosa non torna, **niente del certificato** (numero, date, prognosi, tipo);
 * - una riga per persona, tipo e blocco di giorni di fila: la chiave non ha numeri che cambiano, così lo stato resta;
 * - solo i dipendenti (i somministrati non sono nel registro dei certificati) e solo fino al giorno della verifica.
 */
import { fraseCertificato, statoCertificato, type ControlloGiorni, type RigaGiorni } from "@/domain/personale/malattiaTracking";
import type { Station } from "./regole";
import type { Richiesta, TipoRichiesta } from "./verifica";

export const TIPI_MALATTIA = ["LAV_MAL", "ASS_MAL", "MAL_CERT"] as const satisfies readonly TipoRichiesta[];
export type TipoMalattia = (typeof TIPI_MALATTIA)[number];
export const eTipoMalattia = (tipo: string): tipo is TipoMalattia => (TIPI_MALATTIA as readonly string[]).includes(tipo);
/** Il tipo scritto nella chiave di una richiesta («mese|station|pop|persona|tipo|riferimento»). */
export const tipoDiChiave = (chiave: string) => chiave.split("|")[4] ?? "";

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dopo = (iso: string) => new Date(Date.parse(`${iso}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);

/** I giorni di fila stanno insieme: [1, 2, 3, 7] → [[1, 2, 3], [7]]. */
export function blocchiDiGiorni(giorni: readonly string[]): string[][] {
  const out: string[][] = [];
  for (const g of [...new Set(giorni)].sort()) {
    const ultimo = out[out.length - 1];
    if (ultimo && dopo(ultimo[ultimo.length - 1]) === g) ultimo.push(g); else out.push([g]);
  }
  return out;
}

const TESTO: Record<TipoMalattia, (uno: boolean, cosa: string) => { testo: string; breve: string }> = {
  MAL_CERT: (uno) => ({
    testo: `nel tracking è segnata malattia, ma per ${uno ? "quel giorno" : "quei giorni"} non risulta un certificato. Se era un'altra assenza va corretto il tracking; se era malattia serve il certificato.`,
    breve: "Malattia nel tracking, ma non risulta un certificato: era un'altra assenza, o manca il certificato?",
  }),
  LAV_MAL: (uno) => ({
    testo: `nel tracking sono segnate ore di lavoro, ma per ${uno ? "quel giorno" : "quei giorni"} risulta un certificato di malattia. Ha lavorato davvero? Se no, nel tracking va messa la malattia.`,
    breve: "Ore di lavoro nel tracking, ma risulta in malattia: ha lavorato davvero?",
  }),
  ASS_MAL: (uno, cosa) => ({
    testo: `nel tracking c'è scritto «${cosa}», ma per ${uno ? "quel giorno" : "quei giorni"} risulta un certificato di malattia. Di regola va messa la malattia: va corretto il tracking, oppure va spiegato perché resta così.`,
    breve: `Nel tracking «${cosa}», ma risulta in malattia: va messa la malattia?`,
  }),
};

/**
 * Dal confronto giorno per giorno alle righe della verifica, per le station chieste e fino al giorno `finoA`.
 * `c` = l'esito di `controlloGiorni` sul mese.
 */
export function richiesteMalattia(c: ControlloGiorni, p: { stations: readonly string[]; finoA: string; salta?: ReadonlySet<string> }): Richiesta[] {
  const out: Richiesta[] = [];
  const aggiungi = (tipo: TipoMalattia, righe: RigaGiorni[]) => {
    for (const r of righe) {
      if (!p.stations.includes(r.station) || !r.cf) continue;
      // `salta` = giorni («cf|giorno») già detti da una riga più grave (malattia nel tracking e rotta su Amazon): non si ripetono
      for (const b of blocchiDiGiorni(r.giorni.filter((g) => g.startsWith(c.mese) && g <= p.finoA && !p.salta?.has(`${r.cf}|${g}`)))) {
        const primo = b[0], ultimo = b[b.length - 1], uno = b.length === 1;
        const periodo = uno ? ddmm(primo) : `${ddmm(primo)}–${ddmm(ultimo)}`;
        const t = TESTO[tipo](uno, r.cosa || "un'altra assenza");
        out.push({
          chiave: `${c.mese}|${r.station}|SIC|${r.cf}|${tipo}|${primo}`, mese: c.mese, station: r.station as Station, pop: "SIC", driver: r.nome, tipo, rif: primo, periodo,
          testo: `${uno ? `il ${ddmm(primo)}` : `dal ${ddmm(primo)} al ${ddmm(ultimo)}`} ${t.testo}`, breve: t.breve,
        });
      }
    }
  };
  aggiungi("LAV_MAL", c.lavoroConCertificato);
  aggiungi("ASS_MAL", c.altraAssenza);
  aggiungi("MAL_CERT", c.senzaCertificato);
  return out;
}

/** Cosa dice la pagina dopo la verifica: fino a che giorno le malattie sono state confrontate, e per quali station no. */
export type EsitoMalattia = {
  righe: number;
  /** fino a che giorno il registro dei certificati permette di dire «manca il certificato» (null = per questo mese non si può dire) */
  giudicatoFinoAl: string | null;
  /** fino a che giorno di rilascio sono arrivati i certificati (si dice sempre: il file nuovo arriva una volta a settimana) */
  certificatiFinoAl: string | null;
  /** station della verifica per cui il sito non ha i giorni del tracking dei dipendenti */
  senzaGiorni: string[];
  /** station della verifica per cui il confronto si è potuto fare */
  conGiorni: number;
};

/** La frase sotto l'esito della verifica. Vuota se non c'è niente da dire. */
export function fraseMalattia(e: EsitoMalattia | null, mese: string): string {
  if (!e) return "Malattie e certificati: questa volta non sono riuscito a fare il confronto. Le righe di prima restano com'erano.";
  if (!e.conGiorni) return "Malattie e certificati: il confronto non c'è, perché manca il tracking dei dipendenti.";
  const pezzi: string[] = [];
  const fineMese = new Date(Date.UTC(Number(mese.slice(0, 4)), Number(mese.slice(5)), 0)).toISOString().slice(0, 10);
  if (!e.giudicatoFinoAl) pezzi.push("Malattie: per questo mese non ho i certificati, quindi non posso dire dove manca.");
  else if (e.giudicatoFinoAl < fineMese) pezzi.push(`Certificati arrivati fino al ${ddmm(e.certificatiFinoAl ?? e.giudicatoFinoAl)}: le malattie cominciate dopo il ${ddmm(e.giudicatoFinoAl)} non le posso ancora giudicare.`);
  else pezzi.push("Malattie confrontate con i certificati di tutto il mese.");
  if (e.senzaGiorni.length) pezzi.push(`Per ${e.senzaGiorni.join(", ")} il confronto non c'è: manca il tracking dei dipendenti.`);
  return pezzi.join(" ");
}

/**
 * I giorni del tracking mandati da un operations. Entrano solo le persone che il sito conosce nelle sue station
 * (`fidati`: organico HR e tracking salvati dall'ufficio); quelle già salvate che non sono tra le sue restano com'erano,
 * così la sua verifica non toglie niente di quello che ha messo l'ufficio.
 */
export function personeFidate<T extends { cf: string }>(mandate: readonly T[], salvate: readonly T[], fidati: ReadonlySet<string>): T[] {
  const nuove = mandate.filter((p) => fidati.has(p.cf.toUpperCase()));
  const viste = new Set(nuove.map((p) => p.cf.toUpperCase()));
  return [...nuove, ...salvate.filter((p) => !fidati.has(p.cf.toUpperCase()) && !viste.has(p.cf.toUpperCase()))];
}

/**
 * Le righe salvate che la verifica può toccare. Dove il confronto delle malattie non si è potuto fare (non riuscito, o
 * station senza i giorni del tracking dei dipendenti) le righe di malattia già salvate restano fuori: altrimenti
 * «sparirebbero da sole» senza che nessuno abbia corretto niente.
 */
export function salvateDaToccare<T extends { chiave: string }>(salvate: readonly T[], esito: EsitoMalattia | null): T[] {
  const fuori = esito ? new Set(esito.senzaGiorni) : null;
  return salvate.filter((x) => !eTipoMalattia(tipoDiChiave(x.chiave)) || (!!fuori && !fuori.has(x.chiave.split("|")[1] ?? "")));
}

/** Il tipo della riga «malattia nel tracking, ma ha consegnato su Amazon»: nasce nel browser (dal controllo con Amazon), non dai certificati. */
export const TIPO_MAL_AMAZON = "MAL_AMZ";

/**
 * Caso scuola del titolare (22/12/2026): nel tracking è segnata malattia, i certificati non ci sono, e quel giorno su Amazon
 * ha consegnato 134 pacchi. La riga nasce dal controllo con Amazon (`richiesteDaAmazon`); qui il sito, che ha i
 * certificati, ci aggiunge se per quel giorno il certificato c'è, non c'è o non è ancora arrivato. Solo per le station
 * chieste e solo per i giorni che nel tracking salvato sono davvero di malattia. `giaDetti` = i giorni senza certificato
 * che questa riga dice già: «malattia senza certificato» non li ripete.
 */
export function conCertificatoAmazon<T extends { chiave: string; station: string; tipo: string; rif: string; testo: string; breve: string }>(c: ControlloGiorni | null, trovate: readonly T[], stations: readonly string[]): { trovate: T[]; giaDetti: Set<string> } {
  const giaDetti = new Set<string>();
  const out = trovate.map((t) => {
    if (t.tipo !== TIPO_MAL_AMAZON || !c || !stations.includes(t.station)) return t;
    const cf = t.chiave.split("|")[3] ?? "", stato = /^[A-Z0-9]{16}$/.test(cf) ? statoCertificato(c, cf, t.rif) : null;
    if (!stato) return t;
    if (stato === "senza") giaDetti.add(`${cf}|${t.rif}`);
    return { ...t, testo: `${t.testo}${fraseCertificato(stato)}`, breve: `${t.breve}${stato === "senza" ? " (non risulta un certificato)" : stato === "coperto" ? " (risulta anche un certificato)" : ""}` };
  });
  return { trovate: out, giaDetti };
}
