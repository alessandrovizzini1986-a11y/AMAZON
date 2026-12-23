/**
 * Il lavoro del mese sul registro Compliance: quali mesi non sono ancora stati creati e a che punto sono i cinque passi
 * (crea le righe, chiedi, dai il nome giusto, carica, controlla). Regole pure: gli stati sono quelli di `stato.ts`.
 */
import { REGOLE, scadenzaPortale } from "./scadenze";
import { chiusa, puoSpuntare } from "./stato";

export type MeseRegistro = { anno: number; mese: number };

/**
 * I mesi già chiusi che nel registro non hanno neanche una riga, dal secondo mese del registro in poi: vanno creati, o la
 * pagina direbbe «nessuna urgenza» di documenti che non conosce. Il mese in corso non è ancora dovuto (la prima scadenza
 * cade il 20 del mese dopo); prima del primo mese il registro non c'era.
 */
export function mesiDaCreare(righe: MeseRegistro[], oggi: string): MeseRegistro[] {
  if (!righe.length) return [];
  const n = (x: MeseRegistro) => x.anno * 12 + x.mese - 1;
  const presenti = new Set(righe.map(n)), corrente = n({ anno: Number(oggi.slice(0, 4)), mese: Number(oggi.slice(5, 7)) });
  const out: MeseRegistro[] = [];
  for (let k = Math.min(...presenti) + 1; k < corrente; k++) if (!presenti.has(k)) out.push({ anno: Math.floor(k / 12), mese: (k % 12) + 1 });
  return out;
}

/** Creando oggi le righe di quel mese, qualcuna nascerebbe già scaduta (la sua scadenza sul portale è passata)? */
export const nasceScaduto = ({ anno, mese }: MeseRegistro, oggi: string): boolean =>
  REGOLE.some((r) => { const s = scadenzaPortale(r, anno, mese); return s !== null && s < oggi; });

export type Passo = { id: "crea" | "chiedi" | "nome" | "carica" | "controlla"; nome: string; conto: string; fatto: boolean };

/**
 * I passi del mese con il conto di quello che manca. `righe` = quelle del mese scelto che contano (folder usati, non «Non
 * applicabile»). Creare le righe e chiedere i documenti li fa chi gestisce il registro: agli altri non si mostrano.
 */
export function passiDelMese(righe: { stato: string; workflow: boolean }[], gestisce: boolean): Passo[] {
  const quanti = (f: (r: { stato: string; workflow: boolean }) => boolean) => righe.filter(f).length;
  const doc = (n: number) => `${n} ${n === 1 ? "documento" : "documenti"}`;
  const daChiedere = quanti((r) => r.stato === "DA_RICHIEDERE"), ricevuti = quanti((r) => r.stato === "RICEVUTO");
  const daCaricare = quanti((r) => puoSpuntare(r.stato)), respinti = quanti((r) => r.stato === "RESPINTO");
  const inAttesa = quanti((r) => r.stato === "CARICATO" && !chiusa(r.stato, r.workflow));
  const vuoto = righe.length === 0;
  const passi: Passo[] = [
    { id: "crea", nome: "Crea le righe del mese", conto: vuoto ? "nessuna riga" : doc(righe.length), fatto: !vuoto },
    { id: "chiedi", nome: "Chiedi i documenti", conto: vuoto ? "—" : daChiedere ? `${daChiedere} da chiedere` : "chiesti tutti", fatto: !vuoto && daChiedere === 0 },
    { id: "nome", nome: "Dai al file il nome giusto", conto: vuoto ? "—" : ricevuti ? `${ricevuti} ${ricevuti === 1 ? "ricevuto" : "ricevuti"}, da caricare` : daCaricare ? "nessun file ricevuto in attesa" : "fatto", fatto: !vuoto && daCaricare === 0 },
    { id: "carica", nome: "Carica sul portale e segnalo qui", conto: vuoto ? "—" : daCaricare ? `${daCaricare} da caricare` : "caricati tutti", fatto: !vuoto && daCaricare === 0 },
    { id: "controlla", nome: "Controlla la risposta di Amazon", conto: vuoto ? "—" : [respinti ? `${respinti} ${respinti === 1 ? "respinto" : "respinti"}` : "", inAttesa ? `${inAttesa} in validazione` : ""].filter(Boolean).join(", ") || (daCaricare ? "niente in validazione" : "tutto a posto"), fatto: !vuoto && righe.every((r) => chiusa(r.stato, r.workflow)) },
  ];
  return gestisce ? passi : passi.filter((p) => p.id !== "crea" && p.id !== "chiedi");
}
