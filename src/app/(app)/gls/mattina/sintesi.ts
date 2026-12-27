/** Le frasi del controllo di ogni mattina: dicono solo quello che si sa (docs/ux-guida/CARTA_TESTI.md). Puro. */
import { MESE_MALUS, RESA_CONTRATTO, RESA_MALUS, STAMPE_FERMA, giornoScritto, mancanti, type ConDeposito, type IdGruppo, type Manca, type Voce } from "@/domain/gls/mattina";

export const num = (x: number, d = 0) => x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
export const pct = (x: number | null) => (x === null ? "—" : `${num(x * 100, 1)}%`);
export const maiuscola = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const corta = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
/** Una percentuale appena sotto una soglia non deve sembrare la soglia: 94,96% si scrive «95,0%» ma non è il 95%. */
export const sotto = (x: number, soglia: number) => x < soglia - 1e-12;

/** La risposta in testa: com'è andata rispetto al contratto, e quanto resta da fare. */
export function rispostaMattina(x: { data: string; chiusa: boolean; fermo?: boolean; manca: readonly Manca[]; senzaMandato?: boolean; affidate: number | null; consegnate: number | null; conDeposito: ConDeposito | null }): { tono: "ok" | "warn"; testo: string } {
  const g = maiuscola(giornoScritto(x.data)), c = x.conDeposito;
  if (x.fermo) return { tono: "ok", testo: `${g} GLS non è uscita: non c'è niente da controllare.` };
  const r = c ? `: resa circa ${pct(c.resa)}, ${sotto(c.resa, RESA_CONTRATTO) ? "sotto il" : "a posto con il"} 95% del contratto` : x.affidate ? `: consegnati ${pct((x.consegnate ?? 0) / x.affidate)} dei pacchi usciti` : "";
  if (x.chiusa) return { tono: "ok", testo: `Giornata chiusa. ${g}${r}.` };
  if (x.affidate === null && !x.senzaMandato) return { tono: "warn", testo: `${g}: la resa non la so ancora, manca il mandato.` };
  if (!x.manca.length) return { tono: "ok", testo: `${g}${r}. Hai fatto tutto: puoi chiudere la giornata.` };
  return { tono: "warn", testo: `${g}${r}. ${x.manca.length === 1 ? "Resta una cosa da fare" : `Restano ${x.manca.length} cose da fare`}.` };
}
/** Una tessera della resa: in grande quella del contratto se si può stimare, sotto quella dei pacchi usciti. */
export type Tessera = { grande: string; tono: "" | "danger"; righe: string[] };
export function tesseraGiorno(x: { affidate: number; consegnate: number; deposito: number | null; c: ConDeposito | null }): Tessera {
  const usciti = `${num(x.consegnate)} consegnati su ${num(x.affidate)} usciti con gli autisti`;
  if (!x.c || x.deposito === null) return { grande: pct(x.affidate ? x.consegnate / x.affidate : null), tono: "", righe: [`${usciti}.`, "Quella del contratto non la so: nel report manca la merce rimasta in deposito."] };
  const m = mancanti(x.c.totale, x.c.consegnate, RESA_CONTRATTO);
  return { grande: `≈ ${pct(x.c.resa)}`, tono: "", righe: [`${usciti}, ${x.deposito ? `più ${num(x.deposito)} rimasti in deposito` : "e niente rimasto in deposito"}.`, m ? `Per il 95% del contratto ne servivano altri ${num(m)}.` : "Arriva al 95% del contratto."] };
}
export function tesseraMese(x: { mese: string; affidate: number; consegnate: number; c: ConDeposito | null; senzaMandato: number }): Tessera {
  const usciti = x.affidate ? `${pct(x.consegnate / x.affidate)} contando solo i pacchi usciti con gli autisti.` : "Non ho ancora nessun mandato.";
  const buchi = [x.c && x.c.giorni < x.c.su ? `conto ${x.c.giorni} giorni su ${x.c.su}, negli altri manca il report` : null, x.senzaMandato ? `${x.senzaMandato === 1 ? "un giorno non ha" : `${x.senzaMandato} giorni non hanno`} il mandato` : null].filter(Boolean).join("; "), coda = buchi ? [`Non è tutto il mese: ${buchi}.`] : [];
  if (!x.c) return { grande: x.affidate ? pct(x.consegnate / x.affidate) : "—", tono: "", righe: [usciti, "Quella del contratto non la so: nel report manca la merce rimasta in deposito.", ...coda] };
  const punti = (RESA_MALUS - x.c.resa) * 100;
  if (x.mese >= MESE_MALUS && punti > 1e-9) return { grande: `≈ ${pct(x.c.resa)}`, tono: "danger", righe: [`${num(punti, 1)} punti sotto il 92%: se il mese finisce così GLS può toglierci circa ${num(punti * 0.8, 1)}% del fatturato.`, usciti, ...coda] };
  return { grande: `≈ ${pct(x.c.resa)}`, tono: "", righe: [sotto(x.c.resa, RESA_CONTRATTO) ? "Il contratto chiede il 95%." : "Sopra il 95% del contratto.", usciti, ...coda] };
}
/** Cosa quel giorno era diverso dal solito, dai numeri: aiuta a scegliere la causa, non la sceglie. */
export function diversi(voci: readonly Voce[]): { fuori: string[]; dentro: string[]; senza: string[] } {
  const d = (nome: string) => (nome === "Pacchi per rotta" ? 1 : 0), o = { fuori: [] as string[], dentro: [] as string[], senza: [] as string[] };
  for (const { nome, c } of voci) {
    if (c.solito === null) o.senza.push(`${nome.toLowerCase()} ${num(c.valore, d(nome))}`);
    else if (c.diverso) o.fuori.push(`${nome}: ${num(c.valore, d(nome))}, di solito ${num(c.solito, d(nome))}`);
    else o.dentro.push(`${nome.toLowerCase()} ${num(c.valore, d(nome))}`);
  }
  return o;
}
/** La riga di un gruppo senza righe: niente, o perché non si sa. */
export function rigaGruppo(id: IdGruppo, quante: number | null, nonLette: boolean): string {
  if (quante === null) return nonLette ? "Non riesco a leggerle: vedi il passo 1." : id === "ferme" ? `Non lo so: servono le stampe delle consegne dei ${STAMPE_FERMA} giorni prima.` : "Non lo so: la stampa di questo giorno non c'è. Chiedilo alla sede.";
  return id === "ferme" ? "Nessuna tra quelle già uscite con un autista." : "Niente da chiudere.";
}
/** Le penali: cosa va contestato e quando scade. Una ricerca non finita non è «niente». */
export function frasePenali(p: { daContestare: number; entro: string | null; senzaProva: number }): { fatto: boolean; testo: string } {
  const cerca = p.senzaProva ? ` ${p.senzaProva === 1 ? "Di una penale" : `Di ${p.senzaProva} penali`} non ho ancora finito di cercare le prove.` : "";
  if (p.daContestare) return { fatto: false, testo: `${p.daContestare === 1 ? "Una penale non torna" : `${p.daContestare} penali non tornano`} con i nostri file: ${p.daContestare === 1 ? "contestala" : "contestale"}${p.entro ? ` entro il ${corta(p.entro)}` : ""}.${cerca}` };
  return p.senzaProva ? { fatto: false, testo: `Non lo so ancora.${cerca}` } : { fatto: true, testo: "Tra le penali ancora in tempo non ce n'è nessuna da contestare." };
}
