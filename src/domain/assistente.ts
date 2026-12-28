/** Assistente del sito: regole pure (testate). */
import { ruoloChiuso } from "@/domain/ruoli";

/** Domande al giorno per persona: un tetto contro i costi imprevisti (con Opus una domanda costa qualche centesimo). */
export const DOMANDE_AL_GIORNO = 40;
/** Ultimi messaggi della conversazione mandati al modello. */
export const MAX_STORIA = 12;

// operations e chi segue le penali di GLS mandano le richieste di modifica dalla loro pagina, senza assistente (titolare 21 e 28/12/2026)
export const puoUsareAssistente = (role: string) => role !== "DRIVER" && role !== "COMPLIANCE" && !ruoloChiuso(role);

/** Ricerca nel vademecum: punteggio per parole in comune (titolo e sezione contano di più), senza accenti. */
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const VUOTE = new Set(["il", "lo", "la", "i", "gli", "le", "un", "una", "uno", "di", "da", "in", "con", "su", "per", "tra", "fra", "e", "o", "a", "che", "come", "cosa", "si", "non", "del", "della", "dei", "delle", "al", "alla", "nel", "nella", "mi", "ti", "ci", "è", "sono", "fa", "fare", "quando", "dove", "chi", "quale", "quali"]);
export function parole(q: string): string[] {
  return [...new Set(norm(q).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !VUOTE.has(w)))];
}
export function cercaBlocchi<T extends { page: string; section: string; text: string }>(q: string, blocchi: T[], max = 5): T[] {
  const ps = parole(q);
  if (!ps.length) return [];
  return blocchi
    .map((b) => {
      const tit = norm(`${b.page} ${b.section}`), txt = norm(b.text);
      let p = 0;
      for (const w of ps) { const radice = w.length > 5 ? w.slice(0, -2) : w; if (tit.includes(radice)) p += 3; if (txt.includes(radice)) p += 1 + Math.min(2, txt.split(radice).length - 2); }
      return { b, p };
    })
    .filter((x) => x.p > 0)
    .sort((a, c) => c.p - a.p)
    .slice(0, max)
    .map((x) => x.b);
}

