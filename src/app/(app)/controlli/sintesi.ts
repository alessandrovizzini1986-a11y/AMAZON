import type { Livello } from "@/domain/semafori";

const n = (x: number) => x.toLocaleString("it-IT");
const controlli = (x: number) => `${n(x)} ${x === 1 ? "controllo" : "controlli"}`;

/**
 * La risposta in testa a Tutti i controlli. Si contano i controlli, non i casi (un controllo solo può averne cento).
 * «Tutto a posto» solo se nessuno è rosso o giallo e nessuno è senza dato: un controllo che non si è potuto fare non è a posto.
 */
export function fraseControlli(livelli: Livello[]): { testo: string; tuttoOk: boolean } {
  const di = (l: Livello) => livelli.filter((x) => x === l).length;
  const rossi = di("rosso"), gialli = di("guarda"), nd = di("nd"), su = `su ${n(livelli.length)}`;
  if (!livelli.length) return { testo: "Non so dirlo: i controlli non sono stati letti.", tuttoOk: false };
  if (rossi + gialli + nd === 0) return { testo: `Tutto a posto: ${controlli(livelli.length)} e nessun caso aperto.`, tuttoOk: true };
  const primi = rossi && gialli ? `${controlli(rossi)} da sistemare e ${n(gialli)} da guardare, ${su}.`
    : rossi ? `${controlli(rossi)} da sistemare, ${su}.` : gialli ? `Niente da sistemare, ${controlli(gialli)} da guardare, ${su}.` : `Niente da sistemare e niente da guardare, ${su}.`;
  const senza = nd ? ` ${n(nd)} non si ${nd === 1 ? "può" : "possono"} fare perché manca un dato.` : "";
  return { testo: primi + senza, tuttoOk: false };
}
