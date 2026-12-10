/**
 * Il gattino del censimento SIM (titolare 10/12/2026): un tamagotchi che vive nel sito di chi coordina il censimento
 * (AppConfig `telefoni.censimento.utenti`, oggi Sara) per spingerla ad aggiornare il censimento ogni settimana fino alla
 * fine del giro. Puro: lavora su date e numeri, nel server, nel browser e nei test.
 *
 * Regole:
 * - Nasce all'inizio di un giro (14/12 e 14/06, `giroCensimento`) e chiede il nome. Il primo timer parte il 16 alle
 *   00:00 (16/12, 16/06): due giorni di cuscinetto, prima scadenza il 23 alle 00:00 (`inizioTimer`).
 * - Mangia quando il file caricato porta almeno un aggiornamento vero rispetto al sito (`contaNovita`: lo stesso file
 *   ricaricato non lo sfama) o quando chi lo ha fa avanzare il lavoro nella pagina del censimento (un passo di
 *   chiusura su un numero). Allora ha 7 giorni di energia.
 * - Energia sopra 3 giorni felice, poi affamato, ultime 24 ore critico, a zero muore.
 * - Da morto si rianima al massimo 2 volte per giro: rianimato ha 24 ore. Alla terza morte se ne va per sempre (per
 *   quel giro resta una targhetta nella pagina del censimento; al giro dopo arriva un gattino nuovo).
 * - Pausa: il timer si ferma nei festivi fissi (25 e 26 dicembre, 1 e 6 gennaio) e quando il titolare accende la
 *   pausa ferie; il tempo in pausa non conta.
 * - Vittoria anticipata: appena il censimento è completo (`censimentoCompleto`: tutte le SIM delle schede con un uso
 *   valido e nessun conflitto aperto) mentre è vivo, è adottato subito: niente più fame fino al giro dopo, quando la
 *   sfida riparte con lo stesso gattino.
 * - La scadenza del giro (15/01 o 15/07) è il termine massimo: se a fine giornata il censimento non è completo, la
 *   partita del giro è persa e il gattino se ne va.
 * - Avviso di fame quando l'energia scende sotto il 25% (circa 42 ore), una volta per pasto (`daAvvisare`).
 */
import { giroCensimento } from "./censimentoSim";

export const GIORNI_PASTO = 7;
export const ORE_RIANIMATO = 24;
export const VITE = 2;
export const SOGLIA_AVVISO = 0.25;
const ORA = 36e5, GIORNO = 24 * ORA, SETTIMANA = GIORNI_PASTO * GIORNO;
/** Festivi fissi in cui il timer si ferma (mese-giorno, ora di Roma). */
export const FESTIVI = ["12-25", "12-26", "01-01", "01-06"];

export type Gattino = {
  nome: string | null;
  /** inizio del giro a cui si riferisce la sfida (2026-12-14, 2027-06-14…) */
  giro: string;
  /** da quando corre il timer di questo pasto (nel futuro prima del 16 del primo mese) */
  ultimoPasto: Date;
  /** quanto dura questo pasto: 7 giorni, 24 ore dopo una rianimazione */
  durataOre: number;
  rianimazioni: number;
  /** giro in cui è stato adottato (censimento completato da vivo) */
  vintoGiro: string | null;
  /** adottato almeno una volta: alla sfida dopo porta il fiocco */
  adottato: boolean;
  pasti: number;
  aggiornamenti: number;
  /** pausa ferie accesa dal titolare: da quando */
  pausaDal: Date | null;
  /** secondi di pausa ferie già passati durante questo pasto */
  pausaSec: number;
  /** avviso di fame già mandato per questo pasto */
  avvisoFameIl: Date | null;
  /** quota di SIM censite (0–1) all'ultimo caricamento */
  avanzamento: number | null;
};

export type Stato = "SENZA_NOME" | "FELICE" | "AFFAMATO" | "CRITICO" | "PAUSA" | "MORTO" | "ADDIO" | "ADOTTATO";

