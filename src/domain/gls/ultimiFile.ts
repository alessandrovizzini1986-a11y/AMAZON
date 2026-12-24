/**
 * Il file presenze di Castel Maggiore si trascina una volta sola (ordine del sito, 24/12/2026): serve in tre pagine
 * (Verifica GLS, Costi GLS, Stima di metà mese) e in tutte e tre si riprende quello già caricato, da chiunque. Qui solo la
 * scelta di quali file provare, dal nome; se è davvero il file del mese lo dice il contenuto (`src/lib/gls/ultimiFile.ts`).
 */
import { MESI_IT } from "./presenze";

/** Le pagine in cui si trascina il file presenze di Castel Maggiore: stanno tutte nello stesso archivio del sito. */
export const PAGINE_PRESENZE_GLS = ["/presenze/gls", "/costi/gls", "/costi/meta-mese"];
/** Quanti file al massimo si scaricano dal sito aprendo una pagina: il mese e il mese prima. */
export const MAX_SCARICATI = 2;

/**
 * Il mese scritto nel nome di un file presenze GLS («GLS_Castel_Maggiore_-_Presenze_NOVEMBRE_2026_Delivery.xlsx»). undefined
 * = dal nome non è un file presenze GLS (il Magazzino non serve), null = lo è ma il mese nel nome non c'è.
 */
export function mesePresenzeDalNome(nome: string): string | null | undefined {
  if (!/\.xls[xm]$/i.test(nome)) return undefined;
  const n = nome.toUpperCase().replace(/[^A-Z0-9]+/g, " ");
  if (!/\bPRESENZE\b/.test(n) || !/\b(GLS|CASTEL ?MAGGIORE|DELIVERY)\b/.test(n) || /MAGAZZINO/.test(n)) return undefined;
  const m = new RegExp(`\\b(${MESI_IT.join("|")}) (20\\d\\d)\\b`).exec(n);
  return m ? `${m[2]}-${String(MESI_IT.indexOf(m[1]) + 1).padStart(2, "0")}` : null;
}

/** I file da provare per un mese, dal più recente (l'elenco del sito è già in quest'ordine): prima quelli che lo dicono nel nome, poi quelli che non dicono nessun mese. */
export function candidatiPresenze<T extends { nome: string }>(sito: T[], mese: string): T[] {
  return [...sito.filter((x) => mesePresenzeDalNome(x.nome) === mese), ...sito.filter((x) => mesePresenzeDalNome(x.nome) === null)];
}

/**
 * I file che la Verifica GLS prova ad aprire da sola: gli ultimi della sua zona, com'è sempre stato, più il file presenze
 * trascinato in Costi GLS o in Metà mese se è di un mese più avanti, o dello stesso mese ma più nuovo. Uno di un mese prima
 * non conta: in Costi GLS si trascina anche quello, e la verifica tornerebbe indietro. Dall'altra pagina se ne prende uno solo.
 */
export function daAprireInVerifica<T extends { nome: string; pagina: string; sezione: string; caricatoIl: string }>(sito: T[], pagina: string, zona: string, quanti: number): T[] {
  const mie = sito.filter((x) => x.pagina === pagina && x.sezione === zona);
  const mio = mie.find((x) => mesePresenzeDalNome(x.nome) !== undefined);
  const meseMio = mio ? mesePresenzeDalNome(mio.nome) : undefined;
  const altri = sito.filter((x) => x.pagina !== pagina && !!mesePresenzeDalNome(x.nome));
  const migliore = altri.sort((a, b) => mesePresenzeDalNome(b.nome)!.localeCompare(mesePresenzeDalNome(a.nome)!) || b.caricatoIl.localeCompare(a.caricatoIl))[0];
  // un file mio senza mese nel nome non si può confrontare: vale il mio
  const vince = !!migliore && (!mio || (!!meseMio && (mesePresenzeDalNome(migliore.nome)! > meseMio || (mesePresenzeDalNome(migliore.nome) === meseMio && migliore.caricatoIl > mio.caricatoIl))));
  return [...(vince ? [migliore] : []), ...mie].slice(0, quanti);
}
