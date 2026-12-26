import { attesoInTutto, tondo, type NonTorna, type StimaPenali } from "@/domain/gls/penali";
import { aMese, meseScritto, periodoMesi } from "@/lib/mesi";

const n = (x: number) => Math.round(x).toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);

/** Quanto costano le penali piccole, in parole. null = pochi mesi per dirlo. */
export function risposta(s: StimaPenali | null): { grande: string; frase: string } {
  if (!s) return { grande: "Non lo so ancora", frase: "Servono almeno sei mesi di mandati con le loro penali." };
  return {
    grande: `Circa ${n(tondo(s.alGiorno))} € al giorno`,
    frase: `È la media delle penali piccole, da ${meseScritto(s.dal)} ${aMese(s.al)}. Il mese più leggero è costato ${n(s.min)} €, il più pesante ${n(s.max)} €.`,
  };
}
/** Le penali di cose già successe che GLS non ha ancora scritto. */
export function fraseAttese(s: StimaPenali): string {
  const x = s.mesi.filter((m) => m.attese >= 1);
  if (!x.length) return "Per ora non ne aspetto altre.";
  return `Devono ancora arrivare circa ${n(attesoInTutto(s))} €: ${x.map((m) => `${n(tondo(m.attese))} € di ${meseScritto(m.mese).split(" ")[0]}`).join(", ").replace(/, ([^,]*)$/, " e $1")}. GLS scrive le consegne in ritardo due mesi dopo.`;
}

/** Le due voci pesanti: quante volte e quanto, nel periodo dei mandati caricati. null = non ce ne sono state. */
export function fraseGrandi(grandi: readonly { euro: number; mandato: string }[], piccole: number, mandati: readonly string[]): string | null {
  if (!grandi.length) return null;
  const e = grandi.reduce((a, x) => a + x.euro, 0);
  return `Nei mandati di ${periodoMesi([...new Set(mandati)].sort())} sono costate ${n(e)} € in ${grandi.length === 1 ? "una volta" : `${grandi.length} volte`}, contro i ${n(piccole)} € di tutte le altre.`;
}
/** Quanto si può ancora contestare: i 30 giorni contano. */
export function fraseContestare(xs: readonly NonTorna[], oggi: string): string {
  const si = xs.filter((x) => x.entro >= oggi), somma = (y: readonly NonTorna[]) => y.reduce((a, x) => a + x.diff, 0), no = xs.length - si.length;
  const testa = si.length ? `Ancora in tempo per contestare: ${n(somma(si))} €, entro il ${si[0].entro.slice(8)}/${si[0].entro.slice(5, 7)}.` : "Per contestarle è tardi: i 30 giorni sono passati.";
  return no ? `${testa} ${si.length ? `Per ${no === 1 ? "un'altra" : `altre ${no}`} (${n(somma(xs) - somma(si))} €) i 30 giorni sono passati.` : `Valevano ${n(somma(xs))} €.`}` : testa;
}