export const NOME_STATO: Record<Stato, string> = {
  SENZA_NOME: "Appena arrivato", FELICE: "Pancia piena", AFFAMATO: "Ha fame", CRITICO: "Sta male: ha bisogno di mangiare subito",
  PAUSA: "In pausa: il timer è fermo", MORTO: "Morto di fame (si può rianimare)", ADDIO: "Se n'è andato per sempre", ADOTTATO: "Adottato: è tuo per sempre",
};

/** Mezzanotte di Roma di un giorno (dicembre-marzo +01:00, giugno-luglio +02:00: bastano per i giri). */
const mezzanotte = (d: string) => Date.parse(`${d}T00:00:00${["04", "05", "06", "07", "08", "09", "10"].includes(d.slice(5, 7)) ? "+02:00" : "+01:00"}`);
const giornoRoma = (t: number) => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });

/** Il primo timer di un giro parte il 16 alle 00:00 (due giorni dopo l'inizio). */
export const inizioTimer = (giro: string) => new Date(mezzanotte(giro) + 2 * GIORNO);

/** Il gattino arriva 3 giorni prima dell'inizio del giro (11/12 e 11/06): consegna l'incarico e si fa battezzare. */
export const GIORNI_PRIMA = 3;
/** Il giro di adesso, contando l'arrivo del gattino 3 giorni prima dell'inizio; null = nessun giro ancora. */
export function giroDelGattino(ora: Date): string | null {
  const tra = giornoRoma(ora.valueOf() + GIORNI_PRIMA * GIORNO);
  const g = giroCensimento(tra);
  return tra >= g.inizio ? g.inizio : null;
}

/** Fine del giro: la mezzanotte (ora di Roma) dopo la scadenza, 16/01 o 16/07. */
export function fineGiro(giro: string): Date {
  return new Date(mezzanotte(giroCensimento(giro).scadenza) + GIORNO);
}

/** È un festivo fisso (timer fermo)? */
export const festivo = (ora: Date) => FESTIVI.includes(giornoRoma(ora.valueOf()).slice(5));

/** Millisecondi di festivi fissi tra due istanti. */
export function msFestivi(a: number, b: number): number {
  if (b <= a) return 0;
  let tot = 0;
  for (let d = giornoRoma(a - GIORNO); ; ) {
    const s = mezzanotte(d), e = s + GIORNO;
    if (s >= b) break;
    if (FESTIVI.includes(d.slice(5))) tot += Math.max(0, Math.min(e, b) - Math.max(s, a));
    d = giornoRoma(e + ORA);
  }
  return tot;
}

/** Tempo che conta davvero da quando ha mangiato: senza festivi e senza pausa ferie. */
export function tempoAttivo(g: Gattino, ora: Date): number {
  const fine = g.pausaDal && g.pausaDal < ora ? g.pausaDal.valueOf() : ora.valueOf();
  const da = g.ultimoPasto.valueOf();
  if (fine <= da) return 0;
  return Math.max(0, fine - da - msFestivi(da, fine) - g.pausaSec * 1000);
}

/** Energia che resta, in millisecondi. */
export const energiaResta = (g: Gattino, ora: Date) => g.durataOre * ORA - tempoAttivo(g, ora);
/** Energia da 0 a 1 (barra): 1 = appena mangiato. */
export const energia = (g: Gattino, ora: Date) => Math.max(0, Math.min(1, energiaResta(g, ora) / SETTIMANA));
/** Il timer è fermo adesso (festivo o pausa ferie)? */
export const inPausa = (g: Gattino, ora: Date) => !!g.pausaDal || festivo(ora);
/** Il timer non è ancora partito (prima del 16)? */
export const timerNonPartito = (g: Gattino, ora: Date) => ora < g.ultimoPasto;

/** Quando muore di fame se nessuno lo nutre (i festivi in mezzo spostano la scadenza; con la pausa accesa: da quando si spegne). */
export function scadenzaDi(g: Gattino, ora: Date): Date {
  const resta = energiaResta(g, ora);
  const da = Math.max(ora.valueOf(), g.ultimoPasto.valueOf());
  let t = da + Math.max(0, resta);
  for (let i = 0; i < 12; i++) { const n = da + Math.max(0, resta) + msFestivi(da, t); if (n === t) break; t = n; }
  return new Date(t);
}

