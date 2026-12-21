/**
 * Ramp down dei furgoni: il piano delle riconsegne ai noleggiatori, giorno per giorno (titolare 19/12/2026: «darmi in
 * evidenza giorno dopo giorno e con possibilità di esplodere tutto i furgoni che vanno riconsegnati ogni giorno, in modo
 * da poter con un click copiare un WhatsApp»). Regole pure: nessuna lettura qui. Prompt in
 * docs/flotta-kit/PROMPT_ramp_down_riconsegne.md.
 *
 * Una riga del piano = un giorno, una station, un noleggiatore, una quantità. Due tipi: RESTITUZIONE (il furgone torna al
 * noleggiatore) e SPOSTAMENTO (il furgone resta nostro e va portato in un'altra station): gli spostamenti non entrano
 * mai nel conto dei furgoni restituiti.
 */
import { settimanaAmazon } from "@/lib/costo-pacco/periods";

export type StatoRiconsegna = "DA_FARE" | "FATTO" | "PROBLEMA";
export type TipoRiconsegna = "RESTITUZIONE" | "SPOSTAMENTO";
export type RigaRiconsegna = {
  id: string; giorno: string; station: string; noleggiatore: string; contratto: string | null; quantita: number;
  tipo: TipoRiconsegna; dove: string | null; nota: string | null; targhe: string[];
  stato: StatoRiconsegna; fatti: number | null; esitoNota: string | null;
};

/** Come si scrive il noleggiatore: «ALD LT» quando il contratto serve a distinguerlo, altrimenti il nome e basta. */
export const nomeVoce = (r: Pick<RigaRiconsegna, "noleggiatore" | "contratto">) => (r.noleggiatore === "ALD" && r.contratto ? `ALD ${r.contratto}` : r.noleggiatore);

/** Quanti furgoni di una riga risultano riconsegnati: tutti se è «fatto» senza un numero, altrimenti quelli scritti. */
export const fattiDi = (r: Pick<RigaRiconsegna, "stato" | "fatti" | "quantita">) => (r.stato === "DA_FARE" ? 0 : Math.max(0, Math.min(r.quantita, r.fatti ?? (r.stato === "FATTO" ? r.quantita : 0))));

const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const dt = (g: string) => new Date(g + "T12:00:00Z");
/** «sabato 19 dicembre» */
export const giornoLungo = (g: string) => `${GIORNI[dt(g).getUTCDay()]} ${Number(g.slice(8))} ${MESI[Number(g.slice(5, 7)) - 1]}`;
/** «sab 19/12» */
export const giornoCorto = (g: string) => `${GIORNI[dt(g).getUTCDay()].slice(0, 3)} ${g.slice(8)}/${g.slice(5, 7)}`;
export const distanzaGiorni = (da: string, a: string) => Math.round((dt(a).getTime() - dt(da).getTime()) / 864e5);

export type StationGiorno = { station: string; righe: RigaRiconsegna[]; restituzioni: number; spostamenti: number };
export type GiornoPiano = {
  giorno: string; settimana: number; quando: "passato" | "oggi" | "futuro"; traGiorni: number;
  station: StationGiorno[];
  /** furgoni da restituire ai noleggiatori e furgoni da spostare in un'altra station */
  restituzioni: number; spostamenti: number;
  /** restituiti davvero (solo restituzioni) */
  fatti: number; problemi: number;
  /** tutte le righe hanno un esito */
  chiuso: boolean;
};

const somma = (rs: RigaRiconsegna[], t: TipoRiconsegna) => rs.filter((r) => r.tipo === t).reduce((a, r) => a + r.quantita, 0);

/** Le station in ordine alfabetico, GLS (che non è Amazon) in fondo. */
export const ordineStation = (a: string, b: string) => Number(a === "GLS") - Number(b === "GLS") || a.localeCompare(b);

/** Il piano giorno per giorno, in ordine di data; dentro ogni giorno le station in ordine alfabetico, GLS in fondo. */
export function giorniPiano(righe: RigaRiconsegna[], oggi: string): GiornoPiano[] {
  const giorni = [...new Set(righe.map((r) => r.giorno))].sort();
  return giorni.map((giorno) => {
    const rs = righe.filter((r) => r.giorno === giorno);
    const station = [...new Set(rs.map((r) => r.station))].sort(ordineStation).map((s) => {
      const x = rs.filter((r) => r.station === s);
      return { station: s, righe: x, restituzioni: somma(x, "RESTITUZIONE"), spostamenti: somma(x, "SPOSTAMENTO") };
    });
    const tra = distanzaGiorni(oggi, giorno);
    return {
      giorno, settimana: settimanaAmazon(giorno).settimana, quando: tra < 0 ? "passato" as const : tra === 0 ? "oggi" as const : "futuro" as const, traGiorni: tra, station,
      restituzioni: somma(rs, "RESTITUZIONE"), spostamenti: somma(rs, "SPOSTAMENTO"),
      fatti: rs.filter((r) => r.tipo === "RESTITUZIONE").reduce((a, r) => a + fattiDi(r), 0), problemi: rs.filter((r) => r.stato === "PROBLEMA").length,
      chiuso: rs.every((r) => r.stato !== "DA_FARE"),
    };
  });
}

