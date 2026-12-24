import { DOMINI, DOMINIO, puntiCiechi, type IdDominio, type RigaRegistro } from "@/domain/completezza";
import type { Livello } from "@/domain/semafori";

/**
 * Sintesi in testa ad Archivio → Caricamenti (titolare 18/12/2026: «prima la sintesi, il resto si apre»).
 * Nessun conto nuovo: si contano le righe che la pagina legge già (registro di completezza e file seguiti).
 */

export const GRUPPI_REGISTRO = ["Persone", "Soldi", "Mezzi"] as const;
export type GruppoRegistro = (typeof GRUPPI_REGISTRO)[number];

export type ContoRegistro = {
  /** righe del registro: un dato per una station */
  righe: number;
  /** righe con almeno un mese oltre la scadenza (punti ciechi) */
  ciechi: number;
  /** righe senza nessun mese oltre la scadenza */
  inRegola: number;
  /** righe con il mese in corso non ancora dovuto (grigio o giallo) */
  attesi: number;
  /** di cui gialle: tracking del mese in corso dal 20, utile alla stima di metà mese */
  utili: number;
};
export type SintesiRegistro = ContoRegistro & {
  /** `nonLetti` = dati di quella parte che adesso non si leggono: le loro righe non sono nei conti */
  perGruppo: (ContoRegistro & { gruppo: GruppoRegistro; nonLetti: number })[];
  /** nomi dei dati con almeno un punto cieco, nell'ordine del registro */
  datiCiechi: string[];
};

function conta(righe: RigaRegistro[], corrente: string): ContoRegistro {
  const ciechi = puntiCiechi(righe).length;
  const stato = (r: RigaRegistro) => r.celle[corrente]?.stato;
  return {
    righe: righe.length, ciechi, inRegola: righe.length - ciechi,
    attesi: righe.filter((r) => stato(r) === "atteso" || stato(r) === "utile").length,
    utili: righe.filter((r) => stato(r) === "utile").length,
  };
}

/** I numeri del registro di completezza: in tutto e per parte del sito. `corrente` = il mese in corso (AAAA-MM). */
export function sintesiRegistro(righe: RigaRegistro[], corrente: string, nonLetti: readonly IdDominio[] = []): SintesiRegistro {
  const conCiechi = new Set(puntiCiechi(righe).map((r) => r.dominio));
  return {
    ...conta(righe, corrente),
    perGruppo: GRUPPI_REGISTRO.map((gruppo) => ({ gruppo, ...conta(righe.filter((r) => DOMINIO[r.dominio]?.gruppo === gruppo), corrente), nonLetti: nonLetti.filter((d) => DOMINIO[d].gruppo === gruppo).length })),
    datiCiechi: DOMINI.filter((d) => conCiechi.has(d.id)).map((d) => d.nome),
  };
}

/** Quante righe hanno il mese oltre la scadenza: la riga «Mancano» in fondo alla griglia dei mesi. */
export const mancantiNelMese = (righe: RigaRegistro[], mese: string) => righe.filter((r) => r.celle[mese]?.stato === "mancante").length;

export const STATI_FILE = { ok: "A posto", indietro: "Indietro", mai: "Mai caricati", senza: "Senza scadenza", dubbio: "Non controllati" } as const;
export type StatoFile = keyof typeof STATI_FILE;
/** Lo stato di un file con una scadenza: indietro = ultimo periodo vecchio; mai = nessun dato; tutto il resto è a posto. */
export const statoFile = (livello: Livello): StatoFile => (livello === "guarda" ? "indietro" : livello === "nd" ? "mai" : "ok");
type PerStato = { stato: Livello; senzaScadenza?: true; nonControllato?: true };
/**
 * Un file senza una scadenza decisa non è mai «indietro» né «mai caricato»: si dice solo fino a dove arriva. «Non controllati» =
 * il registro adesso non ha letto quel dato: non si sa se è in ritardo, quindi non conta né tra gli indietro né tra quelli a posto.
 */
export const statoDi = (x: PerStato): StatoFile => (x.senzaScadenza ? "senza" : x.nonControllato ? "dubbio" : statoFile(x.stato));

/** `tutti` = i file dell'elenco; `conScadenza` = quelli che possono essere a posto, indietro, mai caricati o (adesso) non controllati. */
export type ContoFile = { tutti: number; conScadenza: number; ok: number; indietro: number; mai: number; senza: number; dubbio: number };
/** I file seguiti contati per stato: in tutto e per parte del sito (nell'ordine in cui compaiono). */
export function sintesiFile(file: (PerStato & { gruppo: string })[]): ContoFile & { perGruppo: (ContoFile & { gruppo: string })[] } {
  const di = (xs: PerStato[]): ContoFile => {
    const n = (s: StatoFile) => xs.filter((x) => statoDi(x) === s).length;
    return { tutti: xs.length, conScadenza: xs.length - n("senza"), ok: n("ok"), indietro: n("indietro"), mai: n("mai"), senza: n("senza"), dubbio: n("dubbio") };
  };
  return { ...di(file), perGruppo: [...new Set(file.map((x) => x.gruppo))].map((gruppo) => ({ gruppo, ...di(file.filter((x) => x.gruppo === gruppo)) })) };
}

/** «1 riga», «3 righe». */
export const pl = (n: number, uno: string, tanti: string) => `${n.toLocaleString("it-IT")} ${n === 1 ? uno : tanti}`;
/** In coda a un elenco accorciato: «», « e un altro», « e altri 3». */
export const eAltri = (n: number) => (n <= 0 ? "" : n === 1 ? " e un altro" : ` e altri ${n}`);
