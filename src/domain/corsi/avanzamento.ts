/**
 * A che punto sono con i corsi: cosa dice la testa di Aiuto → Corsi e quale corso resta aperto (titolare 23/12/2026,
 * ordine del sito). Puro: niente rete né database.
 */
import { chiaveLezione, statoLezioni, type Corso } from "./corsi";
import { fraseGiro, giroFinito, statoFermate, type Percorso } from "./percorso";

/** Una riga dell'avanzamento: quando è stata superata (null = solo provata) e quando ci si è lavorato l'ultima volta. */
export type RigaProgresso = { superataIl: string | null; ultimoIl: string };
export type StatoCorso = "finito" | "in-corso" | "da-iniziare";
/** `quanto` = a che punto è, in poche parole; `prossima` = il passo da fare adesso (null = non ce n'è). */
export type PuntoCorso = { id: string; titolo: string; stato: StatoCorso; ultimoIl: string | null; quanto: string; prossima: { titolo: string; href: string } | null };

const piuRecente = (date: string[]) => [...date].sort().at(-1) ?? null;

/** "Giro finito: manca la verifica." → "giro finito, manca la verifica", da mettere dentro una frase. */
const inFrase = (t: string) => `${t.charAt(0).toLowerCase()}${t.slice(1)}`.replace(": ", ", ").replace(/\.$/, "");

/** In corso = almeno una lezione superata o provata, e non tutte superate. */
export function puntoCorso(c: Corso, righe: Map<string, RigaProgresso>): PuntoCorso {
  const mie = c.lezioni.flatMap((l) => { const r = righe.get(chiaveLezione(c.id, l.slug)); return r ? [{ slug: l.slug, ...r }] : []; });
  const superate = new Set(mie.filter((r) => r.superataIl).map((r) => r.slug));
  const n = c.lezioni.length, prossima = c.lezioni[statoLezioni(c, superate).indexOf("aperta")];
  return {
    id: c.id, titolo: c.titolo,
    stato: n > 0 && superate.size === n ? "finito" : mie.length ? "in-corso" : "da-iniziare",
    ultimoIl: piuRecente(mie.map((r) => r.ultimoIl)),
    quanto: `${superate.size} ${superate.size === 1 ? "lezione" : "lezioni"} su ${n}`,
    prossima: prossima ? { titolo: prossima.titolo, href: `/corsi/${c.id}/${prossima.slug}` } : null,
  };
}

/** Il giro sicuro è finito solo con fermate, verifica e firme. I ripassi arrivano dopo e non lo riaprono. */
export function puntoGiro(p: Percorso, giro: { fatte: Set<string>; verifica: { superataIl: string | null }; firme: { size: number } }, righe: Map<string, RigaProgresso>): PuntoCorso {
  const mie = [...righe].filter(([k]) => k.startsWith(`${p.id}/`) && !k.startsWith(`${p.id}/_ripasso-`)).map(([, r]) => r);
  const stati = statoFermate(p.fermate, giro.fatte), fatte = stati.filter((x) => x === "fatta").length;
  const verifica = !!giro.verifica.superataIl, finito = giroFinito(p.fermate, giro.fatte) && verifica && giro.firme.size >= p.carte.length;
  const fermata = p.fermate[stati.indexOf("aperta")];
  return {
    id: p.id, titolo: p.titolo,
    stato: finito ? "finito" : mie.length ? "in-corso" : "da-iniziare",
    ultimoIl: piuRecente(mie.map((r) => r.ultimoIl)),
    quanto: fraseGiro(p.fermate.length, fatte, verifica, giro.firme.size, p.carte.length),
    prossima: finito ? null
      : fermata ? { titolo: fermata.titolo, href: `/corsi/sicurezza/${fermata.slug}` }
      : { titolo: verifica ? "le firme sulle Golden Rule" : "la verifica finale", href: "/corsi/sicurezza/verifica" },
  };
}

export type Testa = {
  frase: string;
  /** il corso in corso su cui si è lavorato per ultimo: è l'unico che resta aperto nella pagina */
  aperto: PuntoCorso | null;
  bottone: { testo: string; href: string } | null;
  /** sotto la frase: dove si era rimasti */
  dove: string | null;
};

/**
 * La testa della pagina. `punti` = i corsi che la persona può fare, nell'ordine della pagina; null = l'avanzamento non si
 * è potuto leggere, e allora niente conti e niente pulsante («da iniziare» sarebbe falso per chi ha finito).
 * `chiusi` = quanti corsi il titolare non le ha ancora aperto: fuori dal conto, ma «tutti i corsi» senza dirlo è falso.
 */
export function testaCorsi(punti: PuntoCorso[] | null, chiusi = 0): Testa {
  if (!punti) return { frase: "Non riesco a leggere a che punto sei: riprova tra poco.", aperto: null, dove: null, bottone: null };
  const di = (s: StatoCorso) => punti.filter((p) => p.stato === s);
  const finiti = di("finito").length, corso = di("in-corso"), nuovi = di("da-iniziare"), n = punti.length;
  const aperto = corso.reduce<PuntoCorso | null>((a, p) => (!a || (p.ultimoIl ?? "") > (a.ultimoIl ?? "") ? p : a), null);
  // «1 corso in corso» si dice male: senza corsi finiti davanti diventa «1 corso iniziato»
  const pezzi = ([[finiti, finiti === 1 ? "finito" : "finiti"], [corso.length, finiti ? "in corso" : corso.length === 1 ? "iniziato" : "iniziati"], [nuovi.length, "da iniziare"]] as [number, string][]).filter(([k]) => k > 0);
  const frase = !n ? "Per ora non hai corsi aperti."
    : finiti === n ? (chiusi === 0 ? "Hai finito tutti i corsi. Le lezioni restano aperte per ripassare."
      : `Hai finito tutti i corsi aperti per te: ${chiusi === 1 ? "ce n'è ancora uno, te lo apre" : `ce ne sono ancora ${chiusi}, te li apre`} il titolare quando è il momento.`)
    : nuovi.length === n ? `Non hai ancora iniziato nessun corso: ce ${n === 1 ? "n'è uno" : `ne sono ${n}`}.`
    : `${pezzi.map(([k, che], i) => (i ? `${k} ${che}` : `${k} ${k === 1 ? "corso" : "corsi"} ${che}`)).join(", ")}.`;
  const primo = nuovi[0];
  return {
    frase, aperto,
    bottone: aperto?.prossima ? { testo: `Continua: ${aperto.prossima.titolo}`, href: aperto.prossima.href }
      : primo?.prossima ? { testo: `Inizia: ${primo.titolo}`, href: primo.prossima.href } : null,
    dove: aperto ? `Eri rimasto a «${aperto.titolo}»: ${inFrase(aperto.quanto)}.` : null,
  };
}