/** «2 Avis + 2 Autovia»: le voci di una station in un giorno, con le targhe già note e dove vanno portati. */
export function testoVoci(righe: RigaRiconsegna[]): string {
  return righe.map((r) => `${r.quantita} ${nomeVoce(r)}${r.targhe.length ? ` (${r.targhe.length < r.quantita ? "tra cui " : ""}${r.targhe.join(", ")})` : ""}${r.dove ? ` → ${r.dove}` : ""}`).join(" + ");
}

/**
 * Il messaggio WhatsApp per chi segue le riconsegne (il nome sta in Configurazione, non nel codice). Cambia con il
 * giorno: oggi chiede se sono stati restituiti, un giorno passato chiede conferma, un giorno futuro chiede se è tutto
 * organizzato. Gli asterischi sono il grassetto di WhatsApp. Gli spostamenti stanno in un blocco a parte.
 */
export function messaggioWhatsapp(g: GiornoPiano, nome: string | null): string {
  const saluto = `Ciao${nome ? ` ${nome}` : ""},`;
  const rest = g.station.filter((s) => s.restituzioni > 0), spost = g.station.filter((s) => s.spostamenti > 0);
  const quando = `${giornoCorto(g.giorno)}`;
  const apre = g.quando === "oggi" ? `${saluto} oggi (${quando}) sono stati restituiti questi furgoni?`
    : g.quando === "passato" ? `${saluto} ${quando} erano da restituire questi furgoni: sono stati restituiti tutti?`
    : `${saluto} per ${quando} sono previste queste restituzioni:`;
  const righe: string[] = [];
  if (rest.length) {
    righe.push(apre, "");
    for (const s of rest) { const rs = s.righe.filter((r) => r.tipo === "RESTITUZIONE"); righe.push(`*${s.station}* (${s.restituzioni}): ${testoVoci(rs)}`); for (const r of rs) if (r.nota) righe.push(`   ${nomeVoce(r)}: ${r.nota}`); }
    righe.push("", `Totale: ${g.restituzioni} furgon${g.restituzioni === 1 ? "e" : "i"} in ${rest.length} station.`);
  } else righe.push(saluto);
  if (spost.length) {
    righe.push("", g.quando === "futuro" ? "Da spostare (non sono restituzioni):" : "Da spostare (non sono restituzioni), fatto?");
    for (const s of spost) for (const r of s.righe.filter((x) => x.tipo === "SPOSTAMENTO")) righe.push(`*${s.station}*: ${r.quantita} ${nomeVoce(r)}${r.dove ? ` → ${r.dove}` : ""}${r.nota ? ` (${r.nota})` : ""}`);
  }
  righe.push("", g.quando === "futuro" ? "È tutto organizzato?" : "Tutto ok?");
  return righe.join("\n");
}

export type SintesiPiano = {
  restituzioni: number; spostamenti: number; fatti: number; giorni: number;
  oggi: GiornoPiano | null; prossimo: GiornoPiano | null;
  /** giorni passati con righe ancora senza esito */
  daChiudere: GiornoPiano[];
};
export function sintesiPiano(giorni: GiornoPiano[]): SintesiPiano {
  return {
    restituzioni: giorni.reduce((a, g) => a + g.restituzioni, 0), spostamenti: giorni.reduce((a, g) => a + g.spostamenti, 0), fatti: giorni.reduce((a, g) => a + g.fatti, 0), giorni: giorni.length,
    oggi: giorni.find((g) => g.quando === "oggi") ?? null, prossimo: giorni.find((g) => g.quando === "futuro") ?? null,
    daChiudere: giorni.filter((g) => g.quando === "passato" && !g.chiuso),
  };
}

/** Furgoni che il sito vede in una station per un noleggiatore (non dismessi), con le targhe. */
export type FlottaVoce = { station: string; noleggiatore: string; contratto: string | null; targhe: { targa: string; stato: string; contratto: string | null }[] };
export const chiaveVoce = (station: string, noleggiatore: string, contratto: string | null) => `${station}|${noleggiatore.toLowerCase()}|${noleggiatore === "ALD" ? contratto ?? "" : ""}`;

export type ConfrontoFlotta = { station: string; voce: string; piano: number; daFare: number; sulSito: number; restano: number; troppi: boolean; chiave: string };
/**
 * Il piano contro i furgoni del sito, per station e noleggiatore: quanti ne chiede il piano, quanti restano da
 * riconsegnare e quanti il sito ne vede oggi. «Troppi» = restano da riconsegnare più furgoni di quanti il sito ne vede:
 * o il piano sbaglia o la flotta del sito non è aggiornata. Gli spostamenti contano: il furgone deve esserci.
 */
