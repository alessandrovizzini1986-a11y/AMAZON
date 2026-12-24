import type { mancanoDs } from "@/domain/personale/fabbisogno";

/** Una station con la regola di `mancanoDs` (la stessa di «In breve» e della panoramica). */
export type StationPersone = { ds: string } & Pick<ReturnType<typeof mancanoDs>, "settimana" | "mancano" | "rinnovi">;
export type RispostaPersone = { stato: "no" | "rinnovi" | "si" | "non-so"; parola: string; testo: string; /** le station di cui il sito non sa dire */ nota: string | null; mancano: number | null; rinnovi: number };

const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const uno = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;
const elenco = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs.at(-1)}`);

/**
 * La risposta in testa a Persone per le rotte. «Sì, bastano» senza altro solo quando non serve nemmeno un rinnovo: l'allarme
 * scatta solo se mancano persone anche rinnovando tutti i contratti in scadenza, quindi senza allarmi possono servire rinnovi.
 */
export function rispostaPersone(xs: StationPersone[]): RispostaPersone {
  const note = xs.filter((x) => x.mancano !== null), senza = xs.filter((x) => x.mancano === null).map((x) => x.ds);
  if (!note.length) return { stato: "non-so", parola: "Non so dirlo:", testo: "mi mancano le rotte previste da Amazon, o quelle fatte, di tutte le station.", nota: null, mancano: null, rinnovi: 0 };
  const corte = note.filter((x) => x.mancano! > 0).sort((a, b) => b.mancano! - a.mancano!);
  const mancano = corte.reduce((a, x) => a + x.mancano!, 0), rinnovi = note.reduce((a, x) => a + x.rinnovi, 0);
  const nota = senza.length ? `Di ${elenco(senza)} non so dirlo: mi mancano le rotte previste o quelle fatte.` : null;
  if (mancano > 0) {
    const p = corte[0], quando = p.settimana ? ` nella settimana dal ${gm(p.settimana)}` : "";
    const testo = `${mancano === 1 ? "manca" : "mancano"} ${uno(mancano, "persona", "persone")} ${corte.length === 1 ? `a ${p.ds}${quando}` : `in ${corte.length} station`}, anche rinnovando tutti i contratti in scadenza.${corte.length > 1 ? ` Il buco più grande è a ${p.ds}: ${uno(p.mancano!, "persona", "persone")}${quando}.` : ""}`;
    return { stato: "no", parola: "No:", testo, nota, mancano, rinnovi };
  }
  if (rinnovi > 0) return { stato: "rinnovi", parola: "Sì, ma solo se rinnovi", testo: `almeno ${uno(rinnovi, "contratto", "contratti")} di somministrati tra quelli in scadenza.`, nota, mancano, rinnovi };
  return { stato: "si", parola: "Sì,", testo: "bastano le persone di oggi: nessun rinnovo è indispensabile.", nota, mancano, rinnovi };
}
