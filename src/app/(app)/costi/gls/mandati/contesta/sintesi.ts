import { euroPenale, inTempo, type Contestazione } from "@/domain/gls/contestaPenali";

const it = (g: string) => g.split("-").reverse().join("/");
const somma = (xs: readonly Contestazione[]) => xs.reduce((a, x) => a + x.chiedo, 0);
/** La risposta in testa: quanto si può ancora contestare, ed entro quando. Solo le penali non ancora decise. `senzaProva` = penali non ancora cercate in tutte le stampe: non si sa se tornano. */
export function rispostaContesta(aperte: readonly Contestazione[], oggi: string, senzaProva = 0): { grande: string; frase: string } {
  const { si, no, entro } = inTempo(aperte, oggi), coda = senzaProva ? ` ${senzaProva === 1 ? "Un'altra penale non è ancora stata cercata" : `Altre ${senzaProva} penali non sono ancora state cercate`} in tutte le stampe: riguarda più tardi.` : "";
  if (!aperte.length) return senzaProva ? { grande: "Non lo so ancora", frase: `${senzaProva === 1 ? "Una penale nuova non è ancora stata cercata" : `${senzaProva} penali nuove non sono ancora state cercate`} in tutte le stampe. Riguarda più tardi.` } : { grande: "Niente da contestare", frase: "Nessuna penale smentita dai file aspetta una decisione." };
  if (!si.length) return { grande: senzaProva ? "Non lo so ancora" : "Puoi solo chiedere una verifica", frase: `${no.length === 1 ? "È rimasta una penale" : `Sono rimaste ${no.length} penali`}, ${euroPenale(somma(no))}. I 30 giorni sono passati: puoi chiedere a GLS una verifica, ma per contratto l'importo è già accettato.${coda}` };
  return { grande: `Contesta ${euroPenale(somma(si))} entro il ${it(entro!)}`, frase: `${si.length === 1 ? "Una penale è ancora" : `${si.length} penali sono ancora`} nei 30 giorni.${no.length ? ` Per ${no.length === 1 ? "un'altra" : `altre ${no.length}`} (${euroPenale(somma(no))}) i 30 giorni sono passati: lì puoi solo chiedere una verifica.` : ""}${coda}` };
}
/** Cosa c'è nella scelta, sotto i pulsanti. `aperte` = tutte quelle da decidere, per dire cosa è rimasto fuori. */
export function fraseScelte(xs: readonly Contestazione[], aperte: readonly Contestazione[], oggi: string): string {
  const fuori = aperte.filter((x) => x.forza === "daCompletare" && !xs.some((y) => y.id === x.id)).length, manca = xs.filter((x) => x.forza === "daCompletare").length;
  const resto = fuori ? ` ${fuori === 1 ? "Una è" : `${fuori} sono`} fuori perché manca ancora qualcosa: leggi il riquadro giallo.` : "";
  if (!xs.length) return `Scegli almeno una penale qui sotto.${resto}`;
  const { si, no } = inTempo(xs, oggi);
  return `${xs.length === 1 ? "Una penale scelta" : `${xs.length} penali scelte`}, ${euroPenale(somma(xs))}${si.length && no.length ? `: ${si.length} da contestare e ${no.length} da far verificare` : ""}.${manca ? ` Attento: a ${manca === 1 ? "una" : manca} di queste manca ancora qualcosa.` : ""}${resto}`;
}
