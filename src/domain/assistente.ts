/** Assistente del sito: regole pure (testate). */

/** Domande al giorno per persona: un tetto contro i costi imprevisti (con Opus una domanda costa qualche centesimo). */
export const DOMANDE_AL_GIORNO = 40;
/** Ultimi messaggi della conversazione mandati al modello. */
export const MAX_STORIA = 12;

export const puoUsareAssistente = (role: string) => role !== "DRIVER" && role !== "COMPLIANCE";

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