export function confrontoFlotta(righe: RigaRiconsegna[], flotta: FlottaVoce[]): ConfrontoFlotta[] {
  const sito = new Map(flotta.map((f) => [chiaveVoce(f.station, f.noleggiatore, f.contratto), f.targhe.length]));
  const per = new Map<string, ConfrontoFlotta>();
  for (const r of righe) {
    const k = chiaveVoce(r.station, r.noleggiatore, r.contratto);
    const c = per.get(k) ?? { station: r.station, voce: nomeVoce(r), piano: 0, daFare: 0, sulSito: sito.get(k) ?? 0, restano: 0, troppi: false, chiave: k };
    c.piano += r.quantita; c.daFare += r.quantita - (r.tipo === "RESTITUZIONE" ? fattiDi(r) : r.stato === "DA_FARE" ? 0 : r.quantita);
    per.set(k, c);
  }
  return [...per.values()].map((c) => ({ ...c, restano: c.sulSito - c.daFare, troppi: c.daFare > c.sulSito })).sort((a, b) => ordineStation(a.station, b.station) || a.voce.localeCompare(b.voce));
}

/** Targhe scritte a mano: maiuscole, senza spazi dentro, una volta sola. Una targa italiana è 2 lettere, 3 cifre, 2 lettere. */
export function leggiTarghe(testo: string): { targhe: string[]; strane: string[] } {
  const pezzi = [...new Set(testo.toUpperCase().split(/[\s,;]+/).map((x) => x.replace(/[^A-Z0-9]/g, "")).filter(Boolean))];
  return { targhe: pezzi, strane: pezzi.filter((t) => !/^[A-Z]{2}\d{3}[A-Z]{2}$/.test(t)) };
}

/**
 * Le riconsegne in una riga, per le pagine dove si guarda ogni mattina (titolare 21/12/2026: «io la pagina della restituzione
 * non la vedo»: era una scheda dentro Mezzi, e lui entra dalla prima pagina e dai Mezzi in una schermata). Conta solo le
 * restituzioni ai noleggiatori ancora senza esito; gli spostamenti tra station restano nella pagina. `station` = solo quella.
 */
export type RiconsegneInBreve = {
  /** furgoni che tornano oggi e non hanno ancora un esito */
  oggi: number;
  /** furgoni dei giorni passati di cui nessuno ha ancora scritto com'è andata */
  arretrati: number;
  /** il prossimo giorno con restituzioni, dopo oggi */
  prossimo: { giorno: string; furgoni: number } | null;
  /** tutti i furgoni ancora da restituire, da oggi in poi e arretrati */
  restano: number;
};
export function riconsegneInBreve(righe: Pick<RigaRiconsegna, "giorno" | "station" | "tipo" | "quantita" | "stato" | "fatti">[], oggi: string, station?: string | null): RiconsegneInBreve {
  const aperte = righe.filter((r) => r.tipo === "RESTITUZIONE" && r.stato === "DA_FARE" && (!station || r.station === station));
  const somma = (rs: typeof aperte) => rs.reduce((a, r) => a + r.quantita, 0);
  const dopo = [...new Set(aperte.filter((r) => r.giorno > oggi).map((r) => r.giorno))].sort()[0];
  return {
    oggi: somma(aperte.filter((r) => r.giorno === oggi)), arretrati: somma(aperte.filter((r) => r.giorno < oggi)),
    prossimo: dopo ? { giorno: dopo, furgoni: somma(aperte.filter((r) => r.giorno === dopo)) } : null, restano: somma(aperte),
  };
}

/** La frase da mostrare, come la direbbe chi segue i mezzi. Niente da restituire = niente frase. */
export function fraseRiconsegne(b: RiconsegneInBreve): string | null {
  if (!b.restano) return null;
  const f = (n: number) => (n === 1 ? "1 furgone" : `${n} furgoni`);
  const pezzi: string[] = [];
  if (b.oggi) pezzi.push(`Oggi ${b.oggi === 1 ? "torna" : "tornano"} ai noleggiatori ${f(b.oggi)}.`);
  if (b.arretrati) pezzi.push(`Di ${f(b.arretrati)} dei giorni scorsi nessuno ha ancora scritto se ${b.arretrati === 1 ? "è tornato" : "sono tornati"}.`);
  if (b.prossimo) pezzi.push(`${b.oggi ? "Poi" : "Il prossimo rientro è"} ${giornoLungo(b.prossimo.giorno).toLowerCase()}: ${f(b.prossimo.furgoni)}.`);
  return pezzi.join(" ");
}