/** Pezzi di testo nella risposta: link interni del sito ([testo](/percorso)) e grassetto, tutto il resto è testo semplice. */
export type Pezzo = { tipo: "testo" | "grassetto"; testo: string } | { tipo: "link"; testo: string; href: string };
export function pezziRisposta(riga: string): Pezzo[] {
  const out: Pezzo[] = [];
  const re = /\[([^\]]+)\]\((\/[A-Za-z0-9/_\-?=&#.%]*)\)|\*\*([^*]+)\*\*/g;
  let i = 0, m: RegExpExecArray | null;
  while ((m = re.exec(riga))) {
    if (m.index > i) out.push({ tipo: "testo", testo: riga.slice(i, m.index) });
    if (m[1]) out.push({ tipo: "link", testo: m[1], href: m[2] }); else out.push({ tipo: "grassetto", testo: m[3] });
    i = m.index + m[0].length;
  }
  if (i < riga.length) out.push({ tipo: "testo", testo: riga.slice(i) });
  return out;
}

/** Riga di una vista dei dati: colonne già con il nome in italiano. */
export type Riga = Record<string, string | number | null>;

const cella = (v: string | number | null) => (v === null ? "—" : typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(2)) : v.replace(/\s+/g, " ").trim());

/** Tabella in testo compatto per il modello: intestazione e una riga per record, colonne separate da " | ". */
export function tabella(righe: Riga[], max = 150): string {
  if (!righe.length) return "Nessuna riga.";
  const colonne = Object.keys(righe[0]);
  const corpo = righe.slice(0, max).map((r) => colonne.map((c) => cella(r[c] ?? null)).join(" | "));
  return [colonne.join(" | "), ...corpo, ...(righe.length > max ? [`… altre ${righe.length - max} righe non mostrate: restringi con station, mese o cerca.`] : [])].join("\n");
}

/** Totali delle colonne numeriche indicate, per gruppo (per esempio per station) e in tutto: li calcola il codice, non il modello. */
export function totali(righe: Riga[], colonne: string[], per?: string): string {
  if (!righe.length || !colonne.length) return "";
  const somma = (rs: Riga[]) => colonne.map((c) => `${c} ${cella(rs.reduce((a, r) => a + (typeof r[c] === "number" ? (r[c] as number) : 0), 0))}`).join(", ");
  const righeOut: string[] = [];
  if (per) {
    const gruppi = new Map<string, Riga[]>();
    for (const r of righe) { const k = String(r[per] ?? "—"); gruppi.set(k, [...(gruppi.get(k) ?? []), r]); }
    if (gruppi.size > 1) for (const [k, rs] of [...gruppi.entries()].sort()) righeOut.push(`- ${k} (${rs.length} righe): ${somma(rs)}`);
  }
  righeOut.push(`- TOTALE (${righe.length} righe): ${somma(righe)}`);
  return `Totali calcolati dal sito:\n${righeOut.join("\n")}`;
}

/** Mese "AAAA-MM" valido o null. */
export const meseValido = (m?: string | null) => (m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : null);
/** Primo giorno del mese e del mese dopo (UTC), per filtrare le date. */
export function intervalloMese(m: string): { gte: Date; lt: Date } {
  const [a, mm] = m.split("-").map(Number);
  return { gte: new Date(Date.UTC(a, mm - 1, 1)), lt: new Date(Date.UTC(a, mm, 1)) };
}

// ── allegati della chat (PDF, immagini, fogli Excel/CSV, testo)
/** Peso massimo di un allegato e di tutti gli allegati di una conversazione: una richiesta a Vercel non supera 4,5 MB. */
export const MAX_ALLEGATO = 3 * 1024 * 1024;
export const MAX_ALLEGATI_TOTALE = 3 * 1024 * 1024;
/** Testo massimo di un foglio o file di testo (circa 15 000 parole). */
export const MAX_TESTO_ALLEGATO = 60_000;
export type TipoAllegato = "pdf" | "immagine" | "foglio" | "testo";
export const IMMAGINI = ["image/png", "image/jpeg", "image/webp", "image/gif"];

/** Che tipo di allegato è, dal nome e dal tipo MIME; null = non si può allegare. */
export function tipoAllegato(nome: string, mime: string): TipoAllegato | null {
  const n = nome.toLowerCase();
  if (mime === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (IMMAGINI.includes(mime) || /\.(png|jpe?g|webp|gif)$/.test(n)) return "immagine";
  if (/\.(xlsx|xlsm)$/.test(n)) return "foglio";
  if (/\.(csv|txt|md|json)$/.test(n) || mime.startsWith("text/")) return "testo";
  return null;
}

/** Un foglio Excel in testo per il modello: un blocco per foglio, celle separate da ";", righe vuote tolte, tagliato a `max` caratteri. */
export function fogliInTesto(fogli: { name: string; rows: (string | number | boolean | Date | null)[][] }[], max = MAX_TESTO_ALLEGATO): string {
  const cella = (c: string | number | boolean | Date | null) => (c === null ? "" : c instanceof Date ? c.toISOString().slice(0, 10) : String(c).replace(/[\r\n;]+/g, " ").trim());
  let out = "";
  for (const f of fogli) {
    const righe = f.rows.map((r) => r.map(cella)).filter((r) => r.some((c) => c));
    out += `### Foglio "${f.name}" (${righe.length} righe)\n${righe.map((r) => r.join(";").replace(/;+$/, "")).join("\n")}\n\n`;
    if (out.length > max) break;
  }
  return out.length > max ? `${out.slice(0, max)}\n… (file tagliato: è troppo lungo per leggerlo tutto)` : out.trim();
}
