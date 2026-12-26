import { bloccato, SOLO_SUPER } from "@/components/navModel";
import { DOMINI, DOMINIO, puntiCiechi, type IdDominio, type RigaRegistro } from "@/domain/completezza";
import { DESTINAZIONI, perChi, type Destinazione, type PerLei } from "@/domain/riconosciFile";
import type { Livello } from "@/domain/semafori";

/**
 * Chi guarda la pagina «Carica un file». Il titolare vede tutto; chi fa il giro del portale (24/12/2026) vede solo i file e i
 * dati le cui pagine può aprire. `apribili` = gli indirizzi delle sue pagine (`pagineApribili`).
 */
export type ChiGuarda = { titolare: boolean; apribili: readonly string[] };
/** Restano del titolare anche se la pagina dove si caricano (Consuntivo) si apre ad altri: niente righe sul payroll. */
const DEL_TITOLARE: { domini: readonly IdDominio[]; file: readonly string[] } = { domini: ["payroll"], file: ["payroll", "payroll-gls"] };
const apre = (chi: ChiGuarda, href: string | null) => !!href && chi.apribili.includes(href.split(/[?#]/)[0]);

/** I dati del registro che questa persona vede, nell'ordine del registro. */
export const dominiVisibili = (chi: ChiGuarda): IdDominio[] => DOMINI.filter((d) => chi.titolare || (apre(chi, d.href) && !DEL_TITOLARE.domini.includes(d.id))).map((d) => d.id);
/** Il registro com'è per il titolare; per gli altri solo le righe dei dati che vedono, e i ruoli al posto dei nomi. */
export function registroVisibile<R extends { righe: RigaRegistro[]; nonLetti: IdDominio[]; responsabili: Partial<Record<IdDominio, string>>; senzaTelepass: string[] }>(r: R, chi: ChiGuarda): R {
  if (chi.titolare) return r;
  const miei = new Set(dominiVisibili(chi));
  return { ...r, righe: r.righe.filter((x) => miei.has(x.dominio)), nonLetti: r.nonLetti.filter((d) => miei.has(d)), responsabili: {}, senzaTelepass: miei.has("pedaggi") ? r.senzaTelepass : [] };
}
/** I file dell'elenco che questa persona vede: quelli che può caricare lei, non quelli che il titolare dà alla sessione di lavoro. */
export const fileVisibili = <F extends { id: string; href: string | null; chi: "tu" | "sessione" | "da solo" }>(file: F[], chi: ChiGuarda): F[] =>
  chi.titolare ? file : file.filter((x) => x.chi !== "sessione" && apre(chi, x.href) && !DEL_TITOLARE.file.includes(x.id));

/** Dove si può portare a mano un file non riconosciuto: solo pagine che la persona apre, con la zona di riserva se c'è. */
export const scelteAMano = (apribili: readonly string[] | null): PerLei<Destinazione>[] => Object.values(DESTINAZIONI).map((d) => perChi(d, apribili)).filter((d) => !d.chiusa);
/** Chi carica un file la cui pagina è chiusa a chi lo ha in mano. */
export const chiLoCarica = (href: string): string =>
  bloccato(href.split(/[?#]/)[0], SOLO_SUPER) ? "Questo lo carica il titolare: dallo a lui." : "Questo lo carica chi segue quella pagina: se non sai chi è, chiedi al titolare.";

/**
 * Sintesi di «Cosa c'è e cosa manca», nella pagina Carica un file (titolare 18/12/2026: «prima la sintesi, il resto si apre»).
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

/** Le parti del sito da mostrare: una senza righe non si mostra, a meno che i suoi dati adesso non si leggano. */
export const gruppiConDati = (s: SintesiRegistro) => s.perGruppo.filter((g) => g.righe > 0 || g.nonLetti > 0);

/** Quante righe hanno il mese oltre la scadenza: la riga «Mancano» in fondo alla griglia dei mesi. */
export const mancantiNelMese = (righe: RigaRegistro[], mese: string) => righe.filter((r) => r.celle[mese]?.stato === "mancante").length;

export const STATI_FILE = { ok: "A posto", indietro: "Da caricare", mai: "Mai caricati", senza: "Senza scadenza", dubbio: "Non controllati" } as const;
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
export const pl = (n: number, uno: string, tanti: string) => `${n.toLocaleString("it-IT", { useGrouping: "always" })} ${n === 1 ? uno : tanti}`;
/** In coda a un elenco accorciato: «», « e un altro», « e altri 3». */
export const eAltri = (n: number) => (n <= 0 ? "" : n === 1 ? " e un altro" : ` e altri ${n}`);
