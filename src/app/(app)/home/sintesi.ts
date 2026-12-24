import { NIENTE_NEI_CONTROLLI_FATTI, possonoEsserePiu, sonoSenzaDato } from "@/domain/coda";

/**
 * La risposta in testa a Da fare: quante cose ci sono da decidere, quanti lavori sono aperti e se c'è un avviso urgente.
 * Conta quello che la pagina mostra sotto, senza conti suoi. Una lettura non riuscita si dice: non è mai uno zero.
 */
export type PezzoFrase = { testo: string; href?: string; urgente?: boolean };

const n = (x: number) => x.toLocaleString("it-IT");
const conta = (x: number, uno: string, piu: string) => (x === 1 ? uno : `${n(x)} ${piu}`);
/** La riga chiusa di «Tutte le sezioni»: quante pagine ci sono dentro. Non sono tutte quelle che si possono aprire: le pagine fuori dal menu si trovano con la ricerca. */
export const riassuntoSezioni = (gruppi: { items: unknown[] }[]) => {
  const pagine = gruppi.reduce((a, g) => a + g.items.length, 0);
  return `${conta(pagine, "Una pagina", "pagine")} in ${conta(gruppi.length, "un gruppo", "gruppi")}, con una riga che dice a cosa serve ognuna.`;
};

export function rispostaDaFare(x: {
  /** solo per il titolare: undefined = non sono di questa persona, null = la coda non si è letta */
  decisioni?: { quante: number; urgenti: number; nonLette: readonly string[]; /** controlli senza dato: non sono controlli a posto */ senzaDato: number } | null;
  lavoriAperti: number;
  /** almeno un lavoro di cui non si sa a che punto è (l'elenco dei nomi sta nel riquadro dei lavori) */
  lavoriNonLetti: boolean;
  /** lavori finiti che hanno ancora qualcosa di aperto (richieste, fatture da prendere) */
  resta: boolean;
  avvisiUrgenti: number;
  /** i lavori senza passi da fare di cui il sito non sa se sono finiti: non sono aperti, ma nemmeno «nessun lavoro aperto» */
  incerti?: readonly string[];
}): PezzoFrase[] {
  const d = x.decisioni, cose: PezzoFrase[][] = [];
  if (d?.quante) cose.push([{ testo: conta(d.quante, "una cosa da decidere", "cose da decidere"), href: "#decisioni" }, ...(d.urgenti ? [{ testo: ` (${conta(d.urgenti, "una urgente", "urgenti")})`, urgente: true }] : [])]);
  if (x.lavoriAperti) cose.push([{ testo: conta(x.lavoriAperti, "un lavoro aperto", "lavori aperti"), href: "#dafare" }]);
  if (x.avvisiUrgenti) cose.push([{ testo: conta(x.avvisiUrgenti, "un avviso urgente", "avvisi urgenti"), href: "#avvisi", urgente: true }]);

  const out: PezzoFrase[] = [];
  if (cose.length) {
    out.push({ testo: "Hai " });
    cose.forEach((c, i) => { if (i) out.push({ testo: i === cose.length - 1 ? " e " : ", " }); out.push(...c); });
    out.push({ testo: "." });
  }
  // quello che non c'è si dice solo se si è letto tutto, e mai accanto a un avviso urgente
  const vuota = !!d && !d.quante && !d.nonLette.length, nienteDaDecidere = vuota && !d.senzaDato, nessunLavoro = !x.lavoriAperti && !x.lavoriNonLetti && !x.incerti?.length;
  const vuoti = x.avvisiUrgenti ? [] : [...(nienteDaDecidere ? ["niente da decidere"] : []), ...(nessunLavoro ? [x.resta ? "i lavori sono fatti, ma resta qualcosa di aperto" : "nessun lavoro aperto"] : [])];
  if (vuoti.length) { const f = vuoti.join(" e "); out.push({ testo: `${out.length ? " " : ""}${f[0].toUpperCase()}${f.slice(1)}.` }); }
  if (vuota && d.senzaDato && !x.avvisiUrgenti) out.push({ testo: `${out.length ? " " : ""}${NIENTE_NEI_CONTROLLI_FATTI}: ` }, { testo: sonoSenzaDato(d.senzaDato), href: "/controlli" }, { testo: "." });

  const nonSo = [
    ...(d === null ? ["Le decisioni non riesco a leggerle adesso."] : d?.nonLette.length ? [`Le decisioni ${possonoEsserePiu(d.nonLette)}.`] : []),
    ...(x.lavoriNonLetti ? ["Di qualche lavoro non riesco a leggere a che punto è."] : []),
    ...(x.incerti?.length ? [`Non so dirti se è tutto fatto: ${x.incerti.join(", ")}.`] : []),
  ].join(" ");
  if (nonSo) out.push({ testo: `${out.length ? " " : ""}${nonSo}` });
  return out;
}
