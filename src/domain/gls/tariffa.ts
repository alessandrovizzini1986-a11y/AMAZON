/** Regole della pagina «Tariffa» di GLS (docs/gls/PROMPT_tariffa.md). Pure: niente database, niente cifre vere. */
export const CATEGORIE = {
  CONSEGNA: { nome: "Quello che consegniamo", spiega: "Offerte, tabelle e mail pronte da mandare." },
  PARTENZA: { nome: "Da dove vengono i numeri", spiega: "I file ricevuti e le analisi su cui si basa l'offerta." },
  DOCUMENTO: { nome: "Documenti", spiega: "Contratti, regole e appunti." },
} as const;
export type Categoria = keyof typeof CATEGORIE;
export const eCategoria = (x: unknown): x is Categoria => typeof x === "string" && Object.hasOwn(CATEGORIE, x);

export const MAX_FILE = 25 * 1024 * 1024;
export const PEZZO = 2_500_000;
const ESTENSIONI = ["xlsx", "xlsm", "xls", "csv", "pdf", "docx", "pptx", "txt", "md", "html", "eml", "zip", "png", "jpg", "jpeg"];
export const ACCETTA = ESTENSIONI.map((e) => `.${e}`).join(",");
const estensione = (nome: string) => (/\.([a-z0-9]+)$/i.exec(nome)?.[1] ?? "").toLowerCase();

/** Perché un file non si può caricare, o null. */
export function erroreFile(nome: string, byte: number): string | null {
  if (!ESTENSIONI.includes(estensione(nome))) return "Questo tipo di file non lo tengo: vanno bene Excel, PDF, Word, PowerPoint, testo, mail, immagini e zip.";
  if (byte <= 0) return "Il file è vuoto.";
  if (byte > MAX_FILE) return "Il file supera i 25 MB: mandane uno più leggero.";
  return null;
}
export const FRASE_PIN = "È lo Stato parco, o lo contiene: ha i PIN delle carte carburante, quindi non lo salvo.";
/** Dai nomi dentro un file Excel (fogli) o uno zip (file): c'è lo Stato parco? Conta il contenuto, non il nome del file. */
export const haStatoParco = (fogli: readonly string[], file: readonly string[] = []) => fogli.some((f) => /^\s*stato\s*parco\s*$/i.test(f)) || file.some((f) => /stato[\s_-]*parco[^/]*\.xls[xm]?$/i.test(f));

export type RigaFile = { id: string; nome: string; categoria: string; nota: string; dimensione: number; caricatoIl: Date; caricatoDa: string; sostituitoIl: Date | null; toltoIl: Date | null };
/** Due file con lo stesso nome sono due versioni della stessa cosa, anche con maiuscole diverse. */
export const stessoNome = (a: string, b: string) => a.trim().toLocaleLowerCase("it") === b.trim().toLocaleLowerCase("it");
/** I file da usare adesso, categoria per categoria, dal più recente; ognuno con le sue versioni di prima. I tolti stanno a parte. */
export function ordinaFile<T extends RigaFile>(xs: readonly T[]): { gruppi: { categoria: Categoria; file: (T & { prima: T[] })[] }[]; tolti: T[] } {
  const recenti = [...xs].sort((a, b) => b.caricatoIl.getTime() - a.caricatoIl.getTime());
  const vivi = recenti.filter((x) => !x.toltoIl && !x.sostituitoIl), tolti = recenti.filter((x) => x.toltoIl);
  const vecchi = recenti.filter((x) => x.sostituitoIl && !x.toltoIl);
  const gruppi = (Object.keys(CATEGORIE) as Categoria[]).map((categoria) => ({ categoria, file: vivi.filter((x) => (eCategoria(x.categoria) ? x.categoria : "DOCUMENTO") === categoria).map((x) => ({ ...x, prima: vecchi.filter((v) => stessoNome(v.nome, x.nome)) })) }));
  // una versione vecchia il cui file nuovo è stato tolto non deve sparire
  return { gruppi, tolti: [...tolti, ...vecchi.filter((v) => !vivi.some((x) => stessoNome(x.nome, v.nome)))] };
}

/** 1.234.567 byte → «1,2 MB». */
export const pesoScritto = (b: number) => (b >= 1e6 ? `${String(Math.round(b / 1e5) / 10).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1000))} kB`);

export type NumeroTesta = { nome: string; valore: string; sotto: string };
/** I numeri grandi di un appunto; quello che non ha nome e valore si salta. */
export function numeriDa(x: unknown): NumeroTesta[] {
  if (!Array.isArray(x)) return [];
  return x.flatMap((q) => (q && typeof q === "object" && typeof (q as NumeroTesta).nome === "string" && typeof (q as NumeroTesta).valore === "string" ? [{ nome: (q as NumeroTesta).nome, valore: (q as NumeroTesta).valore, sotto: String((q as NumeroTesta).sotto ?? "") }] : [])).slice(0, 8);
}
export function erroreNota(titolo: string, testo: string): string | null {
  if (!titolo.trim()) return "Manca il titolo.";
  if (titolo.length > 160) return "Il titolo è troppo lungo.";
  if (!testo.trim()) return "Manca il testo.";
  if (testo.length > 60_000) return "Il testo è troppo lungo: dividilo in due appunti.";
  return null;
}
/** I numeri grandi scritti a righe, come si correggono in pagina: «nome | valore | spiegazione». */
export const numeriScritti = (xs: readonly NumeroTesta[]) => xs.map((x) => [x.nome, x.valore, x.sotto].filter(Boolean).join(" | ")).join("\n");
export const numeriLetti = (t: string): NumeroTesta[] => numeriDa(t.split("\n").map((r) => r.split("|").map((x) => x.trim())).filter((r) => r[0] && r[1]).map(([nome, valore, ...sotto]) => ({ nome, valore, sotto: sotto.join(" | ") })));