/** Il censimento è finito: tutte le SIM delle schede con un uso valido e nessun conflitto aperto. */
export const censimentoCompleto = (q: { tutteComplete: boolean; schede: unknown[]; conflitti: unknown[] }) =>
  q.tutteComplete && q.schede.length > 0 && q.conflitti.length === 0;

/** Lo stato adesso. */
export function statoDi(g: Gattino, ora: Date): Stato {
  if (g.vintoGiro === g.giro) return "ADOTTATO";
  if (ora >= fineGiro(g.giro)) return "ADDIO";
  if (!g.nome) return "SENZA_NOME";
  const resta = energiaResta(g, ora);
  if (resta <= 0) return g.rianimazioni < VITE ? "MORTO" : "ADDIO";
  if (inPausa(g, ora)) return "PAUSA";
  if (resta <= ORE_RIANIMATO * ORA) return "CRITICO";
  if (resta <= 3 * GIORNO) return "AFFAMATO";
  return "FELICE";
}
const vivo = (s: Stato) => s === "SENZA_NOME" || s === "FELICE" || s === "AFFAMATO" || s === "CRITICO" || s === "PAUSA";

/** Un gattino nuovo (o la sfida di un giro nuovo con lo stesso gattino, se non se n'era andato). */
export function nuovoGiro(prima: Gattino | null, giro: string, ora: Date): Gattino {
  const tiene = prima && statoDi(prima, ora) !== "ADDIO" ? prima : null;
  return {
    nome: tiene?.nome ?? null, giro, ultimoPasto: new Date(Math.max(ora.valueOf(), inizioTimer(giro).valueOf())), durataOre: GIORNI_PASTO * 24,
    rianimazioni: 0, vintoGiro: null, adottato: tiene?.adottato ?? false, pasti: 0, aggiornamenti: 0, pausaDal: null, pausaSec: 0, avvisoFameIl: null, avanzamento: tiene?.avanzamento ?? null,
  };
}

/** Il nome. Il timer corre dal 16 del primo mese (`nuovoGiro`), o da adesso se lo battezzi dopo. */
export function battezza(g: Gattino, nome: string, ora: Date): Gattino {
  const n = nome.replace(/\s+/g, " ").trim().slice(0, 24);
  if (!n) throw new Error("Scrivi un nome");
  return g.nome ? { ...g, nome: n } : { ...g, nome: n, ultimoPasto: new Date(Math.max(ora.valueOf(), g.ultimoPasto.valueOf())), pausaSec: 0, pausaDal: g.pausaDal ? ora : null };
}

export type Pasto = { mangiato: boolean; motivo: "MANGIATO" | "NIENTE_DI_NUOVO" | "MORTO" | "ADOTTATO"; aggiornamenti: number; da?: "file" | "lavoro" };

/** Pasto pieno: 7 giorni da adesso (la pausa ferie, se accesa, resta accesa). */
const pieno = (g: Gattino, ora: Date): Gattino => ({ ...g, ultimoPasto: ora, durataOre: GIORNI_PASTO * 24, pausaSec: 0, pausaDal: g.pausaDal ? ora : null, avvisoFameIl: null });

/** Un aggiornamento: mangia solo se è vivo e c'è almeno una novità vera. */
export function nutri(g: Gattino, aggiornamenti: number, ora: Date): { gattino: Gattino; pasto: Pasto } {
  const s = statoDi(g, ora);
  if (s === "ADOTTATO") return { gattino: { ...g, aggiornamenti: g.aggiornamenti + aggiornamenti }, pasto: { mangiato: aggiornamenti > 0, motivo: "ADOTTATO", aggiornamenti } };
  if (!vivo(s)) return { gattino: g, pasto: { mangiato: false, motivo: "MORTO", aggiornamenti } };
  if (aggiornamenti <= 0) return { gattino: g, pasto: { mangiato: false, motivo: "NIENTE_DI_NUOVO", aggiornamenti: 0 } };
  // prima del 16 (timer non ancora partito) mangiare non accorcia il regalo iniziale
  const base = timerNonPartito(g, ora) ? g : pieno(g, ora);
  return { gattino: { ...base, pasti: g.pasti + 1, aggiornamenti: g.aggiornamenti + aggiornamenti }, pasto: { mangiato: true, motivo: "MANGIATO", aggiornamenti } };
}

