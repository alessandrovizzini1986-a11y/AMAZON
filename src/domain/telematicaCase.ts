/**
 * Furgoni la notte a casa di un lavoratore: confronto degli indirizzi e recidive.
 * Il confronto è sul testo "via, comune". Per le vie vicine (telematicaVicine.ts) si cerca sulla mappa solo "via, comune":
 * niente civico, nomi o targhe escono dal sito (scelta del titolare del 10/12/2026).
 */

const ABBREVIAZIONI: [RegExp, string][] = [
  [/^v\.?\s*le\b\.?/, "viale"], [/^vle\b\.?/, "viale"], [/^v\.?\s*lo\b\.?/, "vicolo"], [/^p\.?\s*zz?a\b\.?/, "piazza"], [/^p\.?\s*le\b\.?/, "piazzale"], [/^c\.?\s*so\b\.?/, "corso"],
  [/^str\b\.?/, "strada"], [/^loc\b\.?/, "localita"], [/^fraz\b\.?/, "frazione"], [/^v\b\.?/, "via"],
];
const senzaAccenti = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Via normalizzata: minuscole, senza accenti e punteggiatura, abbreviazioni sciolte, senza numero civico. */
export function viaNormale(via: string): string {
  let s = senzaAccenti(via.toLowerCase()).replace(/[’'`]/g, " ").trim();
  for (const [re, pieno] of ABBREVIAZIONI) if (re.test(s)) { s = s.replace(re, pieno + " "); break; }
  s = s.replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  // via il civico in fondo: "12", "12a", "12/b", "snc", "sn", "km 3"
  s = s.replace(/\s+(n|nr|num)?\s*\d+\s*[a-z]?(\s*\d+)?$/, "").replace(/\s+(snc|sn)$/, "").trim();
  return s;
}
export const comuneNormale = (c: string) => senzaAccenti(c.toLowerCase()).replace(/\(.*?\)/g, " ").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

/** Chiave di confronto di un luogo "via, comune" (come lo scrive la telematica) o di via e comune separati. */
export function chiaveLuogo(luogo: string | null | undefined, comune?: string): string | null {
  if (!luogo) return null;
  const [via, com] = comune !== undefined ? [luogo, comune] : [luogo.split(",")[0] ?? "", luogo.split(",").slice(1).join(",")];
  const v = viaNormale(via), c = comuneNormale(com);
  return v && c ? `${v}|${c}` : null;
}

const CIVICO = /^\d+\s*[a-z]?(\/\w+)?$/i;
const civicoNormale = (c: string) => c.toLowerCase().replace(/\s+/g, "");
/**
 * Un parcheggio segnato a mano con il numero civico ("Via Emilia 221, Rimini"; titolare 17/12/2026): vale solo per quel
 * civico, così una via lunga resta sotto controllo negli altri punti. Chiave "via|comune#civico"; null se il civico non c'è.
 */
export function chiaveCivicoSegnato(luogo: string | null | undefined): string | null {
  if (!luogo) return null;
  const [prima, ...resto] = luogo.split(",");
  const m = prima.trim().match(/^(.*?\D)[\s]+(\d+\s*[a-z]?(?:\/\w+)?)$/i);
  const v = m ? viaNormale(m[1]) : "", c = comuneNormale(resto.join(","));
  return m && v && c ? `${v}|${c}#${civicoNormale(m[2])}` : null;
}
/** La stessa chiave dall'indirizzo che dà il GPS: "Via Emilia, 221, Rimini, Rn, Emilia-romagna, Italia". */
export function chiaveCivicoGps(dove: string | null | undefined): string | null {
  if (!dove) return null;
  const p = dove.replace(/…$/, "").split(",").map((x) => x.trim()).filter(Boolean);
  if (p.length >= 3 && CIVICO.test(p[1])) { const v = viaNormale(p[0]), c = comuneNormale(p[2]); return v && c ? `${v}|${c}#${civicoNormale(p[1])}` : null; }
  return p.length >= 2 ? chiaveCivicoSegnato(`${p[0]}, ${p[1]}`) : null;
}
/**
 * Le soste fatte a un civico segnato come parcheggio prendono il nome di quel parcheggio: da lì in poi il sito le tratta
 * come una base. `segnati` = chiave con il civico → luogo scritto dal titolare.
 */
export function tappeConParcheggi<T extends { dove: string | null }>(tappe: T[] | null | undefined, segnati: Map<string, string>): T[] | null {
  if (!tappe) return null;
  if (!segnati.size) return tappe;
  return tappe.map((t) => { const k = chiaveCivicoGps(t.dove); const l = k ? segnati.get(k) : undefined; return l ? { ...t, dove: l } : t; });
}
/** I parcheggi segnati con il civico tra i luoghi di una station. */
export function parcheggiConCivico(luoghi: { luogo: string; tipo: string }[]): Map<string, string> {
  return new Map(luoghi.filter((l) => l.tipo === "PARCHEGGIO").flatMap((l) => { const k = chiaveCivicoSegnato(l.luogo); return k ? [[k, l.luogo] as [string, string]] : []; }));
}

/**
 * Indirizzo di una busta ("VIA ROMA 12", "RIMINI", oppure tutto insieme "VIA ROMA 12 47921 RIMINI RN") ridotto a
 * "Via Roma, Rimini": niente civico, CAP o provincia.
 */
export function luogoDaIndirizzo(indirizzo: string, comune?: string | null): string | null {
  let via = indirizzo.trim(), com = (comune ?? "").trim();
  const cap = /^(.*?)\s+\d{5}\s+(.+?)(\s+\(?[A-Z]{2}\)?)?$/i.exec(via);
  if (cap) { via = cap[1]; if (!com) com = cap[2]; }
  com = com.replace(/\s+\(?[A-Z]{2}\)?$/, "");
  const v = viaNormale(via), c = comuneNormale(com);
  if (!v || !c) return null;
  const titolo = (s: string) => s.replace(/\b[a-z]/g, (x) => x.toUpperCase());
  return `${titolo(v)}, ${titolo(c)}`;
}

const parole = (n: string) => n.toLowerCase().normalize("NFD").replace(/[^a-z ]/g, " ").split(/\s+/).filter(Boolean).sort().join(" ");
/**
 * Aggiunge un nome a quelli che abitano in un luogo ("A, B"), senza ripetere la stessa persona scritta in un altro modo
 * ("Mario Rossi" segnato a mano e "ROSSI MARIO" dalla busta sono uno solo: resta il primo).
 */
export function unisciNomi(esistente: string | undefined, nuovo: string): string {
  if (!esistente) return nuovo;
  if (!nuovo || esistente.split(",").some((n) => parole(n) === parole(nuovo))) return esistente;
  return `${esistente}, ${nuovo}`;
}

export type EventoNotte = { giorno: string; persona: string; stato: string };
export const SOGLIE_RECIDIVA = { n30: 2, n90: 3 };
/** Notti contate (giustificate escluse) negli ultimi 30 e 90 giorni fino a `giorno` compreso, e se è recidivo. */
export function recidiva(eventi: EventoNotte[], persona: string, giorno: string, soglie = SOGLIE_RECIDIVA) {
  const t = Date.parse(giorno + "T12:00:00Z");
  const suoi = eventi.filter((e) => e.persona === persona && e.stato !== "GIUSTIFICATO" && e.giorno <= giorno).map((e) => e.giorno).sort();
  const entro = (gg: number) => suoi.filter((d) => t - Date.parse(d + "T12:00:00Z") < gg * 864e5);
  const n30 = entro(30).length, n90 = entro(90).length;
  return { n30, n90, totale: suoi.length, recidivo: n30 >= soglie.n30 || n90 >= soglie.n90, ultime: suoi.slice(-4) };
}
