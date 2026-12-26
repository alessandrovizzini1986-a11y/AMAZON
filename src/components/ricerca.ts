/**
 * La ricerca come la fa una persona (titolare 26/12/2026: «deve ragionare come un umano medio che cerca le cose, deve poter trovare
 * tutto»): pagine e punti dentro le pagine, con le sue parole, con i sinonimi di tutti i giorni e con gli errori di battitura.
 * Pura: la usano la casella (`CercaPagine`) e l'assistente. Station, targhe, SIM e persone le aggiunge il server (`src/lib/cerca.ts`).
 */
import { cercaPagine, paroleTutte, puntoDentro, type Pagina } from "./navModel";
import { SEZIONI_RICERCA } from "./sezioniRicerca";
import { VOCI_SPIEGATE, type VoceGlossario } from "@/content/glossario";

/** Le pagine di chi cerca più i punti dentro quelle pagine. Un punto prende icona e gruppo dalla sua pagina e dice dove sta. */
export function luoghiCercabili(pagine: Pagina[]): Pagina[] {
  const di = new Map(pagine.map((p) => [p.href, p]));
  return [...pagine, ...SEZIONI_RICERCA.flatMap((s): Pagina[] => {
    const p = di.get(s.dentro ?? puntoDentro(s.href));
    return p ? [{ href: s.href, label: s.label, descr: `dentro «${p.label}»`, icon: p.icon, gruppo: p.gruppo, parole: s.parole }] : [];
  })];
}

/** Quante battute separano due parole: lettera sbagliata, in più, in meno o scambiata con la vicina. Oltre `max` smette di contare. */
export function distanza(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prima: number[] = [], ieri = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const oggi = [i];
    for (let j = 1; j <= b.length; j++) {
      oggi[j] = Math.min(ieri[j] + 1, oggi[j - 1] + 1, ieri[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) oggi[j] = Math.min(oggi[j], prima[j - 2] + 1);
    }
    if (Math.min(...oggi) > max) return max + 1;
    prima = ieri; ieri = oggi;
  }
  return ieri[b.length];
}

/** Quanti errori si perdonano: nessuno sotto le quattro lettere, uno fino a sette, due oltre. */
const perdono = (w: string) => (w.length < 4 || /\d/.test(w) ? 0 : w.length < 8 ? 1 : 2);

/**
 * La frase con le parole sbagliate corrette, o null se non c'è niente da correggere. Si corregge solo una parola che nel sito non
 * esiste, con la più vicina tra quelle che esistono (a pari errori quella che comincia con la stessa lettera, poi la più usata).
 */
export function corretta(q: string, luoghi: Pagina[]): string | null {
  const { parole, vocabolario } = paroleTutte(q, luoghi);
  let cambiata = false;
  const nuove = parole.map((w) => {
    const max = perdono(w);
    if (!max || [...vocabolario.keys()].some((v) => v.startsWith(w))) return w;
    let meglio: { v: string; voto: number } | null = null;
    for (const [v, usi] of vocabolario) {
      if (v.length < 4) continue;
      // anche contro l'inizio di una parola più lunga: chi scrive a metà può sbagliare lo stesso
      const d = Math.min(distanza(w, v, max), v.length > w.length + 1 && w.length > 5 ? distanza(w, v.slice(0, w.length), 1) + 0.5 : 9);
      if (d > max) continue;
      const voto = d * 10 - (v[0] === w[0] ? 4 : 0) - Math.min(3, usi / 10);
      if (!meglio || voto < meglio.voto) meglio = { v, voto };
    }
    if (!meglio) return w;
    cambiata = true;
    return meglio.v;
  });
  return cambiata ? nuove.join(" ") : null;
}

/** «Cos'è il MOG», «mog», «cosa vuol dire ROL»: la spiegazione della sigla, senza aprire il glossario. */
export function siglaCercata(q: string): VoceGlossario | null {
  const resto = q.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\b(che )?cos[a']?\s?(e|sono|vuol dire|significa)\b|\b(cosa|che|vuol|dire|significa|significato|sigla|il|lo|la|l|i|gli|le|un|una|di|e)\b|[?'’.]/g, " ").trim().replace(/\s+/g, " ");
  return resto.length < 2 ? null : VOCI_SPIEGATE.find((v) => v.sigla.toLowerCase().replace(/\./g, "") === resto.replace(/\./g, "")) ?? null;
}

export type EsitoRicerca = {
  /** la spiegazione, se si è cercata una sigla */ sigla: VoceGlossario | null;
  /** cosa ho cercato davvero, se ho corretto un errore di battitura */ corretta: string | null;
  /** vero = hanno solo una parte delle parole: chi le mostra lo dice */ vicine: boolean;
  risultati: Pagina[];
};

/**
 * Prima le pagine che hanno tutte le parole; se non ce ne sono, le stesse parole corrette; poi quelle che ne hanno una parte.
 * `prudente` ferma tutto alle prime: serve finché il server non ha detto che non c'è una persona con quel nome (un nome e cognome
 * non deve aprire una pagina che gli somiglia).
 */
export function trova(q: string, luoghi: Pagina[], { max = 8, prudente = false }: { max?: number; prudente?: boolean } = {}): EsitoRicerca {
  const sigla = siglaCercata(q), vuoto = { sigla, corretta: null, vicine: false };
  const esatte = cercaPagine(q, luoghi, max);
  if (esatte.length || prudente) return { ...vuoto, risultati: senzaDoppioni(esatte) };
  const c = corretta(q, luoghi);
  const conCorrezione = c ? cercaPagine(c, luoghi, max) : [];
  if (conCorrezione.length) return { ...vuoto, corretta: c, risultati: senzaDoppioni(conCorrezione) };
  return { ...vuoto, corretta: c, vicine: true, risultati: senzaDoppioni(cercaPagine(c ?? q, luoghi, Math.min(max, 5), true)) };
}

/** Una pagina e un suo punto non occupano due righe di fila se il punto è già la risposta: al massimo due righe per pagina. */
function senzaDoppioni(ris: Pagina[]): Pagina[] {
  const conta = new Map<string, number>();
  return ris.filter((p) => { const k = puntoDentro(p.href), n = (conta.get(k) ?? 0) + 1; conta.set(k, n); return n <= 2; });
}
