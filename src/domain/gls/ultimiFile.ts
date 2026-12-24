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

type DelSito = { nome: string; pagina: string; caricatoIl: string };
/** Un file presenze di un'altra pagina conta solo se è di un mese più avanti, o dello stesso mese e caricato dopo. */
const piuAvanti = (mese: string, il: string, di: { mese: string; il: string }) => mese > di.mese || (mese === di.mese && il > di.il);

/**
 * I file che la Verifica GLS prova ad aprire da sola: gli ultimi della sua zona, com'è sempre stato, più uno solo dei file
 * presenze trascinati in Costi GLS o in Metà mese, il più avanti. Uno di un mese prima non conta: in Costi GLS si trascina
 * anche quello, e la verifica tornerebbe indietro. Non sta mai in testa: nella zona ci può essere un file presenze che dal
 * nome non si riconosce, e quale vale lo decide il contenuto (`apriPerVerifica`).
 */
export function daAprireInVerifica<T extends DelSito & { sezione: string }>(sito: T[], pagina: string, zona: string, quanti: number): T[] {
  const mie = sito.filter((x) => x.pagina === pagina && x.sezione === zona).slice(0, quanti);
  const migliore = sito.filter((x) => x.pagina !== pagina && !!mesePresenzeDalNome(x.nome))
    .sort((a, b) => mesePresenzeDalNome(b.nome)!.localeCompare(mesePresenzeDalNome(a.nome)!) || b.caricatoIl.localeCompare(a.caricatoIl))[0];
  if (!migliore) return mie;
  const i = mie.findIndex((x) => mesePresenzeDalNome(x.nome) !== undefined), meseMio = i >= 0 ? mesePresenzeDalNome(mie[i].nome) : null;
  if (meseMio && !piuAvanti(mesePresenzeDalNome(migliore.nome)!, migliore.caricatoIl, { mese: meseMio, il: mie[i].caricatoIl })) return mie;
  // subito prima del mio che sostituirebbe (così il mio, più vecchio, non si scarica); se il mio non si riconosce, in fondo
  const resto = mie.slice(0, quanti - 1), posto = meseMio ? Math.min(i, resto.length) : resto.length;
  return [...resto.slice(0, posto), migliore, ...resto.slice(posto)];
}

export type TipoFileGls = "presenze" | "zucchetti" | "timbrature" | "log";
export type AperturaVerifica<T, P> = {
  /** per ogni tipo il file che vale, nell'ordine in cui si sono letti */ presi: { x: T; letto: P }[];
  /** file che non si sono aperti e che potrebbero valere più di quelli usati: vanno detti */ nonAperti: { x: T; presenze: boolean }[];
};
/**
 * Apre i file scelti da `daAprireInVerifica`, dal più recente, e per ogni tipo tiene quello che vale: il primo che si legge;
 * per le presenze anche quello di un'altra pagina, se dal contenuto è più avanti; per lo Zucchetti quello del mese del file
 * presenze. `leggi` dice tipo e mese dal contenuto (null = non è un file di questa verifica). Null se `ancora` dice di smettere.
 */
export async function apriPerVerifica<T extends DelSito, P extends { tipo: TipoFileGls; mese: string | null }>(file: T[], pagina: string, leggi: (x: T) => Promise<P | null>, ancora: () => boolean = () => true): Promise<AperturaVerifica<T, P> | null> {
  type Letto = { x: T; letto: P };
  const per: Partial<Record<TipoFileGls, Letto>> = {}, zucchetti: Letto[] = [];
  const nonAperti: { x: T; presenze: boolean }[] = [];
  const zucchettiGiusto = () => zucchetti.find((z) => z.letto.mese === per.presenze?.letto.mese);
  const batte = (mese: string | null, x: T) => { const p = per.presenze; return !p || (x.pagina !== pagina && !!mese && !!p.letto.mese && piuAvanti(mese, x.caricatoIl, { mese: p.letto.mese, il: p.x.caricatoIl })); };
  for (const x of file) {
    if (!ancora()) return null;
    const mese = mesePresenzeDalNome(x.nome);
    if (mese && !batte(mese, x)) continue; // un altro file presenze, più vecchio: non serve scaricarlo
    if (!mese && per.presenze && per.log && per.timbrature && zucchettiGiusto()) continue; // c'è già tutto
    try {
      const letto = await leggi(x);
      if (!letto) continue;
      if (letto.tipo === "zucchetti") zucchetti.push({ x, letto });
      else if (letto.tipo === "presenze" ? batte(letto.mese, x) : !per[letto.tipo]) per[letto.tipo] = { x, letto };
    } catch { nonAperti.push({ x, presenze: mese !== undefined }); }
  }
  if (!ancora()) return null;
  const p = per.presenze;
  // nessuno Zucchetti del mese del file presenze: ne vale uno di un altro mese solo se è più recente (la pagina dice che i mesi non coincidono)
  const z = zucchettiGiusto() ?? zucchetti.find((y) => !p || y.x.caricatoIl > p.x.caricatoIl);
  const presi = [p, z, per.log, per.timbrature].filter((y): y is Letto => !!y).sort((a, b) => file.indexOf(a.x) - file.indexOf(b.x));
  // un file presenze non aperto si dice solo se varrebbe più di quello usato
  return { presi, nonAperti: nonAperti.filter((y) => !y.presenze || !p || y.x.caricatoIl > p.x.caricatoIl || (mesePresenzeDalNome(y.x.nome) ?? "") > (p.letto.mese ?? "")) };
}