/** Rianimare: consuma una delle 2 vite del giro e lascia 24 ore per dargli un aggiornamento. */
export function rianima(g: Gattino, ora: Date): Gattino {
  if (statoDi(g, ora) !== "MORTO") throw new Error("Si può rianimare solo un gattino morto, e al massimo 2 volte per giro");
  return { ...pieno(g, ora), durataOre: ORE_RIANIMATO, rianimazioni: g.rianimazioni + 1 };
}

/** Pausa ferie accesa o spenta dal titolare: il tempo in pausa (senza i festivi, già esclusi) non conta. */
export function pausa(g: Gattino, accesa: boolean, ora: Date): Gattino {
  if (accesa) return g.pausaDal ? g : { ...g, pausaDal: ora };
  if (!g.pausaDal) return g;
  const da = Math.max(g.pausaDal.valueOf(), g.ultimoPasto.valueOf());
  const ms = Math.max(0, ora.valueOf() - da - msFestivi(da, ora.valueOf()));
  return { ...g, pausaDal: null, pausaSec: g.pausaSec + Math.round(ms / 1000) };
}

/** Censimento completato da vivo: adottato. */
export function adotta(g: Gattino, ora: Date): Gattino {
  const s = statoDi(g, ora);
  return vivo(s) && s !== "SENZA_NOME" ? { ...g, vintoGiro: g.giro, adottato: true } : g;
}

/** Va mandato l'avviso di fame? Energia sotto il 25%, vivo, non in pausa, una volta per pasto. */
export function daAvvisare(g: Gattino, ora: Date): boolean {
  const s = statoDi(g, ora);
  return !g.avvisoFameIl && (s === "AFFAMATO" || s === "CRITICO") && energia(g, ora) < SOGLIA_AVVISO;
}

/** "2 giorni e 5 ore", "3 ore", "pochi minuti". */
export function tempoChe(ms: number): string {
  if (ms <= 0) return "niente";
  const h = Math.floor(ms / ORA), gg = Math.floor(h / 24), o = h % 24;
  if (gg > 0) return `${gg} ${gg === 1 ? "giorno" : "giorni"}${o ? ` e ${o} ${o === 1 ? "ora" : "ore"}` : ""}`;
  if (h > 0) return `${h} ${h === 1 ? "ora" : "ore"}`;
  return "pochi minuti";
}

export type RigaConfronto = { numero: string; station: string | null; uso: string | null; assegnatoA: string | null; ruolo: string | null; note: string | null; compilatoDa: string | null };

/**
 * Gli aggiornamenti veri di un file rispetto a quello che il sito sa già (le risposte valide per questo giro): numeri
 * nuovi con l'uso scelto, o righe in cui cambia station, uso, assegnato a, ruolo, note o compilato da. Lo stesso file
 * ricaricato dà 0. Le differenze di sole maiuscole e spazi non contano.
 */
export function contaNovita(prima: RigaConfronto[], dopo: RigaConfronto[]): number {
  const n = (v: string | null) => (v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  const p = new Map(prima.map((r) => [r.numero, r]));
  let c = 0;
  for (const d of dopo) {
    if (!d.uso) continue;
    const r = p.get(d.numero);
    if (!r || !r.uso) { c++; continue; }
    if ((["station", "uso", "assegnatoA", "ruolo", "note", "compilatoDa"] as const).some((k) => n(r[k]) !== n(d[k]))) c++;
  }
  return c;
}
